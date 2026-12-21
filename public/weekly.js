export function weekly(text) {
  let headers = [],
    day;
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const d = line.match(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/i);
    const parts = [...line.matchAll(/\b(breakfast|lunch|dinner)\b/gi)];
    const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();
    if (d) day = cap(d[1]);
    if (parts.length >= 2 && !d) {
      headers = parts.map((x) => cap(x[1]));
      continue;
    }
    if (!day) continue;
    const add = (meal, dishes) => {
      const menu = dishes.replace(/^[| :–-]+|[| :–-]+$/g, "").trim();
      if (menu.length >= 3) rows.push({ day, meal, menu: menu.slice(0, 600) });
    };
    if (parts.length)
      parts.forEach((m, i) =>
        add(cap(m[1]), line.slice(m.index + m[0].length, parts[i + 1]?.index)),
      );
    else if (d && headers.length) {
      const cells = line
        .slice(d.index + d[0].length)
        .replace(/^\s*\|?\s*/, "")
        .split(/\s*\|\s*|\s{2,}/);
      if (cells.length === headers.length)
        headers.forEach((h, i) => add(h, cells[i]));
    }
  }
  return rows;
}
