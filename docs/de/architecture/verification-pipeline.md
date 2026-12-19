---
sidebar_position: 8
title: Verifikationspipeline
description: "Das SMT-Verifikations-Subsystem — VCGen, Routing, Portfolio, Beweisextraktion, Caching."
locale: "de"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "8382ac41064143a8"
slug: "/de/docs/architecture/verification-pipeline"
---

# Verifikationspipeline {#verification-pipeline}

Diese Seite dokumentiert die interne Architektur von Verums **SMT-Verifikations-Subsystem**
für Compiler-Entwickler. Das Subsystem besitzt zwei
Aufrufpunkte in der Kompilierungspipeline:

:::note{title="Die Solver-Wahl ist ein Implementierungsdetail"}
Die Sprachschicht kommuniziert mit einem abstrakten SMT-Backend. Die aktuelle
Veröffentlichung verteilt Anfragen über den Capability-Router an einen oder
mehrere Solver-Adapter; ein Verum-nativer Solver befindet sich auf der Roadmap.
Konkrete Solver-Namen weiter unten sind Hinweise zur aktuellen Implementierung
und kein Bestandteil von Verums Sprachvertrag.
:::

- **Phase 3a — Vertragsverifikation** — entlädt `contract#"..."`-Literale,
  bevor der Typprüfer die annotierte Funktion sieht.
- **Phase 4 — Verfeinerungs- / abhängige Verifikation** — läuft als
  Unterschritt der semantischen Analyse (der `DependentVerifier`) und sammelt
  Verifikationspflichten für Verfeinerungstypen, `ensures`- / `requires`-Klauseln
  sowie Schleifeninvarianten.

Ergebnisse aus beiden fließen in die VBC-Codegenerierung von Phase 5 als Hinweise
zur Stufen-Hochstufung und Grenzprüfungs-Elimination ein. Für das benutzerseitige
Modell siehe **[Graduelle Verifikation](/de/docs/verification/gradual-verification)**;
für die Richtlinie zur Solver-Auswahl siehe **[SMT-Routing](/de/docs/verification/smt-routing)**.

## Übersicht der Unterphasen {#sub-phase-overview}

Die interne Nummerierung (5.1–5.7) unten bezeichnet die eigenen internen
Stufen des Subsystems — die Solver-Arbeit, nicht die öffentlichen Pipeline-Phasen.

| Unterphase | Stufe                                    | Zusammenfassung                                                                        |
|------------|------------------------------------------|----------------------------------------------------------------------------------------|
| **5.1**    | Sammlung von Verifikationspflichten      | Verfeinerungstypen, `requires` / `ensures`, Schleifeninvarianten, CBGR-Hinweise        |
| **5.2**    | SMT-Kodierung                            | `verum_smt::expr_to_smtlib` + Injektion reflektierter Definitionen                     |
| **5.3**    | Capability-Router                        | Theorieklassifikation → Adapter / Portfolio                                            |
| **5.4**    | Executor                                 | synchron / Portfolio / Kreuzvalidierung, Timeout pro Verifikationspflicht              |
| **5.5**    | Beweisextraktion & Zertifizierung        | Solver-Protokoll → Verum-Beweisterm (maschinengeprüft bei `@verify(certified)`)        |
| **5.6**    | Caching                                  | SMT-LIB-Fingerabdruck → Ergebnis, `target/smt-cache/`                                  |
| **5.7**    | Grenzprüfungs-Elim. & CBGR-Hinweise      | Phase 6 über beweisbar sichere Array-Zugriffe und Referenzstufen informieren            |

```mermaid
flowchart TD
    IN[["Verifizierte HIR<br/>(aus Phase 4)"]]
    S1["5.1 · Sammlung von Verifikationspflichten<br/><i>Verfeinerungen, ensures/requires,<br/>Schleifeninvarianten, CBGR-Hinweise</i>"]
    S2["5.2 · SMT-Kodierung<br/><i>expr_to_smtlib + reflektierte Definitionen</i>"]
    S3["5.3 · Capability-Router<br/><i>Theorieklassifikation →<br/>Adapter / Portfolio</i>"]
    S4["5.4 · Executor<br/><i>synchron · Portfolio ·<br/>Kreuzvalidierung · Timeout</i>"]
    S5["5.5 · Beweisextraktion & Zertifizierung<br/><i>Solver-Protokoll → Verum-Beweisterm</i>"]
    S6["5.6 · Caching<br/><i>SMT-LIB-Fingerabdruck → Ergebnis</i>"]
    S7["5.7 · Grenzprüfungs-Elimination & CBGR-Hinweise<br/><i>sichere Array-Zugriffe · Stufen</i>"]
    OUT[["Annotierte HIR + Beweiszertifikate"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Sammlung von Verifikationspflichten {#5-1-obligation-collection}

Durchläuft die typisierte HIR und erzeugt eine `VerificationObligation` pro
logischer Aussage, die gelten muss:

Jede `VerificationObligation` trägt einen Bezeichner, eine Art, die im Scope
befindlichen Bindungen, die ihren Kontext bilden, ein Zielprädikat, den
Quelltext-Span, aus dem sie erzeugt wurde, sowie einen Verifikationsmodus
(`runtime` / `static` / `smt` / `portfolio` / `certified`).

Die Aufzählung `ObligationKind` deckt jeden Grund ab, aus dem eine
Verifikationspflicht erhoben werden kann:

| Art                        | Quelle |
|----------------------------|--------|
| `RefinementWellFormed`     | Ein Verfeinerungstyp wie `Int { self > 0 }`. |
| `RefinementSubsumption`    | Eine Einschränkungs- / Subtyping-Grenze. |
| `Precondition`             | Eine `where requires`-Klausel. |
| `Postcondition`            | Eine `where ensures`-Klausel. |
| `LoopInvariant`            | Eine `invariant`-Klausel. |
| `LoopTermination`          | Eine `decreases`-Klausel. |
| `ArrayBounds`              | Ein `xs[i]`-Zugriff mit nicht-trivialem Index. |
| `ContextCapability`        | Eine Prüfung auf Capability-Subsumption. |
| `ReferencePromotion`       | Anfrage zur Stufen-Hochstufung (`&T → &checked T`). |
| `PatternExhaustiveness`    | Eine Vollständigkeitsprüfung für `match`. |

Quellen: `verum_compiler::phases::verification_phase::collect_obligations`
sowie Hooks in `verum_types::infer`, die während der Flussanalyse
Verifikationspflichten erzeugen.

## 5.2 — SMT-Kodierung {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` übersetzt Verum-Ausdrücke nach SMT-LIB 2.6.
Der Übersetzer behandelt:

- Primitive Typen → SMT-Sorten (`Int`, `Real`, `Bool`, `Bitvector N`).
- Algebraische Datentypen → SMT-`declare-datatypes`.
- Reflektierte Prädikate → `declare-fun` zuzüglich eines allquantifizierten
  definierenden Axioms (keine rekursive Kodierung).
- Generische Instanziierungen → monomorphisierte SMT-Sorten.
- Kubische / Pfadtypen → projiziert auf ihren Berechnungsinhalt.

Injektion reflektierter Definitionen: Die Teilmenge der von der aktuellen
Verifikationspflicht aus erreichbaren reflektierten Funktionen wird (über
transitive Hülle) gesammelt und deren Rümpfe werden vor dem
`(assert (not goal))` der Verifikationspflicht als `(define-fun-rec …)`
ausgegeben.

## 5.3 — Capability-Router {#5-3-capability-router}

`verum_smt::capability_router` klassifiziert jede Verifikationspflicht nach
Theorienutzung. Der Klassifikator durchläuft den Ziel-AST und markiert ihn mit
den Theorien, die er berührt; der Router bildet die Theoriemenge anschließend auf
eine Adapterwahl ab.

| Angetroffene AST-Form            | Hinzugefügtes Theorie-Tag |
|----------------------------------|---------------------------|
| Add / Sub / Mul                  | LIA                       |
| Mul zweier Nicht-Konstanten      | NIA (nichtlinear)         |
| Bit-and / Bit-or / Shift         | BV                        |
| Index / Length                   | Array                     |
| Concat / Matches                 | String                    |
| Forall / Exists                  | Quantifier                |

Die Abbildung von der resultierenden Tag-Menge auf eine Adapterwahl folgt den
untenstehenden Regeln. Der Router benennt keinen konkreten Solver — er wählt
den am höchsten eingestuften Adapter, dessen deklarierte Fähigkeiten die
Tag-Menge abdecken. Wenn der Portfolio-Modus aktiv ist, treten mehrere Adapter
im Wettlauf gegeneinander an.

| Tag-Menge                                        | Adapterwahl |
|--------------------------------------------------|-------------|
| Teilmenge von `LIA ∪ BV ∪ Array ∪ Quantifier`    | Adapter mit größter Stärke in linearer Arithmetik. |
| Enthält `String` oder `NIA`                      | Adapter mit größter Stärke in diesen Theorien. |
| Enthält `FiniteModelFinding`                     | Adapter, der Finite-Model-Finding anbietet. |
| Andernfalls (und Portfolio-Modus aktiv)          | Verfügbare Adapter parallel gegeneinander laufen lassen. |
| Andernfalls                                      | Standardmäßig eingestufter Adapter. |

## 5.4 — Executor {#5-4-executor}

Drei Ausführungsstrategien:

| Modus | Verhalten | Auslöser |
|---|---|---|
| **Single** | An den vom Router gewählten Solver senden; auf Ergebnis warten | `@verify(formal)` |
| **Portfolio** | Beide Solver plus Beweissuche parallel; erste Antwort gewinnt | `@verify(thorough)` / `@verify(reliable)` |
| **Cross-validate** | Portfolio plus eine orthogonale Technik; Übereinstimmung erforderlich; Fehler bei Abweichung | `@verify(certified)` |

Timeout: standardmäßig 5 s pro Verifikationspflicht, konfigurierbar über
`verum.toml [verify] solver_timeout_ms`. Bei einem Timeout wiederholt die
Fallback-Strategie (standardmäßig `other-solver`) den Versuch mit dem nicht
bevorzugten Solver.

## 5.5 — Beweisextraktion und Zertifizierung {#5-5-proof-extraction-certification}

Für Verifikationspflichten mit `@verify(certified)`:

1. Der Solver wird angewiesen, ein Beweisprotokoll auszugeben (`(set-option :produce-proofs true)`).
2. Das Protokoll wird in einen AST aus Inferenzschritten geparst.
3. Die Schritte werden in Verums Aufzählung `ProofTerm` normalisiert:

```verum
type ProofTerm is
    | ByAssumption(obligation_id: UInt64)
    | ByReflexivity
    | BySymmetry(Heap<ProofTerm>)
    | ByTransitivity { left: Heap<ProofTerm>, right: Heap<ProofTerm> }
    | ByInduction    { base: Heap<ProofTerm>, step: Heap<ProofTerm> }
    | ByTactic       { name: Text, args: List<ProofTerm> }
    | ByAxiom        { axiom: Text }
    | BySubst        { lhs: Expr, rhs: Expr, proof: Heap<ProofTerm> }
    | ByCase         { scrutinee: Expr, arms: List<ProofTerm> };
```

4. Ein Verifizierer prüft jeden Schritt gegen die Axiome + den Kontext — dies
   ist die Maschinenprüfung.
5. Bei Erfolg wird der Beweisterm in die Sektion `proof_certificates` des
   VBC-Archivs serialisiert.

**Beweistilgung (Proof Erasure)** (Standard, gesteuert über `[codegen] proof_erasure`):
Beweisterme werden markiert und vor der VBC-Codegenerierung in Phase 5
entfernt. Das fertige Binary trägt **keinerlei Laufzeitkosten für die
Beweisverifikation** — nur die Metadaten, die zur Offline-Rekonstruktion der
Beweise erforderlich sind.

## 5.6 — Caching {#5-6-caching}

**Schlüssel**: SHA-256 des SMT-LIB-Abfragetextes zuzüglich des Solver-Versionstupels.

**Speicherung**: `target/smt-cache/`, eine Datei pro Verifikationspflicht, Wert ist
`Result` (sat / unsat / unknown / timeout) zuzüglich optionalem Beweis-Blob.

**Invalidierung**:
- Änderung am Text der Verifikationspflicht → neuer Hash, kein Treffer.
- Solver-Upgrade → Abweichung des Versionstupels, Invalidierung.
- Manuell: `target/.verum-cache/smt/` löschen oder `verum clean --all` ausführen.

Beobachtete Trefferquote: 60–70 % bei typischen inkrementellen Builds.

## 5.7 — Grenzprüfungs-Elimination und CBGR-Hinweise {#5-7-bounds-elimination-cbgr-hints}

Ergebnisse des Verifizierers fließen vorwärts in die VBC-Codegenerierung von
Phase 5 und die Monomorphisierung von Phase 6 ein:

- **Array-Grenzprüfungs-Elimination**: Wenn der Solver `i < xs.len()` für
  jeden Aufrufort beweist, wird die Grenzprüfung vor der Codegenerierung
  entfernt.
- **Referenzstufen-Hochstufung**: Wenn die Escape-Analyse +
  Verfeinerungsergebnisse beweisen, dass eine `&T`-Referenz niemals über ihren
  Scope hinaus gespeichert wird, wird sie auf `&checked T` hochgestuft — die
  Codegenerierung emittiert `RefChecked` statt `Ref`, ohne Laufzeitkosten.
- **Capability-Elision**: Ein `Database with [Read]`, das niemals eine
  `Write`-erfordernde Methode erreicht, überspringt die Capability-Prüfung.

Die Ausgabe des Subsystems enthält eine `HintTable`, die von der
VBC-Codegenerierung und von späteren verfeinerungsbewussten Durchläufen
(`passes/cbgr_integration.rs`) konsumiert wird.

## Performanz {#performance}

Empirisch auf einem gemischten Projekt mit 50 K-LOC, Apple M3 Max:

| Theoriemix       | Anzahl | Median (ms) |  p95 | Adapter-Dispatch |
|------------------|-------:|------------:|-----:|------------------|
| Nur LIA          |  2 100 |           8 |   35 | Adapter für lineare Arithmetik |
| LIA + Bitvektor  |    940 |          14 |   60 | Adapter für lineare Arithmetik |
| LIA + String     |    110 |          45 |  180 | String-fähiger Adapter         |
| Nichtlinear (NIA)|     42 |         320 | 1800 | nichtlinear-fähiger Adapter    |
| Kubisch / Pfad   |     18 |         120 |  400 | Kubische Taktik → SMT-Schicht  |
| **gesamt**       |  3 210 |          12 |   85 | — |

## Telemetrie {#telemetry}

`VERUM_SMT_TELEMETRY=1` schreibt einen JSONL-Stream nach
`.verum/telemetry/routing.jsonl`:

```json
{"obligation": "search/postcond#3", "theories": ["lia","array"], "routed": "primary", "ms": 8, "result": "unsat"}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "string-capable", "ms": 72, "result": "unsat"}
{"obligation": "crypto/invariant#7", "theories": ["lia","bv"], "routed": "portfolio", "primary_ms": 20, "complementary_ms": 35, "agreed": true}
```

Wird verwendet, um den Capability-Router zu optimieren und Regressionen über
Solver-Upgrades hinweg zu erkennen.

## Vertrauenswürdiger Kernel {#trusted-kernel}

Die Verifikation verfügt über getrennte Prüfpfade. Der benannte Kalkül
`CoreTerm` wird von `verum_kernel` geprüft; portable Zertifikate nutzen den
kleineren `verum_proof`-Kalkül mit direktem Prüfer und
Normalization-by-Evaluation-Prüfer. Unabhängiges Lean-Replay deckt ausgewählte
portable Zertifikatsformen ab. Eine erfolgreiche Prüfung in der einen
Darstellung begründet keine Abdeckung der anderen.

### Prüf-APIs {#checking-apis}

| Einstiegspunkt | Rolle |
|----------------|-------|
| `infer` | Typ eines benannten Terms aus seinem Kontext und der Axiom-Registry herleiten. |
| `verify_full` | Zielformung prüfen und den Beweistyp im induktionsfreien Fragment mit dem Ziel vergleichen. |
| `infer_with_inductives` | Herleitung mit einer expliziten Registry induktiver Deklarationen. |
| `verify_with_inductives` | Zielformung und einen Beweis gegen diese Registry prüfen. |
| `replay_smt_cert` | Den Zeugen eines unterstützten Zertifikats rekonstruieren; ein Solver-Urteil allein reicht nicht aus. |

Die gewöhnliche induktive Elimination prüft die vollständige Zweigfamilie, die
Konstruktor-Zugehörigkeit, die Parameter-Instanziierung sowie rekursive
Hypothesen. Konstruktoren tragen ihre besitzende Deklaration; eine lokale
Variable mit derselben Schreibweise ist kein Konstruktor. Rekursive Felder
stammen aus der Deklaration vor der Parametersubstitution. Geschachtelte
Rekursion erfordert strikte Positivität, die anhand der Definition des
Containers geprüft und nicht aus seinem Namen angenommen wird.

Die Typkonversion bewahrt die lexikalische Bindung und unterscheidet freie von
gebundenen Variablen. Typparameter und Konstruktorfelder müssen das Universum
der Deklaration respektieren. Das Deklarationsschema stellt noch kein separates
Universumsparameter-Teleskop für jeden Datentypparameter bereit.

Deklarationen werden vor der Aufnahme geprüft. Transparente Definitionen müssen
geschlossene, wohltypisierte Rümpfe zu ihren deklarierten Typen besitzen.
Gegenseitig abhängige Induktive werden atomar aufgenommen, nachdem Feldtypen,
Universumsschranken, Parameter-Scope und strikte Positivität gegen jedes
Mitglied der Gruppe geprüft wurden. Unbekannte Typnamen sind Fehler. Registries
bewahren Abhängigkeitsidentitäten und lehnen eine spätere Umgebung ab, die eine
Abhängigkeit durch eine andere Deklaration desselben Namens ersetzt.

Quotientenelimination unterstützt relationsrespektierende Abbildungen in einen
konstanten Ergebnistyp. `QuotElim` trägt einen expliziten `respect`-Beweis:
verwandte Eingaben müssen gleiche Ausgaben erzeugen. Formung, Einführung, die
Fallfunktion und dieser Beweis werden im Kernel geprüft. Ein echt abhängiges
Quotienten-Motiv wird zurückgewiesen, bis abhängige Transportkohärenz
unterstützt wird. Gewöhnlicher Transport prüft, dass der Pfad Typen in Relation
setzt und dass der Wert seinen Quelltyp bewohnt.

### Vertrauenswürdige Rechenbasis (TCB) {#trusted-computing-base}

Eine Beweisaussage hängt von dem tatsächlich aufgerufenen Prüfer, seiner
Implementierung und Laufzeitumgebung sowie allen über seinen Kontext oder seine
Axiom-Registry bereitgestellten Annahmen ab. Unabhängiges Replay fügt eine
separate Prüfung nur für genau die Aussage und Zertifikatsdarstellung hinzu, die
es akzeptiert. Der Rust-Compiler, gelinkte Abhängigkeiten und die
Ausführungsumgebung bleiben Teil der nativen Prüfgrenze.

Taktiken, Elaboration und Solver-Suche sind dazu bestimmt, Evidenz für die
Prüfung zu erzeugen. Ihre Ausgabe, ein Audit-Eintrag oder ein rekonstruierter
diagnostischer Beweisbaum stellt für sich genommen noch keine Beweisannahme dar.
Siehe [Beweis-Redlichkeit](/de/docs/verification/proof-honesty) für die
Unterscheidung zwischen Evidenz und Audit-Metadaten.

### Aktuelle Einschränkungen {#current-limitations}

Höhere induktive Elimination wird zurückgewiesen, weil die Named-Term-API die
erforderliche Pfadkohärenz-Evidenz noch nicht prüft. Ihre Deklarations- und
Signaturdaten dürfen nicht als akzeptierter höherer induktiver Beweis
interpretiert werden.

