---
sidebar_position: 21
title: "Интеграция OWL 2"
description: "Документация Verum: интеграция OWL 2."
locale: "ru"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/ru/docs/verification/owl2"
---

# OWL 2 — прямая семантика + синтаксис в функциональном стиле {#owl-2-direct-semantics-functional-style-syntax}

> Verum поставляет прямую семантику OWL 2 (Direct Semantics) как
> первоклассный пакет фреймворковых аксиом. Поверхность OWL 2 DL, с
> которой работают Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude,
> является полноценным элементом стандартной библиотеки Verum — каждый
> оператор из рекомендации W3C OWL 2 Functional Style представлен
> именованной аксиомой `@framework(owl2_fs, "Shkotin 2019. ...")`,
> которую команда `verum audit --framework-axioms` перечисляет в
> группе фреймворка `owl2_fs`.

Эта страница представляет собой полный обзор стека OWL 2. Она
объединяет [систему фреймворковых аксиом](framework-axioms.md)
(обеспечивающую дисциплину доверенной границы) с
[проекцией координат MSFS](msfs-coord.md) (помещающей OWL 2 в точку
`ν=1, τ=intensional` решётки Diakrisis).

---

## Быстрый старт {#quick-start}

Смоделируйте явный список аксиом субсумпции TBox и проверьте прямую принадлежность к иерархии классов на исполняемом Verum:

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

## 1. Зачем OWL 2 в Verum? {#1-why-owl-2-in-verum}

OWL 2 — стандарт W3C для инженерии онтологий, формальная основа
SNOMED-CT (медицина), Gene Ontology (биология), DBpedia
(энциклопедические знания), SUMO / Cyc (рассуждения общего назначения
на основе здравого смысла), DOLCE / BFO (онтология бытия) и FIBO
(финансовое регулирование). Любой распространённый граф знаний либо
изначально основан на OWL 2, либо имеет экспорт в OWL 2.

Импорт корпуса OWL 2 в типизированный верификатор без Verum вынуждает
выбирать между *написанной вручную трансляцией* (с потерей семантики)
и *чёрным ящиком DL-решателя без формальной связи с типизированным
ядром* (неверифицируемым). Стек Verum закрывает оба пробела:

- **Точная трансляция** — каждый вывод в W3C OWL 2 DS является выводом
  в Verum за счёт построчного кодирования таблиц 1–10 работы
  [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol).
- **Доверенная граница** — след зависимостей OWL 2 любого корпуса
  перечисляется в группе `owl2_fs` командой
  `verum audit --framework-axioms`, точно так же, как для любого другого
  фреймворка Verum.
- **Координата MSFS** — теоремы OWL 2 попадают в точку
  `(owl2_fs, ν=1, τ=intensional)` решётки Diakrisis; межфреймворковая
  композиция (например, доказательства субсумпции в медицинской SNOMED-CT,
  использующие ∞-категорную инфраструктуру Lurie HTT) выполняется одним
  вызовом `core.theory_interop.translate`.

Одновременно выполняются два взаимодополняющих утверждения о соответствии:

| Утверждение | Направление | Как устанавливается |
|---|---|---|
| **Точная трансляция** | каждый вывод OWL 2 DS ⇒ вывод Verum | буквальное кодирование по Шкотину (обратите внимание, что `bridge_round_trip_property` в `core/theory_interop/bridges/mod.vr` — это постулируемая `public axiom`, а не доказанная теорема) |
| **Эквивалентность Мориты** | OWL 2 DS ↔ OWL 2 в кодировке Verum в *обоих* направлениях | унифицированная пара мостов Мориты `(owl2_to_htt, htt_to_owl2)` |

Точная трансляция — то, что нужно большинству потребителей: каждый
факт OWL 2, доказанный в Verum, является фактом в OWL 2. Эквивалентность
Мориты поднимает это утверждение до уровня *«OWL 2 в Verum **и есть**
OWL 2 с точностью до категорной эквивалентности»* через унифицированную
инфраструктуру пар Мориты в `core.theory_interop.bridges`: прямой мост
(`owl2_to_htt.vr`) сопряжён с обратным мостом (`htt_to_owl2.vr`), по 31
маркеру в каждом направлении, зарегистрирован как `MORITA_PAIR_OWL2_HTT`
и проверяется единой общей аксиомой `bridge_round_trip_property`, которую
разделяет каждая пара Мориты.

---

## 2. Область охвата — прямая семантика, а не RDF-семантика {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C поставляет две семантики OWL 2:

