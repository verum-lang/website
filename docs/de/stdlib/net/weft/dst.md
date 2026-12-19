---
sidebar_position: 12
title: "Deterministisches Simulationstesting"
description: "Qualitätssicherung auf TigerBeetle-Niveau. Geseedeter Taktgeber, RNG, simuliertes Netzwerk mit Chaos-Injektion, bitgenaues Replay aus einem einzigen Seed. Findet Logikfehler, die Unit-Tests übersehen."
locale: "de"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "d36f386a5196275c"
slug: "/de/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Deterministisches Simulationstesting (DST) ist der unterschätzte Qualitätsmechanismus
hinter TigerBeetles 1000-Kern-VOPR mit 2 simulierten Jahrtausenden pro Tag,
FoundationDBs nahezu null an Kunden entkommenen Fehlern und dem
kommerziellen deterministischen Hypervisor von Antithesis.

Für ein konstruktionsbedingt verifizierbares Framework wie Weft fängt SMT
Implementierungsfehler ab und DST findet Logikfehler in der Spezifikation.

Quelle: `core/net/weft/dst.vr`.

## Warum DST? {#why-dst}

Unit-Tests beweisen, dass die Implementierung in den Fällen zur Spezifikation passt,
an die der Testautor gedacht hat. Sie übersehen:

- Race Conditions im Supervisor-Baum (OneForAll startet
  Kindprozesse bei gleichzeitigem Ausfall in der „falschen“ Reihenfolge neu).
- Task-Lecks, wenn die Abbruch-Schonfrist unter Chaos-Latenz
  abläuft.
- OOM im Backpressure-Pfad, wenn ein Upstream sehr langsam und
  die Ankunftsrate sehr hoch ist.
- Inkonsistenzen bei der Wiederverwendung von Verbindungspools unter gleichzeitigem Timeout
  und Schließen.

DST ersetzt drei Quellen von Nichtdeterminismus durch geseedete
Alternativen:

1. **Zeit** — `TestClock` gibt Simulationszeit zurück, keine Echtzeituhr.
2. **Zufälligkeit** — `SeededRng` speist jeden Zufallskonsumenten (LB-Jitter,
   Backoff, Subprotokollwahl, HPACK-Entscheidungen).
3. **Netzwerk** — `SimNetwork` ersetzt `TcpStream` durch eine simulierte
   Leitung mit Injektionsreglern für Latenz, Paketverlust, Umsortierung und Partitionierung.

Hinzu kommt ein `TaskSchedule`, das jede Poll-/Yield-Ereignisreihenfolge auf
eine geseedete Verschränkung festlegt — zwei identische Seeds reproduzieren exakt
dieselbe Ausführung Bit für Bit.

## `TestClock` — geseedete Zeit {#testclock-seeded-time}

```verum
public type TestClock is { /* opak */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Innerhalb eines DST-Tests gibt jeder Aufruf von `Instant.now()` Simulationszeit
zurück. `TestClock.advance` rückt die Simulation vor und löst alle
Timer aus, deren Frist innerhalb des Vorrückfensters liegt.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — deterministische Zufälligkeit {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opak */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Reproduzierbarkeitsgarantie: Derselbe Seed liefert über Läufe, Builds
und Plattformen hinweg denselben Bytestrom. Der Simulator verwendet eine einzige
RNG-Instanz und fädelt sie durch jeden Konsumenten, sodass die Reihenfolge
des Zufallsverbrauchs Teil des deterministischen Zeitplans ist.

## `NetworkEvent` — Chaos-Primitive {#networkevent-chaos-primitives}

```verum
// Ein Ereignis beschreibt, was mit EINER Operation geschieht, keine Regel mit
// angehängter Wahrscheinlichkeit — die Wahrscheinlichkeiten leben in SimNetworkConfig, und
// der Stream hat sie bereits ausgewürfelt.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // dieses Senden oder Empfangen verwerfen
    | Reorder                         // mit der nächsten ausstehenden Operation tauschen
    | LatencySpike(Duration)          // einmalige lange Verzögerung
    | PeerPartition { until_ms: Int } // vollständig vom Peer partitionieren
    | PeerReset;                      // RST vom Peer erzwingen
