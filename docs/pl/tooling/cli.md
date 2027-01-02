---
sidebar_position: 1
title: CLI
description: "Dokumentacja Verum: CLI."
locale: "pl"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/pl/docs/tooling/cli"
---

# `verum` — Interfejs wiersza poleceń {#verum-command-line-interface}

Plik binarny `verum` jest samowystarczalny: zawiera kompilator, interpreter, linker,
menedżer pakietów, serwer LSP i formater w jednym pliku wykonywalnym. Udostępnia
następujące podpolecenia.

## Szybki start — od zadania do polecenia {#task-to-command}

| Cel | Polecenie |
|---|---|
| Utworzenie nowego projektu | `verum new my_app` (lub `--template cli-app` / `web-api` / `library`) |
| Szybkie uruchomienie pojedynczego pliku `.vr` (interpreter Poziomu 0) | `verum run --interp src/main.vr` |
| Sprawdzenie typów bez budowania pliku binarnego | `verum check` |
| Rozstrzyganie uściśleń i kontraktów za pomocą SMT | `verum verify` (domyślnie `--mode proof`) |
| Uruchomienie testów jednostkowych i własności w `tests/` | `verum test` (lub `verum test --interp --filter <substr>`) |
| Zbudowanie zoptymalizowanego natywnego pliku binarnego AOT (Poziom 1) | `verum build --release` |
| Formatowanie i lintowanie kodu w CI | `verum fmt --check && verum lint --deny-warnings` |
| Uruchomienie wizualnego środowiska Studio IDE | `verum studio` |

### Uruchamialny cel CLI {#runnable-cli-target}

