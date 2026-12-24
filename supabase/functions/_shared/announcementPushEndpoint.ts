// Web Push endpoints must belong to a supported browser push service.
export function isAllowedAnnouncementPushToken(token: string): boolean {
  if (!token.startsWith("webpush:") || token.length > 8192) return false;
  try {
    const subscription = JSON.parse(token.slice(8));
    if (!subscription || typeof subscription.endpoint !== "string" ||
        typeof subscription.keys?.p256dh !== "string" || !subscription.keys.p256dh ||
        typeof subscription.keys?.auth !== "string" || !subscription.keys.auth) return false;
    const url = new URL(subscription.endpoint);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com" || host === "web.push.apple.com" ||
      host.endsWith(".push.services.mozilla.com") || host.endsWith(".notify.windows.com");
  } catch {
    return false;
  }
}
