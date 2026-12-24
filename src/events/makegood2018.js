import { currentBuild } from "../builds/context.js";
import { getItem } from "../gamedata/items.js";
import { log } from "../log.js";
import { grantItem } from "../profiles/items.js";
import { isEventActive } from "./events.js";
import { spring2018, seasonalGold } from "./spring2018.js";

// What Epic gave every player in early 2018 for its servers' long downtimes, by the press of the day:
// - 2.4.0 (CL-3858292, 1 February 2018), for the downtime after 2.3.0: 1,600 Seasonal Gold in Save the World and 20 Battle Stars in Battle
//   Royale, in the days after the update (one report has 16,000 gold, five times a Legendary hero's price).
// - 3.5.1 (CL-4000805), for 11 and 12 April's: a Troll Stash Llama and the Rust Bucket Back Bling, free in the store the weekend after.
//   (Seasonal Gold and Battle Stars followed a week later; no source has how many, so they aren't given.)
// Epic gave an account each once; Core does when it first loads on those builds (🟡: 2.4's up to 2.5, whose Spring It On! turns gold into
// tickets, 3.5.1's up to 4.0, as its Spring Llamas, events/springgold.js), new accounts too, noted on each profile (coreMigrations, never
// sent). The second pair was a free offer; Core gives it, the llama unopened in the Loot tab.
const gifts = [
  { note: "gift.Downtime2018", firstBuild: 3858292, pastBuild: 3889387, items: [{ templateId: seasonalGold, quantity: 1600 }], stars: 20 },
  { note: "gift.Outage2018", firstBuild: 4000805, pastBuild: 4039451, items: [{ templateId: "CardPack:cardpack_jackpot", quantity: 1, options: { packSource: "Store" } }],
    cosmetic: "AthenaBackpack:bid_027_scavenger" }
];

// The gifts the requesting build gives and the profile hasn't had, noted as given; one with an item the build's data lacks waits.
function takeGifts(tracker) {
  const { profile } = tracker;
  const build = Number(currentBuild());
  const due = gifts.filter(({ note, firstBuild, pastBuild, items }) => build >= firstBuild && build < pastBuild && !(profile.coreMigrations ?? []).includes(note)
    && items.every(({ templateId }) => getItem(templateId)));
  if (!due.length) return [];
  profile.coreMigrations = [...(profile.coreMigrations ?? []), ...due.map(({ note }) => note)];
  tracker.noted = true;
  return due;
}

// Save the World's half (events/leftovers.js). Returns what was granted.
export function grantMakeGoodItems(session) {
  if (isEventActive(spring2018)) return [];
  return takeGifts(session.profile("profile0")).flatMap(({ note, items }) => items.flatMap(({ templateId, quantity, options }) => {
    log("Events", `${session.accountId} got ${quantity} ${templateId} (${note})`);
    return grantItem(session, templateId, quantity, options);
  }));
}

// Battle Royale's (profiles/athena.js, at the quest login), whose functions put the stars into the Battle Pass and the cosmetic into the locker.
export function grantMakeGoodCosmetics(session, { addStars, grantCosmetic }) {
  for (const { note, stars, cosmetic } of takeGifts(session.profile("athena"))) {
    log("Events", `${session.accountId} got ${cosmetic ?? `${stars} Battle Stars`} (${note})`);
    if (stars) addStars(stars);
    if (cosmetic) grantCosmetic(session, cosmetic);
  }
}
