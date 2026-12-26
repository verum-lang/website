---
sidebar_position: 1
title: Comandi asincroni e sottoscrizioni
description: Effetti collaterali alla maniera di Verum — reificati, cancellabili, asincroni.
locale: "it"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "02bfb8d41f5a4fd1"
slug: "/it/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Guida a Command e Subscription in core.term.app; core-tests/term/app/command è stable, mentre le subscription e l'esecuzione completa del ciclo degli eventi rimangono non verificate in INVENTORY.md."
---

# Comandi asincroni e sottoscrizioni {#async-commands-subscriptions}

La dualità `Command` / `Subscription` è il modo in cui un'app TUI mantiene puro `update`
pur svolgendo lavoro reale — rete, disco, timer, stream. Questa pagina è
una guida pratica; per i tipi stessi si veda [il pattern Elm](../concepts/elm-pattern.md).

## In sintesi {#tl-dr}

| Vuoi… | Usa questo |
|---|---|
| Eseguire un thunk sincrono e trasformarne il valore di ritorno in un `Msg` | `perform(thunk)` |
| Avviare un future asincrono e consegnarne il risultato come `Msg` | `task(future)` |
| Più comandi in parallelo | `batch([c1, c2, c3])` |
| Più comandi in sequenza | `sequence([c1, c2, c3])` |
| Timer una tantum → Msg dopo `d` | `tick(d, \|\| Msg.Timeout)` |
| Tick periodico | `interval(d, \|\| Msg.Tick)` |
| Tick con timestamp | `every(d, \|t\| Msg.Clock(t))` |
| Ricevere da un `Heap<dyn Stream<Item = Msg>>` posseduto | `sub_from_stream(stream)` |
| Uscire | `quit()` |

Tutto il lavoro asincrono osserva il `CancellationToken` globale dell'app — quando
l'utente esce, ogni future attivo viene notificato e termina in modo ordinato.

## Esempio: recuperare dati {#example-fetch-data}

```verum
type State is {
    loading: Bool,
    users: List<User>,
    error: Maybe<Text>,
};

type Msg is
    | Load
    | Loaded(Result<List<User>, Text>);

implement Model for State {
    type Msg = Msg;

    fn init(&self) -> Command<Msg> {
        task(async { Msg.Loaded(fetch_users().await) })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(async { Msg.Loaded(fetch_users().await) })
            }
            Loaded(Ok(users)) => {
                self.loading = false;
                self.users = users;
                none()
            }
            Loaded(Err(e)) => {
                self.loading = false;
                self.error = Some(e);
                none()
            }
        }
    }

    fn view(&self, f: &mut Frame) { /* … */ }
}
```

* `init` avvia il primo recupero.
* `update` su `Load` avvia un altro recupero.
* `Loaded(Ok|Err)` registra il risultato. Nessun `.await` in `update` — solo
  costruzione di valori.

## Esempio: un orologio {#example-a-clock}

```verum
implement Model for ClockApp {
    type Msg = Msg;
    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Tick(now) => { self.time = now; none() }
        }
    }
    fn subscriptions(&self) -> Subscription<Msg> {
        every(Duration.from_secs(1), |now| Msg.Tick(now))
    }
    fn view(&self, f: &mut Frame) { /* mostra self.time */ }
}
```

## Esempio: combinare timer e stream {#example-combining-timer-stream}

```verum
fn timer_and_stream<Msg>(
    log_stream: Heap<dyn Stream<Item = Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Entrambi vengono eseguiti in modo concorrente; il ciclo drena i messaggi a turno (round-robin).

## Cancellazione {#cancellation}

Tutti i task avviati da `Command.Async`, `Command.Tick` e ogni variante di
`Subscription` osservano il `CancellationToken` dell'app. All'uscita:

1. Il ciclo si interrompe (restituisce `Ok(())` o l'eventuale errore).
2. `cancel_src.cancel()` attiva il token.
3. Ogni task in esecuzione controlla `token.is_cancelled()` e termina anticipatamente.
4. I rispettivi cloni di `Sender<Msg>` vengono rilasciati, chiudendo il canale.
5. Viene eseguito `model.on_quit()`; il terminale viene ripristinato.

Raramente dovrai scrivere una gestione esplicita della cancellazione; è tutto già collegato.
Se stai facendo qualcosa di eccezionale (ad es. mantenere aperta una connessione TCP
dopo la chiusura della UI), avvia il tuo task con `core.async.spawn` al di fuori
del sistema `Command`.

## Contropressione {#backpressure}

Il canale dei messaggi è illimitato. Uno stream che produce più velocemente di quanto il
ciclo riesca a elaborare con `update` farà crescere il buffer del canale fino alla pressione sulla memoria.
Due rimedi:

1. **Limitazione (throttle) / debounce alla sorgente.**
   ```verum
   let throttled = raw.throttle(1, Duration.from_millis(50));
   ```

   Per il tipo di stream accettato dalla sottoscrizione, si veda [Contropressione](../concepts/event-loop.md#backpressure).
2. **Scartare i duplicati in `update`.** Se il `Msg` più recente sostituisce quelli
   precedenti, scarta semplicemente la transizione di stato obsoleta.

## Testare i comandi asincroni {#testing-async-commands}

Poiché `Command` è un *valore*, non un effetto, puoi ispezionarlo direttamente:

```verum
@test
fn increment_starts_no_fetch() {
    let mut m = State.default();
    let cmd = m.update(Msg.Increment);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Passa a un test di integrazione con un runtime reale quando vuoi esercitare
l'intero percorso.
