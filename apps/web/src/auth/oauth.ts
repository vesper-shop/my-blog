import { siteOrigin } from "@/shell/site";
import { ISSUER } from "@/auth/account";

export const PROTECTED_RESOURCE_METADATA = {
  resource: siteOrigin,
  authorization_servers: [ISSUER],
  scopes_supported: ["openid", "profile"],
  bearer_methods_supported: ["header"],
  resource_name: "my blog",
};
