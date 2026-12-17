# Flujo del visitante

1. El SDK consulta la configuración pública usando `widgetId` y el origen del navegador.
2. Busca una referencia de restauración según `cookieReference`.
3. Si existe, intenta canjearla por un token de acceso corto.
4. Si no existe una sesión válida, muestra el formulario. La cabecera muestra solo el texto de disponibilidad configurado hasta que comienza la sesión.
5. SocialManager crea un visitante aislado dentro del widget.
6. La primera conversación se crea al iniciar o enviar el primer mensaje.
7. Cada mensaje se persiste por el backend y se confirma con un ID idempotente.
8. Socket.IO entrega eventos en tiempo real; HTTP recupera historial y repara desconexiones.
9. Al regresar, la referencia opaca permite restaurar la sesión sin volver a pedir el formulario.

Nombre y teléfono son datos de contacto; nunca funcionan como contraseña o autorización.
