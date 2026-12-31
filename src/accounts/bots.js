// The bots of the running matches, as Core's gameservers report them (services/core/bots.js): id -> {id, displayName}.
// The account service answers their ids like an account's, as Epic's did (its bots had real accounts' ids); they are no
// accounts, so nothing else (login, friends, search) finds them. Kept in memory, the oldest dropped first.
const maxBots = 5000;

export function createBotAccounts() {
  const bots = new Map();
  const waiting = new Set();
  const keyOf = (id) => String(id).toLowerCase();

  const get = (id) => bots.get(keyOf(id));

  return {
    get,

    report(list) {
      for (const { id, displayName } of list) {
        bots.delete(keyOf(id));
        bots.set(keyOf(id), { id, displayName });
      }
      while (bots.size > maxBots) bots.delete(bots.keys().next().value);
      for (const check of [...waiting]) check();
    },

    // A client asks for a squadmate's id as soon as it has their player state, which can be before the server's report
    // is here, and never asks again: resolves once every id is reported, or after ms.
    waitFor(ids, ms) {
      if (ids.every(get)) return Promise.resolve();
      return new Promise((resolve) => {
        const done = () => { clearTimeout(timer); waiting.delete(check); resolve(); };
        const check = () => { if (ids.every(get)) done(); };
        const timer = setTimeout(done, ms);
        waiting.add(check);
      });
    }
  };
}
