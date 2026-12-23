import { lootEntry } from "../../../profiles/items.js";
import { McpError } from "../../../errors.js";
import { log } from "../../../log.js";
import { openPack } from "./OpenCardPack.js";

// The after-mission rewards screen (UFortMcpContext::OpenMissionRewards) opens every "Mission" pack at once:
// {cardPackItemIds}. A pack that can't be opened (an unknown id, or nothing in it could be given) is skipped and kept.
// When none opens, the batch is refused rather than answered with no items (#40).
// The llama store opens its llamas with it too, all of a kind in one go (UFortStoreContext, "[FortStorefront] OpenAllCardPacks"): from
// 13.40 (CL-14113327) at most FortStore.PackOpeningLimit, 10, a request, counted by the client (0xFFFF80093E5CD5F0). It reads the items
// and the displayLevel its pinata plays as for one llama, so a store llama may turn silver or gold here as well (OpenCardPack). 🟡 One
// level answers for all of them: the best one's, Core's choice. Mission packs keep 0.
export function openCardPackBatch({ req, session, notifications }) {
  const items = [];
  let refused;
  let displayLevel = 0;
  for (const packId of req.body?.cardPackItemIds ?? []) {
    try {
      const upgrade = !/^Mission/i.test(session.profile("profile0").profile.items[packId]?.attributes?.pack_source ?? "Store");
      const { info, granted } = openPack(session, String(packId), 0, { upgrade });
      items.push(...granted.map(lootEntry));
      if (upgrade) displayLevel = Math.max(displayLevel, info.displayRarityLevel ?? 0);
    } catch (error) {
      if (!(error instanceof McpError)) throw error;
      log("MCP", `OpenCardPackBatch: ${packId} not opened: ${error.message}`);
      refused ??= error;
    }
  }
  if (!items.length) throw refused ?? new McpError("errors.com.epicgames.fortnite.card_pack_empty", "No card pack to open");
  notifications.push({ type: "cardPackResult", primary: true, lootGranted: { tierGroupName: "", items }, displayLevel });
}
