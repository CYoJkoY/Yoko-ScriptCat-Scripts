export function createUiIcon(
  name: "file" | "eye" | "close" | "bolt" | "minus" | "plus",
  size = 14,
): SVGSVGElement {
  const paths = {
    file: [
      "M13 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5z",
      "M13 3.5v4a2 2 0 0 0 2 2h4",
      "M9 13h6M9 16.5h4",
    ],
    eye: [
      "M3 12c2.2-3.5 5.2-5.5 9-5.5s6.8 2 9 5.5c-2.2 3.5-5.2 5.5-9 5.5S5.2 15.5 3 12z",
      "M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
    ],
    close: ["M7 7l10 10M17 7L7 17"],
    bolt: ["M13.5 3.5L5 13h6l-.5 7.5L19 11h-6z"],
    minus: ["M5 12h14"],
    plus: ["M12 5v14M5 12h14"],
  };

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");

  for (const pathData of paths[name] || []) {
    const path = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "path",
    );
    path.setAttribute("d", pathData);
    svg.appendChild(path);
  }

  return svg;
}