- **Прямая семантика OWL 2 (Direct Semantics, DS)** — теоретико-модельная
  семантика, которую используют все основные решатели (HermiT, Pellet,
  FaCT++, ELK, Konclude). DS — разрешимый фрагмент дескрипционной логики
  SROIQ с известными профилями сложности для каждого профиля W3C
  (EL: P, QL: NL, RL: P, полный DL: 2NEXPTIME).
- **RDF-ориентированная семантика OWL 2 (RDF-Based Semantics, RBS)** —
  графовая семантика над RDF-триплетами. Неразрешима; в основном
  используется для совместимости со SPARQL.

Verum нацелен **только на DS**. Причин три:

- DS обеспечивает разрешимость, что согласуется с лестницей верификации
  Verum, ожидающей предсказуемую сложность для каждой стратегии.
- Триплеты RBS не отображаются чисто на типизированную структуру
  уточнений Verum без слоя моделирования графов, который дублировал бы
  `core.collections.Map<Text, Set<Text>>`.
- Работа Shkotin 2019 — формальный мост, который импортирует Verum —
  формализует только DS; для RBS не существует эквивалентной
  формализации внутри ядра доказательств.

Потребитель, которому нужна RBS (например, для интеграции со SPARQL),
может надстроить отдельный пакет `core.math.frameworks.owl2_rbs` поверх
DS; представленная здесь кодировка не препятствует этому, а лишь держит
две семантики за разными точками входа модулей.

---

## 3. Трёхслойная архитектура {#3-three-layer-architecture}

Интеграция OWL 2 раскладывается на три чётких слоя, каждый из которых
ложится на существующий архитектурный слот Verum. OWL 2 **поднимается
в существующие механизмы**, а не вводит новую инфраструктуру.

| Слой | Модуль | Роль |
|---|---|---|
| **L1 — Семантический фреймворк** | `core.math.frameworks.owl2_fs` | 65 доверенных аксиом `@framework(owl2_fs, ...)` (64 оператора W3C OWL 2 FS по таблицам 1–10 Шкотина плюс `count_o_spec`) и примитив квантора количества `count_o` |
| **L2 — Атрибуты словаря** | семь типизированных атрибутов `Owl2*Attr` | сохраняют словарь OWL 2 в исходном коде для побайтово точного кругового обмена с внешними решателями |
| **L3 — Обязательства верификации** | объявления `theorem` + лестница `@verify(...)` | субсумпция, классификация и непротиворечивость направляются согласно канонической таблице маршрутизации |

### 3.1 Слой 1 — пакет семантического фреймворка {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` поставляет каждый оператор рекомендации
W3C OWL 2 FS в виде именованной аксиомы:

