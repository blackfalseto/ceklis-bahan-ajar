// Cloudflare Worker: API data bersama untuk Ceklis Bahan Ajar
// KV binding: CEKLIS_KV (key "items" -> JSON array)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8'
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: CORS });
}

async function getItems(env) {
  const raw = await env.CEKLIS_KV.get('items');
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

async function saveItems(env, items) {
  await env.CEKLIS_KV.put('items', JSON.stringify(items.slice(0, 2000)));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method;

    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    // GET /items -> semua data
    if (method === 'GET' && url.pathname === '/items') {
      const items = await getItems(env);
      return json({ ok: true, items });
    }

    // PUT /items/:id -> upsert satu item
    if (method === 'PUT' && url.pathname.startsWith('/items/')) {
      const id = decodeURIComponent(url.pathname.slice('/items/'.length));
      if (!id) return json({ ok: false, error: 'id kosong' }, 400);
      let body;
      try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'JSON tidak valid' }, 400); }
      const item = body && body.item;
      if (!item || typeof item !== 'object') return json({ ok: false, error: 'item wajib' }, 400);
      item.id = id;
      const items = await getItems(env);
      const idx = items.findIndex(x => x.id === id);
      if (idx >= 0) items[idx] = { ...items[idx], ...item };
      else items.unshift(item);
      await saveItems(env, items);
      return json({ ok: true, items, item });
    }

    // DELETE /items/:id
    if (method === 'DELETE' && url.pathname.startsWith('/items/')) {
      const id = decodeURIComponent(url.pathname.slice('/items/'.length));
      const items = (await getItems(env)).filter(x => x.id !== id);
      await saveItems(env, items);
      return json({ ok: true, items });
    }

    if (url.pathname === '/') {
      return json({ ok: true, service: 'ceklis-bahan-ajar-api' });
    }
    return json({ ok: false, error: 'not found' }, 404);
  }
};
