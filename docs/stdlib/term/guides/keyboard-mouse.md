---
sidebar_position: 4
title: Keyboard & mouse
description: Handling input at every level — from KeyCode pattern-match to SGR mouse.
status: partial
status_detail: "Guide to core.term.event keyboard and SGR mouse handling; core-tests/term/event/{keys, types} pass under the interpreter (partial), while live TTY input parsing and native AOT parity require separate validation."
---

# Keyboard & mouse

## Quick start {#quick-start}

Build `KeyEvent` and `ResizeEvent` values and inspect modifier, key-name, and event-kind helpers:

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

## Key events

A keyboard input arrives as `Event.Key(ke)`. Read its key code with
`ke.code()` and test its modifier flags with `ke.modifiers()`. The ANSI
`InputParser` emits `KeyEventKind.Press` for its recognized key sequences.

### Matching

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // the variant is `Fn`, not `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Common patterns

* **Vim-like navigation** — `KeyCode.Char('j') | KeyCode.Down` in one arm.
* **Global hotkeys** — intercept before per-mode dispatch in `handle_event`:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Mode switches** — store a `Mode` in your model and match on it first.

## Mouse events

In SGR mode a mouse report arrives as `Event.Mouse(me)`. The parser
converts the terminal's one-based column and row to a zero-based position.
Use `me.kind()` to distinguish button actions, motion and wheel input. Shift,
Alt and Ctrl remain available through `me.modifiers()`.

Variants of `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` with `button: Left | Right | Middle`
* `Moved` — pointer over terminal without button
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Hit testing

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // clicked inside widget
}
```

### Drag handling

Keep a `dragging: Bool` flag in state and use `Drag(button)` while it's
set. `SplitState.handle_mouse` demonstrates the pattern.

## Paste events

`RawTerminal.set_bracketed_paste(true)` toggles Mode 2004 (`?2004h` / `?2004l`),
but `Terminal.enter()` does not enable Mode 2004 automatically and `InputParser`
currently emits `Event.Paste(Text)` only when decoding OSC 52 clipboard replies
rather than CSI `200~` / `201~` bracketed-paste sequences.

## Focus events

`Event.FocusGained` / `Event.FocusLost` on terminals supporting mode 1004.
Useful for:

* pausing animations / timers when the window is in the background
* writing a "currently editing" marker for shell prompts
* refreshing data that may have changed while unfocused

## Default dispatchers

Interactive widget state types expose key-handling helpers returning `Bool`:

| State type | Method & bindings |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs-style (see [reference](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs-lite + Enter-inserts-newline |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace for search |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — Ctrl+Arrow resize |

Your `handle_event` should:

1. Dispatch global hotkeys first.
2. Route to the focused widget's `handle_key`.
3. Fall back to app-level actions.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Global
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Per-focused-widget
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

Then in `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
