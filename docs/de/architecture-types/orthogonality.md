---
sidebar_position: 10
title: "Drei orthogonale Achsen — Capability, Eigenschaft, Kontext"
description: "Warum Verum drei unabhängige Dimensionen statischer Verfolgung führt, was jede davon verfolgt und warum deren Zusammenführung ein Kategorienfehler ist."
slug: "/de/docs/architecture-types/orthogonality"
locale: "de"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "4ae8917a2aee52c0"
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
| **Capability** | `@arch_module(exposes: [...], requires: [...])` | Was das Cog *tun darf* | Kompilierzeit (Architektur) | 0 ns | `AP-001 CapabilityEscalation` — der Rumpf benötigt X über seine explizite Anforderungsbeschränkung hinaus |
| **Eigenschaft (Property)** | `PropertySet` auf Funktionstypen | Was der *Rumpf* der Funktion tatsächlich tut | Kompilierzeit (Funktionstyp) | 0 ns | Nichtübereinstimmung im Eigenschaftssystem — eine `{Pure}`-Funktion ruft eine `{IO}`-Funktion auf |
| **Kontext (Context)** | `using [Database, Logger]`-Klausel an `fn` | Welche Provider die Laufzeit *jetzt* injizieren muss | Kompilierzeit (DI-Signatur); Laufzeit (Lookup) | ~5–30 ns | `unresolved_provider` — am Aufrufort fehlt ein `provide`-Block |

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
fn square(x: Int) -> Int { x * x }
```

- **Capability:** keine — reine Berechnung.
- **Eigenschaft:** `{Pure}` — keine Seiteneffekte.
- **Kontext:** keiner — keine Provider benötigt.

Die einfachstmögliche Funktion. Alle drei Achsen stehen auf Null. Der
Typprüfer bestätigt jede Achse getrennt; keine wird aus den anderen
abgeleitet.

### 2.2 Logging — Eigenschaft + Kontext, keine Capability {#2-2-logging-property-context-no-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** Das *Cog* muss `Capability.Read(ResourceTag.Logger)` in
  seinem `requires`-Feld deklarieren. Die Funktion selbst führt keine neue
  Capability ein.
- **Eigenschaft:** `{IO}` — der Rumpf führt I/O über Logger aus.
- **Kontext:** `using [Logger]` — die Laufzeit muss einen Logger-Provider
  injizieren.

Eine Funktion, die einen Kontext *verwendet*, *erfordert* implizit die
entsprechende Capability auf Cog-Ebene. Eine Funktion, die eine Eigenschaft
besitzt, erfordert nicht zwingend einen Kontext (z. B. `{IO}` durch direkte
Datei-Syscalls ganz ohne Kontext-Provider).

### 2.3 Direkter Dateischreibzugriff — Capability + Eigenschaft, kein Kontext {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** Das Cog muss
  `Capability.Write(ResourceTag.File("/tmp/dump"))` exponieren.
- **Eigenschaft:** `{IO, Fallible}` — der Rumpf führt Datei-I/O aus,
  die fehlschlagen kann.
- **Kontext:** keiner — `write_bytes` ist eine freie Funktion in
  `core.io.file`, keine Capability, die aus einem Provider bezogen wird.

Capabilities und Eigenschaften bewegen sich hier gemeinsam, Kontexte
hingegen nicht. Die Funktion erreicht die Datei über eine zustandslose
Schicht, die in einem Syscall endet; der Laufzeitkontext ist leer.

### 2.4 Das vollständige Tripel — ausgehendes gRPC + DI + Eigenschaft {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user);
    Tracer.end_span(span);
    result
}
```

