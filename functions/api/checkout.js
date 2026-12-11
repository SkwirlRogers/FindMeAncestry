// Real checkout via Polar (merchant of record). No simulated success:
// every response reflects the gateway's actual answer.
// GET  /api/checkout            -> gateway configured? + product catalogue (names/prices/ids)
// POST /api/checkout {product_id} -> creates a Polar checkout session, returns its URL
const POLAR_API = "https://api.polar.sh/v1";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const onRequestGet = async ({ env }) => {
  if (!env.POLAR_API_KEY) {
    return json({ configured: false, gateway: "polar", detail: "POLAR_API_KEY not bound" }, 503);
  }
  const res = await fetch(`${POLAR_API}/products/?limit=100&is_archived=false`, {
    headers: { Authorization: `Bearer ${env.POLAR_API_KEY}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return json({ configured: true, gateway: "polar", error: "gateway_rejected", status: res.status, detail: data.detail || data.error || "unknown" }, 502);
  }
  const products = (data.items || []).map((p) => ({
    id: p.id,
    name: p.name,
    recurring_interval: p.recurring_interval || null,
    prices: (p.prices || []).map((pr) => ({
      id: pr.id,
      amount_type: pr.amount_type,
      price_amount: pr.price_amount ?? null,
      price_currency: pr.price_currency ?? null,
      recurring_interval: pr.recurring_interval ?? null,
    })),
  }));
  return json({ configured: true, gateway: "polar", product_count: products.length, products });
};

export const onRequestPost = async ({ request, env }) => {
  if (!env.POLAR_API_KEY) {
    return json({ configured: false, gateway: "polar", detail: "POLAR_API_KEY not bound" }, 503);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const productId = body.product_id;
  if (!productId || typeof productId !== "string") {
    return json({ error: "product_id_required" }, 400);
  }
  const res = await fetch(`${POLAR_API}/checkouts/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.POLAR_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      product_id: productId,
      success_url: "https://www.findmeancestry.us.mw/?checkout=success",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) {
    return json({ error: "gateway_rejected", status: res.status, detail: data.detail || data.error || "no checkout url returned" }, 502);
  }
  return json({ checkout_url: data.url, checkout_id: data.id, status: data.status });
};
