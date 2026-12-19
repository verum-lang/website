---
sidebar_position: 3
title: SMT-Routing
description: "Verum-Dokumentation: SMT-Routing."
locale: "de"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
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

Führt `thorough` aus und prüft den resultierenden Beweis zusätzlich mit einer
orthogonalen Technik erneut. Ein Widerspruch ist ein harter Build-Fehler. Der
resultierende Beweisterm wird als exportierbares Zertifikat in das VBC-Archiv
eingebettet (Coq / Lean / Dedukti / Metamath).
Timeout-Multiplikator: 3×.

### `@verify(synthesize)` — Synthese {#verify-synthesize-synthesis}

Behandelt die Verpflichtung als *Syntheseproblem* — bei gegebener Spezifikation
soll der Verifizierer einen Term erzeugen, der sie erfüllt, statt einen
mitgelieferten zu prüfen. Der Router delegiert an ein Backend, dessen
Capability-Profil die Synthese-Oberfläche abdeckt. Die Verpflichtung muss
mindestens eine `synth-fun`-Deklaration tragen (über `@synth_fun` oder
explizite `SyGuSProblem`-Konstruktion); Syntheseanfragen ohne Zielfunktionssignatur
werden mit einem klaren Fehler abgewiesen, statt stillschweigend über
Erfüllbarkeit geroutet zu werden. Genutzt für Invariantengenerierung,
Lückenfüllung und das Schreiben von Taktiken.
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

Statistiken zu den endgültigen Routing-Entscheidungen werden bei `--report smt`
ausgegeben:

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## Fallback {#fallback}

Verum behandelt sekundäre Backends nicht als „zweite Wahl“, sondern als ein
**komplementäres Entscheidungsverfahren-Portfolio**. Verschiedene Backends
haben disjunkte Stärken: Wenn eines bei einer Verpflichtung `unknown`
zurückgibt, hat ein anderes eine erhebliche Chance, sie zu entscheiden (gemessen
über die Verifikationssuite der Standardbibliothek), und umgekehrt. Der Fallback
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

- `Unsat` von irgendeinem Backend → Ziel ist gültig; der Beweisterm zeichnet
  auf, welches Backend es entschieden hat.
- `Sat` → Gegenbeispiel, ablehnen.
- Alle `Unknown` → `SmtTimeout`, fällt zur nächsten Taktik durch oder wird als
  unbewiesen gemeldet.

Zertifikatskonsumenten (`verum audit --framework-axioms`, LCF-Replay,
Coq-/Lean-Export) sehen das Backend-Tag an jedem `SmtProof`-Term und wissen so,
auf die Korrektheit welches Entscheidungsverfahrens sie sich stützen.

### Fallback-Auslöser {#fallback-triggers}

```
primary Unknown    →  komplementäres Backend (gleiche Verpflichtung, neuer Kontext)
complementary Tmo  →  primäres (symmetrisch — in der Praxis seltener)
```

Konfigurierbar über `verum.toml`:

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

- gilt pro Projekt (`target/smt-cache/`);
- überlebt Backend-Upgrades, wenn das SMT-LIB der Verpflichtung identisch ist;
- wird invalidiert, wenn sich Backend-Versionen auf eine Weise ändern, die die
  Semantik verändern könnte (gepatchte Theorien, neue Entscheidungsverfahren).

Inspizieren:

```bash
$ verum smt-stats
$ verum smt-stats --reset      # vollständige Neuverifikation erzwingen
```

## Telemetrie {#telemetry}

Wenn `VERUM_SMT_TELEMETRY=1` gesetzt ist, protokolliert der Compiler jede
Routing-Entscheidung in `.verum/telemetry/routing.jsonl`:

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

Vom Verum-Team zur Feinabstimmung des Routers verwendet; bei Einreichung als
Feedback anonymisiert.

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

Der Capability-Router wählt aus, an *welches* Backend delegiert wird; er
entscheidet nicht, *ob* dem Ergebnis zu vertrauen ist. Jeder SMT-Erfolg erzeugt
ein `SmtCertificate` — einen backend-neutralen Beweis-Trace, der von der
Beweisextraktionsschicht normalisiert wird. Das `replay_smt_cert` des Kernels
rekonstruiert aus dem Zertifikat einen `CoreTerm`-Zeugen, und diese
Rekonstruktion läuft innerhalb des vertrauenswürdigen Kernels.

Deshalb liegt jedes Backend, an das der Router delegiert, **außerhalb** von
Verums Trusted Computing Base. Ein Fehler in einem angesteuerten Backend, der
ein falsches `unsat` erzeugt hat, scheitert am Replay des Kernels; er kann kein
falsches Theorem akzeptieren. Siehe
**[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**
für die vollständige strukturelle Garantie.

## Die Entscheidungsoberfläche `SolverChoice` {#the-solverchoice-decision-surface}

Das Urteil des Routers ist ein typisierter `SolverChoice`-Wert. Varianten decken
jedes Dispatch-Ergebnis ab:

| Variante | Wann der Router sie wählt |
|----------|---------------------------|
| `Primary { confidence, reason }` | Die Verpflichtung passt zu einem Profil, das ein einzelnes primäres Backend effizient behandelt (z. B. LIA, Bitvektoren, Arrays, MaxSMT, Interpolation) |
| `Complementary { confidence, reason }` | Strings, FMF, Synthese, abduktives Schließen, Nichtlinearität mit Quantoren — Profile, bei denen ein komplementäres Backend bevorzugt wird |
| `Portfolio { timeout_ms, tie_breaker }` | Beide Backends werden parallel gestartet, das erste `unsat` gewinnt; `tie_breaker` ordnet gleichzeitige Rückgaben |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` und `@verify(certified)` — beide Backends müssen unabhängig übereinstimmen, `strictness` steuert die Strenge |

Das Feld `confidence` ist ein Skalar in `[0.0, 1.0]`, der in
`verum smt-stats --explain` angezeigt wird, sodass Benutzer nachvollziehen können,
warum der Router diese Entscheidung getroffen hat. `reason` ist eine frei
formulierte, menschenlesbare Erklärung, die in die Audit-Chronik einfließt.

`TieBreaker` und `CrossValidationStrictness` werden in der `--explain`-Ausgabe
aufgezählt; das Audit-Gate `verum smt-stats --routing-protocol` zählt die
Dispatch-Anzahlen pro `SolverChoice`-Variante auf.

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
  — wie `SmtCertificate`-Replay jedes SMT-Backend außerhalb der TCB hält.
