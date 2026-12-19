---
title: "Операционная когерентность (предварительный обзор stdlib VVA-6)"
sidebar_position: 20
description: "Документация Verum: операционная когерентность (предварительный обзор stdlib VVA-6)."
locale: "ru"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/ru/docs/verification/coherence"
---

# Операционная когерентность (предварительный обзор stdlib VVA-6, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

Глава **VVA-6** части B спецификации VVA требует правила ядра, которое решает
соответствие α-cert ⟺ ε-cert (двойственность AC/OC из MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Полное правило ядра заблокировано на уровне
препринта на слое ядра; **M4.E** поставляет поверхность на стороне stdlib,
к которой это правило ядра будет стыковаться после реализации.

## Трёхстратегийная лестница верификации {#three-strategy-verify-ladder}

Соответствующие стратегии `@verify(...)` уже реализованы на стороне
Rust (`verum_ast::attr::VerificationMode`) и теперь отражены в
stdlib Verum (`core/verify/level.vr::VerificationLevel`):

| Стратегия | ν | Поведение |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + символьное ε-утверждение. Полиномиальное время; бюджет CI ≤ 60 с |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + ε-монитор времени выполнения. Ограничено трассой; ≤ 5 мин |
| `@verify(coherent)` | ω·2+5 | Двунаправленная проверка α/ε (строгая). Однократно экспоненциальное время; ≤ 30 мин |

До M4.E перечисление `VerificationLevel` в stdlib содержало только 9 базовых стратегий;
тройка Coherent жила только на стороне Rust, создавая расхождение между
stdlib и Rust. После M4.E обе стороны согласованы по 12 вариантам
(Runtime / Static / Fast / Formal / Proof / Thorough / Reliable /
Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

Новый предикат `requires_coherence_checker(level)` возвращает `true`
тогда и только тогда, когда уровень является одним из трёх вариантов Coherent —
он используется развилкой диспетчеризации SMT `verum_smt::coherence` для маршрутизации
к проверщику операционной когерентности вместо стандартного портфеля.

## `core/verify/coherence.vr` — поверхность stdlib {#core-verify-coherence-vr-stdlib-surface}

Модуль поставляет:

```verum
mount core.verify.coherence;

// Трёхзначный классификатор для соответствия α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### Варианты `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — конечно-аксиоматизированная теорема; α/ε оба завершаются
  за однократно экспоненциальное время согласно Diakrisis 18.T₂. Именно этот
  вердикт корпус `audit-reports/round-trip.json` ожидает для строки
  «готово к продакшену».
* **`SemiDecidable { bound }`** — существует полуразрешающая процедура, но нет
  равномерной границы завершения. Типичный случай: аксиоматизация фреймворка
  охватывает недостижимый кардинал (Lurie HTT, Schreiber DCCT).
  `bound` — это текст ссылки, описывающий форму полуразрешающей процедуры.
* **`Undecidable { reason }`** — соответствие α-cert / ε-cert неразрешимо
  в общем случае. Типичный случай: теоремы MSFS с учётом классифицирующих
  стеков, где проверщик калибровочной эквивалентности является co-RE.

### Методы доступа `CoherenceCert` {#coherencecert-accessors}

Каждый метод доступа заимствует сертификат. Ссылки на его артикуляцию и
воплощение остаются привязанными к этому заимствованию. Классификацию
поддерживают как конкретный сертификат, так и заимствованный `dyn CoherenceCert`.
Реализации обязаны сохранять `is_round_trip_id` и `verdict` чистыми (`pure`).
Первая функция верификации возвращает объявленный вердикт сертификата.
Проверка готовности требует одновременно тождественности кругового обхода и
разрешимого вердикта.

| Метод доступа | Возвращает | Что сертифицирует |
|---|---|---|
| `theorem_identifier()` | `Text` | Стабильный идентификатор сертифицируемой теоремы (используется обходчиками аудита для перекрёстных ссылок) |
| `articulation_witness()` | `&Articulation` | Проекция α-cert на стороне AC (фреймворк + ссылка) |
| `enactment_witness()` | `&Enactment` | Проекция ε-cert на стороне DC (выведенный α + ε) |
| `is_round_trip_id()` | `Bool` | `true` т.и т.т., когда `α(ε(α)) ≃ α` И `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Трёхзначная классификация разрешимости |

## Конкретный эталонный экземпляр {#concrete-reference-instance}

`IdentityCoherenceCert` — готовый экземпляр для тривиально
когерентного случая тождества: теорем, чьи α-cert и ε-cert
идентичны (например, теорем, чей ε является автоиндуцированным `epsilon(α)`
по VVA §11.3, где `α(epsilon(α)) = α` — автоиндуцированный круговой обход
Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

Этот экземпляр всегда сообщает `is_round_trip_id() == true` и
`verdict() == Decidable` — автоиндуцированные воплощения
конечно-аксиоматизированы согласно Diakrisis 18.T₂.

## Архитектурное примечание — стыковка правила ядра {#architectural-note-kernel-rule-docking}

До M4.E соответствующие маркеры `@verify(coherent)` в корпусе MSFS /
Diakrisis проходили через `verum audit --coherent`, который
сообщал `Status::Pending` для каждой строки — поверхность аудита была
выпущена раньше носителя в stdlib. После M4.E:

1. Протокол-носитель на месте.
2. Пользовательский код может конструировать конкретные экземпляры.
3. Обходчик аудита сможет корректно классифицировать разрешимость, когда
   появится правило ядра.

Когда появится полное правило ядра VVA-6 (зависимость от препринта),
чистая функция `verify_alpha_epsilon_correspondence` станет суждением,
повторно проверяемым ядром. До появления правила она служит поверхностью в стиле
stdlib, к которой диспетчеризуется обходчик аудита; после появления правила она
остаётся той же функцией, но с повторной проверкой ядром в каждой точке вызова.

## `core/verify/level.vr` — расширенный `VerificationLevel` {#core-verify-level-vr-extended-verificationlevel}

Перечисление `VerificationLevel` в stdlib Verum было расширено с 9 до 12
вариантов в M4.E:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3  (НОВОЕ в M4.E)
    | CoherentRuntime  // ν = ω·2+4  (НОВОЕ в M4.E)
    | Coherent         // ν = ω·2+5  (НОВОЕ в M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Все блоки `match` в `level.vr` были заново сделаны исчерпывающими (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`emits_certificate`). Новый предикат `requires_coherence_checker`
возвращает `true` для трёх вариантов Coherent:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

Также была обновлена `emits_certificate` — `Coherent` теперь возвращает `true`
(она порождает `CoherenceCert`); `CoherentStatic` / `CoherentRuntime`
возвращают `false` (только вердикт SMT / ограничено трассой).

## Связанные компоненты {#related-surfaces}

* **[Постепенная верификация](./gradual-verification.md)** — полный
  справочник 9-стратегийной лестницы (теперь расширенной до 12 с вариантами
  Coherent).
* **[`verum audit --coherent`](./actic-dual)** — обходчик аудита
  операционной когерентности (потребитель `CoherenceCert`).
* **[Двойственный слой AC/OC](./actic-dual)** — носители `core.action.*`
  Articulation / Enactment, лежащие в основе двунаправленного свидетеля.
* **[Координата MSFS](./msfs-coord)** — проекция `(Framework, ν, τ)`
  для теорем с уровнями верификации Coherent.
