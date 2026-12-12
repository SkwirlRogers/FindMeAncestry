// Polar webhook receiver — subscription provisioning entry point.
// Verifies the Standard Webhooks signature with POLAR_WEBHOOK_SECRET.
// Until that secret is bound in the Pages environment this answers 503
// honestly; it never acknowledges an unverified event.
// Events handled: subscription.created / subscription.updated /
// subscription.canceled / order.paid. Access-granting writes land with
// the accounts build; verified events are acknowledged with their type.
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function verifySignature(secret, id, timestamp, payload, signatureHeader) {
  const keyBytes = secret.startsWith("whsec_")
    ? Uint8Array.from(atob(secret.slice(6)), (c) => c.charCodeAt(0))
    : new TextEncoder().encode(secret);
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signed = `${id}.${timestamp}.${payload}`;
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signed));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  const provided = (signatureHeader || "")
    .split(" ")
    .map((part) => part.split(",")[1])
    .filter(Boolean);
  return provided.includes(expected);
}

export const onRequestPost = async ({ request, env }) => {
  if (!env.POLAR_WEBHOOK_SECRET) {
    return json(
      { configured: false, detail: "POLAR_WEBHOOK_SECRET not bound; webhook not accepting events" },
      503
    );
  }
  const payload = await request.text();
  const id = request.headers.get("webhook-id");
  const timestamp = request.headers.get("webhook-timestamp");
  const signature = request.headers.get("webhook-signature");
  if (!id || !timestamp || !signature) {
    return json({ error: "missing_signature_headers" }, 400);
  }
  const valid = await verifySignature(env.POLAR_WEBHOOK_SECRET, id, timestamp, payload, signature);
  if (!valid) {
    return json({ error: "invalid_signature" }, 401);
  }
  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  return json({ received: true, type: event.type || "unknown" });
};
