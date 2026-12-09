import { describe, expect, it, vi } from "vitest";
import { createApiClient, unwrap } from "@/lib/client";
import { sniffMimeType, toHex } from "@/lib/files";
import { parseNumber } from "@/lib/format";

describe("client API", () => {
  const setup = (statuses: number[], fresh: string | null) => {
    const tokens: (string | null)[] = [];
    const bodies: string[] = [];
    const onSessionExpired = vi.fn(async () => {});
    const client = createApiClient(
      "https://api.test",
      { getAccessToken: async () => "vecchio", refreshAccessToken: async () => fresh, onSessionExpired },
      async (request) => {
        tokens.push(request.headers.get("Authorization"));
        bodies.push(await request.text());
        const status = statuses.shift()!;
        return Response.json(
          status === 200
            ? { answer: "ok", grounded: true, charts: [] }
            : { error: { code: "UNAUTHORIZED", message: "no", requestId: "1" } },
          { status },
        );
      },
    );
    const ask = () =>
      unwrap(client.POST("/v1/chat", { body: { messages: [{ role: "user", content: "ciao" }] } }));
    return { ask, tokens, bodies, onSessionExpired };
  };

  it("su 401 rinnova il token e ripete la richiesta con lo stesso corpo", async () => {
    const t = setup([401, 200], "nuovo");
    expect((await t.ask()).answer).toBe("ok");
    expect(t.tokens).toEqual(["Bearer vecchio", "Bearer nuovo"]);
    expect(t.bodies[1]).toBe(t.bodies[0]);
    expect(t.onSessionExpired).not.toHaveBeenCalled();
  });

  it("segnala la sessione scaduta se il rinnovo non basta", async () => {
    for (const t of [setup([401], null), setup([401, 401], "nuovo")]) {
      await expect(t.ask()).rejects.toMatchObject({ code: "UNAUTHORIZED", status: 401 });
      expect(t.onSessionExpired).toHaveBeenCalledOnce();
    }
  });

  it("distingue gli errori di rete", async () => {
    await expect(unwrap(Promise.reject(new TypeError("rete")))).rejects.toMatchObject({ code: "NETWORK" });
  });
});

it("riconosce il tipo reale dei file", () => {
  expect(sniffMimeType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  expect(sniffMimeType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
  expect(sniffMimeType(new TextEncoder().encode("RIFF0000WEBP"))).toBe("image/webp");
  expect(sniffMimeType(new TextEncoder().encode("ciao"))).toBeNull();
  expect(toHex(new Uint8Array([0, 15, 255]).buffer)).toBe("000fff");
});

it("legge i numeri all'italiana e rifiuta quelli ambigui", () => {
  expect(parseNumber("1.234,56")).toBe(1234.56);
  expect(parseNumber("12,5 €")).toBe(12.5);
  expect(parseNumber("12.50")).toBe(12.5);
  expect(parseNumber("-3")).toBe(-3);
  expect(parseNumber(" ")).toBeNull();
  expect(parseNumber("1.234")).toBeUndefined();
  expect(parseNumber("abc")).toBeUndefined();
});
