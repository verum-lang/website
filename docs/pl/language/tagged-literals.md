---
sidebar_position: 25
title: Literały znakowane
description: "Literały walidowane w czasie kompilacji — sql#, json#, rx#, url#, d# i inne."
locale: "pl"
canonicalId: "language/tagged-literals"
canonicalSha256: "5e6bc2e21c7a3f0a"
slug: "/pl/docs/language/tagged-literals"
---

# Literały znakowane {#tagged-literals}

Literały znakowane w Verum stanowią pomost między ciągiem bajtów a silnie typowaną wartością walidowaną w czasie kompilacji. Gramatyka dopuszcza dowolny identyfikator jako znacznik; około czterdziestu znaczników jest rozpoznawanych przez kompilator od razu i wytwarza rzeczywiste typy (`SqlQuery`, `Regex`, `Uri`, …) zamiast `Text`.

Zapis jest zawsze taki sam:

```verum
tag#"content"          // jednowierszowy — sekwencje ucieczki są przetwarzane
tag#"""content"""      // surowy, wielowierszowy — bez sekwencji ucieczki
```

Kompilator nadaje każdemu literałowi znakowanemu jego własny **typ** na etapie parsowania — ta połowa mechanizmu działa i to właśnie ona odpowiada za wyłapanie użycia `Uri` w miejscu, gdzie oczekiwano `Int`.

:::warning{title="Zawartość nie jest walidowana"}
Wyraźnie niepoprawna zawartość jest akceptowana przez **każdy** znacznik. Cała sonda składa się z trzech plików i towarzyszy temu stwierdzeniu, aby można ją było uruchomić ponownie:

```verum
// bad.vr — każdy poniższy literał jest bezsensowny dla swojego znacznika
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

Polecenie `verum check bad.vr` kończy się kodem **0** bez żadnej diagnostyki. Zastąpienie każdego literału poprawnym również daje kod wyjścia 0, co samo w sobie niczego by nie dowodziło — narzędzie sprawdzające ignorujące plik również zwróciłoby 0 w obu przypadkach. Dlatego sonda zawiera trzeci plik, który MUSI zakończyć się błędem:

```verum
// mustfail.vr — próba kontrolna
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

Ta próba kontrolna spełnia dwa zadania. Pokazuje, że weryfikator naprawdę czyta ten plik, oraz potwierdza, że znacznik NAPRAWDĘ nadaje literałowi typ — `Uri`, a nie `Text`. Typ jest przypisywany; jedynie sama zawartość pozostaje niesprawdzona. Dlatego źle sformułowany literał nie powoduje dziś błędu kompilacji — należy uwzględnić obsługę błędu w miejscu konsumowania wartości.
:::

## Dlaczego literały znakowane? {#why-tagged-literals}

Zwykły `Text` nie mówi kompilatorowi nic o strukturze przenoszonych bajtów. Literały znakowane dołączają **gramatykę** oraz **typ wynikowy**:

| Zapis                                  | Wynikowy typ       | Walidowane przez               |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`             | Złagodzony parser JSON5        |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | Gramatyka SQL                  |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | Kompilator wyrażeń regularnych |
| `url#"https://example.com/path"`       | `Uri`              | Parser URL (RFC 3986)          |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | Parser ISO-8601                |
| `ip#"2001:db8::1"`                     | `IpAddr`           | Parser IPv4/IPv6               |
| `ver#"1.2.3-rc.4"`                     | `Version`          | Parser wersjonowania semantycznego |

Istotna własność: źle sformułowana wartość **nie może istnieć** w programie Verum. Walidatory działają przed wygenerowaniem jakiegokolwiek kodu.

## Pełny rejestr znaczników {#the-full-tag-registry}

Gramatyka grupuje znaczniki według kategorii. Każda wymieniona poniżej kategoria jest akceptowana przez kompilator; własne znaczniki przechodzą do makr zdefiniowanych przez użytkownika.

### Wymiana danych {#data-interchange}

Typy wynikowe, sprawdzone przez przekazanie każdego literału w miejsce wymagające `Int` i odczytanie typu podawanego przez kompilator:

```verum
json#"..."     → Json
json5#"..."    → Text            // NIE jest odrębnym typem — zobacz poniżej
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` jest wyjątkiem: tworzy zwykły typ `Text`, więc jest aliasem wyłącznie w zapisie i nie niesie żadnej dyscypliny typów obecnej u pozostałych. Jeśli zależy Ci na wsparciu weryfikatora typów, używaj `json#`.

