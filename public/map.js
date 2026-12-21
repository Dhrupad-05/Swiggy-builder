let previous,
  tiles = false,
  kind = "";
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
    const L = window.L,
      center =
        fix?.point ||
        selected?.point ||
        places.find((p) => p.campus === selected?.campus && p.point)?.point;
    slot.innerHTML =
      '<div class="bar"><button id="centerMap">Recenter</button><select aria-label="Layers" id="layers"><option value="">All places</option>' +
      [...new Set(places.map((x) => x.kind))]
        .map((k) => "<option>" + esc(k) + "</option>")
        .join("") +
      '</select><label><input type="checkbox" id="streets"> Load streets · shares map area with OSM</label></div><div id="atlas"></div><aside id="info">Choose a marker or tap to drop a search pin. Directory pins are approximate.</aside>';
    const el = (id) => slot.querySelector("#" + id);
    const map = (previous = L.map(el("atlas"), {
      minZoom: 2,
      maxZoom: 19,
    }).setView(center || [0, 0], center ? 15 : 2));
    const base = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
    });
    base.on(
      "tileerror",
      () =>
        (el("info").textContent =
          "Street layer unavailable. Directory pins still work."),
    );
    el("streets").checked = tiles;
    if (tiles) base.addTo(map);
    el("streets").onchange = (e) => {
      tiles = e.target.checked;
      if (tiles) base.addTo(map);
      else base.remove();
    };
    el("centerMap").onclick = () =>
      map.setView(center || [0, 0], center ? 15 : 2);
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
        const first = items[0],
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
      "Interactive layer unavailable. Use the directory or coordinates below.";
  }
}