Der Kalkül für portable Zertifikate unterstützt induktive Deklarationen erster
Ordnung, eigene Konstruktoren, abhängige Induktion und transparente lokale
Definitionen. Seine Substitutions- und Normalization-by-Evaluation-Prüfer sowie
der unabhängige Lean-Referenzprüfer führen für dieses Fragment ein Replay durch.
Direkte rekursive Felder erhalten explizite Induktionshypothesen. Feldtypen von
Konstruktoren dürfen von vorangehenden Feldern abhängen; die Konstruktion setzt
deren tatsächliche Werte ein, und die Induktion bewahrt diese Abhängigkeiten,
während sie rekursive Hypothesen einfügt. Selbstreferenzen und
Vorwärtsreferenzen in Feldtypen werden zurückgewiesen. Indizierte Familien tragen
ein geprüftes Indexteleskop, Konstruktor-Ergebnisindizes und direkte rekursive
Felder an expliziten Indizes. Ihre Induktionsmotive quantifizieren sowohl über
Indizes als auch über Werte. Gegenseitig rekursive Gruppen sowie geschachtelte
oder funktionswertige Rekursion bleiben außerhalb dieses portablen Fragments.
Benannte Deklarationen müssen übersetzt und geprüft werden; sie werden nicht
automatisch zu portablen Zertifikaten. Allgemeine abhängige Record-Elimination
und Kontrollen mit veränderter Evidenz werden durch
`verification/certificates/check_dependent_constructors.py` per Replay geprüft.
Allgemeine indizierte Vektorlängenerhaltung und Kontrollen fehlerhafter Indizes
werden durch `verification/certificates/check_indexed_induction.py` per Replay
geprüft.

Die Einführung abhängiger Paare nutzt die erwartete Familie: Für ein Ziel
`Σ(y : A). B(y)` verifiziert der Prüfer den ersten Wert zu `A` und den zweiten
zu `B(first)`. Dieser erwartete Typ propagiert durch Funktionen, Argumente,
Konstruktorfelder, Induktionszweige und Identitätselimination. Ein Zeuge, der
mit Evidenz über einen anderen Wert gepaart ist, wird zurückgewiesen. Die
portablen Substitutions- und Normalization-by-Evaluation-Algorithmen sowie das
unabhängige Lean-Replay prüfen diese Regeln. Dies begründet weder vollständige
Prüfer-Korrektheit noch erweitert es die unterstützte Grammatik induktiver
Deklarationen.

Erwartete Familien erreichen Einführungen auch über transparente lokale
Definitionen, einschließlich Alias-Ketten und Verwendungen unter späteren
Bindern. Jede Definition wird vor der Verwendung geprüft, auch wenn sie
unbenutzt bleibt. Dies verfeinert nicht den deklarierten Typ eines beliebigen
Funktionsergebnisses oder einer Kontextannahme: diese behalten ihre angegebenen
Typen. Das Normalisieren eines ungeprüften Ausdrucks würde relevante
Verifikationspflichten tilgen.

Der Lean-Referenzprüfer verwendet totale Operationen für Binder-Traversierung,
Substitution und Fuel-begrenzte Weak-Head-Reduktion. Allgemeine Beweise
etablieren Traversierungskomposition, Aufhebung von Lifting/Lowering sowie
Substitution nach dem Einfügen eines frischen Binders, einschließlich
geschachtelter Datentypfelder. Diese Beweise betreffen die ausführbaren
Termoperationen; Typerhaltung, der vollständige Prüfalgorithmus und die
Entsprechung zur Rust-Implementierung bleiben separate Verifikationspflichten.
Das Beweismodul ist `VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` beweist Scope-Erhaltung unter
Kontexterweiterung, Lifting und Substitution sowie dass jedes vom
Referenzverifizierer akzeptierte Zertifikat einen geschlossenen Beweis und ein
geschlossenes Ziel besitzt. Native Aufnahme und unabhängiges Replay prüfen den
Scope vor der Normalisierung. Scope stellt sicher, dass Variablen gebunden sind;
er begründet weder Typisierung noch logische Korrektheit.

`VerumExternalReplay.ReductionScope` beweist, dass jede Fuel-begrenzte
Weak-Head-Reduktion den Scope bewahrt, einschließlich Konstruktor-Induktion und
abgebrochener Läufe. `VerumExternalReplay.ReductionSemantics` verbindet jedes
Evaluator-Ergebnis mit einer endlichen Folge expliziter Beta-, Let-,
Projektions-, Identitätstransport- und Induktionsschritte. Die Regeln setzen
nicht die Korrektheit des Evaluators voraus. Erschöpfung des Fuels kann einen
reduzierbaren Term zurücklassen, sodass Erreichbarkeit keine Normalität
impliziert. Diese Ergebnisse begründen noch weder Typerhaltung noch die
Entsprechung zum Rust-Prüfer.

Ausführungsrichtlinien-Zertifikate prüfen außerdem bedingte Aktions- und
Fortsetzungsidentität, Erhaltung fremder Warteschlangen, Verweigerung von
Gutschrift nach Fehler oder Unwind sowie Belegerhaltung durch Interpretation
hindurch. Eine fehlgeschlagene Interpretation bleibt nach späteren
Transformationen unzulässig. Transportbestätigung und Berechtigung zur
Ergebnisgutschrift sind getrennte Tatsachen. Dies sind allgemeine Gesetze des
expliziten Richtlinienmodells, die zusammen mit Kontrollen zur Zurückweisung
veränderter Richtlinien geprüft werden; die Entsprechung zu Anwendungscode,
affinem Verbrauch, Adaptertreue und dauerhafter Zustellung bleiben separate
Verifikationspflichten. Der reproduzierbare Einstiegspunkt ist
`verification/certificates/check_dispatch_contract.py`.

Die Lokalität der Kandidatenunterstützung wird als separater bedingter Vertrag
geprüft. Bei einem festen gültigen Kandidaten bewahrt das Beibehalten von
Zugehörigkeit und Unterstützungszeugen auf einer nichtleeren zugelassenen
Domäne die Zulassung derselben Domäne. Zeit- und Ereignisunterstützung können
unterschiedliche Zeugen haben. Die Auswahl aus der berechtigten Menge behält die
Zugehörigkeit zum vollständigen Situationsuniversum; ein Identitätsvergleich
erfordert dieselbe Domäne und denselben Bewertungskontext. Diese Gesetze auf
Prädikatebene beweisen keine arithmetischen Schwellenwerte, statistische
Konfidenz, Optimierer-Vollständigkeit oder Anwendungsentsprechung. Das
Erweitern des vollständigen Universums kann die Auswahlkosten verändern. Der
reproduzierbare Einstiegspunkt des Prüfers ist
`verification/certificates/check_candidate_locality.py`.

