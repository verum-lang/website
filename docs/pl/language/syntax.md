---
sidebar_position: 2
title: Składnia
description: Kompletna powierzchnia leksykalna i składniowa języka Verum.
locale: "pl"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/pl/docs/language/syntax"
---

# Składnia {#syntax}

Składnia konkretna języka Verum jest zdefiniowana w
[specyfikacji gramatyki](/pl/docs/reference/grammar-ebnf). Ta strona stanowi
przystępny dla czytelnika przewodnik — jedną warstwę poniżej gramatyki EBNF
i jedną warstwę powyżej stron referencyjnych dla poszczególnych funkcji.

Jeśli znasz języki Rust, TypeScript, Go lub C++, zacznij od
**[Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model)**,
aby zobaczyć zestawienie kluczowych konwencji składniowych:

- **Jedna forma typu**: `type Name is ...;` definiuje rekordy, typy sumaryczne, nowe typy (newtypes), aliasy, typy uściślające oraz protokoły.
- **Kropki wszędzie**: `.` oddziela moduły, typy, warianty i powiązane elementy — Verum nigdy nie używa `::`.
- **`@` dla czasu kompilacji, nigdy `!`**: atrybuty (`@derive(...)`), metafunkcje (`@cfg(...)`) i makra (`@sql_query(...)`) używają `@`; funkcje wbudowane (`print(...)`, `assert(...)`, `panic(...)`) to zwykłe wywołania.
- **Bloki zorientowane na wyrażenia**: `if`, `match`, `loop` oraz `{ ... }` wytwarzają wartości; końcowy znak `;` odrzuca wartość bloku do `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Tabela szybkiego przeglądu składni {#syntax-quick-reference}

| Konstrukcja | Składnia Verum | Uwaga |
|---|---|---|
| Rekord (struct) | `type Point is { x: Float, y: Float };` | Średnik kończy deklaracje `type` |
| Typ sumaryczny (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Kwalifikowane kropką `.` (`Result.Ok(v)`) |
| Protokół (trait) | `type Show is protocol { fn show(&self) -> Text; };` | Implementowane przez `implement Show for T { ... }` |
| Nowy typ (newtype) i uściślenie | `type Port is Int { 1 <= self && self <= 65535 };` | Sprawdzane statycznie lub przez SMT |
| Import | `mount core.collections.{List, Map};` | Wszędzie kropki — nigdy `::` |
| Ciąg formatujący | `f"x={x}, y={y:.2}"` | Brak makra `format!` |
| Funkcje wbudowane i makra | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` dla czasu kompilacji; nigdy `!` |
| Test wzorca | `val is Maybe.Some(x)` | Zastępuje `matches!` |

## Struktura leksykalna {#lexical-structure}

### Słowa kluczowe {#keywords}

Verum utrzymuje mały rdzeń zastrzeżonego słownictwa: w całej gramatyce
bezwarunkowo zastrzeżone są tylko **3 główne słowa kluczowe**:

```
let   fn   is
```

Ponadto **51 kolejnych słów kluczowych** jest odrzucanych w pozycji wiązania
(`let <name> = ...`, parametry funkcji i wiązania wzorców) —
obejmujących słowa sterowania przepływem (`if`, `else`, `match`, `for`, `while`,
`loop`, `return`, `break`, `continue`), słowa deklaracji i modyfikatorów
(`type`, `mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`,
`public`, `pub`, `private`, `where`, `move`, `with`, `checked`, `view`)
oraz literały logiczne (`true`, `false`).

Pozostałe słowa kluczowe są **kontekstowe** — działają jako słowa kluczowe
tylko tam, gdzie gramatyka ich oczekuje, a w pozostałych miejscach jako
zwykłe identyfikatory. Na przykład `protocol` wprowadza protokół w zapisie
`type Show is protocol { ... };` i jest zwykłą nazwą zmiennej w
`let protocol = "https";`.

