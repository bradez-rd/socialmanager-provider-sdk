import { describe, expect, it } from "vitest";
import { sanitizeCss, sanitizeHtml, sanitizeSvg } from "../packages/core/src/sanitizer";

describe("sanitización", () => {
  it("elimina scripts, handlers y enlaces javascript del HTML", () => {
    const result = sanitizeHtml(`<div onclick="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">Abrir</a></div>`);
    expect(result).not.toMatch(/script|onclick|javascript/i);
    expect(result).toContain("Abrir");
  });

  it("rechaza SVG con foreignObject y conserva currentColor", () => {
    expect(sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>bad</div></foreignObject></svg>`)).not.toMatch(/foreignObject/i);
    expect(sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><path d="M0 0h1v1z"/></svg>`)).not.toMatch(/onload/i);
    expect(sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M0 0h1v1z"/></svg>`)).toContain("currentColor");
  });

  it("rechaza imports y recursos remotos en CSS", () => {
    expect(sanitizeCss(`@import url("https://invalid.example/style.css");`)).toBe("");
  });
});
