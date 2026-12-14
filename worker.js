const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Telegram-Init-Data"
};

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", ...cors }
});

async function telegramUser(initData, botToken) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const authDate = Number(params.get("auth_date"));
  if (!authDate || Math.abs(Date.now() / 1000 - authDate) > 86400) return null;
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => k + "=" + v).join("\n");
  const enc = new TextEncoder();
  const secretKey = await crypto.subtle.importKey("raw", enc.encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", secretKey, enc.encode(botToken));
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(check));
  const hex = [...new Uint8Array(signature)].map(b => b.toString(16).padStart(2, "0")).join("");
  if (hex !== hash) return null;
  try { return JSON.parse(params.get("user") || "null"); } catch { return null; }
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "RE:WEAR API" });
    if (!url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    if (!env.DB || !env.BOT_TOKEN) return json({ error: "Server is not configured" }, 503);

    const user = await telegramUser(request.headers.get("X-Telegram-Init-Data"), env.BOT_TOKEN);
    if (!user?.id) return json({ error: "Open RE:WEAR inside Telegram" }, 401);
    const id = String(user.id);
    await env.DB.prepare(
      "INSERT INTO players (telegram_id, username, first_name) VALUES (?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username, first_name=excluded.first_name"
    ).bind(id, user.username || null, user.first_name || "Player").run();

    if (url.pathname === "/api/me" && request.method === "GET") {
      const player = await env.DB.prepare("SELECT telegram_id, username, first_name, cash, created_at FROM players WHERE telegram_id=?").bind(id).first();
      const inventory = await env.DB.prepare("SELECT item_id, acquired_at FROM inventory WHERE telegram_id=? ORDER BY acquired_at DESC").bind(id).all();
      return json({ player, inventory: inventory.results });
    }

    if (url.pathname === "/api/market" && request.method === "GET") {
      const rows = await env.DB.prepare(
        "SELECT l.id, l.item_id, c.brand, c.name, c.price AS retail_price, l.asking_price, l.condition, p.username, p.first_name FROM listings l JOIN catalog c ON c.item_id=l.item_id JOIN players p ON p.telegram_id=l.seller_id WHERE l.status='active' AND l.seller_id<>? ORDER BY l.created_at DESC LIMIT 60"
      ).bind(id).all();
      return json({ listings: rows.results });
    }

    if (url.pathname === "/api/store/buy" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const itemId = Number(body.itemId);
      const item = await env.DB.prepare("SELECT item_id, price FROM catalog WHERE item_id=?").bind(itemId).first();
      if (!item) return json({ error: "Unknown item" }, 400);
      const result = await env.DB.prepare("UPDATE players SET cash=cash-? WHERE telegram_id=? AND cash>=?").bind(item.price, id, item.price).run();
      if (!result.meta.changes) return json({ error: "Not enough cash" }, 409);
      await env.DB.prepare("INSERT INTO inventory (telegram_id, item_id) VALUES (?, ?)").bind(id, itemId).run();
      const player = await env.DB.prepare("SELECT cash FROM players WHERE telegram_id=?").bind(id).first();
      return json({ ok: true, cash: player.cash, itemId });
    }

    if (url.pathname === "/api/market/list" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const itemId = Number(body.itemId), askingPrice = Math.floor(Number(body.price));
      if (!Number.isInteger(itemId) || !Number.isInteger(askingPrice) || askingPrice < 1 || askingPrice > 10000000)
        return json({ error: "Invalid item or price" }, 400);
      const owned = await env.DB.prepare("SELECT 1 FROM inventory WHERE telegram_id=? AND item_id=?").bind(id, itemId).first();
      if (!owned) return json({ error: "Item is not in your inventory" }, 403);
      const exists = await env.DB.prepare("SELECT 1 FROM listings WHERE seller_id=? AND item_id=? AND status='active'").bind(id, itemId).first();
      if (exists) return json({ error: "This item is already listed" }, 409);
      const item = await env.DB.prepare("SELECT condition FROM catalog WHERE item_id=?").bind(itemId).first();
      const result = await env.DB.prepare("INSERT INTO listings (seller_id, item_id, asking_price, condition) VALUES (?, ?, ?, ?)").bind(id, itemId, askingPrice, item?.condition || 100).run();
      return json({ ok: true, listingId: result.meta.last_row_id }, 201);
    }

    if (url.pathname.startsWith("/api/market/") && request.method === "DELETE") {
      const listingId = Number(url.pathname.split("/").pop());
      const result = await env.DB.prepare("UPDATE listings SET status='cancelled' WHERE id=? AND seller_id=? AND status='active'").bind(listingId, id).run();
      if (!result.meta.changes) return json({ error: "Listing not found" }, 404);
      return json({ ok: true });
    }

    return json({ error: "Not found" }, 404);
  }
};