Kategorie słów kluczowych (zobacz **[Słowa kluczowe](/pl/docs/reference/keywords)**,
aby poznać pełny normatywny podział 3 głównych słów zastrzeżonych, 51 słów
odrzucanych w pozycji wiązania oraz wszystkich słów kontekstowych):

| Kategoria             | Przykładowi przedstawiciele                                          |
|-----------------------|----------------------------------------------------------------------|
| **Rdzeń zastrzeżony** | `let`, `fn`, `is`                                                    |
| **Podstawowe**        | `type`, `where`, `using`                                             |
| **Sterowanie**        | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Async i błędy**     | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modyfikatory**      | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Widoczność**        | `public`, `pub`, `internal`, `protected`, `private`                  |
| **Moduły i kontekst** | `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Kontrakty**         | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`    |
| **Dowody**            | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Typy**              | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Wartości**          | `true`, `false`                                                      |

Verum nie ma słowa kluczowego ani literału `null`; brak wartości reprezentuje
`Maybe.None`. Pełne wyliczenie jest normatywne i znajduje się w
**[Słowach kluczowych](/pl/docs/reference/keywords)**.

### Identyfikatory {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Identyfikatory to ciągi liter Unicode, cyfr i znaków podkreślenia,
zaczynające się od litery lub znaku podkreślenia. Nazwy typów i konstruktory
konwencjonalnie używają stylu `UpperCamelCase`; funkcje i zmienne używają
`snake_case`; stałe używają `SCREAMING_SNAKE_CASE`. Konwencje te nie są
wymuszane przez kompilator.

### Literały liczbowe {#numeric-literals}

Literały całkowitoliczbowe i zmiennoprzecinkowe mogą zawierać znaki podkreślenia
jako separatory cyfr oraz opcjonalne sufiksy typu.

```verum
42             // Int (domyślnie 64-bitowy ze znakiem)
42i32          // Int32
42u64          // UInt64
1_000_000      // separator podkreślenia
0xFF           // szesnastkowy
0o77           // ósemkowy
0b1010         // binarny
0xDEAD_BEEF    // szesnastkowy z separatorem
0xFF_u8        // szesnastkowy z sufiksem (podkreślenie oddziela cyfry hex od sufiksu)

3.14           // Float (domyślnie Float64)
3.14f32        // Float32
2.7e-3         // notacja naukowa
1.5e10f64      // jawny Float64
```

Literały dziesiętne, binarne i ósemkowe akceptują sufiksy bezpośrednie
(`42u64`, `0b1010u8`) lub oddzielone podkreśleniem (`42_u64`).
Literały szesnastkowe wymagają podkreślenia przed sufiksem (`0xFF_u8`),
aby cyfry szesnastkowe `a–f` były jednoznaczne.

Sufiksy całkowitoliczbowe:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Sufiksy zmiennoprzecinkowe:

```
f32  f64
```

### Literały napisowe {#string-literals}

Cztery formy:

```verum
"hello"                           // zwykły napis, sekwencje ucieczki są przetwarzane
"""raw
multiline
no \n escapes"""                  // surowy napis wielowierszowy

b"bytes only, ASCII"              // napis bajtowy — tworzy &[Byte]
f"interpolated {expr}"            // literał formatujący — tworzy Text
```

