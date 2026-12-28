---
title: "Рассуждения на OWL 2 — классификация, непротиворечивость, поглощение"
description: "Небольшая онтология в стиле Pizza на Verum. Классифицируйте иерархию, проверьте непротиворечивость, выполните запрос поглощения — всё из того же исходного кода, который повторно проверяет доверенное ядро."
locale: "ru"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/ru/docs/cookbook/owl2-reasoning"
---

# Рассуждения на OWL 2 — сквозной пример с онтологией Pizza {#owl-2-reasoning-pizza-ontology-end-to-end}

Этот рецепт демонстрирует полный стек OWL 2 на примере небольшой конкретной
онтологии — аналога манчестерской Pizza Ontology в Verum, знакомой пользователям
Protégé / Pellet / HermiT по учебным материалам. Онтология умещается в одном
файле, проходит через `verum audit --owl2-classify` для построения иерархии классов
и используется директивой `@verify(formal)` для дальнейших рассуждений.

Базовая архитектура описана в разделе
**[Верификация → Интеграция OWL 2](/ru/docs/verification/owl2)**;
полное семейство атрибутов — в
**[stdlib → взаимодействие теорий](/ru/docs/stdlib/theory-interop)**.

## Быстрый старт {#quick-start}

Объявите предметные классы с аннотациями OWL 2 (`@owl2_class`, `@owl2_subclass_of`)
и выполните предикат предметной области над конкретными экземплярами в `fn main()`:

```verum
@owl2_class
type FoodItem is { name: Text };

@owl2_class
@owl2_subclass_of(FoodItem)
type PizzaItem is { base: Text, toppings: List<Text> };

@owl2_class
type ToppingItem is { name: Text };

fn has_topping(p: &PizzaItem, t: &ToppingItem) -> Bool {
    p.toppings.contains(&t.name)
}

fn main() {
    let margherita = PizzaItem {
        base: "thin",
        toppings: List.from(["tomato", "mozzarella", "basil"]),
    };
    let basil = ToppingItem { name: "basil" };
    let anchovy = ToppingItem { name: "anchovy" };
    assert(has_topping(&margherita, &basil));
    assert(!has_topping(&margherita, &anchovy));
    print(f"owl2 ok: base={margherita.base}");
}
```

## Сводка атрибутов OWL 2 {#owl2-attribute-summary}

