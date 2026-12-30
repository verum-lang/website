---
sidebar_position: 4
title: Renderizado
description: Celdas, búferes, diferencias, salida sincronizada — cómo un fotograma se convierte en bytes de terminal.
locale: "es"
canonicalId: "stdlib/term/concepts/rendering"
canonicalSha256: "995e73b8c6d65679"
slug: "/es/docs/stdlib/term/concepts/rendering"
status: partial
status_detail: "Guía conceptual de core.term.render; core-tests/term/render/viewport y el renderizado de widgets en Buffer sin pantalla (headless) pasan bajo el intérprete (partial), mientras que core-tests/term/render/{diff, graphics} permanecen unverified."
---

# Renderizado {#rendering}

Un `Frame` es una vista de solo escritura sobre un `Buffer`. Un `Buffer` es una
`List<RenderCell>` plana indexada por `y * width + x` (`core.term.render`
reexporta `RenderCell` como `Cell`). Cada celda almacena un grupo
de grafemas extendido (texto UTF-8) más su `Style`.

```verum
public type RenderCell is {
    grapheme: Text,    // grupo extendido UAX #29, p. ej. "a", "ñ", "漢"
    style:    Style,
    skip:     Bool,    // segunda celda de un grupo ancho
};
```

## Inicio rápido {#quick-start}

Reserve un `Buffer` sin terminal, escriba texto con estilo en coordenadas de celda y verifique los límites:

```verum
mount core.term.render.{Buffer};
mount core.term.style.{Style};

fn main() {
    let mut buf = Buffer.new(20, 4);
    buf.set_string(2, 1, &"Verum TUI", Style.new());
    assert_eq(buf.width(), 20);
    assert_eq(buf.height(), 4);
    assert(buf.in_bounds(2, 1));
    print(f"term render ok: {buf.width()}x{buf.height()}");
}
```

## Doble búfer {#double-buffering}

El `Terminal` posee dos búferes:

```mermaid
flowchart LR
    V[model.view] -->|escribe| Next["next: Buffer"]
    Flush["flush_diff(prev, next)"]
    Next --> Flush --> T[Bytes de terminal]
    Flush --> Swap["swap(prev, next)"]
    Swap --> Prev["prev: Buffer"]
```

* `model.view(frame)` rellena `next`.
* `flush_diff` recorre `prev` y `next` celda por celda y emite las secuencias de
  escape mínimas para pasar de `prev → next` en el terminal real.
* Los búferes se intercambian; el antiguo `next` pasa a ser el nuevo `prev`.

Para un modelo que dibuja directamente, llame a `terminal.begin_frame()?` para limpiar el
búfer de dibujo y recoger los cambios de tamaño del terminal. Pase `terminal.frame_mut()` a
la vista y luego llame a `terminal.present()?` para escribir los cambios y aplicar la
posición de cursor solicitada. `terminal.draw(callback)` realiza los mismos tres
pasos.

Después de `terminal.init()?`, llame a `terminal.restore()` para restaurar el cursor,
salir de la pantalla alternativa y restablecer la configuración original de entrada. La restauración
intenta cada paso adquirido y devuelve el primer error de E/S. Puede reintentarlo
tras un error. Repetir una restauración exitosa no produce ninguna salida en el terminal.

## Algoritmo de diferencias {#diff-algorithm}

`flush_diff` tiene tres rutas rápidas:

| Ruta rápida | Desencadenante | Bytes emitidos |
|---|---|---|
| **Salto de fila** | Toda la fila igual en `prev` y `next` | 0 |
| **Avance natural** | La siguiente celda es `(cursor_x + 1, cursor_y)` | 0 (solo la celda) |
| **CUF/CUB único** | El movimiento es horizontal dentro de la misma fila | `ESC [ n C` o `ESC [ n D` |
| Respaldo | Cualquier otro movimiento | `CUP (y;x)` absoluto |

Las transiciones de estilo se fusionan: las celdas sucesivas con el mismo estilo comparten
una sola secuencia SGR. Cuando se *borra* un modificador (por ejemplo, al pasar de negrita a
normal), el algoritmo emite `CSI 0 m` para restablecer y luego vuelve a aplicar
el estilo objetivo; la mayoría de los terminales no tienen un código SGR de un solo byte para quitar la negrita.

