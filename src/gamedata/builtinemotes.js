import { athenaCosmetics } from "./athena.js";

// Each outfit's built-in emotes, lower-cased: the BuiltInEmotes of its definition (UAthenaCharacterItemDefinition), read from the
// outfits of 15.30's paks (CL-15341163). The client puts them on a page of their own in the emote wheel while the outfit is worn.
// Which of them a build has is its own data's to say (buildHasEmote).
const byOutfit = {
  cid_234_athena_commando_m_llamarider: ["eid_llamarider_glitter"],
  cid_266_athena_commando_f_llamarider: ["eid_llamarider_glitter"],
  cid_474_athena_commando_m_lasagna: ["eid_lasagnaflex"],
  cid_475_athena_commando_m_multibot: ["eid_suckerpunch"],
  cid_479_athena_commando_f_davinci: ["eid_davinci"],
  cid_534_athena_commando_m_peelymech: ["eid_mechpeely"],
  cid_602_athena_commando_m_nanasplit: ["eid_peelybones"],
  cid_608_athena_commando_f_modernwitch: ["eid_switchthewitch"],
  cid_643_athena_commando_m_ornamentsoldier: ["eid_treelightpose"],
  cid_644_athena_commando_m_cattus: ["eid_cattusroar"],
  cid_690_athena_commando_f_photographer: ["eid_photographer"],
  cid_691_athena_commando_f_tntina: ["eid_tntina"],
  cid_693_athena_commando_m_buffcat: ["eid_buffcat"],
  cid_712_athena_commando_m_spy: ["eid_spymale"],
  cid_751_athena_commando_f_neoncatspy: ["eid_neoncatspy"],
  cid_776_athena_commando_m_professorpup: ["eid_professorpup"],
  cid_833_athena_commando_f_triplescoop: ["eid_triplescoop"],
  cid_839_athena_commando_f_hightowersquash: ["eid_hightowersquash"],
  cid_840_athena_commando_m_hightowergrape: ["eid_hightowergrape"],
  cid_841_athena_commando_m_hightowerwasabi: ["eid_hightowerwasabi"],
  cid_842_athena_commando_f_hightowerhoneydew: ["eid_hightowerhoneydew"],
  cid_843_athena_commando_m_hightowertomato_casual: ["eid_hightowertomato"],
  cid_844_athena_commando_f_hightowermango: ["eid_hightowermango"],
  cid_845_athena_commando_m_hightowertapas: ["eid_hightowertapas"],
  cid_846_athena_commando_m_hightowerdate: ["eid_hightowerdate"],
  cid_855_athena_commando_m_elastic: ["eid_elastic"],
  cid_856_athena_commando_m_elastic_b: ["eid_elastic"],
  cid_857_athena_commando_m_elastic_c: ["eid_elastic"],
  cid_858_athena_commando_m_elastic_d: ["eid_elastic"],
  cid_859_athena_commando_m_elastic_e: ["eid_elastic"],
  cid_860_athena_commando_f_elastic: ["eid_elastic"],
  cid_861_athena_commando_f_elastic_b: ["eid_elastic"],
  cid_862_athena_commando_f_elastic_c: ["eid_elastic"],
  cid_863_athena_commando_f_elastic_d: ["eid_elastic"],
  cid_864_athena_commando_f_elastic_e: ["eid_elastic"],
  cid_904_athena_commando_m_jekyll: ["eid_manandmonster"],
  cid_934_athena_commando_m_vertigo: ["eid_vertigo"],
  cid_962_athena_commando_m_flapjackwrangler: ["eid_gunspinnerteacup"],
  cid_963_athena_commando_f_lexa: ["eid_lexa"],
  cid_966_athena_commando_m_futuresamurai: ["eid_futuresamurai"],
  cid_991_athena_commando_m_nightmare_nm1c8: ["eid_nightmare_ms3aq"]
};
const emotes = new Set(Object.values(byOutfit).flat().map((id) => `athenadance:${id}`));

// An outfit's built-in emotes as lower-cased template ids, [] for one without.
export function builtInEmotesOf(templateId) {
  const outfit = String(templateId).split(":")[1]?.toLowerCase();
  return outfit && Object.hasOwn(byOutfit, outfit) ? byOutfit[outfit].map((id) => `athenadance:${id}`) : [];
}
export const isBuiltInEmote = (templateId) => emotes.has(String(templateId).toLowerCase());
export const buildHasEmote = (templateId) => Object.keys(athenaCosmetics()).some((id) => id.toLowerCase() === String(templateId).toLowerCase());
