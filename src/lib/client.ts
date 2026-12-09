import createClient from "openapi-fetch";
import { ApiError } from "./errors";
import type { paths } from "./schema";

export interface TokenSource {
  getAccessToken(): Promise<string | null>;
  refreshAccessToken(): Promise<string | null>;
  onSessionExpired(): Promise<void>;
}

/** Client tipizzato sul contratto: su 401 rinnova il token e ripete la richiesta una sola volta. */
export function createApiClient(
  baseUrl: string,
  auth: TokenSource,
  send: (request: Request) => Promise<Response> = (request) => fetch(request),
) {
  return createClient<paths>({
    baseUrl,
    async fetch(request: Request) {
      const retry = request.clone();
      const token = await auth.getAccessToken();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      const response = await send(request);
      if (response.status !== 401) return response;

      const fresh = await auth.refreshAccessToken();
      if (fresh) {
        retry.headers.set("Authorization", `Bearer ${fresh}`);
        const second = await send(retry);
        if (second.status !== 401) return second;
      }
      await auth.onSessionExpired();
      return response;
    },
  });
}

/** Restituisce i dati oppure lancia ApiError, come si aspetta TanStack Query. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result;
  try {
    result = await call;
  } catch {
    throw new ApiError("NETWORK", 0, "Rete non disponibile");
  }
  if (!result.response.ok) throw ApiError.fromResponse(result.error, result.response.status);
  return result.data as T;
}
