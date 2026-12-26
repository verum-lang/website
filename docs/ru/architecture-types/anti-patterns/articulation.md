---
sidebar_position: 3
title: "Онтология границ / жизненного цикла / возможностей + гигиена артикуляции CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Антипаттерны онтологии границ, жизненного цикла и возможностей (AP-011..AP-026) плюс полоса гигиены артикуляции CVE (AP-033..AP-040): допустимость страты, инварианты границ, объявления сообщений, аутентификация, детерминизм, разновидности возможностей, транзитивность жизненного цикла, дрейф объявлений, согласованность фундамента и дисциплина артикуляции CVE."
slug: "/ru/docs/architecture-types/anti-patterns/articulation"
locale: "ru"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Онтология границ / жизненного цикла / возможностей + гигиена артикуляции CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Эта страница охватывает **24 антипаттерна** из двух полос:

- **AP-011..AP-026 (16 паттернов)** — онтология границ, жизненного цикла и
  возможностей. Они охватывают **онтологию возможностей** (линейные / аффинные /
  релевантные / неограниченные разновидности), **дисциплину границ** (объявления
  сообщений, аутентификация, инварианты) и **транзитивность жизненного цикла и
  фундаментов** (транзитивные цепочки цитирования, дрейф между объявлением и
  телом, согласованность фундамента и содержимого).
- **AP-033..AP-040 (8 паттернов)** — гигиена артикуляции CVE. Они охватывают то,
  как коги *артикулируют* своё закрытие по осям Конструктивность /
  Верифицируемость / Исполнимость (CVE): использование отозванных ссылок,
  гипотеза без плана созревания, интерпретация в зрелом корпусе, выдача себя за
  наблюдателя, безграничный аудит, неявный субстрат, сверхрасширение якорения и
  самореференция без явного свидетельства оператора.

Паттерны этой страницы срабатывают либо на фазе **arch-check** (предикаты для
отдельного кога над `Shape` и [`DiagnosticContext`](../../reference/glossary)),
либо на фазе **post-arch** (транзитивные предикаты, обходящие граф когов).

Каждая запись пересказывает предикат, проверяемый в
`crates/verum_kernel/src/arch_anti_pattern.rs`. Полный индекс каталога из 46
паттернов см. в [Обзоре антипаттернов](./overview.md) и
[Индексе каталога](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `Shape.stratum ≠ MsfsStratum.LAbs`. Ког, объявляющий
`stratum: MsfsStratum.LAbs`, нарушает AFN-T α (теорему MSFS 5.1): страта
абсолютного фундамента равномерно пуста по построению.

**Почему это важно.** `LAbs` — это маркер иерархии MSFS «вне иерархии»; ког,
*заявляющий* о принадлежности к `LAbs`, утверждает то, что опровергается AFN-T α.
Проверка защищает [башню рефлексии](../../verification/reflection-tower) от
незаметного повреждения страт.

**Исправление.** Измените страту на одну из `{LFnd, LCls, LClsTop}` в
соответствии с фактическим положением кога в пространстве модулей.

---

## AP-012 — InvariantViolation {#ap-012}

**Серьёзность:** ошибка · **Фаза:** post-arch · **Полоса:** ontology

**Предикат.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Каждый объявленный
`BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`,
`AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`) в
`preserves` должен сохраняться реализацией кога.

**Почему это важно.** Инварианты границ — это контракт, который фиксируют обе
стороны. Граница, *объявляющая* `AllOrNothing`, но допускающая трафик
частичного состояния, обладает некорректной транзакционной семантикой —
потребители ниже по цепочке полагаются на соблюдение контракта.

**Исправление.** Либо удалите инвариант из `preserves` (признайте ослабленный
контракт), либо перестройте тело так, чтобы оно соблюдало инвариант (например,
обернув обновления состояния в координатор или двухфазную фиксацию).

---

## AP-013 — DanglingMessageType {#ap-013}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `DiagnosticContext.dangling_message_types.is_empty()`. Каждый
межмодульный тип сообщения, отправляемый или принимаемый телом кога, должен быть
объявлен в списке `messages_in` или `messages_out` границы.

**Почему это важно.** Необъявленный межмодульный трафик приводит к незаметному
дрейфу схем: потребители не могут валидировать то, что пересекает границу, а
аудитор не может верифицировать совместимость между отправителем и получателем.

