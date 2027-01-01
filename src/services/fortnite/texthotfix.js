// Texts the paks only hold as placeholders, as the update shipped before they were announced. Epic's hotfix filled them in:
// UFortTextHotfixConfig (DefaultGame.ini, TextReplacements, an FPolyglotTextData each), which replaces the text of a
// namespace and key for the language played. NativeString has to be the pak's own text, or the key isn't taken as the same
// text. 11.11 (CL-10082788): the Imperial Stormtrooper (CID_613_Athena_Commando_M_Columbus_7Y4QE, "Set_01_AA") and its series
// (ColumbusSeries, "Columbus"), named as on the Fortnite Wiki's Imperial Stormtrooper. 🟡 Epic's lines aren't kept, so every
// language gets the English text; not seen in a running client.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const languages = ["ar", "de", "en", "es", "es-419", "fr", "it", "ja", "ko", "pl", "pt-BR", "ru", "tr", "zh-Hans", "zh-Hant"];
// Coral Castle, which rises at the flood's last level (WL0, 1 August 2020; events/floodwater.js), is "<CARL>" in 13.00's to 13.40's
// paks, the one such placeholder among the map's names (FModel). In capitals, as the others are ("THE FORTILLA"). The map volume's name
// (Apollo_LocationVolumes: the map and the arrival), the foundations' MapLocationText (Apollo_POI_Foundations), and the challenge map's
// entry (QuestIndicatorData, whose key is the build's own). 🟡 English in every language: no build at hand has Epic's translations.
const coralCastle = (challengeMapKey) => ["39CE7A06494D9992D69EBB9721BF618B", "E5E050404A42DE6CA7A8BFA5EB489455", challengeMapKey]
  .map((key) => ({ key, native: "<CARL>", text: "CORAL CASTLE" }));
// 14.00 (CL-14211474) and 14.10 (CL-14312695) have Coral Castle's name themselves; their four Marvel landmarks (events/nexuswar.js) are placeholders,
// in the map volumes' names alone (Apollo_LocationVolumes, the same four keys). 14.20's (CL-14354056) have these texts under the same keys, so it needs none. 🟡 English in every language, as Coral Castle's.
const marvelLandmarkNames = [
  { key: "6D8DF7DA48A045F20498D7977D2490AE", native: "<Tantor>", text: "Trask Transport Truck" },
  { key: "E5891ECE4F1E3C6ED12E8BABD8ADEA4B", native: "<Dilbort>", text: "Ant Manor" },
  { key: "76F34DE84E1F1654AB072696803BF61D", native: "<Onyx>", text: "Panther's Prowl" },
  { key: "0FDD8B3E4B23BF4A6A0708B0BE78B88B", native: "<Huey>", text: "The Collection" }
];
// Playground's tile (Playlist_Playground's UIDisplayName) reads "Creative", as the real Creative's (Playlist_PlaygroundV2) does, so with
// All game modes on two tiles had the name (Core-Backend #591). Its key is its own: none of 14.20's (CL-14354056) other 470 playlists
// has it, Creative's is F98FE95A467ADC16FD7C86819BEDA448. The names are the game's own for "Playground" (14.20's locres, keys
// 73BE8B5C4A20CDB9A11D73B7DB27C946 and F3A2EC7F41F35E89CAA377BEFD4357E8), by its own language codes. The client registers the lines at
// start and at each reload of the config (UFortTextHotfixConfig, 14.20 0xFFFF80092D874C60 and 0xFFFF80092D8753B0); 7.40's to 14.60's
// have the class. 🟡 The builds: 11.31 to 14.60, from Update v11.31's "We've incorporated Playground under Creative"; read in 14.20 alone.
// Where a build's own text isn't "Creative" the line isn't taken (NativeString).
const playgroundNameFrom = 10800459;
const playgroundName = { key: "C8B4A3D94BCDD2A9F12C3BAC30759357", native: "Creative", text: {
  ar: "ساحة اللعب", de: "Spielwiese", en: "Playground", es: "Patio de juegos", "es-419": "Patio de juegos", fr: "Terrain de jeu",
  it: "Parco giochi", ja: "プレイグラウンド", ko: "포린이 놀이터", pl: "Plac zabaw", "pt-BR": "Parquinho", ru: "Песочница",
  tr: "Oyun Alanı", "zh-CN": "创造场", "zh-Hant": "創造場" } };
