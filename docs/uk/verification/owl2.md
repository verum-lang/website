---
sidebar_position: 21
title: Інтеграція з OWL 2
description: "Документація Verum: інтеграція з OWL 2."
locale: "uk"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/uk/docs/verification/owl2"
---

# OWL 2 — Пряма семантика + функціональний синтаксис {#owl-2-direct-semantics-functional-style-syntax}

> Verum постачає пряму семантику OWL 2 (Direct Semantics) як повноправний
> пакет аксіом фреймворку. Поверхня OWL 2 DL, яку відкривають Protégé /
> HermiT / Pellet / FaCT++ / ELK / Konclude, є повноцінним громадянином
> стандартної бібліотеки Verum — кожен оператор із рекомендації W3C OWL 2
> Functional Style існує як іменована аксіома
> `@framework(owl2_fs, "Shkotin 2019. ...")`, яку команда
> `verum audit --framework-axioms` перелічує в групі фреймворку `owl2_fs`.

Ця сторінка є вичерпним оглядом стека OWL 2. Вона поєднує
[систему аксіом фреймворків](framework-axioms.md) (яка забезпечує
дисципліну довіреної межі) із [проєкцією координат MSFS](msfs-coord.md)
(яка позиціонує OWL 2 у точці `ν=1, τ=intensional` у решітці Diakrisis).

---

## Швидкий старт {#quick-start}

