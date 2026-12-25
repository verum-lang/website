---
sidebar_position: 7
title: "Wyprowadzane implementacje protokołów"
description: "Generowanie sprawdzanych implementacji Clone, równości, haszowania, porządkowania, wartości domyślnych oraz typowanych wierszy baz danych na podstawie pól typu Verum."
locale: "pl"
canonicalId: "language/meta/derives"
canonicalSha256: "cd7b2aed8aaacfbd"
slug: "/pl/docs/language/meta/derives"
---

# Wyprowadzane implementacje protokołów {#derived-protocol-implementations}

Używaj `@derive`, gdy zachowanie typu wynika bezpośrednio z przechowywanych przez
niego pól. Kompilator generuje zwykłe bloki `implement`, które przechodzą przez
standardowy mechanizm sprawdzania typów, dzięki czemu wywołujący generyczni
mogą wymagać tych ograniczeń protokołów w swoich sygnaturach.

| Atrybut | Cel | Zachowanie |
| --- | --- | --- |
| `@derive(Clone)` | Nominalny typ rekordowy lub typ sumaryczny | Odtwarza rekord lub aktywny wariant na podstawie jego pól. |
| `@clone(copy)` | Nazwane pole typu wyprowadzającego `Clone` | Kopiuje przechowywaną wartość bezpośrednio. Wymaga `Copy` na nośniku i zachowuje zadeklarowane uściślenie pola. |
| `@derive(PartialEq)` | Nominalny typ rekordowy lub typ sumaryczny | Porównuje odpowiadające pola za pomocą zadeklarowanej dla nich operacji równości. Różne warianty są nierówne. |
| `@derive(Eq)` | Nominalny typ rekordowy lub typ sumaryczny | Generuje porównanie strukturalne i wymaga zwrotnej równości (`Eq`) dla swoich składników. |
| `@derive(Hash)` | Nominalny typ rekordowy lub typ sumaryczny | Haszuje pola w kolejności deklaracji. Typ sumaryczny haszuje również wyróżnik swojego aktywnego wariantu. |
| `@derive(Ord)` | Niepusty rekord projektowy | Generuje porównanie leksykograficzne w kolejności deklaracji. Biblioteka standardowa dostarcza `PartialOrd` poprzez swoją implementację blankietową dla `Ord`. |
| `@derive(Default)` | Niepusty rekord projektowy | Konstruuje rekord, wywołując `Default.default()` typu każdego pola. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Rekord wiersza bazy danych | Generuje typowane implementacje dekodowania wierszy SQL dla wierszy wynikowych PostgreSQL/SQLite lub MySQL. |

## Clone {#clone}

Wygenerowana metoda pożycza źródło. Dla każdego zwykłego pola wywołuje implementację
`Clone` dokładnego przechowywanego typu. Własna implementacja może alokować,
współdzielić pamięć lub obliczać nową wartość; kontener dziedziczy te wybory.
Typ sumaryczny zachowuje swój wyróżnik i odwiedza wyłącznie ładunek wybranego wariantu.

Nazwane pole może jawnie zażądać dokładnej kopii wartości za pomocą `@clone(copy)`.
Nośnik pola musi implementować `Copy`. W przypadku pola z typem uściślającym
kompilator odczytuje pierwotną wartość w jej pełnym zadeklarowanym typie, zachowując
jej predykat. Wywołanie `clone` dowolnego nośnika nie dałoby takiej gwarancji.

```verum
@derive(Clone)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}
```

Tutaj `sequence` jest kopiowane bez zmian, a `value` korzysta z własnej implementacji
`Clone`. Wywołujący używający `Sample<T>` musi dostarczyć dowód dla `T: Clone`.
Nadanie typowi wrodzonej metody o nazwie `clone` dostarcza wyłącznie tę metodę;
ograniczenia protokołów wymagają implementacji protokołu.

Użyj ręcznego bloku `implement Clone for T`, gdy kopiowanie zależy od niezmiennika
obejmującego wiele pól lub gdy pole wymaga operacji specyficznej dla dziedziny w celu
zachowania swojego niezmiennika. Implementacja musi konstruować kompletną wartość.
Zobacz [kontrakt kopiowania wartości](/pl/docs/language/memory-model#copy-depth), aby
poznać semantykę przypisania i pamięci posiadanej na własność.

## Równość i haszowanie {#equality-and-hashing}

Użyj `PartialEq` dla relacji dopuszczającej wartości niezwrotne (takie jak
zmiennoprzecinkowe `NaN`). Wybierz `Eq` wyłącznie wtedy, gdy każdy przechowywany
składnik wspiera równość zwrotną.

Definiując równość lub haszowanie ręcznie dla klucza, upewnij się, że równe klucze
przekazują identyczne dane do funkcji haszującej. W przypadku wyprowadzanego typu
sumarycznego wyróżnik aktywnego wariantu uczestniczy zarówno w równości, jak i w
haszowaniu.

## Porządkowanie i wartości domyślne {#ordering-and-defaults}

W kompilacjach projektowych kompilator generuje `Ord` i `Default` dla niepustych
rekordów:

- Wyprowadzane `Ord` łączy wywołania `self.<field>.cmp(&other.<field>)` za pomocą
  `Ordering.then` w kolejności deklaracji. Biblioteka standardowa dostarcza
  `PartialOrd` poprzez implementację blankietową `implement<T: Ord> PartialOrd for T`.
- Wyprowadzane `Default` konstruuje rekord, wywołując `<FieldType>.default()` dla
  każdego pola.

## Niewspierane wyprowadzenia {#unsupported-derives}

Niezastosowane żądanie `@derive(...)` w kodzie źródłowym projektu generuje
ostrzeżenie `W0507`. Obejmuje to zdefiniowane przez użytkownika nazwy wyprowadzeń
oraz protokoły bez zwykłego generatora źródłowego (takie jak `Copy`, `Debug`,
`Display`, `Serialize`, `Deserialize` lub `Builder`). Dla tych protokołów należy
dostarczyć jawny blok `implement Proto for T`. Zobacz
[rejestr atrybutów](/pl/docs/reference/attribute-registry#derive), aby zapoznać się
z pełną tabelą wyprowadzeń.
