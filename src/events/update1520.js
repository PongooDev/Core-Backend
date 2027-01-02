// 15.20's (CL-15070882), 15.21's (CL-15083856), 15.30's (CL-15341163), 15.50's (CL-15526472), 16.00's (CL-15685441), 16.10's (CL-15913292), 16.20's (CL-15987165), 16.30's (CL-16163563) and 16.40's (CL-16218553) DefaultEngine.ini lost the line 15.10's has beside p.DefaultAsyncDt=0.03333,
// "p.UseAsyncInterpolation = 0", so the game's own default runs: 1 (15.20 0x8FA9EA0). The game then reads its physics bodies between
// two steps, late, and a motorboat's floats, which push by the speed they read, throw it out of the water again and again. The driver's
// client simulates the boat, so the hotfix gives it 15.10's value, in DefaultEngine.ini's [ConsoleVariables] (as
// events/stormdestruction.js's switch goes). CoreV2 sets it on its server itself (FEngineLoop). 🟡 Epic's own hotfix isn't kept.
export const asyncInterpolationBuilds = [15070882, 15083856, 15341163, 15526472, 15685441, 15913292, 15987165, 16163563, 16218553];

// DefaultEngine.ini's console variables for the build, "" elsewhere.
export function update1520EngineSection(changelist) {
  return asyncInterpolationBuilds.includes(Number(changelist)) ? ["[ConsoleVariables]", "p.UseAsyncInterpolation=0", ""].join("\r\n") : "";
}
