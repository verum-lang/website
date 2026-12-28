---
sidebar_position: 11
title: Konfiguracja lintera
description: "Dokumentacja Verum: Konfiguracja lintera."
locale: "pl"
canonicalId: "reference/lint-configuration"
canonicalSha256: "a2fb7a680f9c3c5e"
slug: "/pl/docs/reference/lint-configuration"
---

# Konfiguracja `[lint]` {#lint-configuration}

`verum lint` odczytuje swoją politykę z bloku `[lint]` w pliku `verum.toml`
lub — jeśli wolisz zachować manifest w czystości — z dedykowanego pliku
`.verum/lint.toml`. Schemat odzwierciedla pozostałą część manifestu
(`[verify]`, `[linker]`, `[codegen]`), dzięki czemu jego opanowanie przychodzi naturalnie,
gdy tylko skonfigurowałeś cokolwiek innego w Verum.

Tym, co odróżnia ten linter od narzędzi, z których korzystałeś wcześniej, jest fakt, że jego
reguły są **świadome języka** w sposób niedostępny dla ogólnego wizytatora AST:

- **Świadome uściśleń** — reguły potrafią odczytywać kształty predykatów
  (`Int{ x > 0 }`) i reagować na nadmiarowe lub brakujące ograniczenia.
- **Świadome uprawnień** — reguły `[lint.capability_policy]` są skonfigurowane
  pod kątem jawnych adnotacji uprawnień (uwaga: `@cap(...)` nie jest obecnie
  zarejestrowany w walidatorze atrybutów i emituje `W0400`; zobacz
  [rejestr atrybutów](/pl/docs/reference/attribute-registry)).
- **Świadome kontekstów** — klauzula `using [Database, Logger]` stanowi
  pierwszoklasowe dane wejściowe dla reguł.
- **Świadome poziomów CBGR** — zarządzane `&` (~15 ns) względem `&checked` (0 ns)
  względem `&unsafe` pojawia się w diagnostyce, a reguły budżetowe
  egzekwują limity kosztu dla poszczególnych modułów.

Poniższa dokumentacja opisuje pełny schemat konfiguracji `verum lint`.

## Szybki start {#quick-start}

Wartości domyślne są rozsądne — projekt bez bloku `[lint]` korzysta z
predefiniowanego zestawu `recommended`. Aby dostosować konfigurację:

```toml
# verum.toml
[lint]
extends = "recommended"           # lub "minimal" | "strict" | "relaxed"

# dostosowanie ważności dla poszczególnych reguł
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# parametry specyficzne dla reguł
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# nadpisania dla poszczególnych plików
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

To wszystko. Pozostałe sekcje prezentują wszystkie dostępne opcje.

### Wykonywalny przykład wolny od ostrzeżeń lintera {#runnable-lint-clean-example}

Zapisz poniższy plik i uruchom `verum lint` wraz z `verum run`, aby potwierdzić, że typy uściślające, pożyczone parametry oraz jawne asercje przechodzą bez uwag w zestawach predefiniowanych `recommended` i `strict`:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## Najwyższy poziom `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # zestaw bazowy (§ Zestawy predefiniowane)
disabled = []                     # reguły do wyciszenia (synonim: severity = "off")
denied   = ["deprecated-syntax"]  # reguły wymuszane jako error
allowed  = []                     # reguły wyciszone (konwencja "allow")
warned   = []                     # reguły wymuszane jako warn
```

| Klucz | Typ | Domyślnie | Znaczenie |
|-------|-----|-----------|-----------|
| `extends` | string | `"recommended"` | Wbudowany zestaw predefiniowany do dziedziczenia. Zobacz [§ Zestawy predefiniowane](#presets). |
| `disabled` | lista napisów | `[]` | Reguły do całkowitego wyłączenia. Ten sam efekt co `severity.<rule> = "off"`. |
| `denied` | lista napisów | `[]` | Wymusza poziom ważności `error`. |
| `warned` | lista napisów | `[]` | Wymusza poziom ważności `warn`. |
| `allowed` | lista napisów | `[]` | Wyciszenie (synonim dla `disabled`; konwencja libtest). |

## Ważność dla poszczególnych reguł {#per-rule-severity}

Nadpisz domyślny poziom reguły bez jej wyłączania:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # równoważne disabled = ["todo-in-code"]
```