// Its loading screen has a name and a description of its own (the reporter's keys and texts of #591, the texts 10.40's own).
// 🟡 Not looked up in a pak here; a build with other texts under these keys keeps them (NativeString).
const playgroundLoadingName = { ...playgroundName, key: "7015F99A4E701EA3B03B19982A4DF4DB" };
const playgroundLoadingText = { key: "D15545C1484E6F982566289FB8E70EE2", native: "Creative mode is all about friends hanging out and having fun on the Battle Royale island. ", text: {
  ar: "وضع الملعب يركز على خروج الأصدقاء سويًا وقضاء وقت ممتع على جزيرة Battle Royale.",
  en: "Playground mode is all about friends hanging out and having fun on the Battle Royale island.",
  de: "Im Modus „Spielwiese“ können Freunde zusammen abhängen und auf der Battle-Royale-Insel Spaß haben.",
  es: "El modo Patio de juegos consiste en juntarse con amigos y pasárselo en grande en la isla de Battle Royale.",
  "es-419": "El modo Patio de juegos está hecho para jugar con amigos y divertirse en la isla de Batalla campal.",
  fr: "Le mode Terrain de jeu permet de s'amuser entre amis sur l'île de Battle Royale.",
  it: "La modalità Parco giochi prevede che gli amici socializzino e si divertano sull'isola di Battaglia reale.",
  ja: "プレイグラウンドモードでは、仲間と一緒に「バトルロイヤル」の島で自由に楽しめる。",
  ko: "포린이 놀이터 모드에서 친구와 함께 어울리면서 재미있는 시간을 보내세요.",
  pl: "Plac zabaw istnieje po to, by zapewnić tobie i twoim znajomym możliwość wspólnej zabawy na wyspie z Battle Royale.",
  "pt-BR": "O modo Parquinho se resume a amigos se reunindo e se divertindo na ilha do Battle Royale.",
  ru: "В режиме «Песочница» друзья отдыхают и развлекаются на острове «Королевской битвы».",
  tr: "Oyun Bahçesi modu arkadaşların Battle Royale adasında istedikleri gibi takılması ve eğlenmesi üzerine kuruludur.",
  "zh-CN": "创造场模式专为好友们一起在空降行动小岛上游玩所准备。",
  "zh-Hant": "遊樂場模式專為好友們一起在空降行動小島上遊玩所準備。" } };
