import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { athenaCosmetics } from "../src/gamedata/athena.js";
import { bannerIds } from "../src/gamedata/banners.js";
import { addSeasonXp, fullLockerState, grantCosmetic, grantFullLocker, grantLockerStyles, grantPanelCosmetics, removeFullLocker } from "../src/profiles/athena.js";
import { findItem, heldTemplates } from "../src/profiles/items.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { createFrameParser, encodeFrame } from "../src/stomp/service.js";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Battle Royale's locker (Core-Backend #77): the starters, then what is earned (victory umbrellas, season level rewards)
// or bought; giveAllCosmetics gives everything.
const agent18 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-Live-CL-3724489";

function command(port, { accountId, token }, name, profileId, body = {}) {
  const text = JSON.stringify(body);
  return send({
    host: "127.0.0.1",
    port,
    method: "POST",
    path: `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=-1`,
    headers: { "User-Agent": agent18, Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) }
  }, text);
}
const updateOf = (body, profileId) => [body, ...(body.multiUpdate ?? [])].find((update) => update.profileId === profileId);
const athena = async (port, player) => updateOf((await command(port, player, "QueryProfile", "athena")).body, "athena").profileChanges[0].profile;

// Core-Backend #84, #157: a win in solo, duo or squad gives The Umbrella and, to a founder (an account that owns Save the
// World, as every test account does with defaultFoundersAccess on), the Founder's Umbrella too, never the Duo or Squad Umbrella.
test("a win in a main playlist gives 1.8 founders The Umbrella and the Founder's Umbrella, and only a win does", async () => {
  const backend = await startBackend();
  try {
    const winner = await userLogin(backend.port, "Winner18");
    const second = await userLogin(backend.port, "Second18");
    for (const player of [winner, second]) {
      const items = (await athena(backend.port, player)).items;
      assert.ok(!items["AthenaGlider:squad_umbrella"] && !items["AthenaGlider:founderumbrella"] && !items["AthenaGlider:solo_umbrella"]);
    }
    const dedicated = await dedicatedServerToken(backend.port);
    await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 9, results: [
      { accountId: winner.accountId, place: 1, kills: 3, secondsAlive: 900 },
      { accountId: second.accountId, place: 2, kills: 0, secondsAlive: 800 }] });
    const items = (await athena(backend.port, winner)).items;
    assert.ok(items["AthenaGlider:founderumbrella"] && items["AthenaGlider:solo_umbrella"]);
    assert.ok(!items["AthenaGlider:squad_umbrella"] && !items["AthenaGlider:duo_umbrella"]);
    assert.ok(!(await athena(backend.port, second)).items["AthenaGlider:founderumbrella"]);
    assert.equal((await command(backend.port, winner, "EquipBattleRoyaleCustomization", "athena",
      { slotName: "Glider", itemToSlot: "AthenaGlider:founderumbrella" })).status, 200);

    // A recorded win from before (1.7.2's recordwin, in the stats), in duos too, gives both umbrellas when the athena
    // profile next loads.
    const veteran = await userLogin(backend.port, "Veteran172");
    await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordwin", dedicated, { playlistId: 10, accountIds: [veteran.accountId] });
    const veteranItems = (await athena(backend.port, veteran)).items;
    assert.ok(veteranItems["AthenaGlider:founderumbrella"] && veteranItems["AthenaGlider:solo_umbrella"]);
    assert.ok(!veteranItems["AthenaGlider:duo_umbrella"]);

    // A win in a limited-time playlist (neither solo, duo nor squad) gives no umbrella, reported or recorded
    // (Core-Backend #84).
    const limited = await userLogin(backend.port, "LimitedTime");
    await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 35, results: [
      { accountId: limited.accountId, place: 1, kills: 0, secondsAlive: 600 }] });
    await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordwin", dedicated, { playlistId: 35, accountIds: [limited.accountId] });
    const limitedItems = (await athena(backend.port, limited)).items;
    assert.ok(!limitedItems["AthenaGlider:solo_umbrella"] && !limitedItems["AthenaGlider:founderumbrella"]);
    const umbrellas = await post(backend.port, "/fortnite/api/game/v2/battleroyale/winners", dedicated, { playlistId: 2, accountIds: [limited.accountId, veteran.accountId] });
    assert.deepEqual(umbrellas.body.winners, [{ accountId: limited.accountId, umbrellaType: "founder_glider" },
      { accountId: veteran.accountId, umbrellaType: "founder_umbrella" }]);
  } finally {
    backend.close();
  }
});

