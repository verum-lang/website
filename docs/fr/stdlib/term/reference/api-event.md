---
sidebar_position: 5
title: "Référence API — événements"
description: "Types et flux d’événements terminal : Event, KeyEvent, MouseEvent, EventStream, InputParser et Modifiers."
locale: "fr"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "aea1fab139df42e3"
slug: "/fr/docs/stdlib/term/reference/api-event"
---

# Référence API — événements {#api-reference-events}

Tous les types vivent dans `core.term.event`.

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;

implement Event {
    fn is_key(&self)    -> Bool;
    fn is_mouse(&self)  -> Bool;
    fn is_resize(&self) -> Bool;
    fn as_key(&self)    -> Maybe<KeyEvent>;
    fn as_mouse(&self)  -> Maybe<MouseEvent>;
}
```

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;

implement KeyEvent {
    fn code(&self) -> KeyCode;
    fn modifiers(&self) -> Modifiers;
    fn kind(&self) -> KeyEventKind;
    fn press(code: KeyCode) -> KeyEvent;
    fn with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent;
    fn is_ctrl_c(&self) -> Bool;
    fn is_escape(&self) -> Bool;
    fn is_enter(&self)  -> Bool;
}
```

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // F1..F35 — la variante est `Fn`, pas `F`
    | Backspace | Enter  | Tab  | BackTab
    | Escape                // pas `Esc`
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // pavé numérique 5 avec Verr. Num. désactivé
    | Null;                 // Ctrl+Espace ou un octet NUL
```

Il n’y a ni `Media(MediaKey)` ni `Modifier(ModifierKey)` — les
touches multimédias et modificatrices que rapporte le protocole Kitty ne sont pas modélisées
ici. `KeypadBegin` et `Null` existent réellement et manquaient auparavant.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { bits: UInt8 };

implement Modifiers {
    fn contains(&self, flag: Modifiers) -> Bool;
    fn union(self, other: Modifiers)      -> Modifiers;
    fn difference(self, other: Modifiers) -> Modifiers;
    fn is_empty(&self) -> Bool;           // `is_empty`, pas `empty`
    fn to_text(&self) -> Text;
}
```

| constante | | |
|---|---|---|
| `Modifiers.NONE` | | |
| `Modifiers.SHIFT` | `Modifiers.CTRL` | |
| `Modifiers.ALT` | `Modifiers.SUPER` | |
| `Modifiers.HYPER` | `Modifiers.META` | |

## `MouseEvent` {#mouseevent}

```verum
implement MouseEvent {
    fn kind(&self) -> MouseEventKind;
    fn position(&self) -> (Int, Int);
    fn modifiers(&self) -> Modifiers;
}

public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

Le décodeur SGR prend un code de bouton et deux coordonnées positives. Il retourne
`Maybe.None` pour les rapports de bouton non pris en charge, un octet final invalide ou une
position incomplète. Un rapport de mouvement sans bouton produit `Moved`. L’analyseur
conserve les entrées partielles entre les appels à `feed`. [Suivi de souris XTerm](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking)

## `EventStream` {#eventstream}

```verum
public type EventStream is { ... };

EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
    fn poll(&mut self, timeout: Duration) -> Maybe<Event>
    fn poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
    fn read(&mut self) -> IoResult<Event>
    fn try_read(&mut self) -> Maybe<Event>
    fn drain_pending(&mut self) -> List<Event>
    fn reset(&mut self)
```

Le flux délivre les événements en file d’attente avant de lire à nouveau le descripteur.
Utilisez `poll_result(timeout)` pour distinguer un délai expiré (`Ok(None)`), un
événement décodé (`Ok(Some(event))`) et une erreur d’entrée (`Err(error)`).
La fin d’entrée signale `UnexpectedEof` après le dernier événement en file. Les
méthodes pratiques `poll` et `try_read` retournent `None` en cas d’expiration ou
d’erreur d’entrée. Le flux doit être le seul lecteur du descripteur.

Un octet ESC isolé déclenche une attente de 30 millisecondes pour une touche Alt ou
une séquence de contrôle du terminal. Si cet intervalle expire, le flux émet
un événement touche Escape. Les appels `poll` courts partagent la même échéance. Un second
octet reçu à temps peut transformer le préfixe en touche fléchée ou en touche Alt.

## `AsyncEventStream` {#asynceventstream}

```verum
public type AsyncEventStream is { ... };

AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream

implement AsyncIterator for AsyncEventStream {
    type Item = Event;
    async fn next(&mut self) -> Maybe<Event>
}
```

Sous Linux et macOS, `events.next_event()` retourne un `StreamNext<AsyncEventStream>` utilisable dans `select`. Il interroge le descripteur une fois par tour et conserve les entrées partielles dans l’analyseur du flux. L’abandon d’un future en attente laisse l’événement suivant disponible pour un consommateur ultérieur. Une fin de fichier (EOF) ou une erreur de lecture termine l’itération avec `Maybe.None`.

```verum
mount core.async.future.ready;
mount core.term.event.{AsyncEventStream, Event};

async fn event_if_ready(events: &mut AsyncEventStream) -> Maybe<Event> {
    select biased {
        event = events.next_event().await => event,
        _ = ready(()).await => Maybe.None,
    }
}
```

L’interpréteur VBC (Verum Bytecode) prend en charge ce chemin de descripteur sous macOS. La compilation native macOS peut s’interrompre lors de la preuve du stockage utilisé pour le tampon de scrutation à taille fixe.

## Assistants du protocole souris {#mouse-protocol-helpers}

```verum
mount core.term.event.mouse.*;

fn parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>;
fn mouse_enable_sequence()  -> Text;   // active le suivi (X10 + Any + SGR)
fn mouse_disable_sequence() -> Text;
```
