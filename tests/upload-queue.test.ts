import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

vi.mock("@/lib/upload", () => ({ uploadReceipt: vi.fn() }));
vi.mock("@/lib/api", () => ({ api: {} }));
vi.mock("@/lib/client", () => ({ unwrap: vi.fn() }));

const { createUploadQueue, sortQueue } = await import("@/lib/upload-queue");
type Deps = Parameters<typeof createUploadQueue>[0];

const file = { uris: ["file://a.jpg"], source: "file" as const };
const detail = (status: string, extraction?: object, items: { amount: number | null }[] = []) =>
  ({ receipt: { status, errorCode: status === "failed" ? "NOT_A_RECEIPT" : null }, extraction, items }) as never;
const extraction = { merchantName: "Bar", purchasedAt: "2026-11-30T10:00:00Z", total: 3.5, currency: "EUR", category: "ristorazione", confidence: 0.9 };

let steps: string[] = [];
function setup(overrides: Partial<Deps> = {}) {
  steps = [];
  const deps: Deps = {
    upload: vi.fn(async (_file, hooks) => {
      steps.push(queue.getItems()[0]!.status);
      for (const step of ["preparing", "hashing", "requesting"] as const) {
        hooks.onStep?.(step);
        steps.push(queue.getItems()[0]!.status);
      }
      hooks.onTarget?.({ receiptId: "r1", sizeBytes: 1234 });
      steps.push(queue.getItems()[0]!.status);
      hooks.onProgress?.(1);
      hooks.onStep?.("completing");
      steps.push(queue.getItems()[0]!.status);
      return "r1";
    }),
    getReceipt: vi.fn(async () => detail("extracted", extraction, [{ amount: 3.5 }])),
    reextract: vi.fn(async () => undefined),
    deleteReceipt: vi.fn(async () => undefined),
    ...overrides,
  };
  const queue = createUploadQueue(deps, { pollIntervalMs: 10, pollTimeoutMs: 50 });
  return { deps, queue };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("coda di upload", () => {
  it("passa per le fasi della web fino a done con il risultato", async () => {
    const { queue } = setup();
    queue.add([file]);
    expect(steps).toEqual(["preparing", "preparing", "hashing", "requesting", "uploading", "completing"]);
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.getItems()[0]).toMatchObject({ status: "processing", receiptId: "r1", sizeBytes: 1234, progress: null });
    await vi.advanceTimersByTimeAsync(10);
    expect(queue.getItems()[0]).toMatchObject({
      status: "done",
      result: { merchantName: "Bar", total: 3.5, category: "ristorazione", itemsSum: 3.5 },
    });
  });

  it("duplicato con duplicateOf solo durante requesting", async () => {
    const duplicate = (step?: "requesting") =>
      vi.fn(async (_file, hooks) => {
        if (step) ["hashing", step].forEach((s) => hooks.onStep?.(s as never));
        throw new ApiError("DUPLICATE", 409, "dup", "r0");
      });
    let { queue } = setup({ upload: duplicate("requesting") });
    queue.add([file]);
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.getItems()[0]).toMatchObject({ status: "duplicate", duplicateOf: "r0" });
    ({ queue } = setup({ upload: duplicate() }));
    queue.add([file]);
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.getItems()[0]).toMatchObject({ status: "failed", errorCode: "DUPLICATE" });
  });

  it("errore di upload, poi Riprova ricomincia", async () => {
    const { queue, deps } = setup();
    const upload = vi.mocked(deps.upload);
    upload.mockRejectedValueOnce(new ApiError("NETWORK", 0, "x"));
    const [id] = queue.add([file]);
    await vi.advanceTimersByTimeAsync(0);
    expect(queue.getItems()[0]).toMatchObject({ status: "failed", errorCode: "NETWORK", failedStep: "upload" });
    await queue.retry(id!);
    await vi.advanceTimersByTimeAsync(10);
    expect(queue.getItems()[0]!.status).toBe("done");
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it("estrazione fallita, Riprova rilancia l'estrazione", async () => {
    const getReceipt = vi.fn().mockResolvedValueOnce(detail("failed")).mockResolvedValue(detail("extracted", extraction));
    const { queue, deps } = setup({ getReceipt });
    const [id] = queue.add([file]);
    await vi.advanceTimersByTimeAsync(10);
    expect(queue.getItems()[0]).toMatchObject({ status: "failed", errorCode: "NOT_A_RECEIPT", failedStep: "extraction" });
    await queue.retry(id!);
    expect(deps.reextract).toHaveBeenCalledWith("r1");
    expect(queue.getItems()[0]!.status).toBe("processing");
    await vi.advanceTimersByTimeAsync(10);
    expect(queue.getItems()[0]!.status).toBe("done");
  });

  it("timeout del polling", async () => {
    const { queue } = setup({ getReceipt: vi.fn(async () => detail("processing")) });
    queue.add([file]);
    await vi.advanceTimersByTimeAsync(100);
    expect(queue.getItems()[0]).toMatchObject({ status: "failed", errorCode: "PROCESSING_TIMEOUT", failedStep: "timeout" });
  });

  it("remove elimina lo scontrino, dismiss no; clearFinished tiene quelli da controllare", async () => {
    const getReceipt = vi.fn().mockResolvedValueOnce(detail("extracted", extraction)).mockResolvedValue(detail("extracted", { ...extraction, total: null }));
    const { queue, deps } = setup({ getReceipt });
    const [a, b, c] = queue.add([file, file, file]);
    await vi.advanceTimersByTimeAsync(10);
    queue.clearFinished();
    expect(queue.getItems().map((i) => i.id)).toEqual([b, c]);
    queue.dismiss(b!);
    expect(deps.deleteReceipt).not.toHaveBeenCalled();
    await queue.remove(c!);
    expect(deps.deleteReceipt).toHaveBeenCalledWith("r1");
    expect(queue.getItems()).toEqual([]);
    expect(a).toBe(1);
  });

  it("ordina come la web: falliti, da controllare, in corso, riusciti", () => {
    const item = (id: number, status: string, result?: object) => ({ id, file, status, progress: null, result }) as never;
    const sorted = sortQueue([
      item(1, "done", { ...extraction, itemsSum: 3.5 }),
      item(2, "processing"),
      item(3, "done", { ...extraction, itemsSum: 9 }),
      item(4, "failed"),
    ]);
    expect(sorted.map((i) => i.id)).toEqual([4, 3, 2, 1]);
  });
});
