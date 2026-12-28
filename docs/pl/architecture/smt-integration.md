---
sidebar_position: 8
title: "Integracja SMT"
description: "Jak verum_smt tłumaczy zobowiązania na SMT-LIB, trasuje teorie między adapterami solwerów, uruchamia portfele, buforuje wyniki i egzekwuje granicę zaufania między solwerem a jądrem."
locale: "pl"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/pl/docs/architecture/smt-integration"
---

# Integracja SMT {#smt-integration}

`verum_smt` stanowi pomost między sprawdzaczem typów a podsystemem
SMT. Działa podczas **Fazy 3a** (weryfikacja kontraktów) oraz
podkroku weryfikacji uściśleń / typów zależnych w **Fazie 4**
(analiza semantyczna) — zobacz
**[potok weryfikacji](/pl/docs/architecture/verification-pipeline)**,
aby poznać wewnętrzne etapy podsystemu (poniższe 5.1–5.7 to własna
numeracja podsystemu SMT, a nie publiczne fazy kompilacji).

:::note{title="O wyborze solwera"}
Warstwa weryfikacji Verum jest **niezależna od backendu** na poziomie
języka. Kompilator rozsyła zobowiązania do adapterów solwerów za
routerem możliwości poprzez cechę (trait) adaptera `SmtBackend`.
To kontrakt adaptera z resztą kompilatora jest elementem nośnym, a
nie żaden pojedynczy zewnętrzny solwer.
:::

## Szybki start {#quick-start}

Uruchom twierdzenie arytmetyczne kierowane przez translator SMT języka Verum i dowodzone automatycznie obok kodu wykonywalnego:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## Architektura {#architecture}

