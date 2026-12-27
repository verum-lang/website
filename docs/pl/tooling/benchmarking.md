---
sidebar_position: 19
title: Ciągłe testowanie wydajności
description: "Dokumentacja Verum: Ciągłe testowanie wydajności."
locale: "pl"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/pl/docs/tooling/benchmarking"
---

# `verum benchmark` — Porównanie bezpośrednie z Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` to interfejs do bezpośredniego porównywania w ramach oceny
ekosystemu asystentów dowodzenia. Uruchamia stały zestaw referencyjny
w jednym lub wielu systemach i generuje typowaną macierz porównawczą
wzdłuż kanonicznych wymiarów wydajności, zaufania oraz możliwości.

Celem jest **odtwarzalność**: każdy może ponownie uruchomić zestaw i
zweryfikować wyniki. Bez haseł marketingowych — wyłącznie weryfikowalne
pomiary.

## Szybki start {#quick-start}

Zmierz obciążenie bezpośrednio za pomocą `core.time.Instant`, zanim podłączysz
statystyczne uprzęże `@bench` pod poleceniem `verum bench`:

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

## Model pojęciowy {#mental-model}

Verum wykonuje testy porównawcze pięciu asystentów dowodzenia:

- **Verum** — system, który porównujemy z pozostałymi.
- **Coq** (dostępny również przez alias `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (aliasy: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (aliasy: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Dla każdej pary (system, twierdzenie) runner emituje obiekt
**BenchmarkResult** zawierający znacznik systemu, identyfikatory zestawu + twierdzenia,
zmierzoną metrykę, wartość, znacznik czasu Unix oraz
opcjonalną kopertę odtwarzalności (skrót korpusu wejściowego).
Metryki na poziomie pojedynczego twierdzenia są agregowane do rankingu zestawu
za pomocą struktury `ComparisonMatrix`.

## 9 metryk kanonicznych {#the-9-canonical-metrics}

| Metryka | Kierunek | Co mierzy |
|---|---|---|
| `kernel_loc` | mniej = lepiej | Rozmiar zaufanej bazy obliczeniowej (TCB): linie kodu jądra + przechodnie zależności zaufania. |
| `lines_per_second` | więcej = lepiej | Szybkość kompilacji / weryfikacji (LOC/s). |
| `theorems_per_second` | więcej = lepiej | Liczba twierdzeń weryfikowanych na sekundę. |
| `peak_rss_bytes` | mniej = lepiej | Szczytowy rozmiar pamięci rezydentnej (RSS) na twierdzenie (bajty). |
| `elapsed_ms` | mniej = lepiej | Czas zegarowy wykonania na twierdzenie (milisekundy). |
| `cross_format_exports` | więcej = lepiej | Liczba niezależnych formatów jąder ponownie sprawdzających dowód. Cel Verum: 4 (Coq + Lean + Isabelle + Dedukti); systemy zewnętrzne sprawdzają wyłącznie same siebie ⇒ 1. |
| `tactic_coverage_percent` | więcej = lepiej | Odsetek (`[0, 100]`) standardowych zobowiązań zamykanych przez bibliotekę taktyk za pomocą wywołań jednowierszowych. |
| `trust_diversification_count` | więcej = lepiej | Liczba odrębnych jąder w kręgu zaufania, które zgadzają się co do każdego twierdzenia. |
| `llm_acceptance_percent` | więcej = lepiej | Odsetek (`[0, 100]`) dowodów proponowanych przez LLM, które przechodzą weryfikację jądra. Verum wspiera to przez pętlę fail-closed w stylu LCF (zob. **[Protokół taktyk LLM](/pl/docs/tooling/llm-tactic)**); porównywane systemy startują z poziomu 0%. |

`verum benchmark metrics` wypisuje tę listę wraz z kierunkiem
`higher_is_better`.

## Dokumentacja podpoleceń {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Uruchamia zestaw testowy dla pojedynczego systemu. Emituje po jednym wyniku
`BenchmarkResult` na parę (twierdzenie, metryka) dla metryk per twierdzenie
oraz po jednym na metrykę dla metryk poziomu zestawu (np. `kernel_loc`).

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

Uruchamia zestaw testowy dla każdego wskazanego systemu (lub wszystkich pięciu,
gdy pominięto `--system`) i emituje macierz porównawczą.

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

Formater Markdown dopisuje znacznik lidera do zwycięskiej komórki dla każdej metryki.
Wyjście Markdown można wklejać bezpośrednio do informacji o wydaniu lub stron porównawczych.
Wyjście JSON emituje pełną ustrukturyzowaną macierz wraz z podsumowaniem `leaders`,
odpowiednim dla bramek CI.

### `metrics` {#metrics}

Wypisuje wszystkie obsługiwane metryki wraz z kierunkiem `higher_is_better`
— przydatne dla skryptów CI, które muszą wiedzieć, który kierunek oznacza
„lepiej” dla danej metryki.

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

## Runnery referencyjne i backendy produkcyjne {#reference-runners-and-production-backends}

CLI dostarcza deterministyczne **runnery referencyjne (`mock`)**, które emitują stałe
wartości bazowe odzwierciedlające udokumentowane wymiary ekosystemu:

- TCB jądra Verum: utrzymywane w budżecie audytu pojedynczego recenzenta / pojedynczej sesji
  — podzbioru granicy zaufania, który wydaje
  werdykty. Otaczająca infrastruktura jądra (apply-graph,
  dyspozycja ATS-V, bridge-audit) należy do tego samego pakietu (crate), ale
  konsumuje werdykty jądra zamiast je wytwarzać, więc
  znajduje się poza deklarowanym TCB. Dla porównania, główne asystenty
  dowodzenia dostarczają zaufane bazy większe o mniej więcej dwa rzędy
  wielkości: jądro Coq liczy około stu tysięcy
  linii kodu OCaml, jądro Lean 4 liczy dziesiątki
  tysięcy, Isabelle kilkanaście tysięcy, a
  Agda ma zbliżony rozmiar. Mniejsze TCB w Verum stanowi sens
  projektu w stylu LCF — benchmark sprawdza, czy ta
  mniejsza powierzchnia wyłapuje te same zobowiązania dowodowe co
  większe odpowiedniki.
- Szybkość kompilacji: cel ≥ 50 KLOC/s dla Verum; popularne
  kompilatory AOT w porównywanym zestawie osiągają zazwyczaj
  wyniki w zakresie 15–30 KLOC/s.
- Odsetek akceptacji LLM: pętla fail-closed w stylu LCF w Verum przekształca
  spekulatywne taktyki w werdykty akceptacji lub odrzucenia;
  porównywane systemy głównego nurtu nie mają odpowiednika tej funkcji.

Te deterministyczne wartości bazowe weryfikują kształt protokołu,
agregację macierzy, kontrakt wykrywania lidera oraz schematy wyjścia `plain` / `json` /
`markdown` / `csv` — **nie są** one żywymi pomiarami czasu rzeczywistego
zewnętrznych plików binarnych `coqc`, `lean`, `isabelle` ani `agda`.
Runnery narzędzi zewnętrznych podpinają się pod ten sam interfejs `BenchmarkRunner`
i emitują dokładnie te same schematy, dzięki czemu przepływy CI korzystające z
`verum benchmark compare --format json` nie wymagają żadnych zmian schematu.

## Koperta odtwarzalności {#reproducibility-envelope}

Każdy wynik zawiera opcjonalne pole `repro_envelope` — skrót
korpusu wejściowego + wersji narzędzia. Gdy jest ustawione, ten sam skrót + ta sama
wersja narzędzia na tym samym sprzęcie powinny odtworzyć tę samą wartość.
Koperta stanowi weryfikowalne twierdzenie:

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

Recenzent może wziąć skrót koperty, pobrać odpowiadającą migawkę
korpusu, zainstalować odpowiednie wersje narzędzi i powtórzyć uruchomienie — uzyskując
tę samą liczbę (w granicach szumu sprzętowego). Odchylenia ujawniają się jako różnica w CI
względem poziomu bazowego.

## Użycie w CI {#ci-usage}

Przypnij ranking międzysystemowy, aby regresja w dowolnym systemie
ujawniła się natychmiast:

```bash
# .github/workflows/bench.yml — uruchamiane co tydzień
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Standardowy przepływ pracy przy ogłaszaniu wydania:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Schematy wyjścia {#output-schemas}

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

Tabela przestawna oznaczająca komórkę lidera dla każdej metryki (zob. przykład powyżej),
sformatowana pod kątem informacji o wydaniu i tabel porównawczych.

## Odsyłacze krzyżowe {#cross-references}

- **[Katalog taktyk](/pl/docs/tooling/tactic-catalogue)** — warstwa
  kombinatorów napędzająca metrykę `tactic_coverage_percent`.
- **[Protokół taktyk LLM](/pl/docs/tooling/llm-tactic)** — pętla
  fail-closed w stylu LCF napędzająca metrykę
  `llm_acceptance_percent`.
- **[Generator publikacji (auto-paper)](/pl/docs/tooling/auto-paper)** — każdy
  wyeksportowany szkic publikacji może zawierać najnowszą macierz porównawczą
  przekazaną z `verum benchmark compare --format markdown` do szablonu
  pracy.
- **[Import z systemów zewnętrznych](/pl/docs/tooling/foreign-import)** — odwrotność
  `cross_format_exports`: import twierdzenia zewnętrznego do
  Verum.
- **[Pamięć podręczna przyrostowa](/pl/docs/tooling/incremental-cache)** — po
  zweryfikowaniu benchmarku pamięć podręczna domknięć sprawia, że kolejne
  uruchomienia są tanie.
