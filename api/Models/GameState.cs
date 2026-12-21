namespace Jeopardy.Api.Models;

public sealed class GameState
{
    public List<GameCategory> Categories { get; set; } = [];
    public List<GamePlayer> Players { get; set; } = [];
    public List<GameClue> Clues { get; set; } = [];
}

public sealed class GameCategory
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
}

public sealed class GamePlayer
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public int Score { get; set; }
    public string Avatar { get; set; } = "woman-long";
    public bool DoublePointsUsed { get; set; }
}

public sealed class GameClue
{
    public string Id { get; set; } = "";
    public string CategoryId { get; set; } = "";
    public int Value { get; set; }
    public int Points { get; set; } = -1;
    public string Question { get; set; } = "";
    public string Answer { get; set; } = "";
    public string Image { get; set; } = "";
    public string AnswerImage { get; set; } = "";
    public bool Used { get; set; }
}

public static class GameStateFactory
{
    public static GameState CreateInitialGame()
    {
        var names = new[] { "Natur", "Historie", "Vitenskap", "Kultur", "Geografi" };
        var categories = names.Select(name => new GameCategory
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = name
        }).ToList();
        var values = new[] { 100, 200, 300, 400, 500 };
        var clues = categories.SelectMany(category => values.Select(value => new GameClue
        {
            Id = Guid.NewGuid().ToString("N"),
            CategoryId = category.Id,
            Value = value,
            Points = value,
            Question = $"Skriv inn spørsmål for {value} poeng",
            Answer = "",
            Image = "",
            Used = false
        })).ToList();

        return new GameState { Categories = categories, Clues = clues };
    }
}
