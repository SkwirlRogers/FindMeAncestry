// Provisioning check: does this email hold an active FindMeAncestry
// subscription in Polar? Answers from the gateway's live records only.
// GET /api/subscription/status?email=customer@example.com
const POLAR_API = "https://api.polar.sh/v1";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const onRequestGet = async ({ request, env }) => {
  if (!env.POLAR_API_KEY) {
    return json({ configured: false, detail: "POLAR_API_KEY not bound" }, 503);
  }
  const email = new URL(request.url).searchParams.get("email");
  if (!email || !email.includes("@")) {
    return json({ error: "email_required" }, 400);
  }
  const headers = { Authorization: `Bearer ${env.POLAR_API_KEY}` };
  const custRes = await fetch(
    `${POLAR_API}/customers/?email=${encodeURIComponent(email)}&limit=10`,
    { headers }
  );
  const custData = await custRes.json().catch(() => ({}));
  if (!custRes.ok) {
    return json({ error: "gateway_rejected", status: custRes.status }, 502);
  }
  const customers = custData.items || [];
  if (customers.length === 0) {
    return json({ active: false, subscriptions: [] });
  }
  const subs = [];
  for (const customer of customers) {
    const subRes = await fetch(
      `${POLAR_API}/subscriptions/?customer_id=${customer.id}&limit=100`,
      { headers }
    );
    const subData = await subRes.json().catch(() => ({}));
    if (!subRes.ok) continue;
    for (const s of subData.items || []) {
      subs.push({
        id: s.id,
        status: s.status,
        product_id: s.product_id,
        current_period_end: s.current_period_end || null,
      });
    }
  }
  const active = subs.some((s) => s.status === "active" || s.status === "trialing");
  return json({ active, subscriptions: subs });
};
