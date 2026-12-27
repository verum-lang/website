---
sidebar_position: 9
title: "Uniwersa i sprawdzanie poziomów"
description: "Hierarchia Type(n), uniwersa zdań, ograniczenia poziomów oraz granice polimorfizmu uniwersów."
locale: "pl"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/pl/docs/language/universes"
---

# Uniwersa {#universes}

Uniwersum klasyfikuje typy. Zwykłe typy wartości, takie jak `Int` oraz
`Bool`, należą do `Type(0)`, zapisywanego również jako `Type`. Samo
uniwersum `Type(0)` należy do `Type(1)`; `Type(1)` należy do `Type(2)`
i tak dalej.

Większość programów nie wymaga adnotacji uniwersów:

```verum
fn identity<A>(value: A) -> A { value }
```

Poziomy uniwersów stają się istotne, gdy API przyjmuje typy lub gdy
dowód kwantyfikuje po typach. Pozwalają one odróżnić typ od zawierającego
go uniwersum; uniwersum nie jest swoim własnym elementem.

## Szybki start {#quick-start}

Parametryzuj rekord na poziomie `Type` (`Identity<T>`) oraz konstruktor
generyczny (`wrap<T>`) zwykłymi wartościami `Type 0` w uruchamialnym programie:

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## Hierarchia {#the-hierarchy}

| Wyrażenie | Uniwersum, które je zawiera |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

W notacji matematycznej zapisujemy `Type(n) : Type(n + 1)`. Jest to reguła
formowania, odrębna od **kumulatywności**: typ należący do niższego
uniwersum może być rozpatrywany w wyższym, gdy zostanie wykazana wymagana
nierówność poziomów. Żadna z tych reguł nie pozwala na utożsamienie
poziomu z jego następnikiem.

Konkretne adnotacje wykorzystują nieujemne poziomy całkowitoliczbowe:

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Ten przykład sprawdza sygnaturę na poziomie typów. Nie wprowadza on
reprezentacji wykonawczej dla dowolnych typów ani operacji inspekcji
dowodów.

## Wyrażenia poziomów i ograniczenia {#level-expressions-and-constraints}

Wewnętrzna reprezentacja poziomów zawiera stałe, zmienne, następnik oraz
maksimum. Następnik i maksimum zachowują swoje pełne operandy, w tym
wyrażenia zagnieżdżone. Zmienna ma nieprzezroczystą tożsamość: jej
identyfikator nigdy nie jest używany jako jej wartość liczbowa poziomu.

Poniższe równania opisują algebrę poziomów; są to zapisy matematyczne,
a nie dodatkowa składnia źródłowa:

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Porównanie poziomów i rozwiązanie ograniczeń odpowiadają na różne
pytania:

- **Porównanie uniwersalne:** czy relacja zachodzi dla każdego
  przypisania liczb naturalnych? Na przykład `u ≤ max(u, v)` jest
  poprawne, podczas gdy `u ≤ v` nie jest uzasadnione dla niezależnych
  parametrów.
- **Egzystencjalne rozwiązywanie ograniczeń:** czy istnieje przypisanie
  do metazmiennych inferencji, które spełnia każde zebrane ograniczenie?
  Przypisanie musi zostać sprawdzone względem oryginalnych ograniczeń,
  zanim zostanie zaakceptowane.

Znalezienie jednego przypisania nie jest dowodem, że relacja zachodzi dla
każdego podstawienia. Kontrola podtypowania i równości nie traktuje
nierozstrzygniętej zmiennej jako dowodu na zachodzenie relacji.

Implementacja ogranicza rozmiar wyrażeń, nakład pracy przeszukiwania
oraz reprezentowalne wyniki solwera. Wyczerpanie zasobów, brakujące
przypisania, cykle oraz przepełnienie arytmetyczne nie mogą skutkować
pomyślnym przejściem sprawdzenia poziomu. Niepowodzenie ograniczonego
przeszukiwania nie musi oznaczać, że odpowiadający mu nieograniczony
problem matematyczny nie ma rozwiązania.

## Jawny polimorfizm uniwersów {#explicit-universe-polymorphism}

