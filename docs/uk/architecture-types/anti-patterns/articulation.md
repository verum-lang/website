---
sidebar_position: 3
title: "Онтологія меж / життєвого циклу / повноважень + гігієна артикуляції CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Антипатерни онтології меж, життєвого циклу та повноважень (AP-011..AP-026) разом зі смугою гігієни артикуляції CVE (AP-033..AP-040): допустимість страт, інваріанти меж, оголошення повідомлень, автентифікація, детермінованість, різновиди повноважень, транзитивність життєвого циклу, дрейф оголошень, узгодженість фундаменту та дисципліна артикуляції CVE."
slug: "/uk/docs/architecture-types/anti-patterns/articulation"
locale: "uk"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Онтологія меж / життєвого циклу / повноважень + гігієна артикуляції CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Ця сторінка охоплює **24 антипатерни** з двох смуг:

- **AP-011..AP-026 (16 патернів)** — онтологія меж, життєвого циклу та
  повноважень. Вони охоплюють **онтологію повноважень** (лінійні / афінні /
  релевантні / необмежені різновиди), **дисципліну меж** (оголошення
  повідомлень, автентифікація, інваріанти) та **транзитивність життєвого
  циклу / фундаменту** (транзитивні ланцюжки цитування, розходження між
  оголошенням і тілом, узгодженість фундаменту та вмісту).
- **AP-033..AP-040 (8 патернів)** — гігієна артикуляції CVE. Вони охоплюють
  те, як коги *артикулюють* свій конструктивний / верифіковний / виконуваний
  розряд: використання відкликаних цитувань, гіпотеза без плану дозрівання,
  інтерпретація у зрілому корпусі, підміна спостерігача, безмежний аудит,
  неявний субстрат, надмірне розширення заякорення та самопосилання без
  явного свідка оператора.

Патерни на цій сторінці спрацьовують або на етапі **arch-check** (покогові
предикати над `Shape` та [`DiagnosticContext`](../../reference/glossary)),
або на етапі **post-arch** (транзитивні предикати, які обходять граф когів).

