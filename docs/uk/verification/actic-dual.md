---
sidebar_position: 19
title: "Дуальна стандартна бібліотека OC / DC (Actic)"
description: "Документація Verum: дуальна стандартна бібліотека OC / DC (Actic)."
locale: "uk"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/uk/docs/verification/actic-dual"
---

# Об'єктно-орієнтований vs залежно-орієнтований — дуальна стандартна бібліотека {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Згідно з Diakrisis 108.T (двоїстість Моріти AC/OC), кожна артикуляція α має
> канонічне втілення (enactment) ε(α). Verum постачає дуальність як
> першокласний шар стандартної бібліотеки: `core.math.*` (OC, артикуляції) та
> `core.action.*` (DC, втілення). Спряження α ⊣ ε реалізоване парою `epsilon` /
> `alpha_of`, де тотожність одиниці забезпечується ядром, а тотожність
> коодиниці засвідчується з точністю до калібрувальної канонізації.

---

## 1. Коротко про двоїстість {#1-the-duality-briefly}

**Математичну теорію** можна подати двома взаємодоповнювальними способами:

- **Об'єктно-орієнтований (Object-centric, OC)** — що *існує*: об'єкти,
  морфізми, аксіоми, універсум міркувань.
- **Залежно-орієнтований (Dependency-centric, DC)** — що *виконується*:
  практики, кроки, які робить агент, операційний запис виведення.

Класичні асистенти доведень (Coq, Lean, Agda, F\*, …) постачають сторону OC:
теореми, типи, тактики. Сторона DC — траса того, який ε-примітив (`math`,
`compute`, `observe`, `prove`, `decide`, `translate`, `construct`) було
активовано для якої артикуляції — залишається на розсуд користувача / IDE /
інструментарію. Diakrisis 108.T (теорема двоїстості Моріти AC/OC) показує,
що обидві сторони категорно еквівалентні: кожна артикуляція автоматично
індукує канонічне втілення, а кожне втілення несе єдину артикуляцію.

Verum — перший асистент доведень, який постачає **обидві** половини
двоїстості як стандартну бібліотеку. Сторона DC уможливлює:

- Пофункційний аудит ε-координат (`verum audit --epsilon`).
- Потеоремну проєкцію MSFS-координат `(Framework, ν, τ)`.
- Композиційне міркування про те, *який саме* ε-примітив було активовано на
  якому кроці ланцюжка — деталізація, недоступна в суто OC-системах.

---

## 2. Вісім ε-примітивів {#2-the-eight-ε-primitives}

`core.action.primitives` постачає сім канонічних примітивних актів Diakrisis
плюс розширення каталогу `ε_classify` для класифікації онтологій та перевірок
субсумпції. Усі вісім є листками двоїстості Actic:

| Примітив | Поверхневе ім'я | Намір Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Чисте математичне міркування (інтуїціоністське, судження-як-типи). |
| `EpsilonCompute` | `ε_compute` | Обчислення тотальної обчислюваної функції. |
| `EpsilonObserve` | `ε_observe` | Спостереження зовнішнього стану лише для читання. |
| `EpsilonProve` | `ε_prove` | Побудова свідка доведення через тактику / повторну перевірку ядром. |
| `EpsilonDecide` | `ε_decide` | Розгалуження за розв'язним предикатом. |
| `EpsilonTranslate` | `ε_translate` | Міжфреймворкова трансляція артикуляції (розширення Кана). |
| `EpsilonConstruct` | `ε_construct` | Конструктивне доведення існування, що породжує свідка. |
| `EpsilonClassify` | `ε_classify` | Класифікація онтології / субсумпція / перевірка екземпляра (розширення поверхні верифікації). |

