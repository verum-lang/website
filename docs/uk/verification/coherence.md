---
title: "Операційна когерентність (інтерфейс VVA-6 у stdlib)"
sidebar_position: 20
description: "Носії стандартної бібліотеки, тризначні вердикти розв'язності та рівні верифікації для операційної когерентності alpha-cert / epsilon-cert."
locale: "uk"
canonicalId: "verification/coherence"
canonicalSha256: "7f0b2d102a49e4b1"
slug: "/uk/docs/verification/coherence"
---

# Операційна когерентність (інтерфейс VVA-6 у stdlib) {#operational-coherence-vva-6-stdlib-surface}

Розділ **VVA-6** частини B специфікації VVA визначає дисципліну операційної
когерентності, що пов'язує α-сертифікати та ε-сертифікати (дуальність AC/OC з
MSFS §10 та Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Поки повне правило прийняття
рішень на рівні ядра ще очікує впровадження, стандартна бібліотека надає
типізований протокол-носій, подання свідчення туди-й-назад (round-trip),
тризначний вердикт розв'язності та інтерфейс рівнів верифікації, якими
користуються як код користувача, так і обхідник аудиту.

## Швидкий старт {#quick-start}

Доведіть багатоумовну післяумову (`result >= a`, `result >= b`, `result >= 0`)
із `@verify(formal)`, щоб той самий контракт узгоджено виконувався в усіх
стратегіях верифікації:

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

## Когерентні стратегії на драбині верифікації {#coherent-strategies-on-the-verification-ladder}

Три стратегії операційної когерентності є спільними для AST компілятора
(`verum_ast::attr::VerificationMode`) та у стандартній бібліотеці
(`core.verify.level.VerificationLevel`):

| Стратегія | ν | Поведінка |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + символічне ε-твердження. Поліноміальний час; бюджет CI ≤ 60 с |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + монітор ε часу виконання. Обмеження за трасою; ≤ 5 хв |
| `@verify(coherent)` | ω·2+5 | Двонапрямлена перевірка α/ε (сувора). Одноекспоненційний час; ≤ 30 хв |

`core.verify.level.VerificationLevel` відкриває 12 варіантів (`Runtime`,
`Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), тоді як AST
компілятора `verum_ast::attr::VerificationMode` визначає 13 варіантів (ті самі
12 плюс `ComplexityTyped` для `@verify(complexity_typed)`).

Предикат `requires_coherence_checker(level)` повертає `true` тоді і тільки
тоді, коли `level` належить до одного з трьох варіантів Coherent, що дозволяє
диспетчеризації верифікації (`verum_smt::coherence`) маршрутизувати
зобов'язання операційної когерентності окремо від стандартного портфоліо SMT.

## `core/verify/coherence.vr` — інтерфейс стандартної бібліотеки {#core-verify-coherence-vr-stdlib-surface}

Модуль `core.verify.coherence` експортує свідчення туди-й-назад (round-trip),
класифікатор вердиктів, двонапрямлений протокол-носій, допоміжні проєкції
та еталонний екземпляр тотожності:

```verum
mount core.verify.coherence;

// Конструктивне свідчення для тотожності туди-й-назад Diakrisis 108.T
// α → ε(α) → α(ε(α)) ≃ α та дуальної ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Тризначний класифікатор для відповідності α-cert ⟺ ε-cert.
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

`CoherenceVerdict` також реалізує `PartialEq`, `Eq`, `Display` і `Debug`.

### Варіанти `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — тривіальне конструктивне свідчення
  тотожності, коли α-cert та ε-cert збігаються за побудовою (наприклад,
  автоіндуковані втілення `epsilon(α)`).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — явне свідчення,
  яке несе парні мітки артикуляції та втілення, що встановлюють еквівалентність
  туди-й-назад.

### Варіанти `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — скінченно аксіоматизована теорема; α та ε
  обидва завершуються за одноекспоненційний час згідно з Diakrisis 18.T₂.
  Саме такий вердикт очікується для рядка когерентності, готового до
  промислової експлуатації.
* **`CoherenceVerdict.SemiDecidable { bound }`** — процедура напіврозв'язування
  існує без рівномірної межі завершення (наприклад, аксіоматизації каркасу,
  що охоплюють недосяжний кардинал, як-от Lurie HTT або Schreiber DCCT).
  `bound` несе текст цитування, що описує форму процедури напіврозв'язування.
* **`CoherenceVerdict.Undecidable { reason }`** — відповідність α-cert / ε-cert
  є нерозв'язною в загальному випадку (наприклад, теореми MSFS, чутливі до
  класифікаційного стека, де перевірка калібрувальної еквівалентності є co-RE).