Кожен запис перефразовує предикат, що примусово перевіряється у
`crates/verum_kernel/src/arch_anti_pattern.rs`. Повний покажчик каталогу з
46 патернів див. в [Огляді антипатернів](./overview.md) та
[Покажчику каталогу](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `Shape.stratum ≠ MsfsStratum.LAbs`. Ког, що оголошує
`stratum: MsfsStratum.LAbs`, порушує AFN-T α (Теорема 5.1 MSFS): страта
абсолютного фундаменту за побудовою є рівномірно порожньою.

**Чому це важливо.** `LAbs` в ієрархії MSFS є маркером «поза ієрархією»;
ког, який *заявляє* належність до `LAbs`, стверджує те, що спростовує
AFN-T α. Перевірка захищає
[вежу рефлексії](../../verification/reflection-tower) від тихого
пошкодження страт.

**Виправлення.** Змініть страту на одну з `{LFnd, LCls, LClsTop}`
відповідно до фактичного положення кога у просторі модулів.

---

## AP-012 — InvariantViolation {#ap-012}

**Серйозність:** error · **Фаза:** post-arch · **Смуга:** ontology

**Предикат.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Кожен
оголошений `BoundaryInvariant` (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `CustomInvariant(Text)`) у `preserves` мусить
зберігатися реалізацією кога.

**Чому це важливо.** Інваріанти меж — це контракт, яким скріплюються дві
сторони. Межа, що *оголошує* `AllOrNothing`, але пропускає трафік
часткових станів, має некоректну транзакційну семантику — споживачі нижче
за потоком покладаються на дотримання цього контракту.

**Виправлення.** Або приберіть інваріант із `preserves` (визнайте
послаблений контракт), або переструктуруйте тіло для його дотримання
(наприклад, обгорнувши оновлення стану в координатор або двофазну фіксацію).

---

## AP-013 — DanglingMessageType {#ap-013}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `DiagnosticContext.dangling_message_types.is_empty()`.
Кожен міжмодульний тип повідомлень, який надсилає або отримує тіло кога,
мусить бути оголошений у списку `messages_in` або `messages_out` межі.

**Чому це важливо.** Неоголошений міжмодульний трафік спричиняє тихий
дрейф схеми: споживачі не можуть провалідувати те, що перетинає ребро,
а аудитор не може перевірити сумісність між відправником і отримувачем.

**Виправлення.** Додайте кожен тип, що перетинає межу, до списку
`messages_in` / `messages_out` межі як оголошений `MessageType`
(наприклад, `MessageType.TypedMessage(name, schema_hash)` у
`core.architecture.types`) у парі з типізованим `WireEncoding`
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)` або `MsgPack`;
уникайте необґрунтованого `RawBytes`).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (перевіряється
через `DiagnosticContext.network_boundaries_without_auth`). Кожна мережева
межа мусить оголошувати `BoundaryInvariant.AuthenticatedFirst`.

**Чому це важливо.** Мережевий трафік без першочергової автентифікації
допускає неавтентифіковані команди через межі довіри. Перевірка робить
автентифікацію вузла до опрацювання корисного навантаження явною
архітектурною вимогою.

**Виправлення.** Додайте `BoundaryInvariant.AuthenticatedFirst` до списку
`invariants` межі та під'єднайте відповідний механізм автентифікації
(mTLS, клієнтські сертифікати TLS, bearer-токени OAuth2 або ідентичності
SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `DiagnosticContext.deterministic_violations.is_empty()`.
Кожна функція, анотована `@deterministic`, не повинна викликати
недетерміновані примітиви (системний час, генерацію випадкових чисел,
час модифікації файлової системи або порядок мережевих подій).

**Чому це важливо.** Функції `@deterministic` лежать в основі верифікації
повторного відтворення та детермінованого симуляційного тестування (DST):
їхній результат мусить бути чистою функцією вхідних даних і початкового
зерна (seed) між запусками, вузлами та часовими доменами.

**Виправлення.** Або приберіть `@deterministic`, або явно впровадьте
недетерміновану залежність як [контекст](../../language/context-system)
(`using [Clock, Rng]`) чи параметр і підставте детерміновану реалізацію
в тестах.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (перевіряється через
`DiagnosticContext.linear_capability_duplications`). Лінійне повноваження
(`@quantity(1)`) може бути спожите щонайбільше один раз на кожне зв'язування.

**Чому це важливо.** Лінійність означає кратність 1; дворазове використання
лінійного повноваження рівнозначне фабрикації нового повноваження й порушує
субструктурно-логічну дисципліну, на якій ґрунтується облік ресурсів ATS-V.

**Виправлення.** Спожийте повноваження один раз, підвищте зв'язування з
`@quantity(1)` до `@quantity(omega)`, якщо дублювання прийнятне, або
використайте явний комбінатор розділення, якщо ресурс підтримує розбиття.

---

## AP-017 — OrphanCapability {#ap-017}

**Серйозність:** warning · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (перевіряється через
`DiagnosticContext.relevant_capability_orphans`). Релевантне повноваження,
оголошене в `requires`, мусить використовуватися принаймні один раз у тілі
кога.

**Чому це важливо.** Релевантні повноваження несуть контракт «принаймні
один раз». Невикористане релевантне повноваження сигналізує або про мертвий
код, або про застаріле оголошення `requires`, яке завищує реальні потреби
кога.

**Виправлення.** Або приберіть покинуте повноваження з `requires`, або
додайте відсутнє місце споживання в тілі.

---

## AP-018 — MissingHandoff {#ap-018}

**Серйозність:** error · **Фаза:** post-arch · **Смуга:** ontology

**Предикат.** Для кожної композиції `A ⊗ B`, `B.requires ⊆ A.exposes`
(перевіряється через `DiagnosticContext.composition_handoff_gaps`). Кожне
повноваження, якого вимагає суміжний ког у `composes_with`, мусить бути
відкрите в передачі (handoff).

**Чому це важливо.** Композиція `A ⊗ B` не може пройти перевірку типів,
коли суміжний ког вимагає повноважень, яких ког-відправник не відкриває;
незафіксовані передачі приховують потік повноважень від аудитора.

**Виправлення.** Додайте відсутнє повноваження до `exposes`, або приберіть
суміжний ког із `composes_with` і спрямуйте взаємодію через проміжний ког,
який забезпечує передачу.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Серйозність:** error · **Фаза:** post-arch · **Смуга:** ontology

**Предикат.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (перевіряється через
`DiagnosticContext.foundation_downgrades`). Ланцюжок доведень — прямий або
транзитивний — не повинен мовчки понижувати фундамент між кроками без
явного функтора-моста.

**Чому це важливо.** Композиція із суміжним когом, чий фундамент строго
слабший, мовчки понижує опорні доведення. У транзитивному випадку
багатокроковий ланцюжок на кшталт `Cubical → HoTT → ZFC` може виглядати
локально правдоподібним, водночас знижуючи фундамент наскрізно.

**Реалізація.** Перевірка працює як на поверхні прямих однокрокових ребер,
так і на транзитивному рівні, реалізованому через
`verum_kernel::arch_transitive::for_each_transitive_peer`. Непрямі
порушення потрапляють у `PhaseInputs.foundation_downgrades` із `depth ≥ 2`;
перевірник AP-019 споживає обидва джерела. Див.
[Протокол аудиту → Транзитивний рівень розв'язання вузлів](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Виправлення.** Додайте функтор-міст, процитований через
`@framework(bridge_corpus, ...)` або `@arch_corpus(foundation_bridges: [...])`,
або вирівняйте весь ланцюжок доведень на сумісний фундамент.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (перевіряється через
`DiagnosticContext.time_bound_leaks`). Повноваження `Capability.TimeBound`
не повинне використовуватися після оголошеного TTL.

**Чому це важливо.** Використання обмеженого в часі повноваження після
закінчення його оголошеного строку дії є еквівалентом use-after-free у
термінах часу життя повноважень: видавець припускав, що право спливе до
виконання місця виклику.

**Виправлення.** Або звузьте область дії видачі, або скоригуйте TTL так,
щоб він покривав вікно використання, або винесіть пізню операцію в окремий
ког, який отримує нове обмежене в часі повноваження.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Серйозність:** warning · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (перевіряється через
`DiagnosticContext.persistence_mismatches`). Оголошення `Capability.Persist`
мусить відповідати операціям із довготривалою (durable) семантикою.

**Чому це важливо.** Оголошення `Capability.Persist(PersistenceMedium.Disk(path))`
(або `capability_persist_disk(path)`) для запису в буфер у пам'яті завищує
гарантію довговічності: хроніка аудиту фіксує довготривале збереження,
хоча стан зникає при завершенні процесу.

**Виправлення.** Або додайте до операції бар'єр довговічності (fsync,
фіксація в базі даних або запис у довготривалий журнал), або замініть
`Persist` на недовготривале повноваження на кшталт `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Серйозність:** error · **Фаза:** post-arch · **Смуга:** ontology

