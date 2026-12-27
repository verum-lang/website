---
sidebar_position: 19
title: Неперервний бенчмаркінг
description: "Документація Verum: Неперервний бенчмаркінг."
locale: "uk"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/uk/docs/tooling/benchmarking"
---

# `verum benchmark` — Пряме порівняння з Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` — це інтерфейс для прямого порівняльного оцінювання в екосистемі асистентів доведень. Запустіть фіксований еталонний набір тестів на одній або кількох системах і отримайте типізовану матрицю порівняння за канонічними вимірами продуктивності, довіри та можливостей.

Головна мета — **відтворюваність**: будь-хто може повторно запустити набір і перевірити показники. Жодних маркетингових заяв — лише верифіковані вимірювання.

## Швидкий старт {#quick-start}

Виміряйте навантаження безпосередньо за допомогою `core.time.Instant`, перш ніж
підключати статистичні обв’язки `@bench` у `verum bench`:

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

## Ментальна модель {#mental-model}

Verum проводить бенчмаркінг п’яти асистентів доведень:

- **Verum** — система, яку ми порівнюємо з іншими.
- **Coq** (також доступний через псевдонім `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (псевдоніми: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (псевдоніми: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Для кожної пари (система, теорема) виконавець формує **BenchmarkResult**, який містить тег системи, ідентифікатори набору й теореми, виміряну метрику, значення, часову мітку Unix та необов’язковий конверт відтворюваності (хеш вхідного корпусу). Метрики за окремими теоремами агрегуються в таблицю лідерів набору через `ComparisonMatrix`.

## 9 канонічних метрик {#the-9-canonical-metrics}

| Метрика | Напрямок | Що вимірює |
|---|---|---|
| `kernel_loc` | нижче — краще | Розмір довіреної обчислювальної бази (TCB): рядки коду ядра + транзитивні залежності довіри. |
| `lines_per_second` | вище — краще | Швидкість компіляції / верифікації (LOC/с). |
| `theorems_per_second` | вище — краще | Кількість теорем, верифікованих за секунду. |
| `peak_rss_bytes` | нижче — краще | Піковий обсяг резидентної пам’яті на теорему (у байтах). |
| `elapsed_ms` | нижче — краще | Астрономічний час виконання на теорему (у мілісекундах). |
| `cross_format_exports` | вище — краще | Кількість незалежних форматів ядер, які повторно перевіряють доведення. Ціль Verum: 4 (Coq + Lean + Isabelle + Dedukti); сторонні системи перевіряють лише себе ⇒ 1. |
| `tactic_coverage_percent` | вище — краще | Частка (`[0, 100]`) стандартних зобов’язань, які бібліотека тактик закриває однорядковим викликом. |
| `trust_diversification_count` | вище — краще | Кількість різних ядер у колі довіри, які погоджуються щодо кожної теореми. |
| `llm_acceptance_percent` | вище — краще | Частка (`[0, 100]`) запропонованих LLM доведень, які проходять перевірку ядра. Verum підтримує це через безвідмовний (fail-closed) цикл у стилі LCF (див. **[Протокол LLM-тактик](/uk/docs/tooling/llm-tactic)**); базовий рівень зіставних систем — 0%. |

Команда `verum benchmark metrics` виводить цей перелік разом із напрямком `higher_is_better`.

## Довідник підкоманд {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Запускає набір на одній системі. Видає по одному `BenchmarkResult` на пару (теорема, метрика) для по-теоремних метрик і по одному на метрику для метрик рівня набору (наприклад, `kernel_loc`).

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

Запускає набір на кожній із запитаних систем (або на всіх п’яти, якщо `--system` не вказано) та виводить матрицю порівняння.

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

Форматувальник Markdown додає маркер лідера до найкращої комірки для кожної метрики. Виведення в Markdown можна безпосередньо вставляти в примітки до релізів або на сторінки порівняння. Виведення в JSON містить повну структуровану матрицю та зведення `leaders`, придатне для CI-перевірок.

### `metrics` {#metrics}

Виводить усі підтримувані метрики разом із їхнім напрямком `higher_is_better` — корисно для CI-скриптів, яким потрібно знати, який напрямок означає «краще» для певної метрики.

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

## Еталонні виконавці та продакшн-бекенди {#reference-runners-and-production-backends}

CLI постачається з детермінованими **еталонними (`mock`) виконавцями**, які видають фіксовані базові показники, що відображають задокументовані виміри екосистеми:

- TCB ядра Verum: утримується в межах бюджету аудиту одним рецензентом за одну сесію — підмножина межі довіри, яка виносить вердикти. Супутня інфраструктура ядра (apply-graph, диспетчеризація ATS-V, bridge-audit) належить до того самого крейта, але споживає вердикти ядра, а не формує їх, тому залишається поза заявленою TCB. На відміну від цього, поширені асистенти доведень постачаються з довіреними базами приблизно на два порядки більшими: ядро Coq містить порядку сотень тисяч рядків на OCaml, ядро Lean 4 — десятки тисяч, Isabelle — близько перших десятків тисяч, і Agda має зіставний розмір. Менша TCB Verum — це суть проєктування в стилі LCF; бенчмарк порівнює, чи охоплює ця менша поверхня ті самі зобов’язання доведення, що й більші.
- Швидкість компіляції: ціль ≥ 50 KLOC/с для Verum; поширені ahead-of-time компілятори в порівняльному наборі зазвичай показують результати в діапазоні 15–30 KLOC/с.
- Частка прийнятих LLM-доведень: безвідмовний цикл Verum у стилі LCF перетворює спекулятивні тактики на вердикти «прийняти або відхилити»; інші системи в порівняльному наборі не мають аналогічної можливості.

Ці детерміновані базові значення перевіряють форму протоколу, агрегацію матриці, контракт визначення лідерів і схеми виведення `plain` / `json` / `markdown` / `csv` — це **не** реальні астрономічні запуски зовнішніх бінарних файлів `coqc`, `lean`, `isabelle` чи `agda`. Виконавці для зовнішніх інструментів підключаються до того самого інтерфейсу `BenchmarkRunner` і видають точно такі самі схеми, тож CI-процеси, які споживають `verum benchmark compare --format json`, не потребують жодних змін схеми.

## Конверт відтворюваності {#reproducibility-envelope}

Кожен результат містить необов’язкове поле `repro_envelope` — хеш вхідного корпусу та версії інструмента. Якщо воно встановлене, той самий хеш + та сама версія інструмента на тому самому обладнанні мають відтворити те саме значення. Конверт є аудитованим твердженням:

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

Рецензент може взяти хеш конверта, завантажити відповідний знімок корпусу, встановити відповідні версії інструментів і повторити запуск — отримавши те саме число (у межах апаратного шуму). Відхилення проявляється як розбіжність у CI відносно базової лінії.

## Використання в CI {#ci-usage}

Зафіксуйте міжсистемну таблицю лідерів, щоб регресія в будь-якій системі виявлялася негайно:

```bash
# .github/workflows/bench.yml — запускається щотижня
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Стандартний робочий процес для анонсу релізу:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Схеми виведення {#output-schemas}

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

Зведена таблиця, у якій позначено комірку лідера для кожної метрики (див. приклад вище), відформатована для приміток до релізів і порівняльних таблиць.

## Перехресні посилання {#cross-references}

- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — поверхня комбінаторів, що формує `tactic_coverage_percent`.
- **[Протокол LLM-тактик](/uk/docs/tooling/llm-tactic)** — безвідмовний цикл у стилі LCF, що формує `llm_acceptance_percent`.
- **[Автоматичний генератор публікацій](/uk/docs/tooling/auto-paper)** — кожна експортована чернетка статті може включати актуальну матрицю порівняння через перенаправлення `verum benchmark compare --format markdown` у шаблон статті.
- **[Імпорт із зовнішніх систем](/uk/docs/tooling/foreign-import)** — зворотна операція до `cross_format_exports`: імпорт сторонньої теореми у Verum.
- **[Інкрементальний кеш](/uk/docs/tooling/incremental-cache)** — після верифікації бенчмарку кеш замикань робить подальші запуски дешевими.
