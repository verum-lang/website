---
sidebar_position: 5
title: Pruebas de aplicaciones TUI
description: Pruebas unitarias para update, pruebas de instantáneas para view y pruebas de integración con un terminal virtual.
locale: "es"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/es/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Guía para probar modelos de core.term e instantáneas de Buffer; core-tests/term/app/command es stable y core-tests/term/app/accessibility es complete, mientras que las suites de renderizado de Capa 3 y del bucle completo de aplicación siguen unverified en INVENTORY.md."
---

# Pruebas de aplicaciones TUI {#testing-tui-applications}

Dado que la arquitectura Elm reifica las acciones con efectos secundarios en tiempo de ejecución como valores `Command` y
`view` es una función pura, las aplicaciones TUI en Verum resultan
excepcionalmente fáciles de probar. Tres capas de pruebas cubren toda la pila:

## Inicio rápido {#quick-start}

Ejecute una transición determinista de modelo directamente en `main()` sin iniciar un backend de terminal:

```verum
mount core.term.app.command.{Command, none};

type Msg is Increment | Decrement;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
        }
    }
}

fn main() {
    let mut m = Counter { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
    print(f"term testing ok: count={m.count}");
}
```

## 1. Pruebas unitarias de `update` {#1-unit-test-update}

Los dos modelos siguientes son SUYOS, no de la biblioteca: un modelo TUI es
cualquier registro sobre el que se implemente `update`. Tanto `CounterModel`
como `DataModel` se detallan aquí para que cada bloque de prueba en esta página
sea autocontenido:

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};
mount core.term.event.{Event, KeyCode};
mount core.term.layout.Rect;
mount core.term.render.Buffer;
mount core.term.style.Style;
mount core.term.widget.{Block, Borders, Line, Paragraph, Widget};

type Msg is Increment | Decrement | Load;

type CounterModel is { count: Int };

implement CounterModel {
    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Increment => { self.count += 1; none() }
            Msg.Decrement => { self.count -= 1; none() }
            Msg.Load      => none(),
        }
    }

    public fn handle_event(&self, ev: Event) -> Maybe<Msg> {
        match ev {
            Event.Key(k) if k.code() is KeyCode.Up   => Maybe.Some(Msg.Increment),
            Event.Key(k) if k.code() is KeyCode.Down => Maybe.Some(Msg.Decrement),
            _ => Maybe.None,
        }
    }

    public fn widget(&self) -> Paragraph {
        Paragraph.new().text([Line.raw(" ↑ increment · ↓ decrement ")])
            .block(Block.new().borders(Borders.ALL).title(f" Counter: {self.count} "))
            .style(Style.new())
    }
}

type LoadRowsTask is ();

implement AppFuture<Msg> for LoadRowsTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Increment)
    }
}

type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }

    public fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Load => {
                self.loading = true;
                task(LoadRowsTask)
            }
            _ => none(),
        }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // correcto: solicitamos una tarea
        _ => panic("expected Async"),
    }
}
```

Como `update` es puro, puede recorrer flujos completos de usuario con una lista
de valores `Msg` y comprobar el estado final del modelo sin necesidad de
simuladores (*mocks*).

## 2. Pruebas de instantáneas de `view` {#2-snapshot-test-view}

Renderice en un búfer de tamaño fijo y compare su proyección como cadena:

`Frame` no tiene constructor público —una prueba no puede construir uno—, por lo
que una prueba de instantáneas desciende un nivel, hasta el `Buffer` en el que
renderiza un widget. `Widget.render(area, buf)` es el punto de enlace:

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭ Counter: 7 ────────────────╮");
    assert_eq(lines[1], "│ ↑ increment · ↓ decrement  │");
}
```

`Buffer` también incluye `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` y `reset`.

:::caution{title="Sin ayudante de instantáneas"}
`snapshot_assert` y `core.test.snapshot` no existen: no hay ningún directorio
`core/test/`. Compare contra literales como se muestra arriba o escriba el
archivo usted mismo; nada en la biblioteca realiza el ciclo de escribir y
comparar diferencias.
:::

## 3. Pruebas de integración con un terminal virtual {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Sin entorno de terminal virtual"}
`core.term` proporciona siete submódulos (`raw`, `event`, `style`, `render`,
`layout`, `widget` y `app`). No incluye un módulo `core.term.testing`, ni un
entorno de terminal virtual, ni un ejecutor asíncrono con reloj simulado.
:::

Para probar recorridos completos de varios pasos evento → `Msg` → renderizado en
memoria, construya valores `Event` directamente con `KeyEvent.press` (o
decodifique secuencias de bytes sin procesar mediante `InputParser` de
`core.term.event`), páselos a `handle_event` y `update`, y renderice el modelo
resultante en un `Buffer`:

```verum
mount core.term.event.{Event, KeyCode, KeyEvent};
mount core.term.layout.Rect;
mount core.term.render.Buffer;

@test
fn key_event_updates_and_renders_buffer() {
    let mut m = CounterModel { count: 0 };
    let ev = Event.Key(KeyEvent.press(KeyCode.Up));
    if let Maybe.Some(msg) = m.handle_event(ev) {
        let cmd = m.update(msg);
        assert(cmd.is_noop());
    }
    assert_eq(m.count, 1);

    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);
    assert_eq(buf.to_lines()[0], "╭ Counter: 1 ────────────────╮");
}
```

### Asincronía determinista {#deterministic-async}

Dado que `core.term.app` no proporciona un ejecutor manual ni de reloj simulado,
pruebe el comportamiento asíncrono y temporizado verificando los valores `Command`
que devuelve `update` (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) y probando directamente el `AppFuture<Msg>` subyacente o las
funciones auxiliares.

## Qué probar y qué omitir {#what-to-test-what-to-skip}

Pruebe:

* Cada transición `Msg` → estado en `update` (camino feliz y casos límite).
* `view` para cada forma significativa del modelo (vacío, cargando, error,
  con datos).
* Enrutamiento de comandos: asegúrese de que `task(...)` (`Command.Async`) y
  otros constructores de comandos de `core.term.app.command` se devuelvan desde
  los mensajes `Msg` correctos.
* Despachadores de teclas: correspondencia entre entradas `Event` / `KeyEvent` y
  mensajes `Msg` mediante `handle_event`.

No pruebe:

* El bucle de eventos del tiempo de ejecución en sí (confíe en el marco).
* La salida exacta en bytes de secuencias de escape (el algoritmo de
  diferencias puede cambiar).
* El comportamiento dependiente del tiempo con relojes reales. Compruebe el
  `Command` que devuelve su `update` (`Command.Async`, `Command.Tick`) y deje
  la espera al tiempo de ejecución. Esa comprobación es pura y detecta una
  transición incorrecta sin necesidad de esperar.

## Instantáneas en CI {#ci-snapshots}

Guarde las instantáneas de búfer en git. Cuando el renderizado cambie de forma
intencionada, regenere manualmente el búfer almacenado —actualmente no hay
ningún indicador para actualizar instantáneas— y las diferencias en la PR harán
que el cambio sea revisable línea por línea.
