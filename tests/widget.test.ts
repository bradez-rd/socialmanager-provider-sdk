import { describe, expect, it, vi } from "vitest";
import { defaultConfiguration } from "../packages/core/src/config";
import { MessagingWidgetView } from "../packages/ui/src/widget";

describe("MessagingWidgetView", () => {
  it("muestra el icono nuevo de Chat Web en el lanzador y la cabecera", () => {
    const config = defaultConfiguration("widget-icon");
    config.apiBaseUrl = "https://socialmanager.bradezrd.com";
    const view = new MessagingWidgetView(config, {
      onOpen: vi.fn(),
      onClose: vi.fn(),
      onVisitorSubmit: vi.fn(async () => undefined),
      onSend: vi.fn(async () => undefined),
      onTyping: vi.fn(),
    });
    const shadow = document.querySelector("#socialmanager-messaging-widget-icon")!.shadowRoot!;
    expect(shadow.host.getAttribute("data-socialmanager-position")).toBe(config.position);
    expect(shadow.querySelector<HTMLImageElement>("[data-launcher] .open-icon img")?.src)
      .toBe("https://socialmanager.bradezrd.com/api/messaging/v1/icon.png");
    expect(shadow.querySelector<HTMLImageElement>(".header .logo")?.src)
      .toBe("https://socialmanager.bradezrd.com/api/messaging/v1/icon.png");
    view.destroy();
    expect(document.querySelector("[data-socialmanager-position]")).toBeNull();
  });

  it("aísla estilos en Shadow DOM y elimina SVG peligroso", () => {
    const config = defaultConfiguration("widget-real");
    config.launcher.SVG = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><path fill="currentColor" d="M0 0h1v1z"/></svg>`;
    const view = new MessagingWidgetView(config, {
      onOpen: vi.fn(),
      onClose: vi.fn(),
      onVisitorSubmit: vi.fn(async () => undefined),
      onSend: vi.fn(async () => undefined),
      onTyping: vi.fn()
    });
    const host = document.querySelector(`#socialmanager-messaging-widget-real`)!;
    expect(host.shadowRoot).not.toBeNull();
    expect(host.shadowRoot!.innerHTML).not.toMatch(/<script/i);
    expect(host.shadowRoot!.querySelector("[data-launcher] .open-icon img")).toBeNull();
    view.destroy();
  });

  it("difiere el formulario hasta el primer mensaje cuando se configura", () => {
    const config = defaultConfiguration("widget-deferred");
    config.visitorForm.showOnFirstMessage = true;
    const view = new MessagingWidgetView(config, {
      onOpen: vi.fn(),
      onClose: vi.fn(),
      onVisitorSubmit: vi.fn(async () => undefined),
      onSend: vi.fn(async () => undefined),
      onTyping: vi.fn(),
    });
    view.setVisitor(null);
    const host = document.querySelector(`#socialmanager-messaging-widget-deferred`)!;
    const form = host.shadowRoot!.querySelector<HTMLFormElement>("[data-visitor-form]")!;
    const composer = host.shadowRoot!.querySelector<HTMLElement>("[data-composer]")!;
    expect(form.hidden).toBe(true);
    expect(composer.dataset.active).toBe("true");
    view.requestVisitorDetails();
    expect(form.hidden).toBe(false);
    expect(composer.dataset.active).toBe("false");
    view.destroy();
  });
});