| Подмодуль | Shkotin §X.Y / Таблица | Операторы |
|---|---|---|
| `types` | §Notation | Individual (сорт `o`), Literal (сорт `d`), аксиома `count_o_spec` (1) |
| `count` | §21.5 | функция `count_o` + диагностика `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Таблица 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Таблица 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Таблица 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 ограничений объектных свойств; 9 ограничений свойств данных; 4 отрицательных ограничения области значений (25) |
| `class_axiom` | §2.3.1 Таблица 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Таблица 6 | иерархия + цепочка (3) + эквивалентность/непересекаемость (2) + область определения/значений (2) + 7 флагов характеристик = 14 |
| `data_property_axiom` | §2.3.3 Таблица 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Таблица 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Таблица 9 | `HasKey` с ограничением NAMED (1) |
| `assertion` | §2.3.6 Таблица 10 | Same / Different + 4 ABox + 2 отрицательных ABox (7) |

Каждая аксиома является **маркером доверенной границы**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Тело аксиомы представляет собой дисциплину цитирования:
`verum audit --framework-axioms` перечисляет след `owl2_fs` любого корпуса
рядом с цитатой каждой аксиомы из таблиц Шкотина (а `--format json` выдаёт
структурированный JSON-отчёт для фильтрации по имени фреймворка). Хроника
аудита точно фиксирует, от каких именно операторов OWL 2 зависит корпус —
скрытых зависимостей не бывает.

### 3.2 Слой 2 — семейство типизированных атрибутов (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Семь типизированных атрибутов сохраняют словарь OWL 2 в исходном коде,
чтобы `verum export --to owl2-fs` чисто проходил цикл обмена с
Protégé / HermiT / Pellet:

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

| Атрибут | Назначение | Условия отклонения |
|---|---|---|
| `@owl2_class` | Пометить тип как OWL 2 Class (OWA по W3C §5.6 — аргумент semantics не допускается) | отклоняется любой аргумент |
| `@owl2_subclass_of(C)` | Отношение подкласса | неверное число аргументов |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Непересекаемость | пустой список |
| `@owl2_characteristic(F)` | Один из семи флагов | неизвестный флаг (например, `Idempotent`) |
| `@owl2_property(domain, range, …)` | Объектное свойство / свойство данных | отсутствует domain или range; неизвестный ключ именованного аргумента |
| `@owl2_equivalent_class(C)` | Эквивалентность | неверное число аргументов |
| `@owl2_has_key(p, …)` | Ограничение ключа (NAMED) | пустой список |

Каждый парсер атрибутов **отклоняет** опечатки вместо молчаливого
игнорирования — `@owl2_property(domian = Person, ...)` (опечатка в
`domain`) возвращает `Maybe.None` из парсера атрибута. Проход
элаборации выводит `None` как диагностику этапа разбора. Это жесткое
правило: молчаливый приём опечатки позволил бы скомпилировать
некорректную онтологию.

### 3.3 Слой 3 — обязательства верификации {#3-3-layer-3-verification-obligations}

Лестница `@verify` сопоставляет задачи рассуждений OWL 2 с подходящей
стратегией:

| Задача OWL 2 | Стратегия | ν-ординал | Обоснование |
|---|---|---|---|
| Непротиворечивость онтологии | `@verify(formal)` | ω | выполнимость в SMT на совместном уточнении |
| Классификация (EL/QL/RL) | `@verify(fast)` | 2 | полиномиальный профиль; ограниченный таймаут SMT |
| Классификация (полный DL) | `@verify(thorough)` | ω·2 | 2NEXPTIME; портфельная диспетчеризация |
| Субсумпция `C ⊑ D` | `@verify(formal)` | ω | замкнутая цель-обязательство SMT |
| Проверка экземпляра `a : C` | `@verify(fast)` во время выполнения / `@verify(formal)` при компиляции | зависит от контекста | обычная проверка типа-уточнения |
| HasKey с ограничением NAMED | `@verify(proof)` | ω + 1 | случай DL-решателя согласно Shkotin §2.3.5 |
| Согласование онтологий | `@verify(reliable)` | ω·2 + 1 | требуется согласие нескольких бэкендов |
| Когерентность федерации (Noesis) | `@verify(certified)` | ω·2 + 2 | материализация сертификата + экспорт |

Это фиксирует семантику диспетчеризации, давая пользовательскому коду
предсказуемый целевой контракт.

---

## 4. Предположение открытого мира — единственная семантика {#4-open-world-assumption-the-only-semantics}

Прямая семантика OWL 2 по определению основана на **предположении
открытого мира (OWA)** (W3C OWL 2 Direct Semantics §5.6): интерпретация
`I` является моделью тогда и только тогда, когда она удовлетворяет
каждой заявленной аксиоме; от неё *не* требуется полнота в отношении
неуказанных фактов.

Фреймворк `owl2_fs` поддерживает **только OWA**:

- `@owl2_class` **не допускает** аргумента `semantics`. Атрибут несёт
  только сам маркер; любой аргумент `semantics = ...` является ошибкой
  разбора.
- `@owl2_property` аналогично не содержит флага семантики.
- JSON-отчёт аудита (`verum audit --owl2-classify --format json`)
  **не выводит** поклассового поля `"semantics"`.

### 4.1 Где вместо этого живут рассуждения закрытого мира {#4-1-where-closed-world-reasoning-lives-instead}

Рассуждения закрытого мира над конечной именованной областью —
обычная возможность Verum, но она живёт на уровне **типов-уточнений /
значений**, а не на уровне атрибутов OWL 2:

- **Тип-уточнение с конечным свидетелем.** Пользователь может
  объявить `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  и пропускать OWA-запросы через уточнение этого типа. Замыкание явно,
  подкреплено свидетелем и проверяется аудитом.
- **`count_o` + `assert_finite_domain`.** Модуль
  `core.math.frameworks.owl2_fs.count` требует явного свидетеля конечной
  области (`List<Individual>`) для каждого запроса мощности. HOL-понимание
  `|{y : I | P(y)}|` корректно определено тогда и только тогда, когда
  передан свидетель; отсутствие свидетеля вызывает
  `E_OWL2_UNBOUNDED_COUNT` вместо молчаливого замыкания мира.

