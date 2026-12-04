import { ltmOn } from "./ltms.js";

// The lobby's first-run prompt for the guided tutorial (PongooDev/CoreV2#912; the mode is events/ltms.js `tutorial`).
// UFortRuntimeOptions' bEnableGuidedTutorial is in the SDKs from 10.40 (CL-9380822, +0xBD9), off in the exe (11.10
// CL-9901083 +0xC99, the constructor 0x1E3B920) and not in the DefaultGame.ini of 10.40, 11.10 or 11.11. With it on, the Battle Royale lobby (11.10 0x3B42890,
// then 0x3B52020) shows FortTutorial_LobbyPopup_2 to a player whose client settings record has no bHasCompletedGuidedTutorial
// and who has under two matches. Its start queues Playlist_Tutorial_1; skipping it or finishing the tutorial sets the record,
// which the client keeps in its own cloud file. Served true while the mode is on, so the prompt never leads to a mode that
// is refused; otherwise it isn't named, as before.
const guidedTutorialBuild = 9380822;
export const tutorialRuntimeOptions = (build, settingsValue) =>
  (Number(build) >= guidedTutorialBuild && ltmOn("tutorial", build, settingsValue) ? ["bEnableGuidedTutorial=true"] : []);
