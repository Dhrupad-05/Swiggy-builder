let previous,
  tiles = localStorage.getItem("campusStreets") !== "off",
  kind = "";
function streets(map, L, slot) {
  const control = slot.querySelector("#streets");
  const feedback = slot.querySelector("#streetStatus");
  const base = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
    maxZoom: 19,
    updateWhenIdle: true,
    referrerPolicy: "strict-origin",
  });
  base.on("tileerror", () => {
    if (tiles)
      feedback.textContent =
        "Street tiles unavailable. Check your connection or use the campus pins.";
  });
  base.on("tileload", () => {
    if (tiles) feedback.textContent = "";
  });
  const toggle = () => {
    control.checked = tiles;
    if (tiles) {
      feedback.textContent = "Loading streets…";
      base.addTo(map);
    } else {
      base.remove();
      feedback.textContent = "Streets hidden. Showing directory pins only.";
    }
  };
  control.onchange = () => {
    tiles = control.checked;
    localStorage.setItem("campusStreets", tiles ? "on" : "off");
    toggle();
  };
  toggle();
}
const toggleHTML =
  '<label class="streets"><input id="streets" type="checkbox"> Streets · shares map area with OSM</label><small id="streetStatus" role="status"></small>';
function overview(L, places, selected) {
  if (selected?.point) return selected.point;
  const points = places
    .filter(
      (x) => x.campus === selected?.campus && x.kind === "hostel" && x.point,
    )
    .map((x) => x.point);
  if (!points.length) return null;
  const center = L.latLngBounds(points).getCenter();
  return [center.lat, center.lng];
}
function messMap(slot, L, places, selected, esc) {
  const center = overview(L, places, selected);
  const confirmed = !!selected?.point;
  slot.innerHTML =
    '<div class="mapHeading"><span><b>' +
    esc(selected?.name || "Campus") +
    "</b> · " +
    (confirmed ? "Hostel location" : "Select your block for a precise pin") +
    '</span><button data-do="expandMap">Campus Map ↗</button></div><div id="mealMap" aria-label="Hostel and nearby campus dining"></div><div class="mapLegend"><span>Hostels</span><span>Cafeterias</span>' +
    toggleHTML +
    "</div>";
  if (!center) {
    slot.querySelector("#mealMap").textContent =
      "Choose a hostel with a known location.";
    return;
  }
  const map = (previous = L.map(slot.querySelector("#mealMap"), {
    minZoom: 2,
    maxZoom: 19,
    scrollWheelZoom: false,
  }).setView(center, confirmed ? 17 : 15));
  streets(map, L, slot);
  for (const p of places) {
    if (
      !p.point ||
      p.campus !== selected.campus ||
      !["hostel", "cafeteria", "mess"].includes(p.kind)
    )
      continue;
    const chosen = p.id === selected.id;
    const dot = L.circleMarker(p.point, {
      radius: chosen ? 10 : 5,
      color: "white",
      weight: 2,
      fillOpacity: 1,
      fillColor: chosen
        ? "#e64d08"
        : p.kind === "hostel"
          ? "#263e37"
          : "#087d66",
    }).addTo(map);
    dot.bindTooltip(esc(p.name), {
      permanent: chosen,
      direction: "top",
      offset: [0, -8],
    });
    if (chosen) dot.bringToFront();
    dot.on("click", () => dot.openTooltip());
  }
}
export function mount(
  slot,
  places,
  selected,
  fix,
  choose,
  esc,
  extras = () => {},
) {
  previous?.remove();
  previous = null;
  if (!slot) return;
  try {
    const L = window.L;
    if (slot.id === "messMap") return messMap(slot, L, places, selected, esc);
    const center =
      fix?.point ||
      overview(L, places, selected) ||
      places.find((p) => p.campus === selected?.campus && p.point)?.point;
    slot.innerHTML =
      '<div class="bar"><button id="centerMap">Recenter</button><select aria-label="Layers" id="layers"><option value="">All places</option>' +
      [...new Set(places.map((x) => x.kind))]
        .map((k) => "<option>" + esc(k) + "</option>")
        .join("") +
      "</select>" +
      toggleHTML +
      '</div><div id="atlas" aria-label="Interactive campus map"></div><aside id="info">Choose a marker or tap to drop a search pin. Directory pins are approximate.</aside>';
    const el = (id) => slot.querySelector("#" + id);
    const map = (previous = L.map(el("atlas"), {
      minZoom: 2,
      maxZoom: 19,
    }).setView(
      center || [0, 0],
      center ? (fix || selected?.point ? 17 : 15) : 2,
    ));
    streets(map, L, slot);
    L.control.scale({ imperial: false }).addTo(map);
    el("centerMap").onclick = () =>
      map.setView(
        center || [0, 0],
        center ? (fix || selected?.point ? 17 : 15) : 2,
      );
    const group = L.layerGroup().addTo(map);
    function render() {
      group.clearLayers();
      const cells = new Map();
      for (const p of places) {
        if (kind && p.kind !== kind) continue;
        if (p.boundary)
          L.polygon(p.boundary, {
            color: p.kind === "restricted" ? "#cf3344" : "#16755b",
            weight: 2,
          })
            .bindTooltip(esc(p.name))
            .addTo(group);
        if (!p.point) continue;
        const pt = map.project(p.point),
          key = Math.round(pt.x / 36) + "/" + Math.round(pt.y / 36);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(p);
      }
      for (const items of cells.values()) {
        const first = items.includes(selected) ? selected : items[0],
          multi = items.length > 1;
        const marker = L.marker(first.point, {
          title: items.map((x) => x.name).join(", "),
          icon: L.divIcon({
            className: "dot " + (items.includes(selected) ? "chosen" : ""),
            iconSize: [32, 32],
            html: multi ? String(items.length) : esc(first.name.slice(0, 2)),
          }),
        }).addTo(group);
        marker.on("click", () => {
          if (multi && map.getZoom() < 18)
            map.setView(first.point, map.getZoom() + 2);
          el("info").innerHTML = items
            .map(
              (x) =>
                '<div class="row"><span>' +
                esc(x.name) +
                " · " +
                esc(x.precision || "Swiggy") +
                " " +
                esc(x.detail || "") +
                "</span>" +
                (x.kind === "hostel"
                  ? '<button data-do="destination:' + x.id + '">Choose</button>'
                  : "") +
                "</div>",
            )
            .join("");
        });
      }
    }
    if (![...el("layers").options].some((x) => x.value === kind)) kind = "";
    el("layers").value = kind;
    el("layers").onchange = (e) => {
      kind = e.target.value;
      render();
    };
    map.on("zoomend", render);
    render();
    if (fix)
      L.circleMarker(fix.point, { radius: 10, fillOpacity: 0.8 }).addTo(map);
    map.on("click", ({ latlng: p }) => choose([p.lat, p.lng]));
    extras(map, L, slot);
  } catch (e) {
    slot.textContent =
      "Interactive layer unavailable. Use the campus directory.";
  }
}
