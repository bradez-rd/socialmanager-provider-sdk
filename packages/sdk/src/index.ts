import type {
  Conversation,
  Message,
  MessagingWidgetPublicApi,
  Visitor,
  WidgetConfiguration,
  WidgetEventMap,
  WidgetInitOptions,
  WidgetState,
} from "../../types/src/index";
import { MessagingApiError, MessagingClient } from "../../core/src/client";
import { mergeConfiguration } from "../../core/src/config";
import { createIdentityStorage, type IdentityStorage } from "../../core/src/storage";
import { MessagingWidgetView } from "../../ui/src/widget";

type Listener<K extends keyof WidgetEventMap> = (payload: WidgetEventMap[K]) => void;

const FATAL_INIT_CODES = new Set([
  "PROVIDER_DISABLED",
  "WIDGET_UNAVAILABLE",
  "WIDGET_NOT_FOUND",
  "WIDGET_ORIGIN_DENIED",
]);

function createClientMessageId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

class MessagingWidgetController implements MessagingWidgetPublicApi {
  private config: WidgetConfiguration | null = null;
  private client: MessagingClient | null = null;
  private view: MessagingWidgetView | null = null;
  private connectionStatus = "";
  private storage: IdentityStorage | null = null;
  private messages: Message[] = [];
  private listeners = new Map<keyof WidgetEventMap, Set<(payload: never) => void>>();
  private initPromise: Promise<WidgetState> | null = null;
  private initEpoch = 0;
  private onlineListener: (() => void) | null = null;
  private visibilityListener: (() => void) | null = null;
  private pendingFirstMessage: string | null = null;
  private state: WidgetState = {
    initialized: false,
    open: false,
    connected: false,
    visitor: null,
    conversation: null,
    unreadCount: 0,
  };

  init(options: WidgetInitOptions): Promise<WidgetState> {
    if (this.initPromise) {
      if (this.config?.widgetId && this.config.widgetId !== options.widgetId) {
        return Promise.reject(new Error("MessagingWidget ya fue inicializado con otro widgetId"));
      }
      return this.initPromise;
    }
    const epoch = ++this.initEpoch;
    this.initPromise = this.initialize(options, epoch).catch((error) => {
      if (epoch === this.initEpoch) {
        this.emit("error", error instanceof Error ? error : new Error(String(error)));
        this.initPromise = null;
      }
      throw error;
    });
    return this.initPromise;
  }

  private async initialize(options: WidgetInitOptions, epoch: number): Promise<WidgetState> {
    const apiBaseUrl = options.apiBaseUrl ?? inferApiBaseUrl();
    const client = new MessagingClient({ widgetId: options.widgetId, apiBaseUrl });
    this.client = client;
    let remote: Awaited<ReturnType<MessagingClient["loadConfiguration"]>>;
    try {
      remote = await client.loadConfiguration();
    } catch (error) {
      if (epoch !== this.initEpoch) {
        throw new MessagingApiError("El widget fue destruido durante la inicialización", 499, "WIDGET_DESTROYED");
      }
      const isFatal = error instanceof MessagingApiError && Boolean(error.code && FATAL_INIT_CODES.has(error.code));
      if (!isFatal) {
        try {
          this.config = mergeConfiguration({ widgetId: options.widgetId, apiBaseUrl }, options);
          this.mountView();
          this.view?.setConnectionStatusText("No disponible");
          this.view?.hideInteractiveControls();
          this.view?.showNotice(error instanceof Error ? error.message : "El chat web no está disponible en este momento");
        } catch {
          // Ignore fallback mount failures when options alone are incomplete.
        }
      }
      throw error;
    }
    if (epoch !== this.initEpoch || this.client !== client) {
      throw new MessagingApiError("El widget fue destruido durante la inicialización", 499, "WIDGET_DESTROYED");
    }

    this.config = mergeConfiguration(
      { widgetId: options.widgetId, apiBaseUrl },
      { widgetId: options.widgetId, ...(remote.configuration as Partial<WidgetConfiguration>) },
      options,
    );

    if (remote.availability === "UNAVAILABLE" || remote.availability === "DISABLED") {
      throw new MessagingApiError("El servicio de chat web no está disponible", 503, "WIDGET_UNAVAILABLE");
    }

    this.storage = createIdentityStorage(options.widgetId, this.config.identity.cookieReference);
    if (!this.config.identity.persistVisitor) this.storage.clear();
    const storedRestoreToken = this.config.identity.persistVisitor ? this.storage.read() : null;
    this.client.setRestoreToken(storedRestoreToken);
    this.client.onTokenRefreshed = (session) => {
      if (epoch !== this.initEpoch) return;
      if (session.restoreToken) this.storage?.write(session.restoreToken);
      this.patchState({ visitor: session.visitor });
      this.view?.setVisitor(session.visitor);
    };
    this.connectionStatus = !this.config.realtime.enabled
      ? "Modo HTTP"
      : remote.availability === "DEGRADED"
        ? "Modo HTTP (realtime degradado)"
        : "Conectando…";
    this.mountView();
    this.attachOnlineListener();
    this.attachVisibilityListener();

    if (storedRestoreToken) {
      try {
        await this.establishSession({ restoreToken: storedRestoreToken }, epoch);
      } catch (error) {
        if (epoch !== this.initEpoch) {
          throw new MessagingApiError("El widget fue destruido durante la inicialización", 499, "WIDGET_DESTROYED");
        }
        const isDefinitiveAuthRejection =
          error instanceof MessagingApiError &&
          (error.status === 401 || error.status === 403 || error.status === 422);
        if (isDefinitiveAuthRejection) {
          this.storage.clear();
          this.client.setRestoreToken(null);
        }
      }
    }
    if (epoch !== this.initEpoch) {
      throw new MessagingApiError("El widget fue destruido durante la inicialización", 499, "WIDGET_DESTROYED");
    }
    if (!this.state.visitor && (!this.config.visitorForm.enabled || this.config.visitorForm.allowGuestChat)) {
      await this.establishSession({}, epoch);
    }
    if (epoch !== this.initEpoch) {
      throw new MessagingApiError("El widget fue destruido durante la inicialización", 499, "WIDGET_DESTROYED");
    }
    this.patchState({ initialized: true });
    this.emit("ready", this.getState());
    return this.getState();
  }

