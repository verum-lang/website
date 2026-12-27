---
sidebar_position: 5
title: Testowanie aplikacji TUI
description: "Testy jednostkowe funkcji update, testy migawkowe funkcji view oraz testy integracyjne z wirtualnym terminalem."
locale: "pl"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "a8f02f15a4983446"
slug: "/pl/docs/stdlib/term/guides/testing-tui"
status: partial
status_detail: "Przewodnik po testowaniu modeli core.term oraz migawek Buffer; core-tests/term/app/command ma status stable i core-tests/term/app/accessibility ma status complete, natomiast zestawy renderowania Layer 3 i pełnej pętli aplikacji pozostają niezweryfikowane w INVENTORY.md."
---

# Testowanie aplikacji TUI {#testing-tui-applications}

Ponieważ architektura Elm urzeczywistnia akcje czasu wykonania ze skutkami ubocznymi jako wartości `Command`, a
`view` jest czystą funkcją, aplikacje TUI w języku Verum są wyjątkowo podatne na
testowanie. Cały stos pokrywają trzy warstwy testów:

## Szybki start {#quick-start}

Wykonaj deterministyczne przejście modelu bezpośrednio w `main()` bez uruchamiania backendu terminala:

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

## 1. Testy jednostkowe `update` {#1-unit-test-update}

Poniższe dwa modele są TWOJE, a nie biblioteczne — modelem TUI jest
dowolny rekord, dla którego zaimplementowano `update`. Zarówno `CounterModel`,
jak i `DataModel` są tu rozpisane w całości, aby każdy blok testów na tej
stronie był samodzielny:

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
        Command.Async(_) => {}       // dobrze — zleciliśmy zadanie
        _ => panic("expected Async"),
    }
}
```

Ponieważ `update` jest czystą funkcją, możesz przeprowadzać całe scenariusze użytkownika przy użyciu listy
komunikatów `Msg` i weryfikować końcowy stan modelu asercjami — bez potrzeby używania atrap (mocków).

## 2. Testy migawkowe `view` {#2-snapshot-test-view}

Wyrenderuj widok do bufora o stałym rozmiarze i porównaj jego projekcję tekstową:

`Frame` nie ma publicznego konstruktora — test nie może go utworzyć — dlatego
test migawkowy schodzi o jeden poziom niżej, do `Buffer`, do którego renderuje
widżet. Szew testowy stanowi `Widget.render(area, buf)`:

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

`Buffer` udostępnia również metody `from_rect`, `get`, `set_string`, `set_style`,
`fill`, `merge` i `reset`.

:::caution{title="Brak wbudowanego mechanizmu migawek"}
`snapshot_assert` oraz `core.test.snapshot` nie istnieją — nie ma
katalogu `core/test/`. Porównuj wyniki z literałami jak powyżej albo zapisuj
plik samodzielnie; nic w bibliotece nie wykonuje cyklu zapisu i porównania różnic.
:::

## 3. Testy integracyjne z wirtualnym terminalem {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="Brak środowiska wirtualnego terminala"}
`core.term` udostępnia siedem podmodułów (`raw`, `event`, `style`, `render`,
`layout`, `widget` oraz `app`). Nie zawiera modułu `core.term.testing`,
wirtualnego terminala ani egzekutora asynchronicznego z fałszywym zegarem.
:::

Aby przetestować wieloetapowe przejścia zdarzenie → `Msg` → renderowanie w pamięci, twórz
wartości `Event` bezpośrednio za pomocą `KeyEvent.press` (lub dekoduj surowe sekwencje bajtów
przez `InputParser` z `core.term.event`), przekazuj je do `handle_event`
oraz `update`, a wynikowy model renderuj do `Buffer`:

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

### Deterministyczna asynchroniczność {#deterministic-async}

Ponieważ `core.term.app` nie dostarcza ręcznego ani wyposażonego w fałszywy zegar egzekutora,
testuj zachowania asynchroniczne i czasowe, sprawdzając asercjami wartości `Command`
zwracane przez `update` (`Command.Async`, `Command.Tick`, `Command.Batch`,
`Command.Sequence`) oraz testując bezpośrednio leżące u podstaw funkcje `AppFuture<Msg>` lub funkcje
pomocnicze.

## Co testować, a co pominąć {#what-to-test-what-to-skip}

Testuj:

* Każde przejście `Msg` → zmiana stanu w `update` (ścieżka optymistyczna + przypadki brzegowe).
* `view` dla każdego istotnego kształtu modelu (pusty, ładowanie, błąd, wypełniony).
* Trasowanie poleceń: upewnij się, że `task(...)` (`Command.Async`) i inne konstruktory poleceń
  z `core.term.app.command` są zwracane dla właściwych komunikatów `Msg`.
* Mechanizmy obsługi klawiszy: mapuj wejścia `Event` / `KeyEvent` na komunikaty `Msg` przez `handle_event`.

Nie testuj:

* Samej pętli zdarzeń środowiska uruchomieniowego (zaufaj frameworkowi).
* Dokładnego wyjścia bajtowego sekwencji ucieczki (algorytm wyznaczania różnic może się zmienić).
* Zachowań zależnych od czasu przy użyciu rzeczywistych zegarów. Sprawdzaj asercjami obiekt `Command`
  zwracany przez `update` (`Command.Async`, `Command.Tick`), a oczekiwanie pozostaw
  środowisku uruchomieniowemu. Taka kontrola jest czysta i wyłapuje błędne
  przejście bez usypiania wątku.

## Migawki w CI {#ci-snapshots}

Zatwierdzaj migawki buforów w repozytorium git. Gdy renderowanie zmienia się celowo,
wygeneruj zapisany bufor ponownie ręcznie — obecnie nie ma flagi aktualizacji
migawek — a różnica (diff) w PR sprawia, że zmiana jest możliwa do przeglądu
wiersz po wierszu.
