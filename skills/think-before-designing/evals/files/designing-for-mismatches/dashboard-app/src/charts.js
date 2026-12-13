// Minimal SVG bar chart used by the dashboard.
export function barChart(points, title) {
  const max = Math.max(...points.map(p => p.value));
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 400 160");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", title);
  points.forEach((p, i) => {
    const r = document.createElementNS(ns, "rect");
    r.setAttribute("x", 10 + i * 30); r.setAttribute("width", 24);
    r.setAttribute("y", 150 - (p.value / max) * 140); r.setAttribute("height", (p.value / max) * 140);
    r.setAttribute("fill", "#3b6ea5");
    svg.append(r);
  });
  return svg;
}
