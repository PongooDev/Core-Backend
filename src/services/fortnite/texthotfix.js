// Texts the paks only hold as placeholders, as the update shipped before they were announced. Epic's hotfix filled them in:
// UFortTextHotfixConfig (DefaultGame.ini, TextReplacements, an FPolyglotTextData each), which replaces the text of a
// namespace and key for the language played. NativeString has to be the pak's own text, or the key isn't taken as the same
// text. 11.11 (CL-10082788): the Imperial Stormtrooper (CID_613_Athena_Commando_M_Columbus_7Y4QE, "Set_01_AA") and its series
// (ColumbusSeries, "Columbus"), named as on the Fortnite Wiki's Imperial Stormtrooper. 🟡 Epic's lines aren't kept, so every
// language gets the English text; not seen in a running client.
const languages = ["ar", "de", "en", "es", "es-419", "fr", "it", "ja", "ko", "pl", "pt-BR", "ru", "tr", "zh-Hans", "zh-Hant"];
const texts = {
  10082788: [
    { key: "8AA886B74513D82F0F22D195673F7BE5", native: "Set_01_AA", text: "Imperial Stormtrooper", item: "AthenaCharacter:cid_613_athena_commando_m_columbus_7y4qe" },
    { key: "3BFFFC064967F22A4A2D0C8B939A2815", native: "Set_01_AB", text: "Wear the armor of an Imperial Stormtrooper." },
    { key: "D7ACC92E413C92A3E010A6B65369D003", native: "Columbus", text: "Star Wars Series" }
  ]
};
const textsOf = (build) => texts[Number(build)] ?? [];

export function textHotfixSection(build) {
  const own = textsOf(build);
  return own.length ? ["[/Script/FortniteGame.FortTextHotfixConfig]", ...own.map(({ key, native, text }) =>
    `+TextReplacements=(Category=Game,Namespace="",Key="${key}",NativeString="${native}",LocalizedStrings=(${
      languages.map((language) => `("${language}","${text}")`).join(",")}))`), ""].join("\r\n") : "";
}
// A cosmetic's name where the build's is such a placeholder, undefined for every other.
export const hotfixedName = (templateId, build) => textsOf(build).find(({ item }) => item?.toLowerCase() === String(templateId).toLowerCase())?.text;
