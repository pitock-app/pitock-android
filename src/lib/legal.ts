/** Deve coincidere con la versione della pagina /legal del sito. */
export const LEGAL_VERSION = "2026-12-b";
export const LEGAL_URL = "https://pitock-web.vercel.app/legal";
export const TERMS_URL = `${LEGAL_URL}#termini`;
export const PRIVACY_URL = `${LEGAL_URL}#privacy`;

/** Prova dei consensi (art. 7 GDPR) per i metadati di signUp, come sul web. */
export function consentMetadata(now = new Date()) {
  const at = now.toISOString();
  return { consent_version: LEGAL_VERSION, terms_accepted_at: at, age_confirmed: true, health_consent_at: at };
}