Змоделюйте явний список аксіом підсумації TBox і перевірте пряму належність до ієрархії класів у виконуваному коді Verum:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. Навіщо OWL 2 у Verum? {#1-why-owl-2-in-verum}

OWL 2 є стандартом W3C для інженерії онтологій — формальною основою
SNOMED-CT (медицина), Gene Ontology (біологія), DBpedia (енциклопедичні
знання), SUMO / Cyc (універсальне міркування здорового глузду), DOLCE /
BFO (онтологія буття) та FIBO (фінансове регулювання). Кожен провідний
граф знань або є нативно орієнтованим на OWL 2, або має експорт в OWL 2.

Імпортування корпусу OWL 2 у типізований верифікатор без Verum змушує
обирати між *написаним вручну перекладом* (із втратами) та *DL-різонером
чорної скриньки без формального зв’язку з типізованим ядром* (непридатним
до верифікації). Стек Verum закриває обидві прогалини:

- **Точний переклад (Faithful translation)** — кожне виведення у W3C OWL 2
  DS є виведенням у Verum завдяки прямому порядоковому кодуванню
  таблиць 1–10 із [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol).
- **Довірена межа** — слід залежностей OWL 2 будь-якого корпусу
  перелічується в групі `owl2_fs` командою `verum audit --framework-axioms`,
  так само як для будь-якого іншого фреймворку Verum.
- **Координата MSFS** — теореми OWL 2 потрапляють у точку
  `(owl2_fs, ν=1, τ=intensional)` решітки Diakrisis; міжфреймворкова
  композиція (наприклад, медичні доведення підсумації SNOMED-CT, що
  викликають ∞-категорійну інфраструктуру Lurie HTT) перебуває на
  відстані одного виклику `core.theory_interop.translate`.

Одночасно виконуються два взаємодоповнювальні твердження про
відповідність:

| Твердження | Напрямок | Як установлюється |
|---|---|---|
| **Точний переклад** | кожне виведення OWL 2 DS ⇒ виведення Verum | дослівне кодування за Шкотіним (зауважте, що `bridge_round_trip_property` у `core/theory_interop/bridges/mod.vr` є постульованою аксіомою `public axiom`, а не доведеною теоремою) |
| **Еквівалентність Моріти** | OWL 2 DS ↔ закодований у Verum OWL 2 в *обох* напрямках | уніфікована пара мостів Моріти `(owl2_to_htt, htt_to_owl2)` |

Точний переклад — це те, що потрібно більшості споживачів: кожен факт
OWL 2, доведений у Verum, є фактом в OWL 2. Еквівалентність Моріти
підносить це твердження до *«OWL 2 у Verum **і є** OWL 2 з точністю до
категорійної еквівалентності»* завдяки уніфікованій інфраструктурі пар
Моріти у `core.theory_interop.bridges`: прямий міст (`owl2_to_htt.vr`)
спарений зі зворотним мостом (`htt_to_owl2.vr`), по 31 маркеру в кожному
напрямку, зареєстрований як `MORITA_PAIR_OWL2_HTT` і перевірений через
єдину узагальнену аксіому `bridge_round_trip_property`, спільну для кожної
пари Моріти.

---

## 2. Область застосування — пряма семантика, а не RDF-орієнтована семантика {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C постачає дві семантики OWL 2:

- **Пряма семантика OWL 2 (Direct Semantics, DS)** — теоретико-модельна
  семантика, яку використовує кожен провідний різонер (HermiT, Pellet,
  FaCT++, ELK, Konclude). DS є розв’язним фрагментом дескрипційної логіки
  SROIQ з відомими профілями складності для кожного профілю W3C
  (EL: P, QL: NL, RL: P, повний DL: 2NEXPTIME).
- **RDF-орієнтована семантика OWL 2 (RDF-Based Semantics, RBS)** —
  графова семантика над трійками RDF. Нерозв’язна; переважно
  використовується для сумісності зі SPARQL.

Verum націлений **лише на DS**. Три причини:

- DS забезпечує розв’язність, що відповідає сходам верифікації Verum, які
  очікують передбачуваної складності для кожної стратегії.
- Трійки RBS не відображаються чисто в типізовану структуру уточнень
  Verum без шару моделювання графів, який дублював би
  `core.collections.Map<Text, Set<Text>>`.
- Shkotin 2019 — формальний міст, який імпортує Verum — формалізує лише
  DS; RBS не має еквівалентної формалізації всередині ядра.

Споживач, якому потрібна RBS (наприклад, для сумісності зі SPARQL),
мав би нашарувати окремий пакет `core.math.frameworks.owl2_rbs` поверх DS;
наведене тут кодування цьому не заважає — воно лише тримає дві семантики
за різними точками входу модулів.

---

## 3. Тришарова архітектура {#3-three-layer-architecture}

Інтеграція з OWL 2 розкладається на три чіткі шари, кожен із яких
відображається в наявний архітектурний слот Verum. OWL 2 **піднімається в
наявні інтерфейси**, замість запровадження нової інфраструктури.

| Шар | Модуль | Роль |
|---|---|---|
| **L1 — Семантичний фреймворк** | `core.math.frameworks.owl2_fs` | 65 довірених аксіом `@framework(owl2_fs, ...)` (64 оператори W3C OWL 2 FS, що покривають таблиці 1–10 Шкотіна, плюс `count_o_spec`) і примітив квантора кількості `count_o` |
| **L2 — Атрибути словника** | сім типізованих атрибутів `Owl2*Attr` | зберігають словник OWL 2 у вихідному коді для побайтно ідентичного зворотного циклу із зовнішніми різонерами |
| **L3 — Зобов’язання верифікації** | оголошення `theorem` + сходи `@verify(...)` | підсумація, класифікація, узгодженість, що диспетчеризуються за канонічною таблицею маршрутизації |

### 3.1 Шар 1 — пакет семантичного фреймворку {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` постачає кожен оператор рекомендації W3C
OWL 2 FS як іменовану аксіому:

| Підмодуль | Shkotin §X.Y / Таблиця | Оператори |
|---|---|---|
| `types` | §Notation | Individual (сорт `o`), Literal (сорт `d`), аксіома `count_o_spec` (1) |
| `count` | §21.5 | функція `count_o` + діагностика `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Таблиця 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Таблиця 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Таблиця 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 обмежень об’єктних властивостей; 9 обмежень властивостей даних; 4 заперечні обмеження діапазону (25) |
| `class_axiom` | §2.3.1 Таблиця 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Таблиця 6 | ієрархія + ланцюг (3) + еквівалентність/неперетинність (2) + домен/діапазон (2) + 7 прапорців характеристик = 14 |
| `data_property_axiom` | §2.3.3 Таблиця 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Таблиця 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Таблиця 9 | `HasKey` з обмеженням NAMED (1) |
| `assertion` | §2.3.6 Таблиця 10 | Same / Different + 4 ABox + 2 заперечні ABox (7) |

Кожна аксіома є **маркером довіреної межі**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Тіло аксіоми задає дисципліну цитування: `verum audit --framework-axioms`
перелічує слід `owl2_fs` будь-якого корпусу поряд із посиланням на
таблицю Шкотіна для кожної аксіоми (а `--format json` формує
структурований звіт JSON для фільтрації за назвою фреймворку). Хроніка
аудиту фіксує, від яких саме операторів OWL 2 залежить корпус — жодних
прихованих залежностей немає.

### 3.2 Шар 2 — типізоване сімейство атрибутів (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Сім типізованих атрибутів зберігають словник OWL 2 у вихідному коді,
щоб `verum export --to owl2-fs` чисто проходив зворотний цикл до Protégé /
HermiT / Pellet:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Атрибут | Призначення | Умови відхилення |
|---|---|---|
| `@owl2_class` | Позначити тип як клас OWL 2 (OWA за W3C §5.6 — аргумент семантики не допускається) | будь-який аргумент відхиляється |
| `@owl2_subclass_of(C)` | Відношення підкласу | хибна кількість аргументів |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Неперетинність | порожній список |
| `@owl2_characteristic(F)` | Один із семи прапорців | невідомий прапорець (наприклад, `Idempotent`) |
| `@owl2_property(domain, range, …)` | Об’єктна властивість / властивість даних | відсутній domain або range; невідомий ключ іменованого аргументу |
| `@owl2_equivalent_class(C)` | Еквівалентність | хибна кількість аргументів |
| `@owl2_has_key(p, …)` | Ключове обмеження (NAMED) | порожній список |

Кожен парсер атрибутів **відхиляє** одруківки замість того, щоб мовчки їх
відкидати — `@owl2_property(domian = Person, ...)` (одруківка у `domain`)
повертає `Maybe.None` із парсера атрибутів. Прохід елаборації виводить
`None` як діагностику часу розбору. Це принципово: мовчазне прийняття
одруківки дозволило б скомпілювати хибну онтологію.

### 3.3 Шар 3 — зобов’язання верифікації {#3-3-layer-3-verification-obligations}

Сходи `@verify` відображають задачі міркування OWL 2 у відповідну
стратегію:

| Задача OWL 2 | Стратегія | ν-ординал | Обґрунтування |
|---|---|---|---|
| Узгодженість онтології | `@verify(formal)` | ω | SMT-виконуваність на спільному уточненні |
| Класифікація (EL/QL/RL) | `@verify(fast)` | 2 | Профіль поліноміального часу; обмежений таймаут SMT |
| Класифікація (повний DL) | `@verify(thorough)` | ω·2 | 2NEXPTIME; портфолійна диспетчеризація |
| Підсумація `C ⊑ D` | `@verify(formal)` | ω | SMT-зобов’язання із замкненою ціллю |
| Перевірка екземпляра `a : C` | `@verify(fast)` у runtime / `@verify(formal)` під час компіляції | залежить | Звичайна перевірка уточнення |
| HasKey з обмеженням NAMED | `@verify(proof)` | ω + 1 | Випадок DL-різонера за Shkotin §2.3.5 |
| Узгодження онтологій | `@verify(reliable)` | ω·2 + 1 | потрібне узгодження кількох бекендів |
| Когерентність федерації (Noesis) | `@verify(certified)` | ω·2 + 2 | матеріалізація сертифіката + експорт |

Це фіксує семантику диспетчеризації, тож користувацький код має сталу ціль.

---

## 4. Припущення відкритого світу — єдина семантика {#4-open-world-assumption-the-only-semantics}

Пряма семантика OWL 2 є **відкритосвітовою** (open-world) за означенням
(W3C OWL 2 Direct Semantics §5.6): інтерпретація `I` є моделлю тоді й лише
тоді, коли вона задовольняє кожну сформульовану аксіому; від неї *не*
вимагається забезпечувати повноту щодо неоголошених фактів.

Фреймворк `owl2_fs` працює **лише за OWA**:

- `@owl2_class` не приймає **жодного** аргументу `semantics`. Атрибут
  несе лише сам маркер; будь-який аргумент `semantics = ...` є помилкою
  синтаксичного розбору.
- `@owl2_property` так само не несе жодного прапорця семантики.
- JSON-вивід аудиту (`verum audit --owl2-classify --format json`) не
  містить **жодного** поля `"semantics"` на рівні класу.

### 4.1 Де натомість живе міркування закритого світу {#4-1-where-closed-world-reasoning-lives-instead}

Міркування закритого світу над скінченною іменованою областю є звичайною
можливістю Verum — але воно розташоване на шарі **типу-уточнення /
значень**, а не на шарі атрибутів OWL 2:

- **Тип-уточнення зі скінченним свідком.** Користувач може оголосити
  `type FinitePerson is List<Person> { is_canonical_universe(self) }` і
  спрямовувати запити OWA через уточнення цього типу. Замикання є явним,
  засвідченим і доступним для перевірки аудитом.
- **`count_o` + `assert_finite_domain`.** Модуль
  `core.math.frameworks.owl2_fs.count` містить явного свідка скінченної
  області (`List<Individual>`) для кожного запиту потужності. HOL-вираз
  `count` `|{y : I | P(y)}|` коректно визначений тоді й лише тоді, коли
  надано свідка; відсутність свідка піднімає `E_OWL2_UNBOUNDED_COUNT`
  замість того, щоб мовчки закривати світ.

Обидва інтерфейси зберігають позицію OWA на рівні атрибутів OWL 2, водночас
допускаючи міркування в замкненій області там, де користувач явно заявляє
скінченний універсум.

### 4.2 Чому ця позиція несе конструктивне навантаження {#4-2-why-this-stance-is-load-bearing}

Три незалежні причини разом фіксують позицію «лише OWA»:

1. **Відповідність специфікації.** Твердження `@verify(certified)` вимагає,
   щоб інтерпретація теореми збігалася із зазначеним семантичним каркасом.
   Будь-яка типова CWA зламала б це: доведення `subClassOf(C, D)` на боці
   Verum, допущене за CWA, не переноситься у вердикт Pellet/HermiT,
   оскільки Pellet/HermiT працюють за OWA. Тотожність зворотного циклу
   руйнується.
2. **Хроніка коректності.** `verum audit --owl2-classify` звітує про
   висновки. Інтерпретація з типовим CWA позначала б як коректні висновки,
   що не переносяться до жодного зовнішнього різонера OWL 2 — механічна
   неправда, яка спливала б крізь хроніку аудиту.
3. **Архітектурне розділення.** Прапорець семантики на рівні атрибута
   конкурував би з наявним механізмом типів-уточнень Verum за те саме
   міркування в замкненій області. Тримаючи їх окремо, ми узгоджуємо шар
   із його єдиною роллю: бути точним фронтендом OWL 2 DS.

---

## 5. Квантор кількості `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 запроваджує квантор кількості `#y:o P(y)` — кількість
індивідів OWL 2 (`Individual`), що задовольняють P. Verum постачає його
в `core.math.frameworks.owl2_fs.count`:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Фреймворк обирає конструктивну коректність (користувач надає замкнену
область) замість розв’язності чорної скриньки:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count є тотальною — область скінченна за побудовою.
```

Для необмежених запитів (без явного свідка області) супутня функція
`count_o_unbounded` повертає `Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

Гілка `Maybe.None` може бути підвищена автоматично: коли виклик
`count_o_unbounded` з’являється всередині типу-уточнення з явним
обмеженням потужності, верифікатор диспетчеризує його до пошуку
скінченних моделей (Finite Model Finding) замість повернення `Maybe.None`.

### 5.1 Диспетчеризація пошуку скінченних моделей — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Коли `count_o_unbounded` викликається з `Maybe.None` *усередині
типу-уточнення, що несе явне обмеження потужності* — канонічна форма має
вигляд `{ x : Int | x ≤ K ∧ x = count_o(_, P) }` — верифікатор
спрямовує задачу до пошуку скінченних моделей через спеціалізований
диспетчер у шарі SMT.

Диспетчер будує `CountOQuery`, що містить:

| Поле | Значення |
|---|---|
| `individual_sort` | назва неінтерпретованого сорту (зазвичай `Individual`) |
| `predicate_body` | тіло предиката `pred(y)` мовою SMT-LIB |
| `predicate_var` | назва змінної-параметра (зазвичай `y`) |
| `bound` | обмеження потужності — одне з `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | таймаут солвера |

Він транслює запит у запит пошуку скінченної моделі над
неінтерпретованим сортом `Individual` із потужністю ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

SMT-бекенд перелічує задовольняючі інтерпретації; диспетчер витягає
кількість з означення `pred_o` у моделі (підраховує диз’юнкти
`(= y @Individual_<n>)`; обробляє скорочення `true` / `false`; обмежує
значенням виявленого розміру області).

Результат класифікується на чотири ортогональні наслідки:

| Наслідок | Значення |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | Знайдено скінченну інтерпретацію; `count` несе навантаження. |
| `BoundExceeded { bound, elapsed_ms }` | Жодна модель не задовольняє обмеження потужності — твердження типу-уточнення структурно хибне; підвищується до жорсткої помилки. |
| `Unsupported { reason }` | Бекенд FMF недоступний або предикат виходить за межі кодування FMF. Викликач відкочується до семантики `Maybe.None`. |
| `Timeout { elapsed_ms }` | Виклик FMF вичерпав свій бюджет часу. |

Інтеграція з маршрутизатором можливостей: прапорець у характеристиках
цілі сигналізує «потрібен пошук скінченних моделей», спрямовуючи запит
до бекенда, чий профіль можливостей охоплює FMF. Диспетчер повторно
використовує кожен наявний компонент SMT-інфраструктури — тип запиту FMF
та `find_finite_model` для фактичного виклику солвера, стандартну помилку
«бекенд не під’єднаний» для заглушкового відкату, а також наявний
маршрутизатор можливостей для маршрутизації.

### 5.2 Розпізнавач + попередній прохід верифікатора {#5-2-recognizer-verifier-pre-pass}

Диспетчер підключено до верифікатора типів-уточнень через чистий
розпізнавач обходу AST. Кожен предикат уточнення, що проходить крізь
верифікатор, спочатку перевіряється на канонічну кон’юнктивну форму
(порівняння потужності змінної уточнення + виклик
`count_o_unbounded(_, |y| pred(y))`). У разі збігу розпізнавач транслює
тіло замикання через наявний транслятор виразів у SMT-LIB і будує
`CountOQuery`; вердикт диспетчера відображається на результат верифікації:

| Результат розпізнавача / диспетчера | Дія `verify_refinement` |
|---|---|
| Шаблон збігається → `Decided { count, … }` | Повертає `Ok(ProofResult)` із приміткою доведення `count_o_fmf: count=N`. |
| Шаблон збігається → `BoundExceeded` | Повертає `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Шаблон збігається → `Unsupported` / `Timeout` | Проходить далі у стандартний шлях SMT (суто адитивно — ніколи не блокує наявний потік). |
| Шаблон не збігається | Проходить далі у стандартний шлях SMT. |

`@verify(runtime)` повністю пропускає попередній прохід (зберігаючи
семантику «без SMT, лише перевірки під час виконання»).

Матриця шаблонів розпізнавача підтримує:

- Обмежувальні умови на змінну уточнення в будь-якій із форм порівняння
  `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K`. Обмеження `Lt` / `Gt`
  нормалізуються до `LessEq(K-1)` / `GreaterEq(K+1)`.
- Будь-який порядок аргументів: розпізнаються і `it ≤ K`, і `K ≥ it`.
- Як некваліфіковані (`count_o_unbounded(...)` після
  `mount core.math.frameworks.owl2_fs.count`), так і повністю кваліфіковані
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`) шляхи
  виклику.
- Вкладені кон’юнкції — `(it ≤ K ∧ B) ∧ count_call`.

Відхилення класифікуються для телеметрії: `NotCountOPredicate` (немає
виклику `count_o_unbounded`), `NoBoundClause` (немає порівняння, що
зв’язує змінну уточнення), `UnsupportedClosure` (другий аргумент не є
замиканням з одним ідентифікатором) або `UnsupportedPredicateBody` (тіло
неможливо транслювати в SMT-LIB).

Обмеження потужності є твердженням рівня типів-уточнень Verum і
відрізняється від будь-якого прапорця CWA на рівні OWL (якого фреймворк
не допускає згідно з [§4](#4-open-world-assumption-the-only-semantics)).
Пряма семантика OWL 2 залишається відкритосвітовою.

---

## 6. Практичний приклад — невелика онтологія {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Ієрархія класів: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Неперетинність: Salad не є ані Pizza, ані IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Симетрична + транзитивна об’єктна властивість.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Функціональна властивість даних.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: Citizen ідентифікується за (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Еквівалентність.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Перевірка підсумації.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Компілятор:

1. Установлює кожну аксіому `@framework(owl2_fs, ...)`, на яку посилаються
   типізовані атрибути.
2. Генерує зобов’язання підсумації / неперетинності / прапорців
   характеристик згідно зі сходами верифікації.
3. Маршрутизує кожне зобов’язання до відповідного бекенда SMT.
4. Записує набір аксіом фреймворку у квитанцію збірки для
   `verum audit --framework-axioms` та `verum audit --coord`.

---

## 7. Семантика графового аудиту — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` — це **графово-орієнтований** аудит, а не
плоский перелік маркерів. Він обходить кожен `Owl2*Attr` у проєкті,
будує канонічний граф класифікації OWL 2, виконує на ньому чотири
теоретико-графові алгоритми й завершується з ненульовим кодом виходу за
будь-якої умови невиконуваності в DL.

Тип графа — канонічний `Owl2Graph`, єдине джерело істини, спільне з
експортером функціонального синтаксису OWL 2
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)).
Обидва споживачі розбирають проєкт один раз і читають той самий
канонічний граф.