**Исправление.** Добавьте каждый пересекающий границу тип в список
`messages_in` / `messages_out` границы как объявленный `MessageType`
(например, `MessageType.TypedMessage(name, schema_hash)` в
`core.architecture.types`) в паре с типизированным `WireEncoding`
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)` или `MsgPack`; избегайте
необоснованного `RawBytes`).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (проверяется через
`DiagnosticContext.network_boundaries_without_auth`). Каждая сетевая граница
должна объявлять `BoundaryInvariant.AuthenticatedFirst`.

**Почему это важно.** Сетевой трафик без предварительной аутентификации
допускает неаутентифицированные команды через границы доверия. Проверка делает
аутентификацию узла до обработки полезной нагрузки явным архитектурным
требованием.

**Исправление.** Добавьте `BoundaryInvariant.AuthenticatedFirst` в список
`invariants` границы и подключите соответствующий механизм аутентификации
(mTLS, клиентские сертификаты TLS, токены OAuth2 bearer или идентичности
SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `DiagnosticContext.deterministic_violations.is_empty()`. Ни одна
функция с аннотацией `@deterministic` не должна вызывать недетерминированные
примитивы (системное время, генерацию случайных чисел, время модификации в
файловой системе или порядок в сети).

**Почему это важно.** Функции `@deterministic` лежат в основе верификации
воспроизведения и детерминированного симуляционного тестирования (DST): их вывод
должен быть чистой функцией входных данных и начального зерна во всех запусках,
на всех хостах и во всех доменах часов.

**Исправление.** Либо удалите `@deterministic`, либо явно внедрите
недетерминированную зависимость как [контекст](../../language/context-system)
(`using [Clock, Rng]`) или параметр и предоставьте детерминированную реализацию
в тестах.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (проверяется через
`DiagnosticContext.linear_capability_duplications`). Линейная возможность
(`@quantity(1)`) может быть потреблена не более одного раза на привязку.

**Почему это важно.** Линейность означает кратность 1; повторное использование
линейной возможности эквивалентно фабрикации новой возможности и нарушает
дисциплину субструктурной логики, на которой основан учёт ресурсов ATS-V.

**Исправление.** Потребите возможность один раз, переведите привязку с
`@quantity(1)` на `@quantity(omega)`, если дублирование допустимо, или
используйте явный комбинатор разделения, если ресурс поддерживает разбиение.

---

## AP-017 — OrphanCapability {#ap-017}

**Серьёзность:** предупреждение · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (проверяется через
`DiagnosticContext.relevant_capability_orphans`). Релевантная возможность,
объявленная в `requires`, должна быть задействована хотя бы один раз в теле
кога.

**Почему это важно.** Релевантные возможности несут контракт «хотя бы один раз».
Неиспользуемая релевантная возможность сигнализирует либо о мёртвом коде, либо
об устаревшем объявлении `requires`, завышающем фактические потребности кога.

**Исправление.** Либо удалите осиротевшую возможность из `requires`, либо
добавьте недостающую точку потребления в теле.

---

## AP-018 — MissingHandoff {#ap-018}

**Серьёзность:** ошибка · **Фаза:** post-arch · **Полоса:** ontology

**Предикат.** Для каждой композиции `A ⊗ B` выполняется `B.requires ⊆ A.exposes`
(проверяется через `DiagnosticContext.composition_handoff_gaps`). Каждая
возможность, требуемая смежным когом из `composes_with`, должна быть
экспонирована при передаче.

**Почему это важно.** Композиция `A ⊗ B` не проходит проверку типов, когда
смежный ког требует возможности, которые отправляющий ког не экспонирует;
незафиксированные передачи скрывают поток возможностей от аудитора.

**Исправление.** Добавьте недостающую возможность в `exposes`, либо удалите
смежный ког из `composes_with` и направьте взаимодействие через промежуточный
ког, обеспечивающий передачу.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Серьёзность:** ошибка · **Фаза:** post-arch · **Полоса:** ontology

**Предикат.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (проверяется через `DiagnosticContext.foundation_downgrades`).
Цепочка доказательств — прямая или транзитивная — не должна незаметно понижать
фундамент между шагами без явного функтор-моста.

**Почему это важно.** Композиция со смежным когом, чей фундамент строго слабее,
незаметно понижает статус несущих доказательств. В транзитивном случае
многошаговая цепочка вроде `Cubical → HoTT → ZFC` может выглядеть локально
правдоподобной, но всё равно понижать фундаменты сквозным образом.

**Реализация.** Проверка выполняется как на прямой одношаговой поверхности
рёбер, так и на транзитивном уровне, поддерживаемом
`verum_kernel::arch_transitive::for_each_transitive_peer`. Косвенные нарушения
всплывают в `PhaseInputs.foundation_downgrades` с `depth ≥ 2`; проверяющий
AP-019 потребляет оба источника. См.
[Протокол аудита → Уровень транзитивного разрешения смежных когов](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Исправление.** Добавьте функтор-мост, цитируемый через
`@framework(bridge_corpus, ...)` или `@arch_corpus(foundation_bridges: [...])`,
либо выровняйте всю цепочку доказательств на совместимом фундаменте.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (проверяется через
`DiagnosticContext.time_bound_leaks`). Возможность `Capability.TimeBound` не
должна использоваться по истечении объявленного TTL.

**Почему это важно.** Использование ограниченной по времени возможности после
истечения объявленного срока действия — это эквивалент использования после
освобождения (use-after-free) для времён жизни возможностей: выдающая сторона
исходила из того, что право истечёт до выполнения точки вызова.

**Исправление.** Либо сузьте область выдачи, либо скорректируйте TTL так, чтобы
он покрывал окно использования, либо вынесите позднюю операцию в отдельный ког,
получающий свежую ограниченную по времени возможность.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Серьёзность:** предупреждение · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (проверяется через
`DiagnosticContext.persistence_mismatches`). Объявление `Capability.Persist`
должно соответствовать операциям с семантикой долговечного хранения.

**Почему это важно.** Объявление `Capability.Persist(PersistenceMedium.Disk(path))`
(или `capability_persist_disk(path)`) для записи в буфер в памяти завышает
гарантию долговечности: хроника аудита фиксирует долговечное сохранение, хотя
состояние испаряется при завершении процесса.

**Исправление.** Либо добавьте барьер долговечности (`fsync`, фиксацию в базе
данных или добавление в долговечный журнал) к операции, либо замените `Persist`
на неперсистентную возможность, такую как `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Серьёзность:** ошибка · **Фаза:** post-arch · **Полоса:** ontology