```mermaid
flowchart TD
    IN[["Zobowiązanie (typowany IR)"]]
    ES["expr_to_smtlib<br/><i>typowany IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>wstrzyknięcie zreflektowanych definicji</i>"]
    CR["capability_router<br/><i>klasyfikacja teorii → wybór adaptera</i>"]
    A1[["Adapter A"]]
    A2[["Adapter B"]]
    PF["portfolio_executor"]
    CACHE[["pamięć podręczna + telemetria"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

Każdy blok przed `CACHE` znajduje się w `verum_smt`. Granicą z
resztą kompilatora jest cecha adaptera `SmtBackend`
(`backend_trait.rs` + `solver.rs`), z `PortfolioSolver` w
`solver_adapters.rs` oraz metadanymi możliwości w `solver_capability.rs`;
konkretne adaptery znajdują się za flagami funkcji (feature flags), dzięki czemu ten sam
potok kompilacji można zlinkować z innym zestawem solwerów bez
dotykania weryfikatora.

## Tłumaczenie {#translation}

`expr_to_smtlib.rs` przechodzi przez wyrażenie uściślające /
kontraktowe i emituje SMT-LIB:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Typy danych, generyki i typy uściślające są kodowane w natywnym
systemie typów danych / sortów solwera poprzez abstrakcyjne API
adaptera — weryfikator nigdy nie osadza we własnym kodzie składni
specyficznej dla adaptera.

## Refleksja uściśleń {#refinement-reflection}

Zreflektowana funkcja staje się deklaracją wraz z aksjomatem
definiującym:

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Oznacza to, że zreflektowane definicje są obywatelami pierwszej
kategorii w języku zobowiązań — predykaty uściślające mogą je
wywoływać, a adapter SMT widzi tę samą strukturę rekurencji co
weryfikator.

## Trasowanie według możliwości {#capability-routing}

`capability_router.rs` klasyfikuje każde zobowiązanie według teorii,
których dotyka (arytmetyka liniowa / nieliniowa, wektory bitowe,
tablice, napisy, modele skończone, rekurencyjne typy danych,
naprzemienność kwantyfikatorów, …). Klasyfikacja jest mechaniczna:
router przechodzi drzewo SMT-LIB, oznacza każdy węzeł jego wkładem
teoriowym, sumuje znaczniki do sygnatury zobowiązania i wyszukuje
sygnaturę w tabeli możliwości, która wie, które adaptery potrafią
co udowodnić.

Wyjściem routera jest rankingowana lista adapterów dla każdego
zobowiązania, a nie pojedynczy wybór — egzekutor (poniżej) decyduje,
czy uruchomić sam najwyżej oceniony adapter, ścigać dwa adaptery,
czy uruchomić portfel.

## Przełącznik backendów {#backend-switcher}

`backend_switcher.rs` implementuje cztery strategie egzekutora na
podstawie rankingu routera:

- **Manual** — ustalony adapter, z pominięciem rankingu.
- **Auto** — adapter ze szczytu rankingu; domyślny dla tanich
  zobowiązań.
- **Fallback** — próba najlepszego adaptera; w razie przekroczenia
  czasu / wyniku `unknown`, przejście w dół rankingu.
- **Portfolio** — równoległy wyścig kilku adapterów.

## Portfel {#portfolio}

`portfolio_executor.rs`:

1. Uruchamia każdy dostępny adapter nad tym samym zobowiązaniem.
2. Czeka na pierwszy rozstrzygający wynik albo przekroczenie czasu.
3. Waliduje krzyżowo:
   - wszystkie adaptery zwracają `unsat` → zaakceptowano.
   - wszystkie zwracają `sat` (kontrprzykład) → odrzucono,
     użytkownikowi pokazywany jest jeden kontrprzykład.
   - adaptery nie zgadzają się (jeden `unsat`, inny `sat`) →
     **rozbieżność** oznaczana jest jako twardy błąd i nigdy nie
     jest rozwiązywana po cichu.
   - przekroczenia czasu obsługiwane zgodnie z polityką (zobacz
     *Konfiguracja* poniżej).

Używane dla `@verify(thorough)` oraz `@verify(certified)`.
Rozbieżność jest traktowana jako błąd warstwy SMT, a nie werdykt
weryfikacji — zobowiązanie nie przechodzi dalej.

## Buforowanie {#caching}

Każde zobowiązanie ma kanonizowany w SMT-LIB odcisk palca (SHA-256).
Wyniki dowodów są buforowane dla projektu w `.verum/verify-cache`.
Reguły unieważniania:

- **Trafienie w pamięć podręczną**: ponowna walidacja zapisanego
  wyniku względem bieżącego odcisku palca zobowiązania; jeśli się
  zgadza, zobowiązanie jest skracane i wynik zostaje użyty ponownie.
- **Aktualizacja adaptera**: odciski palca zawierają wersję adaptera,
  więc aktualizacja adaptera unieważnia częściowe wpisy, zachowując
  zobowiązania, których adapter nie zmienił wersji.
- **Aktualizacja kompilatora**: `config_hash` uczestniczy w odcisku
  palca, więc podbicie wersji kompilatora czyści pamięć podręczną
  jako efekt uboczny.

## Telemetria i statystyki trasowania {#telemetry-routing-statistics}

Każde wywołanie `check()` adaptera zapisuje wybór trasowania, wynik
(SAT / UNSAT / unknown), czas wykonania oraz klasę teorii we
współdzielonym `Arc<RoutingStats>` w `Session`. CLI udostępnia te
dane:

```bash
verum build --smt-stats      # zapisuje statystyki do .verum/state/smt-stats.json
verum smt-stats              # wypisuje czytelny dla człowieka raport
verum smt-stats --json       # maszynowy format JSON
verum smt-stats --reset      # czyści po wypisaniu
```

Obiekt `Context` sesji (`verum_smt/context.rs`) automatycznie
rejestruje każde wywołanie `check()`, gdy zbieracz statystyk
trasowania jest zainstalowany przez `context.with_routing_stats(arc)`.
Zarówno faza weryfikacji kontraktów, jak i weryfikator uściśleń
podłączają zbieracz sesji automatycznie.

## Wyszukiwanie dowodów {#proof-search}

`proof_search.rs` implementuje prymitywy taktyk:

- `auto` — wywołanie adaptera z domyślną konfiguracją.
- `omega` — fragment liniowej arytmetyki całkowitoliczbowej (Presburgera).
- `ring` — przepisywanie według aksjomatów pierścienia.
- `simp [rules]` — przepisywanie upraszczające.
- `induction` — indukcja strukturalna.
- `cases` — rozbicie na przypadki.

Taktyki składają się poprzez język kombinatorów `tactics.rs`;
użytkownicy skryptują je przez atrybut `@verify` oraz powierzchnię
DSL dowodów udokumentowaną w
**[Weryfikacja → dowody](/pl/docs/verification/proofs)**.

## Ekstrakcja dowodów i granica odtwarzania {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` żąda obiektów dowodowych solwera oraz
niespełnialnych jąder (unsat cores) z odpowiedzi `unsat`, parsuje je
do ustrukturyzowanych diagnostycznych dzienników dowodowych i
obsługuje eksportowanie tych struktur na potrzeby inspekcji oraz
buforowania.

