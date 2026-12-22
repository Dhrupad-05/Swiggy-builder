export type MealScan = { day: string; meal: string; menu: string };
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function mealDate(date: string, day: string) {
  const selected = new Date(date + "T00:00:00Z");
  const offset = days.indexOf(day) - ((selected.getUTCDay() + 6) % 7);
  return new Date(selected.getTime() + offset * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function readMeals(text: string) {
  let day = "",
    headers: string[] = [];
  const rows: MealScan[] = [];
  for (const line of text.split(/\r?\n/)) {
    const d =
      /^\s*[|]*\s*(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/i.exec(
        line,
      );
    if (d)
      day = days.find(
        (x) => x.toLowerCase() === d[1].slice(0, 3).toLowerCase(),
      )!;
    const labels = [
      ...line.matchAll(
        /\b(break\s*fast|lunch|(?:evening\s+)?snacks?|dinner)\b/gi,
      ),
    ];
    const names = labels.map((x) =>
      /break/i.test(x[0])
        ? "Breakfast"
        : /snack/i.test(x[0])
          ? "Snacks"
          : /lunch/i.test(x[0])
            ? "Lunch"
            : "Dinner",
    );
    if (
      !d &&
      names.length > 1 &&
      line
        .replace(/break\s*fast|lunch|(?:evening\s+)?snacks?|dinner/gi, "")
        .replace(/day|meal/gi, "")
        .match(/^[\s|:/-]*$/)
    ) {
      headers = names;
      day = "";
      continue;
    }
    if (!day) continue;
    function add(meal: string, value: string) {
      const menu = value.replace(/^[\s|:–-]+|[\s|:–-]+$/g, "").trim();
      if (menu.length > 1) rows.push({ meal, day, menu });
    }
    if (labels.length)
      labels.forEach((m, i) =>
        add(names[i], line.slice(m.index! + m[0].length, labels[i + 1]?.index)),
      );
    else if (d && headers.length) {
      const values = line
        .slice(d[0].length)
        .replace(/^[\s|:–-]+|[\s|:–-]+$/g, "")
        .split(/\s*\|\s*|\s{2,}/);
      if (values.length === headers.length)
        values.forEach((v, i) => add(headers[i], v));
    }
  }
  return rows;
}
