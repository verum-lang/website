---
sidebar_position: 10
title: "Drei orthogonale Achsen — Capability, Eigenschaft, Kontext"
description: "Warum Verum drei unabhängige Dimensionen statischer Verfolgung führt, was jede davon verfolgt und warum deren Zusammenführung ein Kategorienfehler ist."
slug: "/de/docs/architecture-types/orthogonality"
locale: "de"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# Drei orthogonale Achsen — Capability, Eigenschaft, Kontext {#three-orthogonal-axes-capability-property-context}

Eine verbreitete Fehlinterpretation von Verum lautet: *„Capabilities,
Berechnungseigenschaften und das Kontextsystem beschreiben doch alle, was
eine Funktion tut — sind das nicht einfach drei verschiedene Syntaxen für
dieselbe Sache?“* Das sind sie nicht. Die drei sind **orthogonal**: Jede
verfolgt einen anderen Aspekt, läuft in einer anderen Phase, verursacht
unterschiedliche Kosten und schlägt aus einem anderen Grund fehl. Sie zu
vermischen ist ein Kategorienfehler, der Codebasen auf subtile Weise
unterspezifiziert lässt.

Diese Seite erklärt anhand von Beispielen, warum Verum die drei Konzepte
getrennt hält, wie sie zusammenwirken und welche Art von Fehlern jede
einzelne Achse abfängt, die den anderen entgehen würde.

## 1. Die drei Achsen — im Überblick {#1-the-three-axes-at-a-glance}

| Achse | Wo sie lebt | Was sie verfolgt | Phase | Kosten | Fehlerbild |
|-------|-------------|------------------|-------|--------|------------|
| **Capability** | `@arch_module(exposes: [...], requires: [...])` | Was das Cog *tun darf* | Kompilierzeit (Architektur) | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — der Rumpf übt eine Capability jenseits seiner expliziten `requires`-Beschränkung aus |
| **Eigenschaft (Property)** | `PropertySet` auf Funktionstypen (`pure fn`-Prüfungen) | Was der *Rumpf* der Funktion tatsächlich tut | Kompilierzeit (Funktionstyp) | 0 ns | `E503` — eine `pure fn` ruft eine `IO`-, `Async`-, `Mutates`-, `FFI`- oder `Spawns`-Operation auf |
| **Kontext (Context)** | `using [Database, Logger]`-Klausel an `fn` | Welche Provider die Laufzeit *jetzt* injizieren muss | Kompilierzeit (DI-Signatur); Laufzeit (Lookup) | ~5–30 ns | `E600` / `E613` — fehlendes `provide` am Aufrufort oder nicht in `using [...]` deklarierter Kontext |

Drei Achsen, drei Phasen, drei Fehleroberflächen — gewählt, weil sie
drei verschiedenen *Engineering-Fragen* entsprechen, die ein Reviewer einer
Funktion stellt:

- *„Ist das in diesem Teil des Systems erlaubt?“* — Capability.
- *„Was berechnet diese Funktion tatsächlich?“* — Eigenschaft.
- *„Was benötigt diese Funktion im Moment des Aufrufs?“* — Kontext.

Ein einzelner Mechanismus kann nicht alle drei Fragen beantworten, ohne bei
mindestens zweien davon an Präzision zu verlieren.

## 2. Die Orthogonalität im Beispiel {#2-the-orthogonality-demonstrated}

Betrachten wir vier Funktionen, die jeweils unterschiedliche Kombinationen
der drei Achsen tragen:

### 2.1 Reine Arithmetik — keine der drei Achsen {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capability:** keine — reine Berechnung.
- **Eigenschaft:** `{Pure}` — keine I/O, kein Async, keine Mutation und
  keine externen Lese-/Schreibzugriffe.
- **Kontext:** keiner — keine Provider benötigt.

Die einfachstmögliche Funktion. Alle drei Achsen stehen auf Null. Der
Typprüfer bestätigt jede Achse getrennt; keine wird aus den anderen
abgeleitet.

