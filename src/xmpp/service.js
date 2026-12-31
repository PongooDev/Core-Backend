import crypto from "node:crypto";
import { log } from "../log.js";
import { normalizeAddress } from "../network.js";
import { createRooms } from "./muc.js";
import { Element, createStreamParser, xml } from "./xml.js";

// The XMPP service (presence, chat, party messages and rooms). The Cert client's XmppJingle (libjingle) connects over
// plain TCP to the server in [OnlineSubsystemMcp.XMPP] ServerAddr/ServerPort, which overrides the built-in
// xmpp-service-prod.ol.epicgames.com:5222 (FortMcpConfig); the system hotfix in cloudstorage.js sets those. Its login,
// from libjingle's XmppLoginTask:
//   stream (version 1.0) -> features -> SASL PLAIN (\0 accountId@domain \0 access token) -> stream restart ->
//   features with bind AND session -> bind (result's first child must be <bind><jid>full</jid></bind>) -> session.
// With bUseSSL=false it never asks for STARTTLS, so none is offered.

const ns = {
  client: "jabber:client",
  streams: "http://etherx.jabber.org/streams",
  streamErrors: "urn:ietf:params:xml:ns:xmpp-streams",
  stanzas: "urn:ietf:params:xml:ns:xmpp-stanzas",
  sasl: "urn:ietf:params:xml:ns:xmpp-sasl",
  bind: "urn:ietf:params:xml:ns:xmpp-bind",
  session: "urn:ietf:params:xml:ns:xmpp-session",
  ping: "urn:xmpp:ping",
  roster: "jabber:iq:roster",
  discoInfo: "http://jabber.org/protocol/disco#info",
  vcard: "vcard-temp"
};

const defaultDomain = "prod.ol.epicgames.com";

export function parseJid(text = "") {
  const slash = text.indexOf("/");
  const bare = slash === -1 ? text : text.slice(0, slash);
  const at = bare.indexOf("@");
  return {
    local: at === -1 ? "" : bare.slice(0, at),
    domain: (at === -1 ? bare : bare.slice(at + 1)).toLowerCase(),
    resource: slash === -1 ? "" : text.slice(slash + 1)
  };
}

const withAttrs = (stanza, attrs) => new Element(stanza.name, { ...stanza.attrs, ...attrs }, stanza.children);

// An error reply to a stanza: the same stanza back, addressed to its sender, with an <error> (RFC 6120 8.3).
function stanzaError(stanza, type, condition) {
  return new Element(stanza.name, { ...stanza.attrs, type: "error", from: stanza.attrs.to, to: undefined },
    [...stanza.children, xml("error", { type }, xml(condition, { xmlns: ns.stanzas }))]);
}

// Replies come from whatever the request was sent to (nothing, the domain or the user's bare JID): libjingle matches
// a response by id and by that address.
function reply(connection, iq, ...children) {
  connection.send(xml("iq", { type: "result", id: iq.attrs.id, from: iq.attrs.to, to: connection.jid }, ...children));
}

function replyError(connection, iq, type = "cancel", condition = "service-unavailable") {
  connection.send(withAttrs(stanzaError(iq, type, condition), { to: connection.jid }));
}