```

`PacketLoss` und `Reorder` tragen keine Nutzdaten: Sobald ein Ereignis existiert,
sind die Würfel für diese Operation bereits gefallen. `PeerPartition` isoliert den
Peer bis zu einer Frist, statt eine benannte Endpunktmenge aufzuspalten — der
Simulator modelliert eine Verbindung, daher gibt es keine Listen `side_a` / `side_b`.

Netzwerkereignisse werden in den Simulator gestreamt. Der Simulator
wendet sie der Reihe nach deterministisch auf verfügbare Bytes an.

```verum
// Promille-Ganzzahlen statt Float-Raten: ein deterministischer Simulator, der
// einen Seed entgegennimmt, darf keine Floats vergleichen, um über Paketverlust zu entscheiden.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // ruhig: 100 us, kein Verlust
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0,5 %
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1 %
            partition_permille: 1,        // 0,1 %
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* opak */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Scheduler {#schedulers}

`TaskSchedule` legt fest, welcher Task den nächsten `poll`-Slot erhält:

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

Ein Test kann den Scheduler (Round-Robin für Fairness, Random für
Chaos) zusammen mit dem Seed wählen, um die gesamte Verschränkung zu steuern.

## `WeftSimulator` — der Einstiegspunkt {#weftsimulator-the-entry-point}

```verum
// Kein `scheduler`-Feld — Determinismus entsteht durch den geseedeten Taktgeber und
// RNG, und es gibt kein TaskSchedule zu übergeben.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // ruhiges Netzwerk
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // Chaos-Netzwerk
}

public type WeftSimulator is { /* opak */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // die Benutzer-App in der Sim ausführen
    public fn advance(&self, by: Duration);              // Simulation weiterschalten
    public fn check<F>(&self, predicate: F);             // eine zu prüfende Eigenschaft erfassen
    public fn invariants_ok(&self) -> Bool;              // alle Prüfungen durchgehend erfüllt
    public fn assert_invariant<F>(&self, predicate: F);  // einmalige Zusicherung
}
```

## Muster für Property-Tests {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` hat genau drei Felder — clock, rng, network — und
    // ein einziger Seed steuert alle drei, was einen Lauf replay-fähig macht:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...oder `SimConfig.chaos_from_seed(seed)` für die Voreinstellung mit Verlust + Latenz +
    // Umsortierung + Partitionierung. Zum manuellen Abstimmen:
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
    // Es gibt kein `run` und kein `assert_invariant`. Der AUFRUFER treibt:
    // `advance(by: Duration)` rückt den geseedeten Taktgeber vor und erhöht den Tick-
    // Zähler, und `check` zeichnet eine Verletzung ohne Abbruch auf.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` nimmt eine NULLÄRE
    // Closure — ihr wird nicht der Simulator übergeben, sodass das Prädikat
    // über den jeweils benötigten Zustand abschließt.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` ZEICHNET NUR AUF; fragen Sie am Ende ab und melden Sie den Tick-Zähler,
    // damit ein fehlschlagender Seed schrittgenau wiederholt werden kann.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

Die Simulatorkonfiguration verwendet folgende Typen und Methoden:

* das Feld `network` nimmt eine **`SimNetworkConfig`** entgegen, kein `SimNetwork`.
  `SimNetwork` ist ein anderer Typ in einem anderen Subsystem
  (`core/net/quic/transport/abstraction.vr`, der QUIC-Datagramm-Simulator)
  und hat kein `with_events`. Der DST-Regler in Weft ist
  `SimNetworkConfig`, mit den Voreinstellungen `default()` / `chaos()` und
  Builder-Methoden je Dimension;
* `SimConfig` hat **kein `scheduler`-Feld**. Die Scheduling-Strategie ist ein
  eigenes Objekt — `RoundRobinSchedule.new()` oder
  `RandomSchedule.new(rng)` — und der erzeugte `TaskSchedule` wird dem
  Lauf übergeben, nicht der Konfiguration.

Jede Iteration:

1. Erzeugt einen frischen Seed.
2. Erzeugt eine Ereignisliste und einen Zeitplan aus dem Seed.
3. Startet die Server-App des Benutzers im Simulator.
4. Treibt die Simulation bis zum Abschluss (geleerte Warteschlangen, keine ausstehenden
   Timer, alle gespawnten Tasks abgeschlossen).
5. Wertet die Invariante aus. Ein Fehlschlag gibt den Seed zum Replay aus.

## Eigenschaftskatalog {#property-catalogue}

Das DST-Modul registriert die normativen Eigenschaften des Frameworks unter
symbolischen Namen vor, damit die CI-Farm Fehlerraten aggregieren kann:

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

Eine neue Invariante wird in den Katalog aufgenommen, indem sie hier hinzugefügt wird — das ist der
„Registrierungsschritt“.

## Replay aus einem Seed {#replay-from-seed}

Schlägt eine Eigenschaft fehl, gibt der Simulator aus:

- den Seed,
- den Ablauf-Trace des Zeitplans,
- den Strom der Netzwerkereignisse,
- den abschließenden Zustandsschnappschuss.

Ein zweiter Aufruf mit demselben Seed reproduziert den Fehlschlag
Bit für Bit. Der Simulator enthält einen Shrinking-Durchlauf, der die
Ereignisliste deterministisch minimiert und dabei die Eigenschaftsverletzung bewahrt.

## CI-Skalierungsziele {#ci-scale-targets}

Der vorgesehene Rhythmus:

| Pipeline | Iterationen | Echtzeit | Rhythmus |
|----------|-------------|----------|----------|
| Pro PR | 1.000 eindeutige Seeds je Eigenschaft | ~10 Minuten | Jeder PR |
| Nächtlich | 1.000.000 Seeds je Eigenschaft | ~6 Stunden auf einer 64-Kern-Farm | Nächtlich |
| Kontinuierlich | unbegrenzt, verteilt über eine 1000-Kern-Farm | 24/7 im Hintergrund | Dauerbetrieb |

Gegenbeispiele werden in einen Regressionskorpus eingecheckt, sodass zukünftige Builds
die fehleranfälligen Seeds zuerst erneut ausführen.

## Unterschiede zum Chaos Engineering {#differences-from-chaos-engineering}

| Aspekt | Echtes Chaos (z. B. Jepsen) | DST |
|--------|-----------------------------|-----|
| Geschwindigkeit | Echte Wanduhrzeit | 1000× schneller (keine E/A) |
| Determinismus | Nichtdeterministisch, schwer zu wiederholen | Bitgenaues Replay |
| Ressourcenkosten | Cluster aus Knoten | Einzelner Prozess |
| Geltungsbereich | Ebene verteilter Systeme | Korrektheit eines einzelnen Prozesses |
| Am besten geeignet für | Betriebsverhalten, reale Latenz | Logikinvarianten, Race Conditions |

Beides ist wertvoll. DST ist vorgelagert — es fängt ab, was Unit-Tests übersehen,
bevor ein Chaos-Lauf daran verschwendet wird.

## Status {#status}

- **Implementierung**: Simulator-Primitive vollständig (TestClock,
  SeededRng, SimNetworkConfig, TaskSchedule, WeftSimulator).
- **Konformität**: Test `dst_basic` besteht.
- **Phase**: 6 für Primitive abgeschlossen; die 1000-Kern-CI-Farm ist ein
  Phase-7-Deployment-Ziel.
- **Nächste Schritte**: automatische Kuratierung des eigenschaftsbezogenen Regressionskorpus;
  Shrinking-Durchlauf zur Minimierung von Gegenbeispielen.

## Verwandte Dokumentation {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Backpressure](./backpressure)
