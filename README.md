# The Collector

Log your retro games and check whether you already own one. Works offline and installs to a phone's home screen.

## Run it

```
npm install
npm run dev
```

`npm test` runs the tests. `npm run build` type-checks and writes the finished site to `dist/`.

## Where things are

- `src/match.ts`: decides whether what you typed matches a game you own
- `src/games.ts`: the game record, the console list and sorting
- `src/db.ts`: storage in the browser (IndexedDB) and merging a restored backup
- `src/backup.ts`: the backup file format
- `src/App.tsx`, `src/GameForm.tsx`, `src/BackupPanel.tsx`: the screens

Games are stored only in the browser they were added in. Each web address has its own separate collection, so use
Save a backup and Restore a backup to move games between devices or addresses.

## Publishing

Every push to `main` runs the tests and publishes the app to https://v0id12.github.io/the-collector/