  private mountView(): void {
    if (!this.config) return;
    this.view?.destroy();
    this.view = new MessagingWidgetView(this.config, {
      onOpen: () => {
        this.patchState({ open: true, unreadCount: 0 });
        if (!this.state.connected) void this.syncConversationHistory().catch(() => undefined);
        if (this.state.conversation) void this.client?.markRead(this.state.conversation.id).catch(() => undefined);
        this.emit("open", this.getState());
      },
      onClose: () => {
        this.patchState({ open: false });
        this.emit("close", this.getState());
      },
      onVisitorSubmit: (input) => this.reportAction(() => this.establishSession(input)),
      onSend: (body) => this.reportAction(() => this.send(body)),
      onTyping: (active) => {
        if (this.state.conversation) this.client?.typing(this.state.conversation.id, active);
      },
    });
    this.view.setVisitor(this.state.visitor);
    this.view.setConversation(this.state.conversation);
    this.view.setMessages(this.messages);
    if (this.state.visitor) this.view.setConnectionStatusText(this.connectionStatus);
    this.view.setUnread(this.state.unreadCount);
    if (this.state.open) this.view.setOpen(true);
  }

  private async establishSession(
    input: { name?: string; phone?: string; fields?: Record<string, string>; restoreToken?: string },
    epoch = this.initEpoch,
  ): Promise<void> {
    if (!this.client || !this.config) throw new Error("MessagingWidget no está inicializado");
    const payload: { name?: string; phone?: string; restoreToken?: string; metadata: Record<string, unknown> } = {
      metadata: { page: location.pathname, ...(input.fields ? { fields: input.fields } : {}) },
    };
    if (input.name) payload.name = input.name;
    if (input.phone) payload.phone = input.phone;
    if (input.restoreToken) payload.restoreToken = input.restoreToken;
    const session = await this.client.createSession(payload);
    if (epoch !== this.initEpoch || !this.client || !this.config) return;
    if (session.restoreToken) this.storage?.write(session.restoreToken);
    this.patchState({ visitor: session.visitor });
    this.view?.setVisitor(session.visitor);
    this.view?.setConnectionStatusText(this.connectionStatus);
    this.connectRealtime();

    const conversations = await this.client.listConversations();
    if (epoch !== this.initEpoch || !this.client || !this.config) return;
    const activeConversation = conversations.find(
      (item) => item.status !== "CLOSED" && item.status !== "RESOLVED" && !item.archived,
    ) ?? null;
    const conversation = activeConversation ?? (this.config.conversation.autoStart ? await this.client.startConversation() : null);
    if (epoch !== this.initEpoch || !this.client || !this.config) return;
    if (conversation) {
      this.patchState({ conversation });
      this.view?.setConversation(conversation);
      if (this.config.identity.restoreHistory && this.config.conversation.history) {
        const history = await this.client.getHistory(conversation.id);
        if (epoch !== this.initEpoch) return;
        this.messages = history.items;
        this.view?.setMessages(this.messages);
      }
    }
    if (this.pendingFirstMessage) {
      const pending = this.pendingFirstMessage;
      this.pendingFirstMessage = null;
      await this.send(pending);
    }
  }

