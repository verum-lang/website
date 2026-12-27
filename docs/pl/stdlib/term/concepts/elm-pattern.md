---
sidebar_position: 2
title: Wzorzec Elm
description: Model / update / view / subscriptions w języku Verum z pełną integracją asynchroniczności.
locale: "pl"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "881c6406cff99c63"
slug: "/pl/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Przewodnik koncepcyjny po architekturze Model / Command / Subscription modułu core.term.app; core-tests/term/app/command ma status stable, a core-tests/term/app/accessibility ma status complete, natomiast pełna pętla zdarzeń i monity pozostają niezweryfikowane w INVENTORY.md."
---

# Wzorzec Elm w języku Verum {#the-elm-pattern-in-verum}

Szkielet TUI w języku Verum jest zbudowany wokół architektury Elm (TEA — The Elm Architecture): czystej
funkcji przejścia stanu, czystej funkcji widoku oraz zreifikowanego opisu
akcji czasu wykonania ze skutkami ubocznymi (poleceń), które powinno wykonać środowisko uruchomieniowe
— odrębnych od właściwości obliczeniowych czasu kompilacji w Verum. TEA nie jest jedynie wyborem
stylistycznym — to właśnie dzięki niej szkielet zapewnia za darmo współbieżność strukturalną,
deterministyczne testy i bezpieczne anulowanie.

```mermaid
flowchart LR
    subgraph Runtime["Środowisko uruchomieniowe"]
      E["Event<br/>Klawiatura / Mysz / Zmiana rozmiaru"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[("Nowy stan")]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Every · Once · Stream"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R["Renderowanie"]
    end
```

## Szybki start {#quick-start}

Uruchom bezpośrednio w `main()` czystą maszynę stanów `update` architektury TEA i zweryfikuj wyemitowane wartości `Command`:

```verum
mount core.term.app.command.{Command, none, quit};

type CounterMsg is Inc | Dec | Quit;
type ElmCounter is { value: Int };

implement ElmCounter {
    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.value += 1; none() }
            CounterMsg.Dec => { self.value -= 1; none() }
            CounterMsg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = ElmCounter { value: 0 };
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Inc).is_noop());
    assert(app.update(CounterMsg.Dec).is_noop());
    assert(!app.update(CounterMsg.Quit).is_noop());
    assert_eq(app.value, 1);
    print(f"term elm ok: value={app.value}");
}
```

## Protokół `Model` {#the-model-protocol}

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

Wymagane są wyłącznie `update` i `view`. Pozostałe metody mają rozsądne implementacje domyślne.

### `init` {#init}

Zwraca pierwsze polecenie `Command` do uruchomienia przy starcie. Użyj go do wczytania
zapisanego stanu, wstępnego wypełnienia pamięci podręcznej lub zarejestrowania jednorazowego powitalnego tyknięcia.

### `update` {#update}

Musi być **czyste**. Dla danego komunikatu `Msg` zaktualizuj `self` i zwróć wartość `Command`
opisującą, *co środowisko uruchomieniowe powinno zrobić następnie*. Nie wykonuj tutaj operacji I/O;
zreifikuj je jako `Command.Async(future)` lub `Command.Tick(duration, thunk)`.

### `view` {#view}

Musi być **czyste** i **deterministyczne** względem `self`. Wywoływane co najwyżej raz na
klatkę; bez żadnych mutacji poza przekazanym obiektem `Frame`.

### `handle_event` {#handleevent}

Odwzorowuje niskopoziomowe zdarzenie `Event` na wysokopoziomowy komunikat `Msg`. Zwróć `None`, aby zignorować
zdarzenie. To również właściwe miejsce na odfiltrowanie zdarzeń, które Cię nie
interesują — np. zwrócenie `None` dla `Event.Mouse(_)`, gdy aplikacja obsługuje wyłącznie klawiaturę.

### `subscriptions` {#subscriptions}

Deklaratywnie opisuje źródła komunikatów, które środowisko uruchomieniowe powinno odpytywać w każdej klatce: timery (`interval`, `every`, `once`) oraz własne adaptery `AppStream<Msg>` (`sub_from_stream`). Pętla śledzi aktywne subskrypcje w swojej kooperatywnej kolejce `AppPlan` i zwalnia je automatycznie przy wyjściu.

