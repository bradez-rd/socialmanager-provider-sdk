# Protocolo WebSocket

Namespace Socket.IO: `/messaging`.

La autenticación del handshake usa `auth.token`, emitido por el endpoint de sesión. El servidor valida firma, expiración, sesión, widget, visitante, perfil y dominio de `Origin`.

## Cliente → servidor

- `conversation.start`
- `message.send`: `{ conversationId?, body, clientMessageId }`
- `message.read`: `{ conversationId }`
- `typing.start`: `{ conversationId }`
- `typing.stop`: `{ conversationId }`

## Servidor → cliente en Fase 1

- `connection.ready`
- `conversation.started`
- `message.created`
- `message.delivered`
- `message.read`

Los errores de conexión se reciben mediante `connect_error` de Socket.IO. `connection.error`, `conversation.closed` y la escritura del agente quedan reservados para la ampliación del protocolo; el SDK no debe asumir que se emiten en la Fase 1.

`clientMessageId` identifica intentos lógicos y permite responder idempotentemente a reintentos. Después de una desconexión, el cliente consulta historial HTTP para completar eventos perdidos.