**Предикат.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Багатокрокові ланцюжки підвищення привілеїв (на кшталт
`Escalate → Persist → Network`) через проміжні коги без явного
обґрунтування на кожному кроці відхиляються.

**Чому це важливо.** «Відмивання» повноважень — це архітектурний аналог
багатокрокового підвищення привілеїв: фактичні привілеї, що застосовуються
наприкінці ланцюжка, перевищують те, що явно обґрунтовує будь-яке окреме
оголошення.

**Виправлення.** Зробіть кожен крок, що підвищує привілеї, явним у списках
`composes_with` / `exposes` кога-відправника та списку `requires`
кога-отримувача, або згорніть ланцюжок в єдине місце підвищення привілеїв,
придатне для перевірки.

---

## AP-023 — FoundationForgery {#ap-023}

**Серйозність:** error · **Фаза:** post-arch · **Смуга:** ontology

**Предикат.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` мусить відповідати корпусу аксіом, цитованому
оголошеннями `@framework(...)` усередині кога.

**Чому це важливо.** Ког, що оголошує `foundation: Foundation.Hott`, але
цитує аксіоми, які потребують ZFC, імпортує припущення з хибного
метатеоретичного універсуму, роблячи локальний корпус доведень
суперечливим.

**Виправлення.** Або узгодьте цитований корпус із заявленим фундаментом,
або змініть `Shape.foundation` відповідно до цитованого корпусу, або
вставте явний міст фундаментів.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Серйозність:** error · **Фаза:** post-arch · **Смуга:** ontology

**Предикат.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Ког не повинен транзитивно
цитувати артефакт строго нижчого рангу життєвого циклу (порушення
спрацьовує щоразу, коли будь-який досяжний кінцевий ког задовольняє
`lc.rank() < self_rank`). Це підносить
[AP-009 LifecycleRegression](./classical.md#ap-009) на багатокрокові
ланцюжки.

**Чому це важливо.** Теорема `[T]`, що цитує умовне твердження `[C]`, яке
своєю чергою цитує гіпотезу `[H]` або інтерпретацію `[I]`, усе одно
спирається на недоведені основи, навіть якщо пряме цитування виглядає
нешкідливим.

**Реалізація.** Перевіряється через
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`
— обхід у глибину поверх `Session.arch_shape_registry` із запобіганням
циклам і `MAX_TRANSITIVE_DEPTH = 32`. Регресії глибини 1 перехоплює AP-009;
багатокрокові ланцюжки (`depth ≥ 2`) потрапляють у
`PhaseInputs.transitive_lifecycle_regressions` зі збереженням шляху
проміжних когів.

