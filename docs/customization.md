# Personalización

El widget usa Shadow DOM para impedir que el CSS del host modifique su estructura accidentalmente.

## Capa visual

El elemento anfitrión del widget tiene una capa alta por defecto para permanecer visible en páginas de terceros. Si el sitio tiene una escala propia de superposiciones, puede asignar un entero válido a la propiedad CSS `--socialmanager-widget-z-index` en el elemento `socialmanager-messaging-*` o en un ancestro. La capa se aplica al anfitrión completo, por lo que el panel y el lanzador respetan el mismo orden frente a los modales del sitio.

## Tema

Configura `theme.primaryColor`, `secondaryColor`, `mode`, `fontFamily` y `borderRadius`.

## Launcher

El botón ocupa solo su esquina. El contenedor transparente deja pasar los clics.
La página puede consultar el atributo `data-socialmanager-position` del anfitrión
y reservar espacio junto a otros controles mientras el chat esté montado.
Por ejemplo, para colocar una acción junto al chat en la esquina inferior derecha,
define las mismas dimensiones en ambos componentes.

```css
:root {
  --socialmanager-widget-inset: 16px;
  --socialmanager-launcher-size: 56px;
}
body:has([data-socialmanager-position="bottom-right"]) .mi-accion {
  right: calc(max(var(--socialmanager-widget-inset), env(safe-area-inset-right, 0px)) + var(--socialmanager-launcher-size) + 12px);
}
```

Si omites estas propiedades, el SDK usa el tamaño configurado en SocialManager
y un margen de 20 px en escritorio o 12 px en móvil.

`launcher.SVG`, `openSVG` y `closeSVG` aceptan SVG declarativo. Usa `currentColor` para heredar `launcher.color`.

Se eliminan o rechazan:

- scripts y handlers `on*`;
- `foreignObject`, iframes, objetos y contenido embebido;
- `href`, referencias remotas y protocolos ejecutables;
- etiquetas fuera de la allowlist.

## HTML y CSS

`HTML` admite contenido semántico limitado; `CSS` se inserta dentro del Shadow DOM. No se permiten `@import`, URLs remotas, `expression`, `javascript:` ni cierres de etiqueta de estilo.

Prefiere la configuración estructurada. Usa HTML/CSS únicamente para ajustes que no puedan expresarse con el contrato principal.
