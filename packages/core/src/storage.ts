import type { CookieReference } from "../../types/src/index";

export interface IdentityStorage {
  read(): string | null;
  write(value: string): void;
  clear(): void;
}

function cookieName(widgetId: string, reference: CookieReference): string {
  return typeof reference === "object" ? reference.name : `sm_chat_${widgetId.replace(/[^A-Za-z0-9_-]/g, "_")}`;
}

export function createIdentityStorage(widgetId: string, reference: CookieReference): IdentityStorage {
  if (reference === "disabled") {
    const key = `sm-chat-session:${widgetId}`;
    return {
      read: () => sessionStorage.getItem(key),
      write: (value) => sessionStorage.setItem(key, value),
      clear: () => sessionStorage.removeItem(key)
    };
  }
  const name = cookieName(widgetId, reference);
  const days = typeof reference === "object" ? reference.maxAgeDays : 30;
  const mayCreate = typeof reference !== "object" || reference.createIfMissing;
  const exists = () => document.cookie.split(";").some((part) => part.trim().startsWith(`${encodeURIComponent(name)}=`));
  return {
    read() {
      const prefix = `${encodeURIComponent(name)}=`;
      const item = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
      if (!item) return null;
      try {
        return decodeURIComponent(item.slice(prefix.length));
      } catch {
        return null;
      }
    },
    write(value) {
      if (!mayCreate && !exists()) return;
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; Max-Age=${days * 86_400}; SameSite=Lax${secure}`;
    },
    clear() {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${encodeURIComponent(name)}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    }
  };
}
