// The mode screen's order while All game modes is on (Core-Backend #591).
//
// How the client lists its tiles (8.51 to 14.60, UFortAthenaMatchmakingOptions; 14.20 0x57A0AA0; its body in 13.40
// at 0x553F296, 12.00 0x48DADB6, 10.40 0x3A46CF6, 8.51 0x34FE46B): it takes every playlist FrontEndPlaylistData turns on, sorted by
// DisplayPriority, lowest first (14.20 0x2690CB0, its sort 0x2684BD0: not a stable one, so two equal priorities have no order),
// and puts each in the row PlaylistAccess's CategoryIndex names: 0 StandardGameModeBox, 1 LTMGameModeBox, 2
// LTMGameModeBox2, any other number no row at all. -1, the client's value for an entry without one, is the first row for
// a default playlist (bIsDefaultPlaylist) and the second for the rest. The third row's box is hidden while it is empty.
// The shipped lists have 0 for Solo, Duos, Squads, Team Rumble and Party Royale and 1 for Playground and Creative (13.00
// and 13.20 DefaultGame.ini); nothing shipped uses 2, and which modes Epic's hotfixes put there isn't recorded.
// 5.41, 6.00 and 7.40 have the first two boxes only. 8.51 is the first build seen with the third; 8.00 to 8.50 weren't at
// hand, so they get the order alone.
export const playlistRowsBuild = 6165369;

// The game modes that stay from season to season, in the order of their row. Playlist_Respawn_24 is the default Team Rumble.
const lastingPlaylists = ["Playlist_Playground", "Playlist_BattleLab", "Playlist_BattleLab_Fortnitemares_MinFog",
  "Playlist_BattleLab_Fortnitemares_MedFog", "Playlist_BattleLab_Fortnitemares_MaxFog", "Playlist_PlaygroundV2", "Playlist_Papaya", "Playlist_Respawn_24", "Playlist_Tutorial_1"];
const lower = (value) => String(value ?? "").toLowerCase();
const lastingRank = new Map(lastingPlaylists.map((name, index) => [lower(name), index]));
const isLastingPlaylist = (playlistName) => lastingRank.has(lower(playlistName));

const sizeOfWord = { solo: 1, solos: 1, duo: 2, duos: 2, trio: 3, trios: 3, squad: 4, squads: 4 };
const sizeWords = /\b(?:\d+\s?v\s?\d+|\d+x\d+|teams of \d+|\d+s|solos?|duos?|trios?|squads?|v\d+)\b/g;
const tidy = (text) => text.replace(/\s+/g, " ").trim();
const withoutSizes = (text) => tidy(tidy(text.replace(sizeWords, " ")).replace(/ \d+$/, ""));

