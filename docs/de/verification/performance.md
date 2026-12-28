---
sidebar_position: 12
title: Leistungsoptimierung
description: "Verum-Dokumentation: Leistungsoptimierung."
locale: "de"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/de/docs/verification/performance"
---

# Verifikationsleistung {#verification-performance}

> Verifikationszeit ist eine grundlegend andere Ressource als
> Kompilierzeit oder Laufzeit. Diese Seite ist der Leitfaden zur
> Fehlerbehebung bei „mein Beweis ist langsam“ — sie behandelt
> Kosten der Theorietaxonomie, Kosten der Reflexionsentfaltung,
> Trigger zur Quantoreninstanziierung, Cache-Richtlinien und
> konkrete Abhilfemuster.

Wenn Ihr `verum verify`-Lauf in Sekunden abschließt, ist diese Seite
noch nicht für Sie bestimmt. Dauert er Minuten, Stunden oder läuft er
nicht zu Ende — beginnen Sie hier.

:::note{title="CLI-Flags auf dieser Seite"}
Jedes auf dieser Seite referenzierte Flag — `--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` — ist
Teil der ausgelieferten CLI-Oberfläche.
:::

---

## Schnellstart {#quick-start}

Lagern Sie verifikationskritische Prüfungen in kleine lineare Hilfsfunktionen aus, damit der Solver Invarianten schnell und ohne nichtlineare Explosion beweist:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. Wohin die Verifikationszeit fließt {#1-where-verification-time-goes}

Jede Verpflichtung durchläuft fünf Phasen:

1. **Emission** — Konstruktion der Verpflichtung auf IR-Ebene in
   `verum_types`. Günstig. O(Größe des Funktionskörpers).
2. **Übersetzung** — IR → SMT-LIB über `verum_smt::translate`.
   Linear in der Größe der Aussage, plus ein definierendes Axiom pro
   reflektierter Funktion, die die Aussage erreicht.
3. **Routing** — Fähigkeitsklassifikation. Günstig, O(1) auf dem
   Theoriemix der übersetzten Formel.
4. **Lösen (Solving)** — für die meisten Verpflichtungen der
   dominierende Kostenfaktor. Nichtlinear in der Formelgröße; im
   schlechtesten Fall exponentiell.
5. **Kreuzvalidierung und Kernel-Prüfungen** — unter `Certified` verursacht
   das Ausführen orthogonaler Verifikationstechniken zusätzliche
   Solver-Laufzeit; die Prüfung geschlossener nativer Beweisterme
   (`.vproof` / `verum-native/1`) in `verum_kernel` ist linear in der
   Termgröße (beachten Sie, dass `replay_smt_cert` Umschlagfelder validiert
   und `Err(KernelError.UnsupportedSmtCertificate)` zurückgibt, statt opake
   Solver-Traces wiederzugeben).

Verwenden Sie `verum verify FILE --profile-obligation`, um die bis zu zehn
langsamsten Verpflichtungen anzuzeigen, und `verum smt-stats` /
`verum smt-stats --json` für aggregierte Routing- und Pro-Theorie-Statistiken.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Kostenprofil der Theorietaxonomie {#2-theory-taxonomy-cost-profile}

Unter `--solver auto` wählt der Router für jede Theorieklasse das
günstigste Backend. Typische Verifikationsbudgets pro Verpflichtung über die
Theorieklassen hinweg:

| Theorie                    | Typische Zeit pro Verpflichtung | Backend               | Eskalationskosten                    |
|----------------------------|---------------------------------|-----------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                         | Primär-Adapter        | Selten; falls doch, reflektieren.    |
| LRA (lineare reelle Zahlen)| 5–30 ms                         | Primär-Adapter        | Nichtlinearer Anstieg.               |
| Bitvektor (< 64 Bit)       | 5–20 ms                         | Primär-Adapter        | Breitenexplosion ab 256+.            |
| Arrays + LIA               | 10–50 ms                        | Primär-Adapter        | Extensionalität ~ 200 ms.            |
| Strings (einfach)          | 20–200 ms                       | String-fähiger Adapter| Quantifizierte Strings können Sekunden erreichen. |
| Nichtlineare Arithmetik    | 50–5.000 ms                     | NLA-fähiger Adapter   | Stark vom Grad abhängig.             |
| FMF-Quantoren              | 100–10.000 ms                   | FMF-fähiger Adapter   | Domänen eingrenzen oder reine Hilfsfunktionen nutzen; verkürzt oft um 10×. |
| Gemischt + Quantoren       | 500+ ms                         | Portfolio             | Größte Gewinne durch Reflexionshinweise. |

Liegt Ihre Verpflichtung in den oberen beiden Zeilen, ist sie bereits
schnell. Liegt sie in den unteren beiden, greifen die Abhilfemuster
in §5.

---

## 3. Was Reflexion kostet {#3-what-reflection-costs}

Reflexion erfolgt automatisch: Eine reine, parametrisierte Funktion
mit einem einzelnen Ausdruck, deren Körper innerhalb des übersetzten
Fragments liegt, wird zu einem `declare-fun` plus einem
allquantifizierten definierenden Axiom. Es gibt keinen
Entfaltungsschalter, weil es keine rekursive Kodierung gibt — eine
sich selbst aufrufende Funktion wird schlicht nicht reflektiert.

Kosten pro reflektierter Funktion:

- **Eine Definition.** Eine quantifizierte Gleichung, die der Solver
  bei Bedarf instanziiert. Für sich genommen vernachlässigbar.
- **Ihre Deklarationen.** Opake Parametersorten und alle im Körper
  verwendeten Feld- oder Methodenprojektionen fügen
  `declare-sort`- / `declare-fun`-Zeilen hinzu, dedupliziert über
  das Modul hinweg.
- **Ihre Aufrufer.** Ein zusammengesetztes Prädikat ist ein Aufruf,
  keine Kopie: Die Kosten von `a() && b()` sind die zwei Definitionen
  plus eine weitere, nicht ihre geinlineten Körper.

Was tatsächlich teuer wird, ist die Zielseite — Quantoren in einem
Prädikatkörper und nichtlineare Arithmetik darunter.

**Abhilfemuster**:

1. Halten Sie Blätter klein und unquantifiziert. Eine Feldprojektion
   oder ein Vergleich ist kostenlos; ein `forall` im Körper nicht.
2. Wo ein Prädikat rekursiv sein muss, lassen Sie es unreflektiert
   und geben Sie seine Garantie als explizites `requires` / `ensures`
   an. Die Verpflichtung wird sichtbar, statt stillschweigend
   unbeschränkt zu bleiben.
3. Wenn ein Ziel nicht schließt, führen Sie vor jeder Optimierung
   `VERUM_TRACE_PROOFS=1` aus — ein unbewiesenes Ziel durch ein
   Prädikat, das nie reflektiert wurde, sieht genauso aus wie eine
   schwierige Verpflichtung, doch die Abhilfen sind entgegengesetzt.

Siehe [Verfeinerungsreflexion](./refinement-reflection.md) für das
Fragment, die Sorten und das ausgegebene SMT-LIB.

---

## 4. Kosten von Quantoren-Triggern {#4-quantifier-trigger-costs}

Allquantoren (`forall x. P(x)`) sind die größte Einzelursache für
durchgehende Solver. SMT-Solver behandeln sie über *Instanziierung*:
Jedes Mal, wenn der Solver einen Term findet, der zu einem Trigger-Muster
passt, instanziiert er den Quantor an diesem Term.

Verums Übersetzer (intern `PatternExtractor` in `verum_smt::translate`,
mit Ausgabe öffentlicher `TriggerDiagnostic`-Einträge) extrahiert
Trigger automatisch aus Quantorenrümpfen — in der Oberflächensyntax gibt es
kein manuelles Trigger-Attribut. Wenn ein Quantorenrumpf nur interpretierte
Operatoren oder verschachtelte unbeschränkte Binder enthält, kann die
automatische Trigger-Extraktion entweder kein gutes Muster finden oder durch
Überinstanziierung eine Explosion der Beweissuche auslösen.

**Diagnose**: Führen Sie `verum smt-stats` aus (oder prüfen Sie `per_theory`
in `verum smt-stats --json`), um Zielanzahlen und durchschnittliche
Lösungszeiten je Theorie zu kontrollieren.

**Abhilfemuster**:

```verum
// Nach Möglichkeit beschränkte Domänen gegenüber unbeschränkten Quantoren bevorzugen:
ensures forall i in 0..xs.len(). xs[i] >= 0

// Interpretierte arithmetische Ausdrücke in einen reinen reflektierten Helfer
// einwickeln, damit die automatische Musterextraktion einen uninterpretierten
// Funktionskopf zum Instanziieren hat:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Verschachtelte unbeschränkte Quantoren (`forall x: Int. forall y: Int. ...`)
// vermeiden; stattdessen in Lemmas oder explizite Induktion zerlegen.
```

### 4.1 Trigger-Diagnosen (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum wendet eine strukturelle Validierung auf jeden extrahierten
Quantoren-Trigger an (`verum_smt::translate::TriggerDiagnostic`). Trigger
werden gegen drei formbezogene Defekte geprüft — denselben Katalog, den die
SMT-LIB- / Simplify-Literatur als „Trigger wird stillschweigend nie feuern“
markiert:

| Code  | Defekt                                        | Abhilfe                                                  |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | Keine Referenzen auf gebundene Variablen      | Trigger nennt keine Quantorenvariable — er feuert nie. Strukturieren Sie den Quantorenrumpf so um, dass seine Teilterme auf die gebundenen Variablen verweisen. |
| W503  | Fehlende gebundene Variablen                  | Teilabdeckung — einige gebundene Variablen sind vom extrahierten Muster nicht abgedeckt. Führen Sie ein Hilfsprädikat ein, das alle gebundenen Variablen abdeckt, oder teilen Sie den Quantor auf. |
| W504  | Interpretierter Kopf                          | Äußerster Kopf des Triggers ist `+` / `<=` / `=` / boolescher Kombinator. SMT-Solver instanziieren nie auf interpretierten Köpfen — wickeln Sie den Operanden in eine reine reflektierte Hilfsfunktion ein oder grenzen Sie die Domäne ein. |

Die Validierung läuft bedingungslos auf jedem extrahierten Trigger —
ein Projekt, das Tausende von Triggern erzeugt, erkennt jeden
strukturellen Defekt sofort. Die W-kodierten Diagnosen tragen
`tag()` + `summary()` für den CLI- / LSP-Renderer.

Beispiel des `W504`-Antimusters:

```verum
// Interpretierter Kopf `+`: die automatische Musterextraktion über `x + y`
// löst W504 aus, weil `+` ein interpretierter Operator ist.
ensures forall x: Int, y: Int. x + y == y + x
```

Umschreiben:

```verum
// Eine reine reflektierte Hilfsfunktion verwenden, damit das extrahierte
// Muster einen uninterpretierten Funktionskopf (`sum(x, y)`) erhält.
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Konkrete Abhilferezepte {#5-concrete-remediation-recipes}

### 5.1 „Solver hat `unknown` zurückgegeben“ {#5-1-solver-returned-unknown}

Hier beginnen:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Falls weiterhin `unknown`, eines der folgenden:

1. Quantorendomänen eingrenzen (`forall i in 0..n`) oder interpretierte
   Köpfe in reine reflektierte Hilfsfunktionen einwickeln, damit die
   automatische Trigger-Extraktion saubere Muster erzeugt.
2. Einem rekursiven Prädikat eine nicht-rekursive Formulierung geben
   oder es unreflektiert lassen und seine Garantie als explizites
   `requires` / `ensures` angeben.
3. Die Verpflichtung über `have`-Schritte in einem strukturierten
   Beweisblock in Teilziele aufteilen.
4. Auf `--mode thorough` (oder `@verify(thorough)`) für ein
   Portfolio-Rennen mit längerem Timeout eskalieren, wenn der Beweis
   gültig ist, ein einzelner Solver aber heuristisch scheitert.

### 5.2 „Mein Beweis ist in der CI langsam“ {#5-2-my-proof-is-slow-in-ci}

Auf beiden Seiten `verum version --verbose` und `verum smt-info` prüfen.
Toolchain-Drift oder unterschiedliche Verifikationsbudgets sind die häufigsten
Ursachen für „lokal schnell, in der CI langsam“. Pinning der exakten
`verum`-Toolchain-Version in der CI sowie explizite `[verify.profiles.ci]`-Budgets
in `Verum.toml`:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 „Das Prädikat scheint nichts zu bedeuten“ {#5-3-the-predicate-seems-to-mean-nothing}

Ein Ziel über einem Prädikat, das nie reflektiert wurde, ist nicht
schwer — es ist unbeschränkt und scheitert auf dieselbe Weise wie
eine tatsächlich offene Verpflichtung. Führen Sie zuerst
`VERUM_TRACE_PROOFS=1` aus und prüfen Sie die Reflexionswarnungen:
Ein übersprungener Eintrag nennt das Blatt, das ihn zu Fall gebracht
hat. Den Solver für ein unbeschränktes Ziel zu optimieren, ist Zeit
auf der falschen Ebene.

### 5.4 „Portfolio-Uneinigkeit“ {#5-4-portfolio-disagreement}

Die Strategie `Certified` erfordert, dass beide Backends
übereinstimmen. Wenn sie sich uneinig sind:

```bash
verum verify --mode proof <target> --compare-modes
```

Dies protokolliert die Abweichung, ohne den Build fehlschlagen zu
lassen, sodass Sie prüfen können, ob ein Solver fehlerhaft oder die
Kodierung mehrdeutig ist. Häufige Ursachen: nichtlineare Arithmetik,
die von jedem Adapter anders behandelt wird, oder eine unreflektierte
benutzerdefinierte Funktion, deren Symbol jeder Solver auf seine
eigene Weise uninterpretiert lässt.

### 5.5 „Timeout pro Verpflichtung“ {#5-5-timeout-per-obligation}

Über `--timeout` erhöhen. Vergewissern Sie sich jedoch zunächst,
dass die Verpflichtung tatsächlich beweisbar ist:

```bash
verum verify --solver portfolio --timeout 600
```

Wenn 600 Sekunden über beide Backends hinweg sie nicht schließen
können, liegt die Verpflichtung wahrscheinlich jenseits von
entscheidbarem SMT — Sie benötigen Struktur (einen
`proof by induction(…)`-Block) oder ein Framework-Axiom.

### 5.6 „Ich habe eine Zeile geändert und jetzt schlagen 100 Verpflichtungen fehl“ {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Etwas an Ihrer Änderung hat ein gemeinsam genutztes Lemma oder eine
Invariante ungültig gemacht. Verwenden Sie:

```bash
verum verify --diff HEAD~1
```

um anzuzeigen, welche Verpflichtungen gegenüber dem vorherigen
Commit regrediert sind. Die Single-Responsibility-Regel besagt, dass
Sie genau eine Invariantenänderung vorgenommen haben; die Ausgabe
zeigt Ihnen, welche 99 Verpflichtungen von der geänderten abhingen.

### 5.7 „Der Beweis funktioniert lokal, schlägt aber nach einem Stdlib-Upgrade fehl“ {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

Automatisch von der Stdlib registrierte Verfeinerungsaxiome ändern
sich zwischen Releases. Fixieren Sie die Stdlib-Version und nutzen
Sie den Migrationsleitfaden für jedes Release.

---

## 6. Caching {#6-caching}

Verum cacht Verifikationsergebnisse auf mehreren Ebenen:

1. **Intra-Sitzung**: Jeder `verum verify`-Lauf merkt sich Lösungen
   für Verpflichtungen, deren SMT-LIB-Hash zu einer früheren Anfrage
   passt.
2. **Sitzungsübergreifend**: Übergeben Sie `--cache` an `verum verify` (oder
   `--closure-cache` / `--closure-cache-root PATH` für ein
   pro-Theorem-Closure-Hash-Caching im Projektmodus) und konfigurieren Sie
   Cache-Speicher und Verdrängung in `verum.toml` über `[verify]`
   (`cache_dir`, `cache_max_size`, `cache_ttl`, `distributed_cache`) sowie
   `[verify.solver.cache]` (`max_size`, `max_size_bytes`, `ttl`,
   `statistics_driven`). Alle Cache-Stellschrauben finden Sie unter
   [Solver-Feinabstimmung](./solver-tuning.md).

Wenn die Cache-Wiederverwendung geringer ausfällt als erwartet:

- Prüfen Sie, ob `obligation_hash`-Werte stabil sind — sie hängen
  von der SMT-LIB-Kanonisierung ab. Instabile Bezeichner (z. B.
  frische `Skolem_<n>`-Konstanten im Benutzercode) verhindern das
  Caching.
- Vergewissern Sie sich, dass `--cache` oder `--closure-cache` für den
  Aufruf aktiviert ist und `[verify.solver.static] enable_caching` nicht auf
  `false` steht.

### 6.1 Cache-Invalidierung {#6-1-cache-invalidation}

Cache-Einträge werden invalidiert, wenn:

- sich die SMT-Backend-Version ändert.
- der Verpflichtungshash der Formel nicht übereinstimmt.
- die Kernel-Version erhöht wird (Schema-Änderung).
- manuell durch Entfernen von `.verum/verify-cache` oder Ausführen von
  `verum clean --all` (beachten Sie, dass `verum smt-stats --reset` nur
  die Routing-Telemetrie in `smt-stats.json` löscht, nicht die
  zwischengespeicherten SMT-Urteile).

---

## 7. Profiling einer einzelnen Verpflichtung {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Wenn einzelne Prüfungen schnell sind, der Befehl aber lange dauert, vergleichen Sie `timings.analysis_secs` (Laden und Typprüfung), `timings.preparation_secs` (Beweisvorbereitung) und `timings.verification_secs` (Verifikation). Die Summe ergibt `total_time_secs`.

Die Verifikationszeit enthält bereits die direkten Solver-Aufrufe für Verträge (`contract_solver_secs`) und Funktionsrümpfe (`body_solver_secs`). Beide Felder stehen unter `timings`. Addieren Sie diese Zeiten nicht erneut zur Gesamtdauer.

Das Terminal zeigt bis zu zehn Zeilen. `timings.obligations` enthält alle erfassten Versuche einschließlich der fehlgeschlagenen. `name` bezeichnet die Prüfung, etwa `sort.ensures[0]` oder `sort.body obligations`, und `secs` ihre Dauer in Sekunden. Fehlen Einzelmessungen, zeigt das Terminal die Gesamtzeiten je Funktion an.

### 7.2 SMT-Debugging-Seitenkanäle {#7-2-smt-debugging-side-channels}

Drei Umgebungsvariablen-Schalter steuern die Diagnoseausgabe (exportiert
durch die CLI-Flags oder durch den Benutzer):

| Umgebungsvariable       | CLI-Flag                | Wirkung                                                  |
|-------------------------|-------------------------|----------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`    | `--dump-smt DIR`        | Jede Solver-Anfrage wird als `DIR/<prefix>-<NNNNN>.smt2` geschrieben. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`     | `[→]`-Sende- und `[←]`-Empfangszeilen werden nach stderr gestreamt. |
| `VERUM_LSP_MODE`        | `--lsp-mode`            | Verifikationsdiagnosen werden als zeilengetrenntes JSON auf stdout ausgegeben. |

Alle drei folgen dem Prinzip **Pay-for-only-what-you-use**:
Verifikations-Engines schließen die Diagnoseaufrufe an der Prüfung der
Umgebungsvariable kurz, sodass die CI-Vorgabe (keine Umgebungsvariablen gesetzt)
keinen messbaren Overhead verursacht. Alle internen Engines laufen über
dieselben `solver_diagnostics`-Helfer — ein einzelner IDE-Adapter kann die
Diagnoseausgabe einheitlich ohne Sonderbehandlung verarbeiten.

### 7.3 Roundtrip-fähige Dumps {#7-3-round-trippable-dumps}

Die Ausgabe von `--dump-smt` ist direkt erneut abspielbar:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … Anfragen als /tmp/queries/<prefix>-<NNNNN>.smt2 geschrieben
#   (Präfixe: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

Verwenden Sie diese Schleife, wenn eine bestimmte Verpflichtung
langsam ist und Sie mit Solver-Flags iterieren möchten, ohne jedes
Mal die gesamte Verum-Pipeline auszuführen.

---

## 8. Wann langsam die richtige Antwort ist {#8-when-slow-is-the-right-answer}

Manche Verpflichtungen sind von Natur aus teuer. Beispiele:

- **Schichtenübergreifende Beweise** (ein Theorem auf Physikebene, das
  ein Kategorientheorie-Axiom aus einer anderen Schicht aufruft) können
  in der Strategie `Certified` 10s–60s laufen. Das sind die Kosten der
  Kreuzvalidierung.
- **Invarianten großer Zustände** in nebenläufigen Datenstrukturen —
  die Theoriekombination ist nicht-trivial.
- **Verfeinerungsketten** ab Tiefe 5+ — das transitiv entfaltete
  Prädikat wird groß.

Das Überdruckventil ist die **Strategieherabstufung**: Führen Sie
diese Verpflichtung in der CI unter der Strategie `Formal` aus
(schneller Build) und unter `Certified` nur auf Release-Branches.
Konfigurieren Sie benannte Profile unter `[verify.profiles.<name>]` in
`verum.toml` (ausgewählt über `verum verify --verify-profile <name>`;
beachten Sie, dass modulbezogene `[verify.modules."..."]`-Tabellen als
zukunftsgerichtete Manifesteinträge geparst werden, aber noch nicht in das
Verifikations-Dispatch eingebunden sind):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Praxisbeispiel: Optimierung eines langsamen Beweises {#9-worked-example-optimising-a-slow-proof}

Angenommen, `verum verify src/sort.vr --profile-obligation` meldet:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Schritt 1** — Verpflichtung ausgeben:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Schritt 2** — die ausgegebene `.smt2`-Datei unter `target/dump/`
untersuchen. Achten Sie auf:

- Unbeschränkte Quantorentiefe.
- Reflektierte Definitionen — ein `(declare-fun …)` plus sein
  `(assert (forall …))` pro Prädikat, das das Ziel erreicht.
- Fehlende strukturelle Zerlegung oder interpretierte Quantorenköpfe
  (`W504`).

**Schritt 3** — den äußeren unbeschränkten Quantor durch explizite
parametrisierte Induktion über `xs` ersetzen:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Schritt 4** — die einzelne Funktion erneut verifizieren:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Prüfen Sie die aktualisierte Zeitmessungszeile, um sicherzustellen, dass die
Verpflichtung nun innerhalb des Budgets abgeschlossen wird.

---

## 10. Siehe auch {#10-see-also}

- [SMT-Routing](./smt-routing.md) — welches Backend gewählt wird und
  warum.
- [Verfeinerungsreflexion](./refinement-reflection.md) — welche
  Funktionen reflektieren, wohinein und wo das Fragment endet.
- [CLI-Workflow](./cli-workflow.md) §6–7 — Befehle `smt-stats` /
  `smt-info`.
- [Gegenbeispiele](./counterexamples.md) — wenn ein Beweis
  *fehlschlägt* statt langsam zu sein.
