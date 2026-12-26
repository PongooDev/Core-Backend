import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { createSettingsStore } from "../src/settings/store.js";

// The rotation hour and the weekly length are on the Events page (settings.events) and on the Item Shop page (settings.itemShop), and the
// shop, the calendar and the season clock read the shop's.
const times = ({ rotationHour, weeklyDurationDays }) => [rotationHour, weeklyDurationDays];
const both = (settings) => [times(settings.get().events), times(settings.get().itemShop)];
const withData = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-shop-times-"));
  try {
    run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

test("the Item Shop page's times survive a change to any event setting", () => withData((dir) => {
  const settings = createSettingsStore(dir);
  settings.update({ itemShop: { rotationHour: 15, weeklyDurationDays: 14 } });
  settings.update({ events: { candyMultiplier: 2 } });
  assert.deepEqual(both(settings), [[15, 14], [15, 14]]);
  settings.update({ itemShop: { mode: "fnbr", rotationHour: 0, weeklyDurationDays: 7, custom: null, random: null } });
  assert.deepEqual(both(settings), [[0, 7], [0, 7]]);
}));

test("the Events page's times reach a shop that was never changed", () => withData((dir) => {
  const settings = createSettingsStore(dir);
  settings.update({ events: { rotationHour: 6 } });
  assert.deepEqual(both(settings), [[6, 7], [6, 7]]);
  assert.equal(settings.get().itemShop.mode, "fnbr");
  settings.update({ itemShop: { mode: "random" } });
  assert.deepEqual(both(settings), [[6, 7], [6, 7]]);
  assert.deepEqual(both(createSettingsStore(dir)), [[6, 7], [6, 7]]);
}));

test("times saved apart are read as the shop has had them", () => withData((dir) => {
  const file = path.join(dir, "settings.json");
  fs.writeFileSync(file, JSON.stringify({ itemShop: { mode: "random", rotationHour: 9, weeklyDurationDays: 3 }, events: { rotationHour: 0, weeklyDurationDays: 7 } }));
  assert.deepEqual(both(createSettingsStore(dir)), [[9, 3], [9, 3]]);
  fs.writeFileSync(file, JSON.stringify({ events: { rotationHour: 4 } }));
  assert.deepEqual(both(createSettingsStore(dir)), [[4, 7], [4, 7]]);
}));

test("the Events page shows and saves the custom season end as the same moment, in any time zone", () => {
  const panel = fs.readFileSync(new URL("../src/admin/panel.html", import.meta.url), "utf8");
  const [, shown] = /^\s*customSeasonEnd: (.*cfg\.customSeasonEnd.*),\r?$/m.exec(panel);
  const [, saved] = /^\s*customSeasonEnd: (form\.customSeasonEnd \?.*),\r?$/m.exec(panel);
  const [helper] = /^\s*const toLocalInput = .*$/m.exec(panel);
  const zone = process.env.TZ;
  try {
    for (const TZ of ["UTC", "Asia/Tokyo", "America/New_York", "Europe/Berlin"]) {
      process.env.TZ = TZ;
      for (const iso of ["2029-01-01T00:00:00.000Z", "2029-07-01T21:30:00.000Z"]) {
        const field = vm.runInThisContext(`((cfg) => { ${helper}\n return ${shown}; })`)({ customSeasonEnd: iso });
        assert.equal(vm.runInThisContext(`((form) => ${saved})`)({ customSeasonEnd: field }), iso, TZ);
      }
    }
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});