Оба механизма сохраняют позицию OWA для OWL 2 на уровне атрибутов и при
этом допускают рассуждения в закрытой области там, где пользователь
явно задаёт конечный универсум.

### 4.2 Почему эта позиция является несущей {#4-2-why-this-stance-is-load-bearing}

Позицию «только OWA» совместно закрепляют три независимые причины:

1. **Соответствие спецификации.** Заявление `@verify(certified)` требует,
   чтобы интерпретация теоремы совпадала с цитируемым семантическим
   фреймом. Любое значение по умолчанию с CWA нарушило бы это:
   доказательство `subClassOf(C, D)` на стороне Verum, принятое при CWA,
   не переносится в вердикт Pellet/HermiT, потому что Pellet/HermiT
   работают в OWA. Тождество при круговом обмене нарушается.
2. **Хроника корректности.** `verum audit --owl2-classify` отчитывается о
   выводах. Рендеринг с CWA по умолчанию помечал бы как корректные
   выводы, не переносимые ни в один внешний решатель OWL 2 — механическая
   ложь, выводимая через хронику аудита.
3. **Архитектурное разделение.** Поатрибутный флаг семантики конкурировал
   бы с существующим механизмом типов-уточнений Verum за те же самые
   рассуждения в закрытой области. Их разделение удерживает слой в рамках
   его единственной роли: точного фронтенда OWL 2 DS.

---

## 5. Квантор количества `count_o` {#5-the-counto-quantifier-of-quantity}

В работе Shkotin 2019 вводится квантор количества `#y:o P(y)` — число
индивидов OWL 2, удовлетворяющих P. Verum поставляет его в
`core.math.frameworks.owl2_fs.count`:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Фреймворк предпочитает конструктивную корректность (пользователь
предоставляет замкнутую область) разрешимости по принципу «чёрного ящика»:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count тотален — область конечна по построению.
```

Для неограниченных запросов (без явного свидетеля области) парная
функция `count_o_unbounded` возвращает `Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

Ветка `Maybe.None` может быть автоматически повышена: когда вызов
`count_o_unbounded` появляется внутри типа-уточнения с явной оценкой
мощности, верификатор направляет запрос на поиск конечной модели (FMF)
вместо возврата `Maybe.None`.

### 5.1 Диспетчеризация поиска конечной модели — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Когда `count_o_unbounded` вызывается с `Maybe.None` *внутри
типа-уточнения, содержащего явную границу мощности* — каноническая
форма `{ x : Int | x ≤ K ∧ x = count_o(_, P) }` — верификатор
направляет запрос на поиск конечной модели через специализированный
диспетчер на уровне SMT.

Диспетчер конструирует запрос `CountOQuery`, содержащий:

| Поле | Значение |
|---|---|
| `individual_sort` | имя неинтерпретируемого сорта (обычно `Individual`) |
| `predicate_body` | тело предиката `pred(y)` на языке SMT-LIB |
| `predicate_var` | имя переменной-параметра (обычно `y`) |
| `bound` | граница мощности — одно из `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | таймаут решателя |

Он транслирует запрос в задачу поиска конечной модели над
неинтерпретируемым сортом `Individual` мощности ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

SMT-бэкенд перечисляет удовлетворяющие интерпретации; диспетчер
извлекает количество из определения `pred_o` в модели (подсчитывает
дизъюнкты `(= y @Individual_<n>)`; обрабатывает сокращения `true` /
`false`; ограничивает сверху найденным размером области).

Результат классифицируется на четыре ортогональных исхода:

| Исход | Значение |
|---|---|
| `Decided { count, model_smtlib, elapsed_ms }` | Найдена конечная интерпретация; `count` является несущим результатом. |
| `BoundExceeded { bound, elapsed_ms }` | Ни одна модель не удовлетворяет границе мощности — утверждение типа-уточнения структурно ложно; повышается до жёсткой ошибки. |
| `Unsupported { reason }` | Бэкенд FMF недоступен либо предикат выходит за пределы кодирования FMF. Вызывающая сторона откатывается к семантике `Maybe.None`. |
| `Timeout { elapsed_ms }` | Вызов FMF исчерпал бюджет времени. |

Интеграция с маршрутизатором возможностей: флаг в характеристиках
цели сигнализирует «требуется поиск конечной модели», направляя запрос
в бэкенд, чей профиль возможностей покрывает FMF. Диспетчер
переиспользует каждый существующий компонент инфраструктуры SMT — тип
запроса FMF и `find_finite_model` для фактического вызова решателя,
стандартную ошибку «бэкенд не слинкован» для отката в режиме заглушки
и существующий маршрутизатор возможностей для маршрутизации.

### 5.2 Распознаватель + предварительный проход верификатора {#5-2-recognizer-verifier-pre-pass}

Диспетчер встроен в верификатор типов-уточнений через чистый
распознаватель, обходящий AST. Каждый предикат уточнения, проходящий
через верификатор, сначала проверяется на каноническую конъюнктивную
форму (сравнение мощности по переменной уточнения + вызов
`count_o_unbounded(_, |y| pred(y))`). При совпадении распознаватель
транслирует тело замыкания через существующий транслятор выражений
в SMT-LIB и формирует `CountOQuery`; вердикт диспетчера отображается в
результат верификации:

| Исход распознавателя / диспетчера | Действие `verify_refinement` |
|---|---|
| Шаблон совпал → `Decided { count, … }` | Возвращает `Ok(ProofResult)` с примечанием к доказательству `count_o_fmf: count=N`. |
| Шаблон совпал → `BoundExceeded` | Возвращает `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Шаблон совпал → `Unsupported` / `Timeout` | Переходит к стандартному пути SMT (строго аддитивно — никогда не блокирует существующий поток). |
| Шаблон не совпал | Переходит к стандартному пути SMT. |

