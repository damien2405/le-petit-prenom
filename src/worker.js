// Le Petit Prénom — backend Cloudflare (Worker + Durable Object SQLite)
// Un "duo" = un Durable Object identifié par son code (ex. "K7P2QX").

import { DurableObject } from "cloudflare:workers";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I
function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}
const clean = (s, max = 40) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    try {
      // POST /api/duo  { a, b }  -> crée un duo
      if (url.pathname === "/api/duo" && request.method === "POST") {
        const body = await request.json();
        const a = clean(body.a, 24), b = clean(body.b, 24);
        if (!a || !b) return json({ error: "Il faut deux prénoms." }, 400);
        for (let i = 0; i < 5; i++) {
          const code = newCode();
          const stub = env.DUO.get(env.DUO.idFromName(code));
          const res = await stub.init(code, a, b);
          if (res.ok) return json({ code });
        }
        return json({ error: "Réessaie dans un instant." }, 500);
      }

      // /api/duo/:code[/action]
      const m = url.pathname.match(/^\/api\/duo\/([A-Z0-9]{4,10})(?:\/([a-z]+))?$/i);
      if (!m) return json({ error: "Route inconnue" }, 404);
      const code = m[1].toUpperCase();
      const action = m[2] || "";
      const stub = env.DUO.get(env.DUO.idFromName(code));

      if (request.method === "GET" && action === "") {
        const since = Number(url.searchParams.get("since") || 0);
        const r = await stub.state(since);
        return r ? json(r) : json({ error: "Duo introuvable" }, 404);
      }
      if (request.method === "POST") {
        const body = await request.json();
        let r;
        if (action === "vote") r = await stub.vote(body.who, body.items);
        else if (action === "custom") r = await stub.addCustom(body.who, body.n, body.g);
        else if (action === "star") r = await stub.star(body.name, !!body.on);
        else if (action === "reset") r = await stub.resetNo(body.who);
        else return json({ error: "Action inconnue" }, 404);
        return r?.error ? json(r, 400) : json(r);
      }
      return json({ error: "Méthode non supportée" }, 405);
    } catch (e) {
      return json({ error: "Erreur serveur", detail: String(e?.message || e) }, 500);
    }
  },
};

export class Duo extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta  (k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS votes (who TEXT, name TEXT, v INTEGER, ts INTEGER, seq INTEGER, PRIMARY KEY (who, name));
      CREATE TABLE IF NOT EXISTS custom(name TEXT PRIMARY KEY, g TEXT, by TEXT, ts INTEGER, seq INTEGER);
      CREATE TABLE IF NOT EXISTS stars (name TEXT PRIMARY KEY, on_ INTEGER, seq INTEGER);
      CREATE TABLE IF NOT EXISTS matches(name TEXT PRIMARY KEY, ts INTEGER);
      CREATE INDEX IF NOT EXISTS votes_seq ON votes(seq);
    `);
  }

  meta(k) {
    const r = this.sql.exec("SELECT v FROM meta WHERE k = ?", k).toArray();
    return r.length ? r[0].v : null;
  }
  setMeta(k, v) {
    this.sql.exec("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v));
  }
  nextSeq() {
    const s = Number(this.meta("seq") || 0) + 1;
    this.setMeta("seq", s);
    return s;
  }
  valid(who) {
    return who === "a" || who === "b";
  }

  async init(code, a, b) {
    if (this.meta("code")) return { ok: false };
    this.setMeta("code", code);
    this.setMeta("a", a);
    this.setMeta("b", b);
    this.setMeta("created", Date.now());
    this.setMeta("seq", 0);
    return { ok: true };
  }

  async state(since) {
    if (!this.meta("code")) return null;
    const votes = this.sql
      .exec("SELECT who, name, v, ts FROM votes WHERE seq > ?", since)
      .toArray()
      .map((r) => [r.who, r.name, r.v, r.ts]);
    const custom = this.sql
      .exec("SELECT name, g, by, ts FROM custom WHERE seq > ?", since)
      .toArray()
      .map((r) => [r.name, r.g, r.by, r.ts]);
    const stars = this.sql
      .exec("SELECT name, on_ FROM stars WHERE seq > ?", since)
      .toArray()
      .map((r) => [r.name, r.on_]);
    const matches = this.sql.exec("SELECT name, ts FROM matches").toArray().map((r) => [r.name, r.ts]);
    return {
      code: this.meta("code"),
      a: this.meta("a"),
      b: this.meta("b"),
      seq: Number(this.meta("seq") || 0),
      full: since === 0,
      votes,
      custom,
      stars,
      matches,
    };
  }

  // items: [[name, v]]  v = 0 (non), 1 (oui), 2 (coup de cœur), null (annuler)
  async vote(who, items) {
    if (!this.valid(who)) return { error: "Joueur inconnu" };
    if (!Array.isArray(items)) return { error: "Format invalide" };
    const other = who === "a" ? "b" : "a";
    const newMatches = [];
    const now = Date.now();
    for (const [rawName, v] of items.slice(0, 200)) {
      const name = clean(rawName);
      if (!name) continue;
      const val = v === null ? null : Math.max(0, Math.min(2, Number(v) | 0));
      const seq = this.nextSeq();
      this.sql.exec(
        `INSERT INTO votes (who, name, v, ts, seq) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(who, name) DO UPDATE SET v = excluded.v, ts = excluded.ts, seq = excluded.seq`,
        who, name, val, now, seq
      );
      const o = this.sql.exec("SELECT v FROM votes WHERE who = ? AND name = ?", other, name).toArray();
      const both = val > 0 && o.length && o[0].v > 0;
      const had = this.sql.exec("SELECT 1 FROM matches WHERE name = ?", name).toArray().length > 0;
      if (both && !had) {
        this.sql.exec("INSERT INTO matches (name, ts) VALUES (?, ?)", name, now);
        newMatches.push(name);
      } else if (!both && had) {
        this.sql.exec("DELETE FROM matches WHERE name = ?", name);
      }
    }
    return { ok: true, newMatches, seq: Number(this.meta("seq")) };
  }

  async addCustom(who, n, g) {
    if (!this.valid(who)) return { error: "Joueur inconnu" };
    const name = clean(n, 30);
    if (!name) return { error: "Prénom vide" };
    const gg = ["g", "f", "m"].includes(g) ? g : "m";
    this.sql.exec(
      `INSERT INTO custom (name, g, by, ts, seq) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET g = excluded.g, seq = excluded.seq`,
      name, gg, who, Date.now(), this.nextSeq()
    );
    return { ok: true };
  }

  async star(name, on) {
    const n = clean(name);
    if (!n) return { error: "Prénom vide" };
    this.sql.exec(
      `INSERT INTO stars (name, on_, seq) VALUES (?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET on_ = excluded.on_, seq = excluded.seq`,
      n, on ? 1 : 0, this.nextSeq()
    );
    return { ok: true };
  }

  // Redonne une chance aux prénoms refusés : supprime les "non" d'un joueur
  async resetNo(who) {
    if (!this.valid(who)) return { error: "Joueur inconnu" };
    const rows = this.sql.exec("SELECT name FROM votes WHERE who = ? AND v = 0", who).toArray();
    for (const r of rows) {
      this.sql.exec("UPDATE votes SET v = NULL, seq = ? WHERE who = ? AND name = ?", this.nextSeq(), who, r.name);
    }
    return { ok: true, count: rows.length };
  }
}
