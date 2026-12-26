---
title: "Аудиты согласованности координат и корректности фреймворка"
sidebar_position: 19
description: "Документация Verum: аудиты согласованности координат и корректности фреймворка."
locale: "ru"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "ca8fd70c6dd1c336"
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

Собирает пообъектные координаты из ссылок на фреймворки и аннотаций верификации
с помощью `invert_to_per_theorem`. Он сравнивает каждую полученную координату
с базовой координатой цитируемого фреймворка и классифицирует отсутствующие ссылки:

| Классификация | Определение | Что означает |
|---|---|---|
| `consistent` | `inferred_nu` совпадает с базовым ν максимально цитируемого фреймворка | ν теоремы определяется исключительно ссылками на фреймворки |
| `verify-lift` | `inferred_nu` отличается от базовой координаты выведенного фреймворка | Сообщает разницу координат, выведенную из аннотации; доказательство не проверяет |
| `missing-framework` | У теоремы есть `@verify(...)`, но **нет** ссылки `@framework(...)` | **Нарушение** — утверждение теоремы не имеет зафиксированного происхождения от фреймворка |

Аудит метаданных остаётся отдельным от проверки доказательств.
`infer_with_full_context` в `crates/verum_kernel/src/infer.rs` переносит координату
теоремы через рекурсивные обязательства типизации и проверяет каждую ссылку на аксиому,
когда доступны обе координаты. Прозрачные определения сохраняют наиболее сильное
требование цитирования из своего типа и тела, поэтому псевдоним не может его стереть.
Неаннотированные аксиомы и вызывающие без координаты теоремы не проходят эту
проверку политики координат; одна только классификация аудита не устанавливает
корректность доказательства.

### Иллюстративный вывод {#coord-consistency-output}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

Обходчик завершается с кодом 1, если обнаружены какие-либо строки `missing_framework`.

### Интерпретация классификаций {#reading-the-classifications}

- `consistent` означает, что сообщённая координата совпадает с базовой
  координатой цитируемого фреймворка. Это не является результатом истинности теоремы.
- `verify-lift` фиксирует разницу координат, связанную со стратегией
  верификации. Одна только аннотация не разрешает свои обязательства доказательства.
- `missing-framework` означает, что у объявления есть аннотация верификации без
  ссылки на фреймворк. Это нарушение политики происхождения, а не демонстрация
  того, что утверждение ложно.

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