Zapisz ten plik jako `src/main.vr` (lub przekaż go bezpośrednio do `verum run --interp`), aby szybko przetestować polecenia `verum check`, `verum run --interp`, `verum build` oraz `verum test`:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Cykl życia projektu {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Budowanie, uruchamianie, testowanie {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` domyślnie używa interpretera. Uruchomienie projektu za pomocą
`verum run` lub `verum run ./my-project` korzysta z pola `[codegen].tier` z jego
manifestu, którego wartością domyślną jest `"aot"`. Przekaż `--interp` lub `--aot`,
aby jawnie wybrać backend; `--tier interpret` i `--tier aot` to równoważne
selektory nazwane. `--release` zmienia ustawienia budowania bez nadpisywania
wybranego backendu. Zobacz [tryby wykonania](/pl/docs/architecture/runtime-tiers#selecting-the-execution-mode),
aby poznać reguły pierwszeństwa i konfigurację.

Jawnie wskazany plik interpretowany wybiera własny punkt wejścia, nawet
wtedy, gdy kompilator ponownie wykorzystuje buforowany kod bajtowy. Jeśli kilka modułów
w projekcie deklaruje `main`, wskaż plik zawierający ten, który ma zostać uruchomiony.
Zobacz [punkty wejścia](/pl/docs/getting-started/project-structure#entry-points).

### Wywoływanie skryptów {#script-invocation}

**Skrypty jednoplikowe** używają wiersza shebang `#!` lub wbudowanego bloku metadanych
`// /// script`, aby umożliwić instrukcje najwyższego poziomu bez otaczającej funkcji `fn main()`.
Samo wywołanie `verum file.vr` (bez podpolecenia `run`) oraz bezpośrednie uruchomienie `./file.vr`
wymagają wiersza shebang `#!` od bajtu 0 i domyślnie korzystają z interpretera. Aby skompilować
skrypt do kodu natywnego, użyj `verum run --aot file.vr` (lub ustaw `[profile] tier = 1`
w metadanych `// /// script`); nagłówek skryptu nadal włącza parsowanie skryptowe.
Do szybkich jednolinijkowców i potoków powłoki użyj `verum -e '<code_or_expr>'` lub
przekaż kod źródłowy na wejście `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # uruchomienie przez shebang systemu OS (najpierw chmod +x)
$ verum hello.vr                # wywołanie bezpośrednie, bez `run` (wymaga #!)
$ verum -e '21 * 2'             # wyrażenie w linii poleceń (automatycznie wypisuje 42)
$ echo 'print(42);' | verum -   # skrypt ze standardowego wejścia
```

Plik `.vr` pozbawiony wiersza shebang musi użyć jawnej postaci `verum run` —
skrócona forma wyświetla konkretną wskazówkę kierującą z powrotem do `verum run`.
Pełny kontrakt, schemat metadanych wstępnych oraz propagacja kodu wyjścia znajdują się w
**[Pierwsze kroki → Tryb skryptowy](/pl/docs/getting-started/script-mode)**.

#### Flagi uprawnień {#permission-flags}

Użyj jawnej postaci `verum run`, aby ustawić flagi uprawnień dla skryptu.
Flagi te rozszerzają deklaracje z metadanych wstępnych:

```bash
verum run --allow=<scope>[=<target>] script.vr  # dodaj pojedyncze uprawnienie
verum run --allow-all script.vr               # pełny zestaw uprawnień
verum run --deny-all script.vr                # pusty zestaw uprawnień
```

Flagę `--allow` można powtarzać: `--allow=net=api.example.com:443 --allow=fs:read=./data`
nadaje oba uprawnienia. `--allow-all` oraz `--deny-all` wzajemnie się wykluczają
i nadpisują powtarzane flagi `--allow`.

Argumenty podane po nazwie pliku w bezpośrednich wywołaniach `verum script.vr ...`
są przekazywane do skryptu. Użyj `verum run`, gdy ustawiasz flagi programu uruchamiającego.

Jawne flagi uprawnień instalują politykę nawet bez metadanych wstępnych. Jawne
puste tablice uprawnień oraz `--deny-all` wybierają wymuszony pusty zestaw uprawnień;
pominięcie zarówno deklaracji, jak i flag zachowuje dotychczasowe wykonywanie bez ograniczeń.
Tryb uprawnień oraz nadane uprawnienia wchodzą w skład identyfikatorów pamięci podręcznej VBC i AOT.

Uprawnienia systemu plików `fs:read` oraz `fs:write` są egzekwowane osobno z leksykalną
normalizacją ścieżek, uprawnienia `env` kontrolują odczyty, zapisy i wyliczanie `env.vars()`,
a uprawnienia `net` obsługują wieloznaczne subdomeny `*.domain`.
Niesklasyfikowane surowe symbole FFI spoza tabeli granic środowiska uruchomieniowego nadal omijają
bramkę FFI, a te mechanizmy kontroli w czasie wykonania nie zastępują izolacji na poziomie systemu
operacyjnego dla niezaufanego kodu. Zobacz
[Uprawnienia skryptów i ograniczenia egzekwowania](/pl/docs/getting-started/script-mode#enforcement-limits).

`verum test` oraz `verum bench` tworzą powierzchnię testową dla programistów —
testowanie oparte na własnościach ze zintegrowanym upraszczaniem (shrinking),
testy parametryzowane, deterministyczne odtwarzanie ziarna, formaty wyjściowe CI
(JUnit / TAP / SARIF) oraz testy porównawcze z budżetem czasowym w stylu Criterion.
Pełny przewodnik znajduje się w **[Narzędzia → Testowanie](/pl/docs/tooling/testing)**;
szczegółowe omówienie PBT w **[Narzędzia → Testowanie własności](/pl/docs/tooling/property-testing)**.

## Kompilacja biblioteki standardowej {#standard-library-compilation}

Aby sprawdzić pojedyncze moduły podczas prac rozwojowych, podaj ich kwalifikowane nazwy modułów plikowych. Kompilator rozwiązuje importy względem pełnego drzewa źródeł wybranego dla platformy docelowej i sprawdza typy w ciałach wskazanych modułów.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

Domyślnie sprawdzanie używa platformy hosta. Użyj `--target`, aby wybrać deklaracje i ciała funkcji włączone przez `@cfg` dla innej platformy. Na przykład możesz sprawdzić źródła dla systemu Linux na systemie macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Moduł wykluczony przez platformę docelową kończy sprawdzenie niepowodzeniem. Sprawdzenia źródeł nie publikują archiwum ani nie uruchamiają kodu docelowego.

Aby sprawdzić każdy moduł oraz wygenerować archiwum i jego metadane, uruchom pełne budowanie.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` ogranicza liczbę niezależnych procesów roboczych dopuszczania źródeł.
Użyj `1` dla dopuszczania sekwencyjnego; pomiń opcję, aby użyć domyślnej liczby
równoległych wątków dostępnych dla kompilatora. Wartości zerowe i niecałkowite są odrzucane.
Budżet wątków roboczych nie zrównolegla każdej fazy kompilacji. Każdy wątek roboczy
posiada własny stan wnioskowania, podczas gdy deklaracje są współdzielone przez niezmienną
migawkę projektu. Diagnostyka źródeł zachowuje oryginalną kolejność i wskazuje
pliki w wybranym drzewie źródeł. Gdy jedna metoda zawiedzie, kompilator
kontynuuje sprawdzanie pozostałych aktywnych metod w tej samej implementacji.
Każdy komunikat diagnostyczny wskazuje metodę, która go spowodowała.

Gdy kilka modułów zgłasza ten sam powiązany zakres źródłowy, podsumowanie
błędów podaje jego plik, wiersz, kod diagnostyczny (jeśli jest dostępny) oraz
liczbę modułów, których problem dotyczy. Na przykład kilka błędów dostępu do pól może
prowadzić do tej samej deklaracji widoczności. Każdy pojedynczy błąd nadal
identyfikuje użycie odrzucone przez kompilator.

Każde niepowodzenie dopuszczenia źródeł uniemożliwia publikację archiwum. Pomyślne
wywołanie produkcyjne zapisuje archiwum, metadane typów, graf symboli oraz ich
potwierdzenie walidacji. Flaga `--target`, jeśli zostanie podana, musi być zgodna
z platformą docelową budowania producenta archiwum.

`Modules with unavailable operations` zlicza różne moduły źródłowe, w których
kompilator napotkał niedostępny prymityw wewnętrzny (intrinsic) lub metafunkcję. Jeden element
archiwum może zawierać kilka modułów źródłowych. Budowanie może opublikować archiwum
z niezerową liczbą takich modułów. Osiągnięcie zgłoszonej operacji wywołuje panikę.

Z flagą `--verbose` polecenie `verum stdlib precompile` wypisuje wiersz raportu na
standardowe wyjście błędów po publikacji. Usuń prefiks `[stdlib-unavailable] ` wraz ze
spacją końcową i sparsuj resztę wiersza jako JSON. Pole `affected_modules` podaje
powyższą liczbę. Każdy wpis w `operations` identyfikuje moduł źródłowy `module`,
zero-indeksowane przesunięcie bajtowe `offset` w pliku źródłowym, otaczającą
funkcję `function` (lub `<top-level>`) oraz operację `operation`.
Pusta tablica oznacza, że kompilator nie znalazł takich miejsc w tym budowaniu.
Uruchom projekt, aby sprawdzić używane przez niego ścieżki kodu.

Podczas budowania zestawu narzędzi Rust ustaw `VERUM_PRECOMPILE_THREADS` na tę samą
dodatnią liczbę wątków roboczych, aby sterować automatyczną kompilacją biblioteki standardowej.
To ustawienie harmonogramu nie czyni nieaktualnego archiwum ważnym ani nie wyłącza żadnych sprawdzeń semantycznych.

## Zapytania architektoniczne i tożsamość poziomów {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # co ten kod może robić?
verum diff-tiers FILE [--json]        # czy oba poziomy są co do tego zgodne?
```

**`verum arch query`** odpowiada na maszynowo czytelne pytanie dyscypliny
najpierw-wnioskowanie w ATS-V-2: wyznacza *wywnioskowaną* powierzchnię uprawnień modułu
(rozwiązywaną wierszowo i przechodnio — `Network` funkcji pomocniczej
dociera do powierzchni modułu przez graf wywołań, a zamontowane
funkcje wywoływane są rozwiązywane ponad granicami modułów), *przypięcie* `@arch_module`,
jeśli zostało zadeklarowane, oraz dwukierunkowe orzeczenie między nimi —
**eskalacje** (kod przekracza przypięcie) i **martwe uprawnienia** (przypięte,
nigdy niewykorzystane). Podsumowania dla poszczególnych funkcji zawierają ich otwarte
zmienne wierszowe (nazwane parametry przenoszące uprawnienia), a nierozwiązane wywołania
lokalne są *ujawniane, nigdy niezgadywane*. `--json` emituje wyłącznie dopisywalny
schemat maszynowy konsumowany przez agenty kodujące w cyklu pytanie → łatka → diff;
każdy atom zawiera swoje pochodzenie (`computed` albo źródło cytowania
dla przypięć zewnętrznych i deklaracji `@max_shape` protokołu).

**`verum diff-tiers`** uruchamia program dwukrotnie. Użyj tych samych danych wejściowych i odizoluj operacje zapisu. Wynik `identical` wymaga potwierdzenia obu trybów, zakończenia obu procesów z kodem `0` i zgodności `stdout` bajt po bajcie. W przeciwnym razie polecenie zwraca `DIVERGENT` i kod `3`. W raporcie `--json` pole `reason` podaje przyczynę, a `route` tryb każdego uruchomienia. Jeśli wyniki się różnią, raport wskazuje pierwszy różniący się wiersz i przesunięcie w bajtach.

## Manifesty kształtu plików binarnych {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # co ten plik binarny deklaruje robić?
```

Każdy plik binarny AOT zawiera osadzony **manifest kształtu**: oznaczony znacznikiem magic
blok JSON niosący wersję schematu, budujący zestaw narzędzi oraz
powierzchnię uprawnień programu (przypiętą i wywnioskowaną) zgodnie z oceną
kompilatora. `verum inspect` odczytuje go z powrotem **bez kompilatora** —
z dowolnego pliku binarnego Verum, gdziekolwiek — dzięki czemu wdrożony artefakt może
odpowiedzieć na pytanie „co ci wolno robić?” wiele lat po swoim zbudowaniu. Plik binarny
niepochodzący z Verum zostaje odrzucony z diagnozą (kod wyjścia 1), bez zgadywania.

## Weryfikacja i analiza {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` uruchamia dwa współpracujące silniki: szybką ścieżkę skanowania tekstu
(20 reguł — naleciałości z Rusta, brakujące deklaracje kontekstu, gorące ścieżki CBGR, …)
oraz ścieżkę opartą na AST (typy uściślające i inne unikatowe dla Verum
reguły, których dowody mają charakter strukturalny). Zobacz **[Dokumentacja referencyjna →
Reguły lintera](/pl/docs/reference/lint-rules)** dla wbudowanego zestawu reguł,
**[Architektura → Silnik lintera](/pl/docs/architecture/lint-engine)**
dla poznania projektu oraz **[Książka kucharska → Przepisy lintera](/pl/docs/cookbook/linter-recipes)**
dla przepisów pre-commit / CI / migracji.

Tryby weryfikacji odpowiadają strategiom opisanym w **[Weryfikacja →
Weryfikacja stopniowa](/pl/docs/verification/gradual-verification)**.

### Podpolecenia audytu — `verum audit` {#audit-subcommands}

`verum audit` jest narzędziem granic zaufania obejmującym cały projekt. Udostępnia
**52 bramki** (51 pojedynczych bramek zorganizowanych w dziewięć pasm oraz agregator `--bundle`),
wraz z modyfikatorami bramek (`--no-coord`, `--docker`, `--backend` oraz `--strict`).
Każda bramka emituje zarówno wyjście czytelne dla człowieka, jak i ustrukturyzowany JSON
(w `target/audit-reports/*.json`); format JSON ma przypiętą wersję `schema_version`
na potrzeby archiwizacji. Formalizację na poziomie predykatów opisuje dokument
[Weryfikacja → bramki poprawności](../verification/soundness-gates.md);
przepływ pracy opisano w dokumencie
[ATS-V → protokół audytu](../architecture-types/audit-protocol.md).

#### Pasmo poprawności jądra (13 bramek) {#kernel-soundness-band-13-gates}

| Flaga | Weryfikuje |
|-------|------------|
| `--kernel-rules` | Lista reguł wnioskowania zaufanej bazy (jeden wiersz na regułę z cytowaniem) |
| `--kernel-recheck` | Ponownie sprawdza każde twierdzenie w projekcie względem zaufanej bazy |
| `--kernel-soundness` | Sprawdza abstrakcyjny wykaz reguł i generuje pliki schematów Lean oraz Coq. Raport wymienia nieobsługiwane operacje oraz brakujące orzeczenia modelu. Uruchamianie narzędzi zewnętrznych i zgodność z Rustem mają osobne dowody. |
| `--trust-extension-report` | Wymienia status schematu każdej reguły, niezweryfikowane odwołania do frameworków, jawne przyjęcia aksjomatów, wykonywalne odrzucenia lub brakujące orzeczenia modelu. [Aksjomaty frameworka](/pl/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Uruchamia Lean, Coq i Isabelle na odpowiadających im eksportach. Lean i Coq sprawdzają obsługiwane schematy reguł. Isabelle obejmuje fragment strukturalny. Wynik `SchemaElaborated` oznacza, że narzędzie zaakceptowało wygenerowany schemat. `--backend` wybiera dowodziciela, a `--strict` wymaga dostępności każdego wybranego dowodziciela. [Weryfikacja przez zewnętrzne dowodziciele](/pl/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Przepuszcza kanoniczny zestaw certyfikatów przez kod w Ruście oraz plik wykonywalny Lean i porównuje decyzje o akceptacji/odrzuceniu dla każdego wejścia. [Różnicowy sprawdzacz w Lean](/pl/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | Manifest własnego hostingu Verum dla kernel_v0 względem systemu plików |
| `--kernel-intrinsics` | Rejestr prymitywów jądra — każdy wpis dyspozycji `kernel_*` |
| `--kernel-discharged-axioms` | Wykaz dowodów prymitywów jądra; `structural_only`, zero zamkniętych dowodów, kod niezerowy dla niezweryfikowanych zobowiązań |
| `--differential-kernel` | Bramka N-kierunkowej zgodności dla kanonicznego zestawu 24 certyfikatów. Uruchamia każdy certyfikat przez domyślny rejestr jądra — Slot A (dwukierunkowe + WHNF), Slot B (Normalizacja przez Ewaluację z domknięciami + cytowanie indeksowane poziomem), Slot C (oparty na manifeście weryfikator metapoprawności) — i wymusza jednomyślną akceptację/odrzucenie. Uzupełnia `--differential-lean-checker`: tamta bramka porównuje zaufane jądro bazowe z niezależną reimplementacją w Lean między językami; ta bramka porównuje trzy strukturalnie odrębne algorytmy w tym samym procesie na tym samym zestawie. Zobacz [różnicowe sprawdzanie trzech jąder](/pl/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Oparte na własnościach mutacyjne testowanie fuzzingowe na liście zalążków kanonicznego zestawu. Każda iteracja wybiera zalążek, losuje łańcuch mutacji (długości 1–3 z 11-wariantowej gramatyki — podniesienia uniwersów, zamiany podtermów, przepisania dziedziny wiązań, wstrzyknięcia aplikacji, podstawienia zmiennych wolnych), stosuje go i przepuszcza mutanta przez domyślny rejestr jądra (Slot A / B / C). Rozbieżności są automatycznie upraszczane do minimalnego przypadku błędu przez zachłanne usuwanie po 1 elemencie. Raport audytu zawiera liczniki trafień dla poszczególnych mutacji + liczniki dla zalążków + rozkład długości łańcuchów, aby ewentualne obciążenie próbkowania było widoczne przy przejściu bramki. Zobacz [fuzzing własnościowy](/pl/docs/architecture/property-fuzz). |
| `--reflection-tower` | Zadeklarowane ślady (footprints) i skończone próbki refleksji; diagnostyka strukturalna, nie dowody twierdzeń |
| `--codegen-attestation` | Status zamykania zobowiązań przez jądro dla poszczególnych przebiegów generacji kodu |

#### Pasmo ATS-V (typy architektoniczne) (6 bramek) {#ats-v-architectural-types-band-6-gates}

| Flaga | Weryfikuje |
|-------|------------|
| `--arch-discharges` | Katalog 46 wzorców antywzorców (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Gęstość adnotacji + raport brakujących `Shape` |
| `--arch-corpus` | Wykaz zaadnotowanych cogów według cyklu życia |
| `--counterfactual` | Nieniszczący zestaw scenariuszy dla obiektów `Shape` |
| `--adjunctions` | Wykrywanie sprzężeń architektonicznych (4 pary kanoniczne) |
| `--yoneda` | Sprawdzacz równoważności Yonedy zgodny ze specyfikacją ATS-V §20.7 |

#### Pasmo frameworków i cytowań (10 bramek) {#framework-citation-band-10-gates}

| Flaga | Weryfikuje |
|-------|------------|
| `--framework-axioms` | każdy znacznik `@framework(name, "citation")`, pogrupowany |
| `--framework-conflicts` | znane niekompatybilne pary frameworków |
| `--framework-soundness` | klasyfikacja K-FwAx dla każdego aksjomatu (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Wykaz podstaw teoretycznych według cogów |
| `--accessibility` | `enact` / `EpsilonOf` bez `@accessibility(λ)` |
| `--soundness-iou` | Wymienia nierozwiązane reguły według kategorii, rozróżniając jawne przyjęcia, niezweryfikowane odwołania, nieobsługiwane operacje oraz natywne sprawdzenia poza modelem. |
| `--dependent-theorems <axiom>` | przechodzenie grafu zastosowań w celu oceny wpływu w dół |
| `--apply-graph` | Rozwiązywanie zależności i wykaz niezweryfikowanych twierdzeń; samo rozwiązanie nie dowodzi zastosowań |
| `--bridge-discharge` | Przechodzi wywołania `apply kernel_*_strict(args)` w ciałach dowodów i odtwarza wywołania z argumentami literałowymi przez `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | przyjęcia znaczników mostu + powiązane długi cytowań |

#### Pasmo higieny i spójności (7 bramek) {#hygiene-coherence-band-7-gates}

| Flaga | Weryfikuje |
|-------|------------|
| `--hygiene` | klasyfikacja form powierzchniowych odwołujących się do samych siebie (raport faktoryzacji) |
| `--hygiene-strict` | odrzuca surowe `self` w wolnych funkcjach (bramka CI) |
| `--coord` | współrzędna MSFS `(Framework, ν, τ)` dla każdego twierdzenia (tryb wyłącznie współrzędnych, z pominięciem audytu zależności) |
| `--coord-consistency` | bramka supremum cytowanych współrzędnych dla każdego twierdzenia |
| `--coherent` | status α-cert ⟺ ε-cert dla każdego twierdzenia `@verify(coherent*)` |
| `--epsilon` | każdy znacznik `@enact(epsilon = …)` pogrupowany według prymitywu ε |
| `--proof-honesty` | klasyfikacja kształtu ciała dowodu dla każdego twierdzenia |

#### Pasmo międzyformatowe i eksportu (3 bramki) {#cross-format-export-band-3-gates}

| Flaga | Weryfikuje |
|-------|------------|
| `--round-trip` | status przejścia tam i z powrotem 108.T dla każdego twierdzenia (`Decidable` / `SemiDecidable` / `Undecidable`) |
| `--cross-format` | macierz pokrycia międzyformatowego (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | domknięcie podklas OWL 2 + naruszenia cykli / rozłączności |

#### Pasmo mechanizacji i pokrycia (6 bramek) {#mechanisation-coverage-band-6-gates}

| Flaga | Weryfikuje |
|-------|------------|
| `--htt-roadmap` | status pokrycia mechanizacji Lurie HTT |
| `--ar-roadmap` | status pokrycia mechanizacji Adámek-Rosický |
| `--manifest-coverage` | Audytuje każde pole manifestu `verum.toml` i raportuje status jego podłączenia w kompilatorze (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Audytuje pokrycie wielopoziomowego bezpieczeństwa (MLS) w źródłach `.vr` (granice `@declassify`, funkcje i parametry niejawne/niejawnie klasyfikowane oraz konsumenci kontekstów ujść) |
| `--verify-ladder` | wyliczenie drabiny strategii weryfikacji dla każdego coga |
| `--ladder-monotonicity` | sprawdzenie monotoniczności liczby porządkowej ν na drabinie weryfikacji |

#### Pasmo narzędziowe (2 bramki) {#tooling-band-2-gates}

| Flaga | Weryfikuje |
|-------|------------|
| `--proof-term-library` | wykaz kanonicznych przykładów termów dowodowych |
| `--signatures` | audyt sygnatur przejść międzyformatowych tam i z powrotem |

#### Flagi modyfikatorów bramek {#gate-modifier-flags}

Te flagi modyfikują określony tryb audytu zamiast działać jako samodzielne bramki audytowe:

| Flaga | Modyfikuje | Efekt |
|-------|------------|-------|
| `--no-coord` | Gołe `verum audit` | Pomija domyślnie włączony przebieg współrzędnych dla poszczególnych twierdzeń uruchamiany przez gołe `verum audit` obok audytu zależności; ignorowana przy podaniu dowolnej konkretnej flagi bramki audytowej. |
| `--docker` | `--cross-format-roundtrip` | Uruchamia obce narzędzia dowodowe wewnątrz obrazów kontenerów zamiast binariów ze ścieżki `PATH` hosta (odpowiednik `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Wybiera backendy dowodzicieli do wywołania (powtarzalna; domyślnie `all`). |
| `--strict` | `--external-prover-replay` | Powoduje niepowodzenie bramki przy niedostępnych dowodzicielach oraz przy twardych błędach. |

#### Pasmo prekompilowanej biblioteki standardowej i rejestru (4 bramki) {#precompiled-stdlib-registry-band-4-gates}

| Flaga | Weryfikuje |
|-------|------------|
| `--stdlib-layers` | klasyfikacja warstw runtime / proof / meta w osadzonym archiwum biblioteki standardowej |
| `--proof-archive` | dekoduje tabelę `theorems` osadzonego archiwum i ponownie sprawdza każde potwierdzenie zamknięcia dowodu |
| `--cross-format-roundtrip` | eksport do Coq / Lean 4 i sprawdzenie przejścia tam i z powrotem w narzędziu zewnętrznym dla każdego twierdzenia |
| `--attribute-registry` | eksportuje każdy atrybut rozpoznawany przez kompilator wraz z jego celami i arnością |

#### Pasmo dyspozytorów dziedzinowych {#domain-specific-dispatcher-band}

Wyspecjalizowane dyspozytory kierują określone kształty predykatów przez istniejącą
infrastrukturę routera możliwości (bez nowej powierzchni FFI) i zwracają ustrukturyzowane
wyniki mapowane na werdykty weryfikacyjne. Dyspozytory te działają
automatycznie, a nie pod osobną flagą CLI `verum audit` (w `verum audit` nie ma
opcji `--count-o-dispatch`):

| Dyspozytor | Kieruje |
|------------|---------|
| `verum_smt::count_o_dispatch` | Predykaty OWL 2 `count_o_unbounded` wewnątrz kontekstów ograniczonych uściśleniem → SMT Finite Model Finding (zobacz [Weryfikacja → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Agregator (1 bramka) {#aggregator-1-gate}

| Flaga | Weryfikuje |
|-------|------------|
| `--bundle` | Agreguje skonfigurowane audyty; podsumowanie nie jest certyfikatem każdego twierdzenia w korpusie |

`--format plain` (domyślny) emituje wyjście czytelne dla człowieka. `--format json`
emituje stabilny schemat czytelny maszynowo, odpowiedni dla paneli CI
i archiwizacji `audit-reports/*.json`. Każde podpolecenie można przekazać
indywidualnie (np. `verum audit --framework-axioms`); sprawdź raport pakietowy,
aby zobaczyć, które bramki zostały faktycznie uwzględnione.

Bramki dowodowe dla prymitywów wewnętrznych, refleksji oraz grafu zastosowań raportują
dowody strukturalne oddzielnie od statusu dowodu. Zwracają wartość niezerową, gdy
pozostają niezweryfikowane zobowiązania. Ani pozytywny komunikat diagnostyczny, ani wpis
bibliograficzny nie dostarczają natywnego termu dowodowego. Zobacz [Audyt uczciwości dowodów](../verification/proof-honesty.md).

### Profilowanie weryfikacji i budżety — `verum verify` {#verification-profiling--budgets}

Wartością domyślną jest `--mode proof`. Użyj `thorough` lub `certified`, aby wybrać odpowiednią strategię. Dla pojedynczego pliku `compare`, `cubical` oraz `dependent` również wybierają ścieżkę dowodzenia. Tryb `runtime` dla projektu wykonuje sprawdzenie bez dowodzenia kontraktów. Zobacz [przepływ pracy weryfikacji](../verification/cli-workflow.md), aby poznać raporty plikowe i kody wyjścia.

| Flaga | Przeznaczenie |
|-------|---------------|
| `--profile` | Pokazuje, ile czasu zajmuje analiza, przygotowanie dowodów oraz weryfikacja. |
| `--profile-obligation` | Włącza `--profile` i wypisuje do dziesięciu najwolniejszych sprawdzeń, wliczając nieudane próby. |
| `--budget DURATION` | Ustawia budżet czasowy projektu (`120s`, `2m`, `1h` lub liczbę sekund). Z `FILE` interfejs CLI ostrzega i ignoruje budżet. Podczas weryfikacji projektu z `--mode runtime` bez porównania CLI zwraca zwykły tekst i ignoruje `--budget` i `--export`. |
| `--export PATH` | Włącza `--profile` i zapisuje raport JSON. Dla pojedynczego pliku użyj `verum verify src/main.vr --export report.json`. Raport projektu podaje wynik każdego pliku w `files[].status`. Strategię dowodzenia podaje pole `mode`. Gdy `mode` ma wartość `compare`, strategię podaje pole `comparison_strategy`. |
| `--distributed-cache URL` | Współdzielona pamięć podręczna dowodów S3 / Redis (np. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Dla projektu wybiera profil z sekcji `[verify.profiles]` w `verum.toml`. |
| `--diff GIT_REF` | Lista zmienionych plików z `--diff` nie gwarantuje, że tylko te pliki zostaną zweryfikowane. Podaj poleceniu konkretną ścieżkę, gdy liczy się izolacja. |
| `--dump-smt DIR` | Zrzuca każde zapytanie SMT-LIB do pliku `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Przekazuje surowy plik `.smt2` do skonfigurowanego solvera; wypisuje `sat/unsat/unknown`. Ignoruje argument `FILE`. |
| `--solver-protocol` | Loguje każde wysłanie/odbiór solvera na stderr z prefiksem `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` lub `VERUM_LSP_MODE` włącza diagnostykę w formacie JSON po jednym wpisie na wiersz. Nadal obowiązują `--export` i zwykłe kody wyjścia. |
| `--interactive-tactic` | Otwiera tę samą sesję projektu co `--interactive`. Pomiń `FILE`. |
| `--smt-proof-preference FORMAT` | Waliduje wybrany format (domyślnie `verum-native`, `canonical` lub `alethe`). Nie zapisuje certyfikatu. |
| `--closure-cache` | W trybie projektu `--closure-cache` żąda buforowania twierdzeń. `--closure-cache-root PATH` wybiera katalog i również żąda buforowania. Porównuj przebiegi o tych samych [danych wejściowych](../tooling/incremental-cache.md) i sprawdzaj rzeczywiste trafienia w pamięci podręcznej przed przypisaniem przyspieszenia ponownemu użyciu. |
| `--closure-cache-root PATH` | Żąda katalogu dla pamięci podręcznej twierdzeń projektu i implikuje `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) uruchamia dyspozytor projektu oddzielnie. Odczytaj `theorems[].verdict`. Wartości `open` oraz `timeout` powodują niepowodzenie przebiegu. `dispatch_pending` jest błędem dla `thorough` i `certified`, a w pozostałych przypadkach ma charakter informacyjny. Tylko `closed` oznacza, że dyspozytor zamknął zobowiązanie. Twierdzenie oczekujące jest liczone w `pending_strict` tylko raz, jeśli którakolwiek zadeklarowana strategia to `thorough` lub `certified`. W `totals` licznik `dispatch_pending` obejmuje `pending_strict`. Dodatnia wartość `hard_failures` daje kod wyjścia `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Format wyjścia dla `--ladder`. Format JSON nadaje się do konsumpcji przez CI / IDE. |

Odpowiedniki w manifeście w sekcji `[verify]`: `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
Flagi CLI zawsze mają pierwszeństwo przed manifestem.

## Katalog taktyk {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Udostępnia kanoniczny katalog 15 kombinatorów + 12 praw algebraicznych.
Używany przez uzupełnianie w IDE, generator dokumentacji oraz przypinanie kształtów w CI.
Pełny przewodnik znajduje się w **[Narzędzia → Katalog taktyk](/pl/docs/tooling/tactic-catalogue)**.

## Szkicowanie dowodów {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Uporządkowane według rankingu sugestie taktyk kolejnego kroku dla bieżącego stanu dowodu.
Napędza panele podpowiedzi po najechaniu kursorem w LSP / REPL.
Pełny przewodnik znajduje się w **[Narzędzia → Szkicowanie dowodów](/pl/docs/tooling/proof-drafting)**.

## Naprawa dowodów {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Gdzie `<K>` to jedno z: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Ustrukturyzowany silnik sugestii naprawczych dla typowanych błędów dowodzenia /
jądra. Pełny przewodnik znajduje się w **[Narzędzia → Naprawa dowodów](/pl/docs/tooling/proof-repair)**.

## Przyrostowa pamięć podręczna skrótów domknięcia {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Interfejs inspekcji / sterowania pamięcią podręczną skrótów domknięcia dla poszczególnych
twierdzeń (`target/.verum_cache/closure-hashes/`). Flaga `verum verify --closure-cache`
jest produkcyjnym czytnikiem/pisarzem; to podpolecenie służy do doraźnej inspekcji oraz
skryptów CI. Pełny przewodnik znajduje się w **[Narzędzia → Przyrostowa pamięć podręczna](/pl/docs/tooling/incremental-cache)**.

## Import twierdzeń z obcych systemów {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Odczytuje plik źródłowy Coq / Lean 4 / Mizar / Isabelle i emituje
szkielet Verum `.vr` z jedną deklaracją dopuszczoną przez `proof by axiom;`
dla każdego zaimportowanego twierdzenia, przypisaną z powrotem do źródła przez
`@framework(<system>, "<source>:<line>")`. Pamiętaj, że `verum export`
obecnie odrzuca obce cele dowodowe (`coq`, `lean`, `dedukti`, `agda`, `metamath`);
zobacz **[Narzędzia → Import z obcych systemów](/pl/docs/tooling/foreign-import)**,
aby poznać pełny przepływ pracy i zastrzeżenie dotyczące szkieletów `axiom`.

## Protokół taktyk LLM {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Generator propozycji dowodów LLM w stylu LCF z bezpiecznym odrzucaniem błędów (fail-closed).
Model LLM może proponować sekwencje taktyk dla bieżącego celu, lecz jądro ponownie
sprawdza każdy krok przed zatwierdzeniem — każde odrzucenie unieważnia propozycję.
Każde wywołanie jest rejestrowane w dzienniku audytu działającym wyłącznie w trybie dopisywania,
indeksowanym identyfikatorem modelu + skrótem promptu + skrótem uzupełnienia, dzięki czemu
dowód jest odtwarzalny z dziennika. Pełny przewodnik znajduje się w **[Narzędzia → Protokół
taktyk LLM](/pl/docs/tooling/llm-tactic)**.

## REPL dowodzenia {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Nieinteraktywny sterownik wsadowy dla maszyny stanów REPL dowodzenia.
Stosuj taktyki, nawiguj za pomocą `undo` / `redo`, żądaj podpowiedzi oraz
emituj drzewo dowodu jako Graphviz DOT — wszystko z poziomu powłoki, z
pełną informacją zwrotną na poziomie jądra dla każdego kroku. Niezerowy kod wyjścia przy
jakimkolwiek odrzuceniu przez jądro (przyjazne dla CI). Pełny przewodnik znajduje się w
**[Narzędzia → REPL dowodzenia](/pl/docs/tooling/proof-repl)**.

## Rejestr dystrybucji cogów {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Polecenia te utrzymują lokalny katalog manifestów weryfikacji JSON.
`publish` oraz `verify` ponownie obliczają skrót łańcucha z zapisanych w kopercie
ciągów skrótów. Nie wyliczają skrótów plików źródłowych ani wyników budowania, nie
uwierzytelniają poświadczeń ani nie dowodzą reprodukowalności.

Przy istniejącej nazwie i wersji inny zapisany skrót łańcucha zostaje odrzucony.
Ten sam skrót łańcucha jest akceptowany jako operacja bez efektu (no-op), pozostawiając
zapisany manifest bez zmian, nawet jeśli przesłany opis, tagi lub poświadczenia się różnią.
`consensus` porównuje zapisane skróty łańcucha pomiędzy katalogami głównymi systemu plików.

Zobacz [lokalny rejestr manifestów cogów](/pl/docs/tooling/cog-registry), aby poznać te
polecenia i ich ograniczenia. Publikacja archiwów źródłowych korzysta z osobnego
[przepływu pracy pakietów cogów](/pl/docs/tooling/cog-packages).

## Odtwarzanie certyfikatów SMT {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

Inspekcja certyfikatów SMT oraz raporty adapterów. Adapter działający wyłącznie w obrębie
jądra sprawdza integralność i strukturę; nie ustanawia poprawności logicznej ani nie usuwa
solverów z zaufanej bazy obliczeniowej. Zewnętrzne adaptery odtwarzania wnioskowań nie są
obsługiwane. Oba polecenia odtwarzania emitują swoje raporty i kończą się niepowodzeniem, gdy
brakuje autorytetu dowodu, włączając w to sprawdzenia krzyżowe bez flagi `--require-consensus`.
Zobacz [Inspekcja certyfikatów SMT](/pl/docs/tooling/cert-replay), aby poznać znaczenie wyników i ograniczenia.

## Ciągłe testy porównawcze {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Powierzchnia porównawcza łeb w łeb względem Coq / Lean4 / Isabelle / Agda
w dziewięciu kanonicznych metrykach (LOC jądra, szybkość kompilacji,
szczytowe zużycie pamięci, pokrycie eksportu międzyformatowego, pokrycie
biblioteki taktyk, dywersyfikacja zaufania, akceptacja taktyk LLM itp.).
Wyjście Markdown wyróżnia wiodącą komórkę dla każdej metryki.
Pełny przewodnik znajduje się w **[Narzędzia → Ciągłe testy porównawcze](/pl/docs/tooling/benchmarking)**.

## Automatyczne generowanie publikacji {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Przechodzi każdą deklarację `theorem`, `lemma`, `corollary` i `axiom`
w projekcie (albo wyłącznie deklaracje `public`, gdy podano `--public`)
i renderuje Markdown / LaTeX / HTML bezpośrednio z korpusu.
Eliminuje problem duplikacji źródeł (`paper.tex` + korpus Verum):
korpus JEST szkicem publikacji. Pełny przewodnik znajduje się w
**[Narzędzia → Generator publikacji](/pl/docs/tooling/auto-paper)**.

## Profilowanie — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

Pierwsze polecenie mierzy czas sprawdzenia bieżącego coga. Drugie sprawdza jeden
plik i zapisuje ten sam raport, który wypisuje. Ostatnie ogranicza statyczny
model kosztów do wskazanej funkcji. Raport projektu kwalifikuje nazwy funkcji
nazwami ich modułów, dzięki czemu dwie funkcje o tej samej nazwie pozostają
rozróżnialne.

Używaj pomiarów czasu kompilatora do badania wolnych sprawdzeń. Używaj modelu CBGR do
inspekcji referencji i wyboru elementów do testów wydajnościowych. Wykonanie w czasie
uruchomienia oraz weryfikacja dowodów mają własne pomiary.

## Dokumentacja i diagnostyka {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # np. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # backendy weryfikacji
verum smt-stats [--json] [--reset]     # telemetria routingu z ostatniej sesji
```

`verum explain` przyjmuje kod dokładnie w takiej postaci, w jakiej wypisuje go
diagnostyka — `E400` w `error<E400>: type mismatch`. Wiodące `E` jest opcjonalne,
więc `verum explain 400` również działa. Kody dzielą się na pasma według rodzaju błędu:

| Pasmo | Znaczenie | Przykład |
|-------|-----------|----------|
| `E0xx` | parsowanie | `E001` nieoczekiwany token |
| `E1xx` | rozwiązywanie nazw | `E100` niezdefiniowana zmienna, `E102` błędna arność |
| `E2xx` | moduły | `E201` cykliczny import |
| `E3xx` | pamięć i czasy życia | `E305` niezainicjalizowana wartość, `E310` użycie po przeniesieniu |
| `E4xx` | typy | `E400` niezgodność typów, `E404` nieznany element składowy, nierozwiązany typ lub brakująca implementacja protokołu |
| `E5xx` | weryfikacja | `E502` fałszywy predykat uściślający |
| `E6xx` | konteksty | `E600` brak dostarczonego kontekstu |
| `E8xx` | FFI | `E800` konwencja wywołania obcego |
| `E9xx` | wewnętrzne | `E900` wewnętrzny błąd kompilatora |

Uruchom `verum explain E404`, aby zobaczyć, jak poprawić pole rekordu oraz jak
nadać pustej liście typ elementu. W przypadku literówki w nazwie pola rekordu
diagnostyka wskazuje etykietę. Kompilator bierze pod uwagę widoczne pola wybranego
typu i pomija proponowaną poprawkę, gdy kilka nazw jest równie bliskich.

Gdy uruchamiasz szkic ze standardowego wejścia z użyciem `--stdin-filepath`,
diagnostyka pokazuje tekst sprawdzony przez kompilator. Plik na dysku pozostaje
niezmieniony. Jeśli lokalizacja mogłaby odnosić się do kilku różnych rewizji w tej
samej sesji, kompilator wypisuje lokalizację bez fragmentu źródła.

Nieudane sprawdzenie projektu wypisuje jedno podsumowanie. Dwa błędy w różnych
wierszach nadal mają osobne lokalizacje, nawet gdy ich komunikaty są identyczne.

Komunikat taki jak `source dependencies changed while loading` wskazuje
deklarację, której wcześniejsze sprawdzenie typów zależało od innego rejestru
modułów. Szukaj w komunikacie zmienionego wyszukiwania, aliasu modułu lub katalogu.
Konfliktująca deklaracja oznacza, że pod jedną kwalifikowaną nazwą przedstawiono
dwie definicje. Konfliktujące deklaracje wywoływalne raportują obie fizyczne
lokalizacje źródłowe `file:line:column` zarówno w `--interp` (Poziom 0), jak i
`--aot` (Poziom 1) w wyjściu diagnostycznym czytelnym dla człowieka (`pretty`) oraz
ustrukturyzowanym (`--format json`), cytując konfliktującą nazwę wywoływalną raz,
bez ujawniania wewnętrznych identyfikatorów funkcji. Kompilator odmawia ponownego
użycia któregokolwiek z niespójnych wyników. Jeśli zdarzy się to w czystym projekcie,
dołącz do zgłoszenia błędu importy, platformę docelową, wersję CLI oraz dokładną diagnostykę.

Zachowuj wszelkie zera wiodące. `verum explain E0801` wyjaśnia błąd podczas
specjalizacji kodu generycznego dla budowania natywnego. Sprawdź pierwszy komunikat,
aby poznać konkretny typ i wymagany protokół. Jeśli raportuje nieprawidłowy zakres
kodu bajtowego, przebuduj odpowiednią bibliotekę bieżącym kompilatorem. `E801` odnosi
się do niezgodności ABI, a `E613` identyfikuje niezadeklarowane wymaganie kontekstu.

Jeśli kompilacja natywna zawiedzie podczas sprawdzania typu w czasie wykonania lub
zwalniania wartości, komunikat może wskazać funkcję, instrukcję VBC oraz rejestr.
Indeks instrukcji zaczyna się od zera w obrębie tej funkcji. Na przykład `IsType`
testuje tożsamość wartości w czasie wykonania. Brakująca tożsamość oznacza, że
kompilator nie mógł ustalić, jak wykonać ten test na platformie docelowej. Dołącz cały
komunikat i platformę docelową do zgłoszenia. Użyj lokalizacji źródłowej do nawigacji,
gdy jest dostępna.

Dla typowanego wywołania zwrotnego `CallClosureTyped` identyfikuje miejsce wywołania
oraz rejestr przechowujący wywołanie zwrotne. Jeśli kompilator wybrał konkretną
funkcję dla tego wywołania, komunikat może również wskazać ją jako producenta.
Nierozwiązana sygnatura oznacza, że kompilator nie był w stanie ustalić pełnego typu
wywołania zwrotnego dla kodu natywnego. Zgłaszając ten błąd, dołącz deklarację wywołania
zwrotnego oraz typy użyte w miejscu wywołania.

## Raporty awarii {#crash-reports}

Zestaw narzędzi przechwytuje paniki i sygnały krytyczne do ustrukturyzowanych raportów
w `~/.verum/crashes/`. Zobacz
**[Narzędzia → Diagnostyka awarii](/pl/docs/tooling/diagnostics)**, aby poznać
pełny przepływ pracy; same polecenia to:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Tryb interaktywny {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (alias `verum playground`) domyślnie używa `--host 127.0.0.1` oraz
`--port 0` (port efemeryczny). W przypadku hostowania na zdalnym węźle, w sieci LAN/VPN
lub za odwrotnym proxy HTTPS skonfiguruj `--host` (`VERUM_STUDIO_HOST`), `--port`,
`--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) oraz opcjonalny współdzielony
`--token` (`VERUM_STUDIO_TOKEN`, co najmniej 24 drukowalne znaki bez białych znaków).
Uwierzytelnianie tokenem Bearer jest zawsze wymagane; zakańczaj TLS przez odwrotne
proxy HTTPS, WireGuard/Tailscale lub przekierowanie portów SSH przy wiązaniu poza
pętlę zwrotną (loopback). Zobacz
**[Verum Studio — Hostowanie lokalne i na zdalnym węźle](./studio.md#local-and-remote-node-hosting)**.

## Pakietowanie {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Prekompilacja i reprodukowalność cogów (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` kompiluje drzewo źródeł lokalnego coga (z
`--cog-dir` lub pliku `Verum.toml` w bieżącym katalogu) do archiwum `.vbca`
w `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`, chyba że
zostanie nadpisane przez `--out`.

`verum cog reproduce` weryfikuje, czy referencyjne archiwum `.vbca` jest
identyczne bajtowo z lokalną prekompilacją jego źródeł. Działa w trzech
trybach: lokalnego drzewa źródeł (`--source-dir` + `--reference-vbca`),
lokalnego archiwum tar źródeł (`--source-tar` + `--reference-vbca`) lub
specyfikacji zdalnego rejestru (`<name>@<version> [--registry URL]`).
Przekaż `--keep-workdir`, aby zachować tymczasowy katalog budowania po
zakończeniu porównania.

## Przestrzeń robocza {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Architektoniczny system typów (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Polecenia te zapewniają ustrukturyzowane interfejsy czytelne maszynowo dla
agentów kodujących obok przyjaznego człowiekowi wyjścia CLI (projekt dwuodbiorcowy):

| Podpolecenie | Co udostępnia |
|---|---|
| `query`   | „Co kod pod tą ścieżką może robić?” — wywnioskowana powierzchnia uprawnień (rozwiązywana wierszowo, przechodnio), przypięcie `@arch_module` oraz orzeczenie między nimi. `--json` jest wyłącznie dopisywalnym kontraktem maszynowym. |
| `explain` | Ustrukturyzowane informacje typu architektonicznego dla coga: `Shape` + naruszenia antywzorców + sugestie. |
| `catalog` | Katalog antywzorców ze stabilnymi kodami `ATS-V-AP-NNN`. 46 wpisów (`ATS-V-AP-001`..`ATS-V-AP-046`). Odpowiednik `verum audit --arch-discharges` przefiltrowanego do tabeli katalogu. |
| `check`   | Niezmienniki ATS-V w jednym pliku `.vr`: parsuje go, przechodzi każdą deklarację modułu, odczytuje `@arch_module(...)`, uruchamia katalog i raportuje naruszenia. Moduł bez adnotacji przechodzi pusto (vacuously). |

Aby uzyskać wykaz reguł wnioskowania jądra, użyj `verum audit --kernel-rules`.
Aby zapoznać się z samym katalogiem, zobacz
**[Architektura jako typy → przegląd antywzorców](/pl/docs/architecture-types/anti-patterns)**.

## Prymitywy kubiczne / HoTT (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Wykaz typowanych prymitywów kubicznych / HoTT (`Path` / `Refl` /
`J` / `Transp` / `Coe` / `Hcomp` / `Comp` / `Glue` / `Equiv` / `Univalence` + 7
kolejnych), rejestr reguł obliczeniowych oraz walidator formuł ścian.
Fundament architektoniczny dla neutralnej względem podstaw kubicznej teorii typów
w Verum. Zobacz **[Narzędzia → Kubiczne](/pl/docs/tooling/cubical)**.

## Import baz wiedzy (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Odwrotność `verum export`. Odczytuje zewnętrzny format bazy wiedzy
i emituje plik `.vr` z odpowiadającymi mu typowanymi atrybutami.
Obsługuje składnię funkcjonalną OWL 2 (OWL 2 Functional-Style Syntax);
przechodzi tam i z powrotem z `verum export --to owl2-fs`.

Aby importować twierdzenia z Coq / Lean4 / Mizar / Isabelle, zobacz
`verum foreign-import` powyżej.

## Ekstrakcja programów (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Przechodzi projekt w poszukiwaniu deklaracji oznaczonych za pomocą `@extract` /
`@extract_witness` / `@extract_contract`, kieruje każdą z nich do
potoku ekstrakcji programów zgodnie z `ExtractTarget` atrybutu
i emituje pliki dla poszczególnych celów w `<output>/<decl>.{vr,ml,lean,v}`.
Domyślny katalog wyjściowy to `extracted/`. Zobacz
**[Weryfikacja → ekstrakcja programów](/pl/docs/verification/program-extraction)**.

## Weryfikacja termów dowodowych {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` ponownie weryfikuje certyfikat JSON `.vproof`
(`{ term, claimed_type, metadata }`) przez przenośny natywny sprawdzacz
(`proof_checker`). Kończy się kodem 0 wtedy i tylko wtedy, gdy term ma
deklarowany typ. Sprawdzacz implementuje 17 reguł typowania i konwersji
(`T-Var`..`T-Conv`, plus `T-Data`, `T-Construct`, `T-Induct` i `T-Let`,
obejmujących Π, Σ, Id, typy indukcyjne pierwszego rzędu oraz przezroczyste
definicje lokalne z polimorfizmem uniwersów). Przekaż `--meta-mode`
(równoważne `--meta-lift 1`) lub `--meta-lift N`, aby ponownie sprawdzić
certyfikat z każdym `Universe(n)` przesuniętym do `Universe(n + N)`.

`elaborate-proof` przechodzi każde `theorem`, `lemma` i `corollary` w pliku
`<FILE>` i emituje plik `<theorem-name>.vproof` dla każdej wyelaborowanej
deklaracji do katalogu `<output-dir>` (domyślnie: `<source-dir>/elaborated/`).
Wyjście może zostać skonsumowane przez `check-proof`. Bez `--allow-empty`
przebieg pomijający wszystko i produkujący zero certyfikatów kończy się
kodem niezerowym.

## Pamięć podręczna trybu skryptowego (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # pokaż katalog główny pamięci podręcznej
verum cache list                 # wpisy według skrótu
verum cache show <ENTRY>         # szczegóły wpisu
verum cache gc [--max-size BYTES]  # usuwaj LRU aż poniżej rozmiaru
verum cache clear                # wyczyść wszystko
```

Pamięć podręczna VBC trybu skryptowego znajduje się w `~/.verum/script-cache/`. Jej klucz
zawiera bajty źródłowe, skrót zawartości pliku wykonywalnego, tożsamość biblioteki
standardowej, wersję kompilatora oraz flagi wykonania. Wyszukiwanie w pamięci podręcznej
waliduje również zapisane zależności źródłowe. Zmiana bajtów kompilatora unieważnia wpisy,
nawet jeśli wersja, rozmiar pliku i znacznik czasu pozostają takie same; skopiowanie
identycznego pliku wykonywalnego zachowuje jego tożsamość. Plik wykonywalny musi pozostać
niezmieniony podczas działania. Jeśli nie można odczytać jego tożsamości zawartości,
wykonanie skryptu zgłasza błąd zamiast ponownego użycia klucza opartego wyłącznie na wersji.

`gc` usuwa najdawniej używane wpisy (LRU) do zejścia poniżej budżetu; `clear`
usuwa wszystko.

## Kontrola stanu i diagnostyka (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Przegląd stanu instalacji Verum. Weryfikuje, czy katalog domowy
jest zapisywalny, bada pamięć podręczną skryptów i magazyn zawartości,
parsuje ewentualny plik `verum.lock` w bieżącym katalogu roboczym oraz
sprawdza powierzchnię gramatyki uprawnień. `--json` emituje NDJSON na potrzeby skryptów;
`--strict` kończy się kodem niezerowym zarówno przy ostrzeżeniach, jak i przy błędach.

Aby zobaczyć raporty awarii panik / sygnałów krytycznych, sprawdź rodzinę poleceń
[`verum diagnose`](#crash-reports) powyżej.

## Inspekcja archiwów VBC (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Dla pojedynczego modułu `.vbc` domyślne polecenie odczytuje stały nagłówek
i raportuje liczbę magiczną (magic), wersję, przesunięcia sekcji, skróty oraz
zgodność z tym zestawem narzędzi. Użyj `--raw`, aby uzyskać jeden wiersz pól `key=value`.
Sprawdzenie nagłówka nie waliduje ciał funkcji.

Dla archiwum `.vbca` wybierz jedno zapytanie. Każde zapytanie odczytuje moduły
w kolejności archiwum i obsługuje zarówno elementy skompresowane, jak i nieskompresowane.

- `--dump-fn` wypisuje bajty i zdekodowane instrukcje każdej funkcji, której
  nazwa zawiera podany podciąg. Deklaracja bez kodu bajtowego jest oznaczana
  jako `EMPTY BODY`.
- `--string` wyszukuje numeryczny identyfikator ciągu znaków w każdym module.
  Identyfikatory są lokalne dla modułu. Odczytując identyfikator metody z deasemblacji,
  użyj wiersza dla modułu zawierającego tę funkcję.
- `--find-strings` wyszukuje podciąg z uwzględnieniem wielkości liter w każdej tabeli
  ciągów znaków, w tym w literałach i komunikatach diagnostycznych. Raport JSON
  zawiera `is_stdlib`, `module_count`, `modules_scanned`, `string_count`,
  `match_count` oraz tablicę `matches`. Każdy dopasowany element ma pola `module`, `id`
  i `text`. Pomyślne wyszukiwanie bez dopasowań zwraca pustą tablicę w `matches`.
  Pole `archive_blake3` identyfikuje dokładne bajty całego archiwum, łącznie z ewentualną
  kompresją. Porównaj je z wartością `archive=` w potwierdzeniu wypiekania kompilatora.

Zapytania o ciągi znaków walidują cały kod bajtowy. `--dump-fn` sprawdza skróty
elementów i dekoduje wyłącznie pasujące ciała funkcji. Nieudane sprawdzenie powoduje
zakończenie polecenia z błędem. Sprawdź kod wyjścia przed użyciem jakichkolwiek
wierszy już wypisanych. Raport JSON jest zapisywany dopiero po zakończeniu skanowania.

## Haki Git (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Zarządza hakami Git dla bieżącego projektu. Podpolecenie `install`
podpina `verum lint --since HEAD --severity error` + `verum fmt --check`
do `.git/hooks/pre-commit`. Każdy wygenerowany hak zawiera znacznik nagłówka,
dzięki czemu `uninstall` dotyka tylko plików zapisanych przez nas, a
`status` raportuje, czy hak jest zainstalowany i czy należy do nas.

## Uzupełnianie powłoki (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Emituje skrypt uzupełniania dla wskazanej powłoki. Umieść go w
ścieżce uzupełnień powłoki (np. `~/.zsh/completions/_verum`),
aby włączyć uzupełnianie tabulatorem dla każdego podpolecenia i flagi `verum`.

## Usługi {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` udostępnia maszynowo zorientowany Agent Protocol przez stdio
z użyciem JSON-RPC z ramkowaniem `Content-Length` (`stdout` emituje wyłącznie ramki
protokołu).

## Konfiguracja {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # sprawdzanie literówek w verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # alias

verum clean [--all]
verum version [--verbose]
```

`config show` rozwiązuje `verum.toml` + nadpisania CLI i wypisuje
efektywną konfigurację — źródło prawdy dla tego, „co jest faktycznie
kompilowane”. Zobacz **[Dokumentacja referencyjna → verum.toml](/pl/docs/reference/verum-toml)**,
aby poznać schemat manifestu.

`typed-ir` eksportuje wersjonowany typowany AST dla jednego pliku źródłowego. `owl2-fs`
eksportuje ontologię projektu; jego opcjonalny plik towarzyszący pochodzenia zapisuje
atrybucję, a nie certyfikację twierdzeń.

Obce formaty dowodowe `lean`, `coq`, `dedukti`, `agda` i `metamath` są
rozpoznawane, lecz odrzucane przed utworzeniem lub zastąpieniem plików: ich eksportery
nie zachowują dokładnego stwierdzenia źródłowego i dowodu. `export-proofs` ma te same
ograniczenia. Zobacz **[Weryfikacja → eksport dowodów](/pl/docs/verification/proof-export)**,
aby poznać osobną natywną ścieżkę certyfikacji.

## Flagi globalne i współdzielone flagi kompilacji {#global-and-shared-compilation-flags}

```
--verbose / -v          # szczegółowe wyjście (globalne)
--quiet / -q            # tłumienie zbędnego wyjścia (globalne)
--color auto|always|never
--tier interpret|aot|check  # nadpisanie poziomu wykonania
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # nadpisanie manifestu / cechy języka
-D <lint>               # odrzuć lint (`verum build`)
-W <lint>               # ostrzegaj dla lint (`verum build`)
-A <lint>               # zezwól na lint (`verum build`)
-F <lint>               # zabroń lint (`verum build`)
```

`--tier`, `--cbgr` oraz `-Z` są akceptowane przez podpolecenia kompilacji i konfiguracji
(`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`,
`repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`, `-A`
oraz `-F` sterują poziomami lintów w `verum build`.

## Zmienne środowiskowe {#environment-variables}

```
VERUM_HOME=~/.verum               # katalog główny zestawu narzędzi
VERUM_LOG=debug                   # poziom logowania
VERUM_REGISTRY_TOKEN=...          # token Bearer do publikacji pakietów
```

Statystyki routingu SMT są włączane przez `verum build --smt-stats` lub
`[verify].enable_telemetry` / `[verify].persist_stats` w `verum.toml`
(zapisywane trwale w `.verum/state/smt-stats.json`), a nie przez zmienną
środowiskową.

`verum package publish` odczytuje `VERUM_REGISTRY_TOKEN` przed swoim plikiem
poświadczeń. Zobacz [Pakiety cogów](/pl/docs/tooling/cog-packages#publishing), aby poznać
wymagania dotyczące uwierzytelniania i publikacji.

## Pliki konfiguracyjne {#configuration-files}

- **`verum.toml`** — manifest projektu (zobacz [verum.toml](/pl/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — pamięć podręczna prekompilowanego modułu core biblioteki standardowej.
- **`target/.verum-check-cache/v1.bin`** — przyrostowa pamięć podręczna sprawdzania typów.
- **`target/aot-object-cache/`** — pamięć podręczna plików obiektowych AOT.
- **`target/.verum_cache/closure-hashes/`** — pamięć podręczna weryfikacji skrótów domknięć.
- **`.verum/verify-cache`** — trwała pamięć podręczna weryfikacji SMT.

## Zobacz też {#see-also}

- **[System budowania](/pl/docs/tooling/build-system)** — jak wywołania
  zasilają potok kompilacji.
- **[Pakiety cogów](/pl/docs/tooling/cog-packages)** — przepływy pracy
  `verum package`.
- **[Dokumentacja referencyjna → Polecenia CLI](/pl/docs/reference/cli-commands)** — pełna
  dokumentacja referencyjna poszczególnych poleceń ze wszystkimi flagami.
