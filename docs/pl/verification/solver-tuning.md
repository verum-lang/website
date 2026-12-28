---
sidebar_position: 31
title: "Strojenie solvera"
description: "Kompletna dokumentacja referencyjna strojenia niezależnego od solvera silnika weryfikacji formalnej Verum — budżety, strategie, profile, nadpisania dla poszczególnych modułów, parametry podsystemów oraz przepisy przepływów pracy."
locale: "pl"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/pl/docs/verification/solver-tuning"
---

# Strojenie solvera {#solver-tuning}

Ta strona jest **podręcznikiem operatora** niezależnego od solvera
silnika weryfikacji Verum: obejmuje budżety, strategie, profile,
nadpisania dla poszczególnych modułów oraz pokrętła strojenia podsystemów
do eliminacji kwantyfikatorów, interpolacji, weryfikacji statycznej, logiki
separacji, rdzeni niespełnialności (unsat cores), równoległych portfeli
oraz buforowania wyników.

Jeśli chcesz jedynie zwiększyć budżet dla pojedynczej funkcji, użyj
`@verify(thorough)` i nie musisz czytać dalej. Jeśli natomiast musisz
ograniczyć zużycie pamięci w CI, dostroić eliminację kwantyfikatorów lub
interpolację albo zdiagnozować zablokowany dowód, warto dodać tę stronę
do zakładek.

Właściwe implementacje solverów należą do wewnętrznych mechanizmów
kompilatora; publiczne manifesty oraz flagi CLI udostępniają kontrolki na
poziomie strategii i podsystemów, a nie tabele specyficzne dla
konkretnych dostawców backendu.

## Szybkie recepty — od objawu do pokrętła {#symptom-to-knob}

| Objaw | Pierwsze pokrętło do regulacji | Gdzie |
|---|---|---|
| Pojedyncza trudna funkcja przekracza limit czasu | `@verify(thorough)` (2× limit czasu + wyścig portfeli) | Atrybut funkcji |
| Inspekcja wygenerowanych zapytań solvera lub czasów klauzul | `verum verify --dump-smt <DIR>` / `--profile-obligation` | Flaga CLI |
| Budowanie w CI spędza zbyt dużo czasu na weryfikacji | `--timeout <SECS>` lub `[verify] total_budget` | CLI / `verum.toml` |
| Pętle kwantyfikatorów / `forall` zwracające `Unknown` | Dostrojenie eliminacji kwantyfikatorów / limitów MBQI / E-matchingu | `[verify.solver.qe]` |
| Dowód klasy audytowej wymagający weryfikacji krzyżowej | `@verify(certified)` lub `verum verify --mode certified` | Atrybut / CLI |
| Szybkie iteracje podczas prototypowania | `@verify(runtime)` lub `verum verify --mode runtime` | Atrybut / CLI |

---

## Szybki start {#quick-start}

Utrzymuj cele dowodowe w rozstrzygalnej liniowej arytmetyce całkowitoliczbowej (`QF_LIA`), aby solver SMT rozstrzygał je w milisekundach przy domyślnym budżecie solvera:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## Jak czytać tę stronę {#how-to-read-this-page}

Każda podsekcja opisuje **jedną strukturę konfiguracyjną** w stosie
weryfikacji. Dla każdej z nich podano:

- **Właściciel** — który podsystem jest właścicielem danej struktury.
- **Gdzie jest ustawiana** — sekcja manifestu, flaga CLI lub atrybut
  `@verify`.
