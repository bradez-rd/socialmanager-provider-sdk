import type { Conversation, Message, Visitor, WidgetConfiguration } from "../../types/src/index";
import { DEFAULT_CLOSE_SVG } from "../../core/src/config";
import { safeContactUrl, safeImageUrl, sanitizeCss, sanitizeHtml, sanitizeSvg } from "../../core/src/sanitizer";

// Reserve a high layer for the embedded widget on third-party pages.
const DEFAULT_WIDGET_Z_INDEX = 2_147_483_000;

export type WidgetActions = {
  onOpen: () => void;
  onClose: () => void;
  onVisitorSubmit: (input: { name?: string; phone?: string; fields?: Record<string, string> }) => Promise<void>;
  onSend: (body: string) => Promise<void>;
  onTyping: (active: boolean) => void;
};

export class MessagingWidgetView {
  private readonly host: HTMLDivElement;
  private readonly shadow: ShadowRoot;
  private readonly launcher: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly form: HTMLFormElement;
  private readonly messages: HTMLElement;
  private readonly composer: HTMLFormElement;
  private readonly textarea: HTMLTextAreaElement;
  private readonly sendButton: HTMLButtonElement;
  private readonly badge: HTMLElement;
  private readonly connection: HTMLElement;
  private readonly actions: WidgetActions;
  private config: WidgetConfiguration;
  private visitor: Visitor | null = null;
  private conversation: Conversation | null = null;
  private openState = false;
  private sending = false;
  private typingTimer: number | null = null;
  private focusTimer: number | null = null;

  constructor(config: WidgetConfiguration, actions: WidgetActions) {
    this.config = config;
    this.actions = actions;
    this.host = document.createElement("div");
    this.host.id = `socialmanager-messaging-${config.widgetId}`;
    this.host.dataset.socialmanagerPosition = config.position;
    this.host.dataset.themeMode = config.theme.mode;
    this.shadow = this.host.attachShadow({ mode: "open" });
    this.shadow.innerHTML = this.template();
    document.body.appendChild(this.host);
    this.launcher = this.required<HTMLButtonElement>("[data-launcher]");
    this.panel = this.required<HTMLElement>("[data-panel]");
    this.form = this.required<HTMLFormElement>("[data-visitor-form]");
    this.messages = this.required<HTMLElement>("[data-messages]");
    this.composer = this.required<HTMLFormElement>("[data-composer]");
    this.textarea = this.required<HTMLTextAreaElement>("[data-message-input]");
    this.sendButton = this.required<HTMLButtonElement>("[data-composer] .send");
    this.badge = this.required<HTMLElement>("[data-badge]");
    this.connection = this.required<HTMLElement>("[data-connection]");
    this.bind();
  }

  private required<T extends Element>(selector: string): T {
    const element = this.shadow.querySelector<T>(selector);
    if (!element) throw new Error(`No se encontró ${selector}`);
    return element;
  }

