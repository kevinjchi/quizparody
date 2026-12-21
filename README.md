# Quizparody

Et Jeopardy-lignende quizspill med React/TypeScript i klienten og ASP.NET Core i backend.
Spillere, poeng, kategorier og luker lagres i SQLite-databasen `api/data/jeopardy.db`.
Hvis `api/data/game.json` finnes når databasen opprettes første gang, importeres dataene automatisk.
Julepynten kan slås av og på med **Juletema**. Valget lagres i nettleseren på enheten.

## Datamodell

- `Categories`: kategori-ID, navn og visningsrekkefølge.
- `Players`: spiller-ID, navn, poengsum, avatar, status for om spillerens engangs-dobbelpoeng er brukt, og visningsrekkefølge.
- `Clues`: luke-ID, kategori, brettplassering, poengverdi ved riktig svar, spørsmål, fasit, separate bilder for spørsmål og fasit, og brukt-status.
- En luke tilhører én kategori. SQLite håndhever fremmednøkkel, unike luker per kategori/poengverdi og gyldige poengverdier.

## Kjør lokalt

Krev Node.js og .NET 10 SDK.

1. Start API-et fra prosjektroten:

   ```powershell
   dotnet run --project api --urls http://localhost:5080
   ```

2. Installer klientavhengighetene én gang, og start React-utviklingsserveren:

   ```powershell
   cd client
   npm install
   npm run dev
   ```

3. Åpne URL-en Vite skriver ut, vanligvis `http://localhost:5173`.

Vite videresender `/api`-kall til backend på port 5080.
Begge serverne må kjøre mens spillet brukes. Start API-et på nytt etter endringer i backend;
eksisterende databaser oppgraderes automatisk ved oppstart.
