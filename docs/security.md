# Seguridad y privacidad

- El backend autoriza por `profileId`, widget, visitante y conversación.
- El dominio registrado se valida en cada operación inicial y en el handshake realtime.
- `widgetId` es público y nunca concede acceso a datos privados.
- Las credenciales de visitante son firmadas, expiran y pueden revocarse.
- La referencia de restauración se guarda hasheada en PostgreSQL.
- Los mensajes se validan, limitan y persisten antes de publicarse.
- HTML, CSS y SVG personalizados no ejecutan JavaScript.
- Los enlaces alternativos aceptan únicamente HTTP(S), `mailto:` y `tel:`.
- Producción debe usar HTTPS/WSS.
- El SDK no lee cookies privadas del sitio anfitrión.

El operador debe definir retención, consentimiento y eliminación de datos de contacto conforme a su jurisdicción. No registres tokens, nombres, teléfonos ni mensajes completos en logs del navegador.