`@verify(runtime)` полностью пропускает предварительный проход
(сохраняя семантику «без SMT, только проверки во время выполнения»).

Матрица шаблонов распознавателя поддерживает:

- Условия границы на переменную уточнения в любой из форм сравнения:
  `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K`. Границы `Lt` / `Gt`
  нормализуются в `LessEq(K-1)` / `GreaterEq(K+1)`.
- Любой порядок аргументов: распознаются как `it ≤ K`, так и `K ≥ it`.
- Как неквалифицированные пути вызова (`count_o_unbounded(...)` после
  `mount core.math.frameworks.owl2_fs.count`), так и полностью
  квалифицированные (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`).
- Вложенные конъюнкции — `(it ≤ K ∧ B) ∧ count_call`.

Отказы классифицируются для телеметрии: `NotCountOPredicate` (нет
вызова `count_o_unbounded`), `NoBoundClause` (нет сравнения,
связывающего переменную уточнения), `UnsupportedClosure` (второй
аргумент не является замыканием с одним идентификатором) или
`UnsupportedPredicateBody` (тело не может быть транслировано в SMT-LIB).

Граница мощности — это утверждение на уровне типов-уточнений Verum,
отличное от любого флага CWA на уровне OWL (который фреймворк не
допускает согласно [§4](#4-open-world-assumption-the-only-semantics)).
Прямая семантика OWL 2 остаётся с открытым миром.

---

## 6. Практический пример — небольшая онтология {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Иерархия классов: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Непересекаемость: Salad не является ни Pizza, ни IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Симметричное + транзитивное объектное свойство.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Функциональное свойство данных.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: Citizen идентифицируется парой (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Эквивалентность.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Проверка субсумпции.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Компилятор:

1. Устанавливает каждую аксиому `@framework(owl2_fs, ...)`, на которую
   ссылаются типизированные атрибуты.
2. Порождает обязательства субсумпции / непересекаемости / флагов
   характеристик согласно лестнице верификации.
3. Направляет каждое обязательство в соответствующий SMT-бэкенд.
4. Записывает набор фреймворковых аксиом в квитанцию сборки для
   `verum audit --framework-axioms` и `verum audit --coord`.

---

## 7. Семантика графового аудита — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` — это **графовый** аудит, а не плоское
перечисление маркеров. Он обходит каждый `Owl2*Attr` в проекте, строит
канонический граф классификации OWL 2, запускает на нём четыре
теоретико-графовых алгоритма и завершается с ненулевым кодом возврата
при любом условии невыполнимости в DL.

Тип графа — канонический `Owl2Graph`, единый источник истины, общий с
экспортёром функционального синтаксиса OWL 2
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)).
Оба потребителя разбирают проект один раз и читают один и тот же
канонический граф.

### 7.1 Построение графа {#7-1-graph-construction}

`Owl2Graph` — плоская запись из четырёх компонентов:

| Поле | Содержит |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — каждый объявленный класс / свойство |
| `subclass_edges` | `Set<(Text, Text)>` — прямые отношения подклассов |
| `equivalence_pairs` | `Set<(Text, Text)>` — симметризованные пары эквивалентности |
| `disjoint_pairs` | `Set<(Text, Text)>` — симметризованные пары непересекаемости |

