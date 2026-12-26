---
sidebar_position: 16
title: Gestione degli errori
description: "Documentazione di Verum: Gestione degli errori."
locale: "it"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/it/docs/language/error-handling"
---

# Gestione degli errori {#error-handling}

Verum adotta una difesa a cinque livelli per la gestione degli errori:

1. **Prevenzione tramite i tipi** — i tipi di raffinamento rendono irrappresentabili intere classi di errori.
2. **Verifica statica** — la verifica SMT dimostra gli obblighi prima del runtime.
3. **Gestione esplicita** — `Result<T, E>` e `Maybe<T>` sono valori.
4. **Tolleranza ai guasti** — supervisione, riavvio e circuit breaker.
5. **Contenimento del panic** — `panic` come ultima risorsa, in forma isolata.

## `Result<T, E>` {#result}

Il tipo di errore canonico:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### Propagazione con `?` {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // in caso di Err, ritorna anticipatamente
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` estrae il valore da `Result.Ok` o `Maybe.Some`. Al di fuori di un blocco
`try` nello stesso callable, un fallimento provoca un ritorno anticipato dalla
funzione o chiusura più vicina che lo racchiude. Il suo tipo di ritorno seleziona
la conversione `FromResidual`. Un campo di un record, un argomento di funzione o
una variabile locale annotata può fornire un tipo atteso per un'espressione, ma
non modifica quel confine di ritorno.

Un vincolo su callback come `F: fn(Int) -> Result<Int, E>` fornisce il tipo di
errore `E` della chiusura a partire dalla chiamata selezionata. Una callback
annidata propaga `?` attraverso il proprio tipo di risultato.

Anche una funzione generica con nome può fornire l'operazione di recupero. Dato
`value: Result<T, ParseError>`, passare `recover<X>(ParseError) -> Result<X, FrameError>`
a `value.or_else(recover)` seleziona `X = T` e produce `Result<T, FrameError>`.
Ogni parametro di tipo della funzione con nome deve essere determinato dalla chiamata.

Quando l'operando e il tipo di ritorno usano tipi di errore diversi,
`Result<_, F>` si propaga in `Result<_, E>` tramite `E.from(error)` con il
vincolo `E: From<F>`. La propagazione di `Maybe.None` in un `Result` richiede
`E: Default` e restituisce `Result.Err(E.default())`. Al contrario, la
propagazione di un `Result.Err` in `Maybe` restituisce `Maybe.None` e scarta
l'errore. Usa `ok_or` o `ok_or_else` prima di `?` quando un valore assente
richiede un errore specifico.

Consulta [la tabella delle conversioni della libreria standard](/it/docs/stdlib/base#controlflow-and-try)
per i contratti di `Try` e `FromResidual`.

### Raccolta e partizionamento dei risultati {#collecting-and-partitioning-results}

`collect_results` restituisce i valori riusciti in ordine e si ferma non appena
incontra un errore. `partition_results` consuma l'intero input e mantiene
l'ordine originale all'interno di ciascuna delle due liste di output.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

Le sorgenti lazy personalizzate implementano `core.base.iterator.ConsumingIterator`.
Dichiara il relativo `Item` come `Result<T, E>`. Ogni chiamata a
`into_next(self) -> Maybe<(Self.Item, Self)>` consuma il cursore corrente.
Restituisce `Maybe.Some((item, next_cursor))` per un elemento e `Maybe.None`
alla fine. Questo consente a un raccoglitore di trattenere ogni elemento mentre
fa avanzare o rilascia il resto del cursore. Un riferimento restituito deve avere
un referente che sopravviva al cursore consumato. Il metodo opzionale
`remaining_lower_bound` fornisce un suggerimento di capacità e vale zero per impostazione predefinita.

## `throws` {#throws}

Alcune funzioni dichiarano un confine di errore tipizzato:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // può lanciare ParseError
    resolve(text_addr)?                    // può lanciare DnsError
}
```

- `throws(E)` dichiara i tipi di errore lanciabili previsti. Un `throw` al di
  fuori di `try/recover` con una dichiarazione `throws` mancante o incompatibile
  produce attualmente un avviso. Questa annotazione non stabilisce che ogni
  fallimento venga gestito.
