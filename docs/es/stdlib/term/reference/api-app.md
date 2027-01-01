---
sidebar_position: 2
title: Referencia de API — marco de aplicaciones
description: Model, Command, Subscription, run, run_async, avisos interactivos y marcadores de accesibilidad OSC 133.
status: partial
status_detail: "core-tests/term/app/accessibility es complete y core-tests/term/app/command es stable bajo el intérprete; core-tests/term/app/{app, prompt, subscription} cuentan con cobertura parcial bajo el intérprete, mientras que la ejecución del bucle de eventos en un TTY activo y la paridad AOT nativa se siguen por separado."
locale: "es"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "6ee9891e9412f363"
slug: "/es/docs/stdlib/term/reference/api-app"
---

# Referencia de API — marco de aplicaciones {#api-reference-application-framework}

Todos los tipos y funciones de la Capa 6 residen en `core.term.app` (implementados a lo largo de `core.term.app.{app, command, subscription, prompt, accessibility}`).

## Inicio rápido {#quick-start}

Construya y combine valores tipados `Command<Msg>` y `Subscription<Msg>` con `none()`, `quit()`, `.and(...)`, `interval(...)` y `sub_batch(...)`:

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, none, quit};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, batch as sub_batch,
};

type Msg is Inc | Tick | Stop;

fn emit_tick() -> Msg { Msg.Tick }

fn main() {
    let c0: Command<Msg> = none();
    let c1: Command<Msg> = quit();
    let combined = c0.and(c1);
    assert(none<Msg>().is_noop());
    assert(!combined.is_noop());

    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(250), emit_tick),
    ]);
    assert(sub is Subscription.Batch(_));
    print("term app command + subscription ok\n");
}
```

## Protocolo `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(@noescape &self) -> Command<Self.Msg> { Command.Noop }
    fn update(@noescape &mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(@noescape &self, @noescape frame: &mut Frame);
    fn handle_event(@noescape &self, event: Event) -> Maybe<Self.Msg> { Maybe.None }
    fn subscriptions(@noescape &self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(@noescape &mut self) {}
};
```

## `AppMessage<Msg>`

Sobre interno de mensajes entregado al bucle del tiempo de ejecución (las
implementaciones de `Model` de usuario solo observan `Self.Msg`):

```verum
public type AppMessage<Msg> is
    | User(Msg)
    | TermEvent(Event)
    | Tick(Instant)
    | Quit;
```

## `Command<Msg>` {#command}

```verum
public type AppFuture<Msg> is protocol {
    fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>;
};

public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// Constructores de función libre (reexportados por core.term.app)
public fn none<Msg>() -> Command<Msg>;
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>;
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>;
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>;
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>;
public fn quit<Msg>() -> Command<Msg>;

// Combinadores
implement<Msg> Command<Msg> {
    public fn is_noop(&self) -> Bool;
    public fn and(self, other: Command<Msg>) -> Command<Msg>;   // distribución en paralelo; absorbe Noop
    public fn then(self, other: Command<Msg>) -> Command<Msg>;  // en serie; aplana Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type AppStream<Msg> is protocol {
    fn poll_msg_next(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Maybe<Msg>>;
};

public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

// Constructores de función libre tal como los reexporta `core.term.app`:
public fn sub_none<Msg>() -> Subscription<Msg>;
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>;
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>;
public fn sub_from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>;
public fn sub_batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>;
```

:::note{title="Alias de constructores de suscripciones en core.term.app"}
`core.term.app.subscription` define `none`, `from_stream` y `batch`. El paraguas `core.term.app` los reexporta como **`sub_none`**, **`sub_from_stream`** y **`sub_batch`** para que no colisionen con `core.term.app.command.{none, batch}`.
:::

## Puntos de entrada {#entry-points}

```verum
/// Entrada síncrona — ejecuta el bucle cooperativo de sondeo `AppPlan`
/// (`noop_context()`) junto con la entrada síncrona de `EventStream`.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Entrada asíncrona — envoltorio `async fn` que delega en el mismo bucle
/// síncrono de sondeo (actualmente bloquea el hilo llamador sin ceder el control).
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Avisos interactivos {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Un aviso interactivo renderiza un fotograma antes de leer eventos de teclado de la entrada estándar y restaura la terminal al salir. Los fallos de configuración, dibujo, entrada y restauración de terminal se propagan mediante `IoResult`.

- `select` y `multi_select` devuelven índices basados en cero; las listas de opciones vacías devuelven `Maybe.None` o una lista vacía de inmediato sin abrir la terminal. Pulsar Escape cancela con el mismo resultado vacío.
- En `confirm`, Intro, Escape, `n` y `N` responden `false`; `y` e `Y` responden `true`.
- `input` y `password` usan la aproximación de fronteras de grafema (moviendo y borrando un carácter base junto con su marca combinatoria, y mostrando un glifo de máscara por grupo en `password`). Intro acepta; Escape devuelve texto vacío.
- Como Escape, los acordes con Alt y las secuencias de flechas comparten el byte inicial `0x1B`, el lector de avisos espera hasta 30 ms por un byte posterior antes de tratar un Escape aislado como cancelación.

## Accesibilidad (`core.term.app.accessibility`) {#accessibility-core-term-app-accessibility}

`core.term.app` reexporta `SemanticZone`, `Politeness` y `write_semantic_zone`. Los cuatro auxiliares prácticos `mark_*` se importan directamente desde `core.term.app.accessibility`:

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { public exit_code: Int }
    | Region { public role: Text, public label: Text }
    | Live { public politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter)) -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Estas funciones emiten secuencias OSC 133 consumidas por shells y emuladores de terminal (iTerm2, WezTerm, Ghostty, Kitty) para saltar entre avisos, seleccionar salidas de comandos y navegar con lectores de pantalla.
