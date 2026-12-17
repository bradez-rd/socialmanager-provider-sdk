import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MessagingClient } from "../packages/core/src/client";
import { MessagingWidget } from "../packages/sdk/src/index";

const widgetId = "status-test";
const shadow = () => document.getElementById(`socialmanager-messaging-${widgetId}`)!.shadowRoot!;
const status = () => shadow().querySelector(".status")!.textContent;

beforeEach(() => {
  vi.spyOn(MessagingClient.prototype, "loadConfiguration").mockResolvedValue({
    widgetId, domain: "localhost", configuration: {}, protocolVersion: "1",
  });
  vi.spyOn(MessagingClient.prototype, "createSession").mockResolvedValue({
    accessToken: "test", accessTokenExpiresIn: 60, restoreToken: null,
    visitor: { id: "visitor", name: "Ana", phone: null, returning: false },
  });
  vi.spyOn(MessagingClient.prototype, "listConversations").mockResolvedValue([]);
});

afterEach(() => MessagingWidget.destroy());

it("solo indica reconexión si una sesión conectada pierde la conexión", async () => {
  const connect = vi.spyOn(MessagingClient.prototype, "connectRealtime").mockImplementation(() => {});
  await MessagingWidget.init({ widgetId, branding: { availabilityText: "Chat de soporte" } });
  MessagingWidget.open();
  expect(status()).toBe("Chat de soporte");
  expect(connect).not.toHaveBeenCalled();
  shadow().querySelector<HTMLInputElement>('[name="name"]')!.value = "Ana";
  shadow().querySelector<HTMLFormElement>("[data-visitor-form]")!.requestSubmit();
  await vi.waitFor(() => expect(connect).toHaveBeenCalledOnce());
  const [events] = connect.mock.calls[0]!;
  expect(status()).toBe("Conectando… · Chat de soporte");
  events.onDisconnected();
  expect(status()).not.toContain("Reconectando");
  events.onReady();
  expect(status()).toBe("Conectado · Chat de soporte");
  events.onDisconnected();
  expect(status()).toBe("Reconectando… · Chat de soporte");
  MessagingWidget.updateConfig({ position: "top-right" });
  expect(status()).toBe("Reconectando… · Chat de soporte");
  events.onReady();
  expect(status()).toBe("Conectado · Chat de soporte");
});

it("mantiene el modo HTTP sin separadores sueltos en una sesión de invitado", async () => {
  await MessagingWidget.init({
    widgetId, branding: { availabilityText: "" },
    visitorForm: { allowGuestChat: true }, realtime: { enabled: false },
  });
  expect(status()).toBe("Modo HTTP");
});
