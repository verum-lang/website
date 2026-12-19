---
title: "Операційна когерентність (попередній огляд VVA-6 у stdlib)"
sidebar_position: 20
description: "Документація Verum: операційна когерентність (попередній огляд VVA-6 у stdlib)."
locale: "uk"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/uk/docs/verification/coherence"
---

# Операційна когерентність (попередній огляд VVA-6 у stdlib, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

Розділ **VVA-6** частини B специфікації VVA вимагає правила ядра, яке
визначає відповідність α-cert ⟺ ε-cert (дуальність AC/OC з MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Повне правило ядра на рівні ядра наразі
заблоковане препринтом; **M4.E** надає інтерфейс з боку стандартної
бібліотеки (stdlib), до якого підключиться правило ядра після його впровадження.

## Трирівнева драбина стратегій верифікації {#three-strategy-verify-ladder}

Відповідні стратегії `@verify(...)` вже реалізовані на боці Rust
(`verum_ast::attr::VerificationMode`) і тепер дзеркально відображені в
стандартній бібліотеці Verum (`core/verify/level.vr::VerificationLevel`):

| Стратегія | ν | Поведінка |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + символічне ε-твердження. Поліноміальний час; бюджет CI ≤ 60 с |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + середовище виконання ε-монітора. Обмеження за трасою; ≤ 5 хв |
| `@verify(coherent)` | ω·2+5 | Двонапрямлена перевірка α/ε (сувора). Одноекспоненційний час; ≤ 30 хв |

До M4.E перелік `VerificationLevel` у stdlib містив лише 9 базових стратегій;
трійка Coherent існувала тільки на боці Rust, що спричиняло розбіжність між
stdlib і Rust. Після M4.E обидві сторони узгоджені щодо 12 варіантів
(Runtime / Static / Fast / Formal / Proof / Thorough / Reliable /
Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

Новий предикат `requires_coherence_checker(level)` повертає `true` тоді і
тільки тоді, коли рівень належить до одного з трьох варіантів Coherent —
він використовується розгалуженням диспетчеризації SMT `verum_smt::coherence`
для маршрутизації до перевірника операційної когерентності замість стандартного
портфоліо.

## `core/verify/coherence.vr` — інтерфейс стандартної бібліотеки {#core-verify-coherence-vr-stdlib-surface}

Модуль надає:

```verum
mount core.verify.coherence;

// Тризначний класифікатор для відповідності α-cert ⟺ ε-cert.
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

### Варіанти `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — скінченно аксіоматизована теорема; α та ε обидва
  завершуються за одноекспоненційний час згідно з Diakrisis 18.T₂. Саме
  такий вердикт корпус `audit-reports/round-trip.json` очікує для рядка
  «готовий до промислової експлуатації».
* **`SemiDecidable { bound }`** — процедура напіврозв'язування існує, але
  рівномірної межі завершення немає. Типовий випадок: аксіоматизація каркасу
  охоплює недосяжний кардинал (Lurie HTT, Schreiber DCCT). `bound` — це текст
  цитування, що описує форму процедури напіврозв'язування.
* **`Undecidable { reason }`** — відповідність α-cert / ε-cert є
  нерозв'язною в загальному випадку. Типовий випадок: теореми MSFS, чутливі
  до класифікаційного стека, де перевірник калібрувальної еквівалентності є co-RE.

### Аксесори `CoherenceCert` {#coherencecert-accessors}

Кожен аксесор запозичує сертифікат. Посилання на його артикуляцію та
втілення (enactment) залишаються прив'язаними до цього запозичення. Як
конкретний сертифікат, так і запозичений `dyn CoherenceCert` підтримують
класифікацію. Реалізації повинні зберігати `is_round_trip_id` та `verdict`
чистими (pure). Перша функція верифікації повертає оголошений вердикт
сертифіката. Перевірка готовності вимагає як тотожності туди-й-назад
(round-trip), так і розв'язного вердикту.

| Аксесор | Повертає | Що засвідчує |
|---|---|---|
| `theorem_identifier()` | `Text` | Стабільний ідентифікатор для сертифікованої теореми (використовується обхідниками аудиту для перехресних посилань) |
| `articulation_witness()` | `&Articulation` | Проєкція α-cert з боку AC (каркас + цитування) |
| `enactment_witness()` | `&Enactment` | Проєкція ε-cert з боку DC (виведені α + ε) |
| `is_round_trip_id()` | `Bool` | `true` т. і т. т., коли `α(ε(α)) ≃ α` ТА `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Тризначна класифікація розв'язності |

## Конкретний еталонний екземпляр {#concrete-reference-instance}

`IdentityCoherenceCert` — це готовий екземпляр для тривіально когерентного
тотожного випадку — теорем, чиї α-cert та ε-cert є ідентичними (наприклад,
теорем, чий ε є автоіндукованим `epsilon(α)` згідно з VVA §11.3, де
`α(epsilon(α)) = α` є автоіндукованою тотожністю туди-й-назад Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

Цей екземпляр завжди повідомляє `is_round_trip_id() == true` і
`verdict() == Decidable` — автоіндуковані втілення (enactments) скінченно
аксіоматизовані за Diakrisis 18.T₂.

## Архітектурна примітка — стикування правила ядра {#architectural-note-kernel-rule-docking}

До M4.E відповідні маркери `@verify(coherent)` у корпусі MSFS / Diakrisis
диспетчеризувалися через `verum audit --coherent`, який повідомляв
`Status::Pending` для кожного рядка — інтерфейс аудиту з'явився раніше за
носій у стандартній бібліотеці. Після M4.E:

1. Протокол-носій уже на місці.
2. Користувацький код може конструювати конкретні екземпляри.
3. Обхідник аудиту зможе коректно класифікувати розв'язність, щойно
   буде реалізоване правило ядра.

Коли з'явиться повне правило ядра VVA-6 (залежність від препринту), чиста
функція `verify_alpha_epsilon_correspondence` стане судженням, яке повторно
перевіряється ядром. До появи правила вона слугує інтерфейсом у формі stdlib,
проти якого диспетчеризується обхідник аудиту; після появи правила вона
залишиться тією самою функцією, але з повторною перевіркою ядром у кожній
точці виклику.

## `core/verify/level.vr` — розширений `VerificationLevel` {#core-verify-level-vr-extended-verificationlevel}

Перелік `VerificationLevel` у стандартній бібліотеці Verum було розширено з 9
до 12 варіантів у M4.E:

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
    | CoherentStatic   // ν = ω·2+3  (НОВЕ в M4.E)
    | CoherentRuntime  // ν = ω·2+4  (НОВЕ в M4.E)
    | Coherent         // ν = ω·2+5  (НОВЕ в M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Усі блоки `match` у `level.vr` були заново зроблені вичерпними (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `emits_certificate`).
Новий предикат `requires_coherence_checker` повертає `true` для трьох
варіантів Coherent:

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

Також було оновлено `emits_certificate` — `Coherent` тепер повертає `true`
(він випускає `CoherenceCert`); `CoherentStatic` / `CoherentRuntime`
повертають `false` (лише вердикт SMT / обмежений за трасою).

## Пов'язані інтерфейси {#related-surfaces}

* **[Поступова верифікація](./gradual-verification.md)** — повний довідник
  9-стратегійної драбини (тепер розширеної до 12 варіантами Coherent).
* **[`verum audit --coherent`](./actic-dual)** — обхідник аудиту операційної
  когерентності (споживач `CoherenceCert`).
* **[Дуальний шар AC/OC](./actic-dual)** — носії `core.action.*` Articulation /
  Enactment, що лежать в основі двонапрямленого свідчення.
* **[Координата MSFS](./msfs-coord)** — проєкція `(Framework, ν, τ)` для
  теорем, що мають рівні верифікації Coherent.