Akceptowane wartości: `error | warn | info | hint | off`.

Uruchom `verum lint --validate-config`, aby zweryfikować przywołane nazwy reguł,
zestawy predefiniowane lub grupy `extends` oraz wartości logiczne polityki dokumentacji.

## Konfiguracja dla poszczególnych reguł {#per-rule-configuration}

Tabele specyficzne dla poszczególnych reguł znajdują się pod `[lint.rules.<rule_name>]`.
Obecnie silnik odczytuje trzy tabele konfiguracji dla poszczególnych reguł:

```toml
[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.rules.documentation-policy]
public_must_have_doc = true
```

`LintConfig::rule_config` deserializuje tabele poszczególnych reguł w sposób
permisywny za pomocą domyślnych wartości `serde::Deserialize`; nieznane klucze
wewnątrz tabeli reguły są ignorowane, a nie odrzucane.

## Nadpisania dla poszczególnych plików {#per-file-overrides}

Dopasowanie glob (lub podciągu) względem ścieżki względnej:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Każde nadpisanie akceptuje klucze `allow`, `deny`, `warn` oraz `disable`.

## Profile {#profiles}

Nazwane profile wybiera się za pomocą `verum lint --profile <name>` (lub
zmiennej środowiskowej `VERUM_LINT_PROFILE`). Profile domyślnie dziedziczą konfigurację i
nadpisują `extends`, listy ważności oraz ważności dla poszczególnych reguł:

```toml
[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]

[lint.profiles.dev]
extends = "recommended"

[lint.profiles.legacy]
extends  = "relaxed"
disabled = ["public-must-have-doc"]
```

Odzwierciedla to strukturę `[verify.profiles.<name>]`. Podczas wywoływania
`verum lint` w CI przekazuj flagi CLI, takie jak `--deny-warnings` lub
`--format sarif`.

## Architektura / warstwowanie {#architecture-layering}

Warstwowanie oraz listy zakazów zamieniają ograniczenia importu modułów w
reguły egzekwowane automatycznie:

```toml
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# świadome kierunku: "X nie może importować z Y"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Rozwiązywanie: każde `mount X.Y.Z` jest dopasowywane do reguł
warstwy pliku importującego oraz wszelkich jawnych zakazów. Naruszenia objawiają się jako
trafienia lintera `architecture-violation`.

## Konwencje nazewnictwa {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # typy FFI odpowiadają konwencji obcej
```

Rozpoznawane wartości: `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`.
Nierozpoznane wartości powodują błędy ładowania konfiguracji.

## Bloki polityk unikalne dla Verum {#verum-unique-policy-blocks}

