---
sidebar_position: 12
title: Reguły lintera
description: "Dokumentacja Verum: Reguły lintera."
locale: "pl"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/pl/docs/reference/lint-rules"
---

# Katalog reguł lintera {#lint-rules-catalogue}

Zgrupowane tutaj reguły lintera dzielą się na cztery kategorie — **safety**
(bezpieczeństwo), **verification** (weryfikacja), **performance** (wydajność)
oraz **style** (styl) — a każda z nich ma określone znaczenie przy wyborze
zestawu predefiniowanego (presetu):

- Preset `strict` podnosi każde ostrzeżenie z kategorii **safety** oraz
  **verification** do poziomu błędu (*error*). Korzystają z niego bramki CI
  wymagające rygorystycznej kontroli bez żadnych ustępstw.
- Preset `relaxed` obniża ostrzeżenia do poziomu *info*, a komunikaty *info* do
  *hint*. Tryb sugestii przyjazny dla IDE, który nigdy nie przerywa budowania.
- Preset `recommended` (domyślny) utrzymuje każdą regułę na jej wbudowanym
  poziomie ważności. Złoty środek.

Każda reguła ma stabilną nazwę w formacie kebab-case. Tę samą nazwę przekazuje
się do `[lint.severity]`, atrybutów `@allow / @deny / @warn` oraz filtra
`--severity` — linter nigdy nie wymaga zapisywania tej samej reguły na dwa
różne sposoby.

Aby przejrzeć lub wypisać reguły bezpośrednio z poziomu pliku binarnego, bez
opuszczania terminala:

```bash
verum lint --list-rules                # lista alfabetyczna z kategoriami
verum lint --explain unused-import     # pełny opis i przykład jednej reguły
```