Konkretne adnotacje `Type` oraz `Type(n)` są dostępne bez włączania
polimorfizmu uniwersów. Symboliczne adnotacje, takie jak `Type(u)`,
wymagają opcji `universe_polymorphism` w konfiguracji systemu typów
projektu:

```toml
[types]
universe_polymorphism = true
```

Włączenie `universe_polymorphism` wymaga `[types].dependent = true`
(domyślnie włączone). API narzędzia sprawdzania typów oraz faza analizy
semantycznej respektują to ustawienie; samodzielne wywołania CLI
`verum check` oraz `verum build` obecnie pozostawiają opcję
`universe_polymorphism` wyłączoną, nawet jeśli została ustawiona
w pliku `Verum.toml` lub przekazana przez `--universe-poly`.

Deklaracja wprowadza nazwę poziomu; adnotacje rozwiązują ją w tym
zakresie leksykalnym:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Alternatywny zapis wiązania to `u: Level`. Parametr poziomu nie jest ani
wartością czasu wykonania, ani zwykłym typem. Niezadeklarowany poziom
powoduje błąd, a dwie niepowiązane deklaracje używające nazwy `u` mają
odrębne tożsamości. Każde wywołanie otrzymuje świeże zmienne inferencji
dla parametrów poziomów deklaracji. Powtórzone wystąpienia jednego
parametru współdzielą podstawienie z danego wywołania; niezależne
wywołania nie współdzielą wywnioskowanego poziomu:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

Parametr pozostaje sztywny podczas sprawdzania ciała funkcji. Ciało nie
może utożsamić niezależnie zadeklarowanych poziomów tylko dlatego, że
jedno wywołanie mogłoby przypisać im tę samą wartość. Podobnie
przekazanie wartości z `Type(2)` przez `retain_at` nie uzasadnia
zwrócenia jej jako `Type(1)`.

Ograniczenie obiektu wywoływalnego może odnosić się do tego samego
poziomu, co otaczająca funkcja:

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Tutaj `F: fn() -> Type(u)` ogranicza wynik wywołania obiektu
wywoływalnego; nie jest to ograniczenie formowania `F: Type(u)`. Ciało
funkcji oraz ograniczenia jej obiektu wywoływalnego współdzielą jedno
podstawienie poziomu przy każdym wywołaniu. Nazwane funkcje i domknięcia
muszą spełniać to ograniczenie, a jawna adnotacja typu zwracanego
domknięcia nie może zastąpić wymaganego wyniku. Niemutowalny alias
funkcji polimorficznej zachowuje kwantyfikatory i ograniczenia swojej
deklaracji. Typowane wartości funkcyjne oraz argumenty wyższego rzędu
zachowują oczekujące zobowiązania do czasu wywnioskowania otaczających je
typów.

Importy wolnych funkcji zachowują kwantyfikatory poziomów w modułach
źródłowych oraz typowanych metadanych bibliotek. Sygnatura z metadanych
jest elaborowana w swoim module macierzystym zgodnie z regułami
sprawdzania źródeł. Nieaktualne schematy archiwów i źle sformułowane
wiązania poziomów wymagają przebudowania lub poprawienia biblioteki; nie
są interpretowane jako nieograniczone typy. Publikowanie metadanych
biblioteki weryfikuje przenoszoną sygnaturę wolnej funkcji względem jej
źródła deklaracji, włącznie z adnotacjami poziomów i kontraktami. Krótka
nazwa i jej dokładny zapis kwalifikowany właścicielem identyfikują tę
samą deklarację; pasujący sufiks w innym module już nie. Dopasowanie
samej nazwy i liczby parametrów jest niewystarczające.

Inferencja wywołań obsługuje strukturalne równości poziomów wraz ze
sprawdzonym składaniem podstawień i wykrywaniem cykli. Równania
wymagające ogólniejszego przeszukiwania po wyrażeniach maksimum mogą
zostać odrzucone. Ograniczenia rodzaju uniwersum, takie jak `A: Type(u)`,
sygnatury wyższego rzędu niosące uniwersa oraz samodzielne metadane
metod niosące uniwersa są odrzucane do czasu pełnego przeniesienia ich
reguł formowania i wiązania przez etap sprawdzania. Parametry uniwersów
typów nominalnych, w tym lokalne dla metod wiązania poziomów w deklaracji
nominalnej, pozostają nieobsługiwane w metadanych bibliotek. Stałe oraz
zmienne statyczne z adnotacjami uniwersów również wymagają
obsługiwanego nośnika deklaracji.

