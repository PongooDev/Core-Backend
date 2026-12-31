import express from "express";
import { requireAuth, requireOwnAccount } from "../../accounts/auth.js";
import { currentBuild } from "../../builds/context.js";
import { hasFounderChat } from "../../profiles/founders.js";

// General chat (UFortOnlineAccount, sub_692330): with bShouldJoinGlobalChat (DefaultGame.ini) the client joins one of
// elderChatRooms as its "Global" tab, and with bShouldJoinFounderChat plus bHasFounderChat one of founderChatRooms
// as "Founder". It tries each room in turn and joins it as an XMPP room on muc.<domain>.
export const generalChatRooms = { global: "Global", founders: "Founders", athena: "GlobalBattleRoyale" };
const maxMembersCount = 1000;

// The global rooms' message from the server at login (xmpp/service.js). Its sender is no account: the account service
// only answers its name (services/account/public.js), so adding, blocking or searching for it finds nobody.
export const chatService = { id: "c04e0000c04e0000c04e0000c04e0000", displayName: "Core" };
export const chatWelcome = {
  rooms: [generalChatRooms.global, generalChatRooms.athena],
  sender: chatService,
  text: "Made by Core @ discord.gg/coreuni"
};

// Core-Backend #198: asking for rooms, the client first leaves its Global tab's room, and asks in the same frame
// (2.5's sub_D1B9D0: sub_D1DF80 sends the leave, then sub_D29410 the request). On the answer it joins the recommended
// room only if that leave has completed: sub_D1D4C0 skips the Global tab while it's still in a room, and the tab's
// join (sub_74E210) refuses "while already in ... a room". Nothing tries again, so an answer handled before the leave's
// result leaves Global on "Joining general chat" for good: switching from Battle Royale's lobby to Save the World
// (GlobalBattleRoyale -> Global) and back. Epic's chat service answered over the internet; here the answer can win.
// So it waits for the leave (which the client sends with the request), then a moment longer for the client to handle
// it, before answering. The Founders room is the same in both sub games and isn't left.
// Core-Backend #225: the leave and the request travel separately (3.1: sub_D2FE90 -> sub_D36AB0 sends the leave with
// sub_D390B0, then the request with sub_D457A0), so the leave can also arrive first. The client still has to handle
// its result, and an answer sent at once could beat it just the same (sub_D388D0 then skips the Global tab silently).
// So the moment after the leave counts from the leave itself, whether it came before or after the request.
const leftRoomsTimeoutMs = 3000;
const afterLeaveMs = 1000;

// A chat that left and rejoined Global every few minutes (4.1, after the backend restarted with the game open): the client's
// chat goes back into every room it was in as soon as it is connected again (Global, Founders and Battle Royale's), but
// the Founders tab only counts a room it asked for itself (4.1 RVA 0x72DC90). At the next answer it joins Founders again,
// JoinPublicRoom fails with "already joined room" (0x27D6E30), and a failed join asks for rooms again after up to 9
// minutes (0xE769C0: RecommendChatFailureDelay, BackoffMultiplier and RandomWindow in DefaultGame.ini), each time leaving
// Global first and each time failing again. So before the answer the client is taken out of the rooms it rejoined by
// itself, which it handles as any exit ("Server initiated room exit", 0x27CB060), and the answer's joins work.
// 6.20 moved general chat to UFortChatManager (cloudstorage.js), whose rejoining hasn't been read: left as it was.
const chatManagerBuild = 4497486;