Предикати-класифікатори (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) піднімають кожен примітив до `Bool`, щоб код користувача
міг зіставляти *рід* ε за зразком без перелічення всіх восьми випадків.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Тип `Articulation` {#3-the-articulation-type}

`core.action.articulation` постачає синтаксичну проєкцію артикуляції
(`Articulation`) — плаский запис, що несе назву фреймворку, цитування та
походження:

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

Нейтральний елемент `raw_actic_articulation()` використовується втіленнями,
піднятими безпосередньо з голого ε-примітива — він фіксує «це Diakrisis
Actic §1 (канонічний примітив), конкретний фундамент іще не обрано».
`primitive_articulation(p)` породжує артикуляцію Actic для кожного примітива;
`articulation_eq(a, b)` є структурною рівністю.

Це *синтаксична* проєкція 2-категорного поняття Diakrisis: справжня
артикуляція є об'єктом `⟨⟨·⟩⟩` (класифікувального 2-стека `𝔐` багатих
фундаментів, MSFS). Плаского запису достатньо для арифметики рівня
стандартної бібліотеки; повна 2-категорна структура міститься в
[`core.theory_interop`](msfs-coord.md).

---

## 4. Втілення (`Enactment`) {#4-enactments}

`core.action.enactments` постачає тип `Enactment` — послідовність ε-примітивів
плюс ранг активації A-модальності, прикріплений до артикуляції, яку він
втілює:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Конструктори та елементарні операції {#4-1-constructors-and-elementary-operations}

| Операція | Канонічний псевдонім Diakrisis | Семантика |
|---|---|---|
| `primitive_enact(p)` | — | Підняти один ε-примітив у `Enactment` з `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Порожнє втілення; ранг активації 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Послідовна композиція `a then b`. Списки кроків конкатенуються; ранг активації = max; артикуляція поглинає (raw поглинається у не-raw; розбіжність не-raw відкочується до raw, щоб позначити калібрувальний конфлікт). |
| `enact_par(a, b)` | — | Паралельна композиція `a ‖ b`. На шарі стандартної бібліотеки спостережно тотожна `compose`; збережена як окрема публічна поверхня, щоб майбутній паралелізм у стилі CCS міг спеціалізуватися без ламання точок виклику. |
| `activation(e)` | `activate(e)` | Одноразове застосування A-модальності; збільшує `activation_rank` на 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Обмежена ітерація A-модальності на скінченне n. |
| `is_autopoietic(e)` | — | Предикат: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Операція замикання: `canonicalise(e)`, якщо автопоетичне, інакше `e` без змін. |

І канонічні імена Diakrisis (`enact_then`, `enact_par`, `activate`,
`activate_n`, `autopoiesis`), і історичні імена Verum (`compose`, `activation`,
`activation_iterate`, `is_autopoietic`) є публічними та стабільними; код
користувача може обирати будь-які.

### 4.2 Спряження α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

Спряження `α ⊣ ε` реалізоване на рівні *базових даних*:

- **Тотожність одиниці** `η_α : α ≡ alpha_of(epsilon(α))` є **дефініційною**
  — ядро видає рівність після канонізації. Правило типізації `K-Adj-Unit`
  надає цей статус:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Тотожність коодиниці** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)` є
  **власною слабкою (lax) 2-коміркою** для довільного `e` — `epsilon(alpha_of(e))`
  є синтаксичним самовтіленням артикуляції `e`, яке не має кроків; загальне `e`
  має власні кроки. Ці два є *калібрувально-еквівалентними* тоді й лише тоді,
  коли `e` калібрувально-еквівалентне своєму синтаксичному собі (вирішується
  за допомогою `gauge_equivalent`). Коли вони узгоджуються:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T формулює двоїстість як строгу (∞, ∞)-категорну еквівалентність;
реалізація у стандартній бібліотеці Verum точна в напрямку одиниці (строга
рівність) і слабка в напрямку коодиниці (калібрувальна еквівалентність).
Слабка коодиниця — це саме те, що може засвідчити шар даних стандартної
бібліотеки, не виходячи за межі типів першого порядку: посилення її до
строгої форми вимагало б механізму 2-функторів на рівні ядра, якого цей шар
свідомо уникає.

### 4.3 Калібрувальна канонізація {#4-3-gauge-canonicalisation}

`core.action.gauge` постачає канонізацію, яка вирішує, які втілення є
«тими самими з точністю до калібрування»:

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` згортає суміжні серії спостережень (ідемпотентність
`ε_observe ∘ ε_observe = ε_observe`), зберігає `activation_rank`, коли
`steps` непорожній (скидаючи `activation_rank = 0`, коли `steps`
порожній), та зберігає артикуляцію. `gauge_equivalent` вирішує
еквівалентність, зводячи обидві сторони до канонічної форми.

### 4.4 ε-аудит {#4-4-ε-audit}

`core.action.verify` постачає операційний ε-аудит:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` перевіряє, чи узгоджується *задекларована* ε-координата (те,
що користувач позначив за допомогою `@enact(epsilon = "ε_prove")`) зі
*спостережуваним* втіленням (фактичним ланцюжком виконаних примітивів).
Наприклад, декларування `ε_prove` без жодної побудови свідка доведення дає
`TooStrong`; декларування `ε_observe` під час виконання конструктивного
примітива дає `TooWeak`. Аудит підключено до CLI через
`verum audit --epsilon`.

---

## 5. Анотація `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon = "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Три еквівалентні поверхневі форми:

| Форма | Пониження |
|---|---|
| `@enact(epsilon: "...")` | іменований аргумент із двокрапкою ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon = "...")` | іменований аргумент зі знаком рівності ⇒ та сама форма `Binary Assign` |
| `@enact("...")` | позиційний ⇒ голий рядковий літерал |

Парсер `EnactAttr::from_attribute` приймає всі три форми. Канонізація приймає
як вісім імен примітивів (відображаючи резервні ASCII-імена, як-от
`epsilon_prove` і `epsilon_decide`, у `ε_prove`, `ε_decide`, …), так і
ординальні координати в канторовій нормальній формі (`"0"`, `"ω"`, `"ω+k"`,
`"ω·n+k"`, `"ω²"`, `"Ω"`, а також ASCII-написання на кшталт `"omega"` і
`"omega^2"`).

`verum audit --epsilon` (за потреби з `--format json`) обходить проєкт із
коренем у `verum.toml` і друкує ε-розподіл: скільки оголошень належить до
кожного ε-кошика. Некоректно сформовані маркери (невідомий примітив або
ординал, відсутній аргумент) позначаються разом із канонічним списком
примітивів для підказки щодо виправлення.

---

## 6. Перехресна перевірка зі специфікацією Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

Специфікація Diakrisis для шару DC структурована на шість розділів: базовий
дуальний примітив (Ch 02), сім канонічних операцій (Ch 03–05), теореми боку
Actic (Ch 06), аргумент несуперечності (Ch 07–08) та відображення у
стандартну бібліотеку Verum (Ch 09). Реалізація Verum дослівно збігається з
відображенням Ch 09 для семи примітивів і канонічних назв операцій; вона
розходиться у трьох місцях:

| Аспект | Начерк Diakrisis | Реалізація Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n є трансфінітним ординалом `Ordinal` | n є скінченним `Int` |
| Семантика `enact_par` | «справжня паралельна композиція» (у стилі CCS) | спостережно тотожна `compose` (послідовній) — та сама спостережувана траса, без шару планування CCS |
| Тотожність коодиниці α ⊣ ε | строга (∞, ∞)-категорна еквівалентність за 108.T | слабка 2-комірка з точністю до калібрувальної канонізації |

Ці розбіжності є навмисною стратифікацією: шар стандартної бібліотеки
надає стільки двоїстості, скільки може бути засвідчено в типах першого
порядку та скінченній арифметиці, а шар ядра несе механізми для строгих /
трансфінітних форм.

---

## 7. Розібраний приклад — втілення `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Побудувати втілення, що породжує доведення над артикуляцією Lurie HTT.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // спостерігати діаграму
        compose(
            primitive_enact(EpsilonMath),   // крок математичного міркування
            primitive_enact(EpsilonProve),  // побудувати свідка
        ),
    );

    // alpha_of повертає "actic.raw", бо ланцюжок побудовано з сирих
    // примітивів — щоб прикріпити артикуляцію Lurie HTT, скомпонуйте з
    // epsilon(alpha):
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Одиниця спряження: alpha_of повертає ту саму артикуляцію.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-аудит: задеклароване ε_prove має узгоджуватися зі спостережуваним ланцюжком.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

