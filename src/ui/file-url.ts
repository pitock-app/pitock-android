import { config } from "@/lib/config";

/** safeFileUrl della web: solo URL firmati del bucket `receipts` del nostro Supabase. */
export function safeFileUrl(url: string | null | undefined) {
  try {
    const u = new URL(url ?? "");
    const ok = u.origin === new URL(config.supabaseUrl).origin && u.pathname.startsWith("/storage/v1/object/sign/receipts/") && !u.username && !u.password;
    return ok ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
