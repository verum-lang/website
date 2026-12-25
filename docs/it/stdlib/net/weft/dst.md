---
sidebar_position: 12
title: Testing a simulazione deterministica
description: Ingegneria della qualità di livello TigerBeetle. Clock con seed, RNG, rete simulata con iniezione di caos, replay bit-esatto da un singolo seed. Rileva bug logici che gli unit test non riescono a individuare.
locale: "it"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "ddb3bb8d62d7b2eb"
slug: "/it/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Il Deterministic Simulation Testing (DST, testing a simulazione deterministica) è il meccanismo di qualità spesso sottovalutato
alla base del VOPR a 1000 core di TigerBeetle che esegue 2 millenni simulati
al giorno, del tasso quasi nullo di bug sfuggiti ai clienti in FoundationDB
e dell'hypervisor deterministico commerciale di Antithesis.

Per un framework verificabile per costruzione come Weft, l'SMT rileva i
bug di implementazione e il DST rileva i bug logici nella specifica.

Sorgente: `core/net/weft/dst.vr`.

## Perché il DST? {#why-dst}

Gli unit test dimostrano che l'implementazione corrisponde alla specifica nei casi
che l'autore del test ha pensato di scrivere. Non rilevano:

- Race condition nell'albero di supervisione (`OneForAll` che riavvia
  i figli nell'ordine "sbagliato" in caso di guasto simultaneo).
- Leak di task quando il periodo di grazia della cancellazione scade sotto latenza
  caotica.
- OOM nel percorso di contropressione quando un upstream è molto lento e la
  frequenza di arrivo è molto elevata.
- Incoerenza nel riutilizzo del pool di connessioni in caso di timeout
  e chiusura simultanei.

Il DST sostituisce tre fonti di non determinismo con alternative
basate su seed:

1. **Tempo** — `TestClock` restituisce il tempo della simulazione, non l'orologio di sistema.
2. **Casualità** — `SeededRng` alimenta ogni consumatore di casualità (jitter del
   load balancer, backoff, scelta del sotto-protocollo, decisioni HPACK).
3. **Rete** — `SimNetwork` sostituisce `TcpStream` con una pipe
   simulata dotata di controlli di iniezione per latenza, perdita, riordino e partizione.

Inoltre, un `TaskSchedule` forza ogni ordine degli eventi poll / yield a
seguire un interleaving guidato dal seed — due seed identici riproducono
esattamente la stessa esecuzione bit per bit.

## `TestClock` — tempo con seed {#testclock-seeded-time}

```verum
public type TestClock is { /* opaco */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

All'interno di un test DST, ogni chiamata `Instant.now()` restituisce il tempo della
simulazione. `TestClock.advance` fa avanzare la simulazione, attivando tutti i
timer la cui scadenza ricade nella finestra di avanzamento.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — casualità deterministica {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaco */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Garanzia di riproducibilità: lo stesso seed produce lo stesso flusso di byte
tra esecuzioni, build e piattaforme diverse. Il simulatore usa una singola
istanza RNG e la propaga a ogni consumatore, quindi l'ordine di
consumo della casualità fa parte della pianificazione deterministica.

## `NetworkEvent` — primitive di caos {#networkevent-chaos-primitives}

```verum
// Un evento rappresenta ciò che accade a UNA operazione, non una regola con
// una probabilità associata — le probabilità risiedono in SimNetworkConfig e
// il flusso le ha già estratte.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // scarta questo invio o questa ricezione
    | Reorder                         // scambia con la prossima operazione pendente
    | LatencySpike(Duration)          // ritardo lungo isolato
    | PeerPartition { until_ms: Int } // isola completamente dal peer
    | PeerReset;                      // forza RST dal peer
