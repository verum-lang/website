---
sidebar_position: 32
title: verify
description: "API верификации первого класса для пользовательского кода — встраивание внутренней верификации компилятора в программы на Verum в виде эргономичных типов, макросов и запросов."
status: regression-only
locale: "ru"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/ru/docs/stdlib/verify"
---

# `core.verify` — API встраивания верификации {#core-verify-verification-embedding-api}

`core.verify` — это пользовательская точка входа для встраивания верификации в программы на Verum. Этот модуль дополняет в стандартной библиотеке внутренний конвейер верификации компилятора (диспетчеризацию SMT, извлечение доказательств, воспроизведение в доверенном ядре и экспорт сертификатов).

## Философия проектирования {#design-philosophy}

Конвейер верификации принадлежит компилятору; данный модуль предоставляет поверх него узкий эргономичный API, чтобы пользовательский код мог:

1. **Вызывать верификацию на уровне значений** — `assert_verified!(x > 0)`
   выполняет проверку на этапе компиляции в семантике `@verify(proof)`.
2. **Переносить свидетельства статуса верификации в типах** — аннотации
   `Verified<T>` / `Proven<P>` кодируют утверждение «доказано, что это значение удовлетворяет P».
3. **Запрашивать текущий уровень или стратегию верификации** — библиотечный
   код, поведение которого должно различаться на уровне доказательств и на уровне времени выполнения, может ветвиться по этому признаку.
4. **Прикреплять директивы верификации в позиции значений** —
   атрибуты `@verify(strategy)` / `@trigger(pattern)`, композируемые из пользовательского кода.

## Структура {#layout}

| Файл | Содержимое |
|---|---|
| `mod.vr` | реэкспорты и пользовательский интерфейс |
| `level.vr` | перечисление `VerificationLevel` и предикаты, учитывающие уровень |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome`, а также диспетчеризация политик и предикаты исходов |
| `certificate.vr` | сертификаты доказательств (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | проверки когерентности реализаций (перекрытия, правило сирот) |
| `kernel_v0/` | объявления правил начальной загрузки и проверяемые конструкторы выводов |
| `kernel_soundness/` | реестр метатеорем — доказательства корректности самих правил ядра |
| `codegen_soundness/` | реестр метатеорем — доказательства корректности проходов кодогенерации |
| `separation_soundness/` | реестр метатеорем — корректность логики разделения |
| `kernel_self_soundness/` | реестр метатеорем — самокорректность ядра |
| `proof_term_examples/` | корпус канонических термов доказательств |

## Уровни верификации {#verification-levels}

```verum
// Двенадцать уровней на одной ординальной лестнице, а не четыре. Уровня `Off` не существует:
// базовый уровень `Runtime` (ν = 0) всё равно выполняет проверку — динамически.
public type VerificationLevel is
    | Runtime          // ν = 0     — динамическая проверка
    | Static           // ν = 1     — анализ потока данных / CBGR / свёртка констант
    | Fast             // ν = 2     — ограниченный вызов одного SMT-решателя
    | Formal           // ν = ω     — полный портфель SMT-решателей
    | Proof            // ν = ω+1   — тактическое доказательство + перепроверка ядром
    | Thorough         // ν = ω·2   — formal + обязательства по инвариантам
    | Reliable         // ν = ω·2+1 — thorough + согласование между решателями
    | Certified        // ν = ω·2+2 — reliable + экспорт сертификата
    | CoherentStatic   // ν = ω·2+3 — α-сертификат + символьное ε-утверждение
    | CoherentRuntime  // ν = ω·2+4 — α-сертификат + ε-монитор времени выполнения
    | Coherent         // ν = ω·2+5 — двусторонняя проверка α/ε
    | Synthesize;      // ν ≤ ω·3+1 — обратный поиск по 𝔐
```

`Refinement` и `Termination` не являются уровнями — проверка типов-уточнений выполняется начиная с уровня `Static` и выше, а обязательства завершения появляются на уровне `Thorough`.

Уровень задаётся на уровне манифеста (`[verification].level = "proof"`). В пользовательском коде нет функции `current_level()`, чтобы прочитать его обратно; вместо этого `core.verify.level` предлагает набор предикатов над значением уровня, которое ПЕРЕДАНО библиотеке:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // ординал,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // в виде ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` возвращает `true` для `Runtime` и `Static`. `Fast`, `Formal`, `Proof` и все остальные стратегии доказательства или когерентности требуют успешного доказательства. `is_stricter_than` сравнивает ординальные ранги; используйте `evaluate_attempt`, чтобы определить, что допускает конкретный результат доказательства.

