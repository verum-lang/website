---
sidebar_position: 3
title: SMT-Routing
description: "Verum-Dokumentation: SMT-Routing."
locale: "de"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
slug: "/de/docs/verification/smt-routing"
---

# SMT-Routing {#smt-routing}

Verums Verifikationsschicht verteilt jede Verpflichtung über einen
**Capability-Router**, der die Verpflichtung nach Theorie klassifiziert und
ein geeignetes Backend auswählt. Diese Seite dokumentiert die Routing-Richtlinie.

:::note{title="Implementierungsdetail vs. Sprachvertrag"}
Die Sprache selbst legt sich **auf kein bestimmtes Verifikations-Backend** fest.
Die aktuelle Version bündelt mehrere SMT-Backends hinter dem Router, weil
diese Kombination die Theorien abdeckt, die Verums Verifikationsschicht benötigt.
Wo immer unten ein spezifisches Backend-Profil genannt wird, behandeln Sie es als
Hinweis zur aktuellen Implementierung — der Vertrag des Routers ist das, was
tragend ist. Eine künftige Revision kann die zugrunde liegenden Solver vollständig
durch einen Verum-nativen Verifizierer ersetzen; der Vertrag oberhalb dieser
Seite ändert sich nicht.
:::

## Schnellstart {#quick-start}

Beweisen Sie eine überlaufsichere Mittelpunktberechnung (`bounded_mid`) unter
`@verify(formal)` mithilfe linearer Ganzzahlarithmetik, die automatisch an das
SMT-Backend geroutet wird:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## Warum mehr als ein Backend {#why-more-than-one-backend}

Kein einzelnes Entscheidungsverfahren ist in jeder Theorie am besten. Empirisch
bündeln sich Theorien in Capability-Profile, und der Router klassifiziert
Verpflichtungen vor dem Dispatch in eines dieser Profile:

| Theorie                                   | Capability-Profil |
|-------------------------------------------|-------------------|
| Lineare Ganzzahlarithmetik (LIA)          | `arith-core` |
| Bitvektoren                               | `bv` |
| Arrays                                    | `array` |
| Quantoren (allgemein, MBQI-Stil)          | `quantifier-mbqi` |
| Zeichenketten (Strings)                   | `strings` |
| Nichtlineare reelle Arithmetik            | `nlra` |
| Endliche Modellsuche (FMF)                | `fmf` |
| Synthese (SyGuS)                          | `synthesis` |
| Abduktives Schließen                      | `abduction` |
| Optimierung (MaxSMT)                      | `optimisation` |
| Interpolation                             | `interpolation` |

Verums **Capability-Router** klassifiziert jede Verpflichtung nach den darin
verwendeten Theorien und weist sie einem Backend zu, dessen Profil sie abdeckt.

## Wie Sie Routing anfordern {#how-you-request-routing}

Sie wählen Backends nicht direkt aus. Der Capability-Router wählt das Backend
anhand der Theoriemischung der Verpflichtung; Sie wählen die *Strategie* (wie
viel Aufwand investiert werden soll). Die Strategien, die die SMT-Schicht berühren:

### `@verify(formal)` — einzelnes Backend über den Router (Standard) {#verify-formal-single-backend-via-the-router-default}

Der Router inspiziert jede Verpflichtung. Verpflichtungen, die klassische
Theorien mischen (LIA + Bitvektoren + Arrays), nehmen den `arith-core`-Pfad;
Verpflichtungen mit Strings, nichtlinearer Arithmetik oder endlicher Modellsuche
nehmen die Pfade `strings`/`nlra`/`fmf`. Gemischte Verpflichtungen gehen an das
Profil, das alle beteiligten Theorien abdeckt.

### `@verify(fast)` — einzelnes Backend, enges Zeitlimit {#verify-fast-single-backend-tight-timeout}

Dieselbe Router-Entscheidung, aber das Backend erhält 30 % des Basis-Timeouts
und teure Techniken (Portfolio, Beweisextraktion) werden übersprungen.
Verpflichtungen, die nicht schnell aufgelöst werden, kommen als `unknown` zurück
und fallen auf eine Laufzeitprüfung zurück.