  private template(): string {
    const { config } = this;
    const position = config.position;
    const vertical = position.startsWith("top") ? "top" : "bottom";
    const horizontal = position.endsWith("right") ? "right" : "left";
    const animation = config.launcher.animation === "none" ? "" : `sm-${config.launcher.animation}`;
    const launcherSvg = sanitizeSvg(config.launcher.openSVG || config.launcher.SVG || config.SVG || "");
    const normalizedBase = (config.apiBaseUrl || window.location.origin).replace(/\/$/, "");
    const iconUrl = safeImageUrl(`${normalizedBase}/api/messaging/v1/icon.png`);
    const launcherIcon = launcherSvg || (iconUrl ? `<img alt="" src="${this.escape(iconUrl)}">` : "");
    const closeSvg = sanitizeSvg(config.launcher.closeSVG || DEFAULT_CLOSE_SVG) || DEFAULT_CLOSE_SVG;
    const logoUrl = config.branding.logoUrl ? safeImageUrl(config.branding.logoUrl) : iconUrl;
    const customHtml = sanitizeHtml(config.HTML);
    const customCss = sanitizeCss(config.CSS);
    const contacts = this.contactLinks();
    const welcomeText = config.conversation.welcomeMessage.trim();
    const isDarkMode = config.theme.mode === "dark";
    return `<style>
      :host{all:initial;display:block;position:relative;z-index:var(--socialmanager-widget-z-index,${DEFAULT_WIDGET_Z_INDEX});color-scheme:${config.theme.mode === "auto" ? "light dark" : config.theme.mode};font-family:${config.theme.fontFamily};--sm-surface:${isDarkMode ? "#0f172a" : "#ffffff"};--sm-body:${isDarkMode ? "#111827" : "#f7f9fc"};--sm-text:${isDarkMode ? "#f1f5f9" : "#172033"};--sm-border:${isDarkMode ? "#334155" : "#cfd7e6"};--sm-card-border:${isDarkMode ? "#1e293b" : "#e4e9f2"}}
      @media(prefers-color-scheme:dark){:host([data-theme-mode="auto"]){--sm-surface:#0f172a;--sm-body:#111827;--sm-text:#f1f5f9;--sm-border:#334155;--sm-card-border:#1e293b}}
      *,*:before,*:after{box-sizing:border-box}
      .root{
        --edge:var(--socialmanager-widget-inset,20px);
        --size:var(--socialmanager-launcher-size,${config.launcher.size}px);
        --x:max(var(--edge),env(safe-area-inset-${horizontal},0px));
        --y:max(var(--edge),env(safe-area-inset-${vertical},0px));
        position:fixed;${vertical}:var(--y);${horizontal}:var(--x);
        width:var(--size);height:var(--size);pointer-events:none;
        font-family:${config.theme.fontFamily};color:var(--sm-text)
      }
      .launcher,.panel{pointer-events:auto}
      .launcher{width:100%;height:100%;border:0;border-radius:${config.launcher.borderRadius};display:grid;place-items:center;cursor:pointer;color:${config.launcher.color};background:${launcherSvg ? config.launcher.background : "transparent"};box-shadow:0 12px 30px rgba(15,23,42,.28);transition:transform .2s ease}
      .launcher:hover{transform:scale(1.05)}.launcher[data-open=true]{background:${config.launcher.background}}.launcher:focus-visible,.icon-button:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,a:focus-visible{outline:3px solid color-mix(in srgb,${config.theme.primaryColor} 45%,white);outline-offset:2px}
      .launcher .open-icon,.launcher .close-icon{display:grid;place-items:center;width:100%;height:100%}.launcher svg{width:56%;height:56%}.launcher img{width:100%;height:100%;object-fit:contain}.launcher[data-open=true] .open-icon{display:none}.launcher[data-open=false] .close-icon{display:none}
      .badge{position:absolute;right:-4px;top:-5px;min-width:21px;height:21px;padding:0 5px;border-radius:999px;display:none;place-items:center;background:#dc2626;color:white;font:700 11px/1 Arial;border:2px solid white}
      .badge[data-count]:not([data-count="0"]){display:grid}
      .badge[hidden]{display:none!important}
      .panel{position:absolute;${vertical}:calc(100% + 14px);${horizontal}:0;width:min(380px,calc(100vw - var(--x) - 12px));height:min(610px,calc(100dvh - var(--size) - var(--y) - 34px));display:none;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden;border:1px solid rgba(148,163,184,.35);border-radius:${config.theme.borderRadius};background:var(--sm-surface);color:var(--sm-text);box-shadow:0 24px 70px rgba(15,23,42,.28)}
      .panel[data-open=true]{display:grid}.header{display:flex;align-items:center;gap:11px;padding:15px;background:${config.theme.primaryColor};color:${config.theme.secondaryColor}}
      .logo{width:38px;height:38px;border-radius:10px;object-fit:cover;background:rgba(255,255,255,.18)}.title{min-width:0;flex:1}.title strong{display:block;font-size:15px}.status{margin-top:2px;font-size:11px;opacity:.85}.icon-button{display:grid;width:34px;height:34px;place-items:center;border:0;border-radius:8px;background:transparent;color:inherit;cursor:pointer}.icon-button:hover{background:rgba(255,255,255,.14)}.icon-button svg{width:19px;height:19px}
      .body{min-height:0;overflow:auto;background:var(--sm-body)}.custom{padding:0 16px}.welcome{margin:14px 16px;padding:11px 13px;border-radius:12px;background:#eaf1ff;color:#203152;font-size:13px;line-height:1.45}
      .error{margin:0 16px 12px;padding:9px 11px;border-radius:9px;background:#fee2e2;color:#991b1b;font-size:12px}.error[hidden]{display:none}
      .visitor-form{display:grid;gap:12px;margin:16px;padding:16px;border-radius:14px;background:var(--sm-surface);border:1px solid var(--sm-card-border)}.visitor-form[hidden]{display:none}.field label{display:block;margin-bottom:5px;font-size:12px;font-weight:700}.field input,.field textarea{width:100%;min-height:42px;border:1px solid var(--sm-border);border-radius:9px;padding:10px 11px;font:inherit;background:var(--sm-surface);color:var(--sm-text)}.field textarea{min-height:76px;resize:vertical}.privacy{margin:0;color:#64748b;font-size:11px;line-height:1.4}.primary{min-height:42px;border:0;border-radius:9px;padding:0 16px;background:${config.theme.primaryColor};color:${config.theme.secondaryColor};font:700 13px/1 inherit;cursor:pointer}.primary:disabled{opacity:.55;cursor:wait}
      .messages{display:none;min-height:100%;padding:12px 14px 18px;align-content:end;gap:8px}.messages[data-active=true]{display:grid}.message{max-width:82%;padding:9px 11px;border-radius:12px;font-size:13px;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere}.message.in{justify-self:end;background:${config.theme.primaryColor};color:${config.theme.secondaryColor};border-bottom-right-radius:4px}.message.out{justify-self:start;background:var(--sm-surface);color:var(--sm-text);border:1px solid var(--sm-card-border);border-bottom-left-radius:4px}.message time{display:block;margin-top:4px;font-size:9px;opacity:.65;text-align:right}
      .composer{display:none;grid-template-columns:1fr auto;gap:8px;padding:11px;border-top:1px solid var(--sm-card-border);background:var(--sm-surface)}.composer[data-active=true]{display:grid}.composer textarea{min-height:42px;max-height:104px;resize:none;border:1px solid var(--sm-border);border-radius:10px;padding:10px 11px;font:13px/1.4 inherit;background:var(--sm-surface);color:var(--sm-text)}.send{width:42px;height:42px;border:0;border-radius:10px;background:${config.theme.primaryColor};color:${config.theme.secondaryColor};cursor:pointer;font-size:18px}.send:disabled{opacity:.55;cursor:wait}
      .contacts{display:${contacts ? "flex" : "none"};flex-wrap:wrap;gap:7px;padding:0 16px 16px}.contacts a{border:1px solid var(--sm-border);border-radius:999px;padding:6px 9px;color:var(--sm-text);text-decoration:none;font-size:11px;background:var(--sm-surface)}
      .sm-pulse{animation:pulse 2.2s infinite}.sm-bounce{animation:bounce 2s infinite}@keyframes pulse{0%,100%{box-shadow:0 12px 30px rgba(15,23,42,.28)}50%{box-shadow:0 12px 30px rgba(15,23,42,.28),0 0 0 11px color-mix(in srgb,${config.launcher.background} 18%,transparent)}}@keyframes bounce{0%,85%,100%{transform:translateY(0)}92%{transform:translateY(-8px)}}
      @media(max-width:560px){
        .root{--edge:var(--socialmanager-widget-inset,12px)}
        .panel{position:fixed;inset:max(8px,env(safe-area-inset-top,0px)) max(8px,env(safe-area-inset-right,0px)) max(8px,env(safe-area-inset-bottom,0px)) max(8px,env(safe-area-inset-left,0px));width:auto;height:auto}
      }
      @media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}}
      ${customCss}
    </style><div class="root">
      <button aria-expanded="false" aria-haspopup="dialog" aria-label="Abrir mensajería" class="launcher ${animation}" data-launcher data-open="false" type="button"><span class="open-icon">${launcherIcon}</span><span class="close-icon">${closeSvg}</span></button>
      <span aria-live="polite" class="badge" data-badge data-count="0" ${config.launcher.badge ? "" : "hidden"}>0</span>
      <section aria-label="${this.escape(config.branding.name)}" aria-modal="false" class="panel" data-open="false" data-panel role="dialog">
        <header class="header">${logoUrl ? `<img alt="" class="logo" src="${this.escape(logoUrl)}">` : ""}<div class="title"><strong>${this.escape(config.branding.name)}</strong><div class="status"><span data-connection>Conectando…</span> · ${this.escape(config.branding.availabilityText)}</div></div><button aria-label="Minimizar conversación" class="icon-button" data-close type="button">${closeSvg}</button></header>
        <div class="body"><div class="custom">${customHtml}</div>${welcomeText ? `<div class="welcome">${this.escape(welcomeText)}</div>` : ""}<p class="error" data-error hidden role="alert"></p>${this.visitorFormTemplate()}<div aria-live="polite" class="messages" data-active="false" data-messages></div><nav aria-label="Otros métodos de contacto" class="contacts">${contacts}</nav></div>
        <form class="composer" data-active="false" data-composer><textarea aria-label="Mensaje" data-message-input maxlength="10000" placeholder="Escribe un mensaje…" required></textarea><button aria-label="Enviar mensaje" class="send" type="submit">➤</button></form>
      </section>
    </div>`;
  }

