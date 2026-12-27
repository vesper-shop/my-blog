import { expect, it } from "vite-plus/test";

import { photoTones } from "../src/render/photo-tones";

const tones = (...lights: number[]) =>
  photoTones(
    new DataView(Uint8Array.from(lights.flatMap((light) => [light, light, light, 255])).buffer),
  );

it("light of every pixel", () => {
  expect(tones(0, 0, 0, 255).readings).toEqual([
    { label: "Brightness", value: "25%" },
    { label: "Contrast", value: "87%" },
    { label: "Shadows", value: "75%" },
    { label: "Highlights", value: "25%" },
  ]);
});

it("dark, balanced and bright photos", () => {
  expect([tones(20, 40).key, tones(120, 140).key, tones(220, 240).key]).toEqual([
    "Low key",
    "Balanced",
    "High key",
  ]);
});