### `@verify(thorough)` / `@verify(reliable)` — Portfolio {#verify-thorough-verify-reliable-portfolio}

Jede Verpflichtung wird parallel an **mehrere Backends** plus eine
taktikbasierte Beweissuche übergeben. Das erste `unsat` gewinnt:

- Beide `unsat`: akzeptiert.
- Beide `sat` mit übereinstimmenden Gegenbeispielen: mit dem Gegenbeispiel
  abgelehnt.
- `unsat` von einem, `sat` von einem anderen: **Backend-Widerspruch** — das Ziel
  wird markiert und erfordert manuelle Prüfung (sehr selten).
- Timeouts: gemäß `[verify]`-Richtlinie behandelt.

Timeout-Multiplikator: 2× der Basis. Empfohlen für sicherheitskritischen Code.

### `@verify(certified)` — Portfolio plus orthogonale Kreuzvalidierung {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Führt `thorough` aus und prüft die resultierende Verpflichtung zusätzlich mit
einer orthogonalen Technik (`solve_cross_validate`). Ein Widerspruch ist ein
harter Build-Fehler. Geschlossene native Beweisterme werden über
`verum check-proof` (`.vproof` / `verum-native/1`) geprüft. Beachten Sie, dass
`verum export` `typed-ir` und `owl2-fs` unterstützt und externe
Beweisassistenten-Formate (Lean, Coq, Agda, Dedukti, Metamath) mit Exit-Code
`106` abweist, bevor eine Ausgabe geschrieben wird — siehe
[Beweisexport](./proof-export.md). Timeout-Multiplikator: 3×.

### `@verify(synthesize)` — Synthese {#verify-synthesize-synthesis}

Behandelt die Verpflichtung als *Syntheseproblem* — bei gegebener Spezifikation
soll der Verifizierer einen Term erzeugen, der sie erfüllt, statt einen
mitgelieferten zu prüfen. Der Router delegiert an ein Backend, dessen
Capability-Profil die Synthese-Oberfläche abdeckt. Die Verpflichtung muss eine
explizite `SyGuSProblem`-Syntheseziel-Spezifikation tragen; Syntheseanfragen
ohne Zielfunktionssignatur werden mit einem klaren Fehler abgewiesen, statt
stillschweigend über Erfüllbarkeit geroutet zu werden. Genutzt für
Invariantengenerierung, Lückenfüllung und Taktiksuche.
Timeout-Multiplikator: 5×.

## Klassifizierung {#classification}

Der Capability-Router klassifiziert jede Verpflichtung durch Durchlaufen ihres
AST:

1. Den AST der Verpflichtung durchlaufen.
2. Jeden Knoten mit seiner Theorie markieren:
   - Arithmetik (LIA / NIA)
   - Bitvektor
   - Array
   - String
   - Sequenz
   - Datentyp
   - Quantor
3. Die Theorievereinigung berechnen.
4. `(theory-set, preference) → backend profile` in der Capability-Tabelle
   nachschlagen.

Aggregierte Routing-Entscheidungen und Statistiken pro Theorie lassen sich mit
`verum smt-stats` (oder `verum smt-stats --json`) einsehen:

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## Fallback {#fallback}

Verum behandelt sekundäre Backends nicht als „zweite Wahl“, sondern als ein
**komplementäres Entscheidungsverfahren-Portfolio**. Verschiedene Backends
haben disjunkte Stärken: Wenn eines bei einer Verpflichtung `unknown`
zurückgibt, entscheidet ein anderes sie häufig, und umgekehrt. Der Fallback
ist automatisch und transparent — Benutzer wählen Backends niemals manuell aus.

### Zwei Routing-Ebenen {#two-levels-of-routing}

