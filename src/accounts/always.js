import { isLoopback } from "../network.js";

// Who gets in during maintenance and past a full login queue (Core-Backend #620): the accounts the admin panel lists
// (settings alwaysAllowed.accounts) and those it lets use cheats as admins (cheatAccounts), each by its account id or display
// name in any case, and, unless alwaysAllowed.thisPc is off, whoever plays on the backend's own PC.
export function createAlwaysAllowed({ settings, accounts }) {
  const named = () => {
    const { alwaysAllowed, cheatAccounts } = settings.get();
    return [...(alwaysAllowed?.accounts ?? []), ...(cheatAccounts ?? [])].map((name) => String(name).toLowerCase());
  };
  const ownPc = (address) => settings.get().alwaysAllowed?.thisPc !== false && isLoopback(address);
  return {
    account(account, address = null) {
      if (address && ownPc(address)) return true;
      const names = named();
      return Boolean(account) && (names.includes(account.id.toLowerCase()) || names.includes(account.displayName.toLowerCase()));
    },
    // The login queue is asked before the login, so all it has to tell an account by is the address it last signed in from.
    address(address) {
      return ownPc(address) || named().some((name) => (accounts.get(name) ?? accounts.findByName(name))?.lastAddress === address);
    }
  };
}
