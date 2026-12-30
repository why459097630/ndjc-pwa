import webpush from "npm:web-push@3.6.7";
import { loadStorePushNotificationIcon } from "./pushNotificationIcon.ts";
import { isAllowedAnnouncementPushToken } from "./announcementPushEndpoint.ts";

const WEB_PUSH_TOKEN_PREFIX = "webpush:";
const WEB_PUSH_VAPID_PUBLIC_KEY = Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY") || "";
const WEB_PUSH_VAPID_PRIVATE_KEY = Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY") || "";
const WEB_PUSH_VAPID_SUBJECT = Deno.env.get("WEB_PUSH_VAPID_SUBJECT") || "mailto:support@thinkitdoneapp.com";

type WebPushSubscriptionToken = {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
};

export type PushSendResult = {
  ok: boolean;
  status: number;
  text: string;
  provider: "web_push";
  platform: string;
};

function isWebPushToken(token: string): boolean {
  return String(token || "").trim().startsWith(WEB_PUSH_TOKEN_PREFIX);
}

function parseWebPushToken(token: string): WebPushSubscriptionToken {
  const raw = String(token || "").trim();

  if (!raw.startsWith(WEB_PUSH_TOKEN_PREFIX)) {
    throw new Error("Token is not a Web Push token.");
  }

  const jsonText = raw.slice(WEB_PUSH_TOKEN_PREFIX.length);

  let parsed: unknown;

  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("Invalid Web Push token JSON.");
  }

  const subscription = parsed as WebPushSubscriptionToken;
  const endpoint = String(subscription.endpoint || "").trim();
  const p256dh = String(subscription.keys?.p256dh || "").trim();
  const auth = String(subscription.keys?.auth || "").trim();

  if (!endpoint || !p256dh || !auth) {
    throw new Error("Web Push subscription is missing endpoint or keys.");
  }

  return {
    endpoint,
    expirationTime: subscription.expirationTime ?? null,
    keys: {
      p256dh,
      auth,
    },
  };
}

function buildWebPushPayload(title: string, body: string, data?: Record<string, string>): string {
  const safeData: Record<string, string> = {};

  for (const [key, value] of Object.entries(data ?? {})) {
    safeData[String(key)] = String(value);
  }

  safeData.title = String(title || safeData.title || "NDJC");
  safeData.body = String(body || safeData.body || "Open the app to view details.");

  return JSON.stringify({
    notification: {
      title: safeData.title,
      body: safeData.body,
      icon: safeData.notification_icon || safeData.icon || "/icons/icon-192.png",
      badge: safeData.badge || "/icons/icon-192.png",
    },
    data: safeData,
  });
}

async function sendToWebPush(
  token: string,
  title: string,
  body: string,
  platformInput?: string | null,
  data?: Record<string, string>,
  ttlSeconds = 60,
): Promise<PushSendResult> {
  const platform = String(platformInput || "web_push").trim() || "web_push";
  if (!WEB_PUSH_VAPID_PUBLIC_KEY || !WEB_PUSH_VAPID_PRIVATE_KEY) {
    return { ok: false, status: 401, text: "Web Push VAPID configuration is missing.", provider: "web_push", platform };
  }
  try {
    webpush.setVapidDetails(WEB_PUSH_VAPID_SUBJECT, WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY);
  } catch {
    return { ok: false, status: 401, text: "Web Push VAPID configuration is invalid.", provider: "web_push", platform };
  }
  let subscription: WebPushSubscriptionToken;
  try {
    subscription = parseWebPushToken(token);
  } catch {
    return { ok: false, status: 400, text: "Invalid Web Push subscription.", provider: "web_push", platform };
  }
  const payload = buildWebPushPayload(title, body, data);
  try {
    const result = await webpush.sendNotification(subscription, payload, {
      TTL: ttlSeconds,
      timeout: 15000,
      urgency: "high",
    });

    return {
      ok: true,
      status: Number(result.statusCode || 201),
      text: String(result.body || "web push sent"),
      provider: "web_push",
      platform,
    };
  } catch (error) {
    const errorRecord = error as {
      statusCode?: number;
      body?: string;
      message?: string;
    };

    const status = Number(errorRecord.statusCode || 0);
    const text = String(errorRecord.body || errorRecord.message || error);

    return {
      ok: false,
      status,
      text,
      provider: "web_push",
      platform,
    };
  }
}

export async function sendToPushDevice(
  token: string,
  title: string,
  body: string,
  platformInput?: string | null,
  data?: Record<string, string>,
  ttlSeconds = 60,
): Promise<PushSendResult> {
  const platform = String(platformInput || "web_push").trim() || "web_push";

  if (!isWebPushToken(token) || !isAllowedAnnouncementPushToken(token)) {
    return {
      ok: false,
      status: 400,
      text: "Unsupported push subscription.",
      provider: "web_push",
      platform,
    };
  }

  const storeId = String(data?.store_id || data?.storeId || "").trim();
  const icon = await loadStorePushNotificationIcon(
    storeId,
    Deno.env.get("SUPABASE_URL") || "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
  );
  const pushData = icon ? { ...data, notification_icon: icon, icon } : data;
  return await sendToWebPush(token, title, body, platform, pushData, ttlSeconds);
}

