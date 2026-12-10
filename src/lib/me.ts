import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { unwrap } from "./client";

/** Profilo e quota dell'utente (`GET /v1/me`), come useMe della web. */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/me", { signal })),
  });
}
