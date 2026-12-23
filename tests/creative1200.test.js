import { test } from "node:test";
import assert from "node:assert/strict";
import { createdPlotType, playerPlotType } from "../src/profiles/creative.js";

// 12.00's Island Select (Creative_CreateIsland_UI's IslandTemplateDefinitions) adds five island types, which the server's
// CreateNewIsland sends (PongooDev/CoreV2#1009: "CreativePlot:shark_large isn't an island type").
const v1200 = "11556442";
const v1150 = "11265652";
const added = {
  "CreativePlot:SandBar_LargeV2": "Archipelago Island",
  "CreativePlot:Escape_Large": "Horseshoe Island",
  "CreativePlot:Shark_Large": "The Shark",
  "CreativePlot:TheHub_FlatGrid": "Flat Grid Hub",
  "CreativePlot:TheHub_FloatingIsland": "Floating Island Hub"
};

test("12.00's island types are made on 12.00 and not before", () => {
  for (const [templateId, name] of Object.entries(added)) {
    assert.equal(playerPlotType(templateId)?.name, name, templateId);
    assert.ok(createdPlotType(templateId, v1200), templateId);
    assert.ok(createdPlotType(templateId.toLowerCase(), v1200), templateId);
    assert.equal(createdPlotType(templateId, v1150), null, templateId);
  }
  assert.ok(createdPlotType("/Game/Playgrounds/Items/Plots/Shark_Large.Shark_Large", v1200), "a link's islandType path");
  assert.ok(createdPlotType("CreativePlot:flatgrass_largev2", v1200), "11.00's types stay");
});

// 13.30's list adds Arena_Large_01 (Arena Island, 13.40's Fortilla Island) and 13.40's Arena_Large_02 (Debris Island).
test("Fortilla Island is made from 13.30 and Debris Island from 13.40", () => {
  assert.ok(createdPlotType("CreativePlot:Arena_Large_01", "13884634"));
  assert.equal(createdPlotType("CreativePlot:Arena_Large_01", "13777676"), null);
  assert.equal(createdPlotType("CreativePlot:Arena_Large_02", "13884634"), null);
  assert.deepEqual(["CreativePlot:Arena_Large_01", "CreativePlot:Arena_Large_02"].map((id) => createdPlotType(id, "14113327")?.name), ["Fortilla Island", "Debris Island"]);
});
