import { inBuild } from "../builds/context.js";
import { perBuild } from "./read.js";

// The banner tables the homebase manager points at (BannerIcons, BannerColors): row name -> category.
const data = perBuild((read) => {
  const { icons = {}, colors = {} } = read("banners", {});
  return { icons, colors, tables: { homebasebannericon: ["HomebaseBannerIcon", icons], homebasebannercolor: ["HomebaseBannerColor", colors] } };
});

// A banner icon as a reward is a token (BannerToken:<asset>, FortBannerTokenType) naming its row: challenges' from 10.20 (the Vault
// and Bat banners), the Battle Pass's from 11.10. 11.10's (CL-9901083) is the first data with the tokens; they name the same
// rows on the builds before it.
const tokensBuild = "9901083";
const bannerTokens = perBuild((read) => read("banners", {}).tokens ?? null);
const tokenRow = (name) => (bannerTokens() ?? inBuild(tokensBuild, bannerTokens) ?? {})[name.toLowerCase()];

// A banner item's template id as the client builds it (type name, ":", row name), a banner token's as its icon's; undefined for
// no such row.
export function bannerTemplateId(templateId) {
  const [type, name = ""] = String(templateId).split(":");
  if (type.toLowerCase() === "bannertoken") return tokenRow(name) ? bannerTemplateId(`HomebaseBannerIcon:${tokenRow(name)}`) : undefined;
  const [typeName, rows] = data().tables[type.toLowerCase()] ?? [];
  const row = rows && Object.keys(rows).find((key) => key.toLowerCase() === name.toLowerCase());
  return row ? `${typeName}:${row}` : undefined;
}

// Core's (no game data hands banners out): every account owns the Standard icons and every color, as new accounts did.
export function starterBanners() {
  const { icons, colors } = data();
  return [
    ...Object.keys(icons).filter((row) => icons[row] === "Standard").map((row) => `HomebaseBannerIcon:${row}`),
    ...Object.keys(colors).map((row) => `HomebaseBannerColor:${row}`)
  ];
}

export function bannerIds() {
  const { icons, colors } = data();
  return [...Object.keys(icons).map((row) => `HomebaseBannerIcon:${row}`), ...Object.keys(colors).map((row) => `HomebaseBannerColor:${row}`)];
}
