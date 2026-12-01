// Public comments: GET lists approved comments, POST submits one for approval.
import { getStore } from "@netlify/blobs";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const clean = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);

export default async (req) => {
  const store = getStore({ name: "comments", consistency: "strong" });

  if (req.method === "GET") {
    const { blobs } = await store.list({ prefix: "approved/" });
    const items = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
    const out = items
      .filter(Boolean)
      .map(({ id, name, text, date, reply }) => ({ id, name, text, date, reply }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return json(out);
  }

  if (req.method === "POST") {
    let body;
    try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
    if (body.website) return json({ ok: true }); // honeypot: pretend success for bots
    const name = clean(body.name, 60) || "אורח/ת";
    const text = clean(body.text, 2000);
    if (text.length < 2) return json({ error: "empty" }, 400);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    await store.setJSON(`pending/${id}`, { id, name, text, date: new Date().toISOString() });
    return json({ ok: true, pending: true });
  }

  return json({ error: "method_not_allowed" }, 405);
};

export const config = { path: "/api/comments" };