### 2.2 Logging — Eigenschaft + Kontext, Capability auf Cog-Ebene {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** Das *Cog* deklariert `Capability.Read(ResourceTag.Logger)`
  (oder die kanonische benutzerdefinierte Capability, die innerhalb von
  `@arch_module(...)` als `Capability.Custom("logger")` geschrieben wird und
  der Verum-Variante `Capability.CustomCapability("logger")` in
  `core.architecture.types.Capability` entspricht) in seinem `requires`-Feld,
  wenn es seine architektonische Capability-Oberfläche fixiert. Die Funktion
  selbst führt keine neue architektonische Deklaration ein.
- **Eigenschaft:** `{IO}` — der Rumpf führt I/O über `Logger` aus.
- **Kontext:** `using [Logger]` — die Laufzeit muss einen `Logger`-Provider
  injizieren.

Eine Funktion, die einen Kontext *verwendet*, trägt eine
Laufzeit-DI-Anforderung, während das Cog architektonische Capabilities
getrennt davon fixiert. Eine Funktion, die eine Berechnungseigenschaft
besitzt, erfordert nicht zwingend einen Kontext (z. B. `{IO}` durch direkte
Dateioperationen ganz ohne Kontext-Provider).

### 2.3 Direkter Dateischreibzugriff — Capability + Eigenschaft, kein Kontext {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** Der architektonische Pin des Cogs berücksichtigt
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Eigenschaft:** `{IO, Fallible}` — der Rumpf führt Datei-I/O aus,
  die fehlschlagen kann.
- **Kontext:** keiner — `write_bytes` ist eine freie Funktion in
  `core.io.file`, kein Provider, der aus `using [...]` bezogen wird.

Capabilities und Eigenschaften bewegen sich hier gemeinsam, Kontexte
hingegen nicht. Die Funktion erreicht die Datei über eine zustandslose
Bibliotheksschicht; die Liste der Laufzeitkontexte ist leer.

