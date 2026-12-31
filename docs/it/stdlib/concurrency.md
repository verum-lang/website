---
sidebar_position: 5
title: concurrency
description: "Processi del π-calcolo e tipi di sessione — fondamenti formali della concorrenza."
status: partial
status_detail: "I test di conformità dell'interprete superano core-tests/concurrency/{process,session}, coprendo i termini del pi-calcolo, i nomi liberi, la sostituzione che evita la cattura, l'alfa-equivalenza, Clone/Eq, la dualità di Protocol di sessione, la compatibilità e l'uguaglianza strutturale. La parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/it/docs/stdlib/concurrency"
---

# `core.concurrency` — Algebra dei processi e tipi di sessione {#core-concurrency-process-algebra-session-types}

Modelli formali per la computazione concorrente: il **π-calcolo** (per la
semantica dei processi) e i **tipi di sessione** (per le descrizioni
strutturate dei protocolli). Entrambi i moduli rappresentano il riflesso lato
utente dei nuclei `verum_types::pi_calculus` e `verum_types::session_types`
del compilatore, offrendo tipi di dati algebrici per modellare e ragionare sui
protocolli concorrenti direttamente in Verum.

| File | Contenuto |
|---|---|
| `process.vr` | `Process` (π-calcolo), costruttori intelligenti, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (tipi di sessione), costruttori intelligenti, `dual`, `compatible`, `protocols_equal` |

Per la concorrenza a runtime (thread, task, canali), consulta
[`async`](/it/docs/stdlib/async) e [`sync`](/it/docs/stdlib/sync).

## Scelta di un modulo di concorrenza {#choosing-a-concurrency-module}

| Obiettivo | Modulo | Cosa offre |
|---|---|---|
| Avviare task asincroni, cancellazione strutturata, canali, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, canali limitati/illimitati, `select` |
| Lock per thread del sistema operativo, atomici, barriere, primitive wait-free | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Modellare e confrontare processi concorrenti del π-calcolo | `core.concurrency.process` | AST `Process`, `free_names`, `substitute` che evita la cattura, `alpha_eq` |
| Specificare e verificare protocolli di comunicazione tra due parti | `core.concurrency.session` | AST `Protocol` di sessione, `dual`, `compatible`, `protocols_equal` strutturale |

## Avvio rapido {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. L'α-equivalenza nel π-calcolo ignora i nomi dei canali legati
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. La dualità dei tipi di sessione verifica protocolli client/server complementari
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## π-calcolo — `process.vr` {#π-calculus-process-vr}

### Algebra dei termini `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — processo inerte
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — parallelo
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — restrizione di nome
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — invio su x, valore y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — ricezione su x, lega z
    | Replicate { inner: Heap<Process> };                                // !P      — replicazione infinita
```

`Process` implementa `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`. Nota che
`PartialEq` / `Eq` verificano l'uguaglianza **strutturale (sintattica)**:
`(νx) P` e `(νy) P[x:=y]` risultano diversi sotto `==`. Usa `alpha_eq` per
l'α-equivalenza.

### Costruttori intelligenti {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Nomi liberi, sostituzione e α-equivalenza {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // evita la cattura
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // α-equivalenza a livelli di de Bruijn
```

- `free_names` raccoglie ogni nome di canale, messaggio o oggetto che occorre
  al di fuori dell'ambito di un legame `Restrict` o `Recv` che lo racchiude.
- `substitute` sostituisce le occorrenze libere di `from` con `to`,
  α-rinominando qualsiasi legame (`Restrict` o `Recv`) che altrimenti
  catturerebbe `to`.
- `alpha_eq` confronta due processi a meno di una ridenominazione coerente dei
  nomi legati, attraversando entrambi gli alberi in parallelo con livelli di
  de Bruijn.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // Eq strutturale confronta letteralmente i nomi dei legami
```

### Regola COMM {#comm-rule}

La riduzione caratteristica del π-calcolo:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Si traduce direttamente: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
si riduce a `proc_par(p, substitute(q, "z", "y"))` per nomi di canale
corrispondenti.

---

## Tipi di sessione — `session.vr` {#session-types-session-vr}

Descrivono protocolli di comunicazione a livello di tipo. Un tipo di sessione è
un contratto che un endpoint di canale promette di rispettare.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — invia T, poi Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — ricevi T, poi Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — offri una scelta
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — compi una scelta
    | End;                                                    // fine del protocollo
```

`Protocol` implementa `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`.

### Costruttori intelligenti {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Dualità e compatibilità {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // compatibile sse protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Esempio — protocollo di login e successiva interrogazione {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Vista del client
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // ramo di successo
                 recv("ErrorCode", end())));       // ramo di errore