Literały bajtowe wytwarzają niemutowalne wartości `&[Byte]`. Ich długość
obejmuje osadzone bajty zerowe. Sekwencja `\xNN` koduje jeden bajt. Uczynienie
wiązania mutowalnym pozwala zastąpić referencję przy zachowaniu obszaru
tylko do odczytu dla samego literału.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)` jest **odlukrowaniem w czasie kompilacji (compile-time desugar)**,
które przepisuje wywołanie na interpolowany literał napisowy i dzieli ten sam
potok obniżania co `f"…"`. Obie formy wytwarzają wartość typu `Text`.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (specyfikator jest usuwany)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Obsługiwane formy znaczników w `format`:

| Forma        | Znaczenie                                       |
|--------------|-------------------------------------------------|
| `{}`         | anonimowa wstawka pozycyjna                     |
| `{:spec}`    | anonimowa ze specyfikatorem (specyfikator pomijany) |
| `{{` / `}}`  | eskejpowany dosłowny znak `{` / `}`             |

Znaczniki pozycyjne (`{0}`) i nazwane (`{x}`) **nie są** obsługiwane
przez odlukrowanie `format(...)`. Dla wstawek nazwanych używaj bezpośrednio `f"{x}"`.

Reguła arności: liczba znaczników `{…}` musi być równa liczbie przekazanych
argumentów po `fmt`. Niezgodność pozostawia wywołanie niezmienione, a kontrola
typów zgłasza `undefined function: format`.

### Specyfikatory formatu w `f"…"` {#format-specifiers-in-f}

W przeciwieństwie do powyższego odlukrowania `format(...)` — które odrzuca
specyfikatory — **literał f-string je renderuje**. Do interpolowanej wartości
stosowane są następujące formy:

| Specyfikator | Efekt | Przykład → wynik |
|--------------|-------|------------------|
| `{:?}` | Reprezentacja debugowa | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Szesnastkowo, małe / wielkie litery | `f"{255:x}"` → `ff` |
| `{:b}` | Binarnie | `f"{5:b}"` → `101` |
| `{:o}` | Ósemkowo | `f"{8:o}"` → `10` |
| `{:N}` | Minimalna szerokość `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Szerokość dopełniona zerami | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Wyrównanie do lewej / prawej | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | Wyśrodkowanie | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | Precyzja zmiennoprzecinkowa (`N` cyfr po przecinku) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | Jawny znak | `f"{42:+}"` → `+42` |

Liczby domyślnie wyrównują się do prawej; `<`, `>`, oraz `^` nadpisują wyrównanie.
Precyzja i szerokość łączą się ze sobą (`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` jest akceptowane i ignorowane"}
`f"{31415.9:e}"` wypisuje `31415.9`, a nie `3.14159e4` — specyfikator jest
parsowany i odrzucany zamiast zostać zgłoszony jako błąd, więc program proszący
o notację naukową otrzymuje zwykły wynik dziesiętny bez żadnej diagnostyki.
Protokoły `LowerExp` i `UpperExp` istnieją w `core/text/format.vr`, ale
obniżanie specyfikatorów formatu jeszcze do nich nie przekazuje wywołań.
:::

Surowe napisy wielowierszowe (`"""..."""`) nie przetwarzają sekwencji ucieczki i
nie interpolują. Osadzone znaki `"` oraz `""` nie wymagają eskejpowania; ciąg
trzech lub więcej kolejnych znaków `"` zamyka literał, przy czym wszelkie
nadmiarowe cudzysłowy ponad zamykające `"""` są zachowywane jako dosłowne
cudzysłowy końcowe:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 zamykające cudzysłowy -> 1 dosłowny " + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 zamykających cudzysłowów -> 2 dosłowne "" + """)
```

Dla napisów wielowierszowych z interpolacją użyj `f"""..."""` (ze wstawkami
`{expr}` i surowymi segmentami dosłownymi) lub wielowierszowych literałów
znakowanych takich jak `sql#"""..."""` (które obsługują interpolację `${expr}`).

### Literały znakowane {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Literały znakowane niosą znacznik domenowy, który przypisuje typ nominalny
(`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`,
`ShellCommand`, …) zamiast zwykłego `Text`. W domyślnym potoku CLI literały
`json#` oraz `sh#` przechodzą sprawdzenia strukturalne w czasie parsowania, a
`sh#` obniża się bezpośrednio do `ShellCommand`; pełne parsowanie zawartości
w czasie kompilacji przez `LiteralRegistry` działa w fazie
`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`). Zobacz
**[Literały znakowane](/pl/docs/language/tagged-literals)**, aby poznać pełny
rejestr oraz obecne granice walidacji.

### Literały znakowe {#character-literals}

```verum
'a'          // prosty skalar Unicode
'\n'         // sekwencja ucieczki
'\\'         // ukośnik wsteczny
'\''         // apostrof
'\x7F'       // bajt szesnastkowy
'\u{1F600}'  // skalar Unicode według szesnastkowego punktu kodowego
```

