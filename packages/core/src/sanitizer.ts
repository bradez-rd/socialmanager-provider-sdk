const allowedSvgTags = new Set(["svg", "g", "path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "defs", "lineargradient", "radialgradient", "stop", "clippath", "mask"]);
const allowedHtmlTags = new Set(["div", "span", "p", "strong", "em", "small", "br", "a", "ul", "ol", "li", "section", "header", "footer"]);
const globalAttributes = new Set(["class", "id", "title", "role", "aria-label", "aria-live", "aria-hidden"]);
const svgAttributes = new Set(["viewbox", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "x2", "y1", "y2", "width", "height", "points", "transform", "opacity", "offset", "stop-color", "stop-opacity", "xmlns"]);

function stripUnsafeNodes(node: Node): void {
  for (const child of [...node.childNodes]) {
    if (
      child.nodeType === 4 || // CDATA_SECTION_NODE
      child.nodeType === 7 || // PROCESSING_INSTRUCTION_NODE
      child.nodeType === 8    // COMMENT_NODE
    ) {
      child.parentNode?.removeChild(child);
      continue;
    }
    stripUnsafeNodes(child);
  }
}

function sanitizeTree(root: Element, allowedTags: Set<string>, svgMode: boolean): void {
  stripUnsafeNodes(root);
  for (const element of [root, ...root.querySelectorAll("*")]) {
    const tag = element.tagName.toLowerCase();
    if (!allowedTags.has(tag)) {
      element.remove();
      continue;
    }
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      const allowed = globalAttributes.has(name)
        || (svgMode && svgAttributes.has(name))
        || (!svgMode && tag === "a" && name === "href");
      const unsafeSvgRef = svgMode && (
        name === "href" ||
        name === "xlink:href" ||
        /\burl\s*\(\s*['"]?\s*(?!#)/i.test(value) ||
        (name === "xmlns" && value !== "http://www.w3.org/2000/svg")
      );
      const unsafeUrl = /^(?:javascript|data|vbscript):/i.test(value) || (/^https?:/i.test(value) && svgMode);
      if (!allowed || name.startsWith("on") || unsafeUrl || unsafeSvgRef || name === "style" || name === "src") {
        element.removeAttribute(attribute.name);
      }
    }
    if (!svgMode && tag === "a") {
      const href = element.getAttribute("href") ?? "";
      try {
        const protocol = new URL(href, window.location.href).protocol;
        if (!["https:", "http:", "mailto:", "tel:"].includes(protocol)) element.removeAttribute("href");
      } catch {
        element.removeAttribute("href");
      }
      element.setAttribute("rel", "noopener noreferrer");
    }
  }
}

export function sanitizeSvg(value: string): string {
  if (!value.trim()) return "";
  const preCleaned = value.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>/gi, "");
  const documentValue = new DOMParser().parseFromString(preCleaned, "image/svg+xml");
  if (documentValue.querySelector("parsererror") || documentValue.documentElement.tagName.toLowerCase() !== "svg") return "";
  sanitizeTree(documentValue.documentElement, allowedSvgTags, true);
  return new XMLSerializer().serializeToString(documentValue.documentElement);
}

export function sanitizeHtml(value: string): string {
  if (!value.trim()) return "";
  const preCleaned = value.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/gi, "");
  const documentValue = new DOMParser().parseFromString(`<div>${preCleaned}</div>`, "text/html");
  const root = documentValue.body.firstElementChild;
  if (!root) return "";
  sanitizeTree(root, allowedHtmlTags, false);
  return root.innerHTML;
}

function normalizeCssForInspection(value: string): string {
  return value
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/\\([^\r\n\f0-9a-fA-F])/g, "$1");
}

export function sanitizeCss(value: string): string {
  if (!value.trim()) return "";
  const normalized = normalizeCssForInspection(value);
  if (
    /@(?:import|charset|namespace)|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:|behavior\s*:|-moz-binding|image-set\s*\(|<\s*\/?\s*style|url\s*\(\s*['"]?\s*(?!#)/i.test(
      normalized,
    )
  ) {
    return "";
  }
  return value.slice(0, 50_000);
}

export function safeContactUrl(value: string): string | null {
  try {
    const url = new URL(value, window.location.href);
    return ["https:", "http:", "mailto:", "tel:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function safeImageUrl(value: string): string | null {
  try {
    const url = new URL(value, window.location.href);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
