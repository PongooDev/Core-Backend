import { currentBuild } from "../builds/context.js";
import { isForeignTemplate } from "../gamedata/templates.js";
import { changeTemplate, fullProfile, trackChanges, visibleChanges } from "./changes.js";
import { accountViews, isAccountView, usesCommonProfiles, viewChanges, viewProfile, viewRevision } from "./common.js";
import { withLastMatchEnd } from "./matchreports.js";
import { questRarityChanges, questRarityProfile } from "./questrarity.js";
import { needsSetUp, setUpProfile } from "./setup.js";
import { settleVault } from "./vault.js";

// The profile Core saves a profile id's data in: 3.5's campaign, common_core and common_public are views of profile0
// (profiles/common.js).
export const storedProfileId = (profileId) => (isAccountView(profileId) ? "profile0" : profileId);

// Which of a profile's two revisions a request's rvn is. Up to 12.21 (CL-12353830) the client sends the profile's own, the
// profileRevision it was last given (12.21 0x101BAFA, 12.00 0xF8CD0A, 1.7.2 and 4.1 the same). From 12.40 (CL-12837456) it
// sends the profile state's command revision, the profileCommandRevision (14.40 0x141B320 reads the state's +0xF8, which
// 0x14168F0 sets from the response; the same in 12.50, 12.61 and 13.00 to 14.50). Compared with the wrong one, every
// command was answered with the whole profile. 12.30 isn't checked and keeps the older rule.
export const sendsCommandRevision = (changelist) => Number(changelist) >= 12837456;

