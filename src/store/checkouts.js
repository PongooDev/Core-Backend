// A console's checkouts. PC's purchase page grants a pack itself and hands the game a receipt (services/fortnite/purchase.js).
// Core-PS4 opens the same page over PS4's 4.1 (/purchase/console), but its game then buys the pack with PurchaseCatalogEntry, so there
// the page only approves the purchase and the command that follows completes it. Kept in memory: a purchase takes minutes.
const openMs = 15 * 60_000;
const approvedMs = 2 * 60_000;
const maxCheckouts = 1000;

// release(claimed, accountId): gives back a purchase code whose purchase never came.
export function createCheckouts({ release = () => {}, now = Date.now } = {}) {
  const checkouts = new Map();
  const keyOf = (accountId, offerId) => `${accountId}.${offerId}`;
  const drop = (key, entry) => {
    checkouts.delete(key);
    clearTimeout(entry.timer);
  };
  const expire = (key, entry) => {
    if (checkouts.get(key) !== entry) return;
    drop(key, entry);
    if (entry.claimed) release(entry.claimed, entry.accountId);
  };
  function set(accountId, offerId, state, claimed, ms) {
    const key = keyOf(accountId, offerId);
    const entry = { accountId, state, claimed, expires: now() + ms };
    const old = checkouts.get(key);
    if (old) drop(key, old);
    entry.timer = setTimeout(() => expire(key, entry), ms);
    entry.timer.unref?.();
    checkouts.set(key, entry);
    if (checkouts.size > maxCheckouts) expire(...checkouts.entries().next().value);
  }
  function current(accountId, offerId) {
    const key = keyOf(accountId, offerId);
    const entry = checkouts.get(key);
    if (entry && entry.expires <= now()) expire(key, entry);
    return checkouts.get(key);
  }
  return {
    isApproved: (accountId, offerId) => current(accountId, offerId)?.state === "approved",
    // The page was shown. One already approved stays so: its code is claimed.
    open(accountId, offerId) {
      if (current(accountId, offerId)?.state !== "approved") set(accountId, offerId, "open", null, openMs);
    },
    approve: (accountId, offerId, claimed = null) => set(accountId, offerId, "approved", claimed, approvedMs),
    // The purchase that follows, once per checkout: "approved", "open" (the page was closed without buying) or null (no page).
    take(accountId, offerId) {
      const entry = current(accountId, offerId);
      if (entry) drop(keyOf(accountId, offerId), entry);
      return entry ? { state: entry.state, claimed: entry.claimed } : null;
    }
  };
}
