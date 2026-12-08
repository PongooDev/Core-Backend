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
