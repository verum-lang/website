---
title: "Операционная когерентность (поверхность stdlib VVA-6)"
sidebar_position: 20
description: "Носители стандартной библиотеки, трёхзначные вердикты разрешимости и уровни верификации для операционной когерентности alpha-cert / epsilon-cert."
locale: "ru"
canonicalId: "verification/coherence"
canonicalSha256: "7f0b2d102a49e4b1"
slug: "/ru/docs/verification/coherence"
---

# Операционная когерентность (поверхность stdlib VVA-6) {#operational-coherence-vva-6-stdlib-surface}

Глава **VVA-6** части B спецификации VVA задаёт дисциплину операционной
когерентности, связывающую α-сертификаты и ε-сертификаты (двойственность AC/OC
из MSFS §10 и Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Пока полное правило разрешения
на уровне ядра ещё ожидает реализации, стандартная библиотека предоставляет
типизированный протокол-носитель, представление свидетеля кругового обхода,
трёхзначный вердикт разрешимости и поверхность уровней верификации, с которыми
работают и пользовательский код, и обходчик аудита.

## Быстрый старт {#quick-start}

Докажите составное постусловие (`result >= a`, `result >= b`, `result >= 0`) под
`@verify(formal)`, чтобы этот контракт согласованно разрешался между стратегиями
верификации:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Когерентные стратегии на лестнице верификации {#coherent-strategies-on-the-verification-ladder}

Три стратегии операционной когерентности являются общими для AST
компилятора (`verum_ast::attr::VerificationMode`) и в стандартной библиотеке
(`core.verify.level.VerificationLevel`):

| Стратегия | ν | Поведение |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + символьное ε-утверждение. Полиномиальное время; бюджет CI ≤ 60 с |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + ε-монитор времени выполнения. Ограничено трассой; ≤ 5 мин |
| `@verify(coherent)` | ω·2+5 | Двунаправленная проверка α/ε (строгая). Однократно экспоненциальное время; ≤ 30 мин |

`core.verify.level.VerificationLevel` предоставляет 12 вариантов (`Runtime`,
`Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), тогда как в AST
компилятора `verum_ast::attr::VerificationMode` определено 13 вариантов (те же
12 плюс `ComplexityTyped` для `@verify(complexity_typed)`).

Предикат `requires_coherence_checker(level)` возвращает `true` тогда и только
тогда, когда `level` является одним из трёх вариантов Coherent, позволяя
диспетчеру верификации (`verum_smt::coherence`) направлять обязательства
операционной когерентности отдельно от стандартного портфеля SMT.

## `core/verify/coherence.vr` — поверхность stdlib {#core-verify-coherence-vr-stdlib-surface}

Модуль `core.verify.coherence` экспортирует свидетеля кругового обхода,
классификатор вердиктов, двунаправленный протокол-носитель, вспомогательные
проекции и эталонный экземпляр тождества:

```verum
mount core.verify.coherence;

// Конструктивный свидетель для тождества кругового обхода Diakrisis 108.T
// α → ε(α) → α(ε(α)) ≃ α и двойственного ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Трёхзначный классификатор для соответствия α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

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

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` также реализует `PartialEq`, `Eq`, `Display` и `Debug`.

### Варианты `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — тривиальный конструктивный свидетель
  тождества, когда α-cert и ε-cert совпадают по построению (например,
  автоиндуцированные воплощения `epsilon(α)`).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — явный свидетель,
  несущий парные теги артикуляции и воплощения, которые устанавливают
  эквивалентность кругового обхода.

### Варианты `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — конечно-аксиоматизированная теорема;
  α/ε оба завершаются за однократно экспоненциальное время согласно Diakrisis
  18.T₂. Именно этот вердикт ожидается для строки когерентности, готовой к
  продакшену.
* **`CoherenceVerdict.SemiDecidable { bound }`** — существует полуразрешающая
  процедура без равномерной границы завершения (например, аксиоматизации
  фреймворков, охватывающие недостижимый кардинал, такие как Lurie HTT или
  Schreiber DCCT). `bound` содержит текст ссылки, описывающий форму
  полуразрешающей процедуры.
* **`CoherenceVerdict.Undecidable { reason }`** — соответствие α-cert / ε-cert
  неразрешимо в общем случае (например, теоремы MSFS с учётом классифицирующих
  стеков, где проверка калибровочной эквивалентности является co-RE).

`coherence_verdict_is_decidable` возвращает `true` только для
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` возвращает `"Decidable"`,
`"SemiDecidable"` или `"Undecidable"` для структурированного вывода аудита.

### Методы доступа `CoherenceCert` {#coherencecert-accessors}

Каждый метод доступа заимствует сертификат; ссылки на его артикуляцию и
воплощение остаются привязанными к этому заимствованию. Классификацию
поддерживают как конкретные сертификаты, так и заимствованные значения
`dyn CoherenceCert`. Реализации обязаны сохранять `round_trip_witness`,
`is_round_trip_id` и `verdict` чистыми (`pure`).

`verify_alpha_epsilon_correspondence` возвращает объявленный вердикт
сертификата, а `cert_is_production_ready` требует одновременно наличия
свидетеля кругового обхода (`is_round_trip_id()`) и вердикта
`CoherenceVerdict.Decidable`.

| Метод доступа | Возвращает | Что сертифицирует |
|---|---|---|
| `theorem_identifier()` | `Text` | Стабильный идентификатор сертифицируемой теоремы (используется обходчиками аудита для перекрёстных ссылок) |
| `articulation_witness()` | `&Articulation` | Проекция α-cert на стороне AC (фреймворк + ссылка) |
| `enactment_witness()` | `&Enactment` | Проекция ε-cert на стороне DC (выведенный α + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Конструктивный свидетель для `α(ε(α)) ≃ α` и `ε(α(ε)) ≃ ε`; `Maybe.None`, если свидетель кругового обхода не установлен |
| `is_round_trip_id()` | `Bool` | Производный запрос: `true` т.и т.т., когда `round_trip_witness()` равен `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Трёхзначная классификация разрешимости |

## Конкретный эталонный экземпляр {#concrete-reference-instance}

`IdentityCoherenceCert` — готовый экземпляр для тривиально
когерентного случая тождества: теорем, чьи α-cert и ε-cert
совпадают (например, теорем, чей ε является автоиндуцированным `epsilon(α)`
по VVA §11.3, где `α(epsilon(α)) = α` — автоиндуцированный круговой обход
Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` возвращает `Maybe.Some(RoundTripWitness.Identity)` из
`round_trip_witness()`, `true` из `is_round_trip_id()` и
`CoherenceVerdict.Decidable` из `verdict()`.

## Обходчик аудита и граница правила ядра {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (и `--format json`) сканирует объявления проекта на
наличие аннотаций `@verify(coherent)`, `@verify(coherent_static)` и
`@verify(coherent_runtime)`. Пока правило двунаправленного соответствия на
уровне ядра остаётся в разработке, обходчик аудита выводит каждое подходящее
объявление со статусом `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Пользовательский код уже сегодня может конструировать конкретные экземпляры
`CoherenceCert` через `core.verify.coherence`, а `verify_alpha_epsilon_correspondence`
предоставляет стабильную сигнатуру точки вызова, к которой стыкуется повторная
проверка соответствия на уровне ядра.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` предоставляет все 12 стратегий верификации
в монотонном ν-ординальном порядке:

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
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

Все вспомогательные функции проекции в `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker` и `is_stricter_than`) обрабатывают все 12 вариантов:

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

В `emits_certificate`:

* `VerificationLevel.Coherent` возвращает `true` (порождает двунаправленного
  свидетеля `CoherenceCert`).
* `VerificationLevel.CoherentStatic` и `VerificationLevel.CoherentRuntime`
  возвращают `false` (только символьный вердикт SMT или мониторинг во время
  выполнения, ограниченный трассой).

## Связанные компоненты {#related-surfaces}

* **[Постепенная верификация](./gradual-verification.md)** — полная лестница
  стратегий верификации, включая варианты Coherent.
* **[Протокол аудита](../architecture-types/audit-protocol.md)** — каталог
  шлюзов `verum audit`, включая `verum audit --coherent`.
* **[Двойственный слой AC/OC](./actic-dual.md)** — носители `core.action.*`
  Articulation / Enactment, лежащие в основе двунаправленного свидетеля.
* **[Координата MSFS](./msfs-coord.md)** — проекция `(Framework, ν, τ)`
  для теорем с уровнями верификации Coherent.
