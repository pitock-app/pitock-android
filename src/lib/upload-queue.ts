import { useSyncExternalStore } from "react";
import { api } from "./api";
import { unwrap } from "./client";
import { ApiError } from "./errors";
import { isLowConfidence, itemsSum, itemsTotalMismatch } from "./shared/extraction";
import type { components } from "./schema";
import { uploadReceipt, type PickedFile, type UploadHooks } from "./upload";

type Schemas = components["schemas"];

// Come pitock-web features/capture/lib/upload-pipeline.ts.
export const MAX_PARALLEL_UPLOADS = 3;
export const POLL_INTERVAL_MS = 3000;
export const POLL_TIMEOUT_MS = 2 * 60 * 1000;

export type QueueStatus =
  | "queued"
  | "preparing"
  | "hashing"
  | "requesting"
  | "uploading"
  | "completing"
  | "processing"
  | "done"
  | "failed"
  | "duplicate";

/** In quale fase è avvenuto l'errore: decide cosa fa "Riprova". */
export type FailedStep = "upload" | "extraction" | "timeout";

export type QueueResult = Pick<
  Schemas["ExtractionDetail"],
  "merchantName" | "purchasedAt" | "total" | "currency" | "category" | "confidence"
> & {
  /** Somma degli importi delle righe lette; null se non ce ne sono. */
  itemsSum: number | null;
};

export interface QueueItem {
  id: number;
  file: PickedFile;
  status: QueueStatus;
  /** Avanzamento dell'upload (0–1), solo durante "uploading". */
  progress: number | null;
  /** Byte inviati, noti dopo la preparazione del file. */
  sizeBytes?: number;
  receiptId?: string;
  duplicateOf?: string;
  errorCode?: string;
  failedStep?: FailedStep;
  result?: QueueResult;
}

/** Transizioni ammesse: le altre vengono ignorate (es. un aggiornamento dopo la rimozione). */
const TRANSITIONS: Record<QueueStatus, readonly QueueStatus[]> = {
  queued: ["preparing"],
  preparing: ["hashing", "failed"],
  hashing: ["requesting", "failed"],
  requesting: ["uploading", "duplicate", "failed"],
  uploading: ["completing", "failed"],
  completing: ["processing", "failed"],
  processing: ["done", "failed"],
  failed: ["queued", "processing"],
  done: [],
  duplicate: [],
};

export const ACTIVE_STATUSES: readonly QueueStatus[] = [
  "queued",
  "preparing",
  "hashing",
  "requesting",
  "uploading",
  "completing",
  "processing",
];
export const hasActiveUploads = (items: readonly QueueItem[]) =>
  items.some((item) => ACTIVE_STATUSES.includes(item.status));

/** Problema che rende da controllare un'estrazione riuscita. */
export type ReviewIssue = "lowConfidence" | "itemsTotal" | "merchantName" | "total" | "purchasedAt";

export function reviewIssues(result: QueueResult | undefined): ReviewIssue[] {
  if (!result) return [];
  const issues: ReviewIssue[] = [];
  if (isLowConfidence(result.confidence)) issues.push("lowConfidence");
  if (itemsTotalMismatch(result.total, result.itemsSum)) issues.push("itemsTotal");
  if (!result.merchantName) issues.push("merchantName");
  if (result.total === null) issues.push("total");
  if (!result.purchasedAt) issues.push("purchasedAt");
  return issues;
}

/** Esito di un elemento, per colore e ordinamento. */
export type QueueOutcome = "failed" | "attention" | "active" | "ok";

export function queueOutcome(item: QueueItem): QueueOutcome {
  if (item.status === "failed") return "failed";
  if (item.status === "done") return reviewIssues(item.result).length ? "attention" : "ok";
  if (item.status === "duplicate") return "ok";
  return "active";
}

const ORDER: Record<QueueOutcome, number> = { failed: 0, attention: 1, active: 2, ok: 3 };