- `throw ErrorValue` costruisce e propaga l'errore.
- Tipi di errore multipli si scrivono `throws(A | B | C)` — il compilatore
  sintetizza il tipo somma.

## `try` / `recover` / `finally` {#try-recover-finally}

Gestione strutturata degli errori:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — blocco che può lanciare un'eccezione.
- `recover` — pattern matching sull'errore.
- `finally` — viene eseguito sempre (successo, fallimento o ritorno anticipato).

Una variante in stile chiusura:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

Ogni gestore di recupero possiede i propri binding di pattern. Essi sono
disponibili nella guardia e nel corpo di quel gestore e non sono disponibili nei
gestori fratelli né dopo `recover`. Una guardia deve avere tipo `Bool`, sia che il
tipo dell'espressione circostante venga inferito sia che venga annotato. Un
gestore può oscurare un binding esterno senza sostituirlo dopo l'uscita dal gestore.

Quando un'eccezione esce da un ambito, la pulizia ritira i proprietari attivi
prima che il gestore circostante riceva l'eccezione. Se un distruttore sincrono
`Drop.drop` solleva un `throw` esplicito durante la normale uscita dall'ambito —
che si tratti di un valore scalare o di un record un tempo posseduto, inclusi i
drop di `Heap<T>` e i drop di elementi fratelli nelle tuple — il valore lanciato
viene preservato attraverso `try ... recover` sia sulle immagini sorgente sia sul
formato wire VBC (bytecode Verum), distinto dai pacchetti di runtime `PanicInfo`
sollevati da `panic(...)`. Le variabili locali possedute con nome trasferite in
`throw` e i binding posseduti catturati da `recover` vengono ciascuno rilasciati
pulitamente una sola volta. Se un metodo `Drop` solleva un'eccezione mentre un'altra
eccezione precedente è già in fase di unwinding, il runtime segnala il fallimento
secondario sullo standard error, prosegue la pulizia e consegna l'eccezione
originale a `recover`.


### Callable annidati e recupero {#nested-callables-and-recovery}

All'interno di un blocco `try`, `?` indirizza un fallimento al gestore di
recupero in quel callable. Una funzione o chiusura annidata ha il proprio ambito
di recupero: dichiarare una chiusura all'interno di un `try` esterno non fa sì che
il `recover` esterno gestisca il `?` della chiusura stessa. Senza un `try` locale,
una chiusura che restituisce `Result` restituisce il proprio errore al chiamante,
anche quando viene invocata dopo il completamento del `try` circostante.

Un `try` all'interno della chiusura gestisce i fallimenti localmente. Il callable
circostante mantiene il proprio gestore per le espressioni successive. Se il
chiamante applica `?` al `Result` restituito dalla chiusura all'interno del
proprio `try`, quella propagazione separata utilizza il gestore di recupero del
chiamante.

## Prevenire gli errori con i raffinamenti {#preventing-errors-with-refinements}

I tipi di raffinamento rendono irraggiungibili intere categorie di errori:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Non esiste alcun caso `Err(DivByZero)` perché `b` non può essere zero — chiamare
`divide` con un `b` che potrebbe esserlo è un errore di tipo.

## Supervisione {#supervision}

Per i sistemi concorrenti a lunga esecuzione, `SupervisorHandle` (che implementa
il protocollo `Supervisor` in `core.runtime.supervisor`) supervisiona e riavvia
i task figli falliti secondo una `SupervisionStrategy`:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` accetta una factory di future (`fn() -> F`) così il supervisore può
costruire un nuovo future a ogni riavvio, abbinata a un `ChildSpec` configurato
con una `SupervisorRestartStrategy` (`Permanent`, `Transient` o `Temporary`).
Chiama `sup.shutdown().await` per arrestare in modo pulito il supervisore e
tutti i figli supervisionati.

Strategie di supervisione (`SupervisionStrategy`):
- `OneForOne` — riavvia solo il figlio fallito, lasciando in esecuzione i fratelli.
- `OneForAll` — riavvia il figlio fallito e tutti i suoi fratelli.
- `RestForOne` — riavvia il figlio fallito e tutti i figli avviati dopo di esso.

## Circuit breaker {#circuit-breakers}

Per dipendenze a valle instabili:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// Il breaker non avvolge direttamente le chiusure — verifica la disponibilità prima della chiamata.
// Risponde se una chiamata è consentita e viene informato dell'esito della chiamata.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` equivale alla configurazione con i valori sopra.
Dopo `failure_threshold` fallimenti consecutivi il breaker si apre;
`is_call_allowed` risponde `false` finché non è trascorso `reset_timeout_ms`,
quindi ammette `half_open_max_calls` sonde prima di richiudersi.

