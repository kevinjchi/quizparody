using System.Text.Json;
using System.Text.Json.Serialization;
using Jeopardy.Api.Data;
using Jeopardy.Api.Models;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options =>
    options.Limits.MaxRequestBodySize = 256 * 1024 * 1024);
var app = builder.Build();

var dataDirectory = Path.Combine(app.Environment.ContentRootPath, "data");
var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web)
{
    UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
};
var store = new GameStore(
    Path.Combine(dataDirectory, "jeopardy.db"),
    Path.Combine(dataDirectory, "game.json"),
    jsonOptions);
await store.InitializeAsync();

app.MapGet("/api/game", async (CancellationToken cancellationToken) =>
    Results.Ok(await store.GetAsync(cancellationToken)));

app.MapPut("/api/game", async (GameState game, CancellationToken cancellationToken) =>
{
    var errors = GameValidation.Validate(game);
    if (errors.Count > 0)
    {
        return Results.ValidationProblem(errors);
    }

    await store.SaveAsync(game, cancellationToken);
    return Results.Ok(game);
});

app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));

app.Run();
