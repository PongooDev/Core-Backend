import fs from "node:fs";
import path from "node:path";
import { readJson, writeJson } from "../json-file.js";
import { log } from "../log.js";

// The settings an admin pinned to the panel's Dashboard: only which ones and in what order, never a value. A pinned
// setting is read and saved through its own page's routes, so a pin gives nobody more access than they have there.
// Kept per owner: an admin credential's id, or localOwner for this PC without one.
export const pinPages = ["matchmaking", "friends", "news", "shop", "battlepass", "events", "challenges", "tournaments", "arena", "creative", "backup", "settings"];
export const localOwner = "local";
export const maxPins = 40;

const text = (value, max) => (typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null);

// { page, key (the setting on that page, panel.html pinUnits), title, tab (the page's sub-tab, or null), inline (shown on
// the Dashboard itself; else a shortcut to it) } or null.
export function pinValue(given) {
  if (!given || typeof given !== "object" || !pinPages.includes(given.page)) return null;
  const key = text(given.key, 300);
  const title = text(given.title, 160);
  const tab = given.tab === undefined || given.tab === null ? null : text(given.tab, 80);
  if (!key || !title || (given.tab && !tab)) return null;
  return { id: `${given.page}/${key}`, page: given.page, key, title, tab, inline: given.inline !== false };
}

export function createPinStore(dataDir) {
  const file = dataDir ? path.join(dataDir, "admin-pins.json") : null;
  const owners = new Map();

  if (file && fs.existsSync(file)) {
    try {
      for (const [owner, list] of Object.entries(readJson(file)?.pins ?? {})) {
        const kept = new Map((Array.isArray(list) ? list : []).map(pinValue).filter(Boolean).map((pin) => [pin.id, pin]));
        owners.set(owner, [...kept.values()].slice(0, maxPins));
      }
    } catch (error) {
      // Pins are a convenience: a damaged file starts empty rather than keeping the panel or the backend from working.
      log("Core", `The Dashboard's pins couldn't be read: ${error.message}`);
      owners.clear();
    }
  }

  const list = (owner) => (owners.get(owner) ?? []).map((pin) => ({ ...pin }));
  // Written before it is kept, so a write that fails leaves what the file has.
  const save = (owner, pins) => {
    const next = new Map(owners);
    if (pins.length) next.set(owner, pins);
    else next.delete(owner);
    if (file) writeJson(file, { pins: Object.fromEntries(next) });
    if (pins.length) owners.set(owner, pins);
    else owners.delete(owner);
    return list(owner);
  };

  return {
    list,
    // Adds the pin at the end; one already there keeps its place. null when the owner has maxPins.
    add(owner, pin) {
      const pins = list(owner);
      const index = pins.findIndex((other) => other.id === pin.id);
      if (index >= 0) pins[index] = pin;
      else if (pins.length >= maxPins) return null;
      else pins.push(pin);
      return save(owner, pins);
    },
    remove(owner, ids) {
      return save(owner, list(owner).filter((pin) => !ids.includes(pin.id)));
    },
    // ids in their new order; pins it doesn't name (made in another browser meanwhile) stay, after them.
    order(owner, ids) {
      const place = (pin) => (ids.includes(pin.id) ? ids.indexOf(pin.id) : ids.length);
      return save(owner, list(owner).sort((a, b) => place(a) - place(b)));
    },
    forget(owner) {
      if (owners.has(owner)) save(owner, []);
    }
  };
}
