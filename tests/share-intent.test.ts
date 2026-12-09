import { describe, expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({ useRouter: () => ({}) }));
vi.mock("expo-share-intent", () => ({ ShareIntentModule: null }));
vi.mock("@/lib/upload-queue", () => ({ uploadQueue: {} }));

const { sharedFiles } = await import("@/lib/share-intent");

describe("sharedFiles", () => {
  it("usa il contentUri e scarta le voci senza URI", () => {
    const value = {
      files: [
        { contentUri: "content://a/1", filePath: "/storage/emulated/0/Download/x.pdf", fileName: "x.pdf" },
        ["type", "file"],
        { contentUri: "content://a/2" },
      ],
      type: "file",
    };
    expect(sharedFiles(value)).toEqual([
      { uris: ["content://a/1"], name: "x.pdf", source: "file" },
      { uris: ["content://a/2"], name: null, source: "file" },
    ]);
  });

  it("ignora testo o valori vuoti", () => {
    expect(sharedFiles({ text: "ciao", type: "text" })).toEqual([]);
    expect(sharedFiles(null)).toEqual([]);
  });
});
