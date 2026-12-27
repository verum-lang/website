---
sidebar_position: 35
title: Znaczniki koercji
description: "Jak typ włącza międzytypowe koercje kompilatora — i dlaczego kontenery nigdy nie mogą ich włączać."
locale: "pl"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/pl/docs/language/coercion-markers"
---

# Znaczniki koercji {#coercion-markers}

Unifikator Verum **nie** zgaduje, który z Twoich typów może zastępować
inny. Typ zgłasza się jawnie, implementując protokół znacznikowy z
`core/base/coercion.vr`. Znaczniki są pustymi protokołami — bez metod,
bez kosztu w czasie wykonania — dzięki czemu powierzchnia koercji jest
**deklaracją, którą można przeczytać**, a nie tabelą ukrytą w kompilatorze.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd może teraz występować zamiast Int

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

Znaczniki działają dla Twoich własnych typów, nie tylko dla typów z
biblioteki standardowej.

## Szybki start {#quick-start}

Włącz jawnie koercję do typu całkowitego dla własnego nowego typu (`CustomFd`)
za pomocą `implement IntCoercible for CustomFd {}`:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## Znaczniki {#the-markers}

| Znacznik | Co daje jego implementacja | Implementuj dla |
|----------|----------------------------|-----------------|
| `IntCoercible` | Typ unifikuje się z `Int` w obu kierunkach. | Nowego typu (newtype), którego reprezentacją w czasie wykonania **jest** liczba całkowita: `FileDesc`, `Port`, `Duration` (nanosekundy), `MachPort`, `VmAddress`. |
| `SizedNumeric` | Liczbowe typy o ustalonym rozmiarze koercjują między sobą (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | Skalarnych opakowań liczbowych o ustalonym rozmiarze, takich jak `Duration` i `Instant`. Rzadko potrzebne w kodzie użytkownika. |
| `TensorLike` | `Float ↔ Tensor<Float>` w arytmetyce, więc `tensor + 1.0` nie wymaga podnoszenia. | Wartości o kształcie tensora: `DynTensor`, `Vector`. |
| `RangeLike` | Typ unifikuje się z krotką `(start, end)`, więc notacja wycinków się komponuje. | Typów reprezentujących kształt przedziału: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | Literały tablicowe (`[1, 2, 3]`) unifikują się z typem w miejscach użycia. | Kontenerów sekwencyjnych: `List`, `Deque`. |
| `BytewiseFfi` | Typ unifikuje się z `[Byte]` / `[UInt8]` dla FFI. | Typów, których układ w pamięci **jest** spakowanym bajtowym lustrem struktury C: `Sockaddr`, `SockaddrIn`. Nigdy dla opakowania wyższego poziomu takiego jak `SocketStream`. |

`ArrayCoercible` ustanawia zgodność typów. Jego zaimplementowanie nie
dostarcza konwersji w czasie wykonania dla kontenera ani nie zmienia
sposobu przechowywania istniejącej wartości. Obsługiwana
[konwersja zwrotna tablicy na listę](./types.md#returning-an-array-as-a-list)
alokuje i kopiuje na granicy zwrotu funkcji lub domknięcia. Inne miejsca
użycia wymagają własnego wsparcia konwersji.

`Indexable` również znajduje się w `core/base/coercion.vr`, ale jest to
**wyłącznie znacznik deklaratywny** — unifikator go nie czyta, a jego
zaimplementowanie nie wywołuje żadnego zachowania koercji w kompilatorze.
Indeksowanie (`xs[i]`) działa bez niego.

## Kiedy nie implementować znacznika {#when-not-to-implement}

| Scenariusz | Zalecane działanie | Dlaczego |
|---|---|---|
| Opakowanie domenowe zapobiegające przypadkowemu mieszaniu (`UserId` vs `OrderId`) | **Nie** implementuj `IntCoercible` | Zachowuje rozróżnienie na poziomie typów zamiast spłaszczać z powrotem do `Int` |
| Wysokopoziomowy uchwyt sieciowy lub I/O (`TcpStream`, `File`) | **Nie** implementuj `BytewiseFfi` | Wyłącznie płaskie, spakowane bajtowe lustra struktur C mogą unifikować się z `[Byte]` |
| Kontener generyczny wymagający konwersji w czasie wykonania | Zaimplementuj `From` / `Into` zamiast `ArrayCoercible` | Znaczniki kierują unifikacją; nie syntetyzują logiki konwersji w czasie wykonania |

## Zasada, która ma znaczenie {#the-rule-that-matters}

> Implementuj znacznik wyłącznie dla typu, który **jest** rzeczą, z którą koercjuje.

`IntCoercible` mówi: „wartość tego typu może być używana tam, gdzie
zadeklarowano `Int`, i na odwrót”. Jest to prawdą dla deskryptora pliku.
Nie jest prawdą dla `Maybe`, `List` ani zakresu — one *zawierają* rzeczy,
nie są liczbami całkowitymi.

Rozróżnienie nie jest kwestią stylu. Znacznik na kontenerze wyłącza
sprawdzanie typów dla każdej wartości tego typu, a porażka jest cicha:

```verum
// Gdyby Maybe<T> było IntCoercible:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // zaakceptowane — nic niczego nie konwertuje
print(z + 1);          // wypisuje dużą liczbę różną przy każdym uruchomieniu
```

`z` przechowuje surową reprezentację `Maybe`, a `z + 1` dodaje jedynkę do
wskaźnika. Brak paniki, brak ostrzeżenia, kod wyjścia 0. Test, który tylko
*uruchamia* ten kod, przechodzi; wyłapie go wyłącznie test sprawdzający
wyjście.

Ten sam schemat dotyczy `let y: Int = xs;` dla listy oraz argumentu
konstruktora: `Maybe.Some(xs.first())` buduje `Maybe<Maybe<Int>>` tam,
gdzie obiecano `Maybe<Int>`.

Wszystkie trzy przypadki są odrzucane przez narzędzie sprawdzające typy:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## Indeksowanie nie wymaga koercji {#indexing-does-not-need-a-coercion}

Częstym błędem jest rozumowanie: „`xs[i]` daje liczbę całkowitą o
ustalonym rozmiarze, więc kontener musi koercjować z `Int`”. Nie wynika to
z siebie. Wyrażenie indeksujące daje **element**, a rozszerzanie elementu
względem `Int` — `slice[i] + 1`, gdzie element jest typu `USize` — jest
już obsługiwane przez `IntCoercible` oraz `SizedNumeric` na typie elementu.
Kontener nigdy nie wchodzi do porównania:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // element, bez koercji kontenera
let n: Int = xs.len();
for i in 0..3 { ... }    // zakresy analogicznie
```

## Lista kontrolna znacznika {#marker-checklist}

Przed dodaniem `implement <Marker> for MyType {}` odpowiedz na poniższe pytania:

1. **Czy reprezentacja w czasie wykonania jest tą samą rzeczą?** Nowy typ
   (newtype) nad `Int` kwalifikuje się do `IntCoercible`; rekord trzymający
   `Int` obok innych pól — nie.
2. **Czy miejsce użycia potrzebuje konwersji w czasie wykonania?** Sam
   znacznik jej nie zapewnia. Sprawdź, czy kompilator albo konkretna
   metoda dostarcza wymaganą konwersję w tym miejscu użycia; sama zgodność
   typów nie wystarcza.
3. **Czy metoda nie jest czytelniejsza?** `fd.as_int()` kosztuje jedno
   wywołanie i nie może zostać zastosowane przez przypadek. Wybieraj ją,
   gdy koercja jest wygodą, a nie tożsamością.

## Zobacz także {#see-also}

- [Typy](./types.md) — formy deklaracji, nowe typy (newtypes), aliasy
- [Typy generyczne](./generics.md) — jak unifikują się parametry typów
- [FFI](./ffi.md) — `BytewiseFfi` i granica bufora bajtów