// What a mode's name (its playlist's UIDisplayName, with Core's season in brackets) says it is: {head, sub}, without its
// team size: "50v50 Solid Gold" and "Solid Gold (Winterfest, Duos)" are {head: "solid gold"}, "Team Rumble: Siphon"
// {head: "team rumble", sub: "siphon"}. A name that is only a size ("Teams of 33") stays whole.
function titleOf(name) {
  const plain = tidy(lower(name).replace(/\([^)]*\)/g, " ").replace(/[!'’#]/g, "").replace(/^the /, ""));
  const [head, sub = ""] = plain.split(":").map(withoutSizes);
  return head || sub ? { head: head || sub, sub: head ? sub : "" } : { head: plain, sub: "" };
}

// The part of a PlaylistName its variants share: Playlist_Bling_Solo's "bling", Playlist_Nitrogen12_Duos's "nitrogen". None for
// one that starts with a number (Playlist_50v50HE), and none for "respawn", which is a rule (Team Rumble, Payback!), not a mode.
const stemOf = (playlistName) => {
  const stem = /^playlist_([a-z]+)/.exec(lower(playlistName))?.[1] ?? null;
  return stem === "respawn" ? null : stem;
};

// Solo, Duos, Trios and Squads by the PlaylistName, then the bigger teams by their size ("2 Teams × 32").
function sizeRankOf({ playlistName, name, teams }) {
  const words = [...String(playlistName ?? "").split("_"), ...(/\(([^)]*)\)/.exec(name ?? "")?.[1].split(/[^a-z]+/i) ?? [])];
  const word = words.map(lower).find((part) => Object.hasOwn(sizeOfWord, part));
  return word ? sizeOfWord[word] : Number(/×\s*(\d+)/.exec(teams ?? "")?.[1] ?? 0);
}

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// The modes ({playlistName, name, teams}: LTMs of events/ltms.js) in order: the lasting ones, then the others by family,
// the families by name. Two modes are one family when their names say the same mode, when their PlaylistNames share a
// stem, or when one is another's variant ("Team Rumble: Siphon" goes with Siphon, as "Team Rumble: Lava" with Floor is
// Lava). Spy Games' Operations are one family by their first word alone: Operation: Knockout
// (Playlist_Cobalt_Squads_P_Respawn) goes with Dropzone, Infiltration and Payload, not with 13.40's Knockout or Marvel
// Knockout (Playlist_Cobalt_HT_*), and Knockout: Shuffle isn't one of 15.10's Snowdown Shuffle. In a family each mode's own sizes are together, Solo to the biggest, the mode most of
// the family is first.
export function orderPlaylists(modes) {
  const entries = modes.map((mode, index) => ({ mode, index, ...titleOf(mode.name), stem: stemOf(mode.playlistName), size: sizeRankOf(mode) }));
  const lasting = entries.filter(({ mode }) => isLastingPlaylist(mode.playlistName))
    .sort((a, b) => lastingRank.get(lower(a.mode.playlistName)) - lastingRank.get(lower(b.mode.playlistName)) || a.index - b.index);
  const others = entries.filter(({ mode }) => !isLastingPlaylist(mode.playlistName));

  const parents = new Map();
  const rootOf = (key) => {
    let root = key;
    while (parents.has(root)) root = parents.get(root);
    return root;
  };
  const join = (a, b) => {
    const [from, to] = [rootOf(a), rootOf(b)];
    if (from !== to) parents.set(from, to);
  };
  const heads = [...new Set(others.map(({ head }) => head))].sort(byText);
  const isOperation = ({ head }) => head === "operation";
  for (const entry of others) {
    const own = entry.sub && entry.sub !== "shuffle" && !isOperation(entry) && (heads.find((head) => head === entry.sub) ?? heads.find((head) => head.endsWith(` ${entry.sub}`)));
    entry.key = `title ${own || entry.head}`;
    entry.title = tidy(`${entry.head} ${entry.sub}`);
  }
  for (const entry of others) if (entry.stem && !isOperation(entry)) join(entry.key, `stem ${entry.stem}`);

  const families = new Map();
  for (const entry of others) {
    const root = rootOf(entry.key);
    if (!families.has(root)) families.set(root, []);
    families.get(root).push(entry);
  }
  const sorted = [...families.values()].map((members) => {
    const count = (title) => members.filter((member) => member.title === title).length;
    const titles = [...new Set(members.map(({ title }) => title))].sort((a, b) => count(b) - count(a) || byText(a, b));
    members.sort((a, b) => titles.indexOf(a.title) - titles.indexOf(b.title) || a.size - b.size || a.index - b.index);
    return { name: titles[0], members };
  }).sort((a, b) => byText(a.name, b.name));
  return [...lasting, ...sorted.flatMap(({ members }) => members)].map(({ mode }) => mode);
}

// The arranged screen's {priority, category} of each mode, by PlaylistName: the default modes first (Trios among them), the
// lasting modes from 10 in the second row, the rest from 100 in the third, past the tournaments' own 50 to 55
// (services/fortnite/cloudstorage.js).
export const arrangedDefaults = { Playlist_DefaultSolo: 0, Playlist_DefaultDuo: 1, Playlist_Trios: 2, Playlist_DefaultSquad: 3 };
export function arrangePlaylists(modes) {
  let lasting = 10;
  let limited = 100;
  return new Map(orderPlaylists(modes).map(({ playlistName }) => [playlistName, Object.hasOwn(arrangedDefaults, playlistName)
    ? { priority: arrangedDefaults[playlistName], category: 0 }
    : isLastingPlaylist(playlistName) ? { priority: lasting++, category: 1 } : { priority: limited++, category: 2 }]));
}
