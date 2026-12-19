---
sidebar_position: 1
title: "Каталог антипаттернов — обзор"
description: "Сорок канонических архитектурных дефектов, которые ATS-V обнаруживает на этапе компиляции, организованных в четыре группы в соответствии с каноническим каталогом антипаттернов."
slug: "/ru/docs/architecture-types/anti-patterns"
locale: "ru"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "5c6143074519cdf3"
---

# Каталог антипаттернов — обзор {#anti-pattern-catalog-overview}

Система архитектурных типов Verum (ATS-V) поддерживает **канонический
каталог архитектурных дефектов**, каждый из которых зарегистрирован как
предикат уровня типов-уточнений, проверяемый компилятором. Эта страница индексирует
каталог и объясняет его структуру. У каждого антипаттерна есть
подробная статья на одной из четырёх страниц, посвящённых соответствующим группам.

Сам каталог — замкнутое перечисление канонических
антипаттернов — является каноническим источником. Сайт точно отражает
каталог; добавление нового паттерна — единственный способ
расширить эту поверхность, и документация следует за каталогом, а не
наоборот.

Каталог *перечислим* — команда `verum audit --arch-discharges`
выводит каждую запись с её текущим вердиктом для данного
проекта. Каталог также *дополняется только в конец (append-only)*: будущая версия Verum
может добавлять паттерны; существующие паттерны никогда не перенумеровываются и не
удаляются.

## 1. Четыре группы {#1-the-four-bands}

Сорок паттернов делятся на четыре группы по *типу
архитектурной задачи, к которой они относятся*. Группы являются документационными
категориями — все они разделяют одну и ту же инфраструктуру диагностики,
один формат кода RFC (`ATS-V-AP-NNN`) и один и тот же конвейер
аудита.

| Группа | Диапазон | Область | Страница |
|--------|----------|---------|----------|
| **Ядро возможностей и композиции** | AP-001 .. AP-010 | Дисциплина возможностей, алгебра композиции, упорядочение жизненного цикла, дрейф фундамента, смешение регистров, пересечение транзакций / ресурсов, полнота замыкания CVE | [classical](./classical.md) |
| **Онтология границ / жизненного цикла / возможностей** | AP-011 .. AP-026 | Допустимость страты, инварианты границ, сетевое кодирование, аутентификация, дисциплина детерминированных тестов, линейные / аффинные / релевантные разновидности возможностей, контракты персистентности и времени жизни, транзитивный жизненный цикл, расхождение объявления и тела, согласованность фундамента и содержимого | [ontology](./articulation.md) |
| **Модально-темпоральное архитектурное исчисление** | AP-027 .. AP-032 | Темпоральная стабильность, контрфактическая хрупкость, сопряжения рефакторинга, единственность универсального свойства, выполнимость триггеров эволюции, инвариантность функтора наблюдателя Йонеды | [mtac](./mtac.md) |
| **Артикуляционная гигиена CVE** | AP-033 .. AP-040 | Операционализирует примитивы [CVE-архитектуры](../cve/overview.md): использование отозванных ссылок, гипотеза без плана созревания, интерпретация в зрелом корпусе, подмена наблюдателя, безграничный аудит, неявный субстрат, чрезмерное расширение якорения, самореференция без оператора и неподвижной точки | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |

Группы `classical` и `ontology` вместе охватывают то, что
спецификация ATS-V называет *дефектами статической архитектуры* —
нарушения, которые компилятор может разрешить без моделирования времени или
контрфактических сценариев. Группа MTAC отвечает за модально-темпоральную
поверхность (согласно спецификации §20–§23): время как нелинейную решётку,
контрфактические сценарии как парные замены решений, рефакторинги как
сопряжения, наблюдателей как функторы Йонеды. Группа CVE-AH
операционализирует опорные концепции спецификации cve-architecture,
которые были опущены в каноническом выпуске из 32 паттернов:
три смысла E (§2.3.0), объявленная цель (Purpose) для завершения
аудита (§14.6), раскрытие когнитивного субстрата (§1.5),
граница формального якорения (§4.5) и дисциплина нарушителей CVE
[I] / [H] / [✗] (§3.5).

## 2. Каталог в кратком обзоре {#2-the-catalog-at-a-glance}

