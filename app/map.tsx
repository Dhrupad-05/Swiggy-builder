"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";
import { LocateFixed, Search, MapPin, GraduationCap, X } from "lucide-react";
import { hostelKey, metres, type Pin } from "../lib/location";
import streets from "../lib/kiit-map.json";
import directory from "../lib/hostels.json";

const campus: Pin = { latitude: 20.3547, longitude: 85.81965 };
type Hostel = (typeof directory.places)[number];
const names = directory.places.map((h) => ({
  ...h,
  key: hostelKey(h.name).replace("BLOCK", ""),
}));
function matches(q: string) {
  const key = hostelKey(q).replace("BLOCK", "");
  if (!key) return [];
  const direct = names.filter((h) => h.key.startsWith(key));
  if (direct.length) return direct;
  const block = key.match(/^(KP|QC)\d+/)?.[0];
  return block ? names.filter((h) => h.key === block) : [];
}
export default function PickupMap({
  initial,
  hostel = "",
  onSave,
  readonly = false,
  areas,
}: {
  initial?: Pin;
  hostel?: string;
  onSave?: (p: Pin) => void;
  readonly?: boolean;
  areas?: { points: [number, number][]; count: number }[];
}) {
  const container = useRef<HTMLDivElement>(null),
    instance = useRef<LeafletMap | null>(null);
  const [query, search] = useState(""),
    [point, select] = useState(initial),
    [error, fail] = useState(""),
    [gps, busy] = useState(false),
    [ready, loaded] = useState(false),
    [missing, tiles] = useState(false);
  const first = matches(hostel)[0];
  const [label, setLabel] = useState(
    initial ? "Selected pickup" : first?.name || "KIIT · Bhubaneswar",
  );
  const show = (p: Pin, name: string, zoom = 17) => {
    const map = instance.current;
    if (!map) return;
    map.setView([p.latitude, p.longitude], zoom, { animate: false });
    map.fire("choose", { latlng: map.getCenter(), name });
    search("");
  };
  const focus = (h: Hostel) => show(h, h.name + " · directory pin");
  useEffect(() => {
    let active = true;
    import("leaflet")
      .then((L) => {
        if (!container.current || !active) return;
        const start = initial || first || campus;
        const map = (instance.current = L.map(container.current, {
          zoomControl: false,
          attributionControl: false,
          zoomSnap: 0.5,
        }).setView(
          [start.latitude, start.longitude],
          initial ? 17 : first ? 17 : 15.5,
        ));
        L.control.zoom({ position: "bottomright" }).addTo(map);

        // Projected from OpenStreetMap data. The campus stays usable without a tile server.
        const campusBounds = L.latLngBounds([20.342, 85.809], [20.367, 85.831]);
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 2200 2667");
        svg.setAttribute("preserveAspectRatio", "none");
        svg.classList.add("kiit-streets");
        for (const type of [
          "park",
          "block",
          "road",
          "path",
          "major",
        ] as const) {
          const path = document.createElementNS(ns, "path");
          path.setAttribute("d", streets[type]);
          path.classList.add(type);
          svg.append(path);
        }
        const labels: [string, number, number, number][] = [
          ["KIIT ROAD", 1040, 1408, 4],
          ["IT PARK ROAD", 694, 748, -86],
          ["NANDANKANAN ROAD", 1660, 1770, -73],
          ["INFOCITY ROAD", 650, 2554, 0],
          ["Dutee Chand Stadium", 353, 890, 0],
        ];
        const captions = labels.map(([title, x, y, rotation]) => {
          const t = document.createElementNS(ns, "text");
          t.setAttribute(
            "transform",
            "translate(" + x + " " + y + ") rotate(" + rotation + ")",
          );
          t.textContent = title;
          svg.append(t);
          return t;
        });
        L.svgOverlay(svg, campusBounds, { interactive: false }).addTo(map);
        L.control.scale({ imperial: false, maxWidth: 85 }).addTo(map);
        const base = L.tileLayer(
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            referrerPolicy: "origin",
            maxZoom: 19,
          },
        );

        map.addControl(
          L.control
            .attribution({ prefix: false })
            .addAttribution(
              '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            ),
        );
        const updateTiles = () => {
          const local = campusBounds.contains(map.getBounds());
          if (local) {
            base.remove();
            tiles(false);
          } else if (!map.hasLayer(base)) base.addTo(map);
        };
        map.on("moveend", updateTiles);
        updateTiles();
        let success = false;
        base.on("tileload", () => {
          success = true;
          if (active) tiles(false);
        });
        base.on("tileerror", () => {
          if (active && !success) tiles(true);
        });
        const layer = L.layerGroup().addTo(map);
        const pin = L.marker([start.latitude, start.longitude], {
          keyboard: false,
          interactive: false,
          zIndexOffset: 1000,
          icon: L.divIcon({
            className: "pickup-marker",
            html: "<i></i>",
            iconSize: [34, 42],
            iconAnchor: [17, 42],
          }),
        });
        if (initial) pin.addTo(map);
        function draw() {
          layer.clearLayers();
          const ratio = 36000000 / (256 * 2 ** map.getZoom());
          for (const t of captions)
            t.setAttribute("font-size", String(Math.min(24, 10 * ratio)));
          svg.style.display = map.getZoom() < 14 ? "none" : "";

          if (map.getZoom() < 14) return;
          const occupied: { x: number; y: number }[] = [];
          const bounds = map.getBounds();
          const sorted = names
            .filter((h) => bounds.contains([h.latitude, h.longitude]))
            .sort(
              (a, b) =>
                map.distance(map.getCenter(), [a.latitude, a.longitude]) -
                map.distance(map.getCenter(), [b.latitude, b.longitude]),
            );
          for (const h of sorted) {
            const pos = L.latLng(h.latitude, h.longitude);
            const screen = map.latLngToContainerPoint(pos);
            if (
              occupied.some(
                (p) =>
                  Math.abs(p.x - screen.x) < 76 &&
                  Math.abs(p.y - screen.y) < 36,
              )
            )
              continue;
            occupied.push(screen);
            const icon = L.divIcon({
              className:
                "campus-badge " +
                (h.name.startsWith("QC") ? "queens" : "kings"),
              html: h.name
                .replace(" Block ", "")
                .replace(/ (PG HOSTEL|STAR CITY)/, ""),
              iconSize: [64, 26],
              iconAnchor: [32, -10],
            });
            const marker = L.marker(pos, {
              icon,
              title: h.name,
              interactive: !readonly,
              keyboard: !readonly,
            }).addTo(layer);
            if (!readonly) marker.on("click", () => focus(h));
          }
        }
        map.on("moveend", draw);
        if (!readonly) {
          map.on("choose", (ev: any) => {
            const p = ev.latlng.wrap();
            pin.setLatLng(p).addTo(map);
            select({ latitude: p.lat, longitude: p.lng });
            setLabel(ev.name || "Custom pickup");
            fail("");
          });
          map.on("click", (ev) => map.fire("choose", { latlng: ev.latlng }));
          map.on("locationfound", (e) => {
            if (active) {
              busy(false);
              show(
                { latitude: e.latlng.lat, longitude: e.latlng.lng },
                "Current location",
              );
            }
          });
          map.on("locationerror", () => {
            if (active) {
              busy(false);
              fail("GPS unavailable. Tap the map or search for a hostel.");
            }
          });
        }
        if (areas?.length) {
          for (const area of areas)
            L.polygon(area.points, {
              color: "#ec5616",
              weight: 2,
              fillOpacity: 0.35,
            })
              .bindTooltip(area.count + " participants", {
                permanent: true,
                direction: "center",
              })
              .addTo(map);
          map.fitBounds(
            areas.flatMap((a) => a.points),
            { padding: [16, 16], maxZoom: 16 },
          );
        }
        loaded(true);
        const resize = new ResizeObserver(() => {
          map.invalidateSize();
          draw();
        });
        resize.observe(container.current!);
        map.once("unload", () => resize.disconnect());
        draw();
      })
      .catch(() => {
        if (active) fail("Unable to load the map. Please reload.");
      });
    return () => {
      active = false;
      instance.current?.stopLocate();
      instance.current?.remove();
      instance.current = null;
    };
  }, []);
  const list = matches(query);
  const near =
    point &&
    names
      .map((h) => ({ ...h, d: metres(h, point) }))
      .sort((a, b) => a.d - b.d)[0];
  return (
    <div className="campus-map">
      {!readonly && (
        <>
          <div className="hostel-search">
            <Search size={18} />
            <input
              aria-label="Search KIIT hostels"
              placeholder="Find a KIIT hostel, e.g. KP-25D"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (list[0]) focus(list[0]);
                }
              }}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => search("")}
              >
                <X size={16} />
              </button>
            )}
            {query && (
              <div className="map-list">
                {list.length ? (
                  list.slice(0, 8).map((h) => (
                    <button key={h.name} type="button" onClick={() => focus(h)}>
                      <MapPin size={16} />
                      {h.name}
                      <small>
                        {h.key === hostelKey(query)
                          ? "KIIT"
                          : "Directory reference"}
                      </small>
                    </button>
                  ))
                ) : (
                  <small>No match. Choose a point on the map.</small>
                )}
              </div>
            )}
          </div>
          <div className="map-actions">
            <button
              type="button"
              disabled={!ready || gps}
              onClick={() => {
                busy(true);
                instance.current?.locate({
                  enableHighAccuracy: true,
                  timeout: 10000,
                });
              }}
            >
              <LocateFixed size={16} />
              {gps ? "Locating…" : "Use GPS"}
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() =>
                instance.current?.setView(
                  [campus.latitude, campus.longitude],
                  15,
                )
              }
            >
              <GraduationCap size={17} />
              KIIT
            </button>
            {first && (
              <button
                type="button"
                disabled={!ready}
                onClick={() => focus(first)}
              >
                {first.name}
              </button>
            )}
          </div>
        </>
      )}
      <div className="map-shell">
        <div className="pinmap" aria-label="Pickup map" ref={container} />
        {!readonly && <div className="map-cross" aria-hidden="true" />}
        {!ready && <div className="map-wait">Loading map…</div>}
      </div>
      {missing && (
        <small role="status">
          Street tiles unavailable. Directory markers still show hostel
          positions.
        </small>
      )}
      {error && <small role="alert">{error}</small>}
      {areas ? (
        <small>Participants per area · Public hostel locations</small>
      ) : (
        <div className="pin-info">
          <MapPin size={22} />
          <div>
            <b>{readonly ? "Group pickup point" : label}</b>
            <small>
              {readonly
                ? "Meet here at the agreed time."
                : point
                  ? (near && near.d < 500 ? "Near " + near.name + ". " : "") +
                    "Check the public gate before saving."
                  : "Tap a marker or street to set your pickup."}
            </small>
          </div>
        </div>
      )}
      {!readonly && (
        <>
          <div className="map-save">
            <button
              type="button"
              disabled={!ready}
              onClick={() => {
                const p = instance.current?.getCenter();
                if (p)
                  show(
                    { latitude: p.lat, longitude: p.lng },
                    "Map centre",
                    instance.current!.getZoom(),
                  );
              }}
            >
              Pin map centre
            </button>
            <button
              className="primary"
              type="button"
              disabled={!point || gps}
              onClick={() => point && onSave?.(point)}
            >
              Use this pin
            </button>
          </div>
          <small className="map-note">
            Hostel markers are approximate. Swiggy delivers to your saved
            address.
          </small>
        </>
      )}
    </div>
  );
}
