---
sidebar_position: 6
title: Porównanie
description: Jak core.term wypada na tle bibliotek Ratatui, Textual, Ink i Bubble Tea.
locale: "pl"
canonicalId: "stdlib/term/comparisons"
canonicalSha256: "496676282783c349"
slug: "/pl/docs/stdlib/term/comparisons"
---

# Porównanie z innymi szkieletami TUI {#comparison-with-other-tui-frameworks}

Stos TUI w języku Verum pojawił się w branży stosunkowo późno, obok dojrzałych rozwiązań. Czerpie z nich swobodnie, ale różni się w kilku świadomie obranych kwestiach.

## Zestawienie zbiorcze {#at-a-glance}

| Aspekt | Verum `core.term` | Ratatui (Rust) | Textual (Python) | Ink (Node) | Bubble Tea (Go) |
|---|---|---|---|---|---|
| Architektura | TEA — Elm | Natychmiastowa (immediate) | Reaktywna / CSS | React + hooki | TEA — Elm |
| Renderowanie | Podwójne buforowanie + diff + pomijanie wierszy + zsynchronizowane wyjście | Podwójne buforowanie + diff | Diff + brudne regiony | Diff VDOM | Podwójne buforowanie + diff |
| Układ | Constraint + **Flex** + **Grid** | Tylko Constraint | CSS Grid / Flex | Yoga flex | Ręczny Lip Gloss |
| Widżety | 20 wbudowanych | ~20 | ~40 | ~15 przez Ink UI | Zestaw Bubbles (~15) |
| Asynchroniczność | Natywne `task(future)` | `tokio` podpinane ręcznie | `async def`, natywna | async/await | `tea.Cmd` = `func() Msg` |
| Subskrypcje | Pierwszoklasowe `Subscription` | Ręczne | Obserwatory CSS, reaktywne | `useEffect` | `tea.Sub` (zastąpione przez `Cmd`) |
| Anulowanie | Strukturalne, automatyczne | Ręczne | Automatyczne | Ręczne | Ręczne |
| Unicode | Świadomość grafemów; emoji ZWJ, flagi | Przez `unicode-width` | Pełne | Pełne | `runewidth` |
| Mysz | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 | SGR 1006 |
| Grafika | Kitty + Sixel + iTerm2 + tryb zastępczy Braille'a | Przez biblioteki zewnętrzne | Ograniczona | Brak | Brak |
| Schowek | Wbudowany OSC 52 | Przez biblioteki zewnętrzne | Przez `pyperclip` | `clipboardy` | `clipboard-go` |
| Dostępność | Strefy OSC 133 | Brak | Częściowa | Brak | Brak |
| Profil kolorów | Autodetekcja + redukcja barw CIELAB | Autodetekcja (naiwna) | Zmienne CSS | Tylko Truecolor | Autodetekcja |
| Testowanie | Czyste `update`, zrzuty `Buffer` | Atrapa terminala | Zrzuty `pytest` | `ink-testing-library` | Testowanie modelu |

## Co Verum robi lepiej {#what-verum-does-better}

* **Grafika od ręki.** Obsługa Kitty + Sixel + iTerm z trybem zastępczym Braille'a to
  jedno wywołanie funkcji (`create_graphics_renderer(caps, writer)`).
* **Strukturalna asynchroniczność.** `task(future)` jest uruchamiane w tym samym
  środowisku uruchomieniowym, które obsługuje `core.async`; anulowanie jest wbudowane automatycznie.
* **Percepcyjna adaptacja kolorów.** Odległość w przestrzeni CIELAB zapewnia właściwy
  odpowiednik w powłokach 16-kolorowych; naiwna odległość RGB (Ratatui, Bubble Tea)
  tego nie gwarantuje.
* **Pełne Flex + Grid.** Ratatui udostępnia wyłącznie `Constraint`; Verum oferuje CSS
  Flex Level 1 oraz CSS Grid Level 1 z jednostkami `fr` i `minmax()`.
* **Silne typowanie od początku do końca.** Typ `Command<Msg>` w języku Verum jest sparametryzowany;
  w Bubble Tea to `func() tea.Msg` z ładunkami typu `interface{}`.

## Gdzie Textual oferuje więcej {#what-textual-does-better-today}

* **Deklaratywny CSS.** TCSS w Textual to dedykowany język stylowania terminala.
  `Theme` + konstruktor `Style` w języku Verum dorównują mu siłą wyrazu, choć dla statycznych skórek wymagają bardziej
  jawnego kodu — zobacz [przewodnik po motywach](./guides/styling-theming.md).
* **Ponad 40 widżetów.** Biblioteka widżetów Textual jest największa w branży.
  Verum dostarcza 20 widżetów klasy produkcyjnej; większość brakujących
  (`DataTable`, `Switch`, `TabbedContent`, `Markdown`, `DirectoryTree`)
  można złożyć z istniejących prymitywów w mniej niż 200 liniach kodu.
* **Wdrażanie w przeglądarce.** Aplikacje Textual można uruchamiać w przeglądarce przez `textual serve`.
  Wdrażanie aplikacji TUI w języku Verum w przeglądarce poprzez WASM + xterm.js nie jest jeszcze zaimplementowane.

## Co styl Ink/React robi lepiej {#what-ink-react-style-does-better}

* **Ponowne użycie komponentów.** Hooki Reacta sprawiają, że współdzielenie stanu pojedynczego widżetu
  między komponentami jest trywialne. W języku Verum `StatefulWidget` z powiązanym typem
  `State` daje równoważny efekt, ale wymaga więcej kodu szablonowego.

## Wskazówki migracyjne {#migration-notes}

* **Z Ratatui.** Warstwa renderowania (`Buffer`, `Frame`, `Widget`) przekłada się
  niemal 1:1 — `Cell`, `set_string`, `set_style`, `get_mut` — więc przenoszenie
  widżetów sprowadza się głównie do składni. Warstwa `app` jest inna (TEA
  zamiast trybu natychmiastowego), ale jeśli Twoja aplikacja w Ratatui używała `tokio` oraz maszyny stanów,
  jesteś już w połowie drogi do TEA.
* **Z Bubble Tea.** Architektura Elm mapuje się bezpośrednio.
  `tea.Cmd` ↔ `Command`; `tea.Sub` ↔ `Subscription`; `tea.Model.Update`
  ↔ `Model.update`; `tea.Model.View` ↔ `Model.view`. Największa
  różnica: polecenia w języku Verum są typowane przez `Msg`, a nie `interface{}`.
* **Z Textual.** Atrybuty reaktywne stają się jawnymi przejściami `Msg`
  w `update`. Reguły CSS stają się konfiguracją `Theme` + `Style` w czasie renderowania. Obserwatory czasowe
  stają się wywołaniami `Subscription.interval`.
