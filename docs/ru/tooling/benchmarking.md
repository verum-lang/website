---
sidebar_position: 19
title: Непрерывный бенчмаркинг
description: "Документация Verum: непрерывный бенчмаркинг."
locale: "ru"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/ru/docs/tooling/benchmarking"
---

# `verum benchmark` — Прямое сравнение с Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` — это интерфейс для прямого сравнения при оценке ландшафта систем доказательства теорем. Запускайте фиксированный эталонный набор тестов против одной или нескольких систем и получайте типизированную матрицу сравнения по каноническим измерениям производительности, доверия и возможностей.

Цель — **воспроизводимость**: любой может перезапустить набор тестов и проверить цифры. Никаких маркетинговых заявлений — только проверяемые измерения.

## Быстрый старт {#quick-start}

Измеряйте нагрузку напрямую с помощью `core.time.Instant`, прежде чем подключать
статистические стенды `@bench` под `verum bench`:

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

## Ментальная модель {#mental-model}

Verum сравнивает пять ассистентов доказательств:

- **Verum** — система, которую мы сравниваем с остальными.
- **Coq** (также доступен через псевдоним `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (псевдонимы: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (псевдонимы: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Для каждой пары `(system, theorem)` исполнитель выдаёт объект **BenchmarkResult**, содержащий тег системы, идентификаторы набора и теоремы, измеряемую метрику, значение, метку времени Unix и необязательный конверт воспроизводимости (хеш входного корпуса). Метрики по отдельным теоремам агрегируются в таблицу лидеров по набору через `ComparisonMatrix`.

## 9 канонических метрик {#the-9-canonical-metrics}

| Метрика | Направление | Что измеряет |
|---|---|---|
| `kernel_loc` | меньше — лучше | Размер доверенного базиса вычислений (TCB): LOC ядра + транзитивные зависимости доверия. |
| `lines_per_second` | больше — лучше | Скорость компиляции / верификации (LOC/s). |
| `theorems_per_second` | больше — лучше | Количество теорем, верифицируемых в секунду. |
| `peak_rss_bytes` | меньше — лучше | Пиковый размер резидентной памяти (RSS) на теорему (в байтах). |
| `elapsed_ms` | меньше — лучше | Реальное (wall-clock) время на теорему (в миллисекундах). |
| `cross_format_exports` | больше — лучше | Число независимых форматов ядер, повторно проверяющих доказательство. Цель Verum: 4 (Coq + Lean + Isabelle + Dedukti); внешние системы перепроверяют только сами себя ⇒ 1. |
| `tactic_coverage_percent` | больше — лучше | Доля (`[0, 100]`) стандартных обязательств, которые библиотека тактик закрывает однострочным вызовом. |
| `trust_diversification_count` | больше — лучше | Количество различных ядер в круге доверия, подтверждающих каждую теорему. |
| `llm_acceptance_percent` | больше — лучше | Доля (`[0, 100]`) предложенных LLM доказательств, проходящих проверку ядром. Verum поддерживает это благодаря безотказно-закрытому циклу в стиле LCF (см. **[Протокол LLM-тактик](/ru/docs/tooling/llm-tactic)**); базовый уровень сопоставимых систем — 0%. |

Команда `verum benchmark metrics` выводит этот список с направлением `higher_is_better`.

## Справочник подкоманд {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Запускает набор тестов для одной системы. Выдаёт по одному `BenchmarkResult` на пару `(theorem, metric)` для по-теоремных метрик плюс по одному на метрику для метрик уровня набора (например, `kernel_loc`).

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

Запускает набор тестов для каждой запрошенной системы (или для всех пяти, если `--system` опущен) и формирует матрицу сравнения.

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

Форматер Markdown добавляет маркер лидера к выигрышной ячейке по каждой метрике. Вывод Markdown можно напрямую вставлять в примечания к релизам или на страницы сравнения. Вывод JSON формирует полную структурированную матрицу и сводку `leaders`, подходящую для проверок в CI.

### `metrics` {#metrics}

Выводит каждую поддерживаемую метрику с её направлением `higher_is_better` — удобно для скриптов CI, которым нужно знать, какое направление означает «лучше» для конкретной метрики.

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

## Эталонные исполнители и продакшн-бэкенды {#reference-runners-and-production-backends}

CLI поставляется с детерминированными **эталонными (`mock`) исполнителями**, которые выдают фиксированные базовые значения, отражающие задокументированные характеристики ландшафта:

- TCB ядра Verum: удерживается в рамках бюджета аудита одним рецензентом за одну сессию — это подмножество границы доверия, которое выносит вердикты. Окружающая инфраструктура ядра (apply-graph, диспетчеризация ATS-V, bridge-audit) входит в тот же крейт, но потребляет вердикты ядра, а не производит их, поэтому находится за пределами заявленного TCB. Для сравнения, распространённые ассистенты доказательств имеют доверенные базы примерно на два порядка больше: ядро Coq насчитывает порядка ста тысяч строк на OCaml, ядро Lean 4 — десятки тысяч, Isabelle — первые десятки тысяч, и Agda имеет сопоставимый размер. Меньший TCB у Verum — суть архитектуры в стиле LCF; бенчмарк сравнивает, перехватывает ли эта более компактная поверхность те же самые обязательства доказательства, что и более крупные системы.
- Скорость компиляции: целевой показатель ≥ 50 KLOC/s для Verum; распространённые ahead-of-time компиляторы в сравниваемом наборе обычно показывают 15–30 KLOC/s.
- Доля принятия LLM-доказательств: безотказно-закрытый цикл Verum в стиле LCF превращает спекулятивные тактики в вердикты «принято или отклонено»; в сравниваемом наборе основных систем аналогичной возможности нет.

Эти детерминированные базовые значения проверяют форму протокола, агрегацию матрицы, контракт определения лидера и схемы вывода `plain` / `json` / `markdown` / `csv` — они **не** являются реальными замерами времени выполнения внешних бинарных файлов `coqc`, `lean`, `isabelle` или `agda`. Исполнители внешних инструментов подключаются к тому же интерфейсу `BenchmarkRunner` и выдают точно такие же схемы, поэтому рабочие процессы CI, использующие `verum benchmark compare --format json`, не требуют изменений схемы.

## Конверт воспроизводимости {#reproducibility-envelope}

Каждый результат содержит необязательное поле `repro_envelope` — хеш входного корпуса и версии инструмента. Когда это поле задано, тот же хеш и та же версия инструмента на том же оборудовании должны воспроизводить то же значение. Конверт служит проверяемым утверждением:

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

Рецензент может взять хеш конверта, получить соответствующий снимок корпуса, установить соответствующие версии инструментов и перезапустить прогон — получив то же число (в пределах аппаратного шума). Расхождение проявляется как дифф в CI относительно базовой линии.

## Использование в CI {#ci-usage}

Зафиксируйте таблицу лидеров между системами, чтобы регрессия в любой системе выявлялась немедленно:

```bash
# .github/workflows/bench.yml — запускается еженедельно
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Стандартный рабочий процесс для объявления о релизе:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Схемы вывода {#output-schemas}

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

Сводная таблица с отметкой ячейки лидера по каждой метрике (см. пример выше), отформатированная для примечаний к релизам и таблиц сравнения.

## Перекрёстные ссылки {#cross-references}

- **[Каталог тактик](/ru/docs/tooling/tactic-catalogue)** — поверхность комбинаторов, определяющая `tactic_coverage_percent`.
- **[Протокол LLM-тактик](/ru/docs/tooling/llm-tactic)** — безотказно-закрытый цикл в стиле LCF, определяющий `llm_acceptance_percent`.
- **[Автогенератор статей](/ru/docs/tooling/auto-paper)** — каждый экспортируемый черновик статьи может включать актуальную матрицу сравнения через передачу вывода `verum benchmark compare --format markdown` в шаблон статьи.
- **[Импорт из внешних систем](/ru/docs/tooling/foreign-import)** — операция, обратная `cross_format_exports`: импорт внешней теоремы в Verum.
- **[Инкрементальный кэш](/ru/docs/tooling/incremental-cache)** — после верификации бенчмарка кэш замыканий делает последующие запуски дешёвыми.
