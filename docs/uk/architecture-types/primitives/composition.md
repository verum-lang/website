---
sidebar_position: 4
title: "Композиція (Composition) — алгебра композиції когів"
description: "Примітив Composition: як компонуються коги, закони збереження та дисципліна composes_with."
slug: "/uk/docs/architecture-types/primitives/composition"
locale: "uk"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Композиція (Composition) — алгебра композиції когів {#composition-cog-composition-algebra}

**Композиція (composition)** в ATS-V — це типізоване відношення між
двома когами, в якому один ког компонується з іншим (монтує / цитує
його). На декларативній поверхні `ModuleShape` примітив Composition
виступає як єдине поле-список:

```verum
composes_with: List<Text>,    // імена суміжних когів, із якими компонується цей ког
```

За цим полем стоїть типізована **алгебра композиції** `A ⊗ B`,
реалізована в `verum_kernel::arch_composition` і дзеркально відтворена
в `core.architecture.composition`: які коги можуть законно
компонуватися, як повноваження та метадані поєднуються через межу і
яким інваріантам повинен задовольняти утворений граф.

## 1. Поле `composes_with` {#1-the-composeswith-field}

Кожен ког оголошує суміжні коги, з якими він компонується, через
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Поле `composes_with` підпорядковується двом режимам:

- **`composes_with: ["a", "b", "c"]`** — явний список суміжних когів.
  Фаза ATS-V та міжкогові перевіряльники розв'язують `"a"`, `"b"` і
  `"c"` у сесійному реєстрі форм, щоб перевірити пряму й транзитивну
  сумісність фундаментів (`AP-005` / `AP-019`), порядок життєвих циклів
  (`AP-009` / `AP-024`), сумісність рівнів (`AP-004`) та цитування
  відкликаних артефактів (`AP-033`). Перевірка ациклічності (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) міститься в
  `verum_kernel::arch_anti_pattern` та `verum_kernel::arch_corpus`
  (іще не підключена до `phase_ats_v` на основі `composes_with`).
- **`composes_with: []` (або опущено)** — вихідні суміжні коги
  композиції не оголошені (`shape_default_for_unannotated()` ініціалізує
  `composes_with` значенням `[]`). На рівні аудиту корпусу команда
  `verum audit --arch-corpus` будує свій `composes_graph` для `AP-003`
  із розв'язаних ребер `mount` у всіх файлах `.vr` (а не з оголошень
  `composes_with` і без виклику `verify_corpus`).

## 2. Граф композиції {#2-the-composition-graph}

У межах проєкту оголошення `composes_with` керують перевірками суміжних
когів, тоді як `verum audit --arch-corpus` будує граф циклів для
`AP-003` із розв'язаних ребер `mount` у файлах `.vr`. Разом вони
моделюють орієнтований граф залежностей: ребро від кога `A` до кога `B`
фіксує, що `A` залежить від `B` або компонується з `B`.

Цей граф є *архітектурним скелетом* проєкту. Важливі три властивості:

