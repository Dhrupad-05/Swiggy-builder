"use client";
import { useState, useEffect, useRef } from "react";
import type { Map as MapType } from "leaflet";
import { LocateFixed } from "lucide-react";
import type { Pin } from "../lib/location";

export default function PickupMap({
  initial,
  onSave,
  readonly = false,
}: {
  initial?: Pin;
  onSave?: (p: Pin) => void;
  readonly?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    instance = useRef<MapType | null>(null);
  const [point, set] = useState(initial),
    [error, fail] = useState(""),
    [locating, busy] = useState(false);
  useEffect(() => {
    let live = true;
    import("leaflet")
      .then((L) => {
        if (!live || !ref.current) return;
        const map = (instance.current = L.map(ref.current, {
          zoomControl: true,
        }).setView(
          initial ? [initial.latitude, initial.longitude] : [20.35, 85.82],
          initial ? 17 : 13,
        ));
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          referrerPolicy: "origin",
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        })
          .addTo(map)
          .on("tileerror", () => {
            if (live)
              fail("Map tiles unavailable. Check your connection or use GPS.");
          });
        const marker = L.circleMarker([0, 0], {
          radius: 10,
          color: "#fff",
          weight: 3,
          fillColor: "#f75400",
          fillOpacity: 1,
        });
        if (initial)
          marker.setLatLng([initial.latitude, initial.longitude]).addTo(map);
        if (!readonly)
          map.on("click", (e) => {
            const p = e.latlng;
            marker.setLatLng(p).addTo(map);
            set({ latitude: p.lat, longitude: p.wrap().lng });
          });
        map.on("locationfound", (e) => {
          if (!live) return;
          busy(false);
          fail("");
          map.setView(e.latlng, 18);
          marker.setLatLng(e.latlng).addTo(map);
          set({ latitude: e.latlng.lat, longitude: e.latlng.lng });
        });
        map.on("locationerror", () => {
          if (live) {
            busy(false);
            fail("Location unavailable. Tap the map to pin a pickup point.");
          }
        });
        setTimeout(() => {
          if (live) map.invalidateSize();
        }, 150);
      })
      .catch(() => fail("Map unavailable. Reload to try again."));
    return () => {
      live = false;
      instance.current?.stopLocate();
      instance.current?.remove();
      instance.current = null;
    };
  }, []);
  return (
    <div>
      <p>
        {readonly
          ? "Meet the group at this pin."
          : "Tap the map to mark a public meetup point. For delivery, choose the matching address saved in Swiggy."}
      </p>
      <div className="pinmap" aria-label="Pickup map" ref={ref} />
      {error && <small role="alert">{error}</small>}
      {point && (
        <small>
          {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
        </small>
      )}
      {!readonly && (
        <>
          <div className="row">
            <button
              type="button"
              disabled={locating}
              onClick={() => {
                if (instance.current) {
                  busy(true);
                  instance.current.locate({
                    enableHighAccuracy: true,
                    timeout: 10000,
                  });
                }
              }}
            >
              <LocateFixed size={16} />
              {locating ? "Locating…" : "Use GPS"}
            </button>
            <button
              type="button"
              onClick={() => {
                const m = instance.current;
                if (m) {
                  const latlng = m.getCenter();
                  m.fire("click", { latlng });
                }
              }}
            >
              Pin map centre
            </button>
          </div>
          <button
            className="primary"
            type="button"
            disabled={!point || locating}
            onClick={() => point && onSave?.(point)}
          >
            Use this pin
          </button>
        </>
      )}
    </div>
  );
}
