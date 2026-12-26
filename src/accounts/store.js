import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readJson, writeJson } from "../json-file.js";
import { isCoreAddress, normalizeEmail, validateEmail } from "./email.js";
import { hashPassword, isServerAccountName } from "./password.js";

// Every account has an email, <name>@core.com (Core-Backend #64), as Epic's accounts did: its own account info carries it.
// An address can't hold whitespace, so a name's spaces are left out.
export const accountEmail = (displayName) => `${displayName.replace(/\s+/g, "")}@core.com`;

// A player's own email (#120) is account.contactEmail, normalized (email.js), one per account and never two accounts
// the same. It is for signing in and for the player and the host to see: the game keeps getting account.email.
export class EmailError extends Error {
  constructor(message, taken = false) {
    super(message);
    this.taken = taken;
  }
}

const isChangelist = (build) => /^\d+$/.test(String(build ?? ""));

export function createAccountStore(dataDir) {
  const dir = path.join(dataDir, "accounts");
  const byId = new Map();
  const byName = new Map();
  const byEmail = new Map();

  function remember(account) {
    byId.set(account.id, account);
    byName.set(account.displayName.toLowerCase(), account);
    // A hand-edited file could repeat another account's address: the first account loaded keeps it.
    if (account.contactEmail && !byEmail.has(account.contactEmail)) byEmail.set(account.contactEmail, account);
  }

  // The normalized address, or an EmailError: a bad address, or one another account has.
  function checkedEmail(raw, account) {
    const error = validateEmail(raw);
    if (error) throw new EmailError(error);
    const address = normalizeEmail(raw);
    const holder = byEmail.get(address);
    if (holder && holder !== account) throw new EmailError("That email is already linked to another account", true);
    return address;
  }

  function save(account) {
    writeJson(path.join(dir, account.id, "account.json"), account);
  }

  fs.mkdirSync(dir, { recursive: true });
  for (const id of fs.readdirSync(dir)) {
    const file = path.join(dir, id, "account.json");
    if (!fs.existsSync(file)) continue;
    const account = readJson(file);
    // Accounts made before #64 get theirs on the next start.
    if (!account.email) {
      account.email = accountEmail(account.displayName);
      save(account);
    }
    remember(account);
  }

  return {
    get(id) {
      return byId.get(id);
    },

    list() {
      return [...byId.values()];
    },

    findByName(displayName) {
      return byName.get(displayName.toLowerCase());
    },

    findByEmail(raw) {
      return byEmail.get(normalizeEmail(raw));
    },

    // What a player signs in with: their name, its <name>@core.com, or their linked email.
    findByLogin(login) {
      const text = String(login ?? "").trim();
      if (!text.includes("@")) return byName.get(text.toLowerCase());
      if (isCoreAddress(text)) return byName.get(text.split("@")[0].trim().toLowerCase());
      return byEmail.get(normalizeEmail(text));
    },

    // The normalized address if a new account could link it, else throws an EmailError.
    checkEmail(raw) {
      return checkedEmail(raw, null);
    },

    // raw: the new address, or empty/null to unlink it. Throws an EmailError.
    setContactEmail(account, raw) {
      const address = raw == null || !String(raw).trim() ? null : checkedEmail(String(raw), account);
      if (account.contactEmail && byEmail.get(account.contactEmail) === account) byEmail.delete(account.contactEmail);
      if (address) {
        account.contactEmail = address;
        byEmail.set(address, account);
      } else {
        delete account.contactEmail;
      }
      save(account);
      return account;
    },

    getOrCreate(displayName) {
      let account = byName.get(displayName.toLowerCase());
      if (!account) {
        account = { id: crypto.randomBytes(16).toString("hex"), displayName, email: accountEmail(displayName), created: new Date().toISOString() };
        save(account);
        remember(account);
      }
      return account;
    },

    // email: an optional contact email (#120); an unusable one throws an EmailError and makes no account.
    async createWithPassword(displayName, plainPassword, { email } = {}) {
      if (byName.has(displayName.toLowerCase())) return null;
      if (!plainPassword || typeof plainPassword !== "string" || !plainPassword.trim()) {
        throw new Error("A non-empty password is required to create an account");
      }
      if (isServerAccountName(displayName)) {
        throw new Error("Server account names (CoreServer{n}, Server{n} or CoreServer-<PC>-{n}) cannot be created with a password");
      }
      const contactEmail = email == null || !String(email).trim() ? null : checkedEmail(String(email), null);
      const account = {
        id: crypto.randomBytes(16).toString("hex"),
        displayName,
        email: accountEmail(displayName),
        created: new Date().toISOString(),
        password: await hashPassword(plainPassword),
        ...(contactEmail ? { contactEmail } : {})
      };
      // Two registrations of one address at once: the hash above awaited, so look again.
      if (contactEmail && byEmail.has(contactEmail)) throw new EmailError("That email is already linked to another account", true);
      if (byName.has(displayName.toLowerCase())) return null;
      save(account);
      remember(account);
      return account;
    },

    async setPassword(account, plainPassword) {
      account.password = await hashPassword(plainPassword);
      save(account);
    },

    clearPassword(account) {
      delete account.password;
      save(account);
    },

    // build: the changelist of the client that logged in, kept as the build the account last played (the portal's My
    // account page reads the account's profiles as that build does).
    recordLogin(account, build) {
      account.lastLogin = new Date().toISOString();
      if (isChangelist(build)) account.lastBuild = String(build);
      save(account);
    },

    // The end of the account's last game connection (the friends' last-online, services/friends/lists.js).
    recordLastOnline(account) {
      account.lastOnline = new Date().toISOString();
      // The backend closing ends every connection too: not after its data folder is gone.
      if (fs.existsSync(path.join(dir, account.id, "account.json"))) save(account);
    },

    // The build of a client that refreshed its token: the account is still playing it.
    recordBuild(account, build) {
      if (!isChangelist(build) || account.lastBuild === String(build)) return;
      account.lastBuild = String(build);
      save(account);
    },

    // What the player plays on (accounts/platforms.js). A PS4 whose model isn't known (sure: false) leaves a "PS4 Pro" be.
    recordPlatform(account, played) {
      if (!played || account.platform === played.platform) return;
      if (!played.sure && played.platform === "PS4" && account.platform === "PS4 Pro") return;
      account.platform = played.platform;
      save(account);
    },

    // Where a player's login or token request came from (Core-Backend #390, accounts/bans.js): lastAddress, the address
    // an IP ban from the admin panel's player page bans, and hardware {hash, at}, the salted hash of the machine id Core's
    // launcher sent (never the id itself), which the game's own logins, sending none, are checked by. Saved on a change.
    recordAccess(account, { address, hardwareHash } = {}) {
      let changed = false;
      if (address && account.lastAddress !== address) {
        account.lastAddress = address;
        changed = true;
      }
      if (hardwareHash && account.hardware?.hash !== hardwareHash) {
        account.hardware = { hash: hardwareHash, at: new Date().toISOString() };
        changed = true;
      }
      if (changed) save(account);
    },

    // ban: {reason, at, until?} or null to lift it. A ban without until is permanent (every ban before #390 is one); one
    // with until ends then (accounts/bans.js isActiveBan).
    setBan(account, ban) {
      if (ban) account.banned = ban;
      else delete account.banned;
      save(account);
    },

    // Parental controls (services/contentcontrols/users.js): the content-controls user and its rules, or none.
    setContentControls(account, controls) {
      if (controls) account.contentControls = controls;
      else delete account.contentControls;
      save(account);
    },

    // The admin panel's Custom Matchmaking permission (Core-Backend #186): whether the player's party may open a custom
    // matchmaking key (matchmaking/service.js).
    setCustomMatchmaking(account, allowed) {
      if (allowed) account.customMatchmaking = true;
      else delete account.customMatchmaking;
      save(account);
    },

    // The account and everything saved for it (profiles, friends, cloud storage).
    remove(account) {
      byId.delete(account.id);
      byName.delete(account.displayName.toLowerCase());
      if (account.contactEmail && byEmail.get(account.contactEmail) === account) byEmail.delete(account.contactEmail);
      fs.rmSync(path.join(dir, account.id), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };
}
