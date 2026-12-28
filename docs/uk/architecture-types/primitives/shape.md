---
sidebar_position: 9
title: "Форма (Shape) — агрегований носій"
description: "Запис Shape: сукупність усіх архітектурних примітивів, які оголошує ког. Читання та запис форм через @arch_module."
slug: "/uk/docs/architecture-types/primitives/shape"
locale: "uk"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Форма (Shape) — агрегований носій {#shape-aggregate-carrier}

**Shape** в ATS-V — це агрегований носій, тобто 13-польний запис, що
містить *кожен* архітектурний примітив, оголошений когом, упакований в
єдине типізоване значення. Саме `Shape` зчитує архітектурний
перевіряльник типів, саме його споживають аудит-гейти і саме над ним
міркує алгебра композиції проєкту.

Якщо ви читаєте лише один поглиблений опис ATS-V, нехай це буде саме
цей, щоб звести решту докупи — він пов'язує всі примітиви воєдино.

## 1. Запис `Shape` {#1-the-shape-record}

Носієм у стандартній бібліотеці є `core.architecture.types.ModuleShape`.
Компілятор використовує `verum_kernel::arch::Shape`. Обидва зберігають
наявність полів повноважень окремо від збережених списків повноважень і
синхронно несуть усі 13 полів:

| Поле | Тип | Що несе |
|------|-----|---------|
| `exposes` | `List<Capability>` | Повноваження, що пропонуються іншим компонентам |
| `requires` | `List<Capability>` | Необхідні повноваження, обмежені відносно виведення використання в тілі |
| `capability_fields` | `CapabilityFieldPresence` | Чи були явно задані `requires` та `exposes`, включно з порожніми списками |
| `preserves` | `List<BoundaryInvariant>` | Інваріанти межі, яких ког зобов'язується дотримуватися |
| `consumes` | `List<Text>` | Записи обмежених витрат ресурсів (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Розміщення виконання |
| `foundation` | `Foundation` | Метатеоретичний профіль |
| `stratum` | `MsfsStratum` | Страта логічної допустимості |
| `cve_closure` | `CveClosure` | Трійка розрядки C / V / E |
| `lifecycle` | `Lifecycle` | Статус дозрівання за 7 символами CVE |
| `composes_with` | `List<Text>` | Імена вихідних суміжних когів композиції |
| `strict` | `Bool` | Чи застосовуються правила суворого режиму розбору й антипатернів |
| `declarations` | `Maybe<ShapeDeclarations>` | Необов'язкові оголошення CVE (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

Восьмий примітив ATS-V — *Boundary* (`core.architecture.types.Boundary`) —
поєднує поле `preserves` у `ModuleShape` із типами повідомлень кога
(`messages_in`, `messages_out`), `capability_handoff`, `wire_encoding`
і `physical_layer`.

## 2. Трійка `CveClosure` {#2-the-cveclosure-triple}

Поле `ModuleShape.cve_closure` підсумовує цитування розрядки осей CVE
кога у вигляді запису:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Три поля, кожне типу `Maybe`:

- **`constructive`** — `Maybe.Some(path)`, що називає функцію або
  конструктор, який породжує конструктивного свідка; `Maybe.None`, якщо
  відсутнє.
- **`verifiable_strategy`** — `Maybe.Some(strategy)`, що вибирає одну з
  дев'яти впорядкованих сходинок `VerifyStrategy` (`Runtime`, `Static`,
  `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
  `Synthesize`) із [драбини верифікації](../../verification/gradual-verification.md);
  `Maybe.None` в іншому разі.
- **`executable`** — `Maybe.Some(entry_or_command)`, що називає
  виконувану точку входу або команду збірки/аудиту; `Maybe.None` в
  іншому разі.

Усередині `@arch_module(...)` функція
`verum_kernel::arch_parse::parse_arch_module` приймає як записну форму
`cve_closure: CveClosure { ... }`, так і три пласкі поля
`cve_closure_C`, `cve_closure_V_strategy` та `cve_closure_E`. Допоміжні
функції `cve_closure_degree(cve) -> Int` (0..=3) і
`cve_closure_is_fully_closed(cve) -> Bool` безпосередньо інспектують
трійку. Відсутність будь-якої осі в режимі `strict: true` або на когу з
`Lifecycle.Theorem(...)` спричиняє
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010).

## 3. Прапорець `strict` {#3-the-strict-flag}

`ModuleShape.strict: Bool` керує суворим архітектурним контролем.
Значення за замовчуванням: `false`.

У режимі `strict: true`:

- **CVE-замикання на етапі розбору**: `parse_arch_module` вимагає всі
  три поля CVE-замикання (`cve_closure_C`, `cve_closure_V_strategy`,
  `cve_closure_E` або повний запис `cve_closure: CveClosure { ... }`);
  пропуск будь-якого з них піднімає `ArchParseError.MissingRequired`.
- **Заборонений перехідний статус**: `Lifecycle.Interpretation`
  відхиляється через
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).
- **Обов'язкові оголошення CVE**: пропуск `declarations.purpose`
  спричиняє [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037);
  для `Lifecycle.Theorem(...)` пропуск `declarations.substrate`
  спричиняє [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).
- **Підвищення серйозності**: чотири перевірки, що видають `Warning` у
  м'якому режимі — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension` та
  `AP-040 SelfReferenceWithoutOperator` — підвищуються до `Error`.

`strict: true` є рекомендованим налаштуванням для зрілих продакшн-когів;
кодові бази можуть вмикати його поступово — по одному когу за раз.

## 4. Атрибут `@arch_module(...)` — повна поверхня {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

У м'якому режимі кожне поле є необов'язковим і за замовчуванням набуває
значення з `shape_default_for_unannotated()`
(ядрового `verum_kernel::arch::Shape::default_for_unannotated()`):

| Поле | За замовчуванням |
|------|------------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Опущене обмеження (`capability_fields.exposes == false`); збережений список `[]` |
| `requires` | Опущене обмеження (`capability_fields.requires == false`); збережений список `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (вихідні суміжні коги композиції не оголошені) |
| `cve_closure` | усі `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` фіксує 13
базових імен полів атрибута (`exposes`, `requires`, `preserves`,
`consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`,
`composes_with`, `strict`), а `parse_arch_module` додатково приймає
записні поля `cve_closure` та `declarations`. Повторення імені поля або
прикріплення двох атрибутів `@arch_module` до однієї межі модуля
завершується в `parse_arch_module` помилкою `ArchParseError.DuplicateDeclaration`
(помилкою парсера на боці ядра).

Парсер зберігає інформацію про те, чи було присутнє кожне поле
повноважень. Явне `requires: []` обмежує потрібні повноваження
порожньою множиною; опускання цього поля не робить такого твердження.
`exposes` має власний прапорець присутності. Носій Verum `ModuleShape`
зберігає обидва прапорці в `capability_fields`; виведений список не
стає авторським наміром.

Ког без `@arch_module(...)` проходить архітектурні перевірки вакуозно,
а `verum audit --arch-coverage` звітує про нього як про прогалину в
покритті анотаціями.

## 5. Як перевіряється `Shape` {#5-how-the-shape-is-checked}

Фаза ATS-V (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`, що
викликає `verum_kernel::arch_phase::run_arch_phase_one_with`) верифікує
`Shape` відносно тіла кога та реєстру суміжних когів у п'ять етапів:

1. **Розбір атрибута.** `parse_arch_module` валідує кожне ім'я поля
   (`UnknownField` із підказкою написання), форму значення
   (`InvalidValue`), написання варіанта (`UnknownVariant`), унікальність
   (`DuplicateDeclaration`) і наявність CVE у суворому режимі
   (`MissingRequired`).
2. **Тіло проти `Shape`.** Рядкове транзитивне виведення повноважень
   порівнює виведені повноваження тіла з явно заданим обмеженням
   `requires` (`AP-001 CapabilityEscalation`). Опущене `requires`
   залишається необмеженим; `exposes` описує пропоновану поверхню і
   ніколи не розширює дозволів тіла. Нерозв'язані виклики залишаються
   видимими, а не вгадуються. `AT-5` перевіряє формат `consumes`
   (`<resource>/<positive_int> <unit>`, де `unit ∈ {bytes, ops, ms, ns}`,
   інакше `AP-025 DeclarationDrift`), а збирачі чесності доведень
   перевіряють `AP-041`..`AP-046`.
3. **Міжкогові перевірки сусідів і транзитивності.** Розв'язані суміжні
   коги `composes_with` та сесійний реєстр форм живлять `AP-004`
   (змішування рівнів), `AP-005` / `AP-019` (пряму й транзитивну
   сумісність фундаментів), `AP-009` / `AP-024` (пряме й транзитивне
   впорядкування життєвих циклів), `AP-026` (конструкції стороннього
   фундаменту в тілі у `phase_ats_v`) та `AP-033` (цитування відкликаних
   когів). Виявлення циклів (`AP-003`) виконується в
   `verum audit --arch-corpus` над розв'язаними ребрами `mount` (ще не
   підключено до `phase_ats_v`).
