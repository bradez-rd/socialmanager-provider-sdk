# Configuración

La configuración efectiva se obtiene fusionando, en este orden:

1. Valores seguros del SDK.
2. Configuración persistida del widget en SocialManager.
3. Opciones locales pasadas a `MessagingWidget.init()`.

Las propiedades admitidas están definidas en `widget.schema.json`.

## Grupos principales

- `position`: una de las cuatro esquinas.
- `theme`: colores, modo, fuente y radio.
- `launcher`: SVG, tamaño, fondo, animación e insignia.
- `identity`: referencia local, persistencia y restauración.
- `visitorForm`: campos, momento y chat invitado.
- `conversation`: bienvenida, inicio automático e historial.
- `contactOthers`: teléfono, correo, WhatsApp, Telegram y enlaces.
- `realtime`: activa Socket.IO; HTTP continúa siendo la fuente persistente.
- `notifications`: insignia y sonido opcional.
- `ai`: punto de extensión, desactivado por defecto.

No coloques secretos en ninguna propiedad. Las opciones `HTML`, `CSS` y `SVG` son datos declarativos; el SDK elimina construcciones ejecutables.
