---
sidebar_position: 1
title: Polecenia asynchroniczne i subskrypcje
description: Efekty uboczne w stylu Verum — zreifikowane, anulowalne, asynchroniczne.
locale: "pl"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/pl/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Przewodnik po Command i Subscription w core.term.app; core-tests/term/app/command ma status stable, a core-tests/term/app/subscription ma częściowe pokrycie w interpreterze (fabryki i odpytywanie AppStream), natomiast wykonywanie pętli zdarzeń na żywym TTY oraz parytet natywnego AOT są śledzone osobno."
---

# Polecenia asynchroniczne i subskrypcje {#async-commands-subscriptions}

Dualizm `Command` / `Subscription` pozwala aplikacji TUI zachować czystość funkcji `update`,
a jednocześnie wykonywać prawdziwą pracę — sieć, dysk, timery, strumienie. Ta strona jest
praktycznym przewodnikiem; opis samych typów znajdziesz w dokumencie [wzorzec Elm](../concepts/elm-pattern.md).

## Szybki start {#quick-start}

Skomponuj polecenia równoległe (`batch`) i sekwencyjne (`sequence`) wraz z subskrypcjami timerów (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## W skrócie {#tl-dr}

| Chcesz… | Użyj tego |
|---|---|
| Uruchomić synchroniczną funkcję bezargumentową (thunk) i zamienić jej wynik na `Msg` | `perform(thunk)` |
| Uruchomić zadanie `AppFuture<Msg>` i dostarczyć jego wynik jako `Msg` | `task(app_future)` |
| Kilka poleceń równolegle | `batch([c1, c2, c3])` |
| Kilka poleceń sekwencyjnie | `sequence([c1, c2, c3])` |
| Jednorazowy timer → Msg po czasie `d` | `tick(d, \|\| Msg.Timeout)` |
| Cykliczne tyknięcie | `interval(d, \|\| Msg.Tick)` |
| Tyknięcie ze znacznikiem czasu | `every(d, \|t\| Msg.Clock(t))` |
| Odbierać z posiadanego `Heap<dyn AppStream<Msg>>` | `sub_from_stream(stream)` |
| Zakończyć aplikację | `quit()` |

Pętla aplikacji (`run` i `run_async` w `core.term.app`) wykonuje
polecenia i subskrypcje kooperatywnie w jednej kolejce `AppPlan`, odpytywanej za pomocą
`noop_context()` w każdej klatce (do 64 kroków na plan na tyknięcie). Gdy
model wyemituje `Command.Quit` lub użytkownik naciśnie `Ctrl+C`, pętla kończy działanie i
przestaje odpytywać aktywne plany, wywołuje `model.on_quit()`, przywraca terminal
oraz zwalnia pozostałe plany `AppPlan` po powrocie z pętli.

## Przykład: pobieranie danych {#example-fetch-data}

`task(fut)` przyjmuje dowolny typ implementujący `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), a nie goły blok `async { ... }` (nie ma ogólnej implementacji konwertującej `Future` na `AppFuture`):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` uruchamia pierwsze pobieranie.
* `update` dla `Load` rozpoczyna kolejne pobieranie.
* `Loaded(Ok|Err)` zapisuje wynik. Brak `.await` w `update` — wyłącznie konstruowanie
  wartości.

## Przykład: zegar {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* show self.time */ }
}
```

## Przykład: łączenie timera i strumienia {#example-combining-timer-stream}

```verum
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Oba są wykonywane krokowo i kooperatywnie w aktywnej kolejce `AppPlan` podczas każdej klatki.

## Anulowanie i zamykanie {#cancellation}

Ponieważ `run` / `run_async` bezpośrednio utrzymują każdy aktywny `AppPlan` w pętli UI (bez uruchamiania odłączonych zadań w tle ani kanału MPSC), zamykanie jest deterministyczne:

1. `Command.Quit`, `Ctrl+C`, koniec wejścia (EOF) lub błąd I/O terminala przerywają pętlę i zatrzymują odpytywanie aktywnych planów `AppPlan`.
2. Uruchamia się `model.on_quit()`.
3. `terminal.restore()` opuszcza tryb surowy i przywraca ekran.
4. Pozostałe plany `AppPlan` — w tym oczekujące węzły `AppFuture`, `Tick` i `Subscription` — są zwalniane po powrocie z pętli.

Jeśli potrzebujesz nieblokującego I/O w tle (np. żądań sieciowych, które nie mogą blokować tyknięcia UI), uruchom własne zadanie za pomocą `core.async.spawn` komunikujące się przez ograniczony kanał i odpytuj `try_recv()` wewnątrz adaptera `AppFuture` lub `AppStream`.

## Przeciwciśnienie (backpressure) {#backpressure}

Każdy aktywny `AppPlan` wykonuje maksymalnie **64 kroki na klatkę**, dzięki czemu szybko produkujący `AppStream` nie zagłodzi renderowania ani obsługi klawiatury. Mimo to dbaj o ograniczoność swoich implementacji `AppStream`:

1. **Dław lub łącz komunikaty wewnątrz adaptera `AppStream`** (albo czytaj z ograniczonego kanału), tak aby `poll_msg_next` zwracało `Poll.Pending` po wyczerpaniu budżetu bieżącej klatki.
   Szczegóły pętli odpytywania kooperatywnego znajdziesz w sekcji [Przeciwciśnienie (backpressure)](../concepts/event-loop.md#backpressure).
2. **Odrzucanie duplikatów w `update`.** Jeśli najnowszy komunikat `Msg` unieważnia starsze, nadpisuj oczekujący stan bezpośrednio.

## Testowanie poleceń asynchronicznych {#testing-async-commands}

Ponieważ `Command` jest *wartością*, a nie efektem, możesz je badać wprost:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Jeśli chcesz przetestować pełną ścieżkę wykonania, napisz test integracyjny z prawdziwym środowiskiem uruchomieniowym.
