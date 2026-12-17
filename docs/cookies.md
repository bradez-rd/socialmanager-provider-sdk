# Cookies y referencia local

## `default`

El SDK crea una cookie de primera parte cuyo nombre deriva de `widgetId`. Usa `SameSite=Lax`, `Secure` bajo HTTPS y la duración configurada por SocialManager.

## Personalizada

```ts
identity: {
  cookieReference: {
    mode: "custom",
    name: cookieName,
    createIfMissing: true,
    maxAgeDays: 30
  },
  persistVisitor: true,
  restoreHistory: true
}
```

El nombre debe proceder de la política real del sitio. El SDK no lee otras cookies.

## Deshabilitada

Usa `sessionStorage`; la identidad termina con la sesión de la pestaña y no se restaura entre visitas.

La referencia local es opaca y se guarda hasheada en el servidor. Aun así, debe protegerse frente a XSS porque permite solicitar una nueva sesión mientras siga vigente.
