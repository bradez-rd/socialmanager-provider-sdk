import type { WidgetConfiguration, WidgetInitOptions } from "../../types/src/index";

export const DEFAULT_CLOSE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" d="m6 6 12 12M18 6 6 18"/></svg>`;

export function defaultConfiguration(widgetId: string): WidgetConfiguration {
  return {
    widgetId,
    position: "bottom-left",
    HTML: "",
    CSS: "",
    SVG: "",
    theme: {
      primaryColor: "#1768DF",
      secondaryColor: "#FFFFFF",
      mode: "auto",
      fontFamily: "Arial, sans-serif",
      borderRadius: "12px"
    },
    launcher: {
      type: "svg",
      SVG: "",
      openSVG: "",
      closeSVG: "",
      size: 56,
      color: "#FFFFFF",
      background: "#1768DF",
      borderRadius: "50%",
      animation: "pulse",
      badge: true
    },
    identity: {
      cookieReference: "default",
      persistVisitor: true,
      restoreHistory: true
    },
    visitorForm: {
      enabled: true,
      fields: {
        name: { enabled: true, required: true, label: "Nombre", type: "text", maxLength: 120 },
        phone: { enabled: true, required: false, label: "Teléfono", type: "tel", maxLength: 40 }
      },
      skipForReturningVisitors: true,
      showOnFirstMessage: false,
      allowGuestChat: false,
      privacyNotice: ""
    },
    conversation: {
      welcomeMessage: "¡Hola! ¿En qué podemos ayudarte?",
      autoStart: false,
      history: true
    },
    contactOthers: {
      whatsapp: "",
      email: "",
      phone: "",
      telegram: "",
      customLinks: [],
      order: []
    },
    realtime: { enabled: true },
    notifications: { enabled: true, sound: false },
    ai: { enabled: false },
    branding: { name: "SocialManager Chat", logoUrl: "", availabilityText: "Disponible" },
    integration: { repositoryUrl: "" }
  };
}

function mergeRecord<T extends Record<string, unknown>>(base: T, patch?: Record<string, unknown>): T {
  if (!patch) return { ...base };
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const current = result[key];
    result[key] = current && value && typeof current === "object" && typeof value === "object" && !Array.isArray(current) && !Array.isArray(value)
      ? mergeRecord(current as Record<string, unknown>, value as Record<string, unknown>)
      : value;
  }
  return result as T;
}

export function mergeConfiguration(...inputs: Array<WidgetInitOptions | Partial<WidgetConfiguration> | undefined>): WidgetConfiguration {
  const widgetId = inputs.find((input) => input?.widgetId)?.widgetId;
  if (!widgetId) throw new Error("MessagingWidget.init requiere widgetId");
  let result = defaultConfiguration(widgetId);
  for (const input of inputs) {
    if (input) result = mergeRecord(result as unknown as Record<string, unknown>, input as unknown as Record<string, unknown>) as unknown as WidgetConfiguration;
  }
  const color = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const cssLength = /^\d+(?:\.\d+)?(?:px|rem|em|%)$/;
  if (result.apiBaseUrl) {
    try {
      const parsed = new URL(result.apiBaseUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("apiBaseUrl no es válido");
      }
    } catch {
      throw new Error("apiBaseUrl debe usar HTTP o HTTPS");
    }
  }
  if (!["bottom-left", "bottom-right", "top-left", "top-right"].includes(result.position)) throw new Error("position no es válido");
  if (!["auto", "light", "dark"].includes(result.theme.mode)) throw new Error("theme.mode no es válido");
  if (!color.test(result.theme.primaryColor) || !color.test(result.theme.secondaryColor)) throw new Error("Los colores de theme no son válidos");
  const trimmedFont = result.theme.fontFamily.trim();
  if (!trimmedFont || trimmedFont.length > 200 || /[;{}<>\\]/.test(trimmedFont)) throw new Error("theme.fontFamily no es válido");
  if (!cssLength.test(result.theme.borderRadius) || !cssLength.test(result.launcher.borderRadius)) throw new Error("El radio de borde no es válido");
  if (!Number.isInteger(result.launcher.size) || result.launcher.size < 36 || result.launcher.size > 96) throw new Error("launcher.size debe estar entre 36 y 96");
  if (!color.test(result.launcher.color) || !color.test(result.launcher.background)) throw new Error("Los colores del launcher no son válidos");
  if (!["none", "pulse", "bounce"].includes(result.launcher.animation)) throw new Error("launcher.animation no es válido");
  if (result.identity.cookieReference === "disabled") {
    result.identity.persistVisitor = false;
    result.identity.restoreHistory = false;
  }
  return result;
}