`json#` implementuje **złagodzoną** gramatykę — zbliżoną do JSON5:

```verum
let cfg = json#"""
    {
        name: "verum",       // klucze bez cudzysłowów
        features: [
            "refinement",
            "dependent",     // końcowy przecinek jest poprawny
        ],
        /* komentarze blokowe są dozwolone */
        quoted_ok: 'pojedyncze cudzysłowy też',
    }
""";
```

Powyższy przykład złagodzonej gramatyki pokazuje, do czego ten znacznik *służy*; pamiętaj o ostrzeżeniu z początku tej strony, że zawartość nie jest dziś faktycznie sprawdzana względem tej gramatyki, więc treść niebędąca w ogóle JSON-em również się skompiluje.

### Języki zapytań {#query-languages}

```verum
sql#"..."      → SqlQuery        // SQL-92 z typowymi rozszerzeniami
gql#"..."      → GraphQLDoc      // alias: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

Literały SQL uczestniczą w *strukturalnym typowaniu zapytań*: kompilator wnioskuje typy parametrów oraz kształt wiersza wynikowego na podstawie zmiennych wiązania zapytania.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Dopasowywanie wzorców {#pattern-matching}

```verum
rx#"..."       → Regex           // alias: re#, regex#
glob#"..."     → GlobPattern     // wzorce powłoki (globbing)
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Literały wyrażeń regularnych są walidowane w czasie kompilacji. Nie są **jednak** kompilowane do obiektu wyrażenia regularnego — zobacz ramkę ostrzegawczą na stronie [cookbook/regex](/pl/docs/cookbook/regex), która sprawdza, co `rx#"..."` faktycznie robi dzisiaj. Ich publiczne API znajduje się w [`text/regex`](/pl/docs/stdlib/text).

:::danger{title="Dziesięć z osiemnastu form na tej stronie wskazuje nieistniejący typ"}

Przegląd każdego typu zadeklarowanego w `core/`, po usunięciu komentarzy, aby nazwa wewnątrz komentarza nie została pomylona z deklaracją:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nic
```

Nieobecne: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` → `DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` → `MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` → `Urn`, `xpath` → `XPathExpr`.

Obecne i użyteczne jako typy: `Regex`, `GlobPattern`, `JsonPath`, `JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration` oraz `ShellCommand`. W przeciwieństwie do pozostałych znaczników — które obecnie przechowują w czasie wykonania zwykły napis, przez co wywołania metod są kierowane do `Text` — **`sh#"..."` obniża się bezpośrednio do `core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) z automatycznym eskejpowaniem POSIX dla `${expr}` poprzez `Escaper.posix` oraz jawnymi nieeskejpowanymi wstawkami `$unsafe{expr}` zarówno w Poziomie 0, jak i w Poziomie 1 AOT (zobacz [Tryb skryptowy → Literały `sh#`](/pl/docs/getting-started/script-mode#top-level-statements)). Dla pozostałych znaczników strona dotycząca wyrażeń regularnych dokumentuje bieżące zachowanie oparte na zwykłych napisach.

Obie połówki kompilatora nie zgadzają się również co do `url#`: jedna tabela podaje `Url`, druga `Uri`, a `Uri` nie jest nigdzie zadeklarowane — weryfikator zgłosi brakującą metodę „for type `Uri`” dla typu, który nie istnieje.

Z wyjątkiem `sh#"..."` traktuj poniższy rejestr znaczników jako zamierzoną powierzchnię języka i podczas uruchamiania kodu twórz wartości typowane przez własne konstruktory każdego z typów.
:::