function withStore(run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-locker-"));
  try {
    return run(dataDir);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

test("season level 25 gives the Mako glider; giveAllCosmetics turned off again takes back only what it gave", () => withStore((dataDir) => inBuild("3724489", () => {
  const locker = (settings) => openSession(createProfileStore(dataDir, settings), "lockertester");
  let session = locker({});
  addSeasonXp(session, 25000);
  session.commit();
  assert.ok(session.profile("athena").profile.items["AthenaGlider:glider_warthog"]);

  // Everything, then a purchase and an equipped item.
  session = locker({ giveAllCosmetics: true });
  // Every cosmetic but the 8 random Recruit outfits (#77), the Duo and Squad Umbrellas (#84) and the GUN SHOW consumable
  // emote (#161).
  const { items: given } = session.profile("athena").profile;
  assert.equal(Object.keys(given).length, Object.keys(athenaCosmetics()).length - 11);
  assert.ok(!given["AthenaConsumableEmote:eid_gunshow"]);
  assert.ok(!given["AthenaGlider:duo_umbrella"] && !given["AthenaGlider:squad_umbrella"] && given["AthenaGlider:solo_umbrella"]);
  grantCosmetic(session, "AthenaPickaxe:halloweenscythe");
  session.profile("athena").setStat("favorite_character", "AthenaCharacter:cid_029_athena_commando_f_halloween");
  session.profile("athena").setStat("favorite_pickaxe", "AthenaPickaxe:halloweenscythe");
  session.commit();

  const { items, stats } = locker({}).profile("athena").profile;
  assert.ok(items["AthenaPickaxe:halloweenscythe"] && items["AthenaGlider:glider_warthog"] && items["AthenaGlider:defaultglider"]);
  assert.ok(!items["AthenaCharacter:cid_029_athena_commando_f_halloween"] && !items["AthenaGlider:glider_prismatic"]);
  assert.equal(stats.attributes.favorite_character, "");
  assert.equal(stats.attributes.favorite_pickaxe, "AthenaPickaxe:halloweenscythe");
})));

test("lockers made before #77, which got every cosmetic, keep only the starters and what was earned", () => withStore((dataDir) => inBuild("3724489", () => {
  const accountId = "oldlocker";
  const file = path.join(dataDir, "accounts", accountId, "profiles", "athena.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const items = Object.fromEntries(Object.keys(athenaCosmetics())
    .map((templateId) => [templateId, { templateId, attributes: { level: 1, item_seen: 1, favorite: 0 }, quantity: 1 }]));
  fs.writeFileSync(file, JSON.stringify({ profileId: "athena", accountId, rvn: 9, wipeNumber: 1, version: "core", commandRevision: 8, items,
    stats: { attributes: { level: 25, xp: 0, favorite_glider: "AthenaGlider:glider_prismatic", favorite_pickaxe: "AthenaPickaxe:halloweenscythe",
      favorite_character: "AthenaCharacter:cid_030_athena_commando_m_halloween", favorite_dance: "AthenaDance:eid_dancemoves",
      favorite_victorypose: "AthenaVictoryPose:eid_ridethepony" } } }));

  // Wins in solo were recorded for the account (the stats).
  const session = openSession(createProfileStore(dataDir, { wonSeasons: () => [1] }), accountId);
  const { profile } = session.profile("athena");
  const held = Object.keys(profile.items).sort();
  assert.deepEqual(held, ["AthenaBattleBus:bbid_defaultbus", "AthenaDance:eid_dancemoves", "AthenaGlider:defaultglider",
    "AthenaGlider:founderglider", "AthenaGlider:glider_warthog", "AthenaGlider:solo_umbrella",
    "AthenaLoadingScreen:lsid_defaultbg", "AthenaPickaxe:defaultpickaxe"]);
  // Slots holding a removed item go back to their default; the others stay.
  const { attributes } = profile.stats;
  assert.deepEqual([attributes.favorite_glider, attributes.favorite_pickaxe, attributes.favorite_character, attributes.favorite_dance,
    attributes.favorite_victorypose], ["AthenaGlider:defaultglider", "AthenaPickaxe:defaultpickaxe", "", "AthenaDance:eid_dancemoves", ""]);
  // Once: the next load changes nothing.
  const rvn = profile.rvn;
  assert.equal(openSession(createProfileStore(dataDir, { wonSeasons: () => [1] }), accountId).profile("athena").profile.rvn, rvn);
})));

// Core-Backend #84: lockers given the Duo or Squad Umbrella (a duo or squad win before #84, or giveAllCosmetics) lose
// them, once; a glider slot holding one goes back to the default glider.
test("lockers lose the Duo and Squad Umbrellas, and a glider slot holding one gets the default glider", () => withStore((dataDir) => inBuild("3724489", () => {
  const accountId = "duowinner";
  const store = () => createProfileStore(dataDir, { wonSeasons: (id) => (id === accountId ? [1] : []) });
  let session = openSession(store(), accountId);
  const tracker = session.profile("athena");
  for (const templateId of ["AthenaGlider:duo_umbrella", "AthenaGlider:squad_umbrella"]) {
    tracker.addItem(templateId, { templateId, attributes: { level: 1, item_seen: 1, favorite: 0 }, quantity: 1 });
  }
  tracker.setStat("favorite_glider", "AthenaGlider:squad_umbrella");
  session.commit();

  session = openSession(store(), accountId);
  const { items, stats, rvn } = session.profile("athena").profile;
  assert.ok(!items["AthenaGlider:duo_umbrella"] && !items["AthenaGlider:squad_umbrella"]);
  assert.ok(items["AthenaGlider:solo_umbrella"] && !items["AthenaGlider:founderumbrella"]);
  assert.equal(stats.attributes.favorite_glider, "AthenaGlider:defaultglider");
  // Nothing gives them back: not a purchase or grant, and the next load changes nothing.
  assert.equal(grantCosmetic(session, "AthenaGlider:duo_umbrella"), null);
  assert.equal(openSession(store(), accountId).profile("athena").profile.rvn, rvn);
})));

// Core-Backend #97: the admin panel's full locker, every cosmetic and banner of any build, and taking it back.
test("the admin panel gives the full locker and takes back only what it gave", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "FullLocker");
    const admin = (action) => post(backend.port, `/admin/api/accounts/${player.accountId}/locker/${action}`, undefined, {});
    const account = async () => updateOf((await command(backend.port, player, "QueryProfile", "profile0")).body, "profile0").profileChanges[0].profile;
    const before = await athena(backend.port, player);
    const revision = async () => (await command(backend.port, player, "QueryProfile", "athena")).body.profileRevision;
    const beforeRvn = await revision();
    // The full locker gives every build's cosmetics: the newest build's are all of them but the Winter Bus, which 3.5.1's paks
    // drop, Smooth Ride, which 3.6's drop, and Ride the Lightning, which 4.0's drop (1.8.2 adds Aerial Assault One,
    // 1.10 the Winter Bus, 1.11 Season 2's, 2.2 two emoticons, 2.4.2 Alpine Ace and its flags, 2.5 the Valentine's and Lunar New Year ones,
    // 3.0 Season 3's, 3.1 Rex, Burnout and the rest, 3.2 Power Chord and the rest, 3.3 none, 3.5.1 3.4's and 3.5's: Raven,
    // Rabbit Raider, Leviathan and the rest (not the locker's Random entries, CoreV2 #306), 3.6 Steelsight, Brite Gunner and the rest, 4.0
    // Season 4's, its sprays and loading screens, 4.1 the Snap emote, 4.2 the Hazard set, Venturion and the rest, 4.4 4.3's
    // and 4.4's: Jumpshot, Scoundrel, the World Cup outfits, Omen, Fate and the rest, 4.5 Vertex, Gumshoe, Criterion, Oblivion
    // and the rest; 4.5 drops 4.4's Pinwheel, which stays; 5.0 Season 5's: Drift, Huntress, Ragnarok, the toys and the rest;
    // 5.10 Reef Ranger, the Birthday's and the rest; 5.21 Beef Boss, Overtaker, Sushi Master, the P.A.N.D.A Team Leader and the rest;
    // 5.30 Musha and Hime, Ravage, Backbone and Chopper and the rest; 5.40 Wild Card, Field Surgeon, Hacivat, Stage Slayer and the rest;
    // 5.41 Valkyrie, Nite Nite, Grill Sergeant and the rest; 6.00 Season 6's: DJ Yonder, Calamity, Dire, the pets, the music
    // (not MusicPack_000_Default, the empty slot's) and the rest, and drops 5.41's Purple Bus and Birthday emoticon, which stay;
    // 6.01 Maximilian, Hay Man, Straw Ops and the rest, and drops the Birthday Bus, which stays; 6.02 Dark Bomber, Skull
    // Ranger, Plague, Scourge, Hollowhead and the rest; 6.10 Guan Yu, Spider Knight, Arachne and the rest; 7.00 Season 7's:
    // Zenith, Lynx, The Ice King, the wraps (not Wrap_Random, the locker's Random entry), Hamirez and Remus and the rest;
    // 7.10 Krampus, Crackabella, Fishstick, the 14 Days' rewards and the rest; 7.20 Malcore, The Ice Queen, Jaeger, Fyra and
    // the rest; 7.30 Marshmello, The Prisoner, Firewalker, Kitbash, Sparkplug and the rest; 7.40 Skully, Heartbreaker, Lil
    // Whip, Revolt, Rebel, the Fallen Love Ranger, the Share The Love sprays and the rest, and drops 7.30's Bob What and
    // Mary Bobbins, which stay).
    const lockerIds = [...new Set([...inBuild("4132537", () => Object.keys(athenaCosmetics())), ...inBuild("4166199", () => Object.keys(athenaCosmetics())),
      ...inBuild("4363240", () => Object.keys(athenaCosmetics())), ...inBuild("4402180", () => Object.keys(athenaCosmetics())),
      ...inBuild("4424678", () => Object.keys(athenaCosmetics())), ...inBuild("4461277", () => Object.keys(athenaCosmetics())),
      ...inBuild("4480234", () => Object.keys(athenaCosmetics())), ...inBuild("4497486", () => Object.keys(athenaCosmetics())),
      ...inBuild("4526925", () => Object.keys(athenaCosmetics())), ...inBuild("4543176", () => Object.keys(athenaCosmetics())),
      ...inBuild("4573096", () => Object.keys(athenaCosmetics())), ...inBuild("4573279", () => Object.keys(athenaCosmetics())),
      ...inBuild("4629139", () => Object.keys(athenaCosmetics())), ...inBuild("4667333", () => Object.keys(athenaCosmetics())),
      ...inBuild("4727874", () => Object.keys(athenaCosmetics())),
      // 7.30's but its new ids for Jumpshot and Triple Threat, which redirect the old ones (gamedata/templates.js).
      ...inBuild("4834550", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      ...inBuild("5046157", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 8.00's Season 8 Battle Pass (Blackheart, Hybrid, Sidewinder, Peely, Ember, Luxe, the Wraps, pets and emotes),
      // and 7.40's new ids for Jumpshot and Triple Threat again, which 8.00's DefaultGame.ini still redirects.
      ...inBuild("5203069", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 8.20's seventy-eight (Kuno, Kenji, Psion, Axiom, Lucky Rider, Marino, the pirates, the Heist back bling and wraps).
      ...inBuild("5625478", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 8.30's twenty-six (Inferno, Ruin, Birdie, Stealth Reflex, Buccaneer's Bounty's rewards...).
      ...inBuild("5793395", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 8.40's thirty (Supersonic, Hopper, Pastel, Nitehare, Splode, Air Royale's Callsign wraps...).
      ...inBuild("6005771", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 8.50's thirty-nine (Endgame's Black Widow and Star-Lord with their gear, the Avengers Quinjet, Sterling, Dream...).
      ...inBuild("6058028", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 9.00's Season 9 Battle Pass (Rox, Sentinel, Vendetta, the Fortbytes' Neo Tubes...) and the rest of its 117.
      ...inBuild("6337466", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 9.01's seven (John Wick, his Simple Sledge and emotes, Wick's Bounty's One Shot umbrella and Gold Token).
      ...inBuild("6428087", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 9.10's thirty-nine (the Hang Time set's Grind, Clutch and Back Board, Doggo, Takara, Scimitar, Sandstorm...).
      ...inBuild("6639283", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 9.20's forty-nine (Tempest, Bolt, Breakpoint, Asmodeus, Callisto, the Toy Trooper pair, the World Cup music...).
      ...inBuild("6822798", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 9.30's ninety (the summer outfits, Stars and Stripes back blings, the 14 Days of Summer's Banana Smoothie...).
      ...inBuild("7095426", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 9.40's fifty-eight (the Banner troopers, Mecha Team Leader, Cyber Karate, the World Cup and Birthday sets...).
      ...inBuild("7315705", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 10.00's (Season X: Catalyst, X-Lord, Ultima Knight, the Missions' and the shop's Season X sets...).
      ...inBuild("7704164", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 10.10's fifty (Major Lazer, the B.R.U.T.E. pair, Gutbomb, Hothouse, Oppressor, Infinity, Freestyle, Fennix...).
      ...inBuild("7955722", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 10.20's forty-seven (Psycho Bandit, Rogue Spider Knight, Vulture, Sledge, the Save the World pickaxes...).
      ...inBuild("8456527", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 10.30's fifty-three (Guaco, Sizzle Sgt., Moxie, Payback, The Scientist, P-1000...).
      ...inBuild("8569414", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 10.31's nineteen (Fortnite X Batman's: Catwoman Comic Book Outfit, the Batman pair, Catwing, Bat Signal...).
      ...inBuild("8723043", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 10.40's forty-one (The Paradigm, Stoneheart, Hot Zone and Danger Zone, Red Jade, Ruby, the Yellow Camo four...).
      ...inBuild("9380822", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 11.00's hundred and fifty-seven (Chapter 2 Season 1's Battle Pass: Turk, Journey, Fusion...; its shop sets).
      ...inBuild("9603448", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 11.01's fifty-six (Teef, Jawbreaker, Delirium, Chaos Agent, the Dead Ball outfits..., and Wrap_158_DevilRock, named "TBD" until 11.20).
      ...inBuild("9728272", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 11.10's forty-six (Deadeye, Hemlock, Haze, Peely Bone, the Storm Sail...).
      ...inBuild("9901083", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 11.11's two (the Imperial Stormtrooper, Space Groove).
      ...inBuild("10082788", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 11.20's fifty-three (Dominion, Sorana, Big Chuggus, The Autumn Queen, Bundles, Globe Shaker...).
      ...inBuild("10297577", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$/.test(id)),
      // 11.30's hundred and thirteen (Yule Trooper, Polar Patroller, the PJ Patrollers, the Star Wars back blings and emotes...; not the
      // four emotes its data marks never persisted: Power Roar, Light Up, EID_ClapAndWave and EID_TalkingGesture).
      ...inBuild("10708866", () => Object.keys(athenaCosmetics())).filter((id) => !/_streetbasketball$|eid_(cattusroar|clapandwave|talkinggesture|treelightpose)$/.test(id)),
      // 11.31's two (the Banner Wave under its new asset, EID_BannerFlagWave, and Glider_ID_189_GalileoZeppelinFemale).
      "AthenaDance:eid_bannerflagwave", "AthenaGlider:glider_id_189_galileozeppelinfemale_353ic",
      // 11.40's seventy-eight it keeps (Bull Shark, Jellie, the Arctic Assassins, the Lunar New Year set, Zadie, Clash...; not the
      // Holiday Cracker's four synced halves its data marks never persisted).
      ...inBuild("11039906", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("10800459", athenaCosmetics)[id] && !/eid_holidaycracker_/.test(id)),
      // 11.50's twenty-one (Lovethorn, Ex, Crusher, Candyman, the Love and War loading screens...).
      ...inBuild("11265652", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("11039906", athenaCosmetics)[id]),
      // 12.00's hundred and twenty-nine (Chapter 2 Season 2's Battle Pass: Maya, Agent Peely, Midas, Meowscles...; its shop sets;
      // not the Secret Handshake's and the other emotes' halves its data marks never persisted).
      ...inBuild("11556442", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("11265652", athenaCosmetics)[id] && !inBuild("11556442", athenaCosmetics)[id].neverPersisted),
      // 12.10's thirty-four (Nitebeam, Lucky Hero, Contract Giller, the Blue Flames pair...; one VIP outfit gone from its data).
      ...inBuild("11883027", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("11556442", athenaCosmetics)[id] && !inBuild("11883027", athenaCosmetics)[id].neverPersisted),
      // 12.21's thirty-two (Envoy, Tailor, Master Minotaur, the Crimson Elite pair, Bonehead...).
      ...inBuild("12353830", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("11883027", athenaCosmetics)[id] && !inBuild("12353830", athenaCosmetics)[id].neverPersisted),
      // 12.30's thirty-seven (Ravenquill, Fuzzy Bear, the Cardboard Crew, the Easter bunnies, the Donut Bus, the Raisin emotes...).
      ...inBuild("12624643", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("12353830", athenaCosmetics)[id] && !inBuild("12624643", athenaCosmetics)[id].neverPersisted),
      // 12.40's forty-two.
      ...inBuild("12837456", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("12624643", athenaCosmetics)[id] && !inBuild("12837456", athenaCosmetics)[id].neverPersisted),
      // 12.41's seventeen (Travis Scott, Astro Jack, Rue, the Astronomical emotes, gliders and loading screens...).
      ...inBuild("12905909", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("12837456", athenaCosmetics)[id] && !inBuild("12905909", athenaCosmetics)[id].neverPersisted),
      // 12.50's thirty-five (Goldie, Sig, Nightlife, Vix, the Neon Wings, the Party Royale emotes...).
      ...inBuild("13137020", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("12905909", athenaCosmetics)[id] && !inBuild("13137020", athenaCosmetics)[id].neverPersisted),
      // 12.60's sixteen (Renegade Shadow's set, Loserfruit's, Shimmer Specialist, the Storm the Agency loading screen...).
      ...inBuild("13315662", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("13137020", athenaCosmetics)[id] && !inBuild("13315662", athenaCosmetics)[id].neverPersisted),
      // 12.61's seven (Cyclo and the Windshear Cloak, Agent Jonesy, Shiitake Shaolin's set, the Toosie Slide).
      ...inBuild("13498980", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("13315662", athenaCosmetics)[id] && !inBuild("13498980", athenaCosmetics)[id].neverPersisted),
      // 13.20's sixty-three (the summer's shop sets).
      ...inBuild("13777676", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("13649278", athenaCosmetics)[id] && !inBuild("13777676", athenaCosmetics)[id].neverPersisted),
      // 13.30's forty-four (the summer outfits, Galaxy Scout, Dummy, Atlantean Fishstick...).
      ...inBuild("13884634", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("13777676", athenaCosmetics)[id] && !inBuild("13884634", athenaCosmetics)[id].neverPersisted),
      // 13.40's (Derby Dynamo, Axo, Bryne, the taxi emote...).
      ...inBuild("14113327", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("13884634", athenaCosmetics)[id] && !inBuild("14113327", athenaCosmetics)[id].neverPersisted),
      // 14.00's ninety-eight (Chapter 2 Season 4's Battle Pass, Silver Surfer, the Dread set...), without its ten never persisted.
      ...inBuild("14211474", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14113327", athenaCosmetics)[id] && !inBuild("14211474", athenaCosmetics)[id].neverPersisted),
      // 14.10's fifty-one (the Boundless set, Corrupted Legends, Last Forever...), without its three never persisted.
      ...inBuild("14312695", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14211474", athenaCosmetics)[id] && !inBuild("14312695", athenaCosmetics)[id].neverPersisted),
      // 14.20's (Blade, Hyacinth and Morro, Sagan, the 3rd Birthday...).
      ...inBuild("14354056", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14312695", athenaCosmetics)[id] && !inBuild("14354056", athenaCosmetics)[id].neverPersisted),
      // 14.30's (Daredevil, the Ultimate Reckoning and Crypt Crashers packs, Grimoire...).
      ...inBuild("14456520", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14354056", athenaCosmetics)[id] && !inBuild("14456520", athenaCosmetics)[id].neverPersisted),
      // 14.40's (the Ghostbusters, Baba Yaga, the Skull Squad, Fortnitemares' own...).
      ...inBuild("14550713", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14456520", athenaCosmetics)[id] && !inBuild("14550713", athenaCosmetics)[id].neverPersisted),
      // 14.50's (the first defaults, Ghost Rider, Lachlan, Black Widow's Snow Suit...).
      ...inBuild("14643651", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14550713", athenaCosmetics)[id] && !inBuild("14643651", athenaCosmetics)[id].neverPersisted),
      // 14.60's (Venom, Heart-Stopper, Mincemeat and Cobb, the Powerhouse Pack's...).
      ...inBuild("14786821", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14643651", athenaCosmetics)[id] && !inBuild("14786821", athenaCosmetics)[id].neverPersisted),
      // 15.00's (the Mandalorian, Reese, Mancake, Lexa, Kondor, Kratos...).
      ...inBuild("14835335", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14786821", athenaCosmetics)[id] && !inBuild("14835335", athenaCosmetics)[id].neverPersisted),
      // 15.10's (Black Panther, Captain Marvel, Taskmaster, Green Arrow, the Frost Legends...).
      ...inBuild("15014719", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("14835335", athenaCosmetics)[id] && !inBuild("15014719", athenaCosmetics)[id].neverPersisted),
      // 15.20's (TheGrefg, Sarah Connor and the T-800, Snake Eyes, the football set, Orin, Tess...).
      ...inBuild("15070882", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("15014719", athenaCosmetics)[id] && !inBuild("15070882", athenaCosmetics)[id].neverPersisted),
      // 15.21's (the Predator, Vi).
      ...inBuild("15083856", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("15070882", athenaCosmetics)[id] && !inBuild("15083856", athenaCosmetics)[id].neverPersisted),
      // 15.30's (The Flash, Cuddle King, the ten Cyphers, Lovely, the Beskar Umbrella).
      ...inBuild("15341163", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("15083856", athenaCosmetics)[id] && !inBuild("15341163", athenaCosmetics)[id].neverPersisted),
      // 15.50's (Lazarbeam, Ryu and Chun-Li, Ripley and the Xenomorph, Llambro, Marigold...).
      ...inBuild("15526472", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("15341163", athenaCosmetics)[id] && !inBuild("15526472", athenaCosmetics)[id].neverPersisted),
      // 16.00's (Chapter 2 Season 6's Battle Pass, Grave Feather...).
      ...inBuild("15685441", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("15526472", athenaCosmetics)[id] && !inBuild("15685441", athenaCosmetics)[id].neverPersisted),
      // 16.10's (the Bunny Power 5, Webster and Megg, Diamond Hanz...).
      ...inBuild("15913292", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("15685441", athenaCosmetics)[id] && !inBuild("15913292", athenaCosmetics)[id].neverPersisted),
      // 16.20's (Aloy, Grimey, Princess Felicity Fish, Bushranger...).
      ...inBuild("15987165", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("15913292", athenaCosmetics)[id] && !inBuild("15987165", athenaCosmetics)[id].neverPersisted),
      // 16.30's (Neymar Jr, Deimos, the food knights...).
      ...inBuild("16163563", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("15987165", athenaCosmetics)[id] && !inBuild("16163563", athenaCosmetics)[id].neverPersisted),
      // 16.40's (Orelia, Beast Boy, Catwoman Zero, the ten ballers...).
      ...inBuild("16218553", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("16163563", athenaCosmetics)[id] && !inBuild("16218553", athenaCosmetics)[id].neverPersisted),
      // 13.00's (Chapter 2 Season 3's Battle Pass and shop sets).
      ...inBuild("13649278", () => Object.keys(athenaCosmetics())).filter((id) => !inBuild("13498980", athenaCosmetics)[id] && !inBuild("13649278", athenaCosmetics)[id].neverPersisted),
      // 1.11's Winter Bus (back in 7.10's data), 3.5.2's Smooth Ride and 3.6's Ride the Lightning.
      "AthenaBattleBus:bbid_winterbus", "AthenaDance:eid_smoothride",
      "AthenaSkyDiveContrail:trails_id_008_ridethelightning"])]
      .filter((id) => !/cid_00\d_athena_commando_\w_default|duo_umbrella|squad_umbrella|eid_gunshow|emoji_placeholder|musicpack_000_default|^athena[a-z]+:[a-z]+_random$|^athenadance:eid_(hifive|goatdance)_sync|eid_llamarider_glitter/i.test(id));
    const bannerRows = inBuild("3724489", bannerIds);
    const icon = bannerRows.find((id) => /^HomebaseBannerIcon:FounderTier/.test(id));
    assert.ok(icon && !Object.values((await account()).items).some((item) => item.templateId === icon));

    // Only from the panel's own page.
    const rebound = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: `/admin/api/accounts/${player.accountId}/locker/grant-all`,
      headers: { Host: "attacker.example", "Content-Type": "application/json" } }, "{}");
    assert.equal(rebound.status, 403);

    const given = await admin("grant-all");
    assert.equal(given.status, 200);
    const starters = Object.keys(before.items).filter((id) => before.items[id].templateId === id);
    assert.equal(given.body.granted.cosmetics, lockerIds.length - starters.length);
    assert.ok(given.body.granted.banners > 0);
    const { cosmetics, banners, granted } = given.body.locker;
    assert.deepEqual([cosmetics.owned, banners.owned], [cosmetics.total, banners.total]);
    // Every style too (Core-Backend #335, tests/original-owner.test.js).
    assert.equal(granted, given.body.granted.cosmetics + given.body.granted.banners + given.body.granted.styles);

    // The 1.8 client sees every cosmetic of its build and every banner at a new revision; a later build's (1.8.2's
    // Aerial Assault One) is kept from it.
    const full = await athena(backend.port, player);
    const lockerIds18 = new Set(inBuild("3724489", () => Object.keys(athenaCosmetics())));
    for (const id of lockerIds) assert.equal(Boolean(full.items[id]), lockerIds18.has(id), id);
    const accountItems = Object.values((await account()).items).map((item) => item.templateId.toLowerCase());
    for (const id of bannerRows) assert.ok(accountItems.includes(id.toLowerCase()), id);
    assert.ok(await revision() > beforeRvn);
    assert.deepEqual((await admin("grant-all")).body.granted, { cosmetics: 0, banners: 0, styles: 0 });

    // Equipped, and a win that earns the umbrellas the full locker gave.
    assert.equal((await command(backend.port, player, "EquipBattleRoyaleCustomization", "athena",
      { slotName: "Glider", itemToSlot: "AthenaGlider:glider_prismatic" })).status, 200);
    assert.equal((await command(backend.port, player, "SetBattleRoyaleBanner", "athena",
      { homebaseBannerIconId: icon.split(":")[1], homebaseBannerColorId: "DefaultColor1" })).status, 200);
    const dedicated = await dedicatedServerToken(backend.port);
    await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 2, results: [
      { accountId: player.accountId, place: 1, kills: 1, secondsAlive: 600 }] });

    const removed = await admin("remove-granted");
    assert.equal(removed.status, 200);
    assert.deepEqual(removed.body.removed, { cosmetics: given.body.granted.cosmetics - 2, banners: given.body.granted.banners, styles: 0 });
    assert.equal(removed.body.locker.granted, 0);
    const after = await athena(backend.port, player);
    assert.deepEqual(Object.keys(after.items).filter((id) => !id.startsWith("Quest:") && after.items[id].templateId === id).sort(),
      [...starters, "AthenaGlider:founderumbrella", "AthenaGlider:solo_umbrella"].sort());
    assert.equal(after.stats.attributes.favorite_glider, "AthenaGlider:defaultglider");
    assert.equal(after.stats.attributes.banner_icon, "StandardBanner1");
    assert.ok(!Object.values((await account()).items).some((item) => item.templateId === icon));
    assert.deepEqual((await admin("remove-granted")).body.removed, { cosmetics: 0, banners: 0, styles: 0 });
  } finally {
    backend.close();
  }
});

test("what giveAllCosmetics gave stays once the panel gives the full locker", () => withStore((dataDir) => inBuild("4039451", () => {
  const locker = (settings) => openSession(createProfileStore(dataDir, settings), "blanketlocker");
  let session = locker({ giveAllCosmetics: true });
  const total = Object.keys(session.profile("athena").profile.items).length;
  const held = Object.values(session.profile("profile0").profile.items).filter((item) => /^HomebaseBanner/.test(item.templateId)).length;
  // giveAllCosmetics gave 4.0's; the full locker adds the 215 cosmetics it lacks, the Winter Bus (1.11 to 3.3), Smooth
  // Ride (to 3.5.2), Ride the Lightning (to 3.6), 4.1's Snap emote, 4.2's eighteen, 4.4's fifty-six, 4.5's thirty-three and
  // 5.0's hundred and four (its toys too), 5.10's twenty-five, 5.21's thirty, 5.30's forty-seven, 5.40's twenty-nine (not its Random bus), 5.41's seven,
  // 6.00's hundred and seven (not its default or Random music), 6.01's eleven, 6.02's twenty, 6.10's twelve (its Birthday
  // emoticon is 5.10's, held already), and every banner, 5.0's twenty-two Season 5 icons too, and 6.00's Season 6 ones (6.01,
  // 6.02 and 6.10 add none), and 6.20's thirty-seven (its Fortnitemares and November cosmetics, Bunnymoon from its keyed pak,
  // the Season 6 level 100 rewards) and its banners (BRSeason06SeasonLevel100 and the rest), and 6.21's twenty-seven (Shogun,
  // Spooky Team Leader, Reflex, Instinct, Ruckus, Mayhem, Growler, Flapjackie, Yee-Haw!, their gear, Lil' Kev, Crazy Feet;
  // no new banner), and 6.22's nineteen (the NFL outfits, their referees, tools, glider and emotes, A.I.M., E.L.I.M. and
  // A.X.E.; no new banner), and 6.30's twenty-seven (Castor, Elmira, Maki Master, Taro, Nara, Tender Defender, Riot, their
  // gear, Night Slicer, Bombastic, Knee Slapper, Time Out, Hot Marat, Hyper, the Disco Baller spray) and its banner
  // (BRSeason06RobotShoulderLogo), and 6.31's thirteen (Longshot, Insight, Mothmando, their gear, Mime Time, Phone It In,
  // Scorecard, Showstopper, the Llamalaxy spray; no new banner), and 7.00's hundred and eleven (Season 7's Battle Pass with
  // its six wraps, Hamirez and Remus, Waypoint, Cloudbreaker, Wingtip, Slushy Soldier and the rest; not Wrap_Random, the
  // Random entry, or the Snowfall umbrella, a first win's) and its twenty-two Season 7 banners, and 7.10's seventy-three
  // (Krampus, Crackabella, Fishstick, the 14 Days' rewards and the rest; its Winter Bus is 1.11's, held already) and its
  // ten banners, and 7.20's thirty-nine (Malcore, The Ice Queen, Jaeger, Fyra, Tech Ops, the Ice Storm's Winter's Thorn and
  // Blue Metallic and the rest) and its banner, and 7.30's twenty-seven (Marshmello, The Prisoner, Firewalker, Kitbash,
  // Sparkplug and the rest; not its new ids for Jumpshot and Triple Threat, the old ones held already) and its two banners,
  // and 7.40's thirty-four (Skully, Heartbreaker, Lil Whip, Revolt, Rebel, the Fallen Love Ranger, the Share The Love sprays
  // and the rest) and its nine banners, and 8.00's hundred and twenty-three (Season 8's Battle Pass: Blackheart, Hybrid,
  // Sidewinder, Peely, Ember, Luxe, the Wraps, pets and emotes) and its twenty-two banners, and 8.20's seventy-eight (Kuno,
  // Kenji, Psion, Marino, the pirates...; no new banner), and 8.30's twenty-four not held already (Inferno, Ruin, Birdie,
  // Stealth Reflex, Buccaneer's Bounty's rewards...; 8.00's Wild Streak and Rose Glow are back) and its banner (BRS8Compass),
  // and 8.40's thirty (Supersonic, Hopper, Pastel, Nitehare, Splode, the Callsign wraps...) and its banner (S8StormKing),
  // and 8.50's thirty-nine (Endgame's Black Widow and Star-Lord with their gear, the Avengers Quinjet, Sterling, Dream...)
  // and its two banners (the Endgame Challenges' Captain America's Shield and Avengers), and 9.00's hundred and sixteen
  // (Season 9's Battle Pass: Rox, Sentinel, Bunker Jonesy, Vega, Stratus, Demi, Vendetta, the wraps, Kyo; not the
  // Holographic umbrella, a first win's) and its banners, and 9.01's seven (John Wick, his Simple Sledge, Assassin Pack and
  // emotes, Wick's Bounty's One Shot umbrella and Gold Token; no new banner), and 9.10's thirty-nine (the Hang Time set,
  // Doggo, Takara, Scimitar, Sandstorm, the Downtown Drop sprays...; no new banner), and 9.20's forty-nine (Tempest, Bolt,
  // Breakpoint, Asmodeus, Callisto, the Toy Trooper pair...; no new banner), and 9.30's ninety (the summer outfits, Stars and
  // Stripes back blings, the Banana Smoothie...) and its seven banners, and 9.40's fifty-eight (the Banner troopers, Mecha
  // Team Leader, the World Cup set...) and its three banners (BRS9Cattus, BRS9Doggus, BRS9WorldCup2019), and 10.00's 146
  // (Season X's Battle Pass, Missions and shop sets) and its fifteen banners (the BRS10 icons, the Mayday pair), and 10.10's
  // fifty (Major Lazer, the B.R.U.T.E. pair, Gutbomb, Hothouse...) and its banner (BRS10TechOpsBlue), and 10.20's
  // forty-seven (the Psycho Bandit set, Rogue Spider Knight, Vulture, the Save the World pickaxes...) and its banner
  // (BRS10BarbequeLarry, the Vault), and 10.30's fifty-three (Guaco, Sizzle Sgt., Moxie, The Scientist, P-1000...; no new
  // banner), and 10.31's nineteen (Fortnite X Batman's) and its two banners (BRS10BlackMonday, BRS10BlackMondayTeaser), and
  // 10.40's forty-one (The Paradigm, Stoneheart, the Zone Wars outfits...; no new banner), and 11.00's hundred and fifty-three
  // (Chapter 2 Season 1's Battle Pass and shop sets; not the synced emotes' four halves) and its thirty-seven banners, and 11.01's
  // fifty-six (Teef, Delirium, Chaos Agent, the Dead Ball outfits...; no new banner), and 11.10's
  // forty-six (Deadeye, Hemlock, Haze, Peely Bone, the Storm Sail...) and its seven banners (the Storm King's, BannerCupA to F), and 11.11's
  // two (the Imperial Stormtrooper, Space Groove), and 11.20's fifty-three (Dominion, Big Chuggus, Globe Shaker...) and the Champion Series' banner,
  // and 11.30's hundred and thirteen (the holiday and Star Wars sets...) and its nineteen banners (the Galileo icons...), and
  // 11.31's two (EID_BannerFlagWave, Glider_ID_189; no new banner), and 11.40's new ones (Bull Shark, Jellie, the Arctic
  // Assassins, the Lunar New Year set...; no new banner), and 11.50's twenty-one (Lovethorn, Ex, Crusher, Candyman, the Love and War
  // loading screens...) and its two banners (BRS11_Love, BRS11_War), and 12.00's hundred and twenty-nine (Chapter 2 Season 2's
  // Battle Pass and shop sets) and its sixteen banners, and 12.10's thirty-four (Nitebeam, Lucky Hero, Contract Giller...), and 12.21's thirty-two
  // (Envoy, Tailor, Master Minotaur, the Crimson Elite pair...), and 12.30's thirty-seven (Ravenquill, Fuzzy Bear, the Cardboard
  // Crew, the Easter bunnies...; no new banner), and 12.40's forty-two, and 12.41's seventeen (Travis Scott's Astronomical, Rue...)
  // and its banner (BRS12_CycloneA), and 12.50's thirty-three more (thirty-five new, EID_HandsUp and EID_LockMeUp gone from its data),
  // and 12.60's sixteen (Renegade Shadow's and Loserfruit's sets...; no new banner), and 12.61's seven (Cyclo, Agent Jonesy, the Toosie Slide...;
  // EID_GunspinnerTeacup gone from its data but still earlier builds'; no new banner), and 13.00's hundred and thirty-one (Chapter 2
  // Season 3's Battle Pass and shop sets) and its eight banners, and 13.20's sixty-three (Captain America, the Chomps set...; OtherBanner28, gone from its data, still earlier builds'), and 13.30's forty-four (Galaxy Scout, Dummy, Unpeely...; no new banner), and
  // 13.40's fifty-three (Derby Dynamo, Axo, Bryne...) and its banner (BRS13_Yonezu), and 14.00's ninety-eight (Season 14's Battle Pass...) and its nine banners (BRS14_HighTower...),
  // 14.10's fifty-one (the Boundless set...) and its banner (BRS14_PSPlusPack11), 14.20's thirty-eight (Blade, Hyacinth and Morro...; no new banner), 14.30's forty-two, 14.40's seventy-one (the Ghostbusters, Baba Yaga...; no new banner), and 14.50's sixty-eight (the first defaults, Ghost Rider...).
  // 16.30's fifty-four (Neymar Jr, Deimos, Batman Zero...) and its banner (BRS16_Bicycle), and 16.40's fifty-two (Orelia, Beast Boy, Catwoman Zero...) and its banner (BRS16_Basketball_2021).
  assert.deepEqual(grantFullLocker(session), { cosmetics: 4127, banners: inBuild("16218553", bannerIds).length + 1 - held });
  session.commit();
  for (const profileId of ["athena", "profile0"]) createProfileStore(dataDir).save(session.profile(profileId).profile);

  session = locker({});
  assert.equal(Object.keys(session.profile("athena").profile.items).length, total + 4127);
  assert.equal(removeFullLocker(session).cosmetics, total + 4127 - 6);
})));

// Core-Backend #161: the full locker gave Cert's EID_GunShow, a consumable emote no one was given, which 1.11's emote
// wheel showed as "GUN SHOW (x1)", and 1.11's Emoji_Placeholder. Neither is a locker item: the full locker leaves them
// out, a locker that holds one loses it, and Remove granted takes it.
test("the full locker leaves out the GUN SHOW consumable emote and the placeholder emoticon, and lockers lose them", () => withStore((dataDir) => inBuild("3807424", () => {
  const unreleased = ["AthenaConsumableEmote:eid_gunshow", "AthenaDance:emoji_placeholder"];
  for (const id of unreleased) assert.ok(athenaCosmetics()[id], id);
  // Every other 1.11 and 2.1 cosmetic is a cosmetic of a locker type with a name.
  for (const build of ["3807424", "3825894"]) {
    for (const [id, cosmetic] of inBuild(build, () => Object.entries(athenaCosmetics()))) {
      if (unreleased.includes(id) || !cosmetic.class) continue;
      assert.ok(cosmetic.class !== "AthenaConsumableEmoteItemDefinition" && !/placeholder/i.test(cosmetic.name), id);
    }
  }

  const locker = () => openSession(createProfileStore(dataDir), "gunshow");
  let session = locker();
  grantFullLocker(session);
  let { items } = session.profile("athena").profile;
  for (const id of unreleased) assert.ok(!items[id], id);
  assert.ok(items["AthenaDance:eid_flex"], "1.11's own Gun Show emote stays");
  assert.equal(grantCosmetic(session, "AthenaConsumableEmote:eid_gunshow"), null);

  // An account the full locker gave them before: equipped, and in the panel's list to take back.
  const tracker = session.profile("athena");
  for (const id of unreleased) tracker.addItem(id, { templateId: id, attributes: { level: 1, item_seen: 1, favorite: 0 }, quantity: 1 });
  tracker.setStat("favorite_consumableemote", "AthenaConsumableEmote:eid_gunshow");
  tracker.profile.coreGrantedCosmetics.push(...unreleased);
  const held = Object.keys(tracker.profile.items).length;
  assert.equal(removeFullLocker(session).cosmetics, held - 6);
  ({ items } = session.profile("athena").profile);
  for (const id of unreleased) assert.ok(!items[id], id);
  assert.equal(session.profile("athena").profile.stats.attributes.favorite_consumableemote, "");
  session.commit();

  // Held without the panel's list (giveAllCosmetics, or given by id): gone the next time the profile loads.
  session = locker();
  session.profile("athena").addItem(unreleased[0], { templateId: unreleased[0], attributes: { level: 1, item_seen: 1, favorite: 0 }, quantity: 1 });
  session.commit();
  createProfileStore(dataDir).save(session.profile("athena").profile);
  assert.ok(!locker().profile("athena").profile.items[unreleased[0]]);
})));

test("11.00's synced emotes: the locker holds High Five and Double Up, never their halves the game plays (bNeverPersisted)", () => withStore((dataDir) => inBuild("9603448", () => {
  const halves = ["AthenaDance:eid_hifive_sync", "AthenaDance:eid_hifive_syncowned", "AthenaDance:eid_goatdance_sync", "AthenaDance:eid_goatdance_sync_owned"];
  for (const id of halves) assert.equal(athenaCosmetics()[id]?.neverPersisted, true, id);
  const session = openSession(createProfileStore(dataDir), "highfive");
  grantFullLocker(session);
  const { items } = session.profile("athena").profile;
  assert.ok(items["AthenaDance:eid_hifive"] && items["AthenaDance:eid_goatdance"]);
  for (const id of halves) assert.ok(!items[id], id);
  assert.equal(grantCosmetic(session, halves[0]), null);
})));

test("the admin panel sets an account's Battle Royale season level, with its chase rewards (Core-Backend #106)", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "SeasonLevel");
    const setLevel = (level) => post(backend.port, `/admin/api/accounts/${player.accountId}/battle-royale-level`, undefined, { level });
    // No athena profile yet: nothing to set.
    assert.equal((await setLevel(20)).status, 400);

    const revision = async () => (await command(backend.port, player, "QueryProfile", "athena")).body.profileRevision;
    const beforeRvn = await revision();
    const set = await setLevel(30);
    assert.equal(set.status, 200);
    assert.deepEqual(set.body.battleRoyale, { level: 30, xp: 0, maxLevel: set.body.battleRoyale.maxLevel, season: 1, accountLevel: 30,
      battlePasses: [{ season: 2, tier: 1, purchased: false, paid: 0 }, { season: 3, tier: 1, purchased: false, paid: 0 },
        { season: 4, tier: 1, purchased: false, paid: 0 }, { season: 5, tier: 1, purchased: false, paid: 0 },
        { season: 6, tier: 1, purchased: false, paid: 0 }, { season: 7, tier: 1, purchased: false, paid: 0 },
        { season: 8, tier: 1, purchased: false, paid: 0 }, { season: 9, tier: 1, purchased: false, paid: 0 },
        { season: 10, tier: 1, purchased: false, paid: 0 }, { season: 11, tier: 1, purchased: false, paid: 0 },
        { season: 12, tier: 1, purchased: false, paid: 0 }, { season: 13, tier: 1, purchased: false, paid: 0 },
        { season: 14, tier: 1, purchased: false, paid: 0 }, { season: 15, tier: 1, purchased: false, paid: 0 }, { season: 16, tier: 1, purchased: false, paid: 0 }] });
    const after = await athena(backend.port, player);
    assert.ok((await revision()) > beforeRvn);
    assert.equal(after.stats.attributes.level, 30);
    assert.equal(after.stats.attributes.accountLevel, 30);
    assert.equal(after.stats.attributes.xp, 0);
    // Level 25's chase reward, the Mako glider.
    assert.ok(Object.values(after.items).some((item) => /glider_warthog/i.test(item.templateId)));

    for (const bad of [0, set.body.battleRoyale.maxLevel + 1, 2.5, "x"]) assert.equal((await setLevel(bad)).status, 400);
    assert.equal((await setLevel(5)).body.battleRoyale.level, 5);
  } finally {
    backend.close();
  }
});

async function stompClient(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/stomp`, ["v10.stomp", "v11.stomp", "v12.stomp"]);
  ws.binaryType = "arraybuffer";
  const frames = [];
  const waiters = [];
  const parse = createFrameParser((frame) => {
    const waiter = waiters.shift();
    if (waiter) waiter(frame);
    else frames.push(frame);
  });
  ws.addEventListener("message", (event) => parse(Buffer.from(typeof event.data === "string" ? event.data : new Uint8Array(event.data))));
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  return {
    ws,
    send: (command, headers, body) => ws.send(encodeFrame(command, headers, body)),
    next: () => (frames.length ? Promise.resolve(frames.shift()) : new Promise((resolve) => waiters.push(resolve)))
  };
}

// Core-Backend #108: single cosmetics from the panel, of one build with Battle Royale, and only that build's.
test("the admin panel gives single cosmetics of the chosen build, and refuses what that build hasn't", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "OneCosmetic");
    const list = (query = "") => get(backend.port, `/admin/api/accounts/${player.accountId}/cosmetics${query}`);
    const give = (body) => post(backend.port, `/admin/api/accounts/${player.accountId}/cosmetics/grant`, undefined, body);

    // The builds with Battle Royale, the newest the default (no build a player last played is recorded).
    let listed = await list();
    assert.equal(listed.status, 200);
    assert.deepEqual(listed.body.builds, [{ build: "3724489", version: "1.8" }, { build: "3729133", version: "1.8.1" }, { build: "3741772", version: "1.8.2" }, { build: "3757339", version: "1.9" }, { build: "3775276", version: "1.9.1" }, { build: "3790078", version: "1.10" }, { build: "3807424", version: "1.11" }, { build: "3825894", version: "2.1" }, { build: "3841827", version: "2.2" }, { build: "3847564", version: "2.3" }, { build: "3858292", version: "2.4" }, { build: "3870737", version: "2.4.2" }, { build: "3889387", version: "2.5" }, { build: "3901517", version: "3.0" }, { build: "3915963", version: "3.1" }, { build: "3917250", version: "3.1.1" }, { build: "3935073", version: "3.2" }, { build: "3942182", version: "3.3" }, { build: "4000805", version: "3.5.1" }, { build: "4008490", version: "3.5.2" }, { build: "4019403", version: "3.6" }, { build: "4039451", version: "4.0" }, { build: "4053532", version: "4.1" }, { build: "4072250", version: "4.2" }, { build: "4117433", version: "4.4.0" }, { build: "4127312", version: "4.4.1" }, { build: "4132537", version: "4.4.2" }, { build: "4159770", version: "4.5.0" }, { build: "4166199", version: "4.5" }, { build: "4204761", version: "5.0.0" }, { build: "4214610", version: "5.0" }, { build: "4225813", version: "5.10.0" }, { build: "4240749", version: "5.10" }, { build: "4288479", version: "5.21" }, { build: "4305896", version: "5.30" }, { build: "4352937", version: "5.40" }, { build: "4363240", version: "5.41" }, { build: "4395664", version: "6.00.0" }, { build: "4402180", version: "6.00" }, { build: "4417689", version: "6.01.0" }, { build: "4424678", version: "6.01" }, { build: "4442095", version: "6.02.0" }, { build: "4461277", version: "6.02" }, { build: "4464155", version: "6.10.0" }, { build: "4476098", version: "6.10.1" }, { build: "4480234", version: "6.10" }, { build: "4497486", version: "6.20" }, { build: "4526925", version: "6.21" }, { build: "4543176", version: "6.22" }, { build: "4573096", version: "6.30" }, { build: "4573279", version: "6.31" }, { build: "4629139", version: "7.00" }, { build: "4667333", version: "7.10" }, { build: "4727874", version: "7.20" }, { build: "4834550", version: "7.30" }, { build: "5046157", version: "7.40" }, { build: "5203069", version: "8.00" }, { build: "5625478", version: "8.20" }, { build: "5793395", version: "8.30" }, { build: "6005771", version: "8.40" }, { build: "6058028", version: "8.50" }, { build: "6165369", version: "8.51" }, { build: "6337466", version: "9.00" }, { build: "6428087", version: "9.01" }, { build: "6573057", version: "9.10" }, { build: "6639283", version: "9.10" }, { build: "6822798", version: "9.20" }, { build: "6922310", version: "9.21" }, { build: "7095426", version: "9.30" }, { build: "7315705", version: "9.40" }, { build: "7609292", version: "9.41" }, { build: "7658179", version: "10.00" }, { build: "7704164", version: "10.00" }, { build: "7955722", version: "10.10" }, { build: "8456527", version: "10.20" }, { build: "8569414", version: "10.30" }, { build: "8723043", version: "10.31" }, { build: "9380822", version: "10.40" }, { build: "9562734", version: "11.00" }, { build: "9603448", version: "11.00" }, { build: "9728272", version: "11.01" }, { build: "9901083", version: "11.10" }, { build: "10082788", version: "11.11" }, { build: "10297577", version: "11.20" }, { build: "10481509", version: "11.21" }, { build: "10708866", version: "11.30" }, { build: "10800459", version: "11.31" }, { build: "11039906", version: "11.40" }, { build: "11265652", version: "11.50" }, { build: "11556442", version: "12.00" }, { build: "11883027", version: "12.10" }, { build: "12353830", version: "12.21" }, { build: "12493283", version: "12.30" }, { build: "12624643", version: "12.30" }, { build: "12837456", version: "12.40" }, { build: "12905909", version: "12.41" }, { build: "13137020", version: "12.50" }, { build: "13315662", version: "12.60" }, { build: "13498980", version: "12.61" }, { build: "13649278", version: "13.00" }, { build: "13777676", version: "13.20" }, { build: "13884634", version: "13.30" }, { build: "14113327", version: "13.40" }, { build: "14211474", version: "14.00" }, { build: "14312695", version: "14.10" }, { build: "14354056", version: "14.20" }, { build: "14456520", version: "14.30" }, { build: "14550713", version: "14.40" }, { build: "14643651", version: "14.50" }, { build: "14786821", version: "14.60" }, { build: "14835335", version: "15.00" }, { build: "14937640", version: "15.10" }, { build: "15014719", version: "15.10" }, { build: "15070882", version: "15.20" }, { build: "15083856", version: "15.21" }, { build: "15341163", version: "15.30" }, { build: "15526472", version: "15.50" }, { build: "15685441", version: "16.00" }, { build: "15913292", version: "16.10" }, { build: "15987165", version: "16.20" }, { build: "16163563", version: "16.30" }, { build: "16218553", version: "16.40" }]);
    assert.deepEqual([listed.body.build, listed.body.version, listed.body.hasProfile], ["16218553", "16.40", false]);
    for (const bad of ["3700114", "3532353", "nope"]) {
      assert.equal((await list(`?build=${bad}`)).status, 400, bad);
      assert.equal((await give({ build: bad, templateIds: ["AthenaPickaxe:halloweenscythe"] })).status, 400, bad);
    }

    // Every locker cosmetic of the build, of every type, with its name, type and rarity; never the Recruit outfits or the
    // unused umbrellas.
    listed = await list("?build=3724489");
    const lockerIds = inBuild("3724489", () => Object.keys(athenaCosmetics()))
      .filter((id) => !/cid_00\d_athena_commando_\w_default|duo_umbrella|squad_umbrella|eid_gunshow|emoji_placeholder|musicpack_000_default|^athena[a-z]+:[a-z]+_random$|^athenadance:eid_(hifive|goatdance)_sync/i.test(id));
    assert.deepEqual([listed.body.build, listed.body.total, listed.body.matches], ["3724489", lockerIds.length, lockerIds.length]);
    assert.deepEqual(listed.body.items.map((item) => item.templateId).sort(), [...lockerIds].sort());
    const byId = (body, templateId) => body.items.find((item) => item.templateId === templateId);
    assert.deepEqual(byId(listed.body, "AthenaPickaxe:halloweenscythe"),
      { templateId: "AthenaPickaxe:halloweenscythe", name: "Reaper", type: "Harvesting Tool", rarity: "Rare", rarityCode: "r", owned: false, hasStyles: false });
    assert.deepEqual(byId(listed.body, "AthenaCharacter:cid_029_athena_commando_f_halloween"),
      // Its styles are 11.01's (VTID_388, VTID_389): hasStyles looks at every build.
      { templateId: "AthenaCharacter:cid_029_athena_commando_f_halloween", name: "Ghoul Trooper", type: "Outfit", rarity: "Epic", rarityCode: "vr", owned: false, hasStyles: true });
    for (const type of ["Outfit", "Harvesting Tool", "Glider", "Emote", "Loading Screen", "Battle Bus"]) assert.ok(listed.body.types.includes(type), type);
    const emotes = (await list("?build=3724489&type=Emote")).body.items;
    assert.ok(emotes.length && emotes.every((item) => item.type === "Emote"));
    assert.deepEqual((await list("?build=3724489&search=reaper")).body.items.map((item) => item.templateId), ["AthenaPickaxe:halloweenscythe"]);

    // Only from the panel's own page.
    const rebound = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: `/admin/api/accounts/${player.accountId}/cosmetics/grant`,
      headers: { Host: "attacker.example", "Content-Type": "application/json" } }, JSON.stringify({ templateIds: ["AthenaPickaxe:halloweenscythe"] }));
    assert.equal(rebound.status, 403);

    // A template the build hasn't, or one that's never a locker item, refuses the whole grant.
    const revision = async () => (await command(backend.port, player, "QueryProfile", "athena")).body.profileRevision;
    const beforeRvn = await revision();
    for (const templateIds of [["AthenaPickaxe:halloweenscythe", "AthenaCharacter:cid_999_athena_commando_f_notreal"],
      ["AthenaCharacter:cid_001_athena_commando_f_default"], ["AthenaGlider:duo_umbrella"], ["Hero:hid_commando_007_r_t01"], [], "x"]) {
      assert.equal((await give({ build: "3724489", templateIds })).status, 400, JSON.stringify(templateIds));
    }
    assert.match((await give({ build: "3729133", templateIds: ["AthenaCharacter:cid_999_athena_commando_f_notreal"] })).body.errorMessage, /^1\.8\.1 has no locker cosmetic/);
    assert.ok(!(await athena(backend.port, player)).items["AthenaPickaxe:halloweenscythe"]);
    assert.equal(await revision(), beforeRvn);

    // The player is online: the grant reaches their client as an athena notification at a new revision.
    const client = await stompClient(backend.port);
    try {
      client.send("CONNECT", { "accept-version": "1.2", login: player.accountId, passcode: player.token });
      await client.next();
      client.send("SUBSCRIBE", { id: "mcp-0-nil", destination: `/topic/fn/profile/${player.accountId}/fortnite`, receipt: "r" });
      await client.next();

      // Any spelling of the build's ids; each once.
      const given = await give({ build: "3724489", templateIds: ["athenapickaxe:HalloweenScythe", "AthenaGlider:glider_prismatic", "AthenaPickaxe:halloweenscythe"] });
      assert.equal(given.status, 200);
      assert.deepEqual(given.body.cosmeticGrant, { build: "3724489", version: "1.8", granted: ["AthenaPickaxe:halloweenscythe", "AthenaGlider:glider_prismatic"], alreadyOwned: [] });
      const notification = JSON.parse((await client.next()).body);
      assert.equal(notification.type, "profile/athena/update");
      assert.equal(notification.revision, beforeRvn + 1);
      assert.deepEqual(notification.changes.filter((change) => change.changeType === "itemAdded").map((change) => change.item.templateId).sort(),
        ["AthenaGlider:glider_prismatic", "AthenaPickaxe:halloweenscythe"]);
    } finally {
      client.ws.close();
    }
    const items = (await athena(backend.port, player)).items;
    assert.ok(items["AthenaPickaxe:halloweenscythe"] && items["AthenaGlider:glider_prismatic"]);
    assert.equal(await revision(), beforeRvn + 1);
    listed = await list("?build=3729133");
    assert.equal(listed.body.hasProfile, true);
    assert.equal(byId(listed.body, "AthenaGlider:glider_prismatic").owned, true);
    assert.equal(byId(listed.body, "AthenaCharacter:cid_029_athena_commando_f_halloween").owned, false);

    // An owned cosmetic is left as it is, and the answer says so; a grant of only owned ones changes nothing.
    const again = await give({ build: "3741772", templateIds: ["AthenaGlider:glider_prismatic", "AthenaCharacter:cid_029_athena_commando_f_halloween"] });
    assert.deepEqual(again.body.cosmeticGrant, { build: "3741772", version: "1.8.2", granted: ["AthenaCharacter:cid_029_athena_commando_f_halloween"],
      alreadyOwned: ["AthenaGlider:glider_prismatic"] });
    const rvn = await revision();
    const owned = await give({ build: "3724489", templateIds: ["AthenaGlider:glider_prismatic"] });
    assert.deepEqual([owned.body.cosmeticGrant.granted, owned.body.cosmeticGrant.alreadyOwned], [[], ["AthenaGlider:glider_prismatic"]]);
    assert.equal(await revision(), rvn);

    // They're the player's for good: the full locker's Remove granted keeps them.
    await post(backend.port, `/admin/api/accounts/${player.accountId}/locker/grant-all`, undefined, {});
    await post(backend.port, `/admin/api/accounts/${player.accountId}/locker/remove-granted`, undefined, {});
    const kept = (await athena(backend.port, player)).items;
    assert.ok(kept["AthenaPickaxe:halloweenscythe"] && kept["AthenaGlider:glider_prismatic"] && kept["AthenaCharacter:cid_029_athena_commando_f_halloween"]);
  } finally {
    backend.close();
  }
});

// Core-Backend #84: 1.8's locker. An account without Save the World starts with the Glider only and wins The Umbrella;
// one that owns it (a founder's pack) also starts with the Founder's Glider and wins the Founder's Umbrella too (#157).
test("1.8 gives the Founder's Glider and Umbrella only to accounts that own Save the World", async () => {
  const backend = await startBackend({ defaultFoundersAccess: false });
  try {
    const player = await userLogin(backend.port, "NoStw18");
    const founder = await userLogin(backend.port, "Stw18");
    assert.equal((await post(backend.port, `/admin/api/accounts/${founder.accountId}/founders`, undefined, { edition: 1 })).status, 200);
    const playerItems = (await athena(backend.port, player)).items;
    assert.ok(playerItems["AthenaGlider:defaultglider"] && !playerItems["AthenaGlider:founderglider"]);
    const founderItems = (await athena(backend.port, founder)).items;
    assert.ok(founderItems["AthenaGlider:defaultglider"] && founderItems["AthenaGlider:founderglider"]);

    const dedicated = await dedicatedServerToken(backend.port);
    await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 2, results: [
      { accountId: player.accountId, place: 1, kills: 1, secondsAlive: 600 },
      { accountId: founder.accountId, place: 1, kills: 1, secondsAlive: 600 }] });
    const won = (await athena(backend.port, player)).items;
    assert.ok(won["AthenaGlider:solo_umbrella"] && !won["AthenaGlider:founderumbrella"] && !won["AthenaGlider:founderglider"]);
    const founderWon = (await athena(backend.port, founder)).items;
    assert.ok(founderWon["AthenaGlider:founderumbrella"] && founderWon["AthenaGlider:solo_umbrella"]);
  } finally {
    backend.close();
  }
});

// Core-Backend #580: the panel's locker count looks the whole profile up once. It has to say what findItem, a search of
// the whole profile for each template, says: for an empty profile, a full one, and an old one with ids in other letters,
// under other item ids and held twice.
test("the full locker's count is findItem's, for an empty, a full and an old profile", () => withStore((dataDir) => inBuild("13777676", () => {
  const session = openSession(createProfileStore(dataDir), "a".repeat(32));
  const athenaProfile = session.profile("athena").profile;
  const account = session.profile("profile0").profile;
  const check = () => {
    const held = heldTemplates(athenaProfile);
    const ids = Object.keys(athenaCosmetics());
    for (const id of ids) assert.equal(held.get(id.toLowerCase()), findItem(athenaProfile, id), id);
    return fullLockerState(athenaProfile, account);
  };

  athenaProfile.items = {};
  account.items = {};
  const empty = check();
  assert.deepEqual([empty.cosmetics.owned, empty.banners.owned, empty.styles.owned], [0, 0, 0]);
  assert.deepEqual(fullLockerState(null, null).cosmetics, empty.cosmetics);

  grantFullLocker(session);
  grantLockerStyles(session);
  const full = check();
  for (const part of ["cosmetics", "banners", "styles"]) assert.ok(full[part].total > 0 && full[part].owned === full[part].total, part);
  assert.deepEqual(grantFullLocker(session), { cosmetics: 0, banners: 0 });

  removeFullLocker(session);
  athenaProfile.items = {};
  Object.keys(athenaCosmetics()).slice(0, 30).forEach((templateId, index) => {
    const spelled = index % 2 ? templateId.toLowerCase() : templateId.toUpperCase();
    athenaProfile.items[`old-${index}`] = { templateId: spelled, attributes: {}, quantity: 1 };
    athenaProfile.items[`again-${index}`] = { templateId, attributes: {}, quantity: 1 };
  });
  assert.ok(check().cosmetics.owned > 0);
})));

test("a cosmetic named twice, in other letters too, is given once", () => withStore((dataDir) => inBuild("13777676", () => {
  const session = openSession(createProfileStore(dataDir), "b".repeat(32));
  const { profile } = session.profile("athena");
  const lacking = Object.keys(athenaCosmetics()).find((id) => id.startsWith("AthenaDance:") && !findItem(profile, id));
  assert.equal(grantPanelCosmetics(session, [lacking, lacking, lacking.toUpperCase()]), 1);
  assert.equal(Object.values(profile.items).filter((item) => item.templateId.toLowerCase() === lacking.toLowerCase()).length, 1);
  assert.deepEqual(profile.coreGrantedCosmetics, [lacking]);
})));