- **Wartość domyślna** — wartość zwracana przez `Default::default()`.
- **Efekt** — co faktycznie powoduje zmiana tej wartości.
- **Zakres powiązania** — do którego zakresu parametrów adaptera solvera
  (globalnego, Config lub Solver) trafia dane pole; zobacz
  [dyscyplinę zakresów](#parameter-scope-discipline), aby dowiedzieć się,
  dlaczego ma to znaczenie.

Każde wymienione pole steruje odpowiednim wywołaniem solvera.

:::info{title="Konfiguracja w manifeście"}
`[verify.solver]` i jego podtabele są deserializowane z opcją
`deny_unknown_fields`: błędnie zapisany klucz lub nazwa tabeli powoduje
błąd parsowania ze wskazaniem winnego elementu. Częściowa tabela jest w
pełni poprawna — każde pole ma wartość domyślną, więc ustawienie jednego
klucza pozostawia sąsiednie klucze oraz inne tabele nietknięte.

Nazwy podtabel odpowiadają podsystemom weryfikacji: `[verify.solver.qe]`,
`[verify.solver.interpolation]`, `[verify.solver.static]`,
`[verify.solver.bisimulation]`, `[verify.solver.sep_logic]`,
`[verify.solver.unsat_core]`, `[verify.solver.optimizer]`,
`[verify.solver.parallel]` oraz `[verify.solver.cache]`.

Najwyższego poziomu budżety weryfikacji (`solver_timeout_ms`,
`default_strategy`, `total_budget`, `slow_threshold`), nazwane profile
`[verify.profiles.<name>]` oraz nadpisania `[verify.modules."<path>"]`
znajdują się bezpośrednio pod `[verify]`. Dwie wewnętrzne struktury
opisane na tej stronie — `RefinementConfig` oraz `SubsumptionConfig` —
dziedziczą swoje budżety z `[verify]`, zamiast udostępniać dedykowane
tabele w manifeście.
:::

---

## Trzy warstwy strojenia {#three-layers-of-tuning}

Podczas strojenia solvera wartość przepływa przez trzy zagnieżdżone
warstwy:

```
verum.toml [verify.*]            ← trwała polityka projektu
   ↓
Flaga CLI (--solver, --timeout)  ← nadpisanie dla pojedynczego wywołania
   ↓
Atrybut @verify(strategy)        ← nadpisanie dla pojedynczej funkcji
```

Wygrywa warstwa **najbardziej szczegółowa**. Planowana kolejność pierwszeństwa
(od najwyższego → do najniższego; pamiętaj, że `[verify.modules."<path>"]` oraz
`fail_on_divergence` są obecnie parsowane jako przyszłościowe klucze manifestu
i nie są jeszcze podłączone do rozsyłania weryfikacji):

1. Flaga CLI (`verum verify --timeout 60`, w całkowitych sekundach)
2. Aktywny profil manifestu (`[verify.profiles.<name>]` przy użyciu
   `--verify-profile <name>`)
3. Nadpisanie dla modułu w manifeście (`[verify.modules."<path>"]`)
4. Sekcja najwyższego poziomu `[verify]` / `[verify.solver]`
5. Atrybut `@verify(strategy)` na funkcji
6. Wbudowana wartość domyślna

W ramach warstwy 4 (manifest) poniższe struktury stanowią autorytatywny
schemat.

---

## Budżety weryfikacji, profile i nadpisania modułów {#verification-budgets-profiles-and-module-overrides}

Większość projektów potrzebuje wyłącznie ustawień najwyższego poziomu
`[verify]`, nazwanych profili wybieranych przez
`verum verify --verify-profile <name>` oraz nadpisań dla poszczególnych
modułów:

```toml
[verify]
default_strategy      = "formal"     # domyślna wartość @verify (CLI `verum verify` domyślnie używa `--mode proof`)
solver_timeout_ms     = 10_000       # budżet bazowy; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # przyszłościowy klucz manifestu

[verify.modules."crypto.signing"]    # przyszłościowy klucz nadpisania dla modułu
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — podtypowanie typów uściślających {#refinementconfig-refinement-type-subtyping}

**Właściciel**: `verum_types::refinement::RefinementChecker`.

**Gdzie ustawiana**: Sekcja najwyższego poziomu `[verify]`
(`solver_timeout_ms`) oraz nadpisania dla modułów
(`[verify.modules."<path>"]`).

**Kiedy używana**: za każdym razem, gdy kontroler typów dowodzi relacji
podtypowania dla typów uściślających `T{φ1} <: T{φ2}` — czyli wszędzie
tam, gdzie pojawiają się uściślenia, w tym w argumentach funkcji, typach
zwracanych oraz wiązaniach `let`.

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `enable_smt` | `true` | Gdy `false`, następuje powrót do subsumcji wyłącznie syntaktycznej — szybkiej, lecz konserwatywnej (odrzuca poprawne programy wymagające formalnego rozwiązania). |
| `timeout_ms` | `100` | Budżet weryfikacji na jedno zapytanie. Specyfikacja wymaga zakresu 10–500 ms dla sprawdzeń uściśleń; wartości spoza tego przedziału wywołują ostrzeżenie podczas kontroli typów. |
| `enable_cache` | `true` | Memoizuje warunki weryfikacyjne według ich odcisku SHA-256. Wyłączenie wydłuża całkowity czas weryfikacji o ~30%. |
| `max_cache_size` | `10 000` | Limit LRU. Każdy wpis zajmuje ~512 B, więc 10 tys. wpisów ≈ 5 MB. |

**Przepis — szybka informacja zwrotna w IDE**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # większa pamięć podręczna = więcej ponownych użyć
```

**Przepis — rygorystyczne CI**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # hojny limit; w CI liczy się poprawność, nie opóźnienie
```

---

## QEConfig — eliminacja kwantyfikatorów {#qeconfig-quantifier-elimination}

**Właściciel**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Używana przez**: syntezę niezmienników, obliczanie najsłabszego warunku
wstępnego (weakest-precondition), projekcję uściśleń.

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `timeout_ms` | `5 000` | Budżet solvera na jedno wywołanie QE. |
| `max_iterations` | `10` | Zarezerwowane dla iteracyjnej eliminacji kwantyfikatorów (obecnie nieużywane). |
| `use_qe_lite` | `true` | Najpierw wypróbuj taktykę `qe-light` solvera — szybka dla arytmetyki liniowej. |
| `use_qe_sat` | `true` | Wstępnie przetwarzaj metodami SAT formuły zdominowane przez logikę boolowską przed QE. |
| `use_model_projection` | `true` | Projekcja oparta na modelu (model-based projection) dla przypadków nieliniowych. |
| `use_skolemization` | `true` | Awaryjna skolemizacja za pomocą funkcji Skolema, gdy `QE-lite` i projekcja zawiodą. |
| `simplify_level` | `2` | Zobacz poniższą tabelę łańcuchów. |

`simplify_level` odwzorowuje się na eskalujące łańcuchy taktyk solvera:

| Poziom | Łańcuch |
|--------|---------|
| `0` | `skip` (identyczność — brak przepisywania) |
| `1` | `simplify` |
| `2` (domyślny) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Wyższe poziomy dają mniejsze i bardziej czytelne niezmienniki, ale
zajmują więcej czasu. Poziom `0` jest przydatny, gdy chcesz przekazać
wynik QE bezpośrednio do dalszego modułu przepisującego, który posiada
własny upraszczacz.

---

## InterpolationConfig — interpolacja Craiga {#interpolationconfig-craig-interpolation}

**Właściciel**: `verum_smt::interpolation::InterpolationEngine`.

**Używana przez**: weryfikację kompozycyjną (rozbicie trudnego celu na
A ⇒ I, I ∧ B ⇒ ⊥), syntezę niezmienników indukcyjnych (użycie
interpolantu jako kandydata na niezmiennik).

| Pole | Domyślnie | Efekt |
|------|-----------|-------|
| `algorithm` | `MBI` | Wybór: `McMillan` (oparty na dowodzie, najsilniejszy), `Pudlak` (dualny, najsłabszy), `Dual` (łączy oba), `Symmetric` (unika stronniczości McMillana/Pudláka), `MBI` (oparty na modelu, natywny dla solvera), `PingPong` / `Pogo` (wyspecjalizowane). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Uruchom `simplify` na wyniku przed zwróceniem. |
| `timeout_ms` | `Some(5 000)` | Budżet solvera na jedną interpolację; `None` = brak limitu (tylko do uruchomień offline). |
| `proof_based` | `false` | Zarezerwowane dla wariantu awaryjnego opartego na dowodzie. |
| `model_based` | `true` | Zarezerwowane dla wskazówki awaryjnej MBI. |
| `quantifier_elimination` | `true` | Gdy `false`, `project_onto_shared` w MBI pomija QE i zwraca oryginalną formułę. Poprawność McMillana (`A ⇒ I`) zostaje zachowana; połowa `I ∧ B ⇒ ⊥` ulega degradacji. |
| `max_projection_vars` | `100` | Odrzuć projekcję MBI, gdy zbiór eliminacji jest większy — w niektórych teoriach rośnie wykładniczo. |

**Przepis — duże sterty**:

```toml
[verify.solver.interpolation]
algorithm              = "MBI"
quantifier_elimination = false   # ~30% redukcji narzutu kodera
max_projection_vars    = 50      # wcześniejsze wycofanie przy eksplozji złożoności
```

---

## StaticVerificationConfig — granice i bezpieczeństwo {#staticverificationconfig-bounds-safety}

**Właściciel**: `verum_smt::static_verification::StaticVerifier`.

**Używana przez**: eliminację sprawdzeń czasu wykonania w trakcie
kompilacji (sterowana wewnętrznie przez `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination`).

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `timeout_ms` | `30 000` | Globalny czas rzeczywisty (wall-clock) dla całego przebiegu weryfikatora. |
| `constraint_timeout_ms` | `100` | Budżet solvera na pojedyncze ograniczenie — wyzwala łagodną degradację (ograniczenie pozostaje w grafie sterowania czasu wykonania zamiast zostać wyeliminowane). |
| `enable_proofs` | `true` | Żądaj generowania dowodów przez solver. |
| `enable_unsat_cores` | `true` | Wyodrębniaj minimalne rdzenie niespełnialności (unsat cores) na potrzeby diagnostyki. |
| `minimize_cores` | `true` | Iteruj w celu znalezienia *minimalnego* rdzenia (bardziej kosztowne). |
| `enable_caching` | `true` | Wyszukiwanie w pamięci podręcznej dowodów między uruchomieniami. |
| `max_cache_size` | `10 000` | Limit LRU dla pamięci podręcznej dowodów. |
| `enable_parallel` | `false` | Zarezerwowane — obecne konteksty adaptera solvera nie implementują Send/Sync. |
| `num_workers` | `cpus().max(4)` | Zarezerwowane. Ograniczone od dołu wartością 4, więc maszyna 2-rdzeniowa i tak rejestruje 4. |
| `auto_tactics` | `true` | Używaj automatycznego doboru taktyk solvera podczas konstruowania solverów. |
| `memory_limit_mb` | `Some(4096)` | Limit pamięci dla całego procesu — zobacz [dyscyplinę zakresów parametrów](#parameter-scope-discipline), dlaczego jest globalny, a nie przypisany do pojedynczego solvera. |

---

## Silnik punktu stałego — klauzule Horna i relacje rekurencyjne {#fixedpoint-engine-horn-clauses-and-recursive-relations}

Interfejs API integracji w języku Rust `verum_smt::fixedpoint::FixedPointEngine`
rozwiązuje ograniczone klauzule Horna (CHC) oraz relacje rekurencyjne
za pomocą wewnętrznego solvera punktu stałego kompilatora. Rejestracja
relacji przekazuje jej deklarację do silnika i zwraca współdzielony
uchwyt. Deklaracja zachowuje dokładne typy argumentów, w tym szerokości
wektorów bitowych oraz nazwane sorty. Fakty zachowują wartości literałów;
klauzule Horna wiążą swoje zadeklarowane zmienne uniwersalnie i zachowują
swoje ograniczenia. `RecursivePredicate.vars`, `DatalogRule.vars` oraz
`CHC.vars` jawnie deklarują te wiązania; niezadeklarowane stałe
symboliczne są odrzucane. Każda rekurencyjna przesłanka i strażnik
uczestniczą w implikacji. Definicje rekurencyjne są w pełni walidowane
przed zainstalowaniem ich reguł. Sama rejestracja relacji nie dodaje
żadnych faktów. Niezainicjowany cykl rekurencyjny nie wyprowadza więc
niczego w najmniejszym punkcie stałym.

Dla zapytania o wyprowadzalność wynik `Sat` oznacza, że pytany atom
wynika z zarejestrowanych reguł, natomiast `Unsat` oznacza, że nie wynika.
`Unknown` jest wynikiem nierozstrzygającym; nie wolno na jego podstawie
zamykać zobowiązania dowodowego. Limity silnika i zasobów ustawia się za
pomocą niezależnych od solvera parametrów silnika przekazywanych do
`set_params`. Odpowiedź solvera nie stanowi certyfikatu dowodu
sprawdzonego przez zaufane jądro.

`validate_solution` sprawdza kompletną proponowaną interpretację względem
każdej oryginalnej reguły, asercji tła oraz dostarczonej własności
globalnej. Każda relacja ma jawne, rozróżnialne parametry symboliczne w
kolejności zgodnej z zarejestrowanymi argumentami. Jej ciało musi być
bezkwantifikatorową formułą teoriową nad tymi parametrami; odwołania do
predykatów rekurencyjnych, niezwiązane symbole oraz ukryte definicje
funkcji są odrzucane. Brakujące lub nieznane interpretacje oraz
niezgodne typy argumentów powodują błędy. Fałszywa asercja tła jest
sprawdzana jako zobowiązanie, zamiast zakładać, że czyni każdy dowód
wakuacyjnym.

Walidacja używa świeżego solvera i akceptuje rozwiązanie tylko wtedy, gdy
każde zanegowane zobowiązanie jest niespełnialne.
`validate_solution_with_config` przyjmuje dla tego sprawdzenia
`ContextConfig`; wynik nierozstrzygający zachowuje swój powód jako błąd.
Akceptacja ustanawia indukcyjne nadprzybliżenie, a nie najmniejszy punkt
stały czy poprawność programu źródłowego. Surowe odpowiedzi na zapytania
są udostępniane osobno i nie są konwertowane na puste rozwiązania. Ciało
predykatu takie jak `x >= 0` jest własnością stanów tej relacji, a nie
bezwarunkowym niezmiennikiem globalnym.

`RecursiveProgramVerifier.verify_recursive_program` sprawdza jawny
`RecursiveProgram`: deklaracje relacji, reguły Horna oraz uniwersalnie
kwantyfikowane wartości `VerificationCondition`. Każdy warunek wiąże
swoje wejścia, wyjścia i zmienne pośrednie, określa osiągalne hipotezy
relacji oraz ograniczenia ścieżki, a także formułuje wymaganą asercję.
Wszystkie relacje są rejestrowane przed regułami, co umożliwia wzajemną
rekurencję. Brakujące definicje lub warunki bezpieczeństwa, nieznane
relacje, niezwiązane zmienne oraz niezgodne typy skutkują błędami;
celowo pusta relacja wymaga jawnej reguły z fałszywym strażnikiem.

Weryfikator obniża negację każdej asercji do świeżej relacji naruszenia.
Zwraca `Verified` tylko wtedy, gdy każde naruszenie jest nieosiągalne,
lub `Refuted` z indeksem niespełnionego warunku oraz ewentualną surową
odpowiedzią backendu. Wynik nieznany stanowi błąd, w tym w przypadku
wyczerpania zasobów. Każde wywołanie używa świeżego silnika, dzięki czemu
poprzednie modele i nieudane rejestracje nie wpływają na późniejsze
sprawdzenia. `verify_recursive_program_with_params` przyjmuje parametry
silnika punktu stałego i zasobów; domyślne wywołanie używa algorytmu
SPACER CHC oraz standardowego limitu czasu weryfikacji.

Dotyczy to częściowej poprawności dostarczonego modelu. Wywołujący musi
wykazać, że jego reguły pokrywają faktyczny program, a warunki wyrażają
zamierzony kontrakt. Terminacja jest osobnym sprawdzeniem nad jawnym
modelem wywołań własnych i funkcją rankingu; żaden z tych wyników nie
ustanawia zgodności ze źródłem ani nie dostarcza certyfikatu
sprawdzonego przez zaufane jądro.

Jest to API integracji solvera w języku Rust, a nie adnotacja źródłowa
Verum.

---

## SubsumptionConfig — mechanizmy wewnętrzne podtypowania uściśleń {#subsumptionconfig-refinement-subtyping-internals}

**Właściciel**: `verum_smt::subsumption::SubsumptionChecker`.

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `cache_size` | `10 000` | Limit LRU dla pamięci podręcznej wyników. |
| Limit czasu na zapytanie | `100` ms | Budżet weryfikacji na jedno zapytanie w `SubsumptionConfig`. **Aktualizowane dynamicznie** za każdym razem, gdy zmienia się `RefinementConfig.timeout_ms` lub `[verify].solver_timeout_ms`, dzięki czemu nowy budżet zaczyna obowiązywać natychmiast. |

Jest to struktura wewnętrzna; zazwyczaj nie konfiguruje się jej
bezpośrednio — propagują tu wartości `[verify].solver_timeout_ms` oraz
`RefinementConfig.timeout_ms`.

---

## Funkcje rankingu nad przejściami ze strażnikami {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` przyjmuje jawne parametry
symboliczne, predykat dziedziny, argumenty następnika ze strażnikami oraz
`ContextConfig`. Dowodzi, że dziedzina implikuje zarówno nieujemną
całkowitą rangę, jak i dodatkowe ograniczenie kandydata. Dla każdego
przejścia dziedzina i strażnik ścieżki muszą implikować, że równoczesne
argumenty następnika pozostają w dziedzinie i ściśle zmniejszają rangę.
Dodatkowe ograniczenie jest dowodzone, a nigdy zakładane w celu ukrycia
kontrprzykładów.

Tylko `Unsat` dla każdego zanegowanego zobowiązania liczy się jako
sukces. `false` obala kandydującą rangę; nie dowodzi nieterminacji.
Wynik `Unknown` solvera oraz źle uformowane modele zwracają błędy.
Parametry muszą być rozróżnialnymi stałymi symbolicznymi, a każdy
następnik musi mieć dokładnie odpowiadający sort. Ustawienia zasobów
mają zastosowanie do każdego zobowiązania.

`RecursiveProgramVerifier::verify_termination` używa tego samego
kontrolera z jawnymi parametrami funkcji oraz wywołaniami własnymi ze
strażnikami. Są to interfejsy API modeli w języku Rust; nie certyfikują
one dowolnych ciał źródłowych, pominiętych krawędzi rekurencji, wzajemnej
rekurencji, semantyki przepełnienia liczb całkowitych ani odtwarzania
dowodów w jądrze. Adaptery źródłowe muszą dostarczyć każde istotne
przejście i uwzględnić wykonanie pośrednie.


### Sprawdzanie strukturalnych ciał pętli {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` sprawdza jawny predykat
wejścia, niezmiennik, ciało, warunek wyjścia oraz warunek końcowy.
Inicjalizacja musi wynikać z predykatu wejścia i zadeklarowanych typów
skalarnych. Zachowanie sprawdza niezmiennik w faktycznym stanie
następnika, a wystarczalność wyjścia sprawdza warunek końcowy.
`verify_termination_in_domain` używa tego samego obniżania ciała oraz
współdzielonego weryfikatora rankingu, aby dowieść nieujemności,
domknięcia w dziedzinie oraz ścisłego malenia. Wywołujący musi ponadto
dowieść wejścia do dostarczonej dziedziny.

Obsługiwane ciało składa się z wyrażeń `Int` i `Bool`, przypisań
sekwencyjnych, prostych wiązań lokalnych o zasięgu leksykalnym, bloków
oraz rozgałęzień warunkowych. Każde przypisanie odczytuje stan
poprzedzający. Gałęzie łączą się poprzez typowane wyrażenia warunkowe,
zachowując obie ścieżki bez wyliczania kombinacji ścieżek; ogony bloków i
przesłonięte wiązania zachowują swoje znaczenie leksykalne. Wykonywane
dodawanie, odejmowanie, mnożenie i negacja muszą mieścić się w
granicach 64-bitowych liczb ze znakiem w każdym kroku pośrednim. Warunki
rozgałęzień i krótkiego spięcia boolowskiego strzegą tych zobowiązań
bezpieczeństwa. Termy specyfikacji stosują matematyczną arytmetykę
całkowitą nad ograniczonymi stanami źródłowymi.

Nieznane nazwy, niezgodne typy oraz nieobsługiwane skutki zwracają
błędy. Wywołania, mutacje referencji lub agregatów, zagnieżdżone pętle,
wczesne transfery sterowania, strażniki wzorców, dzielenie, reszta z
dzielenia oraz operacje bitowe wymagają dodatkowej semantyki i są
odrzucane. Starsze API `verify_loop_invariant` nie dostarcza założeń
wejściowych poza typami; `verify_termination` nie dostarcza ani
ograniczenia dziedziny, ani warunku wyjścia. Żadne z nich nie wnioskuje
brakujących założeń z kandydującego niezmiennika ani rankingu. Te
interfejsy API w języku Rust weryfikują obsługiwany fragment AST; nie
certyfikują dowolnego wyjścia kompilatora ani nie wytwarzają
certyfikatów jądra.


### Skalarne warunki ramowe {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` używa tego samego
sprawdzonego przejścia źródłowego, aby dowieść, że każda zmienna stanu
spoza listy `modifies` zachowuje swoją pierwotną wartość po powrocie.
Sprawdza całe ciało, w tym zagnieżdżone bloki, gałęzie, zmienne lokalne
o ograniczonym zasięgu oraz pośrednie bezpieczeństwo arytmetyczne.
Uproszczone API `verify_frame_condition` zakłada na wejściu wyłącznie
zadeklarowane typy. Nieznane nazwy na liście `modifies` powodują błędy,
a zezwolenie na zmianę wszystkich zmiennych nie omija walidacji ciała.
Powodzeniem kończy się wyłącznie udowodnione zobowiązanie; kontrprzykłady
i nierozstrzygające wyniki solvera są błędami.

Jest to warunek ramowy stanu końcowego dla obsługiwanego fragmentu
skalarnego. Tymczasowy zapis, po którym następuje przywrócenie wartości,
może go spełnić. Nie jest to gwarancja śladu zapisu, aliasingu sterty
ani interferencji współbieżnej; wywołania i operacje pamięciowe wymagają
własnej sprawdzonej semantyki, zanim te interfejsy API będą mogły je
zaakceptować.

---

## BisimulationConfig — równoważność koindukcyjna {#bisimulationconfig-coinductive-equivalence}

**Właściciel**: `verum_smt::coinductive::BisimulationChecker`.

**Zakres**: kontroler obserwacji na poziomie wyrażeń w języku Rust. Sam
schemat typu źródłowego nie jest w stanie ustanowić największego punktu
stałego ani produktywności.

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `max_depth` | `100` | Twardy limit rozwijania rekurencyjnego destruktora. Wyczerpanie zwraca `Unknown`. |
| `timeout_ms` | `30 000` | Budżet solvera na jedno zapytanie. |
| `generate_counterexamples` | `true` | Gdy `false`, pozostawia miejsce na kontrprzykład jako `None`, aby zaoszczędzić pracę formatowania — przydatne, gdy potrzebna jest tylko odpowiedź boolowska. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` sprawdza skończone obserwacje; wyczerpanie jest nierozstrzygające. `CoinductiveHypothesis` nie może zamknąć nierozwiązanych obserwacji rekurencyjnych. `GreatestFixpoint` wymaga rozwiązanego modelu i w API wyłącznie wyrażeniowym zwraca wynik nieznany. `Hybrid` zachowuje te ograniczenia. |

### Koindukcja nad modelem typowanym {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` sprawdza kandydującą relację
`R` nad parami stanów symbolicznych. Reprezentacje lewego i prawego stanu
mogą mieć różne sorty; każdy stan początkowy i następnik musi zachować
sort swojej strony. Każda para obserwacji musi mieć pasujące sorty.

Model dostarcza stany początkowe, pary obserwacji oraz pary następników.
`verify(ContextConfig)` zamyka następujące zobowiązania:

1. Para początkowa należy do `R`.
2. Każda para w `R` ma równe obserwacje, dla **każdej** pary obserwacji.
3. Każda para następników każdej pary w `R` należy do `R`.

Łącznie dwa ostatnie zobowiązania wyrażają `R ⊆ F(R)`, gdzie `F` łączy
koniunkcją równość obserwacji z przynależnością wszystkich par następników
do jej argumentu relacyjnego. Ten argument występuje wyłącznie
pozytywnie, więc `F` jest monotoniczna. Koindukcja daje wówczas
przynależność pary początkowej do największego punktu stałego `F`.
Wyrażenia mogą zależeć od obu stanów symbolicznych: jest to model ich
łącznego zachowania, a nie założenie niezależnych implementacji.

Każde zobowiązanie jest sprawdzane pytaniem, czy jego negacja jest
spełnialna. Tylko `Unsat` je zamyka. `CandidateRefuted` identyfikuje
niespełnione zobowiązanie i zawiera kontrprzykład solvera, jeśli jest
dostępny; odrzucony kandydat nie dowodzi, że stany początkowe są
nierównoważne. `Unknown` pozostaje nierozstrzygające, a skonfigurowana
polityka zasobów ma zastosowanie do każdego zapytania solvera.

Ustanawia to twierdzenie o dostarczonym modelu. Powiązanie obserwacji i
następników z faktycznym wykonaniem źródłowym, dowiedzenie produktywności
oraz odtworzenie dowodu w jądrze dowodzenia Verum stanowią osobne
zobowiązania. Kontroler wyłącznie wyrażeniowy nie konstruuje tej
odpowiedniości automatycznie.

---

## SepLogicConfig — logika separacji {#seplogicconfig-separation-logic}

**Właściciel**: `verum_smt::separation_logic::SepLogicEncoder`.

**Używana przez**: weryfikację kształtu sterty (listy powiązane,
drzewa, predykaty grafowe).

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `entailment_timeout_ms` | `5 000` | Budżet solvera na pojedyncze wyniknięcie (entailment). |
| `max_unfolding_depth` | `10` | Limit rozwijania predykatów rekurencyjnych (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Bramkuje `infer_frame`; gdy `false`, zwraca typowany błąd, dzięki czemu wywołujący potrzebujący tylko ważności wynikania pomijają obliczanie reszty (~30% redukcji kodera na dużych stertach). |
| `enable_symbolic_execution` | `true` | Zarezerwowane — funkcja nie jest jeszcze domyślnie włączona w koderze. |
| `enable_caching` | `true` | Zarezerwowane — infrastruktura pamięci podręcznej kodowania istnieje, lecz nie jest jeszcze odczytywana. |

---

## UnsatCoreConfig — wyodrębnianie minimalnych rdzeni {#unsatcoreconfig-minimal-core-extraction}

**Właściciel**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Używana przez**: raportowanie błędów typów uściślających (które
klauzule są ze sobą sprzeczne?), debugowanie przeszukiwania dowodów.

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `minimize` | `true` | Iteruj w celu znalezienia *minimalnego* rdzenia. |
| `quick_extraction` | `false` | Zamień minimalność na szybkość — zwróć pierwszy rdzeń niespełnialności znaleziony przez solver. |
| `max_iterations` | `100` | Limit liczby iteracji minimalizacji. |
| `timeout_ms` | `Some(10 000)` | Budżet solvera na jedno wyodrębnienie — łączony w tym samym obiekcie `Params`, który ustawia `unsat_core: true`. |
| `proof_based` | `false` | Użyj API dowodowego solvera zamiast śledzenia założeń — wolniejsze, lecz bardziej precyzyjne. |

---

## ParallelConfig — portfel + cube-and-conquer {#parallelconfig-portfolio-cube-and-conquer}

**Właściciel**: `verum_smt::parallel::ParallelSolver`.

**Używana przez**: tryby `@verify(thorough)` oraz `@verify(certified)` —
wiele wątków roboczych solvera ściga się, aby zamknąć ten sam cel.

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `num_workers` | `cpus()` | Liczba wątków roboczych. |
| `strategies` | `default_strategies()` | Lista strategii na wątek roboczy (logika, taktyki, ziarno). |
| `timeout_ms` | `Some(30 000)` | Globalny limit czasu. |
| `enable_sharing` | `true` | **Szersza bramka** — musi być `true`, aby zaszła *jakakolwiek* wymiana między wątkami roboczymi. |
| `enable_lemma_exchange` | `true` | Bramka dla funkcji; działa tylko wtedy, gdy `enable_sharing` również ma wartość `true`. |
| `race_mode` | `true` | Pierwszy, który zakończy, przerywa pozostałe. |
| `lemma_exchange_interval_ms` | `500` | Jak często wątki robocze wymieniają wyuczone klauzule. |
| `max_lemmas_per_exchange` | `10` | Limit rozmiaru ładunku na rundę. |
| `enable_cube_and_conquer` | `false` | Partycjonowanie przestrzeni przeszukiwań. |
| `cubes_per_worker` | `4` | Docelowa liczba partycji. |

**Przepis — deterministyczna weryfikacja**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # brak komunikacji krzyżowej
race_mode       = false   # wszystkie wątki kończą pracę; stabilny wynik
num_workers     = 1       # pojedynczy wątek dla pełnej powtarzalności
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Właściciel**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (podsystem optymalizacji modulo teorie).

**Używana przez**: optymalizację modulo teorie (uściślanie typu
best-effort, rozwiązywanie ważonych ograniczeń miękkich).

| Pole | Domyślnie | Efekt |
|------|-----------|-------|
| `incremental` | `true` | Bramkuje manipulację zakresem `push` / `pop`. Gdy `false`, `push`/`pop` nie wykonują żadnej operacji (sparowane, aby stos pozostał zrównoważony). |
| `max_solutions` | `Some(100)` | Limit wyliczania frontu Pareto. Nie jest nieograniczony — front szerszy niż 100 zostaje obcięty. |
| `timeout_ms` | `Some(30 000)` | Budżet solvera na jedno zapytanie. |
| `enable_cores` | `true` | Wyodrębniaj rdzenie niespełnialności do debugowania ograniczeń miękkich. |
| `method` | `Lexicographic` | `Lexicographic` (priorytetyzowana) / `Pareto` (front) / `Independent` / `Box` (ramka ograniczająca). |

---

## CacheConfig — pamięć podręczna wyników weryfikacji {#cacheconfig-verification-result-cache}

**Właściciel**: `verum_smt::verification_cache::VerificationCache`.

**Używana przez**: ponowne wykorzystanie wyników SMT pomiędzy
kompilacjami (`.verum/verify-cache`).

| Pole | Domyślnie | Efekt |
|------|----------:|-------|
| `max_size` | `2 000` | Limit liczby wpisów. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Limit pamięci (bajty `u64`). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Czas wygaśnięcia wyniku (tabela TOML `std::time::Duration`). |
| `statistics_driven` | `true` | Gdy `false`, buforuj wszystko. Gdy `true`, uzależniaj zapisy do pamięci podręcznej od statystyk solvera. |
| `min_decisions_to_cache` | `1 000` | ≥ tyle decyzji SMT → zapisz w pamięci podręcznej. |
| `min_conflicts_to_cache` | `100` | ≥ tyle konfliktów → zapisz w pamięci podręcznej. |
| `min_solve_time_ms` | `100` | ≥ tyle czasu upłynęło → zapisz w pamięci podręcznej. |
| `distributed_cache` | `None` | Opcjonalna tabela `DistributedCacheConfig` (`{ s3_url, cache_dir, trust, verify_signatures }`); dla samego ciągu URL użyj `[verify].distributed_cache` na najwyższym poziomie. |

Buforowanie sterowane statystykami uruchamia się wyłącznie dla wywołujących
kierujących zapytania przez `VerificationCache::insert_with_stats`.
Domyślna ścieżka `get_or_verify` używa bezwarunkowego `insert`, więc
powyższe progi statystyk mają zastosowanie tylko wtedy, gdy wywołujący
jawnie przekazują statystyki.

---

## Dyscyplina zakresów parametrów {#parameter-scope-discipline}

Warstwa SMT ma trzy odrębne zakresy parametrów, które **nie są
wymienne** — nawet dla tego samego klucza parametru:

| Zakres | Mechanizm | Trwałość |
|--------|-----------|----------|
| Globalny | Globalny dla procesu parametr czasu wykonania | Ogólnoprocesowy; wygrywa ostatnie wywołanie. |
| Kontekstu | Opcje konstruowania kontekstu weryfikacji | Stosowane podczas inicjalizacji nowego kontekstu. |
| Zapytania | Parametry solvera dla pojedynczego zapytania | Ograniczone do pojedynczego wywołania sprawdzenia. |

Zweryfikowane umiejscowienie zakresów dla każdej kontrolki weryfikacji:

| Kontrolka | Globalny | Kontekstu | Zapytania |
|-----------|:--------:|:---------:|:---------:|
| Limit pamięci (`memory_limit_mb`) | Obsługiwany | Ignorowany | Błędnie trasuje zapytania |
| Ziarno powtarzalności | Obsługiwany | Częściowy | Obsługiwany |
| Automatyczny wybór taktyk (`auto_tactics`) | Obsługiwany | Obsługiwany | Nieobsługiwany |
| Generowanie dowodów (`enable_proofs`) | Obsługiwany | Obsługiwany | Nieobsługiwany |
| Limit czasu (`timeout_ms`) | Częściowy | Obsługiwany | Obsługiwany |
| Wyodrębnianie rdzeni niespełnialności (`enable_unsat_cores`) | Nieobsługiwany | Obsługiwany | Obsługiwany — musi trafić do tej samej partii parametrów co limit czasu |
| Strategia kwantyfikatorów | nie dotyczy | nie dotyczy | Obsługiwany (opcja dla zapytania) |

:::warning{title="Nie ufaj swojej intuicji"}
Parametr, który wygląda na możliwy do ustawienia w dowolnym zakresie,
często taki nie jest. Zachowanie adaptera polegające na cichym
ignorowaniu sprawia, że błędny wybór daje tryb awarii typu „konfiguracja
wydaje się działać”, który ujawnia się dopiero pod obciążeniem
(`memory_max_size` to klasyczny przykład: ustawienie go w `Config`
pozwala na pomyślną kompilację, lecz adapter ignoruje limit; ustawienie
go w `Solver` powoduje błędne trasowanie prostych zapytań).

Jeśli dodajesz nowy parametr do weryfikatora, **zweryfikuj go
empirycznie** w każdym zakresie przed zatwierdzeniem. Zestaw testów
zgodności weryfikatora zawiera testy regresyjne dla każdego parametru
podłączonego w ten sposób.
:::

### Wywołania parametrów solvera są destruktywne {#solver-parameter-calls-are-destructive}

Subtelna pułapka na granicy adaptera: zastosowanie zestawu parametrów do
działającej instancji solvera *zastępuje* jej bieżący stan parametrów.
Weryfikator scala wszystkie opcje strojone dla pojedynczego solvera w
jedno zbiorcze zastosowanie na zapytanie, dzięki czemu dwa sąsiednie
wywołania nie mogą przypadkowo wymazać wzajemnie swoich ustawień. Zestaw
testów zgodności ma test regresyjny utrwalający to zachowanie scalania.

---

## Typowe przepływy pracy {#common-workflows}

### Wrażliwe na opóźnienia (IDE / podczas pisania) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # tańsze

[verify.solver.cache]
max_size          = 100_000  # większe okno ponownego użycia
ttl               = { secs = 604_800, nanos = 0 }  # 7 dni (tabela std::time::Duration; lub ustaw [verify].cache_ttl = "7d")
```

### CI / kompilacje produkcyjne {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # usuń heurystyczny niedeterminizm
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinizm
race_mode         = false
num_workers       = 1
```

### Głębokie debugowanie dowodów {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # wolne, ale precyzyjne
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # brak ponownego użycia zakresu — czysty stan na zapytanie
```

### Ultrakonserwatywne (wydania / artefakty certyfikowane) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Telemetria i inspekcja {#telemetry-inspection}

Po kompilacji z `verum build --smt-stats` lub uruchomieniu
`verum verify` sprawdź, co faktycznie osiągnęło każde ustawienie:

```bash
verum smt-stats              # czytelne dla człowieka
verum smt-stats --json       # czytelne maszynowo
verum smt-stats --reset
```

Wyjście zawiera łączną liczbę celów, średni i łączny czas rozwiązywania,
wyniki, liczniki rozsyłania strategii, kondycję walidacji krzyżowej oraz
liczniki celów dla poszczególnych teorii, odsetek rozwiązanych i średni
czas w milisekundach. Użyj go, aby potwierdzić, że zmiana strojenia
przyniosła oczekiwany efekt przed zatwierdzeniem manifestu.

---

## Zobacz także {#see-also}

- **[Architektura → Integracja SMT](/pl/docs/architecture/smt-integration)** —
  jak konfiguracje przepływają z sesji do solvera.
- **[Dokumentacja → verum.toml](/pl/docs/reference/verum-toml)** —
  pełny schemat `[verify]`.
- **[Weryfikacja → Trasowanie SMT](./smt-routing.md)** —
  logika wyboru backendu dla poszczególnych teorii.
- **[Weryfikacja → Wydajność](./performance.md)** —
  kompromisy między kosztem a kompletnością w różnych strategiach.
- **[Weryfikacja → Przepływ pracy CLI](./cli-workflow.md)** —
  nadpisania dla pojedynczego wywołania i zarządzanie budżetem.
