---
sidebar_position: 2
title: Dokumentacja API — framework aplikacji
description: "Protokół Model, typy Command i Subscription oraz punkty wejścia run i run_async."
locale: "pl"
canonicalId: "stdlib/term/reference/api-app"
canonicalSha256: "48b344811306606c"
slug: "/pl/docs/stdlib/term/reference/api-app"
---

# Dokumentacja API — framework aplikacji {#api-reference-application-framework}

Wszystkie symbole znajdują się w `core.term.app`; większość jest reeksportowana z
`core.term.app.*`.

## Protokół `Model` {#model-protocol}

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
    | Async(Heap<dyn AppFuture<Msg>>)
    | Batch(List<Command<Msg>>)
    | Sequence(List<Command<Msg>>)
    | Tick(Duration, fn() -> Msg)
    | Quit;

// konstruktory
public fn none<Msg>() -> Command<Msg>
public fn perform<Msg>(f: fn() -> Msg) -> Command<Msg>
public fn task<Msg, F: AppFuture<Msg>>(fut: F) -> Command<Msg>
public fn batch<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn sequence<Msg>(cmds: List<Command<Msg>>) -> Command<Msg>
public fn tick<Msg>(delay: Duration, f: fn() -> Msg) -> Command<Msg>
public fn quit<Msg>() -> Command<Msg>

// kombinatory
implement<Msg> Command<Msg> {
    fn is_noop(&self) -> Bool
    fn and(self, other: Command<Msg>) -> Command<Msg>    // rozgałęzienie równoległe; pochłania Noop
    fn then(self, other: Command<Msg>) -> Command<Msg>   // wykonanie szeregowe; spłaszcza Sequence
}
```

## `Subscription<Msg>` {#subscription}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);

public fn none<Msg>() -> Subscription<Msg>
public fn interval<Msg>(period: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn every<Msg>(period: Duration, f: fn(Instant) -> Msg) -> Subscription<Msg>
public fn once<Msg>(delay: Duration, f: fn() -> Msg) -> Subscription<Msg>
public fn from_stream<Msg>(s: Heap<dyn AppStream<Msg>>) -> Subscription<Msg>
public fn batch<Msg>(subs: List<Subscription<Msg>>) -> Subscription<Msg>
```

## Punkty wejścia {#entry-points}

```verum
/// Wejście synchroniczne — wewnętrznie blokuje na środowisku asynchronicznym.
public fn run<M: Model>(model: M) -> IoResult<()>;

/// Wejście asynchroniczne — integruje się z obiektami future użytkownika przez select / join.
public async fn run_async<M: Model>(model: M) -> IoResult<()>;
```

## Zapytania interaktywne {#prompts}

```verum
public fn confirm(message: Text) -> IoResult<Bool>;
public fn select(message: Text, options: &List<Text>) -> IoResult<Maybe<Int>>;
public fn input(message: Text) -> IoResult<Text>;
public fn multi_select(message: Text, options: &List<Text>) -> IoResult<List<Int>>;
public fn password(message: Text) -> IoResult<Text>;
```

Zapytanie interaktywne renderuje klatkę przed odczytaniem kolejnego zdarzenia klawiatury ze
standardowego wejścia. Przy wyjściu próbuje przywrócić stan terminala. Błędy konfiguracji,
rysowania oraz wejścia propagują przez `IoResult`. Jeśli odpowiedź
została zaakceptowana lub anulowana, błąd przywracania jest zwracany do wywołującego.

Obie funkcje wyboru zwracają indeksy liczone od zera. Pusta lista opcji daje
natychmiastowo `Maybe.None` lub pustą listę. Escape zwraca te same
wartości. W `confirm` klawisze Enter, Escape i `n` dają odpowiedź `false`, natomiast `y`
odpowiada `true`. Obie litery akceptują także wielkie znaki.

`input` i `password` korzystają z przybliżenia granic grafemów z widżetu
tekstowego. Na przykład przesuwają i usuwają literę razem z jej
łączącym akcentem, a `password` wyświetla jeden glif maskujący dla
takiej pary. Enter zwraca edytowany tekst, a zdarzenie Escape zwraca pusty
tekst.

Terminal może wysłać ten sam początkowy bajt dla klawisza Escape, Alt i klawiszy strzałek.
Czytnik zdarzeń czeka do 30 milisekund na kolejny bajt. Naciśnięcie
samego klawisza Escape anuluje zapytanie po upływie tego czasu.

## Dostępność {#accessibility}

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

Emitują one sekwencje OSC 133; integrujące się powłoki (`iTerm`, `WezTerm`,
`Ghostty`, `Kitty`) wykorzystują je do semantyki bufora przewijania oraz integracji z czytnikami
ekranu.