4. **CVE-замикання та гігієна артикуляції.** `AP-010` перевіряє повноту
   CVE-замикання (безумовно для `Lifecycle.Theorem` і для всіх когів із
   `strict: true`); у `phase_ats_v` безпосередньо виконуються `AP-034`
   (наразі спрацьовує на кожному `Lifecycle.Hypothesis`, оскільки `@plan`
   не підключено), `AP-035` (`strict: true`), `AP-037` (`Purpose`) та
   `AP-038` (`CognitiveSubstrate`), тоді як `AP-036`
   (`observer_role_register_mismatches`), `AP-039` (не-CHL фундаменти)
   та `AP-040` (`self_module_path`) містяться в
   `verum_kernel::arch_anti_pattern` і ще не заповнюються фазою
   `phase_ats_v`.
5. **Страта й чесність доведень.** `AP-011` відхиляє `MsfsStratum.LAbs`,
   а `AP-041`..`AP-046` відхиляють вакуозні контракти, мовчазні `admit`,
   голі `Bool`-свідки, відсутні свідки невакуозності, несертифіковані
   аксіоми та відсутні негативні контролі.

Кожне порушення несе стабільний RFC-код `ATS-V-AP-NNN`, людиночитане
повідомлення та запропоноване виправлення.

## 6. Читання `Shape`-записів проєкту {#6-reading-a-project-s-shapes}

