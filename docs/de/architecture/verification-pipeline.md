---
sidebar_position: 14
title: Verifikationspipeline
description: "Das SMT-Verifikationssubsystem — VCGen, Routing, Portfolio, Beweisextraktions- und Replay-Grenze, Caching sowie Prüf-APIs des vertrauenswürdigen Kernels."
locale: "de"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/de/docs/architecture/verification-pipeline"
---

# Verifikationspipeline {#verification-pipeline}

Diese Seite dokumentiert die interne Architektur von Verums
**SMT-Verifikationssubsystem** für Compiler-Entwickler. Das Subsystem besitzt
zwei Aufrufpunkte in der Kompilierungspipeline:

:::note{title="Die Solver-Auswahl ist ein Implementierungsdetail"}
Die Sprachschicht kommuniziert mit einem abstrakten SMT-Backend über das
Adapter-Trait `SmtBackend`. Der Compiler verteilt Verifikationspflichten über
den Capability-Router an einen oder mehrere Solver-Adapter; die konkrete
Adapter-Auswahl ist ein internes Implementierungsdetail und nicht Teil des
Sprachvertrags von Verum.
:::

- **Phase 3a — Vertragsverifikation** — entlastet
  `contract#"..."`-Literale, bevor der Typprüfer die
  annotierte Funktion sieht.
- **Phase 4 — Verfeinerungs- / abhängige Verifikation** — läuft als
  Teilschritt der semantischen Analyse (der `DependentVerifier`) und sammelt
  Verfeinerungstyp-Pflichten, `ensures`- / `requires`-Klauseln sowie
  Schleifeninvarianten.

Ergebnisse aus beiden Phasen fließen als Hinweise für Stufen-Promotion und
Bereichsgrenzen-Eliminierung in die VBC-Codegenerierung (Phase 5) ein. Das
benutzerseitige Modell ist unter **[Graduelle Verifikation](/de/docs/verification/gradual-verification)**
beschrieben; die Richtlinie zur Solver-Auswahl findet sich unter
**[SMT-Routing](/de/docs/verification/smt-routing)**.

## Schnellstart {#quick-start}

