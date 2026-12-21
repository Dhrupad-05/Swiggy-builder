import { latLngToCell, gridDisk, cellToBoundary, cellArea } from "./h3.js";
const indices = new WeakMap();
export function candidates(places, p) {
  if (!indices.has(places)) {
    const index = new Map();
    for (const x of places) {
      const id = x.point && !x.boundary ? latLngToCell(...x.point, 7) : "*";
      if (!index.has(id)) index.set(id, []);
      index.get(id).push(x);
    }
    indices.set(places, index);
  }
  return ["*", ...gridDisk(latLngToCell(...p, 7), 3)].flatMap(
    (id) => indices.get(places).get(id) || [],
  );
}
let resolution = 0;
export function grid(map, L, slot, heat) {
  const bar = slot.querySelector(".bar");
  bar.insertAdjacentHTML(
    "beforeend",
    '<select id="resolution" aria-label="Hexagon scale"><option value="0">Grid off</option>' +
      [7, 8, 9, 10, 11]
        .map((n) => '<option value="' + n + '">H3 · ' + n + "</option>")
        .join("") +
      '<option value="-1">Demand · month</option></select><small id="cellStatus"></small>',
  );
  const layer = L.layerGroup().addTo(map),
    sel = bar.querySelector("#resolution");
  function paint() {
    layer.clearLayers();
    const msg = bar.querySelector("#cellStatus");
    msg.textContent = "";
    if (!resolution) return;
    const center = map.getCenter(),
      cell = latLngToCell(center.lat, center.lng, Math.max(7, resolution));
    if (resolution === -1) {
      msg.textContent = heat.length
        ? "Opt-in external purchases · at least five contributors per cell"
        : "No eligible cells · minimum five contributors";
      for (const r of heat)
        L.polygon(cellToBoundary(r.cell), {
          weight: 1,
          color: "#f35a12",
          fillOpacity: Math.min(0.8, r.purchases / 20),
        })
          .bindTooltip(r.purchases + " purchases")
          .addTo(layer);
    } else {
      msg.textContent =
        "Centre cell · " +
        Math.round(cellArea(cell, "m2")).toLocaleString() +
        " m²";
      for (const h of gridDisk(cell, 5))
        L.polygon(cellToBoundary(h), {
          interactive: false,
          weight: 1,
          color: "#217d70",
          fillOpacity: h === cell ? 0.22 : 0.035,
        }).addTo(layer);
    }
  }
  sel.value = resolution;
  sel.onchange = () => {
    resolution = Number(sel.value);
    paint();
  };
  map.on("moveend", paint);
  paint();
}
