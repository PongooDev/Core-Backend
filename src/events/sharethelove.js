import { currentBuild } from "../builds/context.js";
import { log } from "../log.js";
import { grantCosmetic } from "../profiles/athena.js";
import { creatorByCode } from "../store/creators.js";

// #ShareTheLove's Cuddle Hearts Wrap (February 2019). Epic, as the press of 7 and 8 February quotes it: "Players who currently support a
// Creator or enter a Creator Code between February 8 - 22 will receive the free Cuddle Hearts Wrap", granted with v7.40 (CL-5046157, whose
// data has it: AthenaItemWrap:wrap_016_cuddleteam). No purchase was needed, and the shop never sold it alone.
//
// Core gives it on 7.40 to whoever has an enabled creator's code set (SetAffiliateName, common_core's mtx_affiliate): at the quest login, or
// as the code is entered. Once, noted in the athena profile's coreMigrations (never sent). 🟡 On any day 7.40 runs, not only to the
// 22nd, and without a gift box (which one Epic used isn't recorded).
const cuddleHeartsBuild = 5046157;
const cuddleHearts = "AthenaItemWrap:wrap_016_cuddleteam";
const note = "gift.CuddleHearts";

export function giveCuddleHearts(session) {
  if (Number(currentBuild()) !== cuddleHeartsBuild) return;
  const code = session.profile("profile0").profile.stats.attributes.mtx_affiliate;
  if (typeof code !== "string" || !code || !creatorByCode(code)) return;
  const athena = session.profile("athena");
  const { profile } = athena;
  if ((profile.coreMigrations ?? []).includes(note)) return;
  profile.coreMigrations = [...(profile.coreMigrations ?? []), note];
  athena.noted = true;
  if (grantCosmetic(session, cuddleHearts)) log("Events", `${session.accountId} got the Cuddle Hearts Wrap for supporting ${code}`);
}
