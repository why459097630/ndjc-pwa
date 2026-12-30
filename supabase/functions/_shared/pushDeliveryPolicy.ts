// HTTP 404/410 invalidate the subscription. Other failures must never delete it.
export function pushDeliveryOutcome(result: { ok: boolean; status: number }): {
  outcome: "sent" | "retry" | "dead";
  removeSubscription: boolean;
} {
  if (result.ok) return { outcome: "sent", removeSubscription: false };
  const expired = result.status === 404 || result.status === 410;
  const invalidPayload = [400, 413, 422].includes(result.status);
  return { outcome: expired || invalidPayload ? "dead" : "retry", removeSubscription: expired };
}