### 7.1 Побудова графа {#7-1-graph-construction}

`Owl2Graph` — це плоский запис із чотирьох компонентів:

| Поле | Що зберігає |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — кожен оголошений клас / властивість |
| `subclass_edges` | `Set<(Text, Text)>` — прямі відношення підкласів |
| `equivalence_pairs` | `Set<(Text, Text)>` — симетризовані пари еквівалентності |
| `disjoint_pairs` | `Set<(Text, Text)>` — симетризовані пари неперетинності |

Пари еквівалентності та пари неперетинності зберігаються
**симетризованими**: коли користувач пише
`@owl2_disjoint_with([Pizza, IceCream])` на `Salad`, граф зберігає і
`(Salad, Pizza)`, і `(Pizza, Salad)`. Це робить обхідники замикання
незалежними від орієнтації.

Кожна сутність є або класом, або властивістю. Вбудовано об’єднання
кількох атрибутів: коли одне оголошення має `@owl2_class` *і*
`@owl2_subclass_of` *і* `@owl2_disjoint_with` *і* `@owl2_has_key`, усі
чотири потрапляють у той самий запис `Owl2Entity`, не перезаписуючи
попередні метадані. Так само атрибути властивостей об’єднують прапорці
характеристик із блока лише з прапорцями `@owl2_characteristic` у
багатший блок `@owl2_property` на тій самій функції `fn`.

