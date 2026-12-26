// What a player plays on ("PC", "PS4", "PS4 Pro"), shown in the admin panel's Players and Reports pages. 🟡 Core's own.
//
// A game's User-Agent names the platform alone: "Fortnite/++Fortnite+Release-4.1-CL-4052178 PS4/". A PS4 Pro ("Neo") says PS4 too.
// Its model comes from two places:
// - Core-PS4 writes the address of the content page into the game and adds its console: "/content/api/pages/fortnite-game?
//   build=CL-4052178&console=pro" ("ps4" for any other). It is the game's first request, before the player signs in, so it is
//   remembered by address for the login that follows.
// - The hardware survey a bug report carries (hardwaresurvey.txt: "Platform: PS4_Neo", the game's device profile).
// Neither tells a PS4 Slim from the first PS4.
const pro = "PS4 Pro";
const consoleNames = { pro, ps4: "PS4" };
const namedForMs = 60 * 60 * 1000;
const addressesKept = 1000;

export const isPs4 = (platform) => platform === "PS4" || platform === pro;

export function createConsoles(addressOf, now = Date.now) {
  const named = new Map();
  return {
    // The content page's request.
    see(req) {
      const name = Object.hasOwn(consoleNames, req.query?.console) ? consoleNames[req.query.console] : null;
      const address = addressOf(req);
      if (!name || !address) return;
      const consoles = named.get(address) ?? new Map();
      consoles.set(name, now());
      // The address heard from longest ago is the first to go.
      named.delete(address);
      named.set(address, consoles);
      if (named.size > addressesKept) named.delete(named.keys().next().value);
    },
    // The console at the request's address, or null: also when both kinds play from it (one home's internet address).
    of(req) {
      const recent = [...named.get(addressOf(req)) ?? []].filter(([, at]) => now() - at < namedForMs);
      return recent.length === 1 ? recent[0][0] : null;
    }
  };
}

// { platform, sure } of a game's request, null for anything else (a browser, the launcher). sure: false for a PS4 that may be a Pro.
export function platformOf(req, consoles) {
  const agent = req.get("user-agent") ?? "";
  if (!agent.startsWith("Fortnite/")) return null;
  if (/ PS4\//.test(agent)) {
    const console = consoles?.of(req);
    return { platform: console ?? "PS4", sure: Boolean(console) };
  }
  return / Windows\//.test(agent) ? { platform: "PC", sure: true } : null;
}

// The console a bug report's hardware survey names, or null.
export function surveyPlatform(attachments) {
  const survey = attachments.find(({ name }) => /^hardwaresurvey\.txt$/i.test(name));
  const profile = /^\s*Platform:\s*(PS4\w*)/im.exec(survey?.buffer.subarray(0, 4096).toString("utf8") ?? "")?.[1];
  return profile ? (/^PS4_Neo/i.test(profile) ? pro : "PS4") : null;
}

// A report's platform: the game sends "PS4" for any PS4, so its survey says which, else what the player last played on.
export const reportPlatform = (sent, account, survey = null) => (sent !== "PS4" ? sent : survey ?? (isPs4(account?.platform) ? account.platform : sent));
