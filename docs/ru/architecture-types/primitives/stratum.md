---
sidebar_position: 8
title: "Stratum — страта логической допустимости"
description: "Примитив MsfsStratum: профиль логической допустимости cog (LFnd / LCls / LClsTop / LAbs — конструктивный / классический / классический с рефлексией / абсолютный). LAbs безусловно недопустима по AFN-T α (AP-011)."
slug: "/ru/docs/architecture-types/primitives/stratum"
locale: "ru"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — страта логической допустимости {#stratum-logical-admissibility-stratum}

**Страта** (`stratum`) в ATS-V — это **профиль логической допустимости**
cog: какие принципы рассуждения разрешено использовать его содержимому и
как он компонуется в решётке страт. Примитив страты отвечает на вопрос:
*«какой объём логических обязательств несёт этот cog?»*

:::info{title="Заимствование имён — не стратификация 𝔐 в MSFS"}
Имена вариантов `LFnd` / `LCls` / `LClsTop` / `LAbs` заимствованы из
MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
однако страта ATS-V измеряет **другую величину**. В самой MSFS страты
классифицируют объекты пространства модулей `𝔐` **по ролям** — `L_Fnd` =
богатые основания (R1)–(R5), `L_Cls` = *классификаторы* (M1)–(M5)
(метафреймворки вроде ∞-космосов или унивалентных оснований, а не
«классические системы»), `L_Cls^⊤` = максимальные классификаторы — тогда
как страта ATS-V градуирует *логические обязательства рассуждения* cog:
конструктивные → классические → классические + рефлексия → абсолютные.
Эти две лестницы соприкасаются лишь наверху: `LAbs` здесь недопустима
*потому что* AFN-T доказывает там `L_Abs = ∅`. Точную по статье
координату MSFS для теоремы см. в разделе
[Координата MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Четыре страты в порядке возрастания логических обязательств:

| Страта | Тег (`stratum_tag`) | Прочтение | Допустимость (`stratum_is_admissible`) |
|--------|---------------------|-----------|----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Фундаментальный уровень — базовое конструктивное содержимое | `true` (по умолчанию) |
| **`LCls`** | `"l_cls"` | Классический уровень — классические принципы рассуждения | `true` |
| **`LClsTop`** | `"l_cls_top"` | Классический верхний уровень — классическое рассуждение с рефлексией верхнего уровня | `true` |
| **`LAbs`** | `"l_abs"` | Абсолютный уровень — абсолютная / рефлексивная квантификация | `false` — **безусловно недопустима** по AFN-T α (теорема MSFS 5.1) |

## 1. Зачем нужна стратификация? {#1-why-a-stratification}

Дисциплина MSFS решает фундаментальную проблему в формальных основаниях:
поднимаясь по теоретико-доказательной силе, вы получаете более сильные
принципы рассуждения, но вместе с ними — и более сильные
метатеоретические обязательства. Явная стратификация сохраняет сильное
содержимое *адресуемым*, одновременно не позволяя неквалифицированному
утверждению достичь невозможной абсолютной границы.

Тип `MsfsStratum` в Verum делает эту стратификацию первоклассной. Страта
cog объявляется в `@arch_module(stratum: ...)` и обеспечивается проверкой
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
и инвариантом корпуса [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. Четыре страты подробно {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — фундаментальная {#2-1-lfnd-foundational}

Базовый уровень. Содержимое здесь:

- Использует конструктивное рассуждение без классических аксиом (LEM, AC).
- Допустимо при любом профиле `Foundation`.

Это страта по умолчанию в `shape_default_for_unannotated()`. Большинство
прикладных cog и cog стандартной библиотеки остаются на уровне `LFnd`.

### 2.2 `LCls` — классическая {#2-2-lcls-classical}

Классический уровень. Содержимое здесь:

- Может использовать классические принципы (такие как LEM или AC).
- Естественно сочетается с классическими основаниями (`ZfcTwoInacc`, `Cic`).
- Под чисто конструктивными основаниями (`Hott`, `Cubical`) классические
  предположения следует изолировать как явные условия или мосты.

### 2.3 `LClsTop` — классическая с рефлексией верхнего уровня {#2-3-lclstop-classical-with-top-level-reflection}

Классический верхний уровень добавляет рефлексию верхнего уровня —
рассуждения над принципами рефлексии на вершине допустимой лестницы:

- Сочетает классические принципы с разрядкой через башню рефлексии
  (см. [башню рефлексии](../../verification/reflection-tower.md)).
- Является высшей допустимой стратой в ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — абсолютная {#2-4-labs-absolute}

Абсолютный уровень представляет неограниченную абсолютную квантификацию,
пустоту которой равномерно доказывает AFN-T α (теорема MSFS 5.1,
`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` безусловно возвращает `false`
  (зафиксировано в `stratum_l_abs_unique_inadmissible()` в
  `core.architecture.types` и `msfs_stratum_l_abs_is_inadmissible` в
  `verum_kernel::arch`).
- Объявление `stratum: MsfsStratum.LAbs` безусловно проваливает
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  на уровне серьёзности `Error` и инвариант корпуса
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

Этот вариант существует в `MsfsStratum` именно для того, чтобы попытка
заявить абсолютную границу была представима, разбираема парсером и
детерминированно отклонялась проверщиком, а не молчаливо игнорировалась.

## 3. Проверка допустимости страты {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`)
срабатывает на уровне серьёзности `Error` всякий раз, когда cog
объявляет `stratum: MsfsStratum.LAbs`:

```verum
// ОШИБКА: вызывает ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Сводка диагностики:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Исправление всегда состоит в выборе допустимой страты из
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}`,
соответствующей фактической дисциплине рассуждений cog.

## 4. Почему для `LAbs` нет переопределения — вспомогательные функции и композиция {#4-why-labs-has-no-override-helpers-and-composition}

В отличие от межуровневых вызовов (`@bridge_tier`) или межфундаментных
стыков (`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs` **не**
допускает никакого атрибута переопределения или сертификата-исключения:
AFN-T α доказывает, что эта страта пуста, поэтому как покомпонентная
проверка (`AP-011`), так и проверка всего корпуса
(`CorpusInvariant.NoLAbsClaim`) отклоняют её безусловно.

При попарной композиции `compose(A, B)` в
`verum_kernel::arch_composition`:

- Если `A.stratum` или `B.stratum` равно `LAbs`, композиция отклоняется
  с `AP-011 AbsoluteBoundaryAttempt`.
- В противном случае скомпонованная форма берёт **нижнюю грань** (`min`)
  на допустимой цепи `LFnd < LCls < LClsTop`: например, композиция cog
  `LFnd` с cog `LCls` даёт `LFnd`.

Вспомогательные функции чистых данных в `core.architecture.types`
(зеркально отражённые на `verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` для `LAbs`,
  `true` для `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — фиксатор корректности,
  утверждающий, что `LAbs` — единственный недопустимый вариант.

## 5. Аудиты координаты MSFS и согласованности оснований {#5-the-msfs-coordinate-and-foundation-alignment-audits}

Покомпонентное объявление `(Foundation, MsfsStratum)` в ATS-V работает
совместно с механизмом координат MSFS уровня теорем в Verum:

- **`verum audit --arch-corpus`** обходит каждый аннотированный cog,
  выводит теги `foundation` и `stratum` каждого cog и запускает
  подключённые к корпусу проверки антипаттернов — включая
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (недопустимая `LAbs`) и
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (межмодульные несовпадения оснований). Проверка соответствия тела
  объявленному основанию
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  выполняется в фазе компилятора `phase_ats_v` (учтите, что
  `verum audit --arch-corpus` оставляет `foreign_foundation_constructs`
  пустым).
- **`verum audit --coord`**, **`--coord-consistency`** и
  **`--no-coord`** вычисляют и валидируют координату MSFS уровня теорем
  `(Framework, ν, τ)` над термами доказательств (см.
  [Координата MSFS](../../verification/msfs-coord.md)).

Рекомендуемая дисциплина пар `(Foundation, Stratum)`:

| Foundation | Stratum | Типичный Lifecycle |
|------------|---------|--------------------|
| `ZfcTwoInacc` | `LFnd` | Любой допустимый статус (`Definition`, `Conditional`, `Postulate`, `Theorem` с замыканием CVE) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` с явными классическими предположениями |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` при разрядке через башню рефлексии |
| `Hott` / `Cubical` | `LFnd` | Конструктивное унивалентное / кубическое содержимое |
| Любое | `LAbs` | **Запрещено** (`AP-011` и `CorpusInvariant.NoLAbsClaim`) |

## 6. Страта и паттерн смешивания регистров {#6-stratum-and-the-register-mixing-pattern}

Страта (`MsfsStratum`) и
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) —
различные взаимодополняющие проверки:

- **`MsfsStratum`** градуирует *логические обязательства рассуждения*
  cog (`LFnd` / `LCls` / `LClsTop` / запрещённая `LAbs`), обеспечиваемые
  проверкой `AP-011` и `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** обеспечивает антифилософский запрет
  регистров уровня CVE L6
  (`verum_kernel::arch_anti_pattern::check_register_mixing`): формальные
  теоремы не должны цитировать запрещённые эпистемические регистры
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) в качестве
  несущего обоснования, независимо от того, какую допустимую страту
  занимает cog.

Даже на уровнях `LCls` или `LClsTop` несущие обоснования должны
оставаться структурными, разряженными ядром или формально цитируемыми
через `@framework(...)`.

## 7. Поведение страты по умолчанию {#7-default-stratum-behaviour}

Cog без явного поля `stratum:` по умолчанию получают `MsfsStratum.LFnd`
через `shape_default_for_unannotated()`. Это наиболее консервативный
допустимый уровень — по умолчанию cog остаются конструктивными и при
необходимости явно переходят на `LCls` или `LClsTop`.

## 8. Разобранный пример — многостратный проект {#8-worked-example-multi-stratum-project}

```verum
// Страта LFnd: промышленный код, конструктивная база
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// Страта LCls: классическое содержимое, используемое в классических теоремах
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// Страта LClsTop: классика с рефлексией верхнего уровня
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

Аудит корпуса обходит каждый аннотированный cog и печатает его
основание, страту, число подключений и число нарушений:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

По одной строке на cog, где колонка `Stratum` показывает канонический
тег (`l_fnd`, `l_cls`, `l_cls_top`). Передайте `--format json`, чтобы
инспектировать или агрегировать поле `stratum` программно из
`target/audit-reports/arch-corpus.json`.

Поддержание основной массы cog на уровне `LFnd` является здоровой
базовой линией; переход к `LCls` или `LClsTop` должен быть осознанным и
явным.

## 9. Перекрёстные ссылки {#9-cross-references}

- [Примитив Foundation](./foundation.md) — метатеоретический профиль в
  паре со стратой.
- [Примитив Lifecycle](./lifecycle.md) — 7-символьная таксономия CVE.
- [Примитив Composition](./composition.md) — семантика нижней грани на
  `LFnd < LCls < LClsTop`.
- [Примитив Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Антипаттерн AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  запрещённые цитирования эпистемических регистров CVE L6.
- [Антипаттерн AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  каноническая проверка допустимости страты (`stratum ≠ LAbs`).
- [Антипаттерн AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  согласованность основания тела и объявления.
- [Верификация → координата MSFS](../../verification/msfs-coord.md)
  — механизм координат MSFS `(Framework, ν, τ)` уровня теорем.
- [Верификация → башня рефлексии](../../verification/reflection-tower.md)
  — диагностики башни рефлексии.
