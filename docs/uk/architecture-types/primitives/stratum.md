---
sidebar_position: 8
title: "Страта (Stratum) — страта логічної допустимості"
description: "Примітив MsfsStratum: профіль логічної допустимості кога (LFnd / LCls / LClsTop / LAbs — конструктивна / класична / класична+рефлексія / абсолютна). LAbs є безумовно недопустимою за AFN-T α (AP-011)."
slug: "/uk/docs/architecture-types/primitives/stratum"
locale: "uk"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Страта (Stratum) — страта логічної допустимості {#stratum-logical-admissibility-stratum}

**Страта (stratum)** в ATS-V — це **профіль логічної допустимості**
кога: якими принципами міркування дозволено користуватися його вмісту
та як він компонується на ґратці страт. Примітив страти відповідає на
запитання: *«яке логічне зобов'язання несе цей ког?»*

:::info{title="Запозичення назв — це не стратифікація MSFS простору 𝔐"}
Імена варіантів `LFnd` / `LCls` / `LClsTop` / `LAbs` запозичені з MSFS
([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)),
але страта ATS-V вимірює **іншу річ**. У власне MSFS страти класифікують
об'єкти простору модулів `𝔐` **за роллю** — `L_Fnd` = багаті фундаменти
(R1)–(R5), `L_Cls` = *класифікатори* (M1)–(M5) (метафреймворки на кшталт
∞-космосів або унівалентних фундаментів, а не «класичні системи»),
`L_Cls^⊤` = максимальні класифікатори — тоді як страта ATS-V градуює
*зобов'язання міркування* кога: конструктивне → класичне → класичне +
рефлексія → абсолютне. Обидві драбини стикаються лише на самому верху:
`LAbs` тут недопустима *тому, що* AFN-T доводить `L_Abs = ∅` там. Щоб
дізнатися про точну координату MSFS для теореми відповідно до статті,
див. [Координата MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Чотири страти в порядку зростання логічного зобов'язання:

| Страта | Тег (`stratum_tag`) | Тлумачення | Допустимість (`stratum_is_admissible`) |
|--------|---------------------|------------|----------------------------------------|
| **`LFnd`** | `"l_fnd"` | Фундаційний рівень — конструктивний базовий вміст | `true` (за замовчуванням) |
| **`LCls`** | `"l_cls"` | Класичний рівень — класичні принципи міркування | `true` |
| **`LClsTop`** | `"l_cls_top"` | Класично-верхній рівень — класичні міркування з рефлексією верхнього рівня | `true` |
| **`LAbs`** | `"l_abs"` | Абсолютний рівень — абсолютна / рефлексивна квантифікація | `false` — **безумовно недопустима** за AFN-T α (теорема MSFS 5.1) |

## 1. Навіщо потрібна стратифікація? {#1-why-a-stratification}

Дисципліна MSFS розв'язує фундаментальну проблему у формальних основах:
піднімаючись за теоретико-довідною силою, ви набуваєте сильніших
принципів міркування, але водночас і сильніших метатеоретичних
зобов'язань. Явна стратифікація зберігає сильний вміст *адресованим*,
запобігаючи тому, щоб необмежене твердження досягло неможливої
абсолютної межі.

`MsfsStratum` у Verum робить цю стратифікацію першокласною. Страта кога
оголошується в `@arch_module(stratum: ...)` і примусово перевіряється
через [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
та інваріант корпусу [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

## 2. Чотири страти в деталях {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — фундаційна {#2-1-lfnd-foundational}

Базовий рівень. Вміст на цьому рівні:

- Використовує конструктивні міркування без класичних аксіом (LEM, AC).
- Є допустимим за кожного профілю `Foundation`.

Це страта за замовчуванням у `shape_default_for_unannotated()`.
Більшість когів застосунків і стандартної бібліотеки залишаються на
рівні `LFnd`.

### 2.2 `LCls` — класична {#2-2-lcls-classical}

Класичний рівень. Вміст на цьому рівні:

- Може використовувати класичні принципи (такі як LEM або AC).
- Природно поєднується з класичними фундаментами (`ZfcTwoInacc`, `Cic`).
- За суто конструктивних фундаментів (`Hott`, `Cubical`) класичні
  припущення слід ізолювати як явні умови або мости.

### 2.3 `LClsTop` — класична з рефлексією верхнього рівня {#2-3-lclstop-classical-with-top-level-reflection}

Класично-верхній рівень додає рефлексію верхнього рівня — міркування
над принципами рефлексії на вершині допустимої драбини:

- Поєднує класичні принципи з розрядкою вежі рефлексії (див.
  [вежу рефлексії](../../verification/reflection-tower.md)).
- Є найвищою допустимою стратою в ATS-V
  (`stratum_is_admissible(LClsTop) == true`).

### 2.4 `LAbs` — абсолютна {#2-4-labs-absolute}

Абсолютний рівень представляє необмежену абсолютну квантифікацію, яка
за теоремою AFN-T α (MSFS Theorem 5.1) є рівномірно порожньою
(`L_Abs = ∅`):

- `stratum_is_admissible(MsfsStratum.LAbs)` безумовно повертає `false`
  (зафіксовано функцією `stratum_l_abs_unique_inadmissible()` у
  `core.architecture.types` і `msfs_stratum_l_abs_is_inadmissible` у
  `verum_kernel::arch`).
- Оголошення `stratum: MsfsStratum.LAbs` безумовно зазнає збою через
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  на рівні серйозності `Error` та інваріант корпусу
  [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim).

Цей варіант існує в `MsfsStratum` саме для того, щоб спроба заявити
абсолютну межу була представимою, розбиралася парсером і детерміновано
відхилялася перевіряльником, а не мовчки ігнорувалася.

## 3. Перевірка стратної допустимості {#3-the-stratum-admissibility-check}

[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
(`verum_kernel::arch_anti_pattern::check_stratum_admissible`) спрацьовує
на рівні серйозності `Error` щоразу, коли ког оголошує
`stratum: MsfsStratum.LAbs`:

```verum
// ПОМИЛКА: спричиняє ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

Зведення діагностики:

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

Виправлення завжди полягає у виборі допустимої страти з множини
`{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}`, що
відповідає фактичній дисципліні міркування кога.

## 4. Чому `LAbs` не має перевизначення — допоміжні функції та композиція {#4-why-labs-has-no-override-helpers-and-composition}

На відміну від міжрівневих викликів (`@bridge_tier`) або міжфундаментних
швів (`@framework(bridge_corpus, ...)`), `MsfsStratum.LAbs` **не**
допускає жодного атрибута перевизначення чи сертифіката-обходу: AFN-T α
доводить, що страта порожня, тож і перевірка окремого кога (`AP-011`), і
перевірка всього корпусу (`CorpusInvariant.NoLAbsClaim`) відхиляють її
безумовно.

У попарній композиції `compose(A, B)` у `verum_kernel::arch_composition`:

- Якщо `A.stratum` або `B.stratum` дорівнює `LAbs`, композиція
  відхиляється з `AP-011 AbsoluteBoundaryAttempt`.
- Інакше скомпонована форма бере **точну нижню межу** (`min`) на
  допустимому ланцюзі `LFnd < LCls < LClsTop`: наприклад, композиція
  кога `LFnd` із когом `LCls` дає `LFnd`.

Допоміжні функції над чистими даними в `core.architecture.types`
(дзеркально відтворені на `verum_kernel::arch::MsfsStratum`):

- `stratum_tag(s: MsfsStratum) -> Text` — `"l_fnd"`, `"l_cls"`,
  `"l_cls_top"`, `"l_abs"`.
- `stratum_is_admissible(s: MsfsStratum) -> Bool` — `false` для `LAbs`,
  `true` для `LFnd`, `LCls`, `LClsTop`.
- `stratum_l_abs_unique_inadmissible() -> Bool` — фіксатор коректності,
  який стверджує, що `LAbs` є єдиним недопустимим варіантом.

## 5. Аудити координати MSFS і узгодження фундаментів {#5-the-msfs-coordinate-and-foundation-alignment-audits}

Оголошення `(Foundation, MsfsStratum)` на рівні кога в ATS-V працює
поруч із механізмом координат MSFS рівня теорем у Verum:

- **`verum audit --arch-corpus`** обходить кожен анотований ког, звітує
  про теги `foundation` і `stratum` кожного кога та запускає підключені
  до корпусу перевірки антипатернів — включно з
  [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
  (недопустима `LAbs`) та
  [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) /
  [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
  (міжкогові невідповідності фундаментів). Перевірка тіла проти
  оголошеного фундаменту
  [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
  виконується у фазі компілятора `phase_ats_v` (зауважте, що
  `verum audit --arch-corpus` залишає `foreign_foundation_constructs`
  порожнім).
- **`verum audit --coord`**, **`--coord-consistency`** та
  **`--no-coord`** обчислюють і валідують координату MSFS рівня теорем
  `(Framework, ν, τ)` над термами доведень (див.
  [Координата MSFS](../../verification/msfs-coord.md)).

Рекомендована дисципліна поєднання `(Foundation, Stratum)`:

| Фундамент | Страта | Типовий `Lifecycle` |
|-----------|--------|---------------------|
| `ZfcTwoInacc` | `LFnd` | Будь-який допустимий статус (`Definition`, `Conditional`, `Postulate`, `Theorem` із CVE-замиканням) |
| `ZfcTwoInacc` | `LCls` | `Definition` / `Conditional` / `Theorem` із явними класичними припущеннями |
| `ZfcTwoInacc` | `LClsTop` | `Postulate` / `Conditional` під розрядкою вежі рефлексії |
| `Hott` / `Cubical` | `LFnd` | Конструктивний унівалентний / кубічний вміст |
| Будь-який | `LAbs` | **Заборонено** (`AP-011` та `CorpusInvariant.NoLAbsClaim`) |

## 6. `Stratum` і патерн змішування регістрів {#6-stratum-and-the-register-mixing-pattern}

`Stratum` (`MsfsStratum`) і
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) — це
окремі, взаємодоповнювальні перевірки:

- **`MsfsStratum`** градуює *зобов'язання логічного міркування* кога
  (`LFnd` / `LCls` / `LClsTop` / заборонена `LAbs`), що примусово
  перевіряється через `AP-011` та `CorpusInvariant.NoLAbsClaim`.
- **`AP-006 RegisterMixing`** забезпечує заборону антифілософських
  регістрів рівня CVE L6
  (`verum_kernel::arch_anti_pattern::check_register_mixing`): формальні
  теореми не повинні цитувати заборонені епістемічні регістри
  (`ForbiddenRegisterKind`: `AuthoritativeAppeal`, `Phenomenological`,
  `Traditional`, `Interpretive`, `OntologicalDeclaration`) як опорне
  обґрунтування, незалежно від того, яку допустиму страту займає ког.

Навіть на рівнях `LCls` або `LClsTop` опорні обґрунтування повинні
залишатися структурними, розрядженими ядром або формально процитованими
через `@framework(...)`.

## 7. Поведінка страти за замовчуванням {#7-default-stratum-behaviour}

Коги без явного поля `stratum:` за замовчуванням отримують
`MsfsStratum.LFnd` через `shape_default_for_unannotated()`. Це
найконсервативніший допустимий рівень — коги залишаються конструктивними
за замовчуванням і переходять до `LCls` або `LClsTop` лише за явного
вибору.

## 8. Розібраний приклад — багатостратний проєкт {#8-worked-example-multi-stratum-project}

```verum
// Страта LFnd: продакшн-код, конструктивна основа
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// Страта LCls: класичний вміст, що використовується в класичних теоремах
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// Страта LClsTop: класична логіка з рефлексією верхнього рівня
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

Аудит корпусу обходить кожен анотований ког і виводить його фундамент,
страту, кількість монтувань і кількість порушень:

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

Один рядок на ког із колонкою `Stratum`, що показує канонічний тег
(`l_fnd`, `l_cls`, `l_cls_top`). Передайте `--format json`, щоб
інспектувати або агрегувати поле `stratum` програмно з файлу
`target/audit-reports/arch-corpus.json`.

Утримання основної маси когів на рівні `LFnd` є здоровою базовою
лінією; підйом до `LCls` або `LClsTop` має бути свідомим і явним.

## 9. Перехресні посилання {#9-cross-references}

- [Примітив Foundation](./foundation.md) — метатеоретичний профіль у
  парі зі `Stratum`.
- [Примітив Lifecycle](./lifecycle.md) — семисимвольна таксономія CVE.
- [Примітив Composition](./composition.md) — семантика точної нижньої
  межі на `LFnd < LCls < LClsTop`.
- [Примітив Corpus](./corpus.md) — `CorpusInvariant.NoLAbsClaim`.
- [Антипатерн AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —
  заборонені цитування епістемічних регістрів рівня CVE L6.
- [Антипатерн AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —
  канонічна перевірка стратної допустимості (`stratum ≠ LAbs`).
- [Антипатерн AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —
  узгодженість фундаменту тіла та оголошеного фундаменту.
- [Верифікація → Координата MSFS](../../verification/msfs-coord.md)
  — механізм координат MSFS `(Framework, ν, τ)` рівня теорем.
- [Верифікація → Вежа рефлексії](../../verification/reflection-tower.md)
  — діагностики вежі рефлексії.