1. **Ациклічність.** Граф має бути DAG. Ког, що бере участь у циклі,
   спричиняє [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003),
   а перевірка рівня корпусу
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   виявляє багатоперехідні цикли в усьому графі.
2. **Дисципліна передачі повноважень.** У попарній композиції `A ⊗ B`
   кожне повноваження з `B.requires` має задовольнятися `A.exposes`
   (`B.requires ⊆ A.exposes`); будь-яке відсутнє повноваження спричиняє
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
   Див. [примітив Capability](./capability.md#3-capability-conservation-across-composition).
3. **Замкнутість щодо впорядкування життєвого циклу.** Якщо `A` цитує
   `B`, а `Lifecycle` кога `A` має ранг `R`, то `Lifecycle` кога `B`
   повинен мати ранг `≥ R` (прямо: `AP-009`; транзитивно: `AP-024`).
   Див. [примітив Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Ці перевірки формують структурну дисципліну *алгебри композиції*.

## 3. Чотири канонічні операції композиції {#3-the-four-canonical-composition-moves}

[Аналізатор спряжень](../adjunctions.md) (`core.architecture.adjunction`,
що дзеркально відтворює `verum_kernel::arch_adjunction`) класифікує
архітектурні рефакторинги на чотири канонічні спряжені пари `F ⊣ G`
(плюс `CustomAdjunction(Text)`):

| Спряжена пара (`CanonicalAdjunction`) | Прямий (`F`) / Зворотний (`G`) | Розпізнавач зміни форми |
|---------------------------------------|--------------------------------|-------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Ступінь композиції зменшується / зростає |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Фундамент і страта залишаються стабільними під час спеціалізації / узагальнення |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` зростає / скорочується під час розділення або злиття кога вздовж шва |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` зростає / скорочується |

Кожен крок несе маніфест покриття збереження/приросту, який перевіряє
`analyze_refactoring` і який задокументовано в розділі
[Спряження (adjunctions)](../adjunctions.md).

## 4. Міжкоговий потік повноважень {#4-cross-cog-capability-flow}

Коли `compose(A, B)` (`A ⊗ B`) обчислює дві форми у
`verum_kernel::arch_composition`, він примусово перевіряє передачу
повноважень і детерміновано обчислює поля скомпонованого `ModuleShape`:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Конкретніше, `compose(A, B)` застосовує такі правила злиття:

- **`exposes`**: об'єднання `A.exposes` і `B.exposes` за вирахуванням
  повноважень з `A.exposes`, які спожило `B.requires` (вони стають
  внутрішніми передачами й більше не виводяться на зовнішню поверхню).
- **`requires`**: `A.requires` в об'єднанні з тими `B.requires`, які не
  задоволені `A.exposes` (коли правило 1 виконується, кожне `B.requires`
  задовольняється `A.exposes`, тож `requires` дорівнює `A.requires`).
- **`preserves`**, **`consumes`**, **`composes_with`**: множинне
  об'єднання обох сторін (злиті записи `preserves` залишаються
  оголошеннями й самі по собі не доводять поведінкового збереження).
- **`foundation`**: більш конкретний фундамент за відношенням
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: перетин рівнів (`compose_tiers`); конкретний рівень
  звужує множину `MultiTier`, а дві множини `MultiTier` перетинаються.
- **`stratum`**: точна нижня межа (meet) на ланцюзі `LFnd < LCls < LClsTop`
  (`LAbs` відхиляється).
- **`lifecycle`**: життєвий цикл нижчого рангу (`min(A.rank, B.rank)` —
  композиція зріла лише настільки, наскільки зрілим є її найслабший
  учасник).
- **`cve_closure`**: точна нижня межа (meet) за кожною віссю (вісь
  замкнена лише тоді, коли обидві сторони замикають її;
  `verifiable_strategy` бере стратегію нижчого рангу).
- **`strict`**: логічне І (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }`, оскільки композиція виводить значення, а не
  створює нове авторське оголошення.

Будь-яке повноваження в `B.requires`, відсутнє в `A.exposes`, відхиляє
`A ⊗ B` із [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018).
На рівні тіла кога та багатоперехідних ланцюгів антипатерни
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) і
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
захищають від неоголошеного використання в тілі та багатоперехідної
ескалації привілеїв.

## 5. Закон асоціативності {#5-the-associativity-law}

Архітектурна композиція покликана бути **асоціативною** для попарно
сумісних трійок:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Різні розстановки дужок для сумісної трійки мають узгоджуватися за
результуючими полями форми (`foundation`, `stratum`, `tier`, `strict`,
`lifecycle`). Це особливо важливо, коли макроси або багатокогові
конвеєри збірки складають композиції механічно.

На боці Verum `core.architecture.composition` оголошує міст розрядки
ядра `kernel_arch_composition_associative`; на боці ядра модульні та
властивісні (property) тести над `verum_kernel::arch_composition`
безпосередньо перевіряють алгебру метаданих (властивісні тести
валідують поведінку алгебри метаданих, а не доводять поведінкового
уточнення скомпонованих реалізацій). Збій не має окремого коду
`AP-NNN` у канонічному каталозі з 46 патернів (`AP-001`..`AP-046`) —
він безпосередньо провалює набір тестів композиції ядра.

## 6. Одиничний елемент {#6-the-identity-element}

Тривіальною одиничною формою є `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Композиція двох форм за замовчуванням виконується тривіально
(`compose(u, u)` повертає `CompositionResult.Composed(...)`), а
композиція неанотованого кога з будь-якою сумісною формою ZFC/LFnd не
додає нових вимог або відкритих повноважень.

## 7. Композиція пакетів-когів проти композиції в дереві сирців {#7-cog-package-composition-vs-source-tree-composition}

Поле `composes_with` ґрунтується на *іменах когів*, а не на шляхах до
файлів. Ті самі правила композиції діють незалежно від того, де живе
скомпонований ког:

- У тому самому дереві сирцевих кодів (локальний ког).
- У залежності робочого простору (сусідній ког).
- У пакеті-когу, завантаженому з реєстру (віддалений ког).

Архітектурний перевіряльник обходить граф імен когів незалежно від
фізичного розташування файлів, зберігаючи оголошення композиції
інваріантними щодо переміщень файлів або репозиторіїв.

## 8. Дисципліна транзитивної композиції {#8-the-transitive-composition-discipline}

Тонке запитання: *якщо `A` компонується з `B`, а `B` компонується з
`C`, як `C` впливає на `A`?*

Діють два окремі механізми:

- **Поверхня повноважень**: у `A ⊗ B` повноваження з `A.exposes`,
  спожиті `B.requires`, стають внутрішніми передачами й випадають зі
  скомпонованого списку `exposes`; повноваження, які `B` повторно не
  відкриває, залишаються інкапсульованими за `Boundary` кога `B`
  (`messages_in` / `messages_out`).
- **Дисципліна транзитивних сусідів**: транзитивний обхідник сусідів
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, обмежений
  глибиною `32`) усе одно проходить `A → B → C` уздовж ребер
  `composes_with`, щоб виявляти багатоперехідні регресії життєвого
  циклу ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  і багатоперехідні пониження фундаменту
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)).