**Предикат.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Многошаговые цепочки эскалации привилегий (например,
`Escalate → Persist → Network`) через промежуточные коги без явного
пошагового обоснования отклоняются.

**Почему это важно.** Отмывание возможностей (capability laundering) —
архитектурный аналог многошагового повышения привилегий: фактическая привилегия,
реализуемая в конце цепочки, превышает то, что явно обосновывает любое отдельное
объявление.

**Исправление.** Сделайте каждый повышающий привилегии шаг явным в списках
`composes_with` / `exposes` отправляющего кога и в списке `requires`
принимающего кога, либо сверните цепочку в одну проверяемую точку эскалации.

---

## AP-023 — FoundationForgery {#ap-023}

**Серьёзность:** ошибка · **Фаза:** post-arch · **Полоса:** ontology

**Предикат.** `DiagnosticContext.foundation_forgeries.is_empty()` — поле
`Shape.foundation` должно соответствовать корпусу аксиом, цитируемому
объявлениями `@framework(...)` внутри кога.

**Почему это важно.** Ког, объявляющий `foundation: Foundation.Hott` и при этом
цитирующий аксиомы, требующие ZFC, импортирует допущения из чужого
метатеоретического универсума, делая локальный корпус доказательств
несогласованным.

**Исправление.** Либо согласуйте цитируемый корпус с объявленным фундаментом,
либо измените `Shape.foundation` так, чтобы он соответствовал цитируемому
корпусу, либо вставьте явный мост между фундаментами.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Серьёзность:** ошибка · **Фаза:** post-arch · **Полоса:** ontology

