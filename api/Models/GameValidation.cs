namespace Jeopardy.Api.Models;

public static class GameValidation
{
    private static readonly int[] Values = [100, 200, 300, 400, 500];
    private static readonly HashSet<string> AvatarIds = [
        "woman-long", "woman-curly", "woman-bob", "woman-blonde", "man-bald-moustache",
        "man-short", "man-beard", "person-glasses", "person-gray"
    ];
    private const int MaxImageLength = 2_800_000;

    public static Dictionary<string, string[]> Validate(GameState? game)
    {
        var errors = new Dictionary<string, string[]>();
        if (game is null)
        {
            errors["game"] = ["Spilldata mangler."];
            return errors;
        }

        if (game.Categories is null || game.Categories.Count is < 1 or > 8)
        {
            errors["categories"] = ["Spillet må ha mellom én og åtte kategorier."];
        }
        else
        {
            AddIfInvalid(errors, "categories", game.Categories.Any(c =>
                string.IsNullOrWhiteSpace(c.Id) || string.IsNullOrWhiteSpace(c.Name) || c.Name.Length > 32),
                "Hver kategori må ha en ID og et navn på maksimalt 32 tegn.");
            AddIfInvalid(errors, "categories", game.Categories.Select(c => c.Id).Distinct().Count() != game.Categories.Count,
                "Kategori-ID-er må være unike.");
        }

        if (game.Players is null || game.Players.Count > 64)
        {
            errors["players"] = ["Spillerlisten er ugyldig eller inneholder for mange spillere."];
        }
        else
        {
            AddIfInvalid(errors, "players", game.Players.Any(p =>
                string.IsNullOrWhiteSpace(p.Id) || string.IsNullOrWhiteSpace(p.Name) || p.Name.Length > 24 ||
                !AvatarIds.Contains(p.Avatar)),
                "Hver spiller må ha en ID, et gyldig avatarvalg og et navn på maksimalt 24 tegn.");
            AddIfInvalid(errors, "players", game.Players.Select(p => p.Id).Distinct().Count() != game.Players.Count,
                "Spiller-ID-er må være unike.");
        }

        if (game.Clues is null || game.Categories is null || game.Clues.Count != game.Categories.Count * Values.Length)
        {
            errors["clues"] = ["Hver kategori må ha nøyaktig fem luker."];
        }
        else
        {
            var categoryIds = game.Categories.Select(c => c.Id).ToHashSet();
            AddIfInvalid(errors, "clues", game.Clues.Any(c =>
                string.IsNullOrWhiteSpace(c.Id) ||
                !categoryIds.Contains(c.CategoryId) ||
                !Values.Contains(c.Value) ||
                c.Points is < 1 or > 1_000_000 ||
                c.Question is null || c.Question.Length > 500 ||
                c.Answer is null || c.Answer.Length > 500 ||
                c.Image is null || c.Image.Length > MaxImageLength ||
                c.AnswerImage is null || c.AnswerImage.Length > MaxImageLength),
                "En luke har ugyldige data. Poengverdien må være mellom 1 og 1 000 000, spørsmål og fasit kan være maksimalt 500 tegn, og bilder maksimalt 2 MB.");
            AddIfInvalid(errors, "clues", game.Clues.Select(c => c.Id).Distinct().Count() != game.Clues.Count,
                "Luke-ID-er må være unike.");
            AddIfInvalid(errors, "clues", game.Categories.Any(category =>
                !Values.Order().SequenceEqual(game.Clues
                    .Where(clue => clue.CategoryId == category.Id)
                    .Select(clue => clue.Value)
                    .Order())),
                "Hver kategori må inneholde én luke for hver poengverdi.");
        }

        return errors;
    }

    private static void AddIfInvalid(Dictionary<string, string[]> errors, string key, bool invalid, string message)
    {
        if (invalid)
        {
            errors.TryAdd(key, [message]);
        }
    }
}
