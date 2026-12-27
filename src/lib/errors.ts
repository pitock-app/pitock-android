export class ApiError extends Error {
  override readonly name = "ApiError";

  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly duplicateOf?: string,
  ) {
    super(message);
  }

  static fromResponse(body: unknown, status: number): ApiError {
    const e = (body as { error?: Record<string, unknown> } | undefined)?.error;
    const code = typeof e?.code === "string" ? e.code : "UNKNOWN";
    const message = typeof e?.message === "string" ? e.message : `Errore ${status}`;
    return new ApiError(
      code,
      status,
      message,
      typeof e?.duplicateOf === "string" ? e.duplicateOf : undefined,
    );
  }
}

const API_MESSAGES: Record<string, string> = {
  NETWORK: "Connessione assente o server non raggiungibile. Riprova.",
  UNAUTHORIZED: "Sessione scaduta: accedi di nuovo.",
  NOT_FOUND: "Elemento non trovato.",
  DUPLICATE: "Hai già caricato questo scontrino.",
  UPLOAD_MISSING: "Il file non è arrivato al server. Riprova.",
  UPLOAD_MISMATCH: "Il file caricato non corrisponde a quello scelto. Riprova.",
  UNSUPPORTED_FILE_TYPE: "Formato non supportato: usa JPG, PNG, WebP o PDF.",
  FILE_TOO_LARGE: "Il file è troppo grande.",
  USER_KEY_MISSING: "Manca la tua chiave API: aggiungila nelle impostazioni.",
  USER_KEY_INVALID: "La tua chiave API non è valida.",
  USER_KEY_QUOTA: "La tua chiave API ha esaurito il credito.",
  RATE_LIMITED: "Troppe richieste: aspetta un minuto e riprova.",
  PLATFORM_QUOTA_EXCEEDED: "Hai esaurito la quota AI inclusa per questo mese.",
  PROVIDER_UNAVAILABLE: "Il provider AI non risponde. Riprova più tardi.",
  SERVICE_UNAVAILABLE: "Servizio momentaneamente non disponibile.",
  INTERNAL: "Errore del server. Riprova più tardi.",
};

/** Motivi salvati sullo scontrino quando l'estrazione fallisce. */
const EXTRACTION_MESSAGES: Record<string, string> = {
  NOT_A_RECEIPT: "L'immagine non sembra uno scontrino.",
  INVALID_OUTPUT: "Il modello non ha letto bene lo scontrino. Prova a rielaborarlo.",
  AI_NOT_CONFIGURED: "L'AI non è configurata.",
  LLM_UNAVAILABLE: "Il modello AI non è disponibile. Riprova più tardi.",
  TIMEOUT: "La lettura ha richiesto troppo tempo. Riprova.",
  FILE_UNAVAILABLE: "Il file non è più disponibile.",
};

export const errorMessage = (err: unknown): string =>
  err instanceof ApiError
    ? (API_MESSAGES[err.code] ?? err.message)
    : err instanceof Error && err.message
      ? err.message
      : "Si è verificato un errore imprevisto.";

export const extractionErrorMessage = (code: string | null): string =>
  (code && (EXTRACTION_MESSAGES[code] ?? API_MESSAGES[code])) || "Lettura non riuscita.";

/** Come pitock-web: mapSupabaseAuthError (lib/auth/supabase-auth.ts) e poi authErrorMessage. */
export function authErrorMessage(err: { code?: string; status?: number }): string {
  switch (err.code) {
    case "invalid_credentials":
      return "Email o password non corretti.";
    case "email_not_confirmed":
      return "Conferma l'email prima di accedere.";
    case "user_already_exists":
    case "email_exists":
      return "Esiste già un account con questa email.";
    case "weak_password":
      return "La password è troppo debole.";
    case "over_email_send_rate_limit":
      return "Stiamo ricevendo molte registrazioni. Riprova tra qualche minuto.";
    case "over_request_rate_limit":
      return "Troppi tentativi. Riprova tra qualche minuto.";
  }
  if (err.status === 429) return "Troppi tentativi. Riprova tra qualche minuto.";
  return "Non è stato possibile completare l'operazione. Riprova.";
}