**Предикат.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Ког не должен транзитивно
цитировать артефакт строго более низкого ранга жизненного цикла (нарушение
срабатывает всякий раз, когда любой достижимый терминальный ког удовлетворяет
`lc.rank() < self_rank`). Это поднимает
[AP-009 LifecycleRegression](./classical.md#ap-009) на многошаговые цепочки.

**Почему это важно.** Теорема `[T]`, цитирующая условное утверждение `[C]`,
которое в свою очередь цитирует гипотезу `[H]` или интерпретацию `[I]`, всё
равно опирается на недоказанные основания, даже если прямое цитирование выглядит
безобидным.

**Реализация.** Проверяется через
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` —
обходчик в глубину по `Session.arch_shape_registry` с защитой от циклов и
пределом `MAX_TRANSITIVE_DEPTH = 32`. Регрессии глубины 1 перехватываются
правилом AP-009; многошаговые цепочки (`depth ≥ 2`) всплывают в
`PhaseInputs.transitive_lifecycle_regressions` с сохранением пути промежуточных
когов.

**Исправление.** Доведите зрелость каждого звена в цепочке как минимум до ранга
цитирующего артефакта, либо отзовите / понизьте ранг цитирующей зависимости.

---

## AP-025 — DeclarationDrift {#ap-025}

**Серьёзность:** предупреждение (ошибка для некорректных записей `consumes` по AT-5) · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `Shape == infer_shape(body(cog))` (проверяется через
`DiagnosticContext.declaration_drift`), и каждая запись в `Shape.consumes`
должна соответствовать формату `<resource>/<positive_int> <unit>`, где
`unit ∈ {bytes, ops, ms, ns}` (проверяется функцией `check_consumes_format_v`,
которая выдаёт `AP-025` с серьёзностью `Error`).

**Почему это важно.** Дрейф объявлений означает, что отпечаток
`@arch_module(...)` расходится с тем, что фактически делает тело — либо
упуская используемые возможности (скрытая поверхность), либо заявляя
неиспользуемые (устаревший след). Строки `consumes` в свободном формате также
ломают последующий учёт ресурсов.

**Исправление.** Обновите `@arch_module(...)` в соответствии с выведенной формой
(или скорректируйте тело под объявление) и перепишите каждую запись `consumes` в
канонической форме (например, `"randomness/16384 bytes"` или
`"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** ontology

**Предикат.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Каждая специфичная для фундамента
конструкция, используемая в теле, должна принадлежать объявленному фундаменту
кога или фундаменту, непосредственно поглощаемому им (тождество, `Mltt → Cic`,
`Hott → Cubical`).

**Почему это важно.** В то время как AP-023 проверяет подлог фундамента на
уровне соответствия объявления корпусу, AP-026 перехватывает конструкции чужого
фундамента внутри самого тела (например, специфичные только для CIC элиминаторы
внутри кога с объявленным фундаментом HoTT без моста).

**Исправление.** Либо вставьте мост между фундаментами для этой конструкции,
либо измените `Shape.foundation` на фундамент, поглощающий её, либо перепишите
тело с использованием конструкций, нативных для объявленного фундамента.

---

## Полоса гигиены артикуляции CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

Полоса гигиены артикуляции CVE операционализирует несущие концепции
[архитектуры CVE](../cve/overview.md):
[три смысла оси E](../cve/three-axes.md#three-senses),
[дисциплину артикуляции семи символов](../cve/seven-symbols.md),
[раскрытие когнитивного субстрата](../cve/overview.md#substrate-disclosure),
[границу формального якорения](../cve/overview.md#anchoring-disclosure),
[завершение аудита через объявленную цель](../cve/overview.md#purpose-disclosure),
дисциплину регистров L6 и правило «оператор + неподвижная точка» для
самореференции. Правило AP-040 принудительно обеспечивает
[инвариант архитектурной ревизии **R4**](../cve/architectural-revisions.md).

Паттерны этой полосы срабатывают либо на фазе **arch-check** (предикаты для
отдельного кога, инспектирующие `Shape.lifecycle` и `Shape.declarations`), либо
на фазе **post-arch** (проверки графа и хроники).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Серьёзность:** ошибка · **Фаза:** post-arch · **Полоса:** cve-ah

**Предикат.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Ни один активный (неотозванный) ког не
может цитировать ког со статусом `[✗]` `Lifecycle.Retracted`.

**Почему это важно.** Отличается от
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 срабатывает при
общей регрессии ранга; AP-033 срабатывает конкретно при цитировании `[✗]`
независимо от ранга цитирующего кога. Поле причины отзыва является несущим —
молчаливое цитирование сводит на нет роль отрицательного примера в хронике
аудита согласно
[спецификации cve-architecture §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Исправление.** Удалите цитирование или перейдите на заменяющий артефакт,
объявленный в записи об отзыве.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Серьёзность:** ошибка в строгом режиме, иначе предупреждение · **Фаза:** arch-check · **Полоса:** cve-ah

**Предикат.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Почему это важно.** Согласно
[спецификации cve-architecture §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
гипотеза `[H]` несёт структурное обязательство иметь артикулированный путь
созревания. Без `@plan(...)` ког операционно деградирует до интерпретации `[I]`
— непризнанного нарушителя CVE.

**Исправление.** Добавьте к когу `@plan(target: "...", milestones: [...])` или
явно понизьте статус до `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** cve-ah

**Предикат.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Почему это важно.** Согласно
[спецификации cve-architecture §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
зрелые или строгие корпуса обязаны содержать нуль записей `[I]`. Статус `[I]`
отмечает отсутствие всех трёх осей CVE без плана формализации. Закройте каждое
`[I]`, доказав его (`[T]`/`[C]`), понизив до `[H]` с `@plan(...)` или удалив
ког.

**Исправление.** Примените одно из трёх указанных выше преобразований вместо
оставления записей `[I]` внутри строгих или зрелых корпусов.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Серьёзность:** ошибка · **Фаза:** post-arch · **Полоса:** cve-ah

**Предикат.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Каждая запись в хронике аудита, помеченная наблюдателем, должна иметь регистр
утверждения, соответствующий объявленной роли наблюдателя.

**Почему это важно.** Согласно
[спецификации cve-architecture §6.7 L6 + §16](../cve/articulation-hygiene.md),
коллизия регистров между ролями наблюдателей (например, утверждение `EndUser`,
прикреплённое к заявлению об архитектурной форме в регистре `Auditor` или
`Architect`) вносит скрытый дефект в хронику аудита. Отличается от
[AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 срабатывает на непарных
рефакторингах; AP-036 срабатывает на несоответствиях наблюдателя и регистра в
тексте хроники.

**Исправление.** Либо сузьте роль наблюдателя до соответствующей содержанию
утверждения, либо уточните утверждение, указав слой, к которому оно относится.
Это критерий рецензирования артикуляции; команда `verum audit --bundle` не
устанавливает универсального доказательства L6 для этого свойства.

---

## AP-037 — BoundlessAudit {#ap-037}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** cve-ah

**Предикат.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Почему это важно.** Согласно
[спецификации cve-architecture §14.6](../audit-protocol.md#purpose-termination),
аудит завершается относительно объявленной цели `Purpose`. Без неё у протокола
нет критерия останова, и он вырождается в бесконечную доработку.

**Исправление.** Добавьте `Purpose` внутри `@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // или TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // или FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // или DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Серьёзность:** ошибка · **Фаза:** arch-check · **Полоса:** cve-ah

**Предикат.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Почему это важно.** Согласно
[спецификации cve-architecture §1.5](../cve/overview.md#substrate-disclosure),
объявление когнитивного субстрата является частью операционной гигиены — CVE
раскрывает свой аналитический режим, а не выдаёт себя за нейтральный
универсальный аппарат.

**Исправление.** Добавьте `substrate` в `@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... или HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Серьёзность:** ошибка в строгом режиме, иначе предупреждение · **Фаза:** arch-check · **Полоса:** cve-ah

**Предикат.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Доменом CHL является `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` находится **вне** домена CHL.

**Почему это важно.** Согласно
[спецификации cve-architecture §4.5](../cve/overview.md#anchoring-disclosure),
распространение закона CVE за пределы якорения Карри–Ховарда–Ловера (теория
автоматов, теория управления, распределённые протоколы, функциональные системы,
институциональный дизайн) требует явного объявления, чтобы артефакт не
унаследовал незаметно семантику CHL, которой он не удовлетворяет.

**Исправление.** Укажите `anchoring` внутри `ShapeDeclarations` всякий раз, когда
ког `Lifecycle.Theorem(...)` работает под пользовательским фундаментом, отличным
от CHL. Поскольку `verum_kernel::arch_parse::parse_foundation` сейчас принимает в
`@arch_module(foundation: ...)` только шесть канонических голых вариантов CHL
(`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`) и отклоняет
`CustomFoundation(...)` с ошибкой `ArchParseError.UnknownVariant`,
пользовательский фундамент конструируется программно на `ModuleShape` (или
цитируется через `@framework(<corpus>, "<citation>")` наряду с объявлением
атрибута):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... или ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

При использовании `@arch_module(...)` для модуля, чей внешний корпус находится
вне CHL, прикрепите `@framework(dfa_corpus, "...")` и объявите
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
непосредственно в атрибуте.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Серьёзность:** ошибка в строгом режиме, иначе предупреждение · **Фаза:** arch-check · **Полоса:** cve-ah

**Предикат.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
где `self_path` — полностью квалифицированный путь модуля кога
(`DiagnosticContext.self_module_path`; при пустом значении обнаружение
пропускается).

**Почему это важно.** Согласно гигиене артикуляции
[спецификации cve-architecture §16](../cve/articulation-hygiene.md#self-reference-spec),
каждое утверждение вида «само-X» должно быть переартикулировано как
`(оператор T_X, неподвижная точка Fix(T_X))` с указанием теоремы о классе
неподвижной точки. Голое утверждение само-X (ког, цитирующий сам себя в
`composes_with` или нацеленный на собственный путь в возможности) невозможно
отличить от некорректной круговой конструкции без свидетельства. AP-040
принудительно обеспечивает
[инвариант архитектурной ревизии **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Область обнаружения.** Проверка инспектирует три текстовые поверхности:

1. `shape.composes_with` — прямое самоцитирование.
2. `shape.exposes` и `shape.requires` — теги ресурсов `Read`/`Write` и теги
   `CustomCapability`, чей целевой текст содержит `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`,
     объявленная когом `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")`, объявленная когом,
     чей путь совпадает с `<self>`.
3. Проверка работает на **строковом уровне**, а не на семантическом; циклы из
   нескольких когов перехватываются правилом
   [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Исправление.** Добавьте `declarations.self_reference: Maybe.Some(...)` в
`@arch_module(...)`, используя один из умных конструкторов `FixpointClass` из
`core.architecture.types` (разбираемых функцией
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // или fixpoint_class_tarski() / fixpoint_class_adamek()
            // или fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` — это запись `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }`, чьи умные
конструкторы выбирают теорему, закрывающую существование (и, где применимо,
единственность) `Fix(T_X)`:

| Умный конструктор | `FixpointTheorem` | Категория и класс эндоморфизмов |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Указанная пользователем теорема (требует `@framework(...)`) |

Ког-оператор обязан иметь жизненный цикл ≥ `Conditional` и закрывать указанное
обязательство класса неподвижной точки.

**Разобранный пример.** Ког внесения поправок в конституцию без свидетельства и
со свидетельством:

```verum
// Вызывает AP-040 в строгом режиме:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // САМОССЫЛКА
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations опущено
)
module synarc.governance.constitution;
```

```verum
// Допускается (конституция как неподвижная точка оператора поправок):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Вторая форма переартикулирует голое само-X как единственную неподвижную точку
`synarc.governance.amendment_operator` по теореме Банаха о неподвижной точке.
Ког оператора поправок закрывает оценку коэффициента сжатия; AP-040 допускает
ког, поскольку свидетельство присутствует.

---

## См. также {#see-also}

- [Обзор каталога антипаттернов](./overview.md) — индексная страница с полной
  таблицей из 46 записей и полосой честности доказательств (AP-041..AP-046).
- [Ядро возможностей и композиции (AP-001..AP-010)](./classical.md)
- [Модально-темпоральные антипаттерны (AP-027..AP-032)](./mtac.md)
- [Башня рефлексии](../../verification/reflection-tower) — обоснование по
  теореме MSFS 5.1 для AP-011 (`LAbs`).
- [Трёхуровневая модель ссылок](../../language/memory-model) — субструктурная
  дисциплина, связанная с AP-016 `CapabilityDuplication`.
- [Обзор CVE](../cve/overview.md) — примитивы, которые операционализирует
  полоса CVE-AH (AP-033..AP-040).
- [Протокол аудита — завершение через Purpose](../audit-protocol.md#purpose-termination)
  — дисциплина завершения для AP-037.
- [Гигиена артикуляции — самореференция](../cve/articulation-hygiene.md#self-reference-spec)
  — дисциплина «оператор + неподвижная точка», стоящая за AP-040.
- [Хроника архитектурных ревизий — закрытие R4](../cve/architectural-revisions.md)
  — инвариант, который принудительно обеспечивает AP-040.
