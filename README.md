# Socialmanager Messaging Widget

SDK universal de mensajería web para el proveedor nativo **Socialmanager Chat**. El paquete incluye un widget accesible con Shadow DOM, cliente HTTP, realtime con Socket.IO, identidad persistente e historial autorizado.

## Integración con una etiqueta

Obtén el archivo o la etiqueta desde **SocialManager → Configuración → Agregar proveedor → Socialmanager Chat**. La etiqueta generada contiene el `widgetId` real de la cuenta y apunta al backend que lo emitió.

```html
<script
  src="https://TU_BACKEND_SOCIALMANAGER/api/messaging/v1/widget.js"
  data-widget-id="TU_WIDGET_ID_PUBLICO"
  defer>
</script>
```

Los valores en mayúsculas deben sustituirse por los datos generados por SocialManager. No se utiliza ninguna clave privada en el navegador.

## Instalación con npm

Instala el paquete compilado desde [GitHub Releases](https://github.com/bradez-rd/socialmanager-provider-sdk/releases). Para usarlo necesitas un dominio registrado en SocialManager.

```bash
npm install https://github.com/bradez-rd/socialmanager-provider-sdk/releases/download/v0.1.2/socialmanager-messaging-widget-0.1.2.tgz
```

```ts
import { MessagingWidget } from "@socialmanager/messaging-widget";

await MessagingWidget.init({
  widgetId: "TU_WIDGET_ID_PUBLICO",
  apiBaseUrl: "https://TU_BACKEND_SOCIALMANAGER",
  position: "bottom-left"
});
```

Inicializa el widget una sola vez en el navegador. Consulta los ejemplos para [Next.js](examples/nextjs), [React](examples/react), [Vue](examples/vue) y [HTML](examples/vanilla).

## Desarrollo

Usa Node.js 24 y ejecuta lo siguiente desde la raíz del repositorio.

```bash
npm ci
npm run validate
```

El bundle IIFE queda en `dist/widget.js`; la exportación ESM en `dist/index.js` y los contratos TypeScript en `dist/types/`.

## Documentación

- [Instalación](docs/installation.md)
- [Configuración](docs/configuration.md)
- [Flujo del visitante](docs/visitor-flow.md)
- [Identidad](docs/identity.md)
- [Cookies](docs/cookies.md)
- [Personalización](docs/customization.md)
- [API pública](docs/api-reference.md)
- [WebSocket](docs/websocket-protocol.md)
- [Seguridad](docs/security.md)
- [Integración con IA](docs/ai-integration.md)

La configuración completa está descrita de forma procesable en [widget.schema.json](widget.schema.json).
