---
sidebar_position: 4
title: Klawiatura i mysz
description: "Obsługa danych wejściowych na każdym poziomie — od dopasowania wzorców KeyCode po mysz SGR."
locale: "pl"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/pl/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "Przewodnik po obsłudze klawiatury i myszy SGR w core.term.event; core-tests/term/event/{keys, types} przechodzą w interpreterze (partial), podczas gdy parsowanie wejścia na żywym TTY oraz parytet natywnego AOT wymagają osobnej walidacji."
---

# Klawiatura i mysz {#keyboard-mouse}

## Szybki start {#quick-start}

Utwórz wartości `KeyEvent` oraz `ResizeEvent` i sprawdź funkcje pomocnicze modyfikatorów, nazw klawiszy oraz typów zdarzeń:

```verum
mount core.term.event.keys.{KeyCode, Modifiers};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let quit_key = KeyEvent.with_mods(KeyCode.Char('q'), Modifiers.CTRL);
    let enter_key = KeyEvent.press(KeyCode.Enter);
    let ev = Event.Key(enter_key);
    let resize = ResizeEvent.new(120, 40);
    assert(ev.is_key());
    assert(enter_key.is_enter());
    assert_eq(resize.columns(), 120);
    assert_eq(KeyCode.Enter.name(), "Enter");
    let _q = quit_key;
    print(f"term keys ok: {resize.columns()}x{resize.rows()}");
}
```

## Zdarzenia klawiatury {#key-events}

Wejście z klawiatury trafia jako `Event.Key(ke)`. Odczytaj kod klawisza za pomocą
`ke.code()` i sprawdź flagi modyfikatorów przy użyciu `ke.modifiers()`. Parser ANSI
`InputParser` emituje `KeyEventKind.Press` dla rozpoznanych sekwencji klawiszy.

### Dopasowanie wzorców {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // wariant to `Fn`, a nie `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Typowe wzorce {#common-patterns}

* **Nawigacja w stylu Vima** — `KeyCode.Char('j') | KeyCode.Down` w jednej gałęzi.
* **Globalne skróty klawiszowe** — przechwytuj przed rozdysponowaniem zależnym od trybu w `handle_event`:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Przełączniki trybów** — przechowuj `Mode` w swoim modelu i dopasowuj po nim w pierwszej kolejności.

## Zdarzenia myszy {#mouse-events}

W trybie SGR raport myszy dociera jako `Event.Mouse(me)`. Parser
konwertuje jednobazową kolumnę i wiersz terminala na pozycję opartą na indeksowaniu od zera.
Użyj `me.kind()`, aby rozróżnić akcje przycisków, ruch oraz przewijanie kółkiem. Shift,
Alt i Ctrl pozostają dostępne poprzez `me.modifiers()`.

Warianty `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` gdzie `button: Left | Right | Middle`
* `Moved` — wskaźnik nad terminalem bez wciśniętego przycisku
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Testowanie trafień {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // kliknięto wewnątrz widżetu
}
```

### Obsługa przeciągania {#drag-handling}

Utrzymuj flagę `dragging: Bool` w stanie i korzystaj z `Drag(button)`, dopóki jest
ustawiona. Metoda `SplitState.handle_mouse` demonstruje ten wzorzec.

## Zdarzenia wklejania {#paste-events}

`RawTerminal.set_bracketed_paste(true)` przełącza tryb 2004 (`?2004h` / `?2004l`),
ale `Terminal.enter()` nie włącza trybu 2004 automatycznie, a `InputParser`
emituje obecnie `Event.Paste(Text)` wyłącznie podczas dekodowania odpowiedzi schowka OSC 52,
zamiast sekwencji wklejania w nawiasach CSI `200~` / `201~`.

## Zdarzenia fokusu {#focus-events}

`Event.FocusGained` / `Event.FocusLost` w terminalach obsługujących tryb 1004.
Przydatne do:

* wstrzymywania animacji / timerów, gdy okno znajduje się w tle
* zapisywania znacznika „aktualnie edytowane” dla znaków zachęty powłoki
* odświeżania danych, które mogły się zmienić w czasie utraty fokusu

## Domyślne mechanizmy obsługi {#default-dispatchers}

Typy stanu interaktywnych widżetów udostępniają funkcje pomocnicze obsługi klawiszy zwracające `Bool`:

| Typ stanu | Metoda i skróty klawiszowe |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — styl Emacsa (zob. [dokumentację API](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — uproszczony styl Emacsa + Enter wstawia nowy wiersz |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace do wyszukiwania |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — zmiana rozmiaru za pomocą Ctrl+Strzałka |

Twoja funkcja `handle_event` powinna:

1. Najpierw obsłużyć globalne skróty klawiszowe.
2. Przekierować zdarzenie do `handle_key` widżetu posiadającego fokus.
3. W razie braku dopasowania przejść do akcji na poziomie aplikacji.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Globalne
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Dla widżetu z fokusem
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

Następnie w `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