- **Capability:** Das Cog exponiert
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`
  (der FraudClient spricht ausgehendes gRPC) und erfordert
  `Capability.Read(ResourceTag.Logger)` sowie `Read(Tracer)`.
- **Eigenschaft:** `{Async, Fallible, IO}`.
- **Kontext:** `using [FraudClient, Logger, Tracer]`.

Alle drei Achsen sind nicht-trivial. Jede einzelne fängt eine andere
Fehlerklasse ab:

- *Capability* würde abfangen: Das Cog behauptet, *kein* ausgehendes gRPC
  zu sprechen, aber der Rumpf ruft FraudClient auf — `AP-001`.
- *Eigenschaft* würde abfangen: Ein als `{Pure}` deklarierter Aufrufer
  ruft `fetch_score` auf — Fehler im Eigenschaftssystem.
- *Kontext* würde abfangen: Am Aufrufort wird kein FraudClient mittels
  `provide` bereitgestellt — Laufzeit-DI-Fehler.

Das Entfernen einer beliebigen Achse würde dazu führen, dass eine dieser
Fehlerklassen unbemerkt durchrutscht.

## 3. Warum nicht alle vereinheitlichen? {#3-why-not-unify-them}

Ein naheliegender Entwurfsinstinkt ist: „Das sieht redundant aus; fassen
wir alle drei zu einem einzigen Mechanismus zusammen.“ Die Gründe dagegen:

### 3.1 Unterschiedliche Abstraktionsebenen {#3-1-different-abstraction-levels}

- **Capability** lebt auf *Cog*-Ebene — eine statische architektonische
  Tatsache über die Übersetzungseinheit.
- **Eigenschaft** lebt auf *Funktions*-Ebene — eine statische Tatsache über
  den Rumpf einer bestimmten Funktion.
- **Kontext** lebt auf *Aufruf*-Ebene — eine dynamische Abhängigkeit, die
  pro Aufruf aufgelöst wird.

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

- Ein Capability-Fehler ist ein *Architekturfehler* — der Code besteht das
  Review nicht und kompiliert nicht.
- Eine Nichtübereinstimmung der Eigenschaften ist ein *Typfehler* — die
  Erwartungen des Aufrufers sind falsch.
- Ein Kontextauflösungsfehler ist ein *Deployment-Fehler* — das Binary ist
  korrekt, aber die Laufzeit ist fehlkonfiguriert.

Jede Fehlerkategorie erfordert eine andere Behebungsdisziplin.

## 4. Wie sie zusammenwirken — die Implikationskette {#4-how-they-cooperate-the-implication-chain}

Die drei Achsen sind im Fehlerfall unabhängig, aber in ihrer Hinlänglichkeit
miteinander verknüpft:

```text
context     →  capability   :  using [Database] implies cog requires Read(Database)
property    →  capability   :  body's {IO} property implies cog touches some I/O resource
capability  ↛  property     :  exposing a capability does NOT imply the body uses it
property    ↛  context      :  body's {IO} does NOT imply context-driven I/O
```

Der Compiler nutzt diese Implikationen:

- Eine als `using [Database]` deklarierte Funktion trägt automatisch zur
  effektiven `requires`-Liste ihres Cogs bei. Wenn das *deklarierte*
  `requires` des Cogs `Read(Database)` auslässt, wird ein Hinweis ausgegeben.
- Eine Funktion, deren Rumpf die Eigenschaft `{Network}` besitzt (erkannt
  durch den Eigenschafts-Typprüfer), trägt automatisch zum `exposes` des
  Cogs bei, sofern die Netzwerkoperation ausgehend ist.

Die Implikationen sind konservativ — Überdeklaration ist zulässig,
Unterdeklaration ist der Fehler.

## 5. Die Aufteilung zwischen Kompilierzeit und Laufzeit {#5-the-compile-time-runtime-split}

Die Arbeit zur Kompilierzeit erfolgt in drei aufeinanderfolgenden Phasen:

```text
   ┌─────────────────────────────────────┐
   │  Phase 1: Wert-Typprüfung           │
   │  (Hindley-Milner + Verfeinerungen)  │
   │                                     │
   │  → prüft Eigenschafts-Konflikte     │
   │  → prüft Kontextauflösungs-Sigs     │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 2: ATS-V-Architekturprüfung  │
   │  (Shape gegen Rumpf)                │
   │                                     │
   │  → prüft Capability-Disziplin       │
   │  → prüft Boundary-Bewahrung         │
   │  → prüft Lebenszyklus-Ordnung       │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Phase 3: Anti-Pattern-Katalog      │
   │  (32 RFC-codierte Prüfungen)        │
   │                                     │
   │  → AP-001 .. AP-032                 │
   └─────────────────────────────────────┘
