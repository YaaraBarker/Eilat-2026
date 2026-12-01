// Moderation: requires the ADMIN_PASSWORD environment variable.
// GET lists pending and approved comments; POST {action, id[, reply]} approves, deletes or replies.
import { getStore } from "@netlify/blobs";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const authorized = (req) => {
  const pw = process.env.ADMIN_PASSWORD;
  const got = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  return Boolean(pw) && got === pw;
};

const all = async (store, prefix) => {
  const { blobs } = await store.list({ prefix });
  const items = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return items.filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
};

export default async (req) => {
  if (!authorized(req)) return json({ error: "unauthorized" }, 401);
  const store = getStore({ name: "comments", consistency: "strong" });

  if (req.method === "GET") {
    return json({ pending: await all(store, "pending/"), approved: await all(store, "approved/") });
  }

  if (req.method === "POST") {
    let body;
    try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
    const id = String(body.id || "").replace(/[^a-z0-9]/gi, "");
    if (!id) return json({ error: "bad_request" }, 400);

    if (body.action === "approve") {
      const c = await store.get(`pending/${id}`, { type: "json" });
      if (!c) return json({ error: "not_found" }, 404);
      await store.setJSON(`approved/${id}`, c);
      await store.delete(`pending/${id}`);
      return json({ ok: true });
    }
    if (body.action === "delete") {
      await store.delete(`pending/${id}`);
      await store.delete(`approved/${id}`);
      return json({ ok: true });
    }
    if (body.action === "reply") {
      const c = await store.get(`approved/${id}`, { type: "json" });
      if (!c) return json({ error: "not_found" }, 404);
      const reply = String(body.reply || "").trim().slice(0, 2000);
      if (reply) c.reply = reply; else delete c.reply;
      await store.setJSON(`approved/${id}`, c);
      return json({ ok: true });
    }
    return json({ error: "bad_action" }, 400);
  }

  return json({ error: "method_not_allowed" }, 405);
};

export const config = { path: "/api/moderate" };