Пары эквивалентности и пары непересекаемости хранятся
**симметризованными**: когда пользователь пишет
`@owl2_disjoint_with([Pizza, IceCream])` на `Salad`, граф сохраняет и
`(Salad, Pizza)`, и `(Pizza, Salad)`. Это делает обходчики замыканий
нечувствительными к ориентации рёбер.

Каждая сущность — это либо Class, либо Property. Встроено слияние
нескольких атрибутов: когда одно объявление несёт `@owl2_class`, *и*
`@owl2_subclass_of`, *и* `@owl2_disjoint_with`, *и* `@owl2_has_key`, все
четыре попадают в одну запись `Owl2Entity` без перезаписи ранее
сохранённых метаданных. Атрибуты свойств аналогично сливают флаги
характеристик из блока `@owl2_characteristic` в более полный блок
`@owl2_property` на той же функции `fn`.

### 7.2 Замыкание подклассов {#7-2-subclass-closure}

`subclass_closure()` вычисляет **рефлексивно-транзитивное** множество
предков каждого класса итеративным поиском неподвижной точки — решётка
возможных множеств предков конечна (ограничена сверху квадратом числа
сущностей), поэтому завершение гарантировано.

Каждый проход распространяет предков на один уровень глубже; неподвижная
точка достигается не более чем за `depth(graph)` итераций. Для
канонической онтологии Pizza (~200 классов, глубина ~5) замыкание
сходится за микросекунды.

### 7.3 Обнаружение циклов {#7-3-cycle-detection}

Любой класс C, для которого `C ⊑* C` (транзитивно), невыполним в DL.
`detect_cycles` обходит рёбра подклассов и помечает обе стороны
каждого цикла:

- Прямые петли (`@owl2_subclass_of(self)`) обнаруживаются простым
  равенством концов ребра.
- Транзитивные циклы обнаруживаются через замыкание: если `parent`
  находится в замыкании предков `child`, а `child` — в замыкании
  `parent`, оба добавляются в циклическое множество.

При обнаружении транзитивного цикла добавляются оба — и `child`, и
`parent`, чтобы пользователь видел всё кольцо, а не только одно ребро.
Длина кольца неявно задана в замыкании — каждый участник цикла получает
одно и то же множество замыкания.

### 7.4 Разбиение на классы эквивалентности {#7-4-equivalence-partition}

Эквивалентности в OWL 2 задаются попарно; каноническим математическим
объектом является *разбиение на классы эквивалентности*.
`equivalence_partition` вычисляет его с помощью системы непересекающихся
множеств (union-find):

1. Инициализировать `parent[c] = c` для каждого класса, упомянутого в
   паре эквивалентности.
2. Для каждой пары `(a, b)` в `equivalence_pairs` объединить два корня.
3. Сгруппировать по итоговому корню; выдать группы размера ≥ 2.

Вывод имеет тип `List<Set<Text>>` — каждое множество является одним
классом эквивалентности. Последующий экспортёр в OWL 2 FS использует
эту проекцию, чтобы выводить ровно одну аксиому `EquivalentClasses(...)`
на разбиение, а не по одному избыточному попарному ребру на каждое
объявление.

### 7.5 Обнаружение конфликтов непересекаемости и подклассов {#7-5-disjoint-subclass-conflict-detection}

Каноническая противоречивость в DL: класс C объявлен *непересекающимся
с* D, И при этом C также является *подклассом* D (напрямую или
транзитивно). У такой онтологии нет ни одной модели.

`detect_disjoint_violations` возвращает каждую конфликтующую пару —
обнаруживаются как непересекаемость с самим собой, так и конфликты с
подклассами. Проверяются оба направления (непересекаемость симметрична);
каждое нарушение выводится ровно один раз.

### 7.6 Политика противоречивости {#7-6-inconsistency-policy}

`audit --owl2-classify` транслирует циклы и нарушения непересекаемости
как **ненулевой код возврата**. CLI строг: любая противоречивость
проваливает сборку. Панели CI, потребляющие JSON-вывод, видят те же
массивы `cycles[]` и `disjoint_violations[]`, что позволяет им
отклонять PR, вносящие дефекты в онтологию, без повторного запуска
аудита.

---

