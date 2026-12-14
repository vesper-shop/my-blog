const explorer = "http://127.0.0.1:8787/cdn-cgi/local/explorer/api";
const namespace = "00000000000000000000000000000001";
const bucket = "my-blog-test";

async function send(path: string, init: RequestInit) {
  const response = await fetch(`${explorer}${path}`, init);
  if (!response.ok)
    throw new Error(`Local storage ${init.method} ${path} failed: ${response.status}`);
  return response;
}

export async function putCache(key: string, value: string, expirationTtl: number) {
  await send(
    `/storage/kv/namespaces/${namespace}/values/${encodeURIComponent(key)}?expiration_ttl=${expirationTtl}`,
    { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: value },
  );
}

export async function putObject(key: string, body: string, contentHash?: string) {
  await send(`/r2/buckets/${bucket}/objects/${encodeURIComponent(key)}`, {
    method: "PUT",
    headers: contentHash ? { "cf-r2-custom-metadata": JSON.stringify({ contentHash }) } : {},
    body,
  });
}

export async function getObject(key: string) {
  const response = await fetch(
    `${explorer}/r2/buckets/${bucket}/objects/${encodeURIComponent(key)}`,
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Local storage GET ${key} failed: ${response.status}`);
  return response.json();
}