  private async syncConversationHistory(): Promise<void> {
    const conversation = this.state.conversation;
    if (!this.client || !conversation || !this.config?.conversation.history) return;
    const history = await this.client.getHistory(conversation.id);
    if (history.items.length > 0) {
      for (const item of history.items) {
        if (!this.messages.some((existing) => existing.id === item.id)) {
          this.receiveMessage(item);
        }
      }
    }
  }

  private attachOnlineListener(): void {
    if (this.onlineListener || typeof window === "undefined") return;
    this.onlineListener = () => {
      void this.syncConversationHistory().catch(() => undefined);
    };
    window.addEventListener("online", this.onlineListener);
  }

  private attachVisibilityListener(): void {
    if (this.visibilityListener || typeof document === "undefined") return;
    this.visibilityListener = () => {
      if (document.visibilityState === "visible" && !this.state.connected) {
        void this.syncConversationHistory().catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", this.visibilityListener);
  }

  private setConnectionStatus(text: string): void {
    this.connectionStatus = text;
    this.view?.setConnectionStatusText(text);
  }

  private connectRealtime(): void {
    if (!this.client || !this.config?.realtime.enabled) return;
    this.client.connectRealtime({
      onReady: () => {
        this.patchState({ connected: true });
        this.setConnectionStatus("Conectado");
        this.view?.clearErrorBanner();
        this.emit("connection:changed", { connected: true });
        void this.syncConversationHistory().catch(() => undefined);
      },
      onDisconnected: () => {
        if (!this.state.connected) return;
        this.patchState({ connected: false });
        this.setConnectionStatus("Reconectando…");
        this.emit("connection:changed", { connected: false });
      },
      onMessage: (message) => this.receiveMessage(message),
      onConversation: (conversation) => {
        this.patchState({ conversation });
        this.view?.setConversation(conversation);
        if (this.config?.identity.restoreHistory && this.config.conversation.history) {
          void this.client?.getHistory(conversation.id).then((history) => {
            this.messages = history.items;
            this.view?.setMessages(this.messages);
          }).catch((reason) => this.emit("error", reason instanceof Error ? reason : new Error(String(reason))));
        }
      },
      onRead: () => undefined,
      onError: (error) => {
        this.setConnectionStatus("Sin conexión en tiempo real");
        this.emit("error", error);
      },
    });
  }

  private receiveMessage(message: Message): void {
    if (!this.messages.some((item) => item.id === message.id)) this.messages.push(message);
    this.view?.appendMessage(message);
    if (message.direction === "OUT") {
      if (this.state.open && this.state.conversation) {
        void this.client?.markRead(this.state.conversation.id).catch(() => undefined);
      } else if (!this.state.open) {
        const unreadCount = this.state.unreadCount + 1;
        this.patchState({ unreadCount });
        this.view?.setUnread(unreadCount);
      }
      this.emit("message:received", message);
    }
  }

  private async send(body: string): Promise<void> {
    if (!this.client) throw new Error("MessagingWidget no está inicializado");
    if (!this.state.visitor) {
      if (this.config?.visitorForm.enabled && this.config.visitorForm.showOnFirstMessage) {
        this.pendingFirstMessage = body;
        this.view?.requestVisitorDetails();
        return;
      }
      throw new Error("Completa tus datos antes de enviar un mensaje");
    }
    const result = await this.client.sendMessage({
      ...(this.state.conversation ? { conversationId: this.state.conversation.id } : {}),
      body,
      clientMessageId: createClientMessageId(),
    });
    if (!this.state.conversation || this.state.conversation.id !== result.conversationId) {
      const conversation = (await this.client.listConversations()).find((item) => item.id === result.conversationId) ?? await this.client.startConversation();
      this.patchState({ conversation });
      this.view?.setConversation(conversation);
    }
    this.receiveMessage(result.message);
    this.emit("message:sent", result.message);
  }

  open(): void { this.assertInitialized(); this.view!.setOpen(true); }
  close(): void { this.assertInitialized(); this.view!.setOpen(false); }
  toggle(): void { this.assertInitialized(); this.view!.setOpen(!this.view!.isOpen()); }

  async startConversation(): Promise<Conversation> {
    this.assertInitialized();
    if (!this.state.visitor) throw new Error("Se requiere una sesión de visitante");
    const conversation = this.state.conversation ?? await this.client!.startConversation();
    this.patchState({ conversation });
    this.view!.setConversation(conversation);
    return conversation;
  }

  async getHistory(input: { limit?: number; offset?: number } = {}): Promise<Message[]> {
    this.assertInitialized();
    const conversation = this.state.conversation ?? await this.startConversation();
    const history = await this.client!.getHistory(conversation.id, input);
    if (!input.offset) {
      this.messages = history.items;
      this.view!.setMessages(this.messages);
    }
    return history.items;
  }

  async updateVisitor(input: { name?: string; phone?: string | null }): Promise<Visitor> {
    this.assertInitialized();
    const visitor = await this.client!.updateVisitor(input);
    this.patchState({ visitor: { ...visitor, returning: this.state.visitor?.returning ?? true } });
    this.view!.setVisitor(this.state.visitor);
    return this.state.visitor!;
  }

  updateConfig(options: Partial<WidgetInitOptions>): void {
    this.assertInitialized();
    this.config = mergeConfiguration(this.config!, { ...options, widgetId: this.config!.widgetId });
    this.mountView();
  }

  getState(): WidgetState { return { ...this.state }; }

  on<K extends keyof WidgetEventMap>(event: K, listener: Listener<K>): () => void {
    const listeners = this.listeners.get(event) ?? new Set();
    listeners.add(listener as (payload: never) => void);
    this.listeners.set(event, listeners);
    return () => this.off(event, listener);
  }

  off<K extends keyof WidgetEventMap>(event: K, listener: Listener<K>): void {
    this.listeners.get(event)?.delete(listener as (payload: never) => void);
  }

  destroy(): void {
    this.initEpoch += 1;
    if (this.onlineListener && typeof window !== "undefined") {
      window.removeEventListener("online", this.onlineListener);
      this.onlineListener = null;
    }
    if (this.visibilityListener && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibilityListener);
      this.visibilityListener = null;
    }
    this.client?.destroy();
    this.view?.destroy();
    this.listeners.clear();
    this.client = null;
    this.view = null;
    this.storage = null;
    this.config = null;
    this.messages = [];
    this.pendingFirstMessage = null;
    this.initPromise = null;
    this.connectionStatus = "";
    this.state = { initialized: false, open: false, connected: false, visitor: null, conversation: null, unreadCount: 0 };
  }

  private patchState(patch: Partial<WidgetState>): void {
    this.state = { ...this.state, ...patch };
    this.emit("state:changed", this.getState());
  }

  private async reportAction<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (reason) {
      const error = reason instanceof Error ? reason : new Error(String(reason));
      this.emit("error", error);
      throw error;
    }
  }