### `on_quit` {#onquit}

Wywoływane po zakończeniu pętli zdarzeń, a przed przywróceniem stanu terminala.
Użyj go do zapisania buforów stanu, zalogowania końcowego podsumowania itp.

## Polecenia — wychodzące akcje czasu wykonania {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // sync thunk
    | Async(Heap<dyn AppFuture<Msg>>)         // async future
    | Batch(List<Command<Msg>>)                     // parallel fan-out
    | Sequence(List<Command<Msg>>)                  // serial chain
    | Tick(Duration, fn() -> Msg)                   // delayed thunk
    | Quit;                                         // exit runtime
```

### Konstruktory {#builders}

| Funkcja fabrykująca | Przykład |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(FetchUsersTask.new(url))` (`fut: F where F: AppFuture<Msg>`) |
| `batch([a, b])` | uruchamia oba równolegle |
| `sequence([a, b])` | `a` kończy się przed startem `b` |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | jednorazowe |
| `quit()` | łagodne zakończenie pracy |

### Kombinatory {#combinators}

`Command` udostępnia DSL w stylu aplikatywnym:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // fan-out
    .then(perform(|| Msg.Ready));       // serial
```

`and` pochłania `Noop` i spłaszcza zagnieżdżone `Batch`; `then` spłaszcza zagnieżdżone
`Sequence`. Oba zachowują semantykę kolejności.

## Subskrypcje — strumienie przychodzące {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Aby uzyskać tyknięcie animacji co 60 ms, przekaż wywołanie zwrotne typu `fn() -> Msg`
do `interval(Duration.from_millis(60), on_tick)`.
Aby połączyć zegar z obserwatorem systemu plików, przekaż do subskrypcji posiadany strumień obserwatora.

```verum
mount core.term.app.subscription.AppStream;

fn clock_and_watcher<Msg>(
    watcher: Heap<dyn AppStream<Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Model wykonania {#execution-model}

Zarówno `run(model)`, jak i `run_async(model)` napędzają tę samą kooperatywną pętlę `run_loop(model)` (`core/term/app/app.vr`). Pętla inicjuje aktywną kolejkę `List<AppPlan<M.Msg>>` za pomocą `model.init()` oraz `model.subscriptions()`, a następnie powtarza cykl:

```mermaid
flowchart LR
    R["Renderowanie klatki"] --> S["Krok AppPlan<br/>≤64 kroków / plan"]
    S --> U["model.update → kolejkowanie AppPlan"]
    U --> P["Odpytywanie zdarzeń<br/>budżet 16 ms"]
    P --> R
    P --> E["handle_event → update"]
    E --> S
```

Każdy aktywny `AppPlan` jest odpytywany z `noop_context()` maksymalnie 64 razy na tyknięcie (co zapobiega zagłodzeniu renderowania przez zalew komunikatów), a wejście terminala jest odpytywane w 16-milisekundowym budżecie klatki (≈ 60 FPS).

Przy wyjściu — `Command.Quit`, `Ctrl+C`, końcu wejścia (EOF) lub błędzie I/O terminala — środowisko uruchomieniowe:

1. opuszcza pętlę tyknięć i przestaje odpytywać aktywne węzły `AppPlan`;
2. wywołuje `model.on_quit()`;
3. przywraca stan terminala (opuszczenie ekranu alternatywnego, wyłączenie trybu surowego, pokazanie kursora);
4. zwalnia pozostałe węzły `AppPlan` przy powrocie z pętli i przekazuje `IoResult<()>` wywołującemu.

## Testowanie funkcji `update` {#testing-update}

Ponieważ `update` jest czyste, pisanie testów jednostkowych jest trywialne:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

Funkcja `view` jest równie łatwa do przetestowania przy użyciu atrapy `Frame`/`Buffer`.
Testowanie zrzutów porównuje wynikowe `Buffer.to_lines()` z oczekiwanym wynikiem
zapisanym w repozytorium — zobacz [przewodnik po testowaniu](../guides/testing-tui.md).