  private visitorFormTemplate(): string {
    const form = this.config.visitorForm;
    const fields = Object.entries(form.fields).filter(([, field]) => field.enabled);
    const controls = fields.map(([key, field]) => {
      const id = `sm-field-${this.escape(key)}`;
      const common = `id="${id}" maxlength="${field.maxLength ?? 200}" name="${this.escape(key)}" ${field.required ? "required" : ""}`;
      const control = field.type === "textarea"
        ? `<textarea ${common}></textarea>`
        : `<input ${common} type="${field.type === "tel" ? "tel" : "text"}">`;
      return `<div class="field"><label for="${id}">${this.escape(field.label || key)}</label>${control}</div>`;
    }).join("");
    return `<form class="visitor-form" data-visitor-form ${form.enabled ? "" : "hidden"}>${controls}${form.privacyNotice ? `<p class="privacy">${this.escape(form.privacyNotice)}</p>` : ""}<button class="primary" type="submit">Comenzar conversación</button></form>`;
  }

  private contactLinks(): string {
    const contacts = this.config.contactOthers;
    const whatsappDigits = contacts.whatsapp.replace(/\D/g, "");
    const rawTelegram = contacts.telegram.trim();
    const telegramUrl = rawTelegram
      ? (/^https?:\/\//i.test(rawTelegram) ? rawTelegram : `https://t.me/${rawTelegram.replace(/^@/, "")}`)
      : "";
    const candidates: Array<[string, string, string]> = [
      ["whatsapp", "WhatsApp", whatsappDigits.length >= 6 ? `https://wa.me/${whatsappDigits}` : ""],
      ["email", "Correo", contacts.email ? `mailto:${contacts.email}` : ""],
      ["phone", "Teléfono", contacts.phone ? `tel:${contacts.phone}` : ""],
      ["telegram", "Telegram", telegramUrl]
    ];
    for (const link of contacts.customLinks) if (link.enabled) candidates.push([link.id, link.label, link.url]);
    const order = contacts.order.length ? contacts.order : candidates.map(([key]) => key);
    return candidates
      .sort((a, b) => {
        const idxA = order.indexOf(a[0]);
        const idxB = order.indexOf(b[0]);
        return (idxA === -1 ? Number.MAX_SAFE_INTEGER : idxA) - (idxB === -1 ? Number.MAX_SAFE_INTEGER : idxB);
      })
      .flatMap(([, label, raw]) => {
        const href = raw && safeContactUrl(raw);
        return href ? [`<a href="${this.escape(href)}" rel="noopener noreferrer" target="_blank">${this.escape(label)}</a>`] : [];
      }).join("");
  }

  private escape(value: string): string {
    return value.replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]!);
  }

  private bind(): void {
    this.launcher.addEventListener("click", () => this.setOpen(!this.openState));
    this.required("[data-close]").addEventListener("click", () => this.setOpen(false));
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      const submit = this.form.querySelector<HTMLButtonElement>("button[type=submit]");
      if (submit) submit.disabled = true;
      const data = new FormData(this.form);
      const name = String(data.get("name") ?? "").trim();
      const phone = String(data.get("phone") ?? "").trim();
      const visitor: { name?: string; phone?: string; fields?: Record<string, string> } = {};
      if (name) visitor.name = name;
      if (phone) visitor.phone = phone;
      const fields: Record<string, string> = {};
      for (const [key, value] of data.entries()) {
        if (key !== "name" && key !== "phone" && typeof value === "string" && value.trim()) fields[key] = value.trim();
      }
      if (Object.keys(fields).length) visitor.fields = fields;
      this.clearError();
      void this.actions.onVisitorSubmit(visitor)
        .then(() => this.clearError())
        .catch((reason) => this.showError(reason))
        .finally(() => { if (submit) submit.disabled = false; });
    });
    this.composer.addEventListener("submit", (event) => {
      event.preventDefault();
      if (this.sending) return;
      const body = this.textarea.value.trim();
      if (!body) return;
      this.sending = true;
      this.textarea.disabled = true;
      this.sendButton.disabled = true;
      if (this.typingTimer) {
        window.clearTimeout(this.typingTimer);
        this.typingTimer = null;
      }
      this.actions.onTyping(false);
      this.clearError();
      const hadVisitor = Boolean(this.visitor);
      void this.actions.onSend(body)
        .then(() => {
          if (hadVisitor) {
            this.textarea.value = "";
          }
        })
        .catch((reason) => this.showError(reason))
        .finally(() => {
          this.sending = false;
          this.textarea.disabled = false;
          this.sendButton.disabled = false;
          if (this.composer.dataset.active === "true") {
            this.textarea.focus();
          }
        });
    });
    this.textarea.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        if (!this.sending) {
          this.composer.requestSubmit();
        }
      }
    });
    this.textarea.addEventListener("input", () => {
      this.actions.onTyping(true);
      if (this.typingTimer) window.clearTimeout(this.typingTimer);
      this.typingTimer = window.setTimeout(() => this.actions.onTyping(false), 1_200);
    });
    this.panel.addEventListener("keydown", (event) => this.manageFocus(event));
  }

  private manageFocus(event: KeyboardEvent): void {
    if (event.key === "Escape") { event.preventDefault(); this.setOpen(false); return; }
    if (event.key !== "Tab") return;
    const focusable = [...this.panel.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]),textarea:not([disabled]),a[href]")].filter((item) => item.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0]!;
    const last = focusable.at(-1)!;
    if (event.shiftKey && this.shadow.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && this.shadow.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  private clearError(): void {
    const element = this.required<HTMLElement>("[data-error]");
    element.hidden = true;
    element.textContent = "";
  }

  private showError(reason: unknown): void {
    const element = this.required<HTMLElement>("[data-error]");
    element.textContent = reason instanceof Error ? reason.message : "No se pudo completar la operación";
    element.hidden = false;
  }

  setOpen(open: boolean): void {
    this.openState = open;
    this.panel.dataset.open = String(open);
    this.launcher.dataset.open = String(open);
    this.launcher.setAttribute("aria-expanded", String(open));
    this.launcher.setAttribute("aria-label", open ? "Cerrar mensajería" : "Abrir mensajería");
    if (this.focusTimer) {
      window.clearTimeout(this.focusTimer);
      this.focusTimer = null;
    }
    if (open) {
      this.setUnread(0);
      this.focusTimer = window.setTimeout(() => {
        this.focusTimer = null;
        (this.visitor ? this.textarea : this.form.querySelector<HTMLElement>("input,textarea"))?.focus();
      }, 0);
      this.actions.onOpen();
    } else {
      this.launcher.focus();
      this.actions.onClose();
    }
  }

  isOpen(): boolean { return this.openState; }

  clearErrorBanner(): void {
    this.clearError();
  }

  showNotice(reason: unknown): void {
    this.showError(reason);
  }

  setConnectionStatusText(text: string): void {
    this.connection.textContent = text;
  }

  setConnected(connected: boolean): void {
    this.connection.textContent = connected ? "Conectado" : "Reconectando…";
  }

  setVisitor(visitor: Visitor | null): void {
    this.visitor = visitor;
    const active = Boolean(visitor);
    const deferForm = !active && this.config.visitorForm.enabled && this.config.visitorForm.showOnFirstMessage;
    this.form.hidden = active || !this.config.visitorForm.enabled || deferForm;
    this.messages.dataset.active = String(active || deferForm);
    this.composer.dataset.active = String(active || deferForm);
  }

  requestVisitorDetails(): void {
    this.form.hidden = false;
    this.composer.dataset.active = "false";
    this.form.querySelector<HTMLElement>("input,textarea")?.focus();
  }

  setConversation(conversation: Conversation | null): void { this.conversation = conversation; }
  getConversation(): Conversation | null { return this.conversation; }

  setMessages(messages: Message[]): void {
    this.messages.replaceChildren(...messages.map((message) => this.messageNode(message)));
    this.scrollToEnd();
  }

  appendMessage(message: Message): void {
    if (this.messages.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`)) return;
    this.messages.append(this.messageNode(message));
    this.scrollToEnd();
  }

  private messageNode(message: Message): HTMLElement {
    const element = document.createElement("article");
    element.className = `message ${message.direction.toLowerCase()}`;
    element.dataset.messageId = message.id;
    const body = document.createElement("span");
    body.textContent = message.body;
    const time = document.createElement("time");
    time.dateTime = message.createdAt;
    time.textContent = new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    element.append(body, time);
    return element;
  }

  private scrollToEnd(): void { this.messages.scrollTop = this.messages.scrollHeight; }

  setUnread(count: number): void {
    this.badge.dataset.count = String(count);
    this.badge.textContent = count > 99 ? "99+" : String(count);
    if (!this.config.launcher.badge) {
      this.badge.hidden = true;
    }
  }

  hideInteractiveControls(): void {
    this.form.hidden = true;
    this.messages.dataset.active = "false";
    this.composer.dataset.active = "false";
  }

  updateConfiguration(config: WidgetConfiguration): void {
    this.config = config;
  }

  destroy(): void {
    if (this.typingTimer) window.clearTimeout(this.typingTimer);
    if (this.focusTimer) window.clearTimeout(this.focusTimer);
    this.host.remove();
  }
}
