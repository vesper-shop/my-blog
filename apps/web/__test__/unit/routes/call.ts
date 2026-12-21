import { z } from "zod";

type Handler = (context: {
  request: Request;
  params: Record<string, string>;
}) => Response | Promise<Response>;

const optionsSchema = z.object({
  server: z.object({
    handlers: z.record(
      z.string(),
      z.custom<Handler>((value) => typeof value === "function"),
    ),
  }),
});

export async function call(
  route: { options: object },
  method: string,
  url: string,
  init: RequestInit = {},
  params: Record<string, string> = {},
) {
  const { handlers } = optionsSchema.parse(route.options).server;
  const handler = handlers[method] || handlers.ANY;
  if (!handler) throw new Error(`No ${method} handler`);
  return handler({
    request: new Request(new URL(url, "https://blog.kawa.ee"), { ...init, method }),
    params,
  });
}
