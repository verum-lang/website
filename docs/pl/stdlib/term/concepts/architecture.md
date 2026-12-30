---
sidebar_position: 1
title: Architektura
description: Siedmiowarstwowa architektura szkieletu TUI w języku Verum i powody takiego podziału.
locale: "pl"
canonicalId: "stdlib/term/concepts/architecture"
canonicalSha256: "f40e9d8da41fc97b"
slug: "/pl/docs/stdlib/term/concepts/architecture"
status: partial
status_detail: "Przewodnik po koncepcjach architektonicznych core.term; 30 z 33 zestawów w Warstwach 0–6 przechodzi w interpreterze (raw/capabilities i app/accessibility complete, app/command stable, 18 z 19 widżetów partial), podczas gdy render/{diff, graphics} oraz widget/canvas pozostają niezweryfikowane."
---

# Architektura {#architecture}

Moduł `core.term` jest podzielony na siedem warstw. Każda warstwa ma pojedynczą
odpowiedzialność i zależy wyłącznie od warstw położonych poniżej niej, dzięki czemu możesz wejść na dokładnie
taki poziom abstrakcji, jakiego potrzebuje Twój program.

```mermaid
flowchart TB
    subgraph L6["Warstwa 6 — Szkielet aplikacji"]
      direction LR
      M["Model"] --> U["update"]
      U --> V["view"]
      V --> S["Subscriptions"]
      S --> M
    end
    subgraph L5["Warstwa 5 — Widżety"]
      W1["Block · Paragraph"]
      W2["SelectableList · Table · Tree"]
      W3["Canvas · Sparkline · BarChart"]
      W4["TextInput · TextArea · Dropdown · Split"]
    end
    subgraph L4["Warstwa 4 — Układ"]
      Rect --> Constraint --> FlexLayout --> GridLayout
    end
    subgraph L3["Warstwa 3 — Renderowanie"]
      Cell --> Buffer --> Frame --> Diff
    end
    subgraph L2["Warstwa 2 — Styl"]
      Color --> Style --> Theme
    end
    subgraph L1["Warstwa 1 — Zdarzenia"]
      Parser["InputParser FSM"] --> Stream["EventStream / AsyncEventStream"]
    end
    subgraph L0["Warstwa 0 — Surowe I/O"]
      Raw["RawTerminal"] --> Escape["EscapeWriter"]
      Escape --> Caps["TermCapabilities"]
    end
    L6 --> L5 --> L4 --> L3 --> L2 --> L1 --> L0
```

## Szybki start {#quick-start}

Skomponuj bezpośrednio warstwy 2, 3 i 4 (`Style`, `Buffer` i `Rect`) bez uruchamiania pętli zdarzeń warstwy 6:

```verum
mount core.term.layout.{Rect};
mount core.term.render.{Buffer};
mount core.term.style.{Color, Style};

fn main() {
    let area = Rect.new(0, 0, 40, 10);
    let inner = area.centered(20, 4);
    let mut buf = Buffer.from_rect(area);
    buf.set_style(inner, Style.new().fg(Color.Cyan));
    assert_eq(buf.width(), 40);
    assert_eq(inner.width(), 20);
    print(f"term arch ok: {buf.width()}x{buf.height()}");
}
```

## Zasady projektowe {#design-principles}

1. **Reifikacja zamiast magii.** Efekty uboczne są wartościami (`Command`, `Subscription`) interpretowanymi przez środowisko uruchomieniowe — funkcja `update` pozostaje czysta.
2. **Wykorzystanie możliwości języka.** Szkielet opiera się bezpośrednio na protokołach `Poll`, `Context`, `noop_context`, `Stream`, `StreamNext` oraz `AsyncIterator` z modułu `core.async` wraz z timerami `core.time.Instant` — bez wciągania osobnego środowiska uruchomieniowego ani prymitywów `core.sync`.
3. **Kompozycyjność zamiast monolitów.** Widżety to zwykłe typy z metodą `render`; układy to czyste funkcje odwzorowujące obszar `Rect` oraz ograniczenia lub ścieżki potomne na `List<Rect>` (lub `List<List<Rect>>` w przypadku `GridLayout`).
4. **Protokoły ponad dziedziczeniem.** `Widget`, `StatefulWidget`, `Styled`, `Shape` to małe protokoły; kompozycja zastępuje głębokie hierarchie klas.
5. **Unicode klasy przemysłowej, zawsze.** Jednostką nawigacji kursora i szerokości wyświetlania są wszędzie klastry grafemów, a nie bajty UTF-8.

## Warstwa 0 — Surowe I/O {#layer-0-raw-i-o}

Moduł: `core.term.raw`

