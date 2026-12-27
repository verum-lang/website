---
sidebar_position: 4
title: Tastiera e mouse
description: "Gestione dell'input a ogni livello — dal pattern matching su KeyCode al mouse SGR."
locale: "it"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "0a00be3cff252a5b"
slug: "/it/docs/stdlib/term/guides/keyboard-mouse"
status: unverified
status_detail: "Guida alla gestione di tastiera e mouse SGR in core.term.event; core-tests/term/event/{keys, types} rimangono non verificati in INVENTORY.md."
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
impostato. Il metodo `handle_mouse` del widget `Split` mostra questo pattern.

## Eventi di incollaggio {#paste-events}

Se il bracketed paste è abilitato (predefinito nel framework applicativo),
l'intero contenuto incollato arriva come un singolo `Event.Paste(Text)` — mai
intercalato alla pressione dei tasti. Questo è importante per i prompt delle
password e per qualsiasi input che potrebbe essere sfruttato tramite
paste-spoofing.

## Eventi di focus {#focus-events}

`Event.FocusGained` / `Event.FocusLost` sui terminali che supportano la
modalità 1004. Utili per:

* mettere in pausa animazioni o timer quando la finestra è in background
* scrivere un indicatore di «modifica in corso» per i prompt della shell
* aggiornare dati che potrebbero essere cambiati mentre la finestra non aveva il focus

## Dispatcher predefiniti {#default-dispatchers}

I widget con gestione integrata dei tasti espongono `handle_key(ke)` che
restituisce `Bool`:

| Widget | Associazioni |
|---|---|
| `TextInput` | Stile Emacs (vedi [riferimento](../reference/api-widgets.md#textinput)) |
| `TextArea` | Emacs semplificato + Invio inserisce un a capo |
| `Dropdown` | Su/Giù/PagSu/PagGiù/Inizio/Fine/Invio/Esc/Backspace per la ricerca |
| `Split` tramite `SplitState.handle_resize_key` | Ridimensionamento con Ctrl+Frecce |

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
