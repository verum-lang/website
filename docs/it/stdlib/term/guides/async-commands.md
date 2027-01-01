---
sidebar_position: 1
title: Comandi asincroni e sottoscrizioni
description: Effetti collaterali alla maniera di Verum — reificati, cancellabili, asincroni.
locale: "it"
canonicalId: "stdlib/term/guides/async-commands"
canonicalSha256: "34a53845dc1908d9"
slug: "/it/docs/stdlib/term/guides/async-commands"
status: partial
status_detail: "Guida a Command e Subscription in core.term.app; core-tests/term/app/command è stable e core-tests/term/app/subscription dispone di copertura parziale sotto l'interprete (factory e polling di AppStream), mentre l'esecuzione del ciclo degli eventi su TTY dal vivo e la parità nativa AOT sono tracciate separatamente."
---

# Comandi asincroni e sottoscrizioni {#async-commands-subscriptions}

La dualità `Command` / `Subscription` è il modo in cui un'app TUI mantiene puro `update`
pur svolgendo lavoro reale — rete, disco, timer, stream. Questa pagina è
una guida pratica; per i tipi stessi si veda [il pattern Elm](../concepts/elm-pattern.md).

## Avvio rapido {#quick-start}

Componi comandi paralleli (`batch`) e seriali (`sequence`) insieme a sottoscrizioni timer (`interval`, `once`, `sub_batch`):

```verum
mount core.time.Duration;
mount core.term.app.command.{Command, batch, none, quit, sequence};
mount core.term.app.subscription.{
    Subscription, none as sub_none, interval, once, batch as sub_batch,
};

type Msg is Loaded | Tick | Done;

fn emit_tick() -> Msg { Msg.Tick }
fn emit_done() -> Msg { Msg.Done }

fn main() {
    let par: Command<Msg> = batch([none(), quit()]);
    let seq: Command<Msg> = sequence([none(), none()]);
    let sub: Subscription<Msg> = sub_batch([
        sub_none(),
        interval(Duration.from_millis(500), emit_tick),
        once(Duration.from_secs(2), emit_done),
    ]);
    assert(!par.is_noop());
    assert(!seq.is_noop());
    assert(sub is Subscription.Batch(_));
    print("term async commands ok\n");
}
```

## In sintesi {#tl-dr}

| Vuoi… | Usa questo |
|---|---|
| Eseguire un thunk sincrono e trasformarne il valore di ritorno in un `Msg` | `perform(thunk)` |
| Avviare un task `AppFuture<Msg>` e consegnarne il risultato come `Msg` | `task(app_future)` |
| Più comandi in parallelo | `batch([c1, c2, c3])` |
| Più comandi in sequenza | `sequence([c1, c2, c3])` |
| Timer una tantum → Msg dopo `d` | `tick(d, \|\| Msg.Timeout)` |
| Tick periodico | `interval(d, \|\| Msg.Tick)` |
| Tick con timestamp | `every(d, \|t\| Msg.Clock(t))` |
| Ricevere da un `Heap<dyn AppStream<Msg>>` posseduto | `sub_from_stream(stream)` |
| Uscire | `quit()` |

Il ciclo dell'applicazione (`run` e `run_async` in `core.term.app`) esegue
comandi e sottoscrizioni in modo cooperativo in un'unica coda `AppPlan`
interrogata con `noop_context()` a ogni frame (fino a 64 passi per piano per
tick). Quando il modello emette `Command.Quit` o l'utente preme `Ctrl+C`, il
ciclo termina e smette di interrogare i piani attivi, invoca
`model.on_quit()`, ripristina il terminale e rilascia gli `AppPlan` rimanenti
al ritorno del ciclo.

## Esempio: recuperare dati {#example-fetch-data}

`task(fut)` accetta qualsiasi tipo che implementi `AppFuture<Msg>` (`fn poll_msg(@noescape &mut self, @noescape cx: &mut Context) -> Poll<Msg>`), non un semplice blocco `async { ... }` (non esiste un'implementazione blanket da `Future` a `AppFuture`):

```verum
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.term.app.command.{AppFuture, Command, none, task};

type FetchUsersTask is { done: Bool };

implement AppFuture<Msg> for FetchUsersTask {
    fn poll_msg(@noescape &mut self, @noescape _cx: &mut Context) -> Poll<Msg> {
        Poll.Ready(Msg.Loaded(fetch_users_sync()))
    }
}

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
        task(FetchUsersTask { done: false })
    }

    fn update(&mut self, msg: Msg) -> Command<Msg> {
        match msg {
            Load => {
                self.loading = true;
                self.error = None;
                task(FetchUsersTask { done: false })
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
mount core.term.app.subscription.AppStream;

fn timer_and_stream<Msg>(
    log_stream: Heap<dyn AppStream<Msg>>,
    on_tick: fn() -> Msg,
) -> Subscription<Msg> {
    sub_batch([
        interval(Duration.from_millis(60), on_tick),
        sub_from_stream(log_stream),
    ])
}
```

Entrambi vengono eseguiti passo dopo passo in modo cooperativo nella coda attiva `AppPlan` a ogni frame.

## Cancellazione e arresto {#cancellation}

Poiché `run` / `run_async` possiedono direttamente ogni `AppPlan` attivo sul ciclo della UI (senza avviare task in background separati né usare un canale MPSC), l'arresto è deterministico:

1. `Command.Quit`, `Ctrl+C`, EOF in ingresso o un errore di I/O del terminale interrompono il ciclo e smettono di interrogare gli `AppPlan` attivi.
2. Viene eseguito `model.on_quit()`.
3. `terminal.restore()` esce dalla modalità raw e ripristina lo schermo.
4. Gli `AppPlan` rimanenti — inclusi i nodi pendenti `AppFuture`, `Tick` e `Subscription` — vengono rilasciati al ritorno del ciclo.

Se hai bisogno di I/O in background non bloccante (come richieste di rete che non devono bloccare il tick della UI), esegui il tuo task con `core.async.spawn` comunicando tramite un canale limitato ed esegui il poll di `try_recv()` all'interno di un adattatore `AppFuture` o `AppStream`.

## Contropressione {#backpressure}

Ogni `AppPlan` attivo viene eseguito al massimo **64 volte per frame**, così che uno `AppStream` che produce rapidamente non possa mandare in starvation il rendering o l'input da tastiera. Tuttavia, mantieni limitate le tue implementazioni di `AppStream`:

1. **Applica throttling o coalescenza all'interno dell'adattatore `AppStream`** (oppure leggi da un canale limitato) in modo che `poll_msg_next` restituisca `Poll.Pending` una volta esaurito il budget del frame corrente.
   Per i dettagli sul ciclo di polling cooperativo, si veda [Contropressione](../concepts/event-loop.md#backpressure).
2. **Scarta i duplicati in `update`.** Se il `Msg` più recente sostituisce quelli precedenti, sovrascrivi direttamente lo stato pendente.

## Testare i comandi asincroni {#testing-async-commands}

Poiché `Command` è un *valore*, non un effetto, puoi ispezionarlo direttamente:

```verum
@test
fn loaded_starts_no_fetch() {
    let mut m = State { loading: true, users: [], error: None };
    let cmd = m.update(Msg.Loaded(Result.Ok([])));
    assert(!m.loading);
    assert(cmd.is_noop());
}

@test
fn load_starts_fetch_task() {
    let mut m = State { loading: false, users: [], error: None };
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}
        _ => panic("expected an async command"),
    }
}
```

Passa a un test di integrazione con un runtime reale quando vuoi esercitare
l'intero percorso.