### 2.4 Das vollständige Tripel — ausgehendes gRPC + DI + Eigenschaft {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capability:** Das Cog fixiert
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` (für
  ausgehendes gRPC), `Capability.Read(ResourceTag.Logger)` und
  `Capability.Custom("tracing")` in `@arch_module(...)` (dargestellt als
  `Capability.CustomCapability("tracing")` auf dem Verum-Enum `Capability`
  und registriert in `core.architecture.capability_ontology`).
- **Eigenschaft:** `{Async, Fallible, IO}`.
- **Kontext:** `using [FraudClient, Logger, Tracer]`.

Alle drei Achsen sind nicht-trivial. Jede einzelne fängt eine andere
Fehlerklasse ab:

- *Capability* fängt ab: Das Cog fixiert `requires`, ohne ausgehendes
  gRPC zuzulassen, doch der Rumpf übt es aus — `ATS-V-AP-001`.
- *Eigenschaft* fängt ab: Eine `pure fn` ruft `fetch_score` auf —
  Berechnungseigenschafts-Fehler (`E503`).
- *Kontext* fängt ab: Am Aufrufort wird kein `FraudClient` per `provide`
  bereitgestellt — Kontextprüfungsfehler (`E600`).

Das Entfernen einer beliebigen Achse würde dazu führen, dass eine dieser
Fehlerklassen unbemerkt durchrutscht.

## 3. Warum nicht alle vereinheitlichen? {#3-why-not-unify-them}

Ein naheliegender Entwurfsinstinkt ist: „Das sieht redundant aus; fassen
wir alle drei zu einem einzigen Mechanismus zusammen.“ Die Gründe dagegen:

### 3.1 Unterschiedliche Abstraktionsebenen {#3-1-different-abstraction-levels}

- **Capability** lebt auf *Cog*-Ebene — eine statische architektonische
  Tatsache über die Übersetzungseinheit.
- **Eigenschaft** lebt auf *Funktions*-Ebene — eine statische Tatsache über
  den Rumpf einer bestimmten Funktion und ihrer Aufrufziele.
- **Kontext** lebt auf *Aufruf*-Ebene — eine dynamische Abhängigkeit, die
  pro Aufruf über `provide`-Geltungsbereiche aufgelöst wird.

Jede Achse ist auf einer anderen Ebene sinnvoll. Eine einzige Achse auf
einer dieser Ebenen verliert Informationen auf den jeweils anderen.

### 3.2 Unterschiedliche Zielgruppen {#3-2-different-audiences}

- Capability spricht zum **Architekten/Auditor**: „Was darf dieses Cog
  tun?“
- Eigenschaft spricht zum **Aufrufer**: „Was muss ich erwarten, wenn ich
  das aufrufe?“
- Kontext spricht zum **Laufzeitsystem/Betreiber**: „Welche Provider muss
  ich verdrahten?“

Ein vereinheitlichter Mechanismus würde jede Zielgruppe zwingen, sich durch
Informationen zu wühlen, die an die jeweils anderen gerichtet sind.

### 3.3 Unterschiedliche Kostenprofile {#3-3-different-cost-profiles}

- Capability- und Eigenschaftsprüfungen erfolgen rein zur Kompilierzeit;
  Null-Kosten-Abstraktion.
- Die Kontextauflösung erfolgt zur Laufzeit — ein Provider-Lookup kostet
  ~5–30 ns pro Aufruf.

Kontext auf die Architekturebene (Capability) zu heben, verliert die
dynamische Dispatch-Fähigkeit; Capability in die Laufzeit zu verlagern,
verliert die Durchsetzung zur Kompilierzeit. Die Kostenasymmetrie erzwingt
die Trennung.

### 3.4 Unterschiedliche Fehlerbehebungen {#3-4-different-failure-recoveries}

- Ein Capability-Fehler ist ein *Architekturdefekt* — die tatsächlichen
  Aufrufe des Cogs überschreiten seinen deklarierten `requires`-Pin.
- Eine Nichtübereinstimmung der Eigenschaften ist ein
  *Funktionsvertragsfehler* — eine `pure fn` verletzt ihre
  Reinheitsschranke.
- Ein Kontextauflösungsfehler ist ein *Verdrahtungsfehler* — der
  umschließende Geltungsbereich hat die benötigte Abhängigkeit nicht per
  `provide` bereitgestellt.

Jede Fehlerkategorie erfordert eine andere Behebungsdisziplin.

## 4. Wie sie zusammenwirken — die Implikationskette {#4-how-they-cooperate-the-implication-chain}

Die drei Achsen sind im Fehlerfall unabhängig, aber in ihrer Hinlänglichkeit
miteinander verknüpft:

```text
context     →  capability   :  using [Database] motivates pinning Read(Database) in requires
property    →  capability   :  body's {IO} / Reads(Network) / Writes(FileSystem) reflects cog I/O
capability  ↛  property     :  declaring a capability does NOT imply every function body uses it
property    ↛  context      :  body's {IO} does NOT imply context-driven DI
```

Wie der Compiler die Grenze heute prüft:

- Die zeilenbasierte Capability-Inferenz (`phase_ats_v` und
  `verum arch query`) extrahiert Capability-Atome aus erkannten
  Primitivaufrufen in Funktionsrümpfen, propagiert sie transitiv über
  aufgelöste Aufrufe und Protokoll-`@max_shape`-Schranken und beurteilt
  sie gegen einen verfassten `@arch_module(requires: [...])`-Pin.
- `exposes` deklariert unabhängig die Oberfläche, die Peer-Cogs bei der
  Komposition angeboten wird (`B.requires ⊆ A.exposes`); es weitet nicht
  aus, was der Rumpf ausüben darf.
- Überdeklaration wird separat als `dead_rights` gemeldet, wenn die
  inferierte Oberfläche geschlossen ist; Unterdeklaration gegenüber einem
  expliziten `requires`-Pin ist der Eskalationsfehler `AP-001`.

## 5. Die Aufteilung zwischen Kompilierzeit und Laufzeit {#5-the-compile-time-runtime-split}

Die Arbeit zur Kompilierzeit erfolgt in aufeinanderfolgenden Phasen:

```text
   ┌─────────────────────────────────────┐
   │  Phase 1: Wert-Typprüfung           │
   │  (Hindley-Milner + Verfeinerungen)  │
   │                                     │
   │  → prüft Berechnungseigenschaften   │
   │  → prüft Kontextsignaturen (E6xx)   │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 2: ATS-V-Architekturprüfung  │
   │  (phase_ats_v: Shape + Zeileninfer) │
   │                                     │
   │  → prüft Capability-Disziplin       │
   │  → prüft Boundary- & Lifecycle-Pins │
   │  → prüft Beweisehrlichkeits-Inputs  │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 3: Anti-Pattern-Katalog      │
   │  (46 RFC-codierte Prüfungen)        │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

