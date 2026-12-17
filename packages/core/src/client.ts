import { io, type Socket } from "socket.io-client";
import type { Conversation, Message, Visitor, WidgetConfiguration } from "../../types/src/index";

type SessionResponse = {
  accessToken: string;
  accessTokenExpiresIn: number;
  restoreToken: string | null;
  visitor: Visitor;
};

type ConfigResponse = {
  widgetId: string;
  domain: string;
  configuration: Partial<WidgetConfiguration>;
  availability?: "AVAILABLE" | "DEGRADED" | "UNAVAILABLE" | "DISABLED" | "UNKNOWN";
  protocolVersion: string;
};

type HistoryResponse = {
  items: Message[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
};

const NON_RETRYABLE_CODES = new Set([
  "PROVIDER_DISABLED",
  "WIDGET_UNAVAILABLE",
  "WIDGET_NOT_FOUND",
  "WIDGET_ORIGIN_DENIED",
  "WIDGET_DESTROYED",
  "VISITOR_NAME_REQUIRED",
  "VISITOR_NAME_INVALID",
  "VISITOR_PHONE_INVALID",
  "VISITOR_SESSION_REVOKED",
  "VISITOR_SESSION_EXPIRED",
  "MESSAGE_INVALID",
]);

export class MessagingApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "MessagingApiError";
    this.status = status;
    this.code = code;
  }
}

export class MessagingClient {
  readonly widgetId: string;
  readonly apiBaseUrl: string;
  private accessToken: string | null = null;
  private restoreToken: string | null = null;
  private refreshInFlight: Promise<string | null> | null = null;
  private socket: Socket | null = null;
  private requestTimeoutMs: number;
  private lifecycleAbortController = new AbortController();
  onTokenRefreshed?: (session: SessionResponse) => void;

  constructor(input: { widgetId: string; apiBaseUrl: string; timeoutMs?: number }) {
    this.widgetId = input.widgetId;
    this.apiBaseUrl = input.apiBaseUrl.replace(/\/$/, "");
    this.requestTimeoutMs = input.timeoutMs ?? 15_000;
  }