| Атрибут | Цель | Значение |
|---|---|---|
| `@owl2_class` | объявление `type` | Объявляет именованный класс OWL 2 в онтологии |
| `@owl2_subclass_of(Parent)` | объявление `type` | Утверждает отношение подкласса (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | объявление `type` | Утверждает взаимную непересекаемость (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | объявление `fn` | Объявляет объектное свойство или свойство данных с доменом, областью значений и алгебраическими характеристиками (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | объявление `type` | Объявляет аксиому ключа OWL 2, идентифицирующую экземпляры по значениям свойств |

## 1. Онтология {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Иерархия классов
// =================================================================

@owl2_class
public type Food is { name: Text };

@owl2_class
@owl2_subclass_of(Food)
public type Pizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type VegetarianPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type CheesyPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_subclass_of(CheesyPizza)
public type Margherita is { base: Text, toppings: List<Text> };

// =================================================================
// Непересекаемость
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Свойства
// =================================================================

@owl2_property(domain = Pizza, range = Topping,
               characteristic = [InverseFunctional])
public fn has_topping(p: Pizza, t: Topping) -> Bool {
    p.toppings.contains(&t.name)
}

@owl2_class
public type Topping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
public type VegetarianTopping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
@owl2_disjoint_with([VegetarianTopping])
public type MeatTopping is { name: Text };

// =================================================================
// Ключ идентификации
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Запуск классификатора {#2-run-the-classifier}

```bash
verum audit --owl2-classify
```

```text
OWL 2 classification hierarchy
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 10 class(es) and 1 property(ies).

  ▸ Classes (with full ancestor closure)
    · CheesyPizza  ⊑ Food, Pizza  — src/pizza.vr
    · Food  — src/pizza.vr
    · Margherita  ⊑ CheesyPizza, Food, Pizza, VegetarianPizza  — src/pizza.vr
    · MeatPizza  ⊑ Food, Pizza  — src/pizza.vr
    · MeatTopping  ⊑ Topping  — src/pizza.vr
    · NamedThing  HasKey=(name)  — src/pizza.vr
    · Pizza  ⊑ Food  — src/pizza.vr
    · Topping  — src/pizza.vr
    · VegetarianPizza  ⊑ Food, Pizza  — src/pizza.vr
    · VegetarianTopping  ⊑ Topping  — src/pizza.vr

  ▸ Properties
    · has_topping: Pizza → Topping  [InverseFunctional]  — src/pizza.vr
```

Замыкание предков `Margherita` включает и `VegetarianPizza`, *и*
`CheesyPizza`, поскольку оба класса объявлены как прямые родители —
классификатор детерминированно обходит транзитивное замыкание (порядок
`BTreeMap` / `BTreeSet` обеспечивает удобные для CI диффы). Передайте
`--format json` для машиночитаемого вывода.

## 3. Проверка непротиворечивости {#3-consistency-check}

Нарушение непересекаемости/подклассов или цикл в иерархии подклассов
напрямую завершает `verum audit --owl2-classify` ошибкой. Например, если
класс объявляет себя одновременно подклассом `VegetarianPizza` и
непересекающимся с ним:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…классификатор фиксирует противоречие и завершается с ненулевым кодом:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

Тот же проход по графу проверяет транзитивные цепочки подклассов
(например, `A ⊑ B ⊑ C`, когда `A` не пересекается с `C`), а также циклы
подклассов (`A ⊑* A`). Проверка во время выполнения не генерируется.

## 4. Запрос поглощения (subsumption) {#4-subsumption-query}

Поскольку `x is Ident` в Verum является сопоставлением с образцом (поэтому
неквалифицированный идентификатор на типе-записи связывает переменную, а не
проверяет принадлежность номинальному классу OWL 2), выражайте проверки классов
OWL 2 через явные предикаты или варианты типов-сумм:

```verum
pure fn has_only_veg_toppings(p: &Pizza) -> Bool {
    !p.toppings.iter().any(|t| *t == "pepperoni" || *t == "ham")
}

@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == has_only_veg_toppings(&p))
{
    has_only_veg_toppings(&p)
}
```

Закрытие обязательства `@verify(formal)` обращается к аксиомам фреймворка OWL 2
(SMT-кодировке `subClassOf` / `disjointClasses`) и к проверщику типов уровня
значений в Verum.

## 5. `count_o` над конечной областью {#5-counto-on-a-finite-domain}

Когда универсум невелик и задан явно, `count_o` выполняется во время верификации:

```verum
mount core.math.frameworks.owl2_fs.count.{count_o};
mount core.math.frameworks.owl2_fs.types.{Individual};

implement Individual for Pizza {
    fn is_named(self) -> Bool { true }
}

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| has_only_veg_toppings(&p));
// → 2 (margherita + four_cheese)
```

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int`
требует явного свидетеля конечной области (`pizzas`) в месте вызова —
прямая семантика OWL 2 (Direct Semantics) следует гипотезе открытого мира
согласно W3C §5.6, поэтому Verum не замыкает универсум неявно для
рассуждений о мощности множества. Используйте `assert_finite_domain` из
того же модуля, если отсутствие свидетеля должно явно завершаться ошибкой
`E_OWL2_UNBOUNDED_COUNT`.

Для неограниченных запросов `count_o_unbounded` возвращает `Maybe.None`
с диагностикой `E_OWL2_UNBOUNDED_COUNT` — *если только* окружающий тип-уточнение
не содержит явной границы мощности (например, `{x : Int | x ≤ K ∧ x = count_o(_, P)}`);
в этом случае верификатор передаёт задачу в SMT Finite Model Finding и извлекает
количество из найденной конечной модели. См.
[Верификация → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
для деталей контракта диспетчера и четырёх вариантов результата
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Двусторонний обмен с Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Объявления `@owl2_*` проекта экспортируются в синтаксис OWL 2
Functional-Style Syntax (путь вывода по умолчанию —
`certificates/owl2-fs/export.ofn`; передайте `-o`, чтобы указать файл):

```bash
verum export --to owl2-fs -o pizza.ofn
```

Порождённый файл `pizza.ofn` может использоваться в Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — в любом ризонере, поддерживающем OWL 2 FS.
Обратный импорт симметричен (по умолчанию `<input>.vr`, либо передайте `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

После повторного импорта запустите `verum audit --owl2-classify` (при
необходимости с `--format json`), чтобы убедиться в совпадении иерархии
классификации и проверок непротиворечивости, а также `verum audit
--framework-axioms` для перечисления зависимостей проекта от
`@framework(owl2_fs, ...)`.

## 7. Перекрёстные ссылки {#7-cross-references}

- **[Верификация → Интеграция OWL 2](/ru/docs/verification/owl2)** —
  полный пакет аксиом фреймворка и трансляция DS2HOL-1.
- **[Верификация → Аксиомы фреймворка](/ru/docs/verification/framework-axioms)**
  — перечень аксиом фреймворков стандартной библиотеки в
  `core/math/frameworks/`, в котором участвует `owl2_fs`.
- **[stdlib → взаимодействие теорий](/ru/docs/stdlib/theory-interop)** —
  межфреймворковая трансляция `bridges/owl2_to_htt.vr`.
- **[Книга рецептов → Инструмент CLI](/ru/docs/cookbook/cli-tool)** — упаковка
  приложения на Verum в исполняемый CLI-файл.
