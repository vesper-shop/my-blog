import { z } from "zod";

const readings = z.array(z.object({ label: z.string(), value: z.string() }));
export type PhotoReadings = z.infer<typeof readings>;

export const momentOrigin = "https://moment.kawa.ee";

export const momentPhotoSchema = z.object({
  photo: z.object({
    title: z.string(),
    description: z.string().nullable(),
    width: z.number(),
    height: z.number(),
    geo: z.object({ lat: z.number(), lng: z.number() }).nullable(),
    thumbnailUrl: z.string().startsWith("/api/photos/"),
  }),
  facts: z.object({
    place: z.string().nullable(),
    position: z.string().nullable(),
    time: z.string(),
    zone: z.string().nullable(),
    camera: z.string().nullable(),
    lens: z.string().nullable(),
    settings: readings,
    frame: z.string(),
  }),
});
export type MomentPhoto = z.infer<typeof momentPhotoSchema>;

const imageAddress = /^https:\/\/moment\.(?:kawa\.ee|you-find\.me)(\/api\/photos\/[^/]+)\/\w+$/u;

export const momentAddress = (src: string) =>
  imageAddress.test(src) ? src.replace(imageAddress, `${momentOrigin}$1`) : null;