### Identyfikatory {#identifiers}

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // ogólny URI (nadzbiór URL)
email#"..."    → EmailAddress    // RFC 5321 lokalny+domena
path#"..."     → Path            // ścieżka systemu plików, świadoma platformy
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Czas i daty {#temporal}

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Aliasy: `date#`, `time#`, `datetime#`. Kompilator rozróżnia warianty `d#"..."` poprzez analizę zawartości — nie jest potrzebny jawny rodzaj.

### Sieć {#networking}

```verum
ip#"192.168.1.1"              → IpAddress    // v4 lub v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Wersjonowanie i kodowanie {#versioning-encoding}

```verum
ver#"1.2.3"                   → SemVer        // alias: semver#
b64#"SGVsbG8="                → Bytes         // walidowane jako base64
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // kodowanie procentowe → Text
```

### Strukturyzowane {#structured}

```verum
mat#"1 2; 3 4"                → Matrix        // macierz w porządku wierszowym
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Kod i skrypty {#code-script}

```verum
sh#"..."                      → ShellCommand  // `${expr}` eskejpowane wg POSIX + wstawka `$unsafe{expr}`
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // specyfikacja formalna
```

### Naukowe {#scientific}

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Interpolacja: `${expr}` wewnątrz literałów znakowanych {#interpolation-expr-inside-tagged-literals}

Literały znakowane obsługują interpolację wyrażeń z podstawianiem **bezpiecznym pod względem przechwytywania (capture-safe)**. Sekwencją interpolacji jest zawsze `${expr}` — pojedynczy znak `$` jest traktowany dosłownie.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

Wygenerowany kod SQL jest **parametryzowany** — konkatenacja napisów nie ma miejsca. `${table}` jest interpretowane przez walidator SQL jako pozycja identyfikatora; `${id}` jest wnioskowane jako parametr. W ten sposób literały znakowane neutralizują ataki typu injection: o tym, gdzie wstawki są bezpieczne, decyduje walidator, a nie programista.

Dla formatu JSON:

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Walidator JSON wymaga, aby wstawki `${...}` występowały w pozycjach, w których oczekiwana jest wartość JSON; wstawianie surowych bajtów w pozycję klucza jest błędem:

```verum
// Błąd: ${user.field_name} na pozycji klucza JSON
let bad = json#"{\"${user.field_name}\": 1}";
```

## Pojedyncze vs. potrójne cudzysłowy {#single-vs-triple-quotes}

| Forma                | Sekwencje ucieczki? | Wielowierszowe? | Reguła podwajania dla `"""` |
|----------------------|---------------------|-----------------|-----------------------------|
| `tag#"..."`          | tak                 | nie             | nie dotyczy                 |
| `tag#"""..."""`      | nie                 | tak             | `""""...""""`               |

Zawartość w potrójnych cudzysłowach jest **surowa** — bez `\n`, bez `\t`. Jedyną sekwencją ucieczki jest reguła poczwórnego cudzysłowu: wystąpienie `"""` wewnątrz treści zapisuje się jako `""""`.

```verum
let literal = rx#""""bar"""";   // wyrażenie regularne dopasowujące napis bar"""
```

Interpolacja (`${expr}`) działa zarówno w formie pojedynczej, jak i potrójnej.

## Własne znaczniki {#custom-tags}

Rejestr znaczników jest zamknięty dla walidatorów kompilatora, ale otwarty dla kodu użytkownika. Makro zdefiniowane przez użytkownika (`meta fn foo`), którego nazwa pasuje do nieznanego znacznika, przechwytuje literał na etapie parsowania:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // parsowanie KDL w czasie kompilacji, emisja KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Reguły dla własnych znaczników:

1. Makro **musi** być zadeklarowane jako `meta fn` i zwracać `TokenStream`.
2. Nazwa makra jest nazwą znacznika.
3. Ciało otrzymuje zawartość literału jako `tt` (drzewo tokenów — opakowane surowe bajty UTF-8).
4. Błędy walidacji zgłasza się przez `@error(...)`; kompilacja zostaje przerwana z komunikatem diagnostycznym makra.

## Literały znakowane w systemie typów {#tagged-literals-in-the-type-system}

Typ wynikowy literału znakowanego współpracuje z pełnym systemem typów:

```verum
// Uściślony literał znakowany:
let even: Int { self % 2 == 0 } = 42;

// Wyrażenie regularne o uściślonej długości (w czasie kompilacji):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Literały znakowane w kontekście const:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Uściślenia na wyniku są sprawdzane po walidacji.

## Współpraca z `@verify` {#interaction-with-verify}

Literały znakowane są szczególnie cenne dla kodu weryfikowanego za pomocą SMT:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

Wyrażenie regularne jest kompilowane raz w czasie weryfikacji. Silnik SMT rozumuje o zbiorze wzorców, a nie o dowolnych napisach.

## Gramatyka {#grammar}

Ze [specyfikacji gramatyki](/pl/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## Zobacz też {#see-also}

- **[Składnia](/pl/docs/language/syntax#tagged-literals)** — rejestr leksykalny.
- **[Metaprogramowanie](/pl/docs/language/meta/overview)** — definiowanie własnych znaczników.
- **[`text/regex`](/pl/docs/stdlib/text)** — interfejs API `Regex`.
- **[Bezpieczeństwo](/pl/docs/guides/security)** — literały znakowane jako ochrona przed atakami typu injection.