// contactsOf(accountId): the accounts that see this account's presence and whose presence it sees (its friends).
// publicRooms: room names (the part before @muc.) that belong to the server, like the general chat rooms.
// welcome: { rooms, sender: { id, displayName }, text, delayMs }: a message each login gets once, from the server, in the
// first of these rooms it joins. Only that player gets it.
export function createXmppService({ tokens, contactsOf = () => [], publicRooms = [], welcome = null, quiet = false,
  maxUnsent = 16 * 1024 * 1024, maxRooms = 64 }) {
  const say = quiet ? () => {} : (message) => log("XMPP", message);
  const online = new Map(); // accountId -> Map(resource -> connection)
  const connections = new Set();
  const serverRooms = new Set(publicRooms.map((name) => name.toLowerCase()));
  const leaveWaiters = new Set(); // checks run after anyone leaves a room
  // Listeners run with the account id after one of its resources binds or a bound one closes (watchOnline).
  const onlineWatchers = new Set();
  const onlineChanged = (accountId) => {
    for (const watcher of [...onlineWatchers]) {
      try {
        watcher(accountId);
      } catch (error) {
        say(`Something following ${accountId}'s login failed: ${error.message}`);
      }
    }
  };
  const serverRoomLeaves = new Map(); // accountId -> Map(server room name -> when it last left it)
  const roomName = (room) => room.key.slice(0, room.key.indexOf("@"));

  // The client drops a message from someone it doesn't know as a user (21.40 USocialChatChannel::NotifyMessageReceived,
  // 0x143277170: FindUser), and makes users of a room's members as they join (USocialChatManager::HandleChatRoomMemberJoin,
  // 0x143247fa0), asking the account service for their names. So the sender joins first, for this player alone and once the
  // player has stayed a moment, and its message follows when the client has had time for that. The nick has the client's own
  // form, name:account:resource. A refreshed token is the same login still going on, so a reconnect with one gets nothing.
  const welcomeRooms = new Set((welcome?.rooms ?? []).map((name) => name.toLowerCase()));
  const welcomeDelayMs = welcome?.delayMs ?? 1500;
  function sendWelcome(connection, room) {
    const { session } = connection;
    if (!welcomeRooms.has(roomName(room)) || !session || session.welcomed || session.grantType === "refresh_token") return;
    const resource = "V2:Fortnite:WIN::00000000000000000000000000000000";
    const from = `${room.jid}/${welcome.sender.displayName}:${welcome.sender.id}:${resource}`;
    const later = (step) => setTimeout(() => {
      if (!connection.closed && !session.welcomed && connection.rooms.has(room.key)) step();
    }, welcomeDelayMs).unref();
    later(() => {
      connection.send(xml("presence", { from, to: connection.jid }, xml("x", { xmlns: "http://jabber.org/protocol/muc#user" },
        xml("item", { affiliation: "none", role: "participant", jid: `${welcome.sender.id}@${connection.domain}/${resource}` }))));
      later(() => {
        session.welcomed = true; // on the session, which tokens.json keeps over a backend restart
        connection.send(xml("message", { type: "groupchat", id: crypto.randomUUID(), from, to: connection.jid }, xml("body", {}, welcome.text)));
      });
    });
  }

  const rooms = createRooms({ reply, replyError, stanzaError, isPublic: (name) => serverRooms.has(name.toLowerCase()), log: say, maxRooms,
    onJoin: (connection, room) => {
      if (serverRooms.has(roomName(room)) && !connection.askedForRooms) connection.rejoined.add(roomName(room));
      sendWelcome(connection, room);
    },
    onLeave: (connection, room) => {
      connection.rejoined.delete(roomName(room));
      if (serverRooms.has(roomName(room)) && connection.accountId) {
        let leaves = serverRoomLeaves.get(connection.accountId);
        if (!leaves) serverRoomLeaves.set(connection.accountId, (leaves = new Map()));
        leaves.set(roomName(room), Date.now());
      }
      for (const check of [...leaveWaiters]) check();
    } });

  const resourcesOf = (accountId) => [...(online.get(accountId)?.values() ?? [])];

  // Who sees a connection's presence: its contacts' available resources and its own other resources. A friends file that can't be
  // read (a damaged friends.json) means no contacts: thrown from a socket's close it would end the backend for everyone.
  function audience(connection) {
    let contacts = [];
    try {
      contacts = contactsOf(connection.accountId).flatMap(resourcesOf);
    } catch (error) {
      say(`${connection.accountId}'s friends can't be read: ${error.message}`);
    }
    return [...contacts, ...resourcesOf(connection.accountId).filter((other) => other !== connection)]
      .filter((other) => other.available);
  }

  function broadcastPresence(connection, presence) {
    for (const other of audience(connection)) other.send(withAttrs(presence, { from: connection.jid, to: other.jid }));
  }

  // Messages and iqs for a user: one resource, or every resource for a bare JID.
  function deliver(target, stanza) {
    const recipients = target.resource ? [online.get(target.local)?.get(target.resource)].filter(Boolean) : resourcesOf(target.local);
    for (const recipient of recipients) recipient.send(withAttrs(stanza, { to: stanza.attrs.to ?? recipient.jid }));
    return recipients.length > 0;
  }

  function serverIq(connection, iq) {
    const query = iq.elements[0];
    const { type } = iq.attrs;
    const xmlns = query?.attrs.xmlns;
    if (xmlns === ns.ping && type === "get") return reply(connection, iq);
    if (xmlns === ns.session && type === "set") return reply(connection, iq);
    if (xmlns === ns.roster && type === "get") {
      return reply(connection, iq, xml("query", { xmlns: ns.roster },
        contactsOf(connection.accountId).map((id) => xml("item", { jid: `${id}@${connection.domain}`, subscription: "both" }))));
    }
    if (xmlns === ns.discoInfo && type === "get") {
      return reply(connection, iq, xml("query", { xmlns: ns.discoInfo },
        xml("identity", { category: "server", type: "im", name: "Core" }),
        [ns.ping, ns.discoInfo, ns.vcard].map((feature) => xml("feature", { var: feature }))));
    }
    if (xmlns === ns.vcard && type === "get") return reply(connection, iq, xml("vCard", { xmlns: ns.vcard }));
    say(`Unhandled iq ${type} ${query?.name ?? "(empty)"} ${xmlns ?? ""} from ${connection.accountId}`);
    replyError(connection, iq);
  }

  function onIq(connection, iq) {
    const { type, to } = iq.attrs;
    const target = to ? parseJid(to) : null;
    const routed = target?.local && target.domain === connection.domain && to !== connection.bare;
    if (type === "result" || type === "error") {
      if (routed) deliver(target, withAttrs(iq, { from: connection.jid }));
      return;
    }
    if (type !== "get" && type !== "set") return replyError(connection, iq, "modify", "bad-request");
    if (!target || to === connection.bare || (!target.local && target.domain === connection.domain)) return serverIq(connection, iq);
    if (target.domain === connection.mucDomain) return rooms.iq(connection, iq, target);
    if (routed && target.resource && deliver(target, withAttrs(iq, { from: connection.jid }))) return;
    replyError(connection, iq);
  }

  function onPresence(connection, presence) {
    const { to, type } = presence.attrs;
    if (to) {
      const target = parseJid(to);
      if (target.domain === connection.mucDomain && target.local) return rooms.presence(connection, presence, target);
      // Directed presence to a user. Subscriptions aren't kept: contacts are the friends list.
      if (!type || type === "unavailable") {
        if (target.local && target.domain === connection.domain) deliver(target, withAttrs(presence, { from: connection.jid }));
      }
      return;
    }
    if (type === "unavailable") {
      connection.available = false;
      broadcastPresence(connection, presence);
      return;
    }
    if (type) return;

    const first = !connection.available;
    connection.available = true;
    connection.presence = presence;
    broadcastPresence(connection, presence);
    // A newly available resource gets the current presence of everyone who can see it.
    if (first) {
      for (const other of audience(connection)) connection.send(withAttrs(other.presence, { from: other.jid, to: connection.jid }));
    }
  }

  function onMessage(connection, message) {
    if (!message.attrs.to || message.attrs.type === "error") return;
    const target = parseJid(message.attrs.to);
    if (target.domain === connection.mucDomain && target.local) return rooms.message(connection, message, target);
    if (!target.local || target.domain !== connection.domain) return;
    deliver(target, withAttrs(message, { from: connection.jid }));
  }

  function authenticate(connection, auth) {
    if (auth.name !== "auth" || auth.attrs.xmlns !== ns.sasl) return connection.close("not-authorized");
    if (auth.attrs.mechanism !== "PLAIN") {
      return connection.send(xml("failure", { xmlns: ns.sasl }, xml("invalid-mechanism")));
    }
    // libjingle sends the bare JID as the authentication identity; a plain account id works too.
    const [authzid, authcid = "", password = ""] = Buffer.from(auth.text(), "base64").toString("utf8").split("\0");
    const accountId = (authcid || authzid).split("@")[0];
    const session = tokens.find(password);
    if (!session || !accountId || session.accountId !== accountId) {
      say(`Login refused for ${accountId || "(no account)"}: ${session ? "token belongs to another account" : "unknown or expired token"}`);
      connection.send(xml("failure", { xmlns: ns.sasl }, xml("not-authorized")));
      connection.authFailed = true;
      return connection.close();
    }
    connection.accountId = accountId;
    connection.session = session;
    connection.send(xml("success", { xmlns: ns.sasl }));
  }

  function bind(connection, iq) {
    const request = iq.child("bind", ns.bind);
    if (iq.name !== "iq" || iq.attrs.type !== "set" || !request) {
      if (iq.name === "iq") return replyError(connection, iq, "auth", "not-authorized");
      return;
    }
    const resource = request.child("resource")?.text().trim() || crypto.randomUUID();
    let resources = online.get(connection.accountId);
    if (!resources) online.set(connection.accountId, (resources = new Map()));
    // The newest login with a resource wins, as on Epic's servers.
    const replaced = resources.get(resource);
    connection.shown = Boolean(replaced?.available || replaced?.shown);
    replaced?.close("conflict");
    resources.set(resource, connection);

    connection.resource = resource;
    connection.bare = `${connection.accountId}@${connection.domain}`;
    connection.jid = `${connection.bare}/${resource}`;
    say(`${connection.accountId} connected (${resource})`);
    reply(connection, iq, xml("bind", { xmlns: ns.bind }, xml("jid", {}, connection.jid)));
    onlineChanged(connection.accountId);
  }

  function onStanza(connection, stanza) {
    if (!connection.accountId) return authenticate(connection, stanza);
    if (!connection.jid) return bind(connection, stanza);
    if (stanza.name === "iq") return onIq(connection, stanza);
    if (stanza.name === "presence") return onPresence(connection, stanza);
    if (stanza.name === "message") return onMessage(connection, stanza);
  }

  function handle(socket) {
    const connection = {
      socket, accountId: null, session: null, resource: null, jid: null, bare: null, domain: defaultDomain, mucDomain: `muc.${defaultDomain}`,
      available: false, shown: false, presence: null, rooms: new Set(), askedForRooms: false, rejoined: new Set(), closed: false, streamed: false, authFailed: false,
      send(stanza) {
        if (this.closed || !socket.writable) return;
        socket.write(String(stanza));
        // One that no longer reads what it is sent would have all of it kept for it.
        if (socket.writableLength > maxUnsent) {
          say(`Closing the stream of ${this.accountId ?? socket.remoteAddress}: it has ${Math.round(socket.writableLength / 1024)} KB left to read`);
          this.closed = true;
          socket.destroy();
        }
      },
      // Ends the stream, with a stream error when given one (conflict, not-well-formed...).
      close(condition) {
        if (this.closed) return;
        if (condition) this.send(`<stream:error><${condition} xmlns="${ns.streamErrors}"/></stream:error>`);
        this.send("</stream:stream>");
        this.closed = true;
        socket.end();
        setTimeout(() => socket.destroy(), 1000).unref();
      }
    };
    connections.add(connection);

    const parser = createStreamParser({
      onStreamStart(attrs) {
        connection.streamed = true;
        if (attrs.to) {
          connection.domain = attrs.to.toLowerCase();
          connection.mucDomain = `muc.${connection.domain}`;
        }
        connection.send(`<?xml version="1.0"?><stream:stream xmlns="${ns.client}" xmlns:stream="${ns.streams}" ` +
          `id="${crypto.randomBytes(8).toString("hex")}" from="${connection.domain}" version="1.0" xml:lang="en">`);
        connection.send(connection.accountId
          ? xml("stream:features", {}, xml("bind", { xmlns: ns.bind }), xml("session", { xmlns: ns.session }))
          : xml("stream:features", {}, xml("mechanisms", { xmlns: ns.sasl }, xml("mechanism", {}, "PLAIN"))));
      },
      onStanza: (stanza) => onStanza(connection, stanza),
      onStreamEnd: () => connection.close()
    });

    socket.setNoDelay(true);
    // A PC that lost its power or network never closes its connection: found out within minutes, so its account goes offline.
    socket.setKeepAlive?.(true, 60_000);
    socket.on("data", (chunk) => {
      try {
        parser.write(chunk);
      } catch (error) {
        say(`Closing a stream from ${connection.accountId ?? socket.remoteAddress}: ${error.message}`);
        connection.close("not-well-formed");
      }
    });
    socket.on("error", () => socket.destroy());
    // The game closing its socket without ending the stream: the HTTP server it came in on keeps a socket half-open
    // (allowHalfOpen), so the account would stay online until something was next written to it.
    socket.on("end", () => connection.close());
    socket.on("close", () => {
      connection.closed = true;
      connections.delete(connection);
      if (!connection.jid) {
        // libjingle gives up silently here when it won't use the offered mechanism (ERROR_AUTH on the client).
        if (connection.streamed && !connection.accountId && !connection.authFailed) {
          say(`A client from ${socket.remoteAddress} left before logging in`);
        }
        return;
      }
      if (connection.available || connection.shown) {
        connection.available = false;
        // Not for one a new login with its resource replaced (bind): they share the address, so friends would see the new one leave.
        // That one is shown to them from the start, and says so when it closes, whether or not it sent a presence.
        const holder = online.get(connection.accountId)?.get(connection.resource);
        if (!holder || holder === connection) broadcastPresence(connection, xml("presence", { type: "unavailable" }));
      }
      rooms.leaveAll(connection);
      const resources = online.get(connection.accountId);
      if (resources?.get(connection.resource) === connection) {
        resources.delete(connection.resource);
        if (!resources.size) {
          online.delete(connection.accountId);
          serverRoomLeaves.delete(connection.accountId);
        }
      }
      say(`${connection.accountId} disconnected (${connection.resource})`);
      onlineChanged(connection.accountId);
    });
  }

  const bound = (accountId) => resourcesOf(accountId).filter((connection) => connection.jid && !connection.closed);

  return {
    handle,
    isOnline: (accountId) => online.has(accountId),
    // The addresses an account's logged-in resources connect from (the launcher's presence asks who plays where).
    addressesOf: (accountId) => [...new Set(bound(accountId).map((connection) => normalizeAddress(connection.socket.remoteAddress)))],
    // listener(accountId) runs after an account's resource logs in or out; the returned function stops it.
    watchOnline(listener) {
      onlineWatchers.add(listener);
      return () => onlineWatchers.delete(listener);
    },
    // Logged-in accounts and their resources (the admin panel).
    onlineAccounts: () => [...online.entries()].map(([accountId, resources]) => ({ accountId, resources: [...resources.keys()] })),
    // Ends an account's streams (kick, ban); the client sees its XMPP connection drop.
    kick(accountId) {
      for (const connection of resourcesOf(accountId)) connection.close("policy-violation");
    },
    roomOccupants: (name) => rooms.occupants(name),
    // Resolves once none of an account's connections is in these rooms (names before @muc.): true when it had to wait
    // for a leave, false when it wasn't in them or timeoutMs passed first.
    leftRooms(accountId, names, timeoutMs) {
      const inside = () => resourcesOf(accountId).some((connection) => names.some((name) => rooms.isIn(connection, name)));
      if (!inside()) return Promise.resolve(false);
      return new Promise((resolve) => {
        const done = (left) => {
          clearTimeout(timer);
          leaveWaiters.delete(check);
          resolve(left);
        };
        const check = () => { if (!inside()) done(true); };
        const timer = setTimeout(() => done(false), timeoutMs);
        leaveWaiters.add(check);
      });
    },
    // The client asked for general chat rooms (services/fortnite/chat.js): what it joins from here on is an answer's.
    askedForRooms(accountId) {
      for (const connection of resourcesOf(accountId)) connection.askedForRooms = true;
    },
    // Takes an account out of those of these server rooms (names before @muc.) its client went back into by itself, on a
    // stream that hadn't asked for rooms yet. Returns whether it was in any.
    leaveRejoined(accountId, names) {
      let any = false;
      for (const connection of resourcesOf(accountId)) {
        for (const name of names) {
          if (connection.rejoined.has(name.toLowerCase()) && rooms.eject(connection, name, "taken out: rejoined by itself, now asking for rooms")) any = true;
        }
      }
      return any;
    },
    // When an account last left one of these server rooms (names before @muc.), or -Infinity if it hasn't while online.
    lastLeftRoom(accountId, names) {
      const leaves = serverRoomLeaves.get(accountId);
      return Math.max(-Infinity, ...names.map((name) => leaves?.get(name.toLowerCase()) ?? -Infinity));
    },

    // A service notification, as Epic's friends service sent them: a message from xmpp-admin@<domain> whose body is
    // {type, payload, timestamp} (read by XmppMessagesJingle; FOnlineFriendsMcp only takes them from xmpp-admin).
    notify(accountId, type, payload) {
      const body = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
      for (const connection of bound(accountId)) {
        connection.send(xml("message", { from: `xmpp-admin@${connection.domain}`, to: connection.jid }, xml("body", {}, body)));
      }
    },

    // A party service notification (services/party/parties.js): the same message from xmpp-admin, but its body is the
    // notification itself, {type, sent, ns, party_id, ...}, which FOnlinePartySystemMcpV2 reads (8.30 0x5E6D70 takes
    // the type from it and handles com.epicgames.social.party.* ones). Returns whether a resource got it.
    notifyRaw(accountId, body) {
      const text = JSON.stringify(body);
      const recipients = bound(accountId);
      for (const connection of recipients) {
        connection.send(xml("message", { from: `xmpp-admin@${connection.domain}`, to: connection.jid }, xml("body", {}, text)));
      }
      return recipients.length > 0;
    },

    // Two accounts became contacts (each gets the other's presence) or stopped being contacts (an unavailable one).
    contactsChanged(a, b, linked) {
      for (const [from, to] of [[a, b], [b, a]]) {
        for (const sender of bound(from).filter((connection) => connection.available)) {
          for (const recipient of bound(to).filter((connection) => connection.available)) {
            const presence = linked ? sender.presence : xml("presence", { type: "unavailable" });
            recipient.send(withAttrs(presence, { from: sender.jid, to: recipient.jid }));
          }
        }
      }
    },
    closeAll() {
      for (const connection of connections) connection.close("system-shutdown");
    }
  };
}

// Serves XMPP on the HTTP port: a stream's first byte is '<', which no HTTP request starts with. The launcher and
// the client's ini override then only need the one port.
export function enableXmpp(server, xmpp) {
  const httpListeners = server.listeners("connection");
  server.removeAllListeners("connection");
  server.on("connection", (socket) => {
    const idle = setTimeout(() => socket.destroy(), 30_000);
    socket.on("error", () => socket.destroy());
    socket.once("close", () => clearTimeout(idle));
    socket.once("data", (chunk) => {
      clearTimeout(idle);
      socket.pause();
      socket.unshift(chunk);
      if (chunk[0] === 0x3c) xmpp.handle(socket);
      else for (const listener of httpListeners) listener.call(server, socket);
      process.nextTick(() => socket.resume());
    });
  });

  const closeAllConnections = server.closeAllConnections.bind(server);
  server.closeAllConnections = () => {
    xmpp.closeAll();
    closeAllConnections();
  };
}
