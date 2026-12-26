---
sidebar_position: 2
title: Il pattern Elm
description: Model / update / view / subscriptions in Verum, con integrazione asincrona completa.
locale: "it"
canonicalId: "stdlib/term/concepts/elm-pattern"
canonicalSha256: "2ca7c0be08c31d84"
slug: "/it/docs/stdlib/term/concepts/elm-pattern"
status: partial
status_detail: "Guida concettuale all'architettura Model / Command / Subscription di core.term.app; core-tests/term/app/command è stable e core-tests/term/app/accessibility è complete, mentre il ciclo degli eventi completo e i prompt rimangono non verificati in INVENTORY.md."
---

# Il pattern Elm in Verum {#the-elm-pattern-in-verum}

Il framework TUI di Verum è costruito attorno a The Elm Architecture (TEA): una funzione
pura di transizione di stato, una funzione di vista pura e una descrizione reificata
delle azioni runtime con effetti collaterali (comandi) che il runtime deve eseguire
— distinte dalle proprietà computazionali a tempo di compilazione di Verum. TEA non è solo una scelta
stilistica — è ciò che permette al framework di offrirti gratuitamente concorrenza strutturata,
test deterministici e cancellazione sicura.

```mermaid
flowchart LR
    subgraph Runtime
      E["Event<br/>Tastiera / Mouse / Ridimensionamento"] --> H["handle_event"]
      H --> Msg
      Msg --> U["update(self, msg)"]
      U --> Cmd[Command]
      U --> State[(Nuovo stato)]
      Cmd --> Disp["dispatch<br/>Sync · Async · Tick · Batch · Sequence"]
      Disp --> Msg
      Sub["Subscription<br/>Interval · Stream · Signal"] --> Msg
      State --> V[view]
      V --> F[(Frame)]
      F --> R[Render]
    end
```

## Il protocollo `Model` {#the-model-protocol}

```verum
public type Model is protocol {
    type Msg;

    fn init(&self) -> Command<Self.Msg> { none() }
    fn update(&mut self, msg: Self.Msg) -> Command<Self.Msg>;
    fn view(&self, frame: &mut Frame);
    fn handle_event(&self, event: Event) -> Maybe<Self.Msg> { None }
    fn subscriptions(&self) -> Subscription<Self.Msg> { Subscription.None }
    fn on_quit(&mut self) {}
};
```

Solo `update` e `view` sono obbligatori. Gli altri hanno valori predefiniti sensati.

### `init` {#init}

Restituisce il primo `Command` da inviare all'avvio. Usalo per caricare
lo stato persistito, inizializzare le cache o registrare un tick iniziale una tantum.

### `update` {#update}

Deve essere **puro**. Dato un `Msg`, aggiorna `self` e restituisce un `Command`
che descrive *cosa dovrebbe fare il runtime successivamente*. Non eseguire I/O qui;
reificalo come `Command.Async(future)` o `Command.Tick(duration, msg)`.

### `view` {#view}

Deve essere **puro** e **deterministico** rispetto a `self`. Chiamato al massimo una volta per
frame; nessuna mutazione al di fuori del `Frame` fornito.

### `handle_event` {#handleevent}

Mappa un `Event` di basso livello in un `Msg` di alto livello. Restituisci `None` per ignorare
l'evento. Questo metodo è anche il posto giusto per filtrare gli eventi che non ti
interessano — ad esempio restituendo `None` per `Event.Mouse(_)` quando la tua app usa
solo la tastiera.

### `subscriptions` {#subscriptions}

Descrive in modo dichiarativo le sorgenti di messaggi che il runtime deve mantenere attive per
te: timer, stream, gestori di segnali. Ogni `Subscription` restituita viene
elevata a un task separato che osserva il `CancellationToken` globale.

### `on_quit` {#onquit}

Invocato dopo l'uscita dal ciclo degli eventi e prima del ripristino del terminale.
Usalo per salvare lo stato, registrare un riepilogo finale e così via.

## Comandi — azioni runtime in uscita {#commands-out-going-effects}

