import { test } from "node:test";
import assert from "node:assert/strict";
import { createdPlotType, playerPlotType } from "../src/profiles/creative.js";
import { creativeRuntimeOptions } from "../src/services/links/islands.js";

// 11.00's Island Select (Creative_CreateIsland_UI's IslandTemplateDefinitions) adds TheHub_01 and FlatGrass_LargeV2, which
// the server's CreateNewIsland sends (PongooDev/CoreV2#861).
const v1100 = "9603448";
const v1100Early = "9562734";
const v1040 = "9380822";

test("11.00's island types: The Hub (TheHub_01) and Shoreline Island (FlatGrass_LargeV2); 10.40 has neither", () => {
  assert.equal(playerPlotType("CreativePlot:TheHub_01")?.name, "Grassy Hill Hub");
  assert.equal(playerPlotType("CreativePlot:FlatGrass_LargeV2")?.name, "Shoreline Island");
  for (const templateId of ["CreativePlot:thehub_01", "CreativePlot:flatgrass_largev2"]) {
    assert.ok(createdPlotType(templateId, v1100), templateId);
    assert.ok(createdPlotType(templateId, v1100Early), templateId);
    assert.equal(createdPlotType(templateId, v1040), null, templateId);
  }
  assert.ok(createdPlotType("/Game/Playgrounds/Items/Plots/FlatGrass_LargeV2.FlatGrass_LargeV2", v1100), "a link's islandType path");
  assert.equal(createdPlotType("CreativePlot:lagoon_large", v1100), null, "not in 11.00's Island Select");
});

test("11.00's hub loads the build's own hub: the hotfix turns bAutoloadRestrictedPlots on (PongooDev/CoreV2#853); 10.40's hotfix hasn't it", () => {
  assert.ok(creativeRuntimeOptions(v1100, null).includes("bAutoloadRestrictedPlots=true"));
  assert.ok(creativeRuntimeOptions(v1100Early, null).includes("bAutoloadRestrictedPlots=true"));
  assert.doesNotMatch(creativeRuntimeOptions(v1040, null).join(" "), /bAutoloadRestrictedPlots/);
});