| Код | Имя | Группа | Чем вызывается |
|-----|-----|--------|----------------|
| AP-001 | CapabilityEscalation | core | тело использует возможность, не объявленную в `requires` |
| AP-002 | CapabilityLeak | core | линейная / аффинная возможность передана за пределы объявленной области видимости |
| AP-003 | DependencyCycle | core | граф `composes_with` содержит цикл |
| AP-004 | TierMixing | core | `cog` уровня N вызывает `cog` уровня M без моста |
| AP-005 | FoundationDrift | core | композиция `cog` с несовместимыми фундаментами без моста |
| AP-006 | RegisterMixing | core | доказательство / разрядка смешивает несовместимые регистры MSFS |
| AP-007 | TxStraddling | core | транзакция пересекает границу `await` без области видимости |
| AP-008 | ResourceStraddling | core | линейный ресурс (дескриптор файла, соединение с БД) переживает свою область видимости |
| AP-009 | LifecycleRegression | core | цепочка цитирования деградирует к строго более низкому рангу жизненного цикла |
| AP-010 | CveIncomplete | core | `cog` в строгом режиме с хотя бы одной отсутствующей осью замыкания CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | `cog` объявляет `MsfsStratum::LAbs` (нарушение AFN-T α) |
| AP-012 | InvariantViolation | ontology | объявленный `BoundaryInvariant` не сохраняется трафиком границы |
| AP-013 | DanglingMessageType | ontology | тип сообщения объявлен без сетевого кодирования (wire encoding) |
| AP-014 | UnauthenticatedCrossing | ontology | граница `Network` без `BoundaryInvariant::AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | тест DST / воспроизведения (replay) зависит от недетерминированных примитивов |
| AP-016 | CapabilityDuplication | ontology | возможность `Linear` использована дважды (нарушение множественности) |
| AP-017 | OrphanCapability | ontology | возможность `Relevant` объявлена, но нигде не задействована |
| AP-018 | MissingHandoff | ontology | возможность композиции не указана в `composes_with` |
| AP-019 | FoundationDowngrade | ontology | сильный фундамент передан через более слабый без моста |
| AP-020 | TimeBoundLeakage | ontology | возможность `TimeBound` переживает объявленный TTL |
| AP-021 | PersistenceMismatch | ontology | возможность `Persist` для операции, которая фактически не является долговечной (durable) |
| AP-022 | CapabilityLaundering | ontology | многошаговая эскалация привилегий через немаркированную границу |
| AP-023 | FoundationForgery | ontology | объявленный фундамент противоречит цитируемому корпусу аксиом |
| AP-024 | TransitiveLifecycleRegression | ontology | транзитивная цепочка цитирования `[T] → … → [H]` |
| AP-025 | DeclarationDrift | ontology | объявленная `Shape` в `@arch_module(...)` расходится с выведенной |
| AP-026 | FoundationContentMismatch | ontology | тело кода использует конструкции из чужого фундамента |
| AP-027 | TemporalInconsistency | mtac | инвариант не выполняется в двух выбранных точках времени |
| AP-028 | CounterfactualBrittleness | mtac | вердикт хрупок при контрфактической замене решения |
| AP-029 | MissedAdjoint | mtac | рефакторинг заявлен без его обратной сопряжённой пары |
| AP-030 | UniversalPropertyViolation | mtac | утверждение о единственности универсального свойства без свидетельства (witness) |
| AP-031 | PhantomEvolution | mtac | объявленный путь эволюции проходит через невыполнимый триггер |
| AP-032 | YonedaInequivalentRefactor | mtac | рефакторинг изменяет функтор наблюдателя (неэквивалентен по Йонеде) |
| AP-033 | RetractedCitationUse | cve-ah | цитирование отозванного артефакта `[✗]` Retracted (спецификация cve-architecture §3.5) |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | гипотеза `[H]` Hypothesis без `@plan(...)` (спецификация cve-architecture §3.5) |
| AP-035 | InterpretationInMatureCorpus | cve-ah | интерпретация `[I]` Interpretation в строгом режиме / зрелом корпусе (спецификация cve-architecture §3.4) |
| AP-036 | ObserverImpersonation | cve-ah | роль наблюдателя не совпадает с регистром утверждения (спецификация cve-architecture §6.7 L6) |
| AP-037 | BoundlessAudit | cve-ah | аудит в строгом режиме против Shape без объявленного `Purpose` (спецификация cve-architecture §14.6) |
| AP-038 | ImplicitSubstrate | cve-ah | строгий `cog` уровня `[T]` без объявленного `CognitiveSubstrate` (спецификация cve-architecture §1.5) |
| AP-039 | AnchoringOverextension | cve-ah | `cog` уровня `[T]` под не-CHL фундаментом без объявленного `FormalAnchoring` (спецификация cve-architecture §4.5) |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | самореферентный паттерн `Shape` (`self` ∈ `composes_with` / цель возможности) без объявленного `SelfReferenceWitness` (спецификация cve-architecture §16; закрывает инвариант архитектурной ревизии R4) |

## 3. Анатомия антипаттерна {#3-the-anatomy-of-an-anti-pattern}

Каждая запись в каталоге имеет идентичную структуру. Сам каталог
*является* спецификацией на уровне типов-уточнений — каждый паттерн представляет собой
предикат, а каждая диагностика — контрпример.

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
│  Diagnostic:  [шаблон ошибки с указателями фрагментов кода]   │
│                                                               │
│  Remediation: [канонический рецепт исправления]               │
│                                                               │
│  Pin test:    минимальная синтетическая Shape для воспроизв.  │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

Три свойства являются опорными:

1. **Код RFC стабилен.** `AP-001` всегда означает
   `CapabilityEscalation`, даже если текстовое объяснение
   переписано. Инструменты, потребляющие отчёты аудита, могут полагаться на
   код как на постоянный идентификатор.
2. **Предикат опубликован.** Предикат каждого антипаттерна
   является частью внешне наблюдаемой поверхности каталога. Не существует
   скрытых паттернов, срабатывающих без записи в этой
   таблице. Предикат в каталоге является каноническим эталоном;
   документация пересказывает его.
3. **Существует фиксирующий тест (pin test).** У каждой записи каталога есть
   синтетический пример для регрессионной фиксации. Шлюз аудита выявил бы
   *ложноотрицательный результат*, если бы паттерн перестал срабатывать на своём
   фиксирующем тесте — фиксация защищает каталог от тихой деградации.

## 4. Уровни серьёзности {#4-severity-levels}

Паттерны срабатывают на одном из трёх уровней серьёзности:

- **Error (ошибка)** — сборка завершается ошибкой. Большинство паттернов групп core и ontology
  являются ошибками, когда `cog` находится в режиме `strict`. Компилятор
  отказывается порождать код.
- **Warning (предупреждение)** — сборка продолжается, но `verum audit` сообщает о
  паттерне. Используется для паттернов, которые могут иметь допустимые
  обходные пути в мягком режиме (например, `AP-001 CapabilityEscalation`
  является предупреждением при `strict = false` и ошибкой в строгом режиме).
- **Hint (подсказка)** — только информационный статус; паттерн является *кандидатом*,
  ожидающим подтверждения дополнительным контекстом. Используется для подсказок
  вывода (например, «рассмотрите возможность явного объявления этой возможности»).

Серьёзность задаётся для пары «паттерн × `cog`»: многие паттерны повышаются до
ошибки при `strict: true` и остаются предупреждениями в мягком режиме. Это
повышение закодировано в выборе `Severity` каждой функции `check_*`.
`verum.toml` позволяет задавать переопределения на уровне проекта через
`[ats_v.severity]`:

```toml
[ats_v.severity]
ap_005_foundation_drift = "warning"   # ← понизить с error
ap_019_foundation_downgrade = "error" # ← всегда error
```

Некоторые паттерны *нельзя* понизить ниже «warning» — те,
сокрытие которых поставило бы под угрозу корректность (большинство паттернов ontology,
затрагивающих доверенную базу, и все паттерны MTAC).

## 5. Фазы {#5-phases}

Паттерны срабатывают в трёх фазах сборки:

- **arch-check** — во время фазы архитектурной проверки типов,
  поочерёдно для каждого `cog`. Большинство паттернов группы core срабатывают здесь.
- **post-arch** — после того как каждый `cog` прошёл архитектурную проверку,
  при обходе межмодульного графа `cog`. Здесь срабатывают транзитивные паттерны
  (`AP-024 TransitiveLifecycleRegression`,
  `AP-022 CapabilityLaundering`) и инварианты уровня корпуса.
- **bundle** — во время аудита, когда `verum audit --bundle` обходит
  весь проект. Здесь срабатывают паттерны MTAC, поскольку им
  требуется полный граф проекта плюс выборки темпоральных / контрфактических /
  наблюдательских данных на входе
  (см. `DiagnosticContext::temporal_samples` /
  `counterfactual_pairs` / `yoneda_observer_diff`).

Фаза паттерна фиксирована; конвейер аудита выполняет фазы по
порядку и агрегирует вердикты.

## 6. Подавления и исключения {#6-suppressions-and-exceptions}

ATS-V предоставляет единственный видимый для аудита механизм подавления:

```verum
@arch_module(
    requires: [...],
    @suppress(AP_005_foundation_drift, "explicitly bridged via core.proof.bridges")
)
module my_app.cross_foundation_proof;
```

Атрибут `@suppress`:

- Указывает конкретный код RFC (без подстановочных знаков).
- Содержит *обязательную строку обоснования*. Обоснование
  сохраняется в хронике аудита.
- *Не* скрывает паттерн от `verum audit`; отчёт аудита
  показывает подавленные паттерны отдельно вместе с их
  обоснованием.

Глобального флага подавления не существует. Нет и `#[allow(...)]`.
Архитектурные дефекты всегда наблюдаемы.

