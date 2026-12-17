# API pública

## Ciclo de vida

- `init(options)`: carga configuración, monta el widget y restaura sesión.
- `open()`, `close()`, `toggle()`: controla la ventana.
- `destroy()`: elimina DOM, sockets, listeners y timers.
- `getState()`: devuelve una copia del estado observable.
- `updateConfig(partial)`: actualiza opciones y vuelve a montar la vista conservando estado e historial.

## Conversación

- `startConversation()`: crea o reutiliza la conversación abierta.
- `getHistory({ limit, offset })`: consulta mensajes autorizados.
- `updateVisitor({ name, phone })`: actualiza datos de contacto.

## Identidad verificada

- `setUser({ id, token })` y `setVerifiedIdentity(token)` requieren un token firmado y un verificador configurado en SocialManager. El ID por sí solo se rechaza.

## Eventos

```ts
const unsubscribe = MessagingWidget.on("message:received", (message) => {
  // Actualiza la interfaz anfitriona si corresponde.
});

unsubscribe();
```

Eventos disponibles: `ready`, `open`, `close`, `state:changed`, `message:received`, `message:sent`, `connection:changed` y `error`.