const texts = {
  10082788: [
    { key: "8AA886B74513D82F0F22D195673F7BE5", native: "Set_01_AA", text: "Imperial Stormtrooper", item: "AthenaCharacter:cid_613_athena_commando_m_columbus_7y4qe" },
    { key: "3BFFFC064967F22A4A2D0C8B939A2815", native: "Set_01_AB", text: "Wear the armor of an Imperial Stormtrooper." },
    { key: "D7ACC92E413C92A3E010A6B65369D003", native: "Columbus", text: "Star Wars Series" }
  ],
  // 11.30 (CL-10708866): the Star Wars challenges (QuestBundle_Event_Galileo and its quests, "Set_02_*"), the Star Wars
  // feats (Feat_Galileo_*, "Set_01_*_A/B"), the lightsabers' and the First Order Blaster Rifle's names and the lightsaber's
  // key hints ("Set_03_*"), and the Winterfest snowman quest's lightsaber line ("Set_02_H_1"), filled in by Epic's hotfix
  // when the event went live on 14 December 2019. Each key and placeholder is 11.30's own; the text is 11.31's (CL-10800459)
  // asset of the same name and property, which ships the real text (by the same key for the feats and items, under new
  // keys for the challenge quests). Not here: BP_Galileo_TextPH's poll questions and answers ("Set_04_*", gone from
  // 11.31) and the Galileo cosmetics ("Set_01_<letter>A/B", still placeholders in 11.31). 11.31's "…" is written "...".
  10708866: JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "texthotfix10708866.json"), "utf8")),
  13649278: coralCastle("7760D95D4C562484D4A473AF738A36FC"),
  13777676: coralCastle("17D885ED4F60C1F57EC3DFA03816F6E8"),
  13884634: coralCastle("17D885ED4F60C1F57EC3DFA03816F6E8"),
  14113327: coralCastle("17D885ED4F60C1F57EC3DFA03816F6E8"),
  14211474: marvelLandmarkNames,
  14312695: marvelLandmarkNames
};
const textsOf = (build) => [...(texts[Number(build)] ?? []), ...(Number(build) >= playgroundNameFrom ? [playgroundName, playgroundLoadingName, playgroundLoadingText] : [])];

// A build the host doesn't allow (Core-Backend #164, builds/allowed.js): its login's failure text says so, as the client has one text for
// every refusal it has no error code for (FailedLoginMsg), and Core Launcher's -SkipPatchCheck makes it pass over the version check's
// HARD_UPDATE (14.20 0xBCEDC0). The client applies this file before it logs in (logs of 11.00 and of 12.41 to 14.20). The key and its text are
// the same in the exes of 7.40, 8.51, 9.41, 10.40, 11.21, 11.31 and 12.00 to 14.60; 6.00 and earlier have no UFortTextHotfixConfig, and
// 7.00 to 7.30 weren't looked at. 🟡 English in every language; not seen in a running client.
const loginRefusalFrom = 5046157; // 7.40
const loginRefusal = (build, text) => (text && Number(build) >= loginRefusalFrom
  ? [{ namespace: "OnlineAccount", key: "FailedLoginMsg", native: "Unable to login to {0} servers. Please try again later.", text }] : []);

// The admin panel's maintenance message (Core-Backend #620, lightswitch/maintenance.js) for the login's text of a DOWN lightswitch. 7.40's and
// 16.10's exes have this key and text. What a host types goes between an ini's and an FText's quotes: theirs, the escape and an
// FText's {argument} braces become others, and it stays one line.
const typed = (text) => text.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").replaceAll('"', "'").replaceAll("\\", "/").replaceAll("{", "(").replaceAll("}", ")");
const downtime = (build, text) => (text && Number(build) >= loginRefusalFrom
  ? [{ namespace: "OnlineAccount", key: "ServiceDowntime", native: "{0} servers are currently undergoing maintenance. Please try again later.", text: typed(text) }] : []);

// refusal: what a refused build's player is told (allowed.js buildRefusalText), or null. maintenance: its text, or null.
export function textHotfixSection(build, refusal = null, maintenance = null) {
  const own = [...textsOf(build), ...loginRefusal(build, refusal), ...downtime(build, maintenance)];
  return own.length ? ["[/Script/FortniteGame.FortTextHotfixConfig]", ...own.map(({ namespace = "", key, native, text }) =>
    `+TextReplacements=(Category=Game,Namespace="${namespace}",Key="${key}",NativeString="${native}",LocalizedStrings=(${
      (typeof text === "string" ? languages.map((language) => [language, text]) : Object.entries(text))
        .map(([language, name]) => `("${language}","${name}")`).join(",")}))`), ""].join("\r\n") : "";
}
// A cosmetic's name where the build's is such a placeholder, undefined for every other.
export const hotfixedName = (templateId, build) => textsOf(build).find(({ item }) => item?.toLowerCase() === String(templateId).toLowerCase())?.text;