/** Testi di pitock-web it.capture.errors e it.apiErrors, per la coda di upload. */
const CAPTURE_MESSAGES: Record<string, string> = {
  PREPARE_FAILED: "Non è stato possibile leggere il file. Prova con un altro formato.",
  FILE_TYPE_NOT_ACCEPTED: "Tipo di file non ammesso: usa JPG, PNG, WebP, HEIC o PDF.",
  UPLOAD_FAILED: "Caricamento del file non riuscito. Riprova.",
  STORAGE_NOT_CONFIGURED: "Il caricamento dei file non è configurato.",
  PROCESSING_TIMEOUT:
    "L'elaborazione sta richiedendo più del previsto. Riprova più tardi o apri lo scontrino.",
  DELETE_FAILED: "Non è stato possibile eliminare lo scontrino.",
};
const WEB_API_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "La sessione è scaduta. Accedi di nuovo.",
  FORBIDDEN: "Non hai i permessi per questa operazione.",
  NOT_FOUND: "Elemento non trovato.",
  VALIDATION_ERROR: "Alcuni dati non sono validi. Controlla i campi e riprova.",
  DUPLICATE: "Questo scontrino è già stato caricato.",
  RATE_LIMITED: "Troppe richieste. Riprova tra qualche istante.",
  NOT_A_RECEIPT: "Non sembra uno scontrino.",
  USER_KEY_MISSING: "Non hai ancora inserito la tua chiave API.",
  USER_KEY_INVALID: "La tua chiave API non è valida.",
  USER_KEY_QUOTA: "La tua chiave API ha esaurito il credito o la quota.",
  PLATFORM_QUOTA_EXCEEDED:
    "Hai esaurito gli scontrini gratuiti di questo mese. Inserisci una tua chiave API per continuare.",
  UNSUPPORTED_FILE_TYPE: "Tipo di file non supportato dal modello scelto.",
  INVALID_OUTPUT: "Non siamo riusciti a leggere lo scontrino. Riprova.",
  AI_NOT_CONFIGURED: "La lettura automatica non è configurata. Inserisci una tua chiave API.",
  LLM_UNAVAILABLE: "Il servizio di lettura non è disponibile in questo momento. Riprova tra poco.",
  FILE_UNAVAILABLE: "Il file dello scontrino non è più disponibile. Caricalo di nuovo.",
  TIMEOUT: "La lettura ha richiesto troppo tempo. Rilancia l'estrazione.",
  FILE_TOO_LARGE: "Il file è troppo grande (massimo 10 MB).",
  UPLOAD_MISSING: "Il file non risulta caricato. Riprova.",
  UPLOAD_MISMATCH: "Il file caricato non corrisponde a quello dichiarato. Riprova.",
  INVALID_STATE: "Operazione non possibile nello stato attuale dello scontrino.",
  SERVICE_UNAVAILABLE: "Servizio momentaneamente non disponibile. Riprova tra poco.",
  NETWORK_ERROR: "Impossibile contattare il server. Controlla la connessione.",
  // client.ts usa NETWORK dove la web usa NETWORK_ERROR.
  NETWORK: "Impossibile contattare il server. Controlla la connessione.",
  INTERNAL: "Errore del server. Riprova tra poco.",
  PROVIDER_UNAVAILABLE: "Il provider non risponde in questo momento. Riprova tra poco.",
  UNKNOWN: "Si è verificato un errore imprevisto.",
};

/** Messaggio per l'errore di un elemento della coda, come queueErrorMessage della web. */
export const queueErrorMessage = (code: string | undefined): string =>
  (code && (CAPTURE_MESSAGES[code] ?? WEB_API_MESSAGES[code])) || WEB_API_MESSAGES.UNKNOWN!;
