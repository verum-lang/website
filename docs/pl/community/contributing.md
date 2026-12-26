---
sidebar_position: 1
title: Współtworzenie
description: Jak proponować zmiany, zgłaszać problemy i przesyłać pull requesty.
locale: "pl"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/pl/docs/community/contributing"
---

# Współtworzenie Verum {#contributing-to-verum}

Dziękujemy za chęć pomocy. Projekt Verum rozwija się dzięki
wkładowi każdej wielkości — poprawkom dokumentacji, zgłoszeniom błędów,
testom zgodności, implementacjom kompilatora i biblioteki standardowej oraz
prototypom badawczym.

## Od czego zacząć {#where-to-start}

### Używasz Verum i znalazłeś błąd {#using-verum-and-found-a-bug}

Otwórz zgłoszenie (issue) w repozytorium projektu, podając:

- Wynik polecenia `verum --version`.
- Minimalny przypadek odtwarzający błąd (w miarę możliwości poniżej 20 wierszy).
- Czego oczekiwałeś, a co się wydarzyło.
- Polecenie budowania, system operacyjny, architekturę procesora.

**Jeśli sam kompilator uległ awarii (panika lub `segmentation fault`),**
zestaw narzędzi zapisał już ustrukturyzowany raport w katalogu
`~/.verum/crashes/`. Dołącz go za pomocą:

```bash
verum diagnose bundle --scrub-paths     # bezpieczne do udostępnienia archiwum tar.gz
# lub, jeśli skonfigurowano CLI `gh`:
verum diagnose submit --dry-run         # podgląd, następnie usuń --dry-run
```

Raport zawiera fazę, w której znajdował się kompilator, ślad stosu (backtrace),
dokładne polecenie oraz odfiltrowane środowisko (zmienne środowiskowe wyglądające na tajne dane
są automatycznie redagowane; flaga `--scrub-paths` zastępuje dodatkowo `$HOME`
znakiem `~`, a nazwę użytkownika ciągiem `<user>`). Zobacz
**[Narzędzia → Diagnostyka awarii](/pl/docs/tooling/diagnostics)**, aby poznać
pełny przebieg pracy.

### Chcesz zaproponować funkcję {#want-to-suggest-a-feature}

Drobne dodatki: otwórz zgłoszenie opisujące przypadek użycia.

Wszystko, co dotyka powierzchni języka, systemu typów, modelu
weryfikacji lub ABI biblioteki standardowej: **zaproponuj najpierw RFC** jako zgłoszenie projektowe lub
pull request opisujący motywację, wpływ na gramatykę, reguły systemu typów
oraz alternatywy.

Dokumenty RFC przechodzą **dwutygodniowy okres zgłaszania uwag** przed scaleniem. Większe propozycje
(zmiany w systemie typów, modelu weryfikacji) mogą wymagać więcej czasu.

### Chcesz coś zaimplementować {#want-to-implement-something}

