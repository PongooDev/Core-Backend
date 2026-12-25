// Quest progress that counts only in a won primary mission (objectives with bRequirePrimaryMissionCompletion, e.g.
// "Save 3 Survivors in successful missions"). The gameserver reports it as it happens, in UpdateQuests,
// BatchUpdatePlayer and EndPrimaryMission, between its StartPrimaryMission and EndPrimaryMission for the player
// (UFortQuestManager sets bHasUnsavedPrimaryMissionProgress for it meanwhile). It counts at once, so the quest item the
// response carries back has it: the server's in-zone count (AFortPlayerController.UpdatedObjectiveStats, which the
// toast and the Quests tab show) is that item's count plus what it sent and hasn't had answered yet (sub_7AD770,
// sub_793ED0). What this holds is how much each objective went up, and its quest isn't completed meanwhile:
// EndPrimaryMission completes the quests whose objectives are met when the mission succeeded and takes the progress
// back otherwise, as does the next StartPrimaryMission for a mission that never ended. Kept in memory: after a
// restart mid-mission the progress stays and the quest completes with its next progress.
export function heldProgress() {
  const counts = new Map();
  return {
    add(itemId, name, count) {
      const key = `${itemId}\n${name}`;
      counts.set(key, (counts.get(key) ?? 0) + count);
    },
    holds(itemId) {
      return [...counts.keys()].some((key) => key.startsWith(`${itemId}\n`));
    },
    entries() {
      return [...counts].map(([key, count]) => {
        const [itemId, name] = key.split("\n");
        return { itemId, name, count };
      });
    }
  };
}

// sessionId: the game session of the server that reports it, or null when it doesn't say. A player can have left a mission whose server still
// reports it while they play the next: each has its own progress. StartPrimaryMission and EndPrimaryMission always name theirs, the
// progress between only from a newer CoreV2, so one side without an id goes with the player's only mission.
export function createPrimaryMissions() {
  const missions = new Map(); // accountId -> {sessionId, held}, the last one last
  const find = (accountId, sessionId) => {
    const list = missions.get(accountId) ?? [];
    return list.find((entry) => sessionId && entry.sessionId === sessionId) ?? list.findLast((entry) => !sessionId || !entry.sessionId) ?? null;
  };
  const drop = (accountId, gone) => {
    const left = (missions.get(accountId) ?? []).filter((entry) => !gone.includes(entry));
    if (left.length) missions.set(accountId, left);
    else missions.delete(accountId);
  };
  const add = (accountId, sessionId, held) => {
    missions.set(accountId, [...(missions.get(accountId) ?? []), { sessionId: sessionId || null, held }]);
    return held;
  };
  // The game session each player's mission results were last saved for (end below), until their next mission starts,
  // which the gameserver's failsafe save asks about (savedFor): one entry a player, in memory.
  const saved = new Map();
  return {
    // Starts the player's primary mission. Returns those that never ended: {before: the progress this server sent before the start, or
    // null, unended: the held progress of the others}.
    start(accountId, sessionId = null) {
      const own = find(accountId, sessionId);
      const before = own?.held.implicit ? own.held : null;
      const unended = (missions.get(accountId) ?? []).map(({ held }) => held).filter((held) => held !== before);
      missions.delete(accountId);
      add(accountId, sessionId, heldProgress());
      saved.delete(accountId);
      return { before, unended };
    },
    // The held progress the gameserver's progress for a player goes to: their primary mission's, or one started now
    // when none was (Core-Backend #290). A build whose StartPrimaryMission never comes (4.2: CoreV2 sends the stripped
    // EndPrimaryMission itself, and nothing sends the start) counted "in successful missions" progress at once, so a
    // player who left the game kept it. A mission started this way ends with EndPrimaryMission, as any other, or is
    // abandoned when the player is back in the lobby (abandon).
    heldOrStart(accountId, sessionId = null) {
      const known = find(accountId, sessionId);
      return known?.held ?? add(accountId, sessionId, Object.assign(heldProgress(), { implicit: true }));
    },
    // The primary missions started by heldOrStart that never ended (the player left): their held progress.
    abandon(accountId) {
      const left = (missions.get(accountId) ?? []).filter(({ held }) => held.implicit);
      drop(accountId, left);
      return left.map(({ held }) => held);
    },
    // Ends the player's primary mission: its held progress, or null. sessionId: the game session whose results are
    // being saved with it (EndPrimaryMission, EndMatch, FailsafeSaveMissionResults). from: the one its progress is held by, null for any.
    end(accountId, sessionId, from = sessionId) {
      const known = find(accountId, from);
      drop(accountId, [known]);
      if (typeof sessionId === "string" && sessionId) saved.set(accountId, sessionId);
      return known?.held ?? null;
    },
    // Whether the player's results of that game session were saved already.
    savedFor(accountId, sessionId) {
      return typeof sessionId === "string" && sessionId !== "" && saved.get(accountId) === sessionId;
    }
  };
}
