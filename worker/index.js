// عدّاد زيارات مجهول لأداة رَصد — لا يستقبل ولا يخزن أي بيانات متدربين أو درجات
import { DurableObject } from "cloudflare:workers";

export class Counter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS c (k TEXT PRIMARY KEY, v INTEGER NOT NULL)");
  }
  read() {
    const out = { visits: 0, users: 0 };
    for (const r of this.ctx.storage.sql.exec("SELECT k, v FROM c")) out[r.k] = r.v;
    return out;
  }
  hit(visit, user) {
    const inc = (k) => this.ctx.storage.sql.exec("INSERT INTO c (k, v) VALUES (?, 1) ON CONFLICT(k) DO UPDATE SET v = v + 1", k);
    if (visit) inc("visits");
    if (user) inc("users");
    return this.read();
  }
}

const ORIGINS = ["https://rasd.fromherely.com", "https://sultan-ayed.github.io"];

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== "/api/stats") return env.ASSETS.fetch(req);
    const origin = req.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      Vary: "Origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const stub = env.COUNTER.get(env.COUNTER.idFromName("global"));
    let data;
    if (req.method === "POST") {
      let b = {};
      try { b = await req.json(); } catch { /* */ }
      data = await stub.hit(b.visit === 1, b.user === 1);
    } else data = await stub.read();
    return new Response(JSON.stringify(data), { headers: cors });
  },
};
