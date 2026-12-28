---
sidebar_position: 36
title: Przepisy dla lintera
description: "Dokumentacja Verum: Przepisy dla lintera."
locale: "pl"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/pl/docs/cookbook/linter-recipes"
---

# Przepisy dla lintera {#linter-recipes}

Gotowe do skopiowania fragmenty pozwalające włączyć `verum lint` do
codziennego rytmu pracy programisty. Schemat sekcji `[lint]` opisano w
**[Referencja → Konfiguracja lintera](/pl/docs/reference/lint-configuration)**;
semantykę poszczególnych reguł znajdziesz w
**[Referencja → Reguły lintera](/pl/docs/reference/lint-rules)**.

## Szybki start {#quick-start}

Zacznij od czystego pod względem lintera modułu Verum, który wykorzystuje jawne
uściślenia (refinements), wyczerpujące gałęzie i zero nieużywanych powiązań przed uruchomieniem `verum lint`:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Lokalne „co jest teraz zepsute” {#local-what-s-broken-right-now}

```bash
verum lint                        # uruchom wszystkie wbudowane reguły z domyślną surowością
verum lint --format human         # podkreślenia zakresów, kolory, format czytelny dla człowieka
verum lint --format json | jq .   # NDJSON do analizy ad-hoc
verum lint --explain todo-in-code # pełna dokumentacja jednej reguły
verum lint --explain todo-in-code --open  # otwórz stronę dokumentacji w przeglądarce
verum lint --list-rules           # wszystkie reguły znane plikowi binarnemu
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # ponowne lintowanie przy zapisie (debounce 300 ms)
```

Format `--format human` jest znany użytkownikom rust / clippy / ruff —
kod reguły w nawiasach kwadratowych, ścieżka pliku z `--> `, linia źródłowa
podkreślona daszkami, sugestia pomocy. W logach CI ustaw `NO_COLOR=1`.

## Stopniowe wdrażanie trybu ścisłego z punktem odniesienia — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Włączenie surowszego zestawu reguł lintera dla bazy kodu z 200 istniejącymi
ostrzeżeniami to klasyczny problem *„świetny pomysł, nigdy do tego nie
dochodzi”*. Flaga `--write-baseline` zapisuje migawkę bieżącego stanu do
pliku JSON zatwierdzanego w repozytorium; kolejne uruchomienia kończą się
niepowodzeniem tylko przy problemach, których *nie ma* w punkcie odniesienia.

```bash
# 1. Zrób migawkę bieżących N problemów. Zatwierdź plik.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. Od teraz CI nie przechodzi tylko przy NOWYCH problemach. Istniejące 200
#    ostrzeżeń jest wyciszonych, dopóki zespół się nimi nie zajmie.
verum lint --severity warn --max-warnings 0
```

Gdy ktoś naprawi stare ostrzeżenie, reguła przestaje się uruchamiać, więc
kolejne wywołanie `--write-baseline` usuwa je z punktu odniesienia (wpisy,
które nie występują w bieżącym uruchomieniu, są czyszczone automatycznie).

Polityka dopasowywania:
- (reguła, plik, hash_komunikatu) muszą pasować dokładnie.
- Pozycja wiersza może przesunąć się o ±5 — przeniesienie komentarza TODO
  trzy linie niżej nie odblokowuje wyciszenia. Powyżej ±5 problem jest
  traktowany jako nowe zgłoszenie.

Flagi CLI:

| Flaga | Efekt |
|-------|-------|
| `--baseline FILE` | Wczytaj wyciszenia z pliku FILE (domyślnie `.verum/lint-baseline.json`, jeśli istnieje). |
| `--no-baseline` | Wyłącz sprawdzanie punktu odniesienia dla tego uruchomienia. |
| `--write-baseline` | Zapisz zbiór problemów z bieżącego uruchomienia do FILE; kod wyjścia 0 nawet przy problemach. |

Domyślna ścieżka punktu odniesienia jest wykrywana automatycznie — jeśli
`.verum/lint-baseline.json` istnieje, używany jest bez żadnej flagi. Tak
więc `verum lint` po utworzeniu punktu odniesienia od razu robi to, co trzeba.

## Hook pre-commit {#pre-commit-hook}

Szybka ścieżka — jedno polecenie, bez kopiowania i wklejania:

```bash
verum hooks install
```

Zapisuje to `.git/hooks/pre-commit` uruchamiający
`verum lint --since HEAD --severity error` oraz `verum fmt --check`.
Skrypt zawiera znacznik w nagłówku, dzięki czemu `verum hooks uninstall`
usuwa tylko hooki zapisane przez nas — ręcznie napisany hook nigdy nie
zostanie po cichu nadpisany.

```bash
verum hooks status      # czy hook jest zainstalowany? czy należy do nas?
verum hooks install --force   # nadpisz istniejący hook
verum hooks uninstall   # usuń (tylko jeśli należy do nas)
```

Gdy potrzebujesz własnego hooka (dodatkowe sprawdzenia, bramki specyficzne
dla projektu), oto ręczny przepis:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Zakończ szybko z kodem 0, jeśli nie zmieniono żadnych plików .vr
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Walidacja schematu — szybki błąd przy złym verum.toml
verum lint --validate-config

# 2. Uruchom linter tylko na poziomie błędów — ostrzeżenia / info nie
#    blokują commitów, ale pojawiają się w edytorze.
verum lint --severity error

# 3. Opcjonalnie: budżet ostrzeżeń do stopniowego porządkowania
verum lint --severity warn --max-warnings 50
```

Zapisz jako `.git/hooks/pre-commit` i nadaj uprawnienia `chmod +x`.

## Przypięcie projektu do trybu „strict” {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Zezwól na niewielki zestaw wyjątków dla znanych wzorców.
[lint.severity]
todo-in-code = "warn"        # nie przerywaj CI przez TODO

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` podnosi każde ostrzeżenie z kategorii Safety /
Verification do rangi błędu. Nadpisanie wyłącza reguły dla `tests/`
i `benches/`, aby wzorce typowe dla testów nie psuły budowania.

## Raportowanie problemów tylko dla PR {#pr-only-issue-reporting}

`--since GIT_REF` lintuje wyłącznie pliki zmienione od REF, ale raportuje
*każdy* problem w tych plikach — pojawiają się także wcześniejsze usterki.
Dla bramek *„utrzymuj ten PR w czystości”* zazwyczaj chcesz widzieć tylko
NOWE problemy wprowadzone przez diff. Do tego właśnie służy `--new-only-since`:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Jak to działa:

1. Lintuje HEAD (gałąź PR) → zbiór A.
2. Tworzy `git worktree add --detach <REF>` w katalogu tymczasowym, lintuje
   go → zbiór B.
3. Raportuje A − B (dopasowane po regule, pliku, wierszu i skrócie komunikatu).
4. Sprząta drzewo robocze (worktree).

Podejście oparte na worktree oznacza, że indeks / poczekalnia (staging area)
użytkownika nigdy nie są naruszane, a równoległa edycja w żywym drzewie nie
zmieni wyniku w trakcie działania. Opcja wyklucza się wzajemnie z `--since`.

## Bramka CI (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` emituje adnotacje
`::error file=…,line=N,col=M,title=<rule>::<msg>`, które pojawiają się
*w treści diffa PR* w interfejsie GitHuba — bez potrzeby dodatkowego kroku
raportującego.

## Bramka CI (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Kompleksowy przepis CI (produkcja) {#comprehensive-ci-recipe-production}

Ten potok łączy wszystkie stabilne flagi w kolejności zalecanej dla
poważnego produkcyjnego CI:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Co daje każdy krok:

- **validate-config** — szybkie wykrycie błędnie sformatowanego `verum.toml`. Tanie.
- **--new-only-since** — PR nie przechodzi wyłącznie przez NOWE problemy, więc
  stary szum z punktu odniesienia nie blokuje każdej zmiany.
- **--max-warnings + --baseline** — sprawdzenie całego korpusu po bramce PR.
  Punkt odniesienia wycisza starsze 200 ostrzeżeń; budżet pilnuje, by zespół
  nie dodawał kolejnych.
- **SARIF upload** — uruchamia się nawet po porażce (`if: always()`), dzięki
  czemu GitHub Code Scanning otrzymuje raport niezależnie od wyniku budowania.

## Migracja starszego kodu {#migrating-a-legacy-codebase}

Krok 1 — zacznij od `minimal`, aby ujawniały się tylko twarde błędy:

```toml
[lint]
extends = "minimal"
```

Krok 2 — włączaj kolejne reguły pojedynczo:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # dodaj, gdy będziesz gotowy na porządkowanie importów
deprecated-syntax     = "error"       # było już błędem w minimal
empty-refinement-bound = "error"      # oparte na AST, zero fałszywych alarmów
```

Krok 3 — gdy baza kodu będzie czysta, przełącz się na `recommended`:

```toml
[lint]
extends = "recommended"
```

## Automatyczne poprawki prostych błędów {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # zastosuj wszystkie możliwe do automatycznej naprawy sugestie reguł
verum lint --fix && git diff      # przejrzyj wynik
```

Na przykład `--fix` może zamienić `Vec<T>` na `List<T>`. W przypadku
wywołania `Box::new(x)` z języka Rust diagnostyka `deprecated-syntax`
sugeruje ręczną zmianę na `Heap.new(x)`.

## Wyciszanie pojedynczego problemu {#suppressing-one-issue}

Używaj `@allow / @deny / @warn` w kodzie źródłowym w miejscu wywołania —
gdy wyciszenie powinno znajdować się *razem* z kodem, który objaśnia,
a nie w odległym pliku konfiguracyjnym:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

Pierwszy argument jest **literałem napisowym** (nazwy reguł używają
notacji kebab-case, której nie da się sparsować jako identyfikatora Verum).
Zakres wyciszenia obejmuje przedział źródłowy elementu; przy nakładaniu się
wygrywa najbardziej szczegółowe (najmniejsze) dopasowanie; atrybuty w
źródle zawsze mają pierwszeństwo przed `[lint.severity]` i flagami CLI.
Zobacz **[Referencja → Rejestr atrybutów → Wyciszanie lintera](/pl/docs/reference/attribute-registry#lint-suppression-promotion)**.

Możesz także wyciszać na poziomie reguły przez konfigurację:

```toml
[lint.severity]
unused-import = "off"       # globalnie
```

…lub per plik, gdy szum jest skupiony w znanym zbiorze ścieżek
(starsze moduły, generowany kod klejący, testy integracyjne):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Wzorce glob rozumieją `**`, `**/`, `/**`, `*` (pojedynczy segment) oraz
ogólny podciąg `*`. Gdy do tego samego pliku pasuje kilka wzorców, wygrywa
ten najbardziej szczegółowy (najdłuższy).

## Wykrywanie pułapek typów uściślających {#catching-refinement-type-traps}

Dwie reguły oparte na AST znajdują błędy, których nie widzi żaden inny linter:

```verum
type Always is Int{ true };                  // wskazówka: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // BŁĄD: empty-refinement-bound
//                                              przedział `101..=49` jest pusty
```

Typu `Empty` nie da się skonstruować — każde miejsce wywołania, które
zakładało posiadanie wartości `Empty`, jest martwym kodem. Wyłapanie tego
na etapie lintowania jest znacznie tańsze niż w czasie wykonania.

## Tworzenie lokalnej reguły AST dla projektu {#author-a-project-local-ast-rule}

Chcesz zabronić `.unwrap()` w kodzie produkcyjnym bez pisania przejścia w
Ruście? `[lint.custom.ast_match]` opisuje kształt AST deklaratywnie:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Inne kształty dostępne od ręki:

```toml
# Zabroń każdego bezpośredniego wywołania `panic(...)`.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panics belong behind a refinement-checked precondition"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Ujawniaj każdy element `@deprecated` — przydatne przed wypuszczeniem wydania.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated items must be removed before release"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Zabroń każdego bloku `unsafe { ... }` w warstwie aplikacji.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe is reserved for the runtime / FFI bridges"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Reguły wzorców AST są znacznie bardziej precyzyjne niż reguły wyrażeń
regularnych — przechodzą po sparsowanym module za pomocą
`verum_ast::visitor::Visitor`, więc nie zadziałają na tekście wewnątrz
literałów napisowych ani komentarzy. Zauważ, że pola `paths` i `exclude`
w `[[lint.custom]]` dopasowują dosłowne podciągi ścieżek (takie jak `"src/"`
lub `"src/legacy/"`), w przeciwieństwie do `[lint.per_file_overrides]`, które
używa wzorców glob. Reguły niestandardowe uczestniczą w `[lint.severity]`,
nadpisaniach per plik oraz `@allow(...)` dokładnie tak samo jak reguły
wbudowane.

## Programowe odczytywanie wyników lintera {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # liczba błędów
```

Schemat jest stabilny między wydaniami — zobacz sekcję
[konfiguracja lintera § formaty wyjścia](/pl/docs/reference/lint-configuration#severity-output-fix-policy).

## Zobacz także {#see-also}

- **[Referencja → Konfiguracja lintera](/pl/docs/reference/lint-configuration)** — pełny schemat.
- **[Referencja → Reguły lintera](/pl/docs/reference/lint-rules)** — każda reguła + przykład.
- **[Architektura → Silnik lintera](/pl/docs/architecture/lint-engine)** — szczegóły wewnętrzne (skanowanie tekstu + AST).
- **[Narzędzia → CLI](/pl/docs/tooling/cli)** — szybkie kompendium `verum lint`.
