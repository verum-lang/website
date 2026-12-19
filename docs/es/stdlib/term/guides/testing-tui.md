---
sidebar_position: 5
title: Pruebas de aplicaciones TUI
description: Pruebas unitarias para `update`, pruebas de instantáneas para `view` y pruebas de integración con un terminal virtual.
locale: "es"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "1ca0ea433fcdc824"
slug: "/es/docs/stdlib/term/guides/testing-tui"
---

# Pruebas de aplicaciones TUI {#testing-tui-applications}

Dado que la arquitectura Elm reifica todos los efectos como valores `Command` y
`view` es una función pura, las aplicaciones TUI en Verum resultan
excepcionalmente fáciles de probar. Tres capas de pruebas cubren toda la pila:

## 1. Pruebas unitarias de `update` {#1-unit-test-update}

Los dos modelos siguientes son SUYOS, no de la biblioteca: un modelo TUI es
cualquier registro sobre el que se implemente `update`. `CounterModel` se
presenta en la página del modelo; `DataModel` es el segundo que utiliza este
archivo, y se detalla aquí para que el bloque sea autocontenido:

```verum
type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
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
    assert_eq(lines[0], "╭─ Counter: 7 ──────────────╮");
    assert_eq(lines[2], "│ ↑ increment · ↓ decrement │");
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

:::caution{title="No incluido"}
Nada de esta sección existe. `VirtualTerminal`, `ManualRuntime`,
`type_keys`, `expect_row`, `run_one_frame` y
`block_on_with_fake_clock` no están presentes en `core/`. La búsqueda en el
código fuente para esta superficie de pruebas propuesta es:

```
grep -rlE 'VirtualTerminal|ManualRuntime|type_keys|expect_row|\
run_one_frame|block_on_with_fake_clock' core/ --include='*.vr' | wc -l   # 0
```

La forma mostrada a continuación es
el aspecto que tendría dicho entorno de pruebas; hoy en día, las capas 1 y 2
constituyen toda la funcionalidad disponible, y cubren más de lo que parece
porque `update` es puro y `view` renderiza en un `Buffer` de su propiedad.
:::

Para pruebas que requieran recorridos completos evento → Msg → renderizado,
controle un terminal simulado:

```verum
// SOLO FORMA — ninguno de estos nombres existe; véase la advertencia anterior.
let mut vt = VirtualTerminal.new(80, 24);
let mut app = MyModel.new();

vt.type_keys("hello\n");
vt.run_one_frame(&mut app);
vt.expect_row(0).contains("Hello, hello!");

vt.paste("pasted text");
vt.run_one_frame(&mut app);
vt.expect_row(1).contains("pasted text");
```

Un `VirtualTerminal` de este tipo POSEERÍA un `EscapeWriter` en memoria, un
`EventStream` simulado y un `Buffer`, de modo que alimentarlo con eventos y
ejecutar ciclos reprodujera de forma determinista el bucle real del terminal.
Hoy no existe ningún módulo `core.term.testing`: todo `core/term` consta de
`app`, `event`, `layout`, `raw`, `render`, `style` y `widget`.

### Asincronía determinista {#deterministic-async}

Para pruebas de `Command.Async`, reemplace el ejecutor del tiempo de ejecución
por uno manual:

```verum
// SOLO FORMA — `ManualRuntime` y `block_on_with_fake_clock` tampoco
// existen.
let mut rt = ManualRuntime.new();
let (done_rx, result) = rt.block_on_with_fake_clock(
    run_async(my_model),
    |events| {
        events.push(Msg.Tick(Instant.from_nanos(0)));
        events.push(Msg.Tick(Instant.from_nanos(0) + Duration.from_secs(1)));
    },
);
```

Un `ManualRuntime` así NUNCA programaría temporizadores reales, y `sleep(d)`
retornaría al instante con el reloj simulado avanzado en `d`. El tiempo verbal
importa: nada en `core/` hace esto actualmente.

## Qué probar y qué omitir {#what-to-test-what-to-skip}

Pruebe:

* Cada transición `Msg` → estado en `update` (camino feliz y casos límite).
* `view` para cada forma significativa del modelo (vacío, cargando, error,
  con datos).
* Enrutamiento de comandos: asegúrese de que `Command.task` se devuelva desde
  los mensajes correctos y con las entradas correctas.
* Despachadores de teclas: correspondencia entre combinaciones de teclas y
  mensajes `Msg`.

No pruebe:

* El bucle de eventos del tiempo de ejecución en sí (confíe en el marco).
* La salida exacta en bytes de secuencias de escape (el algoritmo de
  diferencias puede cambiar).
* El comportamiento dependiente del tiempo con relojes reales. No hay ningún
  reloj simulado al que recurrir —`ManualRuntime` es el diseño esbozado
  arriba, no un tipo que pueda instanciar—, así que compruebe el `Command` que
  DEVUELVE su `update` (`Command.Async`, `Command.Tick`) y deje la espera al
  tiempo de ejecución. Esa comprobación es pura y es la que detecta una
  transición incorrecta; una prueba que realmente espere no detecta nada
  adicional.

## Instantáneas en CI {#ci-snapshots}

Guarde las instantáneas de búfer en git. Cuando el renderizado cambie de forma
intencionada, regenere manualmente el búfer almacenado —actualmente no hay
ningún indicador para actualizar instantáneas— y las diferencias en la PR harán
que el cambio sea revisable línea por línea.
