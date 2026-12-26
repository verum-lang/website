---
sidebar_position: 1
title: Polecenia asynchroniczne i subskrypcje
description: Efekty uboczne w stylu Verum — zreifikowane, anulowalne, asynchroniczne.
locale: "pl"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/pl/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Przewodnik po Command i Subscription w core.term.app; core-tests/term/app/command ma status stable, natomiast subskrypcje i pełne wykonywanie pętli zdarzeń pozostają niezweryfikowane w INVENTORY.md."
---

# Polecenia asynchroniczne i subskrypcje {#async-commands-subscriptions}

Dualizm `Command` / `Subscription` pozwala aplikacji TUI zachować czystość funkcji `update`,
a jednocześnie wykonywać prawdziwą pracę — sieć, dysk, timery, strumienie. Ta strona jest
praktycznym przewodnikiem; opis samych typów znajdziesz w dokumencie [wzorzec Elm](../concepts/elm-pattern.md).

## W skrócie {#tl-dr}

| Chcesz… | Użyj tego |
|---|---|
| Uruchomić synchroniczną funkcję bezargumentową (thunk) i zamienić jej wynik na `Msg` | `perform(thunk)` |
| Uruchomić asynchroniczną wartość future i dostarczyć jej wynik jako `Msg` | `task(future)` |
| Kilka poleceń równolegle | `batch([c1, c2, c3])` |
| Kilka poleceń sekwencyjnie | `sequence([c1, c2, c3])` |
| Jednorazowy timer → Msg po czasie `d` | `tick(d, \|\| Msg.Timeout)` |
| Cykliczne tyknięcie | `interval(d, \|\| Msg.Tick)` |
| Tyknięcie ze znacznikiem czasu | `every(d, \|t\| Msg.Clock(t))` |
| Odbierać z posiadanego `Heap<dyn Stream<Item = Msg>>` | `sub_from_stream(stream)` |
| Zakończyć aplikację | `quit()` |

Cała praca asynchroniczna obserwuje globalny `CancellationToken` aplikacji — gdy
użytkownik kończy pracę, każdy dostępny future zostaje powiadomiony i elegancko kończy działanie.

## Przykład: pobieranie danych {#example-fetch-data}

```verum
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
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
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
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Oba działają współbieżnie; pętla opróżnia komunikaty metodą karuzelową (round-robin).

## Anulowanie {#cancellation}

Wszystkie zadania uruchomione przez `Command.Async`, `Command.Tick` oraz każdy
wariant `Subscription` obserwują `CancellationToken` aplikacji. Przy wyjściu:

1. Pętla przerywa działanie (zwraca `Ok(())` albo napotkany błąd).
2. `cancel_src.cancel()` przełącza token.
3. Każde działające zadanie sprawdza `token.is_cancelled()` i kończy się przedwcześnie.
4. Ich klony `Sender<Msg>` zostają porzucone, co zamyka kanał.
5. Wywołuje się `model.on_quit()`; stan terminala zostaje przywrócony.

Rzadko musisz pisać własną obsługę anulowania; wszystko jest podłączone automatycznie.
Jeśli robisz coś niestandardowego (np. utrzymujesz otwarte połączenie TCP
po zamknięciu interfejsu UI), uruchom własne zadanie przez `core.async.spawn` poza
systemem `Command`.

## Przeciwciśnienie (backpressure) {#backpressure}

Kanał komunikatów jest nieograniczony. Strumień produkujący szybciej, niż
pętla nadąża z wywoływaniem `update`, będzie powiększał bufor kanału aż do wyczerpania pamięci.
Dwa środki zaradcze:

1. **Dławienie / usuwanie drgań (throttle / debounce) u źródła.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Informacje o typie strumienia akceptowanego przez subskrypcję znajdziesz w sekcji [Przeciwciśnienie (backpressure)](../concepts/event-loop.md#backpressure).
2. **Odrzucanie duplikatów w `update`.** Jeśli najnowszy komunikat `Msg` unieważnia starsze,
   po prostu zignoruj przestarzałe przejście stanu.

## Testowanie poleceń asynchronicznych {#testing-async-commands}

Ponieważ `Command` jest *wartością*, a nie efektem, możesz je badać wprost:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Jeśli chcesz przetestować pełną ścieżkę wykonania, napisz test integracyjny z prawdziwym środowiskiem uruchomieniowym.
