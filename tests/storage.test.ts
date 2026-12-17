import { beforeEach, describe, expect, it } from "vitest";
import { createIdentityStorage } from "../packages/core/src/storage";

describe("identity storage", () => {
  beforeEach(() => {
    document.cookie.split(";").forEach((cookie) => {
      document.cookie = `${cookie.split("=")[0]}=; Max-Age=0; Path=/`;
    });
    sessionStorage.clear();
  });

  it("usa el nombre de cookie personalizado", () => {
    const storage = createIdentityStorage("widget-real", { mode: "custom", name: "visitor_ref", createIfMissing: true, maxAgeDays: 7 });
    storage.write("token-opaco");
    expect(storage.read()).toBe("token-opaco");
    expect(document.cookie).toContain("visitor_ref");
  });

  it("usa sessionStorage cuando las cookies están deshabilitadas", () => {
    const storage = createIdentityStorage("widget-real", "disabled");
    storage.write("temporal");
    expect(storage.read()).toBe("temporal");
    storage.clear();
    expect(storage.read()).toBeNull();
  });

  it("respeta createIfMissing=false", () => {
    const storage = createIdentityStorage("widget-real", { mode: "custom", name: "existing_only", createIfMissing: false, maxAgeDays: 7 });
    storage.write("no-creado");
    expect(storage.read()).toBeNull();
    document.cookie = "existing_only=anterior; Path=/";
    storage.write("actualizado");
    expect(storage.read()).toBe("actualizado");
  });
});
