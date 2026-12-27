import { useEffect, useState, type ReactNode } from "react";

import { Aperture, Clock, Contrast, MapPin, Scaling, type LucideIcon } from "@my-blog/ui/icons";

import { momentPhotoSchema, type MomentPhoto, type PhotoReadings } from "../moment";
import type { ArticleImage } from "../types";
import { Histogram, usePhotoTones } from "./photo-tones";

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt>
        <Icon aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

const Readings = ({ readings }: { readings: PhotoReadings }) => (
  <span className="image-viewer-readings">
    {readings.map(({ label, value }) => (
      <span key={label}>
        <small>{label}</small>
        {value}
      </span>
    ))}
  </span>
);

export function PhotoDetails({ image: { address, caption } }: { image: ArticleImage }) {
  const [details, setDetails] = useState<MomentPhoto | null>(null);
  useEffect(() => {
    if (address === null) return;
    let current = true;
    void fetch(address).then(async (response) => {
      if (!response.ok) return;
      const loaded = momentPhotoSchema.parse(await response.json());
      if (current) setDetails(loaded);
    });
    return () => {
      current = false;
    };
  }, [address]);
  const title = caption === "" && details ? details.photo.title : caption;
  return (
    <div className="image-viewer-details">
      <header>
        {title !== "" && <h2>{title}</h2>}
        {details && details.photo.description !== null && <p>{details.photo.description}</p>}
      </header>
      {address !== null && details && <PhotoFacts address={address} {...details} />}
    </div>
  );
}

function PhotoFacts({
  address,
  photo: { geo, width, height },
  facts,
}: MomentPhoto & { address: string }) {
  const tones = usePhotoTones(`${address}/thumb`);
  return (
    <dl lang="en">
      {(facts.place !== null || facts.position !== null) && (
        <Fact icon={MapPin} label="Place">
          {facts.place}
          <small>{facts.position}</small>
          {geo && (
            <a
              className="image-viewer-map"
              href={`https://www.google.com/maps/search/?api=1&query=${geo.lat},${geo.lng}`}
              target="_blank"
              rel="noopener"
              aria-label="Open in Google Maps"
            >
              <img src={`${address}/map/light`} alt="" loading="lazy" />
              <img src={`${address}/map/dark`} alt="" loading="lazy" />
            </a>
          )}
        </Fact>
      )}
      <Fact icon={Clock} label="Date">
        {facts.time}
        <small>{facts.zone}</small>
      </Fact>
      {(facts.camera !== null || facts.settings.length > 0) && (
        <Fact icon={Aperture} label="Camera">
          {facts.camera}
          <small>{facts.lens}</small>
          <Readings readings={facts.settings} />
        </Fact>
      )}
      <Fact icon={Scaling} label="Image">
        {`${width} × ${height}`}
        <small>{facts.frame}</small>
      </Fact>
      <Fact icon={Contrast} label="Tones">
        <div className="image-viewer-tones">
          {tones && (
            <>
              {tones.key}
              <Readings readings={tones.readings} />
              <Histogram channels={tones.channels} />
            </>
          )}
        </div>
      </Fact>
    </dl>
  );
}