Te bloki stanowią kluczową zaletę lintera — żaden inny język ich nie
posiada, ponieważ żaden inny język nie udostępnia typów uściślających, systemu
kontekstów, uprawnień oraz warstwowego modelu pamięci na poziomie typów.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # funkcje publiczne: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # parametry uściślone implikują @verify
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Przyszłościowy status atrybutu @cap(...)"}
Poniższe klucze schematu `[lint.capability_policy]` są parsowane w `verum.toml`,
jednak `@cap(...)` nie jest jeszcze zarejestrowany w walidatorze atrybutów
kompilatora (użycie `@cap(...)` obecnie emituje `W0400`; zobacz
[Dokumentacja → Rejestr atrybutów](/pl/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ deklaracja @cap
require_cap_for_ffi      = true
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Klucze `forbid`, `allow`, `forbid_all` odzwierciedlają jawne listy w stylu
VPN. Rozwiązywanie następuje zgodnie z pierwszeństwem wzorców glob sekcji manifestu
(bardziej szczegółowa ścieżka wygrywa).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ wymagane &checked / &unsafe
```

Odczytywane przez `cbgr-budget-exceeded`. Gdy poprzez `measurements`
skonfigurowany jest prawidłowy plik profilu, reguła porównuje zapisaną wartość
`deref_ns_p99` z budżetem; w przeciwnym razie wraca do statycznego
oszacowania 15 ns na dereferencję.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # public fn ⇒ wymagane @verify(...)
```

## Polityka dokumentacji {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
```

## Polityka stylu wykraczająca poza nazewnictwo {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
```

## Polityka ważności / wyjścia / poprawek {#severity-output-fix-policy}

Format wyjścia, aplikowanie autopoprawek, progi ważności oraz promocja
ostrzeżeń do błędów są sterowane flagami CLI polecenia `verum lint` zamiast
oddzielnych tabel manifestu `[lint.policy]` lub `[lint.output]`:

- `--fix` — aplikuje autopoprawki dla reguł dostarczających ustrukturyzowane edycje.
- `--format pretty|human|json|sarif|github-actions|tap` — wybiera format wyjścia.
- `--severity error|warn|info|hint` — minimalny raportowany poziom ważności.
- `--deny-warnings` / `--max-warnings <N>` — kończy bieg CI błędem przy ostrzeżeniach.
- `--color auto|always|never` (lub `NO_COLOR=1`) — steruje kolorowaniem terminala.

## Schematy wyjścia {#output-schemas}

Każdy format `--format` wytwarza stabilny, udokumentowany strumień — skrypty CI
oraz pulpity nawigacyjne mogą polegać na tym, że jego struktura nie ulegnie zmianie w
wydaniach poprawkowych (patch releases).

### `--format human` — diagnostyka z podkreśleniem zakresu {#format-human-span-underlined-diagnostics}

Format rozpoznawalny dla każdego programisty Rust / Python / JS: kod reguły
w nawiasach kwadratowych, ścieżka pliku z `--> `, błędny wiersz kodu źródłowego,
podkreślenie daszkami w kolumnie, na którą wskazuje problem, oraz wiersz pomocy,
gdy reguła dostarcza sugestię. Dla `Box::new(5)` diagnostyka alokacji
pojawia się w kolumnie 13. Druga diagnostyka wskazuje na
separator `::` w kolumnie 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

Długość podkreślenia daszkami przechodzi przez token przypominający identyfikator, zaczynając od
wskazanej kolumny, i jest ograniczona do 80 znaków, tak aby nadmiernie długi wiersz nigdy
nie zalał ekranu. Kolorowanie ANSI dodawane jest przez istniejącą ścieżkę
uwzględniającą `--color`; ustawienie `NO_COLOR=1` generuje tę samą
diagnostykę w wersji monochromatycznej — przydatne w logach CI usuwających kody ANSI.

Ten format jest zalecanym wyborem domyślnym dla czytelników. Format
`pretty` pozostaje dostępny (i jest wartością domyślną)
dla zachowania kompatybilności z istniejącymi skryptami parsującymi jego wyjście.

### `--format json` — JSON rozdzielany znakami nowej linii {#format-json-newline-delimited-json}

Jeden problem na wiersz. Każdy wiersz zawiera `schema_version`, dzięki czemu
konsument może upewnić się przed parsowaniem pól, że rozumie dany format.
Dodawanie nowych pól nie łamie kompatybilności; zmiana nazw lub usunięcie pól
podbija numer wersji. Poniższa diagnostyka alokacji została sformatowana dla czytelności.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Pole | Typ | Uwagi |
|------|-----|-------|
| `event` | string | Zawsze `"lint"` dla wierszy diagnostycznych |
| `schema_version` | integer | `1` |
| `rule` | string | Nazwa reguły w notacji kebab-case |
| `level` | string | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | string | Ścieżka względna wobec katalogu wywołania |
| `line` | integer | Indeksowana od 1 |
| `column` | integer | Indeksowana od 1 |
| `message` | string | Czytelne dla człowieka podsumowanie |
| `fixable` | boolean | `true`, gdy `--fix` potrafi naprawić ten problem |
| `suggestion` | string | Tekst zastępczy / wskazówka. Obecne, gdy `fixable` wynosi `true`; może również pojawiać się przy nienaprawialnych problemach jako wskazówka do ręcznego działania |
| `fix.edits` | array | Ustrukturyzowane edycje w stylu LSP, gdy dostępna jest autopoprawka. Obecne wyłącznie w problemach z `fixable`, które mają precyzyjne zastąpienie. Każdy element: `{start_line, start_column, end_line, end_column, new_text}`, wszystkie indeksowane od 1. Dodanie tego pola nie łamie kompatybilności — `schema_version` pozostaje na poziomie 1; konsumenci nierozumiejący `fix` je ignorują |

#### Strumieniowanie i kolejność {#streaming-ordering}

`--format json` działa w **trybie strumieniowym**, gdy uruchomienie nie używa
ani `--baseline` (odczytu lub `--write-baseline`), ani `--fix`.
Diagnostyki są opróżniane na standardowe wyjście (stdout) natychmiast po zakończeniu fazy dla każdego pliku,
a wyniki międzyplikowe emitowane są na końcu fazy międzyplikowej. Czas do pierwszego bajtu
spada z „opóźnienia całego korpusu” do „opóźnienia pojedynczego pliku” — co jest przydatne dla konsumentów IDE / CI,
którzy chcą wyświetlać pierwsze problemy, podczas gdy późniejsze pliki są jeszcze analizowane.

Konsekwencja: **kolejność nie jest posortowana według plików**. Kolejność strumieniowania
podąża za kończeniem pracy wątków roboczych, co jest niedeterministyczne
przy równoległości rayon. Stabilną w ramach schematu tożsamością
diagnostyki jest `(rule, file, line, column)` — konsumenci potrzebujący
posortowanej listy powinni sortować wynikowo po tych kluczach.

Gdy aktywna jest którakolwiek z opcji `--baseline` / `--write-baseline` / `--fix`,
narzędzie wraca do ścieżki niestrumieniowej: każda diagnostyka jest buforowana, sortowana,
filtrowana i emitowana jako pojedynczy blok. Schemat i zestaw pól są identyczne; zmienia się wyłącznie kolejność.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Jeden dokument JSON na uruchomienie, zgodny ze schematem OASIS SARIF 2.1.0.
Używany przez GitHub Code Scanning, Azure DevOps oraz większość
agregatorów analizy statycznej. Słownik poziomów mapuje się następująco:

| Poziom Verum | Poziom SARIF |
|--------------|--------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (pominięty) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13`, a następnie plan `1..N` oraz jeden wiersz `ok` /
`not ok` dla każdego problemu. Błędy i ostrzeżenia emitują `not ok`; komunikaty info
oraz hint emitują `ok ... # SKIP info`, aby rygorystyczni konsumenci TAP nie
przerywali pracy na problemach nieblokujących. Każdy wiersz `not ok` zawiera blok
diagnostyczny YAML z polami rule, level, file, line i column.

### `--format github-actions` {#format-github-actions}

Jeden wiersz adnotacji przepływu pracy na problem:
`::error file=path,line=N,col=M,title=<rule><message>`. Znaki nowej linii
w wiadomości są kodowane jako `%0A`, aby wielowierszowe wiadomości przetrwały
wierszowy parser adnotacji serwisu GitHub.

## Atrybuty w kodzie źródłowym {#in-source-attributes}

Nadpisanie dla jednego elementu bez dotykania pliku `verum.toml`. Nazwy reguł
w notacji kebab-case muszą być ujęte w cudzysłów jako literały znakowe (bez
cudzysłowu `unused-import` parsuje się jako odejmowanie `unused - import`):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

Opcjonalny argument `reason = "..."` dokumentuje, *dlaczego* reguła lintera
została wyciszona dla recenzentów czytających kod źródłowy.

Zakres atrybutu:

- na `fn` → obejmuje zakres źródłowy funkcji
- na `type` → obejmuje zakres źródłowy deklaracji typu
- na `theorem`, `lemma`, `corollary` lub `axiom` → obejmuje zakres źródłowy tej deklaracji
- na poziomie modułu (pliku) → obejmuje każdy wiersz w pliku

## Wycofywanie reguł i migracja {#rule-deprecations-migration}

Gdy nazwa reguły ulega zmianie (lub reguła jest przeznaczona do usunięcia), nie
znika natychmiast — to zepsułoby każdą konfigurację, która się do niej
odwołuje. Zamiast tego reguła przechodzi w stan *Deprecated* (wycofana): nie
emituje już własnych diagnostyk, ale odwołania do niej
(`[lint.severity]`, `@allow / @deny / @warn`, flagi CLI) nadal
działają przez jedno wydanie drugorzędne (minor release) i emitują podpowiedź wskazującą
zamiennik.

Cykl wycofywania:

1. **Oznaczenie jako wycofana.** Reguła trafia do mapy pomocniczej `DEPRECATED_RULES`
   z polami `since: "<version>"` oraz `replacement: Some(...)`.
   `--list-rules` opatruje ją adnotacją: `[DEPRECATED — use new-name]`.
2. **Okres przejściowy jednego wydania.** W tym oknie działają obie nazwy;
   wyciszenia starej reguły nadal stosują się do zgłoszeń nowej.
3. **Usunięcie.** Kolejne wydanie drugorzędne usuwa wpis zarówno z
   katalogu, jak i z mapy reguł wycofanych. Konfiguracje wciąż
   odwołujące się do starej nazwy nie przechodzą `--validate-config`.

Lista reguł wycofanych pozostaje pusta do czasu, aż reguły zostaną przemianowane lub
wycofane w ramach tego procesu.

## Grupy reguł lintera {#lint-groups}

`extends` akceptuje cztery wbudowane zestawy predefiniowane *oraz* identyfikatory `verum::<group>`
dla opcjonalnych rodzin reguł. Użyj grupy, gdy chcesz włączyć nazwany
zestaw reguł bez wymieniania każdej nazwy z osobna w
`[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Dostępne grupy:

| Grupa | Członkowie |
|-------|------------|
| `verum::correctness` | każda reguła poziomu error. Absolutne minimum wykrywające rzeczywiste błędy. |
| `verum::strict` | każda reguła bezpieczeństwa i weryfikacji oraz każda reguła poziomu error. Poziom CI. |
| `verum::pedantic` | każda reguła poziomu hint. Tryb refaktoryzacji bazy kodu. |
| `verum::nursery` | reguły eksperymentalne (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Domyślnie wyłączone w każdym innym zestawie. |
| `verum::deprecated` | reguły przeznaczone do usunięcia; pusta, gdy żadna reguła nie jest wycofana. |

Uruchom `verum lint --list-groups`, aby wypisać każdą grupę wraz z jej
aktualnymi regułami członkowskimi — rejestr jest źródłem prawdy, więc
to polecenie jest zawsze zgodne z tym, co faktycznie stosuje plik binarny.

## Własne reguły {#custom-rules}

Dwa warianty: reguły **wzorców podciągów** (szybkie skanowanie tekstu na poziomie wiersza
z użyciem dopasowania dosłownych podciągów przez `line.contains`) oraz reguły **wzorców AST**
(świadome AST, znacznie bardziej precyzyjne — przechodzą po sparsowanym
module, dzięki czemu nie wywołują się na podciągach wewnątrz literałów napisowych ani
komentarzy). Reguła dostarcza dokładnie jedno z pól: `pattern` albo
`[lint.custom.ast_match]`.

### Reguły wzorców {#regex-rules}

```toml
[[lint.custom]]
name        = "no-raw-todo"
pattern     = "TODO:"
message     = "TODO must reference an issue: TODO(#XXXX)"
level       = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
suggestion  = "TODO(#XXXX):"   # opcjonalna ręczna wskazówka
```

Zarówno `pattern`, jak i `paths`/`exclude` używają dopasowania dosłownych
podciągów (`line.contains(&rule.pattern)` oraz `path.contains(p)`), a nie
wyrażeń regularnych PCRE ani wzorców glob powłoki.

### Reguły wzorców AST {#ast-pattern-rules}

```toml
# 1. Dopasowanie wywołania metody: dowolne wywołanie `.method(...)`.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Dopasowanie wywołania wolnego: ścieżka wywoływanego elementu rozdzielona kropkami.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Dopasowanie atrybutu: dowolny element z tym @attribute.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Dopasowanie bloku unsafe: dowolny blok `unsafe { ... }`.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Cztery wartości `kind` wyczerpująco pokrywają kształty AST potrzebne większości
zespołów — wywołania metod, wywołania wolne, sprawdzanie atrybutów oraz bloki `unsafe`.
Każda reguła przechodzi przez sparsowany moduł za pomocą `verum_ast.Visitor`
i emituje diagnostyki pod swoją nazwą `name`, dzięki czemu ten sam mechanizm `[lint.severity]`,
nadpisań dla poszczególnych plików, atrybutów `@allow(...)` oraz filtra `--severity`,
którego używają reguły wbudowane, stosuje się jednolicie do reguł użytkownika.

| Pole | Wymagane | Znaczenie |
|------|----------|-----------|
| `name` | tak | nazwa reguły (kebab-case, bez konfliktów z regułami wbudowanymi) |
| `pattern` | jedno z pattern / ast_match | dosłowny podciąg dopasowywany w każdym wierszu źródłowym (`line.contains`) |
| `ast_match.kind` | jedno z pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | dla `method_call` | nazwa metody (np. `"unwrap"`); puste dopasowuje dowolną metodę |
| `ast_match.path` | dla `call` | ścieżka wywoływanego elementu rozdzielona kropkami (np. `"core.unsafe.from_raw"`); puste dopasowuje dowolne wywołanie wolne |
| `ast_match.name` | dla `attribute` | nazwa atrybutu bez `@` (np. `"deprecated"`) |
| `message` / `description` | tak | treść do wyświetlenia |
| `level` / `severity` | nie | `error \| warn \| info \| hint`; domyślnie `warn` |
| `paths` | nie | włączenia podciągów ścieżki (`path.contains`) |
| `exclude` | nie | wykluczenia podciągów ścieżki (`path.contains`) |
| `suggestion` | nie | opcjonalny tekst wskazówki wyświetlany obok diagnostyki |

## Zestawy predefiniowane {#presets}

Wbudowane wartości dla `extends`. Każdy zestaw predefiniowany wypełnia mapę ważności z
poniższej tabeli; jawne wpisy `[lint.severity]` zawsze mają pierwszeństwo przed
wyborami zestawu, więc `extends = "strict"` oraz
`severity.deprecated-syntax = "warn"` utrzymują tryb strict wszędzie z wyjątkiem
tej jednej reguły.

| Zestaw predefiniowany | Zachowanie |
|-----------------------|------------|
| `minimal` | Tylko reguły poziomu `Error` pozostają jako error; wszystko inne otrzymuje `Off`. Przydatne podczas przenoszenia starszego kodu do Verum bez zalewu ostrzeżeń. |
| `recommended` *(domyślny)* | Każda reguła zachowuje swój wbudowany poziom. Domyślne zachowanie, gdy nie ustawiono żadnego zestawu. |
| `strict` | Każdy błąd pozostaje błędem; ostrzeżenia **Safety** (bezpieczeństwo) i **Verification** (weryfikacja) są *promowane do błędów*; wszystko inne zachowuje swój poziom. Poziom CI. |
| `relaxed` | Błędy pozostają błędami; ostrzeżenia → info; info → hint. Przydatne jako „tryb sugestii” wyłącznie dla IDE bez przerywania budowania. |

Tabela pokazuje, jak zestawy predefiniowane wpływają na popularne reguły. Użyj `verum lint --list-rules`,
aby zobaczyć pełny katalog.

| Reguła | kategoria | domyślna | minimal | recommended | strict | relaxed |
|--------|-----------|----------|---------|-------------|--------|---------|
| `missing-context-decl` | bezpieczeństwo | error | error | error | error | error |
| `deprecated-syntax` | styl | error | error | error | error | error |
| `mutable-capture-in-spawn` | bezpieczeństwo | error | error | error | error | error |
| `empty-refinement-bound` | weryfikacja | error | error | error | error | error |
| `unchecked-refinement` | weryfikacja | warn | off | warn | error | info |
| `unused-import` | styl | warn | off | warn | warn | info |
| `missing-error-context` | bezpieczeństwo | warn | off | warn | error | info |
| `large-copy` | wydajność | warn | off | warn | warn | info |
| `unused-result` | bezpieczeństwo | warn | off | warn | error | info |
| `missing-cleanup` | bezpieczeństwo | warn | off | warn | error | info |
| `unbounded-channel` | wydajność | warn | off | warn | warn | info |
| `missing-timeout` | bezpieczeństwo | warn | off | warn | error | info |
| `redundant-clone` | wydajność | warn | off | warn | warn | info |
| `empty-match-arm` | styl | warn | off | warn | warn | info |
| `todo-in-code` | styl | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | bezpieczeństwo | warn | off | warn | error | info |
| `cbgr-hotspot` | wydajność | info | off | info | info | hint |
| `single-variant-match` | styl | hint | off | hint | hint | hint |
| `missing-type-annotation` | styl | hint | off | hint | hint | hint |
| `redundant-refinement` | weryfikacja | hint | off | hint | hint | hint |
| `shadow-binding` | styl | info | off | info | info | hint |

Implementacja: zobacz `LintPreset.level_for` w
module `lint`.

## Stos pierwszeństwa {#precedence-stack}

Gdy `verum lint` ustala efektywną ważność dla `(rule, file, item)`,
stosuje reguły w następującej kolejności — najwyższy priorytet jako pierwszy:

1. **Atrybuty w kodzie źródłowym** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` na elemencie lub otaczającym pliku (wygrywa najmniejszy
   pasujący zakres wierszy). `@allow` odrzuca pasujące diagnostyki przed
   sprawdzeniem ważności w konfiguracji; `@deny` i `@warn` ustawiają poziom
   diagnostyki elementu, chyba że zostaną nadpisane wpisem konfiguracji pliku
   lub reguły.
2. **Aktywny profil** — wybrany przez `--profile <name>` lub
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), scalany na wierzchu
   konfiguracji bazowej.
3. **Nadpisanie dla pliku** — `[lint.per_file_overrides]` (wygrywa najdłuższy
   pasujący wzorzec glob).
4. **Ważność dla reguły** — `[lint.severity]`.
5. **Listy allow / deny / warn / disable** — najwyższy poziom `[lint]`
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Dziedziczony zestaw predefiniowany lub grupa** — `recommended` / `strict` /
   `minimal` / `relaxed` lub `verum::<group>`.
7. **Wbudowana wartość domyślna** — wewnętrzny poziom reguły.

Puste lub nieustawione wpisy przechodzą dalej. Jawne `off` (lub `allow` /
`disable`) wycisza regułę na tej warstwie. Po rozstrzygnięciu ważności dla
poszczególnych reguł zastosowanie mają opcje uruchomieniowe CLI: `--severity
<level>` filtruje wyjście do diagnostyk na tym progu lub wyższym, `--baseline`
wycisza problemy ujęte w punkcie bazowym, a `--deny-warnings` / `--max-warnings
<N>` sterują kodem wyjścia.

## Interfejs CLI {#cli-surface}

Poza `--fix` i `--deny-warnings`:

```bash
verum lint --profile ci                  # aktywny profil
verum lint --explain unused-import       # dokumentacja + przykłady dla reguły
verum lint --list-rules                  # każda znana reguła + kategoria
verum lint --list-groups                 # każda grupa reguł + reguły członkowskie
verum lint --validate-config             # walidacja wyłącznie konfiguracji, kod wyjścia 0/nie-0
verum lint --since origin/main           # tylko pliki zmienione względem ref
verum lint --new-only-since origin/main  # tylko nowe problemy wprowadzone względem ref
verum lint --severity error              # zgłaszaj na tym poziomie lub wyższym
verum lint --format human                # wyjście czytelne z podkreśleniem zakresu
verum lint --format sarif > x.sarif      # format maszynowy
verum lint --format github-actions       # adnotacje ::warning file=…::msg
verum lint --max-warnings 50             # błąd, jeśli ostrzeżenia przekroczą budżet
verum lint --no-cache                    # omiń pamięć podręczną skrótów dla plików
verum lint --clean-cache                 # wyczyść target/lint-cache/ i zakończ
verum lint --watch                       # obserwuj zmiany, sprawdzaj ponownie przy zapisie
verum lint --threads 4                   # liczba wątków roboczych (0 = sekwencyjnie)
```

`verum lint` **nie** akceptuje flag `-D`, `-W`, `-A` ani `-F` — te flagi należą
do `verum build` dla reguł budowania kompilatora (takich jak
`missing_intrinsic`, `missing_docs`, `missing_param_docs` i `doc_integrity`).
Aby dostosować poszczególne reguły `verum lint`, użyj `[lint.severity]`,
`[lint.per_file_overrides]`, `[lint.profiles.*]` lub atrybutów w kodzie
źródłowym `@allow` / `@deny` / `@warn`.

### Budżet `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Kończy uruchomienie błędem, gdy wyemitowanych zostanie więcej niż N ostrzeżeń (po zastosowaniu
każdego filtra — severity_map, nadpisań dla plików, `--severity`, baseline,
`@allow`). Błędy zawsze kończą się niepowodzeniem niezależnie od N — budżet dotyczy
wyłącznie puli ostrzeżeń.

| Wywołanie | Efekt |
|-----------|-------|
| `--max-warnings 0` | Dowolne ostrzeżenie powoduje błąd. Równoważne `--deny-warnings`. |
| `--max-warnings 50` | Zalicza przy liczbie ostrzeżeń ≤ 50, kończy błędem przy > 50. |
| (pominięte) | Brak limitu. Gdy ustawiono, obowiązuje semantyka `--deny-warnings`. |

Typowa bramka CI podczas stopniowego porządkowania kodu:

```bash
verum lint --severity warn --max-warnings 50
```

W miarę jak zespół usuwa ostrzeżenia, obniżaj budżet. Budowanie zakończy się niepowodzeniem w chwili,
gdy ktoś doda 51. ostrzeżenie, dzięki czemu limit nigdy nie cofa się w złą stronę.

## Walidacja {#validation}

`verum lint --validate-config` uruchamia walidator konfiguracji i kończy
kodem 0 / różnym od 0 — nadaje się do hooków pre-commit oraz CI. Sprawdza:

1. **Ustawienia dokumentacji** — waliduje wartości logiczne i odrzuca
   konfliktujące deklaracje `public_must_have_doc` pomiędzy `[lint]`,
   `[lint.documentation]` oraz `[lint.rules.documentation-policy]`.
2. **Zestaw predefiniowany / grupa `extends`** — weryfikuje, czy `extends`
   wskazuje znany zestaw predefiniowany (`minimal`, `recommended`, `strict`,
   `relaxed`) lub `verum::<group>`.
3. **Nazwy reguł** — sprawdza, czy każda reguła przywołana w `disabled`,
   `denied`, `allowed`, `warned` oraz `[lint.severity]` jest znaną regułą
   (lub wycofanym aliasem, co emituje powiadomienie o migracji).

## Przykładowe konfiguracje {#sample-configs}

### Mała biblioteka — minimum formalności {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Aplikacja produkcyjna — tryb ścisły {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # gorące ścieżki muszą być promowane poziomem

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc = true

[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]
```

### Badawcza baza kodu — sugestie wyłącznie w IDE {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Zobacz także {#see-also}

- **[Dokumentacja → Polecenia CLI → verum lint](/pl/docs/reference/cli-commands#verum-lint)** — każda flaga.
- **[Dokumentacja → verum.toml](/pl/docs/reference/verum-toml)** — pełny schemat manifestu.
- **[Dokumentacja → Rejestr atrybutów](/pl/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Narzędzia → CLI](/pl/docs/tooling/cli)** — skrócony przewodnik.
