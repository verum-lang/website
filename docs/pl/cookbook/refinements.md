---
title: Wzorce typów uściślających, których naprawdę użyjesz
description: Modelowanie dziedziny za pomocą typów uściślających — typowe idiomy i ich kompromisy.
locale: "pl"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/pl/docs/cookbook/refinements"
---

# Wzorce typów uściślających {#refinement-patterns}

Typy uściślające dołączają do typu predykat: każda wartość typu
uściślającego musi spełniać ten predykat. Silnik weryfikacji formalnej
sprawdza to w czasie kompilacji; w czasie wykonania nie ma żadnego narzutu,
chyba że uściślenie jest walidowane na dynamicznej granicy systemu
(deserializacja, FFI).

Składnię i szczegóły formalne opisano w
[language/refinement-types](/pl/docs/language/refinement-types). Niniejsza
strona to przegląd praktycznych receptur.

## Szybki start {#quick-start}

Zdefiniuj ograniczone aliasy domenowe (`Port`, `Percentage`) oraz uściślony
predykat parametru sprawdzany bezpośrednio przez system typów:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Wybór formy uściślenia {#choosing-a-refinement-form}

| Forma | Składnia | Zakres | Najlepsze do |
|---|---|---|---|
| Uściślenie typu w miejscu | `Int { self > 0 }` | Pojedyncza wartość lub alias | Wielokrotnego użytku skalary domenowe (`Port`, `Percentage`, `NonEmpty<T>`) |
| `where` dla całego rekordu | `type R is { ... } where self.head < self.capacity;` | Niezmiennik między polami | Struktury, których pola wzajemnie się ograniczają (bufory kołowe, przedziały) |
| `requires` funkcji | `fn f(a: Int, b: Int) where requires b != 0` | Warunek wstępny między parametrami | Zależności między dwoma lub większą liczbą argumentów |
| `ensures` funkcji | `where ensures result >= lo && result <= hi` | Warunek końcowy na `result` | Gwarantowanie własności wyniku dla wywołujących |
| Parametr zależny `meta` | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Parametr rozmiaru w czasie kompilacji | Parametryzowane ograniczenia długości/wymiarów bez tablic o stałym rozmiarze |

## Ograniczenia liczbowe {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Arytmetyka zachowuje uściślenia wszędzie tam, gdzie silnik weryfikacji
potrafi to udowodnić:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // nadal dodatnia; kompilator weryfikuje
}
```

Dla operacji, które w oczywisty sposób nie zachowują predykatu, kompilator
wymaga dowodu — zazwyczaj poprzez `@verify(formal)` lub jawne `ensures`.

## Kolekcje indeksowane długością {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // indeksowanie jest bezpieczne — dowodzi tego uściślenie
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // dzielenie bezpieczne — len > 0
}
```

### Wektory indeksowane długością {#length-indexed-vectors}

Dla wektorów o statycznym rozmiarze użyj typu tablicowego, a nie uściślonej listy:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // brak sprawdzania długości
}
```

`[Float; 3]` jest typem odrębnym od `List<Float>`; długość należy do samego
typu, a nie do predykatu.

## Niezmienniki strukturalne {#structural-invariants}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Predykaty wyrażone za pomocą funkcji zdefiniowanych przez użytkownika, a nie
wbudowanej arytmetyki lub ograniczonych kwantyfikatorów, wymagają refleksji;
zobacz [verification/refinement-reflection](/pl/docs/verification/refinement-reflection).

## Tekst walidowany wzorcem {#pattern-validated-text}

W przypadku niezmienników długości i klas znaków uściślaj `Text` bezpośrednio
za pomocą rozstrzygalnych predykatów:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Dla pełnych formatów wyrażeń regularnych (adresy e-mail, slugi, identyfikatory
UUID) **nie** wywołuj `self.matches(...)` w predykacie uściślającym:
`Text.matches` iteruje po dosłownych wystąpieniach podciągu, zamiast ewaluować
wyrażenie regularne, a sprawdzanie uściśleń w czasie kompilacji nie rozstrzyga
dowolnych wywołań regex w czasie wykonania. Waliduj takie formaty jednorazowo
na granicy systemu za pomocą `core.text.regex.Regex.new` i opakowuj zwalidowaną
wartość w nominalny typ opakowujący (newtype):

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Pełne wzorce walidacji na granicach systemu opisano w
[cookbook/regex](/pl/docs/cookbook/regex) oraz
[cookbook/validation](/pl/docs/cookbook/validation).

## Uściślenia międzyparametrowe {#cross-parameter-refinements}

Gdy jeden parametr ogranicza inny:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` oznacza: „`hi` nie może być mniejsze niż `lo`”.
Uściślenie zwracanego typu opisuje wynik ograniczony do przedziału.