async function afterGlobalRoomLeft(xmpp, accountId, target) {
  const globalRooms = [generalChatRooms.global, generalChatRooms.athena];
  const allRooms = Object.values(generalChatRooms);
  const ejects = Number(currentBuild()) < chatManagerBuild;
  let ejected = ejects && xmpp.leaveRejoined(accountId, allRooms.filter((name) => name !== target));
  await xmpp.leftRooms(accountId, globalRooms, leftRoomsTimeoutMs);
  // The Global tab leaves its own room; one it doesn't count as its own is still there now.
  if (ejects && xmpp.leaveRejoined(accountId, [target])) ejected = true;
  xmpp.askedForRooms(accountId);
  const wait = xmpp.lastLeftRoom(accountId, ejected ? allRooms : globalRooms) + afterLeaveMs - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

export function chatRoutes({ tokens, xmpp, profiles }) {
  const router = express.Router();
  const room = (roomName) => ({ roomName, currentMembersCount: xmpp.roomOccupants(roomName), maxMembersCount });
  // Founders chat is a founder's (Save the World's pack holders'): with the admin panel's founders access on (its
  // default) every account is one (profiles/founders.js); otherwise the account's own profile says.
  const isFounder = (accountId) => profiles?.settings?.ownsSaveTheWorld?.(accountId) === true
    || (Boolean(profiles?.exists(accountId, "profile0")) && hasFounderChat(profiles.load(accountId, "profile0")));

  // Everyone who played the 1.x builds before Battle Royale bought a founder's pack (paid early access); a Core account
  // without one gets no founders room (bHasFounderChat false), as Epic's answer to a Battle Royale-only account.
  router.post("/fortnite/api/game/v2/chat/:accountId/recommendGeneralChatRooms/:platform", requireAuth(tokens), requireOwnAccount, async (req, res) => {
    await afterGlobalRoomLeft(xmpp, req.params.accountId, generalChatRooms.global);
    const founder = isFounder(req.params.accountId);
    res.json({
      elderChatRooms: [room(generalChatRooms.global)],
      founderChatRooms: founder ? [room(generalChatRooms.founders)] : [],
      bIsElder: false,
      bHasFounderChat: founder
    });
  });

  // 1.7.2 asks per sub game (/recommendGeneralChatRooms/{Campaign|Athena}/{platform}) and reads a new
  // FGeneralChatRecommendations: globalChatRooms (was elderChatRooms) and founderChatRooms, each room with a
  // publicFacingShardName, and the flags bNeedsPaidAccessForGlobalChat, bNeedsPaidAccessForFounderChat,
  // bIsGlobalChatDisabled, bIsFounderChatDisabled and bIsSubGameGlobalChatDisabled. Battle Royale gets a global room of
  // its own (🟡 Core's rooms) and the same Founders room as Save the World: the client asks again for each sub game it
  // enters (sub_7191F0) and its handler (sub_7147B0) treats an empty founderChatRooms with bIsFounderChatDisabled as
  // "founder chat is currently disabled in the backend", which the Founders tab shows as "Currently unavailable."
  // (Core-Backend #62: it only worked once Save the World had joined the Founders room).
  // Entering Athena the client only asks with bIsAthenaGlobalChatEnabled, which the system hotfix turns on
  // (services/fortnite/cloudstorage.js, Core-Backend #238); its login asks once as sub game "[NoMode]" (3.2 0xC4B520).
  // 6.20 asks from UFortChatManager, which keeps that setting itself, and starts in Athena: without it the Founders tab
  // was never given a room in Battle Royale's lobby (Core-Backend #344, cloudstorage.js).
  // 7.00 (CL-4629139) renamed the request: UFortChatManager's URL (its constructor, 0x14FF2B0) is
  // /api/game/v2/chat/`accountId/reserveGeneralChatRooms/`subgame/`platform, and 6.31's recommendGeneralChatRooms is gone
  // from its exe (its strings against 6.31's). Its answer, FGeneralChatReturn (7.00's SDK: GlobalChatRooms and
  // FounderChatRooms of FGeneralChatRoom {RoomName, CurrentMembersCount, MaxMembersCount, PublicFacingShardName} and the
  // five flags), is the one below, so both names get it. Without it 7.00's Global and Founders tabs were never given a room.
  // A non-founder is answered no Founders room and bNeedsPaidAccessForFounderChat: 12.00's HandleReserveChatRoomsComplete
  // (0x...90AA1A40) then disables the tab with reason 3, "NOT joinining Founder chat, requires founder tier upgrade"
  // ("Purchase required to access founder chat."), where an empty list with bIsFounderChatDisabled would read as the
  // backend having founder chat switched off.
  const generalChatRoomsOfSubGame = async (req, res) => {
    const athena = req.params.subGame.toLowerCase() === "athena";
    await afterGlobalRoomLeft(xmpp, req.params.accountId, athena ? generalChatRooms.athena : generalChatRooms.global);
    const shard = (roomName) => ({ ...room(roomName), publicFacingShardName: "" });
    const founder = isFounder(req.params.accountId);
    res.json({
      globalChatRooms: [shard(athena ? generalChatRooms.athena : generalChatRooms.global)],
      founderChatRooms: founder ? [shard(generalChatRooms.founders)] : [],
      bNeedsPaidAccessForGlobalChat: false,
      bNeedsPaidAccessForFounderChat: !founder,
      bIsGlobalChatDisabled: false,
      bIsFounderChatDisabled: false,
      bIsSubGameGlobalChatDisabled: false
    });
  };
  router.post("/fortnite/api/game/v2/chat/:accountId/recommendGeneralChatRooms/:subGame/:platform", requireAuth(tokens), requireOwnAccount, generalChatRoomsOfSubGame);
  router.post("/fortnite/api/game/v2/chat/:accountId/reserveGeneralChatRooms/:subGame/:platform", requireAuth(tokens), requireOwnAccount, generalChatRoomsOfSubGame);

  return router;
}
