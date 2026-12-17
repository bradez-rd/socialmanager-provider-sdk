# Identidad

La identidad separa cuatro conceptos:

- `widgetId`: referencia pública del widget.
- `visitorId`: referencia pública del visitante dentro del widget.
- `conversationId`: referencia pública autorizada de una conversación.
- token de sesión: credencial firmada, expirable y limitada por widget, visitante, perfil y dominio.

Ni el nombre, teléfono, cookie, `widgetId`, `visitorId` ni `conversationId` autorizan por sí solos una consulta de historial.

`setUser()` exige un token firmado por el backend integrador. El MVP mantiene el método bloqueado hasta que SocialManager tenga configurado un verificador para ese integrador; pasar solamente un ID nunca suplanta al visitante.
