import { b64decode, b64encode } from "./encode";
import { md5 } from "./md5";
import { fail, num, on, str, type Tool } from "./types";

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer | Uint8Array) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (alg: string, s: string) => hex(await crypto.subtle.digest(alg, enc.encode(s)));
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
/** unbiased random index below n */
function rIdx(n: number): number {
  const lim = Math.floor(0x100000000 / n) * n;
  for (;;) { const x = crypto.getRandomValues(new Uint32Array(1))[0]; if (x < lim) return x % n; }
}

const SETS = { lower: "abcdefghijkmnopqrstuvwxyz", upper: "ABCDEFGHJKLMNPQRSTUVWXYZ", digits: "23456789", symbols: "!@#$%^&*-_=+?" };
const FULL = { lower: "abcdefghijklmnopqrstuvwxyz", upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", digits: "0123456789", symbols: "!@#$%^&*()-_=+[]{};:,.<>/?~" };
const COMMON = ["password", "123456", "qwerty", "letmein", "admin", "welcome", "iloveyou", "monkey", "dragon", "football", "abc123", "passw0rd", "changeme", "secret", "root", "test"];

export function strength(p: string) {
  let pool = 0;
  if (/[a-z]/.test(p)) pool += 26;
  if (/[A-Z]/.test(p)) pool += 26;
  if (/\d/.test(p)) pool += 10;
  if (/[^A-Za-z0-9]/.test(p)) pool += 33;
  let bits = p.length * Math.log2(pool || 1);
  const low = p.toLowerCase();
  const checks: [string, boolean][] = [
    ["At least 12 characters", p.length >= 12],
    ["Lowercase and uppercase", /[a-z]/.test(p) && /[A-Z]/.test(p)],
    ["Has a digit", /\d/.test(p)],
    ["Has a symbol", /[^A-Za-z0-9]/.test(p)],
    ["No character repeated 3+ times in a row", !/(.)\1\1/.test(p)],
    ["No simple sequence (abc, 123, qwerty)", !/(abc|bcd|cde|123|234|345|456|567|678|789|qwe|wer|asd|zxc)/i.test(p)],
    ["Not a well-known password", !COMMON.some((c) => low.includes(c))],
  ];
  checks.forEach(([, ok], i) => { if (!ok && i >= 4) bits *= 0.5; });
  const score = Math.max(0, Math.min(100, Math.round(bits * 1.1)));
  const secs = Math.pow(2, bits) / 1e10 / 2; // offline attacker, 10 billion guesses a second
  return { bits, score, secs, checks };
}
export function human(secs: number): string {
  if (secs < 1) return "instantly";
  const u: [string, number][] = [["centuries", 3.156e9], ["years", 3.156e7], ["days", 86400], ["hours", 3600], ["minutes", 60], ["seconds", 1]];
  for (const [name, s] of u) if (secs >= s) { const n = secs / s; return n > 1e6 ? "longer than the universe has existed" : `${n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString("en")} ${name}`; }
  return "instantly";
}

function uuidV7(): string {
  const b = rand(16);
  const ms = BigInt(Date.now());
  for (let i = 0; i < 6; i++) b[i] = Number((ms >> BigInt(8 * (5 - i))) & BigInt(255));
  b[6] = (b[6] & 0x0f) | 0x70; b[8] = (b[8] & 0x3f) | 0x80;
  const h = hex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const b64json = (s: string) => JSON.parse(new TextDecoder().decode(b64decode(s)));
const CLAIMS: Record<string, string> = { iss: "Issuer: who made the token", sub: "Subject: who the token is about", aud: "Audience: who should accept it", exp: "Expires at", nbf: "Not valid before", iat: "Issued at", jti: "Token id (to stop replays)", scope: "Permissions granted", scp: "Permissions granted", roles: "Roles", tid: "Tenant (Entra ID)", oid: "Object id (Entra ID)", azp: "Client the token was issued to", name: "Display name", email: "Email" };
const when = (sec: number) => { const d = new Date(sec * 1000); const diff = sec - Date.now() / 1000; return `${d.toISOString().replace(".000", "")} (${diff >= 0 ? "in " + human(diff) : human(-diff) + " ago"})`; };

const SAMPLE_JWT = (() => {
  const h = b64encode(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })), true, false);
  const p = b64encode(enc.encode(JSON.stringify({ iss: "https://auth.rocketpizza.dev", sub: "leo", aud: "orders-api", scope: "orders:read orders:write", iat: 1796800000, exp: 1893456000 })), true, false);
  return `${h}.${p}.c2lnbmF0dXJlLWdvZXMtaGVyZQ`;
})();