// La vista del server è dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Il modulo `verum_types::session_types` del compilatore utilizza questa algebra
dei tipi di sessione per analizzare i protocolli dei canali — individuando
staticamente deadlock, handshake dimenticati e discrepanze di protocollo.

---

## Perché i modelli formali risiedono qui {#why-formal-models-live-here}

Il π-calcolo e i tipi di sessione sono **fondamenti semantici**, non primitive
di runtime. Sono esposti come tipi di dati Verum così da poter:

- **Modellare** simbolicamente sistemi concorrenti prima di implementarli.
- **Verificare** che un'implementazione concreta raffini la propria specifica.
- **Tradurre** tra sistemi che usano calcoli della concorrenza diversi
  (CSP ↔ π-calcolo ↔ attori).
- **Dimostrare proprietà** (assenza di deadlock, nessun uso del canale dopo la
  chiusura, progresso) utilizzando l'algebra dei termini e le tecniche standard
  di bisimulazione.

## Pattern comuni {#common-patterns}

### Un protocollo client-server con svolgimento finito {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Prefisso finito svolto di un server echo: riceve Int, restituisce Int, ripete.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Diramazione: "o riesce o fallisce" {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` rispetto a `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — "offri una scelta all'altra parte; gestisco
  qualunque ramo scelga" (scelta esterna).
- **`select(a, b)`** (`S₁ & S₂`) — "scelgo il ramo; l'altra parte gestisce
  qualunque ramo io scelga" (scelta interna).

`dual` scambia `offer` ↔ `select` e `send` ↔ `recv` per rispecchiare
l'inversione direzionale, e `dual(dual(p)) == p`.

### Controllo della linearità {#linearity-checking}

I tipi di sessione codificano la **linearità** — ogni handle di canale viene
usato esattamente una volta per passo prima di avanzare al protocollo di
continuazione:

- Nessun canale viene usato dopo `End`.
- Nessun canale resta inutilizzato mentre rimangono passi.
- Nessun doppio invio o doppia ricezione su un singolo handle di passo.

## Interazione con il runtime {#interaction-with-the-runtime}

A runtime, il codice tipizzato a sessione compila in normali operazioni su
canale — `send`, `recv` e pattern matching sui tag `Select`/`Offer`. Il tipo
di sessione viene **cancellato** (erased); ciò che resta è un protocollo di
canale tipizzato senza alcun overhead oltre a una normale coppia
(`Sender<T>`, `Receiver<T>`).

Consulta [`stdlib/async`](/it/docs/stdlib/async) per il livello di runtime e
[cookbook/channels](/it/docs/cookbook/channels) per l'uso quotidiano.

## Forme estese {#extended-forms}

### Congruenze del π-calcolo {#π-calculus-congruences}

La regola COMM è la riduzione strutturale fondamentale; le congruenze
strutturali standard la estendono:

```
P | 0 ≡ P                                (identità)
P | Q ≡ Q | P                            (commutatività)
(P | Q) | R ≡ P | (Q | R)                (associatività)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (estrusione dello scope)
(νx)(νy)P ≡ (νy)(νx)P                    (la restrizione commuta)
!P ≡ P | !P                              (la replicazione si svolge)
```

Queste congruenze sono definizionali. `core.concurrency.process` fornisce
l'algebra dei termini, `free_names`, `substitute` che evita la cattura e
`alpha_eq`; costruisci riduttori o verifiche di congruenza sopra tali primitive
mediante pattern matching su `Process`.

### Tipi di sessione binari rispetto a multi-parte {#binary-vs-multi-party-session-types}

`core.concurrency.session` modella tipi di sessione **binari** (a due parti),
in cui la dualità a parte singola (`dual`) determina la compatibilità. I
protocolli multi-parte (a N parti) vengono gestiti proiettando una specifica di
protocollo globale in tipi di sessione locali per singolo ruolo.

## Stato {#status}

| File | Stato | Suite di conformità |
|---|---|---|
| `mod.vr` | **partial** | — (riesportazioni di sintesi) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Riferimenti incrociati {#cross-references}

- **[async](/it/docs/stdlib/async)** — l'implementazione a runtime dei canali
  (`Sender`/`Receiver`).
- **[sync](/it/docs/stdlib/sync)** — primitive di sincronizzazione di livello
  inferiore.
- **[logic](/it/docs/stdlib/logic)** — logica lineare, la metateoria su cui si
  fondano i tipi di sessione (i tipi di sessione corrispondono a proposizioni
  della logica lineare secondo la corrispondenza di Curry–Howard).
- **[control](/it/docs/stdlib/control)** — continuazioni delimitate; possono
  essere usate per codificare protocolli di sessione.
- **[cookbook/channels](/it/docs/cookbook/channels)** — uso quotidiano dei
  canali.
- **[language/async-concurrency](/it/docs/language/async-concurrency)** —
  superficie a runtime.
