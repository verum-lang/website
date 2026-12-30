---
sidebar_position: 3
title: text
description: "Text, Char, łańcuchy formatujące, wyrażenia regularne, literały ze znacznikami, case-fold, TextBuilder, numeryczne reprezentacje tekstowe."
status: partial
status_detail: "Interfejsy API dla tekstu i znaków mają częściowe pokrycie w interpreterze oraz kompilacji natywnej. Objęte kontrolą moduły obejmują podstawowy tekst, znaki, ujednolicanie wielkości liter (case-folding), konstruktor, formatowanie, wyrażenia regularne, literały ze znacznikami, bajty, kopiowanie przy zapisie (copy-on-write) oraz pamięć. Formatowanie liczb oraz przypadki regresyjne współdzielone w ramach procesu zachowują ograniczenia."
status_defects:
  - area: "tekst (text)"
    summary: "Pozostają dwa przypięcia i oba ujawniają się wyłącznie wtedy, gdy kilka testów współdzieli proces: sortowanie z porównaniem zwracającym Less oraz zwijanie (fold) budujące sformatowany łańcuch. Żadne z nich nie reprodukuje się w osobnym programie."
  - area: "znaki (char)"
    summary: "Utrzymywane są dwie sondy: dla porównania ASCII bez rozróżniania wielkości liter oraz dla jednej klasyfikacji kategorii ogólnej (GeneralCategory)."
  - area: "numeryczne (numeric)"
    summary: "decimal jest najsłabszym modułem w drzewie — negacja na odbiorniku całkowitoliczbowym nie jest rozsyłana, z czego wynikają kolejne błędy w dalszej części. bigint jest kompletny."
locale: "pl"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/pl/docs/stdlib/text"
---

# `core.text` — tekst UTF-8, Char, formatowanie, regex {#core-text-utf-8-text-char-formatting-regex}

