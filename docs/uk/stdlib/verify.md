---
sidebar_position: 32
title: verify
description: Першокласний API верифікації для коду користувача — вбудовування внутрішньої верифікації компілятора у програми Verum у вигляді ергономічних типів, макросів та запитів.
status: regression-only
locale: "uk"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/uk/docs/stdlib/verify"
---

# `core.verify` — API вбудовування верифікації {#core-verify-verification-embedding-api}

`core.verify` — це користувацька точка входу для вбудовування
верифікації у програми Verum. Вона є доповненням стандартної бібліотеки до
внутрішнього конвеєра верифікації компілятора (диспетчеризація SMT,
видобування доведень, реплей доведень ядром, експорт сертифікатів).

## Філософія проєктування {#design-philosophy}

Компілятор володіє конвеєром верифікації; цей модуль відкриває поверх
нього вузький, ергономічний API, щоб код користувача міг:

1. **Викликати верифікацію на рівні значень** — `assert_verified!(x > 0)`
   перевіряє під час компіляції за семантикою `@verify(proof)`.
2. **Нести свідчення статусу верифікації в типах** — анотації `Verified<T>` /
   `Proven<P>` кодують «для цього значення доведено, що воно задовольняє P».
3. **Запитувати поточний рівень / стратегію верифікації** — бібліотечний
   код, що має поводитися по-різному на рівні доведень та на рівні часу
   виконання, може розгалужуватися за цим параметром.
4. **Прикріплювати директиви верифікації у позиції значень** —
   `@verify(strategy)` / `@trigger(pattern)` / атрибути,
   компоновані з коду користувача.

## Структура модуля {#layout}

