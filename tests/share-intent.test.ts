import { describe, expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({ useRouter: () => ({}) }));
vi.mock("expo-share-intent", () => ({ ShareIntentModule: null }));
vi.mock("react-native", () => ({ Alert: { alert: vi.fn() } }));

const { guessTarget, sharedFiles } = await import("@/lib/share-intent");

const file = (mimeType: string) => ({ uri: "content://a", name: null, mimeType, size: null });

describe("sharedFiles", () => {
  it("usa il contentUri e scarta le voci senza URI", () => {
    const value = {
      files: [
        {
          contentUri: "content://a/1", filePath: "/storage/emulated/0/Download/x.pdf", fileName: "x.pdf",
          mimeType: "application/pdf", fileSize: "1234",
        },
        ["type", "file"],
        { contentUri: "content://a/2" },
      ],
      type: "file",
    };
    expect(sharedFiles(value)).toEqual([
      { uri: "content://a/1", name: "x.pdf", mimeType: "application/pdf", size: 1234 },
      { uri: "content://a/2", name: null, mimeType: null, size: null },
    ]);
  });

  it("ignora testo o valori vuoti", () => {
    expect(sharedFiles({ text: "ciao", type: "text" })).toEqual([]);
    expect(sharedFiles(null)).toEqual([]);
  });
});

describe("guessTarget", () => {
  it("immagini: scontrino; CSV ed Excel: estratto; PDF: da chiedere", () => {
    expect(guessTarget([file("image/jpeg"), file("image/png")])).toBe("receipt");
    expect(guessTarget([file("text/csv"), file("application/vnd.ms-excel")])).toBe("statement");
    expect(guessTarget([file("application/pdf")])).toBeNull();
    expect(guessTarget([file("image/jpeg"), file("application/pdf")])).toBeNull();
    expect(guessTarget([file("image/jpeg"), file("text/csv")])).toBeNull();
  });
});