```

Phase 1 und Phase 2 sind unabhängig — die Eigenschafts-/Kontextprüfung
konsultiert die Architekturprüfung nicht und umgekehrt. Phase 3 konsumiert
die Ausgaben beider Phasen.

Zur Laufzeit bleibt *ausschließlich* die DI des Kontextsystems bestehen.
Capabilities und Eigenschaften werden gelöscht (erased); sie existieren nur
zur Kompilierzeit.

## 6. Konkrete Diagnoseoberflächen {#6-concrete-diagnostic-surfaces}

Jede Achse besitzt ihre eigene Diagnosefamilie mit stabilen Fehlercodes
und Rückverweis-URLs.

### 6.1 Capability-Diagnosen — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error[ATS-V-AP-001]: capability escalation
  --> src/payment.vr:42:5
   |
42 |     net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                     does not expose Network capability.
   |
note: cog `payment.settlement` declares
        @arch_module(exposes: [Capability.Read(Database("ledger"))])
note: this body requires Capability.Network(Tcp, Outbound)
help: add `Capability.Network(Tcp, Outbound)` to `exposes`,
      or move the network call into a child cog whose Shape
      encapsulates the capability.
```

### 6.2 Eigenschafts-Diagnosen — `VERUM-TYPE-PROP-NNN` {#6-2-property-diagnostics-verum-type-prop-nnn}

```text
error[VERUM-TYPE-PROP-002]: property mismatch
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ this expression has
   |                                 properties {Async, IO},
   |                                 but `pure_calc` requires
   |                                 properties {Pure}.
```

### 6.3 Kontext-Diagnosen — `VERUM-CTX-NNN` {#6-3-context-diagnostics-verum-ctx-nnn}

```text
error[VERUM-CTX-003]: unresolved provider
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider.
   |
help: add a `provide { FraudClient = …; }` block at the
      enclosing scope, or wire FraudClient into the
      application's root context.
```

Die drei Diagnosefamilien sind über Versionen hinweg stabil und im
[Referenz → Diagnoseregister](/de/docs/reference/glossary) indiziert.

## 7. Ausgearbeitetes Beispiel — derselbe Code, drei Perspektiven {#7-worked-example-the-same-code-three-perspectives}

Eine einzelne Funktion, betrachtet aus jeder Achse:

```verum
@arch_module(
    exposes:  [Capability.Network(Grpc, Outbound),
               Capability.Read(ResourceTag.Database("users"))],
    requires: [Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Clock)],
)
module payment.score;

public fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Clock]
{
    let now = Clock.now();
    Logger.info(f"scoring user {uid} at {now}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw)
}
```

Dieselbe Funktion aus jedem Blickwinkel:

| Blickwinkel | Was er uns sagt |
|-------------|-----------------|
| **Architekt** (Capability-Achse) | Dieses Cog spricht ausgehendes gRPC und liest die Datenbank `users`. Es benötigt einen Logger und eine Clock aus dem umgebenden System. |
| **Aufrufer** (Eigenschafts-Achse) | Diese Funktion ist `{Async, Fallible, IO}` — sie suspendiert, kann fehlschlagen und führt I/O aus. |
| **Betreiber** (Kontext-Achse) | Zur Laufzeit muss der Aufrufort einen FraudClient, einen Logger und eine Clock per `provide` bereitstellen. |

