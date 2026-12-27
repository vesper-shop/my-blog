import { useEffect, useState } from "react";

import type { PhotoReadings } from "../moment";

const bins = 64;
const sampleSize = 160;
const primaries = [
  { color: "#ef4444", weight: 0.2126 },
  { color: "#22c55e", weight: 0.7152 },
  { color: "#3b82f6", weight: 0.0722 },
];

type Tones = {
  key: string;
  readings: PhotoReadings;
  channels: { color: string; heights: number[] }[];
};

export function photoTones(pixels: DataView): Tones {
  const lights = Array.from({ length: pixels.byteLength / 4 }, (_, pixel) =>
    primaries.reduce(
      (sum, { weight }, offset) => sum + (weight * pixels.getUint8(pixel * 4 + offset)) / 255,
      0,
    ),
  );
  const channels = primaries.map(({ color }, offset) => {
    const counts = new DataView(new ArrayBuffer(bins * 4));
    for (let index = offset; index < pixels.byteLength; index += 4) {
      const bin = Math.floor((pixels.getUint8(index) * bins) / 256) * 4;
      counts.setUint32(bin, counts.getUint32(bin) + 1);
    }
    return { color, counts: Array.from({ length: bins }, (_, bin) => counts.getUint32(bin * 4)) };
  });
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const brightness = mean(lights);
  const deviation = Math.sqrt(mean(lights.map((light) => (light - brightness) ** 2)));
  const peak = Math.max(...channels.flatMap(({ counts }) => counts));
  return {
    key: brightness < 0.3 ? "Low key" : brightness > 0.7 ? "High key" : "Balanced",
    readings: [
      { label: "Brightness", share: brightness },
      { label: "Contrast", share: 2 * deviation },
      { label: "Shadows", share: mean(lights.map((light) => Number(light < 0.25))) },
      { label: "Highlights", share: mean(lights.map((light) => Number(light > 0.75))) },
    ].map(({ label, share }) => ({ label, value: `${Math.round(share * 100)}%` })),
    channels: channels.map(({ color, counts }) => ({
      color,
      heights: counts.map((count) => Math.sqrt(count / peak)),
    })),
  };
}

export function usePhotoTones(src: string) {
  const [tones, setTones] = useState<Tones | null>(null);
  useEffect(() => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const context = new OffscreenCanvas(sampleSize, sampleSize).getContext("2d");
      if (!context) throw new Error("Photo tones need a 2D canvas");
      context.drawImage(image, 0, 0, sampleSize, sampleSize);
      setTones(
        photoTones(new DataView(context.getImageData(0, 0, sampleSize, sampleSize).data.buffer)),
      );
    };
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [src]);
  return tones;
}

export const Histogram = ({ channels }: Pick<Tones, "channels">) => (
  <svg role="img" aria-label="Histogram" viewBox={`0 0 ${bins - 1} 1`} preserveAspectRatio="none">
    {channels.map(({ color, heights }) => (
      <path
        key={color}
        fill={color}
        d={`M0 1 ${heights.map((height, bin) => `L${bin} ${(1 - height).toFixed(3)}`).join(" ")} L${bins - 1} 1 Z`}
      />
    ))}
  </svg>
);