**Ebene 1 — Top-Level-Capability-Router.** Inspiziert die Theoriemischung der
Verpflichtung und wählt vorab das *bevorzugte* Backend-Profil. Das verwendet
`@verify(formal)`: ein Backend pro Verpflichtung, bestimmt durch
Theorieklassifizierung (siehe Tabelle oben).

**Ebene 2 — Entlastungs-Fallback im Beweispfad.** Greift innerhalb der
Theorembeweis-Pipeline (`proof by auto`, `proof by smt`, SMT-Dispatch auf
Taktikebene). Die Pipeline übergibt das Ziel zuerst dem primären Backend. Bei
`Unknown` übermittelt der Fallback *dieselbe Verpflichtung* erneut an ein
komplementäres Backend mit einem anderen Entscheidungsverfahren. Ergebnisse:

- `Unsat` von irgendeinem Backend → Ziel ist gültig; der Beweisdatensatz
  vermerkt, welches Backend-Profil es entschieden hat.
- `Sat` → Gegenbeispiel, ablehnen.
- Alle `Unknown` → `SmtTimeout`, fällt zur nächsten Taktik durch oder wird als
  unbewiesen gemeldet.

Telemetrie und Umschlag-Metadaten behalten das entscheidende Backend-Tag bei,
sodass Auditoren wissen, welches Entscheidungsverfahren eine Verpflichtung
entlastet hat.

### Fallback-Auslöser {#fallback-triggers}

```
primary Unknown    →  komplementäres Backend (gleiche Verpflichtung, neuer Kontext)
complementary Tmo  →  primäres (symmetrisch — in der Praxis seltener)
```