## 7. Рост каталога {#7-catalog-growth}

Каталог дополняется только в конец (append-only):

- Новые паттерны могут добавляться в любом выпуске. Они получают следующий
  неиспользованный код RFC.
- У существующих паттернов может быть переписан *текст описания* или
  улучшена диагностика.
- Существующие паттерны могут быть *разделены* на два более точных паттерна
  (исходный код сохраняется как *устаревший псевдоним*).
- Существующие паттерны могут быть *понижены по серьёзности*, но никогда не
  удаляются.
- Существующие паттерны могут быть *повышены с warning до error* только
  в мажорных выпусках и только с циклом устаревания (deprecation cycle).

Такая дисциплина даёт зависимым кодовым базам стабильную цель. Сборка,
проходящая `verum audit --arch-discharges` сегодня, продолжит
проходить его и в будущих версиях, за исключением строгих
опциональных (opt-in) паттернов.

## 8. Шлюз аудита {#8-the-audit-gate}

`verum audit --arch-discharges` прогоняет каталог и формирует
структурированный отчёт в формате JSON:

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

Отчёт пригоден для архивирования в хрониках аудита. Версия схемы
2 является текущей схемой; старые версии схем
поддерживаются через адаптеры.

## 9. Серьёзность по умолчанию в кратком обзоре {#9-default-severity-at-a-glance}

