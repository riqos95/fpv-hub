"use client";

import { VAPID_PUBLIC_KEY } from "@fpv/core";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { isIos, isStandalone } from "./install";

/**
 * Powiadomienia na telefon (Web Push) dla tego urządzenia.
 * Pytanie systemowe pokazujemy wyłącznie po kliknięciu „Włącz”, nigdy automatycznie.
 */
export type PushState = "unsupported" | "ios" | "denied" | "off" | "on";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** `ready` nigdy się nie kończy, gdy service worker nie jest zarejestrowany (np. tryb dev). */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!supported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function getPushState(): Promise<PushState> {
  // iPhone: PushManager istnieje dopiero w aplikacji dodanej do ekranu początkowego.
  if (isIos() && !isStandalone()) return "ios";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && (await currentSubscription()) ? "on" : "off";
}

function keyBytes(): Uint8Array<ArrayBuffer> {
  const bin = atob(VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Zapisuje subskrypcję tego urządzenia na zalogowanym koncie (przejmuje ją, jeśli należała do innego). */
async function save(sub: PushSubscription, locale: string): Promise<void> {
  const json = sub.toJSON();
  const supabase = await loadBrowserClient();
  if (!supabase || !json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error("push");
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_locale: locale,
  });
  if (error) throw error;
}

/** Wywoływać bezpośrednio po kliknięciu (Safari wymaga gestu użytkownika). */
export async function enablePush(locale: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await registration();
  if (!reg) throw new Error("no service worker");
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes() };
  let sub: PushSubscription;
  try {
    sub = await reg.pushManager.subscribe(options);
  } catch (e) {
    // Subskrypcja ze starym kluczem serwera: zakładamy ją od nowa.
    const old = await reg.pushManager.getSubscription();
    if (!old) throw e;
    await old.unsubscribe();
    sub = await reg.pushManager.subscribe(options);
  }
  try {
    await save(sub, locale);
  } catch (e) {
    // Bez zapisu w bazie nic by nie przyszło, więc nie udajemy, że działa.
    await sub.unsubscribe().catch(() => undefined);
    throw e;
  }
  return "on";
}

/** Wyłącza powiadomienia na tym urządzeniu (także przy wylogowaniu, zanim skończy się sesja). */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  const { endpoint } = sub;
  const supabase = await loadBrowserClient();
  await Promise.all([sub.unsubscribe(), supabase?.from("push_subscriptions").delete().eq("endpoint", endpoint)]);
}

/** Po zalogowaniu: subskrypcja urządzenia ma należeć do aktualnego konta. */
export async function syncPush(locale: string): Promise<void> {
  const sub = await currentSubscription();
  if (sub && Notification.permission === "granted") await save(sub, locale);
}
