import { createClient } from "npm:@supabase/supabase-js@2";
import { drainPushQueue } from "../_shared/drainPushQueue.ts";
import { pushDeliveryOutcome } from "../_shared/pushDeliveryPolicy.ts";
import { sendToPushDevice } from "../_shared/webPush.ts";

type Lease = { delivery_id: string; lease_id: string };
type Delivery = {
  token: string;
  store_id: string;
  booking_id: string;
  starts_at: string;
  lead_minutes: number;
};

function isLease(value: unknown): value is Lease {
  return typeof value === "object" && value !== null &&
    "delivery_id" in value && typeof value.delivery_id === "string" &&
    "lease_id" in value && typeof value.lease_id === "string";
}

function isDelivery(value: unknown): value is Delivery {
  return typeof value === "object" && value !== null &&
    "token" in value && typeof value.token === "string" &&
    "store_id" in value && typeof value.store_id === "string" &&
    "booking_id" in value && typeof value.booking_id === "string" &&
    "starts_at" in value && typeof value.starts_at === "string" &&
    "lead_minutes" in value && (typeof value.lead_minutes === "number" && Number.isInteger(value.lead_minutes) &&
      value.lead_minutes >= 60 && value.lead_minutes <= 1440 && value.lead_minutes % 60 === 0);
}

function json(body: Record<string, unknown>, status: number): Response {
  return Response.json(body, { status });
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const secret = request.headers.get("x-ndjc-reminder-secret") || "";
  if (!/^[0-9a-f-]{72}$/.test(secret)) return json({ error: "Forbidden" }, 403);
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json({ error: "Worker not configured" }, 503);

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const result = await drainPushQueue<Lease>({
    batchSize: 10,
    claim: async () => {
      const { data, error } = await db.rpc("ndjc_claim_booking_reminders", { p_secret: secret });
      if (error) return { leases: [], error };
      if (!Array.isArray(data) || !data.every(isLease)) return { leases: [], error: { code: "invalid" } };
      return { leases: data };
    },
    process: async (lease: Lease) => {
      const { data: rows, error: readError } = await db.rpc("ndjc_get_booking_reminder", {
        p_id: lease.delivery_id,
        p_lease: lease.lease_id,
      });
      if (readError) {
        return "retry"; // The lease expires and can be reclaimed.
      }
      const response: unknown = rows;
      if (!Array.isArray(response) || (response.length > 0 && !isDelivery(response[0]))) {
        return "retry";
      }
      const delivery: Delivery | undefined = response[0];
      let outcome: "sent" | "retry" | "dead" = "dead";
      let status = 0;
      if (delivery) {
        try {
          const result = await sendToPushDevice(
            delivery.token,
            "Booking reminder",
            `Your confirmed booking is coming up in about ${delivery.lead_minutes / 60} ${delivery.lead_minutes === 60 ? "hour" : "hours"}.`,
            "web_push",
            {
              type: "appointment_reminder",
              push_type: "appointment_reminder",
              store_id: delivery.store_id,
              appointment_id: delivery.booking_id,
              appointment_status: "confirmed",
              open_as: "client",
              target_audience: "appointment_client",
              notification_id: lease.delivery_id,
              badge: "/icons/push/appointment-badge.svg",
            },
          );
          status = result.status;
          const decision = pushDeliveryOutcome(result);
          outcome = decision.outcome;
          if (decision.removeSubscription) {
            // Match the old token so a renewed subscription is never removed.
            await db.from("push_devices").delete().eq("store_id", delivery.store_id)
              .eq("audience", "appointment_client").eq("token", delivery.token);
          }
        } catch {
          outcome = "retry";
        }
      }
      const { error: finishError } = await db.rpc("ndjc_finish_booking_reminder_status", {
        p_id: lease.delivery_id,
        p_lease: lease.lease_id,
        p_result: outcome, p_status: status,
      });
      return finishError ? "retry" : outcome;
    }
  });
  if (result.claimError) return json({ error: result.claimError.code === "42501" ? "Forbidden" : "Claim failed" },
    result.claimError.code === "42501" ? 403 : 503);
  return json({ sent: result.sent, failed: result.failed }, 200);
});