Literały pojedynczego znaku bajtowego używają prefiksu `b` (`b'a'`, `b'\n'`,
`b'\x41'`) i mają typ `Byte`.

### Sekwencje ucieczki {#escape-sequences}

| Sekwencja     | Znaczenie                   |
|---------------|-----------------------------|
| `\n`          | znak nowej linii            |
| `\r`          | powrót karetki              |
| `\t`          | tabulator                   |
| `\0`          | bajt zerowy                 |
| `\a`          | dzwonek                     |
| `\b`          | backspace                   |
| `\f`          | wysuw strony                |
| `\v`          | tabulator pionowy           |
| `\\`          | ukośnik wsteczny            |
| `\'`          | apostrof                    |
| `\"`          | cudzysłów                   |
| `\xNN`        | bajt szesnastkowy           |
| `\u{NN..NN}`  | punkt kodowy Unicode        |

Sekwencje ucieczki są przetwarzane w `"..."` i `f"..."`, ale **nie** w `"""..."""`,
`f"""..."""` ani w surowych literałach znakowanych (`tag#"""..."""`).

### Literały logiczne {#boolean-literals}

```verum
true   false
```

### Literały kontekstowo-adaptacyjne {#context-adaptive-literals}

Literały kolorów szesnastkowych mają dedykowaną samodzielną składnię literału:

```verum
#FF0000             // kolor szesnastkowy (RGB — 6 cyfr hex)
#FF0000FF           // kolor szesnastkowy (RGBA — 8 cyfr hex)
```

Literały kolorów szesnastkowych przyjmują 6 (RGB) lub 8 (RGBA) cyfr
szesnastkowych bez sufiksu typu. Pozostałe formy z sygilem należą do
określonych kontekstów składniowych, a nie są samodzielnymi literałami:
`@name(...)` wywołuje metafunkcję czasu kompilacji (nieznane nazwy
zgłaszają `E0410`), a `$ident` / `${expr}` są wstawieniami etapowania
(staging splices) prawidłowymi wyłącznie wewnątrz bloków `quote { ... }` /
ciał `meta` (`M401` poza nimi).

### Komentarze {#comments}

```verum
// komentarz wierszowy
/* komentarz blokowy /* zagnieżdżone komentarze blokowe są obsługiwane */ */
/// komentarz dokumentacyjny — przypisany do następującego elementu
//! wewnętrzny komentarz dokumentacyjny — przypisany do otaczającego elementu
```

Komentarze blokowe (`/* ... */`) **zagnieżdżają się poprawnie** na dowolną
głębokość, dzięki czemu można zakomentować fragmenty zawierające już komentarze
blokowe.

### Operatory {#operators}

Pełna tabela pierwszeństwa i przeciążania protokołów znajduje się w
**[Operatorach](/pl/docs/reference/operators)**. Główne rodziny operatorów:

| Rodzina             | Operatory                                        |
|---------------------|--------------------------------------------------|
| Arytmetyczne        | `+` `-` `*` `/` `%` `**`                         |
| Porównania          | `==` `!=` `<` `>` `<=` `>=`                      |
| Logiczne            | `&&` `\|\|` `!`                                  |
| Bitowe              | `&` `\|` `^` `<<` `>>` `~`                       |
| Przypisania         | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Zakresu             | `..` `..=`                                       |
| Potokowe            | `\|>`                                            |
| Strzałkowe          | `->` `=>`                                        |
| Specyfikacji        | `implies` `<->`                                  |
| Opcjonalności       | `?.` `??` `?`                                    |
| Ścieżki / składowe  | `.`                                              |

Verum używa `.` jednolicie dla ścieżek modułów, elementów powiązanych,
konstruktorów wariantów, dostępu do pól oraz wywołań metod — nigdy `::`.

Specjalne operatory o zachowaniu zbliżonym do słów kluczowych:

