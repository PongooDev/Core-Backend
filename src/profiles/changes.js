import { isForeignTemplate } from "../gamedata/templates.js";
import { alertCategoryNames, hasMovedPackages, toBuildPaths } from "../gamedata/world.js";

// The template of the item each item change is about, kept off the change itself (which goes to the client as is).
const changeTemplates = new WeakMap();

export function trackChanges(profile) {
  const changes = [];
  const record = (change, templateId) => {
    changeTemplates.set(change, templateId);
    changes.push(change);
  };

  return {
    profile,
    changes,
    // Set when only Core's own bookkeeping (a core... field) changed: the profile is saved without a new revision.
    noted: false,

    addItem(itemId, item) {
      profile.items[itemId] = item;
      record({ changeType: "itemAdded", itemId, item }, item.templateId);
    },

    removeItem(itemId) {
      const templateId = profile.items[itemId]?.templateId;
      delete profile.items[itemId];
      record({ changeType: "itemRemoved", itemId }, templateId);
    },

    setQuantity(itemId, quantity) {
      profile.items[itemId].quantity = quantity;
      record({ changeType: "itemQuantityChanged", itemId, quantity }, profile.items[itemId].templateId);
    },

    setItemAttribute(itemId, attributeName, attributeValue) {
      profile.items[itemId].attributes[attributeName] = attributeValue;
      record({ changeType: "itemAttrChanged", itemId, attributeName, attributeValue }, profile.items[itemId].templateId);
    },

    // The delta says null for an attribute that's gone.
    removeItemAttribute(itemId, attributeName) {
      delete profile.items[itemId].attributes[attributeName];
      record({ changeType: "itemAttrChanged", itemId, attributeName, attributeValue: null }, profile.items[itemId].templateId);
    },

    setStat(name, value) {
      profile.stats.attributes[name] = value;
      changes.push({ changeType: "statModified", name, value });
    },

    // The delta says null for a stat that's gone.
    removeStat(name) {
      delete profile.stats.attributes[name];
      changes.push({ changeType: "statModified", name, value: null });
    }
  };
}

// mission_alert_redemption_record as the requesting build can read it: 1.7.2 to 2.1 key lastClaimTimesMap by their own
// EFortMissionAlertCategory, and an account that played on a later one has more keys (1.11's MiniBoss). One unknown name hangs the
// client (CoreV2 #1212, 1.7.2 CL-3700114): JsonValueToUProperty (0x1E2D8A0) gives up on the map before its Rehash (0x13C0400), and
// GetMissionAlertQuotaRemaining (0x2D38B90), asked for each alert as Save the World's map opens, then looks StormLow up in a map with
// elements but no hash (FindId, 0x9D5F10): element 0 follows itself for ever. The saved record keeps every key.
function readableAlertRecord(record) {
  const names = record?.lastClaimTimesMap && alertCategoryNames();
  if (!names || Object.keys(record.lastClaimTimesMap).every((name) => names.has(name))) return record;
  return { ...record, lastClaimTimesMap: Object.fromEntries(Object.entries(record.lastClaimTimesMap).filter(([name]) => names.has(name))) };
}
const alertRecord = "mission_alert_redemption_record";

function readableStats(stats) {
  const record = stats?.attributes?.[alertRecord];
  const readable = readableAlertRecord(record);
  return readable === record ? stats : { ...stats, attributes: { ...stats.attributes, [alertRecord]: readable } };
}

// A survivor as the requesting build finds its portrait: the profile keeps the name every build before 15.30 has, and 15.30's is in its
// Save the World plugin (gamedata/world.js toBuildPaths).
function withBuildPortrait(item) {
  const portrait = item?.attributes?.portrait;
  return typeof portrait === "string" && portrait ? { ...item, attributes: { ...item.attributes, portrait: toBuildPaths(portrait) } } : item;
}

// What a client of the requesting build is sent: everything but the items whose template only other builds have
// (src/gamedata/templates.js) and the alert claims it can't read; the saved profile keeps them.
export function fullProfile({ version, wipeNumber, stats, items, coreBuiltInEmotes }, isHidden = (templateId) => isForeignTemplate(templateId, coreBuiltInEmotes)) {
  const hidden = Object.keys(items).filter((itemId) => isHidden(items[itemId].templateId));
  if (hidden.length) {
    items = { ...items };
    for (const itemId of hidden) delete items[itemId];
  }
  if (hasMovedPackages()) items = Object.fromEntries(Object.entries(items).map(([itemId, item]) => [itemId, withBuildPortrait(item)]));
  return { version, wipeNumber, stats: readableStats(stats), items };
}

// The template of the item a change is about (undefined for a stat's).
export const changeTemplate = (change) => changeTemplates.get(change);

export function visibleChanges(changes, isHidden = isForeignTemplate) {
  return changes.filter((change) => !(changeTemplates.has(change) && isHidden(changeTemplates.get(change))))
    .map((change) => {
      if (change.changeType === "itemAdded" && hasMovedPackages()) {
        const item = withBuildPortrait(change.item);
        if (item === change.item) return change;
        // The copy keeps its template: the views of profile0 sort the changes by it (profiles/session.js).
        const sent = { ...change, item };
        changeTemplates.set(sent, changeTemplates.get(change));
        return sent;
      }
      if (change.changeType !== "statModified" || change.name !== alertRecord) return change;
      const value = readableAlertRecord(change.value);
      return value === change.value ? change : { ...change, value };
    });
}
