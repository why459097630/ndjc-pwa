

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const WEB_PUSH_TOKEN_PREFIX = "webpush:";
const WEB_PUSH_VAPID_PUBLIC_KEY = Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY") || "";
const WEB_PUSH_VAPID_PRIVATE_KEY = Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY") || "";
const WEB_PUSH_VAPID_SUBJECT = Deno.env.get("WEB_PUSH_VAPID_SUBJECT") || "mailto:support@thinkitdoneapp.com";

type PushAudience =
  | "chat_client"
  | "chat_merchant"
  | "announcement_subscriber"
  | "appointment_client"
  | "appointment_merchant";

type PushActor = "public" | "merchant";

type WebPushSubscriptionToken = {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
};

type PushSendResult = {
  ok: boolean;
  status: number;
  text: string;
  provider: "web_push";
  platform: string;
};

type PushRequest = {
  action?: string | null;
  type?: string | null;
  push_type?: string | null;
  audience?: string | null;
  target_audience?: string | null;
  store_id?: string | null;
  title?: string | null;
  body?: string | null;
  token?: string | null;
  platform?: string | null;
  app_version?: string | null;
  app_origin?: string | null;
  appOrigin?: string | null;
  app_environment?: string | null;
  appEnvironment?: string | null;
  target_app_origin?: string | null;
  targetAppOrigin?: string | null;
  target_environment?: string | null;
  targetEnvironment?: string | null;
  device_install_id?: string | null;
  conversation_id?: string | null;
  appointment_id?: string | null;
  open_as?: string | null;
  client_id?: string | null;
  target_client_id?: string | null;
  sender_client_id?: string | null;
  merchant_id?: string | null;
  actor?: string | null;
  sender_role?: string | null;
  data?: Record<string, string>;
};

type PushDeviceRow = {
  id: string;
  token: string;
  store_id: string;
  audience: PushAudience;
  platform: string | null;
  conversation_id: string | null;
  client_id: string | null;
  merchant_id: string | null;
  device_install_id: string | null;
  app_origin: string | null;
  app_environment: string | null;
};

type ChatConversationRow = {
  conversation_id: string;
  store_id: string;
  client_id: string | null;
};

type AppointmentRow = {
  id: string;
  store_id: string;
  client_id: string;
  customer_name: string | null;
  service_title: string | null;
  preferred_date: string | null;
  preferred_time: string | null;
  status: string | null;
  cancelled_by: string | null;
};

type StoreRow = {
  store_id: string;
  service_status: string | null;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-ndjc-store-id, x-ndjc-client-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonHeaders = {
  ...corsHeaders,
  "Content-Type": "application/json",
};

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

function cleanText(value: unknown): string {
  return String(value || "").trim();
}

function nullableText(value: unknown): string | null {
  const text = cleanText(value);
  return text ? text : null;
}

function normalizePushAudience(audienceInput?: string | null): PushAudience | "" {
  const audience = String(audienceInput || "").trim().toLowerCase();

  if (audience === "merchant") return "chat_merchant";
  if (audience === "customer") return "announcement_subscriber";
  if (audience === "client") return "chat_client";
  if (audience === "appointment") return "appointment_client";
  if (audience === "booking") return "appointment_client";
  if (audience === "booking_client") return "appointment_client";
  if (audience === "appointment_customer") return "appointment_client";
  if (audience === "booking_merchant") return "appointment_merchant";

  if (audience === "chat_client") return "chat_client";
  if (audience === "chat_merchant") return "chat_merchant";
  if (audience === "announcement_subscriber") return "announcement_subscriber";
  if (audience === "appointment_client") return "appointment_client";
  if (audience === "appointment_merchant") return "appointment_merchant";

  return "";
}

function normalizePushActor(payload: PushRequest): PushActor {
  const actor = String(payload.actor || "").trim().toLowerCase();
  const senderRole = String(payload.sender_role || "").trim().toLowerCase();

  if (actor === "merchant") return "merchant";
  if (senderRole === "merchant") return "merchant";

  return "public";
}

function normalizePushType(payload: PushRequest): string {
  const raw = String(payload.push_type || payload.type || "").trim().toLowerCase();

  if (raw === "chat") return "chat_message";
  if (raw === "chat_message") return "chat_message";
  if (raw === "announcement") return "announcement";
  if (raw === "appointment") return "appointment";
  if (raw === "appointment_status") return "appointment_status";
  if (raw === "appointment_created") return "appointment_created";
  if (raw === "appointment_cancelled") return "appointment_cancelled";

  return raw || "generic";
}

function normalizeConversationScope(conversationIdInput?: string | null): string {
  const conversationId = String(conversationIdInput || "").trim();
  return conversationId || "__none__";
}

function responseJson(body: Record<string, unknown>, status = 200): Response {
  return Response.json(body, {
    status,
    headers: jsonHeaders,
  });
}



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
      icon: safeData.icon || "/icons/icon-192.png",
      badge: safeData.badge || "/icons/icon-192.png",
    },
    data: safeData,
  });
}

