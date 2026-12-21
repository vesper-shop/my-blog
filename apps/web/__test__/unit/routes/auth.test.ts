import { beforeEach, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { ISSUER, PROFILE_KEY, SESSION_COOKIE } from "@/auth/account";
import { isOwnerRequest } from "@/auth/owner";
import { Route as callback } from "@/routes/api/auth/callback";
import { Route as session } from "@/routes/api/auth/session";
import { Route as signIn } from "@/routes/api/auth/sign-in";
import { Route as signOut } from "@/routes/api/auth/sign-out";
import { call } from "./call";

const state = vi.hoisted(() => {
  const stored = new Map<string, string>();
  return {
    stored,
    cookie: vi.fn<() => string | undefined>(),
    kv: {
      get: async (key: string, type?: string) => {
        const value = stored.get(key);
        if (value === undefined) return null;
        return type === "json" ? JSON.parse(value) : value;
      },
      put: async (key: string, value: string) => void stored.set(key, value),
      delete: async (key: string) => void stored.delete(key),
    },
  };
});
vi.mock("cloudflare:workers", () => ({
  env: { KNOWLEDGE_CACHE: state.kv, OWNER_ID: "owner" },
}));
vi.mock("@tanstack/react-start/server", () => ({ getCookie: state.cookie }));

const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  state.stored.clear();
  state.cookie.mockReset();
  fetcher.mockReset();
  vi.stubGlobal("fetch", fetcher);
});

async function start(next: string) {
  const response = await call(signIn, "GET", `/api/auth/sign-in?next=${encodeURIComponent(next)}`);
  expect(response.status).toBe(302);
  return new URL(`${response.headers.get("location")}`);
}

const finish = (target: URL) =>
  call(callback, "GET", `/api/auth/callback?code=code&state=${target.searchParams.get("state")}`);

function account(sub: string) {
  fetcher.mockImplementation(async (url) =>
    url === `${ISSUER}/oauth2/token`
      ? Response.json({ access_token: "access" })
      : Response.json({ sub, name: "Owner" }),
  );
}

it("sign in and out", async () => {
  account("owner");
  const target = await start("/articles/new");
  expect(`${target.origin}${target.pathname}`).toBe(`${ISSUER}/oauth2/authorize`);
  expect(target.searchParams.get("code_challenge_method")).toBe("S256");
  expect(target.searchParams.get("redirect_uri")).toBe("https://blog.kawa.ee/api/auth/callback");

  const signedIn = await finish(target);
  expect(signedIn.status).toBe(302);
  expect(signedIn.headers.get("location")).toBe("/articles/new");
  const cookie = `${signedIn.headers.get("set-cookie")}`;
  expect(cookie).toMatch(/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000$/u);

  const [[, exchange]] = z
    .tuple([z.tuple([z.string(), z.object({ body: z.instanceof(URLSearchParams) })])])
    .rest(z.any())
    .parse(fetcher.mock.calls);
  const verifier = exchange.body.get("code_verifier");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${verifier}`));
  expect(target.searchParams.get("code_challenge")).toBe(Buffer.from(digest).toString("base64url"));

  state.cookie.mockReturnValue(cookie.slice(`${SESSION_COOKIE}=`.length, cookie.indexOf(";")));
  expect(await (await call(session, "GET", "/api/auth/session")).json()).toEqual({
    owner: true,
    profile: { name: "Owner", image: null },
  });
  const request = new Request("https://blog.kawa.ee/api/tags");
  expect(await isOwnerRequest(request)).toBe(true);

  const signedOut = await call(signOut, "POST", "/api/auth/sign-out");
  expect(signedOut.headers.get("set-cookie")).toContain("Max-Age=0");
  expect(await (await call(session, "GET", "/api/auth/session")).json()).toEqual({
    owner: false,
    profile: null,
  });
  expect(await isOwnerRequest(request)).toBe(false);
});

it.each(["https://evil.example", "//evil.example", ""])("foreign redirect: %s", async (next) => {
  account("owner");
  expect((await finish(await start(next))).headers.get("location")).toBe("/");
});

it("refused sign-in", async () => {
  account("someone");
  const target = await start("/");
  await expect(finish(target)).rejects.toThrow("does not own this site");
  await expect(finish(target)).rejects.toThrow();

  fetcher.mockResolvedValue(new Response("invalid_grant", { status: 400 }));
  await expect(finish(await start("/"))).rejects.toThrow("400 invalid_grant");

  fetcher
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  await expect(finish(await start("/"))).rejects.toThrow("does not own this site");

  expect(state.stored.has(PROFILE_KEY)).toBe(false);
  expect([...state.stored.keys()].filter((key) => key.startsWith("session:"))).toEqual([]);
});

it("missing code", async () => {
  const denied = await call(callback, "GET", "/api/auth/callback?error=access_denied");
  expect(denied.status).toBe(400);
  expect(await denied.text()).toBe("access_denied");
  expect(await (await call(callback, "GET", "/api/auth/callback?code=x")).text()).toBe(
    "Missing code.",
  );
});

it("authorization header over session", async () => {
  state.stored.set("session:good", "owner");
  state.cookie.mockReturnValue("good");
  const headers = { authorization: "Basic owner" };
  expect(await isOwnerRequest(new Request("https://blog.kawa.ee/", { headers }))).toBe(false);
});
