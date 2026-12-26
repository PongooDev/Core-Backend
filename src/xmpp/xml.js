import { StringDecoder } from "node:string_decoder";

// Just enough XML for an XMPP stream (what libjingle's expat-based XmppEngine sends): an open <stream:stream> root and
// whole stanzas under it. No DTDs; prefixes are kept as part of the name.

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] !== "#") return entities[entity] ?? match;
    const code = entity[1] === "x" || entity[1] === "X" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

// The characters XML 1.0 has no form for, left out of text.
const notXml = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
export const escapeText = (text) => String(text).replace(notXml, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (text) => escapeText(text).replace(/"/g, "&quot;");

export class Element {
  constructor(name, attrs = {}, children = []) {
    this.name = name;
    this.attrs = attrs;
    this.children = children;
  }

  get elements() {
    return this.children.filter((child) => child instanceof Element);
  }

  // The first child element with this name (and xmlns, when given).
  child(name, xmlns) {
    return this.elements.find((element) => element.name === name && (xmlns === undefined || element.attrs.xmlns === xmlns));
  }

  text() {
    return this.children.map((child) => (child instanceof Element ? child.text() : child)).join("");
  }

  toString() {
    const attrs = Object.entries(this.attrs).filter(([, value]) => value !== undefined)
      .map(([key, value]) => ` ${key}="${escapeAttr(value)}"`).join("");
    if (!this.children.length) return `<${this.name}${attrs}/>`;
    const inner = this.children.map((child) => (child instanceof Element ? child.toString() : escapeText(child))).join("");
    return `<${this.name}${attrs}>${inner}</${this.name}>`;
  }
}

// xml("iq", {type: "result"}, xml("bind", ...), "text")
export const xml = (name, attrs = {}, ...children) => new Element(name, attrs, children.flat().filter((child) => child !== undefined && child !== null && child !== false));

// Names as XML with namespaces has them, the ASCII ones: the game's are.
const xmlName = /^[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?$/;
function parseTag(source) {
  const match = source.match(/^<([^\s/>]+)/);
  if (!match || !xmlName.test(match[1])) throw new Error("bad tag");
  const attrs = {};
  const pattern = /\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  let position = match[0].length;
  for (;;) {
    pattern.lastIndex = position;
    const attr = pattern.exec(source);
    if (!attr) break;
    if (!xmlName.test(attr[1])) throw new Error("bad attribute");
    attrs[attr[1]] = decode(attr[2] ?? attr[3]);
    position = pattern.lastIndex;
  }
  const rest = source.slice(position);
  if (!/^\s*\/?>$/.test(rest)) throw new Error("bad tag");
  return { name: match[1], attrs, selfClosing: rest.trim() === "/>" };
}

// Where the tag starting at `from` ends ('>' outside quotes), or -1 while it's incomplete.
function tagEnd(buffer, from) {
  let quote = null;
  for (let i = from; i < buffer.length; i++) {
    const char = buffer[i];
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === ">") {
      return i;
    }
  }
  return -1;
}

const streamName = "stream:stream";

// How deep a stanza's elements may go: the game's go four or five, and what is stored of one is written out again to others.
const maxDepth = 64;

const declaredPrefixes = (attrs) => Object.fromEntries(Object.entries(attrs)
  .filter(([key]) => key.startsWith("xmlns:")).map(([key, uri]) => [key.slice(6), uri]));

// Feeds bytes in and calls onStreamStart(attrs), onStanza(element) and onStreamEnd(). A new <stream:stream> when no
// stanza is open is a stream restart (after SASL), reported as another onStreamStart.
//
// Prefixed elements are given as their local name with xmlns set: libjingle writes some children with a prefix
// (<ping:ping xmlns:ping="urn:xmpp:ping"/>), others with a default namespace (<bind xmlns="...">). The stream's own
// elements (stream:error, stream:features) keep their prefix.
export function createStreamParser({ onStreamStart, onStanza, onStreamEnd, maxBuffer = 1024 * 1024 }) {
  const decoder = new StringDecoder("utf8");
  let buffer = "";
  let inStream = false;
  let stanzaSize = 0;
  let streamPrefixes = {};
  const open = []; // {element, rawName, prefixes}

  // Only what a stanza declares itself goes with it when it is written out again: an attribute of any other prefix is left out.
  function ownAttributes(attrs, prefixes) {
    const declared = (prefix) => prefix === "xml" || prefix in prefixes || open.some((entry) => prefix in entry.prefixes);
    return Object.fromEntries(Object.entries(attrs).filter(([key, value]) => {
      const [prefix, name] = key.split(":");
      if (name === undefined) return true;
      return prefix === "xmlns" ? value !== "" && name !== "xml" && name !== "xmlns" : declared(prefix);
    }));
  }

  function namespaced(rawName, given) {
    const prefixes = declaredPrefixes(given);
    const attrs = ownAttributes(given, prefixes);
    const colon = rawName.indexOf(":");
    const prefix = colon === -1 ? null : rawName.slice(0, colon);
    if (!prefix || prefix === "stream") return { name: rawName, attrs, prefixes };
    let uri = prefixes[prefix];
    for (let i = open.length - 1; uri === undefined && i >= 0; i--) uri = open[i].prefixes[prefix];
    uri ??= streamPrefixes[prefix];
    if (uri === undefined) return { name: rawName.slice(colon + 1), attrs, prefixes };
    return { name: rawName.slice(colon + 1), attrs: { ...attrs, xmlns: uri }, prefixes };
  }

  // Counts what the current stanza has used, so one endless stanza can't grow without limit either.
  function consume(length) {
    buffer = buffer.slice(length);
    stanzaSize += length;
    if (stanzaSize > maxBuffer) throw new Error("stanza too large");
  }

  function finish(element) {
    stanzaSize = 0;
    onStanza(element);
  }

  function addText(text) {
    if (!open.length) return; // whitespace keepalives between stanzas
    const parent = open[open.length - 1].element;
    const last = parent.children[parent.children.length - 1];
    if (typeof last === "string") parent.children[parent.children.length - 1] = last + text;
    else parent.children.push(text);
  }

  // Text waits for the next '<', so an entity split across two reads still decodes.
  function step() {
    const lt = buffer.indexOf("<");
    if (lt === -1) return false;
    if (lt > 0) {
      addText(decode(buffer.slice(0, lt)));
      consume(lt);
    }

    if (buffer.startsWith("<!--")) {
      const end = buffer.indexOf("-->");
      if (end === -1) return false;
      consume(end + 3);
      return true;
    }
    if (buffer.startsWith("<![CDATA[")) {
      const end = buffer.indexOf("]]>");
      if (end === -1) return false;
      addText(buffer.slice(9, end));
      consume(end + 3);
      return true;
    }
    if (buffer.startsWith("<?")) {
      const end = buffer.indexOf("?>");
      if (end === -1) return false;
      consume(end + 2);
      return true;
    }
    if (buffer.startsWith("<!")) {
      if ("<![CDATA[".startsWith(buffer) || "<!--".startsWith(buffer)) return false; // the rest hasn't arrived yet
      throw new Error("unsupported markup");
    }

    const end = tagEnd(buffer, 1);
    if (end === -1) return false;
    const source = buffer.slice(0, end + 1);
    consume(end + 1);

    if (source.startsWith("</")) {
      const name = source.slice(2, -1).trim();
      if (!open.length) {
        if (name !== streamName || !inStream) throw new Error(`unexpected </${name}>`);
        inStream = false;
        onStreamEnd();
        return true;
      }
      const { element, rawName } = open.pop();
      if (rawName !== name) throw new Error(`</${name}> closes <${rawName}>`);
      if (!open.length) finish(element);
      return true;
    }

    const tag = parseTag(source);
    if (tag.name === streamName && !open.length) {
      inStream = true;
      stanzaSize = 0;
      streamPrefixes = declaredPrefixes(tag.attrs);
      onStreamStart(tag.attrs);
      return true;
    }
    if (!inStream) throw new Error(`<${tag.name}> outside the stream`);
    const { name, attrs, prefixes } = namespaced(tag.name, tag.attrs);
    const element = new Element(name, attrs);
    if (open.length) open[open.length - 1].element.children.push(element);
    if (tag.selfClosing) {
      if (!open.length) finish(element);
    } else {
      if (open.length >= maxDepth) throw new Error("stanza too deep");
      open.push({ element, rawName: tag.name, prefixes });
    }
    return true;
  }

  return {
    write(chunk) {
      buffer += typeof chunk === "string" ? chunk : decoder.write(chunk);
      while (buffer.length && step()) {
        // keep going while whole tags are available
      }
      if (buffer.length > maxBuffer) throw new Error("stanza too large");
    }
  };
}
