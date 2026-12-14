import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeAll, expect, it, vi } from "vite-plus/test";

import { isOwner, ISSUER } from "@/auth/account";

const { publicKey, privateKey } = await generateKeyPair("ES256");
const jwks = { keys: [{ ...(await exportJWK(publicKey)), alg: "ES256", kid: "test" }] };

beforeAll(() => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit) => {
    const request = new Request(input, init);
    return request.url === `${ISSUER}/jwks`
      ? Response.json(jwks)
      : new Response(null, { status: 404 });
  });
});

afterEach(() => vi.clearAllMocks());

const sign = (sub: string, audience: string) =>
  new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: "test" })
    .setIssuer(ISSUER)
    .setSubject(sub)
    .setAudience(audience)
    .setExpirationTime("5m")
    .sign(privateKey);

it("accepts only the owner's JWT for this site", async () => {
  expect(await isOwner("owner", await sign("owner", "https://blog.kawa.ee"))).toBe(true);
  expect(await isOwner("owner", await sign("other", "https://blog.kawa.ee"))).toBe(false);
  expect(await isOwner("owner", await sign("owner", "https://memos.kawa.ee"))).toBe(false);
  expect(await isOwner("owner", "not-a-jwt")).toBe(false);
  expect(await isOwner("owner", "mat_personal")).toBe(false);
});