/** Prima i falliti, poi quelli da controllare, poi quelli in corso; in fondo i riusciti. */
export function sortQueue(items: readonly QueueItem[]): QueueItem[] {
  return items
    .map((item, index) => ({ item, index, rank: ORDER[queueOutcome(item)] }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
}

export interface QueueDeps {
  upload(file: PickedFile, hooks: UploadHooks): Promise<string>;
  getReceipt(receiptId: string): Promise<Schemas["ReceiptDetail"]>;
  reextract(receiptId: string): Promise<unknown>;
  deleteReceipt(receiptId: string): Promise<unknown>;
  /** Uno scontrino è cambiato (creato, elaborato, eliminato). */
  onReceiptChanged?(receiptId: string): void;
}

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : "UNKNOWN");
const is404 = (err: unknown) => err instanceof ApiError && err.status === 404;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function toResult(detail: Schemas["ReceiptDetail"]): QueueResult {
  const e = detail.extraction;
  return {
    merchantName: e?.merchantName ?? null,
    purchasedAt: e?.purchasedAt ?? null,
    total: e?.total ?? null,
    currency: e?.currency ?? "EUR",
    category: e?.category ?? null,
    confidence: e?.confidence ?? null,
    itemsSum: itemsSum(detail.items),
  };
}

export function createUploadQueue(
  deps: QueueDeps,
  { concurrency = MAX_PARALLEL_UPLOADS, pollIntervalMs = POLL_INTERVAL_MS, pollTimeoutMs = POLL_TIMEOUT_MS } = {},
) {
  // shortcut: la coda vive in memoria; va salvata su disco se servono upload con l'app chiusa.
  let items: QueueItem[] = [];
  let nextId = 1;
  let active = 0;
  /** Generazione di ogni elemento: un lavoro con una generazione vecchia è stato annullato. */
  const runs = new Map<number, number>();
  const listeners = new Set<() => void>();

  const set = (next: QueueItem[]) => {
    items = next;
    listeners.forEach((listener) => listener());
  };
  const get = (id: number) => items.find((item) => item.id === id);
  const start = (id: number) => {
    const run = (runs.get(id) ?? 0) + 1;
    runs.set(id, run);
    return () => runs.get(id) === run;
  };

  /** Cambia stato se la transizione è ammessa; restituisce false altrimenti. */
  function transition(id: number, status: QueueStatus, patch: Partial<QueueItem> = {}): boolean {
    const item = get(id);
    if (!item || !TRANSITIONS[item.status].includes(status)) return false;
    const next: QueueItem = { ...item, ...patch, status };
    if (status !== "uploading") next.progress = null;
    if (status !== "failed") next.errorCode = next.failedStep = undefined;
    set(items.map((entry) => (entry.id === id ? next : entry)));
    return true;
  }

  const patch = (id: number, change: Partial<QueueItem>) =>
    set(items.map((entry) => (entry.id === id && entry.status === "uploading" ? { ...entry, ...change } : entry)));

  async function poll(id: number, receiptId: string, alive: () => boolean) {
    const startedAt = Date.now();
    try {
      while (true) {
        await sleep(pollIntervalMs);
        if (!alive()) return;
        let detail: Schemas["ReceiptDetail"];
        try {
          detail = await deps.getReceipt(receiptId);
        } catch (err) {
          // Errori di rete o temporanei: si riprova al giro successivo.
          if (is404(err) || Date.now() - startedAt >= pollTimeoutMs) throw err;
          continue;
        }
        if (!alive()) return;
        const { status, errorCode } = detail.receipt;
        if (status === "extracted") {
          transition(id, "done", { result: toResult(detail) });
          deps.onReceiptChanged?.(receiptId);
          return;
        }
        if (status === "failed") {
          transition(id, "failed", { errorCode: errorCode ?? "UNKNOWN", failedStep: "extraction" });
          deps.onReceiptChanged?.(receiptId);
          return;
        }
        if (Date.now() - startedAt >= pollTimeoutMs) {
          transition(id, "failed", { errorCode: "PROCESSING_TIMEOUT", failedStep: "timeout" });
          return;
        }
      }
    } catch (err) {
      // Scontrino sparito (404): "Riprova" ricomincia l'upload; altrimenti riprende il polling.
      if (alive()) transition(id, "failed", { errorCode: codeOf(err), failedStep: is404(err) ? "upload" : "timeout" });
    }
  }

  async function upload(item: QueueItem, alive: () => boolean): Promise<string | null> {
    const { id } = item;
    try {
      const receiptId = await deps.upload(item.file, {
        onStep: (step) => alive() && transition(id, step),
        onTarget: (target) => alive() && transition(id, "uploading", { ...target, progress: 0 }),
        onProgress: (progress) => alive() && patch(id, { progress }),
      });
      if (!alive() || !transition(id, "processing", { receiptId })) return null;
      deps.onReceiptChanged?.(receiptId);
      return receiptId;
    } catch (err) {
      if (!alive()) return null;
      // Il duplicato arriva solo dalla richiesta dell'URL (stato "requesting").
      const duplicateOf = err instanceof ApiError && err.code === "DUPLICATE" ? err.duplicateOf : undefined;
      if (!(duplicateOf && transition(id, "duplicate", { duplicateOf }))) {
        transition(id, "failed", { errorCode: codeOf(err), failedStep: "upload" });
      }
      return null;
    }
  }

  function schedule() {
    while (active < concurrency) {
      const next = items.find((item) => item.status === "queued");
      if (!next) return;
      active += 1;
      const alive = start(next.id);
      // Lo stato passa subito a "preparing", quindi lo stesso elemento non viene ripreso.
      transition(next.id, "preparing");
      void upload(next, alive).then((receiptId) => {
        active -= 1;
        if (receiptId) void poll(next.id, receiptId, alive);
        schedule();
      });
    }
  }

  /** Toglie l'elemento dalla coda e interrompe ciò che sta facendo. */
  function dismiss(id: number) {
    start(id);
    set(items.filter((item) => item.id !== id));
  }

  return {
    add(files: PickedFile[]): number[] {
      const created = files.map((file) => ({ id: nextId++, file, status: "queued" as const, progress: null }));
      set([...items, ...created]);
      schedule();
      return created.map((item) => item.id);
    },
    async retry(id: number) {
      const item = get(id);
      if (!item || item.status !== "failed") return;
      const { receiptId } = item;
      if (item.failedStep === "extraction" && receiptId) {
        const alive = start(id);
        try {
          await deps.reextract(receiptId);
        } catch (err) {
          if (alive()) transition(id, "failed", { errorCode: codeOf(err), failedStep: "extraction" });
          return;
        }
        if (alive() && transition(id, "processing")) void poll(id, receiptId, alive);
        return;
      }
      if (item.failedStep === "timeout" && receiptId) {
        const alive = start(id);
        if (transition(id, "processing")) void poll(id, receiptId, alive);
        return;
      }
      // Upload non riuscito: si ricomincia da capo (il backend riusa lo scontrino non completato).
      transition(id, "queued", { receiptId: undefined });
      schedule();
    },
    dismiss,
    /** Elimina anche lo scontrino sul server, se era già stato creato. */
    async remove(id: number) {
      const item = get(id);
      if (!item) return;
      start(id);
      if (item.receiptId) {
        try {
          await deps.deleteReceipt(item.receiptId);
        } catch (err) {
          if (!is404(err)) throw err;
        }
        deps.onReceiptChanged?.(item.receiptId);
      }
      dismiss(id);
    },
    /** Toglie i riusciti; quelli da controllare restano finché l'utente non li toglie. */
    clearFinished: () => set(items.filter((item) => queueOutcome(item) !== "ok")),
    /** All'uscita: i file di un utente non devono finire nell'account di un altro. */
    clear() {
      items.forEach((item) => start(item.id));
      set([]);
    },
    getItems: () => items,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

let onUploaded: (receiptId: string) => void = () => {};
const path = (id: string) => ({ params: { path: { id } } });

export const uploadQueue = Object.assign(
  createUploadQueue({
    upload: uploadReceipt,
    getReceipt: (id) => unwrap(api.GET("/v1/receipts/{id}", path(id))),
    reextract: (id) => unwrap(api.POST("/v1/receipts/{id}/reextract", { ...path(id), body: {} })),
    deleteReceipt: (id) => unwrap(api.DELETE("/v1/receipts/{id}", path(id))),
    onReceiptChanged: (id) => onUploaded(id),
  }),
  {
    setOnUploaded(callback: (receiptId: string) => void) {
      onUploaded = callback;
    },
  },
);

/** Elementi nell'ordine di inserimento; per mostrarli come la web usare `sortQueue`. */
export const useUploadQueue = () => useSyncExternalStore(uploadQueue.subscribe, uploadQueue.getItems);
