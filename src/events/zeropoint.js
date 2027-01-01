import { currentBuild } from "../builds/context.js";
import { seasonMoment } from "../store/itemshop.js";
import { datedEvent, datedParts, datedSettings, datedWindows } from "./datedflags.js";
import { currentEventsConfig, seasonalEventsOn } from "./events.js";

// The Zero Point's last stage in Season 15: purple, with pulses. It is 15.50's (CL-15526472) alone: its BP_ZeroPoint_2Point0 grew by a third and came with
// BP_ZeroPoint_Destabalize_RWs, BP_ZP_PulseAudioController and the Destabilize materials; 15.21's has no stage, no pulse and no calendar event.
// 🟡 The event's name, DZP, isn't read from 15.50's packages (no longer at hand): a private server's calendar of 2021 has it beside the hunters' portals'
// real names, and a list of Epic's events has it as "Zero Point Destabilizing", from 15.50, 2 to 16 March 2021, in the server-events channel.
// The pulses went from every two minutes to every minute by 12 March (comicbook.com of that day), so the game may take their pace from the event's progress:
// it is served with its real start and end.
// client-events is enough for the game server and the players: 15.50 looks an event up there first and then in server-events (0x2D76FC1, its time since the
// start and until the end, and 0x2D84D20, whether it is on), whichever of the two asks.
const build1550 = 15526472;
const event = datedEvent("zeroPoint1550");

export function zeroPointStates(now = new Date(), changelist = currentBuild(), config = currentEventsConfig()) {
  if (Number(changelist) !== build1550 || !seasonalEventsOn() || (config?.mode ?? "auto") !== "auto") return [];
  const nowMs = now.getTime();
  return datedParts(datedWindows(event, datedSettings(config)[event.id], nowMs, seasonMoment(now, null, event.season, changelist).getTime()), nowMs, event.parts);
}