Dla złożonych więzów międzyparametrowych użyj `requires`:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

Zobowiązanie weryfikacyjne w każdym miejscu wywołania ma postać
`0 <= start && 0 <= len && start + len <= s.len()`; niespełnienie
któregokolwiek warunku powoduje odrzucenie wywołania przez kompilator.

## Niezmienniki na poziomie rekordu {#record-level-invariants}

Uściślenie na typie rekordowym ogranicza całą wartość, wiążąc ze sobą
poszczególne pola:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

Końcowa klauzula `where` to predykat dla całego rekordu: „ilekroć `balance`
jest niezerowe, musi być zapisany znacznik czasu `last_activity`” — jest to
rodzaj niezmiennika, który można wyrazić wyłącznie w poprzek wielu pól.

### Uściślenia krotek {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // nieujemny na mocy uściślenia
}
```

## Niezmienniki przetrwające operacje {#invariants-that-survive-operations}

Używaj klauzul `ensures` w funkcjach mutujących, aby zachować uściślenia:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Silnik weryfikacji formalnej rozstrzyga warunki końcowe: wstawienie elementu
w miejscu `partition_point` zachowuje posortowanie, a długość rośnie o 1.

### Obserwacja tylko do odczytu {#read-only-observation}

Metody, które jedynie *obserwują* uściśloną wartość, nie wymagają dodatkowego
narzutu:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // ostatni element jest maksymalny (posortowane)
    }
}
```

## Uściślenia wyników funkcji {#refinement-on-function-results}

Oznacz zwracany typ:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

Uściślenie `{ self implies u.email.is_some() }` na zwracanym typie `Bool`
oznacza: „jeśli wynik to true, zachodzi `u.email.is_some()`”. Jest to przydatne
w przypadku *uściślonych predykatów* — zwracania flagi wraz z niezmiennikiem.

## Używanie uściśleń już rozumianych przez silnik {#using-refinements-the-engine-already-understands}

Czasami predykat należy bezpośrednio do wbudowanych teorii rozstrzygalnych —
arytmetyki, operacji bitowych, indeksowania, ograniczonych kwantyfikatorów —
i nie wymaga żadnej refleksji:

```verum
type NonNegative is Float { self >= 0.0 };               // rozstrzygalna arytmetyka
type Bounded     is Int   { 0 <= self && self <= 100 };  // rozstrzygalna arytmetyka
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // operacje bitowe
```

Własne funkcje pomocnicze strukturalne wymagają refleksji — napisz funkcję
pomocniczą tak, aby się do niej kwalifikowała (czysta, pojedyncze wyrażenie):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Zobacz [verification/refinement-reflection](/pl/docs/verification/refinement-reflection).

## Konwersja i koercja {#conversion-and-coercion}

Typy uściślające są **podtypami** swoich typów bazowych. Rozszerzanie z typu
uściślającego do jego typu bazowego odbywa się automatycznie:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // automatyczne rozszerzenie
}
```

Aby zawęzić typ (`Int` → `Positive<Int>`), musisz udowodnić predykat:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // warunek gałęzi dowodzi self > 0
    else     { Maybe.None }
}
```

