using System.Text.Json;
using Jeopardy.Api.Models;
using Microsoft.Data.Sqlite;

namespace Jeopardy.Api.Data;

public sealed class GameStore(string databasePath, string legacyJsonPath, JsonSerializerOptions jsonOptions)
{
    private readonly SemaphoreSlim gate = new(1, 1);
    private readonly string connectionString = new SqliteConnectionStringBuilder
    {
        DataSource = databasePath,
        ForeignKeys = true,
        DefaultTimeout = 30
    }.ToString();

    public async Task InitializeAsync()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(databasePath)!);
        await using var connection = await OpenConnectionAsync(CancellationToken.None);
        var schema = connection.CreateCommand();
        schema.CommandText = """
            CREATE TABLE IF NOT EXISTS Categories (
                Id TEXT NOT NULL PRIMARY KEY,
                Name TEXT NOT NULL CHECK (length(Name) BETWEEN 1 AND 32),
                SortOrder INTEGER NOT NULL UNIQUE
            );
            CREATE TABLE IF NOT EXISTS Players (
                Id TEXT NOT NULL PRIMARY KEY,
                Name TEXT NOT NULL CHECK (length(Name) BETWEEN 1 AND 24),
                Score INTEGER NOT NULL,
                Avatar TEXT NOT NULL DEFAULT 'woman-long',
                DoublePointsUsed INTEGER NOT NULL DEFAULT 0 CHECK (DoublePointsUsed IN (0, 1)),
                SortOrder INTEGER NOT NULL UNIQUE
            );
            CREATE TABLE IF NOT EXISTS Clues (
                Id TEXT NOT NULL PRIMARY KEY,
                CategoryId TEXT NOT NULL REFERENCES Categories(Id) ON DELETE CASCADE,
                Value INTEGER NOT NULL CHECK (Value IN (100, 200, 300, 400, 500)),
                Points INTEGER NOT NULL CHECK (Points BETWEEN 1 AND 1000000),
                Question TEXT NOT NULL CHECK (length(Question) <= 500),
                Answer TEXT NOT NULL CHECK (length(Answer) <= 500),
                Image TEXT NOT NULL,
                AnswerImage TEXT NOT NULL DEFAULT '',
                Used INTEGER NOT NULL CHECK (Used IN (0, 1)),
                UNIQUE (CategoryId, Value)
            );
            """;
        await schema.ExecuteNonQueryAsync();

        var playerColumns = connection.CreateCommand();
        playerColumns.CommandText = "PRAGMA table_info(Players);";
        var hasAvatar = false;
        var hasDoublePointsUsed = false;
        await using (var reader = await playerColumns.ExecuteReaderAsync())
        {
            while (await reader.ReadAsync())
            {
                if (reader.GetString(1).Equals("Avatar", StringComparison.OrdinalIgnoreCase))
                {
                    hasAvatar = true;
                }
                if (reader.GetString(1).Equals("DoublePointsUsed", StringComparison.OrdinalIgnoreCase))
                {
                    hasDoublePointsUsed = true;
                }
            }
        }
        if (!hasAvatar)
        {
            var migrate = connection.CreateCommand();
            migrate.CommandText = "ALTER TABLE Players ADD COLUMN Avatar TEXT NOT NULL DEFAULT 'woman-long';";
            await migrate.ExecuteNonQueryAsync();
        }
        if (!hasDoublePointsUsed)
        {
            var migrate = connection.CreateCommand();
            migrate.CommandText = "ALTER TABLE Players ADD COLUMN DoublePointsUsed INTEGER NOT NULL DEFAULT 0 CHECK (DoublePointsUsed IN (0, 1));";
            await migrate.ExecuteNonQueryAsync();
        }

        var columns = connection.CreateCommand();
        columns.CommandText = "PRAGMA table_info(Clues);";
        var hasAnswerImage = false;
        var hasPoints = false;
        await using (var reader = await columns.ExecuteReaderAsync())
        {
            while (await reader.ReadAsync())
            {
                if (reader.GetString(1).Equals("AnswerImage", StringComparison.OrdinalIgnoreCase))
                {
                    hasAnswerImage = true;
                }
                if (reader.GetString(1).Equals("Points", StringComparison.OrdinalIgnoreCase))
                {
                    hasPoints = true;
                }
            }
        }
        if (!hasAnswerImage)
        {
            var migrate = connection.CreateCommand();
            migrate.CommandText = "ALTER TABLE Clues ADD COLUMN AnswerImage TEXT NOT NULL DEFAULT '';";
            await migrate.ExecuteNonQueryAsync();
        }
        if (!hasPoints)
        {
            var migrate = connection.CreateCommand();
            migrate.CommandText = """
                ALTER TABLE Clues ADD COLUMN Points INTEGER NOT NULL DEFAULT 100 CHECK (Points BETWEEN 1 AND 1000000);
                UPDATE Clues SET Points = Value;
                """;
            await migrate.ExecuteNonQueryAsync();
        }

        var countCommand = connection.CreateCommand();
        countCommand.CommandText = "SELECT COUNT(*) FROM Categories;";
        var categoryCount = Convert.ToInt64(await countCommand.ExecuteScalarAsync());
        if (categoryCount > 0)
        {
            return;
        }

        GameState initialState;
        if (File.Exists(legacyJsonPath))
        {
            await using var stream = File.OpenRead(legacyJsonPath);
            initialState = await JsonSerializer.DeserializeAsync<GameState>(stream, jsonOptions)
                ?? throw new InvalidDataException($"Legacy game data at '{legacyJsonPath}' is empty.");
            if (initialState.Clues is not null)
            {
                foreach (var clue in initialState.Clues.Where(clue => clue.Points == -1))
                {
                    clue.Points = clue.Value;
                }
            }
        }
        else
        {
            initialState = GameStateFactory.CreateInitialGame();
        }

        var errors = GameValidation.Validate(initialState);
        if (errors.Count > 0)
        {
            throw new InvalidDataException($"Game data migration failed validation: {string.Join(" ", errors.Values.SelectMany(value => value))}");
        }

        await SaveAsync(initialState, CancellationToken.None);
    }

    public async Task<GameState> GetAsync(CancellationToken cancellationToken)
    {
        await gate.WaitAsync(cancellationToken);
        try
        {
            await using var connection = await OpenConnectionAsync(cancellationToken);
            var game = new GameState();

            var categories = connection.CreateCommand();
            categories.CommandText = "SELECT Id, Name FROM Categories ORDER BY SortOrder;";
            await using (var reader = await categories.ExecuteReaderAsync(cancellationToken))
            {
                while (await reader.ReadAsync(cancellationToken))
                {
                    game.Categories.Add(new GameCategory
                    {
                        Id = reader.GetString(0),
                        Name = reader.GetString(1)
                    });
                }
            }

            var players = connection.CreateCommand();
            players.CommandText = "SELECT Id, Name, Score, Avatar, DoublePointsUsed FROM Players ORDER BY SortOrder;";
            await using (var reader = await players.ExecuteReaderAsync(cancellationToken))
            {
                while (await reader.ReadAsync(cancellationToken))
                {
                    game.Players.Add(new GamePlayer
                    {
                        Id = reader.GetString(0),
                        Name = reader.GetString(1),
                        Score = reader.GetInt32(2),
                        Avatar = reader.GetString(3),
                        DoublePointsUsed = reader.GetBoolean(4)
                    });
                }
            }

            var clues = connection.CreateCommand();
            clues.CommandText = """
                SELECT Id, CategoryId, Value, Points, Question, Answer, Image, AnswerImage, Used
                FROM Clues
                ORDER BY (SELECT SortOrder FROM Categories WHERE Categories.Id = Clues.CategoryId), Value;
                """;
            await using (var reader = await clues.ExecuteReaderAsync(cancellationToken))
            {
                while (await reader.ReadAsync(cancellationToken))
                {
                    game.Clues.Add(new GameClue
                    {
                        Id = reader.GetString(0),
                        CategoryId = reader.GetString(1),
                        Value = reader.GetInt32(2),
                        Points = reader.GetInt32(3),
                        Question = reader.GetString(4),
                        Answer = reader.GetString(5),
                        Image = reader.GetString(6),
                        AnswerImage = reader.GetString(7),
                        Used = reader.GetBoolean(8)
                    });
                }
            }

            return game;
        }
        finally
        {
            gate.Release();
        }
    }

    public async Task SaveAsync(GameState game, CancellationToken cancellationToken)
    {
        await gate.WaitAsync(cancellationToken);
        try
        {
            await using var connection = await OpenConnectionAsync(cancellationToken);
            using var transaction = connection.BeginTransaction();

            var delete = connection.CreateCommand();
            delete.Transaction = transaction;
            delete.CommandText = "DELETE FROM Clues; DELETE FROM Categories; DELETE FROM Players;";
            await delete.ExecuteNonQueryAsync(cancellationToken);

            for (var index = 0; index < game.Categories.Count; index++)
            {
                var category = game.Categories[index];
                var insert = connection.CreateCommand();
                insert.Transaction = transaction;
                insert.CommandText = "INSERT INTO Categories (Id, Name, SortOrder) VALUES ($id, $name, $order);";
                insert.Parameters.AddWithValue("$id", category.Id);
                insert.Parameters.AddWithValue("$name", category.Name);
                insert.Parameters.AddWithValue("$order", index);
                await insert.ExecuteNonQueryAsync(cancellationToken);
            }

            for (var index = 0; index < game.Players.Count; index++)
            {
                var player = game.Players[index];
                var insert = connection.CreateCommand();
                insert.Transaction = transaction;
                insert.CommandText = "INSERT INTO Players (Id, Name, Score, Avatar, DoublePointsUsed, SortOrder) VALUES ($id, $name, $score, $avatar, $doublePointsUsed, $order);";
                insert.Parameters.AddWithValue("$id", player.Id);
                insert.Parameters.AddWithValue("$name", player.Name);
                insert.Parameters.AddWithValue("$score", player.Score);
                insert.Parameters.AddWithValue("$avatar", player.Avatar);
                insert.Parameters.AddWithValue("$doublePointsUsed", player.DoublePointsUsed);
                insert.Parameters.AddWithValue("$order", index);
                await insert.ExecuteNonQueryAsync(cancellationToken);
            }

            foreach (var clue in game.Clues)
            {
                var insert = connection.CreateCommand();
                insert.Transaction = transaction;
                insert.CommandText = """
                    INSERT INTO Clues (Id, CategoryId, Value, Points, Question, Answer, Image, AnswerImage, Used)
                    VALUES ($id, $categoryId, $value, $points, $question, $answer, $image, $answerImage, $used);
                    """;
                insert.Parameters.AddWithValue("$id", clue.Id);
                insert.Parameters.AddWithValue("$categoryId", clue.CategoryId);
                insert.Parameters.AddWithValue("$value", clue.Value);
                insert.Parameters.AddWithValue("$points", clue.Points);
                insert.Parameters.AddWithValue("$question", clue.Question);
                insert.Parameters.AddWithValue("$answer", clue.Answer);
                insert.Parameters.AddWithValue("$image", clue.Image);
                insert.Parameters.AddWithValue("$answerImage", clue.AnswerImage);
                insert.Parameters.AddWithValue("$used", clue.Used);
                await insert.ExecuteNonQueryAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
        }
        finally
        {
            gate.Release();
        }
    }

    private async Task<SqliteConnection> OpenConnectionAsync(CancellationToken cancellationToken)
    {
        var connection = new SqliteConnection(connectionString);
        await connection.OpenAsync(cancellationToken);
        return connection;
    }
}
