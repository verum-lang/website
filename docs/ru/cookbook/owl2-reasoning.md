---
title: "Рассуждения на OWL 2 — классификация, непротиворечивость, поглощение"
description: "Небольшая онтология в стиле Pizza на Verum. Классифицируйте иерархию, проверьте непротиворечивость, выполните запрос поглощения — всё из того же исходного кода, который повторно проверяет доверенное ядро."
locale: "ru"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "257f3de6b609f8f5"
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
public fn has_topping(p: Pizza, t: Topping) -> Bool { ... }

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
$ verum audit --owl2-classify
        --> Computing OWL 2 classification hierarchy

  ▸ Classes (with full ancestor closure)
    · Food
    · Pizza            ⊑ Food
    · VegetarianPizza  ⊑ Pizza, Food
    · CheesyPizza      ⊑ Pizza, Food
    · Margherita       ⊑ VegetarianPizza, CheesyPizza, Pizza, Food
    · MeatPizza        ⊑ Pizza, Food
    · Topping
    · VegetarianTopping ⊑ Topping
    · MeatTopping      ⊑ Topping
    · NamedThing       (key: [name])

  ▸ Disjointness pairs
    · MeatPizza        ⊥ VegetarianPizza
    · MeatTopping      ⊥ VegetarianTopping

  ▸ Object properties
    · has_topping  Pizza → Topping  [InverseFunctional]

  10 classes  ·  1 property  ·  2 disjointness pairs
  graph audit: load-bearing
```

Замыкание предков `Margherita` включает и `VegetarianPizza`, *и*
`CheesyPizza`, поскольку оба класса объявлены как прямые родители —
классификатор детерминированно обходит транзитивное замыкание (порядок
`BTreeSet` обеспечивает удобные для CI диффы).

## 3. Проверка непротиворечивости {#3-consistency-check}

Нарушение непротиворечивости обнаруживается на этапе компиляции. Если добавить:

```verum
@owl2_class
@owl2_subclass_of(MeatPizza)
@owl2_subclass_of(VegetarianPizza)
public type Paradox is { ... };
```

…аудит сообщит:

```text
error[ATS-V-AP-023]: framework-axiom collision
  --> Paradox.vr:1
   |
   | Paradox is declared as subclass of both MeatPizza and
   | VegetarianPizza, which are explicitly Disjoint.
   | The class extension would be empty under any model that
   | satisfies the disjointness assertion, contradicting the
   | implicit non-emptiness of any declared class.
   |
help: drop one of the parent declarations or remove the
      DisjointClasses assertion if both pizza kinds are
      meant to overlap.
```

Нарушение перехватывается проверкой [`AP-023
FoundationForgery`](/ru/docs/architecture-types/anti-patterns/articulation#ap-023);
проверка во время выполнения не генерируется.

## 4. Запрос поглощения (subsumption) {#4-subsumption-query}

```verum
@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == true => p is VegetarianPizza)
{
    p is VegetarianPizza
}
```

Закрытие обязательства `@verify(formal)` обращается к аксиомам фреймворка OWL 2
(SMT-кодировке `subClassOf` / `disjointClasses`) и к проверщику типов уровня
значений в Verum. Постусловие `result == true => p is VegetarianPizza` принимается
слоем SMT, так как `VegetarianPizza ⊏ Pizza` входит в пакет аксиом фреймворка —
доказательство сводится к двум строкам поиска по иерархии классов.

## 5. `count_o` над конечной областью {#5-counto-on-a-finite-domain}

Когда универсум невелик и задан явно, `count_o` выполняется во время верификации:

```verum
mount core.math.frameworks.owl2_fs.count;

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| p is VegetarianPizza);
// → 2 (margherita + four_cheese)
```

Свидетель (`pizzas`) обязателен в месте вызова — прямая семантика OWL 2
(Direct Semantics) следует гипотезе открытого мира согласно W3C §5.6, поэтому
Verum не замыкает универсум неявно для рассуждений о мощности множества.

Для неограниченных запросов `count_o_unbounded` возвращает `Maybe.None`
с диагностикой `E_OWL2_UNBOUNDED_COUNT` — *если только* окружающий тип-уточнение
не содержит явной границы мощности (например, `{x : Int | x ≤ K ∧ x = count_o(_, P)}`);
в этом случае верификатор передаёт задачу в SMT Finite Model Finding и извлекает
количество из найденной конечной модели. См.
[Верификация → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
для деталей контракта диспетчера и четырёх вариантов результата
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Двусторонний обмен с Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Тот же исходный код экспортируется в синтаксис OWL 2 Functional-Style Syntax:

```bash
$ verum export --to owl2-fs pizza.vr
exported → pizza.ofn
```

Порождённый файл `pizza.ofn` может использоваться в Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — в любом ризонере, поддерживающем OWL 2 FS.
Обратный импорт симметричен:

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Тождественность при прямом и обратном преобразовании (round-trip) проверяется при
аудите командой `verum audit --round-trip --by-lineage owl2_fs`. Точный round-trip
служит предпосылкой корректности согласованного вывода между инструментами; хроника
аудита фиксирует вердикт для каждой онтологии.

## 7. Перекрёстные ссылки {#7-cross-references}

- **[Верификация → Интеграция OWL 2](/ru/docs/verification/owl2)** —
  полный пакет аксиом фреймворка и трансляция DS2HOL-1.
- **[Верификация → Аксиомы фреймворка](/ru/docs/verification/framework-axioms)**
  — перечень из 11 пакетов и 71 аксиомы, в котором участвует `owl2_fs`.
- **[stdlib → взаимодействие теорий](/ru/docs/stdlib/theory-interop)** —
  межфреймворковая трансляция `bridges/owl2_to_htt.vr`.
- **[ATS-V → AP-023 FoundationForgery](/ru/docs/architecture-types/anti-patterns/articulation#ap-023)**
  — нарушение непротиворечивости, продемонстрированное в этом рецепте.
- **[Книга рецептов → Инструмент CLI](/ru/docs/cookbook/cli-tool)** — упаковка
  приложения на Verum в исполняемый CLI-файл.
