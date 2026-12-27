---
title: Dopasowywanie wyrażeń regularnych
description: "Wyrażenia regularne z core.text.regex — match, find, captures, replace, split oraz obsługiwana składnia."
locale: "pl"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/pl/docs/cookbook/regex"
---

# Wyrażenia regularne {#regex}

Wyrażenia regularne w języku Verum znajdują się w `core.text.regex`. Skompilowany
wzorzec tworzy się przez `Regex.new(pattern)`, co jednorazowo waliduje składnię
i kompiluje program dopasowujący `RxProg` wielokrotnego użytku, zwracając
`Result<Regex, RegexError>`.

:::caution{title="Używaj Regex.new zamiast literałów rx# w kodzie wykonywalnym"}

Otagowany literał `rx#"..."` przechodzi kontrolę typów jako `Regex`, ale w czasie
wykonania obniżany jest do zwykłej stałej `Text`, zamiast wywoływać `Regex.new`.
Wywołanie `.find` na literale `rx#"..."` powoduje więc dyspozycję do `Text.find`
(przeszukując wzorzec pod kątem tekstu wejściowego), a `.is_match` kończy się
błędem w czasie wykonania.

W kodzie wykonywalnym zawsze konstruuj wzorce przez `Regex.new`:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Gramatykę leksykalną otagowanych literałów opisano w
[language/tagged-literals](/pl/docs/language/tagged-literals#pattern-matching).
:::

## Szybki start {#quick-start}

Skompiluj wyrażenia regularne za pomocą `Regex.new` i sprawdź dopasowania
względem napisów wejściowych:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Podstawowe dopasowanie {#basic-match}

`is_match` sprawdza, czy wzorzec pasuje w dowolnym miejscu wejściowego `Text`.
Zakotwicz za pomocą `^` i `$`, aby wymagać dopasowania całego ciągu.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true, jeśli line zawiera "error"
    let _b = at_start.is_match(line.clone());  // true, jeśli line zaczyna się od "error"
    let _c = at_end.is_match(line.clone());    // true, jeśli line kończy się na "error"
    Result.Ok(exact.is_match(line))            // true tylko wtedy, gdy line równa się "error"
}
```

## Find — pierwsze dopasowanie {#find-first-match}

`find` zwraca `Maybe<Text>` zawierające pierwszy dopasowany podciąg lub
`Maybe.None`, gdy dopasowanie nie istnieje:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Przechwycenia (captures) {#captures}

`captures` uruchamia wzorzec dla `text` i zwraca `Maybe<List<Text>>` dla
pierwszego dopasowania:

- `caps[0]` — całe dopasowanie.
- `caps[i]` (dla `i >= 1`) — *i*-ta pozycyjna grupa przechwytująca (indeksowana od 1).
- Opcjonalne grupy nieuczestniczące w dopasowaniu pojawiają się jako puste
  wartości `Text` (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // np. "2026"
        let month = caps[2];  // np. "04"
        let day = caps[3];    // np. "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Nazwane grupy przechwytujące {#named-captures}

Nazwane grupy przechwytujące (`(?<name>...)` i `(?P<name>...)`) są odrzucane
przez parser wzorców. Silnik obsługuje wyłącznie pozycyjne grupy
przechwytujące, z grupą `0` jako całym dopasowaniem oraz `1..N` jako grupami
w nawiasach odczytywanymi przez indeks z listy `List<Text>` zwracanej przez
`captures`.

## Iterowanie po wszystkich dopasowaniach {#iterate-all-matches}

`find_all` zachłannie skanuje całe wejście i zwraca każde nienakładające się
dopasowanie jako `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` udostępnia dziewięć metod: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` oraz `as_str`. Zarówno `find_all`,
jak i `split` alokują `List<Text>` zachłannie, a `captures` zwraca grupy tylko
dla pierwszego dopasowania. Aby wyodrębnić grupy przechwytujące dla każdego
dopasowania, uruchom `find_all` i wywołaj `captures` dla każdego dopasowanego
podciągu.

## Zastępowanie (replace) {#replace}

`replace` przepisuje pierwsze dopasowanie, a `replace_all` przepisuje każde
nienakładające się dopasowanie. Obie metody przyjmują ciąg zastępujący `Text`,
który obsługuje pozycyjne odwołania wsteczne do przechwyceń indeksowane od 1
(`$1`, `$2`, ...):

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Własna logika zastępowania {#custom-replacement-logic}

`Regex` udostępnia wyłącznie zastępowanie oparte na ciągach znaków (`replace`
i `replace_all`); nie ma wywołania zwrotnego opartego na domknięciu. W przypadku
obliczanych przekształceń dla każdego dopasowania iteruj po dopasowaniach
zwróconych przez `find_all` (lub `captures`) i złóż wynikowy ciąg w kodzie
Verum.

## Dzielenie (split) {#split}

`split` dzieli wejście przy każdym dopasowaniu i zwraca `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Walidacja ciągów wejściowych {#validating-input-strings}

`Text.matches` iteruje po dosłownych wystąpieniach `Text`, zamiast ewaluować
predykat wyrażenia regularnego, a sprawdzanie uściśleń w czasie kompilacji nie
rozstrzyga dowolnych wywołań funkcji czasu wykonania w predykatach. Waliduj
ciągi o ustalonej strukturze na granicach programu, tworząc `Regex` przez
`Regex.new` i sprawdzając `is_match`:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Obsługiwana składnia wzorców i flagi {#supported-pattern-syntax-and-flags}

Parser wzorców w `core.text.regex_engine` akceptuje:

- Literały oraz escapowane literały (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Klasy znaków `[a-z]` oraz klasy zanegowane `[^...]` z zakresami i sekwencjami
  ucieczki wewnątrz klas.
- Skrócone klasy ASCII `\d`, `\w`, `\s` oraz ich negacje `\D`, `\W`, `\S`.
- `.` dopasowujące dowolny bajt z wyjątkiem `\n`.
- Zachłanne kwantyfikatory `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` dla dowolnego
  atomu, w tym grup przechwytujących (z semantyką przechwycenia ostatniego
  powtórzenia oraz ochroną przed powtórzeniami o zerowej szerokości).
- Alternatywę `|` na najwyższym poziomie i wewnątrz grup (od lewej do prawej).
- Kotwice wiersza `^` i `$`.
- Pozycyjne grupy przechwytujące `(...)`.

Niepoprawne lub nieobsługiwane konstrukcje zwracają `Result.Err(RegexError)`
z podaniem przesunięcia bajtowego, na którym parsowanie zostało zatrzymane.

:::caution{title="Flagi wbudowane (inline) nie są obsługiwane"}

Dyrektywy flag wbudowanych (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`) są
odrzucane przez `Regex.new`:

| Wzorzec | Wynik |
|---|---|
| `(?i)hello` | `Result.Err` (odrzucony) |
| `(?m)^start` | `Result.Err` (odrzucony) |
| `(?s).` | `Result.Err` (odrzucony) |
| `(?x)a b` | `Result.Err` (odrzucony) |
| `(?-u)\d+` | `Result.Err` (odrzucony) |
| `hello` | `Result.Ok` (dopasowuje) |

Aby dopasowywać bez rozróżniania wielkości liter, znormalizuj wielkość liter na
wejściu przed dopasowaniem albo wylicz alternatywy w klasie znaków, np.
`[Hh]ello`.
:::

## Obsługa Unicode {#unicode-support}

Silnik regex napisany w czystym Verum jest **zorientowany bajtowo**, a jego
skrócone klasy (`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) obsługują **wyłącznie
ASCII**. Klasy właściwości Unicode (`\p{...}`, `\P{...}`) są odrzucane przez
`Regex.new`, a `.` dopasowuje dowolny pojedynczy bajt inny niż `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

W przypadku dopasowywania znaków spoza ASCII dopasowuj jawne literały albo
znormalizuj/sklasyfikuj znaki przed wywołaniem silnika regex.

## Grupy nieprzechwytujące {#non-capturing-groups}

Grupy nieprzechwytujące `(?:...)` są odrzucane przez parser wzorców. Używaj
zwykłych grup w nawiasach `(...)` do grupowania alternatyw lub kwantyfikatorów,
gdy nie potrzebujesz przechwyconej wartości:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Dopasowania wyprzedzające i wsteczne (lookaround) {#lookaround}

Asercje wyprzedzające i wsteczne (`(?=...)`, `(?!...)`, `(?<=...)`, `(?<!...)`)
są odrzucane przez `Regex.new`. Wyraź otaczający kontekst jako część dopasowania
i wyodrębnij wewnętrzną grupę przechwytującą albo podziel sprawdzenie na dwa
dopasowania.

## Uwagi o wydajności {#performance-notes}

- **Jednorazowa kompilacja w `Regex.new`.** `Regex.new` parsuje wzorzec raz do
  wewnętrznego programu `RxProg`; każda metoda pożycza `&self.program` bez
  ponownego parsowania. Twórz wartości `Regex` raz i wykorzystuj je wielokrotnie
  w powtarzających się wyszukiwaniach.
- **Złożoność nawrotów (backtracking).** Silnik jest dopasowującym z nawrotami
  o pesymistycznym czasie wykładniczym dla wzorców z zagnieżdżonymi lub
  niejednoznacznymi kwantyfikatorami. Unikaj uruchamiania niezaufanych wzorców
  lub zagnieżdżonych kwantyfikatorów na niezaufanych danych wejściowych.
- **Dopasowywanie ASCII zorientowane bajtowo.** Klasy skrócone dopasowują
  zakresy bajtów ASCII.
- **Preferuj dosłowne operacje na `Text`.** Gdy sprawdzasz stały podciąg lub
  prefiks, wybierz `Text.contains`, `Text.starts_with` lub `Text.ends_with`
  zamiast tworzyć wyrażenie regularne.

## Pułapki {#pitfalls}

### Escapowanie metaznaków {#metacharacter-escaping}

Wewnątrz zwykłych literałów napisowych (`"..."`) ukośniki wsteczne podlegają
regułom sekwencji ucieczki napisów, więc sekwencje ucieczki regex wymagają
podwójnych ukośników (`"\\d+"`, `"\\s+"`, `"\\."`).

### Kotwiczenie {#anchoring}

- `Regex.new("\\d+")` dopasowuje cyfry **w dowolnym miejscu** ciągu.
- `Regex.new("^\\d+$")` dopasowuje **tylko wtedy**, gdy cały ciąg składa się
  z cyfr.
- `Regex.new("^\\d+")` dopasowuje tylko wtedy, gdy cyfry występują na początku.

### Formaty strukturalne {#structured-formats}

Nie parsuj zagnieżdżonego HTML, JSON ani SQL za pomocą wyrażeń regularnych. Do
gramatyk rekurencyjnych używaj dedykowanych parserów lub dekoderów
strukturalnych z biblioteki standardowej.

### Zachłanne kwantyfikatory {#greedy-quantifiers}

Kwantyfikatory (`*`, `+`, `?`, `{m,n}`) są zachłanne — `"<.+>"` dopasowuje od
pierwszego `<` do ostatniego `>` w ciągu `"<a><b>"`. Zamiast tego ogranicz
klasę znaków, np. `"<[^>]+>"`.

## Zobacz także {#see-also}

- **[language/tagged-literals](/pl/docs/language/tagged-literals)** — składnia
  leksykalna otagowanych literałów, w tym `rx#`.
- **[`stdlib/text`](/pl/docs/stdlib/text)** — operacje na `Text` oraz `Regex`.
- **[Walidacja](/pl/docs/cookbook/validation)** — wzorce walidacji na granicach
  systemu.
- **[Wzorce typów uściślających](/pl/docs/cookbook/refinements)** — typy
  uściślające dla zwalidowanych wartości dziedziny.
