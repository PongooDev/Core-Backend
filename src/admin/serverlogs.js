// The gameservers' logs for the admin panel's Logs page. 🟡 Core's own. The backend doesn't start the gameservers, so Core
// Launcher on this PC sends what they write (POST /admin/api/server-logs, this PC only). Kept in memory, the last lines of
// each, so they start over with the process; `startedAt` in the answer tells the launcher to send them again.
export const keepServerLines = 2000;
const maxServers = 64;
const maxLine = 4000;

export function createServerLogs(now = () => new Date().toISOString()) {
  const servers = new Map();
  const startedAt = now();
  let nextSeq = 1;

  return {
    // sent: [{ id (a whole number, 1 and up), name, reset (these lines replace what is kept), lines }]
    add(sent) {
      if (!Array.isArray(sent) || sent.length > maxServers) throw new Error(`servers must be a list of at most ${maxServers}`);
      for (const entry of sent) {
        if (!Number.isInteger(entry?.id) || entry.id < 1 || entry.id > 9999) throw new Error("A server needs its id, a whole number from 1");
        if (!Array.isArray(entry.lines) || entry.lines.some((line) => typeof line !== "string")) throw new Error("lines must be a list of texts");
      }
      for (const { id, name, reset, lines } of sent) {
        if (!servers.has(id) && servers.size >= maxServers) throw new Error(`At most ${maxServers} servers' logs are kept`);
        const server = servers.get(id) ?? { id, lines: [] };
        servers.set(id, server);
        server.name = typeof name === "string" && name.trim() ? name.trim().slice(0, 40) : `Server ${id}`;
        server.at = now();
        if (reset === true) server.lines = [];
        for (const line of lines.slice(-keepServerLines)) server.lines.push({ seq: nextSeq++, text: line.slice(0, maxLine) });
        if (server.lines.length > keepServerLines) server.lines.splice(0, server.lines.length - keepServerLines);
      }
      return { startedAt };
    },

    list: () => [...servers.values()].sort((a, b) => a.id - b.id).map(({ id, name, at }) => ({ id, name, at })),

    // Lines after seq (0 for all kept), oldest first; null for a server nothing was sent of.
    linesOf(id, after = 0, limit = keepServerLines) {
      const server = servers.get(id);
      if (!server) return null;
      return server.lines.filter((line) => line.seq > after).slice(-limit);
    }
  };
}
