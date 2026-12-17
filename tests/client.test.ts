import { afterEach, describe, expect, it, vi } from "vitest";
import { MessagingApiError, MessagingClient } from "../packages/core/src/client";

describe("MessagingClient resilience", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reintenta errores transitorios 503 en carga de configuración", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "Temporalmente no disponible" }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        widgetId: "smw_1",
        domain: "localhost",
        configuration: {},
        availability: "AVAILABLE",
        protocolVersion: "1",
      }), { status: 200 }));

    const client = new MessagingClient({ widgetId: "smw_1", apiBaseUrl: "http://localhost:4000" });
    const config = await client.loadConfiguration();
    expect(config.widgetId).toBe("smw_1");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("no reintenta cuando el proveedor o widget fue desactivado explícitamente", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({
        code: "PROVIDER_DISABLED",
        message: "El servicio Chat Web / SDK fue desactivado por el administrador",
      }), { status: 503 }));

    const client = new MessagingClient({ widgetId: "smw_1", apiBaseUrl: "http://localhost:4000" });
    await expect(client.loadConfiguration()).rejects.toMatchObject({
      name: "MessagingApiError",
      status: 503,
      code: "PROVIDER_DISABLED",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("renueva el accessToken automáticamente con restoreToken ante HTTP 401", async () => {
    const refreshedCallback = vi.fn();
    const fetchMock = vi.spyOn(globalThis, "fetch")
      // 1. Sesión inicial
      .mockResolvedValueOnce(new Response(JSON.stringify({
        accessToken: "token-expired",
        accessTokenExpiresIn: 900,
        restoreToken: "restore-1",
        visitor: { id: "v1", name: "Ana", phone: null, returning: false },
      }), { status: 201 }))
      // 2. listConversations falla por token expirado
      .mockResolvedValueOnce(new Response(JSON.stringify({
        code: "VISITOR_SESSION_EXPIRED",
        message: "La sesión del visitante expiró",
      }), { status: 401 }))
      // 3. Renovación usando restoreToken
      .mockResolvedValueOnce(new Response(JSON.stringify({
        accessToken: "token-fresh",
        accessTokenExpiresIn: 900,
        restoreToken: "restore-1",
        visitor: { id: "v1", name: "Ana", phone: null, returning: true },
      }), { status: 201 }))
      // 4. Reintento exitoso con token-fresh
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: "conv-1", status: "OPEN", archived: false, lastMessageAt: null, createdAt: "" }]), { status: 200 }));

    const client = new MessagingClient({ widgetId: "smw_1", apiBaseUrl: "http://localhost:4000" });
    client.onTokenRefreshed = refreshedCallback;
    await client.createSession({ name: "Ana" });
    const conversations = await client.listConversations();

    expect(conversations).toHaveLength(1);
    expect(refreshedCallback).toHaveBeenCalledTimes(1);
    const retryHeaders = fetchMock.mock.calls[3]?.[1]?.headers as Headers;
    expect(retryHeaders.get("authorization")).toBe("Bearer token-fresh");
  });
});
