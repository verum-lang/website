---
sidebar_position: 12
title: Leistungsoptimierung
description: "Verum-Dokumentation: Leistungsoptimierung."
locale: "de"
canonicalId: "verification/performance"
canonicalSha256: "70191d1de16c6b49"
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

:::note
Jedes auf dieser Seite referenzierte Flag — `--profile`,
`--profile-obligation`, `--show-costs`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum
smt-stats` — ist Teil der ausgelieferten CLI-Oberfläche.
:::

---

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
5. **Kernel-Replay** — nur bei der Strategie `Certified`. Günstig;
   dominiert von der Zertifikatsdeserialisierung + Trust-Tag-Lookup.

Der Befehl `smt-stats --top 10` zeigt jene Verpflichtungen, bei denen
das Lösen dominiert hat. Beginnen Sie dort.

```bash
verum smt-stats --json
```

---

## 2. Kostenprofil der Theorietaxonomie {#2-theory-taxonomy-cost-profile}

Unter `--solver auto` wählt der Router für jede Theorieklasse das
günstigste Backend. Typische Kosten auf einem Desktop-System mit dem
Standard-Solver-Adapter-Paar:

| Theorie                    | Typische Zeit pro Verpflichtung | Backend               | Eskalationskosten                    |
|----------------------------|---------------------------------|-----------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                         | Primär-Adapter        | Selten; falls doch, reflektieren.    |
| LRA (lineare reelle Zahlen)| 5–30 ms                         | Primär-Adapter        | Nichtlinearer Anstieg.               |
| Bitvektor (< 64 Bit)       | 5–20 ms                         | Primär-Adapter        | Breitenexplosion ab 256+.            |
| Arrays + LIA               | 10–50 ms                        | Primär-Adapter        | Extensionalität ~ 200 ms.            |
| Strings (einfach)          | 20–200 ms                       | String-fähiger Adapter| Quantifizierte Strings können Sekunden erreichen. |
| Nichtlineare Arithmetik    | 50–5.000 ms                     | NLA-fähiger Adapter   | Stark vom Grad abhängig.             |
| FMF-Quantoren              | 100–10.000 ms                   | FMF-fähiger Adapter   | Trigger hinzufügen; verkürzt oft um 10×. |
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
Jedes Mal, wenn der Solver einen Term findet, der zum Trigger-Muster
passt, instanziiert er den Quantor an diesem Term.

Ohne manuelle Trigger wählt der Solver Trigger heuristisch — und oft
schlecht, was zu Überinstanziierung und einer Explosion der
Beweissuche führt.

**Diagnose**: `verum smt-stats --by-theory | grep quantifier`
legt die Zeit pro Quantor offen.

**Abhilfemuster**:

```verum
// Schlecht: kein Trigger-Hinweis; der Solver wählt einen beliebigen Term mit `f`.
ensures forall x: Int. f(x) >= 0

// Gut: expliziter Trigger weist den Solver an, nur zu instanziieren,
// wenn er einen Term der Form `f(?)` sieht.
@trigger(f(x))
ensures forall x: Int. f(x) >= 0

// Ebenfalls gut: Mehrfachmuster-Trigger bedeutet, x muss an BEIDEN
// Positionen vor der Instanziierung passen.
@trigger(f(x), g(x))
ensures forall x: Int. f(x) >= g(x)

// Am schlechtesten: Quantor über einem Quantor ohne Trigger.
// Der Solver bricht oft mit `unknown` ab.
ensures forall x: Int. forall y: Int. P(x, y)
```

Das `@trigger`-Attribut ist der wirkungsvollste Leistungsregler in
der Verum-Verifikation. Lernen Sie ihn kennen.

### 4.1 Trigger-Diagnosen (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum wendet eine strukturelle Validierung von Quantoren-Triggern an.
Sowohl automatisch extrahierte Trigger als auch vom Benutzer
angegebene `@trigger(…)`-Ausdrücke werden gegen drei
formbezogene Defekte geprüft — denselben Katalog, den die
SMT-LIB- / Simplify-Literatur als „Trigger wird stillschweigend
nie feuern“ markiert:

| Code  | Defekt                                        | Abhilfe                                                  |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | Keine Referenzen auf gebundene Variablen      | Trigger nennt keine Quantorenvariable — er feuert nie. Meist stimmt die Syntax nicht; der gewünschte äußere Term ist nicht das Ziel des Triggers. |
| W503  | Fehlende gebundene Variablen                  | Teilabdeckung — die aufgeführten Variablen werden nicht genannt. Der Solver kann sie allein über diesen Trigger nicht instanziieren. In das Muster aufnehmen oder zweiten Trigger angeben. |
| W504  | Interpretierter Kopf                          | Äußerster Kopf des Triggers ist `+` / `<=` / `=` / boolescher Kombinator. SMT-Solver instanziieren nie auf interpretierten Köpfen — der Trigger ist toter Code. Operanden in eine uninterpretierte Funktion einwickeln oder den Trigger weglassen. |

Die Validierung läuft bedingungslos auf jedem extrahierten Trigger —
ein Projekt, das Tausende von Triggern erzeugt, erkennt jeden
strukturellen Defekt sofort. Die W-kodierten Diagnosen tragen
`tag()` + `summary()` für den CLI- / LSP-Renderer.

Beispiel des W504-Antimusters:

```verum
@trigger(x + y)   // FALSCH — `+` ist interpretiert; Trigger
                  // feuert nie.
