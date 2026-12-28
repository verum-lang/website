---
sidebar_position: 15
title: "Самозастосування — ATS-V, анотована самою ATS-V"
description: "ATS-V типізує саму себе. Кожен примітив архітектурної системи типів задекларовано у когу Verum, власний ModuleShape якого перевіряється тим самим перевіряльником архітектурних типів."
slug: "/uk/docs/architecture-types/self-application"
locale: "uk"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Самозастосування — ATS-V, анотована самою ATS-V {#self-application-ats-v-annotated-by-ats-v}

Твердження про коректність (soundness) у системі, що класифікує інші, є сильнішим,
коли *система витримує власну класифікацію*. Архітектурна система
типів, яка не може анотувати власні примітиви, є слабшою за
артефакти, якими вона претендує керувати.

ATS-V є **самозастосовною**. Кожен примітив архітектурної
системи типів — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `MsfsStratum` та `CveClosure`, об'єднані
в `ModuleShape` (що віддзеркалює `verum_kernel::arch::Shape` у ядрі) —
задекларований у модулях Verum, чиї власні форми `@arch_module(...)`
перевіряються тим самим перевіряльником архітектурних типів.

Ця сторінка документує самозастосування: який ког декларує
типи ATS-V, що стверджує його форма, як рекурсія заземлюється
без циклічності та що фіксує `verum audit --arch-corpus`.

## 1. Ког, що декларує ATS-V {#1-the-cog-that-declares-ats-v}

Примітиви ATS-V живуть у `core.architecture.types`. Її фактична
декларація `@arch_module(...)` та монтування у `core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` — як і суміжні модулі у `core/architecture/`
(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`,
`adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`) —
декларує себе як `Lifecycle.Definition`, `Foundation.ZfcTwoInacc` і
`MsfsStratum.LFnd` (`anti_patterns` записує `@arch_module(lifecycle = Lifecycle.Definition)`
та успадковує типові значення `Foundation.ZfcTwoInacc` і `MsfsStratum.LFnd`
із `Shape::default_for_unannotated()`). Ця дисципліна самозасвідчення
поширюється на всю стандартну бібліотеку: **100%** файлів `.vr` із модулями
під `core/` містять декларації `@arch_module(...)`, що структурно забезпечується
тестом `pin_universal_arch_module_coverage_in_core` у
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. Компілятор перевіряє
ці твердження відносно кожного модуля так само, як і для будь-якого іншого
анотованого кога.

## 2. Дисципліна — без привілейованого обходу {#2-the-discipline-no-privileged-escape}

**Не існує привілейованого обхідного шляху.** Перевіряльник архітектурних
типів, який валідує код застосунку, також валідує
`core.architecture.types` і суміжні з ним модулі `core.architecture.*`.
Будь-яке порушення форми в модулях ATS-V стандартної бібліотеки
проявляється через той самий конвеєр діагностики, що й код користувача.

Три конкретні наслідки:

1. **Чесність життєвого циклу на рівні Definition.** Оскільки
   `core.architecture.types` визначає типи та чисті допоміжні функції
   над даними, а не заявляє окрему теорему над зовнішнім
   тілом доведення, він декларує `Lifecycle.Definition` (`[D]`) — відповідно до
   таксономії CVE, де визначення є конструктивними та виконуваними з
   тривіальною верифікацією.
2. **Узгодженість фундаменту з монтуваннями.** Його декларація
   `Foundation.ZfcTwoInacc` перевіряється відносно змонтованого
   суміжного модуля (`core.io`), який також належить до `ZfcTwoInacc`.
3. **Дисципліна міжкогового графа.** Модулі нижче за потоком у
   `core.architecture` — включно з `anti_patterns`, `composition`,
   `corpus`, `phase`, `mtac`, `counterfactual`, `adjunction` та
   `yoneda` — чисто монтують `core.architecture.types` без циклів
   (`AP-003`) і без регресій життєвого циклу (`AP-009`).

## 3. Чому самозастосування — це більше, ніж естетика {#3-why-self-application-is-more-than-aesthetics}

Примітив, якого потребує сама ATS-V, але не може виразити на
власній поверхні, свідчив би про неповний словник. Самозастосування
перевіряє, чи достатньо канонічних примітивів для опису власних
модулів ATS-V.

Три конкретні перевірки:

### 3.1 Тест: чи може ATS-V виразити власний фундаційний характер? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` декларує `Foundation.ZfcTwoInacc` і
`MsfsStratum.LFnd`. Для типізації власних модулів ATS-V не потрібен
жоден особливий варіант фундаменту чи страти.

### 3.2 Тест: чи може ATS-V виразити власну дисципліну можливостей? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` визначає чисті типи даних і тотальні допоміжні
функції (`tier_tag`, `tier_compatible_with`, `lifecycle_rank`,
`stratum_is_admissible`, `foundation_directly_subsumed_by` і
фіксації коректності) без надання чи вимагання фонових можливостей.
Опущення `exposes` і `requires` (що за замовчуванням дає порожні списки з
прапорцями незаданості в `CapabilityFieldPresence`) виражає це
безпосередньо.

### 3.3 Тест: чи може ATS-V виразити власні правила композиції? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` монтує `core.io` і
монтується іншими підмодулями `core.architecture.*`. Стандартні
правила ациклічного графа композиції, сумісності фундаментів і впорядкування
життєвого циклу типізують ці зв'язки без жодних винятків.

## 4. Заземлення рекурсії без циклічності {#4-the-recursion-grounded-by-lifecycle-theorem}

Самозастосування було б циклічним, якби коректність перевіряльника залежала
від виконання тих самих визначень Verum, які перевіряються. Рекурсія
заземлюється двома структурними межами:

1. **`Lifecycle.Definition` уникає циклічних тверджень про доведення.**
   `core.architecture.types` декларує `[D]` Definition, а не
   незаземлену самопосилальну теорему `[T]` Theorem. Його фіксації коректності
   над чистими даними (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`)
   є розв'язними тотальними функціями над цими визначеннями.
2. **Довірена база перевіряльника є незалежною.** Поверхневі типи ATS-V
   живуть у Verum (`core/architecture/*.vr`), тоді як архітектурний
   парсер, алгебра композиції та перевіряльник антипатернів реалізовані
   мовою Rust у `crates/verum_kernel/src/arch*.rs`. Ядро на Rust є
   незалежно придатним до аудиту, а модулі Verum віддзеркалюють його типи.

Таким чином, ця рекурсія є рекурсією *самоопису* (поверхневі модулі
ATS-V несуть коректні анотації ATS-V, які перевіряє компілятор), а не
циклічного *початкового розкручування (bootstrapping)* (ядро не покладається на дзеркало
у Verum для власної валідації).

## 5. Перспектива семи шарів CVE {#5-the-cve-seven-layer-perspective}

Самозастосування є питанням рівня CVE-L6: *чи задовольняє фреймворк
дисципліну C-V-E при застосуванні до самого себе?* Див.
[CVE — гігієна артикуляції](./cve/articulation-hygiene.md)
щодо правил заборони змішування регістрів рівня L6.

Для `core.architecture.types` на рівні `[D]` Definition:

- **C (Constructive):** примітиви та чисті допоміжні функції над даними
  реалізовані безпосередньо як типи та функції Verum.
- **V (Verifiable):** модуль перевіряється системою ATS-V під час
  компіляції та закріплений відносно ядра на Rust тестами узгодженості.
- **E (Executable):** типи та чисті допоміжні функції компілюються
  й виконуються як стандартний код стандартної бібліотеки Verum.

## 6. Запис у хроніці аудиту {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` обходить кожен анотований файл `.vr` у
проєкті та `core/`, будує глобальний міжкоговий граф монтувань, запускає
`check_all_anti_patterns` для кожного кога й записує
`target/audit-reports/arch-corpus.json`. Кожен запис кога в `cogs`
має схему, яку генерує `audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Зовнішній звіт фіксує `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` тоді й лише тоді, коли
`total_violation_count == 0`), `annotated_cog_count`,
`total_violation_count`, `violations_by_code` та `cogs`. Звіт корпусу
обробляє `core.architecture.types` за точно тією самою схемою та
перевірками порушень, що й будь-який інший анотований ког — спеціального
прапорця винятку не існує.

## 7. Дзеркало на стороні ядра {#7-the-kernel-side-mirror}

Модулі `core.architecture.*` на стороні Verum віддзеркалюють модулі Rust
у `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`).
Набір тестів узгодженості обох сторін у
`crates/verum_kernel/tests/k_arch_v_alignment.rs` перевіряє списки
варіантів, допоміжні функції, записи онтології можливостей та імена
аксіом вивантаження ядра з обох боків.

Сторона ядра — це *довірена база*, яка виконує архітектурну
перевірку; сторона Verum — це *поверхня самозастосування*, доступна для
бібліотек Verum та інструментів аудиту. Будь-яке розходження між ними
проявляється як збій у `k_arch_v_alignment`.

## 8. Остаточне замикання {#8-the-final-closure}

Самозастосування замикає дисципліну фреймворку: кожен анотований
ког декларує свій `ModuleShape`, ядро перевіряє цю форму за
каталогом антипатернів, а порушення проявляються як діагностики з кодами RFC
(`ATS-V-AP-NNN`). ATS-V включає до цієї перевірки власні модулі
стандартної бібліотеки, а не виводить їх з-під неї.

## 9. Перехресні посилання {#9-cross-references}

- [Огляд Architecture-as-Types](./index.md) — фреймворк,
  застосований до коду користувача.
- [Вісім архітектурних примітивів](./primitives/overview.md)
  — канонічний набір, який перевіряє самозастосування.
- [CVE — гігієна артикуляції](./cve/articulation-hygiene.md) —
  дисципліна заборони змішування регістрів L6, яку задовольняє
  самозастосування.
- [Протокол аудиту](./audit-protocol.md) — робочий процес аудиту та
  звіти корпусу.