Tenere separati la decisione e il resoconto è intenzionale: il breaker non
possiede mai il future, quindi funziona allo stesso modo per una chiamata asincrona,
una chiamata bloccante o un batch contato manualmente.

## Retry {#retries}

Passa la policy per riferimento mutabile e fornisci una funzione che crei un
future per ogni tentativo. Il future restituisce il valore o l'errore di quel
tentativo.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` e `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)` va in panic se `cond` è falso (oppure viene rimosso nelle
  build di rilascio con `@cfg(release)` + dimostrazione `@verify(static)`).
- `panic(msg)` esegue l'unwinding del task corrente. In un contesto supervisionato,
  il supervisore decide come reagire. Al di fuori di un supervisore, `panic`
  interrompe il processo.

`unreachable()` e `todo()` sono panic con semantica convenzionale.

## Non usare panic per il flusso di controllo {#don-t-use-panic-for-control-flow}

I panic servono per «questo non dovrebbe mai accadere». Usa `Result` / `Maybe`
per «questo potrebbe non riuscire».

## Errori e `Drop` {#errors-and-drop}

Nella progettazione delle API, tratta `Drop.drop` come una pulizia infallibile.
Sebbene un `throw` esplicito sollevato durante un normale drop sincrono si
propaga fino a un gestore `recover` circostante (e un fallimento secondario del
distruttore durante l'unwinding venga segnalato sullo standard error mantenendo
primaria l'eccezione originale), le operazioni di pulizia che possono
legittimamente fallire dovrebbero esporre un metodo fallibile `close()` che
restituisce `Result`, in modo che i chiamanti gestiscano gli errori in modo esplicito.

## Esempio completo — combinazione dei cinque livelli {#worked-example-composing-the-five-layers}

Un client resiliente per un servizio remoto instabile coinvolge ogni livello
nell'ordine corretto:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry è una funzione LIBERA che accetta una configurazione, non un metodo
        // su un oggetto `retry`: `execute_with_retry_config(f, config)` in
        // `core.async.spawn_with`. Ritorna dopo `max_retries`, quindi
        // L'ESAURIMENTO È `Err` — non esiste alcun predicato `retry.exhausted()`
        // da interrogare, e i tentativi avvengono all'interno.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

Livello per livello:

1. **Prevenire** — `events: NonEmpty<Event>` elimina il caso limite di un batch
   vuoto al confine della chiamata.
2. **Verificare** — il budget di tentativi è contenuto in `RetryConfig`, così il
   compilatore sa che il ramo è raggiungibile solo dopo aver esaurito il budget
   di retry.
3. **Gestire** — `Result` viene propagato lungo tutta la catena, senza scorciatoie
   `?` che nasconderebbero il segnale di circuito aperto.
4. **Tollerare** — `CircuitBreaker` e `RetryConfig` si compongono; un supervisore
   al di sopra di questa funzione la riavvierebbe in caso di panic.
5. **Contenere** — nessun `panic` da nessuna parte; il chiamante riceve sempre un
   `Error` tipizzato.

Consulta **[Ricettario → resilienza](/it/docs/cookbook/resilience)** per il
collegamento dell'albero di supervisione attorno a questa funzione.

## Vedi anche {#see-also}

- **[Funzioni](/it/docs/language/functions)** — `throws`, `ensures`,
  `requires`.
- **[Libreria standard → base](/it/docs/stdlib/base)** — `Result`, `Maybe`, tipi
  di errore.
- **[Verifica → contratti](/it/docs/verification/contracts)** — come i
  contratti trasformano gli errori in obblighi a tempo di compilazione.
- **[Ricettario → resilienza](/it/docs/cookbook/resilience)** — retry +
  circuit breaker + supervisione in una pipeline completa.
- **[Asincronia e concorrenza](/it/docs/language/async-concurrency)** —
  interazione tra concorrenza strutturata, cancellazione e flusso degli errori.