Інкапсуляція приховує внутрішні повноваження від вищих викликачів, але
ніколи не приховує слабші фундаменти чи недоведені життєві цикли від
транзитивного обхідника аудиту.

## 9. `composes_with` і життєвий цикл CVE {#9-composeswith-and-cve-lifecycle}

Оголошення суміжного кога в `composes_with` діє як цитування в сенсі
[CVE](../cve/overview.md). Звідси випливають три прямі й транзитивні
наслідки:

1. **Впорядкування життєвого циклу** — ранг `Lifecycle` кожного прямого
   сусіда `B` має бути `≥` рангу `A` (інакше `AP-009 LifecycleRegression`),
   і кожен транзитивно досяжний сусід на глибині `≥ 2` так само повинен
   задовольняти `rank ≥ A.rank` (інакше
   `AP-024 TransitiveLifecycleRegression`). Цитування `[✗]` `Retracted`
   кога з будь-якого активного життєвого циклу спричиняє
   `AP-033 RetractedCitationUse`.
2. **Сумісність фундаментів** — `Foundation` кога `B` має дорівнювати
   `Foundation` кога `A` або перебувати з ним у прямому поглинанні
   (інакше `AP-005 FoundationDrift` напряму або
   `AP-019 FoundationDowngrade` транзитивно).
3. **Допустимість страт** — жодна зі сторін не може оголошувати
   `MsfsStratum.LAbs` (`AP-011 AbsoluteBoundaryAttempt`).

Отже, алгебра композиції *не* є вільним моноїдом — вона обмежена
правилами допустимості для кожної осі.

## 10. Операційний рушій — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

Викладене вище охоплює *декларативну* поверхню — поле `composes_with`,
правила допустимості та закони збереження. ATS-V також відкриває
*операційну* поверхню у вигляді кога на боці Verum
`core.architecture.composition`, що дзеркально відтворює модуль ядра
`verum_kernel::arch_composition`.

Операційна поверхня надає:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Рушій ядра `verum_kernel::arch_composition::compose` викликається для
багатомодульних ланцюгів функцією `verify_composition_chain` у
`verum_kernel::arch_phase` (дзеркально відтвореній у
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
На кожному кроці `(A, B)` ланцюга `compose(A, B)` оцінює чотири попарні
правила метаданих:

1. Потік повноважень (`B.requires ⊆ A.exposes`, інакше `AP-018 MissingHandoff`).
2. Сумісність фундаментів (`directly_subsumed_by`, інакше `AP-005 FoundationDrift`).
3. Сумісність рівнів (`tier_compatible_with`, інакше `AP-004 TierMixing`).
4. Допустимість страт (жодна сторона не є `LAbs`, інакше `AP-011 AbsoluteBoundaryAttempt`).

Ациклічність (`AP-003 DependencyCycle` і
`CorpusInvariant.NoCircularDependencies`) забезпечується на рівнях
графа й корпусу, де доступний повний граф `composes_with`. У разі
успіху `compose` повертає `CompositionResult.Composed(merged_shape)`;
у разі збою — `CompositionResult.Rejected(violations)` зі стабільними
кодами з канонічного каталогу 46 патернів (`AP-001`..`AP-046`).

`compose` перевіряє передані архітектурні метадані; він не інспектує
тіла реалізацій, не доводить поведінкового уточнення і не встановлює
відповідності володіння під час виконання.

## 11. Перехресні посилання {#11-cross-references}

- [Примітив Capability](./capability.md) — що саме проходить крізь
  композицію.
- [Примітив Lifecycle](./lifecycle.md) — дисципліна рангів, якої має
  дотримуватися композиція.
- [Примітив Foundation](./foundation.md) — метатеоретичний профіль,
  якого має дотримуватися композиція.
- [Примітив Stratum](./stratum.md) — страта логічної допустимості,
  якої має дотримуватися композиція.
- [Примітив Boundary](./boundary.md) — дисципліна трафіку на краях, де
  відбувається транзит композиції.
- [Shape](./shape.md) — агрегований носій.
- [Corpus](./corpus.md) — міжкогові інваріанти та транзитивний обхідник
  сусідів.
- [Спряження (adjunctions)](../adjunctions.md) — чотири канонічні
  спряжені пари на графі рефакторингу.
- [Операціоналізаційна поверхня](../operationalisation.md) — повний
  каталог допоміжних функцій над чистими даними та фіксацій коректності.
- [Міжсторонні тести-фіксатори](../cross-side-pin.md) — дисципліна
  узгодження.
- [Антипатерн AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Антипатерн AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Антипатерн AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Антипатерн AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
