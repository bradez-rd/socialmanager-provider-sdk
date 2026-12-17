"use client";

import { useEffect } from "react";
import { MessagingWidget } from "@socialmanager/messaging-widget";

export function SocialmanagerChat({ widgetId, apiBaseUrl }: { widgetId: string; apiBaseUrl: string }) {
  useEffect(() => {
    void MessagingWidget.init({ widgetId, apiBaseUrl });
    return () => MessagingWidget.destroy();
  }, [widgetId, apiBaseUrl]);
  return null;
}