Metadane bibliotek zachowują konkretne adnotacje uniwersów w polach
rekordów nominalnych oraz w sygnaturach protokołów. Przenoszone
adnotacje pól i metod są elaborowane w ich module macierzystym; zwykłe
argumenty typów pozostają odrębne od poziomów uniwersów. Kompilator oraz
konsumenci serwera języka korzystają z tego samego mechanizmu ładowania
deklaracji. Na przykład:

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Importowanie tej deklaracji zachowuje zarówno poziom `value`, jak i
argument `extra`. Zmiana `read` tak, aby zwracała `Type(0)`, zostaje
odrzucona. Adnotacje wyników protokołów podlegają tym samym kontrolom
poziomów, w tym wywołaniom przez kwalifikowane ograniczenia protokołów.
Czytnik archiwów sprawdza przenoszoną deklarację względem strukturalnego
układu deskryptora i odrzuca sprzeczne deklaracje dla jednego
właściciela. Nazwane importy, importy z symbolem wieloznacznym oraz
łańcuchy reeksportów zachowują kanoniczny typ deklarujący w metadanych
biblioteki. Prywatne importy typów oraz przemianowane wiązania pozostają
lokalne dla modułu deklaracji: niepowiązany typ o tej samej nazwie nie
może zastąpić brakującego importu. Sprzeczne metadane deklaracji lub
zmienione środowisko importów muszą zostać odrzucone, zanim
buforowany typ będzie mógł zostać ponownie użyty. Nieudane załadowanie
deklaracji nie może poświadczyć jej tymczasowego typu ani konstruktorów
wariantów dla późniejszego wyszukiwania. Te kontrole nie ustanawiają
pełnego przenoszenia i egzekwowania generycznych ograniczeń protokołów
ani równości typów powiązanych na każdej ścieżce archiwum, ani nie
dowodzą poprawności każdego układu w czasie wykonania czy całego
kompilatora.

### Rekordy z polem o wartości typu {#records-with-a-type-valued-field}

Wcześniejsze pole typu `Type` może określać typ późniejszego pola. W tym
przykładzie wybór `Int` dla `carrier` wymaga wartości typu `Witness<Int>`
dla `witness`.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

Deklaracja ustanawia zależność. Nazwane argumenty mogą pojawiać się w
dowolnej kolejności. W funkcji `repack` obie projekcje pochodzą z tego
samego niemutowalnego wiązania. Mając drugi parametr `y: &Pack`,
zastąpienie `x.witness` przez `y.witness` kończy się niepowodzeniem,
ponieważ oba nośniki nie mają wykazanej równości.

W funkcji `repack_alias` mechanizm sprawdzający może prześledzić ciało
`forward` z powrotem do jego wejścia. Niemutowalny lokalny alias
zachowuje tę tożsamość. Jeśli funkcja pomocnicza wybiera pomiędzy
dwiema referencjami, sam jej typ zwracany nie potrafi wskazać, który
nośnik dostarczył świadka. Mechanizm sprawdzający odrzuca zależną
projekcję przez taki wynik.

Aby zmienić nośnik, należy skonstruować pełne zastąpienie wraz ze
świadkiem dla nowego nośnika. Rozwinięcie (`..`), które dziedziczy
starego świadka, musi przejść to samo sprawdzenie. Bezpośrednie zapisy do
nośnika oraz mutowalne zapożyczenia tego pola są odrzucane. Dla
projekcji zależnych należy używać niemutowalnej wartości lokalnej lub
współdzielonej referencji. Mutowalne wiązanie może przyjąć pełne
zastąpienie. Gdy projekcja zidentyfikuje odbiorcę w typie świadka,
wywołanie metody z `&mut self` na tym odbiorcy jest również odrzucane.
Metoda zadeklarowana z `&self` może nadal dokonywać jego inspekcji. Ta
sama reguła obowiązuje, gdy odbiorca jest polem lub metoda pochodzi z
ograniczenia protokołu.

