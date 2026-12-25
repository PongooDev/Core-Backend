import express from "express";
import { requireAuth, requireOwnAccount } from "../../accounts/auth.js";
import { hashPassword, verifyPassword } from "../../accounts/password.js";
import { sendError } from "../../errors.js";

// Epic's content-controls service (parental controls, content-controls-prod.ol.epicgames.net).
// FOnlineContentControlsServiceMcp (9.21 IDA ctor 0x3AE420, vtable 0x4104868) holds five paths (21.40 PDB names):
//   DownloadUserUrl  "/'UserId"                              GET  -> FContentControlsDownloadUserResult
//   CreateUserUrl    "" (empty: the service root)            body FContentControlsServiceCreateUserParams
//   VerifyUserUrl    "/'UserId/verify-pin"                   body FContentControlsServiceVerifyUserParams
//   DownloadRulesUrl "/'UserId/rules/namespaces/'Namespace"  GET  -> FContentControlsDownloadRulesResult
//   UpdateRulesUrl   "/'UserId/rules/namespaces/'Namespace"  body FContentControlsServiceUpdateRulesParams
// CreateUser, VerifyUser and UpdateRules complete with FOnlineError only, so the client reads just success or the
// error. All three are POSTs with a JSON body (14.20 CL-14354056: 0xFFFF80092BAE77A0, 0xFFFF80092BB39790, 0xFFFF80092BB37770).
//
// Saved per account as account.contentControls: { enabled, pin: {salt, hash} (scrypt, never plain), ageGate,
// pinGatedPurchasingEnabled, rules, wrongPins: {count, at} }. No record means no controls, so nobody is locked out.

// FContentControlsRules' JSON names (9.21 strings 0x41045B8..; canRecieveInGameItems is Epic's spelling). 9.30's
// client reads these. 14.10 and 14.20 have four more (14.20's serializer 0xFFFF80092BB26A20), which older clients skip; one left out
// of the answer is false or "none" to them, which the game takes as forbidden:
// - disabled: the PIN screen's "Disable Parental Controls" (0xFFFF80093073BE20) only saves the rules with it set, and controls are
//   on while the user was downloaded and it isn't (0xFFFF80092D6B4EF0), so the user and the PIN stay for turning them on again.
// - canUseTextChat, and "View and Share User Generated Content", which sets ugcViewing and ugcSharing to "none" or "all": with
//   "none" players can only play Creative alone (0xFFFF80092D16DEF0 restricts every volume).
const ruleDefaults = {
  disabled: false,
  allowedToAcquire: true,
  allowedToMakePurchases: true,
  canSeeMatureLanguage: true,
  canAcceptFriendRequest: true,
  canRecieveInGameItems: true,
  canSeeThirdPartyNames: true,
  canDisplayMyUserName: true,
  canSeeOtherPlayersNames: true,
  canUseVoiceChat: true,
  canVoiceChatWithUnknowns: true,
  playtimeReportingFrequency: "none",
  purchaseReportingEnabled: false,
  canUseTextChat: true,
  ugcViewing: "all",
  ugcSharing: "all",
};

export function contentControlsUser(account) {
  const controls = account?.contentControls;
  return {
    principalId: account?.id,
    ageGate: controls?.ageGate ?? 0,
    contentControlsEnabled: Boolean(controls?.enabled),
    pinGatedPurchasingEnabled: Boolean(controls?.enabled && controls?.pinGatedPurchasingEnabled),
  };
}

export function contentControlsRules(account) {
  const saved = account?.contentControls?.enabled ? account.contentControls.rules : null;
  const rules = { ...ruleDefaults };
  for (const [key, fallback] of Object.entries(ruleDefaults)) {
    if (saved && typeof saved[key] === typeof fallback) rules[key] = saved[key];
  }
  return rules;
}

const validPin = (pin) => typeof pin === "string" && /^\d{4,8}$/.test(pin);

const pinError = (res) => sendError(res, 403, "errors.com.epicgames.oss.onlinecontentcontrolsservicemcp.invalid_pin",
  "The PIN is incorrect");

// The PIN screen says "Too many incorrect attempts, please try again later." to this error and "Pin is not correct" to any other
// (14.20 0xFFFF80093073EDE0). 🟡 Epic's numbers aren't recorded: Core refuses every PIN for 15 minutes after five wrong ones in a row.
export const maxWrongPins = 5;
export const wrongPinsMs = 15 * 60 * 1000;
const tooManyPins = (res) => sendError(res, 403, "errors.com.epicgames.content_controls.too_many_pin_attempts",
  "Too many incorrect PIN attempts");

