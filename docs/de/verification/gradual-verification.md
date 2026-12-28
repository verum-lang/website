---
sidebar_position: 1
title: Graduelle Verifikation
description: "Verum-Dokumentation: Graduelle Verifikation."
locale: "de"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/de/docs/verification/gradual-verification"
---

# Graduelle Verifikation {#gradual-verification}

> Ein einziges Programm umspannt das gesamte Verifikationsspektrum — Laufzeitprüfungen
> für Prototypen, statische Analyse für regulären Code, formale Beweise
> für kritische Invarianten sowie zertifizierte, kreuzvalidierte Beweise für den
> Kernel.

Verifikation in Verum ist **semantisch, nicht Backend-spezifisch**. Sie wählen,
wie viel bewiesen werden soll (die *Intention*); der Compiler wählt die
Technik (die *Implementierung*). Dadurch kann sich der hauseigene Solver
verbessern, ohne dass Benutzercode geändert werden muss, und ein einziges Projekt kann
Strategien dateiweise mischen.

## Schnellstart {#quick-start}

Kombinieren Sie `@verify(static)` für gewöhnliche Hilfsfunktionen mit
`@verify(formal)`, wenn eine Funktion eine Nachbedingung (`ensures result >= 0`)
per SMT beweisen muss:

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## Eine Startstrategie wählen {#choosing-a-starting-strategy}

Die meisten Projekte erklimmen im Zuge der Reifung des Codes vier Stufen der Leiter:

| Stufe | Attribut | Was Sie erhalten | Typischer Einsatz |
|---|---|---|---|
| 1. Prototyp | `@verify(runtime)` | Dynamische Zusicherungsprüfungen, null SMT-Kompilierungs-Overhead | Explorative Skripte und Spike-Branches |
| 2. Alltäglicher Code | `@verify(static)` | Typprüfung, CBGR-Analyse und schnelle strukturelle Prüfungen | Standard für Anwendungslogik |
| 3. Kerninvarianten | `@verify(formal)` | Fähigkeitsgerouteter SMT-Beweis von `requires`/`ensures` und Verfeinerungen | Domäneninvarianten, Parser, Zustandsmaschinen |
| 4. Kritische Zusicherung | `@verify(thorough)` / `reliable` / `certified` | Portfolio-Solver-Wettlauf, Kreuzvalidierung zwischen Solvern und kernelgeprüfte Zertifikate | Krypto-Primitive, Allokatoren, Sicherheits-Kernel |

## Zweischichtige Architektur {#two-layer-architecture}

Die Verifikationsintention in Verum durchläuft **zwei getrennte Schichten**.
Beide zu verstehen macht den Unterschied zwischen Annotationen, die zufällig
kompilieren, und Annotationen, die die Verpflichtung genau dorthin leiten, wo sie
hingehört.

### Schicht 1 — Kompilierzeit-Gradient (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

Dies ist der grobe Dreifach-Schalter `Runtime | Static | Proof`, der
*Pipeline*-Entscheidungen steuert: ob die SMT-Schicht aufgerufen wird,
ob Laufzeit-Zusicherungsprüfungen emittiert werden und ob ein Beweiszertifikat
erzeugt wird. Definiert in `verum_verification::level`.

### Schicht 2 — Operationale Strategie (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

Dies ist das dreizehnstufige Enum pro Verpflichtung
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`,
das *Solver- und Verifikationsentscheidungen* steuert: welches Backend, wie
aggressiv das Timeout gewählt wird, ob ein Portfolio gegeneinander antritt,
ob Kreuzvalidierung erforderlich ist, ob operationale Kohärenz durchgesetzt
wird oder ob das Ziel als Synthese behandelt wird. Definiert in
`verum_smt::verify_strategy`; strategiebezogene Switcher-Hilfsfunktionen liegen in
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`.

Jedes geschriebene `@verify(strategy)`-Attribut wird auf *beide* Schichten
projiziert — der grobe Gradient steuert die Pipeline, die feine
Strategie steuert den Solver.

## Die dreizehn Strategien {#the-thirteen-strategies}