ensures forall x, y: Int. x + y == y + x
```

Umschreiben:

```verum
// Hilfsfunktion zur Reflexion verwenden, damit der Solver
// etwas hat, worauf er instanziieren kann.
public pure fn sum(x: Int, y: Int) -> Int { x + y }

@trigger(sum(x, y))
ensures forall x, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Konkrete Abhilferezepte {#5-concrete-remediation-recipes}

### 5.1 „Solver hat `unknown` zurückgegeben“ {#5-1-solver-returned-unknown}

Hier beginnen:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Falls weiterhin `unknown`, eines der folgenden:

1. `@trigger`-Attribute zu Quantoren hinzufügen.
2. Einem rekursiven Prädikat eine nicht-rekursive Formulierung geben
   oder es unreflektiert lassen und seine Garantie als explizites
   `requires` / `ensures` angeben.
3. Die Verpflichtung über `have`-Schritte in einem strukturierten
   Beweisblock in Teilziele aufteilen.
4. Auf `--strategy thorough` (Portfolio-Rennen + längeres Timeout)
   eskalieren, wenn der Beweis gültig ist, der einzelne Solver aber
   heuristisch scheitert.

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

Verum cacht SMT-Ergebnisse auf zwei Ebenen:

1. **Intra-Sitzung**: Jeder `verum verify`-Lauf merkt sich Lösungen
   für Verpflichtungen, deren SMT-LIB-Hash zu einer früheren Anfrage
   passt. Standardmäßig aktiviert.
2. **Sitzungsübergreifend**: `target/smt_cache/` speichert dieselben
   Zuordnungen über Aufrufe hinweg. Standardmäßig aktiviert;
   deaktivierbar über `[verify] cache = false`.

Die Cache-Trefferquote wird von `smt-stats` gemeldet. Ein gesundes
Projekt hat nach dem Aufwärmen >40% Treffer. Wenn Ihre
Cache-Trefferquote niedrig ist:

- Prüfen Sie, ob `obligation_hash`-Werte stabil sind — sie hängen
  von der SMT-LIB-Kanonisierung ab. Instabile Bezeichner (z. B.
  frische `Skolem_<n>`-Konstanten im Benutzercode) verhindern das
  Caching.
- Prüfen Sie, dass Sie nicht `--no-cache` übergeben.

### 6.1 Cache-Invalidierung {#6-1-cache-invalidation}

Cache-Einträge werden invalidiert, wenn:

- sich die SMT-Backend-Version ändert.
- der Verpflichtungshash der Formel nicht übereinstimmt.
- die Kernel-Version erhöht wird (Schema-Änderung).
- manuell über `verum smt-stats --reset`.

---

## 7. Profiling einer einzelnen Verpflichtung {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

Die Oberfläche für die Aufschlüsselung je Verpflichtung:

```bash
verum verify --profile-obligation src/
```

Die Ausgabe enthält den Standard-Profilbericht sowie eine Tabelle
„Slowest obligations“, sortiert nach Laufzeit (Wall-Clock):

```text
Slowest obligations:
============================================================
  obligation                             time (ms)   share %
  ----------------------------------------------------------------
  sort.postcondition                       184.2     62.1%
  sort.loop_inv.inner                       46.7     15.7%
  sort.pre                                  22.1      7.4%
  map.get_or.pre                            12.5      4.2%
  …
  (… 17 more obligations omitted; pass --export to dump full list)
```

Wenn dem Verifier eine Instrumentierung pro Verpflichtung zur
Verfügung steht (`VerificationReport::add_obligation_timings`
befüllt), werden Zeilen als `function.obligation` beschriftet —
z. B. `sort.postcondition`, `sort.loop_inv.inner`. Andernfalls fällt
die Darstellung auf funktionsgranulare Aggregate zurück (eine Zeile
pro Funktion).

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
verum verify --dump-smt /tmp/queries src/
# … Anfragen nach /tmp/queries/query-*.smt2 geschrieben …

verum verify --check-smt-formula /tmp/queries/query-00042.smt2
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
Konfigurierbar pro Datei in `verum.toml`:

```toml
[[verify.override]]
path = "src/foundations/*"
strategy = "certified"
timeout = 600
```

---

## 9. Praxisbeispiel: Optimierung eines langsamen Beweises {#9-worked-example-optimising-a-slow-proof}

Angenommen, `verum verify` meldet:

```
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Schritt 1** — Verpflichtung ausgeben:

```bash
verum verify --dump-smt target/dump --function sort_preserves_length
```

**Schritt 2** — `target/dump/sort_preserves_length.smt2` untersuchen.
Achten Sie auf:

- Unbeschränkte Quantorentiefe.
- Reflektierte Definitionen — ein `(declare-fun …)` plus sein
  `(assert (forall …))` pro Prädikat, das das Ziel erreicht.
- Fehlende Trigger-Hinweise bei `forall`-Klauseln.

**Schritt 3** — Trigger hinzufügen:

```verum
@trigger(length(sort(xs)), length(xs))
theorem sort_preserves_length():
    forall xs: List<Int>. length(sort(xs)) == length(xs)
{
    proof by induction
}
```

**Schritt 4** — Erneut verifizieren:

```bash
verum verify sort_preserves_length
```

Die Zeit sinkt auf 142 ms. Dokumentieren Sie die Trigger als Kommentar,
damit zukünftige Leser wissen, warum sie dort stehen.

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