| Plik | Odpowiedzialność |
|---|---|
| `termios.vr` | `PosixTerminal` — zapisywanie i przywracanie stanu terminala POSIX przez `core.sys.darwin.libsystem` w systemie macOS oraz bezpośrednie wywołania systemowe `ioctl` (`TCGETS`/`TCSETSF`) w systemie Linux |
| `wincon.vr` | `WindowsTerminal` — Windows Console API / Virtual Terminal Processing przez `core.sys.windows.kernel32` |
| `escape.vr` | `EscapeWriter`, `ClearMode` — funkcje pomocnicze CSI / OSC / DCS i konstruktory sekwencji sterujących |
| `screen.vr` | Przełączanie ekranu alternatywnego, zapytania o rozmiar terminala (`get_terminal_size`) oraz zapytanie o pozycję kursora (`query_cursor_position`) |
| `cursor.vr` | Ruch kursora, zapis/odtwarzanie pozycji, widoczność, kształt (`CursorShape`) i zapytanie o pozycję DSR |
| `capabilities.vr` | `$TERM`/`$COLORTERM`/`$TERM_PROGRAM` → `TermCapabilities`, oraz zapytanie OSC 11 o kolor tła (`query_background_color`) |
| `clipboard.vr` | Zapis/odczyt schowka OSC 52 (`clipboard_set`, `clipboard_get`) |

Ani `core.term.raw`, ani `core.term.event.source` nie deklaruje bezpośrednio libc:
w systemie Linux sterowanie trybem terminala, odczyty, zapisy oraz odpytywanie przechodzą przez
bezpośrednie wywołania `core.sys.linux.syscall` (`ioctl`, `read`, `write`, `ppoll`);
w systemie macOS przechodzą przez udokumentowaną granicę `core.sys.darwin.libsystem`;
w systemie Windows wykorzystują `core.sys.windows.kernel32`. Zobacz
[ścisłą granicę docelową](/pl/docs/architecture/no-libc-architecture), aby poznać
reguły platformowe obowiązujące generowane programy AOT.

`RawTerminal` rozszerza `Read + Write`: backendy buforują wychodzące sekwencje
sterujące i udostępniają odczyt surowych bajtów oraz funkcje pomocnicze do odpowiedzi ograniczonych czasowo (`blocking_read`,
`poll_read`, `query_cursor_position`, `query_background_color`), natomiast
dekodowanie strumieni bajtów na strukturalne zdarzenia wejściowe należy do Warstwy 1.

## Warstwa 1 — Zdarzenia {#layer-1-events}

Moduł: `core.term.event`

Parser wejścia oparty na automacie skończonym (`InputParser`) tłumaczy strumienie bajtów
na strukturalne zdarzenia (`Event.Key`, `Event.Mouse`, `Event.Resize`,
`Event.Paste`, `Event.FocusGained`, `Event.FocusLost`). Istnieją dwa interfejsy dostępowe:

* `EventStream` — synchroniczny, blokujący (`read`) lub odpytujący z limitem czasu (`poll`, `poll_result`).
* `AsyncEventStream` — implementuje `AsyncIterator` (dla `for await`) oraz `Stream`, i udostępnia `next_event()` dla gałęzi `select` w systemach Linux, macOS i Windows.

Zdarzenia myszy są dekodowane w formacie SGR Extended (tryb 1006, `CSI < ... M/m`)
za pomocą `parse_sgr_mouse`. Wywołanie `RawTerminal.set_mouse_capture(true)` włącza zwykłe
śledzenie, śledzenie wszystkich zdarzeń oraz kodowanie SGR Extended (`?1000h`, `?1003h`,
`?1006h`), dzięki czemu terminale raportują ruch i kliknięcia myszy w formacie SGR.

## Warstwa 2 — Styl i kolor {#layer-2-style-color}

Moduł: `core.term.style`

`Color` to typ sumaryczny obejmujący `Reset`, 16 nazwanych kolorów bazowych ANSI
(od `Black` do `White`, plus `DarkGrey` i `Grey`), `Ansi256(Int)`,
`TrueColor(Rgb)` oraz `FromHsl(Hsl)`. Profil kolorów `ColorProfile` docelowego
terminala jest wykrywany przy starcie; `adapt_color()` sprowadza `Color` do
najlepszego przybliżenia w danym terminalu, używając percepcyjnej odległości CIELAB (`Lab`, przez `Rgb.to_lab()`)
zamiast naiwnej odległości euklidesowej w przestrzeni RGB, co pozwala zachować
postrzeganą jasność i odcień w powłokach 16-kolorowych.

