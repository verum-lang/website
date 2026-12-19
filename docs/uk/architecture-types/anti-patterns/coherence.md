---
sidebar_position: 4
title: "Антипатерни когерентності — об'єднано зі смугою онтології"
description: "Повідомлення про перенаправлення та повний покажчик каталогу AP-001..AP-040. Смугу когерентності об'єднано зі смугою артикуляції в єдину сторінку онтології; туди ж перенесено смугу гігієни артикуляції CVE (AP-033..AP-040). Ця сторінка є канонічною відповідністю патерн → сторінка."
slug: "/uk/docs/architecture-types/anti-patterns/coherence"
locale: "uk"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "487980167869696f"
---

# Антипатерни когерентності — об'єднано {#coherence-anti-patterns-merged}

Попередній чотирисмуговий каталог (класична / артикуляція / когерентність /
MTAC) було консолідовано відповідно до канонічного каталогу антипатернів,
який використовує три смуги:

1. **Ядро повноважень і композиції** (AP-001 .. AP-010) —
   див. [класична смуга](./classical.md).
2. **Онтологія меж / життєвого циклу / повноважень + гігієна
   артикуляції CVE** (AP-011 .. AP-026 + AP-033 .. AP-040) —
   див. [смуга артикуляції](./articulation.md). Ця сторінка об'єднує
   попередні смуги «артикуляція», «когерентність» та «гігієна
   артикуляції CVE».
3. **Модально-часове архітектурне числення** (AP-027 .. AP-032) —
   див. [MTAC](./mtac.md).

Перейменування *не* є архітектурною зміною — воно узгоджує поверхню
документації з джерелом істини в ядрі. Інструменти, що посилалися на
конкретні коди `AP-NNN`, не зачеплені; самі коди залишаються стабільними.
Ця сторінка існує як постійне перенаправлення з повною відповідністю
патерн → сторінка, щоб зовнішні посилання та інструменти на основі `grep`
і надалі розв'язувалися коректно.

## 1. Повний покажчик каталогу {#1-full-catalog-index}

Каталог із 40 патернів розміщено на трьох сторінках. Кожен код `AP-NNN`
нижче посилається безпосередньо на своє визначення, включно з
попередніми якорями `coherence.md#ap-XXX`, які було перенаправлено після
об'єднання смуг.

### 1.1 Ядро повноважень і композиції (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Сторінка: [classical.md](./classical.md)

| Код | Патерн | Якір |
|---|---|---|
| AP-001 | CapabilityEscalation         | [#ap-001](./classical.md#ap-001) |
| AP-002 | CapabilityLeak               | [#ap-002](./classical.md#ap-002) |
| AP-003 | DependencyCycle              | [#ap-003](./classical.md#ap-003) |
| AP-004 | TierMixing                   | [#ap-004](./classical.md#ap-004) |
| AP-005 | FoundationDrift              | [#ap-005](./classical.md#ap-005) |
| AP-006 | RegisterMixing               | [#ap-006](./classical.md#ap-006) |
| AP-007 | TxStraddling                 | [#ap-007](./classical.md#ap-007) |
| AP-008 | ResourceStraddling           | [#ap-008](./classical.md#ap-008) |
| AP-009 | LifecycleRegression          | [#ap-009](./classical.md#ap-009) |
| AP-010 | CveIncomplete                | [#ap-010](./classical.md#ap-010) |

### 1.2 Онтологія меж / життєвого циклу / повноважень (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Сторінка: [articulation.md](./articulation.md)

| Код | Патерн | Якір |
|---|---|---|
| AP-011 | AbsoluteBoundaryAttempt      | [#ap-011](./articulation.md#ap-011) |
| AP-012 | InvariantViolation           | [#ap-012](./articulation.md#ap-012) |
| AP-013 | DanglingMessageType          | [#ap-013](./articulation.md#ap-013) |
| AP-014 | UnauthenticatedCrossing      | [#ap-014](./articulation.md#ap-014) |
| AP-015 | DeterministicViolation       | [#ap-015](./articulation.md#ap-015) |
| AP-016 | CapabilityDuplication        | [#ap-016](./articulation.md#ap-016) |
| AP-017 | OrphanCapability             | [#ap-017](./articulation.md#ap-017) |
| AP-018 | MissingHandoff               | [#ap-018](./articulation.md#ap-018) |
| AP-019 | FoundationDowngrade          | [#ap-019](./articulation.md#ap-019) |
| AP-020 | TimeBoundLeakage             | [#ap-020](./articulation.md#ap-020) |
| AP-021 | PersistenceMismatch          | [#ap-021](./articulation.md#ap-021) |
| AP-022 | CapabilityLaundering         | [#ap-022](./articulation.md#ap-022) |
| AP-023 | FoundationForgery            | [#ap-023](./articulation.md#ap-023) |
| AP-024 | TransitiveLifecycleRegression| [#ap-024](./articulation.md#ap-024) |
| AP-025 | DeclarationDrift             | [#ap-025](./articulation.md#ap-025) |
| AP-026 | FoundationContentMismatch    | [#ap-026](./articulation.md#ap-026) |

### 1.3 Модально-часове архітектурне числення (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Сторінка: [mtac.md](./mtac.md)

| Код | Патерн | Якір |
|---|---|---|
| AP-027 | TemporalInconsistency        | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness    | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation   | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution             | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor   | [#ap-032](./mtac.md#ap-032) |

### 1.4 Гігієна артикуляції CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Сторінка: [articulation.md](./articulation.md) (консолідовано)

| Код | Патерн | Якір |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

## 2. Примітка щодо історії смуг {#2-band-history-note}

Об'єднання відбулося у два кроки:

1. Початковий поділ на чотири смуги (класична / артикуляція /
   когерентність / MTAC) було скорочено до трьох під час реорганізації
   переліку `AntiPatternCode` на боці ядра: патерни після AP-018, що
   раніше мали позначку «когерентність», перекласифікували як варіанти
   онтології меж і життєвого циклу, а заголовок сторінки змінився з
   «AP-019..AP-026» на «AP-011..AP-026» із перенесенням вмісту
   когерентності до артикуляції.

2. Смуга гігієни артикуляції CVE (AP-033..AP-040) належить до сторінки
   артикуляції — ці патерни описують, як коги артикулюють своє
   закриття CVE, що структурно близько до наявної дисципліни артикуляції.

Перелік `AntiPatternCode` у ядрі зберігає свою канонічну поверхню з 40
варіантів; ця сторінка підтримує стабільність якорів у документації
після обох переміщень.

## 3. Перехресні посилання {#3-cross-reference}

- [Огляд каталогу антипатернів](./overview.md) — канонічний
  узагальнений огляд
- [Міжсторонні тести закріплення](../cross-side-pin.md) — узгодження
  набору варіантів між ядром і Verum
- [Поглиблений розгляд гігієни артикуляції CVE](../cve/articulation-hygiene.md)
- [Поверхня протоколу аудиту](../audit-protocol.md)