Die Grammatikproduktion `verify_strategy` (siehe die
[Grammatikreferenz – Funktionen](../reference/grammar-ebnf.md#2-5-functions))
lässt dreizehn kanonische Schlüsselwörter zu, die die neun Kernstrategien, drei
*Kohärenz*-Strategien und eine *komplexitätstypisierte* Strategie umfassen. Jedes
hat ein **eigenständiges** operationales Verhalten (ohne Alias-Zusammenlegung von
`proof` mit `formal` oder `reliable` mit `thorough`):

| Strategie           | ν-Ordinalzahl  | Gradient | Was sie tut | Wann verwenden |
|---------------------|:--------------:|----------|-------------|----------------|
| `runtime`           | 0              | Runtime  | nur Laufzeit-Zusicherungsprüfung; kein SMT | Prototyping, Entwicklungs-Builds |
| `static`            | 1              | Static   | statische Verifikation auf Typebene; keine Solver-Aufrufe auf dem Fast-Path | der Standard-Fast-Path |
| `fast`              | 2              | Proof    | Capability-Router mit 0,3× Timeout; „Unknown“ blockiert nicht | iterative Entwicklung |
| `complexity_typed`  | 3              | Proof    | Verifikation mit beschränkter Arithmetik (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); Polynomialzeit; CI-Budget ≤ 30 s | Krypto-Protokolle, Echtzeit, Embedded |
| `formal`            | ω              | Proof    | vollständige SMT-Verifikation, Capability-Router wählt Backend | empfohlener Produktionsstandard |
| `proof`             | ω + 1          | Proof    | benutzerbereitgestellter Taktikblock; Kernel prüft erneut. Dominiert SMT und lässt Induktion zu. | Theoreme, grundlegende Lemmata |
| `thorough`          | ω · 2          | Proof    | Portfolio-Rennen mit 2× Timeout — erster Erfolg gewinnt; verpflichtendes `decreases` / `invariant` / `frame` | schwierige Verpflichtungen |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + zwei Solver-Adapter müssen beide UNSAT liefern; jede Abweichung → UNKNOWN | kritischer Code, Sicherheitsaudits |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + Kreuzvalidierung und Kernel-Formationsprüfungen (native Zertifikate nutzen `.vproof` / `verum-native/1`) | sicherheitskritischer Code, kreuzvalidierte Audits |
| `coherent_static`   | ω · 2 + 3      | Proof    | α-Zertifikat + symbolische ε-Behauptung; polynomiell in `\|P\|·\|φ\|`; CI ≤ 60 s | schwache Kohärenz; Produktions-Fallback |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | α-Zertifikat + Laufzeit-ε-Monitor; spurbeschränkt; CI ≤ 5 min | hybride Kohärenz; Laufzeitüberwachung |
| `coherent`          | ω · 2 + 5      | Proof    | bidirektionale α/ε-Prüfung über 108.T-Brücke; einfach-exponentiell; CI ≤ 30 min | sicherheitskritischer Code mit voller operationaler Kohärenz |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | behandelt das Ziel als Syntheseproblem; Capability-Router leitet an einen synthesefähigen Adapter (SyGuS-basiert) weiter | Programmsynthese, Lückenfüllung, Invariantengenerierung |

**Strikte Monotonie.** Die ν-Ordinalzahlen sind so festgelegt, dass die
Leiter strikt monoton ist:

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Kohärenz-Triplett.** Die Familie `coherent_*` realisiert Theorem
18.T1 (operationale Kohärenz): Für ein Programm `P` mit Eigenschaft `φ`
verifiziert die strikte `coherent`-Strategie SOWOHL das statische α-Zertifikat
ALS AUCH den Laufzeit-ε-Monitor für das Duale `T_108(φ)` und lehnt das
Urteil genau dann ab, wenn eine der beiden Seiten fehlschlägt oder beide
voneinander abweichen. Die polynomiellen bzw. spurbeschränkten Varianten bieten
praxistaugliche Fallbacks. Siehe [Operationale Kohärenz](./coherence.md) für
die Stdlib-Trägertypen und deren Semantik.

**Strategie `complexity_typed`.** Leitet das Ziel durch das Stratum
der beschränkten Arithmetik (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0
gemäß `core.math.frameworks.bounded_arithmetic`). Die Verifikation erfolgt in
*Polynomialzeit* entsprechend der Komplexitätsklasse des Systems, und das
weak-AFN-T-Resultat (Theorem 137.T) garantiert, dass kein L_Abs innerhalb
des schwachen Stratums realisiert werden kann — Verifikation in beschränkter
Arithmetik ist strikt schwächer als Verifikation in voller Arithmetik, bietet
jedoch ein beherrschbares Leistungsbudget.

Die Diakrisis-ν-Invariante lebt auf der Ebene abzählbarer Ordinalzahlen;
Verums Enum `verum_smt::verify_strategy::NuOrdinal` kodiert die
dreizehn Strata exakt, sodass eine CI-Prüfung eindeutige Ränge pro
Strategie zusichern kann. Siehe die
[MSFS-Koordinatenseite](msfs-coord.md#2-the-ordinal-type) für die
vollständige Cantor-Normalform-Kodierung, die für Koordinaten auf Theoremebene verwendet wird.

**Orthogonalität von `synthesize`.** `synthesize` ist *modal orthogonal*
zur linearen Leiter: Es liefert ein `(GoalShape, WitnessShape)`-Paar
statt eines Bool-Urteils, daher ist sein ν eine **obere Schranke** und
kein fester Wert. Eine erfolgreiche Synthese kollabiert auf das ν der
Zeugen-Strategie (gemäß MSFS Thm 4.4).

`proof` ist das, was `verum verify` wählt, wenn kein `--mode` übergeben wird;
`@verify` ohne Argument hat standardmäßig `formal` (vollständige SMT-Entladung).

### Wo der Dispatch stattfindet {#where-the-dispatch-lives}

Wenn der Compiler `@verify(thorough)` an einer Funktion sieht, läuft folgende Kette ab:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (aufgerufen durch `verum_verification::ladder_dispatch::dispatch_via_smt_solver`,
   wenn strukturierte `ast_assertions` übergeben werden; produktive
   Compiler-Verifikationsphasen instanziieren `SmtBackendSwitcher` noch nicht direkt)
   wechselt vorübergehend auf `BackendChoice::Portfolio`, führt jedes fähige
   Backend parallel aus, akzeptiert den ersten Erfolg und stellt das Backend
   des Aufrufers wieder her.

`certified` kombiniert die Portfolio-Ausführung zusätzlich mit
`verum_smt::portfolio_executor::solve_cross_validate`, das zwei orthogonale
Verifikationstechniken ausführt und bei Abweichung einen harten Fehler auslöst
— wodurch Solver- oder Kodierungsabweichungen abgefangen werden, statt in ein
akzeptiertes Theorem einzufließen.

### Projektweite Zuordnung {#project-level-mapping}

Für die zugehörige projektweite Konfiguration und modulweise Überschreibungen
siehe das `[verify]`- / `[verify.modules."..."]`-Schema weiter unten.

## Eine Strategie anfordern {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

Die entsprechenden CLI-Aufrufe (einschließlich der CLI-Treibermodi `compare`,
`cubical` und `dependent`):

```bash
verum verify --mode runtime      # nur Laufzeit-Zusicherungen
verum verify --mode proof        # vollständiges SMT (Standard)
verum verify --mode thorough     # Portfolio-Rennen + verpflichtende Terminierung/Invarianten
verum verify --mode certified    # kreuzvalidierte + vom Kernel erneut geprüfte Zertifikate
verum verify --mode compare      # Laufzeit + Beweis nebeneinander
verum verify --mode cubical      # auf kubische Taktiken fokussierter Beweis
verum verify --mode dependent    # auf abhängige Typen fokussierter Beweis
```

Auf Projektebene lassen sich Standardwerte im Abschnitt `[verify]` der `verum.toml` festlegen (Hinweis: modulweise Überschreibungen unter `[verify.modules."..."]` werden vom Manifest-Schema als vorausschauende Schlüssel geparst und sind noch nicht in den Verifikations-Dispatch eingebunden):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # .verum/state/smt-stats.json schreiben
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Es gelten strategiespezifische Timeout-Multiplikatoren: `fast 0.3×`,
`thorough 2×`, `certified 3×`, `synthesize 5×`.

## Was jede Strategie konkret tut {#what-each-strategy-actually-does}

### `runtime` {#runtime}

Verfeinerungen werden zu `assert`-Aufrufen. `ensures`-Klauseln werden zu
Prüfungen nach dem Return. Ein Fehlschlag löst eine Panic im aktuellen Task aus.
Nützlich für schnelle Iteration.

### `static` {#static}

- **Datenfluss**: verengt Typen anhand des Kontrollflusses. `if x > 0 { ... }`
  verstärkt `x` innerhalb des Zweigs.
- **CBGR (Capability-basierte Generationenreferenzen)**: Elision der Generationenprüfung,
  Escape-Analyse, Referenzstufen-Hochstufung (dokumentiert in
  **[CBGR-Interna](/de/docs/architecture/cbgr-internals#compile-time-analysis-suite)**).
- **Verfeinerungstypisierung**: Prädikate werden über Subtypisierungsregeln geprüft;
  keine Solver-Aufrufe auf dem Fast-Path.

### `formal` {#formal}

Wenn eine Verfeinerung oder ein Vertrag nicht syntaktisch entladen werden kann,
übersetzt der Compiler die Verpflichtung in SMT-LIB und leitet sie über den
**Capability-Router** weiter (siehe **[SMT-Routing](/de/docs/verification/smt-routing)**).
Der Router wählt einen Adapter anhand der Theoriemischung der Verpflichtung.

Ergebnisse werden anhand des SMT-LIB-Fingerabdrucks zwischengespeichert — ein Beweis
bleibt gültig, bis sich die Funktion oder ihre Abhängigkeiten ändern. Die Kompilierzeit
skaliert linear mit der Anzahl *neuer* Verpflichtungen.

### `proof` {#proof}

Verwendet einen expliziten, vom Benutzer bereitgestellten Taktikblock
`proof { … }` / `proof by …`, der vom Beweiskernel geprüft wird und Induktion
sowie strukturierte Schritte über die rein automatisierte SMT-Entladung hinaus
unterstützt.

### `fast` {#fast}

Wie `formal`, jedoch wird das Solver-Timeout auf 30 % des Basiswerts reduziert,
und nicht-triviale Strategien (Portfolio, Beweisextraktion) werden übersprungen.
Ziele, die mehr als einige hundert Millisekunden benötigen, werden als
„unknown“ zurückgegeben, statt den Build zu blockieren.

### `thorough` {#thorough}

Lässt die verfügbaren Strategien parallel gegeneinander antreten — direktes SMT, SMT mit
Quantor-Hinweisen, Beweissuche, Kongruenzabschluss — und akzeptiert den
ersten Erfolg, während verpflichtende `decreases`-, `invariant`- und
`frame`-Spezifikationen durchgesetzt werden. Das Timeout beträgt das 2-Fache des Basiswerts.

### `reliable` {#reliable}

Führt `thorough` aus und verlangt, dass unabhängige Solver-Adapter sich über
`unsat` einig sind. Jede Abweichung zwischen Backends wird zu `unknown`, statt
stillschweigend eine Seite zu akzeptieren.

### `certified` {#certified}

Führt `reliable` mit Kreuzvalidierung durch eine orthogonale
Verifikationstechnik (`solve_cross_validate`) sowie Kernel-Formationsprüfungen
aus. Eine Abweichung zwischen beiden Pipelines führt zu einem harten
Build-Fehler. Geschlossene native Beweisterme werden über `verum check-proof`
(`.vproof`) und den portablen `verum-native/1`-Checker geprüft. Beachten Sie,
dass `verum export` `typed-ir` und `owl2-fs` unterstützt und externe
Beweisassistenten-Formate (Lean, Coq, Agda, Dedukti, Metamath) mit Exit-Code
`106` ablehnt, bevor Ausgaben geschrieben werden — siehe
[Beweisexport](./proof-export.md).

### `synthesize` {#synthesize}

Behandelt das Ziel als *Syntheseproblem*: Erzeuge zu einer gegebenen Spezifikation
einen Term (Funktionskörper, Zeuge, Taktik), der sie erfüllt.
Nützlich zum Schließen von Beweisverpflichtungen oder zum Erstellen von Code-Gerüsten
gegen einen Vertrag.

## Beweisverpflichtungen {#proof-obligations}

Wenn der Compiler eine Verpflichtung nicht syntaktisch entladen kann, erzeugt er
eine Verpflichtung der folgenden Form:

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

Die Verpflichtung wird über den Capability-Router weitergeleitet und je nach
gewählter Strategie einem einzelnen Adapter, dem Portfolio-Executor oder dem
Taktik-Evaluator übergeben.

## Telemetrie und Statistiken {#telemetry-and-stats}

Telemetrie lässt sich über `[verify] enable_telemetry` deaktivieren (Opt-out).
Nach einem Build, der eine Verifikation berührt hat:

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # maschinenlesbar
$ verum smt-stats --reset       # nach der Ausgabe zurücksetzen
```

Statistiken bleiben in `.verum/state/smt-stats.json` erhalten, wenn
`[verify] persist_stats = true` gesetzt ist (der Standardwert).

## Framework-Axiome — Vertrauensgrenzen sichtbar machen {#framework-axioms-making-trusted-boundaries-visible}

Nicht jedes Theorem kann — oder sollte — aus ersten Prinzipien neu bewiesen
werden. Manche Resultate stammen aus der übrigen Mathematik: Luries
Higher Topos Theory, Schreibers Differential Cohesion, Connes’
Rekonstruktionstheorem, die Petz-Klassifikation monotoner Quantenmetriken,
die Arnold–Mather-Katastrophen-Normalformen, Baez–Dolan-Trikategorien-Kohärenz
usw. Verum ermöglicht es, diese Resultate als Axiome zu *postulieren* und die
Grenze dabei absolut explizit zu halten.

### Ein Framework-Axiom deklarieren {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` ist ein typisiertes Attribut. Der
Bezeichner ist ein kurzer maschinenlesbarer Framework-Name (konventionsgemäß
passend zu einer Datei unter `core/math/frameworks/<name>.vr`); die Quellenangabe
ist ein frei formulierter, für Menschen lesbarer Verweis auf das konkret
postulierte Resultat.

### Die Vertrauensgrenze auflisten {#enumerating-the-trusted-boundary}

Vor der Annahme eines Beweiskorpus möchte jeder externe Gutachter die
genaue Menge der vertrauenswürdigen Resultate sehen, auf denen er ruht. Verum
gibt diese Menge auf Abruf aus:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Fehlerhafte `@framework(...)`-Attribute (falsche Argumentform) führen zu einem
Exit-Code ungleich null, sodass die CI auf „keine versteckten Axiome“ prüft.

### Stratifizierte Theorem-Markierungen {#stratified-theorem-tags}

Für Korpora, die zwischen strengen (*rigorous*), framework-bedingten
(*framework-conditional*) und stratifizierten (*stratified*) Theoremen
unterscheiden (die Formalisierung des Unitary Holonomic Monism ist das
kanonische Beispiel), besteht die Konvention darin, den Grund jedes Axioms in
der `@framework`-Zeile zu vermerken und die Ausgabe von `verum audit --framework-axioms`
als kanonischen Audit-Pfad zu verwenden — die Vertrauensbasis jedes Theorems ist
so ein einfaches `grep` entfernt.

## Der vertrauenswürdige Kernel — `verum_kernel` {#the-trusted-kernel-verumkernel}

Die gesamte obige Beweismaschinerie (Elaboration in `verum_types`, Taktiken
in `verum_verification`, SMT-Dispatch in `verum_smt`, kubische NbE,
Framework-Axiom-Registry) erzeugt Beweisterme in einem **expliziten typisierten
Kalkül**. Eine separate Crate — `verum_kernel`, gehalten innerhalb eines
Audit-Budgets für einen einzelnen Gutachter bzw. eine einzelne Sitzung — ist der
**einzige vertrauenswürdige Checker**. Akzeptiert der Kernel einen Term, gilt
das Theorem als bewiesen; lehnt er einen ab, kann kein nachgelagerter Pass ihn
retten.

Der Kernel stellt drei Einstiegspunkte bereit:

| Einstiegspunkt      | Rolle |
|---------------------|-------|
| `infer`             | Liefert zu einem `CoreTerm` und einer Axiom-Registry den abgeleiteten Typ des Terms oder einen typisierten `KernelError`. |
| `verify_full`       | Bestätigt zu einem `CoreTerm` und einem *erwarteten* Typ, dass `infer` mit dem erwarteten Typ übereinstimmt. |
| `replay_smt_cert`   | Validiert einen `SmtCertificate`-Envelope (Schemaversion, bekanntes Backend, nichtleerer Trace, Regel-Tag, Verpflichtungs-Hash) und gibt anschließend `Err(KernelError.UnsupportedSmtCertificate)` zurück, weil opake Solver-Traces im Kernel nicht unabhängig rekonstruiert oder vertraut werden. (`replay_smt_cert_with_obligation` prüft vor dem Aufruf von `replay_smt_cert` zusätzlich den erwarteten Verpflichtungs-Hash.) |

Jeder erhält den Typkontext und die Axiom-Registry als schreibgeschützte Eingaben.

Aus dieser Grenze ergeben sich direkt zwei Eigenschaften:

1. **SMT-Zertifikate werden vom Kernel nicht vertraut.** Da `replay_smt_cert`
   opake Solver-Traces nach den Envelope-Prüfungen bedingungslos mit
   `Err(KernelError.UnsupportedSmtCertificate)` zurückweist, kann ein
   SMT-Ergebnis niemals stillschweigend in einen kernelgeprüften Beweisterm
   verwandelt werden. Verpflichtungen, die allein durch SMT entlastet werden
   (`fast`, `formal`, `thorough`, `reliable` sowie SMT-gestützte
   `certified`-Prüfungen), behalten das Vertrauen in den SMT-Solver und die
   Übersetzungspipeline bei; eine unabhängige Kernel-Zulassung erfordert einen
   geschlossenen nativen Beweisterm (`.vproof` / `verum-native/1`), der über
   `infer` und `verify_full` geprüft wird.

2. **Taktiken liegen außerhalb der TCB.** Jede Taktik, die einen `CoreTerm`
   konstruiert, reicht diesen Term zur Typprüfung an den Kernel weiter. Eine
   fehlerhafte Taktik kann den Bau verweigern oder einen schlecht typisierten
   Term erzeugen, aber sie kann `verum_kernel` niemals dazu bringen, eine
   schlecht typisierte Herleitung zu akzeptieren.

Für die Verifikation nativer Beweisterme besteht die explizite Trusted
Computing Base daher aus:

- dem Host-Compiler und seinen gelinkten Abhängigkeiten (unvermeidbar),
- der Schleife `verum_kernel::{check, infer, verify_full}` und ihren
  Unterroutinen (`substitute`, `structural_eq`, Universumsregeln) sowie
- den über `AxiomRegistry::register` registrierten Axiomen (jedes trägt seine
  `FrameworkId`-Zuordnung).

Bei Verpflichtungen, die durch SMT statt durch einen nativen `CoreTerm`
entlastet werden, gehören das SMT-Solver-Backend und der Übersetzungspass
`verum_smt::translate` zur Vertrauensgrenze dieser Verpflichtungen. Siehe
[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)
für die vollständige Abrechnung der Vertrauensgrenze.

## Schrittweise nach oben auf der Leiter {#moving-up-the-ladder}

Es gibt keinen Stichtag — Funktionen steigen unabhängig voneinander auf:

1. Mit `@verify(runtime)` schreiben.
2. Invarianten annotieren; der Compiler meldet, was er unter
   `@verify(static)` bewiesen hat.
3. `ensures` / Verfeinerungstypen für die gewünschten Invarianten ergänzen und
   `@verify(formal)` hinzufügen.
4. Für schwer zu beweisende Invarianten auf `@verify(thorough)` oder
   `@verify(reliable)` eskalieren.
5. Für die kritischen 0,01 % `@verify(certified)` für kreuzvalidierte
   Prüfung verwenden, geschlossene native Beweisterme mit `verum check-proof`
   erneut prüfen und Annahmen mit `verum audit` auditieren.

## Die `core.verify`-Stdlib-Oberfläche {#the-core-verify-stdlib-surface}

Bibliothekscode, der über seine eigene Verifikationshaltung räsonieren muss,
verwendet das benutzerseitige Spiegelbild der internen Richtlinientypen unter
`core.verify`:

| Modul                       | Oberfläche                                                                                |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [`VerificationLevel`-Strategien](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` Richtlinien-Dispatch |
| `core.verify.certificate`   | `CertificateSummary` (schreibgeschützte Ansicht der Envelope-Felder von `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | `CoherenceCert`-Protokoll, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert` sowie `verify_alpha_epsilon_correspondence` (siehe [Operationale Kohärenz](./coherence.md)) |

Metatheoretische Verifikationsmodule unter `core.verify`
(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`,
`codegen_soundness`, `separation_soundness`) werden über ihren qualifizierten
Pfad eingebunden, statt am Dachmodul `core.verify.*` re-exportiert zu werden.

Aufrufer, die dieselbe „beweisen oder zurückfallen“-Semantik wünschen, die der
Compiler durchsetzt, gehen über `evaluate_attempt(level, attempt) -> outcome`.
Die Ergebnistabelle:

| Stufe   | `Proven`    | `Failed(r)`                | `Unattempted`                |
|---------|-------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`  | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| Alle anderen Strategien, einschließlich `Fast` und kohärenter Modi | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

Die Quell-API und der Compiler verwenden diese Richtlinie für jede Strategie.
`allows_runtime_fallback` ist nur für `Runtime` und `Static` wahr; der
Ordinalrang allein bestimmt den Fallback nicht. `Failed(r)` bewahrt seinen
Grund, während `Unattempted` eine Diagnose über einen fehlenden Versuch erzeugt.
Der Aufruf von `evaluate_attempt` bildet ein übergebenes Resultat auf ein
Ergebnis ab; er startet nicht den Solver und stellt keinen Beweis her.

Die Konstruktion echter Zertifikate bleibt auf der Kernel-Seite;
`CertificateSummary` ist eine reine Inspektionsansicht, sodass Benutzercode
keine Trace-Bytes fälschen kann. Der Envelope trägt ein Feld `schema_version`
sowie eine frei formbare Schlüssel-Wert-Liste `metadata` für diagnostischen
Kontext; `validate_schema` lehnt jedes Zertifikat ab, dessen Version die aktuelle
`CERTIFICATE_SCHEMA_VERSION` des Kernels überschreitet.

## Siehe auch {#see-also}

- **[Verfeinerungsreflektion](/de/docs/verification/refinement-reflection)**
  — reflektierte Prädikate dem Solver zugänglich machen.
- **[SMT-Routing](/de/docs/verification/smt-routing)** — wie der
  Capability-Router zwischen den verfügbaren SMT-Backends wählt.
- **[Verträge](/de/docs/verification/contracts)** — `requires`,
  `ensures`, `invariant`.
- **[Beweise](/de/docs/verification/proofs)** — die Taktik-DSL.
- **[Kubisch & HoTT](/de/docs/verification/cubical-hott)** — höhere
  Gleichungsargumentation.
- **[Referenz → verum.toml](/de/docs/reference/verum-toml#verify-formal-verification)**
  — vollständiges `[verify]`-Schema.
- **[Architektur → Verifikationspipeline](/de/docs/architecture/verification-pipeline)**
  — die Solver-seitigen Interna.
- **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/verification-pipeline#trusted-kernel)**
  — die benannten und portablen Prüfpfade, ihre Vertrauensgrenzen und aktuelle
  Abdeckungsgrenzen.
