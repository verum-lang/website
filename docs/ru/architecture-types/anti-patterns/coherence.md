---
sidebar_position: 4
title: "Антипаттерны когерентности — объединены с онтологической полосой"
description: "Уведомление о перенаправлении и полный индекс каталога AP-001..AP-040. Полоса когерентности объединена с полосой артикуляции в единую страницу онтологии; полоса гигиены артикуляции CVE (AP-033..AP-040) также размещена там. Эта страница является каноническим соответствием «паттерн → страница»."
slug: "/ru/docs/architecture-types/anti-patterns/coherence"
locale: "ru"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "487980167869696f"
---

# Антипаттерны когерентности — объединены {#coherence-anti-patterns-merged}

Прежний каталог из четырёх полос (classical / articulation / coherence / MTAC)
был консолидирован, чтобы соответствовать каноническому каталогу антипаттернов,
использующему три полосы:

1. **Ядро возможностей и композиции** (AP-001 .. AP-010) —
   см. [classical](./classical.md).
2. **Онтология границ / жизненного цикла / возможностей + гигиена артикуляции
   CVE** (AP-011 .. AP-026 + AP-033 .. AP-040) —
   см. [articulation](./articulation.md). Эта страница объединяет прежние полосы
   «articulation», «coherence» и «гигиена артикуляции CVE».
3. **Модально-темпоральное архитектурное исчисление** (AP-027 .. AP-032) —
   см. [mtac](./mtac.md).

Переименование *не* является архитектурным изменением — оно приводит
поверхность документации в соответствие с источником истины в ядре.
Инструментарий, ссылавшийся на конкретные коды AP-NNN, не затронут; сами коды
стабильны. Эта страница существует как постоянное перенаправление с полным
соответствием «паттерн → страница», чтобы внешние ссылки и инструменты поиска на
основе grep продолжали разрешаться.

## 1. Полный индекс каталога {#1-full-catalog-index}

Каталог из 40 паттернов размещён на трёх страницах. Каждый код `AP-NNN` ниже
ссылается непосредственно на своё определение, включая устаревшие якоря
`coherence.md#ap-XXX`, которые были перенаправлены при объединении полос.

### 1.1 Ядро возможностей и композиции (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

Страница: [classical.md](./classical.md)

| Код | Паттерн | Якорь |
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

### 1.2 Онтология границ / жизненного цикла / возможностей (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

Страница: [articulation.md](./articulation.md)

| Код | Паттерн | Якорь |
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

### 1.3 Модально-темпоральное архитектурное исчисление (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

Страница: [mtac.md](./mtac.md)

| Код | Паттерн | Якорь |
|---|---|---|
| AP-027 | TemporalInconsistency        | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness    | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation   | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution             | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor   | [#ap-032](./mtac.md#ap-032) |

### 1.4 Гигиена артикуляции CVE (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

Страница: [articulation.md](./articulation.md) (консолидированная)

| Код | Паттерн | Якорь |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

## 2. Примечание об истории полос {#2-band-history-note}

Объединение произошло в два этапа:

1. Исходное разбиение на четыре полосы (classical / articulation / coherence /
   MTAC) было сокращено до трёх, когда на стороне ядра было реорганизовано
   перечисление `AntiPatternCode`: паттерны после AP-018, ранее именовавшиеся
   «coherence», были переклассифицированы в варианты онтологии границ и
   жизненного цикла, а заголовок страницы сменился с «AP-019..AP-026» на
   «AP-011..AP-026» с переносом содержимого coherence в articulation.

2. Полоса гигиены артикуляции CVE (AP-033..AP-040) относится к странице
   articulation — эти паттерны описывают, как коги артикулируют своё закрытие
   CVE, что структурно близко к существующей дисциплине артикуляции.

Перечисление `AntiPatternCode` в ядре сохраняет свою каноническую поверхность из
40 вариантов; эта страница существует для поддержания стабильности якорей в
документации после обоих переносов.

## 3. Перекрёстные ссылки {#3-cross-reference}

- [Обзор каталога антипаттернов](./overview.md) — каноническая сводка верхнего
  уровня
- [Межсторонние тесты закрепления](../cross-side-pin.md) — согласованность
  набора вариантов между ядром и Verum
- [Подробный разбор гигиены артикуляции CVE](../cve/articulation-hygiene.md)
- [Поверхность протокола аудита](../audit-protocol.md)
