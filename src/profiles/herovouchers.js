import { currentBuild } from "../builds/context.js";
import { getItem } from "../gamedata/items.js";
import { grant } from "./progress.js";

// 8.00's (CL-5203069) Hero Recruitment Voucher (AccountResource:Voucher_HeroBuyback), which the collection book's
// CollectionBook.Hero.Voucher recipe takes for a hero.
export const heroVoucher = "AccountResource:voucher_herobuyback";

// 🟡 Every owner of Save the World was given seven with Update v8.00: the Fortnite Wiki's Hero Recruitment Voucher is the only source,
// and nothing in the game's data grants them. So the campaign profile's first load on a Season 8 build (8.00 to 8.51) gives them, once
// per account: coreMigrations notes it (heroVouchers800, Core's, never sent). Other builds give none and don't note it.
const firstBuild = 5203069;
const lastBuild = 6165369;
const migration = "heroVouchers800";
const count = 7;

export const heroVouchersNeedSetUp = (profile) => Number(currentBuild()) >= firstBuild && Number(currentBuild()) <= lastBuild
  && !(profile.coreMigrations ?? []).includes(migration) && Boolean(getItem(heroVoucher));

export function setUpHeroVouchers(session) {
  const { profile } = session.profile("profile0");
  if (!heroVouchersNeedSetUp(profile)) return;
  grant(session, heroVoucher, count);
  profile.coreMigrations = [...(profile.coreMigrations ?? []), migration];
}