## 8. Экспорт в функциональный синтаксис OWL 2 — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` обходит тот же граф `Owl2Graph`, что и аудит
([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)), и
генерирует файл `.ofn`, совместимый с Pellet / HermiT / Protégé /
FaCT++ / ELK / Konclude, согласно рекомендации W3C OWL 2
Functional-Style Syntax (Second Edition, 11 December 2012).

### 8.1 Структура вывода {#8-1-output-structure}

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

Базовый IRI берётся из поля `name = "..."` в файле `Verum.toml`
(обычно в секции `[cog]`, со значением по умолчанию `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Объявление префикса `:`
привязывает локальное пространство имён к этой базе IRI, поэтому все
ссылки на локальные имена в теле (`:Animal`, `:knows`) разрешаются
корректно без повторения IRI в каждой аксиоме.

### 8.2 Побайтовый детерминизм {#8-2-byte-determinism}

Каждая коллекция, формирующая тело, сортируется по алфавиту. Один и
тот же проект даёт идентичные байты между запусками, файловыми
системами и платформами — что делает экспорт удобным артефактом для CI.
По умолчанию `verum export --to owl2-fs` записывает результат в
`certificates/owl2-fs/export.ofn`; передайте `-o <PATH>`, чтобы выбрать явный
путь к файлу:

```bash
verum export --to owl2-fs -o old.ofn
# ... отредактируйте объявления онтологии ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Это выдаёт минимальный diff, подсвечивающий именно внесённое пользователем
изменение.

Отдельного внимания заслуживает шаг де-симметризации при выводе
`DisjointClasses`: граф хранит симметризованные пары `(Pizza, IceCream)`
и `(IceCream, Pizza)`; экспортёр оставляет только лексикографически
меньшее упорядочение (`(IceCream, Pizza)`, так как `IceCream < Pizza`),
чтобы в выводе была ровно одна аксиома `DisjointClasses(...)` на
объявленную пару, а не две.

### 8.3 Отображение по атрибутам {#8-3-per-attribute-mapping}

| Атрибут Verum | Аксиома OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + аксиома на каждый флаг |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` на разбиение |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` на пару, в лексикографическом порядке |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` на каждый флаг |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Флаги характеристик напрямую отображаются в их канонические имена
аксиом W3C: `Symmetric` → `SymmetricObjectProperty`, `Transitive` →
`TransitiveObjectProperty`, `Functional` → `FunctionalObjectProperty`
и т. д. (всего семь согласно таблице 6 Шкотина).

### 8.4 Круговой обмен с внешними инструментами {#8-4-round-trip-with-external-tools}

Пара `verum export --to owl2-fs` / `verum import --from owl2-fs`
проходит круговой обмен через любой распространённый решатель OWL 2.
Контракт тождественности кругового обмена: совместимый с Pellet файл
`foaf.owl`, загруженный через `verum import` и повторно экспортированный
через `verum export`, даёт побайтово идентичный входу вывод. Шлюз
`verum audit --round-trip --by-lineage owl2_fs` проверяет это свойство
на этапе аудита.

---

## 9. Рабочий процесс в CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # след OWL 2
verum audit --coord                                    # проекция координат MSFS
verum audit --owl2-classify                            # графовая классификация (§7)
verum audit --hygiene                                  # гигиена артикуляции
verum audit --epsilon                                  # распределение ε Actic (вкл. ε_classify)
verum audit --hygiene-strict                           # гигиена связывания (CI)
verum verify --mode proof                              # субсумпция / классификация
verum export --to owl2-fs                              # генератор OWL 2 FS (§8)
verum import --from owl2-fs                            # импортёр OWL 2 FS
```

`verum audit --epsilon` распознаёт `ε_classify` как восьмой примитив
Actic — функция, помеченная `@enact(epsilon: "ε_classify")`,
классифицируется как работа по классификации онтологий и попадает в
свою собственную корзину распределения ε. Полную таблицу примитивов см.
в [дуальной стандартной библиотеке OC/DC](actic-dual.md#2-the-eight-ε-primitives).

`verum audit --coord` проецирует каждую теорему `owl2_fs` в её
координату MSFS `(owl2_fs, ν=1, τ=intensional)` — DL-разрешимый фрагмент
SROIQ. Полную арифметику решётки см. в [координатах MSFS](msfs-coord.md).

---

## 10. Межфреймворковая композиция {#10-cross-framework-composition}

Канонический мост `owl2_fs → lurie_htt` переносит факты OWL 2 в мир
∞-топосов и теории категорий через семейство аксиом
`@framework_translate`:

| Оператор OWL 2 | Образ в HTT |
|---|---|
| Class | Предпучок на дискретной категории индивидов (HTT 1.2.1) |
| ObjectProperty | Функтор между предпучками классов |
| SubClassOf | Мономорфизм в топосе предпучков |
| EquivalentClasses | Изоморфизм |
| ObjectPropertyChain | Композиция функторов |
| HasKey | Условие представимого предпучка (HTT 5.1) |

Тот же шаблон моста распространяется на остальную стандартную шестёрку
оснований (`baez_dolan`, `schreiber_dcct`, `connes_reconstruction`,
`petz_classification`) — каждый новый мост добавляет свои аксиомы
`@framework_translate`, и корпус OWL 2 становится интерпретируемым в
целевом фреймворке.

### Спаривание Мориты — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

Прямой мост `owl2_to_htt.vr` сопряжён с `htt_to_owl2.vr` (по 31 маркеру
в каждом направлении). Пара зарегистрирована как `MORITA_PAIR_OWL2_HTT`
в `core/theory_interop/bridges/mod.vr` и используется **единой
унифицированной** аксиомой `bridge_round_trip_property`, лежащей в
основе каждой пары Мориты, поставляемой Verum. Отдельного
классификатора точности для каждого моста или отдельного модуля
круговой проверки нет — каноническое перечисление `TranslationVerdict`
из `core.theory_interop.coord` (`Morita | Strong | Moderate | Weak |
Untranslatable`) классифицирует каждую пару мостов единообразно.
Добавление новой пары Мориты — это одна запись в
`registered_morita_pairs()` плюс два файла направленных маркеров
трансляции, без шаблонного кода.

---

## 11. Операционные гарантии {#11-operational-guarantees}

Стек OWL 2 обеспечивает следующие наблюдаемые контракты:

1. **Канонический детерминированный экспорт.** `verum export --to owl2-fs`
   выводит отсортированный, побайтово детерминированный функциональный
   синтаксис OWL 2 с заголовочными комментариями Verum,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, объявлениями
   `ObjectProperty` и нормализованными аксиомами `HasKey(:C (:p) ())`
   (нормализуя внешние OWL-файлы, а не воспроизводя произвольные
   входные файлы побайтово).
2. **Проверки классификации на уровне графа.** `verum audit --owl2-classify`
   вычисляет рефлексивно-транзитивное замыкание `SubClassOf`, разбиения
   на классы эквивалентности (union-find), обнаружение циклов подклассов и
   обнаружение противоречивости непересекаемости и подклассов непосредственно
   на `Owl2Graph` (это быстрый графовый классификатор, а не полный
   DL/EL-решатель вроде HermiT для сложных выражений классов или цепочек
   ролей).
3. **Полнота хроники аудита.**
   `verum audit --framework-axioms` (с `--format json` для машинной
   фильтрации по `owl2_fs`) перечисляет каждый использованный оператор OWL 2
   со ссылкой на таблицу и строку из Shkotin 2019. (`verum audit --round-trip`
   отдельно проверяет цитирования двойственности Diakrisis AC/OC, а не
   экспорт/импорт OWL 2.)
4. **Межфреймворковая невмешиваемость.** Корпус Verum, сочетающий
   теоремы `@framework(lurie_htt, …)` с онтологиями
   `@framework(owl2_fs, …)`, компилируется и верифицируется чисто.
5. **Межтеорийная трансляция.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 аргумента: источник, цель и явное частичное отображение
   `List<(Int, Int)>`) возвращает `Maybe<TranslationResult>`.

---

## 12. Дополнительное чтение {#12-further-reading}

- [Фреймворковые аксиомы](framework-axioms.md) — система
  `@framework(name, citation)`, формирующая доверенную границу, в
  которой обитает OWL 2.
- [Координата MSFS](msfs-coord.md) — проекция на решётку, помещающая
  OWL 2 в точку `ν=1, τ=intensional`.
- [Гигиена артикуляции](articulation-hygiene.md) — гигиена поверхности,
  взаимодействующая с самореферентными выражениями классов OWL 2.
- [Доверенное ядро](trusted-kernel.md) — правила ядра (`K-FwAx`,
  `K-Refine`), потребляющие аксиомы OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators
  from HOL point of view* — формальный мост между прямой семантикой
  OWL 2 и логикой высших порядков, которому следует кодировка этого
  модуля.
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation,
  11 December 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition)
  Recommendation. <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