  setRestoreToken(token: string | null): void {
    this.restoreToken = token;
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    if (this.lifecycleAbortController.signal.aborted) {
      throw new MessagingApiError("El widget fue cerrado", 499, "WIDGET_DESTROYED");
    }
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(new Error("timeout")), this.requestTimeoutMs);
    const forwardCallerAbort = () => controller.abort(init.signal?.reason);
    const forwardLifecycleAbort = () => controller.abort(new Error("destroyed"));
    this.lifecycleAbortController.signal.addEventListener("abort", forwardLifecycleAbort, { once: true });
    if (init.signal) {
      if (init.signal.aborted) controller.abort(init.signal.reason);
      else init.signal.addEventListener("abort", forwardCallerAbort, { once: true });
    }
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (error) {
      if (this.lifecycleAbortController.signal.aborted) {
        throw new MessagingApiError("El widget fue cerrado", 499, "WIDGET_DESTROYED");
      }
      if (controller.signal.aborted) {
        throw new MessagingApiError("Tiempo de espera agotado al conectar con el chat", 504, "REQUEST_TIMEOUT");
      }
      throw new MessagingApiError(
        error instanceof Error && error.message ? `Error de conexión: ${error.message}` : "No se pudo conectar con el servicio de chat",
        0,
        "NETWORK_ERROR",
      );
    } finally {
      globalThis.clearTimeout(timer);
      this.lifecycleAbortController.signal.removeEventListener("abort", forwardLifecycleAbort);
      init.signal?.removeEventListener("abort", forwardCallerAbort);
    }
  }

  private async refreshSession(): Promise<string | null> {
    if (!this.restoreToken) return null;
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = (async () => {
      try {
        const result = await this.createSession({ restoreToken: this.restoreToken! });
        if (!result.visitor?.returning) {
          return null;
        }
        this.onTokenRefreshed?.(result);
        if (this.socket) {
          this.socket.auth = { token: result.accessToken };
        }
        return result.accessToken;
      } catch {
        return null;
      } finally {
        this.refreshInFlight = null;
      }
    })();
    return this.refreshInFlight;
  }

  private async request<T>(
    path: string,
    init?: RequestInit,
    options?: { retryable?: boolean; skipAuthRefresh?: boolean },
  ): Promise<T> {
    const method = (init?.method ?? "GET").toUpperCase();
    const canRetry = options?.retryable ?? (method === "GET" || path.endsWith("/sessions"));
    const maxAttempts = canRetry ? 3 : 1;
    let lastError: unknown;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const headers = new Headers(init?.headers);
      if (init?.body && !headers.has("content-type")) headers.set("content-type", "application/json");
      if (this.accessToken) headers.set("authorization", `Bearer ${this.accessToken}`);

      try {
        const response = await this.fetchWithTimeout(`${this.apiBaseUrl}/api/messaging/v1${path}`, { ...init, headers });
        const payload = await response.json().catch(() => null) as { message?: string; code?: string } | null;

        if (response.status === 401 && !options?.skipAuthRefresh && this.restoreToken) {
          const refreshed = await this.refreshSession();
          if (refreshed) {
            return this.request<T>(path, init, { ...options, skipAuthRefresh: true });
          }
        }

        if (!response.ok) {
          const err = new MessagingApiError(payload?.message ?? `HTTP ${response.status}`, response.status, payload?.code);
          const retryableStatus = response.status === 502 || response.status === 503 || response.status === 504;
          const retryBlocked = Boolean(err.code && NON_RETRYABLE_CODES.has(err.code));
          if (attempt + 1 < maxAttempts && retryableStatus && !retryBlocked) {
            lastError = err;
            await new Promise((resolve) => globalThis.setTimeout(resolve, 350 * (attempt + 1)));
            continue;
          }
          throw err;
        }
        return payload as T;
      } catch (error) {
        const retryableErr =
          error instanceof MessagingApiError &&
          (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504) &&
          !(error.code && NON_RETRYABLE_CODES.has(error.code));
        if (attempt + 1 < maxAttempts && retryableErr) {
          lastError = error;
          await new Promise((resolve) => globalThis.setTimeout(resolve, 350 * (attempt + 1)));
          continue;
        }
        throw error;
      }
    }
    throw lastError instanceof Error ? lastError : new MessagingApiError("No se pudo completar la solicitud", 503);
  }

  loadConfiguration(): Promise<ConfigResponse> {
    return this.request(`/widgets/${encodeURIComponent(this.widgetId)}/config`, undefined, {
      retryable: true,
      skipAuthRefresh: true,
    });
  }

  async createSession(input: { name?: string; phone?: string; restoreToken?: string; metadata?: Record<string, unknown> }): Promise<SessionResponse> {
    const result = await this.request<SessionResponse>(
      `/widgets/${encodeURIComponent(this.widgetId)}/sessions`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      { retryable: true, skipAuthRefresh: true },
    );
    this.accessToken = result.accessToken;
    if (result.restoreToken) this.restoreToken = result.restoreToken;
    return result;
  }

  connectRealtime(handlers: {
    onReady: () => void;
    onDisconnected: () => void;
    onMessage: (message: Message) => void;
    onConversation: (conversation: Conversation) => void;
    onRead: (payload: { conversationId: string; readAt: string; count: number }) => void;
    onError: (error: Error) => void;
  }): void {
    if (!this.accessToken || this.socket || this.lifecycleAbortController.signal.aborted) return;
    let namespaceUrl = `${this.apiBaseUrl}/messaging`;
    let socketPath: string | undefined;
    try {
      const parsed = new URL(this.apiBaseUrl);
      const basePath = parsed.pathname.replace(/\/$/, "");
      namespaceUrl = `${parsed.origin}/messaging`;
      if (basePath) {
        socketPath = `${basePath}/socket.io`;
      }
    } catch {
      // Fall back to direct URL if apiBaseUrl is unparseable in custom tests.
    }
    this.socket = io(namespaceUrl, {
      ...(socketPath ? { path: socketPath } : {}),
      auth: { token: this.accessToken },
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: 20,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 15_000
    });
    this.socket.on("connection.ready", handlers.onReady);
    this.socket.on("connect_error", (reason) => {
      const error = reason instanceof Error ? reason : new Error(String(reason));
      if (/inválida|expir/i.test(error.message) && this.restoreToken) {
        void this.refreshSession().then((token) => {
          if (token && this.socket && !this.socket.connected) {
            this.socket.auth = { token };
            this.socket.connect();
          }
        });
      }
      handlers.onError(error);
    });
    this.socket.io.on("reconnect_failed", () => {
      handlers.onError(new Error("Conexión en tiempo real no disponible"));
    });
    this.socket.on("disconnect", handlers.onDisconnected);
    this.socket.on("message.created", (payload: { message?: Message }) => {
      if (payload?.message) handlers.onMessage(payload.message);
    });
    this.socket.on("conversation.started", (payload: Conversation) => handlers.onConversation(payload));
    this.socket.on("message.read", handlers.onRead);
  }

  async startConversation(): Promise<Conversation> {
    return this.request("/conversations", { method: "POST", body: "{}" });
  }

  listConversations(): Promise<Conversation[]> {
    return this.request("/conversations");
  }

  async getHistory(conversationId: string, input: { limit?: number; offset?: number } = {}): Promise<HistoryResponse> {
    const params = new URLSearchParams({ limit: String(input.limit ?? 50), offset: String(input.offset ?? 0) });
    return this.request(`/conversations/${encodeURIComponent(conversationId)}/messages?${params}`);
  }

  async sendMessage(input: { conversationId?: string; body: string; clientMessageId: string }): Promise<{ conversationId: string; message: Message; duplicate: boolean }> {
    if (this.socket?.connected) {
      try {
        return await new Promise((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error("El servidor no confirmó el mensaje a tiempo")), 12_000);
          this.socket!.emit("message.send", input, (response: { ok?: boolean; error?: string; conversationId?: string; message?: Message; duplicate?: boolean }) => {
            window.clearTimeout(timer);
            if (!response?.ok || !response.message || !response.conversationId) {
              reject(new Error(response?.error ?? "No se pudo enviar el mensaje"));
              return;
            }
            resolve({ conversationId: response.conversationId, message: response.message, duplicate: Boolean(response.duplicate) });
          });
        });
      } catch {
        // Fall back to idempotent HTTP POST when socket times out or visitor token rotated.
        return this.request("/messages", { method: "POST", body: JSON.stringify(input) }, { retryable: true });
      }
    }
    return this.request("/messages", { method: "POST", body: JSON.stringify(input) }, { retryable: true });
  }

  markRead(conversationId: string): Promise<{ conversationId: string; readAt: string; count: number }> {
    return this.request(`/conversations/${encodeURIComponent(conversationId)}/read`, { method: "POST", body: "{}" });
  }

  updateVisitor(input: { name?: string; phone?: string | null }): Promise<Visitor> {
    return this.request("/visitors/me", { method: "PATCH", body: JSON.stringify(input) });
  }

  typing(conversationId: string, active: boolean): void {
    this.socket?.emit(active ? "typing.start" : "typing.stop", { conversationId });
  }

  destroy(): void {
    this.lifecycleAbortController.abort(new Error("destroyed"));
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    this.accessToken = null;
    this.restoreToken = null;
    this.refreshInFlight = null;
  }
}
