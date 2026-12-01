import { introGamePlayedStat, keepsIntroGamePlayed } from "../../../events/apollointro.js";

// SetIntroGamePlayed {} (UFortMcpProfileCommonCore's, 11.00 CL-9603448: the wrapper 0x7ff6fa542cc0, sent by
// AFortAthenaMutator_WarmupMovie as Chapter 2's intro movie starts, events/apollointro.js): the account has seen the
// intro, common_core's stat intro_game_played, so its next launch goes to the lobby. Not kept while the admin panel has
// the intro play on every launch.
export function setIntroGamePlayed({ session }) {
  if (!keepsIntroGamePlayed()) return;
  const tracker = session.profile("profile0");
  if (tracker.profile.stats.attributes[introGamePlayedStat] !== true) tracker.setStat(introGamePlayedStat, true);
}
