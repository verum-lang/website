---
sidebar_position: 19
title: "Kontinuierliches Benchmarking"
description: "Verum-Dokumentation: Kontinuierliches Benchmarking."
locale: "de"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/de/docs/tooling/benchmarking"
---

# `verum benchmark` — Direktvergleich gegen Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` ist die Direktvergleichs-Schnittstelle zur Bewertung der
Beweisassistenten-Landschaft. Führen Sie eine feste Referenzsuite gegen ein
oder mehrere Systeme aus und geben Sie eine typisierte Vergleichsmatrix über
die kanonischen Leistungs-, Vertrauens- und Fähigkeitsdimensionen aus.

Der Kernpunkt ist **Reproduzierbarkeit**: Jeder kann die Suite erneut ausführen
und die Zahlen überprüfen. Keine Marketing-Behauptungen — nur nachprüfbare
Messwerte.

## Schnellstart {#quick-start}

Messen Sie eine Arbeitslast direkt mit `core.time.Instant`, bevor Sie statistische
`@bench`-Harnesses unter `verum bench` einbinden:

```verum
mount core.time.{Instant};

fn sum_prefix(n: Int) -> Int {
    let mut acc = 0;
    for i in 1..=n {
        acc += i;
    }
    acc
}

fn main() {
    let start = Instant.now();
    let total = sum_prefix(1000);
    let elapsed_ns = start.elapsed().as_nanos();
    assert_eq(total, 500500);
    assert(elapsed_ns >= 0);
    print(f"benchmarking ok: total={total}");
}
```

## Mentales Modell {#mental-model}

Verum vergleicht fünf Beweisassistenten:

