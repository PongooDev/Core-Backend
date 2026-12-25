import { enteredWindowOf } from "./eventsservice.js";

// The event a player's tournament match is entered for: events share a playlist on the same days (tournaments/epicseason.js: Season
// 11's Hype Nite and Champion Series, Season 12's and 13's cups), and a match scores in one alone (services/fortnite/
// battleroyale.js recordresults). It is the one the party's leader picked in the Compete tab, which their ticket names
// (player.option.tournamentId, services/matchmaking/ticket.js), else the first the team may play (eventsservice.js
// enteredWindowOf), by its highest league. The Arena's Hype is apart (tournaments/arena.js).
// The gameserver's report names neither, but its match (sessionMatchId), which the entry is kept by. 🟡 A CoreV2 from before it did
// has it kept by player: one out before their team, who queues for another cup of the same playlist before the team is out, has
// the first match counted for the second cup. Kept in memory
// for a day: after a restart of the backend a match in progress goes by the leagues of the team its report has.
const keptMs = 24 * 60 * 60 * 1000;

// captainOf(accountId): their party's captain (services/party/parties.js), or null.
export function createTournamentEntries({ tournaments, captainOf = () => null }) {
  const tickets = new Map(); // accountId -> {leader, team, playlistId, eventId, at}: the team's ticket
  const entries = new Map(); // accountId, or "accountId matchId" -> {playlistId, eventId, at}: as their match was entered
  const entryKey = (accountId, matchId) => (matchId ? `${accountId} ${matchId}` : accountId);
  const fresh = (map, accountId, playlistId, now) => {
    const kept = map.get(accountId);
    return kept && kept.playlistId === Number(playlistId) && now.getTime() - kept.at <= keptMs ? kept : null;
  };
  const drop = (map, now) => {
    for (const [accountId, { at }] of map) if (now.getTime() - at > keptMs) map.delete(accountId);
  };
  const windowOf = (accountId, playlistId, build, now, { team, eventId } = {}) =>
    enteredWindowOf(accountId, playlistId, build, now, tournaments, undefined, undefined, { team, eventId });
  return {
    // A ticket for a tournament's playlist. eventId: the event it names, or null. The party's leader is its captain, else
    // the player who asked first, as the match's MMR has it (matchmaking/service.js leaderOf); the others' tickets, which
    // come after, change nothing.
    ticketed(accountId, party, playlistId, eventId, now = new Date()) {
      const captain = captainOf(accountId);
      const kept = fresh(tickets, accountId, playlistId, now);
      const leader = captain && party.includes(captain) ? captain : kept && party.length > 1 && party.includes(kept.leader) ? kept.leader : accountId;
      if (leader !== accountId && kept?.leader === leader) return;
      drop(tickets, now);
      const team = [...new Set([accountId, ...party])];
      for (const member of team) {
        tickets.set(member, { leader, team, playlistId: Number(playlistId), eventId: leader === accountId ? eventId : null, at: now.getTime() });
      }
    },
    // The window a player's match is entered for as they log in to it (enteredWindowOf's answer).
    enter(accountId, playlistId, build, now = new Date(), matchId = null) {
      const ticket = fresh(tickets, accountId, playlistId, now);
      const entered = windowOf(accountId, playlistId, build, now, ticket ?? {});
      drop(entries, now);
      if (ticket) entries.set(entryKey(accountId, matchId), { playlistId: Number(playlistId), eventId: entered?.eventId ?? null, at: now.getTime() });
      else entries.delete(entryKey(accountId, matchId));
      return entered;
    },
    // The id of the event their reported match scores in, or null for none. team: the report's players of their team.
    eventOf(accountId, playlistId, build, team = [accountId], now = new Date(), matchId = null) {
      const entry = fresh(entries, entryKey(accountId, matchId), playlistId, now);
      return entry ? entry.eventId : windowOf(accountId, playlistId, build, now, fresh(tickets, accountId, playlistId, now) ?? { team })?.eventId ?? null;
    }
  };
}
