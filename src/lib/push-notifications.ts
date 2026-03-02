import Expo from "expo-server-sdk";

// ============================================================
// Expo Push Notification Client
// Sends push notifications to mobile devices via Expo's service.
// Gracefully no-ops if the token is null or invalid.
// ============================================================

let _expo: Expo | null = null;

function getExpo(): Expo {
  if (!_expo) {
    _expo = new Expo({ accessToken: process.env.EXPO_ACCESS_TOKEN });
  }
  return _expo;
}

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  badge?: number;
}

// Send a push notification to a single device.
// Silently returns if token is null/invalid — never throws.
export async function sendPushNotification(
  expoPushToken: string | null | undefined,
  payload: PushPayload
): Promise<void> {
  if (!expoPushToken) return;
  if (!Expo.isExpoPushToken(expoPushToken)) {
    console.warn("[push] Invalid Expo push token:", expoPushToken);
    return;
  }

  try {
    const expo = getExpo();
    const [ticket] = await expo.sendPushNotificationsAsync([
      {
        to: expoPushToken,
        title: payload.title,
        body: payload.body,
        data: payload.data,
        badge: payload.badge,
        sound: "default",
      },
    ]);

    if (ticket.status === "error") {
      console.error("[push] Push notification error:", ticket.message, ticket.details);
      // If the token is unregistered, we should clean it up — but do it fire-and-forget
      if ("details" in ticket && ticket.details?.error === "DeviceNotRegistered") {
        console.warn("[push] Token unregistered, should clean up:", expoPushToken);
        // Caller can handle cleanup if desired; we don't do DB calls here
      }
    }
  } catch (error) {
    // Push notifications are best-effort — never fail the main request
    console.error("[push] Failed to send push notification:", error);
  }
}
