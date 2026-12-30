// The host's own Battle Pass rewards (Core-Backend #586, the admin panel's Battle Pass page): a season's tiers give another
// cosmetic in place of one of Epic's rewards, or one more. None by default. Settings, battlePassRewards:
// {<season>: {"<free|paid>:<tier>": {<Epic's reward, lower-cased template id, or "+" for one more>: <the cosmetic's template id>}}}.
//
// Only what the backend gives changes. Every build from 1.11 on draws its Battle Pass screens from its own AthenaSeason<n>
// (BookXpScheduleFree and BookXpSchedulePaid in its paks; the asset hotfix reaches data and curve tables, not that), so they show
// Epic's rewards still; the gift box of the tiers reached (GiftBox:GB_BattlePass, 3.0 on) and the locker show the host's.
//
// A tier is given once an account (profiles/seasons.js settleSeasonRewards). What the host's rewards gave is noted with that
// (coreSeasonRewards[season].changed, in the same form), so a tier reached before a change keeps what it gave and the
// Battle Pass reset takes back what was really given.
export const rewardTracks = ["free", "paid"];
export const addedReward = "+";
export const tierKey = (track, tier) => `${track}:${tier}`;

// The rewards a host may replace: what a player owns on its own. Not the challenges, tokens, Battle Stars, season XP and boosts,
// which the season itself runs on.
const replaceableTypes = /^(athena[a-z]+|homebasebannericon|cosmeticvarianttoken|currency):/i;
export const isReplaceable = (templateId) => replaceableTypes.test(String(templateId));

// A schedule ([{level, rewards}]) with those changes. A changed reward has epic: the reward it stands for, or "+".
export function withChanges(schedule, track, changes) {
  const own = Object.entries(changes ?? {}).filter(([key]) => key.startsWith(`${track}:`));
  if (!own.length) return schedule ?? [];
  const tiers = new Map((schedule ?? []).map((entry) => [entry.level, entry]));
  for (const [key, rewards] of own) {
    const level = Number(key.slice(track.length + 1));
    const entry = tiers.get(level) ?? { level, rewards: [] };
    const changed = (epic) => ({ templateId: rewards[epic], quantity: 1, epic });
    tiers.set(level, { ...entry, rewards: [
      ...entry.rewards.map((reward) => {
        const id = reward.templateId.toLowerCase();
        return Object.hasOwn(rewards, id) && isReplaceable(id) ? changed(id) : reward;
      }),
      ...(Object.hasOwn(rewards, addedReward) ? [changed(addedReward)] : [])
    ] });
  }
  return [...tiers.values()].sort((a, b) => a.level - b.level);
}

// The changes of a track's tiers after one tier up to another, or {}.
export const changesBetween = (changes, track, after, upTo) => Object.fromEntries(Object.entries(changes ?? {}).filter(([key]) => {
  const [of, tier] = key.split(":");
  return of === track && Number(tier) > after && Number(tier) <= upTo;
}));

// The setting as it is saved: input's seasons in place of current's, whole; a season without changes is left out.
const maxId = 200;
export function battlePassRewardsValue(input, current = {}) {
  const result = structuredClone(current);
  if (!input || typeof input !== "object" || Array.isArray(input)) return result;
  for (const [season, tiers] of Object.entries(input)) {
    if (!/^[1-9]\d{0,2}$/.test(season) || !tiers || typeof tiers !== "object") continue;
    const kept = {};
    for (const [key, rewards] of Object.entries(tiers)) {
      if (!/^(free|paid):[1-9]\d{0,2}$/.test(key) || !rewards || typeof rewards !== "object") continue;
      const valid = Object.entries(rewards).filter(([epic, templateId]) => (epic === addedReward || (epic.length <= maxId && isReplaceable(epic)))
        && typeof templateId === "string" && templateId.length <= maxId && /^athena[a-z]+:[^\s:]+$/i.test(templateId));
      if (valid.length) kept[key] = Object.fromEntries(valid.map(([epic, templateId]) => [epic.toLowerCase(), templateId]));
    }
    if (Object.keys(kept).length) result[season] = kept;
    else delete result[season];
  }
  return result;
}
