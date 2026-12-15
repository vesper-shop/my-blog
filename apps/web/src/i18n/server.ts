import { getCookie, getRequest, getRequestHeaders, setCookie } from "@tanstack/react-start/server";

import { interfaceLocales, resolveInterfaceI18n } from "@/i18n/registry";

export const interfaceLocaleCookie = "my-blog:locale";

function requestedLanguage() {
  const language = new URL(getRequest().url).searchParams.get("lang");
  return interfaceLocales.find((locale) => locale.language === language);
}

export function getInterfaceI18n() {
  const requested = requestedLanguage();
  if (requested !== undefined) return requested;
  return resolveInterfaceI18n(
    getCookie(interfaceLocaleCookie),
    getRequestHeaders().get("accept-language"),
  );
}

export function saveInterfaceLocale(code: string) {
  setCookie(interfaceLocaleCookie, code, {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: import.meta.env.PROD,
  });
}

export function rememberRequestedLanguage() {
  const requested = requestedLanguage();
  if (requested !== undefined) saveInterfaceLocale(requested.code);
}