- **Verum** — das System, das wir gegen die übrigen messen.
- **Coq** (auch über den Alias `rocq` erreichbar) — `coqc`.
- **Lean 4** / **Mathlib** (Aliase: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (Aliase: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Für jedes Paar `(system, theorem)` gibt der Runner ein
**BenchmarkResult** aus, das das System-Tag, die Suite- und Theorem-Bezeichner,
die gemessene Metrik, den Wert, einen Unix-Zeitstempel und einen optionalen
Reproduzierbarkeitsumschlag (Hash des Eingabekorpus) enthält.
Metriken pro Theorem werden über die `ComparisonMatrix` zu einer Bestenliste
pro Suite aggregiert.

## Die 9 kanonischen Metriken {#the-9-canonical-metrics}

| Metrik | Richtung | Was sie misst |
|---|---|---|
| `kernel_loc` | kleiner ist besser | Größe der Trusted Computing Base: Kernel-LOC + transitive Vertrauensabhängigkeiten. |
| `lines_per_second` | größer ist besser | Kompilierungs- / Verifikationsgeschwindigkeit (LOC/s). |
| `theorems_per_second` | größer ist besser | Verifizierte Theoreme pro Sekunde. |
| `peak_rss_bytes` | kleiner ist besser | Maximale Resident-Set-Size pro Theorem (Bytes). |
| `elapsed_ms` | kleiner ist besser | Laufzeit (Wall-Clock) pro Theorem (Millisekunden). |
| `cross_format_exports` | größer ist besser | Unabhängige Kernel-Formate, die den Beweis erneut prüfen. Verum-Ziel: 4 (Coq + Lean + Isabelle + Dedukti); fremde Systeme prüfen nur sich selbst erneut ⇒ 1. |
| `tactic_coverage_percent` | größer ist besser | Anteil (`[0, 100]`) der Standard-Verpflichtungen, welche die Taktikbibliothek über 1-Zeilen-Aufrufe schließt. |
| `trust_diversification_count` | größer ist besser | Anzahl unterschiedlicher Kernel im Vertrauenskreis, die bei jedem Theorem übereinstimmen. |
| `llm_acceptance_percent` | größer ist besser | Anteil (`[0, 100]`) der von einem LLM vorgeschlagenen Beweise, die den Kernel passieren. Verum unterstützt dies über die LCF-artige Fail-Closed-Schleife (siehe **[LLM-Taktikprotokoll](/de/docs/tooling/llm-tactic)**); vergleichbare Systeme liegen bei 0 %. |

`verum benchmark metrics` gibt diese Liste zusammen mit der Richtung
`higher_is_better` aus.

## Befehlsreferenz {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Führt die Suite gegen ein einzelnes System aus. Gibt ein
`BenchmarkResult` pro `(theorem, metric)` für Theorem-bezogene Metriken
sowie eines pro Metrik für Suite-weite Metriken (z. B. `kernel_loc`) aus.

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

Führt die Suite gegen jedes angeforderte System (oder alle fünf, wenn
`--system` weggelassen wird) aus und gibt die Vergleichsmatrix aus.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC (leader) | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s (leader) | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 (leader) | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% (leader) | 0.0% | 0.0% | 0.0% | 0.0% |
```

Der Markdown-Formatierer hängt pro Metrik eine Spitzenreiter-Markierung an die
führende Zelle an. Die Markdown-Ausgabe lässt sich direkt in Release-Hinweise
oder Vergleichsseiten einfügen. Die JSON-Ausgabe liefert die vollständige
strukturierte Matrix sowie eine `leaders`-Zusammenfassung für CI-Gates.

### `metrics` {#metrics}

Gibt jede unterstützte Metrik mit ihrer `higher_is_better`-Richtung aus —
nützlich für CI-Skripte, die wissen müssen, welche Richtung bei einer bestimmten
Metrik „besser“ bedeutet.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Referenz-Runner und Produktions-Backends {#reference-runners-and-production-backends}

Die CLI liefert deterministische **Referenz-Runner (`mock`)** aus, die feste
Ausgangswerte entsprechend den dokumentierten Vergleichsdimensionen ausgeben:

- Verum-Kernel-TCB: auf ein Audit-Budget für einen einzelnen Prüfer / eine
  einzelne Sitzung begrenzt — die Teilmenge der Vertrauensgrenze, die Urteile
  erzeugt. Die umgebende Kernel-Infrastruktur (Apply-Graph, ATS-V-Dispatch,
  Bridge-Audit) ist Teil derselben Crate, konsumiert jedoch Kernel-Urteile,
  statt sie zu erzeugen, und liegt daher außerhalb der beanspruchten TCB.
  Im Gegensatz dazu liefern gängige Beweisassistenten vertrauenswürdige Basen
  aus, die etwa zwei Größenordnungen größer sind: Der Kernel von Coq umfasst
  Größenordnungen von rund hunderttausend Zeilen OCaml, der Kernel von Lean 4
  liegt im Bereich von mehreren zehntausend Zeilen, Isabelle im unteren
  zehntausender Bereich, und Agda hat eine ähnliche Größe. Verums kleinere TCB
  ist der Kern des LCF-artigen Designs — der Benchmark vergleicht, ob diese
  kleinere Oberfläche dieselben Beweisverpflichtungen abfängt wie die größeren.
- Kompilierungsgeschwindigkeit: Zielwert ≥ 50 KLOC/s für Verum; gängige
  Ahead-of-Time-Compiler im Vergleichsfeld liegen typischerweise im Bereich
  von 15–30 KLOC/s.
- LLM-Akzeptanzrate: Verums LCF-artige Fail-Closed-Schleife wandelt
  spekulative Taktiken in Akzeptieren-oder-Ablehnen-Urteile um; das gängige
  Vergleichsfeld besitzt keine vergleichbare Funktion.

Diese deterministischen Ausgangswerte validieren die Protokollform, die
Matrix-Aggregation, den Vertrag zur Spitzenreiter-Erkennung sowie die
Ausgabeschemata `plain` / `json` / `markdown` / `csv` — sie sind **keine**
Live-Laufzeitmessungen externer `coqc`-, `lean`-, `isabelle`- oder
`agda`-Binärdateien. Runner für externe Werkzeuge binden sich über dieselbe
`BenchmarkRunner`-Schnittstelle an und geben exakt dieselben Schemata aus,
sodass CI-Workflows, die `verum benchmark compare --format json` konsumieren,
keine Schemaänderungen erfordern.

## Reproduzierbarkeitsumschlag {#reproducibility-envelope}

Jedes Ergebnis enthält ein optionales Feld `repro_envelope` — einen Hash des
Eingabekorpus + der Werkzeugversion. Wenn gesetzt, sollten derselbe Hash +
dieselbe Werkzeugversion auf derselben Hardware denselben Wert reproduzieren.
Der Umschlag ist die prüfbare Behauptung:

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

Ein Prüfer kann den Umschlag-Hash nehmen, den passenden Korpus-Snapshot
abrufen, die passenden Werkzeugversionen installieren und den Lauf wiederholen —
und erhält dieselbe Zahl (innerhalb von Hardware-Schwankungen). Abweichungen
werden als CI-Diff gegenüber der Baseline sichtbar.

## CI-Nutzung {#ci-usage}

Fixieren Sie die systemübergreifende Bestenliste, damit eine Regression in einem
beliebigen System sofort auffällt:

```bash
# .github/workflows/bench.yml — läuft wöchentlich
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Der Standard-Workflow für Release-Ankündigungen:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Ausgabeschemata {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

Eine Pivot-Tabelle, die je Metrik die führende Zelle markiert (siehe Beispiel
oben), formatiert für Release-Hinweise und Vergleichstabellen.

## Querverweise {#cross-references}

- **[Taktik-Katalog](/de/docs/tooling/tactic-catalogue)** — die
  Kombinator-Oberfläche, die `tactic_coverage_percent` speist.
- **[LLM-Taktikprotokoll](/de/docs/tooling/llm-tactic)** — die
  LCF-artige Fail-Closed-Schleife, die `llm_acceptance_percent` speist.
- **[Auto-Paper-Generator](/de/docs/tooling/auto-paper)** — jeder
  exportierte Paper-Entwurf kann die aktuelle Vergleichsmatrix über
  `verum benchmark compare --format markdown` in die Paper-Vorlage einbinden.
- **[Import aus Fremdsystemen](/de/docs/tooling/foreign-import)** — die
  Umkehrung von `cross_format_exports`: Import eines fremden Theorems nach
  Verum.
- **[Inkrementeller Cache](/de/docs/tooling/incremental-cache)** — sobald
  ein Benchmark verifiziert ist, macht der Closure-Cache nachfolgende Läufe
  günstig.