export function contentControlsRoutes({ tokens, accounts }) {
  const router = express.Router();
  const auth = requireAuth(tokens);

  const accountFor = (req, res) => {
    const account = accounts.get(req.params.accountId ?? req.session.accountId);
    if (!account) sendError(res, 404, "errors.com.epicgames.account.account_not_found", "Account not found");
    return account;
  };

  // Whether the PIN is the account's; if not, the request is answered. An attempt counts as wrong until it has proven right, so
  // several sent at once can't get past the limit.
  const pinIsRight = async (account, pin, res) => {
    const { count = 0, at = 0 } = account.contentControls.wrongPins ?? {};
    const recent = Date.now() - at < wrongPinsMs ? count : 0;
    if (recent >= maxWrongPins) {
      tooManyPins(res);
      return false;
    }
    const checked = account.contentControls.pin;
    accounts.setContentControls(account, { ...account.contentControls, wrongPins: { count: recent + 1, at: Date.now() } });
    const right = await verifyPassword(String(pin ?? ""), checked);
    // The admin panel may have cleared the controls meanwhile.
    if (!right || account.contentControls?.pin !== checked) {
      pinError(res);
      return false;
    }
    const { wrongPins, ...controls } = account.contentControls;
    accounts.setContentControls(account, controls);
    return true;
  };

  // DownloadUser: {"data": FContentControlsUser} (#444, 9.21 0x3CDC80; parse 0x418A20/0x419010). A success is all the
  // client reads as "controls on": UFortContentControlsManager::OnDownloadUserComplete copies the user, then sets its
  // enabled flag (+0xA4 on 10.40 CL-9380822, 0x8941A80DA; 9.41 sub_9867AD8D0 +0x74) to 1 whatever contentControlsEnabled
  // said, so Settings shows "LOCKED BY PARENTAL CONTROLS" (PongooDev/CoreV2#819). A user with no controls therefore gets
  // the error path, which leaves the flag off: user_not_found, as for UpdateRules below. 12.00 (CL-11556442, RVA 0x1F08570)
  // still sets the flag (+0xAC) on any success, so its lobby's 404 here is this answer.
  router.get("/content-controls/:accountId", auth, (req, res) => {
    const account = accounts.get(req.params.accountId);
    if (!account?.contentControls?.enabled) {
      return sendError(res, 404, "errors.com.epicgames.oss.onlinecontentcontrolsservicemcp.user_not_found",
        "Content controls aren't set up for this account");
    }
    res.json({ data: contentControlsUser(account) });
  });

  // CreateUser: FContentControlsServiceCreateUserParams {principalId, pin, pinConfirm} on the service root (CreateUserUrl
  // is empty). Sets the PIN and turns controls on.
  router.post("/content-controls", auth, async (req, res) => {
    const { principalId, pin, pinConfirm } = req.body ?? {};
    if (principalId && principalId !== req.session.accountId) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "This token cannot act for that account");
    }
    const account = accounts.get(req.session.accountId);
    if (!account) return sendError(res, 404, "errors.com.epicgames.account.account_not_found", "Account not found");
    if (account.contentControls?.enabled) {
      return sendError(res, 409, "errors.com.epicgames.oss.onlinecontentcontrolsservicemcp.already_exists",
        "Content controls are already set up for this account");
    }
    if (!validPin(pin) || pin !== pinConfirm) {
      return sendError(res, 400, "errors.com.epicgames.common.json_mapping_error", "pin and pinConfirm must be the same 4-8 digits");
    }
    accounts.setContentControls(account, {
      enabled: true, pin: await hashPassword(pin), ageGate: 0, pinGatedPurchasingEnabled: true, rules: { ...ruleDefaults },
    });
    res.json({ data: contentControlsUser(account) });
  });

  // VerifyUser: FContentControlsServiceVerifyUserParams {pin}.
  router.post("/content-controls/:accountId/verify-pin", auth, requireOwnAccount, async (req, res) => {
    const account = accountFor(req, res);
    if (!account) return;
    if (!account.contentControls?.enabled) return res.status(204).end();
    if (!(await pinIsRight(account, req.body?.pin, res))) return;
    res.status(204).end();
  });

  // DownloadRules (9.30 0x3DEDC0, parse 0x42B2A0): {"data": {"result", "namespaceSetting", "userSetting"}}; the
  // manager keeps "result" (0x17535A0).
  router.get("/content-controls/:accountId/rules/namespaces/:namespace", auth, (req, res) => {
    const rules = contentControlsRules(accounts.get(req.params.accountId));
    res.json({ data: { result: rules, namespaceSetting: rules, userSetting: rules } });
  });

  // UpdateRules: FContentControlsServiceUpdateRulesParams, the rules plus {pin}.
  router.post("/content-controls/:accountId/rules/namespaces/:namespace", auth, requireOwnAccount, async (req, res) => {
    const account = accountFor(req, res);
    if (!account) return;
    if (!account.contentControls?.enabled) {
      return sendError(res, 404, "errors.com.epicgames.oss.onlinecontentcontrolsservicemcp.user_not_found",
        "Content controls aren't set up for this account");
    }
    if (!(await pinIsRight(account, req.body?.pin, res))) return;
    const controls = account.contentControls;
    const rules = { ...ruleDefaults, ...controls.rules };
    for (const [key, fallback] of Object.entries(ruleDefaults)) {
      if (typeof req.body?.[key] === typeof fallback) rules[key] = req.body[key];
    }
    accounts.setContentControls(account, { ...controls, rules });
    res.json({ data: { result: rules, namespaceSetting: rules, userSetting: rules } });
  });

  return router;
}
