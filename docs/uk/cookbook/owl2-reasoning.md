---
title: "Міркування в OWL 2 — класифікація, узгодженість, підпорядкування"
description: "Невелика онтологія в стилі Pizza на Verum. Класифікуйте ієрархію, перевіряйте узгодженість, виконуйте запити підпорядкування — усе з одного джерела, яке повторно перевіряє довірене ядро."
locale: "uk"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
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

## Швидкий старт {#quick-start}

Оголосіть доменні класи з анотаціями OWL 2 (`@owl2_class`, `@owl2_subclass_of`)
і виконайте доменний предикат над конкретними екземплярами в `fn main()`:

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

## Огляд атрибутів OWL 2 {#owl2-attribute-summary}

| Атрибут | Ціль | Значення |
|---|---|---|
| `@owl2_class` | Оголошення `type` | Оголошує іменований клас OWL 2 в онтології |
| `@owl2_subclass_of(Parent)` | Оголошення `type` | Стверджує підпорядкування класів (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | Оголошення `type` | Стверджує взаємну несумісність (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | Оголошення `fn` | Оголошує об’єктну або дата-властивість із доменом, діапазоном і алгебраїчними характеристиками (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | Оголошення `type` | Оголошує аксіому ключа OWL 2, яка ідентифікує екземпляри за значеннями властивостей |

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
// Ключ ідентифікації
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Запуск класифікатора {#2-run-the-classifier}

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

Замикання предків для `Margherita` включає і `VegetarianPizza`, *і*
`CheesyPizza`, оскільки обидва були оголошені прямими батьківськими
класами — класифікатор обходить транзитивне замикання детерміновано
(впорядкування `BTreeMap` / `BTreeSet` для зручних у CI дифів). Передайте
`--format json` для машиночитаного виводу.

## 3. Перевірка узгодженості {#3-consistency-check}

Порушення несумісності/підкласу або цикл підкласів безпосередньо
провалює `verum audit --owl2-classify`. Наприклад, якщо клас оголошує себе
водночас підкласом `VegetarianPizza` та несумісним із ним:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…класифікатор фіксує суперечність і завершується з ненульовим кодом:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

Той самий прохід по графу перевіряє транзитивні ланцюжки підкласів
(наприклад, `A ⊑ B ⊑ C`, де `A` несумісний із `C`), а також цикли
підкласів (`A ⊑* A`). Перевірка під час виконання не генерується.

## 4. Запит підпорядкування {#4-subsumption-query}

Оскільки `x is Ident` у Verum є зіставленням із зразком (тож некваліфікований
ідентифікатор для типу-запису зв’язує змінну, а не перевіряє номінальну
належність до класу OWL 2), виражайте перевірки класів OWL 2 через явні
предикати або варіанти типів-сум:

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

Закриття `@verify(formal)` звертається до фреймворк-аксіом OWL 2
(SMT-кодування `subClassOf` / `disjointClasses`), а також до перевірника
типів рівня значень у Verum.

## 5. `count_o` на скінченній області {#5-counto-on-a-finite-domain}

Коли універсум невеликий та явний, `count_o` виконується під час
верифікації:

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
вимагає свідка скінченної області (`pizzas`) у місці виклику — пряма
семантика OWL 2 (OWL 2 Direct Semantics) є семантикою відкритого світу
згідно з W3C §5.6, тож Verum не замикає універсум неявно для виконання
міркувань про потужність множин. Використовуйте `assert_finite_domain` із
того самого модуля, коли відсутній свідок має явно завершуватися з
помилкою `E_OWL2_UNBOUNDED_COUNT`.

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

Оголошення `@owl2_*` проєкту експортуються у функціональний синтаксис
OWL 2 (Functional-Style Syntax; шлях виводу за замовчуванням —
`certificates/owl2-fs/export.ofn`; передайте `-o`, щоб обрати власний
шлях):

```bash
verum export --to owl2-fs -o pizza.ofn
```

Згенерований файл `pizza.ofn` можуть читати Protégé, HermiT, Pellet,
ELK, FaCT++, Konclude — кожен рушій міркувань, що підтримує OWL 2 FS.
Зворотний імпорт є симетричним (за замовчуванням `<input>.vr`, або
передайте `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Після повторного імпорту виконайте `verum audit --owl2-classify`
(необов’язково з `--format json`), щоб перевірити збіг ієрархії
класифікації та перевірок узгодженості, а також `verum audit
--framework-axioms` для переліку залежностей проєкту від
`@framework(owl2_fs, ...)`.

## 7. Перехресні посилання {#7-cross-references}

- **[Верифікація → Інтеграція OWL 2](/uk/docs/verification/owl2)** —
  повний пакет фреймворк-аксіом + трансляція DS2HOL-1.
- **[Верифікація → Фреймворк-аксіоми](/uk/docs/verification/framework-axioms)**
  — реєстр фреймворк-аксіом стандартної бібліотеки в
  `core/math/frameworks/`, у якому бере участь `owl2_fs`.
- **[stdlib → взаємодія теорій](/uk/docs/stdlib/theory-interop)** —
  міжфреймворкова трансляція `bridges/owl2_to_htt.vr`.
- **[Книга рецептів → CLI-інструмент](/uk/docs/cookbook/cli-tool)** —
  обгортання застосунку Verum у бінарний файл CLI.