## Свидетельства на уровне типов {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` кодирует «значение `Int`, для которого доказано `> 0`». Свидетельство создаётся с помощью `try_verify`, который обращается к SMT-бэкенду в режиме `@verify(proof)`. Программы, принимающие аргументы `Verified<...>`, могут ПРОПУСКАТЬ избыточные проверки во время выполнения, поскольку сам тип свидетельствует о выполнении свойства.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` — это фантомное свидетельство того, что у `P` есть доказательство. Базовый терм доказательства хранится в кэше сертификатов; `proof_term` извлекает его для дальнейшей композиции; `replay` повторно проверяет его с помощью доверенного ядра без повторного запуска SMT-решателя.

## API попытки верификации {#verification-attempt-api}

```verum
// Что обнаружил ПРОВЕРЩИК (доказатель):
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Что должен сделать КОМПИЛЯТОР. Не является обобщённым типом и не служит
// отчётом о доказательстве — это принятое решение.
public type VerificationOutcome is
    | ElideCheck                    // доказано; удалить проверку времени выполнения
    | EmitRuntimeCheck              // не доказано; сохранить проверку
    | FallbackWithWarning(Text)     // не доказано; сохранить и предупредить
    | HardFail(Text);               // не доказано, а уровень это запрещает

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Эти типы и функции доступны через `core.verify` и `core.verify.attempt`. `ProofAttempt` фиксирует результат работы доказателя; `evaluate_attempt` сопоставляет этот результат и заданный уровень с итоговым решением.

| Уровень | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Все остальные стратегии, включая `Fast` и когерентные режимы | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Неудавшееся доказательство сохраняет переданную причину. Непредпринятое доказательство получает диагностическое сообщение о том, что попытка вызова решателя не выполнялась. Эта функция политики не вызывает решатель и не проверяет доказательство; результат попытки передаётся вызывающей стороной.

## Когерентность {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Эти функции отражают правила обеспечения когерентности компилятора и предоставляются для инструментов (линтеров, интеграции с IDE), которым необходимо обращаться к тем же реестрам.

## Кэш сертификатов {#certificate-cache}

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

Сертификаты адресуются по содержимому через хэш их терма доказательства и сериализуются для архивирования и межмашинного воспроизведения доказательств. Комбинация `load_certificate + Proven::replay` — канонический способ перепроверить доказательство при развёртывании без повторного запуска SMT-решателя.

## Статус {#status}

| Файл | Статус | Примечания |
|---|---|---|
| `mod.vr` | **undocumented** | реэкспорты — набора тестов соответствия пока нет |
| `level.vr` | **regression-only** | предикаты уровней — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` стабилен; вспомогательные функции повтора пока не реализованы — набора тестов соответствия пока нет |
| `certificate.vr` | **undocumented** | полное сохранение/загрузка и контентная адресация — набора тестов соответствия пока нет |
| `coherence.vr` | **unverified** | проверка перекрытий и сирот — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | модель правил начальной загрузки с непрозрачными выводами — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | реестр метатеорем (все доказательства корректности зарегистрированы) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | реестр метатеорем — набора тестов соответствия пока нет |
| `separation_soundness/` | **undocumented** | реестр метатеорем — набора тестов соответствия пока нет |
| `kernel_self_soundness/` | **undocumented** | доказательства самокорректности — набора тестов соответствия пока нет |
| `proof_term_examples/` | **undocumented** | канонический корпус — набора тестов соответствия пока нет |

## Ссылка на сторону компилятора {#compiler-side-reference}

`core.verify` предоставляет эргономичные типы и макросы поверх конвейера верификации компилятора. Сам конвейер реализован в:

  * `crates/verum_smt/` — не зависящая от решателя диспетчеризация формальной верификации
  * `crates/verum_kernel/` — минимальное доверенное ядро для воспроизведения доказательств
  * `crates/verum_verification/` — генерация условий верификации (VC), оркестрация ядра
  * `crates/verum_compiler/src/phases/verification_phase.rs` — интеграция в конвейер компиляции

Спецификацию см. в `docs/verification/`; `core.verify` является проекцией этого конвейера, видимой во время выполнения и на уровне библиотеки.
