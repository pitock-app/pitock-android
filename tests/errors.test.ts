import { describe, expect, it } from "vitest";
import { authErrorMessage } from "@/lib/errors";

describe("authErrorMessage", () => {
  it("usa i testi della web", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toBe("Email o password non corretti.");
    expect(authErrorMessage({ code: "email_not_confirmed" })).toBe("Conferma l'email prima di accedere.");
    expect(authErrorMessage({ code: "email_exists" })).toBe("Esiste già un account con questa email.");
    expect(authErrorMessage({ code: "weak_password" })).toBe("La password è troppo debole.");
    expect(authErrorMessage({ code: "over_request_rate_limit" })).toBe("Troppi tentativi. Riprova tra qualche minuto.");
    expect(authErrorMessage({ status: 429 })).toBe("Troppi tentativi. Riprova tra qualche minuto.");
    expect(authErrorMessage({ code: "boh", status: 500 })).toBe(
      "Non è stato possibile completare l'operazione. Riprova.",
    );
  });
});