```verum
public type Command<Msg> is
    | Noop
    | Perform(fn() -> Msg)                          // thunk sincrono
    | Async(Heap<dyn AppFuture<Msg>>)               // future asincrono
    | Batch(List<Command<Msg>>)                     // fan-out parallelo
    | Sequence(List<Command<Msg>>)                  // catena seriale
    | Tick(Duration, fn() -> Msg)                   // thunk ritardato
    | Quit;                                         // uscita dal runtime
```

### Costruttori {#builders}

| Funzione factory | Esempio |
|---|---|
| `none()` | `none()` |
| `perform(thunk)` | `perform(\|\| Msg.Loaded(read_file()))` |
| `task(fut)` | `task(async { fetch(url).await })` |
| `batch([a, b])` | avvia entrambi in parallelo |
| `sequence([a, b])` | `a` completa prima che `b` inizi |
| `tick(Duration.from_millis(500), \|\| Msg.Timeout)` | una tantum |
| `quit()` | arresto controllato |

### Combinatori {#combinators}

`Command` fornisce un DSL in stile applicativo:

```verum
let c = task(load_profile())
    .and(task(load_friends()))          // fan-out
    .then(perform(|| Msg.Ready));       // seriale
```

`and` assorbe `Noop` e appiattisce i `Batch` annidati; `then` appiattisce le
`Sequence` annidate. Entrambi preservano la semantica di ordinamento.

## Sottoscrizioni — flussi in ingresso {#subscriptions-incoming-streams}

```verum
public type Subscription<Msg> is
    | None
    | Interval(Duration, fn() -> Msg)
    | Every(Duration, fn(Instant) -> Msg)
    | Once(Duration, fn() -> Msg)
    | StreamSub(Heap<dyn AppStream<Msg>>)
    | Batch(List<Subscription<Msg>>);
```

Per un tick di animazione ogni 60 ms, passa un callback di tipo `fn() -> Msg`
a `interval(Duration.from_millis(60), on_tick)`.
Per combinare un orologio e un osservatore del filesystem, passa alla sottoscrizione lo stream posseduto dall'osservatore.

```verum
fn clock_and_watcher<Msg>(
    watcher: Heap<dyn Stream<Item = Msg>>,
    on_clock: fn(Instant) -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        every(Duration.from_secs(1), on_clock),
        sub_from_stream(watcher),
    ])
}
```

## Modello di esecuzione {#execution-model}

Internamente, `run(model)` esegue `block_on(run_async(model))`. La versione asincrona
crea un `CancellationTokenSource`, un canale MPSC illimitato di `Msg`,
avvia il comando iniziale sul runtime ed entra nel ciclo degli eventi:

```mermaid
flowchart LR
    R[Render] --> D["Svuotamento<br/>try_recv ×N"]
    D --> P["Poll eventi<br/>budget 16 ms"]
    P --> R
    P --> U["update su Event→Msg"]
    U --> Disp[Invio Cmd]
    Disp --> D
```

Lo svuotamento è limitato per tick (predefinito a 64 messaggi) per evitare che un'inondazione di messaggi
mandi in starvation il rendering. Il budget per frame è predefinito a 16 ms (≈ 60 FPS).

All'uscita — `Command.Quit`, `Ctrl+C` o una `view` che ha sollevato un errore — il runtime:

1. cancella il `CancellationToken` (tutte le sottoscrizioni e i comandi asincroni si
   risvegliano e rilevano la cancellazione al controllo successivo);
2. invoca `model.on_quit()`;
3. ripristina lo stato del terminale (uscita dallo schermo alternativo, disattivazione modalità raw, visualizzazione cursore);
4. restituisce l'`IoResult<()>` del ciclo al chiamante.

## Testare `update` {#testing-update}

Poiché `update` è puro, il testing unitario è immediato:

```verum
@test
fn increments_counter() {
    let mut m = CounterModel { counter: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.counter, 1);
    assert(cmd.is_noop());
}
```

La funzione `view` è ugualmente testabile rispetto a un `Frame`/`Buffer` mock.
Il testing tramite snapshot confronta il `Buffer.to_lines()` risultante con un output
atteso salvato nel repository — si veda la [guida ai test](../guides/testing-tui.md).