### 7.2 Замикання підкласів {#7-2-subclass-closure}

`subclass_closure()` обчислює **рефлексивно-транзитивну** множину предків
кожного класу через ітеративну нерухому точку — решітка можливих множин
предків скінченна (обмежена зверху квадратом кількості сутностей), тому
завершення гарантоване.

Кожен прохід поширює інформацію на один рівень глибше; нерухома точка
досягається щонайбільше за `depth(graph)` ітерацій. Для канонічної
онтології Pizza (~200 класів, глибина ~5) замикання збігається за
мікросекунди.

### 7.3 Виявлення циклів {#7-3-cycle-detection}

Будь-який клас C із `C ⊑* C` (транзитивно) є невиконуваним у DL.
`detect_cycles` обходить ребра підкласів і позначає обидві частини
кожного циклу:

- Прямі самопетлі (`@owl2_subclass_of(self)`) виявляються через просту
  рівність кінців ребра.
- Транзитивні цикли виявляються через замикання: якщо `parent` входить
  до замикання предків `child`, а `child` — до замикання `parent`, обидва
  додаються до множини циклічних класів.

При виявленні транзитивного циклу додаються і `child`, і `parent`, тож
користувач бачить усе кільце, а не лише одне ребро. Довжина кільця
неявно міститься у замиканні — кожен учасник циклу отримує ту саму
множину замикання.

