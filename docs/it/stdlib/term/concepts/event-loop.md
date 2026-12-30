---
sidebar_position: 3
title: Il ciclo degli eventi
description: "Come gli eventi fluiscono da termios fino a update e come i comandi asincroni completano il ciclo di ritorno."
locale: "it"
canonicalId: "stdlib/term/concepts/event-loop"
canonicalSha256: "3f47f7f8137b9321"
slug: "/it/docs/stdlib/term/concepts/event-loop"
status: partial
status_detail: "Guida concettuale all'event loop di core.term; core-tests/term/app/command è stable, core-tests/term/app/accessibility è complete, e core-tests/term/event/{keys, types} e app/prompt passano sotto l'interprete (partial), mentre l'esecuzione completa del ciclo su TTY reale richiede una validazione separata."
---

# Il ciclo degli eventi {#the-event-loop}

Comprendere il ciclo del runtime è la chiave per ragionare su prestazioni,
ordinamento e concorrenza in un'app TUI. Questa pagina descrive passo dopo passo un tick del
ciclo dall'inizio alla fine.

## Avvio rapido {#quick-start}

Costruisci input `Event.Key` ed `Event.Resize` e ispeziona i rispettivi helper di classificazione:

```verum
mount core.term.event.keys.{KeyCode};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let esc = KeyEvent.press(KeyCode.Escape);
    let key_ev = Event.Key(esc);
    let resize_ev = Event.Resize(ResizeEvent.new(100, 30));
    assert(esc.is_escape());
    assert(key_ev.is_key());
    assert(resize_ev.is_resize());
    print(f"term event loop ok: {resize_ev.is_resize()}");
}
```

## Il tick {#the-tick}

```mermaid
sequenceDiagram
    autonumber
    participant U as Utente
    participant K as Kernel (tty)
    participant S as EventStream
    participant L as Ciclo principale
    participant Q as Coda AppPlan
    participant M as Model

    L->>+L: draw(frame) { model.view(frame) }
    L->>Q: avanza piani attivi (fino a 64 passi / piano, noop_context)
    Q-->>L: Msg pronto
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: accoda AppPlan
    U->>K: pressione tasto
    K->>S: flusso di byte
    L->>S: poll_result(16ms)
    S-->>L: Event
    L->>M: handle_event(Event) -> Maybe<Msg>
    L->>M: update(msg)
    M-->>L: Command
    L->>Q: accoda AppPlan
    L->>L: tick successivo
```

Ogni tick esegue **render → avanzamento dei piani attivi → poll**. In assenza di carico,
`run_loop` si blocca in `events.poll_result(frame_budget)` fino alla durata di un frame
(16 ms), poi si sblocca su un evento o allo scadere del timeout — garantendo una cadenza
costante di ~60 FPS anche da inattivo, così che i timer `Subscription.Interval` e `Once`
scattino puntualmente.

## Budget del frame {#frame-budget}

Il budget del frame è fissato a 16 ms (~60 FPS) all'interno di `run` e `run_async`.
Le applicazioni che richiedono un timeout di poll diverso pilotano direttamente `Terminal` e
`EventStream.poll_result`.

## Priorità dei messaggi {#message-priority}

All'interno di un singolo tick, i piani attivi di comandi e sottoscrizioni avanzano **prima**
del poll degli eventi. I messaggi prodotti da `Command.Async`, dai timer o dagli stream
aggiornano quindi lo stato del modello prima che venga elaborata la successiva pressione di tasto. Ogni piano
è limitato a 64 passi per tick, così un produttore molto attivo non può mandare in starvation l'input da terminale.

## Comandi asincroni — andata e ritorno {#async-commands-round-trip}

```mermaid
flowchart LR
    update -->|"Command.Async(fut)"| P["Coda AppPlan"]
    P -->|poll_msg| F["AppFuture&lt;Msg&gt;"]
    F -->|"Poll.Ready(msg)"| M[Model.update]
    M -->|Command| P
```

* `Command.Async` incapsula un `Heap<dyn AppFuture<Msg>>` (costruito tramite
  `task(fut)` da `core.term.app.command`), interrogato cooperativamente a ogni tick
  dentro `run_loop` con `noop_context()`.
* Quando `poll_msg` restituisce `Poll.Ready(msg)`, il messaggio entra direttamente in
  `model.update(msg)` e ogni eventuale comando risultante viene inserito nella coda dei piani attivi.
* Su `Command.Quit` o `Ctrl+C`, `run_loop` esce dal ciclo dei tick,
  invoca `model.on_quit()` e ripristina il terminale con `terminal.restore()`.

## Sottoscrizioni — andata e ritorno {#subscriptions-round-trip}

`model.subscriptions()` viene registrato all'avvio come `AppPlan` attivo:

| Variante | Comportamento a runtime |
|---|---|
| `Interval(d, f)` | Controlla il tempo monotonico `Instant.now()` a ogni tick ed emette `f()` ogni volta che trascorre `d` |
| `Every(d, f)` | Uguale a `Interval`, passando l'`Instant` del tick a `f(now)` |
| `Once(d, f)` | Esegue `f()` una volta trascorso `d` e poi termina |
| `StreamSub(s)` | Interroga `Heap<dyn AppStream<Msg>>` tramite `poll_msg_next`, emettendo elementi fino a `Maybe.None` |
| `Batch([s…])` | Espande le sottoscrizioni figlio come nodi di lavoro concorrenti all'interno del piano |

Quando `Command.Quit` o `Ctrl+C` fa uscire dal ciclo, i piani attivi smettono di essere interrogati,
vengono eseguiti `model.on_quit()` e `terminal.restore()`, e i piani rimanenti vengono rilasciati
al ritorno del ciclo.

## Garanzie di ordinamento {#ordering-guarantees}

* I comandi prodotti da una singola chiamata a `update` sono accodati nell'ordine
  scritto dentro `Batch`/`Sequence`.
* `Sequence(a, b)` garantisce che `a` completi prima che `b` inizi.
* `Batch(a, b)` avvia i comandi figlio senza un ordine rigoroso di completamento.
* All'interno di un tick, i nodi pronti vengono svuotati in ordine FIFO fino al limite di 64 passi per piano.

## Scorciatoie globali {#global-hotkeys}

Indipendentemente da `handle_event`, il runtime intercetta:

* `Ctrl+C` → uscita controllata (esce dal ciclo, chiama `model.on_quit()` e
  ripristina il terminale).
* La sospensione/ripresa `Ctrl+Z` con cooperazione `SIGTSTP`/`SIGCONT` non è
  implementata.

Il controllo di `Ctrl+C` viene eseguito *prima* di `handle_event` ed è incondizionato, quindi
`handle_event` non può sopprimerlo.

## Contropressione {#backpressure}

Poiché ogni piano attivo avanza fino a 64 volte per tick, gli stream veloci possono
saturare il proprio budget per tick. Avvolgi i produttori ad alta frequenza con
`throttle`/`debounce` da `core.async.stream.StreamExt`:

```verum
let throttled = raw_stream.throttle(1, Duration.from_millis(50));
```

`sub_from_stream` accetta un `Heap<dyn AppStream<Msg>>` posseduto. Passa uno stream
che possiede già questo tipo trait-object. Ad esempio, applicare `Heap.new` allo
stream limitato proveniente da `stream_once(7)` produce un heap contenente il suo
tipo concreto; passare quel valore direttamente a `sub_from_stream` genera `E400`.
