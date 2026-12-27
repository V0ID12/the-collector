# The Collector

Log your retro games, keep a wishlist, and check whether you already own a game. Works offline and installs to a phone's home screen.

## Run it

```
npm install
npm run dev
```

`npm test` runs the tests. `npm run build` type-checks and writes the finished site to `dist/`.

## Where things are

- `src/match.ts`: decides whether what you typed matches a game you own
- `src/verdict.ts`: words the answer: you have it, it's on your wishlist, or neither
- `src/games.ts`: the game record, the console list and sorting
- `src/db.ts`: storage in the browser (IndexedDB) and merging a restored backup
- `src/backup.ts`: the backup file format
- `src/prices.ts`, `src/PriceList.tsx`: the Prices tab, which lists the games to check first, and `src/PriceRun.tsx`: pricing
  games one after another
- `src/stats.ts`, `src/StatsPage.tsx`, `src/ValueChart.tsx`: the Stats tab. The app keeps one total for each day something
  changed, starting from the first day it ran with this feature
- `src/spares.ts`, `src/SpareList.tsx`: the Spares list of games owned more than once
- `src/checklist.ts`, `src/QuickAdd.tsx`: Quick add, for ticking off many games at once
- `src/priceFile.ts`: price files, which update many prices at once and nothing else
- `src/reminder.ts`: when to remind that games aren't backed up
- `src/App.tsx`, `src/GameForm.tsx`, `src/BackupPanel.tsx`: the screens. Backups are in the menu at the top right
- `src/GameGrid.tsx`, `src/GameList.tsx`: your games as box art or as a list, and `src/GamePage.tsx`: the page for one game
- `src/saveCovers.ts`, `src/CoverPanel.tsx`: saving all the box art at once, from the menu
- `src/TabBar.tsx`, `src/Drawer.tsx`: the tabs at the bottom, and the panel that the menu and Add open in

Games are stored only in the browser they were added in. Each web address has its own separate collection, so use
Save a backup and Restore a backup to move games between devices or addresses.

## Covers and prices

- Box art comes from the [libretro-thumbnails](https://github.com/libretro-thumbnails/libretro-thumbnails) project. `public/covers`
  holds only the list of names; pictures are downloaded once by the browser, shrunk, and kept for offline use.
  Refresh the lists with `GITHUB_TOKEN=$(gh auth token) node scripts/build-covers.mjs`.
- The same lists supply the title suggestions (`src/suggest.ts`). The app saves them on the device for offline use.
- What you paid is only ever typed in by hand. The Stats tab compares it with the value for games that have both.
- Values are typed in by hand, loaded from a price file, or restored from a backup. The app links to PriceCharting and
  eBay but doesn't read prices from them. `scripts/build-prices.mjs` makes a price file from a list of prices.

## Publishing

Every push to `main` runs the tests and publishes the app to https://v0id12.github.io/the-collector/