### 7.4 Розбиття на класи еквівалентності {#7-4-equivalence-partition}

Еквівалентності OWL 2 є попарними; канонічним математичним об’єктом є
*розбиття на класи еквівалентності*. `equivalence_partition` обчислює
його через структуру об’єднання-пошуку (union-find):

1. Ініціалізувати `parent[c] = c` для кожного класу, згаданого у парі
   еквівалентності.
2. Для кожної `(a, b)` у `equivalence_pairs` об’єднати два корені.
3. Згрупувати за остаточним коренем; видати групи розміром ≥ 2.

Виводом є `List<Set<Text>>` — кожна множина є одним класом еквівалентності.
Подальший експортер OWL 2 FS використовує цю проєкцію, щоб згенерувати
рівно одну аксіому `EquivalentClasses(...)` на розбиття, замість
надлишкового попарного ребра на кожне оголошення.

### 7.5 Виявлення конфліктів неперетинності й підкласу {#7-5-disjoint-subclass-conflict-detection}

Канонічна суперечність DL: клас C оголошений *неперетинним із* D І
водночас C є *підкласом* D (прямо або транзитивно). Така онтологія не
має моделі.

`detect_disjoint_violations` повертає кожну проблемну пару — проявляються
як форма «неперетинний із самим собою», так і форма «конфлікт
підкласу». Перевіряються обидва напрямки (неперетинність симетрична);
кожне порушення фіксується рівно один раз.

