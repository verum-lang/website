---
sidebar_position: 4
title: Rozwiązywanie problemów
description: Najczęstsze błędy i sposoby ich rozwiązywania.
locale: "pl"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/pl/docs/guides/troubleshooting"
---

# Rozwiązywanie problemów {#troubleshooting}

Krótkie recepty na typowe błędy. Aby uzyskać opis konkretnego kodu diagnostycznego,
uruchom `verum explain E####` (na przykład `verum explain E310` lub
`verum explain E0601`).

## Szybki start {#quick-start}

Dbaj o to, by wyrażenia `match` wyczerpująco obsługiwały każdy wariant typu
sumarycznego, dzięki czemu kompilator nigdy nie zgłosi błędu `E0601`:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Szybka diagnoza — od objawu do polecenia {#symptom-to-command}

| Objaw | Pierwsze polecenie do uruchomienia | Co pokazuje |
|---|---|---|
| Błąd składni, importu (`mount`) lub typu | `verum check` | Szybka diagnostyka frontendu bez generowania kodu i linkowania |
| Nieznany kod błędu (`E####` / `W####`) | `verum explain E####` | Wyjaśnienie reguły, minimalny przykład odtwarzający i wzorzec poprawki |
| Niespełniony typ uściślający / `requires` / `ensures` | `verum verify` (lub `verum verify --dump-smt <DIR>`) | Wypisuje konkretne kontrprzykłady solvera i opcjonalnie zrzuca zapytania `.smt2` |
| Błąd ucieczki `&checked T` (`E310`) lub nieoczekiwane sprawdzenie CBGR | `verum analyze --escape` | Raport analizy ucieczki pokazujący, dlaczego referencja pozostała na Poziomie 0 |
| Awaria kompilatora lub zgłoszenie błędu wewnętrznego | `verum diagnose show` | Pozwala przejrzeć zapisany lokalny pakiet diagnostyczny awarii i ślad kroków |
| Problem z zestawem narzędzi, linkerem lub środowiskiem docelowym | `verum doctor` | Sprawdza stan zestawu narzędzi, cele kompilacji oraz ścieżki środowiskowe |

## Błędy kompilacji {#build-errors}

### Naruszenie typu uściślającego lub kontraktu {#refinement-or-contract-violation}

Gdy `verum verify` wykryje naruszony warunek końcowy lub zobowiązanie typu
uściślającego, wyświetla raport weryfikacji dla danej funkcji zawierający niespełnione
zobowiązanie oraz kontrprzykład, zamiast bloku błędu kompilacji w stylu rustc.
Zobacz [Narzędzia → LSP](/pl/docs/tooling/lsp#diagnostics), aby przejrzeć
przykładowy zapis wyjścia diagnostycznego.

Aby spełnić warunek wstępny lub zobowiązanie typu uściślającego w miejscu wywołania:
1. Zawęź wartość za pomocą strażnika przed wywołaniem (`if input != 0 { divide(10, input) }`), *lub*
2. Przenieś warunek uściślający na parametr funkcji wywołującej (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

Analiza ucieczki (escape analysis) nie zdołała udowodnić, że referencja `&checked T`
pozostaje w obrębie czasu życia swojego celu (lub wykryła sprzeczne zapożyczenie
albo użycie po przeniesieniu). Możesz:
1. Użyć zarządzanej referencji `&T` i zaakceptować sprawdzenie CBGR (ostrzeżenie
   `W1009` wskazuje referencje pozostawione na Poziomie 0); *lub*
2. Przebudować wywołanie tak, aby cel referencji był dowodliwie lokalny
   i nie uciekał poza zakres.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Dodaj brakujące gałęzie dopasowania. Kompilator informuje, które wzorce nie są
pokryte przez wyrażenie `match`.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

Błędnie zapisana ścieżka `mount` albo zależność nie jest zadeklarowana w pliku
`verum.toml`. Uruchom `verum check` — weryfikuje on importy i rozwiązywanie
modułów przed generowaniem kodu.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Na Twojej platformie brakuje linkera. W systemach Debian/Ubuntu:
`apt install build-essential`; w Arch: `pacman -S base-devel`; w
macOS: `xcode-select --install`.

## Problemy z weryfikacją {#verification-issues}

### „Silnik weryfikacji przekroczył limit czasu” {#the-verification-engine-timed-out}

W pliku `verum.toml` opcja `[verify].solver_timeout_ms` ma domyślną wartość `10_000` ms
(10 s), z mnożnikami dla strategii (`fast` 0.3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). W CLI flaga `verum verify --timeout`
ma domyślnie `120` sekund. Typowe przyczyny przekroczenia limitu czasu:

- Nieograniczony kwantyfikator: `forall x: Int. P(x)` → ogranicz go — `forall x in 0..n. P(x)`.
- Silna nieliniowość: przejdź na `@verify(thorough)` lub uruchom
  `verum verify --solver portfolio`, aby wypróbować wiele strategii weryfikacji.
- Nieaktualny wynik z pamięci podręcznej: uruchom `verum clean` i spróbuj ponownie.

Zwiększ limit dla całego projektu w `verum.toml`:

```toml
[verify]
solver_timeout_ms = 30_000
```

### „Backendy weryfikacji nie zgodziły się co do zobowiązania” {#verification-backends-disagreed-on-obligation}

Krzyżowa walidacja dwoma silnikami (`@verify(reliable)` lub
`@verify(certified)`) wykryła rozbieżność między dwoma niezależnymi backendami.
Zapisz kod źródłowy powodujący problem wraz ze śladem weryfikacji i zrzuconymi
zapytaniami, aby móc zbadać sprawę:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### „Widzę, że moje zobowiązanie jest prawdziwe, ale automatyczna weryfikacja nie potrafi tego dowieść” {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Trzy dźwignie:
1. **Dodaj czysty predykat pomocniczy**, który nazywa kluczową własność, dzięki
   czemu weryfikator może wielokrotnie użyć tego fragmentu zamiast wyprowadzać go na nowo.
2. **Podaj wskazówkę przez `have`** wewnątrz bloku dowodu:
   `have h: x < y by auto;`.
3. **Przejdź na `@verify(proof)`** (lub `@verify(certified)`, gdy potrzebujesz
   również eksportowalnego certyfikatu dowodu) i zapisz dowód taktyczny jawnie.

### „Nie można dokonać refleksji funkcji — NotReflectable” {#cannot-reflect-a-reflected-function-notreflectable}

Funkcja naruszyła bramkę poprawności (czystość + totalność + domkniętość).
Sprawdź:
- Czystość (pure): brak I/O, brak mutacji, brak kontekstów.
- Totalność (total): pokrywa każde wejście. Przy rekurencji użyj miary `decreases`.
- Domkniętość (closed): brak przechwyconych zmiennych wolnych z otoczenia.

Zobacz [Refleksja typów uściślających → ograniczenia](/pl/docs/verification/refinement-reflection).

## Problemy w czasie wykonania {#runtime-issues}

### „UseAfterFreeError” {#useafterfreeerror}

CBGR przechwycił wiszącą referencję lub nieprawidłowy nagłówek generacji/epoki.
Błąd `UseAfterFreeError` zawiera:
- Nazwę typu docelowego (`type_name`).
- Oczekiwaną generację i epokę (`expected_gen`, `expected_epoch`)
  w porównaniu z zaobserwowaną parą `(actual_gen, actual_epoch)` (`actual`).
- Diagnostyczny opis (`description`).

Zazwyczaj oznacza to referencję `&unsafe T` przetrzymaną poza czas życia
jej celu, zresetowaną arenę przy nadal aktywnym uchwycie lub referencję,
która przeżyła swoją alokację. Przejrzyj komentarz `SAFETY` przy każdym bloku
`&unsafe` i upewnij się, że deklarowany niezmiennik jest spełniony.

### „stack overflow” {#stack-overflow}

Głęboka rekurencja. Możesz:
- Przepisać kod jako iterację z jawną kolejką zadań (worklist).
- Zwiększyć rozmiar stosu uruchamianego zadania w `verum.toml`:
  `[runtime] task_stack_size = 4_194_304` (0 używa domyślnej wartości OS).
- Użyć trampoliny / stylu przekazywania kontynuacji (CPS) dla wzajemnie
  rekurencyjnych łańcuchów wywołań.

### „attempt to panic during panic” {#attempt-to-panic-during-panic}

Destruktor (`fn drop`) wpadł w panikę w momencie, gdy proces już odwijał stos.
Uczyń `drop` nieomylnym: przechwytuj lub loguj błędy wewnątrz niego, nie
propaguj ich dalej.

### „nursery task panicked” {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

Przy `on_error: cancel_all` zadania siostrzane są anulowane, a nursery zwraca
`NurseryError.Panic(msg)`. Przechwyć ten błąd za pomocą
`recover { NurseryError.Panic(msg) => ... }`, jeśli panika jest odzyskiwalna;
w przeciwnym razie pozwól jej propagować.

## Problemy wydajnościowe {#performance-issues}

### „Moja gorąca pętla działa wolno” {#my-hot-loop-is-slow}

Uruchom `verum analyze --escape`, aby sprawdzić współczynniki promocji CBGR
i zobaczyć, dlaczego poszczególne referencje pozostały na Poziomie 0:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Niski współczynnik promocji oznacza, że większość referencji `&T` wykonuje
sprawdzenia w czasie wykonania. Opcje:
1. Przebuduj kod tak, aby referencje nie uciekały — na przykład przez iterację
   po lokalnej kolekcji lub wycinku.
2. Zażądaj jawnie `&checked T`; kompilator wskaże, dlaczego nie może
   udowodnić bezpieczeństwa.
3. W dowodliwie gorących pętlach wewnętrznych użyj `&unsafe T` z uzasadnieniem
   `// SAFETY: ...`.

### „Kompilacja trwa zbyt długo” {#build-is-slow}

```bash
verum build --timings
```

wypisuje czasy trwania poszczególnych faz. Najczęstsi winowajcy:
- Weryfikacja kontraktów i typów uściślających w dużym pliku z wieloma funkcjami
  `@verify(formal)`: zawęź weryfikację formalną do funkcji krytycznych albo
  zdefiniuj nazwane profile `[verify.profiles.<name>]` w `verum.toml`
  i wybieraj je flagą `verum verify --verify-profile <name>`.
- Generowanie kodu AOT LLVM dla dużego coga: zwiększ `codegen_units` w
  `[profile.release]` (większa równoległość, nieco mniejszy inlining między jednostkami).

### „Plik binarny wydania jest zbyt duży” {#release-binary-too-large}

Dostosuj optymalizację wydania i LTO w `verum.toml`:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Usuń symbole podczas budowania za pomocą flag CLI:

```bash
verum build --release --lto full --strip
```

Zrzuć VBC poleceniem `verum build --emit-vbc` i przejrzyj wygenerowany dezasemblat
`.vbc.txt` pod kątem zbyt dużych funkcji (częstą przyczyną jest szerokie rozwijanie makr).

## Problemy z narzędziami {#toolchain-issues}

### „verum: command not found” po instalacji {#verum-command-not-found-after-install}

Instalator umieszcza plik wykonywalny w `~/.verum/bin`. Dodaj ten katalog do `PATH`:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### „verum.toml not found” {#verum-toml-not-found}

Uruchamiasz `verum build` spoza katalogu projektu. Albo przejdź poleceniem `cd`
do katalogu projektu, albo przekaż ścieżkę do projektu (lub pliku `.vr`)
pozycyjnie: `verum build path/to/project`.

### „Serwer LSP nie odpowiada” {#lsp-not-responding}

Sprawdź w swoim edytorze kanał wyjściowy serwera Verum Language Server (na przykład
Output → Verum Language Server w VS Code lub `:LspLog` w Neovimie). Typowe przyczyny:
- Niewłaściwy plik wykonywalny `verum` w `PATH`; sprawdź `verum --version`.
- Przestrzeń robocza bez `verum.toml`; LSP wymaga katalogu głównego projektu.
- Duży projekt przy pierwszym otwarciu; wstępne indeksowanie może potrwać kilkadziesiąt sekund.

### „`@verify(proof)` lub `@verify(certified)` wymaga termu dowodowego” {#verify-proof-or-verify-certified-needs-a-proof-term}

Strategie wymagające termów dowodowych sprawdzanych przez jądro odrzucają
deklaracje, których zobowiązań nie da się rozładować bez ciała dowodu. Zacznij
od `proof by auto;` przy twierdzeniu lub lemacie, a następnie doprecyzowuj krok
po kroku za pomocą taktyk (`have`, `induction`, `rewrite`, `smt`). Zobacz
[Weryfikacja → dowody](/pl/docs/verification/proofs).

## Problemy z pakowaniem {#packaging-issues}

### „Niezgodność sumy kontrolnej archiwum publikacji” {#publication-archive-checksum-mismatch}

Klient oblicza skrót dokładnie z bajtów archiwum źródłowego i porównuje wynik
z sumą kontrolną w metadanych publikacji przed wysłaniem żądania HTTP. Wygeneruj
ponownie archiwum wraz z jego metadanymi i upewnij się, że archiwum nie zmienia
się między obliczeniem skrótu a wysłaniem.

Konflikt wersji w rejestrze jest osobną odpowiedzią z serwera. Zobacz
[publikowanie](/pl/docs/tooling/cog-packages#publishing), aby poznać sprawdzenia
po stronie klienta oraz ograniczenia integracji z rejestrem.

### „Konflikt wersji zależności” {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Uzgodnij ograniczenia wersji w `[dependencies]` między cogami (na przykład
aktualizując `cog-a` do wydania zgodnego z `2.0` albo wybierając kompatybilną
wersję `cog-b`), a następnie odśwież `Verum.lock` poleceniem
`verum deps update`.

## Awarie kompilatora (paniki, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

Jeśli `verum` ulegnie awarii — wpadnie w panikę lub zakończy działanie komunikatem
`[1] … segmentation fault` — zestaw narzędzi przechwycił już szczegóły. Nie
uruchamiaj go ponownie z własnym logowaniem; po prostu przeczytaj raport, który
właśnie zapisał mechanizm raportujący.

### Znajdź raport {#locate-the-report}

```bash
verum diagnose list
```

Każdy wiersz pokazuje ścieżkę do raportu, rodzaj (`panic` vs sygnał krytyczny),
komunikat, identyfikator kompilacji oraz *ostatnią znaną fazę* potoku kompilacji.
Ta faza zazwyczaj wystarcza do sklasyfikowania awarii.

### Przeczytaj najnowszy raport {#read-the-most-recent-report}

```bash
verum diagnose show                       # pełna postać czytelna dla człowieka
verum diagnose show --json                # postać ustrukturyzowana
verum diagnose show --scrub-paths         # bezpieczne do publicznego wklejenia
```

Raport zawiera:

- dokładne polecenie `verum …`, katalog roboczy (cwd) oraz przefiltrowane zmienne środowiskowe;
- identyfikator kompilacji (wersja `verum`, git SHA, profil, cel, wersja `rustc`) —
  wystarczający, aby każdy mógł odtworzyć kompilację;
- ślad nawigacyjny (breadcrumb trail) prowadzący aż do fazy awarii
  (np. `compiler.phase.generate_native`, `compiler.phase.verify`);
- ślad stosu Rusta (backtrace).

Jeśli ślad stosu zawiera wyłącznie zniekształcone (mangled) symbole LLVM,
przebuduj z profilem `release-debug-tables` i powtórz próbę — tabele linii trafią
do zewnętrznego pakietu `.dSYM` / `.dwp`, a mechanizm raportujący automatycznie je
wykorzysta:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # odtwórz awarię
verum diagnose show                              # file:line jest teraz rozwiązywane
```

### Zgłoś błąd {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # tar.gz do załączenia
verum diagnose submit --dry-run                  # lub pozwól zrobić to narzędziu gh
```

Polecenie `submit` tworzy zgłoszenie na GitHubie przez CLI `gh`, wstępnie
wypełnione podsumowaniem z najnowszego raportu (ze ścieżkami oczyszczonymi
z wrażliwych danych). Zobacz **[Narzędzia → Diagnostyka awarii](/pl/docs/tooling/diagnostics)**,
aby poznać pełny przebieg pracy.

## Uzyskiwanie dalszej pomocy {#getting-more-help}

- `verum explain E####` — szczegółowe wyjaśnienie kodu diagnostycznego.
- [Diagnostyka awarii](/pl/docs/tooling/diagnostics) — raporty, ślady nawigacyjne, obsługa sygnałów.
- [Słownik pojęć](/pl/docs/reference/glossary) — definicje wszystkich terminów.
- [FAQ](/pl/docs/guides/faq) — częste pytania koncepcyjne.
- Dyskusje na GitHubie w repozytorium projektu
- IRC / Matrix: #verum w sieci libera.chat