## Salida sincronizada (Modo 2026) {#synchronized-output-mode-2026}

El fotograma completo se envuelve así:

```
ESC [ ? 2026 h   (iniciar actualización sincronizada)
 … todas las diferencias …
ESC [ ? 2026 l   (fin)
```

Los terminales compatibles almacenan en búfer toda la secuencia y la confirman de forma atómica
o permanecen en el fotograma anterior, sin desgarros (*tearing*). Los terminales incompatibles ignoran la
secuencia de modo privado DECSET/DECRST (`?2026h` / `?2026l`) y renderizan como si no existiera.

## Anchuras de celda (Unicode) {#cell-widths-unicode}

`RenderCell.width()` (accesible como `Cell.width()`) se calcula mediante
`grapheme_width()`, que aproxima UAX #11 + UTS #51:

* **0 columnas** — marcas combinantes (Mn/Me, muchos sistemas de escritura), ZWJ, selectores
  de variación, formato BiDi, guion blando.
* **2 columnas** — East Asian Wide / Fullwidth, ideogramas unificados CJK,
  sílabas Hangul, Extended_Pictographic.
* **anulación de presentación emoji** — una base pictográfica + `U+FE0F` (VS16)
  se fuerza a 2 columnas; una pictográfica + `U+FE0E` (VS15) vuelve a 1.
* **banderas** — dos símbolos indicadores regionales adyacentes en el grupo se renderizan
  juntos como 2 columnas.

Los grupos anchos ocupan dos celdas adyacentes; la segunda se marca como `skip` para que el
renderizador de diferencias no emita un medio glifo suelto.

## Modos de ventana gráfica {#viewport-modes}

```verum
// Reexportado por `core.term.render` como `Viewport` (alias de `RenderViewport`)
public type Viewport is
    | Fullscreen                       // ocupa todo el terminal
    | Inline { public height: Int }    // últimas `height` filas, historial arriba
    | Fixed { public area: Rect };     // rectángulo explícito, para incrustación
```

`core.term.render.viewport` define `Viewport` (`RenderViewport`) para modelar
la geometría de renderizado en pantalla completa, en línea y de región fija. Actualmente,
`Terminal.new()` siempre inicializa `Fullscreen` y `Terminal.enter()` entra en
la pantalla alternativa de forma incondicional; las sesiones en línea y de región fija deben
gestionarse directamente sobre `RawTerminal` y `Buffer` / `flush_diff`.

## Protocolos gráficos {#graphics-protocols}

Módulo: `core.term.render.graphics`

```verum
public type GraphicsRenderer is protocol {
    fn render_image(&mut self, @noescape data: &[Byte], format: ImageFormat, area: Rect) -> IoResult<()>;
    fn clear_images(&mut self, area: Rect) -> IoResult<()>;
};

public fn create_graphics_renderer(
    caps: &TermCapabilities,
    w: &mut (dyn EscapeWriter),
) -> Heap<dyn GraphicsRenderer>;
```

`create_graphics_renderer` selecciona automáticamente:

1. **Protocolo gráfico de Kitty** (APC en base64, preferido)
2. **Sixel** acepta píxeles RGB24. Otros formatos devuelven `IoErrorKind.Unsupported` antes de que el renderizador escriba una secuencia de control.
3. **Imágenes en línea de iTerm2** (OSC 1337)
4. **Respaldo Braille** (U+2800..U+28FF, funciona en todas partes)

## Ajustes de rendimiento {#performance-knobs}

* **Asignaciones.** `Buffer.new(w, h)` asigna una `List<RenderCell>` de tamaño
  `w * h`; cambiar de tamaño es infrecuente. Evite crear `Buffer` desechables por fotograma:
  mute el búfer del fotograma en su lugar.
* **Orden de aplicación de estilo.** `buf.set_style(rect, style)` parchea cada celda;
  prefiera pasar el estilo objetivo directamente a `Buffer.set_string` y `RenderCell.set_char`
  para omitir la segunda pasada.
* **Sensibilidad al salto de fila.** Si su aplicación vuelve a dibujar todo de forma idéntica
  en cada fotograma, la ruta rápida a nivel de fila garantiza que se emitan cero bytes y
  el bucle se bloquea en `poll` durante todo el presupuesto del fotograma.