**Виправлення.** Доведіть кожну ланку в ланцюжку щонайменше до рангу
цитуючого артефакту або відкличте / понизьте залежність, що цитується.

---

## AP-025 — DeclarationDrift {#ap-025}

**Серйозність:** warning (error для некоректно сформованих записів `consumes` за AT-5) · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `Shape == infer_shape(body(cog))` (перевіряється через
`DiagnosticContext.declaration_drift`), і кожен запис у `Shape.consumes`
мусить відповідати `<resource>/<positive_int> <unit>`, де
`unit ∈ {bytes, ops, ms, ns}` (перевіряється `check_consumes_format_v`,
яка видає `AP-025` із серйозністю `Error`).

**Чому це важливо.** Дрейф оголошень означає, що відбиток `@arch_module(...)`
розходиться з тим, що насправді робить тіло — або пропускаючи використані
повноваження (прихована поверхня), або заявляючи невикористані (застарілий
слід). Рядки `consumes` довільного формату також ламають подальший облік
ресурсів.

**Виправлення.** Оновіть `@arch_module(...)` відповідно до виведеної форми
(або скоригуйте тіло відповідно до оголошення) та перепишіть усі записи
`consumes` у канонічній формі (наприклад, `"randomness/16384 bytes"` або
`"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** ontology

**Предикат.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Кожна специфічна для фундаменту
конструкція, використана в тілі, мусить належати до оголошеного фундаменту
кога або такого, що безпосередньо підпорядкований йому (тотожність,
`Mltt → Cic`, `Hott → Cubical`).

**Чому це важливо.** Тоді як AP-023 перевіряє підробку фундаменту на рівні
«оголошення — корпус», AP-026 виявляє конструкції чужого фундаменту
безпосередньо всередині тіла (наприклад, елімінатори, властиві лише CIC,
усередині кога з оголошеним фундаментом HoTT без моста).

**Виправлення.** Або вставте міст фундаментів для конструкції, або змініть
`Shape.foundation` на фундамент, який її охоплює, або перепишіть тіло з
використанням конструкцій, рідних для оголошеного фундаменту.

---

## Смуга гігієни артикуляції CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

Смуга гігієни артикуляції CVE операціоналізує опорні концепції
[CVE-архітектури](../cve/overview.md): [три сенси осі E](../cve/three-axes.md#three-senses),
[дисципліну семисимвольної артикуляції](../cve/seven-symbols.md),
[розкриття когнітивного субстрату](../cve/overview.md#substrate-disclosure),
[межу формального заякорення](../cve/overview.md#anchoring-disclosure),
[завершення аудиту через оголошену мету](../cve/overview.md#purpose-disclosure),
дисципліну регістру L6 та правило «оператор + нерухома точка» для
самопосилання. AP-040 примусово забезпечує
[інваріант архітектурної ревізії **R4**](../cve/architectural-revisions.md).

Патерни цієї смуги спрацьовують або на етапі **arch-check** (покогові
предикати, що аналізують `Shape.lifecycle` та `Shape.declarations`), або на
етапі **post-arch** (перевірки графа й хроніки).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Серйозність:** error · **Фаза:** post-arch · **Смуга:** cve-ah

**Предикат.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Жоден активний (невідкликаний) ког
не може цитувати ког зі статусом `[✗]` `Lifecycle.Retracted`.

**Чому це важливо.** Відмінність від
[AP-009 LifecycleRegression](./classical.md#ap-009): AP-009 спрацьовує на
зниженні рангу загалом; AP-033 спрацьовує конкретно на цитуванні `[✗]`
незалежно від рангу того, хто цитує. Поле причини у відкликанні є опорним —
тихе цитування нівелює роль негативного прикладу у хроніці аудиту згідно зі
[специфікацією cve-architecture §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Виправлення.** Приберіть цитування або перейдіть на артефакт-заміну,
оголошений у записі про відкликання.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Серйозність:** error у суворому режимі, warning в інших випадках · **Фаза:** arch-check · **Смуга:** cve-ah

**Предикат.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Чому це важливо.** Згідно зі
[специфікацією cve-architecture §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
гіпотеза `[H]` несе структурне зобов'язання щодо артикульованого шляху
дозрівання. Без `@plan(...)` ког операційно деградує до інтерпретації
`[I]` — невизнаного порушника CVE.

**Виправлення.** Додайте `@plan(target: "...", milestones: [...])` до кога
або явно понизьте статус до `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** cve-ah

**Предикат.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Чому це важливо.** Згідно зі
[специфікацією cve-architecture §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
зрілі або суворі корпуси повинні містити нуль записів `[I]`. Статус `[I]`
позначає відсутність усіх трьох осей CVE без плану формалізації. Закривайте
кожне `[I]`, доводячи його (`[T]`/`[C]`), понижуючи до `[H]` із `@plan(...)`
або видаляючи ког.

**Виправлення.** Застосуйте одне з трьох наведених вище перетворень замість
того, щоб залишати записи `[I]` у суворих або зрілих корпусах.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Серйозність:** error · **Фаза:** post-arch · **Смуга:** cve-ah

**Предикат.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Кожен позначений спостерігачем запис у хроніці аудиту мусить мати регістр
твердження, що відповідає оголошеній ролі спостерігача.

**Чому це важливо.** Згідно зі
[специфікацією cve-architecture §6.7 L6 + §16](../cve/articulation-hygiene.md),
колізія регістрів між ролями спостерігачів (наприклад, твердження
`EndUser`, прикріплене до заяви про архітектурну форму в регістрі `Auditor`
або `Architect`) вносить тихий дефект у хроніку аудиту. Відмінність від
[AP-029 MissedAdjoint](./mtac.md#ap-029): AP-029 спрацьовує на непарних
рефакторингах; AP-036 спрацьовує на невідповідності спостерігача й регістру
в прозі хроніки.

**Виправлення.** Або звузьте роль спостерігача до тієї, що відповідає
змісту твердження, або уточніть твердження, вказавши рівень, над яким воно
квантифікується. Це критерій рев'ю артикуляції; `verum audit --bundle` не
встановлює універсального доведення L6 для цієї властивості.

---

## AP-037 — BoundlessAudit {#ap-037}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** cve-ah

**Предикат.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Чому це важливо.** Згідно зі
[специфікацією cve-architecture §14.6](../audit-protocol.md#purpose-termination),
аудит завершується відносно оголошеної мети `Purpose`. Без неї протокол не
має критерію зупинки й вироджується в нескінченне шліфування.

**Виправлення.** Додайте `Purpose` усередині `@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // або TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // або FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // або DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** cve-ah

**Предикат.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Чому це важливо.** Згідно зі
[специфікацією cve-architecture §1.5](../cve/overview.md#substrate-disclosure),
оголошення когнітивного субстрату є частиною операційної гігієни — CVE
розкриває свій аналітичний режим замість того, щоб видавати себе за
нейтральний універсальний апарат.

**Виправлення.** Додайте `substrate` до `@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... або HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Серйозність:** error у суворому режимі, warning в інших випадках · **Фаза:** arch-check · **Смуга:** cve-ah

**Предикат.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

Доменом CHL є `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` перебуває **поза** доменом CHL.

**Чому це важливо.** Згідно зі
[специфікацією cve-architecture §4.5](../cve/overview.md#anchoring-disclosure),
поширення закону CVE за межі заякорення Каррі–Говарда–Ловера (теорія
автоматів, теорія керування, розподілені протоколи, функціональні системи,
інституційне проєктування) потребує явного оголошення, щоб артефакт не
успадковував мовчки семантику CHL, якої не задовольняє.

**Виправлення.** Передайте `anchoring` усередині `ShapeDeclarations` щоразу,
коли ког із `Lifecycle.Theorem(...)` працює під не-CHL користувацьким
фундаментом. Оскільки `verum_kernel::arch_parse::parse_foundation` наразі
приймає лише шість канонічних базових варіантів CHL (`ZfcTwoInacc`, `Hott`,
`Cubical`, `Cic`, `Mltt`, `Eff`) в `@arch_module(foundation: ...)` і відхиляє
`CustomFoundation(...)` з помилкою `ArchParseError.UnknownVariant`,
користувацький фундамент конструюється програмно на `ModuleShape` (або
цитується через `@framework(<corpus>, "<citation>")` поруч із оголошенням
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
            // ... або ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

При використанні `@arch_module(...)` на модулі, зовнішній корпус якого лежить
поза CHL, додавайте `@framework(dfa_corpus, "...")` та оголошуйте
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
безпосередньо в атрибуті.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Серйозність:** error у суворому режимі, warning в інших випадках · **Фаза:** arch-check · **Смуга:** cve-ah

**Предикат.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
де `self_path` — повний кваліфікований шлях модуля кога
(`DiagnosticContext.self_module_path`; виявлення пропускається, якщо він
порожній).

**Чому це важливо.** Згідно з гігієною артикуляції
[специфікації cve-architecture §16](../cve/articulation-hygiene.md#self-reference-spec),
кожне твердження типу self-X мусить бути переартикульоване як
`(operator T_X, fixed point Fix(T_X))` із цитованою теоремою класу
нерухомих точок. Голе твердження self-X (ког, що цитує сам себе в
`composes_with` або націлюється на власний шлях у повноваженні) неможливо
відрізнити від некоректної циклічної конструкції без свідка. AP-040
примусово забезпечує
[інваріант архітектурної ревізії **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Обсяг виявлення.** Перевірка аналізує три текстові поверхні:

1. `shape.composes_with` — пряме самоцитування.
2. `shape.exposes` та `shape.requires` — теги ресурсів `Read`/`Write`
   і теги `CustomCapability`, чий текст цілі містить `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`,
     оголошене когом `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")`, оголошене
     когом, чий шлях збігається з `<self>`.
3. Перевірка є **рядковою**, а не семантичною; цикли з кількох когів
   перехоплює [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Виправлення.** Додайте `declarations.self_reference: Maybe.Some(...)` до
`@arch_module(...)`, використовуючи один із розумних конструкторів
`FixpointClass` із `core.architecture.types` (розбирається через
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // або fixpoint_class_tarski() / fixpoint_class_adamek()
            // або fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` — це запис `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }`, розумні
конструктори якого обирають теорему, що розряджає існування (і, де
застосовно, єдиність) `Fix(T_X)`:

| Розумний конструктор | `FixpointTheorem` | Категорія та клас ендоморфізмів |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Теорема, вказана користувачем (вимагає `@framework(...)`) |

Ког-оператор мусить мати життєвий цикл ≥ `Conditional` і розряджати
цитоване зобов'язання класу нерухомої точки.

**Робочий приклад.** Ког внесення змін до конституції без свідка та зі
свідком:

```verum
// Спричиняє AP-040 у суворому режимі:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations пропущено
)
module synarc.governance.constitution;
```

```verum
// Допущено (конституція як нерухома точка оператора внесення змін):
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

Друга форма переартикулює голе self-X як єдину нерухому точку оператора
`synarc.governance.amendment_operator` за теоремою Банаха про нерухому
точку. Ког оператора внесення змін розряджає межу коефіцієнта стиску;
AP-040 допускає ког, оскільки свідок наявний.

---

## Див. також {#see-also}

- [Огляд каталогу антипатернів](./overview.md) — сторінка-покажчик із
  повною таблицею на 46 записів і смугою чесності доведень (AP-041..AP-046).
- [Ядро повноважень і композиції (AP-001..AP-010)](./classical.md)
- [Модально-часові антипатерни (AP-027..AP-032)](./mtac.md)
- [Вежа рефлексії](../../verification/reflection-tower) — обґрунтування
  AP-011 (`LAbs`) за Теоремою 5.1 MSFS.
- [Трирівнева модель посилань](../../language/memory-model) — субструктурна
  дисципліна, пов'язана з AP-016 `CapabilityDuplication`.
- [Огляд CVE](../cve/overview.md) — примітиви, які операціоналізує смуга
  CVE-AH (AP-033..AP-040).
- [Протокол аудиту — завершення через Purpose](../audit-protocol.md#purpose-termination)
  — дисципліна завершення для AP-037.
- [Гігієна артикуляції — самопосилання](../cve/articulation-hygiene.md#self-reference-spec)
  — дисципліна «оператор + нерухома точка», що лежить в основі AP-040.
- [Хроніка архітектурних ревізій — закриття R4](../cve/architectural-revisions.md)
  — інваріант, який примусово забезпечує AP-040.
