---
sidebar_position: 1
title: "Каталог антипатернів — огляд"
description: "Сорок канонічних архітектурних дефектів, які ATS-V виявляє на етапі компіляції, організовані у чотири групи відповідно до канонічного каталогу антипатернів."
slug: "/uk/docs/architecture-types/anti-patterns"
locale: "uk"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "5c6143074519cdf3"
---

# Каталог антипатернів — огляд {#anti-pattern-catalog-overview}

Архітектурна система типів для Verum (ATS-V) підтримує **канонічний
каталог архітектурних дефектів**, кожен із яких зареєстровано як
предикат рівня типів-уточнень, що перевіряється компілятором. Ця сторінка індексує
каталог і пояснює його структуру. Кожен антипатерн має свій
докладний опис на одній із чотирьох сторінок, присвячених відповідним групам.

Сам каталог — замкнений перелік канонічних
антипатернів — є першоджерелом. Вебсайт точно віддзеркалює
каталог; додавання нового патерну — єдиний спосіб
розширити поверхню, а документація слідує за каталогом, ніколи
навпаки.

Каталог є *перелічуваним* — команда `verum audit --arch-discharges`
виводить кожен запис із його поточним вердиктом для конкретного
проєкту. Каталог також є *тільки для доповнення* (append-only): майбутня версія Verum
може додавати патерни; наявні патерни ніколи не перенумеровуються й не
видаляються.

## 1. Чотири групи {#1-the-four-bands}

Сорок патернів поділяються на чотири групи за тим, *якого роду
архітектурної проблеми вони стосуються*. Групи є документаційними
категоріями — усі вони використовують ту саму діагностичну інфраструктуру,
той самий формат RFC-коду (`ATS-V-AP-NNN`) і той самий конвеєр
аудиту.

| Група | Діапазон | Предмет | Сторінка |
|------|-------|---------|------|
| **Ядро спроможностей / композиції** | AP-001 .. AP-010 | Дисципліна спроможностей, алгебра композиції, впорядкування життєвого циклу, дрейф фундаменту, змішування регістрів, перетин транзакцій / ресурсів, повнота CVE-замикання | [classical](./classical.md) |
| **Онтологія меж / життєвого циклу / спроможностей** | AP-011 .. AP-026 | Допустимість страти, інваріанти меж, дротове кодування, автентифікація, дисципліна детермінованих тестів, лінійні / афінні / релевантні різновиди спроможностей, контракти тривалості зберігання та часу життя, транзитивний життєвий цикл, розходження між оголошенням і тілом, узгодженість фундаменту й вмісту | [ontology](./articulation.md) |
| **Модально-темпоральне архітектурне числення** | AP-027 .. AP-032 | Темпоральна стабільність, контрфактична крихкість, спряження рефакторингу, єдиність за універсальною властивістю, здійсненність тригерів еволюції, інваріантність функтора-спостерігача Йонеди | [mtac](./mtac.md) |
| **Гігієна артикуляції CVE** | AP-033 .. AP-040 | Операціоналізує примітиви [архітектури CVE](../cve/overview.md): використання відкликаних посилань, гіпотеза без плану дозрівання, інтерпретація у зрілому корпусі, підміна спостерігача, безмежний аудит, неявний субстрат, надмірне розширення заякорення, самореференція без оператора й нерухомої точки | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |

Групи `classical` та `ontology` разом охоплюють те, що
специфікація ATS-V називає *дефектами статичної архітектури* —
порушеннями, які компілятор може визначити без моделювання часу чи
контрфактичних сценаріїв. Група MTAC працює з модально-темпоральною
поверхнею (за специфікацією §20–§23): час як нелінійна ґратка,
контрфактичні сценарії як парні підміни рішень, рефакторинги як
спряження, спостерігачі як функтори Йонеди. Група CVE-AH
операціоналізує опорні концепції специфікації cve-architecture,
які канонічний 32-патерновий випуск пропускав:
три сенси E (§2.3.0), оголошена мета для завершення
аудиту (§14.6), розкриття когнітивного субстрату (§1.5),
формальна межа заякорення (§4.5) та дисципліна порушників CVE
для `[I]` / `[H]` / `[✗]` (§3.5).

## 2. Каталог стисло {#2-the-catalog-at-a-glance}