Drei Zielgruppen, drei unabhängige Spezifikationen, alle getragen durch
denselben Code. Keine der drei ist ohne Informationsverlust aus den
anderen ableitbar.

## 8. Die Orthogonalität angewendet — die richtige Achse wählen {#8-the-orthogonality-applied-choosing-the-right-axis}

Eine Leitlinie für Code-Reviewer:

- *„Dieses Cog darf niemals auf die Festplatte schreiben.“* → **Capability**-Einschränkung.
  Über `@arch_module(exposes: [...])` ausdrücken und zur Durchsetzung auf
  AP-001 setzen.
- *„Diese Funktion darf nicht blockieren.“* → **Eigenschafts**-Einschränkung.
  Über das `PropertySet` der Funktion ausdrücken (z. B. `{IO}` in einer
  heißen Schleife ablehnen).
- *„Dieser Aufruf benötigt genau jetzt einen Logger.“* → **Kontext**-Einschränkung.
  Über `using [Logger]` an der Funktion ausdrücken.

Wählen Sie die Achse, die zur Granularitätsebene passt. Eine
Capability-Einschränkung gilt für *sämtlichen* Code im Cog; eine
Eigenschafts-Einschränkung gilt für *eine* Funktion; eine Kontext-Einschränkung
gilt für *einen* Aufruf.

## 9. Häufige Missverständnisse aufgeklärt {#9-common-confusions-resolved}

### „Ist `using [Logger]` nicht bereits eine Capability?“ {#isn-t-using-logger-already-a-capability}

Nein. `using [Logger]` ist eine *Laufzeit-DI-Bindung* — der Logger-Wert
muss am Aufrufort verfügbar sein. Die entsprechende Capability ist
`Capability.Read(ResourceTag.Logger)`, was eine architektonische Berechtigung
ist. Die Funktion mit `using [Logger]` *impliziert*, dass das Cog die
Capability erfordern muss (der Compiler erzwingt dies), doch beide leben
auf verschiedenen Schichten.

### „Sind das nicht genau algebraische Effekte?“ {#aren-t-algebraic-effects-exactly-this}

Verum besitzt *keine* algebraischen Effekte im Sinne von Koka. Das
Eigenschaftssystem ist ein *nicht-algebraischer* Effekt-Tracker — es
versieht Funktionstypen mit einem `PropertySet`, stellt aber keine
Handler-Maschinerie bereit. Das Kontextsystem ist überhaupt *kein*
Effektsystem — es ist Dependency Injection mit Capability-Typisierung.
„Eigenschaften“ mit „Effekten“ zu vermengen ist ein spezifischer
Kategorienfehler in Verum.

### „Warum Capabilities nicht an Funktionen statt an Cogs heften?“ {#why-not-put-capabilities-on-functions-instead-of-cogs}

Capabilities pro Funktion existieren als inferierte Sicht (das
Eigenschaftssystem verfolgt, was der Rumpf einer Funktion tut). Die
*deklarierte* Capability lebt auf Cog-Ebene, weil Architektur-Reviews
Cog-granular sind — Auditoren interessieren sich für *Module*, nicht für
*Funktionen*. Eine Capability-Deklaration pro Funktion würde den
Annotationsaufwand um das 100-Fache erhöhen, ohne Präzision zu gewinnen.

## 10. Querverweise {#10-cross-references}

- [Capability-Primitiv](./primitives/capability.md) — der architektonische
  Berechtigungstyp.
- [Type-Properties](../language/type-properties.md) — der Effekt-Tracker
  auf Funktionsebene.
- [Kontextsystem](../language/context-system.md) — der Laufzeit-DI-Mechanismus.
- [Anti-Pattern AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Anti-Pattern AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — dieselbe Achse, missbraucht an der Grenze.
- [Verifikation → Soundness-Gates](../verification/soundness-gates.md)
  — die Bestätigung auf Audit-Ebene, dass die drei Achsen über Releases
  hinweg unabhängig bleiben.
