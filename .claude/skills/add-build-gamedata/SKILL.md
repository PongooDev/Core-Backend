---
name: add-build-gamedata
description: Use when Core-Backend must serve a new Fortnite build (a new-build bring-up) or a build's game data is wrong - extracting gamedata/<CL> with the extractor and overlay tool, the version name and release date, the build's events, LTMs, shop and MCP commands, and its build test file.
---

# Add a build's game data

Depth: `docs/agents/gamedata.md`, `docs/agents/versions-and-calendar.md`, `docs/agents/mcp-commands.md`.

**Never** print, paste, log, write to a file or commit a pak AES key. If the extraction can't run without the key
appearing in output, stop and write it in `D:\CoreWork\HANDOFF.md` for the owner.

1. Read `D:\CoreWork\HANDOFF.md`; run `project_status` for the build folder, CL, UE version and SDK.
2. Worktree from `origin/main` under `D:\CoreWork` (see AGENTS.md section 5), `npm.cmd ci`.
3. Extract Cert and the new build with the same extractor into scratch folders under `D:\CoreWork` (never into the
   build folder):
   ```
   dotnet run -c Release --project tools/extractor -- "<Cert build folder>" <aes key> <scratch>\cert
   dotnet run -c Release --project tools/extractor -- "<build folder>" <aes key> <scratch>\<CL>
   node tools/overlay/overlay.mjs <scratch>\cert <scratch>\<CL> <CL>
   ```
   Commit the `gamedata/index/` files it writes too (`docs/agents/gamedata.md`).
   A new UE version needs its mapping in `tools/extractor` first.
4. `src/builds/detect.js`: add the CL to `buildVersions` (the name Core-Launcher's `KnownBuilds` uses) and to
   `buildReleases` (release day, UTC) when its season's events are dated; extend the season comment.
5. Patch notes of the update: for each feature the backend serves (events and calendar flags, LTMs and their
   playlists, the shop, Battle Pass, quests), check the build's paks (fmodel MCP) and add it in `src/events/` or
   `src/store/`, served only to builds whose paks have it.
6. **Item shop history (required, every build).** `docs/agents/gamedata.md`, "The season's item shop history":
   - a build of a new season: first `node tools/itemshop/itemshop.mjs read <season>` if
     `tools/itemshop/raw/season<N>.json` isn't there yet, and the season in `src/store/itemshop.js`;
   - every build: `node tools/itemshop/itemshop.mjs make <season> <CL>`, and commit the items it adds. Say in the report
     which were added and which still wait for a later build.
   - **Epic bundles (the admin Custom Shop's "Add Epic Bundle", Core-Backend #570).** `make` prints "Bundles
     src/store/epicbundles.json lacks": add each to that file (contents from the Fortnite Wiki's bundle page, item ids as the
     build's data spells them; price from the history page, regularPrice the struck-through one), or put a name that is no
     V-Bucks bundle in its notListed with the reason. firstBuild is the first build whose extractor log lists the bundle's
     `DA_Featured_<name>Bundle` under "Display assets matched to no one cosmetic" (displayAsset is that name), else the
     build live on the day it was first sold. Also check that log for a new `DA_Featured_*Bundle` the shop list doesn't name.
     `tests/admin-shop-bundles.test.js` fails while a raw list names a bundle the file lacks.
7. New or changed MCP commands: diff the `UFortMcpProfile*` functions in the new SDK against the previous build's;
   add handlers for missing ones (`docs/agents/mcp-commands.md`).
8. `tests/build<ver>.test.js`, modelled on the previous build's: version, `dataBuild`, allowed builds, season, key
   cosmetics, quests, events, LTMs, shop. Assert the previous build is unchanged where you touched shared code.
9. `node --test tests/build<ver>.test.js tests/build<previous>.test.js tests/evening.test.js tests/itemshop-history.test.js tests/admin-shop-bundles.test.js`, then `npm.cmd test` once.
10. README status table and `.github/ISSUE_TEMPLATE/bug_report.yml` build dropdown, if the bring-up's promotion step
   hasn't done them.
11. Run `pre-commit-review`, commit only your paths (the pre-commit hook runs; never `--no-verify`; the per-build
    `upgrades.json` is exempt from its 5 MB limit), rebase on `origin/main`, push.
12. Restart the owner's 5595 backend on the new main: `restart_backend` (core MCP), else the `restart-live-backend`
    skill.

Done when: the new build's test file passes, the season's item shop history has the items this build adds (step 6;
`tests/itemshop-history.test.js` fails without it), the touched tests pass (don't wait for the push's CI run; the coordinator checks it), 5595 runs the new main, and the report lists
which patch-note features are served, which aren't, and what was only checked statically.