| Код | Назва | Група | Чим спричиняється |
|------|------|------|--------------|
| AP-001 | CapabilityEscalation | core | тіло використовує спроможність, не оголошену в `requires` |
| AP-002 | CapabilityLeak | core | лінійну / афінну спроможність передано за межі її оголошеної області видимості |
| AP-003 | DependencyCycle | core | граф `composes_with` містить цикл |
| AP-004 | TierMixing | core | ког рівня N викликає ког рівня M без моста |
| AP-005 | FoundationDrift | core | композиція когів із несумісними фундаментами без моста |
| AP-006 | RegisterMixing | core | доведення / підтвердження змішує несумісні регістри MSFS |
| AP-007 | TxStraddling | core | транзакція переживає межу `await` без області видимості |
| AP-008 | ResourceStraddling | core | лінійний ресурс (файловий дескриптор, з'єднання з БД) переживає свою область видимості |
| AP-009 | LifecycleRegression | core | ланцюжок посилань деградує до строго нижчого рангу життєвого циклу |
| AP-010 | CveIncomplete | core | ког у суворому режимі, в якому бракує принаймні однієї осі CVE-замикання |
| AP-011 | AbsoluteBoundaryAttempt | ontology | ког оголошує `MsfsStratum::LAbs` (порушення AFN-T α) |
| AP-012 | InvariantViolation | ontology | оголошений `BoundaryInvariant` не зберігається потоком крізь межу |
| AP-013 | DanglingMessageType | ontology | тип повідомлення оголошено без дротового кодування |
| AP-014 | UnauthenticatedCrossing | ontology | межа `Network` без `BoundaryInvariant::AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | тест DST / реплею залежить від недетермінованих примітивів |
| AP-016 | CapabilityDuplication | ontology | спроможність `Linear` використано двічі (порушення кратності) |
| AP-017 | OrphanCapability | ontology | спроможність `Relevant` оголошено, але жодного разу не використано |
| AP-018 | MissingHandoff | ontology | спроможність композиції не перелічено в `composes_with` |
| AP-019 | FoundationDowngrade | ontology | сильний фундамент пропущено крізь слабший без моста |
| AP-020 | TimeBoundLeakage | ontology | спроможність `TimeBound` переживає оголошений TTL |
| AP-021 | PersistenceMismatch | ontology | спроможність `Persist` для операції, яка насправді не є довговічною |
| AP-022 | CapabilityLaundering | ontology | багатокрокова ескалація привілеїв через немарковану межу |
| AP-023 | FoundationForgery | ontology | оголошений фундамент суперечить цитованому корпусу аксіом |
| AP-024 | TransitiveLifecycleRegression | ontology | транзитивний ланцюжок посилань `[T] → … → [H]` |
| AP-025 | DeclarationDrift | ontology | оголошена форма `@arch_module(...)` розходиться з виведеною формою |
| AP-026 | FoundationContentMismatch | ontology | тіло коду використовує конструкції з чужого фундаменту |
| AP-027 | TemporalInconsistency | mtac | інваріант не виконується у двох вибраних часових точках |
| AP-028 | CounterfactualBrittleness | mtac | вердикт є крихким при контрфактичній підміні рішення |
| AP-029 | MissedAdjoint | mtac | заявлено рефакторинг без його оберненої спряженої пари |
| AP-030 | UniversalPropertyViolation | mtac | твердження про єдиність за універсальною властивістю без свідка |
| AP-031 | PhantomEvolution | mtac | оголошений шлях еволюції проходить через нездійсненний тригер |
| AP-032 | YonedaInequivalentRefactor | mtac | рефакторинг змінює функтор-спостерігач (нееквівалентний за Йонедою) |
| AP-033 | RetractedCitationUse | cve-ah | посилання на відкликаний артефакт `[✗]` (специфікація cve-architecture §3.5) |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | гіпотеза `[H]` без `@plan(...)` (специфікація cve-architecture §3.5) |
| AP-035 | InterpretationInMatureCorpus | cve-ah | інтерпретація `[I]` у суворому режимі / зрілому корпусі (специфікація cve-architecture §3.4) |
| AP-036 | ObserverImpersonation | cve-ah | роль спостерігача не збігається з регістром твердження (специфікація cve-architecture §6.7 L6) |
| AP-037 | BoundlessAudit | cve-ah | аудит у суворому режимі проти `Shape` без оголошеного `Purpose` (специфікація cve-architecture §14.6) |
| AP-038 | ImplicitSubstrate | cve-ah | суворий ког `[T]` без оголошеного `CognitiveSubstrate` (специфікація cve-architecture §1.5) |
| AP-039 | AnchoringOverextension | cve-ah | ког `[T]` під фундаментом, відмінним від CHL, без оголошеного `FormalAnchoring` (специфікація cve-architecture §4.5) |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | самореферентний патерн `Shape` (`self` ∈ `composes_with` / ціль спроможності) без оголошеного `SelfReferenceWitness` (специфікація cve-architecture §16; закриває інваріант перегляду архітектури R4) |

## 3. Анатомія антипатерну {#3-the-anatomy-of-an-anti-pattern}

Кожен запис у каталозі структурований однаково. Каталог
*сам є* специфікацією на рівні типів-уточнень — кожен патерн є
предикатом, кожна діагностика є контрприкладом.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────┐
│                                                               │
│  Severity:    error / warning / hint                          │
│  Band:        core | ontology | mtac                          │
│  Phase:       arch-check | post-arch | bundle                 │
│  Stable:      yes (RFC-locked)                                │
│                                                               │
│  Predicate:   forall Shape s, DiagnosticContext ctx.          │
│               P(s, ctx) → defect                              │
│                                                               │
│  Diagnostic:  [error template with span pointers]             │
│                                                               │
│  Remediation: [canonical fix recipe]                          │
│                                                               │
│  Pin test:    smallest synthetic Shape that reproduces        │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

Три властивості є опорними:

1. **RFC-код є стабільним.** `AP-001` завжди означає
   `CapabilityEscalation`, навіть якщо текстове пояснення
   переписано. Інструменти, що споживають звіти аудиту, можуть покладатися на
   код як на постійний ідентифікатор.
2. **Предикат є опублікованим.** Предикат кожного антипатерну
   є частиною зовні спостережуваної поверхні каталогу. Немає
   прихованих патернів, які спрацьовують без запису в цій
   таблиці. Предикат каталогу є канонічним еталоном;
   документація його перефразовує.
3. **Фіксувальний тест існує.** Кожен запис каталогу має
   синтетичний приклад для фіксації регресії. Перевірка аудиту виявила б
   *хибнонегативний результат*, якби патерн перестав спрацьовувати на своєму
   фіксувальному тесті — цей тест захищає каталог від мовчазної деградації.

## 4. Рівні серйозності {#4-severity-levels}

Патерни спрацьовують на одному з трьох рівнів серйозності:

- **Error (Помилка)** — збирання завершується невдачею. Більшість патернів груп
  core та ontology є помилками, коли ког перебуває в режимі `strict`. Компілятор
  відмовляється генерувати код.
- **Warning (Попередження)** — збирання триває, але `verum audit` звітує про
  патерн. Використовується для патернів, які можуть мати легітимні
  обхідні рішення в м'якому режимі (наприклад, `AP-001 CapabilityEscalation`
  є попередженням за `strict = false` і помилкою в суворому режимі).
- **Hint (Підказка)** — лише інформаційний рівень; патерн є *кандидатом*,
  що очікує підтвердження додатковим контекстом. Використовується для підказок
  виведення (напр., «розгляньте явне оголошення цієї спроможності»).

Серйозність задається для кожної пари «патерн × ког»: багато патернів ескалують до
помилки за `strict: true` і залишаються попередженнями в м'якому режимі.
Ескалація закодована у виборі `Severity` кожної функції `check_*`.
Файл `verum.toml` дає змогу перевизначати налаштування на рівні проєкту через
`[ats_v.severity]`:

```toml
[ats_v.severity]
ap_005_foundation_drift = "warning"   # ← понизити з error
ap_019_foundation_downgrade = "error" # ← завжди error
```

Деякі патерни *не можуть* бути понижені нижче «warning» — ті, що
порушили б коректність у разі приглушення (більшість патернів ontology,
які торкаються довіреної бази, і всі патерни MTAC).

## 5. Фази {#5-phases}

Патерни спрацьовують у трьох фазах збирання:

- **arch-check** — під час фази архітектурної перевірки типів,
  ког за когом. Тут спрацьовує більшість патернів групи core.
- **post-arch** — після архітектурної перевірки кожного когу,
  при обході міжкоґового графа. Тут спрацьовують транзитивні патерни
  (`AP-024 TransitiveLifecycleRegression`,
  `AP-022 CapabilityLaundering`) та інваріанти рівня корпусу.
- **bundle** — на етапі аудиту, коли `verum audit --bundle` обходить
  увесь проєкт. Тут спрацьовують патерни MTAC, оскільки вони
  потребують повного графа проєкту плюс вибірок для темпорального /
  контрфактичного аналізу та аналізу спостерігачів як вхідних даних
  (див. `DiagnosticContext::temporal_samples` /
  `counterfactual_pairs` / `yoneda_observer_diff`).

Фаза патерну є фіксованою; конвеєр аудиту виконує фази
послідовно й агрегує вердикти.

## 6. Приглушення та винятки {#6-suppressions-and-exceptions}

ATS-V надає єдиний, видимий для аудиту механізм приглушення:

```verum
@arch_module(
    requires: [...],
    @suppress(AP_005_foundation_drift, "explicitly bridged via core.proof.bridges")
)
module my_app.cross_foundation_proof;
```

Атрибут `@suppress`:

- Називає конкретний RFC-код (без символів узагальнення).
- Містить *обов'язковий рядок обґрунтування*. Це обґрунтування
  зберігається у хроніці аудиту.
- *Не* приховує патерн від `verum audit`; звіт аудиту
  показує приглушені патерни окремо разом із їхнім
  обґрунтуванням.

Глобального прапорця приглушення немає. Немає `#[allow(...)]`.
Архітектурні дефекти завжди спостережувані.

## 7. Зростання каталогу {#7-catalog-growth}

Каталог працює за принципом «тільки доповнення» (append-only):

- Нові патерни можуть додаватися в будь-якому випуску. Вони отримують наступний
  невикористаний RFC-код.
- Наявні патерни можуть мати переписаний *текст* або вдосконалену
  діагностику.
- Наявні патерни можуть *розділятися* на два точніші патерни
  (початковий код зберігається як *застарілий псевдонім*).
- Наявні патерни можуть бути *понижені за серйозністю*, але ніколи
  не видаляються.
- Наявні патерни можуть бути *підвищені з попередження до помилки* лише
  у великих (major) випусках і лише з циклом оголошення застарілості.

Така дисципліна дає залежним кодовим базам стабільну ціль.
Збирання, яке проходить `verum audit --arch-discharges` сьогодні,
продовжить проходити в майбутніх версіях, за винятком суворих
патернів із добровільним підключенням (opt-in).

## 8. Перевірка аудиту {#8-the-audit-gate}

`verum audit --arch-discharges` запускає каталог і формує
структурований JSON-звіт:

```json
{
  "schema_version": 2,
  "verum_version": "0.x.y",
  "patterns": [
    {
      "code": "ATS-V-AP-001",
      "name": "CapabilityEscalation",
      "severity": "error",
      "verdict": "ok",
      "occurrences": []
    },
    {
      "code": "ATS-V-AP-009",
      "name": "LifecycleRegression",
      "severity": "error",
      "verdict": "violations",
      "occurrences": [
        {
          "citing": "my_app.checkout",
          "cited":  "my_app.experimental.zk_proof",
          "citing_lifecycle": "Theorem(\"v1.0\")",
          "cited_lifecycle":  "Hypothesis(Medium)",
          "rank_diff": 4
        }
      ]
    }
  ],
  "summary": {
    "total_patterns": 32,
    "ok": 31,
    "violations": 1,
    "suppressed": 0
  }
}
```

Звіт придатний для архівації у хроніках аудиту. Версія
схеми 2 є поточною версією; старіші версії схеми
зберігаються як адаптери.

## 9. Типова серйозність стисло {#9-default-severity-at-a-glance}

Поширене запитання: *«скільки із сорока є помилками за
замовчуванням?»* Значення за замовчуванням закодоване в кожній функції `check_*`;
багато патернів ескалують, коли `Shape.strict == true`. Зведення
нижче показує картину *суворого режиму*:

| Серйозність | Кількість | Патерни |
|----------|-------|----------|
| Помилка | 24 | AP-001..AP-009 (core), AP-011, AP-012, AP-014, AP-015, AP-016, AP-018, AP-019, AP-022, AP-023, AP-024, AP-025, AP-027, AP-028, AP-029, AP-031 |
| Попередження | 6 | AP-010 (CveIncomplete у м'якому режимі), AP-013, AP-017, AP-020, AP-021, AP-026 |
| Підказка | 2 | AP-030 (кандидат UniversalPropertyViolation), AP-032 (кандидат YonedaInequivalentRefactor) |

Чисте збирання у стандартному режимі не видає жодного попередження; чисте збирання у суворому
режимі також не має жодної підказки. Багато кодових баз запроваджують суворий режим
поступово для кожного когу (через `@arch_module(strict: true)`).

## 10. Поверхня на боці Verum {#10-verum-side-surface}

Каталог із 40 патернів відкрито на боці Verum як
повноправний перелік у `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation        // AP-001
    | CapabilityLeak              // AP-002
    // ... ще 30 варіантів
    | YonedaInequivalentRefactor; // AP-032

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text       // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text           // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>     // усі 32
public fn anti_pattern_roster_size_invariant() -> Bool            // фіксація: == 32
```

Коги Verum можуть ітерувати `anti_pattern_full_roster()`, щоб будувати
обходи під час виконання (напр., внутрішньопроцесний ког аудиту, що записує, які
патерни пройшла його кодова база). Розмір реєстру зафіксовано
перехресним тестом у
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) — додавання коду вимагає
оновлення як `AntiPatternCode::full_list()` на боці ядра, так і
реєстру на боці Verum в одному наборі змін, а також надання новому патерну
виконуваного контрприкладу в `verum_kernel::arch_probe`
(`every_roster_code_has_a_probe` відхиляє запис реєстру, який не може
сфальсифікувати жоден запуск).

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
```

`AntiPatternViolation` несе корисне навантаження для подвійної аудиторії — як
людиночитаний текст, так і машиночитаний RFC-код — що виводиться
фазою ATS-V як структурована діагностика компілятора.

## 11. Стан реалізації {#11-implementation-status}

Кожен код у канонічному 40-патерновому реєстрі має відповідну
функцію `check_*` на боці ядра. Відображення таке:

| Код AP | Функція перевірки | Розташування |
|---|---|---|
| AP-001 | `check_capability_escalation` | `arch_anti_pattern.rs` |
| AP-002 | `check_capability_leak` | `arch_anti_pattern.rs` |
| AP-003 | `check_dependency_cycle` | `arch_anti_pattern.rs` |
| AP-004 | `check_tier_mixing` | `arch_anti_pattern.rs` |
| AP-005 | `check_foundation_drift` | `arch_anti_pattern.rs` |
| AP-006 | `check_register_mixing` | `arch_anti_pattern.rs` |
| AP-007 | `check_tx_straddling` | `arch_anti_pattern.rs` |
| AP-008 | `check_resource_straddling` | `arch_anti_pattern.rs` |
| AP-009 | `check_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-010 | `check_cve_incomplete` | `arch_anti_pattern.rs` |
| AP-011 | `check_stratum_admissible` | `arch_anti_pattern.rs` |
| AP-012 | `check_invariant_violation` | `arch_anti_pattern.rs` |
| AP-013 | `check_dangling_message_type` | `arch_anti_pattern.rs` |
| AP-014 | `check_unauthenticated_crossing` | `arch_anti_pattern.rs` |
| AP-015 | `check_deterministic_violation` | `arch_anti_pattern.rs` |
| AP-016 | `check_capability_duplication` | `arch_anti_pattern.rs` |
| AP-017 | `check_orphan_capability` | `arch_anti_pattern.rs` |
| AP-018 | `check_missing_handoff` | `arch_anti_pattern.rs` |
| AP-019 | `check_foundation_downgrade` | `arch_anti_pattern.rs` |
| AP-020 | `check_time_bound_leakage` | `arch_anti_pattern.rs` |
| AP-021 | `check_persistence_mismatch` | `arch_anti_pattern.rs` |
| AP-022 | `check_capability_laundering` | `arch_anti_pattern.rs` |
| AP-023 | `check_foundation_forgery` | `arch_anti_pattern.rs` |
| AP-024 | `check_transitive_lifecycle_regression` | `arch_anti_pattern.rs` |
| AP-025 | `check_declaration_drift` | `arch_anti_pattern.rs` |
| AP-026 | `check_foundation_content_mismatch` | `arch_anti_pattern.rs` |
| AP-027 | `check_temporal_inconsistency` | `arch_anti_pattern.rs` |
| AP-028 | `check_counterfactual_brittleness` | `arch_anti_pattern.rs` |
| AP-029 | `check_missed_adjoint` | `arch_anti_pattern.rs` |
| AP-030 | `check_universal_property_violation` | `arch_anti_pattern.rs` |
| AP-031 | `check_phantom_evolution` | `arch_anti_pattern.rs` |
| AP-032 | `check_yoneda_inequivalent_refactor` | `arch_anti_pattern.rs` |

Кожна перевірка повертає `Option<AntiPatternViolation>` — `None` означає, що
предикат виконується (порушення відсутнє), `Some(v)` несе структуровану
діагностику. `check_all_anti_patterns` обходить кожну функцію та
агрегує порушення. Перехресний фіксувальний тест у
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
стверджує, що кожен запис у цій таблиці має відповідну `pub fn check_*` у
вихідному коді, тому перелік і таблиця змінюються синхронно.

## 12. Як підтверджується патерн {#12-how-a-pattern-is-discharged}

Посилання `@kernel_discharge("kernel_arch_…")` просить ядро
засвідчити, що патерн примусово перевіряється. Ядро відповідає, **виконуючи**
канонічний контрприклад цього патерну на живих перевірниках —
тій самій точці входу `check_all_anti_patterns`, яку викликає архітектурна
фаза — і вердикт несе обидва контролі:

* контрприклад має бути зарепортований із кодом цього патерну, тому
  видалена, непідключена або вакуозна перевірка перетворює підтвердження на червоне;
* чистий базовий варіант має залишатися без зауважень, тому перевірка, яка спрацьовує
  без розбору, також не може пройти.

Сорок тверджень, які колись ділили єдиний нефальсифіковний штамп,
стають сорока окремо фальсифіковними фактами. Вердикт також зазначає,
що його було *обчислено*, а не прийнято за посиланням — див.
[чесність доведень](/uk/docs/verification/proof-honesty#evidence-not-just-a-count)
про те, що означають ці два види свідчень і як аудит їх підраховує.

### Аксіоми замикання проти зловживань {#adversarial-closure-axioms}

Окрім декларативних патернів, ког на боці Verum
`core.architecture.anti_patterns` оголошує аксіоми підтвердження ядром,
які закривають відомі вектори атак проти декларативної поверхні:

- `kernel_arch_capability_ontology_check` (закриває AT-1) —
  валідація реєстру для `Capability.CustomCapability(Text)` — цей
  варіант несе один тег `Text`, а не запис `{ tag, schema }`
  (`core/architecture/types.vr:241`).
- `kernel_arch_theorem_cve_required` (закриває AT-2) —
  `Lifecycle.Theorem(...)` вимагає CVE-замикання незалежно від
  `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (закриває AT-3) —
  вердикти Йонеди вимагають повного канонічного реєстру з 5 спостерігачів.
- `kernel_arch_consumes_format_check` (закриває AT-5) — примусова перевірка
  формату поля `consumes`.

Група гігієни артикуляції CVE (AP-033 .. AP-040) несе власні
кінцеві точки — `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` та
`kernel_arch_self_reference_check`.

Див. [моделювання загроз з боку зловмисника](../red-team.md) для повного
аналізу векторів атак.

## 13. Перехресні посилання {#13-cross-references}

- [Ядро спроможностей / композиції (AP-001 .. AP-010)](./classical.md)
- [Онтологія меж / життєвого циклу / спроможностей (AP-011 .. AP-026)](./articulation.md)
- [Модально-темпоральні антипатерни (AP-027 .. AP-032)](./mtac.md)
- [Протокол аудиту](../audit-protocol.md) — запуск перевірок.
- [Моделювання загроз з боку зловмисника](../red-team.md) — десять векторів
  атак і їхні аксіоми замикання.
- [Поверхня операціоналізації](../operationalisation.md) — повний
  каталог допоміжних функцій чистих даних, включно з перелічуваною
  поверхнею антипатернів.
- [Перехресні фіксувальні тести](../cross-side-pin.md) — дисципліна узгодження
  ядро ↔ Verum, що фіксує розмір реєстру на значенні 32.
- [Три ортогональні осі](../orthogonality.md) — чому `AP-001`
  перехоплює інший клас дефектів, ніж система властивостей.
