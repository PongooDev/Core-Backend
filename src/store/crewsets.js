import { lockerCosmeticId } from "../profiles/athena.js";
import { hasCrew } from "./crew.js";
import { seasonMoment, seasonOfBuild } from "./itemshop.js";

// Fortnite Crew's sets by month (CoreV2 #1245). A month's entry holds what it gives, its art and its text on the Crew screen
// (services/content/crew.js); add one only with cosmetics a supported build's files have. 15.00 (CL-14835335) has December 2020's
// alone: its cosmetics end at CID_972, BID_666 and Pickaxe_ID_516, none of them a later month's. 15.10 (CL-14937640) has January 2021's too,
// 15.21 (CL-15083856) February's, 15.50 (CL-15526472) March's.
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
}, {
  // 🟡 The game page's January pictures weren't found: both are the one Epic's website had for the set. The paks have no display asset for it either, so
  // the tile keeps December's, whose picture the page's itemShopTileImageURL replaces.
  month: "2021-01",
  name: "January 2021",
  offerId: "core_crew_2021_01",
  season: 15,
  vbucks: 1000,
  battlePassRefund: 950,
  description: "The Green Arrow outfit, the Tactical Quiver back bling, the Boxing Glove Arrow pickaxe, 1,000 V-Bucks and the season's Battle Pass",
  displayAsset: "DA_Featured_EternitySub_Bundle",
  displayAssetFrom: 14937640,
  cosmetics: ["AthenaCharacter:CID_985_Athena_Commando_M_TipToe_5L424", "AthenaBackpack:BID_585_TipToe_V1T3M", "AthenaPickaxe:Pickaxe_ID_529_TiptoeMale_MQ5UM"],
  page: {
    activeDate: "2021-01-01T00:00:00.000Z",
    lastModified: "2021-01-01T00:00:00.000Z",
    skinDescription: "the Green Arrow outfit with its back bling and pickaxe",
    seasonName: "Chapter 2 Season 5",
    nextSeasonName: "Chapter 2 Season 6",
    colors: { colorA: "1C1F00", colorB: "00A870", colorC: "00A870" },
    skinImageURL: image("15br-subs-web-greenarrowheroimage-1920x1088-a073aaae6112.jpg"),
    battlepassImageURL: image("t-ui-subs-bp-rewardimage-season15-1024x1024-b0299347e570.png"),
    itemShopTileImageURL: image("15br-subs-web-greenarrowheroimage-1920x1088-a073aaae6112.jpg")
  }
}, {
  // 🟡 The game page's February pictures weren't found: both are the one Epic announced the set with (25 January 2021). Its colours are Core's
  // guess. The paks have no display asset for the set, so the offer names December's, as January's does.
  month: "2021-02",
  name: "February 2021",
  offerId: "core_crew_2021_02",
  season: 15,
  vbucks: 1000,
  battlePassRefund: 950,
  description: "The Vi outfit, the Foxbow Quiver back bling, the Crooked Claw pickaxe, the Drift Shift wrap, the Kitsune's Pursuit loading screen, 1,000 V-Bucks and the season's Battle Pass",
  displayAsset: "DA_Featured_EternitySub_Bundle",
  displayAssetFrom: 15083856,
  cosmetics: ["AthenaCharacter:CID_A_009_Athena_Commando_F_FoxWarrior_21B9R", "AthenaBackpack:BID_697_FoxWarrior_G0YTR", "AthenaPickaxe:Pickaxe_ID_544_FoxWarriorFemale_BYVM8",
    "AthenaItemWrap:Wrap_321_FoxWarrior_IH2A5", "AthenaLoadingScreen:LSID_272_FoxWarrior_6DFA1"],
  page: {
    activeDate: "2021-02-01T00:00:00.000Z",
    lastModified: "2021-02-01T00:00:00.000Z",
    skinDescription: "the Vi outfit with its back bling, pickaxe, wrap and loading screen",
    seasonName: "Chapter 2 Season 5",
    nextSeasonName: "Chapter 2 Season 6",
    colors: { colorA: "180A40", colorB: "C74FE7", colorC: "C74FE7" },
    skinImageURL: image("en-15br-social-subs-announce-foxwarrior-social-cosmetic-1920x1080-e913e2984213.jpg"),
    battlepassImageURL: image("t-ui-subs-bp-rewardimage-season15-1024x1024-b0299347e570.png"),
    itemShopTileImageURL: image("en-15br-social-subs-announce-foxwarrior-social-cosmetic-1920x1080-e913e2984213.jpg")
  }
}, {
  // 🟡 As February's: both pictures are the one Epic announced the set with (22 February 2021), the colours Core's guess. Its later bonus, the
  // Blister Pack back bling (for March's members, given at the end of the month), is in no file of 15.50's.
  month: "2021-03",
  name: "March 2021",
  offerId: "core_crew_2021_03",
  season: 15,
  vbucks: 1000,
  battlePassRefund: 950,
  description: "The Llambro outfit, the Up North back bling, the Puffcorn Pick pickaxe, The Llegend wrap, 1,000 V-Bucks and the season's Battle Pass",
  displayAsset: "DA_Featured_EternitySub_Bundle",
  displayAssetFrom: 15526472,
  cosmetics: ["AthenaCharacter:CID_A_029_Athena_Commando_M_LlamaHeroWinter_C83TZ", "AthenaBackpack:BID_707_LlamaHeroWinter_3OQ1V",
    "AthenaPickaxe:Pickaxe_ID_552_LlamaHeroWinterMale_S9MDN", "AthenaItemWrap:Wrap_329_LlamaHeroWinter_XZTGC"],
  page: {
    activeDate: "2021-03-01T00:00:00.000Z",
    lastModified: "2021-03-01T00:00:00.000Z",
    skinDescription: "the Llambro outfit with its back bling, pickaxe and wrap",
    seasonName: "Chapter 2 Season 5",
    nextSeasonName: "Chapter 2 Season 6",
    colors: { colorA: "0A2340", colorB: "4FB4E7", colorC: "4FB4E7" },
    skinImageURL: image("fortnite-march-crew-pack-llambro-1920x1080-4b27013d9643.jpg"),
    battlepassImageURL: image("t-ui-subs-bp-rewardimage-season15-1024x1024-b0299347e570.png"),
    itemShopTileImageURL: image("fortnite-march-crew-pack-llambro-1920x1080-4b27013d9643.jpg")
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
