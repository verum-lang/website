---
sidebar_position: 4
title: Tastatur & Maus
description: "Eingaben auf jeder Ebene verarbeiten — vom KeyCode-Pattern-Match bis zur SGR-Maus."
locale: "de"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/de/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "Leitfaden zur Tastatur- und SGR-Mausbehandlung in core.term.event; core-tests/term/event/{keys, types} bestehen unter dem Interpreter (partial), während Live-TTY-Eingabeparsing und native AOT-Parität eine gesonderte Validierung erfordern."
---

# Tastatur & Maus {#keyboard-mouse}

## Schnellstart {#quick-start}

Erstellen Sie `KeyEvent`- und `ResizeEvent`-Werte und inspizieren Sie die Hilfsmethoden für Modifikatortasten, Tastennamen und Ereignisarten:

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

## Tastenereignisse {#key-events}

Eine Tastatureingabe trifft als `Event.Key(ke)` ein. Lesen Sie den Tastencode
mit `ke.code()` aus und prüfen Sie die Modifikatortasten-Flags mit
`ke.modifiers()`. Der ANSI-`InputParser` gibt für erkannte Tastensequenzen
`KeyEventKind.Press` aus.

### Matching {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // die Variante heißt `Fn`, nicht `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Häufige Muster {#common-patterns}

* **Vim-artige Navigation** — `KeyCode.Char('j') | KeyCode.Down` in einem
  einzigen Zweig.
* **Globale Tastenkürzel** — vor dem modusabhängigen Dispatch in
  `handle_event` abfangen:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Moduswechsel** — speichern Sie ein `Mode` in Ihrem Model und matchen Sie
  zuerst darauf.

## Mausereignisse {#mouse-events}

Im SGR-Modus trifft ein Mausbericht als `Event.Mouse(me)` ein. Der Parser
rechnet die einsbasierte Spalte und Zeile des Terminals in eine nullbasierte
Position um. Nutzen Sie `me.kind()`, um Tastenaktionen, Bewegungen und
Mausrad-Eingaben zu unterscheiden. Shift, Alt und Ctrl stehen weiterhin über
`me.modifiers()` zur Verfügung.

Varianten von `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` mit `button: Left | Right | Middle`
* `Moved` — Mauszeiger über dem Terminal ohne gedrückte Taste
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Treffertests (Hit-Testing) {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // innerhalb des Widgets geklickt
}
```

### Drag-Verarbeitung {#drag-handling}

Halten Sie ein Flag `dragging: Bool` im Zustand und verwenden Sie
`Drag(button)`, solange es gesetzt ist. `SplitState.handle_mouse` zeigt
dieses Muster.

## Einfügeereignisse (Paste) {#paste-events}

`RawTerminal.set_bracketed_paste(true)` schaltet Modus 2004 (`?2004h` / `?2004l`) um,
aber `Terminal.enter()` aktiviert Modus 2004 nicht automatisch und `InputParser`
gibt `Event.Paste(Text)` derzeit nur beim Dekodieren von OSC-52-Zwischenablageantworten
und nicht bei den Bracketed-Paste-Sequenzen CSI `200~` / `201~` aus.

## Fokusereignisse {#focus-events}

`Event.FocusGained` / `Event.FocusLost` auf Terminals, die Modus 1004
unterstützen. Nützlich für:

* Pausieren von Animationen / Timern, wenn das Fenster im Hintergrund ist
* Schreiben einer „wird gerade bearbeitet“-Markierung für Shell-Prompts
* Aktualisieren von Daten, die sich geändert haben könnten, während das
  Fenster nicht fokussiert war

## Standard-Dispatcher {#default-dispatchers}

Interaktive Widget-Zustandstypen stellen Hilfsmethoden zur Tastenverarbeitung
mit dem Rückgabetyp `Bool` bereit:

| Zustandstyp | Methode & Tastenbelegungen |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Im Emacs-Stil (siehe [Referenz](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs-lite + Enter fügt Zeilenumbruch ein |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace für die Suche |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — Größenänderung mit Ctrl+Pfeiltasten |

Ihr `handle_event` sollte:

1. Zuerst globale Tastenkürzel verarbeiten.
2. An `handle_key` des fokussierten Widgets weiterleiten.
3. Auf Aktionen auf App-Ebene zurückfallen.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Global
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Pro fokussiertem Widget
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

Anschließend in `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