Führen Sie ein einzelnes Modul aus, das die Sammlung von Verifikationspflichten, die SMT-Kodierung und die Theorem-Entlastung durchgängig erprobt:

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Übersicht der Unterphasen {#sub-phase-overview}

Die interne Nummerierung (5.1–5.7) unten bezeichnet die internen Stufen des
Subsystems selbst — also die Solver-Arbeit, nicht die öffentlichen
Pipeline-Phasen.

| Unterphase | Stufe                         | Zusammenfassung                                                             |
|------------|-------------------------------|-----------------------------------------------------------------------------|
| **5.1**    | Sammlung von Verifikationspflichten | Verfeinerungstypen, `requires` / `ensures`, Schleifeninvarianten, CBGR-Hinweise |
| **5.2**    | SMT-Kodierung                 | `verum_smt::expr_to_smtlib` + Injektion reflektierter Definitionen          |
| **5.3**    | Capability-Router             | Theorieklassifizierung → Adapter / Portfolio                                |
| **5.4**    | Executor                      | synchron / Portfolio / Kreuzvalidierung, Timeout pro Verifikationspflicht   |
| **5.5**    | Beweisextraktion & Replay-Grenze | Extraktion diagnostischer Solver-Logs; Kernel weist opake SMT-Spuren zurück (`UnsupportedSmtCertificate`) |
| **5.6**    | Caching                       | SMT-LIB-Fingerabdruck → Ergebnis, `target/smt-cache/`                       |
| **5.7**    | Bereichsgrenzen-Eliminierung & CBGR-Hinweise | informiert Phase 5 VBC-Codegenerierung und Phase 6 Monomorphisierung über beweisbar sichere Array-Zugriffe und Referenzstufen |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(aus Phase 4)"]]
    S1["5.1 · Sammlung von Verifikationspflichten<br/><i>Verfeinerungen, ensures/requires,<br/>Schleifeninvarianten, CBGR-Hinweise</i>"]
    S2["5.2 · SMT-Kodierung<br/><i>expr_to_smtlib + reflektierte Definitionen</i>"]
    S3["5.3 · Capability-Router<br/><i>Theorieklassifizierung →<br/>Adapter / Portfolio</i>"]
    S4["5.4 · Executor<br/><i>synchron · Portfolio ·<br/>Kreuzvalidierung · Timeout</i>"]
    S5["5.5 · Beweisextraktion & Replay-Grenze<br/><i>Solver-Log-Extraktion · explizite Kernel-Grenze</i>"]
    S6["5.6 · Caching<br/><i>SMT-LIB-Fingerabdruck → Ergebnis</i>"]
    S7["5.7 · Bereichsgrenzen-Eliminierung & CBGR-Hinweise<br/><i>sichere Array-Zugriffe · Stufen</i>"]
    OUT[["Annotierter TypedAST + Verifikationsnachweise"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Sammlung von Verifikationspflichten {#5-1-obligation-collection}

Durchläuft den `TypedAST` (und das Verifikationspfad-MIR, wo abgesenkt) und erzeugt genau eine `VerificationObligation` pro
logischer Behauptung, die gelten muss:

Jede `VerificationObligation` trägt einen Bezeichner, eine Art (`kind`), die
im Gültigkeitsbereich befindlichen Bindungen, die ihren Kontext bilden, ein
Zielprädikat, die Quelltextspanne, aus der sie emittiert wurde, sowie einen
Verifikationsmodus (`runtime` / `static` / `smt` / `portfolio` / `certified`).

Zwei `ObligationKind`-Aufzählungen modellieren die durch
`verum_verification` geführten Verifikationspflichten:

- **`verum_verification::context::ObligationKind`**: `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination` und `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (kanonische
  Telemetrie-/Diagnose-Wire-Formen): `Precondition`, `Postcondition`,
  `InvariantEstablishment`, `InvariantPreservation`, `Termination`,
  `Assertion`, `Refinement`, `MemorySafety` und `UserGoal`.

| Art | Quelle |
|---|---|
| `RefinementConstraint` / `Refinement` | Ein Verfeinerungstyp wie `Int { self > 0 }` oder eine Einschränkungsgrenze. |
| `Precondition` | Eine `where requires`-Klausel. |
| `Postcondition` | Eine `where ensures`-Klausel. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Eine `invariant`-Klausel an einer Schleife. |
| `Termination` | Ein `decreases`-Terminierungsmaß. |
| `MemorySafety` | Eine CBGR- / Referenzsicherheitsprüfung. |
| `DataRaceFreedom` | Eine Nebenläufigkeitssicherheitsprüfung. |
| `Assertion` / `UserGoal` / `Custom` | Explizite Zusicherungen und benutzerdefinierte Beweisziele. |

Quellen: `verum_verification::context`, `verum_verification::proof_validator`
sowie Hooks in `verum_compiler::phases::verification_phase` und
`verum_types::infer`, die während der Flussanalyse Verifikationspflichten
erzeugen.

## 5.2 — SMT-Kodierung {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` übersetzt Verum-Ausdrücke nach SMT-LIB 2.6. Der
Übersetzer behandelt:

- Primitive Typen → SMT-Sorten (`Int`, `Real`, `Bool`, `Bitvector N`).
- Algebraische Datentypen → SMT-`declare-datatypes`.
- Reflektierte Prädikate → `declare-fun` zuzüglich eines allquantifizierten
  definierenden Axioms (keine rekursive Kodierung).
- Generische Instanziierungen → monomorphisierte SMT-Sorten.
- Kubische / Pfadtypen → auf ihren Berechnungsinhalt projiziert.

Injektion reflektierter Definitionen: Die Teilmenge reflektierter Funktionen,
die von der aktuellen Verifikationspflicht aus erreichbar ist, wird (über die
transitive Hülle) gesammelt, und ihre Rümpfe werden vor dem `(assert (not goal))`
der Verifikationspflicht als `(define-fun-rec …)` ausgegeben.

## 5.3 — Capability-Router {#5-3-capability-router}

`verum_smt::capability_router` klassifiziert jede Verifikationspflicht nach
ihrer Theorienutzung. Der Klassifikator durchläuft den Ziel-AST und versieht ihn
mit Tags für die berührten Theorien; der Router bildet die Menge der Theorien
dann auf eine Adapter-Auswahl ab.

| Vorgefundene AST-Form            | Hinzugefügtes Theorie-Tag |
|----------------------------------|---------------------------|
| Add / Sub / Mul                  | LIA                       |
| Mul zweier Nicht-Konstanten      | NIA (nichtlinear)         |
| Bit-and / Bit-or / Shift         | BV                        |
| Index / Length                   | Array                     |
| Concat / Matches                 | String                    |
| Forall / Exists                  | Quantifier                |

Die Abbildung von der resultierenden Tag-Menge auf eine Adapter-Auswahl folgt
den untenstehenden Regeln. Der Router benennt keinen konkreten Solver — er
wählt den am höchsten eingestuften Adapter, dessen deklarierte Fähigkeiten die
Tag-Menge abdecken. Wenn der Portfolio-Modus aktiv ist, treten mehrere Adapter
im Wettlauf gegeneinander an.

| Tag-Menge                                        | Adapter-Auswahl |
|--------------------------------------------------|-----------------|
| Teilmenge von `LIA ∪ BV ∪ Array ∪ Quantifier`    | Adapter mit der größten Stärke bei linearer Arithmetik. |
| Enthält `String` oder `NIA`                      | Adapter mit der größten Stärke bei diesen Theorien. |
| Enthält `FiniteModelFinding`                     | Adapter, der endliche Modellsuche deklariert. |
| Sonst (und Portfolio-Modus aktiv)                | Verfügbare Adapter parallel gegeneinander laufen lassen. |
| Sonst                                            | Standardmäßig eingestufter Adapter. |

## 5.4 — Executor {#5-4-executor}

Drei Ausführungsstrategien:

| Modus | Verhalten | Auslöser |
|---|---|---|
| **Einzeln** | Übergabe an den vom Router gewählten Solver; Warten auf das Ergebnis | `@verify(formal)` |
| **Portfolio** | Beide Solver plus Beweissuche parallel; die erste Antwort gewinnt | `@verify(thorough)` / `@verify(reliable)` |
| **Kreuzvalidierung** | Portfolio plus eine orthogonale Technik; Übereinstimmung erforderlich; Fehler bei Abweichung | `@verify(certified)` |

Timeout: standardmäßig 10 s (`10_000` ms) pro Verifikationspflicht, konfigurierbar über
`verum.toml [verify] solver_timeout_ms`. Bei einem Timeout wiederholt die
Fallback-Strategie (standardmäßig `other-solver`) den Versuch mit dem nicht
bevorzugten Solver.

## 5.5 — Beweisextraktion & Zertifizierung {#5-5-proof-extraction-certification}

Wenn die Beweisextraktion aktiviert ist, kann `verum_smt::proof_extraction`
Beweisobjekte und minimale Unerfüllbarkeitskerne (Unsat-Cores) aus einer
`unsat`-Antwort des Solvers anfordern und sie zu strukturierten diagnostischen
Beweisbäumen für Inspektion, Caching und Export normalisieren.

:::caution{title="Grenze des Beweis-Replays bei SMT-Zertifikaten"}
Solver-Beweislogs sind **diagnostische Evidenz**, keine vom Kernel per Replay
geprüften Beweiszertifikate. In `verum_kernel` validieren `replay_smt_cert` und
`replay_smt_cert_with_obligation` den `SmtCertificate`-Umschlag (Schemaversion,
erkanntes Backend-Tag, nichtleere Spur, Regel-Tag sowie vom Aufrufer gelieferter
Pflicht-Hash) und **weisen opake Solver-Spuren anschließend explizit mit
`KernelError::UnsupportedSmtCertificate` zurück**.

Die strukturelle Inspektion von Solver-Metadaten oder Audit-Zitaten ohne einen
unabhängig per Replay geprüften Beweis der formulierten Aussage liefert
`VerificationVerdict::StructuralOnly`, nicht den Beweisabschluss eines Theorems.
Maschinengeprüfte Akzeptanz außerhalb der Solver-Vertrauensgrenze verwendet
geschlossene native Beweisterme, die von `verum_proof` geprüft werden
(`verum-native/1`, duale Substitutions- und
Normalisierungs-durch-Auswertungs-Prüfer); siehe
**[Vertrauensgrenzen des Kernels](/de/docs/architecture/trusted-kernel)**.
:::

**Beweislöschung (Proof Erasure)** (Standard, gesteuert durch
`[codegen] proof_erasure = true`): Beweisdeklarationen und Ghost-Beweisinhalt
werden vor der VBC-Codegenerierung in Phase 5 gelöscht, sodass das kompilierte
Programm keine Laufzeitkosten für Beweisprüfungen trägt.

## 5.6 — Caching {#5-6-caching}

**Schlüssel**: SHA-256 des kanonisierten SMT-LIB-Abfragetextes zuzüglich des
Solver-Versionstupels und des Konfigurations-Hashes.

**Speicher**: `.verum/verify-cache`, geschlüsselt pro Pflicht-Fingerabdruck, mit
Speicherung des Verifikationsergebnisses (`sat` / `unsat` / `unknown` /
`timeout`) und zugehöriger Metadaten.

**Invalidierung**:
- Änderung des Verifikationspflicht-Textes → neuer Hash, Cache-Miss.
- Solver-Upgrade oder Konfigurationsänderung → Abweichung von Versionstupel / Konfigurations-Hash, Invalidierung.
- Manuell: `.verum/verify-cache` löschen oder `verum clean --all` ausführen.

Die Akzeptanz aus dem Cache verwendet gespeicherte Verifikationsurteile für
unveränderte Verifikationspflichten wieder; sie wertet ein SMT-Solver-Urteil
nicht zu einem kernelgeprüften nativen Beweis auf.

## 5.7 — Bereichsgrenzen-Eliminierung & CBGR-Hinweise {#5-7-bounds-elimination-cbgr-hints}

Ergebnisse des Verifizierers fließen in die VBC-Codegenerierung (Phase 5) und
die Monomorphisierung (Phase 6) ein:

- **Eliminierung von Array-Bereichsgrenzen**: Wenn der Solver `i < xs.len()` für
  jede Aufrufstelle beweist, wird die Bereichsgrenzenprüfung vor der
  Codegenerierung entfernt.
- **Referenzstufen-Promotion**: Wenn Escape-Analyse + Verfeinerungsergebnisse
  beweisen, dass eine `&T`-Referenz niemals über ihren Gültigkeitsbereich hinaus
  gespeichert wird, wird sie zu `&checked T` hochgestuft — die Codegenerierung
  emittiert `RefChecked` statt `Ref`, kostenfrei.
- **Fähigkeits-Elision**: Ein `Database with [Read]`, das niemals eine
  `Write`-erfordernde Methode erreicht, überspringt die Fähigkeitsprüfung.

Die Ausgabe des Subsystems enthält `VerificationPhaseResults`
(`BoundsEliminationResults`, `CBGROptimizationResults` und
`SmtVerificationResults`), die von der VBC-Codegenerierung sowie von späteren
verfeinerungsbewussten Durchläufen (`passes/cbgr_integration.rs`) konsumiert
werden.

## Leistung {#performance}

Die Verifikationslatenz variiert stark je nach Theoriefragment und Größe der
Verifikationspflicht:

| Theoriefragment | Routing- & Kostenprofil |
|---|---|
| Nur `LIA` / `LIA + BV` | Entscheidbare lineare und Bitvektor-Fragmente, an den primären Lineararithmetik-Adapter geleitet; unter Standard-Timeouts pro Abfrage typischerweise schnell. |
| `LIA + String` | An String-fähige Adapter geleitet; der Suchaufwand wächst mit String-Constraints und Längeninteraktionen. |
| Nichtlinear (`NIA`) | An nichtlinear-fähige Adapter oder Portfolio-Wettläufe geleitet; wesentlich teurer und empfindlicher gegenüber Timeout-Budgets. |
| Kubisch / Pfad | Von der kubischen Taktik zerlegt, bevor entscheidbare Teilpflichten an die SMT-Schicht übergeben werden. |

Messen Sie die tatsächliche Verteilung und die Laufzeiten für eine konkrete
Codebasis mit `verum build --smt-stats`, `verum smt-stats` oder
`[verify].enable_telemetry` / `[verify].persist_stats`.

## Telemetrie {#telemetry}

Die Ausführung von `verum build --smt-stats` (oder das Aktivieren von
`[verify].persist_stats = true` in `verum.toml`) persistiert aggregierte
Routing-Statistiken und Solver-Laufzeiten in `.verum/state/smt-stats.json`,
was mit `verum smt-stats [--json] [--reset]` eingesehen oder zurückgesetzt
werden kann.

Dient zum Abstimmen des Capability-Routers und zur Erkennung von Regressionen
über Solver-Upgrades hinweg.

## Vertrauenswürdiger Kernel {#trusted-kernel}

Die Verifikation besitzt klar getrennte Prüfpfade. Der benannte
`CoreTerm`-Kalkül wird von `verum_kernel` geprüft; portierbare geschlossene
Zertifikate nutzen die kleinere Crate `verum_proof` (`verum-native/1`, duale
Substitutions- und Normalisierungs-durch-Auswertungs-Prüfer mit einer
Prozessgrenze über einen ausgelagerten Worker), und die explizit aktivierbare
exakte Quell-Elaboration nutzt `verum_source_proof`. Ein unabhängiges
Lean-Replay deckt ausgewählte portierbare Zertifikatsformen ab. Eine
erfolgreiche Prüfung in einer Repräsentation begründet keine Abdeckung der
übrigen.

### Prüf-APIs {#checking-apis}

| Einstiegspunkt | Rolle |
|---|---|
| `verum_proof::admission::replay` | Ein `verum-native/1` `Judgment` strikt dekodieren, strukturelle Schranken durchsetzen und Akzeptanz sowohl durch den Substitutions- als auch durch den NbE-Prüfer verlangen. |
| `verum_source_proof::replay` | Eine ausgewählte Quelldeklaration (`verum-source-pi-id/1` oder `verum-source-finite/1`) elaborieren, an `verum_proof` delegieren sowie SHA-256-Quell-Hashes und Spannen binden. |
| `infer` | Den Typ eines benannten `CoreTerm` aus seinem Kontext und seiner Axiom-Registry in `verum_kernel` inferieren. |
| `verify_full` | Zielbildung prüfen und den Beweistyp mit dem Ziel im induktionsfreien `CoreTerm`-Fragment vergleichen. |
| `infer_with_inductives` | Mit einer expliziten Registry induktiver Deklarationen inferieren. |
| `verify_with_inductives` | Zielbildung und einen Beweis gegen diese Registry prüfen. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Einen `SmtCertificate`-Umschlag und den vom Aufrufer gelieferten Pflicht-Hash validieren und anschließend opake Solver-Spuren mit `KernelError::UnsupportedSmtCertificate` zurückweisen. |

Die gewöhnliche induktive Elimination prüft die vollständige Zweigfamilie,
die Konstruktor-Eigentümerschaft, die Parameterinstanziierung sowie rekursive
Hypothesen. Konstruktoren tragen ihre besitzende Deklaration; eine lokale
Variable mit derselben Schreibweise ist kein Konstruktor. Rekursive Felder
stammen aus der Deklaration vor der Parametersubstitution. Geschachtelte
Rekursion erfordert strikte Positivität, die anhand der Definition des
Containers geprüft wird, statt sie aus seinem Namen abzuleiten.

Die Typkonversion bewahrt lexikalische Bindung und unterscheidet freie
Variablen von gebundenen. Typparameter und Konstruktorfelder müssen das
Universum der Deklaration respektieren. Das Deklarationsschema stellt
kein separates Universumsparameter-Teleskop für jeden Datentypparameter bereit.

Deklarationen werden vor der Aufnahme geprüft. Transparente Definitionen müssen
geschlossene, wohltypisierte Rümpfe zu ihren deklarierten Typen besitzen.
Wechselseitig abhängige induktive Typen werden atomar aufgenommen, nachdem
Feldtypen, Universumsschranken, Parameter-Gültigkeitsbereich und strikte
Positivität gegen jedes Mitglied der Gruppe geprüft wurden. Unbekannte Typnamen
sind Fehler. Registries bewahren Abhängigkeitsidentitäten und weisen eine
spätere Umgebung zurück, die eine Abhängigkeit durch eine andere Deklaration
desselben Namens ersetzt.

Die Quotientenelimination unterstützt relationserhaltende Abbildungen in einen
konstanten Ergebnistyp. `QuotElim` trägt einen expliziten `respect`-Beweis:
in Relation stehende Eingaben müssen gleiche Ausgaben liefern. Bildung,
Einführung, die Fallfunktion und dieser Beweis werden im Kernel geprüft. Ein
echt abhängiges Quotientenmotiv wird zurückgewiesen, da abhängige
Transportkohärenz außerhalb der unterstützten Kernel-Regeln liegt. Der gewöhnliche Transport prüft, dass der
Pfad Typen in Relation setzt und der Wert seinen Quelltyp bewohnt.

### Vertrauenswürdige Rechenbasis (TCB) {#trusted-computing-base}

Eine Beweisbehauptung hängt von dem tatsächlich aufgerufenen Prüfer, seiner
Implementierung und Laufzeitumgebung sowie allen über seinen Kontext oder seine
Axiom-Registry bereitgestellten Annahmen ab. Unabhängiges Replay fügt eine
gesonderte Prüfung nur genau für die Aussage und Zertifikatsrepräsentation
hinzu, die es akzeptiert. Der Rust-Compiler, gelinkte Abhängigkeiten und die
Ausführungsumgebung bleiben Teil der nativen Prüfgrenze.

Taktiken, Elaboration und Solver-Suche sind dazu bestimmt, Evidenz für die
Prüfung zu erzeugen. Ihre Ausgabe, ein Audit-Eintrag, ein
`VerificationVerdict::StructuralOnly`-Diagnosewert oder ein rekonstruierter
diagnostischer Beweisbaum stellt für sich genommen noch keine Beweisakzeptanz
dar. Siehe [Beweis-Ehrlichkeit](/de/docs/verification/proof-honesty) für die
Unterscheidung zwischen Evidenz und Audit-Metadaten.

### Aktuelle Einschränkungen {#current-limitations}

Höhere induktive Elimination wird zurückgewiesen, da die benannte Term-API
die erforderliche Pfadkohärenz-Evidenz nicht prüft. Ihre Deklarations- und
Signaturdaten dürfen nicht als akzeptierter höherer induktiver Beweis
interpretiert werden.

Der portierbare Zertifikatskalkül unterstützt induktive Deklarationen erster
Ordnung, zugehörige Konstruktoren, abhängige Induktion und transparente lokale
Definitionen. Seine Substitutions- und
Normalisierungs-durch-Auswertungs-Prüfer sowie der unabhängige
Lean-Referenzprüfer führen für dieses Fragment ein Replay durch. Direkt
rekursive Felder erhalten explizite Induktionshypothesen. Konstruktorfeldtypen
können von vorangehenden Feldern abhängen; die Konstruktion substituiert ihre
tatsächlichen Werte, und die Induktion bewahrt diese Abhängigkeiten beim
Einfügen rekursiver Hypothesen. Selbstreferenzen und Vorwärtsreferenzen in
Feldtypen werden zurückgewiesen. Indizierte Familien tragen ein geprüftes
Indexteleskop, Konstruktor-Ergebnisindizes und direkt rekursive Felder an
expliziten Indizes. Ihre Induktionsmotive quantifizieren sowohl über Indizes
als auch über Werte. Wechselseitig rekursive Gruppen sowie geschachtelte oder
funktionswertige Rekursion bleiben außerhalb dieses portierbaren Fragments.
Benannte Deklarationen müssen übersetzt und geprüft werden; sie werden nicht
automatisch zu portierbaren Zertifikaten. Allgemeine Elimination abhängiger
Records und Kontrollen mit veränderter Evidenz werden durch
`verification/certificates/check_dependent_constructors.py` per Replay geprüft.
Allgemeine Erhaltung indizierter Vektorlängen und Kontrollen fehlerhafter Indizes
werden durch `verification/certificates/check_indexed_induction.py` per Replay
geprüft.

Die Einführung abhängiger Paare nutzt die erwartete Familie: Für ein Ziel
`Σ(y : A). B(y)` verifiziert der Prüfer den ersten Wert zu `A` und den zweiten
zu `B(first)`. Dieser erwartete Typ propagiert durch Funktionen, Argumente,
Konstruktorfelder, Induktionszweige und Identitätselimination. Ein Zeuge, der
mit Evidenz über einen anderen Wert gepaart ist, wird zurückgewiesen. Die
portierbaren Substitutions- und Normalisierungs-durch-Auswertungs-Algorithmen
sowie das unabhängige Lean-Replay prüfen diese Regeln. Dies begründet weder
vollständige Prüfer-Korrektheit noch erweitert es die unterstützte Grammatik
induktiver Deklarationen.

Erwartete Familien erreichen Einführungen auch über transparente lokale
Definitionen, einschließlich Alias-Ketten und Verwendungen unterhalb späterer
Binder. Jede Definition wird vor der Verwendung geprüft, selbst wenn sie
ungenutzt bleibt. Dies verfeinert nicht den deklarierten Typ eines beliebigen
Funktionsergebnisses oder einer Kontextannahme: Diese behalten ihre
angegebenen Typen. Das Normalisieren eines ungeprüften Ausdrucks würde relevante
Verifikationspflichten auslöschen.

Der Lean-Referenzprüfer verwendet totale Operationen für Binder-Traversierung,
Substitution und treibstoffbegrenzte Weak-Head-Reduktion. Allgemeine Beweise
etablieren Traversierungs-Komposition, Aufhebung von Lifting/Lowering sowie
Substitution nach Einfügen eines frischen Binders, einschließlich
geschachtelter Datentypfelder. Diese Beweise betreffen die ausführbaren
Termoperationen; Typerhaltung, der vollständige Prüfalgorithmus und die
Entsprechung zur Rust-Implementierung bleiben eigenständige
Verifikationspflichten. Das Beweismodul ist `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` beweist die Gültigkeitsbereichserhaltung unter
Kontexterweiterung, Lifting und Substitution sowie dass jedes vom Referenzprüfer
akzeptierte Zertifikat einen geschlossenen Beweis und ein geschlossenes Ziel
besitzt. Die native Aufnahme und das unabhängige Replay prüfen den
Gültigkeitsbereich vor der Normalisierung. Der Gültigkeitsbereich stellt sicher,
dass Variablen gebunden sind; er begründet weder Typisierung noch logische
Korrektheit.

`VerumExternalReplay.ReductionScope` beweist, dass jede treibstoffbegrenzte
Weak-Head-Reduktion den Gültigkeitsbereich bewahrt, einschließlich
Konstruktorinduktion und abgebrochener Läufe.
`VerumExternalReplay.ReductionSemantics` verbindet jedes Auswertungsergebnis mit
einer endlichen Folge expliziter Beta-, Let-, Projektions-,
Identitätstransport- und Induktionsschritte. Die Regeln setzen die Korrektheit
des Auswerters nicht voraus. Treibstofferschöpfung kann einen reduzierbaren Term
zurücklassen, sodass Erreichbarkeit keine Normalität impliziert. Diese
Ergebnisse begründen keine Typerhaltung oder Entsprechung zum Rust-Prüfer.

Ausführungsrichtlinien-Zertifikate prüfen zudem bedingte Aktions- und
Fortsetzungsidentität, Erhaltung fremder Warteschlangen, Verweigerung von
Anrechnung nach Fehler oder Unwind sowie Quittungserhaltung über eine
Interpretation hinweg. Eine fehlgeschlagene Interpretation bleibt auch nach
späteren Transformationen unzulässig. Transportbestätigung und Anspruch auf
Ergebnisanrechnung sind getrennte Tatsachen. Dies sind allgemeine Gesetze des
expliziten Richtlinienmodells, geprüft zusammen mit Zurückweisungskontrollen für
veränderte Richtlinien; die Entsprechung zu Anwendungscode, affinem Verbrauch,
Adaptertreue und dauerhafter Zustellung bleiben eigenständige
Verpflichtungen. Der reproduzierbare Einstiegspunkt ist
`verification/certificates/check_dispatch_contract.py`.

Die Lokalität der Kandidatenunterstützung wird als gesonderter bedingter Vertrag
geprüft. Bei einem festen gültigen Kandidaten bewahrt das Erhalten von
Zugehörigkeit und Unterstützungszeugen auf einer nichtleeren zugelassenen
Domäne die Zulassung ebendieser Domäne. Zeit- und Ereignisunterstützung können
unterschiedliche Zeugen haben. Die Auswahl aus der berechtigten Menge behält die
Zugehörigkeit zum vollständigen Situationsuniversum bei; ein Identitätsvergleich
erfordert dieselbe Domäne und denselben Bewertungskontext. Diese Gesetze auf
Prädikatebene beweisen weder arithmetische Schwellenwerte, statistische
Konfidenz, Optimierer-Vollständigkeit noch Anwendungsentsprechung. Das Erweitern
des vollständigen Universums kann die Auswahlkosten verändern. Der
reproduzierbare Einstiegspunkt des Prüfers ist
`verification/certificates/check_candidate_locality.py`.

Allgemeine endliche Ausführung und Beobachtungserhaltung werden mithilfe dieses
Fragments geprüft. Die Aussage erfordert Schrittkommutation bei jeder
ausgeführten zulässigen Aktion und bewahrt besuchte Zustände, Terminierung sowie
Zurückweisungs-Nutzdaten. Sie begründet nicht Programmauswahl, Lernen,
tatsächliche externe Effekte oder die Entsprechung einer beliebigen
Implementierung zu diesen Prämissen. Siehe
[allgemeine Trace-Zertifikate](/de/docs/architecture/differential-lean-checker#general-trace-certificates).

Die retrospektive Initialisierung besitzt ein konstruktives Kriterium: Auf jeder
belegten Faser erreichbarer Historien hat der abgefragte Zustand genau dann
einen eindeutigen kompatiblen Wert, wenn die Abfrage auf dieser Faser konstant
ist. Für eine unerreichbare Diagnose ist kein Wert erforderlich. Verfeinerung
transportiert die gesamte Familie kompatibler Zustände, indem sie jeden
Historienzeugen beibehält; sie wählt keinen beliebigen Repräsentanten und setzt
den Zustand nicht auf einen Standardwert zurück. Diese Aussagen sind in
`VerumExternalReplay.DiagnosticFactorization` bewiesen und werden nativ über
`verification/certificates/check_diagnostic_fibres.py` per Replay geprüft. Das
Eindeutigkeitskriterium liefert selbst keinen ausführbaren
Rekonstruktionsalgorithmus.

Exakte Einschritt-Transporte komponieren ebenfalls: Wenn jede Einbettung mit
ihrer partiellen Ausführung über `Option.map` kommutiert, gilt dies auch für
ihre Komposition. Definiertheit wird bewahrt und reflektiert; Injektivität der
Komposition erfordert zusätzlich die Injektivität beider Einbettungen. Diese
bedingten Gesetze besitzen direkte Lean-Beweise in
`VerumExternalReplay.ExactTransports` und portierbares Replay über
`verification/certificates/check_exact_transports.py`. Sie verifizieren weder
eine Erwerbsgrammatik, einen Lerner, eine Implementierung noch empirische
Generalisierung.

Typisierte endliche Registerprogramme besitzen ein gesondertes strukturelles
Erhaltungstheorem in `VerumExternalReplay.TypedPrograms`. Kontextindizierte
Referenzen erlauben Eingaben und frühere Register, einschließlich gemeinsam
genutzter Zwischenergebnisse; heterogene Argumentlisten erzwingen die Signatur
jedes Primitivs. Die Übersetzung expandiert jedes Quellprimitiv in ein
endliches Zielprogramm mit Capture-vermeidender Substitution und
Fortsetzungsverknüpfung (Continuation Splicing). Bei exakter Primitiv- und
Literalentsprechung bewahrt das Theorem das gesamte `Option`-Ausführungsergebnis
für jede übersetzte Eingabe, einschließlich eines Fehlschlags bei einer
Instruktion, deren Ergebnis ungenutzt bleibt.

Quell- und Zielsorten können sich unterscheiden, und mehrere Quellsorten können
auf dieselbe Zielsorte abbilden. Register-Umbenennung bewahrt Positionen, und
expandierte Programme können Zwischensorten außerhalb des Bildes dieser
Abbildung verwenden. Definiertheit wird bewahrt und reflektiert; die Reflektion
eines bestimmten Ergebnisses erfordert zusätzlich eine injektive Wertübersetzung
für diese Ergebnissorte. Diese Aussagen decken reine deterministische partielle
Operationen und endliche strikte (eager) Programme ab. Sie begründen keine
Effekte, rekursive Ausführung, Ressourcenkosten oder Compiler-/Laufzeit-Entsprechung.
Replay und Kontrollen mit veränderten Beweisen sind über
`verification/external/lean/check_typed_programs.py` verfügbar.

`ProgramTotality` leitet exakte Erfolgsbedingungen aus dieser typisierten IR ab.
Ein Zertifikat liefert eine Eingabe-Vorbedingung und eine Ausgaberelation;
seine schwächste Vorbedingung gilt genau dann, wenn der bestehende Auswerter
einen Wert zurückgibt, der diese Relation erfüllt. Primitivdomänen-Beweise
komponieren mit Fortsetzungsverträgen und bewiesener Programmverknüpfung.
Dieselbe Bedingung gilt über die Absenkung endlichen Codes hinweg, sodass
ungenutzte fehlschlagende Aufrufe, unaufgelöste Operanden und fehlende
Aufrufziele nicht aus einem Totalitätsargument verschwinden können. Geschlossene
Bedingungen sind entscheidbar, wenn das Ausgabeprädikat entscheidbar ist. Diese
Gesetze decken endlichen strikten Code ab; native Ressourcenvervollständigung,
rekursive Ausführung und Branch/Fold-Entsprechung benötigen eigene Beweise.

Der native portierbare Kalkül prüft dasselbe allgemeine
Makroerhaltungsgesetz, einschließlich seiner Korollare zur Definiertheit und
zur injektiven Ergebnisreflektion. Kontextindizierte Referenzen, heterogene
Umgebungen, Substitution und Fortsetzungsverknüpfung sind gewöhnliche geprüfte
Definitionen. Umgebungen sind abgeleitete abhängige Produkte; die Beweise
nutzen strukturelle Induktion und Identitätstransport, ohne
Funktionsextensionalität vorauszusetzen. Sowohl native Algorithmen als auch der
unabhängige Lean-Replay-Prüfer validieren die erzeugten Zertifikate über
`verification/certificates/check_typed_programs.py`. Kontrollen mit veränderter
Evidenz weisen ausgelassene Entsprechungs- und Injektivitätsprämissen zurück.
Ausführungskontrollen decken zusammengeführte Quellsorten, reine
Ziel-Zwischensorten, ungenutzte fehlschlagende Instruktionen sowie
Register-Capture ab.

Das native Zertifikat quantifiziert über Sorten- und Wertträger des
Basisuniversums; das direkte Lean-Theorem erlaubt unabhängige
Universumsstufen. Dies sind Modellerhaltungsergebnisse. Die Entsprechung zur
quellsprachlichen Elaboration und zum tatsächlichen Compiler bzw. zur Laufzeit
bleibt eine eigenständige Verpflichtung. Ein benannter Zertifikatserzeuger ist
nicht der Verum-Quellsprachen-Elaborator.

Reine partielle Beobachter verwenden einen Anfangszustand, eine
Aktualisierungsoperation und eine separate Leseoperation. Das Replay stimmt auf
jeder endlichen geordneten Ereignishistorie mit dem Online-Fold überein.
Kommutation von Anfangszustand, Aktualisierung und Lesen impliziert exakte
Beobachtungserhaltung und Reflektion der Definiertheit; diese Transporte
komponieren. Produkte erfordern beide Komponenten: Ihre Aktualisierungs- und
Lesedomänen sind die Schnitte der jeweiligen Komponentendomänen. Ein
undefiniertes Lesen blockiert Zustandsaktualisierungen nicht stillschweigend, und
ein ausstehendes Produkt kann nicht nur die Ausgabe einer Komponente
zurückgeben.

Beobachter können sich die Aktualisierungsausführung teilen, wenn sie gleiche
Anfangszustände und extensional gleiche reine deterministische partielle
Aktualisierungen auf derselben geordneten Historie besitzen.
`VerumExternalReplay/SharedUpdates.lean` beweist, dass jedes separate Lesen
denselben resultierenden Zustand erhält. Eine fehlgeschlagene Aktualisierung
behält ihre erste Fehlerposition, den vorangehenden Zustand, das
Eingabeereignis und den Fehler bei; das Anhängen von Ereignissen kann diese
Zurückweisung weder löschen noch ersetzen. Gleiche Namen, Hashes oder
stichprobenartige Ausgaben begründen die Prämisse nicht, und verborgener
veränderlicher Host-Zustand macht sie ungültig. Diese Gesetze rechtfertigen die
Faktorisierung der Modellberechnung; native Eigentümerschaft, Scheduling und
Ressourcenkosten erfordern weiterhin unabhängige Entsprechungs-Evidenz.

`VerumExternalReplay/SealedAppend.lean` bindet geprüfte Anhänge-Evidenz an die
Quelle, die exakten Vorgänger- und Nachfolger-Historienidentitäten sowie die
vollständige Präfixlänge. Gleiche Inhalte unter verschiedenen Identitäten
erlauben keine Wiederverwendung. Fehlende Evidenz wählt den bestehenden Scan;
nicht übereinstimmende Evidenz weist die Grenze zurück. Induktion über
zusammenhängende akzeptierte Grenzen bewahrt die ursprüngliche Quelle und die
Ereignisse. Das Fortsetzen des bestehenden Aktualisierungsauswerters über das
exakte Suffix bewahrt sein Ergebnis, einschließlich der ersten Zurückweisung.
Diese Gesetze erfordern unveränderliche Historien und gesetzmäßige, stabile
Ereignisgleichheit; ein `Arc` beweist für sich allein keine der beiden Prämissen.
Natives Arbeits-Accounting und beibehaltene Eigentümerschaft bleiben gesonderte
Prüfungen.

`VerumExternalReplay/PersistentEvents.lean` verbindet unveränderliche
Chunk-Wälder mit geordneten Ereignislisten. Jeder Zweig muss seine exakte
Ereignisanzahl cachen, und die äußere Länge eines Schnappschusses muss gleich
der Summe über seine Wurzeln sein. Unter diesen Invarianten stimmen Baum- und
Schnappschuss-Lookup mit Listenindizierung überein, einschließlich der
Endgrenze. Geordnete Carry-Merges bewahren den Vorgänger gefolgt vom neuen
Suffix; abgeschlossene Anhängevorgänge bewahren alte Indizes und stellen
Suffix-Indizes am korrekten Offset bereit. Das Fortsetzen des gemeinsamen
Aktualisierungsauswerters bewahrt daher sein Ergebnis und die erste
Zurückweisung. Unterschiedliche Chunk-Größen und beibehaltene Forks verändern
die Ereignisfolge nicht. Die Bindung von Ereignisidentitäten an tatsächliche
Laufzeiteigentümer, die Prüfung nativer Übergänge und die Rechtfertigung von
Balance- oder Ressourcenschranken sind eigenständige Verpflichtungen. Diese
Repräsentationsgesetze ersetzen nicht die bezahlte Präfixgleichheitsprüfung.

`check_persistent_history_export.py` prüft eingefrorene native Anhängeoperationen
gegen diese Repräsentation und bewahrt exakte Schnappschuss-, Knoten- und
Eingabeeigentümer-Identitäten. Es prüft Arbeitszurückweisungen,
Veröffentlichungsreihenfolge, Indizierung und beibehaltene Eigentümeranzahlen;
gemeldete Speicherkapazitäten werden nur als untere Schranken geprüft. Fehlende
Lebenszyklusfelder oder unbekannte Schemata verweigern das Replay. Das
reichhaltigere Kantenschema prüft zudem zurückgegebene Anhängeeigentümer,
Poisoning nach einem Arbeitszähler-Unwind, Wiederholungsverhalten sowie
gemischte Vorwärts-/Rückwärts-Iteratorgrenzen. Labels vertreten keine
Eigentümeridentität; die Cursor-Lebensdauer folgt den aufgezeichneten Operationen.
Diese endlichen Exporte nutzen abstrakte Ursprünge und begründen weder
physische Laufzeiteigentümerschaft, beliebiges Panic-Verhalten noch
Korrektheit der gesamten Engine.

`check_periodic_routing_export.py` prüft eine separate native Projektion des
automatischen Routings: Jede physische Aktion erhält höchstens ihren einzigen
Erwerbs-Lease, periodische Grenzen bewahren den ausstehenden Eigentümer, und
eine erste Aufbewahrungszurückweisung bleibt bestehen (sticky). Abgerechnete
Quittungen müssen ihre tatsächlichen Bewilligungen erhalten und mit den
Ledger-Summen übereinstimmen. Unabhängige native Läufe decken Null-Anspruch,
einen pausierten Materialisierer und Kapazitätszurückweisung über mehrere
Aufbewahrungsfenster hinweg ab. Diese Läufe haben keine installierten
Bestandshalter (Incumbents); sie begründen weder Bestandsaufbewahrung noch
Schadensentscheidungen, verborgene VM-Eigentümerschaft oder ein universelles
Verfeinerungstheorem.

`VerumExternalReplay/ObservableLasso.lean` deckt eine autonome endliche
Zustandstrajektorie ab, die sich schließt, indem sie zu einem früheren Zustand
zurückkehrt. Für Zustände `0..n-1`, die bei `r` schließen, bewahrt die
chronologische Projektion `i mod p` jeden Übergang genau dann, wenn die positive
Periode `p` ein Teiler von `n-r` ist. Das Abgleichen des exakten Labels jedes
Zustands mit dem Label bei `i mod p` bewahrt dann alle endlichen Beobachtungen
durch das gemeinsame Ausführungsmodell. Ein unsichtbarer interner Transient ist
zulässig: Zustände `0,1,2,1,2,…` mit Labels `0,1,0` erzeugen den reinen
beobachtbaren Zyklus `0,1,0,1,…`.

Der kleinste gültige Kandidat ist die kleinste positive Periode des gesamten
unendlichen beobachtbaren Wortes. Umgekehrt impliziert jede positive reine
beobachtbare Periode, dass die rohe Zykluslänge ein gültiger Kandidat ist,
sodass die erschöpfende Zurückweisung der beschränkten Kandidatenfamilie die
Abwesenheit reiner Periodizität beweist. Der Beweis nutzt Periodizität unter
Resten und größten gemeinsamen Teilern; er schließt eine Periode nicht allein
aus einer endlichen Stichprobe. Eine beliebige nichtminimale beobachtbare
Periode muss die konkrete Zykluslänge nicht teilen. Die native Verwendung
erfordert einen vollständigen geschlossenen Träger, exakte unveränderliche
Labels und Entsprechung zur tatsächlichen Aktualisierungs- und Leseausführung.
Revisionsbindung und aktuelle Veröffentlichungseigentümerschaft sind zusätzliche
Verpflichtungen; diese Ergebnisse begründen weder die Periode einer physischen
Umgebung noch Erwerbseffizienz.

Die Beobachterkonstruktion spezialisiert das Theorem für typisierte Programme
auf beliebige heterogene Ereignis- und Leseabfrage-Eingabezeilen.
Register-Substitution repräsentiert explizite Eingabebindung, einschließlich
wiederholter oder umgeordneter Referenzen. Sowohl native Prüfer als auch
unabhängiges Lean-Replay validieren die vollständigen Zertifikate für
Beobachtererhaltung und Definiertheit typisierter Programme über
`verification/certificates/check_partial_observers.py`. Direkte Lean-Theoreme
und kausale Beweiskontrollen werden über
`verification/external/lean/check_partial_observers.py` geprüft. Die Erhaltung
besuchter Zustände nutzt ebenfalls das Ausführungsmodell konservativer
Verfeinerung wieder.

Jedes Theorem betrifft eine geordnete Historie ab ihrem deklarierten Ursprung.
Unabhängige Historien können nicht durch Addition ihrer Endzustände kombiniert
werden, und ein für einen Beobachter ausreichender Zustand muss keinen anderen
Beobachter unterstützen. Diese Ergebnisse setzen die angegebene reine
Primitiv- und Eingabeentsprechung voraus. Sie begründen keinen Lerner, keinen
konkreten Laufzeit-Adapter, keine physische Ereignisherkunft und keine
Ressourcenkosten. Semantische Undefiniertheit und erschöpfte Prüf- oder
Ausführungsbudgets sind verschieden.

Das unterstützte Beobachter-Exportformat kann gegen dieses Modell mit
`verification/external/lean/check_observer_export.py` geprüft werden. Die
Extraktion bewahrt endliche besessene Codebäume, lexikalische Aufrufe,
deklarierte Operandenarität, jede strikte (eager) Instruktion, explizite oder
Letztregister-Ausgabe sowie geordnete Eingabebindungen. Das Lowering verwendet
geprüfte Register-Substitution und Verknüpfung. Das konkrete semantische Modell
repräsentiert geprüfte 64-Bit-Arithmetik, abschneidendes Byte-Packing und exakte
Primitivzurückweisungen. Gelieferte Primitivzurückweisungs-Klassifikationen
werden explizit geprüft; eine Ressourcenzurückweisung kann nicht für
semantische Undefiniertheit eingesetzt werden.

Das operationale Modell bewahrt Haltepositionen, Präfixregister,
Dispatch-Anzahlen und strukturelles Arbeits-Accounting. Die Beobachter-Aufnahme
prüft Schnittstellen- und Eingabebreite, teilt das Dispatch-Kontingent zwischen
Lesen und Aktualisierungen auf und berechnet die Wurzelauswahl getrennt von der
Rumpfausführung. Das Theorem `execute_projection` in
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
beweist, dass jede endliche Ausführung, die abschließt oder semantisch
zurückgewiesen wird, dasselbe partielle Ergebnis wie das typisierte Lowering
liefert. Ein Budget-Stopp erlaubt keine Aussage über die Definiertheit der
reinen Berechnung.

Jede exportierte Gleichheit wird vom Lean-Kernel gegen einen privaten
Modellschnappschuss geprüft. Berichte bewahren die Beweisquellen, identifizieren
Modell-, Export- und Prüfer-Bytes und auditieren Theorem-Axiome. Ein
fehlgeschlagener Wiederholungslauf ersetzt ein früheres Urteil; nur ein
vollständiger Bericht mit `status: verified` begründet Akzeptanz. Tatsächliche
Beobachtungen können daher auf exakte Zurückweisungen und kumulative Arbeit
geprüft werden, einschließlich Fehlschlägen nach Abschluss eines Rumpfes.
Dieses Accounting modelliert den exportierten beschränkten Zähler und
64-Bit-Zähler mit gültigen Bindungen und erreichbaren Budgetzuständen. Es
begründet weder beliebiges Zählerverhalten, physische Zeit- oder
Speicherschranken, fremde Eigentümerschaft, Panic-Verhalten noch
Ereignisherkunft. Endliche Konformität unterscheidet sich von einem universellen
Beweis der fremden Laufzeit und vom nativen Verum-Zertifikats-Replay.

Das Lebenszyklusmodell in `VerumExternalReplay/ObserverOwnership.lean` prüft
die Instanzidentität vor der Zustandsidentität. Ein zurückgewiesener Commit
behält seine ursprüngliche Vorbereitung und lässt das Ziel unverändert. Eine
frische Zustandsallokation invalidiert frühere Vorbereitungen, selbst wenn ihr
Wert unverändert bleibt. Lesevorgänge behalten ihren unveränderlichen Schnitt
(Cut); ein Fork besitzt einen unabhängigen Instanzeigentümer. Diese
Identitäten mit lebenden Allokationen und privaten Konstruktoren zu verknüpfen,
ist eine explizite fremde Implementierungspflicht; das Modell begründet weder
affine Speichersicherheit noch Panic-Verhalten.

`VerumExternalReplay/ObserverInstallation.lean` prüft den semantischen
Installationspfad: Ein kompatibles Empfängerpräfix enthält keine Lücken und
wird vom Anfangszustand der Definition aus per Replay nachvollzogen.
Widersprüchliche beibehaltene Historie unter demselben Ursprung wird
zurückgewiesen. Strukturelle Zurückweisungsprüfungen bewahren die native
Reihenfolge: Ein ungültiger Schnitt geht Historienvergleichen voraus,
Trainingsvergleiche gehen frischen Vergleichen voraus, und der erste Konflikt
geht der ersten Lücke voraus. Schnitte sind relativ zur Geburt der
Eingabesprache im Journal; eine globale Ereignisposition kann diese relative
Länge nicht ersetzen. Zulassung, Ursprungstreue und Laufzeit-Ressourcenzurückweisungen
bleiben eigenständige Verpflichtungen.

`VerumExternalReplay/ExactNames.lean` beweist, dass eine nur anhängende
Tabelle exakter Schlüssel stabile, injektive Namen innerhalb eines gemeinsamen
Namensraums zuweist. Ein Schlüssel kann sowohl die vollständige Eingabe als auch
eine beliebige strukturierte Ausgabe enthalten. Bestehende Namen bleiben bei
Kapazitätsgrenze verfügbar; das Zurückweisen eines neuen Schlüssels erhält die
Tabelle. Forks müssen den Namensraum teilen, damit diese Garantien über Zweige
hinweg gelten. Unabhängige Tabellen können verschiedenen Schlüsseln dieselbe
Nummer zuweisen, sodass gleiche numerische Epochen-Labels allein keine
gemeinsame Eigentümerschaft begründen. Dies sind allgemeine Modellgesetze;
eingefrorene Implementierungsbeobachtungen werden gesondert geprüft.

`verification/external/lean/check_lifecycle_export.py` prüft den gesonderten
Lebenszyklusexport. Er bewahrt vollständige strukturierte Werte, typisierte
Quellidentitäten, geordnete Historien und beibehaltene
Allokationsidentitätsklassen. Wiederholte Eigentümer müssen ihre Definitionen
und unveränderlichen Nutzdaten beibehalten; neue Forks und Vorbereitungen
müssen frische Identitäten besitzen. Die Installation wird unabhängig vom
Empfängerpräfix per Replay geprüft. Namensprüfungen behalten die gemeinsame
Tabelle über Beobachtungen hinweg bei und prüfen Vergleichsgebühren sowie das
Zurückweisungsverhalten.

Ein fortsetzbarer Aufruf kann `Suspended` mit seiner Beobachterphase, dem
Grund der Arbeits- oder Dispatch-Zurückweisung, der kumulativen Dispatch-Anzahl
und dem expliziten Vorhandensein eines Zählerfehlers melden. Der
Lebenszyklusprüfer bewahrt dies als Ressourcenzurückweisung, ohne einen
Ausführungsbericht zu konstruieren. Er prüft die beobachtbare
Budget-Monotonie und begrenzt das Dispatch-Delta der aktuellen Bewilligung
durch die kumulative Aufrufanzahl. Diese Metadaten tragen nicht die
beibehaltenen Frames, Operanden oder Eigentümerschaften, die zum Fortsetzen
benötigt werden. Fortsetzungskorrektheit erfordert gesonderte
Zustandsübergangs-Evidenz; das Legacy-Replay abgeschlossener Ausführungen
begründet sie nicht.

`verification/external/lean/check_transfer_export.py` prüft übertragenen Code
gegen die ursprüngliche portierbare Karte und ihr deklariertes korreliertes
Initialisierer-/Aktualisierungs-/Lese-Tripel. Der exakte Scorer bewahrt das
vollständige eingefrorene Alphabet für jeden Kontext, einschließlich
unbeobachteter Ausgänge, und gruppiert Kinder nach vollständigen Lesewerten
innerhalb jedes Kontexts. Er prüft Kind-KT sowohl gegen Eltern-KT als auch gegen
empirische Eltern-Maximum-Likelihood unter Verwendung exakter Arithmetik sowie
strikter Auswahl- und Risikoschwellenwerte. Die Bestätigung vergleicht den
gemeinsamen Score mit dem Training und wendet die Schwellenwerte der
ursprünglichen Familie an; sie verlangt nicht, dass der reine Frisch-Score
unabhängig besteht. Ein installierter Empfänger muss Training erworben und
gemeinsame Validierung bestätigt haben; die korrekte Neuberechnung einer
negativen Entscheidung begründet keine Zulassung.

Installation und aktueller Zustand sind getrennte Replay-Grenzen. Der Prüfer
faltet das ursprüngliche Installationspräfix und die vollständige aktuelle
Historie gegen ihre jeweiligen beibehaltenen Schnitte, prüft unveränderliche
Präfixe sowie spätere Evidenz und weist einen Schnappschuss zurück, der mit der
falschen Historie gepaart ist. Veröffentlichung forkt den installierten
Beobachter, sodass sich der veröffentlichte Eigentümer vom beibehaltenen
Installationseigentümer unterscheidet. Ohne Übergangsbeobachtungen begründen
diese Prüfungen nur Endpunktwerte und Identitätstrennung. Wenn die
ursprüngliche native Spur bereitgestellt wird, folgt der Prüfer Aufhol-Commits,
dem Veröffentlichungs-Fork und Lesevorgängen in ihrer tatsächlichen Reihenfolge.
Jeder erfolgreiche Commit muss das nächste beibehaltene Historienereignis
konsumieren. Seine Vorher-/Nachher-Schnitte, vollständigen Werte und der
offengelegte Rumpf-Ausführungsbericht müssen mit dem unabhängigen Modell
übereinstimmen; fehlende Übergänge, wiederverwendete Identitäten und geänderte
Berichte werden zurückgewiesen.

Rumpfberichte werden mit ausreichender Modellarbeit per Replay geprüft. Sie
rekonstruieren nicht das native Arbeitsbudget und zertifizieren keine
Allokationskosten. Der Adapter begründet außerdem weder physische
Ereignisherkunft, zurückgewiesene oder unbeobachtete Übergänge, beliebige
Stoppzeit-Gültigkeit noch Eingangsgrenzen über ganze Buchstaben.

`VerumExternalReplay/RetainedExecution.lean` gibt der beibehaltenen VM
explizite Frames, lexikalische Gültigkeitsbereiche, Register, aufgelöste
Argumentpräfixe und Instruktionsphasen. Eine unveränderliche Quellsicht liefert
Dispatch, Operanden und ausgewählte Ausgabe jedes Gültigkeitsbereichs. Der
besessene Adapter für endlichen Code bewahrt diese Beobachtungen; das Auflösen
einer Instruktion kopiert nicht ihre umgebende Instruktionsliste. Atomare,
phasenweise und ungezählte Ausführung teilen dieselben Übergänge und dieselbe
Quellschnittstelle. `RetainedExecutionTrace.lean` beweist, dass abgeschlossene
Dienste vom selben Zustand und mit fester Semantik unabhängig von der
Zerlegung (Slicing) identische Endzustände und geordnete Callback-Ergebnisse
liefern. Es beweist zudem unveränderliche ursprüngliche Kontingente, monotonen
Verbrauch und exaktes Accounting über Bewilligungen hinweg. Zurückgewiesene
Versuche verbleiben in der Diensthistorie; verworfene unterdimensionierte atomare
Bewilligungen summieren sich nicht zu einer zugelassenen Instruktion. Dies sind
Modellgesetze; ihre Anwendung auf eine Implementierung erfordert ursprüngliche
Übergangsbeobachtungen und einen expliziten semantischen Adapter.

`VerumExternalReplay/WorkDrain.lean` liefert einen Terminierungs- und
Kompositionsvertrag für einen Dienst, der eine bestehende Arbeitsbewilligung
ausschöpft. Jeder fortlaufende Callback muss entweder die verbleibende Arbeit
verringern oder bei unveränderter Arbeit einen beibehaltenen Phasenrang
absenken. Bezahlte Schritte dürfen den Rang zurücksetzen; unbezahlte Übergaben
dürfen keinen Zyklus bilden. Ein Callback kann stattdessen explizit
unterbrechen (yield), seinen Zustand bewahren und die Kontrolle zurückgeben,
ohne Abschluss zu beanspruchen. Null-Bewilligungen rufen den Callback niemals
auf, und Unterbrechungen, abgeschlossene Ergebnisse sowie Zurückweisungen
behalten ihren exakten Zustand, die verbleibende Arbeit und geordnete Effekte.

`GuardedDrain.lean` konstruiert diesen Fortschrittsvertrag aus einem
Laufzeit-Guard. Ein ausstehender Callback, der Arbeit erhöht, wird
zurückgewiesen; einer, der keine Arbeit verbraucht und seinen Rang nicht
absenkt, unterbricht (yield). Der Guard behält allen Callback-Zustand, alle
Arbeit und Effekte bei und bewahrt bereits zurückgegebene bereite/zurückgewiesene
Ergebnisse. Er verbirgt keinen ungültigen Zähler durch Abschneiden seines
Wertes. Beschränktes Arbeits-Accounting erfordert daher weiterhin einen
monotonen Zähler. Eine bewiesene endliche Rangkodierung bewahrt den
lexikographischen Vergleich aus einer umgekehrten beschränkten Ordinalzahl,
Lebenszyklusstufe und lokaler Phase, ohne der nativen Implementierung Arithmetik
hinzuzufügen. Das Umkehren einer unbeschränkten Ordinalzahl würde nicht
dasselbe Terminierungsargument liefern.

Der Treiber verwendet den übergebenen Callback direkt, ohne beliebiges
Iterationslimit oder eine zusätzliche Gebühr für die äußere Schleife. Die
Beweise komponieren Callback-Invarianten, Accounting und Übergangsentsprechung
und weisen eine abgebrochene Ausführung zurück, die noch Arbeit und
ausstehenden Fortschritt besitzt. Die Anwendung dieses Vertrags auf einen
nativen Dienst erfordert Evidenz für seinen Fortschrittsrang und jeden
tatsächlichen Callback, einschließlich Ressourcenzurückweisungen. Gleiche
Endzähler oder ein Replay allein einer inneren Bewertungsschleife begründen
diese Entsprechung nicht. Der Vertrag beweist außerdem weder eine
Wall-Clock-Schranke noch Terminierung innerhalb fremder Callbacks.

`check_guarded_driver_export.py` prüft eingefrorene native Treiberbeobachtungen
gegen `GuardedDrainTrace.lean`: Jede Arbeitsbewilligung, jedes
Callback-Arbeits-/Rang-Paar und jedes explizite Yield oder jede Erschöpfung muss
dem Guard folgen und Kontinuität innerhalb seiner Bewilligung bewahren. Eine
Null-Bewilligung darf keinen Callback enthalten. Diese Prüfungen verwenden die
endlichen Ordinal-, Stufen- und Phasenbereiche der exportierten nativen
Repräsentation. Quell- und Binärherkunft müssen gesondert nachgewiesen werden.
Bereite und zurückgewiesene äußere Rückgaben folgen dem inspizierten
Quellzweig; das Paket beobachtet diese äußeren Rückgabewerte nicht gesondert.
Rangprojektionen lassen auch beibehaltene Transaktions-Nutzdaten aus, sodass
dieses Replay keine vollständige Empfänger- oder VM-Eigentümerschaft begründet.

`check_service_export.py` prüft tatsächliche Operationen innerhalb eines
beibehaltenen Dienstes: Validierungsabschluss, das bezahlte
Veröffentlichungs-Gate, Empfängervorbereitung und Installation. Jede
exportierte Operation muss an die vollständige Schnappschussprojektion ihres
Vorgängers anschließen. Der bestehende Treiberprüfer verifiziert
Arbeitsverbrauch, Phasenfortschritt und Stoppen; gesondert beobachtete äußere
Ergebnisse müssen mit der letzten Operation übereinstimmen. Null-Bewilligungen
enthalten keine Operationen, und sowohl Veröffentlichungsfehler als auch
blockierte Empfänger behalten ihre tatsächlichen Arbeits- und
Eigentümerschaftsfakten bei.

Der Adapter prüft Versuchs-, Definitions-, Veröffentlichungs-,
Signaturzulassungs- und installierte Ebenen-Identitäten innerhalb jeder Spur.
Physische Abstammung und Ordinalzahl bleiben während des Dienstes fest;
Installation erhöht die Ausgabe-Epoche und behält dabei die ursprüngliche
Quellbindung bei. Arc-Identitäten sind opake prozesslokale Labels, sodass
unabhängige Ausführungen durch eine bijektive Umbenennung innerhalb jeder Spur
verglichen werden. Das unterstützte Veröffentlichungsergebnis behält eine
Signatur bei, die auf ihre Quelle wartet. Die Schnappschüsse lassen
VM-Nutzdaten, Allokationszustand und andere Warteschlangeneinträge aus; diese
Prüfungen begründen die exportierte Kontroll- und Eigentümerschaftsentsprechung,
nicht vollständige VM-Verfeinerung, FIFO-Korrektheit oder Terminierung
innerhalb eines Callbacks.

`check_preaction_export.py` prüft die offengelegte Registrierungsgrenze. Ein
beibehaltener Prädiktor muss mit seinen Abfrage-/Ereignisallokationen
übereinstimmen, und der native aktuelle Schnappschuss-Guard muss mit der
Revision und den gelernten Score-Identitäten des Prädiktors übereinstimmen.
Geforkte Eigentümer bleiben verschieden, selbst wenn ihre Werte übereinstimmen.
`RetainedOwnership.lean` prüft jede Registrierung gegen ihre frühere Bindung:
Die beibehaltenen Stichproben-, Abfrage-, Ereignis- und Prädiktorallokationen
dürfen sich unter demselben Eigentümer-/Aufrufschlüssel nicht ändern. Eine
beobachtete Entfernung oder Ersetzung zieht diese Bindung zurück, die später
nicht wieder erscheinen kann. Diese Eigenschaften komponieren über die gesamte
akzeptierte Checkpoint-Sequenz, einschließlich Beobachtungen unbeteiligter
Eigentümer. Registrierte und späte Auswertungen werden mit früher beobachteten
Registrierungen und abgeschlossenen Aufrufidentitäten verglichen. Gelieferte
Aufruf-Checkpoints müssen dem Phasenmodell folgen: Abbruch und unbekannte
Zustellung können nicht zu einem Abschluss werden. Das Modell liefert einen
möglichen Übergangspfad zwischen Checkpoints; ausgelassene Zwischenphasen
werden nicht als Beobachtungen behandelt.

Der Adapter prüft außerdem, dass offengelegte Aufruf- und Zielzurückweisungen
die Laufzeit-, Registrierungs- und Empfängergrenze bewahren. Das native
Capture-Match-Prädikat bleibt eine Beobachtung: Dieses Paket legt seine
Slot-Gleichheits- und Präsenz-Eingaben nicht gesondert offen. Der private
Konstruktor der Registrierung verknüpft den Prädiktor mit seinem Schnappschuss;
die Prüfung der offengelegten Felder beweist weder diesen Konstruktor noch den
Allokator. Ausstehende Transaktions-Nutzdaten, Roster-Scheduling,
VM-Ausführung und Score-Arithmetik erfordern eigene Evidenz. Ein Phasen-Label
allein kann Eigentümerschaft über Vorhersage, Beobachtung und Lernen hinweg
nicht begründen.

`verification/external/lean/check_retained_execution_export.py` führt ein
Replay eingefrorener nativer Maschinenbeobachtungen gegen `RetainedNative.lean`
durch. Es prüft quellgebundene Frames, aufgelöste Operanden,
Callback-Reihenfolge, aktive Guards, Zulassungsreihenfolge, partielle
Arbeitsgebühren und konsumierende Berichte. Unterbrochene Primitivaufrufe
behalten ihr Poisoning und die berechnete Arbeit; für ein Unwind wird kein
Rückgabewert erfunden. Ganze und zerlegte (geslicte) Ausführungen müssen ihre
tatsächliche Quelle, Semantik und Eingabeautorität teilen, bevor ihre
Endzustände und Callback-Ströme verglichen werden.

`verification/external/lean/check_retained_invocation_export.py` erweitert diese
Grenze auf den umschließenden Aufruf. Es prüft beibehaltenen Schnitt und
Eingabe-Eigentümerschaft, bezahlte Bindungspräfixe, das unveränderliche
ursprüngliche Kontingent, Dispatch-Gebühren pro Dienst, Erhaltung eines
abgeschlossenen Rumpfes über verweigerte Ausgabearbeit hinweg sowie das
ausgewählte Lesen oder die vorbereitete Aktualisierung. Bindungs- und
Ausgabewerte werden unabhängig in Lean per Replay geprüft;
Allokationsidentitätsklassen und Zwischen-Wrapper-Schnappschüsse werden durch
das Extraktionsprotokoll geprüft. Keiner der beiden Prüfer authentifiziert den
Exporter oder beweist beliebige Callback-Reinheit, Allokationserfolg,
unbeobachtetes Installations- und Commit-Verhalten oder universelle native
Korrektheit.

`VerumExternalReplay/AffineService.lean` trennt beibehaltenes Eigentum, ein
konsumiertes Ergebnis und Poisoning. Seine generischen Gesetze beweisen, dass
konsumierte Wiederholungen das vorherige Ergebnis bewahren und weder Nutzdaten
ändern noch Effekte auslösen können; Poisoning hat Vorrang vor Konsum. Die
Fehlerklassifikation ist unabhängig von Eigentümerschaft: Ein terminaler
Ressourcenfehler konsumiert den Aufruf, während Aussetzung an einer
unveränderlichen ursprünglichen Grenze Zustand bewahrt, ohne weiteren
Fortschritt zu versprechen.

Der Aufruf-Adapter bewahrt den Endzustandsdefekt des ursprünglichen Schemas und
unterstützt explizit das korrigierte Schema. Korrigierte terminale
Wiederholungen behalten je nach Fall `AlreadyReturned`, `Undefined` oder
`Resource` ohne wiederholte Arbeit, Callbacks oder Veröffentlichung. Das Replay
bindet normale Rückgaben und Eintritts-Guards an das affine Lebenszyklusmodell.
Die bewahrten Beobachtungen testen Wiederholungen über den umschließenden
Aufruf; sie testen nicht den direkten Konsum-Guard des Aufrufs oder jede
Klassifikations- und Fortsetzbarkeitsprojektion. Diese Zweige benötigen eigene
native Beobachtungen. Das Bestehen dieser endlichen Replays setzt außerdem
keine Fehlschläge im breiteren Integrationslauf des Erzeugers außer Kraft.

`VerumExternalReplay/RetainedNames.lean` modelliert einen zugelassenen
Vergleich oder eine Einfügung in einem fortsetzbaren Exakt-Namens-Scan. Seine
Invariante für geprüfte Präfixe überlebt Anhängevorgänge an der gemeinsamen
Tabelle. Verweigerte Arbeit bewahrt den Cursor; erfolgreiche Benennung
projiziert auf den exakten Interner und bewahrt Injektivität über Zweige
hinweg. Dies erfordert denselben vollständigen Schlüssel und
Namensraum-Eigentümer, serialisierte Nur-Anhängen-Aktualisierungen, exakten
Vergleich und erfolgreiche Allokation. Es begründet keine Entsprechung zu
nativen Fortsetzungen ohne deren Zustandsbeobachtungen.

`verification/external/lean/check_retained_names_export.py` prüft einen
gesonderten Export nativer Benennungs-Cursor nach der Rumpfauswertung. Null-
und Ein-Einheits-Bewilligungen werden gegen den
Beibehaltener-Scan-Übergang geprüft. Der Export trägt die tatsächlichen Cursor-
und Eingabeeigentümer-Identitäten, vollständige Abfrage und ausgewählten Wert,
nativen Schnitt und cursor-eigenen Namensraum. Chronologische
Geschwister-Anhängevorgänge und Kapazitätsbewilligungen werden gegen dieselbe
Tabelle geprüft. Fehlende Schnappschüsse, substituierte Schlüssel und
unbeobachteter Fortschritt werden zurückgewiesen. Diese Grenze deckt Benennung
ab; sie verifiziert nicht die vorangehende VM-Auswertung und authentifiziert
keine exportierten Zeigeridentitäten. Die CI führt ein Replay der ursprünglichen
eingefrorenen nativen Cursor-Beobachtungen durch und weist veränderte
Eingabeeigentümerschaft, Scan-Positionen, Geschwisterergebnisse, gemeinsame
Tabellen und Kapazitätsgrenzen zurück. Die beibehaltene Abfrage muss außerdem
ihren tatsächlichen nativen Eingabeeigentümer und vollständigen Inhalt mit dem
Aufruf teilen, der den ausgewählten Wert erzeugt hat.

Der semantische Adapter für erworbene Beobachter modelliert geprüfte
64-Bit-Operationen, älteste-zuerst Ereignisspuren, Abfragen und strukturierte
Ergebnisse. Kapazität der Primitivspur ist eine Ressourcenzurückweisung;
fehlende Daten sind semantische Undefiniertheit. Synthetische Positivkontrollen
und Kontrollen mit verfälschtem Export validieren den Prüfer selbst. Die
Akzeptanz einer Implementierung erfordert, dass ihr tatsächlicher eingefrorener
Export und die aufgezeichneten Erzeugeridentitäten das Replay bestehen; jene
Kontrollen allein sind keine Laufzeitevidenz. Die Grenze schließt
Allokatorfehler, beliebige Zähler, 32-Bit-Ziele, Lernkorrektheit und
Standardaufnahme aus.

Adapterversionen sind explizit. `AcquiredV1` behält das Legacy-Ereignisformat
bei; `AcquiredV2` erfordert ein optionales `pose`-Feld an jedem Ereignis und
unterstützt `Unit`, `Zero`, `EmptyTrace`, `Identity`, `EventPose` und
`QueryPose`. Eine fehlende historische Pose erzeugt eine
Fehlende-Daten-Zurückweisung, während eine vorhandene Null ein Wert ist.
Unbekannte Versionen, Primitive, Felder und nicht unterstützte
Versionskombinationen werden zurückgewiesen; neue Felder werden niemals aus dem
aktuellen Live-Zustand abgeleitet.

`VerumExternalReplay/SensoryPort.lean` spezifiziert unveränderliche sensorische
Schnappschüsse als exakte Schema- und Rumpf-Bytes, die mit der Beobachtung
erfasst wurden. Port-Präsenz ist Teil der Schnittstellenidentität;
Nutzdateninhalte bleiben gewöhnliche Daten. Eine vorhandene leere Nutzlast
unterscheidet sich von einem abwesenden Port. Ereignis- und Abfrage-Lesevorgänge
legen dieselben erfassten Bytes offen, und ein gefälschtes Schnittstellen-Flag
kann fehlende Daten nicht herstellen. Das Modell unterstützt Byte-Länge und
indizierten Zugriff, ohne das Schema zu interpretieren oder Inhalt aus einem
kompakten Schlüssel wiederherzustellen.

Die Beweise bewahren erfasste Werte unter zukünftigen Historien-Anhängevorgängen
und etablieren Übereinstimmung zwischen Online-Aktualisierungen und Replay über
vollständige Ereignisse. Die Installation weist eine geänderte Nutzlast oder
Präsenz selbst dann zurück, wenn ältere skalare Felder übereinstimmen.
`verification/external/lean/check_sensory_export.py` führt ein Replay
eingefrorener nativer sensorischer Lebenszyklusexporte mit einer expliziten
`AcquiredV3`-Definition durch. Das Format verwendet `sensory: true` für einen
vorhandenen Quell-Port und ein Schema-/Rumpf-Objekt für eine erfasste Nutzlast;
abwesende Ports und Nutzlasten lassen das Feld weg. Explizites `false`, `null`,
Nicht-Byte-Werte und unbekannte Felder werden zurückgewiesen. Der Adapter
bewahrt gefälschte Schnittstellen-Metadaten, sodass das Modell die gemeldete
Fehlende-Daten-Zurückweisung reproduzieren muss. Legacy-Adapter behalten ihr
geschlossenes Vokabular.

Gemeinsame Exporte wählen denselben expliziten Adapter für Initialisierung,
strukturelle Grammatiken, materialisierte Programme, beibehaltene Zustände und
Historien-Replay. `AcquiredV3` unterstützt zudem gewöhnliche Ports ohne
sensorische Daten sowie das geprüfte `Succ`-Primitiv; die Deklaration von
`AcquiredV2` autorisiert dieses Primitiv nicht. Strukturelle und indizierte
Benennung können `declared_triples: null` tragen, aber eine nicht-null
Deklaration einer korrelierten Familie erfordert einen eigenen Adapter.
Unbekannte Felder bleiben Fehler.

Der Abschnitt zum physischen Replay trägt eine Definition und verknüpft mit der
ersten erfolgreichen Installation. Die Verifikation prüft das vollständige
installierte Historienpräfix, den Suffix-Fold vom installierten Zustand, den
vollständigen Fold vom Initialisierer sowie die Gleichheit des gemeldeten
Live-Zustands und des per Replay ermittelten semantischen Zustands.
Zurückweisungen geänderter Historie behalten die vollständige
Installationsanfrage bei. Wo der Export Vorher-/Nachher-Instanzschnitte weglässt,
liefert er keine Evidenz zur Live-Frame-Erhaltung. Werte des physischen Replays
haben keine gesonderten Eigentümerbezeichner; gleiche Nutzdaten begründen keine
nominale Identität. Eigentümerschaft wird über die Lebenszyklusoperationen
geprüft, die diese Bezeichner tatsächlich liefern. Diese endlichen Prüfungen
und universellen Modellgesetze begründen weder natives
Geräteerfassungs-Timing, Allokator-Eigentümerschaft noch Entsprechung für
beliebige native Ausführungen.

`VerumExternalReplay/SignatureCatalogues.lean` trennt unveränderliche
Signaturveröffentlichung von verbraucherspezifischer Auswahl von Initial-,
Aktualisierungs- und Leseaufrufen. Quellidentität und Ausführungssemantik müssen
übereinstimmen, bevor eine Phase einbezogen wird. Eine Port-Abweichung kann
Aktualisierung oder Lesen ausschließen, während der Initialisierer erhalten
bleibt. Universelle Projektionsgesetze bewahren die Reihenfolge sowie die
exakten Signatur- und Rumpfidentitäten; gleiche Versionsnummern oder gleiche
gedruckte Programme können nominale Eigentümer nicht ersetzen.

`verification/external/lean/check_signature_catalogue_export.py` führt ein
unabhängiges Replay der exportierten Katalogübergänge durch. Es prüft
Eltern-Traversierung, Phasenindizes, Rumpfidentität, Arität, bezahlte Arbeit,
Kapazitätszurückweisung und Konstruktor-Übergabe. Eine Fortsetzung muss an
einem beobachteten beibehaltenen Zustand unter derselben Quelle, Semantik und
denselben Ports beginnen; Kapazität darf bei Wiederholung steigen. Erfolgreiche
Übergabe erfordert einen vollständigen, ungenommenen Katalog und ändert nur
seinen genommenen Zustand. Allokationsfehler werden nicht als
Kapazitätszurückweisungen modelliert.

Der Replay-Bericht trennt geprüfte Katalogereignisse von ungeprüften
Veröffentlichungs-, Verknüpfungs-, Einreihungs-, Einfrier- und
Ausführungsereignissen. Seine endliche Evidenz begründet weder beliebige
VM-Ausführung noch empirische Zulassung. Der Export behält Signatur- und
Rumpfeigentümer bei, identifiziert jedoch nicht jede veränderliche
Bibliotheksinstanz nach Abschluss der Traversierung. Folglich können
übereinstimmende beibehaltene Zustandswerte keine Eigentümerschaft zwischen
verschiedenen Instanzen mit identischem Inhalt authentifizieren.

`VerumExternalReplay/SourceCalibration.lean` modelliert quelleneigene
Kalibrierung, beschränkte Vorabprüfungen und Eigentümerschaft vorbereiteter
Token. Seine Repräsentationsrelation vergleicht Unterstützungszugehörigkeit und
bewahrt dabei exakte Quell-, Revisions- und Eigentümer-Metadaten; sortierte
native Maps müssen nicht gleich einfügegeordneten Listen sein.

`verification/external/lean/check_source_calibration_export.py` prüft
eingefrorene Profilübergänge, typisierte Vorab-Zurückweisungen, unveränderliche
Deklarationsschnappschüsse und Dienst-Stottern (Stuttering). Sein versionierter
Kalibrierungsexport ergänzt vorausschauende Reservierungs-Ordinalzahlen und
Eröffnungszeilen-Identitäten. Das bestehende Reservierungsmodell prüft, dass die
Deklaration vor der Aufnahme die nächste Ordinalzahl verbraucht, dass
beibehaltene Versuche sie bewahren und dass physische Beobachtungen keinen
Blick (Look) allozieren oder erstatten. Eröffnungszeilen müssen der
eingefrorenen Kalibrierungsgrenze in Quellreihenfolge folgen. Das Legacy-Schema
bleibt strikt und liefert keine solche Evidenz. Dies sind Projektionen der
sichtbaren Eigentümer der Entdeckung; sie begründen weder ein globales
Risikoinventar, tatsächliche Allokationsidentität noch Zeilen-Nutzdatentreue.
Anfangszustände sind gelieferte Grenzen. Der Bericht weist fehlende
Schnittschicht-Projektionen, vorbereitete Token und Materialisierer-Spines
gesondert aus: Profilübereinstimmung allein kann Eigentümerschaft oder
Kausalität dieser Operationen nicht begründen. Logisches Arbeits-Accounting
beweist keine exakte Schnappschuss-Traversierung. Diese Prüfungen begründen
endliche Entsprechung für die angegebene Projektion, ohne die vollständige
Beobachter-Agenda oder statistische Gültigkeit zu beweisen.

`VerumExternalReplay/ActionCapture.lean` trennt die Ergebnisbeobachtung einer
Aktion von einer späteren wiederaufgenommenen Geburtsbeobachtung. Jede besitzt
unabhängige optionale Präsenz; fehlende Terminaldaten können nicht aus dem
aktuellen oder wiederaufgenommenen Zustand rekonstruiert werden. Eine
fehlgeschlagene Aktion darf ein Ergebnis nur liefern, wenn ihr Terminal zu
derselben Aktionsoperation gehört und Aktions-Gültigkeitsbereich besitzt. Der
ursprüngliche Fehlschlag, einschließlich seines Diagnosedetails, bleibt ein
Fehlschlag. Wiederaufgenommene Daten erfordern ein erfolgreiches
Terminalergebnis mit Wiederaufnahme; sie machen einen fehlgeschlagenen Neustart
nicht zu einem Erfolg.

Das vollständige semantische Ziel behält die beobachtete Ergebnisart und exakte
Schema-/Rumpf-Bytes bei. Der Wiederaufnahmestatus ist getrennt. Der
fortführende Nachfolger ist das Ergebnis für einen gewöhnlichen Schritt oder
eine Zurückweisung, die gesonderte Geburt für einen erfolgreichen Neustart und
abwesend nach einem Fehlschlag oder einem gestoppten Terminal. Ein
Nachfolger-Guard vergleicht zwei vorhandene Beobachtungen exakt. Das Bestehen
bei fehlenden Daten begründet keine Gleichheit und liefert keine fehlenden
Bytes.

Das Modell behält den Dispatch-Schnitt und die Vor-Aktions-Beobachtung getrennt
vom Abschluss bei. Es weist eine Anheftung für eine andere Aktion zurück und
leitet die Abfrage nur aus der beibehaltenen Anfrage ab. Das Starten eines
Aufrufs löscht seinen vorherigen Erfassungs-Slot, auch wenn sich der
Aktionswert wiederholt. Die Anfrage behält den vollständigen Aktionswert; eine
sensorische Abfrage nutzt einen explizit gelieferten Byte-Kodierer. Dies
begründet keine injektive Serialisierung beliebiger Aktionstypen.

`VerumExternalReplay/ActionTargetWire.lean` kodiert die Ergebnisart sowie beide
längenbegrenzten sensorischen Felder. Sein Dekodierer ist eine Linksinverse für
Felder, deren Längen in vorzeichenlose 64-Bit-Ganzzahlen passen, was beweist,
dass gleiche Kodierungen gleiche semantische Ziele implizieren. Jede
erfolgreiche Materialisierung dekodiert zum ursprünglichen Ziel und passt in die
explizite Gesamtbyte-Kapazität. Das vollständige Byte-Alphabet wird
unterstützt; leere Felder bleiben von abwesenden Beobachtungen verschieden.
Nativer Allokationserfolg ist eine eigenständige Verpflichtung.

`verification/external/lean/check_action_capture_export.py` führt ein Replay
eingefrorener, strukturierter Konstruktor- und Ausführungsbeobachtungen durch.
Es prüft Konstruktor-Akzeptanz oder die exakte Zurückweisung, jedes
zurückgegebene Erfassungsfeld, Zielbytes oder Fehlende-Daten-Zurückweisung, die
ausgelöste bytewertige Aktion, die beibehaltene sensorische Vor-Aktions-Abfrage
und die tatsächlichen Eingangsbytes. Fehlschlagphase, Kontext und Ursache werden
als Daten bewahrt. Der gemeinsame JSON-Loader weist doppelte Schlüssel und
Nicht-JSON-Zahlenkonstanten wie `NaN` und `Infinity` zurück, auch in Metadaten
außerhalb einer Modellprojektion. Der Dekodierer weist unbekannte Felder,
mehrdeutige Ergebnisse und Allokator-Kapazitätsbeobachtungen zurück, für die
dieser Export keine Evidenz liefert.

Diese endlichen Beobachtungen begründen weder natives Erfassungs-Timing,
gesetzmäßige Gleichheit für beliebige Aktionstypen, tatsächliches Löschen von
Slots, Nachfolger-Guard-Aufrufe noch physische Adaptertreue. Die
entsprechenden allgemeinen Modellgesetze bleiben von diesen
Implementierungspflichten abhängig. Weder das Wire-Format noch das Replay
begründen eine Entscheidungsregel über Prognosen oder Normalisierung über eine
erinnerte Teilmenge möglicher Ausgänge.

`verification/external/lean/check_joint_export.py` akzeptiert einen gesonderten
gemeinsamen Erzeuger-Export. Er berechnet den ursprünglichen Initialisierer und
Ausführungsbericht, den Empfänger-Präfixzustand, den Fork-Übergang und das
vollständige Replay neu. Er prüft die beibehaltene nominale
Definitionsquittung, die ursprüngliche Familien-/Index-/Blick-Konsistenz sowie
exakte Uniform- oder Kraft-Gebührenarithmetik unter Wahrung der deklarierten
Autorität des Kandidaten. Große native Ganzzahlen behalten ihre kanonische
Dezimalkodierung bei; sie werden niemals auf einen Gleitkomma- oder
maschinengroßen Rang gerundet. Strukturelle Codewörter und Metadaten des
Zulassungsprofils werden explizit beibehalten. Das ursprüngliche gemeinsame
Schema bewahrt diese Wörter, ohne eine Programmentsprechung zu behaupten. Das
Strukturzeugen-Schema enthält die tatsächlichen unveränderlichen Kataloge,
besessenen Adressen, nativ dekodierten Adressen und beide materialisierten
Programme. `VerumExternalReplay/StructuralNames.lean` berechnet Gamma-Längen-
und Festbreiten-Dekodierung, Kodierung und Materialisierung unabhängig neu.
Das Replay prüft vollständige Kataloge, Operanden-Gültigkeitsbereiche,
ausgewählte Wurzeln und erfasste Bibliotheken und bindet die Ergebnisse
anschließend an die erworbenen Initialisierer-, Aktualisierungs- und
Leseprogramme. Namen, die im selben unveränderlichen Katalog die Dekodierung
bestehen, besitzen eindeutige strukturelle Adressen. Diese Prüfungen beweisen
weder Aufzählungsindex-Entsprechung, Grammatik-Kardinalität, Kraft-Summierbarkeit,
exakte Audit-Zählerkosten, statistische Zulassung noch
Gleitkomma-Gebührenauswertung. Eine frische vertrauenswürdige Deklaration ist
eine neue Erzeugerprämisse, kein Beweis für Unabhängigkeit von früherer
Evidenz. Die CI führt außerdem ein Replay eines eingefrorenen nativen Exports
aus gewöhnlichem automatischem Erwerb durch und prüft seinen ursprünglichen
Initialisierer, die beibehaltene Autoritätsquittung, die Empfängerhistorie sowie
die Übereinstimmung zwischen Fork-, Live- und vollständigem Replay. Lange
Historien komponieren kernelgeprüfte Übergangsgleichheiten, ohne Beweisgrenzen
zu erweitern. Diese Evidenz deckt den identifizierten Erzeuger und exportierte
Beobachtungen ab; synthetische Kontrollen allein begründen keine native
Entsprechung, und gemeinsames Leseverhalten wird hier nicht exportiert.

`CompositionalFamily` beweist eine exakte Anzahl für einen duplikatfreien
endlichen Raum von Instruktionsalternativen, Operandenwahlen,
Kindprogramm-Namen und Ausgaberegistern. Eine Verzweigung (Branch) umfasst
beide Kindfamilien; ein Fold umfasst seine vollständige Rumpffamilie. Anzahlen
verwenden Produkte und Summen, ohne jeden Namen aufzuzählen. Abhängigkeiten
müssen ihrer Elterndeklaration vorausgehen, und wiederholte Eigentümer,
fehlende Kinder sowie inkompatible Rumpfbreiten werden zurückgewiesen. Die
hinzugefügte Verzweigungsbedingung muss selbst dann in die native
Eingabeindex-Breite passen, wenn eine Kindfamilie leer ist. Vor der Projektion
von Aritäten verifiziert ein generischer geprüfter Konstruktor eindeutige
Primitividentitäten, eindeutige Literalwerte und eine nichtleere Menge von
Instruktionsalternativen. Seine Spezifikation beweist sowohl Akzeptanz- als
auch Zurückweisungsbedingungen. Verschiedene Primitive dürfen dieselbe Arität
teilen; erfasste Aufrufe bleiben selbst dann verschiedene Alternativen, wenn
ihre Rümpfe gleich sind, was dem nativen Deklarationsvertrag entspricht.
`check_compositional_census.py` prüft diesen Deklarationszensus und den
Uniform-Nenner für bezahlte Blicke (Paid-Look) gegen einen eingefrorenen
nativen Erwerbsexport. Sein Quell-Codec bewahrt die Primitividentitäten des
Erzeugers sowie vollständige Bit-/Sequenzwerte und validiert die Struktur
erfasster Programme. Andere Primitiv- und Wertvokabulare erfordern ihren
eigenen quellgebundenen Codec. Diese Prüfungen begründen weder, dass erfasste
Programme erfolgreich ausgeführt werden, noch die Abbildung von nativen
Aufzählungsindizes auf Codewörter, die Korrektheit des Wort-Codecs,
Branch/Fold-VM-Ausführung, Ressourcenschranken oder Erwerbsqualität. Jene
erfordern gesonderte Entsprechungs-Evidenz.

`DeclarationCoverage` beweist die Abdeckung endlicher lexikalischer
Programmbäume über einem festen, validierten Primitiv- und Literalalphabet. Es
berechnet getrennte Schranken für Instruktionen pro Rumpf, Verschachtelungstiefe
und Kind-Eingabebreite. Jeder wohlgeformte Baum gehört unter allen Schranken,
die diese Anforderungen erfüllen, zur geschichteten Deklarationsfamilie. Beide
Verzweigungsrümpfe werden unabhängig aus ihrem gemeinsamen Kindkatalog gewählt;
Folds erfordern Akkumulator- und Element-Ports. Die Zugehörigkeitsprüfung
bewahrt Operanden-Gültigkeitsbereiche, nichtleere Rümpfe, ausgewählte Ausgaben
und exakte Kindbreiten, und ihr Korrektheitstheorem schließt fehlerhaft
geformte Bäume aus. Dieses Theorem betrifft das mathematische
Deklarationsschema. Native Konstruktor-Überlaufprüfungen, Aufbewahrungs- und
Allokationslimits, Bibliotheksindex-Umbenennung und -Materialisierung,
Cursor-Übergänge und Scheduler-Fortschritt erfordern gesonderte
Entsprechungsbeweise. Das Erhöhen mathematischer Schranken beweist nicht, dass
eine endliche Maschine die resultierende Deklaration konstruieren oder
durchsuchen kann.

Die beibehaltenen nativen Lebenszyklus-Fixtures testen fremde und veraltete
Commit-Zurückweisungen, erfolgreichen Commit, beibehaltene und aktuelle
Lesevorgänge, Empfängerinstallation und -Replay, strukturelle
Installationsfehler sowie exakte Benennung über Forks hinweg. Sie prüfen
außerdem kanonische Budgeterschöpfung und erworbene Spurkapazität über die
tatsächliche Laufzeit-Zurückweisungsgrenze hinweg. Die CI führt ein Replay
dieser Beobachtungen gegen das Modell durch und weist Mutationen zurück, die
die falschen Zurückweisungsklassifikationen wiederherstellen. Diese Akzeptanz
gehört zum identifizierten eingefrorenen Erzeuger; spätere Quelländerungen
erfordern neue Evidenz, und unzusammenhängende native Regressionsfehlschläge
bleiben getrennt.

`verification/external/lean/check_physical_read_export.py` führt ein Replay
beibehaltener nativer Lesevorgänge und Commits an gemessenen physischen Grenzen
durch. Es prüft den chronologischen Eigentümer und Schnitt, vollständige
Abfrage-/Aktualisierungsergebnisse und Ausführungsberichte, vorherige
Ereignis-Ports, Namensraumübergänge sowie terminales Tabellenverhalten.
Hypothetische Abfragen werden als Abfragen geprüft; physische Entsprechung
erfordert zusätzlich ein Lesen, dessen vollständige Ports und Name mit dem
gemessenen Vorgänger- oder Nachfolgezustand übereinstimmen. Der rohe
`Next`-Schlüssel des Korpus und der erworbene Übergangstabellen-Name werden
gesondert geprüft. Ein `End`-Ergebnis darf keinen Tabellennachfolger haben,
selbst wenn die Laufzeit bereits eine weitere Episode wiederaufgenommen hat.

Die CI bewahrt die vollständigen eingefrorenen Nachfolger- und
Terminalbeobachtungen in verlustfrei komprimierten Fixtures auf. Ihre Herkunft
zeichnet den ursprünglichen Export, kompaktes JSON, die Erzeuger-Binärdatei und
Quell-Hashes auf. Lange Spur-Fakten werden aus den vollständigen Ereignislisten
bewiesen, einmalig in einem privaten Modellschnappschuss kompiliert und durch
beschränkte Behauptungspakete importiert; jedes erzeugte Theorem erhält
dasselbe Axiom-Audit.

Das Schema `synarc-physical-observer-read-v2` erfordert explizite
Unterpräfix-Metadaten. Der aktuelle Prüfer akzeptiert eine beobachtete erste
Ebene ohne untere Ebenen oder Stufenwörterbuch, prüft, dass die Ebene existiert
und die Basiseingabe-Epoche verwendet, und beweist, dass jede Abfrage- und
Aktualisierungseingabe gleich ihrer Rohbeobachtung ist. Nichtleere Präfixe
erfordern zusätzliche Projektionsevidenz und werden zurückgewiesen. Das
Legacy-Schema akzeptiert diese neuen Felder nicht und leitet ihre Werte nicht
ab. Jede auf einen eingefrorenen Export angewendete Schemakorrektur zeichnet
sowohl ursprüngliche als auch abgeleitete Hashes auf und bewahrt jede
Beobachtung.

Die Ergebnisabfrage des identifizierten eingefrorenen Erzeugers stimmt mit der
vollständigen Stichprobenidentität, Epoche, Zeit und dem Ereignis überein und
weist mehrere passende Datensätze zurück. Dies ist ein Audit des festgeschriebenen
Erzeuger-Quelltexts, getrennt vom Kernel-Replay seiner exportierten
Beobachtungen. Das endliche Replay begründet weder ursprüngliche
Arbeitsbudget-Zulassung, allgemeine Unterpräfix-Projektionstreue, beliebige
Welttreue noch Außerdienststellung (Retirement). Spätere Erzeugeränderungen
erfordern ein neues eingefrorenes Replay; das Bestehen dieser Beobachtungen
impliziert nicht, dass unzusammenhängende native Regressionen bestehen.

`VerumExternalReplay/ObserverRetirement.lean` spezifiziert die bedingte
Außerdienststellung (Retirement) eines partiellen erworbenen Beobachters. Nur
eine Quittung über semantische Undefiniertheit, die der aktuellen Instanz und
dem aktuellen Schnitt gehört, kann den fehlschlagenden Beobachter und sein
abhängiges Suffix entfernen. Das vorherige Vokabular und die vorherige Epoche
werden wiederhergestellt, während das überlebende Präfix seine aktuellen
Beobachterzustände behält. Die Quittungsspeicherung ist beschränkt, und
Wiederholungen verbrauchen ein gemeinsames, streng abnehmendes Arbeitskontingent.

Die Außerdienststellung bewahrt die vollständige ihr übergebene physische
Aufzeichnung. Vor einer Aktion unterstützt dies das erneute Versuchen von
Auswahl und Vorbereitung, wenn die vorherige Sprache sie innerhalb des
verbleibenden Budgets noch zulässt. Nach einer Aktion muss die gelieferte
Aufzeichnung bereits die festgeschriebene Aktion und das Ergebnis enthalten.
Fortsetzung erzeugt nur dann eine Kante, wenn der ursprüngliche Schnitt exakt
auf die wiederhergestellte Epoche projiziert und der nächste Wert durch die
überlebenden festgeschriebenen Beobachter definiert ist. Ressourcenerschöpfung
und Fremdquellen-Zurückweisung stellen keine semantischen Gegenbeispiele dar.
Dies sind bedingte Modellgesetze: treue Quittungen, atomare native Übergänge,
physische Aufzeichnungen und tatsächliches Arbeits-Accounting erfordern
eingefrorene Implementierungsevidenz. Modellkontrollen allein begründen diese
Entsprechung nicht.

`check_retirement_export.py` prüft den Grenzvertrag
`synarc-observer-retirement-v1`. Sein Erzeuger muss unabhängig einen
Schnappschuss vom Eintritt in den Live-Versuch, vom Punkt unmittelbar vor der
ersten Repräsentationsmutation und vom Austritt erstellen. Der
Precommit-Schnappschuss enthält daher alle vorangehenden Aktualisierungen an
überlebenden unteren Beobachtern. Sowohl erfolgreiche Quittungen als auch
Ressourcenzurückweisungen werden mit diesen Beobachtungen verglichen; eine
Quittung kann keine eigene Vorher-/Nachher-Evidenz liefern. Der Prüfer führt
ein Replay des typisierten `Undefined`-Ergebnisses durch, vergleicht
tatsächliche Instanz-/Zustandsidentitäten und physische Ports, bewahrt das
aktuelle Präfix und das festgeschriebene Ergebnis und prüft das vollständige
Nur-Anhängen-Journal mit gewichteten Slot-Gebühren. Arbeit, die vor einer
späteren Zurückweisung verbraucht wurde, bleibt verbraucht. Das Modell verwendet
die Journallänge als seine logische Revision; gesonderte Vergleiche prüfen
native Schnittidentität. Native Abdeckung wird getrennt für `BeforeAct`,
`AfterAct` und nichtleere überlebende Präfixe gemeldet. Die CI bewahrt einen
eingefrorenen nativen Export auf, der beide Aktionsgrenzen,
Ressourcenzurückweisungen und einen fortgeschrittenen überlebenden unteren
Beobachter abdeckt. Seine ursprünglichen Bytes werden gegen das Modell per
Replay geprüft, einschließlich unabhängiger Precommit-Schnitte. Synthetische
Mutationen prüfen das Zurückweisungsverhalten. Diese endliche Evidenz begründet
weder Korrektheit für beliebige Ausführungen noch ersetzt sie die Prüfung der
Schnappschuss-Hooks des Erzeugers.

`VerumExternalReplay/CommonDescriptionCost.lean` beweist das exakte
Rangfolgengesetz für einen festen Korpus und eine feste
Kodierungsinterpretation: Das Minimieren der vollständigen Beschreibungskosten
ist äquivalent zum Maximieren des gemeinsamen Kodierungsgewinns abzüglich der
eigenen Namensgebühr des Kandidaten. Nicht ausgewählte Kontextkosten kürzen sich
nur heraus, wenn sie unverändert bleiben; Domänen- und Namensgebühren bleiben
zahlbar. Der Beweis verwendet eine exakte geordnete additive Gruppe, keine
Gleitkomma-Reassoziation. Korrekte Logarithmusauswertung, gemeinsame Korpus- und
Alphabetidentitäten, Zulassungsevidenz und native Bewertungsentsprechung
bleiben eigenständige Verpflichtungen.

`VerumExternalReplay/EnumerableMass.lean` spezifiziert eine exakte Zuweisung
für eine abzählbare Familie, ohne deren Gesamtkardinalität zu benötigen. Ein
Restmasse-Ledger begrenzt jede endliche Partialsumme; unabhängig bezahlte
Blickgewichte betragen `1 / ((j + 1) * (j + 2))`. Das Kombinieren von Programm-
und Blickmasse bewahrt diese Schranke. Für einen Präfixnamen der Länge `L`
beträgt die zugewiesene Masse exakt `1 / (2^L * (j + 1) * (j + 2))`. Ungültige
oder ungenutzte Wörter verteilen ihre Masse nicht um, und wiederholte Messungen
erfordern verschiedene bezahlte Blicknamen.

Das Arithmetikmodell in `VerumExternalReplay/ExactMass.lean` verwendet positive
ganzzahlige Nenner und exakte Kreuzmultiplikation. Codec-Komposition bewahrt
sowohl dekodierte Werte als auch ungelesene Suffixe. Ein gesonderter
Aufzählungszeuge liefert einen stabilen Index für jeden Code, exakte
Dekodierung und endliche kumulative Arbeit, um ihn mit wachsendem Budget zu
erreichen. Positive Masse allein beweist kein faires Scheduling. Das
Kodiergesetz auf Schnittstellenebene ist eine Prämisse. Konkrete native
Beweiszertifikate in
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
leiten suffixerhaltende Dekodierung und Präfixfreiheit für binäre Analysebäume
mit expliziter Zurückweisung ab, einschließlich Festbreitenfeldern,
zurückgewiesenen Ordinallücken, Gamma-Grenzen und wertabhängigen
Fortsetzungsbäumen. Sie leiten Kraft-Subwahrscheinlichkeit, exakte
unverbrauchte Gamma-Masse, konkatenierte Wortpreise sowie die endliche Summe
und den Schwanz (Tail) der bezahlten Blicke ab. Dieselben Beweisterme werden
unabhängig in Lean mit leeren Axiom-Listen geprüft. Dies sind portierbare
Zertifikate, keine zusätzlichen Verum-Quellbeweistaktiken und keine allgemeine
Rust-Übersetzung.

Für einen ausgegebenen Gamma-/Opcode-Header und beliebigen Rest beweisen die
Zertifikate die exakte Länge `1 + opcodeWidth + 2*high + restLength`. Ihr
obligatorisches Minimum liefert eine optimistische dyadische Preisschranke. Das
vollständig ausgegebene Wort bestimmt weiterhin die Gebühr des Kandidaten; die
Header-Schranke kann diese Gebühr nicht ersetzen.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
führt ein Replay vollständiger eingefrorener nativer Kataloge, Codewörter und
materialisierter Rümpfe gegen einen unabhängigen strukturellen Parser durch. Es
prüft lexikalische Branch/Fold-Kindreihenfolge, rekursive
Vorfahren-/Mitglied-/Aritätsfelder, beliebige ungelesene Suffixe und exakte
Preise. Berichte unterscheiden tatsächlich ausgewählte Kontrollen von
ungenutzten Katalogeinträgen sowie gemeinsame Kandidatenquittungen von
eigenständigen aufgezählten Komponenten. Das Ändern eines Eigentümers, einer
Kindreihenfolge, eines Rumpfes, eines Wortes, einer rekursiven Kante oder eines
Preises wird zurückgewiesen. Native Arbeitsbeobachtungen werden auf
Arithmetik- und Kontingentkonsistenz geprüft; dies ist kein allgemeines
Kostentheorem oder Beweis physischer Zeigereigentümerschaft.

Die universellen Codegesetze und endlichen nativen Beobachtungen haben
unterschiedliche Geltungsbereiche. Allgemeine Entsprechung zwischen dem
Rust-Codec und seinem Modell, erschöpfende Traversierung, rekursive
VM-Ausführung, native Eröffnungsschranken-Integration und statistische
Kalibrierung bleiben eigenständige Verpflichtungen. Das Präfixprotokoll
interpretiert beibehaltene endlich-uniforme Namen nicht um.

[Klassifizierte Ereignismasse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
begrenzt eine Zielwahrscheinlichkeit anhand disjunkter Mengen korrekt
klassifizierter abgeschlossener Ausgänge: Der untere Endpunkt ist die Masse, von
der bekannt ist, dass sie das Ziel erfüllt; der obere Endpunkt ist eins minus
die Masse, von der bekannt ist, dass sie es nicht erfüllt. Unbekannte,
fehlerhaft geformte, unbesuchte oder nicht terminierende Arbeit rechtfertigt
keine Renormierung dieser Massen. Das exakte rationale Modell lässt jede
Zielvervollständigung außerhalb des Trägers zu, die in das verbleibende
Massebudget passt. Das Hinzufügen von Klassifizierungsevidenz oder frischen
eindeutigen Namen bei unveränderten alten Gewichten verengt das Intervall. Ein
unterer Endpunkt strikt oberhalb des oberen Endpunkts einer anderen Aktion
begründet eine strikte Einschritt-Rangfolge.

[Partielle STOP/BIT-Prozesse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
liefern Gewichte abgeschlossener Ereignisse für kausale binäre Kerne, deren
ausgehende Masse höchstens eins beträgt. Eine eingefrorene KT-Bank mit einem
partiellen Selektor ist ein solcher Kern: Undefinierte Auswahlen tragen null
bei, ohne die verbleibenden Pfade zu bedingen. Jeder endliche Schnitt zählt
vollständige Blöcke gefolgt von einem abschließenden STOP auf, besitzt
eindeutige Namen und eine Gesamtmasse von höchstens eins und gewinnt monoton
an Masse, wenn der Schnitt wächst. Feste positive Blockbreite macht
abgeflachte Wire-Namen injektiv. Diese Gewichte können direkt in die Gesetze
klassifizierter Ereignisse eingespeist werden. Das Abbilden nativer
Zurückweisung oder Nichtterminierung auf eine undefinierte Auswahl, treues
Parsen und Selektorreinheit erfordern weiterhin Implementierungsentsprechung;
das Theorem begründet weder fast sichere Terminierung noch ein ausführbares
Entscheidungsverfahren für Divergenz.

Dies sind wiederverwendbare Lean-Modellgesetze. Gewichte abgeschlossener
Ereignisse, treue und reine Klassifizierungs-Callbacks sowie die Entsprechung
zwischen einer gelernten Prognose und physischer Dynamik bleiben Prämissen.
Präfix-Suchschranken können keine Masse abgeschlossener Ereignisse liefern.
Unendliche-Maß-Semantik und native Implementierungsentsprechung erfordern
gesonderte Beweise.

`VerumExternalReplay/CanonicalProduct.lean` beweist, wann ein exaktes
rationales Produkt nach Kreuzkürzung einen zweiten Normalisierungsdurchlauf
auslassen kann. Beide Eingaben müssen bereits teilerfremde Zähler und Nenner
besitzen; das resultierende Paar gleicht dann exakt dem vollständig
normalisierten gewöhnlichen Produkt. Null-Zähler werden unterstützt, während
Division einen positiven Divisor erfordert. Ein von einem Akkumulator
getragener kanonischer Zeuge bewahrt diese Invariante über Produkte hinweg. Rohe
Brüche können diesen Zeugen nicht ohne Normalisierung oder Beweis erwerben.
Strikte Vergleiche behalten ihr exaktes Ergebnis bei. Das Modell beweist
außerdem Terminierung und Korrektheit exakter euklidischer Restreduktion,
einschließlich anfänglicher Operandensortierung und des Einheits-Schnellpfads.
Die Anwendung dieser Gesetze auf einen nativen Arithmetik-Helfer erfordert
weiterhin die Prüfung seiner Konstruktoren, Mutationsgrenzen und seines
Fehlerverhaltens; das arithmetische Theorem allein liefert keine
Ausführungszeitschranke.

`VerumExternalReplay/AdditiveTraversal.lean` beweist erschöpfende Produktsuche
nach der Summe der Komponenten-Kosten. Jede Kostenschicht muss endlich sein,
keine Duplikate enthalten und ihre Zugehörigkeit exakt beschreiben. Jedes
zugelassene Tupel gehört dann zu genau einem Bucket und wird in einem endlichen
Präfix erreicht, selbst bei unendlichen Trägern. Endliche Träger dürfen
unterschiedliche Größen haben oder leer sein. Eine dyadische Instanz hält
Ordinalzahl null allein und gruppiert positive Ordinalzahlen in
`[2^(e-1), 2^e)`; Abschneiden bewahrt die ursprünglichen Komponentenwerte. Die
Traversierungsposition ist kein Ersatz für einen bestehenden Namen oder eine
Wahrscheinlichkeitszuweisung. Dies sind Aufzählungsgarantien, keine Schranken
für native Ausführungszeit oder Arbeit; eine fortsetzbare Implementierung muss
ihren Cursor und ihre Herkunft gesondert bewahren.

`VerumExternalReplay/RectangularNames.lean` bewahrt ursprüngliche Namen, wenn
ein endliches rechteckiges Produkt seine Bedienreihenfolge ändert. Die maximale
Komponentenkoordinate wählt eine Schale; abgeschnittene Boxgrößen und eine
explizite Gleichstandsordnung definieren den ursprünglichen Rang.
Binärsuch-Dekodierung und Rangberechnung sind auf ihren gültigen Domänen
Inversen zueinander, und verschiedene gültige Tupel besitzen verschiedene Namen.
Namen außerhalb des Bereichs und leere Produkte werden zurückgewiesen. Die
Beweise verwenden unbeschränkte natürliche Zahlen; Maschinenwort-Implementierungen
erfordern zusätzlich darstellbare Zwischenarithmetik. Ein Bedienzähler kann
keinen ursprünglichen Namen ersetzen, und der nächste Name eines Cursors
identifiziert keinen bereits beibehaltenen Materialisierer.
Laufzeiteigentümerschaft und Pausenentsprechung erfordern gesonderte Evidenz.

`VerumExternalReplay/ExactCardinality.lean` beweist die Erhaltung endlicher
struktureller Anzahlen, wenn abgeschlossene Ergebnisse nach unveränderlicher
Eigentümeridentität memoisiert werden. Ein abnehmender Abhängigkeitsrang
konstruiert die eindeutige Anzahl für einen azyklischen Deklarationsgraphen.
Wiederholte Referenzen tragen weiterhin unabhängige Auswahlfaktoren bei: Eine
Verzweigung, die dasselbe Kind zweimal verwendet, trägt das Quadrat seiner
Anzahl bei. Gleiche Anzahlen machen verschiedene Eigentümer nicht
austauschbar.

Operandenpools umfassen Eingaben, Literale und frühere Register. Das Beschneiden
einer Alternative mit positiver Arität erfordert einen leeren Operandenpool an
jeder repräsentierten Position; nullstellige Alternativen behalten ihr einziges
leeres Operanden-Tupel. Leere Kindsprachen liefern null ohne Memo-Eintrag.
Veröffentlichung legt nur eine abgeschlossene Anzahl offen, und Induktion über
Veröffentlichungen bewahrt Exaktheit. Die Rekurrenz umfasst die Wahl des
Ausgaberegisters für jeden nichtleeren Rumpf. Dies sind arithmetische
Modellgesetze auf Abschlussebene. Eingefrorene native Tests prüfen konkreten
Zensus, Wiederverwendung und Zurückweisungsverhalten; sie begründen keine
universelle native Aufzählungsbijektion, beschränkte BigInt-Latenz oder
Allokationsfortschritt.

`check_dyadic_ownership_export.py` prüft die exportierte endliche dyadische
Eigentümerschaftsprojektion gegen das Ursprungsnamen- und das
Additive-Traversierungs-Modell. Jede ausgegebene Auswahl besitzt genau einen
beibehaltenen Eigentümer; ein ausstehender Aufzählungsname ist getrennt von
ausgegebener Arbeit. Die Prüfungen bewahren Initialisierer-Identität während
pausierter Materialisierung, erfordern bewertete Arbeit vor der Hochstufung und
behalten die gemeldete Zurückweisung bei, wenn Arbeit in die unbekannte Menge
übertragen wird. Null-Arbeits-Schritte und Kapazitätserweiterung bewahren den
exportierten Zustand. Das Format ist explizit versioniert und fällt nicht auf
die Interpretation der korrelierten Familie zurück.

Das reichhaltigere Eigentümerschaftsformat prüft zusätzlich
Initialisierer-Identität durch die Hochstufung hindurch, exakte Such- und
Quellidentitäten während der Materialisierung sowie die Autorität, den Index und
den Nenner bezahlter Blicke gemeinsam. Typisierte Stoppgründe unterscheiden
Arbeitsmangel von einem unveränderlichen Dispatch-Limit; Fortsetzbarkeit hängt
ebenfalls vom beibehaltenen Ausführungszustand ab. Explizite abgelehnte
Wiederholungsoperationen bewahren den beibehaltenen Zustand.
Kapazitätserweiterungen nehmen das Maximum aus bestehendem Limit und
angeforderter Bewilligung, sodass eine kleinere Bewilligung eine Nulloperation
ist. Ein geparkter Eigentümer und eine Zurückweisung müssen intakt bleiben oder
gemeinsam in die unbekannte Menge übergehen; ein abgeschlossener Kandidat kann
nicht auf einen früheren Materialisierer zurückfallen. Fehlende Pflichtfelder
verweigern die Prüfung, statt eine ältere Interpretation zu wählen. Opaker
Diagnosetext wird nicht als VM-Semantik verwendet.

Das Format mit Herkunftsautorität bewahrt zudem den exakten Grammatik-Eigentümer
und seine Quellautorität über Materialisierung, Kandidatenhochstufung und
Mitgliederaufnahme hinweg. Eine beibehaltene Grammatik bildet auf eine
unveränderliche Autorität ab; verschiedene Grammatiken dürfen eine Autorität
teilen. Quell- und Herkunftsautoritäten nutzen denselben Identitäts-Namensraum,
während Grammatik-, Such-, Initialisierer- und Bezahlt-Blick-Identitäten
getrennt bleiben. Herkunft muss vor der Initialisierung existieren und kann
nicht verschwinden, sobald sie beibehalten wurde. Fehlende Felder wählen kein
älteres Format.

Diese Bindungen betreffen Autoritätsidentitäten. Exakte
Herkunftsobjekt-Identität und ihre Verknüpfung zur ausführbaren Definition,
Blick-Allokations-/-Zahlungsereignisse sowie private Aufrufquittungen bleiben
eigenständige Verpflichtungen. Das Ausführen eines eingefrorenen nativen Tests
und das Prüfen seiner exportierten Projektion begründet keine Korrektheit für
jede Laufzeitausführung.

`VerumExternalReplay/AcquisitionScheduling.lean` trennt Deklarationsadressen,
bezahlte Eröffnungen und Bedienzüge. Seine diagonale Aufzählung erreicht jede
endliche positive Tiefe und Evidenzrunde. In der Projektion der Warteschlange
auf stabile besessene Versuchsidentitäten wird ein Eintrag mit `k` Vorgängern
innerhalb von `k + 1` Bedienzügen ausgewählt, wenn Neuankömmlinge und
unvollendete Versuche am Ende eintreten. Nur die Eröffnung verbraucht einen
bezahlten Blick; eine wegen Ressourcen zurückgestellte ungeöffnete Quelle
erhält den aktuellen Blick, wenn sie schließlich öffnet. Eine
Ressourcenzurückweisung liefert keine negative semantische Bewertung.

Eine feste Quellrunde behält nominale Eigentümeridentitäten selbst dann bei,
wenn sich ihre Speicherpositionen ändern. Sind alle eingeplanten Eigentümer
noch verfügbar, liefert die Auswahl exakt das eingefrorene Listenpräfix;
Neuankömmlinge warten auf die nächste Runde. Der Verlust eines Eigentümers
verweigert die Auswahl, statt ihn zu ersetzen oder zu überspringen.

Persistente Suche wechselt zwischen einer ununterbrochenen Grenze (Frontier)
und einem Wiederbesuchs-Cursor (Revisit-Cursor) ab. Profilrevisionen ersetzen
den Wiederbesuchs-Cursor, ohne diesen Zug oder die Grenze zurückzusetzen. Für
einen Cursor, dessen erfolgreicher Nachfolger seinen Rang um eins erhöht,
bringen `n` abgeschlossene Deklarationen den Grenzrang um mindestens
`floor(n / 2)` voran, selbst bei verschachtelten Revisionen und Aussetzungen.
Eine Deklaration zählt, wenn ihre Adresse und ihr Nachfolger beibehalten
werden: Das Öffnen kann anschließend keine Arbeit mehr haben. Das erneute
Versuchen einer bestehenden Adresse, ein zurückgewiesener Nachfolger und eine
gewöhnliche Bedienabfrage zählen nicht als neue Deklarationen.

Wenn ein Wiederbesuchs-Cursor verfügbar ist, ist die Anzahl exakt: Der Beginn
mit einem Grenzzug ergibt `ceil(n / 2)` Grenzfortschritte, während der Beginn
mit einem Wiederbesuchszug `floor(n / 2)` ergibt. Revisionen bewahren die Phase;
Aussetzungen bewahren den gesamten Zustand. Die Verfügbarkeitsprämisse ist
wesentlich: Ohne Wiederbesuchs-Cursor kann der Fallback die Grenze in beiden
Zügen voranbringen. Dies sind Anzahlen abgeschlossener Deklarationen, keine
Schranken für Aufrufe oder Ausführungszeit.

Die Anwendung dieser Schranken erfordert beibehaltene Eigentümerschaft,
kompatible Aufnahmeprofile, zurückkehrende Callbacks, nutzbare Arbeit nach
Erfassung und Routing sowie ausreichende atomare Arbeit oder tatsächliche
VM-Fortsetzungen. Die Scheduling-Projektion beweist nicht, dass diese
Ressourcen verfügbar sein werden oder dass archivierte Fortsetzungs-Nutzdaten
intakt bleiben. Der Abschluss der Aufnahme einer Deklaration erfordert zudem
tatsächliche eingehende Beobachtungen; CPU-Fairness allein kann die Sammlung
nicht abschließen. Die Schranke begründet weder Erwerbsgeschwindigkeit,
unendliche Aufbewahrung in festem Speicher noch native Scheduler-Konformität.
`check_acquisition_scheduling.py` prüft die Beweise und weist veränderte
Behauptungen über Eigentümerersetzung, Grenz-Zurücksetzungen,
Ressourcenzurückweisungen, Preise und Speicherung zurück.

`VerumExternalReplay/FiniteDecoder.lean` beweist eine empirische Grenze für
eine feste Repräsentation auf einer endlichen gelabelten Kohorte. Wenn
`n[z,y]` Beobachtungen mit Repräsentationswert `z` und Label `y` zählt, kann
kein deterministischer Dekodierer dieser Repräsentation mehr als
`sum_z max_y n[z,y]` Beobachtungen korrekt labeln. Ein konstruktiv gewähltes
Mehrheitslabel in jeder Faser erreicht die Schranke. Jeder Dekodiererzustand
oder jede Historie, die zur Unterscheidung von Beobachtungen verwendet wird,
muss in der Repräsentation enthalten sein. Wiederholte Beobachtungen behalten
ihre Multiplizität; widersprüchliche Labels in einer Faser verhindern perfektes
Dekodieren selbst dann, wenn die Roheingabe selbst beibehalten wurde.

Wenn die grobe Repräsentation über eine feinere faktorisiert, kann jeder grobe
Dekodierer auf die feinere Repräsentation geliftet werden, sodass seine
bestmögliche erreichbare Anzahl nicht sinken kann. Dies beschreibt verfügbare
Unterscheidungen, nicht ob ein Lerner sie erwirbt oder nutzt. Der Beweis
erfordert eine treue Kodierung der tatsächlichen Gleichheitsklassen der Kohorte
und eine endliche Labeldomäne. Er zertifiziert weder einen nativen Extraktor
noch extrapoliert er Trainingsgenauigkeit auf neue Beobachtungen.
`test_finite_decoder.py` prüft den konstruktiven Beweisgraphen und weist
Schranken zurück, die Wiederholungen verwerfen, Verfeinerung umkehren oder ein
kohortenspezifisches Ergebnis auf ungesehene Daten übertragen.

`VerumExternalReplay/CategoricalPrediction.lean` beweist exakte
Dirichlet-Halbzählungsvorhersage auf endlichem Alphabet: Ein Label mit
Häufigkeit `c` besitzt die Wahrscheinlichkeit `(2*c + 1) / (2*total + K)`, wobei
`K` die feste Alphabetgröße ist. Jede Beobachtung wird bewertet, bevor ihr
Zähler inkrementiert wird. Unbekannte Labels werden zurückgewiesen. Die Beweise
etablieren positive Pfadwahrscheinlichkeiten, Normierung über jeden endlichen
Zukunftsbaum, unabhängige Zähler für jeden Kontext sowie Normierung, wenn der
nächste Kontext aus früheren Beobachtungen gewählt wird. Ein zurückgehaltenes
(Held-out-)Suffix startet von den gelieferten Trainingszählern; das Komponieren
von Stichproben bewahrt jeden Faktor und Zähler, ohne den Prädiktor
zurückzusetzen.

`VerumExternalReplay/CommonWindow.lean` trennt deskriptive Neubewertung von
Zulassung. Innerhalb jedes gemeinsamen Kontexts verwenden beide Partitionen
dasselbe deklarierte Alphabet, einschließlich Ausgängen, die im beobachteten
Fenster fehlen. Ihre Zellmengen, beibehaltenen Zähler und Selektoren können
sich unterscheiden. Die Kontextauswahl nutzt das Präfix vor dem nächsten
Ausgang. Das Modell beweist, dass beide Partitionen exakt dieselben endlichen
Wörter akzeptieren und dass sich jede Verteilung über diesen vollständigen
Wortraum zu eins summiert. Unbekannte Labels werden zurückgewiesen; der Träger
wird nicht aus den bewerteten Ausgängen heraus vergrößert. Das Festlegen der
Deklaration vor der Aufnahme bleibt eine Quellverpflichtung.

Für Kindwahrscheinlichkeiten `q_old`, `q_new` und eine gemeinsame positive
Referenz `p` ist das Verhältnis `(q_new / p) / (q_old / p)` gleich
`q_new / q_old`. Das alte Kind muss ebenfalls positive Wahrscheinlichkeit
besitzen. Der Vergleich behält die ursprünglichen Namens- und
Bezahlt-Blick-Massen bei: Sein gewichtetes Verhältnis ist
`(q_new * mass_new) / (q_old * mass_old)`. Äquivalente ungekürzte Brüche werden
akzeptiert. Der Verifikationspflichtprüfer des Modells erfordert dieselbe
beibehaltene Fensteridentität, denselben geordneten Träger und denselben
Referenzwert; gleiche Zeilen in getrennt besessenen Fenstern erfüllen diese
Identitätsanforderung nicht. Native Zeigergleichheit hängt von unveränderlicher
Konstruktion ab, um die übrigen Eigenschaften zu begründen. Diese Gesetze
führen weder ein Replay einer fremden Implementierung durch noch begründen sie
eine statistische Zulassungsgarantie. Ein deskriptiver Ersetzungs-Score kann
weder frische Evidenz noch Installationsautorität erzeugen.

`check_common_window_export.py` führt ein Replay der Eltern- und beider
Kind-KT-Wahrscheinlichkeiten aus exportierten nativen Messwerten und dem
gemeinsamen deklarierten Träger durch. Es prüft die exportierten
Kompressionsverhältnisse und die Kürzung der gemeinsamen Referenz. Jeder
Kontext behält sein eigenes Alphabet, einschließlich unbeobachteter Labels.
Ursprüngliche Preisfelder müssen mit ihren deklarierten Namens- und
Blickfaktoren übereinstimmen; eine einmalige Allokation erfindet keinen
bezahlten Blick.

Dieses Replay nimmt die Messwerte und die Beobachtung des gemeinsamen
Eigentümers als Eingaben. Programm-Debugbeschreibungen und Abfrage-Metadaten
beweisen weder VM-Ausführung noch kausalen Zugriff. Der Export legt die native
preisgewichtete Vergleichsstufe nicht offen, sodass deren Entsprechung eine
eigenständige Verpflichtung bleibt. Übereinstimmende Scores begründen weder,
dass der Träger vor den Ausgängen deklariert wurde, noch autorisieren sie eine
statistische Zulassung.

`VerumExternalReplay/CausalCoding.lean` stellt einen binären Vorhersagekern
bereit, dessen Wahrscheinlichkeiten vor der Beobachtung jedes Bits vom
beibehaltenen Zustand abhängen. Der vollständige endliche Wortraum ist von
jedem Anfangszustand aus normiert. Fortsetzungsbewertung bewahrt den
trainierten Zustand und jeden Wahrscheinlichkeitsfaktor. Eine vor dem Rumpf
festgelegte Residual-XOR-Maske bewahrt dessen Länge und permutiert diesen Raum,
auch wenn die Maske kürzer oder länger als der Rumpf ist. Das Wählen der Maske
oder des Anfangszustands anhand des bewerteten Rumpfes erfüllt diesen Vertrag
nicht.

`VerumExternalReplay/BinaryPrediction.lean` instanziiert diesen Kern mithilfe
des bestehenden kategorialen Halbzählungsprädiktors. Sein Entsprechungstheorem
identifiziert sowohl die exakte Pfad-Likelihood als auch die endgültigen
beibehaltenen Zähler mit der kategorialen Bewertung. Jeder endliche Bitrumpf
besitzt positive Masse. Die exakte Bruchbibliothek beweist zudem die Kürzung
eines gemeinsamen positiven Faktors in einem Likelihood-Verhältnis, sodass
identische Längenfaktoren aus beiden Scores gekürzt werden können, ohne das
Verhältnis zu verändern.

`VerumExternalReplay/KTMerge.lean` vergleicht zwei getrennt initialisierte
Binärwörter mit ihrer Konkatenation unter demselben exakten KT-Prädiktor. Für
zwei Wörter aus sechzehn Nullen beträgt das Vereinigungsverhältnis
`315208830571481 / 62142696120150 > 3`; für sechzehn Nullen gefolgt von
sechzehn Einsen beträgt es `1 / 601080390 < 1`. Ein festes Benennungsgewicht
von `1/3` erlaubt daher den ersten Kauf und weist den zweiten zurück.
Gleichheit zum Preis ergibt keinen Gewinn. Beide Wortpaare haben positive
Wahrscheinlichkeit unter derselben fairen IID-Quelle, sodass ein gemeinsames
Quellgesetz weder übereinstimmende Stichprobenanzahlen noch eine profitable
Vereinigung erzwingt.

Dies sind Wahrscheinlichkeiten geordneter Wörter, keine
Häufigkeitsereignis-Wahrscheinlichkeiten mit Multinomialfaktoren. Die Beweise
identifizieren die Brüche mit sequentieller Bewertung; sie leiten aus einer
asymptotischen Näherung weder eine universelle Kaufzeit, eine Unmöglichkeit
binären Lernens, eine adaptive Auswahlgarantie noch einen quellenunabhängigen
endlichen Regret ab. Das Lean-Axiom-Audit erlaubt nur die geerbten
Abhängigkeiten der Aussagenextensionalität und Quotientenkorrektheit. Das
Prüfen der entsprechenden ganzzahligen Ungleichungen mit Verums
Theorem-Taktiken ist eine gesonderte Prüfung: Taktik-Entlastungsmetadaten sind
kein natives per Replay prüfbares Kernel-Zertifikat.

`VerumExternalReplay/PositionPrediction.lean` modelliert unabhängige
Zählerzellen, die über exakte Schlüssel ausgewählt werden. Es beweist, dass das
Bewerten eines Rumpfes gegen eingefrorene Zähler mit inkrementeller Bewertung
übereinstimmt, wenn der Positionsplan injektiv ist. Diese Bedingung ist
wesentlich: Die Wiederverwendung einer Zelle innerhalb des Rumpfes verändert
spätere Wahrscheinlichkeiten. Der Residualprädiktor verwendet die vollständigen
Kontext-Bytes und die Bitposition als Schlüssel; die rohe Referenz verwendet
allein die Bitposition.

`VerumExternalReplay/ResidualPrediction.lean` führt ein Replay abgeschlossener
Byte-Zeilen in Least-Significant-Bit-Reihenfolge durch und bewahrt beide
Zählerbänke sowie das exakte Verhältnis über Training, frische Auswertung und
Live-Fortsetzung hinweg. Sein strikter nativer Exportadapter prüft jede
gelieferte Grenze (Frontier), einschließlich aller allozierten Schlüssel und
Zähler, und konsumiert den gesamten Strom. Zwischenübergangszeugen sind nicht
vertrauenswürdige Berechnungshinweise: Lean beweist jeden Übergang, bevor es
ihn im Gesamtstrom-Theorem wiederverwendet. Der Prüfer auditiert
Theorem-Axiome und bindet Export-, Modell- und Erzeugeridentitäten an einen
unveränderlichen Replay-Schnappschuss.

Dies begründet Entsprechung für die gelieferte Evidenz abgeschlossener Zeilen.
Es beweist weder native VM-Ausführung, physische Kausalität vor der
Beobachtung, Verhalten bei Teiltransaktionen, Überlaufzurückweisungen noch
statistische Stopp-Garantien. Jene erfordern eigene Implementierungsevidenz und
explizite Annahmen.

`VerumExternalReplay/FiniteWire.lean` kombiniert diesen Kern mit einem echten
Längengesetz. Das Gesetz erhält Masse an jedem endlichen Schnitt und beweist,
dass die verbleibende Masse kleiner wird als jede positive rationale Toleranz.
Erhaltung allein genügt nicht: Eine Verteilung kann positive Masse auf
unendlichen Rümpfen belassen. Das konkrete geometrische Gesetz weist der Länge
`n` die Masse `2^-(n+1)` zu und beweist, dass sein Schwanz verschwindet. Eine
feste Einheitsbreite unterstützt Bit- oder Byte-Längen; die Bewertung leitet die
Länge aus dem vollständigen Rumpf ab und weist unvollständige Einheiten zurück.

`VerumExternalReplay/AdaptiveLength.lean` erweitert dieses echte Gesetz um ein
gemeinsames Histogramm abgeschlossener Byte-Längen. Bei Häufigkeit `C(n)` und
Summe `N = sum C(n)` besitzt die nächste Länge die Wahrscheinlichkeit
`(C(n) + 2^-(n+1)) / (N+1)`. Ein Präfix von `m` Bytes nutzt den inklusiven
Schwanz `(sum(n >= m) C(n) + 2^-m) / (N+1)`. Die Beweise etablieren exakte
Erhaltung, einen verschwindenden Schwanz, positiven Träger für ungesehene
Längen und ein Zählerinkrement pro abgeschlossener Zeile, einschließlich leerer
Zeilen. Das Teilen dieses positiven Faktors zwischen Kandidat und Referenz
bewahrt ihr Likelihood-Verhältnis exakt; es verändert dennoch ihre absoluten
Wahrscheinlichkeiten.

`VerumExternalReplay/AdaptiveResidual.lean` komponiert die gelernte Längenbank
mit den beibehaltenen Positionsprädiktoren. Seine Präfixpartition umfasst das
Stoppen bei der aktuellen Byte-Länge sowie alle 256 möglichen nächsten Bytes.
Dies erfordert einen gemeinsamen kausalen Kern, beibehaltenen Zustand und eine
feste Maske über alle Endlängen hinweg; eine getrennte Normierung bei jeder
Länge impliziert diese Konsistenz nicht. Der Adapter für abgeschlossene Zeilen
prüft das gelernte Histogramm gegen jede gelieferte Grenze. Gesonderte native
Abfrage- und Grenzadapter prüfen exakte Kandidaten- und
Referenzwahrscheinlichkeiten, beibehaltene Prognosen, private Teilzeilen-Bänke
sowie beobachtete Zurückweisungs- und Veröffentlichungsergebnisse gegen
eingefrorene Aufzeichnungen. Wiederholte Historien verwenden kernelgeprüfte
Übergangsbeweise wieder; jede gelieferte Prognose und Abfrage besitzt dennoch
ihre eigene geprüfte Behauptung. Diese endlichen Replays beweisen nicht jede
native Ausführung, Allokatorfehler, Überlaufpfade oder physische
Stichprobenereignisse.

`VerumExternalReplay/AtomicPublication.lean` modelliert eine Veröffentlichung,
die sowohl eine Beobachterrevision als auch eine unveränderliche gelernte Bank
besitzt. Zulassung erfordert den exakten Leseschnitt und frühere
Bankidentitäten. Eine geprüfte Aktualisierung beweist außerdem, dass ihr
vorbereiteter Übergang zu diesem Lesevorgang gehört; diese Invariante des
privaten Konstruktors rechtfertigt den zugrunde liegenden Beobachter-Commit.
Fremde und veraltete Zurückweisungen behalten beide veröffentlichten Komponenten
bei und geben dieselbe Aktualisierung zurück. Eine zurückgewiesene Übertragung
an ein Geschwister bewahrt daher die Autorität der Aktualisierung bei ihrem
ursprünglichen Eigentümer.

`VerumExternalReplay/PredictiveReplay.lean` komponiert Vor-Ereignis-Lesevorgänge,
VM-Aktualisierungen und Lernen auf vollständigen Zielen. Das stückweise Replay
eines beibehaltenen Endstücks liefert dasselbe Ergebnis wie das gemeinsame
Replay. Jede abgeschlossene Zeile fügt eine Stichprobe und eine
Längenbeobachtung hinzu, einschließlich eines leeren Ziels. Das alleinige
Vorrücken der VM kann daher für ein nichtleeres Endstück nicht die kohärente
gelernte Grenze erzeugen. `VerumExternalReplay/ResidualContinuation.lean`
verbindet inkrementelle Bitbewertung mit dieser Ganzzeilen-Operation. Ein
gesonderter Zeilenende-Schritt veröffentlicht die Stichprobe, die Bitsumme und
die Längenbeobachtung; das Verarbeiten des letzten Bits genügt nicht.
Verweigerte atomare Bewertungsschritte behalten den gesamten privaten Cursor
bei, und beliebige Pausen bewahren das abgeschlossene Ergebnis, ohne die Zeile
doppelt zu zählen.

`verification/external/lean/check_predictive_transactions.py` verbindet diese
Gesetze mit einem vollständigen eingefrorenen nativen Ereignisstrom. Es prüft
beibehaltene Schnitt-, Eingabe-, Score- und Modellidentitäten; wertet die
exportierten Lese- und Aktualisierungsprogramme aus; und vergleicht jeden
beobachteten partiellen Scorer-Zustand mit einem geprüften Präfix des
inkrementellen Modells. Commit-Zulassung wird aus den tatsächlichen Schnitt- und
Score-Identitäten abgeleitet. Zurückweisungen müssen beide veröffentlichten
Komponenten beibehalten und dieselbe Aktualisierung zurückgeben. Frische
Revisions-, Score- und Modellidentitäten können früher beibehaltene
Allokationen nicht wiederverwenden, selbst wenn ihre Nutzdaten übereinstimmen.
Eingefrorene Prognosen behalten ihre ursprünglichen Modellzähler über spätere
Commits hinweg. Beweise gemeinsamer Präfixe werden vor der Wiederverwendung
geprüft, und jede gelieferte Beobachtung behält ihre eigene Verifikationspflicht.

Anfängliche Score-Grenzen und explizit deklarierte Callback-Kodierungen sind
Eingabeprämissen für dieses Transaktions-Replay. Ein VM-Vorbereitungsaufruf kann
vor einer späteren Ressourcenzurückweisung Fortschritt erzielen; das Gesetz des
unveränderten Cursors gilt für einen verweigerten atomaren Bewertungsschritt.
Interne VM-Frames und native Fehlerklassifikationen benötigen gesonderte
Fortsetzungsevidenz. Diese endlichen Beobachtungen begründen kein universelles
natives Überlauf-, Allokator-, Poisoning- oder physisches Kausalitätsverhalten.

Ausdrucksstärke ist eine von Eigentümerschaft, Normierung und erfolgreichem
Replay getrennte Verpflichtung. `AcquiredBytes` modelliert eine erworbene
Beobachter-Primitivsprache, deren Operationen bestehende Byteketten-Blätter
bewahren. Eine erfolgreiche Ausgabe kann nur Byteketten aus ihren Eingaben,
beibehaltener Historie oder endlichen Programmliteralen enthalten. Das
Indizieren von Bytes erzeugt eine Zahl; Paarung, Auswahl und sensorische
Extraktion konstruieren keine neue Bytefolge. Der Beweis hebt diese Invariante
über die bestehende Semantik typisierter Programme und endlichen Code mit
geschachtelten Aufrufen. Ein exakter `(Bytes context, Bytes mask)`-Dekodierer
bewahrt dieselbe Einschränkung.

Das Modell beweist eine trennende eingabeabhängige Transformation: Das Anhängen
eines Bytes an eine Eingabe kann für jede endliche Eingabe durch kein festes
altes Programm implementiert werden. Das allgemeine Argument berücksichtigt
seine endlichen Literale; der literalfreie Fall besitzt bereits ein
Ein-Byte-Gegenbeispiel. Das Ergebnis über unbeschränkte Eingaben setzt nicht
voraus, dass eine native Maschine unbegrenzte Ressourcen hat. Der
festgeschriebene Rust-Quelltext besitzt eine geprüfte Entsprechung zum
Primitivmodell; diese Prüfung ist keine maschinengeprüfte Übersetzung der
Rust-Semantik.

`ProgramProperties` liefert einen allgemeinen Erweiterungsvertrag: Eingebettete
alte Programme müssen ihre exakte partielle Semantik bewahren, während strikt
zusätzliche Ausdrucksstärke ein Verhalten erfordert, das kein altes Programm
realisieren kann. Allgemeine Sequenzkonstruktoren instanziieren diesen Vertrag
als Modellbeispiel. Dies ist keine Behauptung, dass jene Konstruktoren allein
Universalität liefern. Strukturelle Iteration, beibehaltene Fortsetzungen,
semantische Simulation anderer Architekturen, Erwerb und Berechnungskosten
erfordern weitere Beweise. Beliebige externe Dekodierer-Callbacks und die
vollständige VM liegen außerhalb des byte-erhaltenden Primitivmodells.

`ConditionalExpressiveness` trennt ein normiertes Wahrscheinlichkeitsmodell von
der Klasse von Abhängigkeiten, die es ausdrücken kann. Bei festem Modell,
Kontext, Maske und fester Länge erfüllen unabhängige Positionsfaktoren
`P(00) × P(11) = P(01) × P(10)`. Gemeinsame Längen- und Restbit-Faktoren
bewahren diese Identität. Das strikt positive Gesetz mit
Diagonalwahrscheinlichkeiten `3/8` und Nebendiagonalwahrscheinlichkeiten `1/8`
verletzt sie, obwohl es normiert ist. Dies isoliert eine Unabhängigkeitsgrenze
statt eines Nullmasse-Glättungsproblems.

Das bestehende Kausalkern-Modell kann das Zielpräfix beibehalten und realisiert
dieses korrelierte Gesetz. Positionsmodelle betten exakt ein, und ein
allgemeines Transporttheorem erfordert sowohl Wahrscheinlichkeitsübereinstimmung
als auch Erhaltung zukünftiger Zustandsübergänge. Dies sind semantische
Ausdrucksstärke-Ergebnisse. Sie beweisen weder Erwerb, Berechnungseffizienz noch
native Implementierungsentsprechung und erlegen Mischungen oder anderen
Modellfamilien keine solche Beschränkung auf. Die Normierungs- und
Eigentümerschaftsbeweise des nativen Positionsmodells bleiben gültig.

`check_expressiveness_export.py` prüft eingefrorene native Trennungszeugen. Es
führt ein Replay vollständiger Trainingszeilen, Prognosen, exakter Punktmassen
und des deklarierten Bedingungsereignisses durch. Es wertet außerdem ein
Legacy-Vor-Ereignis-Aktualisierungsprogramm über entgegengesetzte
Ausgangsreihenfolgen aus und vergleicht die resultierenden VM-Werte, gesamten
gelernten Bänke, zurückgegebenen Zielbytes und beobachteten nominalen
Identitäten. Das Replay nutzt die exakte Einbettung in den
ausgangsabhängigen Vertrag. Aufgezeichnete Quell-, Binär- und Log-Identitäten
binden die gelieferten Daten; strikte Kontrollen weisen veränderte Programme,
Eigentümerschaft und Wahrscheinlichkeiten zurück. Dies sind endliche
Beobachtungen mit einer expliziten Prämisse zu Seed-Bank und Callback, kein
Replay des neueren kausalen Lebenszyklus und kein Beweis beliebiger nativer
Ausführung.

`FrozenTraining` trennt Parameter, die von einer Prognose beibehalten werden,
von ihrem sich entwickelnden kausalen Pfad und ausstehenden Trainingsdelta. Der
Pfad kann von früheren Zielbits abhängen; die Bewertung liest stets die
ursprüngliche Parameterbank. Wiederholte Besuche derselben statistischen Zelle
akkumulieren ihre volle Multiplizität. Die vollständige Zeile veröffentlicht
dieses Delta einmalig. Chunking und verweigerte Bewertungsschritte bewahren das
Endergebnis, und eine Teilzeile kann keine abgeschlossene Bank zurückgeben.

Diese Unterscheidung ist wesentlich, wenn Schlüssel aliasen. Ausgehend von
einer leeren binären KT-Zelle haben zwei Nullbits die eingefrorene Likelihood
`1/4`. Das Aktualisieren dieser Zelle zwischen den Bits ergibt stattdessen
`3/8`: ein anderer Prognosevertrag. Das generische Modell beweist Gleichheit
mit der deklarierten eingefrorenen Prognose, ohne verschiedene Schlüssel zu
verlangen, und behält das Normierungstheorem für endliche Rümpfe bei.

`StoppedProcess` erweitert kausale Vorhersage auf vollständige Blöcke mit einer
STOP-Wahl an jeder Grenze. Eine Punktwahrscheinlichkeit schließt ihr
abschließendes STOP ein; ein Präfixzylinder lässt es weg. Jeder endliche
Schnitt möglicher Fortsetzungen gleicht zusammen mit seinem verbleibenden
Schwanz ebendiesem Zylinder. Die Bewertungsschnittstelle weist Teilblöcke oder
übergroße Blöcke zurück. Eine gleichmäßige Fortsetzungsschranke liefert einen
geometrischen Schwanz und eine explizite endliche Grenze für jede positive
Fehlertoleranz und beweist so, dass keine Masse auf unendlichen Ausgaben
verbleibt. Positive Stoppwahrscheinlichkeiten an einzelnen Präfixen allein
liefern diese Garantie nicht.

`ContextualStop` instanziiert dieses Modell mit getrennten STOP- und
BIT-KT-Zellen. Ein totaler Selektor erhält die Entscheidungsart und bereits
offenbarte Rohbits in neuester-zuerst Reihenfolge. Er wählt einen Kontext und
optionale Ausgangsinversion; die Bewertung liest während der gesamten Zeile
eine eingefrorene Bank. Kanonische Trainingsausgänge bewahren Inversion und
jeden wiederholten Zellenbesuch, einschließlich des abschließenden STOP. Wenn
jeder eingefrorene STOP-Zähler höchstens `C` beträgt, hat jeder Ausgang
gleichmäßig über Präfixe eine Wahrscheinlichkeit von mindestens `1 / (4*C + 2)`.
Dies begründet echte Terminierung, ohne verschiedene Kontextschlüssel zu
verlangen. Native Zähler fester Breite erfordern breitere Arithmetik, bevor
ihre Summe verdoppelt wird.

Dies sind exakte Modellgesetze. Entsprechung erfordert weiterhin, dass der
tatsächliche Selektor, die Wire-Bitreihenfolge, Zählerarithmetik, beibehaltene
Pausen und Ganzzeilen-Veröffentlichung zu ihnen passen. Ein undefinierter
Selektor ist eine Zurückweisung, und Ressourcenerschöpfung behält ausstehende
Arbeit bei; keines von beiden kann als Ausgang mit Wahrscheinlichkeit null
umgedeutet werden. Das native Positionsmodell bleibt ein gesonderter
unterstützter Vertrag.

Der Adapter für eingefrorenen kontextuellen Export prüft jeden gelieferten
nativen Versuch für sein deklariertes Selektor-Fixture: rohe Präfixreihenfolge,
gewählten Kontext und Inversion, Arbeitszurückweisungen, eingefrorene und
vorgemerkte Bänke, exakte Punkt- und Referenzwahrscheinlichkeiten sowie den
gesonderten Veröffentlichungsschritt für abgeschlossene Zeilen. Der
Sparse-Bank-Vergleich deckt sowohl gelieferte als auch erwartete Schlüssel ab;
ein geprüfter Trägervergleich beweist Zählerübereinstimmung an jedem Schlüssel.
Wiederholte Besuche behalten ihre volle Multiplizität.
`verification/external/lean/check_contextual_rows_export.py` bindet das Replay
an die eingefrorenen Quell- und Artefaktidentitäten. Diese endliche
Projektionsprüfung begründet weder beliebige Erworben-Selektor-Totalität, native
Branch/Fold-Verfeinerung, Allokatorverhalten noch Zeigereigentümerschaft.

`PartialPrediction` liefert einen gesonderten Vertrag für partielle
Selektoren. Jede aufgelöste Entscheidung besitzt ein normiertes Gewichtepaar;
zurückgewiesene und ausstehende Auswahlen behalten explizite Ausgänge und ihre
eingehende Masse. Eine erfolgreiche vollständige Spur besitzt exakt das Produkt
ihrer aufgelösten Faktoren. Jeder endliche Schnitt erhält die Gesamtmasse über
abgeschlossene, zurückgewiesene und ausstehende Blätter hinweg, während der
abgeschlossene Anteil höchstens eins beträgt. Jede erfolgreiche endliche Spur
erscheint in allen hinreichend tiefen Schnitten, sodass die Schranke schwierige
Erfolge nicht auslässt.

Ein definiertes Präfixprodukt begrenzt daher die Masse erfolgreicher endlicher
Fortsetzungen. Gleichheit erfordert zusätzliche Totalitäts- und
Verschwindender-Schwanz-Beweise. Undefinierte Auswahl bleibt eine typisierte
Zurückweisung, Ressourcenpausen bleiben ausstehend, und das Erschöpfen des
Beweishorizonts bewahrt unaufgelöste Masse. Die partielle STOP/BIT-Schnittstelle
verwendet dasselbe Blockprotokoll und lässt das totale gestoppte Modell als
Spezialfall zu. Native Entsprechung und Selektortotalität erfordern weiterhin
ihre eigene Evidenz.

`OutcomeTransitions` gibt Live-Ausführung und Historien-Replay einen
gemeinsamen Vertrag für abgeschlossene Zeilen. Vorhersage geht dem Ausgang
voraus; derselbe erfasste Ausgang treibt sowohl den Zustandsübergang als auch
das Lernen. Eine Erfassung aus einem anderen beibehaltenen Dispatch wird
zurückgewiesen. Alte Aktualisierungen betten ein, indem sie den Ausgang
ignorieren, was ihre Einschränkung beweist: Gleiche Vor-Ereignis-Historien
liefern unabhängig von der Ausgangsreihenfolge gleiche VM-Ergebnisse. Das
Modell komponiert mit Eingefrorene-Zeile-Training und dem bestehenden nominalen
Veröffentlichungs-Guard. Zustands- und Bankdekodierung bleiben explizite
Prämissen.

Eine Implementierung muss tatsächliche abgeschlossene Ausgänge unabhängig von
der Trainingsstichprobenauswahl bewahren, ihre Reihenfolge und
Dispatch-Eigentümerschaft erhalten und während Erwerb, Installation und
Live-Ausführung dieselbe Aktualisierungssemantik verwenden. Ankervergleich
allein begründet nicht, woher eine physische Erfassung stammt. Diese Modelle
spezifizieren die Entsprechungspflichten; sie zertifizieren nicht jeden nativen
Pfad und ersetzen kein quellgebundenes Replay.

`CausalJournal` trennt ein abgeschlossenes physisches Ereignis von der
Verfügbarkeit seiner Zielbytes. Bindung prüft ein vollständiges Journal und den
exakten beibehaltenen Revisionsanker. Dispatch schließt dieses Journal bis zum
Abschluss; eine fremde Aktion oder unbeobachtete Zustellung gibt den
beibehaltenen Aufruf zurück. Erfolgreiche Veröffentlichung bewahrt die
vorherige Historie, füllt den reservierten Slot und behält den tatsächlichen
Ausgang bei. Eine bekannte Aktion ohne Sensorbytes kann aufgezeichnet werden,
während ihr Ziel unverfügbar bleibt. Legacy-Bestätigung trägt keinen Ausgang
und kann nicht als vollständiges kausales Replay behandelt werden. Die
Erfassungsprojektion stimmt mit der bestehenden Zielsemantik überein und
ignoriert Neustart-Bytes. Native Anker- und Slot-Identität, Callback-Treue und
internes Cursor-Verhalten erfordern gesonderte Entsprechungsevidenz.

`check_physical_causal_export.py` prüft eingefrorene physische Reservierungen,
strukturierte Aktionsfehlschläge, exakte Zielbytes und vollständige
Journalveröffentlichungs-Beobachtungen. Das Replay prüft jedes exportierte
Konjunkt des Eigentümerschafts-Guards, Frische reservierter Slots,
beibehaltene Zurückweisungen, unabhängige Abschlussreihenfolge und Erhaltung
von Legacy-Eingaben. Berichte unterscheiden `captured_publications`, die
abgeschlossene Ausgänge bewahren, von `legacy_publications`, die Ereignisse ohne
Ausgänge aufzeichnen. Vorbereitung wird auf Kontinuität der äußeren Stufe,
unveränderte veröffentlichte Eigentümerschaft und Arbeitsbudget-Schranken
geprüft. Zeiger- und Native-Wurzel-Vergleiche bleiben gelieferte
Ausführungsbeobachtungen; interne Baum-Cursor, Allokatorverhalten und physische
Adapterwahrheit liegen außerhalb dieses Beweises.

`CausalObservation` verbindet den Ganzzeilen-Vertrag mit einem deklarierten
nativen skalaren Callback: den exakten Acht-Byte-Little-Endian-Ausgang
dekodieren, ihn an die beibehaltenen Vor-Ereignis-Eingaben anhängen und deren
Schnittstellenbezeichner bewahren. Falsche Breiten und Bytes außerhalb des
Bereichs werden zurückgewiesen. Das Lesen nutzt weiterhin die
Vor-Ausgangs-Abfrage; die Aktualisierung führt das exportierte erworbene
Programm auf den vervollständigten Eingaben aus.

`AcquiredCausalObservation` erweitert diesen Vertrag auf strukturierte
Ereignisse, Abfragen, Spuren und exakte Ausgangsbytes. Beide Adapter verwenden
dasselbe Eingabevervollständigungsgesetz: einen dekodierten Wert anhängen und
dabei die Schnittstelle sowie das gesamte Eingabepräfix bewahren. Der
Byte-Dekodierer besitzt einen bewiesenen Round-Trip und kann verschiedene
akzeptierte Wire-Formate nicht aliasen. Empfängerzeilen-Zulassung vergleicht
die vollständige Vor-Ereignis-Quelle, Abfrage und den Kontext, einschließlich
sensorischer Daten, Pose und Aktion. Eine gesonderte Journalprüfung erfordert
dieselbe Vor-Ereignis-Eingabe und vollständige Ausgangs-Wire-Darstellung.
Dies sind Modellgesetze; der native Adapter muss weiterhin die verglichenen
Zeilen und Veröffentlichungsbeobachtungen liefern, um Implementierungsentsprechung
zu begründen.

`check_causal_snapshot.py` führt ein Replay vollständiger exportierter Historien
durch, einschließlich Beobachtungen vor jedem bewerteten Lesevorgang, und prüft
die Installation gegen die beibehaltene Historie. Trainings- und
Frischbewertungs-Bänke, Ausgangsreihenfolge-Zweige, vervollständigte
Aktualisierungseingaben, abschließende Lesevorgänge, Prognosen und nominale
Veröffentlichung werden gemeinsam geprüft. Strikte Kontrollen weisen gefälschte
Historie, Zustand, Ausgangseingabe, Bankwerte und wiederverwendete Revisionen
zurück. Quell- und native Quittungsidentitäten werden mit dem eingefrorenen
Export aufbewahrt. Dies begründet Entsprechung für die exportierten
Schnappschüsse. Native Erfassungstreue, physische Journal-Autorität,
Schnittstellen-Zeigeridentität, Erwerbszulassung und interne VM-Fortsetzungen
bleiben außerhalb dieser Evidenz; die skalare Callback-Semantik und die
Zuordnung vom Export zum Programm sind explizite Prämissen.

Verlustfreie typisierte Serialisierung ist eine eigenständige Verpflichtung. Ihr
Dekodierer-Round-Trip beweist Injektivität, und erneutes Kodieren identifiziert
das kanonische Bild unter Ausschluss akzeptierter Aliase. Das Einschränken von
Wire-Wahrscheinlichkeiten auf dieses Bild ergibt eine Gesamtmasse von höchstens
eins. Sie ist genau dann bei einer gewählten Länge normiert, wenn die
ausgelassene Masse null ist; XOR beseitigt diese Bedingung nicht. Diese
ausführbaren Modelle begründen Masse-Accounting, ohne eine gelernte
Repräsentation, native Scorer-Entsprechung, Nullmodell-Dominanz oder eine
statistische Schranke mit unendlichem Horizont zu begründen.

### KT-Maximum bei festen Häufigkeiten {#fixed-count-kt-maximum}

Die nativen Beweiszertifikate etablieren das exakte KT-Maximum, wenn das
vollständige Histogramm pro Ausgang festliegt. Für die deklarierte Alphabetgröße
`K > 0` definiere `R(a,n) = product(i < n, a + 2*i)`. Eine Zelle mit den
Häufigkeiten `n_y` besitzt die Likelihood `product_y R(1,n_y) / R(K,sum_y n_y)`.
Unter allen endlichen Partitionen, die jede Ausgangshäufigkeit erhalten, ist das
Maximum `product_y (R(1,n_y) / R(K,n_y))`.

Der Beweis konstruiert eine Partition, die diesen Wert erreicht: eine reine
Zelle pro Ausgang, einschließlich Koordinaten mit Häufigkeit null. Er leitet
Positivität, Aufspaltung, Vereinigung, Erhaltung des vollständigen Histogramms,
Löschung von Nullzellen und Division durch die feste empirische
Eltern-Likelihood ab. Ein gesondertes Faktorbereichsgesetz setzt die gruppierte
Zählertraversierung beginnend bei null mit demselben steigenden Produkt in
Beziehung. Gleiche Gesamtzahlen oder die Anzahl beobachteter Ausgänge können das
vollständige Histogramm oder das deklarierte Alphabet nicht ersetzen.

Die [konstruktiven arithmetischen Zertifikate](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
nutzen Induktion und Identitätselimination. Beide nativen Prüfalgorithmen
verifizieren ihre Beweisterme; unabhängiges Lean-Replay prüft die exakten Terme
mit leeren Axiom-Listen. Der Erzeuger teilt geprüfte Lemmata über gewöhnliche
Anwendungen und balancierte Produkte und vermeidet so wiederholte Expansion,
ohne den vertrauenswürdigen Kernel zu vergrößern. Dies sind portierbare
Zertifikate, keine zusätzlichen quellsprachlichen Taktiken.

Das [eingefrorene Scorer-Replay](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
rekonstruiert Häufigkeiten aus geordneten Kontext-, Zell- und
Ausgangskoordinaten und prüft dann exakte KT- und
Eltern-Likelihood-Brüche sowie die Einhüllende in Lean. Bruchvergleiche
erfordern positive Zähler und Nenner. Das Replay bindet die Export-, die
erfasste Modell-, Erzeuger- und Prüferidentitäten und erfordert eine unabhängig
festgelegte Kandidatenliste. Dies ist endliche Export-Entsprechung;
Rust-Übersetzung, generische `Clone`/`Ord`-Gesetze, Korrektheit der
`BigUint`-Implementierung und physische Eigentümerschaft bleiben eigenständige
Verpflichtungen. Die Schranke ist diagnostisch: Sie autorisiert weder einen
Prädiktor noch Zulassung, Beschneidung oder Neubepreisung.

### Ergebnisblinde Kapazität {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` beweist eine scharfe endliche
obere Schranke für die Kind-KT-Likelihood geteilt durch die empirische
Eltern-Maximum-Likelihood. Für eine feste positive Alphabetgröße `K` und `n`
Beobachtungen seien `q = n / K` und `r = n % K` mit Ganzzahldivision. Mit der
steigenden Fakultät `(a)_m` und `w(K,m) = (1/2)_m / ((K/2)_m * m^m)` lautet die
Schranke `G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, mit `0^0 = 1`. Der Beweis
deckt jede endliche Verfeinerungspartition der Breite `K` ab und konstruiert
eine Partition, die Gleichheit erreicht: balancierte Labelsummen, aufgeteilt in
rein-labelige Kinder. Leere Kontexte tragen eins bei; Schranken multiplizieren
sich über Kontexte hinweg.

`VerumExternalReplay/CapacityRecurrence.lean` beweist die exakte
Ein-Beobachtungs-Aktualisierung einschließlich Quotientenübertrag. Die Schranke
ist nicht monoton in der Stichprobenanzahl: Beispielsweise gilt
`G(8,1) = 1/8`, aber `G(8,2) = 1/16`. Sie kann eine Schwelle an einem
bestimmten Präfix ausschließen; sie kann weder das dauerhafte Verwerfen eines
Kandidaten noch das Akzeptieren eines Kandidaten ohne seinen exakten Score
rechtfertigen. Ein Singleton-Kontext besitzt die Kapazität `1/K`, sodass das
Verfeinern eindeutiger Exakt-Zustands-Kontexte allein keine geteilte
Vorhersage-Generalisierung über ungesehene Zustände hinweg liefern kann.

Diese rational-arithmetischen Beweise verwenden Leans Standardaxiome `propext`,
`Classical.choice` und `Quot.sound`. Sie etablieren ein endliches algebraisches
Maximum, keine statistische Fehlerschranke, native Ausführung oder Korrektheit
des Ressourcen-Accountings. Der endliche native Replay-Prüfer behält seine
eigene, engere Axiom-Richtlinie bei.

Für positive Eltern-Likelihood und positives `alpha*q` ist der exakte Vergleich
`Q / Pmax > 1 / (alpha*q)` äquivalent zu `alpha*q*Q > Pmax`. Hier ist `q` die
zugewiesene Programm-und-Blick-Masse. Der gesonderte Code-Präferenzvergleich
`q*Qchild > QparentPredictive` begründet keine All-Null-Falsch-Positiv-Schranke.

`VerumExternalReplay/FiniteAdmission.lean` beweist eine bedingte endliche
Fehlerschranke auf einem gemeinsamen Ausgangsraum, dessen Atome vollständige
Experimentpfade sind. Wenn die prädiktive Masse sich zu höchstens eins summiert
und die Eltern-Maximum-Likelihood punktweise die wahre Nullwahrscheinlichkeit
dominiert, beträgt die Ablehnungswahrscheinlichkeit eines Tests höchstens
`alpha*q`. Die Vereinigung über eine endliche bezahlte Familie beträgt höchstens
`alpha*sum(q)`, folglich höchstens `alpha`, wenn sich die Zuweisungen zu
höchstens eins summieren. Überlappende Ablehnungsereignisse benötigen keine
Unabhängigkeitsannahme. Eine datenabhängige Auswahl ist nur abgedeckt, wenn
ihre Ablehnung impliziert, dass einer ebendieser bezahlten Tests ablehnt. Jeder
wiederholte Eintrag wird berechnet; ein neuer Name oder Blick ist nicht gratis.
Verwenden Sie `0 < alpha < 1` für ein nichttriviales Fehlerniveau.

`VerumExternalReplay/FiniteRisk.lean` erweitert diese Grundlage auf erste
Schwellenüberschreitungen an beliebigen endlichen Horizonten. Eine nichtnegative
prädiktive Masse fließt von jeder Historie zu ihrer vollständigen Menge
möglicher nächster Ausgänge, ohne zuzunehmen. Historien erstmaliger
Überschreitung bilden einen Schnitt: Nachkommen einer früheren Überschreitung
werden nicht erneut gezählt. Das Modell beweist, dass ihre Masse unter einem
erhaltenden Nullfluss gleich dem vollständigen Pfadereignis ist. Wenn die
Nullmasse durch eine Einhüllende `D` begrenzt ist, dann hat die Überschreitung
`D <= alpha*q*Q` eine Ereignismasse von höchstens `alpha*q`. Dieser Vergleich
verwendet keine Division und bleibt auf Nullmasse-Historien definiert; das
Verhältnis selbst muss kein Supermartingal sein. Eine endliche, vordeklarierte
Familie mit Gesamtzuweisung von höchstens eins hat ein Vereinigungsrisiko von
höchstens `alpha`, einschließlich überlappender Ereignisse.

Verzögerte Veröffentlichung ist abgedeckt, wenn jeder veröffentlichte Pfad eine
echte frühere Schwellenüberschreitung aus demselben Experiment beibehält. Das
ausgewählte Pfadereignis ist dann eine Teilmenge des Überschreitungsereignisses,
sodass seine Wahrscheinlichkeit derselben Schranke gehorcht. Die Auswahl kann
von der vollständigen endlichen Historie abhängen; sie muss nicht die früheste
Überschreitung veröffentlichen. Dies autorisiert weder einen neuen Prädiktor,
eine rückwirkende Experimentgrenze, eine geänderte Zuweisung noch eine erfundene
Überschreitungsquittung. Eine Implementierung muss die Eigentümerschaft und das
kausale Präfix bewahren, die die Veröffentlichung mit ihrer ursprünglichen
Überschreitung verbinden.

Das Theorem erfordert vollständige Ausgangszweige, kausale prädiktive Masse und
punktweise Nulldominanz. Es leitet diese Eigenschaften nicht aus einer
erfolgreichen nativen Spur ab. Wahrscheinlichkeitssemantik mit unendlichem
Horizont, adaptive Deklarationen, beibehaltene Zeileneigentümerschaft und die
exakte Likelihood-Berechnung der Implementierung erfordern ihre eigenen
Entsprechungsbeweise.

Dies sind explizite bedingte Garantien. Der Beweis leitet weder
Null-Likelihood-Dominanz, kausale Kontextauswahl noch ein gültiges
eingefrorenes Trainings- und Auswertungsprotokoll aus Häufigkeiten ab. Der
Prädiktor jedes Tests muss auf demselben vollständigen Stichprobenraum eine
Gesamtmasse von höchstens eins besitzen; ein Rand- oder Präfix-Score allein
liefert diese Prämisse nicht. Stoppen bei unendlichem Horizont, native
Zähleraktualisierungen, Alphabetidentitäten, Likelihood-Berechnung und
tatsächliche Zulassungsentscheidungen erfordern weiterhin gesonderte Evidenz.

Benannte abhängige Pfadbildung prüft die Basispfad-Evidenz, den Familienträger
und beide Endpunktfasern. Homogene Reduktion erfordert tatsächliche
Reflexivitätsevidenz; gleiche Schleifenendpunkte allein genügen nicht. Siehe
[kubische Reduktionen](/de/docs/verification/cubical-hott#computational-univalence)
für die umgebenden Prüfer- und externen Beweiser-Grenzen.

Gewöhnlicher Pfadtransport prüft den Quellwert gegen den linken Typ des Pfades
und gibt seinen rechten Typ zurück. Nur reflexive Evidenz berechnet sich zum
Quellwert. Verallgemeinerter kubischer Transport mit einer Regularitätsfläche
wird von diesem benannten Term nicht unterstützt.

Rohe benannte `CoreTerm::HComp` und `CoreTerm::Glue` werden zurückgewiesen
(`UnsupportedCubical`), da allgemeine Dimensionsbindung, beliebige partielle
Elemente und beliebige abhängige Verklebungsäquivalenzen außerhalb des benannten
Kernprüfers liegen. Ihre Rohsyntax kann keine Flächenreduktionen autorisieren.
Unabhängig davon stellt `crates/verum_kernel/src/total_glue.rs` abgeleitete
strikte Glue-Regeln (`GlueIndex`, `TotalGlue`, `GlueEquivalence`, `GlueCover`,
`PartialGlue`) für strikte Isomorphismen über dem beschränkten
`Pi`/`Sigma`/`Path`-Fragment auf einer implizierten Fläche oder endlichen
partiellen Überdeckung bereit, die Projektionen sowie Intervall- oder
Termsubstitutionen über gewöhnliche Kernel-Urteile per Replay prüfen; diese
abgeleiteten Regeln weisen weder beliebigen `CoreTerm::Glue`-Termen noch
allgemeinen abhängigen Äquivalenzen Typisierungs- oder Reduktionsregeln zu. Die
gemeinsame kanonische Flächenalgebra (`cofibration.rs`) und ihr
bereichsgebundenes Parser-Lowering ersetzen zusammen mit der
De-Morgan-Intervallalgebra (`interval.rs`) und dem expliziten Dimensionsbereich
in `Context` keine allgemeine Kan-Komposition. Höhere induktive Elimination wird
zurückgewiesen, da Pfadkohärenz-Evidenz nicht geprüft wird.

Vollständige Korrektheit des benannten Kalküls und vollständige
Ende-zu-Ende-Abdeckung von Oberflächenbeweisen sind nicht nachgewiesen.
Externer Beweisexport unterliegt weiterhin den Einschränkungen, die unter
[Beweisexport](/de/docs/verification/proof-export) beschrieben sind.

## Siehe auch {#see-also}

- **[SMT-Integration](/de/docs/architecture/smt-integration)** — das
  umgebende SMT-Subsystem (Solver-Adapter, Beweissuch-Taktiken).
- **[Verifikation → Graduelle Verifikation](/de/docs/verification/gradual-verification)** — benutzerseitiges Modell, `@framework(...)`-Attribut, Audit der Vertrauensgrenze.
- **[Verifikation → SMT-Routing](/de/docs/verification/smt-routing)** —
  Richtlinie zur Solver-Auswahl.
- **[Beweis-Standardbibliothek → PCC](/de/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  Zertifikatsformat.