// One command's view of an account's profiles: loads each on first use and saves the changed ones together.
export function openSession(profiles, accountId, { setUp = true } = {}) {
  const opened = new Map();

  // profile0's changes that are one view's.
  const changesOf = (tracker, viewId) => viewChanges(visibleChanges(tracker.changes), viewId, tracker.profile, changeTemplate);

  // A profile's changes that isn't one of the views.
  const ownChangesOf = (tracker, profileId) => {
    const changes = visibleChanges(tracker.changes, (templateId) => isForeignTemplate(templateId, tracker.profile.coreBuiltInEmotes));
    return profileId === "athena" ? questRarityChanges(changes) : changes;
  };

  // The revisions a profile had when this command began: {rvn, commandRevision}.
  const baseOf = (profileId) => {
    const { base, viewBases } = opened.get(storedProfileId(profileId));
    return isAccountView(profileId) ? viewBases[profileId] : base;
  };

  const clientHasBase = (profileId, clientRevision) => {
    const { rvn, commandRevision } = baseOf(profileId);
    return clientRevision === (sendsCommandRevision(currentBuild()) ? commandRevision : rvn);
  };

  // incremental: only this command's changes, for a client that has the profile as it was before it.
  function update(profileId, incremental) {
    const { tracker } = opened.get(storedProfileId(profileId));
    const base = baseOf(profileId).rvn;
    const { profile } = tracker;
    if (isAccountView(profileId)) {
      return {
        profileRevision: viewRevision(profile, profileId).rvn,
        profileId,
        profileChangesBaseRevision: base,
        profileChanges: incremental
          ? changesOf(tracker, profileId)
          : [{ changeType: "fullProfileUpdate", profile: viewProfile(fullProfile(profile), profileId) }],
        profileCommandRevision: viewRevision(profile, profileId).commandRevision
      };
    }
    return {
      profileRevision: profile.rvn,
      profileId,
      profileChangesBaseRevision: base,
      profileChanges: incremental
        ? ownChangesOf(tracker, profileId)
        : [{ changeType: "fullProfileUpdate", profile: profileId === "athena" ? withLastMatchEnd(questRarityProfile(fullProfile(profile)), profile) : fullProfile(profile) }],
      profileCommandRevision: profile.commandRevision
    };
  }

  // The ids the client knows profile0's changes by: the views that have some on 3.5 and later, profile0 before.
  const changedIds = (profileId, tracker) => {
    if (profileId !== "profile0" || !usesCommonProfiles(accountId)) return tracker.changes.length ? [profileId] : [];
    return accountViews.filter((viewId) => changesOf(tracker, viewId).length);
  };

  return {
    accountId,

    // Notifications a grant has for the account's own client, sent with this command's response (13.30's venture levels).
    notices: [],

    // Whether a gameserver holds the account's world profiles while its own client sends this command
    // (services/mcp/profile.js): its grants then leave the held stacks alone (profiles/items.js grantWorldStacks).
    worldHeldByServer: false,

    // The host's profile settings (profiles/store.js).
    settings: profiles.settings ?? {},

    // Whether the account has the profile, without making it.
    hasProfile(profileId) {
      const stored = storedProfileId(profileId);
      return opened.has(stored) || profiles.exists(accountId, stored);
    },

    profile(requestedId) {
      const profileId = storedProfileId(requestedId);
      if (!opened.has(profileId)) {
        const created = !profiles.exists(accountId, profileId);
        let profile = profiles.load(accountId, profileId);
        // A new profile0 or theater0 is set up as a command of its own first (profiles/setup.js), so this one starts from
        // it. No client has seen a profile made just now, so what it starts with leaves it at its first revision.
        if (setUp && needsSetUp(profile, profiles.settings ?? {})) {
          const setup = openSession(profiles, accountId, { setUp: false });
          setUpProfile(setup, profileId);
          setup.commit({ newRevision: !created });
          // The setup may only have noted a one-time migration (coreMigrations), which no tracked change saves.
          profiles.save(setup.profile(profileId).profile);
          profile = profiles.load(accountId, profileId);
        }
        const viewBases = profileId === "profile0"
          ? Object.fromEntries(accountViews.map((viewId) => [viewId, { ...viewRevision(profile, viewId) }]))
          : null;
        opened.set(profileId, { base: { rvn: profile.rvn, commandRevision: profile.commandRevision }, viewBases, tracker: trackChanges(profile) });
      }
      return opened.get(profileId).tracker;
    },

    // The revision the client last had of a profile when this command began, its view's for campaign, common_core
    // and common_public.
    revision(profileId) {
      const { profile } = this.profile(profileId);
      return isAccountView(profileId) ? viewRevision(profile, profileId).rvn : profile.rvn;
    },

    commit({ newRevision = true } = {}) {
      // A change to profile0 can fill or free the vault: its overflow follows (profiles/vault.js).
      const account = opened.get("profile0");
      if (account?.tracker.changes.length) {
        settleVault(account.tracker);
        // Whatever build asks, each of 3.5's views of profile0 counts the changes that are its (profiles/common.js), so
        // a 3.5 client's copy stays right while its account plays on an earlier build too.
        const { profile } = account.tracker;
        const views = Object.fromEntries(accountViews.map((viewId) => {
          const { rvn, commandRevision } = profile.coreViews?.[viewId] ?? account.viewBases[viewId];
          const changed = newRevision && changesOf(account.tracker, viewId).length > 0;
          return [viewId, { rvn: rvn + (changed ? 1 : 0), commandRevision: commandRevision + (changed ? 1 : 0) }];
        }));
        profile.coreViews = views;
      }
      const changed = [];
      for (const { tracker } of opened.values()) {
        if (tracker.changes.length && newRevision) {
          tracker.profile.rvn += 1;
          tracker.profile.commandRevision += 1;
        }
        if (tracker.changes.length || tracker.noted) changed.push(tracker.profile);
      }
      if (changed.length > 1 && profiles.saveAll) profiles.saveAll(changed);
      else for (const profile of changed) profiles.save(profile);
    },

    // The profiles this command changed, as MCP's profile notifications carry them (FProfileUpdateNotification).
    changedProfiles() {
      return [...opened].flatMap(([storedId, { tracker }]) => changedIds(storedId, tracker).map((profileId) => {
        const view = isAccountView(profileId);
        const { rvn, commandRevision } = view ? viewRevision(tracker.profile, profileId) : tracker.profile;
        return {
          profileId,
          changes: view ? changesOf(tracker, profileId) : ownChangesOf(tracker, profileId),
          revision: rvn,
          commandRevision
        };
      }));
    },

    // whole: other profiles of the account's that go along in full (multiUpdate), changed or not; one it doesn't have
    // is left out rather than made.
    // behind: those of whole the client was already behind on before this command; one the command also changed goes whole,
    // as its changes alone would start from a revision the client never had (Core-Backend #564: a pack's cosmetics given on the
    // purchase page, then its challenges at VerifyRealMoneyPurchase).
    response(profileId, clientRevision, notifications = [], whole = [], behind = []) {
      const result = { ...update(profileId, clientHasBase(profileId, clientRevision)), serverTime: new Date().toISOString() };
      const others = [...opened]
        .flatMap(([storedId, { tracker }]) => changedIds(storedId, tracker))
        .filter((id) => id !== profileId)
        .map((id) => update(id, true));
      for (const id of whole) {
        if (id === profileId || !this.hasProfile(id)) continue;
        const changed = others.findIndex((other) => other.profileId === id);
        if (changed >= 0 && !behind.includes(id)) continue;
        this.profile(id);
        if (changed >= 0) others[changed] = update(id, false);
        else others.push(update(id, false));
      }
      if (others.length) result.multiUpdate = others;
      if (notifications.length) result.notifications = notifications;
      return result;
    }
  };
}
