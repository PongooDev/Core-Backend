import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { get, post, send, startBackend } from "./helpers.js";
import { buildVersions } from "../src/builds/detect.js";
import { imageInfo } from "../src/services/content/images.js";
import { contentPage } from "../src/services/content/pages.js";
import { seasonNewsImages, seasonNewsImagesFor } from "../src/services/content/seasonnews.js";

const admin = (backend, path, body) => (body === undefined
  ? get(backend.port, `/admin/api${path}`)
  : post(backend.port, `/admin/api${path}`, undefined, body));

const pageFor = (port, changelist) => send({
  host: "127.0.0.1",
  port,
  method: "GET",
  path: "/content/api/pages/fortnite-game",
  headers: { "User-Agent": `Fortnite/++Fortnite+Release-Live-CL-${changelist} Windows/10.0.19045.1.768.64bit` }
});

test("the admin news API views, updates, and resets in-game news, login messages, and mode select text dynamically", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-news-test-"));
  const backend = await startBackend({ dataDir });

  try {
    // 1. Initial GET /admin/api/news returns custom as null (blank text boxes) and reference defaults
    const initial = await admin(backend, "/news");
    assert.equal(initial.status, 200);
    assert.equal(initial.body.battleRoyaleNewsEnabled, true);
    assert.equal(initial.body.defaults.battleRoyaleNewsEnabled, true);
    assert.equal(initial.body.loginMessageEnabled, true);
    assert.equal(initial.body.defaults.loginMessageEnabled, true);
    assert.equal(initial.body.custom.battleRoyaleNews, null);
    assert.equal(initial.body.custom.loginMessage, null);
    assert.equal(initial.body.custom.subgameSelect.saveTheWorld, null);
    assert.equal(initial.body.custom.subgameSelect.battleRoyale, null);

    assert.equal(initial.body.defaults.battleRoyaleNews.title, "Battle Royale - {version}");
    assert.equal(initial.body.defaults.loginMessage.title, "v{version}");
    assert.equal(initial.body.defaults.subgameSelect.saveTheWorld.title, "Co-op PvE");
    assert.equal(initial.body.defaults.subgameSelect.battleRoyale.title, "100 Player PvP");

    // 2. Default content page adapts 1:1 to the detected version
    const default18 = (await pageFor(backend.port, "3724489")).body;
    assert.equal(default18.subgameselectdata.saveTheWorld.message.title, "ON SALE NOW - LIMITED TIME!");
    assert.equal(default18.subgameselectdata.battleRoyale.message.title, "100 Player PvP");
    assert.equal(default18.battleRoyaleNews.news.message.title, "Battle Royale - 1.8");

    const default181 = (await pageFor(backend.port, "3729133")).body;
    assert.equal(default181.subgameselectdata.saveTheWorld.message.title, "40% OFF - LIMITED TIME!");
    assert.equal(default181.subgameselectdata.battleRoyale.message.title, "New PVP!");
    assert.equal(default181.battleRoyaleNews.news.message.title, "Battle Royale - 1.8.1");

    const default182 = (await pageFor(backend.port, "3741772")).body;
    assert.equal(default182.subgameselectdata.saveTheWorld.message.title, "Co-op PvE");
    assert.equal(default182.subgameselectdata.battleRoyale.message.title, "New PVP!");

    const default172 = (await pageFor(backend.port, "3700114")).body;
    assert.equal(default172.subgameselectdata.saveTheWorld.message.title, "Co-op PvE");
    assert.equal(default172.subgameselectdata.battleRoyale.message.title, "100 Player PvP");
    assert.equal(default172.battleRoyaleNews.news.message.title, "Battle Royale - 1.7.2");

    // 3. Update news, login message, and mode select text via admin API
    const updated = await admin(backend, "/news", {
      battleRoyaleNews: { title: "Special Event {version}", body: "Double XP weekend!" },
      loginMessage: { title: "Server Announcement", body: "Maintenance tonight at midnight." },
      subgameSelect: {
        saveTheWorld: { title: "CAMPAIGN BOOST", body: "Double Commander XP active!" },
        battleRoyale: { title: "TOURNAMENT MODE", body: "Solo tournament lobbies now live." }
      }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.custom.battleRoyaleNews.title, "Special Event {version}");
    assert.equal(updated.body.custom.battleRoyaleNews.body, "Double XP weekend!");
    assert.equal(updated.body.custom.loginMessage.title, "Server Announcement");
    assert.equal(updated.body.custom.loginMessage.body, "Maintenance tonight at midnight.");
    assert.equal(updated.body.custom.subgameSelect.saveTheWorld.title, "CAMPAIGN BOOST");
    assert.equal(updated.body.custom.subgameSelect.battleRoyale.title, "TOURNAMENT MODE");

    // 4. Verify content API immediately serves the custom text across all builds
    const custom18 = (await pageFor(backend.port, "3724489")).body;
    assert.equal(custom18.battleRoyaleNews.news.message.title, "Special Event 1.8");
    assert.equal(custom18.battleRoyaleNews.news.message.body, "Double XP weekend!");
    assert.equal(custom18.loginmessage.loginmessage.message.title, "Server Announcement");
    assert.equal(custom18.subgameselectdata.saveTheWorld.message.title, "CAMPAIGN BOOST");
    assert.equal(custom18.subgameselectdata.saveTheWorld.message.body, "Double Commander XP active!");
    assert.equal(custom18.subgameselectdata.battleRoyale.message.title, "TOURNAMENT MODE");
    assert.equal(custom18.subgameselectdata.battleRoyale.message.body, "Solo tournament lobbies now live.");

    // 5. Resetting to null clears custom state (blank text boxes) and restores 1:1 version adaptation
    const reset = await admin(backend, "/news", {
      battleRoyaleNews: null,
      loginMessage: null,
      subgameSelect: null
    });
    assert.equal(reset.status, 200);
    assert.equal(reset.body.custom.battleRoyaleNews, null);
    assert.equal(reset.body.custom.loginMessage, null);
    assert.equal(reset.body.custom.subgameSelect.saveTheWorld, null);
    assert.equal(reset.body.custom.subgameSelect.battleRoyale, null);

    // 1.8 is back to its 1:1 sale tag
    const reset18 = (await pageFor(backend.port, "3724489")).body;
    assert.equal(reset18.subgameselectdata.saveTheWorld.message.title, "ON SALE NOW - LIMITED TIME!");
    assert.equal(reset18.subgameselectdata.battleRoyale.message.title, "100 Player PvP");
    assert.equal(reset18.battleRoyaleNews.news.message.title, "Battle Royale - 1.8");

    // 1.8.1 is back to its 1:1 40% off and New PVP tags
    const reset181 = (await pageFor(backend.port, "3729133")).body;
    assert.equal(reset181.subgameselectdata.saveTheWorld.message.title, "40% OFF - LIMITED TIME!");
    assert.equal(reset181.subgameselectdata.battleRoyale.message.title, "New PVP!");

    // 1.8.2 is back to its 1:1 Co-op PvE and New PVP tags
    const reset182 = (await pageFor(backend.port, "3741772")).body;
    assert.equal(reset182.subgameselectdata.saveTheWorld.message.title, "Co-op PvE");
    assert.equal(reset182.subgameselectdata.battleRoyale.message.title, "New PVP!");

    // 6. Toggle login screen message off and on
    const disabled = await admin(backend, "/news", { loginMessageEnabled: false });
    assert.equal(disabled.status, 200);
    assert.equal(disabled.body.loginMessageEnabled, false);

    // When disabled, content page omits loginmessage completely
    const disabledPage = (await pageFor(backend.port, "3724489")).body;
    assert.equal(disabledPage.loginmessage, undefined);

    // Updating custom text while disabled preserves custom text but keeps loginmessage omitted
    await admin(backend, "/news", { loginMessage: { title: "Patch Notes {version}", body: "Disabled test notes" } });
    const stillDisabledPage = (await pageFor(backend.port, "3724489")).body;
    assert.equal(stillDisabledPage.loginmessage, undefined);

    // Re-enabling restores the loginmessage with custom text immediately
    const reEnabled = await admin(backend, "/news", { loginMessageEnabled: true });
    assert.equal(reEnabled.status, 200);
    assert.equal(reEnabled.body.loginMessageEnabled, true);

    const reEnabledPage = (await pageFor(backend.port, "3724489")).body;
    assert.equal(reEnabledPage.loginmessage.loginmessage.message.title, "Patch Notes 1.8");
    assert.equal(reEnabledPage.loginmessage.loginmessage.message.body, "Disabled test notes");

    // Resetting loginMessage to null restores 1:1 default text while staying enabled
    await admin(backend, "/news", { loginMessage: null });
    const finalPage = (await pageFor(backend.port, "3724489")).body;
    assert.equal(finalPage.loginmessage.loginmessage.message.title, "v1.8");

    // 7. Toggle Battle Royale lobby news off and on
    const newsDisabled = await admin(backend, "/news", { battleRoyaleNewsEnabled: false });
    assert.equal(newsDisabled.status, 200);
    assert.equal(newsDisabled.body.battleRoyaleNewsEnabled, false);

    // Pre-1.9 (1.8): message is omitted when news is disabled
    const disabled18Page = (await pageFor(backend.port, "3724489")).body;
    assert.equal(disabled18Page.battleRoyaleNews.news.message, undefined);
    assert.deepEqual(disabled18Page.battleRoyaleNews.news.region_messages, []);

    // 1.9+: messages array is empty when news is disabled
    const disabled19Page = (await pageFor(backend.port, "3757339")).body;
    assert.deepEqual(disabled19Page.battleRoyaleNews.news.messages, []);

    // Re-enabling restores the news
    const newsReEnabled = await admin(backend, "/news", { battleRoyaleNewsEnabled: true });
    assert.equal(newsReEnabled.status, 200);
    assert.equal(newsReEnabled.body.battleRoyaleNewsEnabled, true);

    const reEnabled18Page = (await pageFor(backend.port, "3724489")).body;
    assert.equal(reEnabled18Page.battleRoyaleNews.news.message.title, "Battle Royale - 1.8");
    const reEnabled19Page = (await pageFor(backend.port, "3757339")).body;
    assert.equal(reEnabled19Page.battleRoyaleNews.news.messages[0].title, "Battle Royale - 1.9");
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("config.json's battleRoyaleNewsEnabled turns lobby news off until the panel says otherwise", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-brnews-config-test-"));
  const backend = await startBackend({ dataDir, battleRoyaleNewsEnabled: false });
  try {
    assert.equal((await pageFor(backend.port, "3724489")).body.battleRoyaleNews.news.message, undefined);
    assert.deepEqual((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages, []);
    assert.equal((await admin(backend, "/news")).body.battleRoyaleNewsEnabled, false);
    // The panel's choice wins over config.json's.
    await admin(backend, "/news", { battleRoyaleNewsEnabled: true });
    assert.ok((await pageFor(backend.port, "3724489")).body.battleRoyaleNews.news.message);
    assert.equal((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages.length, 1);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("config.json's loginMessageEnabled turns the login message off until the panel says otherwise (#116)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-news-config-test-"));
  const backend = await startBackend({ dataDir, loginMessageEnabled: false });
  try {
    assert.equal((await pageFor(backend.port, "3724489")).body.loginmessage, undefined);
    assert.equal((await admin(backend, "/news")).body.loginMessageEnabled, false);
    // The panel's choice wins over config.json's.
    await admin(backend, "/news", { loginMessageEnabled: true });
    assert.ok((await pageFor(backend.port, "3724489")).body.loginmessage);
  } finally {
    backend.close();
  }
});

test("14.10 reads the lobby's and Creative's news from the v2 sections, and 15.10 the notice too", () => {
  const news = { title: "Hello", body: "There", image: "" };
  const page = (changelist) => contentPage(news, undefined, changelist, undefined, undefined, undefined,
    { enabled: true, title: "Beta", body: "Expect bugs" }, undefined, undefined, undefined, [{ title: "Islands", body: "Build", image: "" }]);
  const v2 = ["battleroyalenewsv2", "creativenewsv2", "emergencynoticev2"];
  for (const [changelist, sections] of [["3757339", []], ["14211474", []], ["14312695", v2.slice(0, 2)], ["14835335", v2.slice(0, 2)], ["15014719", v2]]) {
    const served = page(changelist);
    assert.deepEqual(v2.filter((name) => name in served), sections, changelist);
    for (const [name, old] of [["battleroyalenewsv2", "battleRoyaleNews"], ["creativenewsv2", "creativenews"], ["emergencynoticev2", "emergencynotice"]]) {
      if (sections.includes(name)) assert.deepEqual(served[name], { ...served[old], _title: name });
    }
  }
  const latest = page("15014719");
  assert.equal(latest.battleroyalenewsv2.news.motds[0].title, "Hello");
  assert.equal(latest.creativenewsv2.news.motds[0].title, "Islands");
  assert.equal(latest.emergencynoticev2.news.messages[0].title, "Beta");
});

test("1.9 gets the lobby news as battleRoyaleNews.news.messages[], earlier builds keep news.message, and the panel's text reaches both (#117)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-news-19-test-"));
  const backend = await startBackend({ dataDir });
  try {
    // 1.9 (CL-3757339) reads news.messages[] ({title, body, image}) and no longer news.message.
    const default19 = (await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news;
    assert.deepEqual(default19.messages, [{ title: "Battle Royale - 1.9", body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni", image: "" }]);
    assert.equal(default19.message, undefined);
    assert.deepEqual(default19.region_messages, []);
    assert.deepEqual(default19.platform_messages, []);
    // 1.10 (CL-3790078), 1.11 (CL-3807424), 2.1 (CL-3825894) and 2.2 (CL-3841827) read the array too, under their own versions (#131), and so does a newer
    // build Core doesn't know.
    assert.equal((await pageFor(backend.port, "3790078")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 1.10");
    assert.equal((await pageFor(backend.port, "3807424")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 1.11");
    assert.equal((await pageFor(backend.port, "3825894")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 2.1");
    assert.equal((await pageFor(backend.port, "3841827")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 2.2");
    assert.equal((await pageFor(backend.port, "3901517")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 3.0");
    assert.equal((await pageFor(backend.port, "3915963")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 3.1");
    assert.equal((await pageFor(backend.port, "3935073")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 3.2");
    assert.equal((await pageFor(backend.port, "3942182")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 3.3");
    assert.equal((await pageFor(backend.port, "4000805")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 3.5.1");
    assert.equal((await pageFor(backend.port, "3999999")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - CL-3999999");

    // Earlier builds are unchanged: news.message alone.
    for (const [changelist, version] of [["3700114", "1.7.2"], ["3724489", "1.8"], ["3729133", "1.8.1"], ["3741772", "1.8.2"]]) {
      const news = (await pageFor(backend.port, changelist)).body.battleRoyaleNews.news;
      assert.deepEqual(news, {
        message: { title: `Battle Royale - ${version}`, body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni" },
        region_messages: [],
        platform_messages: []
      });
    }

    // The admin panel's news text flows into both shapes.
    await admin(backend, "/news", { battleRoyaleNews: { title: "Special Event {version}", body: "Double XP weekend!" } });
    assert.deepEqual((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages,
      [{ title: "Special Event 1.9", body: "Double XP weekend!", image: "" }]);
    assert.deepEqual((await pageFor(backend.port, "3741772")).body.battleRoyaleNews.news.message,
      { title: "Special Event 1.8.2", body: "Double XP weekend!" });

    // Resetting it brings 1.9 back to Core's default.
    await admin(backend, "/news", { battleRoyaleNews: null });
    assert.equal((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 1.9");
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("3.2's User-Agent (the engine version alone) still names its build: the news array and the version text (#231)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-news-32-test-"));
  const backend = await startBackend({ dataDir });
  try {
    // UE 4.20's default HTTP User-Agent, "%s/%s %s/%s": no "CL-" and no "version=".
    const page = (await send({
      host: "127.0.0.1",
      port: backend.port,
      method: "GET",
      path: "/content/api/pages/fortnite-game",
      headers: { "User-Agent": "Fortnite/4.20.0-3935073+++Fortnite+Release-3.2 Windows/10.0.17134.1.256.64bit" }
    })).body;
    assert.deepEqual(page.battleRoyaleNews.news.messages, [{ title: "Battle Royale - 3.2", body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni", image: "" }]);
    assert.equal(page.battleRoyaleNews.news.message, undefined);
    assert.equal(page.loginmessage.loginmessage.message.title, "v3.2");
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("config.json's battleRoyaleNews reaches 1.9's news.messages[] (#117)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-news-19-config-test-"));
  const backend = await startBackend({ dataDir, battleRoyaleNews: { title: "Host news {version}", body: "From config.json" } });
  try {
    assert.deepEqual((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages,
      [{ title: "Host news 1.9", body: "From config.json", image: "" }]);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

// A PNG and a JPEG of a given size: the store reads the size from the file's own header (services/content/images.js).
function png(width, height) {
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, Buffer.from(type, "latin1"), data, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", Buffer.alloc(8)),
    chunk("IEND", Buffer.alloc(0))]);
}

function jpeg(width, height) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

const upload = (backend, data) => admin(backend, "/news/image", { data: data.toString("base64") });

test("the panel's lobby news image reaches 1.9+ as a URL on the address the client asked on, and builds before 1.9 are unchanged (#215)", async () => {
  const backend = await startBackend();
  try {
    // An uploaded PNG is stored under the data folder, named by its content.
    const picture = png(1024, 512);
    const uploaded = await upload(backend, picture);
    assert.equal(uploaded.status, 200);
    assert.match(uploaded.body.image, /^\/content\/api\/news-images\/[0-9a-f]{32}\.png$/);
    const name = uploaded.body.image.split("/").pop();
    assert.ok(fs.existsSync(path.join(backend.dataDir, "news-images", name)));

    const saved = await admin(backend, "/news", { battleRoyaleNews: { title: "Season {version}", body: "New map!", image: uploaded.body.image } });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.custom.battleRoyaleNews.image, uploaded.body.image);

    // 1.9 gets the full URL on the host it asked on, and the CMS cache's _images_ list keeps it.
    const url = `http://127.0.0.1:${backend.port}${uploaded.body.image}`;
    const page19 = (await pageFor(backend.port, "3757339")).body;
    assert.deepEqual(page19.battleRoyaleNews.news.messages, [{ title: "Season 1.9", body: "New map!", image: url }]);
    assert.deepEqual(page19._images_, [url]);
    assert.equal((await pageFor(backend.port, "3901517")).body.battleRoyaleNews.news.messages[0].image, url);

    // The game can download it from there.
    const served = await fetch(url);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get("content-type"), "image/png");
    assert.equal(served.headers.get("x-content-type-options"), "nosniff");
    assert.ok(Buffer.from(await served.arrayBuffer()).equals(picture));

    // Behind an https reverse proxy, the proxy's address.
    const proxied = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game",
      headers: { "User-Agent": "Fortnite/++Fortnite+Release-Live-CL-3757339 Windows/10.0.19045.1.768.64bit", "X-Forwarded-Proto": "https",
        "X-Forwarded-Host": "core.example.com" } });
    assert.equal(proxied.body.battleRoyaleNews.news.messages[0].image, `https://core.example.com${uploaded.body.image}`);

    // Builds before 1.9 have no image in their news box: news.message and _images_ are as before.
    const page18 = (await pageFor(backend.port, "3741772")).body;
    assert.deepEqual(page18.battleRoyaleNews.news.message, { title: "Season 1.8.2", body: "New map!" });
    assert.deepEqual(page18._images_, []);

    // Another site's picture is handed out as it is; replacing the upload deletes it.
    const external = "https://cdn2.unrealengine.com/Fortnite/news/BR04_MOTD_Shield-1024x512.jpg";
    assert.equal((await admin(backend, "/news", { battleRoyaleNews: { title: "", body: "", image: external } })).status, 200);
    assert.equal((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages[0].image, external);
    assert.deepEqual((await pageFor(backend.port, "3757339")).body._images_, [external]);
    assert.equal(fs.existsSync(path.join(backend.dataDir, "news-images", name)), false);
    assert.equal((await fetch(url)).status, 404);

    // A JPEG works too; resetting the news drops its image.
    const uploadedJpeg = await upload(backend, jpeg(1920, 1080));
    assert.equal(uploadedJpeg.status, 200);
    assert.match(uploadedJpeg.body.image, /\.jpg$/);
    await admin(backend, "/news", { battleRoyaleNews: { title: "JPEG", body: "", image: uploadedJpeg.body.image } });
    assert.equal((await fetch(`http://127.0.0.1:${backend.port}${uploadedJpeg.body.image}`)).headers.get("content-type"), "image/jpeg");
    await admin(backend, "/news", { battleRoyaleNews: null });
    assert.equal((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages[0].image, "");
    assert.deepEqual((await pageFor(backend.port, "3757339")).body._images_, []);
    assert.deepEqual(fs.readdirSync(path.join(backend.dataDir, "news-images")), []);
  } finally {
    backend.close();
  }
});

test("news image uploads take only PNG and JPEG within the size limits, and only admin-panel writes (#215)", async () => {
  const backend = await startBackend();
  try {
    const rejected = async (data, pattern) => {
      const response = await upload(backend, data);
      assert.equal(response.status, 400);
      assert.match(response.body.errorMessage, pattern);
    };
    await rejected(Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;" + "x".repeat(32), "latin1"), /PNG and JPEG/);
    await rejected(Buffer.from("<html><script>alert(1)</script></html>".repeat(4)), /PNG and JPEG/);
    await rejected(png(4096, 4096), /pixels/);
    await rejected(Buffer.concat([png(16, 16), Buffer.alloc(4 * 1024 * 1024)]), /over 4 MB/);
    assert.equal((await admin(backend, "/news/image", { data: "not base64!" })).status, 400);
    assert.equal(fs.existsSync(path.join(backend.dataDir, "news-images")), false);

    // Admin writes must be JSON (admin/local.js), so another site can't post an upload.
    const form = await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: "/admin/api/news/image",
      headers: { "Content-Type": "image/png" } }, png(16, 16));
    assert.equal(form.status, 415);

    // The news only takes an http(s) URL or one of the backend's own uploads, so no other file can be named.
    for (const image of ["javascript:alert(1)", "file:///C:/Windows/win.ini", "/content/api/news-images/../settings.json",
      "/content/api/news-images/00000000000000000000000000000000.png", "../../settings.json"]) {
      const response = await admin(backend, "/news", { battleRoyaleNews: { title: "x", body: "", image } });
      assert.equal(response.status, 400, image);
    }
    // The image route serves the store's own names alone.
    for (const name of ["..%2fsettings.json", "..%5Csettings.json", "settings.json", "00000000000000000000000000000000.gif"]) {
      assert.equal((await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: `/content/api/news-images/${name}` })).status, 404, name);
    }
  } finally {
    backend.close();
  }
});

test("the lobby notice box is edited from the News tab and served in emergencynotice for every build", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-notice-test-"));
  const backend = await startBackend({ dataDir });

  try {
    const initial = await admin(backend, "/news");
    assert.deepEqual(initial.body.lobbyNotice, { enabled: false, title: "", body: "" });
    for (const cl of ["3532353", "3724489", "3757339", "4019403", "4039451"]) {
      const section = (await pageFor(backend.port, cl)).body.emergencynotice;
      assert.equal(section._title, "emergencynotice");
      assert.deepEqual(section.news.messages, []);
    }

    const saved = await admin(backend, "/news", { lobbyNotice: { enabled: true, title: " Echo <Beta> ", body: "Expect bugs in v{version}" } });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.lobbyNotice, { enabled: true, title: "Echo <Beta>", body: "Expect bugs in v{version}" });
    const shown = (await pageFor(backend.port, "3724489")).body.emergencynotice.news.messages;
    assert.deepEqual(shown, [{ _type: "CommonUI Simple Message Base", title: "Echo <Beta>", body: "Expect bugs in v1.8", hidden: false, spotlight: false }]);
    assert.equal((await pageFor(backend.port, "3532353")).body.emergencynotice.news.messages[0].hidden, false);

    // Turned off, the notice is kept for the panel but served as no message (#343): 6.x reads no "hidden" and would show it.
    const turnedOff = await admin(backend, "/news", { lobbyNotice: { enabled: false, title: "Echo", body: "x" } });
    assert.deepEqual(turnedOff.body.lobbyNotice, { enabled: false, title: "Echo", body: "x" });
    for (const cl of ["3724489", "4039451", "4480234", "4526925"]) {
      assert.deepEqual((await pageFor(backend.port, cl)).body.emergencynotice.news.messages, [], cl);
    }

    await admin(backend, "/news", { lobbyNotice: null });
    assert.deepEqual((await pageFor(backend.port, "3724489")).body.emergencynotice.news.messages, []);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

// 4.x to 6.x (#343): the same emergencynotice section, which every one of them reads (none reads emergencynoticev2).
test("4.0 to 6.21 get the lobby notice in emergencynotice.news.messages[], with their own version (#343)", async () => {
  const backend = await startBackend();
  try {
    await admin(backend, "/news", { lobbyNotice: { enabled: true, title: "Core {version}", body: "Discord: example" } });
    for (const [cl, version] of [["4039451", "4.0"], ["4166199", "4.5"], ["4305896", "5.30"], ["4461277", "6.02"], ["4480234", "6.10"],
      ["4497486", "6.20"], ["4526925", "6.21"]]) {
      const page = (await pageFor(backend.port, cl)).body;
      assert.equal(page.emergencynotice._title, "emergencynotice", cl);
      assert.equal(page.emergencynoticev2, undefined, cl);
      assert.deepEqual(page.emergencynotice.news, { _type: "Battle Royale News", messages: [
        { _type: "CommonUI Simple Message Base", title: `Core ${version}`, body: "Discord: example", hidden: false, spotlight: false }] }, cl);
    }
  } finally {
    backend.close();
  }
});

// The News screen's tile on 5.30 to 6.21 (#343) shows the same messages[] picture as 1.9.
test("5.30 to 6.21 get the uploaded news picture in battleRoyaleNews.news.messages[] and _images_ (#343)", async () => {
  const backend = await startBackend();
  try {
    const uploaded = await upload(backend, png(1024, 512));
    assert.equal(uploaded.status, 200);
    assert.equal(uploaded.body.width, 1024);
    assert.equal(uploaded.body.height, 512);
    await admin(backend, "/news", { battleRoyaleNews: { title: "Battle Royale - {version}", body: "Welcome!", image: uploaded.body.image } });
    const url = `http://127.0.0.1:${backend.port}${uploaded.body.image}`;
    for (const [cl, version] of [["4305896", "5.30"], ["4402180", "6.00"], ["4461277", "6.02"], ["4480234", "6.10"], ["4497486", "6.20"],
      ["4526925", "6.21"]]) {
      const page = (await pageFor(backend.port, cl)).body;
      assert.deepEqual(page.battleRoyaleNews.news.messages, [{ title: `Battle Royale - ${version}`, body: "Welcome!", image: url }], cl);
      assert.ok(page._images_.includes(url), cl);
    }

    // A picture saved with the text boxes left blank (the panel's Upload Image saves at once) keeps Core's title and body.
    await admin(backend, "/news", { battleRoyaleNews: { title: "", body: "", image: uploaded.body.image } });
    assert.deepEqual((await pageFor(backend.port, "4480234")).body.battleRoyaleNews.news.messages,
      [{ title: "Battle Royale - 6.10", body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni", image: url }]);
    assert.deepEqual((await pageFor(backend.port, "3724489")).body.battleRoyaleNews.news.message,
      { title: "Battle Royale - 1.8", body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni" });

    // With no news of the host's, the tile shows the season's picture.
    await admin(backend, "/news", { battleRoyaleNews: null });
    const page610 = (await pageFor(backend.port, "4480234")).body;
    assert.equal(page610.battleRoyaleNews.news.messages[0].image, seasonNewsImagesFor(6, "4480234", `http://127.0.0.1:${backend.port}`).tile);
    assert.equal(page610._images_.includes(url), false);
  } finally {
    backend.close();
  }
});

test("the admin news API states the news picture's size in each build range, read from the game's widgets (#343)", async () => {
  const backend = await startBackend();
  try {
    const { body } = await admin(backend, "/news");
    assert.deepEqual(body.newsImageLimits, { maxBytes: 4 * 1024 * 1024, maxPixels: 2_500_000 });
    const sizes = body.newsImageSizes;
    assert.deepEqual(sizes.map((row) => row.builds), ["1.1 to 1.8.2", "1.9 to 3.5", "3.6 to 5.21", "5.30 to 6.21"]);
    const tile = sizes.find((row) => row.builds === "5.30 to 6.21");
    assert.equal(tile.size, "1024x512");
    assert.equal(tile.width, 1024);
    assert.equal(tile.height, 512);
    assert.equal(sizes.filter((row) => row.width).length, 1);
    for (const row of sizes) assert.ok(row.size && row.shows, row.builds);

    // The panel shows them next to the upload, and the notice on its own tab.
    const html = (await get(backend.port, "/admin")).body;
    const script = html.slice(html.indexOf("<script>") + "<script>".length, html.lastIndexOf("</script>"));
    assert.doesNotThrow(() => new vm.Script(script, { filename: "panel.html" }));
    assert.match(html, /newsImageSizes/);
    assert.match(html, /Picture size in the game/);
    assert.match(html, /Lobby Notice & Login Message/);
  } finally {
    backend.close();
  }
});

test("11.30+ get the lobby news as the message of the day: battleRoyaleNews.news.motds[] beside messages[], from the panel's news", async () => {
  const backend = await startBackend();
  const { tile, screen } = seasonNewsImagesFor(11, "10708866", `http://127.0.0.1:${backend.port}`);
  try {
    // 11.21 (CL-10481509) has no MOTD screen: messages[] alone, as before.
    const news1121 = (await pageFor(backend.port, "10481509")).body.battleRoyaleNews;
    assert.deepEqual(news1121, { news: { messages: [{ title: "Battle Royale - 11.21", body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni", image: tile }],
      region_messages: [], platform_messages: [] } });

    // 11.30 (CL-10708866), 11.31 (CL-10800459), 11.40 (CL-11039906) and 11.50 (CL-11265652) read news.motds[] (UFortAthenaMOTDWidget) and still messages[].
    const ids = new Set();
    for (const [cl, version] of [["10708866", "11.30"], ["10800459", "11.31"], ["11039906", "11.40"], ["11265652", "11.50"]]) {
      const section = (await pageFor(backend.port, cl)).body.battleRoyaleNews;
      assert.equal(section._title, "battleroyalenews", cl);
      assert.equal(section._locale, "en-US", cl);
      assert.ok(!Number.isNaN(Date.parse(section.lastModified)), cl);
      assert.ok(!Number.isNaN(Date.parse(section._activeDate)), cl);
      assert.deepEqual(section.news.messages, [{ title: `Battle Royale - ${version}`, body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni", image: tile }], cl);
      assert.deepEqual(section.news.region_motds, [], cl);
      assert.deepEqual(section.news.platform_motds, [], cl);
      assert.equal(section.news.motds.length, 1, cl);
      const [motd] = section.news.motds;
      assert.match(motd.id, /^CoreNews-[0-9a-f]{16}$/, cl);
      ids.add(motd.id);
      assert.deepEqual({ ...motd, id: undefined }, { entryType: "Text", id: undefined, title: `Battle Royale - ${version}`,
        body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni", image: screen, tileImage: tile, hidden: false, spotlight: false, sortingPriority: 100,
        _type: "CommonUI Simple Message MOTD" }, cl);
    }
    assert.equal(ids.size, 4);

    // The panel's text and picture reach the tile, the picture in _images_; an edited message gets a new id.
    const before = (await pageFor(backend.port, "10800459")).body.battleRoyaleNews.news.motds[0].id;
    const uploaded = await upload(backend, png(1024, 512));
    assert.equal(uploaded.status, 200);
    await admin(backend, "/news", { battleRoyaleNews: { title: "Winterfest {version}", body: "Presents!", image: uploaded.body.image } });
    const url = `http://127.0.0.1:${backend.port}${uploaded.body.image}`;
    const page = (await pageFor(backend.port, "10800459")).body;
    const [motd] = page.battleRoyaleNews.news.motds;
    assert.equal(motd.title, "Winterfest 11.31");
    assert.equal(motd.body, "Presents!");
    assert.equal(motd.image, url);
    assert.equal(motd.tileImage, url);
    assert.notEqual(motd.id, before);
    assert.equal((await pageFor(backend.port, "10800459")).body.battleRoyaleNews.news.motds[0].id, motd.id);
    assert.ok(page._images_.includes(url));
    assert.deepEqual(page.battleRoyaleNews.news.messages, [{ title: "Winterfest 11.31", body: "Presents!", image: url }]);

    // The panel's switch turns both off.
    await admin(backend, "/news", { battleRoyaleNewsEnabled: false });
    const off = (await pageFor(backend.port, "10800459")).body.battleRoyaleNews.news;
    assert.deepEqual(off.motds, []);
    assert.deepEqual(off.messages, []);
    // Older builds' shapes are unchanged by it.
    assert.equal((await pageFor(backend.port, "9380822")).body.battleRoyaleNews.news.motds, undefined);
  } finally {
    backend.close();
  }
});

test("Core's earlier default texts, saved by the panel or in config.json, read as today's; a host's own text or picture stays", async () => {
  const today = { title: "Battle Royale - 13.00", body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni" };
  const oldNews = { title: "Battle Royale - {version}", body: "Welcome to Battle Royale on Core!" };
  const oldLogin = { title: "v{version}", body: "Welcome to Fortnite on Core!" };
  const dirWith = (settings) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-news-defaults-test-"));
    fs.writeFileSync(path.join(dataDir, "settings.json"), JSON.stringify(settings));
    return dataDir;
  };
  const newsOf = async (backend) => {
    const { battleRoyaleNews, loginmessage, savetheworldnews, survivalmessage } = (await pageFor(backend.port, "13649278")).body;
    return { motds: battleRoyaleNews.news.motds, messages: battleRoyaleNews.news.messages, login: loginmessage.loginmessage.message,
      stw: savetheworldnews.news.messages[0], survival: survivalmessage.overrideablemessage.message };
  };

  // Saved in every shape the panel had: one entry, a list, and only one of the two fields.
  for (const battleRoyaleNews of [{ ...oldNews, image: "" }, [{ ...oldNews, image: "", adspace: "" }], { title: "", body: oldNews.body },
    { title: "Battle Royale - 1.7.2", body: oldNews.body }, { ...oldNews, body: today.body }]) {
    const dataDir = dirWith({ battleRoyaleNews, loginMessage: oldLogin });
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, "settings.json"), "utf8"));
    const backend = await startBackend({ dataDir, saveTheWorldNews: { title: "Welcome to Save the World", body: "Welcome, Commander, to Save the World on Core!" } });
    try {
      const news = await newsOf(backend);
      assert.deepEqual(news.messages, [{ ...today, image: seasonNewsImagesFor(13, "13649278", `http://127.0.0.1:${backend.port}`).tile }]);
      assert.equal(news.motds[0].body, today.body);
      assert.equal(news.motds[0].websiteButtonText, "Join Discord");
      assert.deepEqual(news.login, { title: "v13.00", body: "Welcome to Fortnite on \u0421\u043er\u0435! .gg/coreuni" });
      for (const message of [news.stw, news.survival]) assert.equal(message.body, "Welcome, Commander, to Save the World on Core! Find your squad: discord.gg/coreuni");
      // The panel shows them as the defaults, and nothing rewrote what was saved.
      const { body } = await admin(backend, "/news");
      assert.deepEqual([body.custom.battleRoyaleNews, body.custom.loginMessage, body.battleRoyaleNewsEntries], [null, null, []]);
      const now = JSON.parse(fs.readFileSync(path.join(dataDir, "settings.json"), "utf8"));
      assert.deepEqual([[now.battleRoyaleNews].flat()[0].body, now.loginMessage], [[saved.battleRoyaleNews].flat()[0].body, saved.loginMessage]);
    } finally {
      backend.close();
    }
  }

  const dataDir = dirWith({});
  const backend = await startBackend({ dataDir, saveTheWorldNews: { title: "Welcome to Save the World", body: "Ours" } });
  try {
    assert.equal((await newsOf(backend)).stw.body, "Ours");
    // The host's own: another title, another body, or an old default text with a picture or a tag.
    const image = "https://example.com/news.png";
    for (const [entry, title, body] of [[{ title: "Our server", body: oldNews.body }, "Our server", oldNews.body],
      [{ title: oldNews.title, body: "Scrims at eight" }, today.title, "Scrims at eight"],
      [{ ...oldNews, image }, today.title, oldNews.body], [{ ...oldNews, adspace: "NEW!" }, today.title, oldNews.body]]) {
      await admin(backend, "/news", { battleRoyaleNews: [entry] });
      const [motd] = (await newsOf(backend)).motds;
      assert.deepEqual([motd.title, motd.body, motd.image, motd.websiteURL], [title, body, entry.image ?? "", undefined]);
    }
    await admin(backend, "/news", { loginMessage: { title: "Hello", body: oldLogin.body } });
    assert.deepEqual((await newsOf(backend)).login, { title: "Hello", body: oldLogin.body });

    await admin(backend, "/news", { loginMessage: { title: "", body: oldLogin.body } });
    assert.deepEqual((await newsOf(backend)).login, { title: "", body: oldLogin.body });

    // An untouched default isn't saved as the host's.
    for (const battleRoyaleNews of [oldNews, [oldNews], [{ title: oldNews.title, body: today.body }]]) {
      const reset = await admin(backend, "/news", { battleRoyaleNews, loginMessage: oldLogin });
      assert.deepEqual([reset.body.custom.battleRoyaleNews, reset.body.custom.loginMessage], [null, null]);
      const saved = JSON.parse(fs.readFileSync(path.join(dataDir, "settings.json"), "utf8"));
      assert.deepEqual([saved.battleRoyaleNews, saved.loginMessage], [undefined, undefined]);
    }
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("Core's own lobby news has a website button on the builds read for it, and a host's news never does", async () => {
  const backend = await startBackend();
  const motdsOf = async (cl) => (await pageFor(backend.port, cl)).body.battleRoyaleNews.news.motds;
  try {
    // 12.00, 12.61, 13.00, 13.20, 13.30
    const withButton = ["11556442", "13498980", "13649278", "13777676", "13884634"];
    for (const cl of withButton) {
      const [motd, ...others] = await motdsOf(cl);
      assert.deepEqual(others, [], cl);
      assert.equal(motd.entryType, "Website", cl);
      assert.equal(motd.websiteURL, "https://discord.gg/coreuni", cl);
      assert.equal(motd.websiteButtonText, "Join Discord", cl);
    }
    // 11.30, 11.31, 11.50 and 12.40 keep the Text entry; 10.40 has no motds.
    for (const cl of ["10708866", "10800459", "11265652", "12837456"]) {
      const [motd] = await motdsOf(cl);
      assert.equal(motd.entryType, "Text", cl);
      assert.ok(!("websiteURL" in motd) && !("websiteButtonText" in motd), cl);
    }
    assert.equal(await motdsOf("9380822"), undefined);

    for (const entry of [{ title: "Our server", body: "", image: "" }, { title: "", body: "Scrims at eight", image: "" },
      { title: "", body: "", image: "https://example.com/news.png" }]) {
      await admin(backend, "/news", { battleRoyaleNews: [entry] });
      for (const cl of withButton) {
        const [motd] = await motdsOf(cl);
        assert.equal(motd.entryType, "Text", cl);
        assert.equal(motd.websiteURL, undefined, cl);
      }
    }
    await admin(backend, "/news", { battleRoyaleNews: null });
    assert.equal((await motdsOf("13649278"))[0].entryType, "Website");
    await admin(backend, "/news", { battleRoyaleNewsEnabled: false });
    assert.deepEqual(await motdsOf("13649278"), []);
  } finally {
    backend.close();
  }
});

// Core-Backend #542: several lobby news entries, each with its own picture and an adspace tag ("NEW!"), as Epic's
// battleroyalenews messages had; 11.30+ get them as motds too.
test("the panel's lobby news is a list of entries with adspace tags, served as messages[] and motds[] (#542)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-news-list-test-"));
  const backend = await startBackend({ dataDir });
  try {
    const entries = [
      { title: "Season {version}", body: "New map!", image: "https://example.com/a.jpg", adspace: "NEW!" },
      { title: "Shop", body: "", image: "", adspace: "" },
      { title: "", body: "", image: "", adspace: "EXCLUSIVE!" }
    ];
    const saved = await admin(backend, "/news", { battleRoyaleNews: entries });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.battleRoyaleNewsEntries, [entries[0], entries[1]]);
    assert.equal(saved.body.maxNewsEntries, 10);

    assert.deepEqual((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages, [
      { title: "Season 1.9", body: "New map!", image: "https://example.com/a.jpg", adspace: "NEW!" },
      { title: "Shop", body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni", image: "" }
    ]);
    // Builds before 1.9 read one message: the first entry.
    assert.deepEqual((await pageFor(backend.port, "3724489")).body.battleRoyaleNews.news.message, { title: "Season 1.8", body: "New map!" });

    const page1131 = (await pageFor(backend.port, "10800459")).body;
    const motds = page1131.battleRoyaleNews.news.motds;
    assert.equal(motds.length, 2);
    assert.equal(motds[0].adspace, "NEW!");
    assert.equal(motds[1].adspace, undefined);
    assert.notEqual(motds[0].id, motds[1].id);
    assert.ok(page1131._images_.includes("https://example.com/a.jpg"));

    // A bad picture is refused, and nothing changes.
    const bad = await admin(backend, "/news", { battleRoyaleNews: [{ title: "x", image: "file:///etc/passwd" }] });
    assert.equal(bad.status, 400);
    assert.equal((await admin(backend, "/news")).body.battleRoyaleNewsEntries.length, 2);

    // The old single-entry shape still reads as one entry.
    await admin(backend, "/news", { battleRoyaleNews: { title: "Old", body: "Shape" } });
    assert.deepEqual((await admin(backend, "/news")).body.battleRoyaleNewsEntries, [{ title: "Old", body: "Shape", image: "", adspace: "" }]);

    // An empty list resets to the default.
    await admin(backend, "/news", { battleRoyaleNews: [] });
    assert.equal((await admin(backend, "/news")).body.custom.battleRoyaleNews, null);
    assert.equal((await pageFor(backend.port, "3757339")).body.battleRoyaleNews.news.messages[0].title, "Battle Royale - 1.9");
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

// Core-Backend #541: region-only notices in emergencynotice.news.region_messages, which the client matches against its
// matchmaking region itself.
test("the lobby notice's region entries are served in emergencynotice.news.region_messages, under the notice's switch (#541)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-notice-region-test-"));
  const backend = await startBackend({ dataDir });
  try {
    assert.ok((await admin(backend, "/news")).body.noticeRegions.includes("NAE"));
    assert.equal((await pageFor(backend.port, "4526925")).body.emergencynotice.news.region_messages, undefined);

    const saved = await admin(backend, "/news", { lobbyNotice: { enabled: true, title: "", body: "",
      regionMessages: [{ region: "nae", title: "Squads Playlist Disabled in NAE Region", body: "Disabled in {version}." },
        { region: "EU", title: "", body: "" }] } });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.lobbyNotice, { enabled: true, title: "", body: "",
      regionMessages: [{ region: "NAE", title: "Squads Playlist Disabled in NAE Region", body: "Disabled in {version}." }] });

    const news = (await pageFor(backend.port, "4526925")).body.emergencynotice.news;
    assert.deepEqual(news.messages, []);
    assert.deepEqual(news.platform_messages, []);
    assert.deepEqual(news.region_messages, [{ _type: "CommonUI Simple Message Region", region: "NAE", message: {
      _type: "CommonUI Simple Message Base", title: "Squads Playlist Disabled in NAE Region", body: "Disabled in 6.21.", hidden: false,
      spotlight: false } }]);

    // Saving the notice's text without regionMessages keeps them; the switch turns them off with the rest.
    await admin(backend, "/news", { lobbyNotice: { enabled: false, title: "For all", body: "x" } });
    assert.equal((await admin(backend, "/news")).body.lobbyNotice.regionMessages.length, 1);
    const off = (await pageFor(backend.port, "4526925")).body.emergencynotice.news;
    assert.deepEqual(off.messages, []);
    assert.equal(off.region_messages, undefined);

    await admin(backend, "/news", { lobbyNotice: { enabled: true, title: "For all", body: "x" } });
    const both = (await pageFor(backend.port, "12353830")).body.emergencynotice.news;
    assert.equal(both.messages[0].title, "For all");
    assert.equal(both.region_messages[0].region, "NAE");

    const badRegion = await admin(backend, "/news", { lobbyNotice: { enabled: true, title: "", body: "", regionMessages: [{ region: "N A", title: "x" }] } });
    assert.equal(badRegion.status, 400);

    await admin(backend, "/news", { lobbyNotice: { enabled: true, title: "For all", body: "x", regionMessages: [] } });
    assert.equal((await admin(backend, "/news")).body.lobbyNotice.regionMessages, undefined);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

// Core-Backend #543: the Creative lobby's news, the page's creativenews section, from the panel's entries.
test("the panel's Creative news is served in creativenews from 7.00 on, in Epic's shape, with motds on 11.30+ (#543)", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-creative-news-test-"));
  const backend = await startBackend({ dataDir });
  try {
    assert.equal((await pageFor(backend.port, "4526925")).body.creativenews, undefined);
    const empty = (await pageFor(backend.port, "4629139")).body.creativenews;
    assert.equal(empty._title, "Creativenews");
    assert.deepEqual(empty.news.messages, []);
    assert.deepEqual((await admin(backend, "/news")).body.creativeNews, []);

    const uploaded = await upload(backend, png(1024, 512));
    assert.equal(uploaded.status, 200);
    const saved = await admin(backend, "/news", { creativeNews: [
      { title: "Meteor Gallery", body: "Add this doomsday dilemma to your games!", image: uploaded.body.image, adspace: "NEW!" },
      { title: "Share Your Frightening Creations", body: "#FortniteFright in {version}", image: "https://example.com/c.jpg" }
    ] });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.creativeNews.length, 2);
    const url = `http://127.0.0.1:${backend.port}${uploaded.body.image}`;

    const page = (await pageFor(backend.port, "9380822")).body;
    assert.deepEqual(page.creativenews.news.messages, [
      { image: url, hidden: false, _type: "CommonUI Simple Message Base", adspace: "NEW!", title: "Meteor Gallery",
        body: "Add this doomsday dilemma to your games!", spotlight: false },
      { image: "https://example.com/c.jpg", hidden: false, _type: "CommonUI Simple Message Base", title: "Share Your Frightening Creations",
        body: "#FortniteFright in 10.40", spotlight: false }
    ]);
    assert.equal(page.creativenews.header, "");
    assert.equal(page.creativenews.style, "None");
    assert.equal(page.creativenews.news.motds, undefined);
    assert.ok(page._images_.includes(url));

    const motds = (await pageFor(backend.port, "12353830")).body.creativenews.news.motds;
    assert.equal(motds.length, 2);
    assert.equal(motds[0].adspace, "NEW!");
    assert.equal(motds[0].tileImage, url);

    // The upload is kept while Creative news uses it (a lobby news save prunes unused uploads).
    await admin(backend, "/news", { battleRoyaleNews: [{ title: "x" }] });
    assert.equal((await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: uploaded.body.image })).status, 200);
    await admin(backend, "/news", { creativeNews: null });
    assert.deepEqual((await pageFor(backend.port, "12353830")).body.creativenews.news.messages, []);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("Core's own Battle Royale news has the build's season's picture; a host's own news keeps its own or none", async () => {
  const origin = "http://127.0.0.1:3551";
  const page = (news, changelist) => contentPage(news, null, changelist, undefined, origin);
  for (const [changelist, version] of Object.entries(buildVersions)) {
    const season = Number(version.split(".")[0]);
    const body = page({ title: "", body: "" }, changelist);
    const { message, messages, motds } = body.battleRoyaleNews.news;
    if (message) {
      assert.equal(message.image, undefined, version); // before 1.9: no picture in the box
      continue;
    }
    const { tile, screen } = seasonNewsImagesFor(season, changelist, origin);
    assert.equal(messages.at(-1).image, tile, version);
    assert.equal(tile !== "", season >= 6 || (season === 5 && Number(changelist) < 4305896), version);
    if (tile) assert.ok(body._images_.includes(tile), version);
    if (!motds) continue;
    assert.deepEqual([motds[0].image, motds[0].tileImage], [screen, tile], version);
    assert.ok(body._images_.includes(screen), version);
  }

  // The Website button stays beside the picture, and a host's news has neither.
  const own = page({ title: "Our server", body: "" }, "13649278").battleRoyaleNews.news;
  assert.equal(page({ title: "", body: "" }, "13649278").battleRoyaleNews.news.motds[0].entryType, "Website");
  assert.deepEqual([own.messages[0].image, own.motds[0].image, own.motds[0].tileImage, own.motds[0].entryType], ["", "", "", "Text"]);
  const picture = "https://example.com/a.png";
  const [motd] = page({ title: "", body: "", image: picture }, "13649278").battleRoyaleNews.news.motds;
  assert.deepEqual([motd.image, motd.tileImage], [picture, picture]);
  assert.deepEqual(page(null, "13649278").battleRoyaleNews.news.motds, []);

  // Each file is served as it is named, in its slot's shape.
  const backend = await startBackend();
  try {
    for (const images of Object.values(seasonNewsImages)) {
      for (const [slot, url] of Object.entries(images)) {
        const answer = await fetch(`http://127.0.0.1:${backend.port}${url}`);
        assert.equal(answer.status, 200, url);
        const bytes = Buffer.from(await answer.arrayBuffer());
        assert.equal(crypto.createHash("sha1").update(bytes).digest("hex"), /-([0-9a-f]{40})\.\w+$/.exec(url)[1], url);
        const { width, height } = imageInfo(bytes);
        assert.deepEqual([width, height], { entry: [256, 256], tile: [1024, 512], screen: [910, 512] }[slot], url);
      }
    }
    assert.equal((await fetch(`http://127.0.0.1:${backend.port}/content/api/season-news/..%2Fpages.js`)).status, 404);
  } finally {
    backend.close();
  }
});
