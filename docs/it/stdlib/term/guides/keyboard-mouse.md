---
sidebar_position: 4
title: Tastiera e mouse
description: "Gestione dell'input a ogni livello — dal pattern matching su KeyCode al mouse SGR."
locale: "it"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/it/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "Guida alla gestione di tastiera e mouse SGR in core.term.event; core-tests/term/event/{keys, types} passano sotto l'interprete (partial), mentre il parsing dell'input su TTY reale e la parità AOT nativa richiedono una validazione separata."
---

# Tastiera e mouse {#keyboard-mouse}

## Avvio rapido {#quick-start}

Costruisci valori `KeyEvent` e `ResizeEvent` e ispeziona gli helper per modificatori, nomi dei tasti e tipo di evento:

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

## Eventi da tastiera {#key-events}

Un input da tastiera arriva come `Event.Key(ke)`. Legge il codice del tasto con
`ke.code()` e verifica i flag dei modificatori con `ke.modifiers()`. Il parser
ANSI `InputParser` emette `KeyEventKind.Press` per le sequenze di tasti
riconosciute.

### Pattern matching {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // la variante è `Fn`, non `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Pattern comuni {#common-patterns}

* **Navigazione in stile Vim** — `KeyCode.Char('j') | KeyCode.Down` in un unico ramo.
* **Scorciatoie globali** — intercettale prima del dispatch per modalità in `handle_event`:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Cambio di modalità** — memorizza un `Mode` nel modello e fai il match su di esso per primo.

## Eventi del mouse {#mouse-events}

In modalità SGR una segnalazione del mouse arriva come `Event.Mouse(me)`. Il
parser converte colonna e riga in base uno del terminale in una posizione in
base zero. Usa `me.kind()` per distinguere azioni dei pulsanti, movimento e
input della rotella. Shift, Alt e Ctrl restano disponibili tramite
`me.modifiers()`.

Varianti di `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` con `button: Left | Right | Middle`
* `Moved` — puntatore sul terminale senza pulsanti premuti
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Hit testing {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // clic all'interno del widget
}
```

### Gestione del trascinamento {#drag-handling}

Mantieni un flag `dragging: Bool` nello stato e usa `Drag(button)` finché è
impostato. `SplitState.handle_mouse` mostra questo pattern.

## Eventi di incollaggio {#paste-events}

`RawTerminal.set_bracketed_paste(true)` attiva/disattiva la modalità 2004 (`?2004h` / `?2004l`),
ma `Terminal.enter()` non abilita automaticamente la modalità 2004 e `InputParser`
attualmente emette `Event.Paste(Text)` solo quando decodifica risposte negli appunti OSC 52
piuttosto che sequenze di bracketed paste CSI `200~` / `201~`.

## Eventi di focus {#focus-events}

`Event.FocusGained` / `Event.FocusLost` sui terminali che supportano la
modalità 1004. Utili per:

* mettere in pausa animazioni o timer quando la finestra è in background
* scrivere un indicatore di «modifica in corso» per i prompt della shell
* aggiornare dati che potrebbero essere cambiati mentre la finestra non aveva il focus

## Dispatcher predefiniti {#default-dispatchers}

I tipi di stato dei widget interattivi espongono helper per la gestione dei tasti che restituiscono `Bool`:

| Tipo di stato | Metodo e associazioni |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — stile Emacs (vedi [riferimento](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs semplificato + Invio inserisce un a capo |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Su/Giù/PagSu/PagGiù/Inizio/Fine/Invio/Esc/Backspace per la ricerca |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — ridimensionamento con Ctrl+Frecce |

La tua funzione `handle_event` dovrebbe:

1. Gestire prima le scorciatoie globali.
2. Instradare l'evento a `handle_key` del widget con il focus.
3. Ricadere sulle azioni a livello di applicazione.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Globale
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Per il widget con il focus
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

Poi in `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
