---
sidebar_position: 7
title: "Wyprowadzane implementacje protokołów"
description: "Generowanie sprawdzanych implementacji Clone, równości, haszowania, porządkowania, wartości domyślnych oraz typowanych wierszy baz danych na podstawie pól typu Verum."
locale: "pl"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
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

## Szybki start {#quick-start}

Wyprowadź `Clone`, `PartialEq` oraz `Eq` dla rekordu generycznego, połącz
`@clone(copy)` z polem o typie uściślającym i przekaż rekord do funkcji
generycznej ograniczonej przez `T: Clone`:

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

Wygenerowana metoda pożycza źródło. Dla każdego zwykłego pola wywołuje implementację
`Clone` dokładnego przechowywanego typu. Własna implementacja może alokować,
współdzielić pamięć lub obliczać nową wartość; kontener dziedziczy te wybory.
Typ sumaryczny zachowuje swój wyróżnik i odwiedza wyłącznie ładunek wybranego wariantu.

Nazwane pole może jawnie zażądać dokładnej kopii wartości za pomocą `@clone(copy)`.
Nośnik pola musi implementować `Copy`. W przypadku pola z typem uściślającym
kompilator odczytuje pierwotną wartość w jej pełnym zadeklarowanym typie, zachowując
jej predykat. Wywołanie `clone` dowolnego nośnika nie dałoby takiej gwarancji.

W powyższym przykładzie `Sample<T>` pole `sequence` jest kopiowane bez zmian,
a `value` korzysta z własnej implementacji `Clone`. Wywołujący używający
`Sample<T>` musi dostarczyć dowód dla `T: Clone`. Nadanie typowi wrodzonej metody
o nazwie `clone` dostarcza wyłącznie tę metodę; ograniczenia protokołów wymagają
implementacji protokołu.

Użyj ręcznego bloku `implement Clone for T`, gdy kopiowanie zależy od niezmiennika
obejmującego wiele pól lub gdy pole wymaga operacji specyficznej dla dziedziny w celu
zachowania swojego niezmiennika. Implementacja musi konstruować kompletną wartość.
Zobacz [kontrakt kopiowania wartości](/pl/docs/language/memory-model#copy-depth), aby
poznać semantykę przypisania i pamięci posiadanej na własność.

## Równość i haszowanie {#equality-and-hashing}

Użyj `PartialEq` dla relacji dopuszczającej wartości niezwrotne (takie jak
zmiennoprzecinkowe `NaN`). Wybierz `Eq` wyłącznie wtedy, gdy każdy przechowywany
składnik wspiera równość zwrotną.

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

Definiując równość lub haszowanie ręcznie dla klucza, upewnij się, że równe klucze
przekazują identyczne dane do funkcji haszującej (`a == b` implikuje identyczne
dane wejściowe funkcji haszującej). W przypadku wyprowadzanego typu sumarycznego
wyróżnik aktywnego wariantu uczestniczy zarówno w równości, jak i w haszowaniu,
dzięki czemu różne warianty nigdy nie kolidują przez przypadek.

## Porządkowanie i wartości domyślne {#ordering-and-defaults}

W kompilacjach projektowych kompilator generuje `Ord` i `Default` dla niepustych
rekordów:

- Wyprowadzane `Ord` łączy wywołania `self.<field>.cmp(&other.<field>)` za pomocą
  `Ordering.then` w kolejności deklaracji. Ponieważ kolejność pól określa priorytet
  sortowania, umieść najważniejszy klucz porównania jako pierwszy. Biblioteka
  standardowa dostarcza `PartialOrd` poprzez implementację blankietową
  `implement<T: Ord> PartialOrd for T`.
- Wyprowadzane `Default` konstruuje rekord, wywołując `<FieldType>.default()` dla
  każdego pola.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Wybór między implementacjami wyprowadzanymi a ręcznymi {#choosing-derived-vs-manual}

| Sytuacja | Zalecane podejście |
| --- | --- |
| Każde pole uczestniczy na równi w klonowaniu, równości, haszowaniu lub porządkowaniu | Użyj `@derive(...)`, aby uniknąć kodu szablonowego i zachować spójność przy zmianach pól. |
| Typ przechowuje buforowane metadane wyprowadzone (np. wstępnie obliczony skrót lub znacznik czasu), które nie powinny wpływać na równość | Napisz ręczne bloki `implement PartialEq`, `Eq` oraz `Hash`, aby spójnie wykluczyć buforowane pola. |
| Rekord ma uściślenie obejmujące wiele pól lub niestandardową kanoniczną wartość domyślną (np. niezerową pojemność lub port) | Napisz ręczny blok `implement Default`, aby wartość domyślna spełniała każdy niezmiennik. |
| Typ wymaga formatowania czytelnego dla człowieka lub diagnostycznego (`Display`, `Debug`) albo serializacji na potrzeby przesyłu | Napisz jawne bloki `implement Display` / `implement Debug`, zamiast polegać na `@derive`. |

## Niewspierane wyprowadzenia {#unsupported-derives}

Niezastosowane żądanie `@derive(...)` w kodzie źródłowym projektu generuje
ostrzeżenie `W0507`. Obejmuje to zdefiniowane przez użytkownika nazwy wyprowadzeń
oraz protokoły bez zwykłego generatora źródłowego (takie jak `Copy`, `Debug`,
`Display`, `Serialize`, `Deserialize` lub `Builder`). Dla tych protokołów należy
dostarczyć jawny blok `implement Proto for T`. Zobacz
[rejestr atrybutów](/pl/docs/reference/attribute-registry#derive), aby zapoznać się
z pełną tabelą wyprowadzeń.

## Zobacz także {#see-also}

- [Protokoły](/pl/docs/language/protocols) — pisanie ręcznych implementacji protokołów i implementacji blankietowych.
- [Model pamięci i głębokość kopiowania](/pl/docs/language/memory-model#copy-depth) — reguły kopiowania wartości przy przypisaniu i pamięci posiadanej na własność.
- [Rejestr atrybutów](/pl/docs/reference/attribute-registry#derive) — pełna dokumentacja kompilatora dla `@derive` oraz `@clone(copy)`.
