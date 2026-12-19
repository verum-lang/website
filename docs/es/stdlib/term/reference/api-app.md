---
sidebar_position: 2
title: Referencia de API — marco de aplicaciones
description: Referencia de Model, Command, Subscription, run y run_async.
locale: "es"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "1e5f02e46a6ccad6"
slug: "/es/docs/stdlib/term/reference/api-app"
---

# Referencia de API — marco de aplicaciones {#api-reference-application-framework}

Todos los símbolos residen en `core.term.app`; la mayoría se reexportan desde
`core.term.app.*`.

## Protocolo `Model` {#model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

## `Command<Msg>` {#command}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)
    | Async(Heap<dyn Future<Output = Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// constructores
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: Future<Output = Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// combinadores
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // abanico paralelo; absorbe Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // en serie; aplana Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn Stream<Item = Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn Stream<Item = Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Puntos de entrada {#entry-points}

```verum
/// Entrada síncrona — bloquea internamente sobre el tiempo de ejecución asíncrono.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Entrada asíncrona — se integra con futuros de usuario mediante select / join.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Indicadores interactivos {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Un indicador interactivo renderiza un fotograma antes de leer el siguiente evento
de tecla desde la entrada estándar. Al salir, intenta restaurar el terminal. Los
fallos de configuración, dibujado y entrada se propagan a través de `IoResult`.
Si se aceptó o canceló una respuesta, un fallo de restauración se devuelve al
llamador.

Ambas funciones de selección devuelven índices basados en cero. Las opciones
vacías producen `Maybe.None` o una lista vacía de inmediato. Escape devuelve los
mismos valores. En `confirm`, Enter, Escape y `n` responden `false`, mientras
que `y` responde `true`. Ambas letras también se aceptan en mayúsculas.

`input` y `password` utilizan la aproximación de límites de grafemas del widget
de texto. Por ejemplo, mueven y eliminan juntos una letra y su acento
combinado, y `password` muestra un único glifo de máscara para ese par. Enter
devuelve el texto editado y un evento Escape devuelve texto vacío.

Un terminal puede enviar el mismo byte inicial para Escape, Alt y las teclas de
flecha. El lector de eventos espera hasta 30 milisegundos por el siguiente byte.
Pulsar Escape por sí solo cancela el indicador transcurrido ese intervalo.

## Accesibilidad {#accessibility}

```verum
public type SemanticZone is
    | Prompt
    | CommandInput
    | CommandOutput
    | CommandEnd { exit_code: Int }
    | Region { role: Text, label: Text }
    | Live { politeness: Politeness };

public type Politeness is Off | Polite | Assertive;

public fn write_semantic_zone(writer: &mut (dyn EscapeWriter), zone: SemanticZone) -> IoResult<()>;
public fn mark_prompt_start(writer: &mut (dyn EscapeWriter))      -> IoResult<()>;
public fn mark_command_input(writer: &mut (dyn EscapeWriter))     -> IoResult<()>;
public fn mark_command_output(writer: &mut (dyn EscapeWriter))    -> IoResult<()>;
public fn mark_command_end(writer: &mut (dyn EscapeWriter), exit_code: Int) -> IoResult<()>;
```

Estas funciones emiten secuencias OSC 133; los shells integrados (`iTerm`,
`WezTerm`, `Ghostty`, `Kitty`) las utilizan para la semántica de desplazamiento
atrás e integración con lectores de pantalla.
