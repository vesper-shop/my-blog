import { getCookie, getRequestHeaders } from "@tanstack/react-start/server";

import { resolveInterfaceI18n } from "@/i18n/registry";

export const interfaceLocaleCookie = "my-blog:locale";

export function getInterfaceI18n() {
  return resolveInterfaceI18n(
    getCookie(interfaceLocaleCookie),
    getRequestHeaders().get("accept-language"),
  );
}
