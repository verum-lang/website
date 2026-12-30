---
sidebar_position: 6
title: Porównanie
description: "Jak core.term wypada na tle bibliotek Ratatui, Textual, Ink oraz Bubble Tea."
status: partial
status_detail: "Przegląd porównawczy architektury core.term; 30 z 33 zestawów w core-tests/term przechodzi w interpreterze (raw/capabilities i app/accessibility complete, app/command stable, 18 z 19 widżetów partial), podczas gdy render/{diff, graphics} oraz widget/canvas pozostają niezweryfikowane."
locale: "pl"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "f8786fb9d7fc8d98"
slug: "/pl/docs/stdlib/term/comparisons"
---

# Porównanie z innymi szkieletami TUI {#comparison-with-other-tui-frameworks}

Stos TUI języka Verum czerpie z uznanych szkieletów terminalowych, integrując się jednocześnie bezpośrednio z asynchronicznym środowiskiem uruchomieniowym Verum, modelem pamięci CBGR oraz systemem protokołów.

## Szybki start {#quick-start}

Przetestuj minimalne przejście `update` w architekturze TEA wraz z bezekranową migawką `Buffer` bez podłączania aktywnego terminala TTY:

```verum
mount core.term.app.command.{Command, none, quit};
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};

type Msg is Inc | Quit;
type Counter is { count: Int };

implement Counter {
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Msg.Inc => { self.count += 1; none() }
            Msg.Quit => quit(),
        }
    }
}

fn main() {
    let mut app = Counter { count: 0 };
    assert(app.update(Msg.Inc).is_noop());
    assert(!app.update(Msg.Quit).is_noop());
    let buf = Buffer.from_rect(Rect.new(0, 0, 24, 6));
    assert_eq(app.count, 1);
    assert_eq(buf.width(), 24);
    print(f"term comparisons ok: count={app.count}");
}
```

## Zestawienie zbiorcze {#at-a-glance}

| Aspekt | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
| --- | --- | --- | --- | --- | --- |
| Architektura | TEA — Elm | Natychmiastowa | Reaktywna / CSS | React + hooki | TEA — Elm |
| Renderowanie | Podwójne buforowanie + diff + pomijanie wierszy + zsynchronizowane wyjście | Podwójne buforowanie + diff | Diff + brudne regiony | Diff VDOM | Podwójne buforowanie + diff |
| Układ | Constraint + **Flex** + **Grid** | Tylko Constraint | CSS Grid / Flex | Yoga flex | Ręczny Lip Gloss |
| Widżety | 19 wbudowanych | ~20 | ~40 | ~15 przez Ink UI | Zestaw Bubbles (~15) |
| Asynchroniczność | Natywne `task(future)` | `tokio` podpinane ręcznie | `async def`, natywna | async/await | `tea.Cmd` = `func() Msg` |
| Subskrypcje | Pierwszoklasowe `Subscription` | Ręczne | Obserwatory CSS, reaktywne | `useEffect` | `tea.Sub` (zastąpione przez `Cmd`) |
| Anulowanie | Strukturalne, automatyczne | Ręczne | Automatyczne | Ręczne | Ręczne |
| Unicode | Świadomość grafemów; emoji ZWJ, flagi | Przez `unicode-width` | Pełne | Pełne | `runewidth` |
| Mysz | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafika | Kitty + Sixel + iTerm2 + tryb zastępczy Braille'a | Przez biblioteki zewnętrzne | Ograniczona | Brak | Brak |
| Schowek | Wbudowany OSC 52 | Przez biblioteki zewnętrzne | Przez `pyperclip` | `clipboardy` | `clipboard-go` |
| Dostępność | Strefy OSC 133 | Brak | Częściowa | Brak | Brak |
| Profil kolorów | Autodetekcja + redukcja barw CIELAB | Autodetekcja (RGB) | Zmienne CSS | Tylko Truecolor | Autodetekcja |
| Testowanie | Czyste `update`, zrzuty `Buffer` | Atrapa terminala | Zrzuty `pytest` | `ink-testing-library` | Testowanie modelu |

## Co Verum robi lepiej {#what-verum-does-better}