### 7.6 Політика щодо суперечностей {#7-6-inconsistency-policy}

`audit --owl2-classify` поширює цикли та порушення неперетинності як
**ненульовий код виходу**. CLI суворий: будь-яка суперечність провалює
збірку. Панелі CI, що споживають JSON-вивід, бачать ті самі масиви
`cycles[]` та `disjoint_violations[]`, тому можуть відхиляти PR, які
вносять дефекти онтології, без повторного запуску аудиту самостійно.

---

## 8. Експорт у функціональний синтаксис OWL 2 — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` обходить той самий `Owl2Graph`, що є спільним
із аудитом ([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)), і
генерує файл `.ofn`, сумісний із Pellet / HermiT / Protégé / FaCT++ /
ELK / Konclude згідно з рекомендацією W3C OWL 2 Functional-Style Syntax
(друге видання, 11 грудня 2012 року).

### 8.1 Структура виводу {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

Базовий IRI походить із поля `name = "..."` у `Verum.toml`
(зазвичай під `[cog]`, із резервним значенням `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Оголошення префікса `:`
прив’язує локальний простір імен до цієї бази IRI, тож усі посилання на
локальні імена в тілі (`:Animal`, `:knows`) розв’язуються коректно без
повторення IRI в кожній аксіомі.

### 8.2 Побайтовий детермінізм {#8-2-byte-determinism}

Кожна колекція, що формує тіло, сортується за абеткою. Один і той самий
проєкт видає ті самі байти між запусками, файловими системами та
платформами — це робить експорт зручним артефактом для CI. За замовчуванням
`verum export --to owl2-fs` записує в `certificates/owl2-fs/export.ofn`;
передайте `-o <PATH>`, щоб вибрати явний шлях до файлу:

```bash
verum export --to owl2-fs -o old.ofn
# ... відредагуйте оголошення онтології ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Це формує мінімальний diff, який точно підсвічує зміну користувача.

Крок десиметризації при генерації `DisjointClasses` заслуговує на
уточнення: граф зберігає симетризовано як `(Pizza, IceCream)`, так і
`(IceCream, Pizza)`; експортер залишає лише лексикографічно менший
порядок (`(IceCream, Pizza)`, оскільки `IceCream < Pizza`), щоб вивід
містив рівно одну аксіому `DisjointClasses(...)` на оголошену пару, а не
дві.

### 8.3 Відображення за кожним атрибутом {#8-3-per-attribute-mapping}

| Атрибут Verum | Аксіома OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + аксіома на кожен прапорець |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` на розбиття |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` на пару, впорядковану за lex-min |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` на кожен прапорець |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Прапорці характеристик безпосередньо відображаються у свої канонічні
назви аксіом W3C: `Symmetric` → `SymmetricObjectProperty`,
`Transitive` → `TransitiveObjectProperty`, `Functional` →
`FunctionalObjectProperty` тощо (усього сім за таблицею 6 Шкотіна).

### 8.4 Зворотний цикл із зовнішніми інструментами {#8-4-round-trip-with-external-tools}

Пара `verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>`
проходить зворотний цикл через кожен провідний різонер OWL 2. Контракт
тотожності зворотного циклу: сумісний із Pellet файл `foaf.owl`, спожитий
через `verum import` і повторно експортований через `verum export`, дає
побайтно ідентичний входу результат. `verum audit --round-trip` проводить
аудит маркерів зворотного циклу на рівні корпусу поряд із перевірками
експорту/імпорту OWL 2 для проєкту.

---

## 9. Робочий процес CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # слід OWL 2 (у групі owl2_fs)
verum audit --coord                                    # проєкція координат MSFS
verum audit --owl2-classify                            # графова класифікація (§7)
verum audit --hygiene                                  # гігієна артикуляції
verum audit --epsilon                                  # розподіл Actic ε (вкл. ε_classify)
verum audit --hygiene-strict                           # гігієна зв’язування (CI)
verum verify --mode proof                              # підсумація / класифікація
verum export --to owl2-fs                              # генератор OWL 2 FS (§8)
verum import --from owl2-fs ontology.ofn               # імпортер OWL 2 FS
```

`verum audit --epsilon` розпізнає `ε_classify` як восьмий примітив
Actic — функція, позначена `@enact(epsilon: "ε_classify")`, класифікується
як робота з класифікації онтології та потрапляє у власний кошик
розподілу ε. Повну таблицю примітивів див. у
[дуальній стандартній бібліотеці OC/DC](actic-dual.md#2-the-eight-ε-primitives).

`verum audit --coord` проєктує кожну теорему `owl2_fs` на її координату
MSFS `(owl2_fs, ν=1, τ=intensional)` — розв’язний фрагмент SROIQ DL.
Повну арифметику решітки див. у [координаті MSFS](msfs-coord.md).

---

## 10. Міжфреймворкова композиція {#10-cross-framework-composition}

Канонічний міст `owl2_fs → lurie_htt` переносить факти OWL 2 у світ
∞-топосів / теорії категорій через сімейство аксіом `@framework_translate`:

| Оператор OWL 2 | Образ у HTT |
|---|---|
| Class | Передпучок на дискретній категорії індивідів (HTT 1.2.1) |
| ObjectProperty | Функтор між передпучками класів |
| SubClassOf | Мономорфізм у топосі передпучків |
| EquivalentClasses | Ізоморфізм |
| ObjectPropertyChain | Композиція функторів |
| HasKey | Умова зображуваності передпучка (HTT 5.1) |

Той самий шаблон моста поширюється на решту стандартної базової
шістки (`baez_dolan`, `schreiber_dcct`, `connes_reconstruction`,
`petz_classification`) — кожен новий міст додає свої аксіоми
`@framework_translate`, і корпус OWL 2 стає інтерпретованим у цільовому
фреймворку.

### Парування Моріти — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

Прямий міст `owl2_to_htt.vr` спарено з `htt_to_owl2.vr` (по 31 маркеру в
кожному напрямку). Пару зареєстровано як `MORITA_PAIR_OWL2_HTT` у
`core/theory_interop/bridges/mod.vr`, і її використовує **єдина
уніфікована** аксіома `bridge_round_trip_property`, що підтримує кожну
пару Моріти у постачанні Verum. Немає окремого класифікатора точності для
кожного моста чи окремого модуля зворотного циклу для моста — канонічний
перелік `TranslationVerdict` із `core.theory_interop.coord`
(`Morita | Strong | Moderate | Weak | Untranslatable`) класифікує кожну
пару мостів однаково. Додавання нової пари Моріти — це один запис у
`registered_morita_pairs()` плюс два файли спрямованих маркерів
перекладу — без шаблонного коду.

---

## 11. Операційні гарантії {#11-operational-guarantees}

Стек OWL 2 забезпечує такі спостережувані контракти:

1. **Канонічний детермінований експорт.** `verum export --to owl2-fs`
   генерує відсортований, побайтно детермінований OWL 2 Functional-Style
   Syntax із коментарями заголовка Verum,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, оголошеннями
   `ObjectProperty` та нормалізованими аксіомами `HasKey(:C (:p) ())`
   (нормалізуючи зовнішні файли OWL замість побайтного відтворення
   довільних вхідних файлів).
2. **Перевірки класифікації на рівні графа.** `verum audit --owl2-classify`
   обчислює рефлексивно-транзитивне замикання `SubClassOf`, розбиття на
   класи еквівалентності (union-find), виявлення циклів підкласів та
   виявлення суперечностей неперетинності й підкласу безпосередньо над
   `Owl2Graph` (це швидкий графовий класифікатор, а не повний DL/EL-різонер
   на кшталт HermiT для складних виразів класів чи ланцюгів ролей).
3. **Повнота хроніки аудиту.**
   `verum audit --framework-axioms` (із `--format json` для машинної
   фільтрації за `owl2_fs`) перелічує кожен використаний оператор OWL 2 із
   посиланням на таблицю/рядок Shkotin 2019. (`verum audit --round-trip`
   окремо перевіряє посилання на двоїстість Diakrisis AC/OC, а не
   експорт/імпорт OWL 2.)
4. **Міжфреймворкова невтручальність.** Корпус Verum, що поєднує
   теореми `@framework(lurie_htt, …)` з онтологіями
   `@framework(owl2_fs, …)`, компілюється та верифікується чисто.
5. **Міжтеорійний переклад.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 аргументи: джерело, ціль і явне часткове відображення
   `List<(Int, Int)>`) повертає `Maybe<TranslationResult>`.

---

## 12. Подальше читання {#12-further-reading}

- [Аксіоми фреймворків](framework-axioms.md) — система
  `@framework(name, citation)`, що формує довірену межу, в якій існує
  OWL 2.
- [Координата MSFS](msfs-coord.md) — проєкція на решітку, що позиціонує
  OWL 2 у точці `ν=1, τ=intensional`.
- [Гігієна артикуляції](articulation-hygiene.md) — поверхнева гігієна,
  яка взаємодіє із самореференційними виразами класів OWL 2.
- [Довірене ядро](trusted-kernel.md) — правила ядра (`K-FwAx`,
  `K-Refine`), які споживають аксіоми OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL
  point of view* — формальний міст між прямою семантикою OWL 2 і логікою
  вищого порядку, якому слідує кодування цього модуля.
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation,
  11 December 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition) Recommendation.
  <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition). <https://www.w3.org/TR/owl2-primer/>
