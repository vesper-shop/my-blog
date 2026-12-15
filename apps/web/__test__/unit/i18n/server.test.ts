import { describe, expect, it, vi } from "vite-plus/test";

import { getInterfaceI18n, rememberRequestedLanguage } from "@/i18n/server";

const reads = vi.hoisted(() => ({
  getCookie: vi.fn<() => string | undefined>(),
  getRequest: vi.fn<() => Request>(),
  getRequestHeaders: vi.fn<() => Headers>(),
  setCookie: vi.fn(),
}));
vi.mock("@tanstack/react-start/server", () => reads);

function request(url: string, language: string | undefined, preference: string | undefined) {
  reads.getRequest.mockReturnValue(new Request(url));
  reads.getCookie.mockReturnValue(preference);
  reads.getRequestHeaders.mockReturnValue(
    new Headers(language ? { "accept-language": language } : {}),
  );
}

describe("interface language", () => {
  it.each([
    [undefined, undefined, "zh-CN"],
    ["en-US,en;q=0.9", undefined, "en"],
    ["ja-JP,en;q=0.8", undefined, "ja"],
    ["zh-TW,zh;q=0.9,en;q=0.8", undefined, "zh-CN"],
    ["fr-FR,de;q=0.8", undefined, "zh-CN"],
    ["ja;q=0.3,en-GB;q=0.9", undefined, "en"],
    ["en;q=0,ja;q=0.5", undefined, "ja"],
    ["en;q=invalid,ja;q=0.5", undefined, "ja"],
    ["en;q=2,ja;q=0.5", undefined, "ja"],
    ["JA-jp ; q=0.8,en;q=0.8", undefined, "ja"],
    ["*", undefined, "zh-CN"],
    ["en-US", "invalid", "en"],
    ["en-US", "ja", "ja"],
    ["en-US", "zh-CN", "zh-CN"],
  ])("selects %s with preference %s as %s", (language, preference, expected) => {
    request("https://knowledge.example/", language, preference);
    expect(getInterfaceI18n().code).toBe(expected);
  });

  it.each([
    ["?lang=en", "en"],
    ["?lang=ja", "ja"],
    ["?lang=zh", "zh-CN"],
    ["?lang=fr", "ja"],
  ])("lets %s override the stored choice", (search, expected) => {
    request(`https://knowledge.example/articles/a${search}`, "en-US", "ja");
    expect(getInterfaceI18n().code).toBe(expected);
  });

  it("stores the language a link names and nothing otherwise", () => {
    request("https://knowledge.example/articles/a?lang=en", undefined, undefined);
    rememberRequestedLanguage();
    expect(reads.setCookie).toHaveBeenCalledWith(
      "my-blog:locale",
      "en",
      expect.objectContaining({ httpOnly: true, sameSite: "lax" }),
    );

    reads.setCookie.mockClear();
    request("https://knowledge.example/articles/a", undefined, undefined);
    rememberRequestedLanguage();
    request("https://knowledge.example/articles/a?lang=fr", undefined, undefined);
    rememberRequestedLanguage();
    expect(reads.setCookie).not.toHaveBeenCalled();
  });
});
