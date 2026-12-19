---
title: "Аудити узгодженості координат і обґрунтованості каркасів"
sidebar_position: 19
description: "Документація Verum: аудити узгодженості координат і обґрунтованості каркасів."
locale: "uk"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f77e6a2b6c646b53"
slug: "/uk/docs/verification/coord-consistency-audit"
---

# Аудити узгодженості координат і обґрунтованості каркасів {#coord-consistency-framework-soundness-audits}

Ці підкоманди інспектують синтаксис оголошень і метадані каркасів. Вони не
доводять твердження, не встановлюють несуперечність і не замінюють
перевірку доведень.

| Аудит | Вхідні дані | Що виявляє |
|---|---|---|
| `verum audit --framework-soundness` | Синтаксис тверджень публічних аксіом | Літерал `true` та кон'юнкції, складені виключно з `true` |
| `verum audit --coord-consistency` | Цитування каркасів та анотації верифікації | Анотації верифікації без зафіксованого походження каркаса, а також класифікації координат |

Обидві команди підтримують текстовий вивід і JSON у стандартний потік виводу.
Коли потрібен файл звіту, перенаправте JSON. Аудит координат завершується з
помилкою на рядках без каркаса; аудит каркасів звітує про класифікації без
помилки на заповнювачах.

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Обходить кожну `public axiom` у проєкті та класифікує її **твердження**
(утворену парсером кон'юнкцію `requires`-ТА-`ensures`, що зберігається в
`AxiomDecl::proposition: Heap<Expr>`):

| Класифікація | Визначення | Що це означає |
|---|---|---|
| `sound` | твердження не є літералом `true` чи кон'юнкцією, складеною виключно з `true` | Синтаксична класифікація; істинність і несуперечність не встановлюються |
| `trivial-placeholder` | твердження є лише `Literal::Bool(true)` (або ланцюгом `AND` із літералів `true`) | Твердження не несе жодної вимоги понад `true`; перегляньте його задуманий зміст |

Реалізація — це `expr_is_trivially_true` у
`crates/verum_cli/src/commands/audit.rs`. Вона не викликає перевірки ядра
`AxiomRegistry::register`. Навіть літерал `false` отримує класифікацію
`sound`, оскільки це не тривіальний вираз `true`; ця мітка не є вердиктом
доведення.

### Ілюстративний вивід {#illustrative-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files, 85 axioms classified
  sound                   38
  trivial_placeholder     47

trivial-placeholder axioms (consider strengthening or promoting to @theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### Схема JSON (v1) {#json-schema-v1}

```jsonc
{
  "schema_version": 1,
  "scanned_files": 33,
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47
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

### Тлумачення рядків-заповнювачів {#interpreting-placeholder-rows}

Заповнювач може позначати визначення, посилання на джерело або задуману межу
довіри. Його назва чи цитування не встановлюють відповідний математичний
закон. Маркер, чиє твердження дорівнює `true`, доводить лише `true`. Перш ніж
стверджувати закон, сформулюйте його фактичне твердження та надайте перевірені
свідчення або явне, переглянуте припущення.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

Збирає пооголошеннєві координати з цитувань каркасів та анотацій верифікації
за допомогою `invert_to_per_theorem`. Він порівнює кожну повідомлену
координату з базовою координатою цитованого каркаса та класифікує відсутні
цитування:

| Класифікація | Визначення | Що це означає |
|---|---|---|
| `consistent` | `inferred_nu` збігається з базовим ν максимально цитованого каркаса | ν теореми походить суто з цитувань каркасів |
| `verify-lift` | `inferred_nu` відрізняється від базової координати виведеного каркаса | Повідомляє різницю координат, зумовлену анотацією; не перевіряє доведення |
| `missing-framework` | Теорема має `@verify(...)`, але **не має** цитування `@framework(...)` | **Порушення** — твердження теореми не має зафіксованого походження каркаса |

Аудит метаданих залишається відокремленим від перевірки доведень.
`infer_with_full_context` у `crates/verum_kernel/src/infer.rs` переносить
координату теореми крізь рекурсивні зобов'язання типізації та перевіряє кожне
посилання на аксіому, коли доступні обидві координати. Прозорі визначення
зберігають найсильнішу вимогу цитування свого типу й тіла, тож псевдонім не
може її стерти. Неанотовані аксіоми та викликачі без координати теореми не
проходять цю перевірку політики координат; сама по собі класифікація аудиту
не встановлює коректність доведення.

### Ілюстративний вивід {#illustrative-output-1}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

Обхідник завершується з кодом 1, якщо знайдено будь-які рядки
`missing_framework`.

### Читання класифікацій {#reading-the-classifications}

- `consistent` означає, що повідомлена координата збігається з базовою
  координатою цитованого каркаса. Це не є результатом істинності теореми.
- `verify-lift` фіксує різницю координат, пов'язану зі стратегією
  верифікації. Сама по собі анотація не розв'язує свої зобов'язання доведення.
- `missing-framework` означає, що оголошення має анотацію верифікації без
  цитування каркаса. Це порушення політики походження, а не демонстрація
  того, що твердження є хибним.

## Шаблон шлюзу CI {#ci-gate-pattern}

Обидва аудити інтегруються у `Makefile` з боку корпусу:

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

`audit-coord-consistency` повертає ненульовий код виходу за будь-якого
порушення — `make audit-coord-consistency` зриває збірку.
`audit-framework-soundness` видає звіт, але не завершується помилкою
(очікується, що множина `trivial-placeholder` є непорожньою на корпусі, який
містить такі маркери).

## Пов'язані інтерфейси {#related-surfaces}

* **[Аудит чесності доведень](./proof-honesty.md)** — обхідник `verum audit --proof-honesty`
  для класифікації форми тіла доведення.
* **[`verum audit --coord`](./msfs-coord)** — потереоремна координата MSFS
  `(Framework, ν, τ)` (субстрат, який валідує цей аудит).
* **[`verum audit --coherent`](./actic-dual)** — операційна когерентність
  (відповідність α-cert ⟺ ε-cert).
* **[Довірене ядро](./trusted-kernel)** — ядро LCF + шлюз допуску `K-FwAx`
  у модулі `axiom`.
