import { lockerCosmeticId } from "../profiles/athena.js";
import { hasCrew } from "./crew.js";
import { seasonMoment, seasonOfBuild } from "./itemshop.js";

// Fortnite Crew's sets by month (CoreV2 #1245). A month's entry holds what it gives, its art and its text on the Crew screen
// (services/content/crew.js); add one only with cosmetics a supported build's files have. 15.00 (CL-14835335) has December 2020's
// alone: its cosmetics end at CID_972, BID_666 and Pickaxe_ID_516, none of them a later month's.
// offerId is the set's own: its purchases are counted by it and its app store id names it, so a purchase begun before the month
// changes gives the set it showed. The client knows one offer (crewOfferId, its ItemShopConfiguration's SubscriptionOfferId),
// which was December's count before there were months, and stays it.
export const crewOfferId = "AE1A98314BFD6F057A4D5785916058DD";
const image = (name) => `https://cdn2.unrealengine.com/${name}`;
export const crewSets = [{
  month: "2020-12",
  name: "December 2020",
  offerId: crewOfferId,
  season: 15,
  vbucks: 1000,
  battlePassRefund: 950,
  description: "The Galaxia outfit, the Fractured World back bling, the Cosmic Llamacorn pickaxe, 1,000 V-Bucks and the season's Battle Pass",
  displayAsset: "DA_Featured_EternitySub_Bundle",
  displayAssetFrom: 14835335,
  cosmetics: ["AthenaCharacter:CID_935_Athena_Commando_F_Eternity", "AthenaBackpack:BID_651_EternityFemale", "AthenaPickaxe:Pickaxe_ID_501_EternityFemale"],
  page: {
    activeDate: "2020-12-01T00:00:00.000Z",
    lastModified: "2020-12-02T00:00:00.000Z",
    skinDescription: "the Galaxia outfit with its style, back bling and pickaxe",
    seasonName: "Chapter 2 Season 5",
    nextSeasonName: "Chapter 2 Season 6",
    colors: { colorA: "180A40", colorB: "C74FE7", colorC: "C74FE7" },
    skinImageURL: image("t-ui-testsubscriptionskinreward-season15-1920x1080-1920x1080-512754626.png"),
    battlepassImageURL: image("t-ui-subs-bp-rewardimage-season15-1024x1024-b0299347e570.png"),
    itemShopTileImageURL: image("ui-itemshoptile-subscription-galaxia-fix-2048x1124-fc632eda06ba.png")
  }
}];

// The host's setting (settings.crewMonth): "calendar", the month the season's replay stands in, or one set's month ("2020-12").
export const crewMonthValue = (value) => (value === "calendar" || crewSets.some(({ month }) => month === value) ? value : undefined);
let crewMonth = () => "calendar";
export const configureCrewMonth = (get) => {
  crewMonth = get;
};

// The set the requesting build's shop has now, of its season's whose cosmetics it holds: the fixed month's, else the calendar's.
// 🟡 A month without a set keeps the last one before it, so that Crew stays in the shop.
export function crewSetNow(now = new Date(), sets = crewSets) {
  if (!hasCrew()) return undefined;
  const season = seasonOfBuild();
  const held = sets.filter((set) => set.season === season && set.cosmetics.every((templateId) => lockerCosmeticId(templateId)));
  if (!held.length) return undefined;
  const month = seasonMoment(now, null, season).toISOString().slice(0, 7);
  return held.find((set) => set.month === crewMonth()) ?? held.findLast((set) => set.month <= month);
}
