// What an admin on another device may see and change. This PC is always the whole admin; another device has the role of the
// credential it signed in with. 🟡 Core's own.
//
// A role names areas of the panel, each "view" or "edit" (which includes view); an area it leaves out is closed to it. Every
// admin route has a rule here, and one without a rule is refused to every role: a new route is this PC's alone until it is
// listed (tests/admin-roles.test.js names the ones that aren't).
//
// Never on another device, whatever the role: files (backups, island files, pictures and attachments), who may connect or
// host (remote access, hosting IPs, registration), players' passwords and emails, cheats, and the credentials and roles
// themselves. Starting servers is the launcher's, which has no route here.
//
// "owner" is what every credential was before roles existed, and what a Docker host's first one (bootstrap.js) still is:
// the panel as on this PC, minus what routes.js keeps to this PC. It isn't offered for a new credential.
export const ownerRole = "owner";

export const areas = [
  { id: "players", name: "Players", detail: "Items, V-Bucks, levels and lockers" },
  { id: "moderation", name: "Kicks and bans", detail: "Log out, ban and unban players" },
  { id: "matches", name: "Matches", detail: "Running matches; ending one" },
  { id: "matchmaking", name: "Matchmaking and bots", detail: "Game modes, timing, bots and rewards" },
  { id: "shop", name: "Item shop", detail: "The shop, gifting, V-Bucks packs and creators" },
  { id: "codes", name: "Codes", detail: "Redeem, purchase and friend codes" },
  { id: "events", name: "Seasons and events", detail: "Events, Battle Pass and challenges" },
  { id: "tournaments", name: "Tournaments and Arena", detail: "Cups, scoring and Arena" },
  { id: "news", name: "News", detail: "News, notices and mode pictures" },
  { id: "creative", name: "Creative islands", detail: "Players' islands and published ones" },
  { id: "reports", name: "Player reports", detail: "What players reported" },
  { id: "logs", name: "Logs", detail: "The backend's and the servers' logs, without addresses", viewOnly: true },
  { id: "settings", name: "Gameplay settings", detail: "Item pictures, building limits and the like" }
];
const areaIds = new Set(areas.map(({ id }) => id));
const every = (level) => Object.fromEntries(areas.map(({ id, viewOnly }) => [id, viewOnly ? "view" : level]));

export const builtInRoles = [
  { id: "viewer", name: "Viewer", builtIn: true, areas: every("view") },
  { id: "helper", name: "Helper", builtIn: true, areas: { ...every("view"), players: "edit", moderation: "edit", matches: "edit", matchmaking: "edit" } },
  { id: "manager", name: "Manager", builtIn: true, areas: every("edit") }
];
export const defaultRole = "helper";
export const maxRoles = 20;

// A custom role's areas from what was sent, or an Error with the reason.
export function roleAreas(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("A role needs its areas: { area: \"view\" or \"edit\" }");
  const kept = {};
  for (const [area, level] of Object.entries(value)) {
    if (!areaIds.has(area)) throw new Error(`Unknown area ${area.slice(0, 40)}`);
    if (level === null || level === "none") continue;
    if (level !== "view" && level !== "edit") throw new Error(`${area} must be "view", "edit" or "none"`);
    kept[area] = areas.find(({ id }) => id === area).viewOnly ? "view" : level;
  }
  return kept;
}

export function roleName(value) {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length < 2 || name.length > 32) throw new Error("A role's name is 2 to 32 characters");
  if (name.toLowerCase() === ownerRole) throw new Error("That name is taken");
  return name;
}

export const may = (role, area, level) => role?.id === ownerRole || role?.areas?.[area] === "edit" || (level === "view" && role?.areas?.[area] === "view");