Wert-Typprüfung und architektonische ATS-V-Prüfung sind unabhängige
Schichten; der 46-Muster-Katalog wertet das geparste `Shape`, die
inferierte Capability-Oberfläche, die Cog-übergreifende Registry und die
Eingaben zur Beweisehrlichkeit aus.

Zur Laufzeit bleibt *ausschließlich* die DI des Kontextsystems bestehen.
Capabilities und Berechnungseigenschaften werden gelöscht (erased); sie
existieren nur zur Kompilierzeit.

## 6. Konkrete Diagnoseoberflächen {#6-concrete-diagnostic-surfaces}

Jede Achse besitzt ihre eigene Diagnosefamilie mit stabilen Fehlercodes:

### 6.1 Capability-Diagnosen — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Berechnungseigenschafts-Diagnosen — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Kontext-Diagnosen — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

Siehe das [Glossar](/de/docs/reference/glossary) und die
[Anti-Pattern-Übersicht](./anti-patterns/overview.md) für die kanonische
Terminologie und das `ATS-V-AP-NNN`-Register.

## 7. Ausgearbeitetes Beispiel — derselbe Code, drei Perspektiven {#7-worked-example-the-same-code-three-perspectives}

Eine einzelne Funktion, betrachtet aus jeder Achse:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

Dieselbe Funktion aus jedem Blickwinkel:

| Blickwinkel | Was er uns sagt |
|-------------|-----------------|
| **Architekt** (Capability-Achse) | Der `requires`-Pin dieses Cogs erlaubt ausgehendes gRPC, das Lesen der Datenbank `users`, Logging und das Lesen der Konfiguration `fraud`; seine `exposes`-Oberfläche bietet Peers Lesezugriff auf die Datenbank. |
| **Aufrufer** (Eigenschafts-Achse) | Diese Funktion trägt `{Async, Fallible, IO}` — sie suspendiert, kann `Err` zurückgeben und führt I/O aus. |
| **Betreiber** (Kontext-Achse) | Zur Laufzeit muss der Aufrufort einen `FraudClient`-, einen `Logger`- und einen `Config`-Provider per `provide` bereitstellen. |

Drei Zielgruppen, drei unabhängige Spezifikationen, alle getragen durch
denselben Code. Keine der drei ist ohne Informationsverlust aus den
anderen ableitbar.

## 8. Die Orthogonalität angewendet — die richtige Achse wählen {#8-the-orthogonality-applied-choosing-the-right-axis}

Eine Leitlinie für Code-Reviewer:

- *„Dieses Cog darf niemals auf die Festplatte schreiben.“* →
  **Capability**-Einschränkung. Über `@arch_module(requires: [...])`
  ausdrücken und zur Durchsetzung auf `AP-001` (und `verum arch query`)
  setzen.
- *„Diese Funktion darf keine I/O ausführen und keinen Aufruferzustand
  mutieren.“* → **Eigenschafts**-Einschränkung. Die Funktion als `pure fn`
  markieren, sodass der Compiler `IO`, `Async`, `Mutates`, `ReadsExternal`,
  `WritesExternal`, `FFI` und `Spawns` zurückweist.
