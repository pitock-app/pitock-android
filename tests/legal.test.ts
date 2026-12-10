import { expect, it } from "vitest";
import { consentMetadata, LEGAL_VERSION } from "@/lib/legal";

it("i metadati di signUp portano versione, date e conferma età", () => {
  const at = "2026-12-10T10:00:00.000Z";
  expect(consentMetadata(new Date(at))).toEqual({
    consent_version: "2026-12-b", terms_accepted_at: at, age_confirmed: true, health_consent_at: at,
  });
  expect(LEGAL_VERSION).toBe("2026-12-b");
});