async function aesKey(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: 250000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export const SECURITY_TOOLS: Tool[] = [
  {
    id: "hash-generator", name: "Hash Generator", cat: "security", keywords: "md5 sha1 sha256 sha512 checksum digest",
    blurb: "Type or paste text and get its MD5, SHA-1, SHA-256 and SHA-512 hashes, each with its own copy button.",
    fields: [{ id: "in", kind: "text", label: "Text", init: "rocketpizza/orders:2.7.4", rows: 4, mono: true }],
    async run(v) {
      const s = str(v, "in");
      return { stats: [["MD5", md5(s)], ["SHA-1", await sha("SHA-1", s)], ["SHA-256", await sha("SHA-256", s)], ["SHA-512", await sha("SHA-512", s)]], note: "MD5 and SHA-1 are fine for spotting changed files, but broken for security. Use SHA-256 or better for anything that matters." };
    },
  },
  {
    id: "hash-compare", name: "Checksum Compare", cat: "security", keywords: "verify download sha256 match",
    blurb: "Paste the checksum a download page publishes and the one you calculated, and get a clear match or mismatch.",
    fields: [
      { id: "a", kind: "text", label: "Published checksum", init: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08", rows: 2, mono: true },
      { id: "b", kind: "text", label: "Your checksum (sha256sum output is fine)", init: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08  terraform_1.10.0_linux_amd64.zip", rows: 2, mono: true },
    ],
    run(v) {
      const norm = (s: string) => (s.trim().split(/\s+/)[0] ?? "").toLowerCase().replace(/^sha\d+:/, "");
      const a = norm(str(v, "a")), b = norm(str(v, "b"));
      if (!a || !b) return { note: "Paste both checksums." };
      if (a === b) return { stats: [["Result", "✓ Match"], ["Length", `${a.length * 4} bits`]], note: "The file you have is byte-for-byte the one that was published." };
      const at = [...a].findIndex((c, i) => c !== b[i]);
      return { error: `Mismatch: they differ from character ${at + 1}${a.length !== b.length ? ` (and the lengths differ: ${a.length} vs ${b.length})` : ""}. Do not use this file: download it again.` };
    },
  },
  {
    id: "jwt-decoder", name: "JWT Decoder", cat: "security", keywords: "json web token decode claims expiry oauth bearer",
    blurb: "Paste a JSON Web Token to see its header and payload, each claim explained, and whether it has expired.",
    fields: [{ id: "in", kind: "text", label: "Token", init: SAMPLE_JWT, rows: 5, mono: true }],
    run(v) {
      try {
        const parts = str(v, "in").trim().replace(/^Bearer\s+/i, "").split(".");
        if (parts.length !== 3) return { error: `A JWT has 3 parts separated by dots; this has ${parts.length}.` };
        const head = b64json(parts[0]), body = b64json(parts[1]);
        const rows = Object.entries(body).map(([k, x]) => [k, typeof x === "number" && ["exp", "nbf", "iat", "auth_time"].includes(k) ? when(x) : typeof x === "object" ? JSON.stringify(x) : String(x), CLAIMS[k] ?? ""]);
        const exp = typeof body.exp === "number" ? body.exp - Date.now() / 1000 : null;
        return {
          text: `// header\n${JSON.stringify(head, null, 2)}\n\n// payload\n${JSON.stringify(body, null, 2)}`, ext: "json",
          stats: [["Algorithm", String(head.alg)], ["Status", exp === null ? "no expiry (exp) claim" : exp > 0 ? `valid for ${human(exp)}` : `expired ${human(-exp)} ago`]],
          table: { head: ["Claim", "Value", "Meaning"], rows },
          note: "Decoding is not verifying: anyone can read a JWT. Only the server with the key can check the signature.",
        };
      } catch { return { error: "Could not decode: the header or payload is not Base64URL-encoded JSON." }; }
    },
  },
  {
    id: "jwt-generator", name: "JWT Generator (HS256)", cat: "security", button: "Generate JWT", keywords: "json web token sign hmac test",
    blurb: "Write the claims your API expects, enter a shared secret, and get a signed HS256 token for local testing.",
    fields: [
      { id: "claims", kind: "text", label: "Payload claims (JSON)", rows: 7, mono: true, init: `{\n  "sub": "leo",\n  "aud": "orders-api",\n  "scope": "orders:read"\n}` },
      { id: "secret", kind: "text", label: "Shared secret", init: "local-dev-secret-change-me", rows: 1, mono: true },
      { id: "ttl", kind: "number", label: "Expires in (minutes, 0 = no exp)", init: 60, min: 0, max: 525600 },
    ],
    async run(v) {
      try {
        const now = Math.floor(Date.now() / 1000);
        const payload = { iat: now, ...(num(v, "ttl") > 0 ? { exp: now + num(v, "ttl") * 60 } : {}), ...JSON.parse(str(v, "claims")) };
        const seg = (o: object) => b64encode(enc.encode(JSON.stringify(o)), true, false);
        const data = `${seg({ alg: "HS256", typ: "JWT" })}.${seg(payload)}`;
        const key = await crypto.subtle.importKey("raw", enc.encode(str(v, "secret")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
        const sig = b64encode(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))), true, false);
        return { text: `${data}.${sig}`, note: "Made in your browser; the secret never leaves this page. Use real keys only on your own machine." };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "password-generator", name: "Password Generator", cat: "security", again: true, keywords: "random strong secure",
    blurb: "Pick a length and the character types a site accepts, and get a random password from your browser's secure generator.",
    fields: [
      { id: "len", kind: "number", label: "Length", init: 20, min: 4, max: 128 },
      { id: "n", kind: "number", label: "How many", init: 5, min: 1, max: 50 },
      { id: "upper", kind: "check", label: "A–Z", init: true },
      { id: "digits", kind: "check", label: "0–9", init: true },
      { id: "symbols", kind: "check", label: "Symbols", init: true },
      { id: "clear", kind: "check", label: "Skip look-alikes (0 O 1 l I)", init: true },
    ],
    run(v) {
      const S = on(v, "clear") ? SETS : FULL;
      const groups = [S.lower, on(v, "upper") && S.upper, on(v, "digits") && S.digits, on(v, "symbols") && S.symbols].filter(Boolean) as string[];
      const all = groups.join("");
      const len = Math.max(4, Math.min(128, num(v, "len") || 16));
      const one = () => {
        const c = groups.map((g) => g[rIdx(g.length)]); // at least one of each chosen type
        while (c.length < len) c.push(all[rIdx(all.length)]);
        for (let i = c.length - 1; i > 0; i--) { const j = rIdx(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
        return c.join("");
      };
      const list = Array.from({ length: Math.max(1, Math.min(50, num(v, "n") || 1)) }, one);
      return { text: list.join("\n"), stats: [["Entropy", `${Math.round(len * Math.log2(all.length))} bits each`]] };
    },
  },
  {
    id: "password-strength", name: "Password Strength Checker", cat: "security", keywords: "entropy crack time",
    blurb: "Type a password to get a score out of 100, its entropy, a rough time to crack it, and which checks it passes.",
    fields: [{ id: "in", kind: "text", label: "Password (checked only in this page)", init: "Summer2026!", rows: 1, mono: true }],
    run(v) {
      const p = str(v, "in");
      if (!p) return { note: "Type a password." };
      const s = strength(p);
      return {
        stats: [["Score", `${s.score} / 100 · ${s.score >= 80 ? "strong" : s.score >= 55 ? "okay" : s.score >= 30 ? "weak" : "very weak"}`], ["Entropy", `${Math.round(s.bits)} bits`], ["Time to crack", human(s.secs)]],
        table: { head: ["Check", "Result"], rows: s.checks.map(([c, ok]) => [c, ok ? "✓ pass" : "✗ fail"]) },
        note: "Estimate for an offline attack at 10 billion guesses a second. A password manager and unique passwords beat any rule.",
      };
    },
  },
  {
    id: "uuid-generator", name: "UUID Generator", cat: "security", again: true, keywords: "guid v4 v7 random id",
    blurb: "Make random v4 UUIDs, or time-ordered v7 ones that sort nicely as database keys. Copy one or the whole list.",
    fields: [
      { id: "ver", kind: "select", label: "Version", init: "4", options: [["4", "v4 (random)"], ["7", "v7 (time-ordered)"]] },
      { id: "n", kind: "number", label: "How many", init: 5, min: 1, max: 500 },
      { id: "upper", kind: "check", label: "UPPERCASE", init: false },
      { id: "dash", kind: "check", label: "Hyphens", init: true },
    ],
    run(v) {
      const n = Math.max(1, Math.min(500, num(v, "n") || 1));
      const list = Array.from({ length: n }, () => {
        let u = str(v, "ver") === "7" ? uuidV7() : crypto.randomUUID();
        if (!on(v, "dash")) u = u.replace(/-/g, "");
        return on(v, "upper") ? u.toUpperCase() : u;
      });
      return { text: list.join("\n") };
    },
  },
  {
    id: "uuid-validator", name: "UUID Validator", cat: "security", keywords: "guid check version variant",
    blurb: "Paste an id from a log or an API response to check it is a real UUID, and see its version and variant.",
    fields: [{ id: "in", kind: "text", label: "UUID", init: "0193a3f2-7c4e-7d21-9b8a-3f5c2e1d4a6b", rows: 1, mono: true }],
    run(v) {
      const raw = str(v, "in").trim().replace(/^urn:uuid:|[{}]/gi, "");
      const h = raw.replace(/-/g, "").toLowerCase();
      if (!/^[0-9a-f]{32}$/.test(h)) return { error: `Not a UUID: it needs 32 hex digits, this has ${h.replace(/[^0-9a-f]/g, "").length}${/[^0-9a-f]/.test(h) ? " plus other characters" : ""}.` };
      if (/^0+$/.test(h)) return { stats: [["Valid", "✓ yes"], ["Kind", "the nil UUID (all zeros)"]] };
      const ver = parseInt(h[12], 16);
      const vb = parseInt(h[16], 16);
      const variant = vb < 8 ? "NCS (old)" : vb < 12 ? "RFC 9562 (standard)" : vb < 14 ? "Microsoft (GUID)" : "reserved";
      const names: Record<number, string> = { 1: "time + MAC", 3: "name, MD5", 4: "random", 5: "name, SHA-1", 6: "time, reordered", 7: "Unix time, sortable", 8: "custom" };
      const stats: [string, string][] = [["Valid", "✓ yes"], ["Version", `v${ver} (${names[ver] ?? "unknown"})`], ["Variant", variant], ["Canonical", `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`]];
      if (ver === 7) stats.push(["Created", new Date(parseInt(h.slice(0, 12), 16)).toISOString()]);
      return { stats };
    },
  },
  {
    id: "secret-generator", name: "Random Secret / API Key", cat: "security", again: true, keywords: "token key random bytes hex base64 openssl rand",
    blurb: "Make a random secret for a webhook, a session key or an API token, like openssl rand, in hex, Base64 or Base64URL.",
    fields: [
      { id: "bytes", kind: "number", label: "Bytes of randomness", init: 32, min: 8, max: 256 },
      { id: "fmt", kind: "select", label: "Format", init: "hex", options: [["hex", "Hex"], ["b64", "Base64"], ["b64url", "Base64URL"]] },
      { id: "prefix", kind: "text", label: "Prefix (optional)", init: "", rows: 1, placeholder: "e.g. rp_live_" },
    ],
    run(v) {
      const n = Math.max(8, Math.min(256, num(v, "bytes") || 32));
      const b = rand(n);
      const f = str(v, "fmt");
      const s = f === "hex" ? hex(b) : b64encode(b, f === "b64url", f !== "b64url");
      return { text: str(v, "prefix") + s, stats: [["Strength", `${n * 8} bits`], ["Same as", `openssl rand -${f === "hex" ? "hex" : "base64"} ${n}`]] };
    },
  },
  {
    id: "text-encryptor", name: "Text Encryptor", cat: "security", button: "Run", keywords: "encrypt decrypt aes password",
    blurb: "Lock a message with a password (AES-256-GCM). Anyone with the password can paste it back here and read it.",
    fields: [
      { id: "in", kind: "text", label: "Message or encrypted text", init: "The staging DB password is in the vault, not in Slack.", rows: 4 },
      { id: "pass", kind: "text", label: "Password", init: "", rows: 1, mono: true, placeholder: "choose a long one" },
      { id: "mode", kind: "select", label: "Direction", init: "enc", options: [["enc", "Encrypt"], ["dec", "Decrypt"]] },
    ],
    async run(v) {
      const pass = str(v, "pass");
      if (!pass) return { error: "Enter a password first." };
      try {
        if (str(v, "mode") === "enc") {
          const salt = rand(16), iv = rand(12);
          const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(pass, salt), enc.encode(str(v, "in"))));
          return { text: "edudops1." + b64encode(new Uint8Array([...salt, ...iv, ...ct]), true, false), note: "Encrypted in your browser with PBKDF2 (250,000 rounds) and AES-256-GCM. Nothing was sent anywhere." };
        }
        const all = b64decode(str(v, "in").trim().replace(/^edudops1\./, ""));
        const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(16, 28) }, await aesKey(pass, all.slice(0, 16)), all.slice(28));
        return { text: new TextDecoder().decode(pt) };
      } catch { return { error: str(v, "mode") === "dec" ? "Could not decrypt: wrong password, or the text was changed." : "Encryption failed." }; }
    },
  },
];