:::caution{title="Granica odtwarzania certyfikatów SMT"}
Pełna rekonstrukcja termów dowodowych SMT reguła po regule do
zaufanego jądra **nie** jest zaimplementowana. W `verum_kernel`
funkcje `replay_smt_cert` oraz `replay_smt_cert_with_obligation`
walidują kopertę `SmtCertificate` (wersję schematu, rozpoznany
znacznik backendu, niepusty ślad, znacznik reguły oraz dostarczony
przez wywołującego skrót zobowiązania), a następnie **jawnie odrzucają
nieprzezroczyste ślady solwerów błędem
`KernelError::UnsupportedSmtCertificate`**.

Inspekcja diagnostyczna lub strukturalna bez niezależnie odtworzonego
wyprowadzenia w jądrze daje wynik `VerificationVerdict::StructuralOnly` —
nigdy rozstrzygnięcia twierdzenia. W rezultacie **solwery SMT pozostają
wewnątrz granicy zaufania dla zobowiązań rozstrzyganych przez SMT**.
Usunięcie solwerów z zaufanej bazy obliczeniowej dotyczy wyłącznie
dowodów sprawdzanych bezpośrednio jako zamknięte natywne termy dowodowe
w ramach `verum_proof` (`verum-native/1`); zobacz
**[Granice zaufania jądra](/pl/docs/architecture/trusted-kernel)**.
:::

## Taktyka kubiczna {#cubical-tactic}

`cubical_tactic.rs` obsługuje zobowiązania kubiczne / HoTT, których
zwykłe SMT nie potrafi rozstrzygnąć:

- Redukcja ścieżek.
- Spójność HIT.
- Normalizacja transportu.
- Upraszczanie Glue / unglue.
- Przepisania teoriokategoryjne (łączność, prawa identyczności, …).

Rozkłada ona zobowiązania na mniejsze fragmenty, rozsyła te
rozstrzygalne do warstwy SMT, a do reszty stosuje kubiczny system
przepisywania.

## Charakterystyka wydajnościowa {#performance-characteristics}

Opóźnienie rozstrzygania zależy przede wszystkim od teorii
dotykanych przez każde zobowiązanie oraz skonfigurowanych limitów
czasu i budżetów portfela:

| Fragment teorii | Typowy profil solwera |
|---|---|
| Liniowa arytmetyka całkowitoliczbowa (`LIA`) i wektory bitowe o stałej szerokości (`BV`) | Rozstrzygalne fragmenty obsługiwane szybko na domyślnej ścieżce pojedynczego adaptera. |
| Tablice + kwantyfikatory | Wrażliwe na instancjację wyzwalaczy oraz głębokość zreflektowanych definicji; ograniczone budżetem czasu na zapytanie. |
| Napisy i arytmetyka nieliniowa (`NIA`) | Istotnie wyższy koszt przeszukiwania; kierowane do wyspecjalizowanych adapterów lub wyścigów portfelowych. |
| Przepisywanie kubiczne / ścieżek | Rozkładane przez `cubical_tactic.rs` przed przekazaniem rozstrzygalnych podzobowiązań do SMT. |

Zmierz rzeczywisty miks zobowiązań i czasy solwerów w swoim
projekcie za pomocą `verum build --smt-stats`, `verum smt-stats` lub
`[verify].enable_telemetry` / `[verify].persist_stats` w `verum.toml`, a
niezmienione werdykty zobowiązań wykorzystuj ponownie między kompilacjami
poprzez `.verum/verify-cache`.

## Pokrętła konfiguracji {#configuration-knobs}

Weryfikator udostępnia swoje parametry strojenia przez typowane
struktury konfiguracyjne, z których każda ma `Default` odpowiadający
domyślnym wartościom specyfikacji. Opisane poniżej pola to
pokrętła **poziomu języka** — opisują zachowanie, które autor
projektu Verum może rozsądnie konfigurować, a nie wewnętrzne
parametry solwera konkretnego adaptera. Strojenie specyficzne dla
adaptera należy do własnej powierzchni konfiguracyjnej tego adaptera.

