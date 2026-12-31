---
sidebar_position: 32
title: verify
description: "Рівні поступової верифікації, диспетчеризація політик спроб доведення, інспектування конвертів сертифікатів, сертифікати узгодженості AC/OC та реєстри коректності ядра."
status: partial
status_detail: "Тести відповідності інтерпретатора проходять для core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} та core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, охоплюючи всі дванадцять варіантів VerificationLevel, диспетчеризацію політик ProofAttempt, валідацію CertificateSummary, сертифікати узгодженості AC/OC, абстрактну схему коректності ядра, а також терми, виведення, правила типізації й допоміжні леми розрядки початкової моделі kernel_v0. Модулі аксіом розрядки ядра та паритет нативного AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/uk/docs/stdlib/verify"
---

# `core.verify` — Політика верифікації, сертифікати та реєстри коректності {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` — це модуль Кільця 4 (`language-services` у `core/rings.toml`)
стандартної бібліотеки, що супроводжує конвеєр верифікації, яким володіє
компілятор Verum. Він чітко поділяється на дві поверхні:

1. **Користувацька поверхня політик і сертифікатів** — повторно експортується
   в парасольковому корені `core.verify.*`:
   - `core.verify.level`: 12-рівнева драбина поступової верифікації, порядкова
     проєкція та предикати можливостей.
   - `core.verify.attempt`: диспетчеризація політики `ProofAttempt` та
     `VerificationOutcome`, що відповідає таблиці усунення перевірок компілятора.
   - `core.verify.certificate`: інспектування конверта `CertificateSummary` лише
     для читання та валідація схеми.
   - `core.verify.coherence`: сертифікати операційної узгодженості α-cert ⟺ ε-cert
     (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Метатеоретична поверхня та поверхня засвідчення коректності** — підключається
   явно за кваліфікованим шляхом, щоб не захаращувати простір імен користувача:
   - `core.verify.kernel_soundness`: 38-правильний інвентар абстрактної схеми ядра.
   - `core.verify.kernel_v0`: початкова (bootstrap) модель числення конструкцій (CoC)
     та 10-правильний реєстр аудиту.
   - `core.verify.kernel_self_soundness`: аксіоми розрядки предикативної вежі рефлексії.
   - `core.verify.codegen_soundness`: шість аксіом розрядки симуляції проходів компілятора.
   - `core.verify.separation_soundness`: аксіома розрядки узгодження поверхні логіки розділення.

## Вибір модуля верифікації {#choosing-a-verification-module}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Розбір, порівняння та відображення 12 рівнів поступової верифікації (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (реекспортовано в `core.verify`) |
| Оцінювання політики усунення перевірок для `ProofAttempt` щодо цільового рівня | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (реекспортовано в `core.verify`) |
| Інспектування та валідація схеми конвертів випущених сертифікатів доведень | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (реекспортовано в `core.verify`) |
| Перевірка свідчень операційної узгодженості α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (реекспортовано в `core.verify`) |
| Аудит реєстрів правил ядра, термів початкової моделі CoC або аксіом розрядки | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Кваліфіковані підмодулі `core.verify.*` |
| Безпосереднє написання формальних теорем, термів доведень або логічних комбінаторів | [`core.proof`](./proof) або [`core.logic`](./logic) | Суміжні модулі формальних методів |

## Зіставлення рівнів з атрибутами та режимами CLI {#level-attribute-mapping}

| Анотація `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Гарантія |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Лише перевірки тверджень під час виконання |
| `@verify(static)` | `Static` | `proof` | Швидке синтаксичне / потокове виведення без важкого SMT |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (типово) | Стандартна SMT-верифікація уточнень та контрактів |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Розширений таймаут, портфельні перегони, завершуваність та інваріанти |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Перехресно перевірені зобов’язання + повторно перевірені ядром сертифікати доведень |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Операційна узгодженість AC/OC (α-cert ⟺ ε-cert символьна/часу виконання/двонапрямна) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Синтез свідчень (модально ортогональна верхня межа) |

:::note{title="Поверхня політик і засвідчення, а не розв'язувач часу виконання"}
Компілятор володіє SMT-розв'язанням, видобуванням доведень, повторним відтворенням у ядрі
та підписуванням сертифікатів. Функції в `core.verify` оперують чистими значеннями
політик і метаданих, переданими бібліотечному коду: виклик `evaluate_attempt`,
`validate_schema` або `verify_alpha_epsilon_correspondence` не запускає SMT-розв'язувач
і не підробляє перевірену ядром трасу доведення.
:::

## Швидкий старт {#quick-start}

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

## Карта модулів {#module-map}

| Підмодуль | Реекспортується в `core.verify`? | Роль |
|---|---|---|
| `core.verify.level` | Так | 12-варіантний `VerificationLevel`, порядкова проєкція, розбір і предикати можливостей |
| `core.verify.attempt` | Так | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` і предикати результату |
| `core.verify.certificate` | Так | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, пошук метаданих |
| `core.verify.coherence` | Так | Протокол узгодженості α-cert ⟺ ε-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Ні (кваліфікований `mount`) | 38-правильний інвентар `KernelRule`, класифікація `LemmaStatus` і запити перепису |
| `core.verify.kernel_v0` | Ні (кваліфікований `mount`) | Початкова 5-конструкторна модель CoC (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) та `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Ні (кваліфікований `mount`) | Аксіоми `@kernel_discharge` предикативної вежі рефлексії |
| `core.verify.codegen_soundness` | Ні (кваліфікований `mount`) | Шість аксіом `@kernel_discharge` симуляції проходів кодогенерації |
| `core.verify.separation_soundness` | Ні (кваліфікований `mount`) | Аксіома `@kernel_discharge` узгодження `.vr` ↔ поверхня ядра логіки розділення |

---

## Рівні верифікації {#verification-levels}

`core.verify.level` визначає дванадцять стратегій розрядки, суворо впорядкованих
уздовж зліченної порядкової драбини $\nu = \omega \cdot c + k$. Рівня `Off` не існує:
`Runtime` ($\nu = 0$) є нижньою межею і зберігає динамічні перевірки. `Refinement`
і `Termination` не є окремими рівнями — перевірки уточнень починаються з `Static`,
а зобов'язання завершуваності та інваріантів з'являються на рівні `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — динамічна перевірка
    | Static           // ν = 1     — потік даних / CBGR / згортання констант
    | Fast             // ν = 2     — обмежений SMT на одному розв'язувачі
    | Formal           // ν = ω     — повне портфоліо SMT
    | Proof            // ν = ω+1   — тактичне доведення + повторна перевірка ядром
    | Thorough         // ν = ω·2   — формальна верифікація + зобов'язання інваріантів
    | Reliable         // ν = ω·2+1 — thorough + узгодження між розв'язувачами
    | Certified        // ν = ω·2+2 — reliable + експорт сертифіката
    | CoherentStatic   // ν = ω·2+3 — α-cert + символьне ε-твердження
    | CoherentRuntime  // ν = ω·2+4 — α-cert + ε-монітор часу виконання
    | Coherent         // ν = ω·2+5 — двонапрямлена перевірка α/ε
    | Synthesize;      // ν ≤ ω·3+1 — зворотний пошук у просторі синтезу
```

`VerificationLevel` реалізує `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(виводить канонічний рядок анотації) та `Debug` (виводить ім'я варіанта).

### Порядкова драбина та матриця можливостей {#ordinal-ladder-and-capability-matrix}

| Варіант | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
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

### Функції запиту рівнів {#level-query-functions}

Проєктні рівні верифікації налаштовуються у `Verum.toml` або через
атрибути `@verify(<strategy>)`, а не зчитуються з фонового глобального стану;
`core.verify.level` надає чисті функції над переданим `VerificationLevel`:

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

- `parse_level` чутлива до регістру і повертає `Maybe.None` для нерозпізнаних рядків.
- `is_stricter_than(a, b)` порівнює пари ординалів лексикографічно за
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` повертає `true` лише для `Runtime` і `Static`;
  `Fast` та всі суворіші рівні вимагають успішного доведення.

---

## Диспетчеризація спроб доведення (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` віддзеркалює `verum_verification::level`, тож інструменти
та бібліотеки користувача можуть застосовувати точно таку саму політику усунення
перевірок і відмов, як і компілятор.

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

### Таблиця рішень політики {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| Від `Fast` до `Synthesize` (включно з когерентними стратегіями) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` повертає `true` для `EmitRuntimeCheck` і
  `FallbackWithWarning(_)`, та `false` для `ElideCheck` і `HardFail(_)`.
- `is_hard_failure` повертає `true` лише для `HardFail(_)`.
- `is_warning` повертає `true` лише для `FallbackWithWarning(_)`.
- І `ProofAttempt`, і `VerificationOutcome` реалізують `PartialEq`, `Eq`,
  `Clone` та `Debug`.

---

## Зведення конверта сертифіката (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` надає мінімальне, орієнтоване на читання представлення
SMT-конверта сертифіката ядра (`verum_kernel::SmtCertificate`). Конструювання
повного відтворюваного сертифіката з байтами траси доведення обмежене ядром,
щоб код користувача не міг підробити траси.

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

- `validate_schema` повертає `true` тоді й лише тоді, коли
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (версія `0` приймається для застарілих неверсіонованих конвертів).
- `get_metadata` сканує `cert.metadata` у порядку вставлення; якщо ключ трапляється
  більше одного разу, перемагає перше збіжне значення.
- `metadata_count` повертає `cert.metadata.len()`.
- `has_metadata` перевіряє наявність ключа за посиланням без споживання `cert`.
- `CertificateSummary` реалізує `PartialEq`, `Eq`, `Clone` і `Debug`.
- Щодо адресованого за вмістом пакетного зберігання об'єктів доведення всередині
  архівів VBC див. [`core.proof.pcc`](/uk/docs/stdlib/proof#proof-carrying-code-pcc-vr).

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

## Операційна узгодженість (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` визначає поверхню свідчень стандартної бібліотеки для
**операційної узгодженості AC/OC** — перевірки відповідності між сертифікатом
артикуляції ($\alpha$-cert, через `core.action.articulation.Articulation`) та
сертифікатом втілення ($\varepsilon$-cert, через
`core.action.enactments.Enactment`) за стратегій `@verify(coherent)`.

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

### Функції та еталонний екземпляр {#functions-and-reference-instance}

| Символ | Сигнатура / роль |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` лише для `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — повертає `"Decidable"`, `"SemiDecidable"` або `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — зчитує вердикт розв'язності сертифіката |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` тоді й лише тоді, коли `cert.is_round_trip_id()` і `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Конкретна реалізація `@derive(Clone)` протоколу `CoherenceCert` для тривіально узгоджених теорем, чиї $\alpha$-cert і $\varepsilon$-cert збігаються (`round_trip_witness` повертає `Maybe.Some(RoundTripWitness.Identity)`, `verdict` повертає `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` реалізує `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) і `Debug`.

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

## Метатеоретична поверхня та поверхня засвідчення коректності {#meta-theoretic-and-soundness-attestation-surface}

П'ять модулів нижче **не** експортуються гуртом із `core.verify`. Підключайте їх
за кваліфікованим шляхом під час написання обхідників аудиту, інспектування
метатеорії чи корпусів доведень, які посилаються на межі розрядки ядра.

### Реєстр коректності правил ядра (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` віддзеркалює 38 ідентифікаторів правил, спільних із
`crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`), у семи фрагментах `RuleCategory`
(`CatStructural`, `CatCubical`, `CatRefinement`, `CatQuotient`,
`CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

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

#### Чесна поправильна класифікація {#honest-per-rule-classification}

Реєстр навмисно розрізняє класифікацію абстрактної схеми, відсутні
модельні судження, виконувані відмови та зовнішні посилання на фреймворки:

| Класифікація | Кількість | Правила | Значення |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Класифіковано як доведені в **абстрактній схемі правил**; усе ще потрібне доведення відповідності, щоб пов'язати рішення виконуваного перевіряльника з моделлю |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Виконувані перевірки ядра, чиє судження (нерівність модальної глибини, реєстр оголошень, сувора позитивність, типізація гілок, авторитетний пошук аксіом) не може бути виражене в абстрактному експорті |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Явно **відхиляються** виконуваним ядром (на відміну від прийнятих без доведення припущень) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Зберігають неперевірені висхідні посилання на `mathlib4` або `zfc`, маршрутизовані через `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | *(немає)* | Нуль явних припущень (admits) у реєстрі |

#### Публічний API {#public-api}

| Модуль / реекспорт | Символи |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(поля записів/варіантів приватні)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(поля записів/варіантів приватні)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Початкова модель CoC (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` визначає мінімальну 5-конструкторну мову термів
числення конструкцій де Брейна та 10-правильну модель виведення. Зауважте, що
парасолькові файли `mod.vr` у `kernel_v0`, `kernel_v0/lemmas`,
`kernel_self_soundness`, `codegen_soundness` і `separation_soundness` не
реекспортують свої підмодулі публічно; монтуйте листові підмодулі напряму
(наприклад, `core.verify.kernel_v0.soundness.soundness_roster`). Поля
`RuleSoundnessRecord` і `LemmaStatus` у `kernel_v0.soundness` є публічними для
аудиторського інспектування, тоді як поля термів, контекстів і виведень нижчого
рівня залишаються приватними для модуля (використовуйте надані конструктори та
методи доступу):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, із конструкторами `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application`, а також `same_term`, `substitute`,
  `is_strictly_positive` і `occurs_in`.
- **`Context` і `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  стек типів де Брейна (`empty`, `depth`, `extend_context`, `lookup`,
  `lookup_shifted`), `ForwardAxiomWitness` і судження типізації `Judgment`.
- **`Derivation` і `DefinitionalEquality`**: 10-варіантний `Derivation` (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  із конструкторами `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of` і конструктори правил у `core.verify.kernel_v0.rules.*`.
- **Реєстр аудиту (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  повертає 10 записів `RuleSoundnessRecord` зі статусом
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 правила
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) позначені як `Proved`, а 6 правил
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) вказують
  на п'ять оголошень лем `@framework` у листових файлах під
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Початкова модель проти продуктивного нативного ядра"}
`core.verify.kernel_v0` є початковою моделлю на боці Verum і **відрізняється від
продуктивного нативного перевіряльника** в `crates/verum_kernel/`. П'ять оголошень
у `core.verify.kernel_v0.lemmas/` є аксіомами `@framework`, що цитують зовнішню
літературу (`mathlib4` / `zfc`), а не самостійними машинно-перевіреними доведеннями
Verum. Не трактуйте `kernel_v0` як незалежне доведення коректності виконуваного
перевіряльника.
:::

### Модулі засвідчення коректності (аксіоми `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Три спеціалізовані підмодулі оголошують аксіоми `@kernel_discharge(...)`, поєднані з
посиланнями `@framework(...)`, щоб корпуси доведень і підкоманди аудиту могли явно
посилатися на метатеоретичні й компіляторні межі:

| Модуль | Оголошені аксіоми `@kernel_discharge` | Сфера дії та примітка про довіру |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Фіксує метатеоретичну межу вежі рефлексії в `ZFC + 2-inacc` (явно визнаючи теорему Геделя про неповноту замість претензії на внутрішню самоузгодженість) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Віддзеркалює шість проходів компілятора, відстежуваних `verum audit --codegen-attestation`; наразі прийняті з посиланнями на опубліковані діаграми симуляції замість механізованих доведень симуляції у Verum |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Засвідчує структурну узгодженість між `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) та `crates/verum_kernel/` |

---

## Статус відповідності {#conformance-status}

| Підмодуль | Статус | Набір відповідності та примітки |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Парасолькові реекспорти верифікованих підмодулів політик і сертифікатів |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 рівнів, розбір, порядкові проєкції, предикати можливостей |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — диспетчеризація політик (`evaluate_attempt`), предикати результату та `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, пошук метаданих, `has_metadata` та `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — протокол узгодженості α/ε та `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — абстрактна схема суджень, рівні моделі всесвітів, категорії правил, інвентар корпусу теорем і класифікація `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — синтаксис і підстановка `CoreTerm`, контекст де Брейна `Context`, `Derivation`/`DefinitionalEquality`, виконувані правила типізації (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), допоміжні леми розрядки (`beta`, `cartesian`, `eta`, `sub`, `subst`) і 10-правильний `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | Аксіоми `@kernel_discharge` вежі рефлексії |
| `core.verify.codegen_soundness` | **undocumented** | Аксіоми `@kernel_discharge` симуляції проходів кодогенерації |
| `core.verify.separation_soundness` | **undocumented** | Аксіома `@kernel_discharge` узгодження логіки розділення |

## Реалізація на боці компілятора {#compiler-side-implementation}

Конвеєр верифікації компілятора, що підтримує ці оголошення, розташований у:

- `crates/verum_smt/` — незалежна від розв'язувача диспетчеризація формальної верифікації
- `crates/verum_kernel/` — довірений перевіряльник доведень та верифікація сертифікатів
- `crates/verum_verification/` — генерація умов верифікації та проєкція рівнів
- `crates/verum_compiler/src/phases/verification_phase.rs` — інтеграція з конвеєром компілятора

## Див. також {#see-also}

- **[Верифікація → поступова верифікація](/uk/docs/verification/gradual-verification)** — як рівні `@verify(...)` керують компіляцією.
- **[Верифікація → узгодженість](/uk/docs/verification/coherence)** — семантика операційної узгодженості α/ε.
- **[Верифікація → довірене ядро](/uk/docs/verification/trusted-kernel)** — архітектура нативного перевіряльника доведень.
- **[Верифікація → kernel v0](/uk/docs/verification/kernel-v0)** — специфікація початкової CoC.
- **[Верифікація → засвідчення кодогенерації](/uk/docs/verification/codegen-attestation)** — засвідчення симуляції проходів компілятора.
- **[Верифікація → вежа рефлексії](/uk/docs/verification/reflection-tower)** — межа предикативної рефлексії.
- **[Stdlib → proof](/uk/docs/stdlib/proof)** — пакети доведень, рефлексія уточнень, контракти, тактики та мости ядра.
- **[Stdlib → logic](/uk/docs/stdlib/logic)** — алгебри модальної логіки Кріпке, лінійної логіки та логіки розділення.
