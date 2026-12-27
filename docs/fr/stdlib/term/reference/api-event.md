---
sidebar_position: 5
title: "Référence API — événements"
description: "Event, KeyEvent, MouseEvent, ResizeEvent, EventStream, AsyncEventStream, InputParser et Modifiers."
locale: "fr"
canonicalId: "stdlib/term/reference/api-event"
canonicalSha256: "55e18813ed3398fc"
slug: "/fr/docs/stdlib/term/reference/api-event"
status: unverified
status_detail: "Les types d'événements, InputParser ANSI et les flux d'événements synchrones/asynchrones sont implémentés dans core.term.event ; core-tests/term/event/{keys, types} restent non vérifiés dans INVENTORY.md."
---

# Référence API — événements {#api-reference-events}

Tous les types résident dans `core.term.event`.

## Démarrage rapide {#quick-start}

Construisez des événements clavier avec des modificateurs, enveloppez-les dans `Event` et inspectez les prédicats et noms de touches :

```verum
mount core.term.event.{Event, KeyEvent};
mount core.term.event.keys.{KeyCode, Modifiers};

fn main() {
    let ctrl_c = KeyEvent.with_mods(KeyCode.Char('c'), Modifiers.CTRL);
    assert(ctrl_c.is_ctrl_c());
    let ev = Event.Key(ctrl_c);
    assert(ev.is_key());
    let esc = KeyEvent.press(KeyCode.Escape);
    assert(esc.is_escape());
    assert_eq(KeyCode.Enter.name(), "Enter");
    print(f"term event ok: key={KeyCode.Enter.name()}, ctrl_c={ctrl_c.is_ctrl_c()}\n");
}
```

## `Event` {#event}

```verum
public type Event is
    | Key(KeyEvent)
    | Mouse(MouseEvent)
    | Resize(ResizeEvent)
    | Paste(Text)
    | FocusGained
    | FocusLost;
```

| Méthode | Signature |
| --- | --- |
| `is_key` | `fn is_key(&self) -> Bool` |
| `is_mouse` | `fn is_mouse(&self) -> Bool` |
| `is_resize` | `fn is_resize(&self) -> Bool` |
| `as_key` | `fn as_key(&self) -> Maybe<KeyEvent>` |
| `as_mouse` | `fn as_mouse(&self) -> Maybe<MouseEvent>` |

## `KeyEvent` {#keyevent}

```verum
public type KeyEventKind is Press | Release | Repeat;
```

| Méthode | Signature |
| --- | --- |
| `code` | `fn code(&self) -> KeyCode` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |
| `kind` | `fn kind(&self) -> KeyEventKind` |
| `press` | `KeyEvent.press(code: KeyCode) -> KeyEvent` |
| `with_mods` | `KeyEvent.with_mods(code: KeyCode, mods: Modifiers) -> KeyEvent` |
| `is_ctrl_c` | `fn is_ctrl_c(&self) -> Bool` |
| `is_escape` | `fn is_escape(&self) -> Bool` |
| `is_enter` | `fn is_enter(&self) -> Bool` |

## `KeyCode` {#keycode}

```verum
public type KeyCode is
    | Char(Char)
    | Fn(Int)               // Function keys F1..F35
    | Backspace | Enter  | Tab  | BackTab
    | Escape
    | Space | Delete | Insert
    | Left | Right | Up | Down
    | Home | End  | PageUp | PageDown
    | CapsLock | NumLock | ScrollLock
    | PrintScreen | Pause  | Menu
    | KeypadBegin           // Keypad 5 with numlock off
    | Null;                 // Ctrl+Space or a NUL byte
```

| Méthode | Signature |
| --- | --- |
| `is_char` | `fn is_char(&self) -> Bool` |
| `as_char` | `fn as_char(&self) -> Maybe<Char>` |
| `is_function_key` | `fn is_function_key(&self) -> Bool` |
| `is_navigation` | `fn is_navigation(&self) -> Bool` |
| `name` | `fn name(&self) -> Text` |

Les touches multimédias et les touches modificatrices isolées signalées par le protocole clavier Kitty ne sont pas modélisées dans `KeyCode`.

## `Modifiers` {#modifiers}

```verum
public type Modifiers is { public bits: UInt8 };
```

| Méthode | Signature |
| --- | --- |
| `contains` | `fn contains(&self, flag: Modifiers) -> Bool` |
| `union` | `fn union(self, other: Modifiers) -> Modifiers` |
| `difference` | `fn difference(self, other: Modifiers) -> Modifiers` |
| `is_empty` | `fn is_empty(&self) -> Bool` |
| `to_text` | `fn to_text(&self) -> Text` |

| Constante | Bit |
|---|---|
| `Modifiers.NONE` | `0` |
| `Modifiers.SHIFT` | `0b0000_0001` |
| `Modifiers.CTRL` | `0b0000_0010` |
| `Modifiers.ALT` | `0b0000_0100` |
| `Modifiers.SUPER` | `0b0000_1000` |
| `Modifiers.HYPER` | `0b0001_0000` |
| `Modifiers.META` | `0b0010_0000` |

## `MouseEvent` {#mouseevent}