| Файл | Вміст |
|---|---|
| `mod.vr` | реекспорти + користувацька поверхня API |
| `level.vr` | перелік `VerificationLevel` + предикати, обізнані про рівень |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + диспетчеризація політик і предикати результатів |
| `certificate.vr` | сертифікати доведень (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | перевірки узгодженості реалізацій (перекриття, правило сироти) |
| `kernel_v0/` | декларації початкових правил та перевірені конструктори виведень |
| `kernel_soundness/` | реєстр метатеорем — доведення коректності самих правил ядра |
| `codegen_soundness/` | реєстр метатеорем — доведення коректності проходів кодогенерації |
| `separation_soundness/` | реєстр метатеорем — коректність логіки розділення |
| `kernel_self_soundness/` | реєстр метатеорем — самокоректність ядра |
| `proof_term_examples/` | корпус канонічних термів доведень |

## Рівні верифікації {#verification-levels}

```verum
// Дванадцять рівнів на одній ординальній шкалі, а не чотири. Немає `Off`:
// `Runtime` (ν = 0) є нижньою межею, і він усе одно перевіряє — динамічно.
public type VerificationLevel is
    | Runtime          // ν = 0     — динамічна перевірка
    | Static           // ν = 1     — потік даних / CBGR / згортання констант
    | Fast             // ν = 2     — обмежений одиничний SMT-розв'язувач
    | Formal           // ν = ω     — повне портфоліо SMT
    | Proof            // ν = ω+1   — тактичне доведення + повторна перевірка ядром
    | Thorough         // ν = ω·2   — формальна перевірка + інваріантні зобов'язання
    | Reliable         // ν = ω·2+1 — ретельна + перехресне узгодження розв'язувачів
    | Certified        // ν = ω·2+2 — надійна + експорт сертифіката
    | CoherentStatic   // ν = ω·2+3 — α-сертифікат + символьне ε-твердження
    | CoherentRuntime  // ν = ω·2+4 — α-сертифікат + ε-монітор часу виконання
    | Coherent         // ν = ω·2+5 — двонапрямлена α/ε-перевірка
    | Synthesize;      // ν ≤ ω·3+1 — обернений пошук по 𝔐
```

`Refinement` і `Termination` не є рівнями — перевірка уточнень
відбувається від `Static` і вище, а зобов'язання завершення надходять із
`Thorough`.

Рівень задається на рівні маніфесту (`[verification].level = "proof"`).
Функції `current_level()` для його зчитування з коду користувача немає; натомість
`core.verify.level` надає набір предикатів над значенням рівня,
яке ПЕРЕДАНО бібліотеці:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // ординал,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // у вигляді ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` повертає `true` для `Runtime` і
`Static`. `Fast`, `Formal`, `Proof` та всі інші стратегії доведень або узгодженості
вимагають успішного доведення. `is_stricter_than` порівнює
ординальні ранги; використовуйте `evaluate_attempt`, щоб визначити, що дозволяє
конкретний результат доведення.

## Свідчення на рівні типів {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` кодує «`Int`, для якого доведено `> 0`». Це
свідчення створюється через `try_verify`, що виконує диспетчеризацію до
SMT-бекенду в межах `@verify(proof)`. Програми, які приймають
аргументи `Verified<...>`, можуть ПРОПУСКАТИ надлишкові перевірки часу виконання, оскільки
тип засвідчує цю властивість.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` — це фантомне свідчення того, що `P` має доведення. Відповідний
терм доведення зберігається в кеші сертифікатів; `proof_term` відновлює
його для подальшої композиції; `replay` повторно перевіряє його проти
довіреного ядра без повторного обходу SMT-розв'язувача.

## API спроби верифікації {#verification-attempt-api}

```verum
// Що знайшов ДОВІДНИК:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Що має зробити КОМПІЛЯТОР. Не є узагальненим і не є звітом
// про доведення — це саме рішення.
public type VerificationOutcome is
    | ElideCheck                    // доведено; прибрати перевірку часу виконання
    | EmitRuntimeCheck              // не доведено; залишити перевірку
    | FallbackWithWarning(Text)     // не доведено; залишити й повідомити
    | HardFail(Text);               // не доведено, і рівень це забороняє

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Ці типи та функції доступні через `core.verify` та
`core.verify.attempt`. `ProofAttempt` фіксує результат довідника;
`evaluate_attempt` відображає цей результат і переданий рівень у підсумок.

| Рівень | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Усі інші стратегії, включно з `Fast` та когерентними режимами | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Невдале доведення зберігає передану причину. Невиконана спроба доведення отримує
діагностику з поясненням, що звернення до розв'язувача не відбувалося. Ця функція
політики не запускає розв'язувач і не перевіряє доведення; результат спроби
передають викликачі.

## Узгодженість {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Вони дзеркалять забезпечення узгодженості компілятора й відкриті
для інструментів (правила лінтера, інтеграція з IDE), яким потрібно звертатися до
тих самих реєстрів.

## Кеш сертифікатів {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Сертифікати адресуються за вмістом через хеш їхнього терма доведення та
серіалізуються для архівування / міжмашинного реплею доведень. `load_certificate +
Proven::replay` — це канонічний спосіб повторно верифікувати доведення на
етапі розгортання без повторного запуску SMT-розв'язувача.

## Статус {#status}

| Файл | Статус | Примітки |
|---|---|---|
| `mod.vr` | **undocumented** | реекспорти — набору тестів відповідності ще немає |
| `level.vr` | **regression-only** | предикати, обізнані про рівень — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` стабільний; допоміжні функції повтору ще в розробці — набору тестів відповідності ще немає |
| `certificate.vr` | **undocumented** | повне збереження/завантаження + адресація за вмістом — набору тестів відповідності ще немає |
| `coherence.vr` | **unverified** | перевірка перекриття + правила сироти — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | модель початкових правил із непрозорими виведеннями — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | реєстр метатеорем (усі доведення коректності зареєстровані) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | реєстр метатеорем — набору тестів відповідності ще немає |
| `separation_soundness/` | **undocumented** | реєстр метатеорем — набору тестів відповідності ще немає |
| `kernel_self_soundness/` | **undocumented** | доведення самокоректності — набору тестів відповідності ще немає |
| `proof_term_examples/` | **undocumented** | канонічний корпус — набору тестів відповідності ще немає |

## Посилання на бік компілятора {#compiler-side-reference}

`core.verify` відкриває ергономічні типи та макроси поверх конвеєра
верифікації компілятора. Сам конвеєр реалізовано в:

  * `crates/verum_smt/` — незалежна від розв'язувача диспетчеризація формальної верифікації
  * `crates/verum_kernel/` — мінімальне довірене ядро для реплею доведень
  * `crates/verum_verification/` — генерація умов верифікації (VC), оркестрація ядра
  * `crates/verum_compiler/src/phases/verification_phase.rs` — інтеграція в конвеєр

Дивіться специфікацію в `docs/verification/`; `core.verify` є
проєкцією цього конвеєра, видимою на рівні часу виконання та бібліотеки.