- **Grafika od ręki.** Obsługa Kitty + Sixel + iTerm2 z trybem zastępczym Braille'a jest wybierana automatycznie na podstawie `TermCapabilities`.
- **Strukturalna asynchroniczność.** `task(fut)` przyjmuje wartości `AppFuture<Msg>` wykonywane krokowo w trybie kooperacyjnym wewnątrz pętli interfejsu użytkownika obok planów `Subscription`; oczekujące plany przestają być odpytywane i są czysto zwalniane przy wyjściu.
- **Percepcyjna adaptacja kolorów.** Odległość CIELAB zapewnia wierny tryb zastępczy na 16-kolorowych powłokach, gdzie naiwna odległość RGB zawodzi.
- **Pełny Flex + Grid.** Obok ograniczeń `TermLayout`, Verum dostarcza CSS Flexbox Level 1 (`FlexLayout`) oraz CSS Grid Level 1 (`GridLayout`) z jednostkami `Fr` i `MinMax`.
- **Silne typowanie od końca do końca.** `Command<Msg>` i `Subscription<Msg>` są parametryzowane typem `Msg` Twojej aplikacji zamiast nietypowanych ładunków.

## Gdzie Textual oferuje więcej {#what-textual-does-better-today}

- **Deklaratywny CSS.** TCSS w Textual to dedykowany język stylowania terminala. Budowniczy `Theme` + `Style` w Verum osiąga to samo stylowanie jawnie w kodzie — zobacz [przewodnik po motywach](./guides/styling-theming.md).
- **Większy katalog wbudowanych widżetów.** Textual dostarcza ponad 40 widżetów. Verum dostarcza 19 wbudowanych widżetów; dodatkowe kompozyty (`DataTable`, `Switch`, `Markdown`, `DirectoryTree`) można złożyć z istniejących prymitywów `Widget` / `StatefulWidget`.
- **Wdrażanie w przeglądarce.** Aplikacje Textual mogą działać w przeglądarce przez `textual serve`. Wdrażanie TUI Verum w przeglądarce przez WASM + xterm.js nie jest zaimplementowane.

## Co Ink / styl React robi lepiej {#what-ink-react-style-does-better}

- **Ponowne użycie komponentów.** Hooki Reacta czynią współdzielenie stanu pojedynczego widżetu między komponentami bardzo lekkim. `StatefulWidget` w Verum z typem stowarzyszonym `State` jest jawny i statycznie typowany, ale bardziej rozbudowany.

## Wskazówki migracyjne {#migration-notes}

- **Z Ratatui.** Warstwa renderowania (`Buffer`, `Frame`, `Widget`) odpowiada blisko (`Cell`, `set_string`, `set_style`, `get_mut`), podczas gdy Warstwa 6 używa TEA (`Model` / `update` / `view`) zamiast pętli zdarzeń trybu natychmiastowego.
- **Z Bubble Tea.** Architektura Elm mapuje się wprost: `tea.Cmd` ↔ `Command<Msg>`, `tea.Sub` ↔ `Subscription<Msg>`, `tea.Model.Update` ↔ `Model.update`, `tea.Model.View` ↔ `Model.view`.
- **Z Textual.** Atrybuty reaktywne stają się jawnymi przejściami `Msg` w `update`. Reguły CSS stają się `Theme` + `Style` w czasie renderowania. Obserwatory czasomierzy stają się wolnymi funkcjami subskrypcji, takimi jak `interval(period, || Msg.Tick)` z `core.term.app`.

### Minimalny model TEA w Verum {#minimal-tea-model}

```verum
mount core.term.app.{Command, Model, none, quit};
mount core.term.render.Frame;

type CounterApp is { count: Int };
type CounterMsg is Inc | Quit;

implement Model for CounterApp {
    type Msg = CounterMsg;

    fn update(&mut self, msg: CounterMsg) -> Command<CounterMsg> {
        match msg {
            CounterMsg.Inc => { self.count = self.count + 1; none() }
            CounterMsg.Quit => quit(),
        }
    }

    fn view(&self, _frame: &mut Frame) {}
}
```
