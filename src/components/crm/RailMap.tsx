"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { mapImageSrc, mapLink } from "@/lib/maps";

/**
 * Map for the left rail (company and contact pages). Shows a map picture when the Google key is set up; if it's
 * missing or the picture fails to load, only the address shows (no error). The address always opens Google Maps.
 */
export function RailMap({ address, label }: { address: string; label?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "failed">("loading");
  const img = useRef<HTMLImageElement>(null);
  // The picture can finish (or fail) before the page is interactive, so check it once on mount too.
  useEffect(() => {
    const el = img.current;
    if (el?.complete) setState(el.naturalWidth > 0 ? "ok" : "failed");
  }, [address]);
  if (!address) return null;
  return (
    <div className="rec-map">
      {state !== "failed" && (
        // eslint-disable-next-line @next/next/no-img-element -- a server-proxied map picture, not a static asset
        <img ref={img} className="rec-map-img" src={mapImageSrc(address)} alt="" aria-hidden={state !== "ok"} hidden={state !== "ok"}
          onLoad={() => setState("ok")} onError={() => setState("failed")} />
      )}
      <a className="rec-map-a" href={mapLink(address)} target="_blank" rel="noreferrer" title="Open In Maps">
        <Icon name="pin" size={15} /><span>{label ? <><b>{label}</b> · </> : null}{address}</span>
      </a>
    </div>
  );
}
