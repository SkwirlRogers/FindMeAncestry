// Retired Dec 11, 2026: this handler previously SIMULATED payment success.
// It now answers honestly. Real checkout lives at /api/checkout (Polar).
export const onRequestPost = async () => {
  return new Response(
    JSON.stringify({
      success: false,
      error: "googlepay_checkout_retired",
      detail: "Google Pay test checkout retired. Use /api/checkout.",
    }),
    { status: 410, headers: { "Content-Type": "application/json" } }
  );
};