### `RefinementConfig` — weryfikacja typów uściślających {#refinementconfig-refinement-type-verification}

Używana przez `RefinementChecker::check_with_smt` oraz
`verify_refinement_with_assumptions` dla zapytań o podtypowanie
uściśleń (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Pole             | Domyślnie | Efekt |
|------------------|----------:|-------|
| `enable_smt`     | `true`    | Bramkuje ścieżkę SMT; przy `false` przełącza się na wyłącznie składniową subsumpcję. |
| `timeout_ms`     | `100`     | Budżet na jedno zapytanie. |
| `enable_cache`   | `true`    | Buforuje warunki weryfikacyjne (VC) według odcisku palca SHA-256. |
| `max_cache_size` | `10 000`  | Ograniczenie rozmiaru mapy pamięci podręcznej; po przepełnieniu usuwane są najstarsze wpisy. |

Limit czasu dociera do warstwy SMT poprzez typowany setter limitu
czasu na cesze adaptera, a nie przez zapisywanie kluczy parametrów
specyficznych dla solwera z poziomu weryfikatora.

### `QEConfig` — eliminacja kwantyfikatorów {#qeconfig-quantifier-elimination}

Używana przez `QuantifierEliminator` do syntezy niezmienników,
obliczania najsłabszego warunku wstępnego oraz projekcji uściśleń.

| Pole                   | Domyślnie | Efekt |
|------------------------|----------:|-------|
| `timeout_ms`           | `5 000`   | Budżet na jedno zapytanie. |
| `use_qe_lite`          | `true`    | Szybka ścieżka eliminacji kwantyfikatorów w arytmetyce liniowej. |
| `use_qe_sat`           | `true`    | Eliminacja kwantyfikatorów ze wstępnym przetwarzaniem SAT dla formuł z przewagą logiki boolowskiej. |
| `use_model_projection` | `true`    | Projekcja oparta na modelu dla przypadków nieliniowych. |
| `use_skolemization`    | `true`    | Zapasowa skolemizacja. |
| `simplify_level`       | `2`       | Stopniowany łańcuch upraszczania (`0` pomiń, `1` uprość, `2` uprość + propaguj, `3+` dodatkowo upraszczanie kontekstowe). |

### `InterpolationConfig` — interpolacja Craiga {#interpolationconfig-craig-interpolation}

Używana przez `InterpolationEngine` do weryfikacji kompozycyjnej
oraz syntezy niezmienników indukcyjnych.

| Pole                     | Domyślnie    | Efekt |
|--------------------------|--------------|-------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Uruchamia upraszczacz interpolantu na wyniku. |
| `timeout_ms`             | `5 000`      | Budżet na jedno zapytanie. |
| `quantifier_elimination` | `true`       | Gdy `false`, projekcja pomija QE — połowa McMillana `A ⇒ I` pozostaje poprawna; połowa `I ∧ B ⇒ ⊥` traci na precyzji. |
| `max_projection_vars`    | `100`        | Odrzuca projekcję MBI, gdy zbiór eliminowanych zmiennych przekracza ten limit — koszt wykładniczy względem liczby zmiennych w niektórych teoriach. |

### `StaticVerificationConfig` — weryfikacja zakresów / bezpieczeństwa {#staticverificationconfig-bounds-safety-verification}

Używana przez `StaticVerifier` do eliminacji sprawdzeń czasu
wykonania podczas kompilacji.

| Pole                   | Domyślnie | Efekt |
|------------------------|----------:|-------|
| `timeout_ms`           | `30 000`  | Globalny czas zegarowy dla weryfikatora. |
| `constraint_timeout_ms`| `100`     | Budżet na pojedyncze ograniczenie. |
| `enable_proofs`        | `true`    | Żąda generowania dowodów. |
| `enable_unsat_cores`   | `true`    | Wydobywa minimalne niespełnialne jądra (unsat cores). |
| `minimize_cores`       | `true`    | Iteruje w celu znalezienia minimalnego jądra. |
| `enable_caching`       | `true`    | Wyszukiwania w pamięci podręcznej dowodów. |
| `max_cache_size`       | `10 000`  | Ograniczenie liczby wpisów pamięci podręcznej dowodów. |
| `auto_tactics`         | `true`    | Używa automatycznego doboru taktyk adaptera. |
| `memory_limit_mb`      | `4096`    | Limit pamięci dla całego procesu. |

### `SubsumptionConfig` — podtypowanie uściśleń {#subsumptionconfig-refinement-subtyping}

Używana wewnętrznie przez `SubsumptionChecker`.

| Pole             | Domyślnie | Efekt |
|------------------|----------:|-------|
| `cache_size`     | `10 000`  | Limit LRU pamięci podręcznej wyników subsumpcji. |
| Limit czasu zapytania subsumpcji | `100` ms | Budżet na zapytanie w `SubsumptionConfig`; aktualizowany dynamicznie przy każdej zmianie `[verify].solver_timeout_ms` lub `RefinementConfig.timeout_ms`. |

### `BisimulationConfig` — bisymulacja koinduktywna {#bisimulationconfig-coinductive-bisimulation}

Używana przez `BisimulationChecker` do sprawdzeń skończonych
obserwacji. Przekroczenie limitu rozwijania albo nierozstrzygnięte
domknięcie rekurencyjne zwraca `Unknown`. Schematy typów nie
ustanawiają dowodów największego punktu stałego ani produktywności.
Dla jawnych typowanych modeli zobacz
[koindukcję na poziomie modelu](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Pole                       | Domyślnie          | Efekt |
|----------------------------|--------------------|-------|
| `max_depth`                | `100`              | Twardy limit rozwijania rekurencyjnych destruktorów. |
| `timeout_ms`               | `30 000`           | Budżet na jedno zapytanie. |
| `generate_counterexamples` | `true`             | Gdy `false`, pozostawia miejsce na kontrprzykład puste, aby oszczędzić pracę nad formatowaniem. |
| `infinite_strategy`        | `BoundedUnfolding` | Jedna z wartości: `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — logika separacji {#seplogicconfig-separation-logic}

Używana przez `SepLogicEncoder` do weryfikacji kształtu sterty.

| Pole                     | Domyślnie | Efekt |
|--------------------------|----------:|-------|
| `entailment_timeout_ms`  | `5 000`   | Budżet na jedno wynikanie. |
| `max_unfolding_depth`    | `10`      | Ograniczenie głębokości rozwijania predykatów rekurencyjnych. |
| `enable_frame_inference` | `true`    | Bramkuje `infer_frame`; gdy `false`, zwraca typowany błąd, dzięki czemu wywołujący potrzebujący tylko ważności wynikania pomijają obliczanie reszty. |

### `UnsatCoreConfig` — wydobywanie minimalnego jądra niespełnialności {#unsatcoreconfig-minimal-unsat-core-extraction}

Używana przez `UnsatCoreExtractor`.

| Pole               | Domyślnie | Efekt |
|--------------------|----------:|-------|
| `minimize`         | `true`    | Iteruje w celu znalezienia minimalnego jądra. |
| `quick_extraction` | `false`   | Zamienia minimalność na szybkość. |
| `max_iterations`   | `100`     | Ograniczenie liczby iteracji minimalizacji. |
| `timeout_ms`       | `10 000`  | Budżet na jedno wydobycie. |
| `proof_based`      | `false`   | Używa API dowodowego adaptera zamiast śledzenia założeń. |

### `ParallelConfig` — portfel + dziel i zwyciężaj (cube-and-conquer) {#parallelconfig-portfolio-cube-and-conquer}

Używana przez `ParallelSolver` do wielostrategicznego / wielowątkowego
rozwiązywania.

| Pole                         | Domyślnie              | Efekt |
|------------------------------|------------------------|-------|
| `num_workers`                | `cpus()`               | Liczba wątków. |
| `strategies`                 | `default_strategies()` | Lista strategii na workera. |
| `timeout_ms`                 | `30 000`               | Globalny limit czasu. |
| `enable_sharing`             | `true`                 | Główna bramka dla wszelkiej wymiany między workerami. |
| `enable_lemma_exchange`      | `true`                 | Bramka dla funkcji; działa tylko wtedy, gdy `enable_sharing` ma wartość true. |
| `race_mode`                  | `true`                 | Pierwszy rozstrzygający worker kończy pozostałych. |
| `lemma_exchange_interval_ms` | `500`                  | Jak często workery wymieniają wyuczone klauzule. |
| `max_lemmas_per_exchange`    | `10`                   | Limit rozmiaru ładunku na rundę wymiany. |
| `enable_cube_and_conquer`    | `false`                | Partycjonowanie przestrzeni przeszukiwań. |
| `cubes_per_worker`           | `4`                    | Docelowy podział partycji. |

### `OptimizerConfig` — optymalizacja MaxSAT / Pareto {#optimizerconfig-maxsat-pareto-optimisation}

Używana przez `SmtOptimizer` do optymalizacji z miękkimi
ograniczeniami.

| Pole            | Domyślnie       | Efekt |
|-----------------|-----------------|-------|
| `incremental`   | `true`          | Bramkuje manipulację zakresem `push` / `pop`. Gdy `false`, `push` / `pop` są operacjami pustymi (parowanymi tak, aby stos pozostał zrównoważony). |
| `max_solutions` | `Some(100)`     | Limit wyliczania frontu Pareto — wartość ograniczona, nie nieograniczona. |
| `timeout_ms`    | `30 000`        | Budżet na jedno zapytanie. |
| `enable_cores`  | `true`          | Wydobywa niespełnialne jądra do debugowania miękkich ograniczeń. |
| `method`        | `Lexicographic` | Jedna z wartości: `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — pamięć podręczna wyników weryfikacji {#cacheconfig-verification-result-cache}

Używana przez `VerificationCache` do ponownego użycia wyników SMT
między kompilacjami.

| Pole                     | Domyślnie | Efekt |
|--------------------------|-----------|-------|
| `max_size`               | `2 000`   | Limit wpisów LRU. |
| `max_size_bytes`         | `500 MB`  | Limit pamięci. |
| `ttl`                    | `30 days` | Wygaśnięcie wyniku. |
| `statistics_driven`      | `true`    | Gdy `false`, buforuje wszystko; gdy `true`, bramkuje wstawienia na podstawie statystyk pracy na zapytanie (decyzje / konflikty / czas), aby trywialne zapytania nie zaśmiecały pamięci podręcznej. |
| `min_decisions_to_cache` | `1 000`   | Próg dla bramki opartej na statystykach. |
| `min_conflicts_to_cache` | `100`     | Próg dla bramki opartej na statystykach. |
| `min_solve_time_ms`      | `100`     | Próg dla bramki opartej na statystykach. |

## Warstwy podłączania konfiguracji {#wiring-layers}

To samo ustawienie koncepcyjne może wymagać podłączenia na kilku
warstwach, ponieważ wywołujący mogą rezygnować niezależnie.
Weryfikator podąża za poniższą hierarchią przy przekazywaniu
parametru w dół:

```text
intencja wywołującego (flaga CLI / verum.toml / atrybut @verify)
    ↓
Opcje na poziomie sesji (CompilerOptions)
    ↓
Konfiguracja fazy (np. VerificationPhaseConfig)
    ↓
Konfiguracja podsystemu (np. RefinementConfig)
    ↓
Settery na cesze adaptera (typowane; nigdy surowe klucze parametrów solwera)
```

Gdy pokrętło jest udokumentowane, ale brakuje warstwy w tym łańcuchu,
pole jest **bezwładne** — wygląda na konfigurowalne, lecz niższe
warstwy ignorują zmianę. CI weryfikatora przypina każde pole
konfiguracji za pomocą sparowanych gałęzi aktywacji i braku aktywacji,
dzięki czemu niekompletne podłączenie skutkuje twardym błędem testu,
a nie po cichu ignorowaną opcją.

## Zobacz także {#see-also}

- **[Weryfikacja → trasowanie SMT](/pl/docs/verification/smt-routing)** —
  polityka trasowania od strony użytkownika.
- **[Weryfikacja → refleksja uściśleń](/pl/docs/verification/refinement-reflection)**
  — które funkcje ulegają refleksji i czym się stają.
- **[Weryfikacja → dowody](/pl/docs/verification/proofs)** — DSL taktyk.
- **[Referencja → verum.toml](/pl/docs/reference/verum-toml)** — jak
  pola manifestu mapują się na te konfiguracje.