Приклад ілюструє три операційні шари:

1. **Композиція примітивів** — послідовне зчеплення `then`
   ε-примітивів.
2. **Прикріплення артикуляції** — `compose(epsilon(α), e)` підіймає сирий
   ланцюжок у ланцюжок, прикріплений до конкретного багатого фундаменту.
3. **Аудит** — `verify_epsilon` вирішує, чи узгоджується задекларований
   намір (`ε_prove`) зі спостережуваним ланцюжком.

---

## 8. Де шукати в стандартній бібліотеці {#8-where-to-look-in-the-standard-library}

| Поверхня | Джерело |
|---|---|
| Каркас `core.action.*` — типи, конструктори, обхід | `core/action/` |
| `Articulation` + пара α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Атрибут `@enact` та `verum audit --epsilon` | модуль `audit` |
| `core.theory_interop` Йонеда / Кан / спуск — див. також [MSFS-координата](msfs-coord.md) | `core/theory_interop/` |
| Канонічні псевдоніми Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Додаткова література {#9-further-reading}

- [Операційна когерентність](coherence.md) — `core/verify/coherence.vr`:
  протокол-носій `CoherenceCert`, який операціоналізує двоїстість AC/OC на
  шарі стратегії `@verify(coherent)`. Надає двонапрямний свідок
  α-cert ⟺ ε-cert, що споживається командою `verum audit --coherent`.
- [Аудити узгодженості координат + несуперечності фреймворків](coord-consistency-audit.md)
  — обхідники аудиту, які перехресно перевіряють цитування `Articulation`
  під час аудиту корпусу.
- [MSFS-координата](msfs-coord.md) — `core.theory_interop` і ґраткова
  проєкція `(Framework, ν, τ)`, що споживає `Articulation`.
- [Гігієна артикуляції](articulation-hygiene.md) — поверхнева перевірка
  гігієни, яка поєднується з дуальною стандартною бібліотекою OC/DC на рівні
  типів.
- [Аксіоми фреймворку](framework-axioms.md) — як аксіоми `@framework(name, citation)`
  встановлюють `Articulation` у ядро.

## Поверхня реалізації — модулі ядра {#implementation-surface-kernel-modules}

Двонапрямна система α/ε живе в трьох модулях ядра (повну схему довіри див.
у [мапі модулів ядра](./kernel-module-map.md)):

| Модуль | Роль |
|--------|------|
| `verum_kernel::eps_mu` | Механізм когерентності у стилі ε-μ; постачає предикати `check_eps_mu_coherence` (строго відмовозакритий), `check_eps_mu_coherence_with_witness` та `check_eps_mu_coherence_v3_final` (із записом аудиту), які викликають стратегії `@verify(coherent_*)`. |
| `verum_kernel::diakrisis_bridge` | Довірена межа для універсального `canonicalize` у `K-Round-Trip`. Кожен допуск `BridgeId` називає конкретний результат препринта Diakrisis (параграф + номер теореми) — напр., `BridgeId::ConfluenceOfModalRewrite` цитує теорему 16.10 Diakrisis. Коли препринт розв'язується і результат з'являється як структурний алгоритм, відповідний допуск видаляється, а точки виклику повторно перевіряються за лемою, що тепер виводиться. |
| `verum_kernel::adjoint_functor` | Спряжені пари L ⊣ R — категорна інфраструктура, яку інстанціює пара α ⊣ ε. |

Шлюз `verum audit --bridge-admits` перелічує кожен активний допуск
`BridgeId` (`verum_kernel::round_trip::enumerate_bridge_admits`), виводячи
маніфест IOU на кожен випуск, щоб користувачі могли відстежувати, які
результати препринта Diakrisis усе ще прийняті як допуски, а які —
розв'язані. Окремо `verum audit --bridge-discharge` обходить точки
виклику `apply kernel_*_strict(args)` та відтворює виклики з літеральними
аргументами через `verum_kernel::dispatch_intrinsic`. Див.
[Протокол аудиту](../architecture-types/audit-protocol.md).

- Diakrisis Ch 12-actic — висхідна специфікація, яку реалізує цей шар.
  Ключові розділи: Ch 02 (примітив AC та список ε-примітивів), Ch 04
  (теорема двоїстості 108.T), Ch 09 (припис відображення у стандартну
  бібліотеку Verum, якого цей модуль дотримується дослівно).