Gałąź `if x > 0` dostarcza silnikowi weryfikacji fakt potrzebny do udowodnienia,
że `x` spełnia `self > 0`. Zauważ, że sprawdzanie uściśleń jest wymuszane na
parametrach, wartościach zwracanych, polach, wiązaniach `let`, ładunkach
wariantów oraz nazwanych typach uściślających — a nie na samych predykatach
inline umieszczonych wewnątrz argumentu typu generycznego (takich jak
`Result<Int { self >= 0 }, E>`). Umieść uściślenie w nazwanym typie dziedziny
lub bezpośrednio na typie zwracanym.

## Pułapki {#pitfalls}

### Nadmierne ograniczanie jest kosztowne {#overconstraining-is-expensive}

Funkcja przyjmująca `NonEmpty<T>` wymaga od każdego wywołującego udowodnienia
w czasie kompilacji, że lista jest niepusta. Rezerwuj typy uściślające dla
rzeczywiście nośnych niezmienników.

Preferuj uściślenia, gdy:
- Niezmiennik jest warunkiem wstępnym bezpieczeństwa (indeksowanie, dzielenie).
- Niezmiennik jest kluczowy dla poprawności (saldo ≥ 0).
- Granica typu jest miejscem, w którym niezmiennik ma znaczenie.

Unikaj uściśleń, gdy:
- Niezmiennik ma charakter oportunistyczny (wskazówka wydajnościowa).
- Niezmiennik łatwo udowodnić lokalnie, ale trudno udowodnić globalnie.
- Sprawdzenie w czasie wykonania ma pomijalny koszt (`if` + wczesny powrót).

### Niemonotoniczne uściślenia {#non-monotone-refinements}

`Sorted<T>` jest zachowywane przez `.push` tylko wtedy, gdy nowy element jest
`>=` od ostatniego. Jeśli często dodajesz dowolne elementy, użyj `List<T>`
i konwertuj przez `.sort()` dopiero wtedy, gdy posortowanie jest potrzebne.

### Uściślenia dla współdzielonego stanu mutowalnego {#refinements-on-mutable-shared-state}

Uściślenia dla `&mut T` śledzą niezmienniki pomiędzy obserwacjami, jednak
`Shared<Mutex<T>>` przechowujący uściślony typ `T` wymusza niezmiennik tylko
na granicach blokady — pomiędzy uzyskaniem strażnika przez `lock()` a
`drop(guard)` pośrednie mutacje mogą tymczasowo wyprowadzić wartość wewnętrzną
poza specyfikację. Projektuj uściślenia tak, aby zachodziły w **punktach
zwolnienia**, a nie w trakcie mutacji.

### Koszt w czasie kompilacji {#cost-at-compile-time}

Ciężkie uściślenia wydłużają czas weryfikacji. Jeśli czasy budowania rosną,
oznacz gorące miejsca atrybutem `@verify(fast)` lub użyj `@verify(runtime)` na
ścieżkach niekrytycznych.

## Zobacz także {#see-also}

- **[language/refinement-types](/pl/docs/language/refinement-types)** —
  dokumentacja składni.
- **[verification/refinement-reflection](/pl/docs/verification/refinement-reflection)** —
  które funkcje podlegają refleksji i czym się stają.
- **[language/dependent-types](/pl/docs/language/dependent-types)** —
  gdy uściślenie wymaga wartości w typie.
- **[verification/smt-routing](/pl/docs/verification/smt-routing)** —
  jak obsługiwane są trudne uściślenia.
- **[tutorials/refinement-types](/pl/docs/tutorials/refinement-types)** —
  szczegółowy przykład krok po kroku.
- **[tutorials/verified-data-structure](/pl/docs/tutorials/verified-data-structure)** —
  uściślenia przetrwające mutacje.
