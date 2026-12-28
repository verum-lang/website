---
sidebar_position: 6
title: Verum.toml
description: "Dokumentacja Verum: Verum.toml."
locale: "pl"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/pl/docs/reference/verum-toml"
---

# `Verum.toml` — Dokumentacja manifestu {#verum-toml-manifest-reference}

Kanonicznym manifestem projektu jest `Verum.toml`. CLI odczytuje również starszą
pisownię `verum.toml`, preferując plik kanoniczny, gdy istnieją oba. Generator
szkieletu projektu nadal zapisuje nazwę małymi literami. W jednym projekcie
należy utrzymywać jeden manifest.

Ta strona opisuje schemat hostowego CLI. API
[`core.cog.manifest`](/pl/docs/stdlib/cog#manifest) po stronie języka Verum ma
osobny schemat i nie jest parserem używanym przez hostowe CLI.

## Szybki start {#quick-start}

Zamodeluj ustawienia profili dev i release w kodzie Verum obok manifestu
`Verum.toml` swojego projektu:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Przykład minimalny {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — tożsamość pakietu {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # wymagane
version     = "0.1.0"                # wymagane
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

Sekcja `[cog]` służy wyłącznie do przechowywania metadanych. Pola `edition`,
`profile`, `rust-min`, `readme`, `documentation` oraz `verification` **nie**
są rozpoznawanymi polami — odpowiadające im pojęcia znajdują się w poniższych
sekcjach.

## `[language]` — profil języka {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Profil | `unsafe` | Typy zależne | Grupa docelowa |
|--------|----------|--------------|----------------|
| `application` (domyślny) | ✗ | opcjonalne (opt-in) | ~80% użytkowników — brak `unsafe`, uściślenia + sprawdzenia w czasie wykonania |
| `systems`               | ✓ | ✓ | alokatory, sterowniki, kod systemu operacyjnego |
| `research`              | ✗ | ✓ + wymagana weryfikacja | kod intensywnie wykorzystujący dowody (dowody formalne, brak `unsafe`) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Zwróć uwagę na pisownię ze **znakiem podkreślenia**: `dev_dependencies`,
a nie `dev-dependencies`.

Szczegółowe pola zależności: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional` oraz `default-features` (alias `default_features`).
Nieznane pola są odrzucane, w tym `ipfs`, `registry`, `package` oraz
`workspace`.

W przypadku publikacji źródeł każdy wpis w `[dependencies]` wymaga jawnego,
poprawnego wymagania dotyczącego wersji. Szczegółowe wpisy zachowują listę cech
oraz obie opcje logiczne. Pola źródła (`path`, `git`, `branch`, `tag`, `rev`)
są odrzucane nawet wtedy, gdy podano wersję; publikacja ich nie przepisuje.
Jawne `"*"` jest akceptowane, natomiast brak wersji stanowi błąd. Zobacz
[Pakiety Cog](/pl/docs/tooling/cog-packages#dependencies).

### Wymagania dotyczące wersji {#version-requirements}

Publikacja akceptuje wymagania dotyczące wersji zgodne z Cargo.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — dokładnie 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — jawny zakres.
- `0` i `^0` akceptują stabilne wersje `0.x`. `^0.0` akceptuje stabilne wersje `0.0.x`.

Podaj pojedynczy symbol wieloznaczny (`*`, `x` lub `X`) albo maksymalnie 32
porównania rozdzielone przecinkami. Wszystkie porównania muszą być spełnione.
Spacje ASCII są dozwolone wokół operatorów i przecinków. Puste ciągi znaków,
`||` oraz `>=1.4 <2.0` są nieprawidłowe. Zobacz
[dopasowywanie wersji wstępnych](/pl/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI akceptuje opcje `verum build --features gpu` oraz `--all-features`.
Publikacja zachowuje deklaracje cech i opcje zależności. Aktywacja zależności
opcjonalnych przez konsumenta, domyślnych cech oraz przechodnia unifikacja cech
nie są jeszcze w pełni zintegrowane; zadeklarowanie tych pól nie gwarantuje,
że wszystkie krawędzie zależności zostaną wybrane poprawnie.

## `[build]` — podstawowe ustawienia budowania {#build-basic-build-settings}

```toml
[build]
# Ustawienia aktywne
windows_subsystem = "console"        # console | gui (tylko Windows PE; CLI --windows-subsystem ma pierwszeństwo)
strict_codegen    = false            # podnosi tolerowane pominięcia klasy błędów do twardych błędów (--strict-codegen ma pierwszeństwo)

# Ustawienia przyszłościowe (parsowane i walidowane, jeszcze niepodłączone do potoku budowania)
target            = "native"         # aktywna kontrolka: [llvm].target_triple lub CLI --target
opt_level         = 2                # aktywna kontrolka: [profile.<dev|release>].opt_level
incremental       = true             # przyszłościowe
lto               = false            # aktywna kontrolka: [linker].lto lub CLI --lto
codegen_units     = 16               # przyszłościowe
panic             = "unwind"         # przyszłościowe (unwind | abort)
```

:::note{title="Aktywne a przyszłościowe pola [build]"}
Wyłącznie `windows_subsystem` i `strict_codegen` w sekcji `[build]` są
podłączone do potoku budowania. Pozostałe pola (`target`, `opt_level`,
`incremental`, `lto`, `codegen_units` oraz `panic`) są parsowane i walidowane
przez mechanizm ładowania manifestu, który emituje diagnostykę debugowania,
gdy ustawiono im wartości inne niż domyślne, lecz nie wpływają jeszcze na
generowanie kodu. Do aktywnego sterowania użyj `[llvm].target_triple` /
`--target`, `[profile.<dev|release>].opt_level` oraz
`[linker].lto` / `--lto`.
:::

`windows_subsystem` określa, czy pliki wykonywalne Windows PE przydzielają okno
konsoli przy uruchomieniu (`/SUBSYSTEM:CONSOLE` vs `/SUBSYSTEM:WINDOWS`), i jest
ignorowane na platformach innych niż Windows. Kolejność pierwszeństwa to
`--windows-subsystem`, następnie `[build].windows_subsystem`, następnie atrybut
`@gui` / `@console` na poziomie kodu źródłowego przy `fn main`, a na końcu
`console`.

`strict_codegen = true` podnosi tolerowane pominięcia klasy błędów podczas
obniżania VBC do twardych błędów budowania, pozostawiając nieredukowalne
pominięcia jako tolerowane. Kolejność pierwszeństwa to `VERUM_STRICT_CODEGEN=1`,
następnie `--strict-codegen`, następnie `[build].strict_codegen`, a na końcu
`false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Nadpisania dla poszczególnych profili. Istnieją cztery podtabele — `[profile.dev]`,
`[profile.release]`, `[profile.test]` oraz `[profile.bench]` — każda zawiera
ten sam zestaw dziesięciu opcjonalnych kluczy:

```toml
[profile.release]
tier             = "1"               # "0" interpreter | "1" aot (aliasy są akceptowane)
verification     = "certified"       # zobacz tabelę "Poziomy weryfikacji" poniżej
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # pomiń, aby użyć wyboru kompilatora
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` akceptuje ciągi znaków `"0"`, `"interpreter"`, `"interp"` dla trybu
interpretera oraz `"1"`, `"aot"`, `"release"`, `"native"` dla AOT. `cbgr_checks`
zapisywane jest w konwencji kebab-case, zgodnie z
[trójpoziomowym modelem referencji](/pl/docs/language/cbgr): `optimized` pozwala
analizie ucieczki pominąć sprawdzenia, których bezpieczeństwo potrafi udowodnić,
`proven` sprawdza tylko to, czego nie udało się udowodnić, a `audit-points`
ogranicza sprawdzenia do punktów granicznych. Każdy klucz i każda podtabela są
opcjonalne; brak sekcji `[profile.release]` powoduje użycie domyślnych ustawień
kompilatora dla wydania.

### Poziomy weryfikacji — drabina trzynastu strategii {#verification-levels-fourteen-strategy-ladder}

Pole `verification` każdej podtabeli `[profile.*]` akceptuje jeden z czternastu
ciągów znaków pisanych małymi literami: trzynaście strategii weryfikacji
dopuszczanych przez gramatykę oraz znacznik `none` występujący wyłącznie po
stronie narzędzi. Strategie są uporządkowane na ściśle monotonicznej drabinie
liczb porządkowych ν, dzięki czemu promocje są zawsze sprawdzane w jednym
kierunku (łagodna → ścisła).

Ponieważ `VerificationLevel` deserializuje warianty z nazwami pisanymi małymi
literami (bez znaków podkreślenia), w `[profile.*].verification` trzy strategie
wielowyrazowe zapisuje się bez podkreśleń (`complexitytyped`, `coherentstatic`,
`coherentruntime`), natomiast atrybuty źródłowe `@verify(...)` stosują pisownię
gramatyki ze znakami podkreślenia (`complexity_typed`, `coherent_static`,
`coherent_runtime`).
`[verify].default_strategy` waliduje względem dziewięciu strategii
solvera/weryfikacji (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`,
`reliable`, `certified`, `synthesize`) i odrzuca `complexity_typed`,
`coherent_static`, `coherent_runtime` oraz `coherent`.

| `[profile.*].verification` | Pisownia `@verify(...)` | Liczba porządkowa ν | Strategia | Kiedy wybrać |
|----------------------------|-------------------------|:-------------------:|-----------|--------------|
| `none` | *(wyłącznie narzędziowe)* | — | Niesprawdzane (znacznik wyłącznie narzędziowy — nie odpowiada atrybutowi `@verify(...)`) | Nigdy nie wybierane automatycznie; wyłącznie przez jawne nadpisanie. |
| `runtime` | `runtime` | 0 | Asercje w czasie wykonania; brak formalnego dowodu | Domyślna dla profilu `application`. |
| `static` | `static` | 1 | Przepływ danych + CBGR | Trywialnie rozstrzygalne uściślenia bez SMT. |
| `fast` | `fast` | 2 | Router możliwości z obniżonym limitem czasu (≤ 100 ms / cel) | Tolerancyjna dla UNKNOWN; rozwój iteracyjny. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Weryfikacja w arytmetyce ograniczonej (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); czas wielomianowy; CI ≤ 30 s | Protokoły kryptograficzne, czas rzeczywisty, systemy wbudowane. |
| `formal` | `formal` | ω | Pełna weryfikacja SMT (strategia domyślna) | Domyślna `dev` dla profilu `research`. |
| `proof` | `proof` | ω + 1 | Blok taktyk użytkownika + ponowne sprawdzenie przez jądro (dominuje nad SMT; dopuszcza indukcję) | Twierdzenia / lematy fundamentalne. |
| `thorough` | `thorough` | ω · 2 | Wyścig portfelowy z wydłużonym limitem czasu; obowiązkowe `decreases` / `invariant` / `frame` | Wykrywa brakujące specyfikacje. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + uzgodnienie między solverami: dwa adaptery muszą oba zwrócić UNSAT | UNKNOWN w przypadku rozbieżności. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + materializacja certyfikatu + eksport wieloformatowy | Domyślna `release` dla profilu `research`; wymagana do eksportu `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Słaba koherencja operacyjna — α-cert + symboliczne twierdzenie ε; wielomianowa względem `\|P\|·\|φ\|`; CI ≤ 60 s | Produkcyjny tryb awaryjny dla kodu wymagającego koherencji. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Hybrydowa koherencja operacyjna — α-cert + monitor ε w czasie wykonania; ograniczona śladem; CI ≤ 5 min | Koherencja hybrydowa; monitorowanie w czasie wykonania jest akceptowalne. |
| `coherent` | `coherent` | ω · 2 + 5 | Ścisła koherencja operacyjna — dwukierunkowe sprawdzenie α/ε; pojedynczo-wykładnicza; CI ≤ 30 min | Kod krytyczny dla bezpieczeństwa wymagający pełnej koherencji operacyjnej. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Odwrotne wyszukiwanie dowodu (synteza); luki wypełniane przez adapter SyGuS przydzielony przez router możliwości | Koszt jest nieograniczony — wyłącznie jawnie (opt-in). |

**Kierunek** — `@verify(proof)` na funkcji kompilowanej w trybie
`@verify(runtime)` jest zawsze akceptowane (łagodna → ścisła, monotoniczna
w liczbie porządkowej ν). Kierunek odwrotny wymaga ponownego dowodu i jest
odrzucany przez przebieg wnioskowania poziomów.

Zobacz [Weryfikacja stopniowa](/pl/docs/verification/gradual-verification),
aby zapoznać się z pełnym porządkiem współrzędnych ν, tabelą dyspozycji
routera możliwości oraz kompromisem między kosztem a zupełnością dla każdej
strategii.

## `[verify]` — weryfikacja formalna {#verify-formal-verification}

```toml
[verify]
# Zachowanie podstawowe
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # zapisuj .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # przyszłościowe: parsowane i walidowane, jeszcze niepodłączone

# Parametry budżetu i profilowania — zobacz `docs/verification/performance.md` oraz
# `docs/verification/cli-workflow.md`, aby poznać przepływ pracy.
total_budget            = "120s"          # przerwij budowanie po przekroczeniu tego czasu rzeczywistego
slow_threshold          = "5s"            # oznaczaj funkcje wolniejsze niż ta wartość
profile_slow_functions  = true            # włącz profiler po podaniu --profile
profile_threshold       = "1s"            # profiluj tylko funkcje przekraczające ten próg

# Pamięć podręczna na dysku
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # usuwaj wpisy starsze niż ten czas

# Współdzielona pamięć podręczna CI — S3 lub Redis, odczytuje i zapisuje dowody między uruchomieniami.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Przyszłościowe nadpisanie dla pojedynczego modułu (parsowane i walidowane, jeszcze niepodłączone do dyspozycji).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Nazwane profile — wybierane przez `verum verify --verify-profile <nazwa>`.
# Aktywne dziedziczenie: flaga CLI > profil > [verify] > domyślne.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Przyszłościowe pola [verify]"}
`[verify.modules."<path>"]` oraz `[verify].fail_on_divergence` są parsowane
i walidowane przez mechanizm ładowania manifestu (emitując ślad debugowania,
gdy są ustawione), ale nie są jeszcze podłączone do potoku dyspozycji
weryfikacji. Nazwane profile w `[verify.profiles.<name>]`, `default_strategy`,
`solver_timeout_ms`, `enable_telemetry`, `persist_stats` oraz
`[verify.solver.*]` są aktywne.
:::

Mnożniki limitu czasu specyficzne dla strategii: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Aktywne pierwszeństwo (od najwyższego → najniższego):

1. Flaga CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. Aktywny profil `[verify.profiles.<name>]`, jeśli podano `--verify-profile <name>`.
3. Najwyższy poziom `[verify]`.
4. Wartość domyślna wbudowana w narzędzie.

*(Zarezerwowane tabele `[verify.modules."module.path"]` są parsowane, ale nie
są jeszcze brane pod uwagę podczas dyspozycji.)*

Czytelne dla człowieka czasy trwania: przyrostki `s`, `m`, `h`, `d` (albo goła
liczba całkowita = sekundy).

### `[verify.solver]` — dostrajanie silnika weryfikacji {#verify-solver-verification-engine-tuning}

Niezależne od konkretnego solvera tabele konfiguracji dla podsystemów
weryfikacji formalnej Verum (eliminacja kwantyfikatorów, interpolacja, statyczna
eliminacja ograniczeń, bisymulacja, logika separacji, ekstrakcja rdzenia
niespełnialności (unsat-core), optymalizacja, równoległy portfel oraz pamięć
podręczna weryfikacji współdzielona między budowaniami). Zobacz
[Architektura → Integracja SMT → Opcje konfiguracji](/pl/docs/architecture/smt-integration#configuration-knobs),
aby zapoznać się z pełną macierzą i zakresami parametrów. Bazowe silniki
rozwiązujące są wewnętrznymi komponentami kompilatora i nie są konfigurowane
poprzez sekcje manifestu specyficzne dla dostawcy.

:::info{title="Błędnie zapisany klucz jest tutaj BŁĘDEM, a nie jest ignorowany"}
`[verify.solver]` oraz jego podtabele są deserializowane z opcją
`deny_unknown_fields`. Zapisanie `[verify.solver.sep-logic]` (z łącznikiem) lub
`max_unfoldng_depth` powoduje błąd parsowania manifestu i wskazuje winowajcę,
zamiast cichego pominięcia.

Dwie konsekwencje warte zapamiętania:

* **Częściowa tabela jest w porządku.** Każde pole ma wartość domyślną, więc
  `[verify.solver.qe] simplify_level = 0` pozostawia pozostałe sześć kluczy tej
  tabeli — oraz sąsiednie tabele — dokładnie takimi, jakie były.
* **Wartości są odczytywane raz, na samym początku.** `verum build` oraz
  `verum verify` instalują ten blok przed rozpoczęciem jakichkolwiek prac
  weryfikacyjnych; warstwa weryfikacji odrzuca późniejszą instalację, zamiast
  dopuścić do sytuacji, w której jeden komponent działa na manifeście, a inny
  na wartościach domyślnych.
:::

```toml
[verify.solver]
# Tryb dyspozycji strategii
backend                 = "auto"          # auto | portfolio | capability (aliasy: capability-based, smart)

# Eliminacja kwantyfikatorów
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Interpolacja
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # jeśli false, project_onto_shared zwraca wejście bez zmian
max_projection_vars     = 100             # MBI przerywa, gdy zbiór eliminacji przekracza ten limit

# Weryfikacja statyczna (eliminacja ograniczeń)
[verify.solver.static]
timeout_ms              = 30_000          # globalny
constraint_timeout_ms   = 100             # na jedno ograniczenie
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Bisymulacja
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Logika separacji
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # ustaw false, aby pominąć obliczanie reszty (~30% redukcji kodera)

# Ekstrakcja rdzenia niespełnialności (unsat-core)
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Optymalizator (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # jeśli false, push/pop nie wykonują żadnej operacji
max_solutions           = 100             # limit frontu Pareto; pole ma typ
                                          # `Maybe<usize>`, więc ujemna wartość
                                          # wartownika nie przejdzie parsowania — pomiń
                                          # klucz dla wartości domyślnej, czyli 100
                                          # (`unwrap_or(100)`), a NIE bez ograniczeń
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Portfel równoległy
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # szersza bramka nad enable_lemma_exchange
enable_lemma_exchange   = true            # działa tylko wtedy, gdy enable_sharing ma również wartość true
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Pamięć podręczna weryfikacji (ponowne użycie wyników między budowaniami)
[verify.solver.cache]
max_size                = 2_000           # liczba wpisów
max_size_bytes          = 524_288_000     # liczba całkowita w bajtach (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # tabela std::time::Duration (30 dni)
statistics_driven       = true            # zapisuj w pamięci podręcznej tylko kosztowne zapytania
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Dyscyplina zakresu parametrów weryfikacji"}
Każdy parametr w tej sekcji jest powiązany z konkretnym zakresem wewnątrz
warstwy weryfikacji (globalnym dla procesu, na kontekst lub na zapytanie).
Mapowanie to nie jest wymienne — przypisanie parametru w niewłaściwym zakresie
może po cichu nie przynieść żadnego efektu. Weryfikator dobiera właściwy zakres
dla każdego klucza, a podręcznik operatora w dokumencie
[Weryfikacja → Dostrajanie solvera → Dyscyplina zakresu parametrów](/pl/docs/verification/solver-tuning#parameter-scope-discipline)
dokumentuje każde pokrętło udostępniane przez manifest.
:::

### Podsumowanie: jak manifest trafia do weryfikatora {#recap-how-the-manifest-reaches-the-verifier}

Pełny łańcuch po ustawieniu wartości w pliku `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← jednorazowo, przed rozpoczęciem jakiejkolwiek weryfikacji
    ↓ (verum_smt::config::effective)
Konstruktory podsystemów (QuantifierEliminator::new, StaticVerifier,
                        SeparationLogic::new, SepLogicEncoder::new)
    ↓ (odpytywane przez metodę weryfikatora)
Wewnętrzna konfiguracja silnika weryfikacji
    ↓ (wiązanie dla każdego wywołania w każdym świeżym kontekście zapytania)
Parametry weryfikatora dla pojedynczego zapytania
```

`Default::default()` nie jest celowo przekierowywane przez zainstalowaną
konfigurację — odwołują się do niej wyłącznie konstruktory `new()`. Test lub
wywołujący, który prosi o dosłowne wartości domyślne, nadal je otrzyma,
niezależnie od tego, co mówi manifest w innym miejscu.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Podaj bazowy adres URL rejestru bez `/api/v1`; polecenia pakietowe dołączają
ścieżkę API. Polecenia `publish`, `search` oraz `install` odczytują to
ustawienie z aktywnego manifestu. Ustaw je jawnie, ponieważ wartości domyślne
bez projektu oraz oparte na manifeście różnią się. Nieprawidłowy manifest jest
zgłaszany zamiast wybierania rejestru awaryjnego. Zobacz
[Pakiety Cog](/pl/docs/tooling/cog-packages#configure-a-registry), aby poznać
przepływ pracy publikacji i jego ograniczenia.

## Sekcje cech języka {#language-feature-sections}

Dziewięć ortogonalnych sekcji kontroluje poszczególne podsystemy. Każde pole
ma rozsądną wartość domyślną; uwzględniaj tylko te, które chcesz zmienić.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # opcjonalne (opt-in); rzadkie i kosztowne
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = liczba logicznych procesorów CPU
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = domyślna systemu operacyjnego
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # ścieżka MLIR dla kodu @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

W kompilacji natywnej `debug_info` w sekcji `[codegen]` ma pierwszeństwo przed `debug` w wybranym profilu. Gdy pominiesz `debug_info`, domyślnie `dev` włącza informacje debugowania, a `release` je wyłącza. `none` jawnie je wyłącza. `line` i `full` włączają te same informacje debugowania LLVM. Opcja `debug_assertions` działa niezależnie.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=runtime, 1=meta fn, 2+=multi-stage
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Polecenia operujące na plikach (`check`, `build`, `run` oraz `verify`) używają
manifestu będącego właścicielem pliku źródłowego, a następnie stosują jawne
nadpisania z CLI. Wykorzystują one tę samą granicę projektu co ładowanie
modułów: katalog manifestu, jego bezpośrednie katalogi potomne oraz jego drzewo
`src`. Niepowiązany samodzielny plik używa ustawień domyślnych nawet wtedy,
gdy polecenie jest uruchamiane z katalogu projektu.

`unsafe_allowed = false` obowiązuje również wewnątrz domknięć, zadań
odroczonych oraz zagnieżdżonych deklaracji. `ffi = false` odrzuca deklaracje
zewnętrzne; `ffi_boundary = "strict"` emituje ostrzeżenie dla deklaracji
zewnętrznej bez `unsafe`, podczas gdy `"lenient"` pomija to ostrzeżenie.

Podwyższony poziom `mls_level` włącza sprawdzanie klasyfikacji na deklaracjach
oraz skonfigurowanych granicach kontekstu. Nie jest to dowód bezpieczeństwa
przepływu informacji w całym grafie wywołań; zobacz
[granice klasyfikacji](/pl/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC oraz LLVM AOT muszą się zgadzać
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # opcjonalne 64-bitowe szesnastkowe ziarno powtórzenia (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Konfiguracja Debug Adapter Protocol (DAP) do integracji z IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = wybór automatyczny; używane przy --transport socket
show_erased_proofs = false
```

`verum dap` odmawia uruchomienia, gdy `dap_enabled = false`.

## `[linker]` — konsolidacja natywna {#linker-native-linking}

Pełna kontrola nad konsolidatorem (parsowana przez `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # domyślnie true na wszystkich platformach
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Nadpisania w zakresie profilu:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Konfiguracja backendu LLVM oraz przyszłościowe sekcje budowania natywnego.
Jedynie `[llvm]` jest aktywnie używane przez generowanie kodu; sekcje
`[optimization]`, `[lto]`, `[pgo]` oraz `[cross_compile]` są parsowane i
walidowane przez mechanizm ładowania manifestu, lecz nie są jeszcze podłączone
do potoku budowania.

```toml
# Aktywna: używana przez backend LLVM
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # docelowy triple dla generowania kodu LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # rozdzielane przecinkami, z prefiksem `+`/`-`

# Przyszłościowe: parsowane i walidowane, jeszcze niepodłączone do generowania kodu
[optimization]
level    = 3           # aktywna kontrolka: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # aktywna kontrolka: [linker].lto = "thin" | "full" lub --lto
mode    = "thin"

[pgo]
enabled      = true    # jeszcze niepodłączone do backendu LLVM/MLIR
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # aktywna kontrolka: [llvm].target_triple lub --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # jeszcze niepodłączone
linker  = "clang"                               # jeszcze niepodłączone
```

:::warning{title="Przyszłościowe sekcje: [optimization], [lto], [pgo] oraz [cross_compile]"}
Mechanizm ładowania manifestu parsuje i waliduje `[optimization]`, `[lto]`,
`[pgo]` oraz `[cross_compile]` (zapisując komunikat diagnostyczny w dzienniku,
gdy ustawiono wartości inne niż domyślne), ale żadna z tych czterech sekcji nie
zasila obecnie potoku budowania ani konsolidatora. Zamiast tego korzystaj
z aktywnych kontrolek:

- **Docelowy triple / kompilacja skrośna:** `[llvm].target_triple` lub
  `--target <TRIPLE>` (zobacz
  [Instalacja → Kompilacja skrośna programów Verum](/pl/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Poziom optymalizacji:** `[profile.<dev|release>].opt_level`. Wartość domyślna to `0` dla `dev` i `3` dla `release`. Jeśli pominięto `debug_assertions`, asercje diagnostyczne są włączone tylko na poziomie `0`.
- **LTO:** `[linker].lto = "thin" | "full"` (lub
  `[profile.release.linker].lto`) albo `--lto thin|full`.
- **PGO, niestandardowy sysroot i niestandardowy sterownik konsolidatora:**
  przekaż flagi platformy poprzez `[linker].extra_flags` lub bezpośrednio do
  konsolidatora systemowego.
:::

Aktywne kontrolki manifestu i ich odpowiedniki CLI (czas budowania):

| Aktywne pole TOML | Flaga CLI |
|-------------------|-----------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` wybiera ten profil i zachowuje jawną wartość `opt_level`, w tym `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| emisja artefaktów | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

Flagi CLI **zawsze nadpisują** aktywne kontrolki manifestu dla bieżącego
budowania; wartości w `Verum.toml` opisują bazową konfigurację projektu.

## `[lint]` — polityka lintera {#lint-linter-policy}

Sekcja `[lint]` steruje poleceniem `verum lint`. Obsługuje poziomy ważności
dla poszczególnych reguł, profile, nadpisania dla poszczególnych plików,
nazwane warstwy architektury, wymuszanie konwencji nazewniczych, a także
specyficzne dla Verum polityki uściśleń, uprawnień (capabilities), kontekstów,
poziomów CBGR oraz weryfikacji.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Pełny schemat, każda opcja, każdy preset oraz stos pierwszeństwa:
**[Dokumentacja referencyjna → Konfiguracja lintera](/pl/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # wyświetlaj wskazówki kosztu poziomów CBGR / uściśleń w treści kodu
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Generowany automatycznie. Przypina dokładne wersje wszystkich zależności
przechodnich. Należy go zatwierdzać w repozytorium dla projektów binarnych;
opcjonalny dla bibliotek.

## Nadpisania z wiersza poleceń (`-Z`) {#cli-overrides-z}

Dowolną wartość z manifestu można nadpisać z wiersza poleceń bez edytowania
pliku:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Pierwszeństwo (od najniższego → najwyższego):

1. Wbudowane wartości domyślne
2. Wartości z `verum.toml`
3. Wysokopoziomowe flagi CLI (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Nadpisania `-Z KEY=VALUE`

Nieprawidłowe klucze powodują opisowy błąd zawierający listę wszystkich
prawidłowych prefiksów. Literówki wywołują sugestie „czy miałeś na myśli” na
podstawie odległości edycyjnej.

## Inspekcja i walidacja {#inspecting-validating}

```bash
verum config show              # czytelny dla człowieka zestaw rozwiązanych cech
verum config show --json       # maszynowy format JSON
verum config validate          # kod wyjścia 0 gdy poprawny, niezerowy z diagnostyką
```

`verum config show` sprawdza `verum.toml` po zastosowaniu opcji wiersza poleceń. Wyświetla jawnie podaną wartość `debug_info` z uwzględnieniem `-Z codegen.debug_info=<MODE>`. Gdy brak tej wartości, polecenie korzysta z `[profile.dev].debug` i wyświetla `line` dla `true` oraz `none` dla `false`. Pole JSON to `features.codegen.debug_info`.

## Zobacz także {#see-also}

- **[Pakiety Cog](/pl/docs/tooling/cog-packages)** — model dystrybucji.
- **[System budowania](/pl/docs/tooling/build-system)** — jak manifest steruje
  kompilatorem.
- **[Polecenia CLI](/pl/docs/reference/cli-commands)** — podpolecenia `verum`
  korzystające z tych ustawień.
