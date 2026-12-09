import { useSyncExternalStore } from "react";
import { ApiError, errorMessage } from "./errors";
import { uploadReceipt, type PickedFile } from "./upload";

export interface QueueItem {
  id: number;
  file: PickedFile;
  status: "waiting" | "uploading" | "done" | "duplicate" | "error";
  receiptId?: string;
  error?: string;
}

// shortcut: la coda vive in memoria; va salvata su disco se servono upload con l'app chiusa.
let items: QueueItem[] = [];
let nextId = 1;
let running = false;
const listeners = new Set<() => void>();
let onUploaded: () => void = () => {};

function set(next: QueueItem[]) {
  items = next;
  listeners.forEach((listener) => listener());
}
const update = (id: number, patch: Partial<QueueItem>) =>
  set(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));

async function run() {
  if (running) return;
  running = true;
  try {
    for (let next; (next = items.find((i) => i.status === "waiting")); ) {
      const { id, file } = next;
      update(id, { status: "uploading" });
      try {
        update(id, { status: "done", receiptId: await uploadReceipt(file) });
        onUploaded();
      } catch (err) {
        if (err instanceof ApiError && err.code === "DUPLICATE") {
          update(id, { status: "duplicate", receiptId: err.duplicateOf });
        } else {
          update(id, { status: "error", error: errorMessage(err) });
        }
      }
    }
  } finally {
    running = false;
  }
}

export const uploadQueue = {
  add(files: PickedFile[]) {
    set([...items, ...files.map((file) => ({ id: nextId++, file, status: "waiting" as const }))]);
    void run();
  },
  retry(id: number) {
    update(id, { status: "waiting", error: undefined });
    void run();
  },
  remove(id: number) {
    set(items.filter((i) => i.id !== id || i.status === "uploading"));
  },
  /** All'uscita: i file di un utente non devono finire nell'account di un altro. */
  clear: () => set([]),
  setOnUploaded(callback: () => void) {
    onUploaded = callback;
  },
};

export const useUploadQueue = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => items,
  );
