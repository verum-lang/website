---
sidebar_position: 19
title: "Silnik lintera"
description: "Jak verum lint łączy silnik skanowania tekstu odporny na błędy parsowania oraz silnik przebiegów AST z verum_fast_parser z deklaratywnymi regułami użytkownika i buforowaniem skrótów per plik."
locale: "pl"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/pl/docs/architecture/lint-engine"
---

# Architektura silnika lintera {#lint-engine-architecture}

`verum lint` dostarcza **dwa współpracujące silniki** w tym samym pliku
binarnym, oba wywoływane z `commands::lint::lint_file`:

1. **Silnik skanowania tekstu** — szybki, oparty na wierszach, tani. Wykrywa
   klasę „rustyzmów” (`Box::new`, `Vec`, `String`, …) oraz każdą regułę,
   której dowodem jest kształt wyrażenia regularnego. Zaimplementowany
   bezpośrednio w module `lint`.
2. **Silnik AST** — parsuje plik bezpośrednio do AST kompilatora
   (`verum_ast::Module`) poprzez `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`), a następnie przechodzi wynikowe
   `Module` za pomocą produkcyjnego traita `verum_ast::Visitor`. Używany
   przez każdą regułę wymagającą wiedzy strukturalnej: predykaty uściśleń,
   listy atrybutów, klauzule `using [...]`, ścieżki `mount` oraz sygnatury
   typów. Zaimplementowany w module `lint_engine`.

   Bezstratne drzewa składniowe red-green (`verum_parser` / `verum_syntax`)
   są przeznaczone wyłącznie dla IDE/LSP (`verum_lsp`) i nie są używane
   przez `verum lint` ani potok kompilatora.

Silniki są ortogonalne — reguły skanowania tekstu nie mają dostępu do AST,
reguły AST nie mają widoku napisowego. Każdy działa niezależnie na plik
i scala diagnostyki w jedną listę problemów filtrowaną przez
`LintConfig::effective_level`.

## Szybki start {#quick-start}

Uruchom zwięzłą funkcję z uściśleniami, która przechodzi zarówno szybki syntaktyczny przebieg lintera, jak i semantyczny przebieg uściśleń i CBGR:

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## Dlaczego dwa silniki {#why-two-engines}

Skanowanie tekstu sprawdza się w:

- dopasowywaniu wzorców do wyrażenia regularnego (`\.unwrap\(\)`),
- szybkości (brak parsowania — pojedynczy przebieg oparty na wierszach),
- pracy na plikach, które jeszcze się nie parsują (stan IDE w trakcie edycji).

AST sprawdza się w:

- introspekcji atrybutów (czy obecne jest `@verify`? czy obecne jest `@hot`?),
- inspekcji kształtu typów (`TypeKind::Refined { predicate, .. }`),
- znajomości *zakresu wiązania* nazwy (używane vs nieużywane importy,
  wykrywanie przesłaniania, rozwiązywanie `it` w predykatach uściśleń),
- odporności na fałszywe alarmy (`TODO` w literale napisowym *nie* jest
  komentarzem `TODO` w AST).

Zunifikowany silnik realizujący oba zadania z pełną mocą musiałby albo
odbudować skaner tekstu odporny na błędy parsowania (wybór clippy — a clippy
żyje wewnątrz rustc), albo utracić odporność skanowania tekstu. Podział na
dwa silniki w Verum pozwala każdemu działać w jego najmocniejszym zakresie.

## Interfejs przebiegu lintera {#the-lint-pass-interface}

Każda reguła AST to jeden *przebieg* (pass). Przebieg jest niewielką
jednostką udostępniającą pięć informacji o sobie oraz pojedynczy punkt
wejścia, który go uruchamia:

| Element         | Rola |
|-----------------|------|
| `name`          | Stabilny identyfikator przywoływany przez konfigurację `[lint]`. |
| `description`   | Jednowierszowe podsumowanie dla użytkownika wyświetlane przez `verum lint --explain`. |
| `default_level` | Poziom ważności emitowany przez przebieg, gdy użytkownik go nie nadpisał. |
| `category`      | Kategoria używana przez presety (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Uruchamia przebieg na kontekście per plik i zwraca jego surowe ustalenia. |

Zbiór przebiegów stanowi **statyczny rejestr**: silnik zawiera każdy
dostępny przebieg już w czasie kompilacji i nie ma mechanizmu ładowania
wtyczek. Dodanie reguły oznacza dopisanie jednego wpisu do rejestru oraz
jednego deskryptora do tabeli reguł — bez skryptu budującego i bez makra
rejestrującego.

Przebiegi są zazwyczaj bezstanowe — stan pojedynczego wywołania żyje
wewnątrz świeżego wizytatora, którego przebieg tworzy w `check`. Wizytator
to produkcyjny wizytator AST eksportowany przez `verum_ast`; silnik lintera
nie utrzymuje równoległego mechanizmu przechodzenia drzewa. Nowe przebiegi
nadpisują wyłącznie metody wizytujące istotne dla ich zagadnienia; każdy inny
węzeł przechodzi sam siebie domyślnie.

## Kontekst lintera {#the-lint-context}

Każdy przebieg otrzymuje kontekst per plik z trzema polami:

| Pole     | Rola |
|----------|------|
| `file`   | Sprawdzana ścieżka, używana do lokalizacji diagnostyki. |
| `source` | Oryginalny tekst źródłowy, używany przez przebiegi potrzebujące odczytów na poziomie bajtów. |
| `module` | Już sparsowane AST. |

Przebiegi zawsze otrzymują **już sparsowany** moduł — operacje we/wy na pliku
oraz parsowanie odbywają się raz na plik, a nie raz na przebieg. Dodawanie
nowych przebiegów jest praktycznie bezkosztowe.

## Odcinek → (wiersz, kolumna) {#span-line-column}

Odcinki (spans) w Verum są zakresami bajtowymi. Diagnostyka lintera wymaga
współrzędnych `(line, column)` dla edytorów, dlatego silnik udostępnia funkcję
pomocniczą przechodzącą źródło raz na wywołanie (liniowo względem rozmiaru
pliku). Dla typowej liczby ustaleń lintera — rzędu kilkudziesięciu problemów
na plik — koszt ten jest pomijalny.

## Integracja silników {#engine-integration}

`lint_file` uruchamia oba silniki sekwencyjnie:

1. **Odczytaj** plik jeden raz.
2. **Reguły skanowania tekstu** działają na surowym tekście, używając lekkiego
   deskryptora opartego na wierszach, wytworzonego przez pojedynczy przebieg
   źródła. Ten etap jest odporny na błędy parsowania i wykonuje się zawsze.
3. **Przebiegi AST** uruchamiają się wyłącznie wtedy, gdy plik parsuje się
   czysto. Sparsowany moduł jest współdzielony z każdym przebiegiem poprzez
   kontekst lintera.
4. **Agreguj** wynikową listę problemów i zwróć ją do wywołującego.

Jeśli parsowanie się nie powiedzie, przebiegi AST po prostu się nie
uruchamiają — ustalenia ze skanowania tekstu nadal są raportowane. Daje to
linterowi taką samą niezawodność, jakiej IDE oczekuje od pliku w połowie
napisanego.

## Rozstrzyganie poziomu ważności {#severity-resolution}

Oba silniki emitują problemy z *domyślnym* poziomem każdej reguły.
Filtrowanie następuje **po** zebraniu wyników: dla każdego surowego problemu
wyliczany jest efektywny poziom poprzez przejście stosu pierwszeństwa, a
problem jest albo emitowany na rozstrzygniętym poziomie, albo odrzucany, gdy
reguła jest wyłączona w konfiguracji.

Stos pierwszeństwa opisano w dokumentacji
[konfiguracja lintera → stos pierwszeństwa](/pl/docs/reference/lint-configuration#precedence-stack):
`severity_map` → preset → disabled / denied / allowed /
warned → default.

## Zapożyczone wnioski {#lessons-borrowed}

| Źródło | Co przejęliśmy |
|--------|----------------|
| **rustc / clippy** (LateLintPass) | Idiom „przebieg przechodzi AST” oraz wzorzec domyślnego przechodzenia w wizytatorze. Odróżniamy się brakiem odpowiednika MIR — każdy przebieg działa jednoetapowo na AST. |
| **scalafix** (odkrywanie reguł) | Model statycznego rejestru zamiast ładowania wtyczek. Dodanie reguły = dopisanie do wycinka; bez skryptu budującego, bez makra rejestrującego. |
| **biome / oxc** (JS/TS) | Agregacja wyników — przebiegi emitują surowe ustalenia, silnik filtruje według ważności dalej w potoku. Spójne z naszym skrótem `LintLevel::Off`. |
| **golangci-lint** | Idea *uruchamiania wielu linterów ze współdzielonym stanem pliku*. Nasz podział na dwa silniki nawiązuje do tego podejścia; każdy przebieg współdzieli sparsowane `Module`, zamiast parsować ponownie dla każdej reguły. |

## Dodawanie nowej reguły {#adding-a-new-rule}

1. Dodaj strukturę z jedną implementacją `LintPass` w module `lint_engine`.
2. Dodaj wpis `LintRule { name, level, description, category }` w stałej
   `LINT_RULES` w `lint.rs`, aby `--list-rules`, `--explain` oraz
   `--validate-config` go widziały.
3. Dodaj strukturę do wycinka `PASSES` w `lint_engine::passes()`.
4. Udokumentuj ją w sekcji [reguły lintera → kategoria](/pl/docs/reference/lint-rules).

To wszystko — żadne inne pliki nie wymagają zmian. CLI, formatery JSON /
GitHub Actions, obsługa mapy ważności / presetów / `--validate-config`
włączają się automatycznie.

## Reguły AST definiowane przez użytkownika {#user-authored-ast-rules}

Wbudowane przebiegi nie są jedynym sposobem dodawania strukturalnych reguł
lintera — `[[lint.custom]]` akceptuje blok `[lint.custom.ast_match]`, który
deklaratywnie opisuje kształt AST. `CustomAstRulesPass` odczytuje każdą
regułę użytkownika z załadowanego `LintConfig` i uruchamia niewielkiego
`Visitor` na sparsowanym module dla każdego pliku.

Dlaczego pojedynczy przebieg dla *wszystkich* reguł AST użytkownika zamiast
jednego przebiegu na regułę:

- Nazwy reguł użytkownika znajdują się w `LintConfig`, a nie w statycznym
  rejestrze `PASSES` — są odkrywane w czasie wykonania, nie kompilacji.
- Dopasowacz każdej reguły użytkownika ma jeden z czterech ustalonych
  kształtów — nie ma tam logiki dostarczanej przez użytkownika, są tylko dane.
  Jeden przebieg + jeden `match` po `spec.kind` obsługuje więc wszystkie z nich.
- Jeden wizytator na plik ze wszystkimi regułami złożonymi razem sprawia, że
  AST jest przechodzone dokładnie raz, niezależnie od tego, ile reguł
  użytkownika zdefiniowano.

Reguły AST użytkownika obsługują dokładnie cztery wartości `kind`, z których
każda dopasowuje jeden ściśle zdefiniowany kształt AST:

| `kind`         | Dopasowuje do |
|----------------|---------------|
| `method_call`  | Wyrażeń wywołania metody (`receiver.name(args)`). |
| `call`         | Wyrażeń wywołania funkcji. |
| `attribute`    | Atrybutów dołączonych do elementów poziomu modułu. |
| `unsafe_block` | Bloków wyrażeń `unsafe { ... }`. |

Reguły użytkownika są danymi, nie kodem: dopasowacz ma jeden z czterech
powyższych kształtów, a silnik rozsyła wykonanie wyłącznie na podstawie pola
`kind`. Diagnostyka każdej reguły użytkownika jest oznaczana skonfigurowanym
`name` reguły i automatycznie odbierana przez każdy dalszy formater.

Reguły użytkownika bez dodatkowej pracy uczestniczą w każdej dalszej funkcji:
`[lint.severity]`, nadpisaniach per plik, atrybutach `@allow(...)`,
filtrowaniu `--severity`, `--format sarif|tap|json|github-actions`.

## Pamięć podręczna skrótów per plik {#per-file-digest-cache}

Ponieważ diagnostyka lintera jest deterministyczna dla danej trójki
`(source, LintConfig, verum_cli version)`, linter utrwala wyniki per plik
w `target/lint-cache/<config-hash>/<source-hash>.json` obok nadrzędnego pliku
`index.json` (zaimplementowane w `commands::lint_cache`). Każda zmiana
ustawień `[lint]`, presetów, reguł użytkownika lub wersji `verum_cli` tworzy
świeży katalog `<config-hash>`; klucze per plik włączają zarówno ścieżkę pliku,
jak i bajty źródłowe, dzięki czemu reguły wrażliwe na ścieżkę unieważniają
się dokładnie.

Zobacz **[kompilację przyrostową](/pl/docs/architecture/incremental-compilation)**,
aby zapoznać się z odrębnymi katalogami pamięci podręcznych kompilacji i
weryfikacji.

## Kontrakt wydajnościowy {#performance-contract}

Linter został zaprojektowany wokół przewidywalnych budżetów opóźnień zarówno dla
interaktywnych uruchomień dla pojedynczego pliku, jak i równoległego skanowania
repozytoriów:

| Scenariusz | Cel | Profil kosztów |
|------------|-----|----------------|
| Pojedynczy plik (~1000 wierszy, wszystkie reguły włączone) | `< 5 ms` | Pojedynczy odczyt źródła, jedno przejście po wierszach i jeden współdzielony obchód AST dla wszystkich zarejestrowanych przebiegów |
| Zimne skanowanie repozytorium 100 plików (8 wątków) | `< 500 ms` | Praca dla poszczególnych plików rozdzielona na wątki robocze bez współdzielonego mutowalnego stanu AST |
| Skanowanie repozytorium 100 plików z rozgrzaną pamięcią podręczną (8 wątków) | `< 50 ms` | Obsługiwane z `target/lint-cache/` po sprawdzeniu skrótów konfiguracji i źródła |
| Skalowanie równoległe dla wielu plików (200 plików) | `>= 1.5x` przyspieszenia względem wykonania sekwencyjnego | Liniowe skalowanie wraz z liczbą plików, zabezpieczające przed przypadkowym skanowaniem kwadratowym |

CI nieustannie testuje regresję tych budżetów na obciążeniach jedno- i
wieloplikowych, tak aby przypadkowe regresje `O(n²)` kończyły się niepowodzeniem
przed wydaniem.

## Zobacz także {#see-also}

- **[Dokumentacja → Reguły lintera](/pl/docs/reference/lint-rules)** — każda reguła aktualnie sprawdzana przez linter.
- **[Dokumentacja → Konfiguracja lintera](/pl/docs/reference/lint-configuration)** — schemat `[lint]`.
- moduł `lint_engine` — kod źródłowy silnika AST.
- moduł `lint` — silnik skanowania tekstu + `LintConfig` + presety.