Частый вопрос: *«сколько из сорока являются ошибками по
умолчанию?»* Значение по умолчанию закодировано в каждой функции `check_*`;
многие паттерны повышаются, когда `Shape.strict == true`. Сводка
ниже отражает картину *строгого режима*:

| Серьёзность | Количество | Паттерны |
|-------------|------------|----------|
| Error | 24 | AP-001..AP-009 (core), AP-011, AP-012, AP-014, AP-015, AP-016, AP-018, AP-019, AP-022, AP-023, AP-024, AP-025, AP-027, AP-028, AP-029, AP-031 |
| Warning | 6 | AP-010 (CveIncomplete в мягком режиме), AP-013, AP-017, AP-020, AP-021, AP-026 |
| Hint | 2 | AP-030 (кандидат UniversalPropertyViolation), AP-032 (кандидат YonedaInequivalentRefactor) |

Чистая сборка в режиме по умолчанию не выдаёт ни одного предупреждения; чистая сборка в строгом режиме
также не содержит подсказок. Многие кодовые базы переходят на строгий режим
постепенно, по отдельным `cog` (через `@arch_module(strict: true)`).

## 10. Поверхность на стороне Verum {#10-verum-side-surface}

Каталог из 40 паттернов представлен на стороне Verum в виде
полноправного перечисления в `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation        // AP-001
    | CapabilityLeak              // AP-002
    // ... 30 more variants
    | YonedaInequivalentRefactor; // AP-032

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text       // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text           // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>     // all 32
public fn anti_pattern_roster_size_invariant() -> Bool            // pin: == 32
```

Модули `cog` на Verum могут перебирать `anti_pattern_full_roster()` для построения
обходов времени выполнения (например, внутрипроцессный аудиторский `cog`, записывающий, какие
паттерны прошла его кодовая база). Размер списка зафиксирован
межсторонним тестом в
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) — добавление кода требует
обновления как `AntiPatternCode::full_list()` на стороне ядра, так и
списка на стороне Verum в одном наборе изменений, а также предоставления новому паттерну
исполняемого контрпримера в `verum_kernel::arch_probe`
(`every_roster_code_has_a_probe` отвергает запись списка, которую ни один прогон не может
фальсифицировать).

