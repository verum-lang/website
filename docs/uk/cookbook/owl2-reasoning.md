---
title: "Міркування в OWL 2 — класифікація, узгодженість, підпорядкування"
description: "Невелика онтологія в стилі Pizza на Verum. Класифікуйте ієрархію, перевіряйте узгодженість, виконуйте запити підпорядкування — усе з одного джерела, яке повторно перевіряє довірене ядро."
locale: "uk"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "257f3de6b609f8f5"
slug: "/uk/docs/cookbook/owl2-reasoning"
---

# Міркування в OWL 2 — наскрізна онтологія Pizza {#owl-2-reasoning-pizza-ontology-end-to-end}

Цей рецепт демонструє повний стек OWL 2 на невеликій конкретній онтології —
аналогу Манчестерської онтології Pizza у Verum, яку користувачі Protégé /
Pellet / HermiT знають із навчальних матеріалів. Онтологія вміщується в
один файл, проходить через `verum audit --owl2-classify` для побудови
ієрархії класів і споживається через `@verify(formal)` для подальших
міркувань.

Базовий фреймворк дивіться в розділі
**[Верифікація → Інтеграція OWL 2](/uk/docs/verification/owl2)**;
повне сімейство атрибутів — у розділі
**[stdlib → взаємодія теорій](/uk/docs/stdlib/theory-interop)**.

## 1. Онтологія {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Ієрархія класів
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
// Несумісність (Disjointness)
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Властивості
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
// Ключ ідентифікації
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Запуск класифікатора {#2-run-the-classifier}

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

Замикання предків для `Margherita` включає і `VegetarianPizza`, *і*
`CheesyPizza`, оскільки обидва були оголошені прямими батьківськими
класами — класифікатор обходить транзитивне замикання детерміновано
(впорядкування `BTreeSet` для зручних у CI дифів).

## 3. Перевірка узгодженості {#3-consistency-check}

Порушення узгодженості виявляється під час компіляції. Якщо ми додамо:

```verum
@owl2_class
@owl2_subclass_of(MeatPizza)
@owl2_subclass_of(VegetarianPizza)
public type Paradox is { ... };
```

…аудит повідомить:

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

Порушення перехоплюється правилом [`AP-023
FoundationForgery`](/uk/docs/architecture-types/anti-patterns/articulation#ap-023);
перевірка під час виконання не генерується.

## 4. Запит підпорядкування {#4-subsumption-query}

```verum
@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == true => p is VegetarianPizza)
{
    p is VegetarianPizza
}
```

Закриття `@verify(formal)` звертається до фреймворк-аксіом OWL 2
(SMT-кодування `subClassOf` / `disjointClasses`), а також до перевірника
типів рівня значень у Verum. Післяумова `result == true => p is
VegetarianPizza` приймається шаром SMT, оскільки `VegetarianPizza ⊏ Pizza`
присутнє в пакеті фреймворк-аксіом — доведення зводиться до двох рядків
пошуку в ієрархії класів.

## 5. `count_o` на скінченній області {#5-counto-on-a-finite-domain}

Коли універсум невеликий та явний, `count_o` виконується під час
верифікації:

```verum
mount core.math.frameworks.owl2_fs.count;

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| p is VegetarianPizza);
// → 2 (margherita + four_cheese)
```

Свідок (`pizzas`) обов’язковий у місці виклику — пряма семантика OWL 2
(OWL 2 Direct Semantics) є семантикою відкритого світу згідно з W3C §5.6,
тож Verum не замикає універсум неявно для виконання міркувань про
потужність множин.

Для необмежених запитів `count_o_unbounded` повертає `Maybe.None` із
діагностикою `E_OWL2_UNBOUNDED_COUNT` — *якщо тільки* навколишній
тип-уточнення не містить явної межі потужності (наприклад, `{x : Int |
x ≤ K ∧ x = count_o(_, P)}`), у такому разі верифікатор спрямовує задачу
до SMT Finite Model Finding і відновлює кількість зі знайденої скінченної
моделі. Дивіться
[Верифікація → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity),
щоб ознайомитися з контрактом диспетчера та чотирма варіантами результату
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Оборотний обмін із Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Те саме джерело експортується у функціональний синтаксис OWL 2
(Functional-Style Syntax):

```bash
$ verum export --to owl2-fs pizza.vr
exported → pizza.ofn
```

Згенерований файл `pizza.ofn` можуть читати Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — кожен рушій міркувань, що підтримує OWL 2 FS.
Зворотний імпорт є симетричним:

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Тотожність при оборотному перетворенні (round-trip) перевіряється під
час аудиту за допомогою `verum audit --round-trip --by-lineage owl2_fs`.
Вірний оборотний обмін є передумовою коректності для узгодженості
висновків між різними інструментами; хроніка аудиту фіксує вердикт для
кожної онтології.

## 7. Перехресні посилання {#7-cross-references}

- **[Верифікація → Інтеграція OWL 2](/uk/docs/verification/owl2)** —
  повний пакет фреймворк-аксіом + трансляція DS2HOL-1.
- **[Верифікація → Фреймворк-аксіоми](/uk/docs/verification/framework-axioms)**
  — перелік із 11 пакетів / 71 аксіоми, у якому бере участь `owl2_fs`.
- **[stdlib → взаємодія теорій](/uk/docs/stdlib/theory-interop)** —
  міжфреймворкова трансляція `bridges/owl2_to_htt.vr`.
- **[ATS-V → AP-023 FoundationForgery](/uk/docs/architecture-types/anti-patterns/articulation#ap-023)**
  — порушення узгодженості, яке демонструє цей рецепт.
- **[Книга рецептів → CLI-інструмент](/uk/docs/cookbook/cli-tool)** —
  обгортання застосунку Verum у бінарний файл CLI.