1. **Sprawdź [rejestr zgłoszeń](https://github.com/verum-lang/verum/issues)** pod kątem bieżących prac i omów priorytety z opiekunami projektu.
2. **Zarezerwuj zadanie w zgłoszeniu** przed rozpoczęciem pracy — pozwala to uniknąć powielania wysiłków.
3. **Wcześnie utwórz wersję roboczą PR** — oznacz tytuł jako „WIP”, wypchnij wstępny kod
   i zbierz uwagi przed dopracowaniem szczegółów.
4. **Testy + dokumentacja** są obowiązkowe dla każdej nietrywialnej zmiany.

## Środowisko programistyczne {#development-setup}

Wymagania wstępne:

- **Zestaw narzędzi Rust**: przypięty w `rust-toolchain.toml` (Rust edition 2024; `rustup` automatycznie instaluje przypięty kanał nightly po uruchomieniu `cargo`).
- **LLVM 23.1.8**: budowany lokalnie w `llvm/install/` za pomocą `./llvm/build.sh` (`verum_llvm_sys` i `verum_codegen` linkują się z nim).
- Domyślna kompilacja buduje Z3 5.5.0 z `vendor/z3`. Opcjonalny backend cvc5 korzysta z cvc5 1.5.0.
- **System operacyjny hosta**: natywnie macOS lub Linux; Windows jest obsługiwany przez MSVC lub WSL2.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Opcjonalnie: przy pracy nad backendem cvc5 zainicjalizuj również jego podmoduł:
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # buduje lokalny LLVM 23.1.8 w llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

Aby utrzymywać źródła LLVM, pliki kompilacji oraz instalację poza repozytorium, ustaw zmienną `VERUM_LLVM_BUILD_ROOT` na bezwzględną ścieżkę katalogu przed uruchomieniem budowania. Przy zmianie wersji SDK użyj świeżego katalogu.

### Praca nad kompilatorem {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

Główne skrzynki (crates) obejmują `verum_common`, `verum_lexer`, `verum_fast_parser`,
`verum_parser`, `verum_ast`, `verum_types`, `verum_cbgr`, `verum_smt`,
`verum_kernel`, `verum_vbc`, `verum_codegen`, `verum_verification`,
`verum_modules`, `verum_compiler`, `verum_cli`, `verum_lsp`, `verum_dap`
oraz `verum_workbench`.

Zobacz [Architektura → Mapa skrzynek](/pl/docs/architecture/crate-map), aby poznać pełną
mapę przestrzeni roboczej i zakres odpowiedzialności każdej skrzynki.

### Praca nad biblioteką standardową i zestawem testów zgodności {#working-on-the-stdlib-and-conformance-suite}

Źródła biblioteki standardowej znajdują się w katalogu `core/`, a ich zestawy testów zgodności
w `core-tests/` oraz `vcs/specs/`:

```bash
# Walidacja kontraktów biblioteki standardowej core/ z poziomu zestawu testów kompilatora
cargo test -p verum_compiler --test core_stdlib_validation_test

# Uruchomienie Verum Conformance Suite (VCS)
cd vcs
make test-l0 test-l1
```

### Praca nad witryną dokumentacji {#working-on-the-docs-site}

Publiczna dokumentacja znajduje się w osobnym repozytorium `website`, budowanym
za pomocą **Omnitron Lumen** oraz **Prism** z użyciem Node 24 i `pnpm`:

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # serwer deweloperski Lumen z przeładowaniem na żywo
pnpm check           # bramki korpusu Lumen, tłumaczeń i zgodności
pnpm build           # pełne zweryfikowane budowanie produkcyjne
```

Zobacz plik `README.md` w repozytorium `website`, aby poznać konfigurację rejestru oraz bramki
weryfikacji wydania.

## Standardy kodu {#code-standards}

### Rust (kod kompilatora) {#rust-compiler-code}

- **Formatowanie**: `cargo fmt --all` przed zatwierdzeniem commita.
- **Ostrzeżenia i linty**: `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  oraz `cargo clippy --workspace --all-targets` muszą przechodzić bez błędów i ostrzeżeń.
- **Testy**: umieszczaj testy w `tests/` (nie w blokach `#[cfg(test)]` wewnątrz plików źródłowych).
  Każda nowa funkcja `pub fn` wymaga komentarza rustdoc.
- **Typy semantyczne**: używaj `verum_common::{List, Text, Map, Set, Maybe, Shared}`
  na granicach stykających się z kodem Verum zamiast surowych kolekcji standardowej biblioteki Rusta.
- **Ograniczone przechodzenie**: nie używaj bibliotek powiększających stos ani zwiększonych
  rozmiarów stosu wątków w celu obejścia głębokiej rekurencji; stosuj jawne, ograniczone
  kolejki robocze oraz operacje o ograniczonej strukturze.
- **Operacje wbudowane VBC**: implementuj prymitywy języka i biblioteki standardowej jako operacje wbudowane (intrinsics) VBC
  obniżane bezpośrednio w interpreterze oraz natywnym backendzie — nigdy
  za pomocą warstw pośrednich (shimów) napisanych w C/C++.
- **Polityka paniki**: skrzynki biblioteczne **nie mogą** wpadać w panikę na danych wejściowych użytkownika
  (propaguj `Result`). Skrzynki binarne (`verum_cli`) mogą zgłaszać
  nienaprawialne błędy systemowe czytelnym komunikatem.
- **Bloki `unsafe`**: każdy blok `unsafe` musi zawierać komentarz `// SAFETY:`
  uzasadniający zachowanie niezmiennika.

### Verum (biblioteka standardowa + testy) {#verum-stdlib-tests}

- **Gramatyka**: ściśle przestrzegaj `grammar/verum.ebnf` (`type Name is ...`,
  `implement`, `mount`, `Heap`, `List`, `Text`, `f"..."`, `@macro(...)`,
  bez rustowej składni makr z `!`).
- **`verum fmt`** przed zatwierdzeniem commita.
- **`verum lint --deny-warnings`** musi przechodzić pomyślnie.
- **Typy uściślające** wszędzie tam, gdzie niezmiennik ma kluczowe znaczenie.
- **Adnotacje weryfikacyjne**: profile projektowe przyjmują domyślnie
  `runtime` (`application` oraz `systems`) lub `formal` / `certified`
  (`research`), a `[verify].default_strategy` ma wartość domyślną
  `"formal"`; funkcje krytyczne dla bezpieczeństwa w bibliotece
  standardowej oznaczaj jawnie przez `@verify(formal)` (lub wyżej).

### Komunikaty commitów {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Typy: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Przykład:

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Przebieg pull requesta {#pull-request-flow}

1. Sforkuj repozytorium.
2. Utwórz gałąź: `feat/short-description` lub `fix/short-description`.
3. Wypchnij zmiany wcześnie i oznacz PR jako wersję roboczą (draft).
4. Odnoś się do uwag z przeglądu w kolejnych commitach; pozwól recenzentom
   śledzić postęp prac.
5. Utrzymuj komunikaty commitów czytelne i samowystarczalne z myślą o długofalowej
   historii repozytorium.

**Nie** wykonuj force-push na gałęziach PR podczas przeglądu — powoduje to utratę
kontekstu dyskusji.

### Lista kontrolna przeglądu {#review-checklist}

Przed poproszeniem o przegląd:

- [ ] `cargo fmt --all -- --check` bez zastrzeżeń.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` bez błędów i ostrzeżeń.
- [ ] `cargo clippy --workspace --all-targets` bez błędów i ostrzeżeń.
- [ ] `cargo test --workspace --lib --bins` przechodzi pomyślnie.
- [ ] `cd vcs && make test-l0 test-l1` przechodzi w przypadku zmian języka lub biblioteki standardowej.
- [ ] Komunikaty commitów są zgodne z wymaganym formatem.
- [ ] Nowe zachowania mają testy.
- [ ] Zmiany publicznego API są udokumentowane (rustdoc oraz dokumentacja w witrynie).

## Licencjonowanie {#licensing}

Verum jest oprogramowaniem open source (warunki licencji MIT / Apache-2.0 znajdują się w pliku `LICENSE` repozytorium oraz w głównym pliku
`Cargo.toml` przestrzeni roboczej). Przesyłając
PR, potwierdzasz zgodność z Developer Certificate of Origin (DCO) oraz
wyrażasz zgodę na udostępnienie swojego wkładu na warunkach licencji projektu.

## Komunikacja {#communication}

- **GitHub**: zgłoszenia (issues), pull requesty oraz Discussions dla pytań otwartych.
- **Zulip**: `verum-lang.zulipchat.com` do codziennych dyskusji technicznych i dyżurów konsultacyjnych.
- **Bezpieczeństwo**: zgłaszaj podatności prywatnie na adres `security@verum-lang.org`, zamiast otwierać publiczne zgłoszenie.

## Zgodność wsteczna {#backwards-compatibility}

### Przed wersją 1.0 {#before-1-0}

Verum znajduje się przed wersją 1.0. **Zdarzają się zmiany łamiące wsteczną zgodność.** Staramy się je minimalizować
i ogłaszamy je w informacjach o wydaniu; przed wersją 1.0 nie można polegać na semantycznym wersjonowaniu (semver).

### Od wersji 1.0 {#after-1-0}

Stabilny semver. Wersja `1.x` nie złamie kontraktów API z `1.x-1` bez
okresu wycofywania trwającego co najmniej jedno wydanie poboczne (minor).

## Proces decyzyjny głównego zespołu {#core-team-decision-process}

- **Cichy konsensus (lazy consensus)** dla zmian niebudzących sporów. Pozostaw PR otwarty
  przez 48 godzin; brak sprzeciwu → scalenie.
- **Głosowanie większościowe** wśród głównych opiekunów w przypadku zmian języka lub
  ABI biblioteki standardowej.
- **Zatwierdzenie RFC** wymagane dla wszystkiego, co zmienia gramatykę,
  system typów, model weryfikacji lub zestaw kodów operacji VBC.

## Oczekiwania {#expectations}

- **Odpowiadaj na uwagi z przeglądu**: w ciągu tygodnia, jeśli zmiana jest w trakcie
  aktywnego przeglądu.
- **Opiekuj się otwartymi przez siebie zgłoszeniami**: zamykaj zgłoszenia niezwłocznie po rozwiązaniu;
  zaktualizuj status, jeśli zająłeś się czymś innym.
- **Przyjaźnie przyjmuj nowe osoby**: każdy inżynier Verum wnosił kiedyś swój wkład po raz pierwszy.

## Uznanie dla współtwórców {#recognition}

Wkład jest odnotowywany w historii commitów oraz w informacjach o wydaniu.
Szczególnie istotne kontrybucje — zwłaszcza długotrwała praca nad modułami biblioteki standardowej
lub infrastrukturą weryfikacji — są wyróżniane we wpisach na blogu towarzyszących wydaniom.

## Powiązane {#related}

- **[Kodeks postępowania](/pl/docs/community/code-of-conduct)** — standardy,
  których nawzajem od siebie wymagamy.
- **[Architektura → mapa skrzynek](/pl/docs/architecture/crate-map)** —
  za co odpowiada każda skrzynka.