  private emit<K extends keyof WidgetEventMap>(event: K, payload: WidgetEventMap[K]): void {
    for (const listener of this.listeners.get(event) ?? []) listener(payload as never);
  }

  private assertInitialized(): void {
    if (!this.state.initialized || !this.client || !this.view) throw new Error("MessagingWidget.init debe completarse primero");
  }
}

function inferApiBaseUrl(): string {
  const script = document.currentScript instanceof HTMLScriptElement
    ? document.currentScript
    : document.querySelector<HTMLScriptElement>("script[data-widget-id]");
  if (script?.src) return new URL(script.src, location.href).origin;
  return location.origin;
}

export const MessagingWidget = new MessagingWidgetController();
export type * from "../../types/src/index";

declare global {
  interface Window { MessagingWidget?: MessagingWidgetPublicApi; }
}

if (typeof window !== "undefined") {
  window.MessagingWidget = MessagingWidget;
  const autoInitialize = () => {
    const script = document.currentScript instanceof HTMLScriptElement
      ? document.currentScript
      : document.querySelector<HTMLScriptElement>("script[data-widget-id]");
    const widgetId = script?.dataset.widgetId?.trim();
    if (widgetId && !MessagingWidget.getState().initialized) {
      void MessagingWidget.init({ widgetId, apiBaseUrl: script?.src ? new URL(script.src, location.href).origin : location.origin })
        .catch(() => undefined);
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoInitialize, { once: true });
  else autoInitialize();
}

export default MessagingWidget;
