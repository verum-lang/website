---
title: "Аудиты согласованности координат и корректности фреймворка"
sidebar_position: 19
description: "Документация Verum: аудиты согласованности координат и корректности фреймворка."
locale: "ru"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/ru/docs/verification/coord-consistency-audit"
---

# Аудиты согласованности координат и корректности фреймворка {#coord-consistency-framework-soundness-audits}

Эти подкоманды инспектируют синтаксис объявлений и метаданные фреймворка. Они не
доказывают утверждения, не устанавливают непротиворечивость и не заменяют проверку доказательств.

| Аудит | Входные данные | Что выявляет |
|---|---|---|
| `verum audit --framework-soundness` | Синтаксис утверждений аксиом и честность контрактов | Литеральные заглушки `true`, повторы `requires == ensures` или противоречивых предусловий и ошибки разбора |
| `verum audit --coord-consistency` | Ссылки на фреймворки и аннотации верификации | Аннотации верификации без записанного происхождения от фреймворка, а также классификации координат |

Обе команды поддерживают текстовый и JSON-вывод в стандартный поток вывода. При необходимости
файла отчёта перенаправляйте JSON. Аудит координат завершается ошибкой при наличии строк с
отсутствующим фреймворком; аудит фреймворка завершается ошибкой при ошибках разбора (неподдающиеся разбору
`.vr`-файлы никогда не пропускаются молча) и выводит классификации аксиом без ошибки на заглушках.

## Быстрый старт {#quick-start}

Проверьте транзитивный инвариант упорядоченности рангов, иллюстрирующий свойства согласованности, которые проверяет `verum audit --coord-consistency`:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Обходит каждое объявление `axiom` в проекте и классифицирует его утверждение
и предложения контракта с помощью `check_axiom_honesty` и `expr_is_trivially_true`:

| Классификация | Ключ JSON `totals` | Определение | Что означает |
|---|---|---|---|
| `sound` | `sound` | Нетривиальное утверждение без повтора допущений или противоречивых предусловий | Синтаксическая классификация; истинность и непротиворечивость не устанавливаются |
| `trivial-placeholder` | `trivial_placeholder` | Утверждение равно `true` (или `&&`-цепочке литералов `true`) либо помечено как тривиальный контракт | Утверждение не несёт смысла сверх `true`; проверьте его предполагаемое значение |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (повтор допущений) или противоречивые предложения `requires` | Аксиома вакуумно истинна по форме контракта; усильте или переформулируйте её |

Реализация находится в `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` и `expr_is_trivially_true`) и вызывает
`verum_verification::contract_honesty::check_axiom_honesty`. Она не вызывает проверки ядра
`AxiomRegistry::register`. Даже литерал `false` получает классификацию `sound`,
поскольку не является ни тривиальным выражением `true`, ни повтором допущений; эта метка не является
вердиктом доказательства.

### Иллюстративный вывод {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Схема JSON (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Интерпретация строк-заглушек {#interpreting-placeholder-rows}

Заглушка может помечать определение, ссылку на источник или предполагаемую границу доверия.
Её имя или ссылка не устанавливают соответствующий математический закон. Маркер,
чьё утверждение равно `true`, доказывает лишь `true`. Прежде чем заявлять закон,
сформулируйте его фактическое утверждение и предоставьте проверенные свидетельства либо явное,
прошедшее рецензию допущение.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

В выводе `verum audit --coord --format json` (схема 3) поле `frameworks[].origin` указывает происхождение каждой метки. Если у всех ссылок стоит `catalogue`, `per_theorem[].dependency_max` содержит наибольшее ν среди них в виде строки. `inferred_nu` учитывает в этом максимуме и `@verify`. `inferred_tau` равно конъюнкции всех указанных τ.

Достаточно одной ссылки с `unregistered` или `meta_classifier`, чтобы все три поля получили значение `null`, даже при наличии `@verify`. В `--coord-consistency` каждая строка попадает только в один счётчик.

| Классификация | Определение | Что означает |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | Стратегия сохраняет максимум |
| `verify_lift` | `inferred_nu > dependency_max` | Стратегия повышает максимум |
| `unclassified` | `unregistered` / `meta_classifier` | Информационная строка. Проверьте метки ссылок |
| `missing_framework` | У теоремы есть `@verify(...)`, но **нет** ссылки `@framework(...)` | **Нарушение** — утверждение теоремы не имеет зафиксированного происхождения от фреймворка |

Аудит метаданных остаётся отдельным от проверки доказательств.
`infer_with_full_context` в `crates/verum_kernel/src/infer.rs` переносит координату
теоремы через рекурсивные обязательства типизации и проверяет каждую ссылку на аксиому,
когда доступны обе координаты. Прозрачные определения сохраняют наиболее сильное
требование цитирования из своего типа и тела, поэтому псевдоним не может его стереть.
Неаннотированные аксиомы и вызывающие без координаты теоремы не проходят эту
проверку политики координат; одна только классификация аудита не устанавливает
корректность доказательства.

### Иллюстративный вывод {#coord-consistency-output}

Выдержки из двух отчётов

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

Обходчик завершается с кодом 1, если обнаружены какие-либо строки `missing_framework`.

### Интерпретация классификаций {#reading-the-classifications}

Во всех строках `per_theorem` указаны `minimum_depth: null` и `minimum_status: "unproven"`. Для подтверждения минимума нужны общий свидетель на указанной глубине и доказательство того, что ни на одной меньшей глубине общего свидетеля нет.

Пусть `k` — любое натуральное число, `n` — глубина, а `w` — булево значение. Зададим `P(n,w) = (w = false ∨ k ≤ n)` и `Q(n,w) = (w = true)`. На глубине ноль для P подходит `false`, а для Q подходит `true`. Общим свидетелем может быть только `true`, поэтому первая совместная глубина равна `k`, включая случай `k = 0`.

## Шаблон CI-шлюза {#ci-gate-pattern}

Оба аудита интегрируются в `Makefile` на стороне корпуса:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` возвращает ненулевой код возврата при любом нарушении —
`make audit-coord-consistency` проваливает сборку. `audit-framework-soundness`
формирует отчёт, но не завершается ошибкой (множество `trivial-placeholder`
ожидаемо непусто на корпусе, содержащем такие маркеры).

## Связанные компоненты {#related-surfaces}

* **[Аудит честности доказательств](./proof-honesty.md)** — обходчик `verum audit
  --proof-honesty` для классификации формы тел доказательств.
* **[`verum audit --coord`](./msfs-coord.md)** — потеоремная
  координата MSFS `(Framework, ν, τ)` (субстрат, который валидирует данный аудит).
* **[`verum audit --coherent`](./coherence.md)** — операционная
  когерентность (соответствие α-cert ⟺ ε-cert).
* **[Доверенное ядро](./trusted-kernel.md)** — ядро LCF +
  шлюз допуска `K-FwAx` в модуле `axiom`.