Allgemeine endliche Ausführung und Beobachtungserhaltung werden mithilfe dieses
Fragments geprüft. Die Aussage erfordert Schrittkommutation bei jeder ausgeführten
zulässigen Aktion und bewahrt besuchte Zustände, Terminierung und
Ablehnungs-Payloads. Sie begründet weder Programmauswahl, Lernen, tatsächliche
externe Effekte noch die Entsprechung einer beliebigen Implementierung zu diesen
Prämissen. Siehe
[allgemeine Trace-Zertifikate](/de/docs/architecture/differential-lean-checker#general-trace-certificates).

Die retrospektive Initialisierung besitzt ein konstruktives Kriterium: Auf jeder
belegten Faser erreichbarer Historie hat der abgefragte Zustand genau dann einen
eindeutigen kompatiblen Wert, wenn die Abfrage auf dieser Faser konstant ist.
Für eine unerreichbare Diagnose wird kein Wert benötigt. Verfeinerung
transportiert die gesamte Familie kompatibler Zustände, indem sie jeden
Historienzeugen beibehält; sie wählt keinen willkürlichen Repräsentanten und
setzt den Zustand nicht auf einen Standardwert zurück. Diese Aussagen sind in
`VerumExternalReplay.DiagnosticFactorization` bewiesen und werden nativ über
`verification/certificates/check_diagnostic_fibres.py` per Replay geprüft. Das
Eindeutigkeitskriterium liefert selbst noch keinen ausführbaren
Rekonstruktionsalgorithmus.

Exakte Einschritt-Transporte komponieren ebenfalls: Wenn jede Einbettung mit
ihrer partiellen Ausführung über `Option.map` kommutiert, tut dies auch ihre
Komposition. Definiertheit wird erhalten und reflektiert; Injektivität der
Komposition erfordert zusätzlich die Injektivität beider Einbettungen. Diese
bedingten Gesetze haben direkte Lean-Beweise in
`VerumExternalReplay.ExactTransports` und portables Replay über
`verification/certificates/check_exact_transports.py`. Sie verifizieren weder
eine Akquisitionsgrammatik, einen Lerner, eine Implementierung noch empirische
Generalisierung.

Typisierte endliche Registerprogramme haben einen separaten strukturellen
Erhaltungssatz in `VerumExternalReplay.TypedPrograms`. Kontextindizierte
Referenzen erlauben Eingaben und frühere Register, einschließlich gemeinsam
genutzter Zwischenergebnisse; heterogene Argumentlisten erzwingen die Signatur
jedes Primitivs. Die Übersetzung expandiert jedes Quellprimitiv in ein
endliches Zielprogramm mit Capture-vermeidender Substitution und
Fortsetzungsverknüpfung. Bei exakter Primitiv- und Literal-Entsprechung bewahrt
der Satz das gesamte `Option`-Ausführungsergebnis auf jeder übersetzten Eingabe,
einschließlich eines Fehlschlags bei einer Instruktion, deren Ergebnis ungenutzt
bleibt.

Quell- und Zielsorten können sich unterscheiden, und mehrere Quellsorten können
auf dieselbe Zielsorte abgebildet werden. Register-Umbenennung bewahrt
Positionen, und expandierte Programme dürfen Zwischensorten außerhalb des Bildes
dieser Abbildung verwenden. Definiertheit wird erhalten und reflektiert; die
Reflektion eines bestimmten Ergebnisses erfordert zusätzlich eine injektive
Wertübersetzung für diese Ergebnissorte. Diese Aussagen decken reine
deterministische partielle Operationen und endliche Eager-Programme ab. Sie
begründen keine Effekte, rekursive Ausführung, Ressourcenkosten oder
Compiler-/Laufzeitentsprechung. Replay und Kontrollen mit veränderten Beweisen
sind über `verification/external/lean/check_typed_programs.py` verfügbar.

`ProgramTotality` leitet exakte Erfolgsbedingungen aus dieser typisierten IR ab.
Ein Zertifikat liefert eine Eingabe-Vorbedingung und eine Ausgaberelation; seine
schwächste Vorbedingung gilt genau dann, wenn der bestehende Evaluator einen
Wert zurückgibt, der diese Relation erfüllt. Beweise für Primitiv-Domänen
komponieren mit Fortsetzungsverträgen und bewiesener Programmverknüpfung.
Dieselbe Bedingung gilt über die Absenkung endlichen Codes hinweg, sodass
ungenutzte fehlschlagende Aufrufe, unaufgelöste Operanden und abwesende
Aufrufziele nicht aus einem Totalitätsargument verschwinden können. Geschlossene
Bedingungen sind entscheidbar, wenn das Ausgabeprädikat entscheidbar ist. Diese
Gesetze decken endlichen Eager-Code ab; native Ressourcenvervollständigung,
rekursive Ausführung und Branch/Fold-Entsprechung erfordern separate Beweise.

Der native portable Kalkül prüft dasselbe allgemeine Makro-Erhaltungsgesetz,
einschließlich seiner Korollare zur Definiertheit und zur injektiven
Ergebnisreflektion. Kontextindizierte Referenzen, heterogene Umgebungen,
Substitution und Fortsetzungsverknüpfung sind gewöhnliche geprüfte
Definitionen. Umgebungen sind abgeleitete abhängige Produkte; die Beweise
nutzen strukturelle Induktion und Identitätstransport ohne Annahme von
Funktionsextensionalität. Sowohl native Algorithmen als auch der unabhängige
Lean-Replay-Prüfer validieren die erzeugten Zertifikate über
`verification/certificates/check_typed_programs.py`. Kontrollen mit geänderter
Evidenz weisen ausgelassene Entsprechungs- und Injektivitätsprämissen zurück.
Ausführungskontrollen decken zusammengeführte Quellsorten, ziel-eigene
Zwischensorten, ungenutzte fehlschlagende Instruktionen und Register-Capture ab.

Das native Zertifikat quantifiziert über Sorten- und Wertträger des
Basisuniversums; das direkte Lean-Theorem erlaubt unabhängige Universumsstufen.
Dies sind Modellerhaltungsergebnisse. Die Entsprechung zur
Quellsprach-Elaboration sowie zum tatsächlichen Compiler/Laufzeitsystem bleibt
eine separate Verifikationspflicht. Ein benannter Zertifikatserzeuger ist nicht
der Verum-Quellsprach-Elaborator.

Reine partielle Beobachter verwenden einen Anfangszustand, eine Update-Operation
und eine separate Lese-Operation. Replay stimmt mit dem Online-Fold auf jeder
endlichen geordneten Ereignishistorie überein. Anfangszustands-, Update- und
Lesekommutation implizieren exakte Beobachtungserhaltung und
Definiertheitsreflektion; diese Transporte komponieren. Produkte erfordern beide
Komponenten: ihre Update- und Lesedomänen sind die Schnittmengen der jeweiligen
Komponentendomänen. Ein undefiniertes Lesen blockiert Zustandsupdates nicht
stillschweigend, und ein ausstehendes Produkt kann nicht nur die Ausgabe einer
einzelnen Komponente zurückgeben.

Beobachter können sich die Update-Ausführung teilen, wenn sie gleiche
Anfangszustände und extensional gleiche reine deterministische partielle Updates
auf derselben geordneten Historie besitzen.
`VerumExternalReplay/SharedUpdates.lean` beweist, dass jedes separate Lesen
denselben resultierenden Zustand erhält. Ein fehlgeschlagenes Update behält
seine erste Fehlerposition, den vorangehenden Zustand, das Eingabeereignis und
den Fehler; das Anhängen von Ereignissen kann diese Ablehnung weder löschen noch
ersetzen. Gleiche Namen, Hashes oder stichprobenartige Ausgaben begründen die
Prämisse nicht, und verborgener veränderlicher Host-Zustand macht sie ungültig.
Diese Gesetze rechtfertigen die Faktorisierung der Modellberechnung; natives
Eigentum, Scheduling und Ressourcenkosten benötigen weiterhin unabhängige
Entsprechungsevidenz.

`VerumExternalReplay/SealedAppend.lean` bindet geprüfte Anhänge-Evidenz an die
Quelle, exakte Vorgänger- und Nachfolger-Historienidentitäten sowie die
vollständige Präfixlänge. Gleiche Inhalte unter verschiedenen Identitäten
erlauben keine Wiederverwendung. Fehlende Evidenz wählt den bestehenden Scan;
nicht passende Evidenz lehnt die Grenze ab. Induktion über zusammenhängende
akzeptierte Grenzen bewahrt die ursprüngliche Quelle und die Ereignisse. Das
Fortsetzen des bestehenden Update-Evaluators über das exakte Suffix bewahrt sein
Ergebnis, einschließlich der ersten Ablehnung. Diese Gesetze erfordern
unveränderliche Historien sowie gesetzmäßige, stabile Ereignisgleichheit; ein
`Arc` beweist für sich genommen keine der beiden Prämissen. Native
Arbeitsabrechnung und beibehaltenes Eigentum bleiben separate Prüfungen.

`VerumExternalReplay/PersistentEvents.lean` verbindet unveränderliche
Chunk-Wälder mit geordneten Ereignislisten. Jeder Zweig muss seine exakte
Ereignisanzahl cachen, und die äußere Länge eines Snapshots muss gleich der
Summe über seine Wurzeln sein. Unter diesen Invarianten stimmen Baum- und
Snapshot-Suche mit der Listenindizierung überein, einschließlich der Endgrenze.
Geordnete Carry-Merges bewahren den Vorgänger gefolgt vom neuen Suffix;
abgeschlossene Anhänge bewahren alte Indizes und legen Suffix-Indizes am
korrekten Offset offen. Das Fortsetzen des gemeinsamen Update-Evaluators bewahrt
daher sein Ergebnis und die erste Ablehnung. Unterschiedliche Chunk-Größen und
beibehaltene Forks ändern die Ereignisfolge nicht. Die Bindung von
Ereignisidentitäten an tatsächliche Laufzeiteigentümer, die Prüfung nativer
Übergänge sowie die Rechtfertigung von Balance- oder Ressourcenschranken sind
separate Verifikationspflichten. Diese Darstellungsgesetze ersetzen nicht die
bezahlte Präfix-Gleichheitsprüfung.

`check_persistent_history_export.py` prüft eingefrorene native Anhänge-Operationen
gegen diese Darstellung und bewahrt exakte Snapshot-, Knoten- und
Eingabeeigentümer-Identitäten. Es prüft Arbeitsablehnungen,
Veröffentlichungsreihenfolge, Indizierung und Anzahlen beibehaltener Eigentümer;
gemeldete Speicherkapazitäten werden nur als untere Schranken geprüft. Fehlende
Lebenszyklusfelder oder unbekannte Schemata lehnen das Replay ab. Das
reichhaltigere Randschema prüft außerdem zurückgegebene Anhänge-Eigentümer,
Vergiftung (Poison) nach einem Arbeitszähler-Unwind, Wiederholungsverhalten und
gemischte Vorwärts-/Rückwärts-Iteratorgrenzen. Labels ersetzen keine
Eigentümeridentität; die Cursor-Lebensdauer folgt den aufgezeichneten
Operationen. Diese endlichen Exporte verwenden abstrakte Ursprünge und
begründen weder physisches Laufzeiteigentum, beliebiges Panic-Verhalten noch die
Korrektheit der gesamten Engine.

`check_periodic_routing_export.py` prüft eine separate native automatische
Routing-Projektion: jede physische Aktion erhält höchstens ihren einzelnen
Akquisitions-Lease, periodische Grenzen bewahren den ausstehenden Eigentümer,
und eine erste Aufbewahrungsablehnung bleibt dauerhaft haften. Beglichene Belege
müssen ihre tatsächlichen Bewilligungen erhalten und mit den Ledger-Summen
übereinstimmen. Unabhängige native Läufe decken Null-Berechtigung, einen
pausierten Materialisierer sowie Kapazitätsablehnung über mehrere
Aufbewahrungsfenster hinweg ab. Diese Läufe haben keine installierten
Bestandskandidaten; sie begründen weder Bestandsaufbewahrungs- oder
Schadensentscheidungen, verborgenes VM-Eigentum noch einen universellen
Verfeinerungssatz.

`VerumExternalReplay/ObservableLasso.lean` deckt eine autonome endliche
Zustandstrajektorie ab, die sich schließt, indem sie zu einem früheren Zustand
zurückkehrt. Für Zustände `0..n-1`, die bei `r` schließen, bewahrt die
chronologische Projektion `i mod p` jeden Übergang genau dann, wenn die positive
Periode `p` ein Teiler von `n-r` ist. Das Abgleichen des exakten Labels jedes
Zustands mit dem Label bei `i mod p` bewahrt dann alle endlichen Beobachtungen
über das gemeinsame Ausführungsmodell. Ein unsichtbarer interner Übergangszustand
ist erlaubt: Zustände `0,1,2,1,2,…` mit Labels `0,1,0` erzeugen den reinen
beobachtbaren Zyklus `0,1,0,1,…`.

Der kleinste gültige Kandidat ist die kleinste positive Periode des gesamten
unendlichen beobachtbaren Wortes. Umgekehrt impliziert jede positive rein
beobachtbare Periode, dass die rohe Zykluslänge ein gültiger Kandidat ist,
sodass eine erschöpfende Zurückweisung der begrenzten Kandidatenfamilie die
Abwesenheit reiner Periodizität beweist. Der Beweis verwendet Periodizität unter
Resten und größten gemeinsamen Teilern; er schließt nicht aus einer endlichen
Stichprobe allein auf eine Periode. Eine beliebige nichtminimale beobachtbare
Periode muss die konkrete Zykluslänge nicht teilen. Die native Nutzung erfordert
einen vollständigen geschlossenen Träger, exakte unveränderliche Labels und die
Entsprechung zur tatsächlichen Update- und Leseausführung. Revisionsbindung und
aktuelles Veröffentlichungseigentum sind zusätzliche Verifikationspflichten; diese
Ergebnisse begründen weder die Periode einer physischen Umgebung noch die
Akquisitionseffizienz.

Die Beobachterkonstruktion spezialisiert den Satz über typisierte Programme auf
beliebige heterogene Ereignis- und Leseabfrage-Eingabezeilen.
Register-Substitution repräsentiert explizite Eingabebindung, einschließlich
wiederholter oder umgeordneter Referenzen. Sowohl native Prüfer als auch
unabhängiges Lean-Replay validieren die vollständigen Zertifikate zur
Beobachtererhaltung und Definiertheit typisierter Programme über
`verification/certificates/check_partial_observers.py`. Direkte Lean-Theoreme
und kausale Beweiskontrollen werden über
`verification/external/lean/check_partial_observers.py` geprüft. Die Erhaltung
besuchter Zustände verwendet ebenfalls das konservative
Verfeinerungs-Ausführungsmodell wieder.

Jedes Theorem betrifft eine geordnete Historie ab ihrem deklarierten Ursprung.
Unabhängige Historien können nicht durch Addieren ihrer Endzustände kombiniert
werden, und ein für einen Beobachter ausreichender Zustand muss einen anderen
Beobachter nicht unterstützen. Diese Ergebnisse setzen die angegebene reine
Primitiv- und Eingabeentsprechung voraus. Sie begründen weder einen Lerner,
einen konkreten Laufzeit-Adapter, physische Ereignisherkunft noch
Ressourcenkosten. Semantische Undefiniertheit und erschöpfte Prüf- oder
Ausführungsbudgets sind verschieden.

Das unterstützte Beobachter-Exportformat kann gegen dieses Modell mit
`verification/external/lean/check_observer_export.py` geprüft werden. Die
Extraktion bewahrt endliche eigene Code-Bäume, lexikalische Aufrufe, deklarierte
Operanden-Stelligkeit, jede Eager-Instruktion, explizite oder
Letztregister-Ausgabe sowie geordnete Eingabebindungen. Die Absenkung verwendet
geprüfte Register-Substitution und -Verknüpfung. Das konkrete semantische Modell
repräsentiert geprüfte 64-Bit-Arithmetik, abschneidende Byte-Packung und exakte
Primitivablehnungen. Gelieferte Klassifikationen von Primitivablehnungen werden
explizit geprüft; eine Ressourcenablehnung kann nicht an die Stelle semantischer
Undefiniertheit gesetzt werden.

Das operationale Modell bewahrt Haltepositionen, Präfixregister, Dispatch-Zahlen
und strukturelle Arbeitsabrechnung. Die Beobachteraufnahme prüft Schnittstellen-
und Eingabebreite, teilt das Dispatch-Kontingent zwischen Lese- und
Update-Operationen und berechnet die Wurzelauswahl getrennt von der
Rumpfausführung. Das Theorem `execute_projection` in
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
beweist, dass jede endliche Ausführung, die abschließt oder semantisch
abgelehnt wird, dasselbe partielle Ergebnis hat wie die typisierte Absenkung.
Ein Budget-Stopp liefert keine Aussage über die Definiertheit der reinen
Berechnung.

Jede exportierte Gleichheit wird vom Lean-Kernel gegen einen privaten
Modell-Snapshot geprüft. Berichte bewahren die Beweisquellen, identifizieren
Modell-, Export- und Prüfer-Bytes und auditieren Theorem-Axiome. Ein
fehlgeschlagener erneuter Lauf ersetzt ein früheres Urteil; nur ein
vollständiger Bericht mit `status: verified` begründet eine Annahme.
Tatsächliche Beobachtungen können daher auf exakte Ablehnungen und kumulative
Arbeit geprüft werden, einschließlich Fehlschlägen nach Abschluss eines Rumpfes.
Diese Abrechnung modelliert den exportierten begrenzten Zähler und
64-Bit-Zähler mit gültigen Bindungen und erreichbaren Budgetzuständen. Sie
begründet weder beliebiges Zählerverhalten, physische Zeit- oder
Speicherschranken, fremdes Eigentum, Panic-Verhalten noch Ereignisherkunft.
Endliche Konformität unterscheidet sich von einem universellen Beweis der
fremden Laufzeitumgebung sowie vom nativen Verum-Zertifikat-Replay.

Das Lebenszyklusmodell in `VerumExternalReplay/ObserverOwnership.lean` prüft
Instanzidentität vor Zustandsidentität. Ein zurückgewiesener Commit behält
seine ursprüngliche Vorbereitung und lässt das Ziel unverändert. Eine frische
Zustandsallokation macht frühere Vorbereitungen ungültig, selbst wenn ihr Wert
unverändert ist. Lesezugriffe behalten ihren unveränderlichen Schnitt (Cut); ein
Fork besitzt einen unabhängigen Instanzeigentümer. Diese Identitäten auf lebende
Allokationen und private Konstruktoren zu beziehen, ist eine explizite fremde
Implementierungs-Verifikationspflicht; das Modell begründet weder affine
Speichersicherheit noch Panic-Verhalten.

`VerumExternalReplay/ObserverInstallation.lean` prüft den semantischen
Installationspfad: ein kompatibles Empfänger-Präfix enthält keine Lücken und
wird aus dem Anfangszustand der Definition per Replay nachvollzogen.
Widersprüchliche beibehaltene Historie unter demselben Ursprung wird abgelehnt.
Strukturelle Ablehnungsprüfungen bewahren die native Reihenfolge: ein ungültiger
Schnitt geht Historienvergleichen voraus, Trainingsvergleiche gehen frischen
Vergleichen voraus, und der erste Konflikt geht der ersten Lücke voraus.
Schnitte sind relativ zur Geburt der Eingabesprache im Journal; eine globale
Ereignisposition kann diese relative Länge nicht ersetzen. Aufnahme,
Ursprungstreue und Laufzeit-Ressourcenablehnungen bleiben separate
Verifikationspflichten.

`VerumExternalReplay/ExactNames.lean` beweist, dass eine nur anhängende
Tabelle exakter Schlüssel stabile, injektive Namen innerhalb eines gemeinsamen
Namensraums vergibt. Ein Schlüssel darf sowohl die vollständige Eingabe als auch
eine beliebige strukturierte Ausgabe enthalten. Bestehende Namen bleiben bei
erreichter Kapazität verfügbar; das Ablehnen eines neuen Schlüssels bewahrt die
Tabelle. Forks müssen den Namensraum teilen, damit diese Garantien über Zweige
hinweg gelten. Unabhängige Tabellen können verschiedenen Schlüsseln dieselbe
Zahl zuweisen, sodass gleiche numerische Epochenlabels allein kein gemeinsames
Eigentum begründen. Dies sind allgemeine Modellgesetze; eingefrorene
Implementierungsbeobachtungen werden separat geprüft.

`verification/external/lean/check_lifecycle_export.py` prüft den separaten
Lebenszyklus-Export. Es bewahrt vollständige strukturierte Werte, typisierte
Quellidentitäten, geordnete Historien und beibehaltene
Allokationsidentitätsklassen. Wiederholte Eigentümer müssen ihre Definitionen
und unveränderlichen Payloads beibehalten; neue Forks und Vorbereitungen müssen
frische Identitäten besitzen. Die Installation wird unabhängig vom
Empfänger-Präfix per Replay nachvollzogen. Namensprüfungen behalten die
gemeinsame Tabelle über Beobachtungen hinweg bei und prüfen Vergleichsgebühren
sowie Ablehnungsverhalten.

Ein fortsetzbarer Aufruf kann `Suspended` melden, zusammen mit seiner
Beobachterphase, dem Grund der Arbeits- oder Dispatch-Ablehnung, der kumulativen
Dispatch-Anzahl und der expliziten Präsenz eines Zählerfehlers. Der
Lebenszyklus-Prüfer bewahrt dies als Ressourcenablehnung, ohne einen
Ausführungsbericht zu konstruieren. Er prüft beobachtbare Budget-Monotonie und
begrenzt das Dispatch-Delta der aktuellen Bewilligung durch die kumulative
Aufrufanzahl. Diese Metadaten tragen nicht die beibehaltenen Frames, Operanden
oder Eigentumsrechte, die zum Fortsetzen erforderlich sind.
Fortsetzungskorrektheit erfordert separate Zustandsübergangs-Evidenz;
herkömmliches Replay abgeschlossener Ausführungen begründet sie nicht.

`verification/external/lean/check_transfer_export.py` prüft übertragenen Code
gegen die ursprüngliche portable Karte und ihr deklariertes korreliertes
Initialisierer/Update/Lese-Tripel. Der exakte Bewerter bewahrt das vollständige
eingefrorene Alphabet für jeden Kontext, einschließlich unbeobachteter
Ergebnisse, und gruppiert Kinder nach vollständigen Lesewerten innerhalb jedes
Kontexts. Er prüft Kind-KT sowohl gegen Eltern-KT als auch gegen empirische
Eltern-Maximum-Likelihood unter Verwendung exakter Arithmetik sowie strikter
Auswahl- und Risikoschwellenwerte. Die Bestätigung vergleicht die gemeinsame
Bewertung mit dem Training und wendet die Schwellenwerte der ursprünglichen
Familie an; sie verlangt nicht, dass die Bewertung nur auf frischen Daten
unabhängig besteht. Ein installierter Empfänger muss Training erworben und die
gemeinsame Validierung bestätigt haben; die korrekte Neuberechnung einer
negativen Entscheidung begründet keine Aufnahme.

Installation und aktueller Zustand sind getrennte Replay-Grenzen. Der Prüfer
faltet das ursprüngliche Installationspräfix und die vollständige aktuelle
Historie gegen ihre jeweiligen beibehaltenen Schnitte, prüft unveränderliche
Präfixe und spätere Evidenz und weist einen Snapshot zurück, der mit der
falschen Historie gepaart ist. Veröffentlichung forkt den installierten
Beobachter, sodass sich der veröffentlichte Eigentümer vom beibehaltenen
Installationseigentümer unterscheidet. Ohne Übergangsbeobachtungen begründen
diese Prüfungen lediglich Endpunktwerte und Identitätstrennung. Wenn der
ursprüngliche native Trace geliefert wird, verfolgt der Prüfer Aufhol-Commits,
den Veröffentlichungs-Fork und Lesezugriffe in ihrer tatsächlichen Reihenfolge.
Jeder erfolgreiche Commit muss das nächste beibehaltene Historienereignis
konsumieren. Seine Vorher-/Nachher-Schnitte, vollständigen Werte und der
offengelegte Rumpf-Ausführungsbericht müssen mit dem unabhängigen Modell
übereinstimmen; fehlende Übergänge, wiederverwendete Identitäten und geänderte
Berichte werden zurückgewiesen.

Rumpfberichte werden mit ausreichender Modellarbeit per Replay geprüft. Sie
rekonstruieren nicht das native Arbeitsbudget und zertifizieren keine
Allokationskosten. Der Adapter begründet außerdem weder physische
Ereignisherkunft, abgelehnte oder unbeobachtete Übergänge, beliebige
Stoppzeit-Gültigkeit noch Eingangsgrenzen über ganze Buchstaben.

`VerumExternalReplay/RetainedExecution.lean` stattet die beibehaltene VM mit
expliziten Frames, lexikalischen Scopes, Registern, aufgelösten
Argumentpräfixen und Instruktionsphasen aus. Eine unveränderliche Quellsicht
liefert Dispatch, Operanden und ausgewählte Ausgabe jedes Scopes. Der eigene
Adapter für endlichen Code bewahrt diese Beobachtungen; das Auflösen einer
Instruktion kopiert nicht ihre umgebende Instruktionsliste. Atomare,
phasenweise und ungezählte Ausführung teilen sich dieselben Übergänge und
dieselbe Quellschnittstelle. `RetainedExecutionTrace.lean` beweist, dass
abgeschlossene Dienste aus demselben Zustand und mit fester Semantik identische
Endzustände und geordnete Callback-Ergebnisse haben, unabhängig von der
Stückelung (Slicing). Es beweist außerdem unveränderliche ursprüngliche
Kontingente, monotone Nutzung und exakte Abrechnung über Bewilligungen hinweg.
Abgelehnte Versuche verbleiben in der Diensthistorie; verworfene zu kleine
atomare Bewilligungen summieren sich nicht zu einer zugelassenen Instruktion.
Dies sind Modellgesetze; ihre Anwendung auf eine Implementierung erfordert
ursprüngliche Übergangsbeobachtungen und einen expliziten semantischen Adapter.

`VerumExternalReplay/WorkDrain.lean` liefert einen Terminierungs- und
Kompositionsvertrag für einen Dienst, der eine bestehende Arbeitsbewilligung
ausschöpft. Jeder fortfahrende Callback muss entweder die verbleibende Arbeit
reduzieren oder einen beibehaltenen Phasenrang bei unveränderter Arbeit senken.
Bezahlte Schritte dürfen den Rang zurücksetzen; unbezahlte Übergaben können
keinen Zyklus bilden. Ein Callback darf stattdessen explizit abgeben (Yield),
wobei er seinen Zustand bewahrt und die Kontrolle zurückgibt, ohne Abschluss zu
beanspruchen. Null-Bewilligungen rufen den Callback niemals auf, und Yields,
abgeschlossene Ergebnisse sowie Ablehnungen bewahren ihren exakten Zustand, die
verbleibende Arbeit und die geordneten Effekte.

`GuardedDrain.lean` konstruiert diesen Fortschrittsvertrag aus einem
Laufzeitwächter (Guard). Ein ausstehender Callback, der Arbeit erhöht, wird
abgelehnt; einer, der keine Arbeit verbraucht und seinen Rang nicht senkt,
gibt ab (Yield). Der Wächter behält sämtlichen Callback-Zustand, Arbeit und
Effekte bei und bewahrt bereits zurückgegebene fertige oder abgelehnte
Ergebnisse. Er verbirgt einen ungültigen Zähler nicht durch Abschneiden seines
Wertes. Eine Abrechnung mit begrenzter Arbeit erfordert daher weiterhin einen
monotonen Zähler. Eine bewiesene endliche Rangkodierung bewahrt den
lexikographischen Vergleich einer umgekehrten begrenzten Ordinalzahl, einer
Lebenszyklusstufe und einer lokalen Phase, ohne der nativen Implementierung
Arithmetik hinzuzufügen. Das Umkehren einer unbeschränkten Ordinalzahl würde
nicht dasselbe Terminierungsargument liefern.

Der Treiber verwendet den gelieferten Callback direkt, ohne willkürliches
Iterationslimit oder eine zusätzliche Gebühr für die äußere Schleife. Die
Beweise komponieren Callback-Invarianten, Abrechnung und Übergangsentsprechung
und weisen eine abgebrochene Ausführung zurück, die noch Arbeit und
ausstehenden Fortschritt besitzt. Die Anwendung dieses Vertrags auf einen
nativen Dienst erfordert Evidenz für seinen Fortschrittsrang und jeden
tatsächlichen Callback, einschließlich Ressourcenablehnungen. Gleiche
Endzähler oder ein Replay einer inneren Bewertungsschleife allein begründen
diese Entsprechung nicht. Der Vertrag beweist außerdem keine
Echtzeit-Schranke (Wall-Clock) und keine Terminierung innerhalb fremder Callbacks.

`check_guarded_driver_export.py` prüft eingefrorene native
Treiberbeobachtungen gegen `GuardedDrainTrace.lean`: jede Arbeitsbewilligung,
jedes Callback-Arbeits-/Rang-Paar und jeder explizite Yield oder jede
Erschöpfung muss dem Wächter folgen und die Kontinuität innerhalb seiner
Bewilligung bewahren. Eine Null-Bewilligung kann keinen Callback enthalten.
Diese Prüfungen verwenden die endlichen Ordinal-, Stufen- und Phasenbereiche der
exportierten nativen Darstellung. Quell- und Binärherkunft müssen separat
begründet werden. Fertige und abgelehnte äußere Rückgaben folgen dem
inspizierten Quellzweig; das Paket beobachtet diese äußeren Rückgabewerte nicht
separat. Rangprojektionen lassen außerdem beibehaltene Transaktions-Payloads
aus, sodass dieses Replay kein vollständiges Empfänger- oder VM-Eigentum
begründet.

`check_service_export.py` prüft tatsächliche Operationen innerhalb eines
beibehaltenen Dienstes: Abschluss der Validierung, das bezahlte
Veröffentlichungsgatter, Empfängervorbereitung und Installation. Jede
exportierte Operation muss an die vollständige Snapshot-Projektion ihres
Vorgängers anschließen. Der bestehende Treiberprüfer verifiziert Arbeitsverbrauch,
Phasenfortschritt und Anhalten; separat beobachtete äußere Ergebnisse müssen
mit der letzten Operation übereinstimmen. Null-Bewilligungen enthalten keine
Operationen, und sowohl Veröffentlichungsfehler als auch blockierte Empfänger
bewahren ihre tatsächlichen Arbeits- und Eigentumstatsachen.

Der Adapter prüft Versuchs-, Definitions-, Veröffentlichungs-,
Signaturaufnahme- und Installationsboden-Identitäten innerhalb jedes Traces.
Physische Abstammung und Ordinalzahl bleiben während des Dienstes fest; die
Installation rückt die Ausgabe-Epoche vor, während sie die ursprüngliche
Quellbindung beibehält. Arc-Identitäten sind opake prozesslokale Labels, sodass
unabhängige Ausführungen durch eine bijektive Umbenennung innerhalb jedes
Traces verglichen werden. Das unterstützte Veröffentlichungsergebnis behält eine
Signatur bei, die auf ihre Quelle wartet. Die Snapshots lassen VM-Payloads,
Allokationszustand und andere Warteschlangeneinträge aus; diese Prüfungen
begründen die exportierte Kontroll- und Eigentumsentsprechung, nicht
vollständige VM-Verfeinerung, FIFO-Korrektheit oder Terminierung innerhalb eines
Callbacks.

`check_preaction_export.py` prüft die offengelegte Registrierungsgrenze. Ein
beibehaltener Prädiktor muss mit seinen Abfrage-/Ereignisallokationen
übereinstimmen, und der native Wächter des aktuellen Snapshots muss mit der
Revision des Prädiktors und den Identitäten der gelernten Bewertung
übereinstimmen. Geforkte Eigentümer bleiben verschieden, selbst wenn ihre Werte
übereinstimmen. `RetainedOwnership.lean` prüft jede Registrierung gegen ihre
frühere Bindung: die beibehaltenen Stichproben-, Abfrage-, Ereignis- und
Prädiktorallokationen können sich unter demselben Eigentümer-/Aufrufschlüssel
nicht ändern. Eine beobachtete Entfernung oder Ersetzung zieht diese Bindung
zurück, die später nicht wieder erscheinen kann. Diese Eigenschaften komponieren
über die gesamte akzeptierte Checkpoint-Folge hinweg, einschließlich
Beobachtungen unbeteiligter Eigentümer. Registrierte und späte Auswertungen
werden mit früher beobachteten Registrierungen und abgeschlossenen
Aufrufidentitäten verglichen. Gelieferte Aufruf-Checkpoints müssen dem
Phasenmodell folgen: Abbruch und unbekannte Zustellung können nicht zum
Abschluss werden. Das Modell liefert einen möglichen Übergangspfad zwischen
Checkpoints; ausgelassene Zwischenphasen werden nicht als Beobachtungen
behandelt.

Der Adapter prüft außerdem, dass offengelegte Aufruf- und Zielablehnungen die
Laufzeit-, Registrierungs- und Empfängergrenze bewahren. Das native
Capture-Match-Prädikat bleibt eine Beobachtung: dieses Paket legt seine
Slot-Gleichheits- und Präsenz-Eingaben nicht separat offen. Der private
Konstruktor der Registrierung verknüpft den Prädiktor mit seinem Snapshot; das
Prüfen der offengelegten Felder beweist weder diesen Konstruktor noch den
Allokator. Ausstehende Transaktions-Payloads, Roster-Scheduling, VM-Ausführung
und Bewertungsarithmetik erfordern ihre eigene Evidenz. Ein Phasenlabel allein
kann kein Eigentum über Vorhersage, Beobachtung und Lernen hinweg begründen.

`verification/external/lean/check_retained_execution_export.py` prüft eingefrorene
native Maschinenbeobachtungen gegen `RetainedNative.lean` per Replay. Es prüft
quellgebundene Frames, aufgelöste Operanden, Callback-Reihenfolge, aktive
Wächter, Aufnahmereihenfolge, partielle Arbeitsbelastungen und konsumierende
Berichte. Unterbrochene Primitivaufrufe behalten ihre Vergiftung (Poison) und
berechnete Arbeit; für ein Unwind wird kein Rückgabewert erfunden. Ganze und
gestückelte (Sliced) Ausführungen müssen ihre tatsächliche Quelle, Semantik und
Eingabeautorität teilen, bevor ihre Endzustände und Callback-Streams verglichen
werden.

`verification/external/lean/check_retained_invocation_export.py` erweitert diese
Grenze auf den umschließenden Aufruf. Es prüft beibehaltenes Schnitt- und
Eingabeeigentum, bezahlte Bindungspräfixe, das unveränderliche ursprüngliche
Kontingent, Dispatch-Belastungen pro Dienst, die Erhaltung eines abgeschlossenen
Rumpfes über verweigerte Ausgabearbeit hinweg sowie das ausgewählte Lesen oder
vorbereitete Update. Bindungs- und Ausgabewerte werden unabhängig in Lean per
Replay geprüft; Allokationsidentitätsklassen und Zwischen-Wrapper-Snapshots
werden durch das Extraktionsprotokoll geprüft. Keiner der beiden Prüfer
authentifiziert den Exporter oder beweist beliebige Callback-Reinheit,
Allokationserfolg, unbeobachtetes Installations- und Commit-Verhalten oder
universelle native Korrektheit.

`VerumExternalReplay/AffineService.lean` trennt beibehaltenes Eigentum, ein
konsumiertes Ergebnis und Vergiftung (Poisoning). Seine generischen Gesetze
beweisen, dass konsumierte Wiederholungsversuche das vorherige Ergebnis bewahren
und weder den Payload ändern noch Effekte emittieren können; Vergiftung hat
Vorrang vor Konsum. Fehlerklassifikation ist unabhängig vom Eigentum: ein
terminaler Ressourcenfehler konsumiert den Aufruf, während eine Suspendierung
an einer unveränderlichen ursprünglichen Grenze den Zustand bewahrt, ohne
weiteren Fortschritt zu versprechen.

Der Aufruf-Adapter bewahrt den Terminalzustands-Defekt des ursprünglichen
Schemas und unterstützt explizit das korrigierte Schema. Korrigierte terminale
Wiederholungsversuche behalten `AlreadyReturned`, `Undefined` oder `Resource` je
nach Fall bei, ohne wiederholte Arbeit, Callbacks oder Veröffentlichung. Das
Replay bindet normale Rückgaben und Eintrittswächter an das affine
Lebenszyklusmodell. Die bewahrten Beobachtungen üben Wiederholungsversuche über
den umschließenden Aufruf aus; sie üben nicht den konsumierten Wächter des
direkten Aufrufs oder jede Klassifikations- und Fortsetzbarkeitsprojektion aus.
Diese Zweige benötigen ihre eigenen nativen Beobachtungen. Das Bestehen dieser
endlichen Replays setzt außerdem Fehlschläge im breiteren Integrationslauf des
Erzeugers nicht außer Kraft.

`VerumExternalReplay/RetainedNames.lean` modelliert einen zugelassenen Vergleich
oder eine Einfügung in einem fortsetzbaren Exakt-Namens-Scan. Seine
Geprüftes-Präfix-Invariante übersteht Anhänge an die gemeinsame Tabelle.
Verweigerte Arbeit bewahrt den Cursor; erfolgreiche Benennung projiziert auf den
exakten Interner und bewahrt Injektivität über Zweige hinweg. Dies erfordert
denselben vollständigen Schlüssel und Namensraum-Eigentümer, serialisierte
nur anhängende Updates, exakten Vergleich und erfolgreiche Allokation. Es
begründet keine Entsprechung zu nativen Fortsetzungen ohne deren
Zustandsbeobachtungen.

`verification/external/lean/check_retained_names_export.py` prüft einen
separaten Export nativer Benennungs-Cursor nach der Rumpfauswertung. Null- und
Ein-Einheits-Bewilligungen werden gegen den Retained-Scan-Übergang geprüft. Der
Export trägt die tatsächlichen Cursor- und Eingabeeigentümer-Identitäten,
vollständige Abfrage und ausgewählten Wert, nativen Schnitt und
Cursor-eigenen Namensraum. Chronologische Geschwister-Anhänge und
Kapazitätsbewilligungen werden gegen dieselbe Tabelle geprüft. Fehlende
Snapshots, ersetzte Schlüssel und unbeobachteter Fortschritt werden
zurückgewiesen. Diese Grenze deckt die Benennung ab; sie verifiziert nicht die
vorangehende VM-Auswertung und authentifiziert keine exportierten
Zeigeridentitäten. Die CI prüft die ursprünglichen eingefrorenen nativen
Cursor-Beobachtungen per Replay und weist veränderte Eingabe-Eigentümerschaft,
Scan-Positionen, Geschwisterergebnisse, gemeinsame Tabellen und
Kapazitätsgrenzen zurück. Die beibehaltene Abfrage muss außerdem ihren
tatsächlichen nativen Eingabeeigentümer und vollständige Inhalte mit dem
Aufruf teilen, der den ausgewählten Wert erzeugt hat.

Der semantische Adapter des erworbenen Beobachters modelliert geprüfte
64-Bit-Operationen, älteste-zuerst Ereignis-Traces, Abfragen und strukturierte
Ergebnisse. Primitive Trace-Kapazität ist eine Ressourcenablehnung; fehlende
Daten sind semantische Undefiniertheit. Synthetische Positiv- und
Kontroll-Exporte mit beschädigten Daten validieren den Prüfer selbst. Die
Annahme einer Implementierung erfordert, dass ihr tatsächlicher eingefrorener
Export und die aufgezeichneten Erzeugeridentitäten das Replay bestehen; diese
Kontrollen allein sind keine Laufzeitevidenz. Die Grenze schließt
Allokatorfehler, beliebige Zähler, 32-Bit-Ziele, Lernkorrektheit und
Standard-Einschreibung aus.

Adapterversionen sind explizit. `AcquiredV1` behält das Legacy-Ereignisformat
bei; `AcquiredV2` erfordert ein optionales `pose`-Feld an jedem Ereignis und
unterstützt `Unit`, `Zero`, `EmptyTrace`, `Identity`, `EventPose` und
`QueryPose`. Eine abwesende historische Pose erzeugt eine
Fehlende-Daten-Ablehnung, während eine vorhandene Null ein Wert ist. Unbekannte
Versionen, Primitive, Felder und nicht unterstützte Versionskombinationen
werden zurückgewiesen; neue Felder werden niemals aus dem aktuellen lebenden
Zustand abgeleitet.

`VerumExternalReplay/SensoryPort.lean` spezifiziert unveränderliche sensorische
Snapshots als exakte Schema- und Body-Bytes, die mit der Beobachtung erfasst
wurden. Port-Präsenz ist Teil der Schnittstellenidentität; Payload-Inhalte
bleiben gewöhnliche Daten. Ein vorhandener leerer Payload unterscheidet sich von
einem abwesenden Port. Ereignis- und Abfrage-Lesezugriffe legen dieselben
erfassten Bytes offen, und ein gefälschtes Schnittstellen-Flag kann fehlende
Daten nicht herstellen. Das Modell unterstützt Bytelänge und indizierten Zugriff,
ohne das Schema zu interpretieren oder Inhalt aus einem kompakten Schlüssel
wiederherzustellen.

Die Beweise bewahren erfasste Werte unter künftigen Historienanhängen und
etablieren Übereinstimmung zwischen Online-Updates und Replay über vollständige
Ereignisse. Die Installation lehnt einen geänderten Payload oder eine geänderte
Präsenz ab, selbst wenn ältere skalare Felder übereinstimmen.
`verification/external/lean/check_sensory_export.py` prüft eingefrorene native
sensorische Lebenszyklus-Exporte mit einer expliziten `AcquiredV3`-Definition
per Replay. Das Format verwendet `sensory: true` für einen vorhandenen
Quell-Port und ein Schema/Body-Objekt für einen erfassten Payload; abwesende
Ports und Payloads lassen das Feld weg. Explizites `false`, `null`,
Nicht-Byte-Werte und unbekannte Felder werden zurückgewiesen. Der Adapter
bewahrt gefälschte Schnittstellen-Metadaten, sodass das Modell die gemeldete
Fehlende-Daten-Ablehnung reproduzieren muss. Legacy-Adapter behalten ihr
geschlossenes Vokabular.

Gemeinsame Exporte wählen denselben expliziten Adapter für Initialisierung,
strukturelle Grammatiken, materialisierte Programme, beibehaltene Zustände und
Historien-Replay. `AcquiredV3` unterstützt außerdem gewöhnliche Ports ohne
sensorische Daten und das geprüfte `Succ`-Primitiv; die Deklaration von
`AcquiredV2` autorisiert dieses Primitiv nicht. Strukturelle und indizierte
Benennung darf `declared_triples: null` tragen, aber eine nicht-null
korrelierte Familiendeklaration erfordert ihren eigenen Adapter. Unbekannte
Felder bleiben Fehler.

Die physische Replay-Sektion trägt eine Definition und verknüpft mit der ersten
erfolgreichen Installation. Die Verifikation prüft das vollständige installierte
Historienpräfix, den Suffix-Fold ab dem installierten Zustand, den
vollständigen Fold ab dem Initialisierer sowie die Gleichheit der gemeldeten
lebenden und per Replay nachvollzogenen semantischen Zustände. Ablehnungen bei
geänderter Historie behalten die vollständige Installationsanfrage bei. Wo der
Export Vorher-/Nachher-Instanzschnitte auslässt, liefert er keine Evidenz zur
Live-Frame-Erhaltung. Physische Replay-Werte haben keine separaten
Eigentümerbezeichner; gleiche Payloads begründen keine nominale Identität.
Eigentum wird über die Lebenszyklusoperationen geprüft, die diese Bezeichner
tatsächlich liefern. Diese endlichen Prüfungen und universellen Modellgesetze
begründen weder das Timing nativer Geräteerfassung, Allokator-Eigentum noch die
Entsprechung für beliebige native Ausführungen.


`VerumExternalReplay/SignatureCatalogues.lean` trennt unveränderliche
Signaturveröffentlichung von verbraucherspezifischer Auswahl der Initial-,
Update- und Leseaufrufe. Quellidentität und Ausführungssemantik müssen
übereinstimmen, bevor eine Phase einbezogen wird. Eine Port-Abweichung kann
Update oder Lesen ausschließen, während der Initialisierer beibehalten wird.
Universelle Projektionsgesetze bewahren Reihenfolge sowie die exakten Signatur-
und Rumpfidentitäten; gleiche Versionsnummern oder gleiche gedruckte Programme
können nominale Eigentümer nicht ersetzen.

`verification/external/lean/check_signature_catalogue_export.py` prüft die
exportierten Katalogübergänge unabhängig per Replay. Es prüft
Eltern-Traversierung, Phasenindizes, Rumpfidentität, Stelligkeit, bezahlte
Arbeit, Kapazitätsablehnung und Konstruktor-Übergabe. Eine Fortsetzung muss an
einem beobachteten beibehaltenen Zustand unter derselben Quelle, Semantik und
denselben Ports beginnen; die Kapazität darf bei einem Wiederholungsversuch
steigen. Erfolgreiche Übergabe erfordert einen vollständigen, nicht übernommenen
Katalog und ändert nur dessen Übernahmezustand. Allokationsfehler werden nicht
als Kapazitätsablehnungen modelliert.

Der Replay-Bericht trennt geprüfte Katalogereignisse von ungeprüften
Veröffentlichungs-, Verknüpfungs-, Einreihungs-, Einfrier- und
Ausführungsereignissen. Seine endliche Evidenz begründet weder beliebige
VM-Ausführung noch empirische Aufnahme. Der Export behält Signatur- und
Rumpfeigentümer bei, identifiziert aber nach Abschluss der Traversierung nicht
jede veränderliche Bibliotheksinstanz. Folglich können übereinstimmende
beibehaltene Zustandswerte kein Eigentum zwischen verschiedenen Instanzen mit
identischen Inhalten authentifizieren.


`VerumExternalReplay/SourceCalibration.lean` modelliert quelleigene Kalibrierung,
begrenzte Vorabprüfungen (Preflight) und Eigentum vorbereiteter Token. Seine
Darstellungsrelation vergleicht Unterstützungszugehörigkeit unter Beibehaltung
exakter Quell-, Revisions- und Eigentümer-Metadaten; sortierte native Maps
müssen nicht gleich einfügegeordneten Listen sein.

`verification/external/lean/check_source_calibration_export.py` prüft
eingefrorene Profilübergänge, typisierte Preflight-Ablehnungen, unveränderliche
Deklarations-Snapshots und Dienst-Stottern (Stuttering). Sein versionierter
Kalibrierungs-Export fügt vorausschauende Reservierungs-Ordinalzahlen und
Eröffnungszeilen-Identitäten hinzu. Das bestehende Reservierungsmodell prüft,
dass die Deklaration die nächste Ordinalzahl vor der Aufnahme verbraucht, dass
beibehaltene Versuche sie bewahren und dass physische Beobachtungen keinen
Blick (Look) allokieren oder erstatten. Eröffnungszeilen müssen der eingefrorenen
Kalibrierungsgrenze in Quellreihenfolge folgen. Das Legacy-Schema bleibt strikt
und liefert keine solche Evidenz. Dies sind Projektionen der sichtbaren
Eigentümer der Entdeckung; sie begründen weder ein globales Risikoinventar,
tatsächliche Allokationsidentität noch Zeilen-Payload-Treue. Anfangszustände
sind gelieferte Grenzen. Der Bericht identifiziert fehlende
Schnittschicht-Projektionen, vorbereitete Token und Materialisierer-Rückgrate
separat: Profilübereinstimmung allein kann weder Eigentum noch Kausalität
dieser Operationen begründen. Logische Arbeitsabrechnung beweist keine exakte
Snapshot-Traversierung. Diese Prüfungen begründen endliche Entsprechung für die
angegebene Projektion, ohne die vollständige Beobachter-Agenda oder statistische
Gültigkeit zu beweisen.


`VerumExternalReplay/ActionCapture.lean` trennt die Ergebnisbeobachtung einer
Aktion von einer späteren wiederaufgenommenen Geburtsbeobachtung. Jede besitzt
eine unabhängige optionale Präsenz; fehlende Terminaldaten können nicht aus dem
aktuellen oder wiederaufgenommenen Zustand rekonstruiert werden. Eine
fehlgeschlagene Aktion darf ein Ergebnis nur liefern, wenn ihr Terminal zur
selben Aktionsoperation gehört und Aktions-Scope besitzt. Der ursprüngliche
Fehlschlag, einschließlich seines Diagnosedetails, bleibt ein Fehlschlag.
Wiederaufgenommene Daten erfordern ein erfolgreiches Terminalergebnis mit
Wiederaufnahme; sie machen aus einem fehlgeschlagenen Neustart keinen Erfolg.

Das vollständige semantische Ziel behält die beobachtete Ergebnisart sowie die
exakten Schema-/Body-Bytes bei. Der Wiederaufnahmestatus ist getrennt. Der
fortsetzende Nachfolger ist das Ergebnis für einen gewöhnlichen Schritt oder eine
Ablehnung, die eigenständige Geburt für einen erfolgreichen Neustart und
abwesend nach einem Fehlschlag oder einem angehaltenen Terminal. Ein
Nachfolgerwächter vergleicht zwei vorhandene Beobachtungen exakt. Das Bestehen
bei fehlenden Daten begründet keine Gleichheit und liefert keine fehlenden
Bytes.

Das Modell behält den Dispatch-Schnitt und die Vor-Aktions-Beobachtung getrennt
vom Abschluss bei. Es lehnt Anhänge für eine andere Aktion ab und leitet die
Abfrage nur aus der beibehaltenen Anfrage ab. Das Starten eines Aufrufs löscht
seinen vorherigen Erfassungs-Slot, auch wenn sich der Aktionswert wiederholt.
Die Anfrage behält den vollständigen Aktionswert; eine sensorische Abfrage
verwendet einen explizit gelieferten Byte-Kodierer. Dies begründet keine
injektive Serialisierung beliebiger Aktionstypen.

`VerumExternalReplay/ActionTargetWire.lean` kodiert die Ergebnisart sowie beide
längenbegrenzten sensorischen Felder. Sein Dekodierer ist ein Linksinverses für
Felder, deren Längen in vorzeichenlose 64-Bit-Ganzzahlen passen, was beweist,
dass gleiche Kodierungen gleiche semantische Ziele implizieren. Jede
erfolgreiche Materialisierung dekodiert zum ursprünglichen Ziel und passt in die
explizite Gesamtbyte-Kapazität. Das vollständige Byte-Alphabet wird unterstützt;
leere Felder bleiben von abwesenden Beobachtungen unterscheidbar. Nativer
Allokationserfolg ist eine separate Verifikationspflicht.

`verification/external/lean/check_action_capture_export.py` prüft eingefrorene,
strukturierte Konstruktor- und Ausführungsbeobachtungen per Replay. Es prüft die
Konstruktor-Annahme oder die exakte Ablehnung, jedes zurückgegebene
Erfassungsfeld, Ziel-Bytes oder Fehlende-Daten-Ablehnung, die ausgesendete
bytewertige Aktion, die beibehaltene Vor-Aktions-Sensorabfrage und die
tatsächlichen Aufnahme-Bytes. Fehlerstufe, Kontext und Ursache bleiben als
Daten erhalten. Der gemeinsame JSON-Lader weist doppelte Schlüssel sowie
Nicht-JSON-Zahlenkonstanten wie `NaN` und `Infinity` zurück, einschließlich in
Metadaten außerhalb einer Modellprojektion. Der Dekodierer weist unbekannte
Felder, mehrdeutige Ergebnisse und Allokator-Kapazitätsbeobachtungen zurück, für
die dieser Export keine Evidenz liefert.

Diese endlichen Beobachtungen begründen weder natives Erfassungs-Timing,
gesetzmäßige Gleichheit für beliebige Aktionstypen, tatsächliches Löschen von
Slots, Aufrufe des Nachfolgerwächters noch physische Adaptertreue. Die
entsprechenden allgemeinen Modellgesetze bleiben von diesen
Implementierungs-Verifikationspflichten abhängig. Weder das Wire-Format noch das
Replay begründet eine Entscheidungsregel über Vorhersagen oder eine Normalisierung
über eine erinnerte Teilmenge möglicher Ergebnisse.

`verification/external/lean/check_joint_export.py` akzeptiert einen separaten
gemeinsamen Erzeuger-Export. Es berechnet den ursprünglichen Initialisierer und
Ausführungsbericht, den Empfänger-Präfixzustand, den Fork-Übergang und das
vollständige Replay neu. Es prüft den beibehaltenen nominalen
Definitionsbeleg, die ursprüngliche Familien-/Index-/Blick-Konsistenz und exakte
Uniform- oder Kraft-Gebührenarithmetik unter Beibehaltung der deklarierten
Autorität des Kandidaten. Große native Ganzzahlen behalten ihre kanonische
Dezimaldarstellung; sie werden niemals auf einen Gleitkomma- oder
maschinenbreiten Rang gerundet. Strukturelle Codewörter und
Aufnahmeprofil-Metadaten werden explizit beibehalten. Das ursprüngliche
gemeinsame Schema bewahrt diese Wörter, ohne eine Programmentsprechung zu
behaupten. Das Strukturzeugen-Schema umfasst die tatsächlichen unveränderlichen
Kataloge, eigenen Adressen, nativ dekodierten Adressen und beide
materialisierten Programme. `VerumExternalReplay/StructuralNames.lean` berechnet
Gamma-Längen- sowie festbreite Dekodierung, Kodierung und Materialisierung
unabhängig neu. Das Replay prüft vollständige Kataloge, Operanden-Scopes,
ausgewählte Wurzeln und erfasste Bibliotheken und bindet anschließend die
Ergebnisse an die erworbenen Initialisierer-, Update- und Leseprogramme. Namen,
die die Dekodierung in demselben unveränderlichen Katalog bestehen, besitzen
eindeutige strukturelle Adressen. Diese Prüfungen beweisen weder
Aufzählungsindex-Entsprechung, Grammatik-Kardinalität, Kraft-Summierbarkeit,
exakte Audit-Zählerkosten, statistische Aufnahme noch
Gleitkomma-Gebührenauswertung. Eine frische vertrauenswürdige Deklaration ist
eine neue Erzeugerprämisse, kein Beweis für Unabhängigkeit von früherer
Evidenz. Die CI prüft außerdem einen eingefrorenen nativen Export aus
gewöhnlicher automatischer Akquisition per Replay und kontrolliert dessen
ursprünglichen Initialisierer, den beibehaltenen Autoritätsbeleg, die
Empfängerhistorie sowie die Übereinstimmung von Fork, Live-Zustand und
vollständigem Replay. Lange Historien komponieren Kernel-geprüfte
Übergangsgleichheiten, ohne Beweisgrenzen zu vergrößern. Diese Evidenz deckt
den identifizierten Erzeuger und die exportierten Beobachtungen ab; synthetische
Kontrollen allein begründen keine native Entsprechung, und gemeinsames
Leseverhalten wird hier nicht exportiert.

`CompositionalFamily` beweist eine exakte Anzahl für einen duplikatfreien
endlichen Raum aus Instruktionsalternativen, Operandenwahlen,
Kindprogrammnamen und Ausgaberegistern. Eine Verzweigung (Branch) umfasst beide
Kindfamilien; eine Faltung (Fold) umfasst ihre vollständige Rumpffamilie.
Anzahlen verwenden Produkte und Summen, ohne jeden Namen aufzuzählen.
Abhängigkeiten müssen ihrer Elterndeklaration vorausgehen, und wiederholte
Eigentümer, fehlende Kinder sowie inkompatible Rumpfbreiten werden
zurückgewiesen. Die hinzugefügte Verzweigungsbedingung muss in die native
Eingabeindexbreite passen, selbst wenn eine Kindfamilie leer ist. Vor der
Projektion von Stelligkeiten verifiziert ein generischer geprüfter Konstruktor
eindeutige Primitiv-Identitäten, eindeutige Literalwerte und eine nichtleere
Menge von Instruktionsalternativen. Seine Spezifikation beweist sowohl
Annahme- als auch Ablehnungsbedingungen. Verschiedene Primitive dürfen sich eine
Stelligkeit teilen; erfasste Aufrufe bleiben verschiedene Alternativen, selbst
wenn ihre Rümpfe gleich sind, was dem nativen Deklarationsvertrag entspricht.
`check_compositional_census.py` prüft diese Deklarationszählung (Census) und
den Nenner bezahlter Uniform-Blicke gegen einen eingefrorenen nativen
Akquisitionsexport. Sein Quell-Codec bewahrt die Primitiv-Identitäten des
Erzeugers sowie vollständige Bit-/Sequence-Werte und validiert die Struktur
erfasster Programme. Andere Primitiv- und Wertvokabulare erfordern ihren
eigenen quellgebundenen Codec. Diese Prüfungen begründen weder, dass erfasste
Programme erfolgreich ausgeführt werden, noch die Abbildung von nativen
Aufzählungsindizes auf Codewörter, Wort-Codec-Korrektheit,
Branch/Fold-VM-Ausführung, Ressourcenschranken oder Akquisitionsqualität. Dies
erfordert separate Entsprechungsevidenz.

`DeclarationCoverage` beweist die Abdeckung endlicher lexikalischer
Programmbäume über einem festen, validierten Primitiv- und Literal-Alphabet. Es
berechnet separate Schranken für Instruktionen pro Rumpf, Verschachtelungstiefe
und Kind-Eingabebreite. Jeder wohlgeformte Baum gehört unter beliebigen
Schranken, die diese Anforderungen erfüllen, zur geschichteten
Deklarationsfamilie. Beide Verzweigungsrümpfe werden unabhängig aus ihrem
gemeinsamen Kindkatalog ausgewählt; Faltungen erfordern Akkumulator- und
Element-Ports. Die Zugehörigkeitsprüfung bewahrt Operanden-Scopes, nichtleere
Rümpfe, ausgewählte Ausgaben und exakte Kindbreiten, und ihr Korrektheitssatz
schließt fehlgeformte Bäume aus. Dieses Theorem betrifft das mathematische
Deklarationsschema. Native Überlaufprüfungen von Konstruktoren, Aufbewahrungs-
und Allokationsgrenzen, Umbenennung und Materialisierung von Bibliotheksindizes,
Cursor-Übergänge und Scheduler-Fortschritt erfordern separate
Entsprechungsbeweise. Das Erhöhen mathematischer Schranken beweist nicht, dass
eine endliche Maschine die resultierende Deklaration konstruieren oder
durchsuchen kann.

Die beibehaltenen nativen Lebenszyklus-Fixtures üben fremde und veraltete
Commit-Ablehnungen, erfolgreichen Commit, beibehaltene und aktuelle
Lesezugriffe, Empfängerinstallation und Replay, strukturelle
Installationsfehlschläge sowie exakte Benennung über Forks hinweg aus. Sie prüfen
außerdem kanonische Budget-Erschöpfung und erworbene Trace-Kapazität über die
tatsächliche Laufzeit-Ablehnungsgrenze hinweg. Die CI prüft diese Beobachtungen
gegen das Modell per Replay und weist Mutationen zurück, die fehlerhafte
Ablehnungsklassifikationen wiederherstellen. Diese Annahme gehört zu dem
identifizierten eingefrorenen Erzeuger; spätere Quelländerungen erfordern neue
Evidenz, und unbeteiligte native Regressionsfehlschläge bleiben getrennt.

`verification/external/lean/check_physical_read_export.py` prüft beibehaltene
native Lesezugriffe und Commits an gemessenen physischen Grenzen per Replay. Es
prüft den chronologischen Eigentümer und Schnitt, vollständige Abfrage-/Update-Ergebnisse
und Ausführungsberichte, vorherige Ereignis-Ports, Namensraum-Übergänge und
Terminal-Tabellenverhalten. Hypothetische Abfragen werden als Abfragen geprüft;
physische Entsprechung erfordert zusätzlich ein Lesen, dessen vollständige Ports
und Name mit dem gemessenen vorherigen oder nachfolgenden Zustand
übereinstimmen. Der rohe `Next`-Schlüssel des Korpus und der erworbene
Übergangstabellen-Name werden getrennt geprüft. Ein `End`-Ergebnis darf keinen
Tabellennachfolger besitzen, selbst wenn die Laufzeitumgebung bereits eine
andere Episode wiederaufgenommen hat.

Die CI bewahrt die vollständigen eingefrorenen Nachfolger- und
Terminal-Beobachtungen in verlustfrei komprimierten Fixtures auf. Ihre Herkunft
zeichnet den ursprünglichen Export, kompaktes JSON, Erzeuger-Binary und
Quell-Hashes auf. Lange Trace-Tatsachen werden aus den vollständigen
Ereignislisten bewiesen, einmal in einem privaten Modell-Snapshot kompiliert
und in begrenzten Behauptungs-Batches importiert; jedes erzeugte Theorem erhält
dasselbe Axiom-Audit.

Das Schema `synarc-physical-observer-read-v2` erfordert explizite
Unterpräfix-Metadaten. Der aktuelle Prüfer akzeptiert eine beobachtete erste
Ebene ohne untere Ebenen oder Stufenwörterbuch, prüft, dass die Ebene existiert
und die Basiseingabe-Epoche verwendet, und beweist, dass jede Abfrage- und
Update-Eingabe gleich ihrer rohen Beobachtung ist. Nichtleere Präfixe
erfordern zusätzliche Projektionsevidenz und werden zurückgewiesen. Das
Legacy-Schema akzeptiert diese neuen Felder nicht und leitet ihre Werte nicht
her. Jede auf einen eingefrorenen Export angewendete Schemakorrektur zeichnet
sowohl ursprüngliche als auch abgeleitete Hashes auf und bewahrt jede
Beobachtung.

Die Ergebnis-Suche des identifizierten eingefrorenen Erzeugers stimmt mit der
vollständigen Stichprobenidentität, Epoche, Zeit und dem Ereignis überein und
weist mehrere passende Datensätze zurück. Dies ist ein Audit der angepinnten
Erzeugerquelle, getrennt vom Kernel-Replay ihrer exportierten Beobachtungen. Das
endliche Replay begründet weder ursprüngliche Arbeitsbudget-Zulassung,
allgemeine Unterpräfix-Projektionstreue, beliebige Welttreue noch Stilllegung.
Spätere Änderungen am Erzeuger erfordern ein neues eingefrorenes Replay; das
Bestehen dieser Beobachtungen impliziert nicht, dass unbeteiligte native
Regressionen bestehen.

`VerumExternalReplay/ObserverRetirement.lean` spezifiziert die bedingte
Stilllegung (Retirement) eines partiellen erworbenen Beobachters. Nur ein
Beleg über semantische Undefiniertheit, der der aktuellen Instanz und dem
aktuellen Schnitt gehört, kann den fehlschlagenden Beobachter und sein
abhängiges Suffix entfernen. Das vorherige Vokabular und die Epoche werden
wiederhergestellt, während das überlebende Präfix seine aktuellen
Beobachterzustände behält. Die Belegspeicherung ist begrenzt, und
Wiederholungsversuche verbrauchen ein gemeinsames, streng fallendes
Arbeitskontingent.

Die Stilllegung bewahrt den vollständigen physischen Datensatz, der ihr
übergeben wird. Vor einer Aktion unterstützt dies das erneute Versuchen von
Auswahl und Vorbereitung, wenn die vorherige Sprache sie innerhalb des
verbleibenden Budgets noch zulässt. Nach einer Aktion muss der übergebene
Datensatz bereits die übergebene Aktion und das Ergebnis enthalten. Fortsetzung
erzeugt nur dann eine Kante, wenn der ursprüngliche Schnitt exakt bei der
wiederhergestellten Epoche projiziert und der nächste Wert durch die
überlebenden übergebenen Beobachter definiert ist. Ressourcenerschöpfung und
Ablehnung fremder Quellen stellen keine semantischen Gegenbeispiele dar. Dies
sind bedingte Modellgesetze: treue Belege, atomare native Übergänge, physische
Datensätze und tatsächliche Arbeitsabrechnung erfordern eingefrorene
Implementierungsevidenz. Modellkontrollen allein begründen diese Entsprechung
nicht.

`check_retirement_export.py` prüft den Grenzvertrag
`synarc-observer-retirement-v1`. Sein Erzeuger muss unabhängig einen Snapshot
vom Eintritt des Live-Versuchs, dem Punkt unmittelbar vor der ersten
Darstellungsmutation und dem Austritt anfertigen. Der Vor-Commit-Snapshot
umfasst daher alle vorangehenden Updates an überlebenden unteren Beobachtern.
Sowohl erfolgreiche Belege als auch Ressourcenablehnungen werden mit diesen
Beobachtungen verglichen; ein Beleg kann nicht seine eigene Vorher-/Nachher-Evidenz
liefern. Der Prüfer prüft das typisierte `Undefined`-Ergebnis per Replay,
vergleicht tatsächliche Instanz-/Zustandsidentitäten und physische Ports,
bewahrt das aktuelle Präfix und das übergebene Ergebnis und prüft das
vollständige nur anhängende Journal mit gewichteten Slot-Gebühren. Arbeit, die
vor einer späteren Ablehnung verbraucht wurde, bleibt verbraucht. Das Modell
verwendet die Journallänge als logische Revision; separate Vergleiche prüfen
native Schnittidentität. Native Abdeckung wird separat für BeforeAct, AfterAct
und nichtleere überlebende Präfixe ausgewiesen. Die CI bewahrt einen
eingefrorenen nativen Export auf, der beide Aktionsgrenzen,
Ressourcenablehnungen und einen fortgeschrittenen überlebenden unteren
Beobachter abdeckt. Seine ursprünglichen Bytes werden gegen das Modell per
Replay geprüft, einschließlich unabhängiger Vor-Commit-Schnitte. Synthetische
Mutationen prüfen das Ablehnungsverhalten. Diese endliche Evidenz begründet
weder Korrektheit für beliebige Ausführungen noch ersetzt sie die Prüfung der
Snapshot-Hooks des Erzeugers.

`VerumExternalReplay/CommonDescriptionCost.lean` beweist das exakte
Rangfolgegesetz für einen festen Korpus und eine feste Kodierungsinterpretation:
das Minimieren der vollständigen Beschreibungskosten ist äquivalent zum
Maximieren des gemeinsamen Kodierungsgewinns abzüglich der eigenen Namensgebühr
des Kandidaten. Unausgewählte Kontextkosten heben sich nur auf, wenn sie
unverändert sind; Domänen- und Namensgebühren bleiben zahlbar. Der Beweis
verwendet eine exakte geordnete additive Gruppe, keine
Gleitkomma-Reassoziation. Korrekte Logarithmusauswertung, gemeinsame Korpus- und
Alphabet-Identitäten, Aufnahmeevidenz und native Bewertungsentsprechung bleiben
separate Verifikationspflichten.

`VerumExternalReplay/EnumerableMass.lean` spezifiziert die exakte Allokation
für eine abzählbare Familie, ohne ihre Gesamtkardinalität zu benötigen. Ein
Restmassen-Ledger begrenzt jede endliche Partialsumme; unabhängig bezahlte
Blickgewichte sind `1 / ((j + 1) * (j + 2))`. Die Kombination von Programm- und
Blickmasse bewahrt diese Schranke. Für einen Präfixnamen der Länge `L` beträgt
die allokierte Masse exakt `1 / (2^L * (j + 1) * (j + 2))`. Ungültige oder
unbenutzte Wörter verteilen ihre Masse nicht um, und wiederholte Messungen
erfordern verschiedene bezahlte Blicknamen.

Das arithmetische Modell in `VerumExternalReplay/ExactMass.lean` verwendet
positive ganzzahlige Nenner und exakte Kreuzmultiplikation. Codec-Komposition
bewahrt sowohl dekodierte Werte als auch ungelesene Suffixe. Ein separater
Aufzählungszeuge liefert einen stabilen Index für jeden Code, exakte
Dekodierung und endliche kumulative Arbeit, um ihn mit wachsendem Budget zu
erreichen. Positive Masse allein beweist kein faires Scheduling. Das
Dekodiergesetz auf Schnittstellenebene ist eine Prämisse. Konkrete native
Beweiszertifikate in
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
leiten suffixerhaltende Dekodierung und Präfixfreiheit für binäre Parsebäume
mit expliziter Zurückweisung ab, einschließlich festbreiter Felder,
zurückgewiesener Ordinal-Lücken, Gamma-Abschaltungen und wertabhängiger
Fortsetzungsbäume. Sie leiten Kraft-Subwahrscheinlichkeit, exakte unverbrauchte
Gamma-Masse, konkatenierte Wortpreise sowie die endliche Summe und den Tail der
bezahlten Blicke ab. Dieselben Beweisterme werden unabhängig in Lean geprüft,
mit leeren Axiom-Rostern. Dies sind portable Zertifikate, keine zusätzlichen
Verum-Quellbeweistaktiken oder eine allgemeine Rust-Übersetzung.

Für einen emittierten Gamma-/Opcode-Header und beliebigen Rest beweisen die
Zertifikate die exakte Länge `1 + opcodeWidth + 2*high + restLength`. Ihr
obligatorisches Minimum liefert eine optimistische dyadische Preisschranke. Das
vollständig emittierte Wort bestimmt weiterhin die Gebühr des Kandidaten; die
Header-Schranke kann diese Gebühr nicht ersetzen.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
prüft vollständige eingefrorene native Kataloge, Codewörter und materialisierte
Rümpfe gegen einen unabhängigen strukturellen Parser per Replay. Es prüft
lexikalische Branch/Fold-Kindreihenfolge, rekursive
Vorfahren-/Mitglieds-/Stelligkeitsfelder, beliebige ungelesene Suffixe und exakte
Preise. Berichte unterscheiden tatsächlich ausgewählte Kontrollen von
unbenutzten Katalogeinträgen sowie gemeinsame Kandidatenbelege von
eigenständigen aufgezählten Komponenten. Das Ändern eines Eigentümers, einer
Kindreihenfolge, eines Rumpfes, eines Wortes, einer rekursiven Kante oder eines
Preises wird zurückgewiesen. Native Arbeitsbeobachtungen werden auf
Arithmetik- und Kontingentkonsistenz geprüft; dies ist kein allgemeiner
Kostensatz und kein Beweis für physisches Zeigereigentum.

Die universellen Codegesetze und endlichen nativen Beobachtungen haben
unterschiedliche Geltungsbereiche. Allgemeine Entsprechung zwischen dem
Rust-Codec und seinem Modell, erschöpfende Traversierung, rekursive
VM-Ausführung, Integration nativer Eröffnungsschranken und statistische
Kalibrierung bleiben separate Verifikationspflichten. Das Präfixprotokoll
interpretiert beibehaltene endlich-uniforme Namen nicht um.

[Klassifizierte Ereignismasse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
begrenzt eine Zielwahrscheinlichkeit aus disjunkten Mengen korrekt
klassifizierter abgeschlossener Ergebnisse: der untere Endpunkt ist die Masse,
von der bekannt ist, dass sie das Ziel erfüllt; der obere Endpunkt ist eins
minus die Masse, von der bekannt ist, dass sie es nicht erfüllt. Unbekannte,
fehlgeformte, unbesuchte oder nichtterminierende Arbeit rechtfertigt keine
Renormierung dieser Massen. Das exakte rationale Modell lässt jede
Zielvervollständigung außerhalb des Trägers zu, die in das verbleibende
Massenbudget passt. Das Hinzufügen von Klassifikationsevidenz oder frischen
eindeutigen Namen bei unveränderten alten Gewichten verengt das Intervall. Ein
unterer Endpunkt strikt oberhalb des oberen Endpunkts einer anderen Aktion
begründet eine strikte Einschritt-Rangfolge.

[Partielle STOP/BIT-Prozesse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
liefern Gewichte abgeschlossener Ereignisse für kausale binäre Kerne, deren
ausgehende Masse höchstens eins beträgt. Eine eingefrorene KT-Bank mit einem
partiellen Selektor ist ein solcher Kern: undefinierte Auswahlen tragen null
bei, ohne die verbleibenden Pfade zu konditionieren. Jeder endliche Schnitt
zählt vollständige Blöcke gefolgt von einem abschließenden STOP auf, hat
eindeutige Namen und Gesamtmasse höchstens eins und gewinnt monoton an Masse,
wenn der Schnitt wächst. Feste positive Blockbreite macht abgeflachte
Wire-Namen injektiv. Diese Gewichte können direkt in die Gesetze für
klassifizierte Ereignisse eingespeist werden. Die Abbildung nativer Ablehnung
oder Nichtterminierung auf eine undefinierte Auswahl, treues Parsing und
Selektor-Reinheit erfordern weiterhin Implementierungsentsprechung; das Theorem
begründet weder fast sichere Terminierung noch ein ausführbares
Entscheidungsverfahren für Divergenz.

Dies sind wiederverwendbare Lean-Modellgesetze. Gewichte abgeschlossener
Ereignisse, treue und reine Klassifikations-Callbacks sowie Entsprechung
zwischen einer gelernten Vorhersage und physischer Dynamik bleiben Prämissen.
Präfix-Suchschranken können keine Masse abgeschlossener Ereignisse liefern.
Unendlich-Maß-Semantik und native Implementierungsentsprechung erfordern
separate Beweise.

`VerumExternalReplay/CanonicalProduct.lean` beweist, wann ein exaktes
rationales Produkt nach Kreuzkürzung einen zweiten Normalisierungsdurchlauf
auslassen kann. Beide Eingaben müssen bereits teilerfremde Zähler und Nenner
besitzen; das resultierende Paar ist dann exakt gleich dem vollständig
normalisierten gewöhnlichen Produkt. Nullzähler werden unterstützt, während
Division einen positiven Divisor erfordert. Ein kanonischer Zeuge, der von
einem Akkumulator mitgeführt wird, bewahrt diese Invariante über Produkte hinweg.
Rohe Brüche können diesen Zeugen ohne Normalisierung oder einen Beweis nicht
erwerben. Strikte Vergleiche behalten ihr exaktes Ergebnis. Das Modell beweist
außerdem Terminierung und Korrektheit exakter euklidischer Restreduktion,
einschließlich anfänglicher Operandensortierung und des Einheits-Schnellpfads.
Die Anwendung dieser Gesetze auf eine native Arithmetik-Hilfsfunktion erfordert
weiterhin die Prüfung ihrer Konstruktoren, Mutationsgrenzen und des
Fehlerverhaltens; das arithmetische Theorem allein liefert keine
Ausführungszeit-Schranke.

`VerumExternalReplay/AdditiveTraversal.lean` beweist erschöpfende Produktsuche
nach der Summe der Komponentenkosten. Jede Kostenschicht muss endlich sein,
keine Duplikate enthalten und ihre Zugehörigkeit exakt beschreiben. Jedes
zugelassene Tupel gehört dann zu einem Bucket und wird in einem endlichen Präfix
erreicht, selbst bei unendlichen Trägern. Endliche Träger können
unterschiedliche Größen haben oder leer sein. Eine dyadische Instanz hält die
Ordinalzahl Null allein und gruppiert positive Ordinalzahlen in
`[2^(e-1), 2^e)`; Abschneiden (Clipping) bewahrt die ursprünglichen
Komponentenwerte. Die Traversierungsposition ist kein Ersatz für einen
bestehenden Namen oder eine Wahrscheinlichkeitsallokation. Dies sind
Aufzählungsgarantien, keine Schranken für native Ausführungszeit oder Arbeit;
eine fortsetzbare Implementierung muss ihren Cursor und ihre Herkunft separat
bewahren.

`VerumExternalReplay/RectangularNames.lean` bewahrt ursprüngliche Namen, wenn
ein endliches rechteckiges Produkt seine Bedienreihenfolge ändert. Die maximale
Komponentenkoordinate wählt eine Schale (Shell); abgeschnittene Boxgrößen und
eine explizite Gleichstandsordnung definieren den ursprünglichen Rang.
Dekodierung mittels binärer Suche und Rangbestimmung sind Inverse auf ihren
gültigen Domänen, und verschiedene gültige Tupel haben verschiedene Namen.
Namen außerhalb des Bereichs und leere Produkte werden zurückgewiesen. Die
Beweise verwenden unbeschränkte natürliche Zahlen;
Maschinenwort-Implementierungen erfordern zusätzlich darstellbare
Zwischenarithmetik. Ein Dienstzähler kann keinen ursprünglichen Namen ersetzen,
und der nächste Name eines Cursors identifiziert keinen bereits beibehaltenen
Materialisierer. Laufzeiteigentum und Pausenentsprechung erfordern separate
Evidenz.

`VerumExternalReplay/ExactCardinality.lean` beweist die Erhaltung endlicher
struktureller Anzahlen, wenn abgeschlossene Ergebnisse nach unveränderlicher
Eigentümeridentität memoisiert werden. Ein fallender Abhängigkeitsrang
konstruiert die eindeutige Anzahl für einen azyklischen Deklarationsgraphen.
Wiederholte Referenzen tragen weiterhin unabhängige Auswahlfaktoren bei: eine
Verzweigung, die dasselbe Kind zweimal verwendet, trägt das Quadrat seiner
Anzahl bei. Gleiche Anzahlen machen verschiedene Eigentümer nicht austauschbar.

Operandenpools umfassen Eingaben, Literale und frühere Register. Das Beschneiden
einer Alternative mit positiver Stelligkeit erfordert einen leeren Operandenpool
an jeder repräsentierten Position; nullstellige Alternativen behalten ihr
einzelnes leeres Operanden-Tupel. Leere Kind-Sprachen liefern Null ohne
Memo-Eintrag. Die Veröffentlichung legt nur eine abgeschlossene Anzahl offen,
und Induktion über Veröffentlichungen hinweg bewahrt Exaktheit. Die Rekurrenz
schließt die Wahl des Ausgaberegisters für jeden nichtleeren Rumpf ein. Dies
sind Modellgesetze auf Arithmetik- und Abschlussebene. Eingefrorene native
Tests prüfen konkretes Zählungs-, Wiederverwendungs- und Ablehnungsverhalten;
sie begründen weder eine universelle native Aufzählungsbijektion, begrenzte
Bigint-Latenz noch Allokationsfortschritt.

`check_dyadic_ownership_export.py` prüft die exportierte endliche dyadische
Eigentumsprojektion gegen die Modelle für ursprüngliche Namen und additive
Traversierung. Jede ausgegebene Auswahl hat einen beibehaltenen Eigentümer; ein
ausstehender Aufzählungsname ist getrennt von ausgegebener Arbeit. Die
Prüfungen bewahren die Initialisierer-Identität, während die Materialisierung
pausiert ist, erfordern ausgewertete Arbeit vor einer Beförderung (Promotion)
und behalten die gemeldete Ablehnung beim Transfer von Arbeit in die unbekannte
Menge bei. Null-Arbeits-Schritte und Kapazitätserweiterung bewahren den
exportierten Zustand. Das Format ist explizit versioniert und fällt nicht auf
die Interpretation korrelierter Familien zurück.

Das reichhaltigere Eigentumsformat prüft zusätzlich Initialisierer-Identität
über die Beförderung hinweg, exakte Such- und Quellidentitäten während der
Materialisierung sowie die Autorität, den Index und den Nenner bezahlter Blicke
zusammen. Typisierte Stoppgründe unterscheiden Arbeitsknappheit von einem
unveränderlichen Dispatch-Limit; Fortsetzbarkeit hängt zudem vom beibehaltenen
Ausführungszustand ab. Explizite verweigerte Wiederholungsoperationen bewahren
den beibehaltenen Zustand. Kapazitätserweiterungen nehmen das Maximum aus dem
bestehenden Limit und der angeforderten Bewilligung, sodass eine kleinere
Bewilligung ein No-op ist. Ein geparkter Eigentümer und eine Ablehnung müssen
intakt bleiben oder gemeinsam in die unbekannte Menge übergehen; ein
abgeschlossener Kandidat kann nicht zu einem früheren Materialisierer
zurückrollen. Fehlende Pflichtfelder lehnen die Prüfung ab, statt eine ältere
Interpretation zu wählen. Opaker Diagnosetext wird nicht als VM-Semantik
verwendet.

Das Format mit Herkunftsautorität (Provenance Authority) bewahrt außerdem den
exakten Grammatik-Eigentümer und seine Quellautorität über Materialisierung,
Kandidatenbeförderung und Mitglieds-Einschreibung hinweg. Eine beibehaltene
Grammatik bildet auf eine unveränderliche Autorität ab; verschiedene Grammatiken
dürfen sich eine Autorität teilen. Quell- und Herkunftsautoritäten verwenden
einen gemeinsamen Identitätsnamensraum, während Grammatik-, Such-,
Initialisierer- und Bezahlter-Blick-Identitäten getrennt bleiben. Herkunft muss
vor der Initialisierung existieren und kann nicht verschwinden, sobald sie
beibehalten wurde. Fehlende Felder wählen kein älteres Format.

Diese Bindungen betreffen Autoritätsidentitäten. Exakte
Herkunftsobjekt-Identität und ihre Verknüpfung mit der ausführbaren Definition,
Blick-Allokations-/Zahlungsereignisse sowie private Aufrufbelege bleiben
separate Verifikationspflichten. Das Ausführen eines eingefrorenen nativen Tests
und Prüfen seiner exportierten Projektion begründet keine Korrektheit für jede
Laufzeitausführung.

`VerumExternalReplay/AcquisitionScheduling.lean` trennt Deklarationsadressen,
bezahlte Eröffnungen und Bedienungsrunden (Service Turns). Seine diagonale
Aufzählung erreicht jede endliche positive Tiefe und Evidenzrunde. In der
Projektion der Warteschlange auf stabile eigene Versuchsidentitäten wird ein
Eintrag mit `k` Vorgängern innerhalb von `k + 1` Bedienungsrunden ausgewählt,
wenn Neuankömmlinge und unfertige Versuche am Ende eingereiht werden. Nur eine
Eröffnung verbraucht einen bezahlten Blick; eine aus Ressourcengründen
zurückgestellte uneröffnete Quelle erhält den aktuellen Blick, wenn sie
schließlich öffnet. Ressourcenablehnung liefert keine negative semantische
Bewertung.

Eine feste Quellrunde behält nominale Eigentümeridentitäten bei, selbst wenn
sich ihre Speicherpositionen ändern. Sind noch alle eingeplanten Eigentümer
verfügbar, gibt die Auswahl exakt das eingefrorene Roster-Präfix zurück;
Neulinge warten auf die nächste Runde. Der Verlust eines Eigentümers lehnt die
Auswahl ab, statt ihn zu ersetzen oder zu überspringen.

Persistente Suche wechselt eine ununterbrochene Grenze (Frontier) mit einem
Wiederbesuchs-Cursor (Revisit Cursor) ab. Profilrevisionen ersetzen den
Wiederbesuchs-Cursor, ohne diese Runde oder die Grenze zurückzusetzen. Für
einen Cursor, dessen erfolgreicher Nachfolger seinen Rang um eins erhöht,
rücken `n` abgeschlossene Deklarationen den Grenzrang um mindestens
`floor(n / 2)` vor, selbst bei verschachtelten Revisionen und Suspendierungen.
Eine Deklaration zählt, wenn ihre Adresse und ihr Nachfolger beibehalten
werden: bei der Eröffnung kann anschließend die Arbeit ausgehen. Das erneute
Versuchen einer bestehenden Adresse, ein abgelehnter Nachfolger und ein
gewöhnlicher Dienst-Poll zählen nicht als neue Deklarationen.

Wenn ein Wiederbesuchs-Cursor verfügbar ist, ist die Anzahl exakt: der Start
mit einer Grenzrunde ergibt `ceil(n / 2)` Grenzvorschübe, während der Start mit
einer Wiederbesuchsrunde `floor(n / 2)` ergibt. Revisionen behalten die Phase
bei; Suspendierungen bewahren den gesamten Zustand. Die Verfügbarkeitsprämisse
ist wichtig: ohne Wiederbesuchs-Cursor kann der Fallback die Grenze in beiden
Runden vorrücken. Dies sind Anzahlen abgeschlossener Deklarationen, keine
Schranken für Aufrufe oder Ausführungszeit.

Die Anwendung dieser Schranken erfordert beibehaltenes Eigentum, kompatible
Aufnahmeprofile, zurückkehrende Callbacks, nutzbare Arbeit nach Erfassung und
Routing sowie ausreichende atomare Arbeit oder tatsächliche VM-Fortsetzungen.
Die Scheduling-Projektion beweist nicht, dass diese Ressourcen verfügbar werden
oder dass archivierte Fortsetzungs-Payloads intakt bleiben. Das Abschließen der
Aufnahme einer Deklaration erfordert zudem tatsächliche eingehende
Beobachtungen; CPU-Fairness allein kann die Sammlung nicht vollenden. Die
Schranke begründet weder Akquisitionsgeschwindigkeit, unendliche Aufbewahrung in
festem Speicher noch Konformität des nativen Schedulers.
`check_acquisition_scheduling.py` prüft die Beweise und weist veränderte
Behauptungen über Eigentümerersetzung, Zurücksetzen der Grenze,
Ressourcenablehnungen, Preise und Speicherung zurück.

`VerumExternalReplay/FiniteDecoder.lean` beweist eine empirische Grenze für eine
feste Darstellung auf einer endlichen gelabelten Kohorte. Wenn `n[z,y]`
Beobachtungen mit Darstellungswert `z` und Label `y` zählt, kann kein
deterministischer Dekodierer dieser Darstellung mehr als `sum_z max_y n[z,y]`
Beobachtungen korrekt labeln. Ein konstruktiv ausgewähltes Mehrheitslabel in
jeder Faser erreicht diese Schranke. Jeder Dekodiererzustand oder jede Historie,
die zur Unterscheidung von Beobachtungen verwendet wird, muss in der Darstellung
enthalten sein. Wiederholte Beobachtungen behalten ihre Vielfachheit;
widersprüchliche Labels in einer Faser verhindern perfektes Dekodieren, selbst
wenn die Roheingabe selbst beibehalten wurde.

Wenn die grobe Darstellung durch eine feinere faktorisiert, kann jeder grobe
Dekodierer auf die feinere Darstellung geliftet werden, sodass seine beste
erreichbare Anzahl nicht sinken kann. Dies beschreibt verfügbare
Unterscheidungen, nicht ob ein Lerner sie erwerben oder ausnutzen wird. Der
Beweis erfordert eine treue Kodierung der tatsächlichen Gleichheitsklassen und
der endlichen Labeldomäne der Kohorte. Er zertifiziert weder einen nativen
Extraktor noch extrapoliert er Trainingsgenauigkeit auf neue Beobachtungen.
`test_finite_decoder.py` prüft den konstruktiven Beweisgraphen und weist
Schranken zurück, die Wiederholungen verwerfen, Verfeinerung umkehren oder ein
kohortenspezifisches Ergebnis auf ungesehene Daten übertragen.

`VerumExternalReplay/CategoricalPrediction.lean` beweist exakte
Dirichlet-Halbzähl-Vorhersage über endlichem Alphabet: ein Label mit Anzahl `c`
hat die Wahrscheinlichkeit `(2*c + 1) / (2*total + K)`, wobei `K` die feste
Alphabetgröße ist. Jede Beobachtung wird bewertet, bevor ihre Anzahl erhöht
wird. Unbekannte Labels werden zurückgewiesen. Die Beweise etablieren positive
Pfadwahrscheinlichkeiten, Normalisierung über jeden endlichen Zukunftsbaum,
unabhängige Anzahlen für jeden Kontext sowie Normalisierung, wenn der nächste
Kontext aus vorherigen Beobachtungen gewählt wird. Ein zurückgehaltenes Suffix
beginnt bei den gelieferten Trainingsanzahlen; das Komponieren von Stichproben
bewahrt jeden Faktor und jede Anzahl, ohne den Prädiktor zurückzusetzen.

`VerumExternalReplay/CommonWindow.lean` trennt deskriptive Neubewertung von der
Aufnahme. Innerhalb jedes gemeinsamen Kontexts verwenden beide Partitionen
dasselbe deklarierte Alphabet, einschließlich Ergebnissen, die im beobachteten
Fenster fehlen. Ihre Zellmengen, beibehaltenen Anzahlen und Selektoren dürfen
sich unterscheiden. Die Kontextauswahl verwendet das Präfix vor dem nächsten
Ergebnis. Das Modell beweist, dass beide Partitionen exakt dieselben endlichen
Wörter akzeptieren und dass jede Verteilung über diesen vollständigen Wortraum
zu eins summiert. Unbekannte Labels werden zurückgewiesen; der Träger wird nicht
aus den bewerteten Ergebnissen heraus vergrößert. Das Festlegen der Deklaration
vor der Aufnahme bleibt eine Quell-Verifikationspflicht.

Für Kindwahrscheinlichkeiten `q_old`, `q_new` und eine gemeinsame positive
Referenz `p` ist das Verhältnis `(q_new / p) / (q_old / p)` gleich
`q_new / q_old`. Das alte Kind muss ebenfalls positive Wahrscheinlichkeit haben.
Der Vergleich behält den ursprünglichen Namen und die bezahlten Blickmassen:
sein gewichtetes Verhältnis ist `(q_new * mass_new) / (q_old * mass_old)`.
Äquivalente ungekürzte Brüche werden akzeptiert. Der Verifikationspflichten-Prüfer
des Modells erfordert dieselbe beibehaltene Fensteridentität, geordneten Träger
und Referenzwert; gleiche Zeilen in getrennt besessenen Fenstern erfüllen diese
Identitätsanforderung nicht. Native Zeigergleichheit hängt von
unveränderlicher Konstruktion ab, um die anderen Eigenschaften zu begründen.
Diese Gesetze führen weder ein Replay einer fremden Implementierung durch noch
begründen sie eine statistische Aufnahmegarantie. Eine deskriptive
Ersetzungsbewertung kann weder frische Evidenz noch Installationsautorität
erzeugen.

`check_common_window_export.py` prüft die Eltern- und beide Kind-KT-Wahrscheinlichkeiten
aus exportierten nativen Lesewerten und dem gemeinsamen deklarierten Träger per
Replay. Es prüft die exportierten Kompressionsverhältnisse und die Kürzung der
gemeinsamen Referenz. Jeder Kontext behält sein eigenes Alphabet, einschließlich
unbeobachteter Labels. Ursprüngliche Preisfelder müssen mit ihren deklarierten
Namens- und Blickfaktoren übereinstimmen; eine Einmal-Allokation erfindet
keinen bezahlten Blick.

Dieses Replay nimmt die Lesewerte und die Beobachtung des gemeinsamen Eigentümers
als Eingaben entgegen. Programm-Debug-Beschreibungen und Abfrage-Metadaten
beweisen weder VM-Ausführung noch kausalen Zugriff. Der Export legt nicht die
native preisgewichtete Vergleichsstufe offen, sodass deren Entsprechung eine
separate Verifikationspflicht bleibt. Übereinstimmende Bewertungen begründen
weder, dass der Träger vor den Ergebnissen deklariert wurde, noch autorisieren
sie eine statistische Aufnahme.

`VerumExternalReplay/CausalCoding.lean` stellt einen binären Vorhersagekern
bereit, dessen Wahrscheinlichkeiten von dem beibehaltenen Zustand vor der
Beobachtung jedes Bits abhängen. Der vollständige endliche Wortraum ist von
jedem Anfangszustand aus normalisiert. Fortsetzungsbewertung bewahrt den
trainierten Zustand und jeden Wahrscheinlichkeitsfaktor. Eine vor dem Rumpf
festgelegte Residual-XOR-Maske bewahrt dessen Länge und permutiert diesen Raum,
auch wenn die Maske kürzer oder länger als der Rumpf ist. Die Wahl der Maske
oder des Anfangszustands aus dem bewerteten Rumpf heraus erfüllt diesen Vertrag
nicht.

`VerumExternalReplay/BinaryPrediction.lean` instanziiert diesen Kern mithilfe
des bestehenden kategorialen Halbzähl-Prädiktors. Sein Entsprechungssatz
identifiziert sowohl die exakte Pfad-Likelihood als auch die finalen
beibehaltenen Anzahlen mit kategorialer Bewertung. Jeder endliche Bit-Rumpf hat
positive Masse. Die exakte Bruchbibliothek beweist außerdem das Kürzen eines
gemeinsamen positiven Faktors in einem Likelihood-Verhältnis, sodass identische
Längenfaktoren aus beiden Bewertungen gekürzt werden können, ohne das
Verhältnis zu verändern.

`VerumExternalReplay/KTMerge.lean` vergleicht zwei getrennt initialisierte
binäre Wörter mit ihrer Konkatenation unter demselben exakten KT-Prädiktor. Für
zwei Wörter aus sechzehn Nullen beträgt das Fusionsverhältnis
`315208830571481 / 62142696120150 > 3`; für sechzehn Nullen gefolgt von
sechzehn Einsen beträgt es `1 / 601080390 < 1`. Ein festes Namensgewicht von
`1/3` erlaubt daher den ersten Kauf und lehnt den zweiten ab. Gleichheit beim
Preis ergibt keinen Gewinn. Beide Wortpaare haben positive Wahrscheinlichkeit
unter derselben fairen IID-Quelle, sodass ein gemeinsames Quellgesetz weder
übereinstimmende Stichprobenanzahlen noch eine profitable Fusion erzwingt.

Dies sind Wahrscheinlichkeiten geordneter Wörter, keine
Zählereignis-Wahrscheinlichkeiten mit Multinomialfaktoren. Die Beweise
identifizieren die Brüche mit sequenzieller Bewertung; sie schließen nicht aus
einer asymptotischen Näherung auf eine universelle Kaufzeit, binäre
Lernunmöglichkeit, eine adaptive Auswahlgarantie oder quellenunabhängigen
endlichen Regret. Das Lean-Axiom-Audit erlaubt nur die geerbten Abhängigkeiten
der propositionalen Extensionalität und Quotienten-Korrektheit. Das Prüfen der
entsprechenden ganzzahligen Ungleichungen mit Verums Theoremtaktiken ist eine
separate Prüfung: Taktik-Entladungs-Metadaten sind kein nativ per Replay
prüfbares Kernel-Zertifikat.

`VerumExternalReplay/PositionPrediction.lean` modelliert unabhängige
Zählerzellen, die durch exakte Schlüssel ausgewählt werden. Es beweist, dass das
Bewerten eines Rumpfes gegen eingefrorene Zähler mit inkrementeller Bewertung
übereinstimmt, wenn der Positionsplan injektiv ist. Diese Bedingung ist
wichtig: die Wiederverwendung einer Zelle innerhalb des Rumpfes ändert spätere
Wahrscheinlichkeiten. Der Residual-Prädiktor verwendet die vollständigen
Kontextbytes und die Bitposition als Schlüssel; die rohe Referenz verwendet die
Bitposition allein.

`VerumExternalReplay/ResidualPrediction.lean` prüft abgeschlossene Byte-Zeilen
in Least-Significant-Bit-Reihenfolge per Replay und bewahrt dabei beide
Zählerbänke sowie das exakte Verhältnis über Training, frische Auswertung und
Live-Fortsetzung hinweg. Sein strikter nativer Export-Adapter prüft jede
gelieferte Grenze (Frontier), einschließlich aller allokierten Schlüssel und
Anzahlen, und konsumiert den gesamten Stream. Zwischenzeitliche
Übergangszeugen sind nicht vertrauenswürdige Berechnungshinweise: Lean beweist
jeden Übergang, bevor es ihn im Vollständiger-Stream-Theorem wiederverwendet.
Der Prüfer auditiert Theorem-Axiome und bindet die Export-, Modell- und
Erzeugeridentitäten an einen unveränderlichen Replay-Snapshot.

Dies begründet die Entsprechung für die gelieferte Evidenz abgeschlossener
Zeilen. Es beweist weder native VM-Ausführung, physische Kausalität vor der
Beobachtung, partielles Transaktionsverhalten, Überlaufablehnungen noch
statistische Stoppgarantien. Diese erfordern ihre eigene Implementierungsevidenz
und explizite Annahmen.

`VerumExternalReplay/FiniteWire.lean` kombiniert diesen Kern mit einem
echten (proper) Längengesetz. Das Gesetz erhält Masse an jedem endlichen Schnitt
und beweist, dass die verbleibende Masse kleiner wird als jede positive
rationale Toleranz. Erhaltung allein reicht nicht aus: eine Verteilung kann
positive Masse auf unendlichen Rümpfen belassen. Das konkrete geometrische
Gesetz weist der Länge `n` die Masse `2^-(n+1)` zu und beweist, dass sein Tail
verschwindet. Eine feste Einheitsbreite unterstützt Bit- oder Bytelängen; die
Bewertung leitet die Länge aus dem vollständigen Rumpf ab und weist
unvollständige Einheiten zurück.

`VerumExternalReplay/AdaptiveLength.lean` erweitert dieses echte Gesetz um ein
gemeinsames Histogramm abgeschlossener Bytelängen. Bei Anzahl `C(n)` und
Gesamtzahl `N = sum C(n)` hat die nächste Länge die Wahrscheinlichkeit
`(C(n) + 2^-(n+1)) / (N+1)`. Ein Präfix aus `m` Bytes verwendet den inklusiven
Tail `(sum(n >= m) C(n) + 2^-m) / (N+1)`. Die Beweise etablieren exakte
Erhaltung, einen verschwindenden Tail, positiven Träger für ungesehene Längen
sowie ein Inkrement der Anzahl um eins pro abgeschlossener Zeile,
einschließlich leerer Zeilen. Das Teilen dieses positiven Faktors zwischen
Kandidat und Referenz bewahrt ihr Likelihood-Verhältnis exakt; es verändert
dennoch ihre absoluten Wahrscheinlichkeiten.

`VerumExternalReplay/AdaptiveResidual.lean` komponiert die gelernte Längenbank
mit den beibehaltenen Positionsprädiktoren. Seine Präfix-Partition umfasst das
Anhalten bei der aktuellen Bytelänge sowie alle 256 möglichen nächsten Bytes.
Dies erfordert einen gemeinsamen kausalen Kern, einen beibehaltenen Zustand und
eine feste Maske über Endlängen hinweg; eine getrennte Normalisierung bei jeder
Länge impliziert diese Konsistenz nicht. Der Adapter für abgeschlossene Zeilen
prüft das gelernte Histogramm gegen jede gelieferte Grenze. Separate native
Abfrage- und Grenz-Adapter prüfen exakte Kandidaten- und
Referenzwahrscheinlichkeiten, beibehaltene Vorhersagen, private
Teilzeilen-Bänke sowie beobachtete Ablehnungs- und Veröffentlichungsergebnisse
gegen eingefrorene Aufzeichnungen. Wiederholte Historien verwenden
Kernel-geprüfte Übergangsbeweise wieder; jede gelieferte Vorhersage und Abfrage
behält dennoch ihre eigene geprüfte Verifikationspflicht. Diese endlichen
Replays beweisen nicht jede native Ausführung, jeden Allokatorfehler, jeden
Überlaufpfad oder jedes physische Abtastereignis.

`VerumExternalReplay/AtomicPublication.lean` modelliert eine Veröffentlichung,
die sowohl eine Beobachterrevision als auch eine unveränderliche gelernte Bank
besitzt. Die Aufnahme erfordert die exakten Identitäten des Leseschnitts und
der vorherigen Bank. Ein geprüftes Update beweist außerdem, dass sein
vorbereiteter Übergang zu diesem Lesen gehört; diese
Privatkonstruktor-Invariante rechtfertigt den zugrundeliegenden Beobachter-Commit.
Fremde und veraltete Ablehnungen behalten beide veröffentlichten Komponenten bei
und geben dasselbe Update zurück. Ein zurückgewiesener Transfer an ein
Geschwisterobjekt bewahrt daher die Autorität des Updates bei seinem
ursprünglichen Eigentümer.

`VerumExternalReplay/PredictiveReplay.lean` komponiert Vor-Ereignis-Lesezugriffe,
VM-Updates und Vollständiges-Ziel-Lernen. Das stückweise Replay eines
beibehaltenen Tails liefert dasselbe Ergebnis wie das gemeinsame Replay. Jede
abgeschlossene Zeile fügt eine Stichprobe und eine Längenbeobachtung hinzu,
einschließlich eines leeren Ziels. Das Vorrücken allein der VM kann daher für
einen nichtleeren Tail nicht die kohärente gelernte Grenze erzeugen.
`VerumExternalReplay/ResidualContinuation.lean` verbindet inkrementelle
Bit-Bewertung mit dieser Vollständige-Zeile-Operation. Ein separater
Zeilenende-Schritt veröffentlicht die Stichprobe, die Bit-Gesamtzahl und die
Längenbeobachtung; das Verarbeiten des letzten Bits reicht nicht aus.
Verweigerte atomare Bewertungsschritte behalten den gesamten privaten Cursor
bei, und beliebige Pausen bewahren das abgeschlossene Ergebnis, ohne die Zeile
doppelt zu zählen.

`verification/external/lean/check_predictive_transactions.py` verbindet diese
Gesetze mit einem vollständigen eingefrorenen nativen Ereignisstream. Es prüft
beibehaltene Schnitt-, Eingabe-, Bewertungs- und Modellidentitäten; wertet die
exportierten Lese- und Update-Programme aus; und vergleicht jeden beobachteten
partiellen Bewerterzustand mit einem geprüften Präfix des inkrementellen
Modells. Commit-Zulassung wird aus den tatsächlichen Schnitt- und
Bewertungsidentitäten abgeleitet. Ablehnungen müssen beide veröffentlichten
Komponenten beibehalten und dasselbe Update zurückgeben. Frische Revisions-,
Bewertungs- und Modellidentitäten können frühere beibehaltene Allokationen nicht
wiederverwenden, selbst wenn ihre Payloads übereinstimmen. Eingefrorene
Vorhersagen behalten ihre ursprünglichen Modellanzahlen über spätere Commits
hinweg bei. Beweise gemeinsamer Präfixe werden vor der Wiederverwendung
geprüft, und jede gelieferte Beobachtung behält ihre eigene Verifikationspflicht.

Anfängliche Bewertungsgrenzen und explizit deklarierte Callback-Kodierungen sind
Eingabeprämissen für dieses Transaktions-Replay. Ein VM-Vorbereitungsaufruf
kann Fortschritt erzielen vor einer späteren Ressourcenablehnung; das Gesetz
des unveränderten Cursors gilt für einen verweigerten atomaren
Bewertungsschritt. Interne VM-Frames und native Fehlerklassifikationen
benötigen separate Fortsetzungsevidenz. Diese endlichen Beobachtungen begründen
kein universelles natives Überlauf-, Allokator-, Vergiftungs- oder
physisches Kausalitätsverhalten.

Ausdrucksstärke (Expressiveness) ist eine separate Verifikationspflicht gegenüber
Eigentum, Normalisierung und erfolgreichem Replay. `AcquiredBytes` modelliert
eine Primitive-Sprache erworbener Beobachter, deren Operationen bestehende
Byteketten-Blätter bewahren. Eine erfolgreiche Ausgabe kann nur Byteketten aus
ihren Eingaben, beibehaltener Historie oder endlichen Programmliteralen
enthalten. Das Indizieren von Bytes erzeugt eine Zahl; Paarbildung, Auswahl und
sensorische Extraktion konstruieren keine neue Bytefolge. Der Beweis hebt diese
Invariante durch die bestehende Semantik typisierter Programme und endlichen
Code mit verschachtelten Aufrufen. Ein exakter
`(Bytes context, Bytes mask)`-Dekodierer bewahrt dieselbe Einschränkung.

Das Modell beweist eine trennende eingabeabhängige Transformation: das Anhängen
eines Bytes an eine Eingabe kann nicht für jede endliche Eingabe durch
irgendein festes altes Programm implementiert werden. Das allgemeine Argument
berücksichtigt seine endlichen Literale; der literalfreie Fall hat bereits ein
Ein-Byte-Gegenbeispiel. Das Ergebnis für unbeschränkte Eingaben setzt nicht
voraus, dass eine native Maschine unbegrenzte Ressourcen besitzt. Die angepinnte
Rust-Quelle besitzt eine überprüfte Entsprechung zum Primitivmodell; diese
Überprüfung ist keine maschinengeprüfte Übersetzung von Rust-Semantik.

`ProgramProperties` liefert einen allgemeinen Erweiterungsvertrag: eingebettete
alte Programme müssen ihre exakte partielle Semantik bewahren, während strikte
zusätzliche Ausdrucksstärke ein Verhalten erfordert, das kein altes Programm
realisieren kann. Allgemeine Sequenzkonstruktoren instanziieren diesen Vertrag
als Modellbeispiel. Dies ist keine Behauptung, dass diese Konstruktoren allein
Universalität verleihen. Strukturelle Iteration, beibehaltene Fortsetzungen,
semantische Simulation anderer Architekturen, Akquisition und Rechenkosten
erfordern weitere Beweise. Beliebige externe Dekodierer-Callbacks und die
vollständige VM liegen außerhalb des byteerhaltenden Primitivmodells.

`ConditionalExpressiveness` trennt ein normalisiertes Wahrscheinlichkeitsmodell
von der Klasse der Abhängigkeiten, die es ausdrücken kann. Bei festem Modell,
Kontext, Maske und Länge gehorchen unabhängige Positionsfaktoren
`P(00) × P(11) = P(01) × P(10)`. Gemeinsame Längen- und Restbitfaktoren
bewahren diese Identität. Das strikt positive Gesetz mit Diagonalwahrscheinlichkeiten
`3/8` und Nebendiagonalwahrscheinlichkeiten `1/8` verletzt sie, obwohl es
normalisiert ist. Dies isoliert eine Unabhängigkeitsgrenze statt eines
Nullmassen-Glättungsproblems.

Das bestehende Modell kausaler Kerne kann das Zielpräfix beibehalten und
realisiert dieses korrelierte Gesetz. Positionsmodelle betten sich exakt ein,
und ein allgemeiner Transportsatz erfordert sowohl Wahrscheinlichkeitsübereinstimmung
als auch die Erhaltung künftiger Zustandsübergänge. Dies sind Ergebnisse
semantischer Ausdrucksstärke. Sie beweisen weder Akquisition, Recheneffizienz
noch Entsprechung zur nativen Implementierung und legen Mischungen oder anderen
Modellfamilien keine derartige Beschränkung auf. Die Normalisierungs- und
Eigentumsbeweise des nativen Positionsmodells bleiben gültig.

`check_expressiveness_export.py` prüft eingefrorene native Trennungszeugen. Es
prüft vollständige Trainingszeilen, Vorhersagen, exakte Punktmassen und das
deklarierte Konditionierungsereignis per Replay. Es wertet außerdem ein
Legacy-Vor-Ereignis-Updateprogramm über entgegengesetzte Ergebnisreihenfolgen
hinweg aus und vergleicht die resultierenden VM-Werte, gesamten gelernten
Bänke, zurückgegebenen Zielbytes und beobachteten nominalen Identitäten. Das
Replay verwendet die exakte Einbettung in den ergebnisabhängigen Vertrag.
Aufgezeichnete Quell-, Binär- und Log-Identitäten binden die gelieferten Daten;
strikte Kontrollen weisen veränderte Programme, Eigentümerschaft und
Wahrscheinlichkeiten zurück. Dies sind endliche Beobachtungen mit einer
expliziten Saatbank- und Callback-Prämisse, kein Replay des neueren kausalen
Lebenszyklus oder ein Beweis beliebiger nativer Ausführung.

`FrozenTraining` trennt Parameter, die von einer Vorhersage beibehalten werden,
von ihrem sich entwickelnden kausalen Pfad und dem ausstehenden Trainingsdelta.
Der Pfad kann von früheren Zielbits abhängen; die Bewertung liest stets die
ursprüngliche Parameterbank. Wiederholte Besuche derselben statistischen Zelle
akkumulieren ihre volle Vielfachheit. Die vollständige Zeile veröffentlicht
dieses Delta einmal. Stückelung (Chunking) und verweigerte Bewertungsschritte
bewahren das Endergebnis, und eine Teilzeile kann keine abgeschlossene Bank
zurückgeben.

Diese Unterscheidung ist wichtig, wenn Schlüssel aliasen. Beginnend mit einer
leeren binären KT-Zelle haben zwei Null-Bits die eingefrorene Likelihood `1/4`.
Diese Zelle stattdessen zwischen den Bits zu aktualisieren erzeugt `3/8`: ein
anderer Vorhersagevertrag. Das generische Modell beweist Gleichheit mit der
deklarierten eingefrorenen Vorhersage, ohne verschiedene Schlüssel zu verlangen,
und behält den Normalisierungssatz für endliche Rümpfe bei.

`StoppedProcess` erweitert kausale Vorhersage auf vollständige Blöcke mit einer
STOP-Wahl an jeder Grenze. Eine Punktwahrscheinlichkeit schließt ihr
abschließendes STOP ein; ein Präfixzylinder lässt es weg. Jeder endliche Schnitt
möglicher Fortsetzungen zusammen mit seinem verbleibenden Tail ist gleich
demselben Zylinder. Die Bewertungsschnittstelle lehnt partielle oder übergroße
Blöcke ab. Eine gleichmäßige Fortsetzungsschranke liefert einen geometrischen
Tail und einen expliziten endlichen Abschneidepunkt für jede positive
Fehlertoleranz und beweist, dass keine Masse auf unendlichen Ausgaben
verbleibt. Positive Stoppwahrscheinlichkeiten an einzelnen Präfixen allein
liefern diese Garantie nicht.

`ContextualStop` instanziiert dieses Modell mit getrennten STOP- und
BIT-KT-Zellen. Ein totaler Selektor erhält die Entscheidungsart und bereits
aufgedeckte Rohbits in neuester-zuerst Reihenfolge. Er wählt einen Kontext und
eine optionale Ergebnisinversion; die Bewertung liest über die gesamte Zeile
hinweg eine eingefrorene Bank. Kanonische Trainingsergebnisse bewahren
Inversion sowie jeden wiederholten Zellenbesuch, einschließlich des
abschließenden STOP. Wenn jede eingefrorene STOP-Anzahl höchstens `C` beträgt,
hat jedes der beiden Ergebnisse eine Wahrscheinlichkeit von mindestens
`1 / (4*C + 2)`, gleichmäßig über Präfixe hinweg. Dies begründet echte
Terminierung, ohne verschiedene Kontextschlüssel zu verlangen. Native
festbreite Anzahlen erfordern breitere Arithmetik, bevor ihre Summe verdoppelt
wird.

Dies sind exakte Modellgesetze. Entsprechung erfordert weiterhin, dass der
tatsächliche Selektor, die Wire-Bitreihenfolge, die Zählerarithmetik,
beibehaltene Pausen und die Vollständige-Zeile-Veröffentlichung zu ihnen passen.
Ein undefinierter Selektor ist eine Ablehnung, und Ressourcenerschöpfung behält
ausstehende Arbeit bei; keines von beiden kann als Ergebnis mit
Wahrscheinlichkeit Null uminterpretiert werden. Das native Positionsmodell bleibt
ein separat unterstützter Vertrag.

Der eingefrorene kontextuelle Export-Adapter prüft jeden gelieferten nativen
Versuch für sein deklariertes Selektor-Fixture: rohe Präfixreihenfolge,
ausgewählter Kontext und Inversion, Arbeitsablehnungen, eingefrorene und
gestagte Bänke, exakte Punkt- und Referenzwahrscheinlichkeiten sowie den
separaten Schritt zur Veröffentlichung der abgeschlossenen Zeile. Der Vergleich
dünnbesetzter Bänke (Sparse Banks) deckt sowohl gelieferte als auch erwartete
Schlüssel ab; ein geprüfter Trägervergleich beweist Übereinstimmung der Anzahlen
an jedem Schlüssel. Wiederholte Besuche behalten ihre volle Vielfachheit.
`verification/external/lean/check_contextual_rows_export.py` bindet das Replay
an die eingefrorenen Quell- und Artefaktidentitäten. Diese endliche
Projektionsprüfung begründet weder Totalität beliebiger erworbener Selektoren,
native Branch/Fold-Verfeinerung, Allokatorverhalten noch Zeigereigentum.

`PartialPrediction` liefert einen separaten Vertrag für partielle Selektoren.
Jede aufgelöste Entscheidung besitzt ein normalisiertes Gewichtspaar; abgelehnte
und ausstehende Auswahlen behalten explizite Ergebnisse und ihre eingehende
Masse bei. Ein erfolgreicher vollständiger Trace hat exakt das Produkt seiner
aufgelösten Faktoren. Jeder endliche Schnitt erhält Gesamtmasse über
abgeschlossene, abgelehnte und ausstehende Blätter hinweg, während der
abgeschlossene Anteil höchstens eins beträgt. Jeder erfolgreiche endliche Trace
erscheint in allen hinreichend tiefen Schnitten, sodass die Schranke keine
schwierigen Erfolge auslässt.

Ein definiertes Präfixprodukt begrenzt daher die Masse erfolgreicher endlicher
Fortsetzungen. Gleichheit erfordert zusätzliche Totalitäts- und
Verschwindender-Tail-Beweise. Undefinierte Auswahl bleibt eine typisierte
Ablehnung, Ressourcenpausen bleiben ausstehend, und das Erschöpfen des
Beweishorizonts bewahrt unaufgelöste Masse. Die partielle STOP/BIT-Schnittstelle
verwendet dasselbe Blockprotokoll und lässt das totale angehaltene Modell als
Spezialfall zu. Native Entsprechung und Selektor-Totalität erfordern weiterhin
ihre eigene Evidenz.

`OutcomeTransitions` gibt der Live-Ausführung und dem Historien-Replay einen
gemeinsamen Vollständige-Zeile-Vertrag. Vorhersage geht dem Ergebnis voraus;
dasselbe erfasste Ergebnis treibt sowohl den Zustandsübergang als auch das
Lernen an. Eine Erfassung aus einem anderen beibehaltenen Dispatch wird
zurückgewiesen. Alte Updates betten sich ein, indem sie das Ergebnis ignorieren,
was ihre Einschränkung beweist: gleiche Vor-Ereignis-Historien liefern gleiche
VM-Ergebnisse unabhängig von der Ergebnisreihenfolge. Das Modell komponiert mit
Eingefrorene-Zeile-Training und dem bestehenden nominalen Veröffentlichungswächter.
Zustands- und Bankdekodierung bleiben explizite Prämissen.

Eine Implementierung muss tatsächliche abgeschlossene Ergebnisse unabhängig
von der Trainingsstichproben-Auswahl aufbewahren, ihre Reihenfolge und
Dispatch-Eigentümerschaft bewahren und während Akquisition, Installation und
Live-Ausführung dieselbe Update-Semantik verwenden. Ankervergleich allein
begründet nicht, woher eine physische Erfassung stammt. Diese Modelle
spezifizieren die Entsprechungs-Verifikationspflichten; sie zertifizieren nicht
jeden nativen Pfad und ersetzen kein quellgebundenes Replay.

`CausalJournal` trennt ein abgeschlossenes physisches Ereignis von der
Verfügbarkeit seiner Zielbytes. Die Bindung prüft ein vollständiges Journal und
den exakten beibehaltenen Revisionsanker. Dispatch schließt dieses Journal bis
zum Abschluss; eine fremde Aktion oder unbeobachtete Zustellung gibt den
beibehaltenen Aufruf zurück. Erfolgreiche Veröffentlichung bewahrt die vorherige
Historie, füllt den reservierten Slot und behält das tatsächliche Ergebnis bei.
Eine bekannte Aktion ohne Sensorbytes kann aufgezeichnet werden, während ihr
Ziel unverfügbar bleibt. Legacy-Bestätigung trägt kein Ergebnis und kann nicht
als vollständiges kausales Replay behandelt werden. Die Erfassungsprojektion
stimmt mit der bestehenden Zielsemantik überein und ignoriert Neustartbytes.
Native Anker- und Slot-Identität, Callback-Treue und internes Cursorverhalten
erfordern separate Entsprechungsevidenz.

`check_physical_causal_export.py` prüft eingefrorene physische Reservierungen,
strukturierte Aktionsfehlschläge, exakte Zielbytes und vollständige
Journal-Veröffentlichungsbeobachtungen. Das Replay prüft jedes exportierte
Eigentumswächter-Konjunkt, Frische des reservierten Slots, beibehaltene
Ablehnungen, unabhängige Abschlussreihenfolge und Legacy-Eingabeerhaltung.
Berichte unterscheiden `captured_publications`, die abgeschlossene Ergebnisse
beibehalten, von `legacy_publications`, die Ereignisse ohne Ergebnisse
aufzeichnen. Vorbereitung wird auf äußere Stufenkontinuität, unverändertes
veröffentlichtes Eigentum und Arbeitsbudget-Schranken geprüft. Zeiger- und
native Wurzelvergleiche bleiben gelieferte Ausführungsbeobachtungen; interne
Baum-Cursor, Allokatorverhalten und physische Adapterwahrheit liegen außerhalb
dieses Beweises.

`CausalObservation` verbindet den Vollständige-Zeile-Vertrag mit einem
deklarierten nativen skalaren Callback: das exakte Acht-Byte-Little-Endian-Ergebnis
dekodieren, es an die beibehaltenen Vor-Ereignis-Eingaben anhängen und deren
Schnittstellenbezeichner bewahren. Falsche Breiten und Bytes außerhalb des
Bereichs werden zurückgewiesen. Das Lesen verwendet weiterhin die
Vor-Ergebnis-Abfrage; das Update führt das exportierte erworbene Programm auf
den vervollständigten Eingaben aus.

`AcquiredCausalObservation` erweitert diesen Vertrag auf strukturierte
Ereignisse, Abfragen, Traces und exakte Ergebnisbytes. Beide Adapter verwenden
dasselbe Eingabe-Vervollständigungsgesetz: einen dekodierten Wert anhängen und
dabei die Schnittstelle sowie das gesamte Eingabepräfix bewahren. Der
Byte-Dekodierer besitzt einen bewiesenen Roundtrip und kann keine verschiedenen
akzeptierten Wires aliasen. Empfänger-Zeilenaufnahme vergleicht die vollständige
Vor-Ereignis-Quelle, Abfrage und den Kontext, einschließlich sensorischer Daten,
Pose und Aktion. Eine separate Journalprüfung erfordert dieselbe
Vor-Ereignis-Eingabe und vollständigen Ergebnis-Wire. Dies sind Modellgesetze;
der native Adapter muss weiterhin die verglichenen Zeilen und
Veröffentlichungsbeobachtungen liefern, um Implementierungsentsprechung zu
begründen.

`check_causal_snapshot.py` prüft vollständige exportierte Historien per Replay,
einschließlich Beobachtungen vor jedem bewerteten Lesen, und prüft die
Installation gegen die beibehaltene Historie. Trainings- und
Frischbewertungsbänke, Ergebnisreihenfolge-Zweige, vervollständigte
Update-Eingaben, abschließende Lesezugriffe, Vorhersagen und nominale
Veröffentlichung werden gemeinsam geprüft. Strikte Kontrollen weisen gefälschte
Historie, Zustand, Ergebniseingabe, Bankwerte und wiederverwendete Revisionen
zurück. Die Quell- und nativen Belegidentitäten werden mit dem eingefrorenen
Export aufbewahrt. Dies begründet Entsprechung für die exportierten Snapshots.
Native Erfassungstreue, physische Journal-Autorität,
Schnittstellenzeiger-Identität, Akquisitionsannahme und interne
VM-Fortsetzungen bleiben außerhalb dieser Evidenz; die skalare Callback-Semantik
und die Export-zu-Programm-Zuordnung sind explizite Prämissen.

Verlustfreie typisierte Serialisierung ist eine separate Verifikationspflicht.
Ihr Dekodierer-Roundtrip beweist Injektivität, und erneutes Kodieren
identifiziert das kanonische Bild unter Ausschluss akzeptierter Aliase. Das
Einschränken von Wire-Wahrscheinlichkeiten auf dieses Bild ergibt eine
Gesamtmasse von höchstens eins. Es ist bei einer gewählten Länge genau dann
normalisiert, wenn die ausgelassene Masse null ist; XOR beseitigt diese
Bedingung nicht. Diese ausführbaren Modelle begründen Massenabrechnung, ohne
eine gelernte Darstellung, native Bewerterentsprechung, Nullmodell-Dominanz
oder eine statistische Schranke für unendlichen Horizont zu begründen.

### KT-Maximum bei festen Häufigkeiten {#fixed-count-kt-maximum}

Die nativen Beweiszertifikate begründen das exakte KT-Maximum, wenn das
vollständige Histogramm pro Ergebnis festliegt. Für die deklarierte
Alphabetgröße `K > 0` definiere `R(a,n) = product(i < n, a + 2*i)`. Eine Zelle
mit Anzahlen `n_y` hat die Likelihood `product_y R(1,n_y) / R(K,sum_y n_y)`.
Unter allen endlichen Partitionen, die jede Ergebnisanzahl bewahren, ist das
Maximum `product_y (R(1,n_y) / R(K,n_y))`.

Der Beweis konstruiert eine Partition, die diesen Wert erreicht: eine reine
Zelle pro Ergebnis, einschließlich Koordinaten mit Anzahl Null. Er leitet
Positivität, Aufspaltung, Zusammenführung, Erhaltung des vollständigen
Histogramms, Löschung von Null-Zellen und Division durch die feste empirische
Eltern-Likelihood ab. Ein separates Faktorbereichs-Gesetz verknüpft die
gruppierte Zählertraversierung beginnend bei Null mit demselben steigenden
Produkt. Gleiche Gesamtanzahlen oder die Anzahl beobachteter Ergebnisse können
weder das vollständige Histogramm noch das deklarierte Alphabet ersetzen.

Die [konstruktiven arithmetischen Zertifikate](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
verwenden Induktion und Identitätselimination. Beide nativen Prüfalgorithmen
verifizieren ihre Beweisterme; unabhängiges Lean-Replay prüft die exakten Terme
mit leeren Axiom-Rostern. Der Erzeuger teilt geprüfte Lemmata über gewöhnliche
Anwendungen und balancierte Produkte und vermeidet so wiederholte Expansion,
ohne den vertrauenswürdigen Kernel zu vergrößern. Dies sind portable
Zertifikate, keine zusätzlichen Quellsprachtaktiken.

Das [eingefrorene Bewerter-Replay](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
rekonstruiert Anzahlen aus geordneten Kontext-, Zell- und Ergebniskoordinaten
und prüft anschließend exakte KT- und Eltern-Likelihood-Brüche sowie die
Einhüllende in Lean. Bruchvergleiche erfordern positive Zähler und Nenner. Das
Replay bindet die Export-, erfasste Modell-, Erzeuger- und Prüferidentitäten
und erfordert einen unabhängig festgelegten Kandidaten-Roster. Dies ist
endliche Export-Entsprechung; Rust-Übersetzung, generische `Clone`/`Ord`-Gesetze,
BigUint-Implementierungskorrektheit und physisches Eigentum bleiben separate
Verifikationspflichten. Die Schranke ist diagnostisch: sie autorisiert weder
einen Prädiktor noch Aufnahme, Beschneidung oder Preisanpassung.

### Ergebnisblinde Kapazität {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` beweist eine scharfe endliche
obere Schranke für die Kind-KT-Likelihood geteilt durch die empirische
Eltern-Maximum-Likelihood. Für eine feste positive Alphabetgröße `K` und `n`
Beobachtungen sei `q = n / K` und `r = n % K` mittels Ganzzahldivision. Mit
der steigenden Fakultät `(a)_m` und `w(K,m) = (1/2)_m / ((K/2)_m * m^m)` beträgt
die Schranke `G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, mit `0^0 = 1`. Der
Beweis deckt jede endliche Verfeinerungspartition der Breite `K` ab und
konstruiert eine Partition, die Gleichheit erreicht: balancierte Labelsummen,
aufgeteilt in rein-labelige Kinder. Leere Kontexte tragen eins bei; Schranken
multiplizieren sich über Kontexte hinweg.

`VerumExternalReplay/CapacityRecurrence.lean` beweist das exakte
Ein-Beobachtungs-Update, einschließlich Quotienten-Überlauf (Rollover). Die
Schranke ist in der Stichprobenanzahl nicht monoton: beispielsweise gilt
`G(8,1) = 1/8`, aber `G(8,2) = 1/16`. Sie kann einen Schwellenwert an einem
bestimmten Präfix ausschließen; sie kann nicht das dauerhafte Verwerfen eines
Kandidaten oder die Annahme eines Kandidaten ohne seine exakte Bewertung
rechtfertigen. Ein Singleton-Kontext hat die Kapazität `1/K`, sodass das
Verfeinern eindeutiger Exaktzustands-Kontexte für sich genommen keine
gemeinsame prädiktive Generalisierung über ungesehene Zustände hinweg liefern
kann.

Diese rational-arithmetischen Beweise verwenden Leans Standardaxiome `propext`,
`Classical.choice` und `Quot.sound`. Sie begründen ein endliches algebraisches
Maximum, keine statistische Fehlerschranke, native Ausführung oder Korrektheit
der Ressourcenabrechnung. Der endliche native Replay-Prüfer behält seine
separate, engere Axiom-Richtlinie bei.

Für positive Eltern-Likelihood und positives `alpha*q` ist der exakte
Vergleich `Q / Pmax > 1 / (alpha*q)` äquivalent zu `alpha*q*Q > Pmax`. Hier ist
`q` die allokierte Programm-und-Blick-Masse. Der separate
Code-Präferenz-Vergleich `q*Qchild > QparentPredictive` begründet keine
Falsch-Positiv-Schranke unter allen Nullhypothesen.

`VerumExternalReplay/FiniteAdmission.lean` beweist eine bedingte endliche
Fehlerschranke auf einem gemeinsamen Ergebnisraum, dessen Atome vollständige
Experimentpfade sind. Wenn die prädiktive Masse sich zu höchstens eins summiert
und die Eltern-Maximum-Likelihood die wahre Nullwahrscheinlichkeit punktweise
dominiert, beträgt die Ablehnungswahrscheinlichkeit eines Tests höchstens
`alpha*q`. Die Vereinigung über eine endliche bezahlte Familie beträgt höchstens
`alpha*sum(q)`, somit höchstens `alpha`, wenn sich die Allokationen zu höchstens
eins summieren. Überlappende Ablehnungsereignisse benötigen keine
Unabhängigkeitsannahme. Eine datenabhängige Auswahl ist nur dann abgedeckt,
wenn ihre Ablehnung impliziert, dass einer derselben bezahlten Tests ablehnt.
Jeder wiederholte Eintrag wird berechnet; ein neuer Name oder Blick ist nicht
kostenlos. Verwende `0 < alpha < 1` für ein nichttriviales Fehlerniveau.

`VerumExternalReplay/FiniteRisk.lean` erweitert dieses Fundament auf erste
Überschreitungen (First Crossings) bei beliebigen endlichen Horizonten. Eine
nichtnegative prädiktive Masse fließt von jeder Historie zu ihrer vollständigen
Menge möglicher nächster Ergebnisse, ohne zuzunehmen. Historien der ersten
Überschreitung bilden einen Schnitt: Nachkommen einer früheren Überschreitung
werden nicht erneut gezählt. Das Modell beweist, dass ihre Masse unter einem
massenerhaltenden Nullfluss gleich dem vollständigen Pfadereignis ist. Wenn die
Nullmasse durch eine Einhüllende `D` begrenzt wird, dann hat das Überschreiten
von `D <= alpha*q*Q` eine Ereignismasse von höchstens `alpha*q`. Dieser
Vergleich verwendet keine Division und bleibt auf Nullmassen-Historien
definiert; das Verhältnis selbst muss kein Supermartingal sein. Eine endliche,
vordeklarierte Familie mit Gesamtallokation von höchstens eins hat ein
Vereinigungsrisiko von höchstens `alpha`, einschließlich überlappender
Ereignisse.

Verzögerte Veröffentlichung ist abgedeckt, wenn jeder veröffentlichte Pfad eine
echte vorherige Schwellenwertüberschreitung aus demselben Experiment
beibehält. Das ausgewählte Pfadereignis ist dann eine Teilmenge des
Überschreitungsereignisses, sodass seine Wahrscheinlichkeit derselben Schranke
gehorcht. Die Auswahl darf von der vollständigen endlichen Historie abhängen;
sie muss nicht die früheste Überschreitung veröffentlichen. Dies autorisiert
weder einen neuen Prädiktor, eine retrospektive Experimentgrenze, eine
geänderte Allokation noch einen erfundenen Überschreitungsbeleg. Eine
Implementierung muss das Eigentum und das kausale Präfix bewahren, die die
Veröffentlichung mit ihrer ursprünglichen Überschreitung verbinden.

Das Theorem erfordert vollständige Ergebniszweige, kausale prädiktive Masse
und punktweise Nulldominanz. Es leitet diese Eigenschaften nicht aus einem
erfolgreichen nativen Trace ab. Wahrscheinlichkeitssemantik über unendlichen
Horizont, adaptive Deklarationen, beibehaltenes Zeileneigentum und die exakte
Likelihood-Berechnung der Implementierung erfordern ihre eigenen
Entsprechungsbeweise.

Dies sind explizite bedingte Garantien. Der Beweis leitet aus Anzahlen weder
Null-Likelihood-Dominanz, kausale Kontextauswahl noch ein gültiges
eingefrorenes Trainings- und Auswertungsprotokoll ab. Der Prädiktor jedes Tests
muss auf demselben vollständigen Stichprobenraum eine Gesamtmasse von höchstens
eins besitzen; eine Marginal- oder Präfixbewertung allein liefert diese
Prämisse nicht. Anhalten bei unendlichem Horizont, native Anzahl-Updates,
Alphabetidentitäten, Likelihood-Berechnung und tatsächliche
Aufnahmeentscheidungen erfordern weiterhin separate Evidenz.

Benannte abhängige Pfadformung prüft die Basispfad-Evidenz, den Familienträger
und beide Endpunktfasern. Homogene Reduktion erfordert tatsächliche
Reflexivitätsevidenz; gleiche Schleifenendpunkte allein reichen nicht aus. Siehe
[kubische Reduktionen](/de/docs/verification/cubical-hott#computational-univalence)
für die umgebenden Prüfer- und externen Beweiser-Grenzen.

Gewöhnlicher Pfadtransport prüft den Quellwert gegen den linken Typ des Pfades
und gibt dessen rechten Typ zurück. Nur reflexive Evidenz berechnet zum
Quellwert. Verallgemeinerter kubischer Transport mit einer Regularitätsfläche
wird von diesem benannten Term nicht unterstützt.

Benannte `HComp` und `Glue` werden zurückgewiesen, weil ihre Dimensionsbindung,
partiellen Elemente und Kohärenzverifikationspflichten noch nicht geprüft
werden. Ihre rohe Syntax kann keine Flächenreduktionen autorisieren. Die
gemeinsame kanonische Flächenalgebra und ihre bereichsgebundene Parser-Absenkung
sowie die separate De-Morgan-Intervallalgebra mit explizitem Dimensions-Scope
ersetzen diese Urteile nicht. Höhere induktive Elimination wird bis zur
Pfadkohärenz ebenfalls zurückgewiesen.

Vollständige Korrektheit des benannten Kalküls und vollständige
End-to-End-Abdeckung von Oberflächenbeweisen wurden noch nicht etabliert.
Externer Beweisexport unterliegt weiterhin den in
[Beweisexport](/de/docs/verification/proof-export) beschriebenen Einschränkungen.

## Siehe auch {#see-also}

- **[SMT-Integration](/de/docs/architecture/smt-integration)** — das
  umgebende SMT-Subsystem (Solver-Adapter, Taktiken zur Beweissuche).
- **[Verifikation → Graduelle Verifikation](/de/docs/verification/gradual-verification)** —
  benutzerseitiges Modell, `@framework(...)`-Attribut, Audit der
  vertrauenswürdigen Grenze.
- **[Verifikation → SMT-Routing](/de/docs/verification/smt-routing)** —
  Richtlinie zur Solver-Auswahl.
- **[Beweis-Stdlib → PCC](/de/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  Zertifikatsformat.