```verum
public type MouseEventKind is
    | Down(MouseButton) | Up(MouseButton) | Drag(MouseButton)
    | Moved
    | ScrollUp | ScrollDown | ScrollLeft | ScrollRight;

public type MouseButton is Left | Right | Middle;
```

| Méthode | Signature |
| --- | --- |
| `kind` | `fn kind(&self) -> MouseEventKind` |
| `position` | `fn position(&self) -> (Int, Int)` |
| `modifiers` | `fn modifiers(&self) -> Modifiers` |

Le décodeur SGR prend un code de bouton et deux coordonnées positives indexées à partir de 1, et renvoie des positions `(column, row)` indexées à partir de 0. Il renvoie `Maybe.None` pour les rapports de bouton non pris en charge, un octet final invalide ou une position incomplète. Un rapport de mouvement sans bouton produit `MouseEventKind.Moved`. L’analyseur conserve les entrées partielles entre deux appels à `feed`. Voir [XTerm mouse tracking](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html#h2-Mouse-Tracking).

## `ResizeEvent` {#resizeevent}

```verum
public type ResizeEvent is {
    public columns: Int,
    public rows: Int,
};
```

Construit avec `ResizeEvent.new(columns: Int, rows: Int) -> ResizeEvent`, et les dimensions se lisent via les champs publics ou `columns(&self) -> Int` et `rows(&self) -> Int`.

## `InputParser` {#inputparser}

`InputParser` est un décodeur d’entrée ANSI à états finis prenant en charge les caractères UTF-8, les touches de contrôle, les séquences CSI/SS3, les charges utiles OSC et les rapports de souris SGR.

```text
InputParser.new() -> InputParser
InputParser.feed(&mut self, data: &[Byte]) -> Int
InputParser.next_event(&mut self) -> Maybe<Event>
InputParser.has_pending(&self) -> Bool
InputParser.reset(&mut self)
```

`feed` traite une tranche d’octets et renvoie le nombre d’événements reconnus. `next_event` extrait les événements mis en file d’attente dans l’ordre FIFO. `reset` ramène l’automate à son état initial en écartant toute séquence partielle.

## `EventStream` {#eventstream}

```text
EventStream.new(fd: FileDesc) -> EventStream
EventStream.stdin() -> EventStream
EventStream.poll(&mut self, timeout: Duration) -> Maybe<Event>
EventStream.poll_result(&mut self, timeout: Duration) -> IoResult<Maybe<Event>>
EventStream.read(&mut self) -> IoResult<Event>
EventStream.try_read(&mut self) -> Maybe<Event>
EventStream.drain_pending(&mut self) -> List<Event>
EventStream.reset(&mut self)
```

Le flux délivre les événements en file d’attente avant de lire à nouveau sur le descripteur. Utilisez `poll_result(timeout)` pour distinguer un délai expiré (`Result.Ok(Maybe.None)`), un événement décodé (`Result.Ok(Maybe.Some(event))`) et une erreur d’entrée (`Result.Err(error)`). La fin de flux signale `IoErrorKind.UnexpectedEof` après le dernier événement en file. Les méthodes pratiques `poll` et `try_read` renvoient `Maybe.None` en cas d’expiration ou d’erreur d’entrée. Le flux doit être l’unique lecteur du descripteur.

Un octet ESC isolé déclenche une attente de 30 millisecondes pour une touche Alt ou une séquence de contrôle du terminal. Si cet intervalle expire, le flux émet un événement de touche Escape. Les sondages courts partagent la même échéance. Un second octet reçu à temps peut transformer le préfixe en touche fléchée ou en touche Alt.

## `AsyncEventStream` {#asynceventstream}

```text
AsyncEventStream.new(fd: FileDesc) -> AsyncEventStream
AsyncEventStream.stdin() -> AsyncEventStream
AsyncEventStream.next_event(&mut self) -> StreamNext<AsyncEventStream>

// Protocol implementations:
//   AsyncIterator<Item = Event>  (async fn next(&mut self) -> Maybe<Event>)
//   Stream<Item = Event>         (fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Event>>)
```

Sous Linux et macOS, `events.next_event()` renvoie un `StreamNext<AsyncEventStream>` utilisable dans `select`. Il sonde le descripteur une fois par tour et conserve les entrées partielles dans l’analyseur du flux. Abandonner un futur en attente laisse le prochain événement disponible pour un consommateur ultérieur. EOF ou une erreur de lecture termine l’itération avec `Maybe.None`.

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

L’interpréteur VBC prend en charge ce chemin de descripteur sous macOS. La compilation native macOS peut s’arrêter lors de la vérification du stockage utilisé pour le tampon de sondage de taille fixe.

## Utilitaires du protocole souris {#mouse-protocol-helpers}

Réexportés à la fois depuis `core.term.event` et `core.term.event.mouse` :

```text
parse_sgr_mouse(params: &List<Int>, final_byte: Byte) -> Maybe<MouseEvent>
mouse_enable_sequence()  -> Text   // enable tracking (X10 + Any-event + SGR)
mouse_disable_sequence() -> Text   // disable tracking in reverse order
```