> **Legenda statusów.** Zobacz [system odznak statusu biblioteki standardowej](/pl/docs/stdlib/overview#stdlib-status-badge-system).
>
> Odbiornik `Text` jest najczęściej używanym typem w bibliotece standardowej po `Int`,
> dlatego każda usterka w `Text` rozprzestrzenia się szeroko. Zestaw zgodności w
> `core-tests/text/` przypina każde zachowanie publicznego API za pomocą `@test`, każde
> prawo algebraiczne za pomocą `@property`/wyczerpujących przebiegów, każdą integrację
> między modułami biblioteki standardowej za pomocą `@test`, a każdą aktywną usterkę za pomocą
> testu regresyjnego oznaczonego `@ignore`. Po zamknięciu usterki usunięcie `@ignore` powinno
> natychmiast zmienić wynik testu na zielony.

`Text` to łańcuch znaków UTF-8 w języku Verum: mutowalny w miejscu przez `&mut`,
z wewnętrznym przechowywaniem krótkich łańcuchów (small-string storage) dla
krótkich wartości. Jego pola źródłowe to `{ptr: &unsafe Byte, len: Int, cap: Int}`.
Środowisko uruchomieniowe śledzi również własność pamięci; sama pojemność nie
identyfikuje alokatora ani nie pozwala na zwolnienie bufora. Pola te nie
definiują przenośnego zewnętrznego ABI.

- **Umiejscowienie w pierścieniach (`core/rings.toml`):** `text.text`, `text.char` oraz `text.binary64` (parsowanie liczb dziesiętnych do formatu IEEE 754 binary64) znajdują się w **Ring 0 (`primitive`)**, a `Text` jest automatycznie reeksportowany przez `core.prelude`. Moduł zbiorczy `core.text` wraz z `format`, `regex`, `builder`, `case_fold`, `tagged_literals` oraz `numeric` znajdują się w **Ring 2 (`data`)**.
- **Ścieżka importu:** `Text` jest dostępny bez jawnego `mount`; dodatkowe funkcje pomocnicze można montować z `core.text.{...}`, `core.text.prelude.*` lub konkretnych podmodułów (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Wybór API tekstowego {#choosing-a-text-api}

| Potrzeba | API / Podmoduł | Dlaczego |
|---|---|---|
| Ogólne łańcuchy UTF-8 | `Text` (`core.prelude`) | Mutacja w miejscu przez `&mut`, wewnętrzne przechowywanie krótkich łańcuchów, pełne wycinanie UTF-8 i iteratory |
| Przyrostowe składanie w pętlach | `TextBuilder` (`core.text.builder`) | Wstępnie zaalokowany bufor unikający kwadratowych realokacji podczas dopisywania |
| Dopasowywanie i wyodrębnianie wzorców | `Regex` (`core.text.regex`) | Silnik wyrażeń regularnych w czystym Verum, niezależny od poziomu wykonania |
| Interpolacja i własne formatowanie | `f"..."` / `core.text.format` | Literały formatujące czasu kompilacji oraz `Formatter`, konwersja systemów liczbowych i funkcje pomocnicze `Display`/`Debug` |
| Porównywanie ASCII bez rozróżniania wielkości liter | `core.text.case_fold` | Ujednolicanie wielkości liter i porównywanie ASCII `NOCASE` zgodne z SQLite |
| Numeryczne łańcuchy o dowolnej precyzji | `core.text.numeric.{bigint, decimal, rational}` | Dokładne liczby całkowite (`BigInt`), dziesiętne (`Decimal`, `BigDecimal`) oraz wymierne |

## Szybki start {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Konwersje w skrócie {#text-conversions}

| Z → Do | Idiomatyczne wyrażenie | Uwagi |
|---|---|---|
| `Text` → `&Text` | `&s` (lub `&"literal"`) | Pożyczenie bez kopiowania; wymagane przez parametry `&Text` |
| `Text` → `&[Byte]` | `s.as_bytes()` | Wycinek bajtów UTF-8 bez alokacji |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Waliduje UTF-8 |
| Powtarzane konkatenacje → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Unika kwadratowych realokacji w pętlach |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Sprawdzane parsowanie zwracające `Result` |
| Liczby całkowite / dziesiętne dowolnej precyzji | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) i `Decimal` |

| Plik | Zawartość | Status |
|---|---|---|
| [`text.vr`](#text) | API UTF-8 typu `Text`, iteratory (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | Klasyfikacja `Char`, kodowanie UTF-16, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — siedem operacji na silniku w czystym Verum (`regex_engine.vr`), niezależnych od poziomu wykonania | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | walidatory czasu wykonania `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite `NOCASE` tylko dla ASCII) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — przyrostowe budowanie łańcuchów | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational`: stable; `Decimal`, `BigDecimal`: partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Słownictwo statusów — wspólne z inwentarzem zgodności (`core-tests/INVENTORY.md`); każdy powyższy wiersz modułu oraz sekcja [Zgodność i znane ograniczenia](#conformance-defects) prowadzi bezpośrednio do jego katalogu zestawu zgodności:

| Status | Znaczenie |
|---|---|
| **complete** | Wszystko, czego wymaga **stable**, plus próg pokrycia wyznaczony przez inwentarz zgodności dla najwyższej oceny: prawa algebraiczne przypięte testami właściwości, zweryfikowana integracja między modułami biblioteki standardowej oraz wdrożone lub przekierowane ustalenia z audytu modułu. Moduł **stable** awansuje do **complete** po spełnieniu tych warunków — nie są to synonimy. |
| **stable** | Każda metoda publiczna ma testy zgodności. Prawa algebraiczne są przypięte wyczerpującymi testami lub testami właściwości o dużej dziedzinie. Integracja między modułami biblioteki standardowej jest zweryfikowana. Interpreter i AOT zgadzają się w każdym teście. Bezpieczny do użycia w produkcji. |
| **partial** | Podzbiór publicznego API ma testy zgodności i jest stabilny. Reszta jest testowana w `regression_test.vr` za pomocą testów `@ignore` przypinających konkretne usterki blokujące pokrycie. Nieignorowana powierzchnia API jest bezpieczna; wszystko inne jest udokumentowane dla danego modułu w sekcji „Zgodność i znane ograniczenia”. |
| **regression-only** | Moduł jest zablokowany przez usterki nadrzędnej biblioteki standardowej lub warstwy języka. Testy publicznego API jeszcze nie przechodzą — istnieją wyłącznie regresje z `@ignore` utrwalające kształty błędów. Unikaj w produkcji do czasu awansu. |
| **undocumented** | Dokumentacja w tym odniesieniu jest autorytatywna, ale moduł nie został jeszcze przeprowadzony przez zestaw zgodności `core-tests/`. Bieżąca strona stanowi najlepszą przybliżoną migawkę kodu źródłowego; może odbiegać od zachowania w czasie wykonania. |
| **unverified** | Zestaw zgodności nie został uruchomiony dla tego modułu, więc żaden wpis w jego wierszu nie stanowi pomiaru. W odróżnieniu od **undocumented**, moduł JEST włączony do `core-tests/`, ale nie odnotowano żadnego wyniku od czasu wprowadzenia kontroli żywotności, która zaczęła tego wymagać. |

`Text` implementuje: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (oraz `FromStr` dla każdego typu prymitywnego poprzez `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Konstrukcja {#construction}

```verum
let s: Text = "hello";                 // statyczny literał (cap = 0)
let s2 = Text.new();                   // pusty
let s3 = Text.with_capacity(64);       // wstępna alokacja; len() == 0
let s4 = Text.try_with_capacity(1024); // odpowiednik mogący zawieść
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // alias dla from_utf8 (alias zgodności)
let s6 = Text.from_utf8_lossy(bytes);  // zastępuje uszkodzone UTF-8 znakiem U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD dla niesparowanych surogatów
let s9 = Text.from_char('A');          // jednoznakowy Text
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // literał formatujący
```

### Długość i pojemność {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` zlicza zainicjalizowane bajty UTF-8, wliczając osadzone bajty NUL.
`char_count()` zlicza wartości skalarne Unicode. `as_bytes()` pożycza zainicjalizowane
bajty. Zapasowa pojemność oraz końcowy terminator NUL znajdują się poza tym widokiem.

#### Śledzenie pojemności {#capacity-tracking}

`capacity()` to liczba bajtów, jaką może pomieścić bieżąca pamięć. Stała wartość tekstowa
raportuje swoją długość w bajtach. `Text.with_capacity(n)` tworzy pusty tekst
z miejscem na co najmniej `n` bajtów, gdy `n` jest dodatnie. Żądania niedodatnie
tworzą pusty tekst o pojemności zero.

Dopisywanie poza zarezerwowaną pojemność powiększa tę samą wartość tekstową. Na przykład
wepchnięcie bajtów dla `a` i `b` do `Text.with_capacity(1)` pozostawia wartość
równą `"ab"` o długości dwóch bajtów.

`Text.try_with_capacity(n)` zgłasza błędy alokacji poprzez `AllocError`.
Gdy dodanie terminatora spowodowałoby przepełnienie, przed alokacją zwraca
`AllocError.CapacityOverflow { requested: n }`.
`Text.with_capacity(n)` panikuje przy błędzie alokacji.

Posiadana kopia zachowuje zainicjalizowane bajty. Zapasowa pojemność należy do
konkretnego bufora. Użyj `reserve` na kopii, gdy potrzebuje ona miejsca na więcej bajtów.

Natywne kopiowanie zakłada żywy, prawidłowy rekord `Text` oraz bufor zapasowy;
nie waliduje dowolnych wskaźników `unsafe`. Posiadane zmienne lokalne i parametry
używają typowanego czyszczenia z własnością pamięci dostarczaną przez operację alokującą.
Przypisania do posiadanych zmiennych lokalnych i pól rekordów zwalniają ich poprzednią pamięć; pulowane bajty literałów
pozostają współdzielone. Pełne odzyskiwanie pamięci we wszystkich kontenerach i wyjątkowych wyjściach
wciąż jest niezweryfikowane. Zobacz
[kopiowanie posiadanych wartości](../language/references.md#copying-owned-values).

### Indeksowanie (bajtowe i znakowe) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // surowy bajt
s.char_at(byte_idx)  -> Maybe<Char>            // znak rozpoczynający się pod byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-ty skalar Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // przesunięcie bajtowe n-tego znaku
s.is_char_boundary(idx) -> Bool                // bezpieczny punkt podziału bajtowego
```

`Text` **nie** jest indeksowany znakowo — `s[i]` byłoby niejednoznaczne w UTF-8
i celowo nie zostało udostępnione.

### Iteracja {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (podział po '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — zobacz poniżej
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — zobacz poniżej
s.to_chars()     -> List<Char>     // skrót zbierający do listy, ZMATERIALIZOWANY
```

Lista zawiera po jednym elemencie na każdą wartość skalarną Unicode w kolejności źródłowej. Na przykład `"Aλ🙂".to_chars()` daje `['A', 'λ', '🙂']`. Pusty tekst daje pustą listę.

:::danger{title="matches oraz match_indices zwracają wartość PUSTĄ na Poziomie 0"}
Sprawdzone — jest to błędny wynik, a nie awaria:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // wykonuje się zero razy
```

Ręczne napędzanie iteratora pokazuje, że już pierwsze `next()` odpowiada
`Maybe.None`, podczas gdy oba kroki wykonywane przez jego ciało — `slice`, a potem
`find` — kończą się powodzeniem, gdy zapisze się je w miejscu wywołania w tym samym
programie. W efekcie kod wywołujący zliczający wystąpienia otrzymuje zero i idzie dalej.

Do czasu rozwiązania problemu używaj `find` w pętli, przesuwając się za każde trafienie.
:::

`lines`, `matches` oraz `match_indices` zwracają POSIADANY `Text`, a nie `&Text` —
`Lines.next` zwraca `Maybe<Text>`. Każdy wiersz to nowa alokacja, więc
dzielenie dużego pliku na wiersze kosztuje alokację całego pliku od nowa.
Odbiornik ma typ `&self` i pozostaje pożyczony przez czas życia iteratora;
to ELEMENTY są posiadane.

Cztery podstawowe typy iteratorów (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
implementują `Iterator`, `IntoIterator` oraz `FusedIterator`; `TextMatches`
i `TextMatchIndices` implementują `Iterator` oraz `IntoIterator`.

### Wycinki {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // zakres bajtowy
s.substring(start_byte, end_byte) -> Text      // zakres bajtowy (deleguje do slice)
s.split_at(mid: Int) -> (Text, Text)           // podział bajtowy
```

`slice(start_byte, end_byte)` waliduje zarówno zakres bajtowy (`0 <= start <= end <= s.len()`), jak i granice znaków UTF-8 na obu końcach, wywołując panikę, jeśli którykolwiek indeks wykracza poza zakres lub wypada wewnątrz wielobajtowego punktu kodowego:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Predykaty {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // każdy znak spełnia is_numeric
s.is_alphabetic() -> Bool              // każdy znak spełnia is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // każdy znak spełnia is_whitespace; "" → false
s.is_blank() -> Bool                   // pusty lub złożony wyłącznie z białych znaków
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Wyszukiwanie {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // pierwszy indeks bajtowy (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // ostatni indeks bajtowy
s.find_char(ch: Char) -> Maybe<Int>            // pierwszy bajt znaku
s.index_of(needle: &Text) -> Maybe<Int>        // alias dla find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // liczba nienachodzących wystąpień
s.count_matches(pattern: &Text) -> Int         // alias dla count
```

### Dzielenie {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // części OD PRAWEJ DO LEWEJ
s.rsplitn(n: Int, sep: &Text) -> List<Text> // od prawej do lewej; niepodzielona
                                            //   reszta jest OSTATNIM elementem
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // zachowuje separator
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // alias dla split_whitespace
s.lines() -> Lines
```

> **Kontrakt kolejności `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` oraz
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — standardowa w branży
> kolejność od prawej do lewej, przypięta przez testy kontrolne `regression_z_rsplit*`
> w `core-tests/text/text/regression_test.vr`.

### Przycinanie i usuwanie prefiksów/sufiksów {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // pojedynczy Char bez alokacji 1-znakowego Text
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(reszta) przy dopasowaniu, w przeciwnym razie None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // reszta przy dopasowaniu, w przeciwnym razie self
s.remove_suffix(suffix: &Text) -> Text
```

### Konwersja wielkości liter {#case-conversion}

```verum
s.to_uppercase() -> Text                       // pełny Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // alias
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // szybsze; tylko ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // pierwszy znak wielką literą
s.to_title_case() -> Text                      // każde słowo wielką literą
s.swapcase() -> Text                           // wielkie↔małe
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // w miejscu, &mut self
s.make_ascii_lowercase()
```

> **Konwersja wielkości liter w miejscu.** `make_ascii_*` jest zaimplementowane jako
> przebudowa i przypisanie (`*self = self.to_ascii_*()`), co jest poprawne
> dla każdej postaci `Text` (wartość SSO-inline, literał statyczny, rekord na stercie).
> Pokrycie rozróżnia każdą reprezentację poprzez
> `regression_z_make_ascii_*` (po jednym strażniku na klasę reprezentacji).

### Zastępowanie {#replacement}

`Text.replace` przeszukuje od lewej do prawej i przeskakuje poza każde dopasowanie.
Na przykład `"ababa".replace(&"aba", &"X")` zwraca `"Xba"`. Pusty
wzorzec zachowuje wejście. Jeśli alokator odrzuci rozmiar
tekstu zastępującego, wywołanie zgłasza panikę alokacji.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // wszystkie dopasowania
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Mutacja (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Dopisuje cyfry dziesiętne ze znakiem do bieżącego bufora. |
| `s.push_byte(b: Byte)` | zakłada poprawny kontekst UTF-8 |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Wyrównywanie i centrowanie {#padding-centering}

`pad_left`, `pad_right` oraz `pad_center` mierzą szerokość w wartościach skalarnych
Unicode. Każda pozycja dopełnienia mieści jeden pełny `Char`. Dopełnienie `é7` z
lewej strony do szerokości czterech znakiem `界` daje `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // wyrównaj do prawej, dopełnij z lewej
s.pad_right(width: Int, fill: Char) -> Text    // wyrównaj do lewej, dopełnij z prawej
s.pad_start(width: Int, fill: Char) -> Text    // alias dla pad_left
s.pad_end(width: Int, fill: Char) -> Text      // alias dla pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // dopełnienie zerami numerycznie
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size spacji
```

### Konkatenacja / Łączenie / Powtarzanie / Odwracanie {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // według skalarów Unicode
```

### Parsowanie i konwersja {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // panikuje dla nieprawidłowych danych
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // konsumuje wartość
s.encode_utf16() -> List<Int>
```

`parse_float()` akceptuje kompletny zapis dziesiętny ze znakiem, opcjonalną kropką oraz
wykładnikiem. Zaokrągla do najbliższej wartości binary64, wybierając parzystą
mantysę w punkcie dokładnie pośrodku. Na przykład `"0.75"` jest reprezentowane
dokładnie, a `"5e-324"` zaokrągla się do najmniejszej dodatniej liczby subnormalnej. Wartości
powyżej progu przepełnienia zaokrąglają się do nieskończoności ze znakiem.

`to_float()` odczytuje prefiks dziesiętny po wiodących białych znakach. Na przykład
`"  +.75tail".to_float()` zwraca `0.75`. To samo wejście daje
`ParseError` w `parse_float()`.

`FromStr` jest zaimplementowane dla `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` oraz samego `Text` (`Int64`/`ISize`, `USize` i `Float64`
dziedziczą `FromStr` poprzez swoje aliasy spójności protokołów `Int`,
`UInt64` i `Float`).

### Budowanie (przyrostowe) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // poprzez AddAssign

// Przy intensywnej konkatenacji: preferuj TextBuilder (zobacz poniżej)
```

### Pułapki {#pitfalls}

- **indeks bajtowy ≠ indeks znakowy** — `s.find(&"…") -> Maybe<Int>` zwraca
  przesunięcie bajtowe. Wycinanie po przesunięciu znakowym wymaga `byte_index_of_char`
  lub `char_indices()`.
- **Pamięć literałów jest współdzielona** — `truncate` tworzy posiadaną pamięć przed
  skróceniem wartości opartej na literale. Zachowuje granice znaków UTF-8
  i odrzuca ujemne długości. `clear` korzysta z tej samej operacji skracania.
- **Wstawianie / zdejmowanie na mutowalnym `Text`** — metody wstawiania i
  usuwania znaków obejmujące dereferencję `&mut Char` mają znane ograniczenia
  na niektórych ścieżkach rozsyłania; podczas przyrostowego budowania łańcuchów
  preferuj `TextBuilder` lub konstrukcję opartą na wycinkach.

### Typy błędów {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // implementuje Display, Debug, Eq
public type Utf16Error is { index: Int };              // implementuje Display, Debug, Eq
public type ParseError is { public message: Text };    // implementuje Display, Debug, Eq
```

---

## `Char` {#char}

`Char` to wartość skalarna Unicode (do `U+10FFFF`, z wyłączeniem
surogatów).

### Klasyfikacja ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Klasyfikacja Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Konwersja {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // pełny Unicode
c.make_ascii_uppercase()                                        // &mut self, w miejscu
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Kodowanie UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 lub 4
c.len_utf16() -> Int                 // 1 lub 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // zwraca liczbę zapisanych bajtów
c.encode_utf16(buf: &mut [Int])  -> Int     // zwraca liczbę zapisanych jednostek kodowych
```

### Kategorie Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` zwraca jedną z 30 kategorii zdefiniowanych w Unicode 17.0.
Na przykład `'ǅ'` jest literą tytułową (`GeneralCategory.Lt`), a `'Ⅻ'` jest
liczbą literową (`GeneralCategory.Nl`). Kategoria `Cs` opisuje surogatowe punkty
kodowe, które znajdują się poza zakresem prawidłowych wartości `Char`.
[Dane Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Litera
    | Mn | Mc | Me                                // Znak łączący
    | Nd | Nl | No                                // Liczba
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Interpunkcja
    | Sm | Sc | Sk | So                           // Symbol
    | Zs | Zl | Zp                                // Separator
    | Cc | Cf | Cs | Co | Cn;                     // Inne
```

Predykaty grup (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Implementuje `Debug`.

### `CharPattern` — protokół predykatu znakowego {#charpattern-character-predicate-protocol}

`CharPattern` jest implementowany przez `Char` (dopasowuje samego siebie), `fn(Char) -> Bool`
(dowolny predykat), `AnyChar` (tworzony przez `char_any_of(&[c1, c2, ...])`)
oraz `CharRange` (tworzony przez `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Sprawdzanie pojedynczych znaków za pomocą CharPattern:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches przyjmuje &Text; dla pojedynczego Char użyj trim_matches_char:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Łańcuchy formatujące — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // format Debug
let hex = f"{byte:02X}";                 // 2-znakowy wielkoliterowy zapis szesnastkowy
let pct = f"{ratio:.2%}";                // procent z 2 miejscami po przecinku
let pad = f"{name:>20}";                 // wyrównanie do prawej na szerokość 20
let lz  = f"{n:05}";                     // dopełnienie zerami do szerokości 5
```

### Gramatyka specyfikatora formatu {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Pole | Wartości |
|---|---|
| `fill` | dowolny znak (domyślnie: spacja) |
| `align` | `<` do lewej, `>` do prawej, `^` wyśrodkowanie |
| `sign` | `+` zawsze, `-` tylko ujemne (domyślnie), spacja dla wiodącej spacji |
| `#` | postać alternatywna (`0x` dla szesnastkowego, `0b` dla binarnego, ...) |
| `0` | dopełnienie zerami dla liczb |
| `width` | liczba całkowita; albo `*` odczytujące z kolejnego argumentu |
| `precision` | liczba całkowita; określa cyfry po przecinku / obcięcie łańcucha |
| `type` | `?` Debug, `x`/`X` szesnastkowy, `o` ósemkowy, `b` binarny, `e`/`E` naukowy, `%` procent |

### Przykłady {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // obcięcie do 5 znaków
```

---

## Formatowanie {#formatting-write}

:::note{title="Protokół Write jako ujście bajtowe"}
`core.text.format` nie definiuje osobnego protokołu `Write` — [`core.io.protocols.Write`](/pl/docs/stdlib/io) jest jedynym protokołem ujścia bajtowego w całej bibliotece standardowej. `core.text.format` dostarcza `WriteError` / `WriteErrorKind`, reeksportuje kanoniczne typy formatowania z `core.base.protocols` oraz definiuje wyspecjalizowane protokoły formatowania numerycznego i funkcje wypisywania.
:::

### `WriteError` i `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` i `WriteError.buffer_full()` są publicznymi konstruktorami.
Zarówno `WriteErrorKind`, jak i `WriteError` implementują `PartialEq`, `Eq`,
`Display` oraz `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // domyślnie Left
public type Sign is Minus | Plus | Space;                 // domyślnie Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Operacja | Wynik |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Wyrównanie do lewej, dopełnienie spacją, znak minus dla liczb ujemnych oraz dziesiętny zapis liczb całkowitych. |
| `spec.with_width(w)` | Ustawia minimalną szerokość pola. |
| `spec.with_precision(p)` | Ustawia precyzję. |
| `spec.with_align(a)` | Wybiera wyrównanie do lewej, prawej lub wyśrodkowanie. |
| `spec.with_fill(c)` | Wybiera znak dopełnienia. |
| `spec.zero_padded()` | Wybiera wyrównanie do prawej i dopełnienie zerami. |
| `spec.with_type(t)` | Wybiera podstawę zapisu całkowitoliczbowego za pomocą `'b'`, `'o'`, `'x'` lub `'X'`. |
| `spec.alternate_form()` | Dołącza prefiks podstawy, nawet dla zera. |

Każda metoda budująca zwraca zaktualizowaną specyfikację. Na przykład formater używający
`FormatSpec.new().with_type('x').alternate_form()` zapisze `0x0` dla zera oraz
`-0x8000000000000000` dla `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Odbiornik w każdej implementacji `Display` / `Debug` (`TextFormatter` to alias dla `Formatter`, zdefiniowany w `core.base.protocols` i reeksportowany przez `core.text.format`). `Formatter` udostępnia własne metody zapisu (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), akcesory specyfikacji (`width`, `precision`, `align`, `fill`, `alternate`) oraz strukturalne konstruktory debugowania (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Wyspecjalizowane protokoły formatowania {#specialized-formatting-protocols}

`core.text.format` definiuje sześć wyspecjalizowanych protokołów formatowania dla alternatywnych reprezentacji numerycznych:

| Protokół | Specyfikacja formatu | Metoda | Wbudowana implementacja |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Wygodne funkcje formatujące w `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // dziesiętny; bezpiecznie obsługuje Int.MIN
int_to_text_radix(n: Int, radix: Int) -> Text    // podstawa 2..=36, małe cyfry
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // domyślna precyzja 6
format_upper_exp(value: &Float) -> Text          // domyślna precyzja 6
```

### Funkcje pomocnicze debugowania {#debug-helpers}

Konstruktor (builder) pożycza swoje miejsce docelowe do czasu zakończenia formatowania. Użyj `field` dla
rekordu lub krotki, `entry` dla listy lub mapy oraz `finish()`, aby zapisać
reprezentację. Kolejność składowych odpowiada kolejności, w jakiej dodano wartości.

| Konstruktor | Składowe | Przykładowe wyjście |
|---|---|---|
| `DebugStruct` | Pola nazwane | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Pola pozycyjne | `Pair(12, 7)` |
| `DebugList` | Wartości | `[start, a, bc]` |
| `DebugMap` | Pary klucz/wartość | `{left: 1, right: 2}` |

Na przykład funkcja może przyjmować mutowalny konstruktor krotki i formatować obie
współrzędne za pomocą ich implementacji `Debug`.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Utwórz konstruktor przez `let mut fields = out.debug_tuple("Pair")`, a następnie przekaż
`&mut fields` oraz obie współrzędne do `pair_fields`.

`DebugList.entries` przyjmuje `Iterator`, którego element implementuje `Debug`.
Konstruktory map formatują każdy klucz przed odpowiadającą mu wartością. Gdy składowa zwróci
`FormatError`, konstruktor zachowuje ten błąd, pomija kolejne składowe
i zwraca go z `finish()`. Cel zachowuje swój poprzedni tekst.
W razie powodzenia docelowy formater stosuje swoją aktywną specyfikację formatu
do każdego zapisywanego komponentu.

### Funkcje wypisywania (wymagają `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // czysta
format_debug_text(s: &Text) -> Text                   // czysta; Text w cudzysłowie z sekwencjami ucieczki
format_display<T: Display>(value: &T) -> Text         // czysta
dbg<T: Debug>(value: T) -> T                          // wypisuje na stderr, przekazuje dalej
```

`FmtResult` to `Result<(), FormatError>` — kanoniczny typ zwracany przez
`Display.fmt` i `Debug.fmt_debug`.

### Stałe modułu i `core.text.prelude` {#module-constants-and-core-text-prelude}

Zdefiniowane w `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // wbudowana pojemność krótkiego łańcucha w bajtach
public const MAX_UTF8_BYTES: Int = 4;               // maksymalna liczba bajtów UTF-8 na Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Dla plików intensywnie korzystających z formatowania oraz wypisywania na stdout/stderr, `mount core.text.prelude.*;` jednym importem wprowadza do zakresu `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter` oraz `FormatSpec`.

---

## Wyrażenia regularne (Regex) {#regex}

`Regex.new(pattern)` kompiluje wzorzec jednokrotnie. Zwraca `Result<Regex, RegexError>`. Błąd parsowania zgłasza przesunięcie bajtowe, na którym parsowanie zostało zatrzymane. Zachowaj wartość `Regex`, aby przeszukiwać wiele tekstów lub wykonywać kilka operacji na tym samym tekście.

| Metoda | Wynik | Znaczenie |
|--------|-------|-----------|
| `is_match(text)` | `Bool` | Czy istnieje dopasowanie |
| `find(text)` | `Maybe<Text>` | Pierwsze dopasowanie |
| `find_all(text)` | `List<Text>` | Wszystkie nienachodzące dopasowania |
| `replace(text, replacement)` | `Text` | Zastąp pierwsze dopasowanie |
| `replace_all(text, replacement)` | `Text` | Zastąp każde dopasowanie |
| `split(text)` | `List<Text>` | Segmenty tekstu między dopasowaniami |
| `captures(text)` | `Maybe<List<Text>>` | Całe dopasowanie, a po nim numerowane przechwycenia |
| `as_str()` | `Text` | Oryginalny wzorzec |

### Silnik {#engine}

Wszystkie siedem operacji dopasowania pożycza ten sam skompilowany program. [Matcher jest napisany w języku Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Matcher obsługuje następujące konstrukcje.

| Cecha | Uwagi |
|-------|-------|
| literały, `\.` `\$` `\\` `\n` `\t` `\r` | eskejpowane literały |
| `[a-z]`, `[^…]` | zakresy + sekwencje ucieczki wewnątrz klasy |
| `\d \w \s` / `\D \W \S` | semantyka ASCII |
| `.` | dowolny bajt z wyjątkiem `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | zachłanne, nad DOWOLNYM atomem wliczając grupy |
| `(…)` | pozycyjne przechwycenia; kwantyfikatory grup używają przechwycenia z ostatniego powtórzenia |
| `a\|b` (najwyższego poziomu i grupowane) | alternatywa od lewej do prawej (leftmost-first) |
| `^` `$` | kotwice |

Matcher używa nawrotów (backtracking). Niejednoznaczne powtórzenia mogą zajmować czas wykładniczy względem długości wejścia.

### Składnia zastępowania {#replacement-syntax}

Obie metody zastępowania odczytują `$0` jako całe dopasowanie, `$1`, `$2` i kolejne numery jako grupy przechwytujące, a `$$` jako jeden dosłowny znak dolara. Konsumują one wszystkie kolejne cyfry dziesiętne w numerze grupy. Brakująca lub nieuczestnicząca grupa wnosi pusty łańcuch. Znak dolara poprzedzający zwykły tekst, taki jak `$x`, pozostaje dosłowny.

### Grupy przechwytujące {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Grupa, która nie wzięła udziału w dopasowaniu, wnosi pusty łańcuch.

---

## Literały ze znacznikami {#tagged-literals}

Walidatory czasu kompilacji i czasu wykonania dla literałów łańcuchowych ze znacznikami.
Rozpoznawane znaczniki (każdy kompiluje się do sprawdzenia w czasie wykonania `validate_<tag>(literal_text)`; panika przy `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (domyślne eskejpowanie)
url#"https://example.com/search?q=${q}"        // → Url (zakodowany jako URL)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Walidatory czasu wykonania {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // musi zaczynać się od { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // musi zaczynać się od SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (bez rozróżniania wielkości liter);
public fn validate_uri(s: Text)  -> Bool   // musi zawierać ://;
```

Walidatory te są sprawdzeniami **kształtu strukturalnego**, a nie pełnymi parserami —
odrzucają wyraźnie źle sformułowane wejście, lecz nie gwarantują
poprawności składniowej. Aby uzyskać pełną walidację, przekaż wartość do
dedykowanego parsera (`json.parse(&t)`, `sql.parse(&t)`, ...).

Nieznane znaczniki stają się zdefiniowanymi przez użytkownika poprzez `@meta_macro` — zobacz
[metaprogramowanie](/pl/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Przyrostowe konstruowanie tekstu bez wielokrotnej alokacji. Oparte na
pojedynczym rosnącym buforze `Text`; zamortyzowane O(1) na bajt.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // dopisuje '\n'

let s = b.build();                       // klonuje bufor (konstruktor nadaje się do ponownego użycia)
let s2 = b.into_text();                  // konsumuje konstruktor
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // dopisuje tekst + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // klonuje
b.into_text() -> Text                      // konsumuje
b.clone()     -> TextBuilder
```

Implementuje `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Porównywanie bez rozróżniania wielkości liter {#case-folded-comparison}

Ujednolicanie wielkości liter dla podzbioru ASCII — odpowiada udokumentowanej semantyce kolacji `NOCASE`
w SQLite. Bajty spoza ASCII przechodzą bez zmian; aby uzyskać pełne
ujednolicanie wielkości liter Unicode (`CaseFolding.txt`, status = C+S+T), dołącz
pakiet `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Ujednolicanie wielkości liter
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Porównanie — nie alokuje; bajtowe bez rozróżniania wielkości liter
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Funkcja | Zachowanie |
|---------|------------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; w przeciwnym razie identyczność |
| `fold_byte_ascii(b)` | Wariant bajtowy — wywołujący zweryfikował wcześniej ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Zamiana na małe litery ASCII w całym łańcuchu; znaki spoza ASCII nietknięte |
| `compare_ascii_nocase(a, b)` | `Ordering` — leksykograficznie po ujednoliconych bajtach |
| `equal_ascii_nocase(a, b)` | Równość boolowska, z wczesnym wyjściem |

Używane przez `core.database.sqlite.native.l2_record.collation.NOCASE`,
czyli kolację udostępnianą od razu przez natywny port SQLite.

---

## Numeryczne reprezentacje tekstowe {#numeric-text-representations}

Pięć podmodułów w `core.text.numeric` (pełna referencja znajduje się w [`core.text.numeric`](./decimal.md)):

| Moduł | Typ | Przeznaczenie |
|---|---|---|
| `decimal` | `Decimal` *(prywatne `coefficient`, `scale`)* | Stała precyzja (skala 0..=18, 64-bitowy współczynnik `Int` ze znakiem). Kodek PG `NUMERIC`. Obciążenia finansowe. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Liczba całkowita ze znakiem o dowolnej precyzji (fragmenty o podstawie `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal` *(prywatne `coefficient`, `scale`)* | Odpowiednik `Decimal` ze współczynnikiem `BigInt`. Skala do 1024. |
| `rational` | `Rational` *(prywatne `numerator`, `denominator`)* | Dokładna arytmetyka wymierna w postaci kanonicznej skróconej (euklidesowe NWD). |
| `modular` | (funkcje wolne) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Pokrycie standardowych protokołów w `core.text.numeric`:

- `Decimal` implementuje `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` oraz `Ord`.
- `RoundingMode` implementuje `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` oraz `Eq`.
- `BigInt`, `BigDecimal` i `Rational` implementują `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` oraz `Ord`.
- Wszystkie pięć typów błędów (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) implementują `Clone`, `Display`, `Debug`, `PartialEq` oraz `Eq`.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` to `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` to jeden z:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Stałe: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
Mnożenie to algorytm szkolny O(N×M); dzielenie używa algorytmu D Knutha.

### `BigDecimal` {#bigdecimal}

Taka sama powierzchnia API jak `Decimal`, lecz ze współczynnikiem `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Dokładna arytmetyka wymierna. Zawsze w postaci kanonicznej (skróconej przez NWD). API obejmuje
`add` / `sub` / `mul` / `div` / `reciprocal` oraz `parse_rational`.

### `modular` {#modular}

Wolne funkcje teorii liczb nad `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) takie że a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Uwagi implementacyjne {#implementation-notes}

- **Przechowywanie**: interpreter może kodować do sześciu bajtów UTF-8 bezpośrednio w
  wartości. Większe wartości używają deskryptora i pamięci bajtowej. Pamięć natywna
  ma osobną reprezentację; żaden z tych układów nie jest przenośnym ABI na poziomie źródła.
- **Dekodowanie UTF-8.** W razie błędu `from_utf8` zwraca `Utf8Error`, którego metoda
  `valid_up_to()` podaje długość poprawnego prefiksu w bajtach.
  `from_utf8_lossy` emituje jeden znak U+FFFD dla każdego maksymalnego podfragmentu źle
  sformułowanej sekwencji. Na przykład `E2 82 41` dekoduje się do `�A`, a `FF FF` dekoduje się do
  `��`. Publiczna metoda `push_byte` oczekuje, że wywołujący zachowa poprawność
  UTF-8. Dla dowolnych danych wejściowych użyj kolekcji bajtów.
  [Standard Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` a `Text`**: `&Text` to postać pożyczona (tania w przekazywaniu);
  `Text` jest posiadany. Protokoły takie jak `AsRef<Text>` pozwalają większości interfejsów API przyjmować dowolną z nich.
- **Koszt konkatenacji**: `s + &t` alokuje nowy `Text`. Do intensywnego
  budowania używaj `TextBuilder`.

## Przykład — licznik częstości słów {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Zgodność i znane ograniczenia {#conformance-defects}

Zestaw `core-tests/text/` przypina kontrakt dla każdego podmodułu:

| Podmoduł | Status | Zestaw zgodności i bieżące uwagi |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — rozwiązywanie niejednoznaczności nazw w zasięgu `mount` dla `core.text.ParseError` a `core.cli.error.ParseError` pozostaje ograniczone w kodzie użytkownika AOT. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — podstawowa klasyfikacja i kodowanie Unicode przechodzą w interpreterze; drobne regresje przypadków brzegowych pozostają śledzone. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — ujednolicanie wielkości liter tylko dla ASCII (semantyka SQLite `NOCASE`; bajty spoza ASCII przechodzą bez zmian) przechodzi w interpreterze. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — przyrostowe konstruowanie tekstu przechodzi w interpreterze. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — wykorzystuje jawne lokalne wiązania dereferencji w funkcjach pomocniczych formatowania `&Primitive` (zobacz poniżej). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — kompilacja wyrażeń regularnych, wyszukiwanie, przechwytywanie, dzielenie i zastępowanie w czystym Verum przechodzą w interpreterze. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — walidatory strukturalne dla literałów ze znacznikami JSON, SQL i URI przechodzą w interpreterze. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — negacja arytmetyczna i operacje zależne pozostają częściowe. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — arytmetyka liczb całkowitych dowolnej precyzji przechodzi w interpreterze. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — konstruktory oraz strażniki znaku przechodzą; dodawanie i mnożenie pozostają częściowe. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — dokładna arytmetyka wymierna w postaci skróconej przechodzi w interpreterze. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — NWD, potęgowanie modularne / odwrotność / pierwiastek kwadratowy, pierwszość i CRT przechodzą w interpreterze. |

### Kluczowe ograniczenia kompilatora i środowiska uruchomieniowego {#highest-leverage-open-defects}

Dwa ograniczenia na poziomie kompilatora wpływają na dalszych użytkowników `core.text`:

| Obszar | Bieżące ograniczenie |
|---|---|
| Rozwiązywanie nazw w zasięgu `mount` w AOT | W natywnych kompilacjach AOT niekwalifikowane `ParseError` w kodzie użytkownika może kolidować między `core.text.ParseError` a `core.cli.error.ParseError`; kwalifikuj ścieżkę jawnie, gdy oba moduły są zamontowane. |
| Automatyczna dereferencja referencji dla typów prymitywnych | Bezpośrednie wywołanie metody z odbiornikiem wartościowym na parametrze `&Primitive` (`value.to_hex()`) może przekazać bity referencji zamiast zdereferencjonowanego skalara; `core.text.format` unika tego przez jawne lokalne wiązania dereferencji. |

#### Kontrakt formatowania {#formatting-contract}

Wolne funkcje biblioteki standardowej o postaci `public fn f(value: &Primitive)`, które
wywołują metodę przyjmującą `self` przez wartość na `value`, materializują dereferencję poprzez
wiązanie lokalne:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // materializuje wartość do świeżego rejestru Int
    v.to_hex()
}
```

Bezpośrednie wywołanie `value.to_hex()` przekazuje rejestr referencji CBGR
zamiast zdereferencjonowanej wartości `Int`, a `(*value).to_hex()` zwija się z powrotem do
tej samej postaci rozsyłania w interpreterze. Zmaterializowanie `let v: Int = *value;`
gwarantuje czyste przekazanie wartości skalarnej (ten sam wzorzec stosują
`format_lower_exp` i `format_upper_exp` poprzez `float_to_exp(*value, 6, false)`).

#### Kontrakt rozsyłania metod typów prymitywnych {#architectural-rule-pinned-by-the-b-close}

Typy prymitywne współdzielące bazowy rodzaj czasu wykonania z NaN-boxingiem (`Char → Int`,
`Byte → Int`, `Float32 → Float`) wymagają jawnych procedur obsługi rozsyłania metod dla
metod z argumentem `&mut`, których obniżanie `@intrinsic("...")` nie uruchamia się w
zwykłych miejscach wywołania metod przez użytkownika (takich jak `ch.encode_utf8(...)`), ponieważ
dynamiczne rozsyłanie metod indeksuje się po rodzaju czasu wykonania odbiornika.

## Zobacz także {#see-also}

- [`base`](/pl/docs/stdlib/base) — protokoły `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/pl/docs/stdlib/io) — `Read` / `Write` do strumieniowego I/O tekstu.
- [`collections`](/pl/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Język → typy uściślające](/pl/docs/language/refinement-types) — np. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.