Informacje o konfiguracji znajdziesz w rozdziale **[Dokumentacja → Konfiguracja lintera](/pl/docs/reference/lint-configuration)**.
Informacje o użyciu w wierszu poleceń znajdziesz w rozdziale **[Dokumentacja → Polecenia CLI → `verum lint`](/pl/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Szablon opisu reguły"}
Każdy opis reguły poniżej ma ten sam układ:

- Nagłówek `` ### `<rule-name>` — *<level>* [— <category>] ``.
- Jednowierszowe podsumowanie opisujące klasę błędów wykrywaną przez regułę.
- Przykład **wywołujący regułę** — najmniejszy fragment kodu uruchamiający regułę.
- Przykład **wyciszający regułę** — poprawiona postać kodu.
- Parametry konfiguracyjne (jeśli reguła je posiada) w sekcji `[lint.<section>]`.
- Odsyłacze do powiązanych reguł.

Tworząc własną regułę, stosuj ten sam szablon — generowana strona dokumentacji
będzie spójna z resztą katalogu.
:::

## Weryfikacja {#verification}

Unikalne dla Verum. Reguły te obejmują typy uściślające, weryfikację formalną
oraz luki w poprawności dowodów, których żaden inny linter nie potrafi wyrazić,
ponieważ żaden inny język nie posiada takiej warstwy.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Funkcja z parametrami lub wartością zwracaną o typie uściślającym nie posiada
adnotacji `@verify`. Typy uściślające opisują zobowiązanie; funkcja, która nigdy
go nie dowodzi, przerzuca tę pracę na środowisko uruchomieniowe.

```verum
// wywołuje regułę
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// wycisza regułę — zobowiązanie jest teraz sprawdzane formalnie.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — oparta na AST {#redundant-refinement-hint-ast-driven}

Predykat uściślający, który zawsze przyjmuje wartość `true`, nie wnosi nic
ponad nieuściślony typ bazowy — usuń `{ … }`, aby uprościć zapis.

```verum
// wywołuje regułę (predykat jest zawsze prawdziwy)
type Always is Int{ true };

// wyciszone — ograniczenie jest znaczące
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — oparta na AST {#empty-refinement-bound-error-ast-driven}

Ograniczenie typu uściślającego **bez żadnych możliwych wartości** — typ nigdy
nie może przyjąć żadnej wartości. Prawie zawsze jest to błąd kopiowania i
wklejania. Diagnostyka wypisuje pusty przedział:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Publiczna funkcja przyjmuje lub zwraca surowy parametr `Int` / `Text` bez
typu uściślającego. System typów nie może wyrazić ograniczeń użycia, więc każdy
wywołujący może przekazać cokolwiek; błędy są wykrywane dopiero w czasie
wykonania. Domyślnie wyłączona; włącz za pomocą:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// wywołuje regułę (surowe parametry Int)
public fn add(a: Int, b: Int) -> Int { a + b }

// wyciszone — użycie jest jawne na poziomie typów
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Funkcja używa typów uściślających w dowolnej pozycji sygnatury, ale nie ma
adnotacji `@verify(...)`. Zobowiązanie na poziomie typów jest wtedy sprawdzane
tylko w czasie wykonania, co niweczy wartość weryfikacji statycznej typów
uściślających. Włącz za pomocą:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// wywołuje regułę
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// wyciszone — posiada @verify (dowolna strategia)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Każda funkcja publiczna powinna deklarować swoją strategię weryfikacji —
`runtime`, `static`, `formal` itd. Domyślnym poziomem jest `hint`, ponieważ nie
każdy projekt wymaga formalnej weryfikacji każdej funkcji publicznej. Włącz za
pomocą:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

W bazach kodu o krytycznym znaczeniu dla bezpieczeństwa zmienia to komunikat
„zapomniano @verify” w błąd kompilacji.

## Bezpieczeństwo {#safety}

### `parse-error` — *error* {#parse-error-error}

Metareguła. Ujawnia błędy parsera jako ustrukturyzowaną diagnostykę, dzięki
czemu użytkownik wie, że połowa potoku lintera oparta na AST została pominięta
dla tego pliku. Powyższe reguły skanujące tekst nadal zostały uruchomione;
przebiegi oparte na AST (typy uściślające / uprawnienia / konteksty /
liniowość / analiza międzyplikowa) NIE zostały uruchomione, ponieważ wymagają
sparsowanego `Module`.

Jeden problem na błąd parsera (parser może zgłosić krótką listę, jeśli potrafi
odzyskać stan po błędzie). Diagnostyka zawiera zakres i komunikat samego parsera;
pole `suggestion`, jeśli jest obecne, stanowi podpowiedź naprawczą parsera.

```text
// wywołuje regułę — niezrównoważony nawias klamrowy
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// wyciszone — poprawna składnia
fn main() { let x = 1; }
```

Ta reguła jest zawsze włączona. Nie można jej wyciszyć przez `[lint.severity]`
ani `@allow`, ponieważ utrata pokrycia AST nigdy nie jest wyborem użytkownika —
zawsze odzwierciedla uszkodzony plik. Napraw błąd składniowy, aby ją wyciszyć.

### `missing-context-decl` — *error* {#missing-context-decl-error}

Funkcja używa kontekstu (np. `Logger.info(...)`) bez pasującej deklaracji
`using [Logger]` w zasięgu. Środowisko uruchomieniowe zgłosiłoby w takim
przypadku panikę brakującego kontekstu; reguła wykrywa to na etapie działania
lintera.

```verum
// wywołuje regułę — nie zadeklarowano Database
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// wyciszone
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Zmienna `mut` jest przechwytywana przez domknięcie `spawn`. Stanowi to ryzyko
wyścigu danych — zadanie nadrzędne i nowo utworzone zadanie mogą jednocześnie
zapisywać do tej samej pamięci.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // wywołuje regułę
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Propagacja błędu bez kontekstu — operator `?` przekazuje dalej wewnętrzny
błąd bez wskazania, *jaka operacja była podejmowana*. Dodaj `.context("…")`, aby
uzyskany komunikat umożliwiał podjęcie działania.

```verum
let bytes = fs.read("config.json")?;            // wywołuje regułę
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

Wynik funkcji zwracającej `Result<T, E>` (lub dowolny typ `@must_use`) zostaje
porzucony bez sprawdzenia. Błędy znikają po cichu.

```verum
// wywołuje regułę — błąd jest odrzucany
write_to_disk(&buf);

// wyciszone — jawna obsługa
let _ = write_to_disk(&buf);          // celowe pominięcie
write_to_disk(&buf)?;                 // propagacja
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Typ definiujący ręczne metody zwalniania zasobów (`close()` lub `free()`)
nie posiada automatycznej implementacji destruktora. Poleganie na tym, że
wywołujący będzie pamiętał o jawnym wywołaniu `close()`, prowadzi do
wycieków zasobów przy wczesnych powrotach lub na ścieżkach błędów.

Standardowym protokołem destruktora w bibliotece standardowej Verum w
module `core.base.protocols` jest `Drop` (`fn drop(&mut self)`),
wywoływany automatycznie przez środowisko uruchomieniowe, gdy posiadana
wartość opuszcza zakres:

```verum
// wywołuje regułę — ręczne close() bez protokołu destruktora
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// idiomatyczne czyszczenie RAII przy użyciu core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Bieżąca kontrola skanowania tekstu"}
Przebieg skanujący tekst dla reguły `missing-cleanup` sprawdza obecnie
nagłówek `implement Cleanup for <Type>` zamiast `implement Drop for <Type>`.
Jeśli typ zasobu implementuje `Drop` i nadal wywołuje regułę
`missing-cleanup`, wycisz ją na deklaracji za pomocą
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Wywołanie blokujące (`recv`, `await`, `join`) bez limitu czasu. Zablokowany
partner komunikacji może zawiesić wywołującego na zawsze; określ termin
graniczny.

```verum
let v = rx.recv();                              // wywołuje regułę — blokuje bez końca
let v = timeout(5.secs(), rx.recv_fut()).await; // wyciszone
```

Nie ma funkcji `recv_with_timeout`. `Receiver` udostępnia synchroniczne
`recv` / `try_recv` oraz asynchroniczne `recv_fut()`; limit czasu pochodzi z
generycznego kombinatora `timeout(duration, future)` w module
`core.async.timer`. (`send_timeout` istnieje i stanowi niesymetryczną połowę
pary — jego własny komentarz dokumentacyjny wymienia nazwę `recv_timeout`, która
nigdy nie została napisana.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Publiczna funkcja eksponuje `&unsafe T` w swoim API. Poziom niebezpieczny
(unsafe) ma zerowy narzut, ale wymaga ręcznego dowodu bezpieczeństwa w każdym
miejscu wywołania; utrzymywanie go poza publicznym interfejsem wymusza
umieszczenie dowodu w kodzie autora implementacji, a nie u każdego odbiorcy.

```verum
// wywołuje regułę
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// wyciszone — zamknij niebezpieczne wnętrze za sprawdzonym interfejsem
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Poziom jest częścią REFERENCJI, a nie metodą rzutowania: `&unsafe x`,
    // nigdy `x.as_unsafe()` — która nie jest nigdzie zadeklarowana i nie
    // występuje też w gramatyce.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

Funkcja deklaruje bloki `unsafe { ... }`, ale nie posiada atrybutu
`@cap(...)`. System uprawnień (capabilities) w Verum czyni każde złagodzenie
bezpieczeństwa jawnym na poziomie typów; ta reguła zamienia tę konwencję w
sprawdzenie statyczne. (Uwaga: `@cap(...)` nie jest obecnie zarejestrowany
w walidatorze atrybutów kompilatora i emituje `W0400`; zobacz
[rejestr atrybutów](/pl/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // wywołuje regułę

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // wyciszone
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Ta sama idea dla deklaracji FFI. Elementy opatrzone adnotacją `@ffi(...)` lub
`@extern(...)` powinny również deklarować `@cap(...)`, aby uprawnienia na
granicy wywołań obcych pozostawały możliwe do prześledzenia.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // wywołuje regułę

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // wyciszone
```

### `forbidden-context` — *error* {#forbidden-context-error}

Funkcja używa kontekstu (`using [X]`), którego użycie w jej ścieżce modułu jest
zabronione przez `[lint.context_policy.modules]` projektu. Domyślnie
wyłączona; włącz poprzez zadeklarowanie reguł:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

Wygrywa najbardziej szczegółowe dopasowanie (`"core.math.*"` ma pierwszeństwo
przed `"core.*"`). Diagnostyka wskazuje ścieżkę modułu, niedozwolony
kontekst, dopasowany wzorzec glob oraz powód:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Wydajność {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Rekord o rozmiarze ≥ 256 bajtów (domyślnie) jest przekazywany przez wartość
zamiast przez referencję, co powoduje kopiowanie wielu bajtów przy każdym
wywołaniu.

```verum
fn render(scene: Scene) { … }         // wywołuje regułę (Scene jest duży)
fn render(scene: &Scene) { … }        // wyciszone
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Ciasna pętla z wieloma dereferencjami referencji zarządzanych przez CBGR. Każda
dereferencja ma docelowy narzut `< 15 ns`; awansowanie do `&checked`
(bezpieczeństwo udowodnione przez kompilator) redukuje go do 0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // wywołuje regułę — &data jest zarządzane
}
// po awansowaniu:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` bez limitu pojemności może rosnąć aż do wyczerpania
pamięci (OOM) przy niesymetrycznym tempie produkcji. Określ jawnie ograniczenie.

```verum
let (tx, rx) = unbounded_channel();              // wywołuje regułę
let (tx, rx) = bounded(1024);       // wyciszone
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

Wywołanie `.clone()` na wartości, która nie jest używana po tym miejscu —
przeniesienie byłoby darmowe. Częste przy refaktoryzacji usuwającej zapożyczenia.

```verum
// wywołuje regułę — `name` jest konsumowane przy ostatnim użyciu, klonowanie jest zbędne
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// wyciszone — wersja z przeniesieniem jest krótsza i szybsza
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

Opcja `--fix` usuwa końcowe `.clone()` automatycznie; ładunek `fix.edits`
zawiera dokładny zakres bajtowy na potrzeby akcji kodu LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Egzekwuje budżety kosztów dereferencji CBGR dla poszczególnych modułów
zadeklarowane w sekcji `[lint.cbgr_budgets]`. Zarządzana referencja CBGR
(`&` / `&mut`) wewnątrz modułu, którego budżet `max_check_ns` jest niższy
niż efektywny koszt pojedynczej dereferencji, uruchamia tę regułę; awansuj
gorące referencje do `&checked` (udowodnione przez kompilator, 0 ns) lub
`&unsafe` (ręczny dowód bezpieczeństwa, 0 ns).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # opcjonalny JSON profilu

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = referencje zarządzane zabronione
```

Rozstrzyganie wybiera najbardziej szczegółowy wzorzec modułu, a w razie
braku dopasowania wraca do `default_check_ns`. Gdy `measurements` wskazuje
na czytelny profil JSON pasujący do poniższego schematu, zapisana dla
modułu wartość `deref_ns_p99` jest porównywana z `max_check_ns` (reguła
uruchamia się, gdy `max_check_ns < deref_ns_p99`):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Gdy `measurements` pominięto, pliku brakuje lub nie można go sparsować,
egzekwowanie korzysta ze statycznego szacunku 15 ns na dereferencję
(emitując ostrzeżenie na stderr, jeśli skonfigurowany plik nie parsuje się
poprawnie): każdy moduł z budżetem poniżej 15 ns statycznie oznacza każdą
zarządzaną referencję `&` / `&mut`.

## Styl {#style}

### `unused-import` — *warn* {#unused-import-warn}

Instrukcja `mount`, której importy nigdy nie są używane w pliku. Oparta na
AST, gdy plik się parsuje; w przeciwnym razie przechodzi na skanowanie tekstu.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Rustyzmy lub inna przestarzała składnia, która nie kompiluje się do poprawnego
kodu Verum albo była kiedyś poprawna i została usunięta. Diagnostyka wypisuje
właściwy zamiennik:

| Rustyzm | Verum |
|---------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` separator ścieżki | `.` |

Dla `Box::new(x)` zastosuj zasugerowaną zmianę ręcznie. Pozostałe wykrycia,
takie jak `Vec<T>`, mają poprawki, które może zastosować `verum lint --fix`.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Gałąź `match` z pustym ciałem lub ciałem składającym się wyłącznie z `()`.
Usuń gałąź (pozwalając, aby obsłużył ją przypadek ogólny `_`) albo dodaj ciało.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Komentarz `TODO` / `FIXME` / `HACK` w kodzie produkcyjnym (tj. poza
`tests/` / `benches/`). Skonfiguruj poziom ważności lub wycisz dla
poszczególnych ścieżek poprzez `[lint.severity]` lub
`[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Wyrażenie `match` z pojedynczą gałęzią inną niż `_`. Zapis `if let` jest
krótszy i czytelniejszy.

```verum
// wywołuje regułę
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// preferowane
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Złożone wyrażenie (łańcuch wywołań metod, wywołanie generyczne) bez jawnej
adnotacji typu. Adnotacje uwidaczniają wywnioskowany typ dla czytających kod.

### `shadow-binding` — *info* {#shadow-binding-info}

Wiązanie `let` przesłania wiązanie z zewnętrznego zakresu. Wycisz
lokalnie za pomocą `@allow("shadow-binding")` lub dostosuj poziom ważności
w sekcji `[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // wywołuje regułę
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

Identyfikator nie odpowiada konwencji `[lint.naming]` projektu. Dla
poszczególnych konstrukcji: `fn`, `type`, `const`, `variant`, `field`, `module`,
`generic`. Rozpoznawane wartości:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # wyjątki FFI / konwencji
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // wywołuje regułę (fn musi być w snake_case)
type bad_type is Int;    // wywołuje regułę (type musi być w PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

Wiersz kodu źródłowego przekracza `[lint.style].max_line_length` znaków.
Zlicza *znaki* UTF-8, a nie bajty. Domyślnie 100; ustaw 0, aby wyłączyć.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

Ciało funkcji przekracza `[lint.style].max_fn_lines`. Długość jest obliczana
na podstawie zakresu źródłowego elementu — od słowa kluczowego `fn` do
zamykającego nawiasu klamrowego. Domyślnie 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

Funkcja deklaruje więcej parametrów niż `[lint.style].max_fn_params`.
Domyślnie 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Wyrażenie `match` ma więcej gałęzi niż `[lint.style].max_match_arms`.
Przechodzi po drzewie AST, więc zagnieżdżone wyrażenia `match` są sprawdzane
niezależnie. Domyślnie 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Publiczna funkcja lub typ nie posiada komentarza dokumentacyjnego `///`.
Detekcja skanuje wiersze źródłowe bezpośrednio powyżej elementu, pomijając puste
wiersze oraz atrybuty `@`, dopóki nie napotka `///` (wyciszone) albo czegokolwiek
innego (wywołuje regułę).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // wywołuje regułę

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // wyciszone
```

### `architecture-violation` — *error* {#architecture-violation-error}

Instrukcja `mount` przekracza granicę warstwy (nie znajduje się w
`allow_imports`) albo pasuje do jawnego zakazu. Domyślnie wyłączona; włącz
poprzez zadeklarowanie warstw i/lub zakazów:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Rozstrzyganie warstw: wygrywa najbardziej szczegółowe dopasowanie prefiksu
głównego segmentu. Rozstrzyganie zakazów: klucz taki jak `"core.crypto"`
obejmuje `core.crypto` oraz każdą zagnieżdżoną ścieżkę poniżej
(`core.crypto.sign`, …); działają także wzorce glob (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Metareguła obejmująca każdy wpis zdefiniowany przez użytkownika w
`[[lint.custom]]`, który używa bloku `[lint.custom.ast_match]` zamiast wzorca
wyrażenia regularnego `pattern`. Każda reguła użytkownika emituje diagnostykę
pod własną nazwą `name` i uczestniczy w standardowym przepływie poziomów
ważności (`[lint.severity]`, nadpisania dla poszczególnych plików, adnotacje
`@allow(...)` w kodzie źródłowym, filtr `--severity`).

Mechanizm dopasowania AST udostępnia cztery kształty — wyczerpujące pokrycie
wzorców, które zespoły najczęściej chcą wyrazić bez pisania własnego przebiegu
w Ruście:

| `kind` | Selektory | Uruchamia się na |
|--------|-----------|------------------|
| `method_call` | `method = "<name>"` | wywołaniach `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | wywołaniach swobodnych z kropkowaną ścieżką (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | elementach opatrzonych adnotacją `@attr` |
| `unsafe_block` | (brak) | każdym bloku `unsafe { … }` |

Praktyczny przykład:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

Reguły oparte na wzorcach AST są zdecydowanie bardziej precyzyjne niż reguły
wyrażeń regularnych — przechodzą po sparsowanym module za pomocą
`verum_ast.Visitor`, więc nie uruchomią się na tekście wewnątrz literałów
napisowych ani komentarzy. Pełny schemat opisano w sekcji
[`[[lint.custom]]` · Reguły oparte na wzorcach AST](/pl/docs/reference/lint-configuration#ast-pattern-rules).

## Reguły międzyplikowe {#cross-file-rules}

Te reguły działają na całym zebranym korpusie kodu, a nie na pojedynczym pliku
naraz. Uruchamiają się w fazie po agregacji, gdy zakończą się wszystkie
przebiegi dla pojedynczych plików, dzięki czemu widzą pełny graf instrukcji
`mount`, pełny zbiór symboli publicznych oraz źródło każdego pliku. Przydają
się do reguł wymagających widoku całego projektu: wykrywania cykli, wyszukiwania
martwego kodu oraz spójności publicznego API.

### `circular-import` — *error* {#circular-import-error}

Przeszukiwanie DFS po grafie `mount`; zgłasza każdy cykl jednokrotnie w jego
węźle wejściowym, podając cały łańcuch w komunikacie (`a → b → c → a`).
Uruchamia się wyłącznie na cyklach zawartych w całości wewnątrz korpusu —
`mount-cycle-via-stdlib` wykrywa trudniejszy wariant, w którym cykl przechodzi
przez reeksport w bibliotece standardowej.

```verum
// wywołuje regułę — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a zależy od b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // a b zależy od a — cykl
public fn from_b() { a.from_a(); }
```

Standardowa naprawa: wydziel współdzielone typy do trzeciego modułu liścia,
który oba moduły będą mogły zaimportować przez `mount`.

### `orphan-module` — *hint* {#orphan-module-hint}

Plik `.vr` w katalogu `src/`, którego nie importuje żaden inny plik. Pomija
konwencyjne punkty wejścia (`main.vr` / `lib.vr` / `mod.vr`) oraz każdy plik,
którego nazwa kropkowana ma prefiks już zaimportowany przez `mount` — `mount foo`
obejmuje `foo.bar` niejawnie.

### `dead-module` — *hint* {#dead-module-hint}

Plik nieosiągalny z żadnego punktu wejścia wzdłuż grafu `mount`. Różni się od
`orphan-module`: `orphan-module` oznacza *„nikt go nie importuje”*;
`dead-module` oznacza *„żaden łańcuch instrukcji mount od punktu wejścia do
niego nie prowadzi”* — plik może być zaimportowany i jednocześnie nieosiągalny,
gdy cały łańcuch jest martwy.

### `unused-public` — *hint* — włączana jawnie {#unused-public-hint-opt-in}

Symbol publiczny, którego nazwa nie występuje jako samodzielny identyfikator w
żadnym innym pliku. Heurystyka — kwalifikowane zmiany nazw oraz użycie
refleksyjne pozostają poza zakresem; domyślnie wyłączona, aby uniknąć
fałszywych zgłoszeń w projektach bibliotecznych, których odbiorcy znajdują się
poza przestrzenią roboczą. Włącz za pomocą:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Niepubliczny symbol bez wywołań we własnym pliku. Uzupełnia `unused-public`;
razem obejmują martwy kod po obu stronach granicy widoczności. Pomija
`main` / `init` / `_start` — punkty wejścia środowiska uruchomieniowego są
wywoływane z zewnątrz.

```verum
// wywołuje regułę — helper jest prywatny i nigdy nie jest wywoływany
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// wyciszone — main wywołuje helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Użyj `@allow("unused-private")` na deklaracji, gdy symbol jest celowo
zachowany do przyszłego użycia; reguła pozostanie cicha dla tego jednego
elementu bez wyłączania jej w całym pliku.

### `inconsistent-public-doc` — *hint* — włączana jawnie {#inconsistent-public-doc-hint-opt-in}

Moduł eksportuje K symboli publicznych, z czego M posiada komentarze
dokumentacyjne `///`. Reguła uruchamia się, gdy 0 < M < K — czyli w przypadku
niespójności. Przypadek „wszystko albo nic” jest pomijany (niektóre moduły
słusznie nie potrzebują dokumentacji; to decyzja użytkownika). Włącz za pomocą:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Plik z korpusu użytkownika importuje przez `mount` ścieżkę biblioteki
standardowej (`core.X` lub starszą `stdlib.X`), której pierwszy segment po
prefiksie pokrywa się z najwyższą przestrzenią nazw użytkownika. Wykrywa
cykl okrężny, który `circular-import` pomija, ponieważ biblioteka
standardowa jest z perspektywy lintera czarną skrzynką. Fałszywe alarmy są
rzadkie, ale możliwe — wycisz za pomocą `@allow("mount-cycle-via-stdlib")`,
gdy ścieżka jest uzasadnionym przekierowaniem do innej nazwy.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

Sygnatura symbolu publicznego wspomina `&unsafe` lub `unsafe fn`. Wykrywa
niezamierzony wyciek niebezpiecznej powierzchni na granicy publicznego API
projektu. Skanowanie sygnatury odbywa się na poziomie tekstu w źródle
deklaracji; odsetek fałszywych trafień jest niski, ponieważ te tokeny w
zasadzie nigdy nie występują w bezpiecznym kodzie.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Przebieg weryfikacji oparty na AST (`BoolEqInConjunctionPass` w pliku
`lint_engine.rs`), który oznacza sprawdzenia równości logicznej wewnątrz
koniunkcji logicznych (na przykład `flag == true && ...` lub
`a == false && ...`), gdzie bezpośredni predykat logiczny lub negacja są
czytelniejsze i unikają zbędnego kodowania SMT.

## Zestawienie poziomów ważności i kategorii {#severity-category-cross-reference}

| Reguła | Kat. | Domyślnie | Implementacja |
|--------|------|-----------|---------------|
| `missing-context-decl` | bezpieczeństwo | error | skanowanie tekstu |
| `deprecated-syntax` | styl | error | skanowanie tekstu + autopoprawka |
| `mutable-capture-in-spawn` | bezpieczeństwo | error | skanowanie tekstu |
| `empty-refinement-bound` | weryfikacja | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | weryfikacja | warn | skanowanie tekstu |
| `bool-eq-in-conjunction` | weryfikacja | warn | **AST** (lint_engine.rs) |
| `unused-import` | styl | warn | skanowanie tekstu |
| `missing-error-context` | bezpieczeństwo | warn | skanowanie tekstu |
| `large-copy` | wydajność | warn | skanowanie tekstu |
| `unused-result` | bezpieczeństwo | warn | skanowanie tekstu |
| `missing-cleanup` | bezpieczeństwo | warn | skanowanie tekstu |
| `unbounded-channel` | wydajność | warn | skanowanie tekstu |
| `missing-timeout` | bezpieczeństwo | warn | skanowanie tekstu |
| `redundant-clone` | wydajność | warn | skanowanie tekstu |
| `empty-match-arm` | styl | warn | skanowanie tekstu |
| `todo-in-code` | styl | warn | skanowanie tekstu |
| `unsafe-ref-in-public` | bezpieczeństwo | warn | skanowanie tekstu |
| `cbgr-hotspot` | wydajność | info | skanowanie tekstu |
| `single-variant-match` | styl | hint | skanowanie tekstu |
| `missing-type-annotation` | styl | hint | skanowanie tekstu |
| `redundant-refinement` | weryfikacja | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | weryfikacja | warn | **AST**  |
| `verify-implied-by-refinement` | weryfikacja | warn | **AST**  |
| `public-must-have-verify` | weryfikacja | hint | **AST**  |
| `unsafe-without-capability` | bezpieczeństwo | warn | **AST**  |
| `ffi-without-capability` | bezpieczeństwo | warn | **AST**  |
| `forbidden-context` | bezpieczeństwo | error | **AST**  |
| `architecture-violation` | styl | error | **AST**  |
| `cbgr-budget-exceeded` | wydajność | warn | **AST**  |
| `naming-convention` | styl | warn | **AST**  |
| `max-line-length` | styl | hint | **AST**  |
| `max-fn-lines` | styl | hint | **AST**  |
| `max-fn-params` | styl | hint | **AST**  |
| `max-match-arms` | styl | hint | **AST**  |
| `public-must-have-doc` | styl | hint | **AST**  |
| `circular-import` | styl | error | **AST** (korpus) |
| `orphan-module` | styl | hint | **AST** (korpus) |
| `unused-public` | styl | hint | **AST** (korpus, włączana jawnie) |
| `unused-private` | styl | hint | **AST** (korpus) |
| `dead-module` | styl | hint | **AST** (korpus) |
| `inconsistent-public-doc` | styl | hint | **AST** (korpus, włączana jawnie) |
| `mount-cycle-via-stdlib` | styl | warn | **AST** (korpus) |
| `pub-exports-unsafe` | bezpieczeństwo | warn | skanowanie tekstu |
| `parse-error` | bezpieczeństwo | error | metareguła parsera |
| `custom-ast-rule` | styl | warn | **AST** (reguła użytkownika) |
| `shadow-binding` | styl | info | skanowanie tekstu |

Reguły oparte na AST (zbudowane na `verum_ast.Visitor`) nie dają fałszywych
alarmów w swoim zakresie — `redundant-refinement` nie da się zmylić przez
`{ true }` wewnątrz literału napisowego ani komentarza, tak jak mogłaby zostać
zmylona reguła skanująca tekst. Oba silniki wzajemnie się uzupełniają: reguły
AST czytają *strukturę*, reguły skanujące tekst czytają *napisy*, a każdy z
nich jest właściwym narzędziem dla określonego rodzaju dowodów.

## Wewnętrzne rodziny reguł kompilatora {#compiler-internal-lint-families}

Powyższe samodzielne reguły `verum lint` używają identyfikatorów w formacie
**kebab-case** i są wypisywane przez `verum lint --list-rules`. Osobny zestaw
wewnętrznych reguł kompilatora (zdefiniowanych w `verum_compiler::lint`)
uruchamia się podczas kompilacji (`verum build`), wykrywając rozbieżności
w podsystemach funkcji wbudowanych (`@intrinsic`), etapowej metaprogramacji
(`staged-meta`) oraz biblioteki standardowej. Używają one identyfikatorów w
formacie **snake_case** oraz kodów `Wxxxx` / `Exxxx` z trzech zakresów:

* `09xx` — diagnostyka wywołań wbudowanych (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — diagnostyka ewaluacji etapowej metaprogramacji (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — zagrożenia API biblioteki standardowej (`W0505` / `E0500`).

W poleceniu `verum build` flagi `-D <name>`, `-W <name>`, `-A <name>` oraz
`-F <name>` konfigurują reguły budowania akceptowane przez
`verum_compiler::lint::LintConfig` (wszystkie reguły `intrinsic_*` /
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, `doc_integrity`
oraz `warnings`). Te wewnętrzne rodziny kompilatora są odrębne od katalogu
`verum lint` i nie pojawiają się w `verum lint --list-rules`.

### `intrinsic_*` — diagnostyka wywołań wbudowanych (`@intrinsic`) {#intrinsic-intrinsic-call-diagnostics}

Uruchamia się, gdy funkcja opatrzona adnotacją `@intrinsic("name")` jest
przywoływana w sposób niezgodny z kształtem w rejestrze.

| Reguła                       | Domyślnie | Kod ostrz. / błędu | Uruchamia się na                                                                    |
|------------------------------|-----------|--------------------|-------------------------------------------------------------------------------------|
| `missing_intrinsic`          | warn      | `W0901` / `E0901`  | Odwołanie do `@intrinsic("name")`, którego wpis w rejestrze nie istnieje.           |
| `intrinsic_arg_count`        | error     | `W0900` / `E0902`  | Nieprawidłowa liczba argumentów w miejscu wywołania zarejestrowanej funkcji wbudowanej. |
| `intrinsic_arg_type`         | error     | `W0900` / `E0903`  | Nieprawidłowy typ argumentu — kontrola typów odrzuciła kształt wywołania.           |
| `intrinsic_protocol_bound`   | error     | `W0900` / `E0904`  | Typ argumentu nie spełnia ograniczenia protokołu funkcji wbudowanej (np. `Add` dla `+`). |
| `intrinsic_platform`         | error     | `W0900` / `E0905`  | Funkcja wbudowana nie jest dostępna na bieżącej platformie docelowej.               |
| `intrinsic_const_eval`       | error     | `W0900` / `E0906`  | Wywołanie funkcji wbudowanej ewaluowane w `@const` rozbiegło się lub zwróciło typowany błąd. |
| `intrinsic_deprecated`       | warn      | `W0902` / `E0900`  | Odwołanie do zarejestrowanej, lecz przestarzałej funkcji wbudowanej; sugeruje zamiennik. |
| `intrinsic_unstable`         | warn      | `W0903` / `E0900`  | Odwołanie do niestabilnej funkcji wbudowanej; podniesienie do zezwolenia wyłącza ostrzeżenie. |

### Diagnostyka etapowej metaprogramacji {#staged-meta-diagnostics}

Uruchamia się z poziomu ewaluatora etapowej metaprogramacji (przebiegi
ewaluacji `meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg`), gdy
naruszona zostaje dyscyplina etapów.

| Reguła                  | Domyślnie | Kod ostrz. / błędu | Uruchamia się na                                                                             |
|-------------------------|-----------|--------------------|----------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error     | `W1000` / `E1001`  | `quote { ... }` w funkcji `meta` / `meta(N)` generuje kod dla niewłaściwego etapu (Etap N musi generować Etap N−1). |
| `cross_stage_call`      | error     | `W1000` / `E1002`  | Funkcja `meta` wyższego etapu bezpośrednio wywołuje funkcję niższego etapu zamiast generować kod ją wywołujący. |
| `stage_overflow`        | error     | `W1000` / `E1003`  | Funkcja deklaruje etap przekraczający `max_stage_level` skonfigurowane w `Verum.toml`.       |
| `cyclic_stage`          | error     | `W1000` / `E1004`  | Graf wywołań etapowych między funkcjami `meta` zawiera cykl (nie zatrzymałby się w czasie kompilacji). |
| `invalid_stage_escape`  | error     | `W1000` / `E1005`  | Ucieczka etapu `$(stage N){ expr }` (lub `lift(expr)`) wskazuje nieprawidłowy lub niezwiązany etap. |
| `unused_stage`          | warn      | `W1001` / `E1000`  | Funkcja `meta(N)` została zdefiniowana, ale nigdy nie jest wywoływana podczas kompilacji.    |
| `stage_downgrade`       | warn      | `W1002` / `E1000`  | Funkcja `meta(N)` generuje kod wyłącznie dla Etapu N−2 lub niższego i może zostać obniżona do niższego etapu. |

### Zagrożenia API biblioteki standardowej {#stdlib-api-hazards}

| Reguła            | Domyślnie | Kod ostrz. / błędu | Uruchamia się na                                                                                |
|-------------------|-----------|--------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn      | `W0505` / `E0500`  | Użyto `Map.get(key)` tam, gdzie zalecanym idiomem jest `Map.get_or(key, default)` lub dopasowanie wzorca na zwracanym `Maybe`. |

## Jak kontrolować ważność reguł {#how-to-control-rule-severity}

Trzy sposoby, od najdokładniejszego do najogólniejszego:

```toml
# 1. Dla pojedynczej reguły, po nazwie (najprecyzyjniej)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Przez preset
[lint]
extends = "strict"           # podnosi ostrzeżenia safety/verification do błędów

# 3. Przez kategorię — niejawnie poprzez powyższą tabelę presetów.
```

Dodatkowo kontrola w miejscu wywołania wewnątrz samego kodu źródłowego —
nazwy reguł w formacie kebab-case muszą być ujęte w cudzysłów jako literały
napisowe (bez cudzysłowu `unused-import` parsuje się jako odejmowanie). W
razie nakładania się zakresów wygrywa najbardziej szczegółowy zakres źródłowy,
a `@allow` wycisza pasującą diagnostykę zanim zostanie sprawdzony poziom
ważności w konfiguracji:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* przywraca surowsze sprawdzanie dla tego typu */ };
```

Nazwa reguły przekazywana do `@allow` / `@deny` / `@warn` to ten sam
identyfikator w formacie kebab-case, który wyświetla `verum lint --list-rules`.

## Zobacz także {#see-also}

- **[Dokumentacja → Konfiguracja lintera](/pl/docs/reference/lint-configuration)** — pełny schemat.
- **[Dokumentacja → Polecenia CLI → `verum lint`](/pl/docs/reference/cli-commands#verum-lint)** — flagi.
- **[Dokumentacja → Rejestr atrybutów](/pl/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