- `is` — test wzorca i typu (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — konwersja / rzutowanie typu (`x as Int`, `x as &T`).
- `in` — test przynależności (`k in keys`) oraz iteracja w pętlach i kwantyfikatorach.
- `.await` — oczekiwanie na przyszłą wartość (`fut.await`).

## Elementy najwyższego poziomu {#top-level-items}

Plik (moduł) jest sekwencją elementów. **Elementem** (item) może być dowolny z poniższych konstrukcji:

```verum
mount core.io;                                           // import (moduł biblioteki standardowej)
public type Color is Red | Green | Blue;                 // definicja typu
public const MAX: Int = 1024;                            // stała
public static mut LOG_LEVEL: Int = 0;                    // mutowalna zmienna statyczna
module net { /* zagnieżdżony moduł */ }                  // podmoduł
fn main() { /* … */ }                                    // funkcja
implement Display for Color { /* … */ }                  // implementacja protokołu
context Database { /* … */ }                             // definicja kontekstu
layer AppLayer { provide Database = Pool.new(); }        // warstwa kontekstu
type Serializable is protocol { /* … */ };               // protokół (jako rodzaj typu)
extern "C" { fn c_fn(x: Int) -> Int; }                   // blok extern FFI
ffi OpenSSL extends Crypto { /* … */ }                   // granica FFI
pattern Even(n: Int) -> Bool = n % 2 == 0;               // wzorzec aktywny
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // metafunkcja
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // twierdzenie
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // aksjomat frameworka
@verify(formal) fn critical() { /* … */ }                // element z atrybutem
```

### Widoczność {#visibility}

`public` jest kanonicznym modyfikatorem widoczności (`pub` jest również
akceptowane jako równoważny skrót). Weryfikator dostępu modułowego rozróżnia
następujące formy, gdy deklaracja do niego dociera:

- `public` — widoczne dla każdego modułu.
- `public(cog)` — widoczne w obrębie tego samego pakietu (cog).
- `public(super)` — widoczne wyłącznie dla bezpośredniego modułu nadrzędnego.
- `public(in path)` — widoczne w obrębie wskazanego modułu i jego poddrzewa.
- *(brak)* lub `private` — prywatne dla modułu definiującego.
- `internal` oraz `protected` — ograniczone do modułu definiującego przez
  obecny weryfikator. `internal` nie jest aliasem dla `public(cog)`;
  `protected` nie nadaje dostępu typom implementującym ani podmodułom.

Importy źródłowe mogą odrzucać ograniczone deklaracje przed zastosowaniem
tych reguł, a niektóre ścieżki ładowania projektów nie zachowują swoich
ograniczeń. Zobacz **[Moduły → Widoczność](/pl/docs/language/modules#visibility)**,
aby poznać ograniczenia importów i dostępu kwalifikowanego.

### Atrybuty na elementach {#attributes-on-items}

Elementy mogą być poprzedzone jednym lub wieloma atrybutami `@`:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Zobacz **[Atrybuty](/pl/docs/language/attributes)** oraz
**[Rejestr atrybutów](/pl/docs/reference/attribute-registry)**.

## Zorientowanie na wyrażenia {#expression-oriented}

Prawie wszystko jest wyrażeniem. Konstrukcje `if`, `match`, `{}`, `loop` oraz
instrukcje sterowania przepływem wytwarzają wartości.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

Blok `{ s1; s2; expr }` zwraca `expr`. Końcowy średnik `;` przekształca
`expr` w instrukcję, której wartością jest `()`.

```verum
fn two() -> Int { 1 + 1 }       // zwraca 2
fn unit() -> ()  { 1 + 1; }     // zwraca ()
```

### Wyrażenia rozbieżne {#divergent-expressions}

Wyrażenia, które nigdy nie wracają, mają typ `!` (never). Kompilator
traktuje każde wyrażenie następujące po nich jako nieosiągalne.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue` oraz `throw` są wyrażeniami rozbieżnymi.

## Instrukcje {#statements}

```verum
let x = 42;                        // wiązanie
let (a, b) = pair;                 // wiązanie destrukturyzujące
let mut counter = 0;               // wiązanie mutowalne
let Some(user) = find(id) else {   // `let else` — rozbieżność przy niespełnieniu wzorca
    return not_found();
};
counter += 1;                      // przypisanie
(a, b) = (b, a);                   // przypisanie destrukturyzujące
defer cleanup();                   // wykonuje się zawsze przy wyjściu z zakresu
errdefer log_error();              // wykonuje się tylko przy wyjściu z błędem
provide Clock = SystemClock.new(); // dostarczenie kontekstu
foo();                             // instrukcja wyrażeniowa
```

Instrukcje kończą się znakiem `;`, z wyjątkiem wyrażeń blokowych w pozycji
instrukcji (`if`, `match`, `loop`, `{}`), które kończą się automatycznie.

### Pozycje wzorców {#pattern-positions}

Wzorce występują w:

- gałęziach `match`
- wiązaniach `let`
- parametrach funkcji
- strażnikach `if let` / `while let`
- wiązaniach pętli `for`
- `let else` (wzorzec podważalny)
- celach przypisania destrukturyzującego

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

Zobacz **[Wzorce](/pl/docs/language/patterns)**, aby poznać pełną gramatykę.

## Zakończenia wierszy i średniki {#line-endings-and-semicolons}

Średniki oddzielają instrukcje. Ostatnie wyrażenie w bloku stanowi jego
wartość i **nie** jest zakończone znakiem `;`. Dodanie `;` zmienia je w
instrukcję ewaluującą się do `()`.

```verum
fn two() -> Int { 1 + 1 }          // zwraca 2
fn unit() -> ()  { 1 + 1; }        // zwraca ()
```

Zakończenia wierszy nie mają znaczenia — program w Verum jest niewrażliwy
na to, czy instrukcje zajmują jeden wiersz, czy wiele.

## Ścieżki {#paths}

**Ścieżka** to oddzielony kropkami ciąg identyfikatorów wskazujący element:

| Ścieżka | Rola |
|---------|------|
| `core.io.print` | Funkcja z biblioteki standardowej |
| `core.collections.Map` | Typ z biblioteki standardowej |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Aksjomat frameworka |
| `self.field` | Bieżąca instancja lub bieżący moduł |
| `super.function` | Element modułu nadrzędnego |
| `cog.types.User` | Element z katalogu głównego bieżącego pakietu (cog) |

Korzenie ścieżek:

- `core` — korzeń biblioteki standardowej dostarczany z każdą instalacją Verum
  (`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`,
  `core.security`, …).
- `cog` — korzeń bieżącego pakietu (cog).
- `self` — bieżący moduł.
- `super` — moduł nadrzędny.

## Typy generyczne i argumenty typów {#generics-and-type-arguments}

Parametry typu zapisuje się w nawiasach ostrokątnych po nazwie elementu:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

Wywołanie z jawnymi typami używa tych samych nawiasów ostrokątnych — zarówno
w pozycji typu, jak i jako argumenty typu w miejscu wywołania:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum **nie ma znanego z Rusta zapisu turbofish**: `::<T>` nie jest poprawną
składnią Verum według [specyfikacji gramatyki](/pl/docs/reference/grammar-ebnf).
Parser rozróżnia `foo<T>(args)` od `foo < T` wyłącznie na podstawie podglądu
kolejnych tokenów (lookahead).

## Klauzule kontekstu `using` {#using-context-clauses}

Klauzula `using [...]` deklaruje zależności czasu wykonania (konteksty) i
kanonicznie pojawia się po typie zwracanym funkcji lub typu funkcyjnego:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

Dla pojedynczego kontekstu można pominąć nawiasy kwadratowe:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

Pełna składnia obsługuje **negatywne**, **warunkowe**, **transformowane**
oraz **aliasowane** specyfikacje kontekstów:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // negatywny — nie może używać
fn maybe_track() using [Analytics if cfg.prod]       // warunkowy
fn tx() using [Database.transactional()]             // transformowany
fn dual() using [Database as primary,                // aliasowany
                 Database as replica]
```

:::note{title="Gramatyka transformacji kontekstu a dostarczone transformatory"}
Forma transformowanego kontekstu jest parsowana przez produkcję
`transformed_context = context_path, context_transform, { ... }` z
`context_transform = '.', identifier, ['(', [transform_args], ')']` w
gramatyce. Pozycja transformacji przyjmuje dowolny identyfikator; nazwy
takie jak `transactional()` oraz `scoped()` ilustrują kształt gramatyczny i
nie są wbudowanymi transformatorami dostarczanymi w `core/`.
:::

Zobacz **[System kontekstów](/pl/docs/language/context-system)** po szczegółowe informacje.

## Klauzule `where` i kontrakty {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Ograniczenia sygnatury oraz klauzule kontraktów występują w czterech odrębnych formach:

- **`where T: Bound`** / **`where type U.Item: Bound`** — ograniczenia typów
  generycznych oraz typów powiązanych.
- **`where meta ...`** — niezmienniki czasu kompilacji dla generycznych parametrów
  meta.
- **Same `requires` / `ensures` / `decreases`** — klauzule kontraktów w
  sygnaturach funkcji i twierdzeń. Zarówno wyrażenia łączone przecinkiem
  (`requires a > 0, b > 0` / `ensures result >= a, result >= b`), jak i
  powtarzane klauzule w osobnych wierszach są parsowane i łączone koniunkcją
  predykatów. `decreases m, n` deklaruje leksykograficzną miarę terminacji.
- **`where ensures ...`** — zwięzły skrót warunku końcowego
  (`where ensures result >= 0` lub łączone przecinkiem
  `where ensures p1, ensures p2`), wygodny w jednowierszowych sygnaturach.
  Warunki początkowe zawsze używają samego `requires` (`where requires` nie
  jest akceptowane przez parser).

Dowolna klauzula kontraktu może być poprzedzona przez `@ghost` dla
specyfikacji wyłącznie dowodowych wymazywanych w czasie wykonania; akceptowane są
również literały kontraktów `contract#"..."` / `contract#"""..."""`. Zobacz
**[Weryfikacja → Kontrakty](/pl/docs/verification/contracts)**, aby poznać
pełną semantykę kontraktów.

## Adnotacje i uściślenia {#annotations-and-refinements}

Typy i funkcje mogą zawierać uściślenia (predykaty, które muszą być spełnione):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Zobacz **[Typy uściślające](/pl/docs/language/refinement-types)**.

## Przypisania {#assignments}

Przypisanie destrukturyzujące wykorzystuje ponownie gramatykę wzorców. Zobacz
**[Destrukturyzacja](/pl/docs/language/destructuring)**, aby poznać pełną
macierz form.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## Co pomija ta strona {#what-this-page-omits}

Wiele funkcji języka ma własne dedykowane strony. Niniejsza strona obejmuje
powierzchnię **strukturalną** — kształt gramatyki oraz reguły dla terminali.
Semantyka i szczegóły:

- Typy: **[Typy](/pl/docs/language/types)**
- Funkcje: **[Funkcje](/pl/docs/language/functions)**
- Wzorce: **[Wzorce](/pl/docs/language/patterns)**
- Pamięć: **[Model pamięci](/pl/docs/language/memory-model)** oraz **[Referencje](/pl/docs/language/references)**
- Asynchroniczność: **[Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)**
- Konteksty: **[System kontekstów](/pl/docs/language/context-system)**
- Dowody: **[DSL dowodów](/pl/docs/language/proof-dsl)**

## Zobacz też {#see-also}

- **[Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model)** — szybka mapa składni z Rust, TypeScript, Go i C++.
- **[Gramatyka (EBNF)](/pl/docs/reference/grammar-ebnf)** — gramatyka normatywna.
- **[Słowa kluczowe](/pl/docs/reference/keywords)** — pełna lista słów kluczowych.
- **[Operatory](/pl/docs/reference/operators)** — tabela pierwszeństwa operatorów.
- **[Literały znakowane](/pl/docs/language/tagged-literals)** — rejestr znaczników.
