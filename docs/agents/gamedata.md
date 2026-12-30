# Game data per build (gamedata/)

## Layout

- `gamedata/<name>.json`: **Cert's** data, extracted from Fortnite 1.1 (CL-3532353, `certBuild` in
  `src/builds/detect.js`). Every build starts from these.
- `gamedata/<CL>/<name>.json`: a build's **overlay**: only the files whose data differs from Cert's, each stored as the
  merge patch that turns Cert's file into that build's (`src/gamedata/patch.js`). Example: `gamedata/4727874/` is 7.20.
- `src/gamedata/read.js` decides which data a request gets:
  - a build with its own folder gets Cert's data with its overlay applied;
  - a build listed in `laterData` (builds whose paks Core has no copy of, such as 4.4.0, 4.4.1, 4.5.0, 5.0.0, 5.10.0,
    6.00.0, 6.01.0, 6.02.0) plays on the later build of the same update;
  - any other build gets the closest **earlier** build that has a folder (data only moves forward);
  - a request with no CL, or older than Cert, gets Cert's.
- Some names always read as Cert's whatever the build (tests check no overlay has one). `theaters.json` isn't
  extracted (`tools/theaters`) and is the same for every build.

The files (details in `tools/extractor/README.md`): `quests.json`, `items.json`, `athena.json` (Battle Royale
cosmetics, display assets, quests, season levels and Battle Pass, from 1.8), `world.json`, `dailyrewards.json`,
`homebasenodes.json`, `squads.json`, `banners.json`, `characters.json`, `cardpacks.json`, `objectivestats.json`,
`fabricator.json`, `collectionbook.json`, `inventory.json`, `upgrades.json`, `research.json`, `accountlevels.json`,
`alterations.json`, `expeditions.json`, `transmog.json`.

## Making a build's data

The extractor reads a build's paks with CUE4Parse; the overlay tool diffs it against Cert's extraction.

```
dotnet run -c Release --project tools/extractor -- "<Cert build folder>" <aes key> <cert output folder>
dotnet run -c Release --project tools/extractor -- "<build folder>" <aes key> <build output folder> [<UE version string>]
node tools/overlay/overlay.mjs <cert output folder> <build output folder> <CL>
```

- The overlay tool also writes `gamedata/index/<CL>.json` for every build: what a backend start needs of all of them
  (`src/gamedata/buildindex.js`). Commit those it changed with the data. After changing a data file any other way, or
  `templateIds` in `src/gamedata/templates.js`, run `node tools/overlay/buildindex.mjs`; `tests/buildindex.test.js` checks it.
- The engine version and CL come from the build's `Engine/Build/Build.version`; a build without one takes them as
  the fourth argument in its User-Agent form (`4.19.0-3790078+++Fortnite+Release-Cert`).
- **AES keys:** the extractor needs the build's pak key. **Never** print, paste into chat, log, write to a file or
  commit a key, and never put one in a commit message or issue. If you can't run the extraction without the key
  appearing in output, stop and leave the extraction to the owner (write it in `D:\CoreWork\HANDOFF.md`).
- Both builds must be extracted by the same extractor version, so only the build's own differences land in the
  overlay. Extraction output goes in your scratch folder under `D:\CoreWork`, never in a build folder.
- Read only from the installed build folders; never copy or change them.
- A new UE version needs its mapping in the extractor (`Program.cs`) first.

## After adding a build's data

1. `src/builds/detect.js`: the CL in `buildVersions` (as Core-Launcher's `KnownBuilds` names it), its release date in
   `buildReleases` where the season's events are dated, and the season comment.
2. `src/gamedata/read.js`: a `laterData` entry only for a build whose paks Core has no copy of.
3. `tests/build<ver>.test.js`, following the previous build's file: `versionOf`, `dataBuild` (on its own data),
   allowed builds, the season, key cosmetics, quests and events of the update (patch notes), the item shop.
4. **The season's item shop history** (required, below): `node tools/itemshop/itemshop.mjs make <season> <CL>`.
5. Patch-note features that need the backend: events and their calendar flags (`src/events/`), LTMs
   (`src/events/ltms.js`), new MCP commands (`docs/agents/mcp-commands.md`), shop and Battle Pass.
6. Run the new test file and the previous build's, then `npm.cmd test` once.

## The season's item shop history

`src/store/itemshop-season<N>.json` is Epic's shop of each day of a season, which the backend replays. It is in the
repo whole: nothing is asked of an outside site at runtime, nor for a new build of a season already read.
`tools/itemshop/itemshop.mjs` makes it in two steps (its header has the details):

1. **A new season, once:** `node tools/itemshop/itemshop.mjs read <season>` reads the Fortnite Wiki's Item Shop History
   pages into `tools/itemshop/raw/season<N>.json`: everything the pages list, also what no build's data has yet. The
   season's dates go in `tools/itemshop/rules.mjs` first. Skip it if the raw list is there. Then add the season
   to `seasonHistories` and `anchoredSeasons` in `src/store/itemshop.js`.
2. **Every new build:** `node tools/itemshop/itemshop.mjs make <season> <CL>`, after `gamedata/<CL>` is made. It works
   offline, adds the items the build's data is the first to have, and lists those it added and those still waiting.
   Commit the changed file, and extend the season's part of the comment in `src/store/itemshop.js`.

In the list of those waiting, look for items the build does have under another name (a placeholder such as `Set_01_AA`,
a bundle): they need a line in `rules.mjs` (`names`, `bundles`), and a day whose shop changed with the update needs one in
the season's `updates`. The tool never takes away or reprices what is served: it stops and names the offers (one that is really wrong is taken out of the file by hand first).
From 28 January 2020 the wiki's pages give no prices: an item takes its last known one, else its rarity's.

`make` also prints the bundles the raw list names that `src/store/epicbundles.json` (the admin Custom Shop's Epic bundles)
lacks. Add each there, or to its `notListed` with the reason; the add-build-gamedata skill has the fields and where
firstBuild comes from, and `tests/admin-shop-bundles.test.js` fails until it is done.

Seasons 1 to 10 are finished and were made by earlier scripts: don't run `make` on them. Their raw lists are a record.

## Rules

- Data comes from the build's own paks. Don't copy another build's data across because it "should be the same";
  if two builds really have identical data, say how it was checked.
- Keep the extractor's notes in its README current when it learns a new shape.
- Game data that a gameserver needs at runtime (loot tables, server-only Blueprints) isn't here: that is
  Core-ServerAssets' paks.
