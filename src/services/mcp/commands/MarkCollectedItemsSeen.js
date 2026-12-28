import { markCollectedSeen } from "../../../profiles/collections.js";

// 15.00's (CL-14835335) UFortMcpProfileCollections::MarkCollectedItemsSeen {variants: [{category, variant}]} (15.10 CL-15014719
// 0x32AABD0): the kinds a player looked at in the lobby's Collection (15.10 0x299CC70, from its two screens; in a match the player
// controller's MarkCollectionItemSeen goes to the server instead). The client has already changed its own copy (0x299CF90).
export function markCollectedItemsSeen({ req, tracker, profileId }) {
  if (profileId === "collections") markCollectedSeen(tracker, req.body?.variants);
}
