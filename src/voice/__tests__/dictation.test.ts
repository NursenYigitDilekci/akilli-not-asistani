import {
  appendDictation,
  dictationErrorMessage,
  hasTurkishLocale,
  pickTranscript,
} from "../dictation";

describe("sesle giriş yardımcıları (BL-01)", () => {
  it("söyleneni boşlukla ekler; boş metne doğrudan yazar", () => {
    expect(appendDictation("", "  süt al ")).toBe("süt al");
    expect(appendDictation("ekmek", "süt al")).toBe("ekmek süt al");
    expect(appendDictation("ekmek\n", "süt al")).toBe("ekmek\nsüt al");
    expect(appendDictation("ekmek", "   ")).toBe("ekmek");
  });

  it("Türkçe yerel ayarı tanır", () => {
    expect(hasTurkishLocale(["en-US", "tr-TR"])).toBe(true);
    expect(hasTurkishLocale(["tr_TR"])).toBe(true);
    expect(hasTurkishLocale(["tr"])).toBe(true);
    expect(hasTurkishLocale(["en-US", "trk"])).toBe(false);
  });

  it("hata mesajları; kullanıcının iptali sessizdir", () => {
    expect(dictationErrorMessage("aborted")).toBeNull();
    expect(dictationErrorMessage("not-allowed")).toContain("izin");
    expect(dictationErrorMessage("no-speech")).toContain("duyulmadı");
    expect(dictationErrorMessage("bilinmeyen")).toContain("tanınamadı");
  });

  it("sonuçtan ilk metni alır", () => {
    expect(
      pickTranscript({
        results: [{ transcript: "merhaba" }, { transcript: "mer" }],
      }),
    ).toBe("merhaba");
    expect(pickTranscript({ results: [] })).toBeNull();
    expect(pickTranscript({ results: [{ transcript: 3 }] })).toBeNull();
  });
});