Biblioteka standardowa wykorzystuje tę zależność w `core.math.hott.NType`.
Jej pole `truncation` ma typ `IsTrunc<carrier, N>`, więc znaczenie mają
zarówno nośnik odbiorcy, jak i jego całkowitoliczbowy indeks obcięcia.
Pola mają widoczność modułową.

Archiwa VBC zachowują rekord deklarujący nośnika oraz pozycję pola,
a także zachowują indeks `meta` `N` w kolejności parametrów
generycznych. Zachowuje to deklarację; nie zapewnia pełnego wykonania
typów zależnych. Wykonywalny kod z niepodstawioną projekcją typu pola
jest odrzucany przez interpreter i kompilację AOT. Niejednoznaczne
argumenty generyczne, które mogłyby ukryć zależność nośnika, są również
odrzucane do czasu ustalenia ich ról jako typów lub wartości na podstawie
deklaracji docelowej.

Sprawdzona sygnatura nie dostarcza reprezentacji wykonawczej dla
dowolnych typów. Algebra poziomów nie oznacza również obsługi dla
`imax`, poziomów nieskończonych ani dowolnej arytmetyki wewnątrz
`Type(...)`.

## Zdania i obliczenia {#propositions-and-computation}

`Prop` klasyfikuje zdania; `Bool` jest typem danych o rozróżnialnych
wartościach `true` oraz `false`. Sprawdzanie wyrażenia boolowskiego oraz
konstruowanie dowodu zdania to różne operacje.

Sama stratyfikacja uniwersów nie ustanawia ani nieistotności dowodów
(proof irrelevance), ani bezpiecznego wymazywania dowodów. Zależą one od
reguł równości i eliminacji w module sprawdzającym dowody oraz od
zaplecza wykonawczego. Byłoby zatem błędem wyprowadzanie dowolnej
równości między termami dowodowymi lub pozwolenia na eliminację dowodu
do danych czasu wykonania z samego pomyślnego sprawdzenia uniwersum.

Zobacz [DSL dowodów](./proof-dsl.md) w celu poznania sprawdzanej
konstrukcji dowodów oraz [typy uściślające](./refinement-types.md) dla
zobowiązań nakładanych na zwykłe wartości.

## Granica weryfikacji {#verification-boundary}

Implementacja poziomów wykorzystuje skończoną postać normalną złożoną
ze stałej oraz składników postaci zmienna-plus-przesunięcie. Niezależne
dowody w Lean ustanawiają semantykę normalizacji oraz poprawność jej
uniwersalnej reguły porządkowania. Kontrole odtwarzania wiążą uzyskaną
postać normalną z jej dokładnym wyrażeniem źródłowym, włączając
tożsamości zmiennych i zagnieżdżone operandy, przed wyprowadzeniem
nierówności poziomów. Niepowiązany świadek nie może poświadczyć innego
wyrażenia.

Niezależne odtwarzanie dowodów sprawdza również dokładne odwzorowanie
deklaracja-do-metazmiennej oraz rozwiązane wyrażenia poziomów uzyskane
przez natywne podstawienie. Twierdzenie o podstawieniu zachowuje
denotację przy jawnym uzgodnieniu ewaluacji; nierozstrzygnięte
metazmienne pozostają uniwersalnie skwantyfikowane. Dla rozwiązanych
przykładów dostarczone przypisanie jest sprawdzane względem każdego
wiązania przed poświadczeniem równania. Odróżnia to poprawne
podstawienie od flagi sukcesu solwera.

Wynik ten dotyczy algebry poziomów oraz jej sprawdzonych świadków. Nie
jest to dowód poprawności całego kompilatora, środowiska wykonawczego,
polimorficznego elaboratora ani spójności języka. Podobnie sam status
sukcesu solwera SMT nie poświadcza przypisania uniwersów: implementacja
ponownie ewaluuje oryginalne ograniczenia oraz wynikowe podstawienie.

## Zobacz także {#see-also}

- [Typy zależne](./dependent-types.md)
- [Typy uściślające](./refinement-types.md)
- [DSL dowodów](./proof-dsl.md)
- [Referencja gramatyki — Typy](../reference/grammar-ebnf.md#2-7-types)