async function assertStoreUsable(storeId: string): Promise<void> {
  const { data, error } = await supabase
    .from("stores")
    .select("store_id, service_status")
    .eq("store_id", storeId)
    .maybeSingle<StoreRow>();

  if (error) {
    throw new Error(`Failed to read store: ${error.message}`);
  }

  if (!data) {
    throw new Error("Store not found");
  }

  if (data.service_status === "deleted") {
    throw new Error("Store is deleted");
  }
}

async function getAuthUserIdFromRequest(req: Request): Promise<string | null> {
  const authorization = req.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();

  if (!token || token === SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user?.id) {
    return null;
  }

  return data.user.id;
}

async function assertMerchantCanManageStore(req: Request, storeId: string): Promise<string> {
  const authUserId = await getAuthUserIdFromRequest(req);

  if (!authUserId) {
    throw new Error("Merchant authorization is required");
  }

  const { data, error } = await supabase
    .from("store_memberships")
    .select("auth_user_id, store_id, is_active")
    .eq("store_id", storeId)
    .eq("auth_user_id", authUserId)
    .eq("is_active", true)
    .limit(1);

  if (error) {
    throw new Error(`Failed to verify merchant membership: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error("Merchant does not manage this store");
  }

  return authUserId;
}

async function readConversation(storeId: string, conversationId: string): Promise<ChatConversationRow> {
  const { data, error } = await supabase
    .from("chat_conversations")
    .select("conversation_id, store_id, client_id")
    .eq("store_id", storeId)
    .eq("conversation_id", conversationId)
    .maybeSingle<ChatConversationRow>();

  if (error) {
    throw new Error(`Failed to read conversation: ${error.message}`);
  }

  if (!data) {
    throw new Error("Conversation not found in this store");
  }

  return data;
}

async function resolveMerchantChatPushTitle(storeId: string, conversationId: string, fallbackTitle: string): Promise<string> {
  const cleanFallbackTitle = String(fallbackTitle || "").trim() || "Customer";

  if (!storeId || !conversationId) {
    return cleanFallbackTitle;
  }

  const { data: metaRow, error: metaError } = await supabase
    .from("chat_thread_meta")
    .select("merchant_alias")
    .eq("store_id", storeId)
    .eq("conversation_id", conversationId)
    .maybeSingle<{ merchant_alias: string | null }>();

  if (metaError) {
    console.log("NDJC_RESOLVE_MERCHANT_CHAT_PUSH_ALIAS_ERROR", JSON.stringify({
      store_id: storeId,
      conversation_id: conversationId,
      error: String(metaError.message || metaError),
    }));
  }

  const merchantAlias = String(metaRow?.merchant_alias || "").trim();

  if (merchantAlias) {
    return merchantAlias;
  }

  const { data: conversationRow, error: conversationError } = await supabase
    .from("chat_conversations")
    .select("customer_seq, customer_name, client_id")
    .eq("store_id", storeId)
    .eq("conversation_id", conversationId)
    .maybeSingle<{
      customer_seq: number | null;
      customer_name: string | null;
      client_id: string | null;
    }>();

  if (conversationError) {
    console.log("NDJC_RESOLVE_MERCHANT_CHAT_PUSH_CONVERSATION_ERROR", JSON.stringify({
      store_id: storeId,
      conversation_id: conversationId,
      error: String(conversationError.message || conversationError),
    }));
    return cleanFallbackTitle;
  }

  const customerName = String(conversationRow?.customer_name || "").trim();

  if (customerName) {
    return customerName;
  }

  const customerSeq = Number(conversationRow?.customer_seq || 0);

  if (Number.isFinite(customerSeq) && customerSeq > 0) {
    return `Customer #${customerSeq}`;
  }

  return cleanFallbackTitle;
}

async function resolveFinalPushTitle(payload: PushRequest, resolved: {
  storeId: string;
  pushType: string;
  actor: PushActor;
  data: Record<string, string>;
}): Promise<string> {
  const fallbackTitle = String(payload.title || "NDJC").trim() || "NDJC";
  const targetAudience = String(
    resolved.data.target_audience ||
    resolved.data.audience ||
    payload.target_audience ||
    payload.audience ||
    ""
  ).trim();

  if (
    resolved.pushType === "chat_message" &&
    resolved.actor === "public" &&
    targetAudience === "chat_merchant"
  ) {
    const conversationId = String(
      resolved.data.conversation_id ||
      resolved.data.conversationId ||
      payload.conversation_id ||
      ""
    ).trim();

    return await resolveMerchantChatPushTitle(resolved.storeId, conversationId, fallbackTitle);
  }

  return fallbackTitle;
}

async function readAppointment(storeId: string, appointmentId: string): Promise<AppointmentRow> {
  const { data, error } = await supabase
    .from("appointment_requests")
    .select("id, store_id, client_id, customer_name, service_title, preferred_date, preferred_time, status, cancelled_by")
    .eq("store_id", storeId)
    .eq("id", appointmentId)
    .maybeSingle<AppointmentRow>();

  if (error) {
    throw new Error(`Failed to read appointment: ${error.message}`);
  }

  if (!data) {
    throw new Error("Appointment not found in this store");
  }

  return data;
}

async function selectDevices(input: {
  storeId: string;
  audiences: PushAudience[];
  conversationId?: string | null;
  clientId?: string | null;
  merchantId?: string | null;
  appOrigin?: string | null;
  appEnvironment?: string | null;
}): Promise<PushDeviceRow[]> {
  const appOrigin = String(input.appOrigin || "").trim();
  const appEnvironment = String(input.appEnvironment || "").trim();

  let query = supabase
    .from("push_devices")
    .select("id, token, store_id, audience, platform, conversation_id, client_id, merchant_id, device_install_id, app_origin, app_environment")
    .eq("store_id", input.storeId)
    .in("audience", input.audiences)
    .not("token", "is", null);

  if (input.conversationId) {
    query = query.eq("conversation_id", input.conversationId);
  }

  if (input.clientId) {
    query = query.eq("client_id", input.clientId);
  }

  if (input.merchantId) {
    query = query.eq("merchant_id", input.merchantId);
  }

  if (appOrigin) {
    query = query.eq("app_origin", appOrigin);
  }

  if (appEnvironment) {
    query = query.eq("app_environment", appEnvironment);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to query push_devices: ${error.message}`);
  }

  const seenTokens = new Set<string>();
  const devices: PushDeviceRow[] = [];

  for (const device of data || []) {
    const token = String(device.token || "").trim();

    if (!token) {
      continue;
    }

    if (seenTokens.has(token)) {
      continue;
    }

    seenTokens.add(token);
    devices.push({
      id: String(device.id),
      token,
      store_id: String(device.store_id || ""),
      audience: device.audience as PushAudience,
      platform: device.platform || null,
      conversation_id: device.conversation_id || null,
      client_id: device.client_id || null,
      merchant_id: device.merchant_id || null,
      device_install_id: device.device_install_id || null,
      app_origin: device.app_origin || null,
      app_environment: device.app_environment || null,
    });
  }

  return devices;
}

async function cleanupSameDeviceOldPushTokens(input: {
  storeId: string;
  audience: PushAudience;
  conversationId: string;
  deviceInstallId: string;
  currentToken: string;
}): Promise<number> {
  const storeId = String(input.storeId || "").trim();
  const audience = normalizePushAudience(input.audience);
  const conversationId = String(input.conversationId || "").trim();
  const deviceInstallId = String(input.deviceInstallId || "").trim();
  const currentToken = String(input.currentToken || "").trim();

  if (!storeId || !audience || !deviceInstallId || !currentToken) {
    console.log("NDJC_CLEANUP_SAME_DEVICE_OLD_PUSH_TOKENS_SKIPPED", JSON.stringify({
      store_id: storeId || null,
      audience: audience || null,
      conversation_id: conversationId || null,
      device_install_id: deviceInstallId || null,
      current_token_prefix: currentToken ? currentToken.slice(0, 20) : null,
      reason: "missing_required_fields",
    }));
    return 0;
  }

  let query = supabase
    .from("push_devices")
    .delete({ count: "exact" })
    .eq("store_id", storeId)
    .eq("audience", audience)
    .eq("device_install_id", deviceInstallId)
    .neq("token", currentToken);

  if (conversationId) {
    query = query.eq("conversation_id", conversationId);
  } else {
    query = query.is("conversation_id", null);
  }

  const { count, error } = await query;

  console.log("NDJC_CLEANUP_SAME_DEVICE_OLD_PUSH_TOKENS_RESULT", JSON.stringify({
    store_id: storeId,
    audience,
    conversation_id: conversationId || null,
    device_install_id: deviceInstallId,
    current_token_prefix: currentToken.slice(0, 20),
    deleted_count: count ?? 0,
    ok: !error,
    error: error ? String(error.message || error) : null,
  }));

  if (error) {
    return 0;
  }

  return count ?? 0;
}

async function registerPushDevice(req: Request, payload: PushRequest): Promise<Response> {
  const storeId = String(payload.store_id || req.headers.get("x-ndjc-store-id") || "").trim();
  const audience = normalizePushAudience(payload.audience);
  const token = String(payload.token || "").trim();
  const clientId = String(payload.client_id || payload.target_client_id || req.headers.get("x-ndjc-client-id") || "").trim();
  const conversationId = String(payload.conversation_id || "").trim();
  const platform = String(payload.platform || "web").trim() || "web";
  const appVersion = String(payload.app_version || "").trim();
  const appOrigin = String(payload.app_origin || payload.appOrigin || "").trim();
  const appEnvironment = String(payload.app_environment || payload.appEnvironment || "").trim();
  const deviceInstallId = String(payload.device_install_id || "").trim();
  const nowIso = new Date().toISOString();

  if (!storeId || !audience || !token || !deviceInstallId) {
    return responseJson(
      {
        ok: false,
        error: "Missing required fields: store_id, audience, token, device_install_id",
      },
      400,
    );
  }

  await assertStoreUsable(storeId);

  let merchantId: string | null = nullableText(payload.merchant_id);

  if (audience === "chat_merchant" || audience === "appointment_merchant") {
    merchantId = await assertMerchantCanManageStore(req, storeId);
  }

  if (audience === "chat_client") {
    if (!clientId || !conversationId) {
      return responseJson(
        {
          ok: false,
          error: "Missing required fields for chat_client: client_id, conversation_id",
        },
        400,
      );
    }

    const conversation = await readConversation(storeId, conversationId);

    if (String(conversation.client_id || "").trim() !== clientId) {
      return responseJson(
        {
          ok: false,
          error: "conversation client mismatch",
        },
        403,
      );
    }
  }

  if (audience === "appointment_client" && !clientId) {
    return responseJson(
      {
        ok: false,
        error: "Missing required field for appointment_client: client_id",
      },
      400,
    );
  }

  const row = {
    store_id: storeId,
    audience,
    token,
    conversation_id: conversationId || null,
    client_id: clientId || null,
    merchant_id: merchantId,
    platform,
    app_version: appVersion || null,
    app_origin: appOrigin || null,
    app_environment: appEnvironment || null,
    device_install_id: deviceInstallId,
    updated_at: nowIso,
    last_seen_at: nowIso,
  };

  const { data, error } = await supabase
    .from("push_devices")
    .upsert(row, {
      onConflict: "store_id,device_install_id,audience,conversation_scope",
      ignoreDuplicates: false,
    })
    .select("id, store_id, audience, client_id, merchant_id, conversation_id, platform, app_origin, app_environment, updated_at, last_seen_at")
    .maybeSingle();

  console.log("NDJC_REGISTER_PUSH_DEVICE_RESULT", JSON.stringify({
    store_id: storeId,
    audience,
    client_id: clientId || null,
    merchant_id: merchantId || null,
    conversation_id: conversationId || null,
    platform,
    app_origin: appOrigin || null,
    app_environment: appEnvironment || null,
    device_install_id: deviceInstallId || null,
    token_prefix: token.slice(0, 20),
    ok: !error,
    error: error ? String(error.message || error) : null,
    data,
  }));

  if (error) {
    return responseJson(
      {
        ok: false,
        error: "Failed to register push device",
        detail: error,
      },
      500,
    );
  }

  const cleanedOldTokens = await cleanupSameDeviceOldPushTokens({
    storeId,
    audience,
    conversationId,
    deviceInstallId,
    currentToken: token,
  });

  return responseJson({
    ok: true,
    device: data,
    cleaned_old_tokens: cleanedOldTokens,
  });
}

async function unregisterPushDevice(req: Request, payload: PushRequest): Promise<Response> {
  const storeId = String(payload.store_id || req.headers.get("x-ndjc-store-id") || "").trim();
  const audience = normalizePushAudience(payload.audience);
  const deviceInstallId = String(payload.device_install_id || "").trim();
  const token = String(payload.token || "").trim();
  const clientId = String(payload.client_id || payload.target_client_id || req.headers.get("x-ndjc-client-id") || "").trim();
  const conversationId = String(payload.conversation_id || "").trim();
  const merchantId = String(payload.merchant_id || "").trim();

  if (!storeId || !audience) {
    return responseJson(
      {
        ok: false,
        error: "Missing required fields: store_id, audience",
      },
      400,
    );
  }

  if (!deviceInstallId && !token) {
    return responseJson(
      {
        ok: false,
        error: "Missing required field: device_install_id or token",
      },
      400,
    );
  }

  if (audience === "chat_merchant" || audience === "appointment_merchant") {
    await assertMerchantCanManageStore(req, storeId);
  }

  let query = supabase
    .from("push_devices")
    .delete({ count: "exact" })
    .eq("store_id", storeId)
    .eq("audience", audience);

  if (deviceInstallId) {
    query = query.eq("device_install_id", deviceInstallId);
  } else {
    query = query.eq("token", token);
  }

  if (conversationId) {
    query = query.eq("conversation_id", conversationId);
  }

  if (clientId) {
    query = query.eq("client_id", clientId);
  }

  if (merchantId) {
    query = query.eq("merchant_id", merchantId);
  }

  const { count, error } = await query;

  console.log("NDJC_UNREGISTER_PUSH_DEVICE_RESULT", JSON.stringify({
    store_id: storeId,
    audience,
    client_id: clientId || null,
    merchant_id: merchantId || null,
    conversation_id: conversationId || null,
    device_install_id: deviceInstallId || null,
    token_prefix: token ? token.slice(0, 20) : null,
    deleted_count: count ?? 0,
    ok: !error,
    error: error ? String(error.message || error) : null,
  }));

  if (error) {
    return responseJson(
      {
        ok: false,
        error: "Failed to unregister push device",
        detail: error,
      },
      500,
    );
  }

  return responseJson({
    ok: true,
    deleted: count ?? 0,
  });
}

async function sendToWebPush(
  token: string,
  title: string,
  body: string,
  platformInput?: string | null,
  data?: Record<string, string>,
): Promise<PushSendResult> {
  if (!WEB_PUSH_VAPID_PUBLIC_KEY || !WEB_PUSH_VAPID_PRIVATE_KEY) {
    throw new Error("Missing WEB_PUSH_VAPID_PUBLIC_KEY or WEB_PUSH_VAPID_PRIVATE_KEY.");
  }

  webpush.setVapidDetails(
    WEB_PUSH_VAPID_SUBJECT,
    WEB_PUSH_VAPID_PUBLIC_KEY,
    WEB_PUSH_VAPID_PRIVATE_KEY,
  );

  const subscription = parseWebPushToken(token);
  const payload = buildWebPushPayload(title, body, data);
  const platform = String(platformInput || "web_push").trim() || "web_push";

  try {
    const result = await webpush.sendNotification(subscription, payload, {
      TTL: 60,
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

async function sendToPushDevice(
  token: string,
  title: string,
  body: string,
  platformInput?: string | null,
  data?: Record<string, string>,
): Promise<PushSendResult> {
  const platform = String(platformInput || "web_push").trim() || "web_push";

  if (!isWebPushToken(token)) {
    return {
      ok: false,
      status: 400,
      text: "Legacy non-Web-Push token is no longer supported.",
      provider: "web_push",
      platform,
    };
  }

  return await sendToWebPush(token, title, body, platform, data);
}

function extractPermanentWebPushFailureReason(result: {
  ok: boolean;
  status: number;
  text: string;
}): string | null {
  if (result.ok) return null;

  if (result.status === 400 && String(result.text || "").includes("Legacy non-Web-Push token")) {
    return "LEGACY_NON_WEB_PUSH_TOKEN";
  }

  if (result.status === 404) {
    return "WEB_PUSH_ENDPOINT_NOT_FOUND";
  }

  if (result.status === 410) {
    return "WEB_PUSH_SUBSCRIPTION_GONE";
  }

  const lowerText = String(result.text || "").toLowerCase();

  if (
    lowerText.includes("subscription has unsubscribed") ||
    lowerText.includes("push subscription has expired") ||
    lowerText.includes("not registered")
  ) {
    return "WEB_PUSH_SUBSCRIPTION_INVALID";
  }

  return null;
}

function extractPermanentPushFailureReason(result: PushSendResult): string | null {
  return extractPermanentWebPushFailureReason(result);
}

async function deleteInvalidPushDevice(
  device: {
    id: string | number;
    token: string;
    store_id?: string | null;
    audience?: string | null;
    platform?: string | null;
    conversation_id?: string | null;
    client_id?: string | null;
    merchant_id?: string | null;
    device_install_id?: string | null;
  },
  reason: string,
): Promise<boolean> {
  const deviceId = String(device.id || "").trim();
  const token = String(device.token || "").trim();
  const storeId = String(device.store_id || "").trim();

  if (!deviceId && (!storeId || !token)) {
    console.log("NDJC_DELETE_INVALID_PUSH_DEVICE_SKIPPED", JSON.stringify({
      device_id: device.id || null,
      store_id: storeId || null,
      audience: device.audience || null,
      platform: device.platform || null,
      conversation_id: device.conversation_id || null,
      client_id: device.client_id || null,
      merchant_id: device.merchant_id || null,
      device_install_id: device.device_install_id || null,
      token_prefix: token ? token.slice(0, 12) : null,
      reason,
      skipped_reason: "missing_device_id_and_store_token",
    }));

    return false;
  }

  let deleteQuery = supabase
    .from("push_devices")
    .delete({ count: "exact" });

  if (deviceId) {
    deleteQuery = deleteQuery.eq("id", deviceId);
  } else {
    deleteQuery = deleteQuery
      .eq("store_id", storeId)
      .eq("token", token);
  }

  const { count, error } = await deleteQuery;

  console.log("NDJC_DELETE_INVALID_PUSH_DEVICE_RESULT", JSON.stringify({
    device_id: device.id || null,
    store_id: storeId || null,
    audience: device.audience || null,
    platform: device.platform || null,
    conversation_id: device.conversation_id || null,
    client_id: device.client_id || null,
    merchant_id: device.merchant_id || null,
    device_install_id: device.device_install_id || null,
    token_prefix: token ? token.slice(0, 12) : null,
    reason,
    deleted_count: count ?? 0,
    ok: !error,
    error: error ? String(error.message || error) : null,
  }));

  return !error;
}

async function cleanupPushDevices(payload: PushRequest): Promise<Response> {
  const rawStaleDays = Number(payload.data?.stale_days || 30);
  const staleDays = Number.isFinite(rawStaleDays) && rawStaleDays > 0
    ? Math.floor(rawStaleDays)
    : 30;

  const { data, error } = await supabase.rpc("cleanup_push_devices", {
    p_stale_days: staleDays,
  });

  console.log("NDJC_CLEANUP_PUSH_DEVICES_RESULT", JSON.stringify({
    stale_days: staleDays,
    ok: !error,
    result: data || null,
    error: error ? String(error.message || error) : null,
  }));

  if (error) {
    return responseJson(
      {
        ok: false,
        action: "cleanup_push_devices",
        stale_days: staleDays,
        error: "Failed to cleanup push devices",
        detail: error,
      },
      500,
    );
  }

  return responseJson({
    ok: true,
    action: "cleanup_push_devices",
    stale_days: staleDays,
    result: data,
  });
}
async function resolveTargetDevices(req: Request, payload: PushRequest): Promise<{
  storeId: string;
  pushType: string;
  actor: PushActor;
  devices: PushDeviceRow[];
  data: Record<string, string>;
}> {
  const storeId = String(payload.store_id || req.headers.get("x-ndjc-store-id") || "").trim();
  const pushType = normalizePushType(payload);
  const actor = normalizePushActor(payload);
  const requestedAudience = normalizePushAudience(payload.target_audience || payload.audience);
  const conversationId = String(payload.conversation_id || "").trim();
  const appointmentId = String(payload.appointment_id || "").trim();
  const targetClientId = String(payload.target_client_id || payload.client_id || "").trim();
  const senderClientId = String(payload.sender_client_id || "").trim();
  const openAs = String(payload.open_as || "").trim();
  const targetAppOrigin = String(
    payload.target_app_origin ||
    payload.targetAppOrigin ||
    payload.data?.target_app_origin ||
    payload.data?.targetAppOrigin ||
    ""
  ).trim();
  const targetEnvironment = String(
    payload.target_environment ||
    payload.targetEnvironment ||
    payload.data?.target_environment ||
    payload.data?.targetEnvironment ||
    ""
  ).trim();

  if (!storeId) {
    throw new Error("store_id is required");
  }

  await assertStoreUsable(storeId);

  if (actor === "merchant") {
    await assertMerchantCanManageStore(req, storeId);
  }

  if (pushType === "announcement") {
    if (actor !== "merchant") {
      throw new Error("Announcement push requires merchant actor");
    }

    const devices = await selectDevices({
      storeId,
      audiences: ["announcement_subscriber"],
      appOrigin: targetAppOrigin,
      appEnvironment: targetEnvironment,
    });

    return {
      storeId,
      pushType: "announcement",
      actor,
      devices,
      data: {
        store_id: storeId,
        storeId,
        type: "announcement",
        push_type: "announcement",
        audience: "announcement_subscriber",
        target_audience: "announcement_subscriber",
        open_as: openAs || "client",
        openAs: openAs || "client",
        url: String(payload.data?.url || ""),
      },
    };
  }

  if (pushType === "chat_message") {
    if (!conversationId) {
      throw new Error("conversation_id is required for chat push");
    }

    const conversation = await readConversation(storeId, conversationId);
    const conversationClientId = String(conversation.client_id || "").trim();

    if (actor === "public") {
      const requestClientId = String(req.headers.get("x-ndjc-client-id") || "").trim();
      const senderId = senderClientId || targetClientId || requestClientId;

      if (requestClientId && senderId && requestClientId !== senderId) {
        throw new Error("Chat sender client scope mismatch");
      }

      if (senderId && conversationClientId && senderId !== conversationClientId) {
        throw new Error("Chat sender does not belong to this conversation");
      }

      const devices = await selectDevices({
        storeId,
        audiences: ["chat_merchant"],
        appOrigin: targetAppOrigin,
        appEnvironment: targetEnvironment,
      });

      return {
        storeId,
        pushType: "chat_message",
        actor,
        devices,
        data: {
          store_id: storeId,
          storeId,
          type: "chat_message",
          push_type: "chat_message",
          audience: "chat_merchant",
          target_audience: "chat_merchant",
          conversation_id: conversationId,
          conversationId,
          open_as: "merchant",
          openAs: "merchant",
          sender_client_id: conversationClientId || senderId || "",
          senderClientId: conversationClientId || senderId || "",
          url: String(payload.data?.url || ""),
        },
      };
    }

    const devices = await selectDevices({
      storeId,
      audiences: ["chat_client"],
      conversationId,
      clientId: conversationClientId,
      appOrigin: targetAppOrigin,
      appEnvironment: targetEnvironment,
    });

    return {
      storeId,
      pushType: "chat_message",
      actor,
      devices,
      data: {
        store_id: storeId,
        storeId,
        type: "chat_message",
        push_type: "chat_message",
        audience: "chat_client",
        target_audience: "chat_client",
        conversation_id: conversationId,
        conversationId,
        open_as: "client",
        openAs: "client",
        target_client_id: conversationClientId,
        targetClientId: conversationClientId,
        url: String(payload.data?.url || ""),
      },
    };
  }

  if (
    pushType === "appointment" ||
    pushType === "appointment_created" ||
    pushType === "appointment_status" ||
    pushType === "appointment_cancelled"
  ) {
    if (!appointmentId) {
      throw new Error("appointment_id is required for appointment push");
    }

    const appointment = await readAppointment(storeId, appointmentId);
    const appointmentClientId = String(appointment.client_id || "").trim();

    const currentStatus = String(appointment.status || "").trim().toLowerCase();
    if (!appointmentClientId || (targetClientId && targetClientId !== appointmentClientId)) {
      throw new Error("Appointment client scope mismatch");
    }

    if (actor === "public") {
      const requestClientId = String(req.headers.get("x-ndjc-client-id") || "").trim();
      if (!requestClientId || requestClientId !== appointmentClientId ||
          (senderClientId && senderClientId !== appointmentClientId)) {
        throw new Error("Appointment sender does not own this appointment");
      }
      if (pushType === "appointment_status") {
        throw new Error("Public actor cannot send appointment status push");
      }
      const publicAppointmentPushType = pushType === "appointment_cancelled"
        ? "appointment_cancelled"
        : "appointment_created";
      if (publicAppointmentPushType === "appointment_created" && currentStatus !== "pending") {
        throw new Error("Appointment is no longer pending");
      }
      if (publicAppointmentPushType === "appointment_cancelled" &&
          (currentStatus !== "cancelled" || appointment.cancelled_by !== "customer")) {
        throw new Error("Appointment was not cancelled by the customer");
      }

      const devices = await selectDevices({
        storeId,
        audiences: ["appointment_merchant", "chat_merchant"],
        appOrigin: targetAppOrigin,
        appEnvironment: targetEnvironment,
      });

      return {
        storeId,
        pushType: publicAppointmentPushType,
        actor,
        devices,
        data: {
          store_id: storeId,
          storeId,
          type: publicAppointmentPushType,
          push_type: publicAppointmentPushType,
          audience: "appointment_merchant",
          target_audience: "appointment_merchant",
          appointment_id: appointmentId,
          appointmentId,
          open_as: "merchant",
          openAs: "merchant",
          target_client_id: appointmentClientId,
          targetClientId: appointmentClientId,
          url: String(payload.data?.url || ""),
        },
      };
    }

    if (pushType !== "appointment_status" && pushType !== "appointment") {
      throw new Error("Merchant appointment push must be a status update");
    }
    const requestedStatus = String(payload.data?.appointment_status || payload.data?.status || "")
      .trim().toLowerCase().replace(/[ -]/g, "_");
    if (!["pending", "confirmed", "cancelled", "completed", "no_show"].includes(currentStatus) ||
        (requestedStatus && requestedStatus !== currentStatus)) {
      throw new Error("Appointment status has changed");
    }

    const devices = await selectDevices({
      storeId,
      audiences: ["appointment_client", "chat_client"],
      clientId: appointmentClientId,
      appOrigin: targetAppOrigin,
      appEnvironment: targetEnvironment,
    });

    return {
      storeId,
      pushType: "appointment_status",
      actor,
      devices,
      data: {
        store_id: storeId,
        storeId,
        type: "appointment_status",
        push_type: "appointment_status",
        audience: "appointment_client",
        target_audience: "appointment_client",
        appointment_status: currentStatus,
        status: currentStatus,
        appointment_id: appointmentId,
        appointmentId,
        open_as: "client",
        openAs: "client",
        target_client_id: appointmentClientId,
        targetClientId: appointmentClientId,
        url: String(payload.data?.url || ""),
      },
    };
  }

  if (requestedAudience) {
    if (requestedAudience === "announcement_subscriber" && actor !== "merchant") {
      throw new Error("Public actor cannot send announcement push");
    }

    if (requestedAudience === "chat_client") {
      if (!conversationId) {
        throw new Error("conversation_id is required for chat_client push");
      }

      const conversation = await readConversation(storeId, conversationId);
      const conversationClientId = String(conversation.client_id || "").trim();

      const devices = await selectDevices({
        storeId,
        audiences: ["chat_client"],
        conversationId,
        clientId: conversationClientId,
        appOrigin: targetAppOrigin,
        appEnvironment: targetEnvironment,
      });

      return {
        storeId,
        pushType,
        actor,
        devices,
        data: {
          store_id: storeId,
          storeId,
          type: pushType,
          push_type: pushType,
          audience: "chat_client",
          target_audience: "chat_client",
          conversation_id: conversationId,
          conversationId,
          open_as: openAs || "client",
          openAs: openAs || "client",
          target_client_id: conversationClientId,
          targetClientId: conversationClientId,
          url: String(payload.data?.url || ""),
        },
      };
    }

    if (requestedAudience === "appointment_client" || requestedAudience === "appointment_merchant") {
      throw new Error("Appointment push requires an appointment push type");
    }

    const devices = await selectDevices({
      storeId,
      audiences: [requestedAudience],
      appOrigin: targetAppOrigin,
      appEnvironment: targetEnvironment,
    });

    return {
      storeId,
      pushType,
      actor,
      devices,
      data: {
        store_id: storeId,
        storeId,
        type: pushType,
        push_type: pushType,
        audience: requestedAudience,
        target_audience: requestedAudience,
        conversation_id: conversationId,
        conversationId,
        appointment_id: appointmentId,
        appointmentId,
        open_as: openAs,
        openAs,
        target_client_id: targetClientId,
        targetClientId,
        url: String(payload.data?.url || ""),
      },
    };
  }

  throw new Error("Unable to resolve target push devices");
}

async function dispatchPush(req: Request, payload: PushRequest): Promise<Response> {
  if (!payload.title || !payload.body) {
    return responseJson(
      {
        ok: false,
        error: "Missing required fields: title, body",
      },
      400,
    );
  }

  const resolved = await resolveTargetDevices(req, payload);

  console.log("NDJC_SEND_PUSH_DEVICE_QUERY", JSON.stringify({
    type: resolved.pushType,
    actor: resolved.actor,
    store_id: resolved.storeId,
    requested_audience: payload.audience || null,
    requested_target_audience: payload.target_audience || null,
    resolved_device_count: resolved.devices.length,
    conversation_id: payload.conversation_id || null,
    appointment_id: payload.appointment_id || null,
    client_id: payload.client_id || null,
    target_client_id: payload.target_client_id || null,
    target_app_origin: payload.target_app_origin || payload.targetAppOrigin || payload.data?.target_app_origin || payload.data?.targetAppOrigin || null,
    target_environment: payload.target_environment || payload.targetEnvironment || payload.data?.target_environment || payload.data?.targetEnvironment || null,
  }));

  if (resolved.devices.length === 0) {
    console.log("NDJC_SEND_PUSH_RESULT", JSON.stringify({
      type: resolved.pushType,
      actor: resolved.actor,
      sent: 0,
      failed: 0,
      cleaned: 0,
      total: 0,
      reason: "No matching devices",
    }));

    return responseJson({
      ok: true,
      sent: 0,
      failed: 0,
      cleaned: 0,
      total: 0,
      reason: "No matching devices",
    });
  }

  const finalTitle = await resolveFinalPushTitle(payload, resolved);
  const finalBody = String(payload.body || "Open the app to view details.");

  const results = [];

  for (const device of resolved.devices) {
    const pushData: Record<string, string> = {
      ...(payload.data ?? {}),
      ...resolved.data,
    };

    pushData.title = finalTitle;
    pushData.body = finalBody;

    const result = await sendToPushDevice(
      device.token,
      finalTitle,
      finalBody,
      device.platform,
      pushData,
    );

    const invalidTokenReason = extractPermanentPushFailureReason(result);
    let invalidTokenDeleted = false;

    if (invalidTokenReason) {
      invalidTokenDeleted = await deleteInvalidPushDevice(device, invalidTokenReason);
    }

    console.log("NDJC_SEND_PUSH_DEVICE_RESULT", JSON.stringify({
      type: resolved.pushType,
      actor: resolved.actor,
      requested_audience: payload.audience || null,
      resolved_audience: device.audience,
      device_id: device.id,
      provider: result.provider,
      platform: result.platform,
      app_origin: device.app_origin || null,
      app_environment: device.app_environment || null,
      token_prefix: device.token.slice(0, 20),
      ok: result.ok,
      status: result.status,
      response: result.text,
      invalid_token_reason: invalidTokenReason,
      invalid_token_deleted: invalidTokenDeleted,
    }));

    results.push({
      device_id: device.id,
      provider: result.provider,
      platform: result.platform,
      app_origin: device.app_origin || null,
      app_environment: device.app_environment || null,
      token_prefix: device.token.slice(0, 20),
      ok: result.ok,
      status: result.status,
      response: result.text,
      invalid_token_reason: invalidTokenReason,
      invalid_token_deleted: invalidTokenDeleted,
    });
  }

  const sent = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  const cleaned = results.filter((r) => r.invalid_token_deleted).length;

  console.log("NDJC_SEND_PUSH_RESULT", JSON.stringify({
    type: resolved.pushType,
    actor: resolved.actor,
    sent,
    failed,
    cleaned,
    deleted_invalid: cleaned,
    total: results.length,
  }));

  return responseJson({
    ok: true,
    type: resolved.pushType,
    actor: resolved.actor,
    sent,
    failed,
    cleaned,
    deleted_invalid: cleaned,
    total: results.length,
    results,
  });
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") {
      return new Response("ok", {
        status: 200,
        headers: corsHeaders,
      });
    }

    if (req.method !== "POST") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: corsHeaders,
      });
    }

    const payload = (await req.json()) as PushRequest;

    console.log("NDJC_SEND_PUSH_PAYLOAD", JSON.stringify(payload));

    const action = String(payload.action || "").trim().toLowerCase();

    if (action === "register_push_device") {
      return await registerPushDevice(req, payload);
    }

    if (action === "unregister_push_device") {
      return await unregisterPushDevice(req, payload);
    }

    if (action === "cleanup_push_devices") {
      return await cleanupPushDevices(payload);
    }

    return await dispatchPush(req, payload);
  } catch (err) {
    console.log("NDJC_SEND_PUSH_ERROR", JSON.stringify({
      error: err instanceof Error ? err.message : String(err),
    }));

    return responseJson(
      {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      },
      500,
    );
  }
});


