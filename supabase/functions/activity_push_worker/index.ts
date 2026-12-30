import { createClient } from "npm:@supabase/supabase-js@2";
import { drainPushQueue } from "../_shared/drainPushQueue.ts";
import { pushDeliveryOutcome } from "../_shared/pushDeliveryPolicy.ts";
import { sendToPushDevice } from "../_shared/webPush.ts";
import { isAllowedAnnouncementPushToken } from "../_shared/announcementPushEndpoint.ts";

type Lease = { delivery_id: string; lease_id: string };
type Delivery = { token: string; store_id: string; device_id: string; audience: string; payload: Record<string, string> };
const isLease = (v: unknown): v is Lease => !!v && typeof v === "object" &&
  "delivery_id" in v && typeof v.delivery_id === "string" && "lease_id" in v && typeof v.lease_id === "string";
const isDelivery = (v: unknown): v is Delivery => !!v && typeof v === "object" &&
  "token" in v && typeof v.token === "string" && "store_id" in v && typeof v.store_id === "string" &&
  "device_id" in v && typeof v.device_id === "string" && "audience" in v && typeof v.audience === "string" &&
  "payload" in v && !!v.payload && typeof v.payload === "object";

function activityPushCopy(payload: Record<string, string>): [string, string] {
  if (payload.type === "chat_message") return ["New message", "Open the app to view details"];
  if (payload.event_type === "appointment_rescheduled" && payload.preferred_date && payload.preferred_time) {
    const zone = payload.booking_time_zone || "UTC";
    const deadline = payload.refund_deadline_local ? ` Full refund until ${payload.refund_deadline_local} (${zone}).` : "";
    return ["Booking rescheduled", `New time: ${payload.preferred_date} ${payload.preferred_time} (${zone}).${deadline}`];
  }
  return ["Booking update", "Open the app to view details"];
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const secret = req.headers.get("x-ndjc-announcement-secret") || "";
  if (!/^[0-9a-f-]{72}$/.test(secret)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return Response.json({ error: "Not configured" }, { status: 503 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const result = await drainPushQueue<Lease>({
    batchSize: 8,
    claim: async () => {
      const { data, error } = await db.rpc("ndjc_claim_activity_push", { p_secret: secret });
      if (error) return { leases: [], error };
      if (!Array.isArray(data) || !data.every(isLease)) return { leases: [], error: { code: "invalid" } };
      return { leases: data };
    },
    process: async (lease: Lease) => {
      const { data: rows, error: readError } = await db.rpc("ndjc_get_activity_push", {
        p_id: lease.delivery_id, p_lease: lease.lease_id
      });
      if (readError) return "retry";
      const delivery: unknown = Array.isArray(rows) ? rows[0] : null;
      let outcome: "sent" | "retry" | "dead" | "cancelled" = "cancelled";
      let status = 0;
      if (isDelivery(delivery)) {
        if (!isAllowedAnnouncementPushToken(delivery.token)) outcome = "dead";
        else {
          try {
            const [title, body] = activityPushCopy(delivery.payload);
            const result = await sendToPushDevice(delivery.token, title, body, "web_push",
              { ...delivery.payload, notification_id: lease.delivery_id }, 86400);
            status = result.status;
            const decision = pushDeliveryOutcome(result);
            outcome = decision.outcome;
            if (decision.removeSubscription) await db.from("push_devices").delete().eq("id", delivery.device_id)
              .eq("store_id", delivery.store_id).eq("audience", delivery.audience).eq("token", delivery.token);
          } catch { outcome = "retry"; }
        }
      }
      const { error: finishError } = await db.rpc("ndjc_finish_activity_push", {
        p_id: lease.delivery_id, p_lease: lease.lease_id, p_result: outcome, p_status: status
      });
      return finishError ? "retry" : outcome;
    }
  });
  if (result.claimError) return Response.json({ error: "Claim failed" }, { status: result.claimError.code === "42501" ? 403 : 503 });
  return Response.json({ claimed: result.claimed, sent: result.sent, failed: result.failed });
});