const signedIn = "signed in";
const host = "host";
const get = "GET";
// [method or null for any, path after /admin/api, who]: the first that matches. An area alone is "view" for a GET and "edit"
// for a write.
const rules = [
  [null, /^\/auth\//, signedIn],
  [null, /^\/pins(\/|$)/, signedIn],
  [get, /^\/overview$/, signedIn],
  // Read by most pages, without what a role shouldn't see (hidden below); each write is checked key by key (refusedKey).
  [null, /^\/settings$/, signedIn],
  [get, /^\/matchmaking\/overview$/, signedIn],
  [get, /^\/(catalog(\/.*)?|items)$/, signedIn],
  // The route lets a credential change its own password only.
  [get, /^\/admin-users$/, signedIn],
  ["POST", /^\/admin-users\/[^/]+\/password$/, signedIn],

  [null, /^\/(admin-users|admin-roles|remote-admin|backup|network|profile-transfers|party-royale)(\/|$)/, host],
  [null, /^\/(sessions|settings)\/hosting-ips(\/|$)/, host],
  [null, /^\/accounts\/[^/]+\/(password|password-reset-link|email|delete|reset|content-controls)(\/|$)/, host],
  [null, /^\/accounts\/[^/]+\/creative\/(import|[^/]+\/(upload|export|file))(\/|$)/, host],
  [null, /^\/creative\/links\/[^/]+\/file$/, host],
  [null, /^\/reports\/[^/]+\/attachment\//, host],
  [null, /^\/news\/image$/, host],
  [null, /^\/tournaments\/[^/]+\/images$/, host],
  // Core Launcher on this PC sends the servers' logs; reading them is the logs area's (below).
  ["POST", /^\/server-logs$/, host],
  [get, /^\/login-queue$/, host],
  // It also clears the hosting IPs and the custom matchmaking servers.
  [null, /^\/matchmaking\/actions\/reset-defaults$/, host],

  ["POST", /^\/accounts\/[^/]+\/(kick|ban|unban|custom-matchmaking)$/, "moderation"],
  [null, /^\/bans(\/|$)/, "moderation"],
  [null, /^\/accounts\/[^/]+\/creative(\/|$)/, "creative"],
  [null, /^\/accounts\/[^/]+\/friend-codes$/, "codes"],
  [null, /^\/accounts(\/|$)/, "players"],
  [null, /^\/sessions(\/[^/]+\/end)?$/, "matches"],
  ["POST", /^\/matchmaking\/config$/, "matchmaking"],
  [null, /^\/(shop|creators)(\/|$)/, "shop"],
  // Beside its setting, creativeItems.
  [get, /^\/creative-items$/, "shop"],
  [null, /^\/(codes|purchase-codes|code-folders|friend-codes)(\/|$)/, "codes"],
  [null, /^\/(events|battlepass)(\/|$)/, "events"],
  [null, /^\/(arena|tournaments|tournament-presets|epic-events)(\/|$)/, "tournaments"],
  [null, /^\/news$/, "news"],
  [null, /^\/creative(\/|$)/, "creative"],
  [null, /^\/reports(\/|$)/, "reports"],
  [get, /^\/(logs|unknown|server-logs(\/[^/]+)?)$/, "logs"]
];

// Who a request is for: "signed in", "host", an area, or null for a route without a rule. `path` is lower case, without a
// closing slash.
export function ruleOf(method, path) {
  const route = path.replace(/^\/admin\/api/, "");
  if (route === path) return method === get && (path === "/admin" || path === "/admin/console") ? signedIn : null;
  return rules.find(([only, pattern]) => (!only || only === method) && pattern.test(route))?.[2] ?? null;
}

// The keys a role may write with POST /settings and /matchmaking/config, each with its area. Any other key is this PC's.
const settingsKeys = {
  shop: ["vbuckPacks", "storeCurrency", "crewMonth", "gifting", "giftingFriendDays", "giftingDailyLimit", "giftingBattlePass", "giftingYourself", "giftingOriginalDates",
    "purchaseMode", "communityVote", "communityVoteOutfits", "twitchPrimePack", "builtInEmotes", "exclusiveItems", "unreleasedIslands", "hiddenCreativeItems", "creativeWeapons", "creativeItems", "extraPacks", "creatorPayoutPercent", "creatorTwitchPrimePacks"],
  events: ["seasonalEvents", "hideEmptyEventsTab", "superchargedXp", "chapterTwoIntro", "zeroCrisisIntro"],
  matchmaking: ["battleRoyaleVbucks", "battleRoyaleRewards", "matchmakingGatherSeconds", "warmupSeconds", "lateJoin", "bots", "regionFallback",
    "matchStartCountdown", "matchStartBufferSeconds"],
  creative: ["creativeEarlyAccess"],
  settings: ["showItemImages", "defaultFoundersAccess", "structureLimit", "structureLimits", "radioOlderStreams", "sidebarWidth"]
};
const areaOfKey = new Map(Object.entries(settingsKeys).flatMap(([area, keys]) => keys.map((key) => [key, area])));
const matchmakingKeys = new Set(["modes", "timing", "bots", "rewards", "ltmOriginalDates", "allGameModes", "fortnitemaresReplacesDefaults", "fortnitemaresOutage",
  "lockEventPlaylists", "ltmCloseEncounters", "customMatchNoRewards"]);

function refusedKey(role, path, body) {
  const keys = body && typeof body === "object" ? Object.keys(body) : [];
  if (path === "/admin/api/settings") return keys.find((key) => !areaOfKey.has(key) || !may(role, areaOfKey.get(key), "edit"));
  if (path === "/admin/api/matchmaking/config") return keys.find((key) => !matchmakingKeys.has(key));
  return undefined;
}

// Why a role can't make this request, or null when it can.
export function refusal(role, method, path, body) {
  if (role?.id === ownerRole) return null;
  const who = ruleOf(method, path);
  if (who === host || who === null) return "Only the PC that hosts Core can do this";
  if (who !== signedIn) {
    const level = method === get ? "view" : "edit";
    if (!may(role, who, level)) {
      const area = areas.find(({ id }) => id === who).name;
      return level === "view" ? `Your role can't open ${area}` : `Your role can't change ${area}`;
    }
  }
  if (method === get) return null;
  const key = refusedKey(role, path, body);
  if (key === undefined) return null;
  return path.endsWith("/settings") && areaOfKey.has(key) ? "Your role can't change this setting" : "Only the PC that hosts Core can change this setting";
}

// What an answer leaves out for a role: where things are on the host's PC and network, and players' addresses, machines and
// own emails. Emptied rather than removed, so the page that shows them still works.
const hiddenKeys = new Set(["dataDir", "node", "contactEmail", "lastAddress", "hardware", "lastIp", "allowedIp", "publicAddress", "serverAddress", "portalUrl",
  "allowedHostingIps", "regionHostingIps", "regionPingServers", "customMatchServers", "serverGameModes", "partyRoyaleShows", "radioMusic", "creativeVideos", "cheatAccounts", "alwaysAllowed"]);
// Sentences that can name an address or a file.
const spokenKeys = new Set(["errorMessage", "warning", "damaged"]);
const emptied = (value) => (Array.isArray(value) ? [] : typeof value === "string" ? "" : value && typeof value === "object" ? {} : value);

export function hideFromRole(value) {
  if (Array.isArray(value)) return value.map(hideFromRole);
  if (!value || typeof value !== "object" || typeof value.toJSON === "function") return value;
  const copy = {};
  for (const [key, held] of Object.entries(value)) {
    if (key === "hardware") copy[key] = null;
    else if (spokenKeys.has(key) && typeof held === "string") copy[key] = hideInLog(held);
    else copy[key] = hiddenKeys.has(key) ? emptied(held) : hideFromRole(held);
  }
  // An IP or hardware ban names the address or machine.
  if ((copy.type === "ip" || copy.type === "hardware") && typeof copy.value === "string") copy.value = "(hidden)";
  return copy;
}

// A log line as a role reads it: no addresses, folders, emails, or anything as long as an account id, token or key.
export function hideInLog(text) {
  return String(text)
    // A Windows folder's name may have spaces: the path runs to its last backslash, then to the next space.
    .replace(/(?<![\w:\\])\\\\[^\\/\s"'`|<>]+\\(?:[^\\/:*?"<>|\r\n]+\\)*[^\s"'`|<>]*/g, "(folder)")
    .replace(/\b[A-Z]:(?:\\+(?:[^\\/:*?"<>|\r\n]+\\+)*|\/)[^\s"'`|<>]*/gi, "(folder)")
    .replace(/(?<![\w.:/-])\/(?:home|Users)\/[^\s"'`|<>]+/g, "(folder)")
    .replace(/(?<![^\s@"'<>/?&=])[^\s@"'<>/?&=]{1,200}(?:@|%40)[^\s@"'<>/?&=]{1,253}\.[a-z]{2,}/gi, "(email)")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "(address)")
    .replace(/(?<![\w:])(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{0,4}(?![\w:])/gi, "(address)")
    .replace(/(?<![\w:])(?:[0-9a-f]{1,4}:){1,7}(?::[0-9a-f]{1,4}){1,7}(?![\w:])/gi, "(address)")
    .replace(/([?&](?:token|code|key|password|exchange\w*)=)[^&#\s]*/gi, "$1(hidden)")
    // A gameserver's log writes them as "EncryptionToken=..." or "key: ...".
    .replace(/((?:token|secret|password|\bkey)\w{0,40}["']?\s*[=:]\s*["']?)[\w+/=.~-]{8,}/gi, "$1(hidden)")
    .replace(/(?<![\w+/])(?=[\w+/]*\d)(?=[\w+/]*[A-Z])(?=[\w+/]*[a-z])[A-Za-z0-9+/]{40,}={0,2}/g, "(hidden)")
    .replace(/\b[0-9a-f]{24,}\b/gi, "(id)")
    .replace(/\beyJ[\w.-]{10,}|\beg1~[\w.~-]+/gi, "(token)");
}
