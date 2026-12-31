import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";

// What a gameserver's match reports have given already, so one that CoreV2 sends again (its answer never came) counts once. Kept in the
// profile the report changes, saved with the change, so a backend that restarts still knows. CoreV2 sends for 12 hours at most.
const keptMs = 2 * 24 * 60 * 60 * 1000;
const keptCount = 500;
const isKept = (at, now) => now - Date.parse(at) < keptMs;

// The matches whose XP and challenge progress the athena profile holds, saved with them. The match's stats are another file
// (stats/store.js): a backend that stopped, or couldn't save, between the two is sent the report again, and gives only the rest.
const heldMatches = 50;
export function matchHeld(profile, matchId) {
  return matchId && Object.hasOwn(profile.coreMatches ?? {}, matchId) ? { answer: profile.coreMatches[matchId].answer ?? null } : undefined;
}
export function holdMatch(tracker, matchId, answer, now = Date.now()) {
  if (!matchId) return;
  const held = Object.entries(tracker.profile.coreMatches ?? {}).filter(([, { at }]) => isKept(at, now));
  tracker.profile.coreMatches = Object.fromEntries([...held, [matchId, { at: new Date(now).toISOString(), answer }]].slice(-heldMatches));
  tracker.noted = true;
}

// The athena stat last_match_end_datetime, first read by 16.00 (CL-15685441 0x456666C, UFortControllerRequirement_CheckTimeSinceLastPlayedMatch, on
// the gameserver: characters greet a player who was away for some time; 15.50's exe doesn't have the name). The time is when the player's result
// came: their team was out, or had won. Kept in a field of Core's own for a match of any build, and shown to the builds that read it, in a whole
// profile only: a gameserver asks for that when the player joins.
const lastMatchEndStat = "last_match_end_datetime";
const firstLastMatchEndBuild = 15685441;
export function noteMatchEnd(tracker, now = Date.now()) {
  tracker.profile.coreLastMatchEnd = new Date(now).toISOString();
  tracker.noted = true;
}
export const withLastMatchEnd = (view, { coreLastMatchEnd }) => (coreLastMatchEnd && Number(currentBuild()) >= firstLastMatchEndBuild
  ? { ...view, stats: { ...view.stats, attributes: { ...view.stats.attributes, [lastMatchEndStat]: coreLastMatchEnd } } } : view);

// CoreV2's reportId, the same in every sending of a report. Whether the report is new, its id kept in the profile's own field.
const reportIdPattern = /^[0-9a-f]{32}$/i;
const hasReportId = (reportId) => typeof reportId === "string" && reportIdPattern.test(reportId);
function isNewReportId(tracker, field, reportId, now) {
  const id = reportId.toLowerCase();
  const held = Object.entries(tracker.profile[field] ?? {}).filter(([, at]) => isKept(at, now));
  if (held.some(([known]) => known === id)) return false;
  tracker.profile[field] = Object.fromEntries([...held, [id, new Date(now).toISOString()]].slice(-keptCount));
  tracker.noted = true;
  return true;
}

// BulkUpdateCollections' reports: one without an id always is new.
export const isNewCatchReport = (tracker, reportId, now = Date.now()) => !hasReportId(reportId) || isNewReportId(tracker, "coreCatchReports", reportId, now);

// UpdateQuests' advance: a report with a reportId (15.00's quests given in the match) is known by it alone. The game sends the first itself, without an id, so a report is known by its list and the moment it was sent. A
// repeat (CoreV2's) says how long ago that was, sentSecondsAgo. The first can take a while to arrive, even until after a repeat counted.
const earlyMs = 5 * 1000;
const lateMs = 180 * 1000;
const isArrivalOf = (sent, arrived) => arrived >= sent - earlyMs && arrived <= sent + lateMs;
export const isRepeat = (sentSecondsAgo) => Number.isFinite(sentSecondsAgo) && sentSecondsAgo >= 0;
export const sentAt = (sentSecondsAgo, now = Date.now()) => (isRepeat(sentSecondsAgo) ? now - sentSecondsAgo * 1000 : now);

// 15.00's quests given in the match are part of the report: the same advance with another list is another report.
const transientList = (granted) => (Array.isArray(granted) ? granted : []).filter((entry) => typeof entry?.templateId === "string")
  .map(({ templateId, objectives }) => ({ statName: `${templateId}:${JSON.stringify(objectives ?? [])}`, count: 1 }));

function listKey(advance) {
  const list = (Array.isArray(advance) ? advance : []).filter((entry) => typeof entry?.statName === "string" && Number.isInteger(entry.count) && entry.count > 0)
    .map(({ statName, count }) => `${statName.toLowerCase()}:${count}`).sort();
  return list.length ? crypto.createHash("sha1").update(list.join("\n")).digest("base64") : null;
}

// Whether the list is new. Two firsts with one list are two matches' (or two saves'), so a first is only held against a repeat, and each
// repeat stands for one first. from: the game session and match it names (matchmaking/sessions.js sourceOf), either null: another's is another list.
const isOther = (one, two) => Boolean(one && two && one !== two);
export function isNewAdvance(tracker, { advance, grantedTransientQuests, sentSecondsAgo, reportId } = {}, now = Date.now(), { sessionId = null, matchId = null } = {}) {
  if (hasReportId(reportId)) return isNewReportId(tracker, "coreQuestReports", reportId, now);
  const key = listKey([...(Array.isArray(advance) ? advance : []), ...transientList(grantedTransientQuests)]);
  if (!key) return true;
  const repeat = isRepeat(sentSecondsAgo);
  const sent = sentAt(sentSecondsAgo, now);
  const held = (tracker.profile.coreQuestAdvances ?? []).filter(({ at }) => isKept(at, now));
  const known = held.find((entry) => entry.key === key
    && !isOther(entry.sessionId, sessionId) && !isOther(entry.matchId, matchId)
    && (repeat ? isArrivalOf(sent, Date.parse(entry.at)) : entry.awaitsFirst && isArrivalOf(Date.parse(entry.at), now)));
  if (known && !repeat) delete known.awaitsFirst;
  if (!known) held.push({ key, at: new Date(sent).toISOString(), ...(repeat ? { awaitsFirst: true } : {}), ...(sessionId ? { sessionId } : {}),
    ...(matchId ? { matchId } : {}) });
  tracker.profile.coreQuestAdvances = held.slice(-keptCount);
  tracker.noted = true;
  return !known;
}
