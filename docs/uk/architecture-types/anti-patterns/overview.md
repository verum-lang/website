---
sidebar_position: 1
title: "Каталог антипатернів — огляд"
description: "Сорок шість канонічних архітектурних дефектів, які ATS-V виявляє у п'яти смугах: ядро, онтологія, MTAC, гігієна артикуляції CVE та чесність доведень."
slug: "/uk/docs/architecture-types/anti-patterns"
locale: "uk"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Каталог антипатернів — огляд {#anti-pattern-catalog-overview}

Архітектурна система типів для Verum (ATS-V) підтримує **канонічний
каталог із 46 архітектурних дефектів**, кожен із яких зареєстровано як
предикат, що перевіряється у `crates/verum_kernel/src/arch_anti_pattern.rs`
і віддзеркалюється в `core/architecture/anti_patterns.vr`. Ця сторінка
індексує каталог, документує смугу чесності доведень (`AP-041` .. `AP-046`)
і містить посилання на довідкові сторінки окремих смуг.

Замкнений перелік `AntiPatternCode` є єдиним джерелом істини; документація
безпосередньо слідує за каталогом. Каталог є *перелічуваним* через
`verum audit --arch-discharges` і *тільки для доповнення* (append-only):
майбутні версії можуть додавати нові коди, тоді як наявні коди ніколи не
перенумеровуються й не використовуються повторно.

## Діагностика та виправлення порушення `AP-001` {#diagnose-and-fix-ap-001}

Припустімо, `src/fetcher.vr` відкриває вихідне TCP-з'єднання, не оголосивши `Capability.Network` у списку `requires` свого атрибута `@arch_module`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Перевірте модуль:** запустіть `verum arch query --at src/fetcher.vr --json`, щоб порівняти виведену за тілом поверхню повноважень із закріпленим оголошенням `@arch_module(...)`, або запустіть `verum check` / `verum build` (`phase_ats_v`), щоб отримати діагностику компіляції `ATS-V-AP-NNN` (`verum arch check src/fetcher.vr` перевіряє лише узгодженість атрибута `@arch_module(...)`, без виведення повноважень із тіла).
2. **Прочитайте діагностику:** ATS-V повідомляє про **`AP-001` (`CapabilityEscalation`)**, оскільки виведене тіло використовує `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`, якого немає в `requires`.
3. **Виправте одним із двох способів:**
   - **Дозвольте повноваження**, додавши `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` до `requires: [...]` (і `BoundaryInvariant.AuthenticatedFirst` до `preserves: [...]`, якщо перетинається мережева межа, щоб уникнути `AP-014`).
   - **Приберіть ненавмисний виклик** (наприклад, впровадьте контекст імітації лише для читання в тестах), щоб тіло відповідало `requires: []`.
4. **Повторно запустіть** `verum arch query --at src/fetcher.vr --json` і `verum check` (а також `verum audit --arch-discharges` для самоперевірки каталогу/інтринсиків), щоб переконатися у відсутності порушень.

## 1. П'ять смуг {#1-the-four-bands}

Сорок шість патернів поділяються на п'ять смуг відповідно до
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Смуга | Діапазон | Предмет | Сторінка |
|---|---|---|---|
| **Ядро повноважень / композиції** (`Core`) | AP-001 .. AP-010 | Дисципліна повноважень, алгебра композиції, впорядкування життєвого циклу, дрейф фундаменту, змішування регістрів, перетин транзакцій / ресурсів, повнота CVE-замикання | [classical](./classical.md) |
| **Онтологія меж / життєвого циклу / повноважень** (`Base`) | AP-011 .. AP-026 | Допустимість страт, інваріанти меж, оголошення повідомлень, автентифікація, дисципліна `@deterministic`, лінійні / афінні / релевантні різновиди повноважень, контракти довговічності та часу життя, транзитивний життєвий цикл, розходження між оголошенням і тілом, узгодженість фундаменту й вмісту | [ontology](./articulation.md) |
| **Модально-часове архітектурне числення** (`Mtac`) | AP-027 .. AP-032 | Часова стабільність, контрфактична крихкість, спряження рефакторингу, єдиність за універсальною властивістю, здійсненність тригерів еволюції, інваріантність функтора-спостерігача Йонеди | [mtac](./mtac.md) |
| **Гігієна артикуляції CVE** (`CveAh`) | AP-033 .. AP-040 | Операціоналізує примітиви [архітектури CVE](../cve/overview.md): використання відкликаних цитувань, гіпотеза без плану дозрівання, інтерпретація у зрілому корпусі, підміна спостерігача, безмежний аудит, неявний субстрат, надмірне розширення заякорення, самопосилання без оператора + нерухомої точки | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Чесність доведень і протидія обходу перевірок** (`ProofHonesty`) | AP-041 .. AP-046 | Операціоналізує інваріанти чесності доведень: вакуозні контракти, тихі витоки `admit`/`sorry`, голі поля-свідки `bool`, відсутні свідки невакуозності, несертифіковані вбудовані функції/аксіоми, відсутні семантичні негативні контролі | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

Смуги `Core` і `Base` охоплюють дефекти статичної архітектури, розв'язні
за покоговими формами та міжкоговими графами суміжників. Смуга `Mtac`
охоплює модально-часову поверхню (нелінійна часова ґратка, контрфактичні
пари, спряження рефакторингу, спостерігачі Йонеди). Смуга `CveAh`
примусово забезпечує правила розкриття й артикуляції CVE (оголошені
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`, `SelfReferenceWitness`
і гігієна життєвого циклу `[I]` / `[H]` / `[✗]`). Смуга `ProofHonesty`
захищає від вакуозних специфікацій, невідстежених допусків та
нефальсифіковних заяв верифікації.

## 2. Каталог стисло {#2-the-catalog-at-a-glance}

| Код | Назва | Смуга | Чим спричиняється |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | тіло використовує повноваження, не оголошене в явно заданому `requires` |
| AP-002 | CapabilityLeak | core | лінійне / афінне повноваження передано за межі його оголошеної області видимості |
| AP-003 | DependencyCycle | core | граф `composes_with` містить цикл |
| AP-004 | TierMixing | core | ког рівня N викликає несумісний рівень M без моста |
| AP-005 | FoundationDrift | core | композиція когів із несумісними фундаментами без моста |
| AP-006 | RegisterMixing | core | доведення / розряд цитує заборонений регістр |
| AP-007 | TxStraddling | core | афінна транзакція переживає межу `await` без області видимості |
| AP-008 | ResourceStraddling | core | лінійний ресурс (файловий дескриптор, з'єднання з БД) переживає свою область видимості |
| AP-009 | LifecycleRegression | core | пряме цитування деградує до строго нижчого рангу життєвого циклу |
| AP-010 | CveIncomplete | core | ког у суворому режимі або `Lifecycle.Theorem`, у якому бракує осі CVE-замикання |
| AP-011 | AbsoluteBoundaryAttempt | ontology | ког оголошує `MsfsStratum.LAbs` (порушення AFN-T α) |
| AP-012 | InvariantViolation | ontology | оголошений `BoundaryInvariant` у `preserves` не дотримується |
| AP-013 | DanglingMessageType | ontology | міжмодульний тип повідомлення не оголошено в `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | мережева межа без `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | функція `@deterministic` викликає недетерміновані примітиви |
| AP-016 | CapabilityDuplication | ontology | лінійне (`@quantity(1)`) повноваження спожито більше одного разу |
| AP-017 | OrphanCapability | ontology | релевантне повноваження оголошено в `requires`, але жодного разу не використано |
| AP-018 | MissingHandoff | ontology | суміжний ког у `composes_with` вимагає повноваження, відсутнього в `exposes` |
| AP-019 | FoundationDowngrade | ontology | сильний фундамент понижено до слабшого без моста |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` використано після оголошеного TTL |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` оголошено для недовготривалої операції |
| AP-022 | CapabilityLaundering | ontology | багатокроковий ланцюжок підвищення привілеїв (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | оголошений фундамент суперечить цитованому корпусу `@framework` |
| AP-024 | TransitiveLifecycleRegression | ontology | багатокрокове транзитивне цитування досягає нижчого рангу життєвого циклу |
| AP-025 | DeclarationDrift | ontology | оголошена форма `@arch_module` розходиться з виведеною формою (або некоректний `consumes`) |
| AP-026 | FoundationContentMismatch | ontology | тіло коду використовує конструкції з чужого фундаменту без моста |
| AP-027 | TemporalInconsistency | mtac | фундамент дрейфує між вибраними часовими точками |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` пропускає `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | оголошено рефакторинг без його оберненого спряженого аналога |
| AP-030 | UniversalPropertyViolation | mtac | твердження про єдиність за універсальною властивістю без `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | оголошений `ArchEvolution` має порожній тригер або `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | рефакторинг змінює проєкцію канонічного спостерігача або пропускає канонічних спостерігачів |
| AP-033 | RetractedCitationUse | cve-ah | активний ког цитує відкликаний артефакт `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | ког `[H]` `Lifecycle.Hypothesis` без `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` у суворому режимі або у зрілому корпусі |
| AP-036 | ObserverImpersonation | cve-ah | роль спостерігача не збігається з регістром твердження в прозі хроніки |
| AP-037 | BoundlessAudit | cve-ah | ког у суворому режимі без оголошеного критерію завершення `Purpose` |
| AP-038 | ImplicitSubstrate | cve-ah | суворий ког `[T]` `Lifecycle.Theorem` без оголошеного `CognitiveSubstrate` |
| AP-039 | AnchoringOverextension | cve-ah | ког `[T]` під фундаментом поза доменом CHL без оголошеного `FormalAnchoring` |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | самореферентна `Shape` без оголошеного `SelfReferenceWitness` |
| AP-041 | VacuousContract | proof-honesty | контракт, теорема чи аксіома вакуозні (`ensures true`), повторюють засновок (`requires == ensures`) або мають нездійсненні передумови |
| AP-042 | SilentAdmitLeak | proof-honesty | ціль доведення закрито через `admit` / `sorry` без фіксації неповноти доведення |
| AP-043 | BareBoolWitnessField | proof-honesty | голе поле-свідок `Bool` використано замість перевіреного ядром терма доведення |
| AP-044 | MissingNonVacuityWitness | proof-honesty | специфікація або перевірка верифікації не має свідка невакуозності (здійсненності) |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | несертифіковану вбудовану функцію, інтринсик чи аксіому заявлено як повноваження доведення без відтворення ядром |
| AP-046 | MissingNegativeControl | proof-honesty | твердження верифікації або набір тестів не має семантичного негативного контролю, що доводить фальсифіковність |

## Смуга чесності доведень і протидії обходу перевірок (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Патерни `AP-041` .. `AP-046` примусово забезпечують чесність машинної
верифікації в специфікаціях, термах доведень і перевірках верифікації.
Усі шість спрацьовують із серйозністю `Error` під час аналізу
`arch-check` / `ats_v_phase` (див. також
[Аудит чесності доведень](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** proof-honesty

**Предикат.** `DiagnosticContext.vacuous_contracts.is_empty()`. Позначає
контракти, теореми чи аксіоми, чия післяумова тривіально істинна
(`ensures true`, `x == x`, `x - x == 0`), повторює власну передумову
(`requires == ensures`) або припускає нездійсненну передумову
(`requires false`, `P && !P`).

**Виправлення.** Замініть вакуозні клаузи змістовною специфікацією, що
пов'язує вхідні дані, початковий стан і вихідні дані, та перевірте
здійсненність передумови.

### AP-042 — SilentAdmitLeak {#ap-042}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** proof-honesty

**Предикат.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Позначає
зобов'язання доведення, розряджені через `admit` або `sorry` без фіксації
неповноти доведення в результаті верифікації чи поверхні аудиту.

**Виправлення.** Завершіть тіло доведення без `admit`/`sorry` або
переконайтеся, що оцінювач працює з `allow_admits = false` та явно
фіксує незавершені цілі.

### AP-043 — BareBoolWitnessField {#ap-043}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** proof-honesty

**Предикат.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`.
Позначає структури доведень або категорійних свідків, які містять
неперевірені прапорці `Bool` (на кшталт `has_universal_property: Bool`)
замість верифікованих ядром термів доведення.

**Виправлення.** Замініть голі булеві поля-свідки на типізований терм
доведення, що перевіряється ядром, або явно класифікуйте модуль як
`verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** proof-honesty

**Предикат.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Позначає специфікації, передумови або перевірки верифікації, яким бракує
свідка невакуозності, що демонструє сумісну здійсненність їхніх засновків.

**Виправлення.** Надайте конкретну модель або свідка здійсненності, що
показує наявність принаймні одного допустимого екземпляра для заявлених
передумов.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** proof-honesty

**Предикат.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Позначає вбудовані функції, інтринсики ядра або аксіоми фреймворку, на
які спираються як на повноваження доведення без прив'язаної до твердження
верифікації або відтворення ядром.

**Виправлення.** Відтворіть терм доведення через `verum_kernel::verify_full`
або явно зафіксуйте залежність як неверифіковане цитування замість
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Серйозність:** error · **Фаза:** arch-check · **Смуга:** proof-honesty

**Предикат.** `DiagnosticContext.missing_negative_controls.is_empty()`.
Позначає твердження верифікації, перевірники антипатернів або набори
тестів, яким бракує семантичного негативного контролю, що доводить
відхилення некоректних або вакуозних вхідних даних.

**Виправлення.** Поєднайте позитивні контролі з фальсифікувальним тестом
на контрприкладі, який стверджує, що перевірник відхиляє некоректні або
вакуозні вхідні дані.

## 3. Анатомія антипатерну {#3-the-anatomy-of-an-anti-pattern}

Кожен запис у каталозі структурований однаково. Кожен патерн є предикатом
рівня типів-уточнень, а кожна діагностика є структурованим контрприкладом.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Три властивості є опорними:

1. **RFC-код є стабільним.** `ATS-V-AP-001` завжди ідентифікує
   `CapabilityEscalation`. Інструменти, що споживають звіти аудиту, можуть
   покладатися на код як на постійний ідентифікатор.
2. **Предикат є опублікованим.** Кожна перевірка, викликана функцією
   `check_all_anti_patterns`, відповідає зареєстрованому запису в
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Кожен патерн має виконувану пробу (probe).** `verum_kernel::arch_probe`
   поєднує кожен код як із контрприкладом-порушенням (позитивний контроль),
   так і з чистим базовим варіантом за замовчуванням (негативний контроль),
   запобігаючи тихому видаленню перевірника або невибірковому спрацьовуванню.

## 4. Рівні серйозності {#4-severity-levels}

`Severity` визначає три рівні діагностики:

- **Error (Помилка)** — жорстке порушення, що повідомляється як помилка
  компілятора / аудиту.
- **Warning (Попередження)** — неблокувальна діагностика, яку виводять
  компілятор і `verum audit`. Використовується для ескалацій м'якого
  режиму (`AP-001`, `AP-034`, `AP-039`, `AP-040` за `strict: false`) та
  рекомендаційних перевірок (`AP-017`, `AP-021`, `AP-025`, `AP-028`,
  `AP-029`, `AP-031`).
- **Hint (Підказка)** — визначено в `Severity` для низькопріоритетних
  пропозицій (`Error | Warning | Hint`).

Вибір серйозності закодовано в кожній функції `check_*` у
`verum_kernel::arch_anti_pattern`. Чотири перевірки (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) підвищуються з `Warning` до `Error`, коли встановлено
`@arch_module(strict: true)`. `AP-010` (`CveIncomplete`) додатково
класифіковано як невиконане зобов'язання через
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
звичайна компіляція показує його як попередження з тим самим стабільним кодом,
щоб борг доведень не поширювався каскадом на залежні модулі, тоді як
`verum arch check --strict` і `verum audit` трактують його як фатальну помилку.

## 5. Фази {#5-phases}

Патерни спрацьовують у трьох фазах архітектурної перевірки:

- **arch-check** — під час `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, що викликається після розбору
  кожного модуля через `on_module_parsed` і перед кодогенерацією чи
  виконанням), ког за когом. Тут спрацьовують базові перевірки повноважень /
  CVE, перевірки онтології, локальні перевірки CVE-AH і перевірки чесності
  доведень.
- **post-arch** — під час обходу міжкогового реєстру суміжників і
  транзитивного графа залежностей (`AP-003`, `AP-005`, `AP-009`, `AP-012`,
  `AP-018`, `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — на етапі аудиту, коли `verum audit --bundle` опрацьовує
  загальнопроєктні модально-часові вхідні дані (`AP-027` .. `AP-032`
  через поля `verum_kernel::arch_anti_pattern::DiagnosticContext`:
  `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions` та `yoneda_observer_diff`).

## 6. Явні мости та свідки (без тихих приглушень) {#6-suppressions-and-exceptions}

ATS-V не має глобального прапорця приглушення та не має аварійного люка
`@allow(...)`; архітектурні дефекти залишаються спостережуваними у виводі
компілятора та аудиту. Там, де перетин або структурний патерн є навмисним,
автор оголошує відповідний типізований міст або свідка замість приглушення
діагностики:

- **Міжфундаментна композиція** (`AP-005`, `AP-019`, `AP-023`, `AP-026`)
  — оголосіть міст через `@framework(bridge_corpus, ...)` або
  `@arch_corpus(foundation_bridges: [...])`.
- **Міжрівневі виклики** (`AP-004`) — оголосіть
  `@bridge_tier(from: Tier.X, to: Tier.Y)` або перелічіть дозволені рівні
  в `at_tier: Tier.MultiTier([...])`.
- **Навмисне самопосилання** (`AP-040`) — надайте `SelfReferenceWitness`
  усередині `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Поступове впровадження** — не вказуйте `strict: true`, поки приводите
  ког до відповідності, щоб перевірки з підвищенням у суворому режимі
  (`AP-001`, `AP-034`, `AP-039`, `AP-040`) видавали попередження замість
  помилок.

## 7. Зростання каталогу {#7-catalog-growth}

Каталог працює за принципом «тільки доповнення» (append-only):

- Нові патерни додаються за наступним невикористаним RFC-кодом
  (`ATS-V-AP-NNN`).
- Наявні коди ніколи не використовуються повторно; видалення або
  оголошення патерну застарілим потребує циклу застарілості щонайменше у
  два мінорні випуски.
- Додавання коду вимагає оновлення
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, його функції
  `check_*`, його проби в `verum_kernel::arch_probe`,
  `core/architecture/anti_patterns.vr` і тесту міжстороннього узгодження
  `crates/verum_kernel/tests/k_arch_v_alignment.rs` в одному наборі змін.

## 8. Перевірка аудиту {#8-the-audit-gate}

Команда `verum audit --arch-discharges` диспетчеризує інтринсики розряду
ядра ATS-V, перелічує
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` і записує
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Передайте `--format json`, щоб вивести JSON-звіт безпосередньо у stdout.
Команда завершується з ненульовим кодом виходу, якщо будь-який перелічений
інтринсик ядра не вдалося диспетчеризувати.

## 9. Типова серйозність стисло {#9-default-severity-at-a-glance}

У режимі `strict: true` 46 функцій `check_*` у
`crates/verum_kernel/src/arch_anti_pattern.rs` розподіляються так:

| Серйозність | Кількість | Патерни |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, крім некоректного `consumes` за AT-5, який видає `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` визначено в переліку; жодна з 46 стандартних перевірок не видає `Hint` |

За `strict: false` чотири помилки суворого режиму (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) пом'якшуються до `Warning`, а `AP-010` (`CveIncomplete`)
спрацьовує лише тоді, коли `lifecycle` має значення `Lifecycle.Theorem(...)`
(через перевірку замикання AT-2).

## 10. Поверхня на боці Verum {#10-verum-side-surface}

Каталог із 46 патернів відкрито на боці Verum як повноправний тип-сума у
`core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... ще 43 варіанти
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // усі 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // фіксація: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Коги Verum можуть ітерувати `anti_pattern_full_roster()`, щоб будувати
обходи під час виконання. Розмір реєстру зафіксовано тестом
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) та виконуваними пробами в
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` відхиляє
будь-який запис реєстру, який не можна сфальсифікувати).

Супутні типи:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` несе корисне навантаження для подвійної аудиторії —
як людиночитане пояснення, так і машиночитаний RFC-код — що виводиться
фазою ATS-V як структурована діагностика компілятора.

## 11. Стан реалізації {#11-implementation-status}

Кожен код у канонічному 46-патерновому реєстрі має відповідну реалізацію
`pub fn check_*` у `crates/verum_kernel/src/arch_anti_pattern.rs`:

| Код AP | Функція перевірки | Смуга |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Кожна перевірка повертає `Option<AntiPatternViolation>` — `None` означає,
що предикат виконується (порушення відсутнє), а `Some(v)` несе
структуровану діагностику. `check_all_anti_patterns` запускає всі 46
перевірників плюс чотири перевірки замикання проти зловживань і агрегує
порушення. Тест узгодження
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
перевіряє, що кожен варіант у `AntiPatternCode` має відповідну реалізацію
`pub fn check_*`.

## 12. Як підтверджується патерн {#12-how-a-pattern-is-discharged}

Цитування `@kernel_discharge("kernel_arch_…")` викликає пробу ядра для
цього патерну в `verum_kernel::arch_probe`. Ядро виконує канонічний
контрприклад патерну на живому драйвері `check_all_anti_patterns` з обома
контролями:

- контрприклад-порушення мусить бути зарепортований із кодом цього
  патерну, тому видалена, непідключена або вакуозна перевірка зазнає
  невдачі (`CheckerSilent`);
- чистий базовий варіант
  (`verum_kernel::arch::Shape::default_for_unannotated()` із порожнім
  `verum_kernel::arch_anti_pattern::DiagnosticContext`) мусить залишатися без
  зауважень, тому невибіркова перевірка зазнає невдачі
  (`CheckerIndiscriminate`).

Таким чином, усі 46 патернів є окремо фальсифіковними діагностичними
пробами. Вердикт розрізняє *обчислені* діагностичні перевірки та
відтворення формального доведення — див.
[чесність доведень](/uk/docs/verification/proof-honesty#evidence-not-just-a-count)
про те, як види свідчень фіксуються та аудитуються.

### Аксіоми замикання проти зловживань {#adversarial-closure-axioms}

Окрім 46 декларативних патернів, `core.architecture.anti_patterns`
оголошує аксіоми розряду ядра, що закривають відомі вектори атак проти
декларативної поверхні:

- `kernel_arch_capability_ontology_check` (AT-1) — валідація реєстру для
  `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)`
  вимагає повного CVE-замикання незалежно від `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — вердикти
  Йонеда-еквівалентності мусять охоплювати всіх п'ятьох канонічних
  спостерігачів.
- `kernel_arch_consumes_format_check` (AT-5) — записи `consumes` мусять
  відповідати `<resource>/<positive_int> <unit>`.

Смуга гігієни артикуляції CVE (`AP-033` .. `AP-040`) надає окремі кінцеві
точки розряду: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` та
`kernel_arch_self_reference_check`.

Див. [моделювання загроз з боку зловмисника](../red-team.md) для аналізу
векторів атак.

## 13. Перехресні посилання {#13-cross-references}

- [Ядро повноважень / композиції (AP-001 .. AP-010)](./classical.md)
- [Онтологія меж / життєвого циклу / повноважень + гігієна артикуляції CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Модально-часові антипатерни (AP-027 .. AP-032)](./mtac.md)
- [Повний покажчик патернів (AP-001 .. AP-046)](./coherence.md)
- [Аудит чесності доведень](../../verification/proof-honesty.md) —
  синтаксичний аудит тіл доведень і класифікація свідчень.
- [Протокол аудиту](../audit-protocol.md) — запуск перевірок.
- [Моделювання загроз з боку зловмисника](../red-team.md) — вектори атак
  і їхні аксіоми замикання.
- [Поверхня операціоналізації](../operationalisation.md) — каталог
  допоміжних функцій чистих даних, включно з перелічуваною поверхнею
  антипатернів.
- [Міжсторонні тести закріплення](../cross-side-pin.md) — дисципліна
  узгодження ядро ↔ Verum, що фіксує реєстр із 46 патернів.
- [Три ортогональні осі](../orthogonality.md) — чому `AP-001` перехоплює
  інший клас дефектів, ніж система обчислювальних властивостей.