Konfigurierbar über `verum.toml` (`[verify.modules."..."]` wird im Manifest-Schema als vorausschauender Modul-Überschreibungsschlüssel geparst):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Caching {#caching}

Jede Verpflichtung hat einen SMT-LIB-Fingerabdruck. Beweisergebnisse (unter
Ignorierung der Herkunft) werden buildübergreifend zwischengespeichert. Der Cache:

- gilt pro Projekt (`.verum/verify-cache`, konfigurierbar über `[verify].cache_dir`);
- überlebt Backend-Upgrades, wenn das SMT-LIB der Verpflichtung identisch ist;
- wird invalidiert, wenn sich Backend-Versionen auf eine Weise ändern, die die
  Semantik verändern könnte (gepatchte Theorien, neue Entscheidungsverfahren).

Routing-Statistiken einsehen oder zwischengespeicherte Urteile löschen:

```bash
$ verum smt-stats              # aggregierte Routing-Statistiken ausgeben
$ verum smt-stats --reset      # Telemetrie in .verum/state/smt-stats.json löschen
$ rm -rf .verum/verify-cache   # zwischengespeicherte SMT-Urteile löschen, um Neuverifikation zu erzwingen
```

## Telemetrie {#telemetry}

Aktivieren Sie persistente Routing-Statistiken mit `verum build --smt-stats`
oder `[verify].enable_telemetry = true` / `[verify].persist_stats = true` in
`verum.toml`. Aggregierte Zähler und Laufzeiten werden nach
`.verum/state/smt-stats.json` (oder `$VERUM_STATE_DIR/smt-stats.json`)
geschrieben und über `verum smt-stats [--json] [--reset]` eingesehen.

## Solver-freundliche Verpflichtungen schreiben {#writing-solver-friendly-obligations}

- **Unbeschränkte Quantoren vermeiden**, wo möglich.
  `forall i: Int. P(i)` ist das letzte Mittel;
  `forall i in 0..n. P(i)` genügt meist.
- **Nichtlinearität lokal halten**. `a * b * c` ist in Ordnung;
  `(a * b * c) / (d * e * f)` lädt zu Langsamkeit ein.
- **Benannte Prädikate bevorzugen** (über Reflexion) statt geinlineter
  Formeln — der Verifizierer kann Beweisfragmente wiederverwenden.

## Einschränkungen {#limitations}

- Backend-Upgrades werden gegen die vollständige VCS-Konformitätssuite getestet,
  aber das Backend-Verhalten ist über Versionen hinweg nicht bit-reproduzierbar.
- Der Router ist auf eine Benchmark-Sammlung abgestimmt; ungewöhnliche Workloads
  können suboptimales Routing erfahren. Eskalieren Sie die Strategie
  (`@verify(thorough)`), statt ein Backend zu erzwingen — der Router wählt mit
  genügend Zeit stets korrekt.

## Der Router, der Kernel und die TCB {#the-router-the-kernel-and-the-tcb}

Der Capability-Router wählt aus, an *welches* Backend delegiert wird; er lässt
ein Solver-Ergebnis nicht in den minimalen Beweiskernel zu. Ein
`SmtCertificate`-Umschlag trägt opake Solver-Trace-Bytes, ein Backend-Tag, ein
Regel-Tag und einen Verpflichtungs-Hash. Innerhalb von `verum_kernel` validiert
`replay_smt_cert` diese Umschlagfelder (Schemaversion, bekanntes Backend,
nicht-leerer Trace, Regel-Tag und Verpflichtungs-Hash) und gibt dann
bedingungslos `Err(KernelError.UnsupportedSmtCertificate)` zurück —
SMT-Solver-Traces werden vom Beweiskernel **nicht** unabhängig rekonstruiert
oder als vertrauenswürdig eingestuft.

Folglich behalten durch SMT entlastete Verpflichtungen Vertrauen in das
angesteuerte Solver-Backend und die Übersetzungsschicht `verum_smt::translate`
(Kreuzvalidierung unter `@verify(reliable)` / `@verify(certified)` mindert
Einzelsolver-Defekte durch unabhängige Übereinstimmung, statt Solver-Schritte
im Kernel erneut abzuspielen). Unabhängige Kernel-Zulassung gilt für
geschlossene native Beweisterme (`.vproof` / `verum-native/1`), die von
`verum check-proof` und `verum_proof` geprüft werden. Siehe
**[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**
für die vollständige Bilanz der Vertrauensgrenzen.

## Die Entscheidungsoberfläche `SolverChoice` {#the-solverchoice-decision-surface}

Intern klassifiziert `verum_smt::capability_router::SolverChoice` jedes
Dispatch-Ergebnis in vier Routing-Kategorien:

| Kategorie | Wann der Router sie wählt |
|---|---|
| Einzelnes primäres Backend (`confidence`, `reason`) | Die Verpflichtung passt zu einem Profil, das das primäre Backend effizient behandelt (LIA, Bitvektoren, Arrays, MaxSMT, Interpolation). |
| Einzelnes komplementäres Backend (`confidence`, `reason`) | Strings, Sequenzen, endliche Modellsuche, Synthese, abduktives Schließen oder Nichtlinearität mit Quantoren, bei denen das komplementäre Backend bevorzugt wird. |
| `Portfolio { timeout_ms, tie_breaker }` | Beide Backends laufen parallel und die erste endgültige Antwort gewinnt; `tie_breaker` (`TieBreaker`) ordnet gleichzeitige Rückgaben. |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` und `@verify(certified)` — beide Backends müssen unabhängig entsprechend `CrossValidationStrictness` (`ResultOnly`, `WithModel` oder `WithProof`) übereinstimmen. |

Die Felder `confidence` (`[0.0, 1.0]`) und `reason` werden auf der internen
Struktur `SolverChoice` für Routing-Diagnosen und Protokollierung erfasst. Auf
der CLI werden aggregierte Routing-Zahlen (Einzel-Engine, paralleles Portfolio,
kreuzvalidiert) und Pro-Theorie-Statistiken mit `verum smt-stats` sowie
`verum smt-stats --json` eingesehen (und mit `verum smt-stats --reset`
zurückgesetzt).

## Spezialisierte Backends jenseits des allgemeinen Pools {#specialised-backends-beyond-the-general-purpose-pool}

Drei zusätzliche Backends sind registriert:

| Backend | Zweck |
|---------|-------|
| `dependent_backend` | Π/Σ-Verpflichtungen, die die allgemeine SMT-Schicht nicht direkt entlasten kann |
| `exhaustiveness_backend` | Vollständigkeitsbeweise für Pattern Matches |
| `refinement_backend` | Subsumptionsprüfungen für Verfeinerungstypen |

Der Router klassifiziert jede Verpflichtung in das *engste* Backend, das sie
entscheiden kann; die breiteren Allzweck-Backends dienen als Fallback, wenn die
spezialisierten ablehnen. Dadurch bleiben schnelle spezialisierte Pfade schnell
und der langsame allgemeine Pfad nur dann langsam, wenn es nötig ist.

## Domänenspezifische Dispatcher {#domain-specific-dispatchers}

Über die Allzweck-Backends hinaus liefert Verum fokussierte *Dispatcher* aus —
einen pro Verum-Sprachkonzept, das über ein Entscheidungsverfahren auf
Verifikationsebene verfügt. Jeder Dispatcher nutzt die bestehende
Capability-Router-Infrastruktur wieder (keine neue FFI-Oberfläche) und liefert
ein strukturiertes Ergebnis, das der Verifizierer auf eine Diagnosestufe abbildet.

| Dispatcher | Zweck |
|---|---|
| `count_o_dispatch` | OWL 2 `count_o_unbounded` → Endliche Modellsuche, wenn der umgebende Verfeinerungstyp eine Kardinalitätsschranke trägt. Siehe [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | AST-durchlaufender Vorpass, aufgerufen aus `RefinementVerifier::verify_refinement`. Erkennt die kanonische konjunktive `count_o_unbounded`-Form, baut eine `CountOQuery` und routet über den obigen Dispatcher — wodurch das erweiterte Framework tragend statt alleinstehend wird. |

Das Beispiel `count_o_dispatch` veranschaulicht das Muster:

1. Die Verum-seitige Verfeinerungsprüfung trifft auf
   `count_o_unbounded(None, P)` in einem Kontext wie
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. Der Dispatcher konstruiert eine `CountOQuery` (Prädikatkörper in SMT-LIB,
   Name der Individuensorte, Kardinalitätsschranke).
3. Ein Capability-Router-Flag zeigt „endliche Modellsuche erforderlich“ an und
   routet die Anfrage an ein Backend, dessen Profil FMF abdeckt.
4. Der Dispatcher gibt eine `FmfQuery` über einer uninterpretierten Sorte mit
   Kardinalität ≤ K aus, ruft das FMF-Backend auf und extrahiert die Anzahl aus
   dem gefundenen Modell.
5. Das 4-Varianten-`CountOResult` (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) wird entsprechend der Diagnosestufe auf
   Eskalation zum Fehler / stillen Fallback / Fail-Soft abgebildet.

Im Stub-Modus (wenn das FMF-Backend nicht gelinkt ist) gibt der Dispatcher
`Unsupported` zurück und der V1-`Maybe.None`-Fallback des Aufrufers läuft —
so bleibt der Build-Pfad offen, ohne hart von einem bestimmten externen Solver
abzuhängen.

## Siehe auch {#see-also}

- **[Graduelle Verifikation](/de/docs/verification/gradual-verification)**
  — die 13-Strategien-Oberfläche und die zweischichtige Dispatch-Architektur.
- **[Verfeinerungsreflexion](/de/docs/verification/refinement-reflection)**
  — wie reflektierte Prädikate das Vokabular des Verifizierers erweitern,
  ohne die TCB zu vergrößern.
- **[Framework-Axiome](/de/docs/verification/framework-axioms)** —
  explizite Postulate (Lurie HTT, Connes, Petz, …) für Ergebnisse, die kein
  SMT-Backend entlasten kann.
- **[Architektur → SMT-Integration](/de/docs/architecture/smt-integration)**
  — die interne Behandlung von Verpflichtungen im Compiler.
- **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**
  — Vertrauensgrenzen zwischen der Prüfung nativer Beweisterme und der
  Validierung von SMT-Umschlägen (`Err(KernelError.UnsupportedSmtCertificate)`).
