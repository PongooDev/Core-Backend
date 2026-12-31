import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { playlistImagePath } from "./playlistimages.js";

// The picture of Core's own default Battle Royale news: Epic's art of the season the asking build plays (pages.js). A host's
// own news keeps its own picture, or none.
//
// tile is the 2:1 picture of the news tile (5.30's AthenaNewsTile and 13.00's AthenaMOTDTile, both with a 1024x512 brush).
// screen is 11.30+'s message of the day, whose AthenaMOTDWidget draws CMSImage_SelectedNewsImage at a fixed 16:9 brush
// (3840x2160, bMatchImageSize false; 13.00's paks), so a 2:1 picture would be squeezed there: it gets a 16:9 cut.
// 🟡 7.00 to 11.21's tile and 11.30 to 12.61's screen weren't read, and are taken to be the same.
//
// Epic's launch tiles (playlist-images/) and the Season 5 picture (its battleroyalenews/v50 news, 256x256) are Epic's files.
// The others in season-news/ are cuts of Epic's pictures, each name ending in its own file's SHA-1: Seasons 6 and 8 from
// their 1920x1080 mode select pictures (subgameselect/), the 910x512 ones from the season's launch tile, 57 pixels off each side.
// - Season 5's goes to 5.0 to 5.21 alone: their news entry (AthenaNewsWidget) draws a picture at its own size. No 2:1 art of
//   the season was found for 5.30 to 5.41's tile.
// - Season 7's is its Ice King tile, as no launch picture of it was found.
// - Season 16's is the Zero Crisis Finale's tile, the event 16.00 opened with: no launch picture of the season was found either.
// - Seasons 1 to 4 have none: no picture of theirs was found that fits.
export const seasonNewsPath = "/content/api/season-news";
const seasonNewsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "season-news");
const newsTileBuild = 4305896; // 5.30

const launchTile = (name) => `${playlistImagePath}/${name}.jpg`;
const cut = (name) => `${seasonNewsPath}/${name}.jpg`;

export const seasonNewsImages = {
  5: { entry: `${seasonNewsPath}/BR04_MOTD_Season5Battlepass-256x256-8077ee7280a5607b29c1c6c8b69204b4c1a33afb.png` },
  6: { tile: cut("BR06_In-Game_Mode-Select-1024x512-acc24d4b5537c2f35d50b43ecaa1a1d3cbd01e18") },
  7: { tile: launchTile("BR07_ModeTile_WinterDeimos_Solo-1024x512-5c759fe60ec85988f35c729b5fb6a7993d8dbb58") },
  8: { tile: cut("BR08_Subgameselect_BPLaunch_Luxe.MasterKey-1024x512-81c99d704f56ad61c8b2feb94832076603ea50d3") },
  9: { tile: launchTile("09BR_Launch_ModeTiles_Solo-1024x512-c1a38086e8c8f154d656da1f2c779f68c6191c5e") },
  10: { tile: launchTile("10BR_Launch_ModeTiles_Solo-1024x512-6daf5706c1dbd9ce8c3e957933054a821a266927") },
  11: { tile: launchTile("11BR_Launch_ModeTiles_Solo-1024x512-867508f824d65b998c1e11180306eeb720b1aa11"),
    screen: cut("11BR_Launch_ModeTiles_Solo-910x512-4e0f66ecb096763a52ee646d875a2bb416348c2f") },
  12: { tile: launchTile("12BR_Launch_ModeTiles_Solo-1024x512-460d72f663f55867b48e312ff081f7ade9566985"),
    screen: cut("12BR_Launch_ModeTiles_Solo-910x512-3345169b7e2e1f14fa7cf99a249fd53b21ee3357") },
  13: { tile: launchTile("13BR_BPLaunch_In-Game_ModeTile_Solo-1024x512-595744b94ff3c61525537e64a8b217cefef45033"),
    screen: cut("13BR_BPLaunch_In-Game_ModeTile_Solo-910x512-47c25e28742048e1d918d4e53d2f19994d94b441") },
  14: { tile: launchTile("14BR_Launch_ModeTiles_Solo-1024x512-b0b74cd6fcedbdc5953710b5d539739eb889fd00"),
    screen: cut("14BR_Launch_ModeTiles_Solo-910x512-dbd0c16e0aa910d3a07d7b4b1f3ff7c585465837") },
  15: { tile: launchTile("15BR_Launch_ModeTiles_Solo-1024x512-c6425e9ea8aa2339a48e7d45267c4ccaa3ab3427") },
  16: { tile: `${playlistImagePath}/16BR_YogurtEvent_PlaylistTile-1024x512-7b21cd35971c2772107157be75517b8b83aa9706.png`,
    screen: cut("16BR_YogurtEvent_PlaylistTile-910x512-032d7a4a701f768aaaa3a31b5c1a56052925d3d7") }
};

// { tile, screen } as URLs on origin, "" for none.
export function seasonNewsImagesFor(season, changelist, origin = undefined) {
  const { entry = "", tile = "", screen = tile } = seasonNewsImages[season] ?? {};
  const url = (value) => (value ? `${origin ?? ""}${value}` : "");
  return Number(changelist) >= newsTileBuild ? { tile: url(tile), screen: url(screen) } : { tile: url(entry), screen: "" };
}

const seasonNewsFiles = new Set(fs.readdirSync(seasonNewsDir).filter((name) => /\.(png|jpg)$/.test(name)));
export function serveSeasonNewsImage(req, res) {
  const name = String(req.params.name ?? "");
  if (!seasonNewsFiles.has(name)) return res.status(404).end();
  res.setHeader("Content-Type", name.endsWith(".png") ? "image/png" : "image/jpeg");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.send(fs.readFileSync(path.join(seasonNewsDir, name)));
}