Сопутствующие типы:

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

`AntiPatternViolation` несёт полезную нагрузку для двойной аудитории — как
человекочитаемый текст, так и машиночитаемый код RFC, — выдаваемую
фазой ATS-V в виде структурированной диагностики компилятора.

## 11. Статус реализации {#11-implementation-status}

Каждый код в каноническом списке из 40 паттернов имеет соответствующую
функцию `check_*` на стороне ядра. Сопоставление следующее:

| Код AP | Функция проверки | Где находится |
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

Каждая проверка возвращает `Option<AntiPatternViolation>` — `None` означает, что
предикат выполняется (нарушений нет), `Some(v)` содержит структурированную
диагностику. `check_all_anti_patterns` обходит каждую функцию и
агрегирует нарушения. Межсторонний фиксирующий тест в
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
утверждает, что каждая запись в этой таблице имеет соответствующую `pub fn check_*` в
исходном коде, так что перечисление и таблица изменяются синхронно.

## 12. Как паттерн подтверждается (discharged) {#12-how-a-pattern-is-discharged}

Ссылка `@kernel_discharge("kernel_arch_…")` запрашивает у ядра
подтверждение того, что паттерн принудительно проверяется. Ядро отвечает, **выполняя**
канонический контрпример этого паттерна против живых проверяющих функций —
той же точки входа `check_all_anti_patterns`, которую вызывает архитектурная фаза —
и вердикт включает оба контроля:

* контрпример должен быть зарегистрирован с кодом этого паттерна, поэтому
  удалённая, неподключённая или пустая проверка окрашивает подтверждение в красный цвет;
* чистый базовый уровень должен оставаться безмолвным, поэтому проверка, срабатывающая
  без разбора, также не может пройти.

Сорок утверждений, которые когда-то разделяли единый нефальсифицируемый штамп,
таким образом становятся сорока отдельно фальсифицируемыми фактами. Вердикт также фиксирует,
что он был *вычислен*, а не принят на веру по ссылке — см.
[честность доказательств](/ru/docs/verification/proof-honesty#evidence-not-just-a-count)
для разъяснения того, что означают два вида свидетельств и как аудит их подсчитывает.

### Аксиомы закрытия состязательных угроз {#adversarial-closure-axioms}

Помимо декларативных паттернов, модуль `cog` на стороне Verum
`core.architecture.anti_patterns` объявляет аксиомы разрядки ядра,
закрывающие известные векторы атак на декларативную поверхность:

- `kernel_arch_capability_ontology_check` (закрывает AT-1) —
  валидация реестра для `Capability.CustomCapability(Text)` — этот
  вариант несёт один тег `Text`, а не запись `{ tag, schema }`
  (`core/architecture/types.vr:241`).
- `kernel_arch_theorem_cve_required` (закрывает AT-2) —
  `Lifecycle.Theorem(...)` требует замыкания CVE независимо от
  `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (закрывает AT-3) —
  вердикты Йонеды требуют полного канонического списка из 5 наблюдателей.
- `kernel_arch_consumes_format_check` (закрывает AT-5) — принудительная
  проверка формата поля `consumes`.

Группа артикуляционной гигиены CVE (AP-033 .. AP-040) имеет собственные
конечные точки — `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` и
`kernel_arch_self_reference_check`.

Полный анализ векторов атак см. в разделе
[состязательное моделирование угроз](../red-team.md).

## 13. Перекрёстные ссылки {#13-cross-references}

- [Ядро возможностей и композиции (AP-001 .. AP-010)](./classical.md)
- [Онтология границ / жизненного цикла / возможностей (AP-011 .. AP-026)](./articulation.md)
- [Модально-темпоральные антипаттерны (AP-027 .. AP-032)](./mtac.md)
- [Протокол аудита](../audit-protocol.md) — запуск шлюзов.
- [Состязательное моделирование угроз](../red-team.md) — десять векторов
  атак и аксиомы их закрытия.
- [Поверхность операционализации](../operationalisation.md) — полный
  каталог вспомогательных функций над чистыми данными, включая перечислимую
  поверхность антипаттернов.
- [Межсторонние тесты фиксации](../cross-side-pin.md) — дисциплина согласования
  ядра и Verum, фиксирующая размер списка на уровне 32.
- [Три ортогональные оси](../orthogonality.md) — почему `AP-001`
  отлавливает иной класс дефектов, чем система свойств.