Motywy są bytami pierwszoklasowymi: `Theme` przypisuje semantyczne role stylistyczne (`surface`,
`surface_dim`, `primary`, `secondary`, `error`, `warning`, `success`, `info`,
`text`, `text_muted`, `selection`, `cursor` oraz role obramowań) zamiast surowych
kolorów, dzięki czemu aplikacja może przełączać się między trybem ciemnym a jasnym w czasie wykonania poprzez podmianę
motywu zamiast modyfikowania każdego widżetu.

## Warstwa 3 — Renderowanie {#layer-3-rendering}

Moduł: `core.term.render`

Silnik renderujący jest podwójnie buforowany. W każdej klatce:

1. Aplikacja renderuje widżety do `next: Buffer`.
2. `flush_diff(writer, prev, next, profile)` emituje minimalne sekwencje
   sterujące, aby przejść na terminalu ze stanu `prev` do `next`.
3. Bufory zamieniają się miejscami; poprzedni `next` staje się `prev`.

Algorytm diff ma trzy szybkie ścieżki:

* **Pomijanie całych wierszy** — wiersz identyczny w obu buforach nie emituje żadnych bajtów.
* **Naturalne przesunięcie** — kolejne komórki w tym samym wierszu nie wymagają przesuwania kursora.
* **Zwijanie CUF/CUB** — każdy poziomy skok kursora staje się pojedynczą sekwencją `ESC [ n C` / `ESC [ n D`.

Cała klatka jest opakowana w zsynchronizowane wyjście trybu 2026 (`begin_sync` /
`end_sync`), dzięki czemu terminal wyświetla albo kompletną nową klatkę, albo
kompletną poprzednią — nigdy rozerwanego stanu pośredniego.

## Warstwa 4 — Układ {#layer-4-layout}

Moduł: `core.term.layout`

Trzy silniki układu, z których każdy nadaje się do innego rodzaju problemu:

* **`TermLayout` (`Layout`)** — 5-przebiegowy solwer ograniczeń dzielący prostokąt według `LayoutConstraint` (`Constraint`): `Length`, `Min`, `Max`, `Percentage`, `Ratio`, `Fill`. Najszybszy.
* **`FlexLayout`** — CSS Flexbox Level 1, w tym wielowierszowe zawijanie (`FlexWrap`), `grow`, `shrink` oraz tryby wyrównania `JustifyContent` / `AlignItems` / `AlignContent`.
* **`GridLayout`** — CSS Grid Level 1 z wariantami `GridTrack`: `Fixed(Int)`, `Fr(Float)`, `MinMax(Int, Int)` i `Auto` (wymiarowane jak `Fr(1.0)`), plus odstępy między kolumnami i wierszami.

`TermLayout.split` oraz `FlexLayout.compute` zwracają `List<Rect>`, natomiast
`GridLayout.compute` zwraca dwuwymiarową listę `List<List<Rect>>` indeksowaną jako
`cells[row][col]` — widżety konsumują zwykłe obszary `Rect` niezależnie od tego, który
silnik je obliczył.

## Warstwa 5 — Widżety {#layer-5-widgets}

Moduł: `core.term.widget`

Osiemnaście z dziewiętnastu wbudowanych widżetów implementuje protokół `Widget` (bezstanowy —
`render(&self, area: Rect, buf: &mut Buffer)`) albo `StatefulWidget` (z powiązanym
typem `type State` oraz metodą
`render(self, area: Rect, buf: &mut Buffer, state: &mut Self.State)`), natomiast
`TermSplit` (`core.term.widget.split`) udostępnia bezpośrednio `layout(...)` oraz
`render_divider(...)`. Pełną listę zawiera [indeks widżetów](../widgets/overview.md).

## Warstwa 6 — Szkielet aplikacji {#layer-6-app-framework}

Moduł: `core.term.app`

Architektura Elm: protokół `Model` (`type Msg`, `update(&mut self, msg) -> Command<Self.Msg>`,
`view(&self, frame: &mut Frame)`, plus opcjonalne domyślne metody `init`,
`handle_event`, `subscriptions` i `on_quit`), napędzany przez `run` lub
`run_async`. Środowisko uruchomieniowe interpretuje `Command` oraz `Subscription` jako wartości —
`update` pozostaje czyste, podczas gdy aktywne węzły `AppPlan` wykonują kolejne kroki kooperacyjnie w pętli UI
poprzez `noop_context()`. `core.term.app` udostępnia również interaktywne monity
(`confirm`, `select`, `input`, `multi_select`, `password`) oraz strefy semantyczne OSC 133
(`SemanticZone`, `write_semantic_zone`).

Pełne omówienie znajduje się na stronie [Wzorzec Elm w języku Verum](./elm-pattern.md).