- *„Dieser Aufruf benötigt genau jetzt einen Logger.“* →
  **Kontext**-Einschränkung. Über `using [Logger]` an der Funktion
  ausdrücken.

Wählen Sie die Achse, die zur Granularitätsebene passt. Eine
Capability-Einschränkung gilt für *sämtlichen* Code im Cog; eine
Eigenschafts-Einschränkung gilt für *eine* Funktion; eine
Kontext-Einschränkung gilt für *einen* Aufruf.

## 9. Häufige Missverständnisse aufgeklärt {#9-common-confusions-resolved}

### „Ist `using [Logger]` nicht bereits eine Capability?“ {#isn-t-using-logger-already-a-capability}

Nein. `using [Logger]` ist eine *Laufzeit-DI-Bindung* — ein
`Logger`-Provider muss am Aufrufort über `provide` bereitgestellt werden.
Die entsprechende architektonische Capability ist
`Capability.Read(ResourceTag.Logger)` (oder die `@arch_module(...)`-Schreibweise
`Capability.Custom("logger")`, dargestellt als
`Capability.CustomCapability("logger")` in `core.architecture.types.Capability`),
eine architektonische Berechtigung zur Kompilierzeit in `@arch_module(...)`.
Beide leben auf verschiedenen Schichten und beantworten unterschiedliche Fragen.

### „Sind algebraische Effekte nicht genau das?“ {#aren-t-algebraic-effects-exactly-this}

Verum besitzt *keine* algebraischen Effekte. Das System der
Berechnungseigenschaften verfolgt `PropertySet` (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`, `Divergent`, `Allocates`, `Deallocates`,
`ReadsExternal`, `WritesExternal`, `FFI`, `Spawns`, zuzüglich
ressourcenmarkierter `Reads` / `Writes` / `SpawnsKind`) zur Kompilierzeit
ohne jegliche Handler-Maschinerie. Das Kontextsystem ist Dependency
Injection mit statischer Anforderungsprüfung, kein System aus
algebraischen Effekthandlern. Berechnungseigenschaften als „algebraische
Effekte“ zu bezeichnen, gibt beide Mechanismen falsch wieder.

### „Warum Capabilities nicht an Funktionen statt an Cogs heften?“ {#why-not-put-capabilities-on-functions-instead-of-cogs}

Funktionsbezogene Capability-Zeilen existieren als *inferierte* Sicht
(`verum arch query` gibt pro Funktion `functions[].atoms` und
`open_over`-Zeilenvariablen aus, und Protokollnähte begrenzen
Implementierungen über `@max_shape(...)`). Der primäre *deklarierte*
Capability-Pin lebt auf Cog-Ebene, weil Architektur-Reviews Cog-granular
sind — Auditoren inspizieren Module und Kompositionsnähte, statt doppelte
Annotationen an jeder privaten Hilfsfunktion zu pflegen.

## 10. Querverweise {#10-cross-references}

- [Capability-Primitiv](./primitives/capability.md) — der architektonische
  Berechtigungstyp.
- [Funktionen — Reinheit und Berechnungseigenschaften](../language/functions.md#purity-and-computational-properties) —
  funktionsbezogene `pure fn`- und `PropertySet`-Prüfung.
- [Kontextsystem](../language/context-system.md) — der Laufzeit-DI-Mechanismus
  (`context`, `provide`, `using`).
- [ATS-V-2 Inference-First-Architektur](./ats-v2-direction.md) —
  zeilenbasierte Capability-Inferenz und `verum arch query`.
- [Anti-Pattern AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Anti-Pattern AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — mehrstufige Capability-Eskalation über Kompositionsketten hinweg.
- [Verifikation → Soundness-Gates](../verification/soundness-gates.md)
  — Verifikations-Gates auf Audit-Ebene über Releases hinweg.
