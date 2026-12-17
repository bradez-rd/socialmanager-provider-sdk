export type WidgetPosition = "bottom-left" | "bottom-right" | "top-left" | "top-right";
export type ThemeMode = "auto" | "light" | "dark";

export type CookieReference = "default" | "disabled" | {
  mode: "custom";
  name: string;
  createIfMissing: boolean;
  maxAgeDays: number;
};

export type VisitorFieldConfig = {
  enabled: boolean;
  required: boolean;
  label?: string;
  type?: "text" | "tel" | "textarea";
  maxLength?: number;
};

export type WidgetConfiguration = {
  widgetId: string;
  apiBaseUrl?: string;
  position: WidgetPosition;
  HTML: string;
  CSS: string;
  SVG: string;
  theme: {
    primaryColor: string;
    secondaryColor: string;
    mode: ThemeMode;
    fontFamily: string;
    borderRadius: string;
  };
  launcher: {
    type: "svg";
    SVG: string;
    openSVG: string;
    closeSVG: string;
    size: number;
    color: string;
    background: string;
    borderRadius: string;
    animation: "none" | "pulse" | "bounce";
    badge: boolean;
  };
  identity: {
    cookieReference: CookieReference;
    persistVisitor: boolean;
    restoreHistory: boolean;
  };
  visitorForm: {
    enabled: boolean;
    fields: Record<string, VisitorFieldConfig> & {
      name: VisitorFieldConfig;
      phone: VisitorFieldConfig;
    };
    skipForReturningVisitors: boolean;
    showOnFirstMessage: boolean;
    allowGuestChat: boolean;
    privacyNotice: string;
  };
  conversation: {
    welcomeMessage: string;
    autoStart: boolean;
    history: boolean;
  };
  contactOthers: {
    whatsapp: string;
    email: string;
    phone: string;
    telegram: string;
    customLinks: Array<{ id: string; label: string; url: string; enabled: boolean; SVG: string }>;
    order: string[];
  };
  realtime: { enabled: boolean };
  notifications: { enabled: boolean; sound: boolean };
  ai: { enabled: boolean };
  branding: {
    name: string;
    logoUrl: string;
    availabilityText: string;
  };
  integration: { repositoryUrl: string };
};

export type WidgetInitOptions = Partial<Omit<WidgetConfiguration, "theme" | "launcher" | "identity" | "visitorForm" | "conversation" | "contactOthers" | "realtime" | "notifications" | "ai" | "branding" | "integration">> & {
  widgetId: string;
  apiBaseUrl?: string;
  theme?: Partial<WidgetConfiguration["theme"]>;
  launcher?: Partial<WidgetConfiguration["launcher"]>;
  identity?: Partial<WidgetConfiguration["identity"]>;
  visitorForm?: Partial<Omit<WidgetConfiguration["visitorForm"], "fields">> & { fields?: Record<string, Partial<VisitorFieldConfig>> };
  conversation?: Partial<WidgetConfiguration["conversation"]>;
  contactOthers?: Partial<WidgetConfiguration["contactOthers"]>;
  realtime?: Partial<WidgetConfiguration["realtime"]>;
  notifications?: Partial<WidgetConfiguration["notifications"]>;
  ai?: Partial<WidgetConfiguration["ai"]>;
  branding?: Partial<WidgetConfiguration["branding"]>;
  integration?: Partial<WidgetConfiguration["integration"]>;
};

export type Visitor = {
  id: string;
  name: string;
  phone: string | null;
  returning: boolean;
};

export type Conversation = {
  id: string;
  status: "OPEN" | "RESOLVED" | "CLOSED";
  archived?: boolean;
  lastMessageAt?: string | null;
  createdAt: string;
};

export type Message = {
  id: string;
  clientMessageId: string | null;
  direction: "IN" | "OUT";
  body: string;
  status: string;
  createdAt: string;
  sentAt: string | null;
  readAt: string | null;
  messageType: string;
};

export type WidgetState = {
  initialized: boolean;
  open: boolean;
  connected: boolean;
  visitor: Visitor | null;
  conversation: Conversation | null;
  unreadCount: number;
};

export type WidgetEventMap = {
  "ready": WidgetState;
  "open": WidgetState;
  "close": WidgetState;
  "state:changed": WidgetState;
  "message:received": Message;
  "message:sent": Message;
  "connection:changed": { connected: boolean };
  "error": Error;
};

export interface MessagingWidgetPublicApi {
  init(options: WidgetInitOptions): Promise<WidgetState>;
  open(): void;
  close(): void;
  toggle(): void;
  startConversation(): Promise<Conversation>;
  getHistory(input?: { limit?: number; offset?: number }): Promise<Message[]>;
  updateVisitor(input: { name?: string; phone?: string | null }): Promise<Visitor>;
  updateConfig(options: Partial<WidgetInitOptions>): void;
  getState(): WidgetState;
  on<K extends keyof WidgetEventMap>(event: K, listener: (payload: WidgetEventMap[K]) => void): () => void;
  off<K extends keyof WidgetEventMap>(event: K, listener: (payload: WidgetEventMap[K]) => void): void;
  destroy(): void;
}
