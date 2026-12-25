---
sidebar_position: 4
title: Teclado y ratón
description: Gestión de la entrada a todos los niveles — desde coincidencia de patrones con KeyCode hasta ratón SGR.
locale: "es"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "18ee3b7d2337a064"
slug: "/es/docs/stdlib/term/guides/keyboard-mouse"
status: unverified
status_detail: "Guía sobre el manejo de teclado y ratón SGR en core.term.event; core-tests/term/event/{keys, types} siguen sin verificar en INVENTORY.md."
---

# Teclado y ratón {#keyboard-mouse}

## Eventos de teclado {#key-events}

Una entrada de teclado llega como `Event.Key(ke)`. Lea su código de tecla con
`ke.code()` y compruebe sus modificadores con `ke.modifiers()`. El `InputParser` ANSI
emite `KeyEventKind.Press` para sus secuencias de teclas reconocidas.

### Coincidencia de patrones {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // la variante es `Fn`, no `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Patrones habituales {#common-patterns}

* **Navegación estilo Vim** — `KeyCode.Char('j') | KeyCode.Down` en una misma rama.
* **Atajos globales** — intercepte antes del despacho por modo en `handle_event`:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Cambios de modo** — almacene un `Mode` en su modelo y haga coincidencia sobre él primero.

## Eventos de ratón {#mouse-events}

En modo SGR, un informe de ratón llega como `Event.Mouse(me)`. El analizador
convierte la columna y la fila en base uno del terminal a una posición en base cero.
Use `me.kind()` para distinguir acciones de botones, movimiento y entrada de rueda. Shift,
Alt y Ctrl siguen disponibles a través de `me.modifiers()`.

Variantes de `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` con `button: Left | Right | Middle`
* `Moved` — puntero sobre el terminal sin botón pulsado
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Comprobación de impacto {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // clic dentro del widget
}
```

### Gestión de arrastre {#drag-handling}

Mantenga una bandera `dragging: Bool` en el estado y use `Drag(button)` mientras esté
activa. El método `handle_mouse` del widget `Split` muestra este patrón.

## Eventos de pegado {#paste-events}

Si el pegado entre corchetes (*bracketed paste*) está habilitado (por defecto en el marco de aplicaciones), todo el
contenido pegado llega como un único `Event.Paste(Text)`, nunca
intercalado con pulsaciones de teclas. Esto es importante para campos de contraseña y cualquier
entrada que pudiera ser explotada mediante suplantación de pegado (*paste-spoofing*).

## Eventos de foco {#focus-events}

`Event.FocusGained` / `Event.FocusLost` en terminales que admiten el modo 1004.
Útil para:

* pausar animaciones / temporizadores cuando la ventana está en segundo plano
* escribir un marcador de «editando actualmente» para indicaciones de shell
* actualizar datos que hayan podido cambiar mientras la ventana estaba sin foco

## Despachadores predeterminados {#default-dispatchers}

Los widgets con gestión de teclado integrada exponen `handle_key(ke)` devolviendo
`Bool`:

| Widget | Atajos |
|---|---|
| `TextInput` | Estilo Emacs (véase la [referencia](../reference/api-widgets.md#textinput)) |
| `TextArea` | Emacs ligero + Intro inserta salto de línea |
| `Dropdown` | Arriba/Abajo/RePág/AvPág/Inicio/Fin/Intro/Esc/Retroceso para búsqueda |
| `Split` mediante `SplitState.handle_resize_key` | Redimensionado con Ctrl+Flecha |

Su `handle_event` debería:

1. Despachar primero los atajos globales.
2. Enrutar hacia el `handle_key` del widget con el foco.
3. Recurrir a las acciones a nivel de aplicación como respaldo.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Global
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Por widget enfocado
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

Luego en `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