Чотири CLI-поверхні інспектують `Shape` як в окремих файлах, так і в
цілих корпусах:

- **`verum arch query --at FILE [--json]`** — виводить виведені рядки
  повноважень, авторський фіксатор `requires`, `exposes`, ескалації,
  зайві права (`dead_rights`) і нерозв'язані локальні виклики.
- **`verum arch check FILE [--strict] [--format json]`** — запускає
  фазу ATS-V для файлу `.vr`.
- **`verum audit --arch-coverage`** — звітує про щільність упровадження
  `@arch_module(...)` по файлах `.vr` у
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — обходить кожен
  анотований ког, виконує міжкоговий аналіз і записує
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Програмний доступ {#7-programmatic-access}

Обидві сторони надають узгоджені засоби доступу (зафіксовані через
[`cross-side-pin`](../cross-side-pin.md)):

**На боці ядра (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — конструює базову форму для
  неанотованого кога.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])`, коли `requires: []` було явно задано; `None`, коли
  опущено.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  задане обмеження `exposes` (ніколи не надає дозволів на використання
  в тілі).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — проєкції життєвого циклу.

**На боці Verum (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Інструменти, які споживають звіти аудиту, повинні використовувати ці
функції доступу, а не виводити рядки тегів чи ранги повторно.

## 8. Стирання `Shape` та інспекція AOT-маніфесту {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` перевіряється статично під час компіляції — **представлення
часу виконання на кожен виклик відсутнє**, а накладні витрати
диспетчеризації на виклики функцій дорівнюють нулю.

Для аудиту ланцюга постачання без сирцевих файлів генератор коду AOT
(`verum_codegen`) вбудовує JSON-маніфест лише для читання
`VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`,
зафіксовані модулі та виведена поверхня повноважень) у виділену секцію
скомпільованих AOT-бінарних файлів. Інспектуйте будь-який скомпільований
AOT-бінарний файл безпосередньо командами:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Це дає змогу аудиторам перевірити, що саме оголосив скомпільований
артефакт і які повноваження було виведено з нього, не маючи оригінальних
сирців `.vr`, і водночас додає нуль накладних витрат на кожен виклик під
час виконання.

## 9. Перехресні посилання {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — сім типізованих примітивів, які агрегує
  `Shape`.
- [Примітиви CVE](./cve.md) — `ShapeDeclarations` та `CveClosure`.
- [Примітиви Corpus](./corpus.md) — міжкогові інваріанти над `Shape`.
- [Огляд CVE](../cve/overview.md) — базова рамка трійки `CveClosure`.
- [Огляд антипатернів](../anti-patterns/overview.md) — 46 патернів
  (`AP-001`..`AP-046`), що споживають `Shape`.
- [Протокол аудиту](../audit-protocol.md) — виконавець аудит-гейтів.
- [Три ортогональні осі](../orthogonality.md) — повноваження проти
  властивості проти контексту.
