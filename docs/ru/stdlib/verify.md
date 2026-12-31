---
sidebar_position: 32
title: verify
description: "Уровни постепенной верификации, диспетчеризация политик попыток доказательства, инспекция конвертов сертификатов, сертификаты согласованности AC/OC и реестры корректности ядра."
status: partial
status_detail: "Тесты соответствия интерпретатора проходят для core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} и core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, покрывая все двенадцать вариантов VerificationLevel, диспетчеризацию политик ProofAttempt, валидацию CertificateSummary, сертификаты согласованности AC/OC, абстрактную схему корректности ядра, а также термы, выводы, правила типизации и вспомогательные леммы разгрузки начальной модели kernel_v0. Модули аксиом разгрузки ядра и паритет нативного AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/ru/docs/stdlib/verify"
---

# `core.verify` — политики верификации, сертификаты и реестры корректности {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` — это модуль стандартной библиотеки Кольца 4 (`language-services`
в `core/rings.toml`), дополняющий конвейер верификации Verum, которым владеет
компилятор. Он чётко разделяется на две поверхности:

1. **Пользовательская поверхность политик и сертификатов** — реэкспортируется
   из корня зонтичного модуля `core.verify.*`:
   - `core.verify.level`: 12-уровневая шкала постепенной верификации, проекция
     на ординалы и предикаты возможностей.
   - `core.verify.attempt`: диспетчеризация политик `ProofAttempt` и
     `VerificationOutcome`, соответствующая таблице устранения проверок
     компилятора.
   - `core.verify.certificate`: инспекция только для чтения конверта
     `CertificateSummary` и валидация схемы.
   - `core.verify.coherence`: операционные сертификаты согласованности
     α-cert ⟺ ε-cert (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Метатеоретическая поверхность и поверхность аттестации корректности** —
   подключается явно по квалифицированному пути, чтобы не загромождать
   пользовательское пространство имён:
   - `core.verify.kernel_soundness`: реестр абстрактной схемы ядра из 38
     правил.
   - `core.verify.kernel_v0`: начальная модель исчисления конструкций (CoC) и
     список аудита из 10 правил.
   - `core.verify.kernel_self_soundness`: аксиомы разгрузки предикативной
     башни отражения.
   - `core.verify.codegen_soundness`: шесть аксиом разгрузки моделирования
     проходов компилятора.
   - `core.verify.separation_soundness`: аксиома разгрузки согласования
     поверхности логики разделения.

## Выбор модуля верификации {#choosing-a-verification-module}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Разбор, сравнение и отображение 12 уровней постепенной верификации (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (реэкспортируется в `core.verify`) |
| Оценка политики устранения проверок для `ProofAttempt` относительно целевого уровня | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (реэкспортируется в `core.verify`) |
| Инспекция и валидация схемы конвертов выпущенных сертификатов доказательств | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (реэкспортируется в `core.verify`) |
| Проверка операционных свидетелей согласованности α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (реэкспортируется в `core.verify`) |
| Аудит реестров правил ядра, термов начальной модели CoC или аксиом разгрузки | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Квалифицированные подмодули `core.verify.*` |
| Непосредственное написание формальных теорем, термов доказательств или логических комбинаторов | [`core.proof`](./proof) или [`core.logic`](./logic) | Смежные модули формальных методов |

## Сопоставление уровней с атрибутами и режимами CLI {#level-attribute-mapping}

| Аннотация `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Гарантия |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Только проверки утверждений во время выполнения |
| `@verify(static)` | `Static` | `proof` | Быстрое синтаксическое / dataflow-подтверждение без тяжёлого SMT |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (по умолчанию) | Стандартная SMT-верификация уточнений и контрактов |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Увеличенный таймаут, портфель решателей, завершаемость и инварианты |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Перекрёстно проверенные обязательства + перепроверенные ядром сертификаты доказательств |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Операционная согласованность AC/OC (α-cert ⟺ ε-cert символьная / времени выполнения / двунаправленная) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Синтез свидетелей (модально ортогональная верхняя граница) |

:::note{title="Поверхность политик и аттестации, а не решатель времени выполнения"}
Компилятор владеет SMT-решением, извлечением доказательств, воспроизведением в
ядре и подписью сертификатов. Функции в `core.verify` оперируют чистыми
значениями политик и метаданных, переданными библиотечному коду: вызов
`evaluate_attempt`, `validate_schema` или `verify_alpha_epsilon_correspondence`
не запускает SMT-решатель и не подделывает проверенную ядром трассу
доказательства.
:::

## Быстрый старт {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Карта модулей {#module-map}

| Подмодуль | Реэкспорт в `core.verify`? | Назначение |
|---|---|---|
| `core.verify.level` | Да | 12-вариантный `VerificationLevel`, проекция на ординалы, разбор и предикаты возможностей |
| `core.verify.attempt` | Да | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` и предикаты исходов |
| `core.verify.certificate` | Да | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, поиск метаданных |
| `core.verify.coherence` | Да | Протокол согласованности α-cert ⟺ ε-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Нет (квалифицированный `mount`) | Реестр `KernelRule` из 38 правил, классификация `LemmaStatus` и запросы переписи |
| `core.verify.kernel_v0` | Нет (квалифицированный `mount`) | Начальная 5-конструкторная модель CoC (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) и `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Нет (квалифицированный `mount`) | Аксиомы `@kernel_discharge` предикативной башни отражения |
| `core.verify.codegen_soundness` | Нет (квалифицированный `mount`) | Шесть аксиом `@kernel_discharge` моделирования проходов кодогенерации |
| `core.verify.separation_soundness` | Нет (квалифицированный `mount`) | Аксиома `@kernel_discharge` согласования поверхности `.vr` ↔ ядро для логики разделения |

---

## Уровни верификации {#verification-levels}

`core.verify.level` определяет двенадцать стратегий разгрузки, строго
упорядоченных по шкале счётных ординалов $\nu = \omega \cdot c + k$. Уровня
`Off` нет: минимальным уровнем является `Runtime` ($\nu = 0$), сохраняющий
динамические проверки. `Refinement` и `Termination` не являются отдельными
уровнями — проверки уточнений (refinement) начинаются на `Static`, а
обязательства завершения и инвариантов вступают на `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — динамическая проверка
    | Static           // ν = 1     — поток данных / CBGR / свёртка констант
    | Fast             // ν = 2     — ограниченный однорешательный SMT
    | Formal           // ν = ω     — полный портфель SMT
    | Proof            // ν = ω+1   — тактическое доказательство + перепроверка ядром
    | Thorough         // ν = ω·2   — formal + обязательства инвариантов
    | Reliable         // ν = ω·2+1 — thorough + согласование нескольких решателей
    | Certified        // ν = ω·2+2 — reliable + экспорт сертификата
    | CoherentStatic   // ν = ω·2+3 — α-cert + символическое ε-утверждение
    | CoherentRuntime  // ν = ω·2+4 — α-cert + ε-монитор времени выполнения
    | Coherent         // ν = ω·2+5 — двунаправленная проверка α/ε
    | Synthesize;      // ν ≤ ω·3+1 — обратный поиск в пространстве синтеза
```

`VerificationLevel` реализует `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(выводит каноническую строку аннотации) и `Debug` (выводит имя варианта).

### Шкала ординалов и матрица возможностей {#ordinal-ladder-and-capability-matrix}

| Вариант | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Функции запросов к уровню {#level-query-functions}

Уровни верификации проекта задаются в `Verum.toml` или через атрибуты
`@verify(<strategy>)`, а не читаются из глобального фонового состояния;
`core.verify.level` предоставляет чистые функции над переданным
`VerificationLevel`:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` чувствительна к регистру и возвращает `Maybe.None` для
  нераспознанных строк.
- `is_stricter_than(a, b)` сравнивает пары ординалов лексикографически по
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` возвращает `true` только для `Runtime` и `Static`;
  `Fast` и все более строгие уровни требуют успешного доказательства.

---

## Диспетчеризация попыток доказательства (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` зеркалирует `verum_verification::level`, чтобы
инструменты и пользовательские библиотеки могли применять ту же политику
устранения проверок и отказов, что и компилятор.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### Таблица решений политики {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| От `Fast` до `Synthesize` (включая когерентные стратегии) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` возвращает `true` для `EmitRuntimeCheck` и
  `FallbackWithWarning(_)`, и `false` для `ElideCheck` и `HardFail(_)`.
- `is_hard_failure` возвращает `true` только для `HardFail(_)`.
- `is_warning` возвращает `true` только для `FallbackWithWarning(_)`.
- И `ProofAttempt`, и `VerificationOutcome` реализуют `PartialEq`, `Eq`, `Clone`
  и `Debug`.

---

## Сводка конверта сертификата (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` предоставляет минимальное представление только для
чтения конверта SMT-сертификата ядра (`verum_kernel::SmtCertificate`).
Конструирование полного воспроизводимого сертификата с байтами трассы
доказательства ограничено ядром, чтобы пользовательский код не мог подделать
трассы.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` возвращает `true` тогда и только тогда, когда
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (версия `0` допускается для устаревших неверсионированных конвертов).
- `get_metadata` сканирует `cert.metadata` в порядке вставки; если ключ
  встречается более одного раза, побеждает первое совпавшее значение.
- `metadata_count` возвращает `cert.metadata.len()`.
- `has_metadata` проверяет наличие ключа по ссылке без поглощения `cert`.
- `CertificateSummary` реализует `PartialEq`, `Eq`, `Clone` и `Debug`.
- О контентно-адресуемом пакетном хранении объектов доказательств внутри
  архивов VBC см. [`core.proof.pcc`](/ru/docs/stdlib/proof#proof-carrying-code-pcc-vr).

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## Операционная согласованность (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` определяет в стандартной библиотеке поверхность
свидетельств для **операционной согласованности AC/OC** — проверки соответствия
между сертификатом артикуляции ($\alpha$-cert через
`core.action.articulation.Articulation`) и сертификатом воплощения
($\varepsilon$-cert через `core.action.enactments.Enactment`) при стратегиях
`@verify(coherent)`.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};
```

### Функции и эталонный экземпляр {#functions-and-reference-instance}

| Символ | Сигнатура / роль |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` только для `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — возвращает `"Decidable"`, `"SemiDecidable"` или `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — читает вердикт разрешимости сертификата |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` т. и т. т., когда `cert.is_round_trip_id()` и `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Конкретная реализация `CoherenceCert` с `@derive(Clone)` для тривиально согласованных теорем, чьи $\alpha$-cert и $\varepsilon$-cert совпадают (`round_trip_witness` возвращает `Maybe.Some(RoundTripWitness.Identity)`, `verdict` возвращает `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` реализует `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) и `Debug`.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Метатеоретическая поверхность и поверхность аттестации корректности {#meta-theoretic-and-soundness-attestation-surface}

Перечисленные ниже пять модулей **не** реэкспортируются через групповой экспорт
из `core.verify`. Подключайте их по квалифицированному пути при написании
аудиторских обходчиков, инспекций метатеории или корпусов доказательств,
ссылающихся на границы разгрузки ядра.

### Реестр корректности правил ядра (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` зеркалирует 38 идентификаторов правил,
разделяемых с `crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`), в семи
фрагментах `RuleCategory` (`CatStructural`, `CatCubical`, `CatRefinement`,
`CatQuotient`, `CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Честная классификация по правилам {#honest-per-rule-classification}

Реестр намеренно различает классификацию в абстрактной схеме, отсутствующие
модельные суждения, исполнимые отказы и ссылки на внешние фреймворки:

| Классификация | Число | Правила | Значение |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Классифицированы как доказанные в **абстрактной схеме правил**; доказательство соответствия всё ещё необходимо, чтобы связать решения исполняемого проверщика с моделью |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Исполнимые проверки ядра, чьи суждения (неравенство модальной глубины, реестр объявлений, строгая позитивность, типизация веток, авторитетный поиск аксиом) не могут быть выражены в абстрактном экспорте |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Явно **отклоняются** исполняемым ядром (отличаются от принятых допущений) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Сохраняют неподтверждённые вышестоящие ссылки на `mathlib4` или `zfc`, маршрутизируемые через `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (нет) | Ноль явных допущений (admit) в реестре |

#### Публичный API {#public-api}

| Модуль / реэкспорт | Символы |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(поля записей и вариантов приватны)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(поля записей и вариантов приватны)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Начальная модель CoC (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` определяет минимальный язык термов исчисления
конструкций в индексах де Брёйна с 5 конструкторами и модель вывода из 10
правил. Обратите внимание, что зонтичные файлы `mod.vr` в каталогах
`kernel_v0`, `kernel_v0/lemmas`, `kernel_self_soundness`, `codegen_soundness`
и `separation_soundness` публично не реэкспортируют свои подмодули;
подключайте листовые подмодули напрямую (например,
`core.verify.kernel_v0.soundness.soundness_roster`). Поля
`RuleSoundnessRecord` и `LemmaStatus` в `kernel_v0.soundness` публичны для
аудиторской инспекции, тогда как поля термов, контекстов и выводов более
низкого уровня остаются приватными для модуля (используйте предоставленные
конструкторы и методы доступа):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, с конструкторами `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application`, а также `same_term`, `substitute`,
  `is_strictly_positive` и `occurs_in`.
- **`Context` и `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  стек типов де Брёйна (`empty`, `depth`, `extend_context`, `lookup`,
  `lookup_shifted`), `ForwardAxiomWitness` и суждение типизации `Judgment`.
- **`Derivation` и `DefinitionalEquality`**: 10-вариантный `Derivation` (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  с конструкторами `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of` и конструкторы правил в `core.verify.kernel_v0.rules.*`.
- **Список аудита (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  возвращает 10 записей `RuleSoundnessRecord` со статусами
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 правила
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) помечены `Proved`, а 6 правил
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`)
  указывают на пять объявлений лемм `@framework` в листовых файлах в
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Начальная модель и промышленное нативное ядро"}
`core.verify.kernel_v0` является начальной моделью со стороны Verum и
**отличается от промышленного нативного проверщика** в `crates/verum_kernel/`.
Пять объявлений в `core.verify.kernel_v0.lemmas/` — это аксиомы `@framework`,
ссылающиеся на внешнюю литературу (`mathlib4` / `zfc`), а не самостоятельные
машинно проверенные доказательства на Verum. Не рассматривайте `kernel_v0` как
независимое доказательство корректности исполняемого проверщика.
:::

### Модули аттестации корректности (аксиомы `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Три специализированных подмодуля объявляют аксиомы `@kernel_discharge(...)` в
паре со ссылками `@framework(...)`, чтобы корпуса доказательств и подкоманды
аудита могли явно ссылаться на метатеоретические и компиляторные границы:

| Модуль | Объявленные аксиомы `@kernel_discharge` | Область действия и примечание о доверии |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Фиксирует границу метатеоретической башни отражения в `ZFC + 2-inacc` (явно признавая теорему Гёделя о неполноте, вместо того чтобы утверждать внутреннюю самонепротиворечивость) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Зеркалирует шесть проходов компилятора, отслеживаемых командой `verum audit --codegen-attestation`; в настоящее время приняты со ссылками на опубликованные диаграммы моделирования, а не механизированные доказательства моделирования на Verum |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Аттестует структурное согласование между `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) и `crates/verum_kernel/` |

---

## Статус соответствия {#conformance-status}

| Подмодуль | Статус | Набор тестов соответствия и примечания |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Зонтичный реэкспорт проверенных подмодулей политик и сертификатов |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 уровней, разбор, проекции на ординалы, предикаты возможностей |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — диспетчеризация политик (`evaluate_attempt`), предикаты исходов и `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, поиск метаданных, `has_metadata` и `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — протокол согласованности α/ε и `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — абстрактная схема суждений, уровни модели вселенных, категории правил, реестр корпуса теорем и классификация `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — синтаксис и подстановка `CoreTerm`, контекст де Брёйна `Context`, `Derivation`/`DefinitionalEquality`, исполняемые правила типизации (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), вспомогательные леммы разгрузки (`beta`, `cartesian`, `eta`, `sub`, `subst`) и список `soundness_roster()` из 10 правил |
| `core.verify.kernel_self_soundness` | **undocumented** | Аксиомы `@kernel_discharge` башни отражения |
| `core.verify.codegen_soundness` | **undocumented** | Аксиомы `@kernel_discharge` моделирования проходов кодогенерации |
| `core.verify.separation_soundness` | **undocumented** | Аксиома `@kernel_discharge` согласования логики разделения |

## Реализация на стороне компилятора {#compiler-side-implementation}

Конвейер верификации компилятора, стоящий за этими объявлениями, находится в:

- `crates/verum_smt/` — решателенезависимая диспетчеризация формальной верификации
- `crates/verum_kernel/` — доверенный проверщик доказательств и верификация сертификатов
- `crates/verum_verification/` — генерация условий верификации и проекция уровней
- `crates/verum_compiler/src/phases/verification_phase.rs` — интеграция в конвейер компилятора

## См. также {#see-also}

- **[Верификация → постепенная верификация](/ru/docs/verification/gradual-verification)** — как уровни `@verify(...)` управляют компиляцией.
- **[Верификация → согласованность](/ru/docs/verification/coherence)** — семантика операционной согласованности α/ε.
- **[Верификация → доверенное ядро](/ru/docs/verification/trusted-kernel)** — архитектура нативного проверщика доказательств.
- **[Верификация → ядро v0](/ru/docs/verification/kernel-v0)** — начальная спецификация CoC.
- **[Верификация → аттестация кодогенерации](/ru/docs/verification/codegen-attestation)** — аттестация моделирования проходов компилятора.
- **[Верификация → башня отражения](/ru/docs/verification/reflection-tower)** — предикативная граница отражения.
- **[Stdlib → proof](/ru/docs/stdlib/proof)** — пакеты доказательств, отражение уточнений, контракты, тактики и мосты к ядру.
- **[Stdlib → logic](/ru/docs/stdlib/logic)** — модальные алгебры Крипке, линейная логика и логика разделения.
