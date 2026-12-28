---
title: "Wnioskowanie OWL 2 — klasyfikacja, spójność, subsumcja"
description: "Mała ontologia w stylu Pizza w języku Verum. Klasyfikuj hierarchię, sprawdzaj spójność, badaj subsumcję — wszystko z tego samego źródła, które ponownie weryfikuje zaufane jądro."
locale: "pl"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/pl/docs/cookbook/owl2-reasoning"
---

# Wnioskowanie OWL 2 — kompletny przykład ontologii Pizza {#owl-2-reasoning-pizza-ontology-end-to-end}

Ten przepis prezentuje cały stos OWL 2 na małej, konkretnej ontologii —
odpowiedniku ontologii Manchester Pizza w języku Verum, dobrze znanym
użytkownikom Protégé / Pellet / HermiT z materiałów szkoleniowych.
Ontologia mieści się w jednym pliku, przechodzi przez `verum audit
--owl2-classify` w celu wygenerowania hierarchii klas i jest wykorzystywana
przez `@verify(formal)` do dalszego wnioskowania.

Opis leżącego u podstaw szkieletu znajdziesz w
**[Weryfikacja → Integracja OWL 2](/pl/docs/verification/owl2)**;
pełną rodzinę atrybutów przedstawia
**[stdlib → interoperacyjność teorii](/pl/docs/stdlib/theory-interop)**.

## Szybki start {#quick-start}

Zadeklaruj klasy domenowe z adnotacjami OWL 2 (`@owl2_class`, `@owl2_subclass_of`)
i uruchom predykat domenowy na konkretnych instancjach w `fn main()`:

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

## Podsumowanie atrybutów OWL 2 {#owl2-attribute-summary}

| Atrybut | Cel | Znaczenie |
|---|---|---|
| `@owl2_class` | deklaracja `type` | Deklaruje nazwaną klasę OWL 2 w ontologii |
| `@owl2_subclass_of(Parent)` | deklaracja `type` | Stwierdza subsumcję klas (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | deklaracja `type` | Stwierdza wzajemną rozłączność (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | deklaracja `fn` | Deklaruje własność obiektową/danych z dziedziną, zakresem i charakterystykami algebraicznymi (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | deklaracja `type` | Deklaruje aksjomat klucza OWL 2 identyfikujący instancje po wartościach własności |

## 1. Ontologia {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Hierarchia klas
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
// Rozłączność
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Własności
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
// Klucz identyfikacyjny
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Uruchomienie klasyfikatora {#2-run-the-classifier}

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

Domknięcie przodków dla `Margherita` zawiera zarówno `VegetarianPizza`,
*jak i* `CheesyPizza`, ponieważ oba zostały zadeklarowane jako bezpośredni
rodzice — klasyfikator przechodzi domknięcie przechodnie deterministycznie
(uporządkowanie `BTreeMap` / `BTreeSet` dla czytelnych diffów w CI).
Przekaż `--format json`, aby uzyskać wyjście czytelne maszynowo.

## 3. Sprawdzenie spójności {#3-consistency-check}

Naruszenie rozłączności/podklasy albo cykl podklas powoduje bezpośrednie
niepowodzenie polecenia `verum audit --owl2-classify`. Przykładowo, jeśli
klasa zadeklaruje siebie jednocześnie jako podklasę `VegetarianPizza` oraz
jako rozłączną z nią:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…klasyfikator oznacza niespójność i kończy pracę niezerowym kodem wyjścia:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

To samo przejście grafowe sprawdza przechodnie łańcuchy podklas (na przykład
`A ⊑ B ⊑ C`, gdzie `A` jest rozłączne z `C`), jak również cykle podklas
(`A ⊑* A`). Nie jest generowane żadne sprawdzenie w czasie wykonania.

## 4. Zapytanie o subsumcję {#4-subsumption-query}

Ponieważ `x is Ident` w Verum jest dopasowaniem wzorca (zatem niekwalifikowany
identyfikator na typie rekordowym wiąże zmienną zamiast testować nominalną
przynależność do klasy OWL 2), sprawdzanie przynależności do klasy OWL 2 należy
wyrażać za pomocą jawnych predykatów lub wariantów typów sumarycznych:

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

Dowód `@verify(formal)` odwołuje się do aksjomatów szkieletu OWL 2
(kodowania SMT dla `subClassOf` / `disjointClasses`) oraz sprawdzania typów
na poziomie wartości w Verum.

## 5. `count_o` na dziedzinie skończonej {#5-counto-on-a-finite-domain}

Gdy uniwersum jest małe i jawne, `count_o` działa na etapie weryfikacji:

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

Funkcja `count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int`
wymaga podania świadka dziedziny skończonej (`pizzas`) w miejscu wywołania —
semantyka bezpośrednia OWL 2 zakłada otwarty świat (open-world) zgodnie z W3C
§5.6, więc Verum nie domyka uniwersum niejawnie w celu wnioskowania o mocy
zbioru. Użyj `assert_finite_domain` z tego samego modułu, gdy brakujący
świadek powinien głośno zawieść z błędem `E_OWL2_UNBOUNDED_COUNT`.

Dla zapytań nieograniczonych `count_o_unbounded` zwraca `Maybe.None`
z diagnostyką `E_OWL2_UNBOUNDED_COUNT` — *chyba że* otaczający typ
uściślający niesie jawne ograniczenie liczności (np.
`{x : Int | x ≤ K ∧ x = count_o(_, P)}`), w którym to przypadku weryfikator
przekazuje zadanie do znajdowania modeli skończonych (SMT Finite Model Finding)
i odzyskuje liczbę ze znalezionego modelu skończonego. Zobacz
[Weryfikacja → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity),
aby poznać kontrakt dyspozytora oraz czterowariantowy wynik
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Wymiana dwukierunkowa z Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Deklaracje `@owl2_*` projektu eksportują się do składni OWL 2
Functional-Style Syntax (domyślna ścieżka wyjściowa to
`certificates/owl2-fs/export.ofn`; przekaż `-o`, aby wskazać ścieżkę pliku):

```bash
verum export --to owl2-fs -o pizza.ofn
```

Wygenerowany plik `pizza.ofn` może zostać wczytany przez Protégé, HermiT,
Pellet, ELK, FaCT++, Konclude — każde narzędzie rozumujące obsługujące
OWL 2 FS. Import powrotny jest symetryczny (domyślnie `<input>.vr` lub
podaj `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Po ponownym zaimportowaniu uruchom `verum audit --owl2-classify` (opcjonalnie
z `--format json`), aby zweryfikować, że hierarchia klasyfikacji i sprawdzenia
spójności się zgadzają, oraz `verum audit --framework-axioms`, aby wylistować
ślad zależności `@framework(owl2_fs, ...)` projektu.

## 7. Odsyłacze {#7-cross-references}

- **[Weryfikacja → Integracja OWL 2](/pl/docs/verification/owl2)** —
  pełny pakiet aksjomatów szkieletu + translacja DS2HOL-1.
- **[Weryfikacja → Aksjomaty szkieletów](/pl/docs/verification/framework-axioms)**
  — inwentarz aksjomatów szkieletów w bibliotece standardowej pod
  `core/math/frameworks/`, w których uczestniczy `owl2_fs`.
- **[stdlib → interoperacyjność teorii](/pl/docs/stdlib/theory-interop)** —
  translacja międzyszkieletowa `bridges/owl2_to_htt.vr`.
- **[Przepisy → Narzędzie CLI](/pl/docs/cookbook/cli-tool)** — opakowanie
  aplikacji Verum w plik binarny CLI.
