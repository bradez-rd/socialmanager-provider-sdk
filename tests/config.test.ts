import { describe, expect, it } from "vitest";
import { mergeConfiguration } from "../packages/core/src/config";

describe("mergeConfiguration", () => {
  it("conserva defaults y aplica opciones anidadas", () => {
    const config = mergeConfiguration({
      widgetId: "widget-real",
      position: "bottom-right",
      theme: { primaryColor: "#123456" }
    });
    expect(config.widgetId).toBe("widget-real");
    expect(config.position).toBe("bottom-right");
    expect(config.theme.primaryColor).toBe("#123456");
    expect(config.theme.secondaryColor).toBe("#FFFFFF");
  });

  it("rechaza tamaños de launcher fuera de contrato", () => {
    expect(() => mergeConfiguration({ widgetId: "widget-real", launcher: { size: 120 } })).toThrow(/launcher\.size/);
  });

  it("bloquea inyección CSS estructural y normaliza el modo sin cookies", () => {
    expect(() => mergeConfiguration({ widgetId: "widget-real", theme: { fontFamily: "Arial;}</style>" } })).toThrow(/fontFamily/);
    const config = mergeConfiguration({ widgetId: "widget-real", identity: { cookieReference: "disabled" } });
    expect(config.identity.persistVisitor).toBe(false);
    expect(config.identity.restoreHistory).toBe(false);
  });
});
