import { createClient } from "npm:@supabase/supabase-js@2";
import { pushDeliveryOutcome } from "../_shared/pushDeliveryPolicy.ts";
import { sendToPushDevice } from "../_shared/webPush.ts";
import { isAllowedAnnouncementPushToken } from "../_shared/announcementPushEndpoint.ts";

type Lease = { delivery_id: string; lease_id: string };
type Delivery = { token: string; store_id: string; announcement_id: string; device_id: string };
const isLease = (v: unknown): v is Lease => !!v && typeof v === "object" &&
  "delivery_id" in v && typeof v.delivery_id === "string" &&
  "lease_id" in v && typeof v.lease_id === "string";
const isDelivery = (v: unknown): v is Delivery => !!v && typeof v === "object" &&
  "token" in v && typeof v.token === "string" && "store_id" in v && typeof v.store_id === "string" &&
  "announcement_id" in v && typeof v.announcement_id === "string" &&
  "device_id" in v && typeof v.device_id === "string";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const secret = req.headers.get("x-ndjc-announcement-secret") || "";
  if (!/^[0-9a-f-]{72}$/.test(secret)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return Response.json({ error: "Not configured" }, { status: 503 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const started = Date.now();
  let claimed = 0;
  let sent = 0;
  for (let batch = 0; batch < 4; batch++) {
    const { data: leases, error } = await db.rpc("ndjc_claim_announcement_push", { p_secret: secret });
    if (error || !Array.isArray(leases) || !leases.every(isLease)) {
      return Response.json({ error: "Claim failed" }, { status: error?.code === "42501" ? 403 : 503 });
    }
    const results = await Promise.all(leases.map(async (lease: Lease) => {
      const { data: rows, error: readError } = await db.rpc("ndjc_get_announcement_push", {
        p_id: lease.delivery_id, p_lease: lease.lease_id
      });
      if (readError) return "retry"; // Lease expires and can be reclaimed.
      const delivery: unknown = Array.isArray(rows) ? rows[0] : null;
      let outcome: "sent" | "retry" | "dead" | "cancelled" = "cancelled";
      let status = 0;
      if (isDelivery(delivery)) {
        if (!isAllowedAnnouncementPushToken(delivery.token)) {
          outcome = "dead";
        } else {
          try {
            const result = await sendToPushDevice(delivery.token, "New announcement",
              "Tap to view the latest update", "web_push", {
                type: "announcement", push_type: "announcement", store_id: delivery.store_id,
                announcement_id: delivery.announcement_id, open_as: "client",
                target_audience: "announcement_subscriber", notification_id: lease.delivery_id
              }, 86400);
            status = result.status;
            const decision = pushDeliveryOutcome(result);
            outcome = decision.outcome;
            if (decision.removeSubscription) {
              // A renewed token must survive a late response for the old token.
              await db.from("push_devices").delete().eq("id", delivery.device_id)
                .eq("store_id", delivery.store_id).eq("audience", "announcement_subscriber")
                .eq("token", delivery.token);
            }
          } catch {
            outcome = "retry";
          }
        }
      }
      const { error: finishError } = await db.rpc("ndjc_finish_announcement_push", {
        p_id: lease.delivery_id, p_lease: lease.lease_id, p_result: outcome, p_status: status
      });
      return finishError ? "retry" : outcome;
    }));
    claimed += results.length;
    sent += results.filter(x => x === "sent").length;
    if (results.length < 32) break;
    if (batch === 3 || Date.now() - started > 45000) {
      // A later cron also recovers work if this wake fails.
      await db.rpc("ndjc_wake_announcement_push", { p_secret: secret });
      break;
    }
  }
  return Response.json({ claimed, sent });
});