```

`PacketLoss` e `Reorder` non trasportano alcun dato: nel momento in cui esiste un evento,
il dado è già stato tratto per questa operazione. `PeerPartition` isola il
peer fino a una scadenza anziché dividere un insieme di endpoint con nome — il
simulatore modella una singola connessione, quindi non ci sono elenchi `side_a` / `side_b`.

Gli eventi di rete vengono trasmessi in streaming nel simulatore. Il simulatore
li applica ai byte disponibili in ordine, in modo deterministico.

```verum
// Interi per mille, non tassi Float: un simulatore deterministico che
// accetta un seed non deve confrontare float per decidere se scartare.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // silenzioso: 100 us, nessuna perdita
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0.5%
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0.1%
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* opaco */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Scheduler {#schedulers}

`TaskSchedule` definisce quale task ottiene il prossimo slot `poll`:

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

Un test può scegliere lo scheduler (round-robin per l'equità, casuale per il
caos) più il seed per guidare l'intero interleaving.

## `WeftSimulator` — il punto di ingresso {#weftsimulator-the-entry-point}

```verum
// Nessun campo `scheduler` — il determinismo deriva dal clock con seed e
// dall'rng, e non c'è alcun TaskSchedule da passare.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // rete tranquilla
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // rete caotica
}

public type WeftSimulator is { /* opaco */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // esegue l'app utente nella sim
    public fn advance(&self, by: Duration);              // fa avanzare la simulazione
    public fn check<F>(&self, predicate: F);             // registra una proprietà da verificare
    public fn invariants_ok(&self) -> Bool;              // tutti i controlli sono rimasti veri
    public fn assert_invariant<F>(&self, predicate: F);  // asserzione singola
}
```

## Schema di test delle proprietà {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` ha esattamente tre campi — clock, rng, network — e
    // un unico seed li guida tutti e tre, rendendo l'esecuzione riproducibile:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...oppure `SimConfig.chaos_from_seed(seed)` per il preset perdita + latenza +
    // riordino + partizione. Per regolarlo manualmente:
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // Non esistono `run` né `assert_invariant`. È il CHIAMANTE a guidare:
    // `advance(by: Duration)` sposta il clock con seed e incrementa il contatore
    // dei tick, mentre `check` registra una violazione senza interrompere.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` accetta una closure
    // NULLARIA — non riceve il simulatore, quindi il predicato cattura
    // qualsiasi stato di cui ha bisogno.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` si limita a REGISTRARE; si interroga alla fine e si segnala il numero di tick
    // affinché un seed fallito sia riproducibile fino al singolo passo.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

La configurazione del simulatore usa questi tipi e metodi:

* il campo di rete accetta un **`SimNetworkConfig`**, non un `SimNetwork`.
  `SimNetwork` è un tipo diverso in un sottosistema diverso
  (`core/net/quic/transport/abstraction.vr`, il simulatore di datagrammi
  QUIC) e non ha `with_events`. Il controllo DST di Weft è
  `SimNetworkConfig`, con i preset `default()` / `chaos()` e
  builder per singola dimensione;
* `SimConfig` non ha **alcun campo `scheduler`**. La politica di scheduling è un
  oggetto separato — `RoundRobinSchedule.new()` oppure
  `RandomSchedule.new(rng)` — e il `TaskSchedule` generato viene passato
  all'esecuzione, non alla configurazione.

Ogni iterazione:

1. Genera un nuovo seed.
2. Genera una lista di eventi e una pianificazione dal seed.
3. Avvia l'app server dell'utente all'interno del simulatore.
4. Guida la simulazione fino al completamento (code svuotate, nessun timer
   in sospeso, tutti i task avviati completati).
5. Valuta l'invariante. Un fallimento stampa il seed per il replay.

## Catalogo delle proprietà {#property-catalogue}

Il modulo DST pre-registra le proprietà normative del framework
per nome simbolico affinché la farm CI possa aggregare i tassi di fallimento:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

Una nuova invariante entra nel catalogo venendo aggiunta qui — questo è il
passaggio di "registrazione".

## Replay da seed {#replay-from-seed}

Quando una proprietà fallisce, il simulatore produce:

- il seed,
- la traccia della pianificazione,
- il flusso di eventi di rete,
- l'istantanea dello stato finale.

Una seconda invocazione con lo stesso seed riproduce il fallimento
bit per bit. Il simulatore include un passaggio di shrinking che
riduce al minimo in modo deterministico la lista degli eventi preservando la
violazione della proprietà.

## Obiettivi di scala CI {#ci-scale-targets}

La cadenza prevista:

| Pipeline | Iterazioni | Tempo reale | Cadenza |
|---|---|---|---|
| Per PR | 1 000 seed univoci per proprietà | ~10 minuti | Ogni PR |
| Notturna | 1 000 000 di seed per proprietà | ~6 ore su una farm a 64 core | Notturna |
| Continua | illimitato, distribuito su una farm a 1000 core | 24/7 in background | Sempre attiva |

I controesempi vengono salvati in un corpus di regressione affinché le build future
rieseguano per primi i seed soggetti a fallimento.

## Differenze rispetto al chaos engineering {#differences-from-chaos-engineering}

| Aspetto | Caos reale (es. Jepsen) | DST |
|---|---|---|
| Velocità | Orologio reale | 1000x più veloce (nessun I/O) |
| Determinismo | Non deterministico, difficile da riprodurre | Replay bit-esatto |
| Costo delle risorse | Cluster di nodi | Singolo processo |
| Ambito | Livello di sistema distribuito | Correttezza a singolo processo |
| Ideale per | Comportamento operativo, latenza nel mondo reale | Invarianti logiche, race condition |

Entrambi sono preziosi. Il DST sta a monte — intercetta ciò che sfugge agli unit test
prima di sprecare su di esso qualsiasi esecuzione di caos reale.

## Stato {#status}

- **Implementazione**: le primitive del simulatore (`TestClock`, `SeededRng`,
  `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`) sono implementate;
  l'esecuzione CI distribuita multi-nodo, la curatela automatica del corpus per proprietà
  e lo shrinking dei controesempi non sono ancora implementati.
- **Conformità**: test `dst_basic` superato.

## Documentazione correlata {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Contropressione](./backpressure)
