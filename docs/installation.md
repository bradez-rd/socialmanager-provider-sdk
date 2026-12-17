# Instalación

## Desde SocialManager

1. Abre `/configuracion`.
2. Selecciona **Agregar proveedor → Socialmanager Chat**.
3. Registra únicamente el dominio del sitio.
4. Descarga el JavaScript Vanilla o copia la etiqueta generada.
5. Inserta el archivo antes de `</body>` o usa la etiqueta con `defer`.

El archivo generado ya contiene el `widgetId` real. No lo reutilices en un dominio distinto; el backend valida el encabezado `Origin`.

## Con npm

```bash
npm install https://github.com/bradez-rd/socialmanager-provider-sdk/releases/download/v0.1.1/socialmanager-messaging-widget-0.1.1.tgz
```

Inicializa una vez, exclusivamente en el navegador:

```ts
import { MessagingWidget } from "@socialmanager/messaging-widget";

await MessagingWidget.init({ widgetId, apiBaseUrl });
```

`widgetId` y `apiBaseUrl` deben proceder de la configuración real de SocialManager.

## Verificación

- El launcher aparece una sola vez.
- El formulario solicita nombre y teléfono opcional.
- La pestaña Network muestra la configuración pública y una sesión de visitante.
- Un mensaje enviado aparece en ChatGeneral.
- Una respuesta desde ChatGeneral llega sin recargar.
- Tras recargar, una sesión persistente recupera el historial.
