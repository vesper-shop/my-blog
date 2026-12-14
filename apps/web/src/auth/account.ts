import { z } from "zod";

const ACCOUNT_ORIGIN = "https://auth.yiming1234.cn";
const CLIENT_ID = "blog";
const SCOPE = "openid profile";
const HEADERS = { "user-agent": "my-blog" };

export const ISSUER = `${ACCOUNT_ORIGIN}/api/auth`;
export const SESSION_COOKIE = "knowledge_session";
export const SESSION_SECONDS = 30 * 24 * 60 * 60;
export const PROFILE_KEY = "account:profile";

const pendingSchema = z.object({ verifier: z.string(), next: z.string() });
const tokenSchema = z.object({ access_token: z.string() });
const userSchema = z.object({ sub: z.string(), name: z.string(), picture: z.string().nullish() });

async function read<S extends z.ZodType>(schema: S, response: Response): Promise<z.output<S>> {
  if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 200)}`);
  return schema.parse(await response.json());
}

const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

export async function authorize(env: CloudflareEnv, redirectUri: string, next: string) {
  const state = random();
  const verifier = random();
  const challenge = base64url(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  await env.KNOWLEDGE_CACHE.put(`account:pending:${state}`, JSON.stringify({ verifier, next }), {
    expirationTtl: 600,
  });
  const url = new URL(`${ISSUER}/oauth2/authorize`);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: redirectUri,
    scope: SCOPE,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

async function user(token: string) {
  const response = await fetch(`${ISSUER}/oauth2/userinfo`, {
    headers: { ...HEADERS, authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  return userSchema.parse(await response.json());
}

export async function callback(
  env: CloudflareEnv,
  redirectUri: string,
  code: string,
  state: string,
) {
  const cache = env.KNOWLEDGE_CACHE;
  const pending = pendingSchema.parse(await cache.get(`account:pending:${state}`, "json"));
  await cache.delete(`account:pending:${state}`);
  const tokens = await read(
    tokenSchema,
    await fetch(`${ISSUER}/oauth2/token`, {
      method: "POST",
      headers: { ...HEADERS, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: CLIENT_ID,
        code_verifier: pending.verifier,
      }),
    }),
  );
  const me = await user(tokens.access_token);
  if (!me || me.sub !== env.OWNER_ID) throw new Error("This account does not own this site.");
  await cache.put(PROFILE_KEY, JSON.stringify({ name: me.name, image: me.picture ?? null }));
  const session = random();
  await cache.put(`session:${session}`, "owner", { expirationTtl: SESSION_SECONDS });
  return { session, next: pending.next };
}

export const isSession = async (
  cache: { get(key: string): Promise<string | null> },
  session: string | undefined,
) => session !== undefined && (await cache.get(`session:${session}`)) === "owner";

export const endSession = (cache: KVNamespace, session: string) =>
  cache.delete(`session:${session}`);

export async function isOwner(env: CloudflareEnv, token: string) {
  const cache = env.KNOWLEDGE_CACHE;
  const key = `bearer:${base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))}`;
  const cached = await cache.get(key);
  if (cached !== null) return cached === "owner";
  const me = await user(token);
  const owner = me !== null && me.sub === env.OWNER_ID;
  await cache.put(key, owner ? "owner" : "other", { expirationTtl: 300 });
  return owner;
}
