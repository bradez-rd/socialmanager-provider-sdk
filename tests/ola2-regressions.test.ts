import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeCss, sanitizeHtml, sanitizeSvg } from "../packages/core/src/sanitizer";
import { createIdentityStorage } from "../packages/core/src/storage";
import { defaultConfiguration, mergeConfiguration } from "../packages/core/src/config";
import { MessagingClient } from "../packages/core/src/client";
import { MessagingWidgetView } from "../packages/ui/src/widget";

describe("Ola 2 SDK security & resilience regressions", () => {
  beforeEach(() => {
    document.cookie.split(";").forEach((cookie) => {
      const name = cookie.split("=")[0]?.trim();
      if (name) {
        document.cookie = `${name}=; Max-Age=0; Path=/`;
      }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("bloquea SVG mXSS con CDATA/title/comentarios/url remota y bloquea escapes CSS", () => {
    const dirtySvg = `<svg xmlns="http://www.w3.org/2000/svg"><title><![CDATA[<img src=x onerror=alert(1)>]]></title><desc>bad</desc><path fill="url(https://evil.example/a.svg#x)" d="M0 0h1v1z"/></svg>`;
    const cleanSvg = sanitizeSvg(dirtySvg);
    expect(cleanSvg).not.toMatch(/<title|<desc|CDATA|onerror|evil\.example/i);

    const dirtyHtml = `<div onclick="x()"><!-- hidden --><a href="javascript:evil()">Ver</a></div>`;
    const cleanHtml = sanitizeHtml(dirtyHtml);
    expect(cleanHtml).not.toMatch(/onclick|javascript:|<!--/i);

    expect(sanitizeCss(`body { width: \\65xpression(1); }`)).toBe("");
    expect(sanitizeCss(`body { background: url(https://evil.example/track.png); }`)).toBe("");
    expect(sanitizeCss(`body { background-image: image-set("a.png" 1x); }`)).toBe("");
    expect(sanitizeCss(`.root { border-radius: 12px; }`)).toContain("border-radius");
  });

  it("maneja cookies corruptas con decodeURIComponent sin lanzar URIError", () => {
    document.cookie = "sm_chat_corrupt=%E0%A4%A; Path=/";
    const storage = createIdentityStorage("corrupt", "default");
    expect(storage.read()).toBeNull();
  });

  it("acepta fuentes válidas con paréntesis/comillas en mergeConfiguration pero rechaza ;{}<>\\", () => {
    const valid = mergeConfiguration({
      widgetId: "w-1",
      theme: { fontFamily: `"SF Pro Text", system-ui, sans-serif` },
    });
    expect(valid.theme.fontFamily).toContain("SF Pro Text");
    expect(() =>
      mergeConfiguration({ widgetId: "w-1", theme: { fontFamily: "Arial; body{}" } }),
    ).toThrow(/fontFamily/);
  });

  it("deshabilita el botón .send mientras onSend está pendiente y ordena enlaces no listados al final", async () => {
    let resolveSend!: () => void;
    const onSend = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSend = resolve;
        }),
    );

    const config = defaultConfiguration("w-send-lock");
    config.apiBaseUrl = "https://example.com/subpath";
    config.conversation.welcomeMessage = "";
    config.contactOthers = {
      whatsapp: "invalid",
      email: "soporte@example.com",
      phone: "",
      telegram: "https://t.me/mi_canal",
      customLinks: [],
      order: ["email"],
    };

    const view = new MessagingWidgetView(config, {
      onOpen: vi.fn(),
      onClose: vi.fn(),
      onVisitorSubmit: vi.fn(async () => undefined),
      onSend,
      onTyping: vi.fn(),
    });
    view.setVisitor({ id: "v1", name: "Ana", phone: null, returning: true });

    const shadow = document.querySelector("#socialmanager-messaging-w-send-lock")!.shadowRoot!;
    expect(shadow.querySelector(".welcome")).toBeNull();
    expect(shadow.querySelector<HTMLImageElement>(".header .logo")?.src).toBe(
      "https://example.com/subpath/api/messaging/v1/icon.png",
    );

    const links = [...shadow.querySelectorAll<HTMLAnchorElement>(".contacts a")];
    expect(links.map((a) => a.href)).toEqual([
      "mailto:soporte@example.com",
      "https://t.me/mi_canal",
    ]);

    const textarea = shadow.querySelector<HTMLTextAreaElement>("[data-message-input]")!;
    const sendBtn = shadow.querySelector<HTMLButtonElement>("[data-composer] .send")!;
    const form = shadow.querySelector<HTMLFormElement>("[data-composer]")!;

    textarea.value = "Hola mundo";
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(sendBtn.disabled).toBe(true);
    expect(textarea.disabled).toBe(true);

    // Second submit attempt while first is in flight must be ignored
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(onSend).toHaveBeenCalledTimes(1);

    resolveSend();
    await new Promise((r) => setTimeout(r, 0));
    expect(sendBtn.disabled).toBe(false);
    expect(textarea.disabled).toBe(false);
    view.destroy();
  });

  it("destroy() aborta fetch en curso con WIDGET_DESTROYED sin reintentar", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    const client = new MessagingClient({ widgetId: "w-abort", apiBaseUrl: "http://localhost:4000" });
    const req = client.loadConfiguration();
    client.destroy();

    await expect(req).rejects.toMatchObject({
      name: "MessagingApiError",
      code: "WIDGET_DESTROYED",
      status: 499,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
