# Integración del SDK por agentes

## Objetivo

Integra Socialmanager Chat usando únicamente el `widgetId`, el dominio y la URL de API entregados por SocialManager. Nunca inventes credenciales, dominios, IDs ni endpoints.

## Procedimiento

1. Detecta el framework y su punto de entrada del navegador.
2. Confirma que el usuario proporcionó el `widgetId` y, para npm, `apiBaseUrl`.
3. Para HTML usa la etiqueta generada por SocialManager. Para un bundler instala `@socialmanager/messaging-widget` e invoca `MessagingWidget.init()` una sola vez en el cliente.
4. Conserva secretos en el servidor. `widgetId` es público; no es una credencial.
5. Ajusta colores mediante `theme` y posición mediante `position`.
6. Para un SVG personalizado usa `currentColor` y no incluyas scripts, handlers, `foreignObject`, referencias remotas ni `href`.
7. Configura `identity.cookieReference` según la política de privacidad del sitio. No copies cookies de autenticación del host.
8. Configura `visitorForm` y `contactOthers` con datos reales entregados por el usuario o recuperados de SocialManager.
9. Ejecuta typecheck/build y prueba manualmente apertura, foco, formulario, envío, respuesta realtime y restauración del historial.
10. Informa cualquier dato o permiso ausente. No publiques ni despliegues sin autorización.

## React/Next.js

Ejecuta `init` en un efecto del lado cliente y llama `destroy` al desmontar solo si el widget pertenece exclusivamente a ese árbol. Evita inicializar durante SSR.

## Vue/Angular

Inicializa después del montaje del navegador y destruye en el hook de desmontaje de la aplicación.

## Verificación

- Existe un solo host `socialmanager-messaging-*`.
- El contenido vive en Shadow DOM.
- El dominio coincide exactamente con el registrado.
- Las solicitudes de historial llevan una sesión de visitante válida.
- No hay claves privadas en el bundle ni en el HTML.
