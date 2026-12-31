import { currentBuild } from "../builds/context.js";

// Blockbuster's heroes that 4.0's (CL-4039451) and 4.1's (CL-4053532) data has before Epic released them. 4.0 names two of
// them "8-Bit PlaceHolder" and "Explorer PlaceHolder", and 4.1's have no portrait: their icon is Icon-Perk-Missing-M, the pink
// "PH" tile (Raven's is his own). Each is given or sold from the build it came with:
// - Archaeolo-Jess: the v4.2 Content Update's, in the Event Store from 23 May 2018, 8 PM ET (🟡 from 4.2's first day here);
// - The Cloaked Star: Update v4.40's (11 June 2018), Blockbuster Part 3's reward;
// - 8-Bit Demo: the v4.4 Content Update's (4.4.2, 19 June 2018), in the Event Store from 20 June, 8 PM ET.
const firstBuilds = [
  [/^hero:hid_outlander_zoneharvest_blockbuster_/i, 4072250],
  [/^hero:hid_ninja_myth02_/i, 4117433],
  [/^hero:hid_constructor_016_m_v1_blockbuster_/i, 4132537]
];

export const isReleased = (templateId) => firstBuilds.every(([pattern, build]) => !pattern.test(templateId) || Number(currentBuild()) >= build);