`coherence_verdict_is_decidable` повертає `true` лише для
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` формує `"Decidable"`,
`"SemiDecidable"` або `"Undecidable"` для структурованого виведення аудиту.

### Аксесори `CoherenceCert` {#coherencecert-accessors}

Кожен аксесор запозичує сертифікат; посилання на його артикуляцію та
втілення (enactment) залишаються прив'язаними до цього запозичення. Як
конкретні сертифікати, так і запозичені значення `dyn CoherenceCert`
підтримують класифікацію. Реалізації повинні зберігати `round_trip_witness`,
`is_round_trip_id` та `verdict` чистими (pure).

`verify_alpha_epsilon_correspondence` повертає оголошений вердикт сертифіката,
а `cert_is_production_ready` вимагає як наявного свідчення туди-й-назад
(`is_round_trip_id()`), так і вердикту `CoherenceVerdict.Decidable`.

| Аксесор | Повертає | Що засвідчує |
|---|---|---|
| `theorem_identifier()` | `Text` | Стабільний ідентифікатор для сертифікованої теореми (використовується обхідниками аудиту для перехресних посилань) |
| `articulation_witness()` | `&Articulation` | Проєкція α-cert з боку AC (каркас + цитування) |
| `enactment_witness()` | `&Enactment` | Проєкція ε-cert з боку DC (виведені α + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Конструктивне свідчення для `α(ε(α)) ≃ α` та `ε(α(ε)) ≃ ε`; `Maybe.None`, якщо свідчення туди-й-назад не встановлено |
| `is_round_trip_id()` | `Bool` | Похідний запит: `true` т. і т. т., коли `round_trip_witness()` є `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Тризначна класифікація розв'язності |

## Конкретний еталонний екземпляр {#concrete-reference-instance}

`IdentityCoherenceCert` — це готовий екземпляр для тривіально когерентного
тотожного випадку — теорем, чиї α-cert та ε-cert збігаються (наприклад,
теорем, чий ε є автоіндукованим `epsilon(α)` згідно з VVA §11.3, де
`α(epsilon(α)) = α` є автоіндукованою тотожністю туди-й-назад Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` повертає `Maybe.Some(RoundTripWitness.Identity)` з
`round_trip_witness()`, `true` з `is_round_trip_id()` та
`CoherenceVerdict.Decidable` з `verdict()`.

## Обхідник аудиту та межа правила ядра {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (і `--format json`) сканує оголошення проєкту на
наявність анотацій `@verify(coherent)`, `@verify(coherent_static)` та
`@verify(coherent_runtime)`. Поки правило двонапрямленої відповідності на
рівні ядра залишається в очікуванні, обхідник аудиту перелічує кожне знайдене
оголошення зі статусом `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Користувацький код може конструювати конкретні екземпляри `CoherenceCert`
через `core.verify.coherence` вже сьогодні, а `verify_alpha_epsilon_correspondence`
надає стабільну сигнатуру точки виклику, до якої стикується перевірка
відповідності ядром.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` відкриває всі 12 стратегій верифікації
у монотонному порядку ν-ординалів:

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

Усі допоміжні проєкції в `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker` і `is_stricter_than`) обробляють усі 12 варіантів:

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

У `emits_certificate`:

* `VerificationLevel.Coherent` повертає `true` (випускає двонапрямлене
  свідчення `CoherenceCert`).
* `VerificationLevel.CoherentStatic` і `VerificationLevel.CoherentRuntime`
  повертають `false` (лише символічний вердикт SMT або обмежений за трасою
  моніторинг під час виконання).

## Пов'язані інтерфейси {#related-surfaces}

* **[Поступова верифікація](./gradual-verification.md)** — повна драбина
  стратегій верифікації включно з варіантами Coherent.
* **[Протокол аудиту](../architecture-types/audit-protocol.md)** — каталог
  перевірок `verum audit`, включно з `verum audit --coherent`.
* **[Дуальний шар AC/OC](./actic-dual.md)** — носії `core.action.*` Articulation /
  Enactment, що лежать в основі двонапрямного свідчення.
* **[Координата MSFS](./msfs-coord.md)** — проєкція `(Framework, ν, τ)` для
  теорем, що мають рівні верифікації Coherent.
