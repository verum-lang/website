---
sidebar_position: 12
title: "Strojenie wydajności"
description: "Dokumentacja Verum: Strojenie wydajności."
locale: "pl"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/pl/docs/verification/performance"
---

# Wydajność weryfikacji {#verification-performance}

> Czas weryfikacji to zasób zasadniczo różny od czasu kompilacji
> czy czasu wykonania. Ta strona jest poradnikiem rozwiązywania
> problemów dla sytuacji „mój dowód działa wolno” — obejmuje
> koszty taksonomii teorii, koszty rozwijania refleksji,
> wyzwalacze instancjacji kwantyfikatorów, politykę pamięci
> podręcznej oraz konkretne wzorce naprawcze.

Jeśli uruchomienie `verum verify` kończy się w kilka sekund, ta
strona nie jest jeszcze dla Ciebie. Jeśli zajmuje minuty, godziny
lub nie kończy się wcale — zacznij tutaj.

:::note{title="Flagi CLI na tej stronie"}
Każda flaga przywołana na tej stronie — `--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` — należy
do oficjalnego interfejsu CLI.
:::

---

## Szybki start {#quick-start}

Wydzielaj kluczowe dla weryfikacji sprawdzenia do małych funkcji liniowych, aby solwer szybko dowodził niezmienników bez wybuchu nieliniowego:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. Na co idzie czas weryfikacji {#1-where-verification-time-goes}

Każde zobowiązanie przechodzi przez pięć etapów:

1. **Emisja** — konstrukcja zobowiązania na poziomie IR w
   `verum_types`. Tania. O(rozmiar ciała funkcji).
2. **Translacja** — IR → SMT-LIB przez `verum_smt::translate`.
   Liniowa względem rozmiaru zdania, plus jeden aksjomat
   definiujący na każdą poddaną refleksji funkcję, do której zdanie dociera.
3. **Routing** — klasyfikacja możliwości. Tania, O(1) względem
   mieszanki teorii w przetłumaczonej formule.
4. **Rozwiązywanie** — dominujący koszt dla większości zobowiązań.
   Nieliniowy względem rozmiaru formuły; w najgorszym przypadku wykładniczy.
5. **Walidacja krzyżowa i sprawdzenia w jądrze** — w trybie `Certified`
   uruchamianie ortogonalnych technik weryfikacji wydłuża zegarowy czas
   pracy solwera; sprawdzanie domkniętych natywnych termów dowodowych
   (`.vproof` / `verum-native/1`) w `verum_kernel` jest liniowe względem
   rozmiaru termu (warto zauważyć, że `replay_smt_cert` waliduje pola
   koperty i zwraca `Err(KernelError.UnsupportedSmtCertificate)`, zamiast
   odtwarzać nieprzezroczyste ślady solwera).

Użyj `verum verify FILE --profile-obligation`, aby wyświetlić do dziesięciu
najwolniejszych zobowiązań, oraz `verum smt-stats` / `verum smt-stats --json`,
aby uzyskać zagregowane statystyki routingu i podział według teorii.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Profil kosztów według taksonomii teorii {#2-theory-taxonomy-cost-profile}

Przy `--solver auto` router wybiera najtańszy backend dla każdej
klasy teorii. Typowe budżety solwera na pojedyncze zobowiązanie w
poszczególnych klasach teorii:

| Teoria                     | Typowy czas na zobowiązanie  | Backend               | Koszt eskalacji                                    |
|----------------------------|------------------------------|-----------------------|----------------------------------------------------|
| Bool / LIA                 | 1–10 ms                      | adapter podstawowy    | Rzadki; jeśli wystąpi, użyj refleksji.             |
| LRA (liniowe rzeczywiste)  | 5–30 ms                      | adapter podstawowy    | Skok przy nieliniowości.                           |
| Wektory bitowe (< 64 bity) | 5–20 ms                      | adapter podstawowy    | Eksplozja szerokości przy 256+.                    |
| Tablice + LIA              | 10–50 ms                     | adapter podstawowy    | Ekstensjonalność ~ 200 ms.                         |
| Napisy (podstawowe)        | 20–200 ms                    | adapter obsługujący napisy | Napisy z kwantyfikatorami mogą sięgać sekund. |
| Arytmetyka nieliniowa      | 50–5000 ms                   | adapter obsługujący NLA | Silnie zależny od stopnia.                       |
| Kwantyfikatory FMF         | 100–10 000 ms                | adapter obsługujący FMF | Ogranicz dziedziny lub użyj czystych funkcji pomocniczych; często skraca czas 10×. |
| Mieszane + kwantyfikatory  | 500+ ms                      | Portfolio             | Największe zyski ze wskazówek refleksji.           |

Jeśli Twoje zobowiązanie mieści się w dwóch górnych wierszach, jest już szybkie.
Jeśli mieści się w dwóch dolnych, zastosowanie mają wzorce
naprawcze z sekcji §5.

---

## 3. Ile kosztuje refleksja {#3-what-reflection-costs}

Refleksja jest automatyczna: czysta, sparametryzowana funkcja
jednowyrażeniowa, której ciało mieści się w tłumaczonym fragmencie,
staje się jednym `declare-fun` oraz jednym ogólnie skwantyfikowanym
aksjomatem definiującym. Nie ma tu żadnego pokrętła rozwijania do
regulacji, ponieważ nie ma kodowania rekurencyjnego — funkcja
wywołująca samą siebie po prostu nie podlega refleksji.

Koszt pojedynczej funkcji poddanej refleksji:

- **Jedna definicja.** Skwantyfikowana równość, którą solwer
  instancjuje na żądanie. Pomijalna sama w sobie.
- **Jej deklaracje.** Nieprzezroczyste sorty parametrów oraz
  projekcje pól lub metod używane w ciele dodają wiersze `declare-sort` /
  `declare-fun`, deduplikowane w obrębie modułu.
- **Jej wywołujący.** Złożony predykat to wywołanie, a nie kopia:
  koszt `a() && b()` to dwie definicje plus jedna kolejna, a nie
  ich rozwinięte w miejscu ciała.

To, co naprawdę staje się kosztowne, leży po stronie celu —
kwantyfikatory w ciele predykatu oraz arytmetyka nieliniowa pod nimi.

**Wzorce naprawcze**:

1. Utrzymuj liście małe i pozbawione kwantyfikatorów. Projekcja pola lub
   porównanie nic nie kosztuje; `forall` w ciele już tak.
2. Tam, gdzie predykat musi być rekurencyjny, pozostaw go bez refleksji
   i wyraź to, co gwarantuje, jako jawne `requires` / `ensures`.
   Zobowiązanie staje się widoczne zamiast pozostawać po cichu nieograniczone.
3. Jeśli cel nie chce się domknąć, uruchom weryfikację z
   `VERUM_TRACE_PROOFS=1` przed jakimkolwiek strojeniem — nieudowodniony
   cel spowodowany predykatem, który nigdy nie uległ refleksji, wygląda
   dokładnie tak samo jak cel wynikający z trudnego zobowiązania, a
   środki zaradcze są przeciwne.

Zobacz [Refleksja uściśleń](./refinement-reflection.md), aby poznać
fragment, sorty i emitowany kod SMT-LIB.

---

## 4. Koszty wyzwalaczy kwantyfikatorów {#4-quantifier-trigger-costs}

Kwantyfikatory ogólne (`forall x. P(x)`) są pojedynczym największym
źródłem niekontrolowanego rozrostu pracy solwera. Solwery SMT obsługują je przez
*instancjację*: za każdym razem, gdy solwer znajdzie term pasujący do
wzorca wyzwalacza, instancjuje kwantyfikator dla tego termu.

Translator Verum (wewnętrzny `PatternExtractor` w `verum_smt::translate`,
ujawniający publiczne rekordy `TriggerDiagnostic`) wyodrębnia
wyzwalacze automatycznie z ciał kwantyfikatorów — w składni powierzchniowej
nie ma atrybutu ręcznych wyzwalaczy. Gdy ciało kwantyfikatora zawiera wyłącznie
operatory interpretowane lub zagnieżdżone nieograniczone wiązania, automatyczna
ekstrakcja wyzwalaczy może albo nie znaleźć dobrego wzorca, albo nadmiernie
instancjować, prowadząc do eksplozji przeszukiwania dowodu.

**Diagnostyka**: uruchom `verum smt-stats` (lub sprawdź `per_theory` w
`verum smt-stats --json`), aby skontrolować liczbę celów przypadających na
daną teorię oraz średnie czasy rozwiązywania.

**Wzorce naprawcze**:

```verum
// Ograniczaj dziedziny zamiast używać nieograniczonych kwantyfikatorów, gdy tylko to możliwe:
ensures forall i in 0..xs.len(). xs[i] >= 0

// Opakuj interpretowane wyrażenia arytmetyczne w czystą funkcję pomocniczą
// poddaną refleksji, aby automatyczna ekstrakcja wzorców miała nieinterpretowaną
// głowę funkcji, na której może instancjować:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Unikaj zagnieżdżonych nieograniczonych kwantyfikatorów (`forall x: Int. forall y: Int. ...`);
// rozłóż je na lematy lub zastosuj jawną indukcję.
```

### 4.1 Diagnostyka wyzwalaczy (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum stosuje walidację strukturalną dla każdego wyodrębnionego wyzwalacza
kwantyfikatora (`verum_smt::translate::TriggerDiagnostic`). Wyzwalacze są
sprawdzane pod kątem trzech defektów strukturalnych — tego samego katalogu,
który literatura SMT-LIB / Simplify oznacza jako „wyzwalacz po cichu nigdy nie zadziała”:

| Kod   | Defekt                                        | Naprawa                                                  |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | Brak odwołań do zmiennych związanych          | Wyzwalacz nie wymienia żadnej zmiennej kwantyfikatora — nigdy nie zadziała. Przebuduj ciało kwantyfikatora tak, aby jego podtermy odwoływały się do zmiennych związanych. |
| W503  | Brakujące zmienne związane                    | Częściowe pokrycie — niektóre zmienne związane nie są objęte wyodrębnionym wzorcem. Wprowadź predykat pomocniczy obejmujący wszystkie zmienne związane lub podziel kwantyfikator. |
| W504  | Głowa interpretowana                          | Najbardziej zewnętrzną głową wyzwalacza jest `+` / `<=` / `=` / spójnik logiczny. Solwery SMT nigdy nie instancjują na głowach interpretowanych — opakuj operand w czystą funkcję pomocniczą poddaną refleksji lub ogranicz dziedzinę. |

Walidacja działa bezwarunkowo dla każdego wyodrębnionego
wyzwalacza — projekt emitujący tysiące wyzwalaczy natychmiast
zobaczy każdy defekt strukturalny. Diagnostyki oznaczone kodem W
przenoszą `tag()` + `summary()` na potrzeby CLI oraz rendererów
LSP.

Przykład antywzorca `W504`:

```verum
// Głowa interpretowana `+`: automatyczna ekstrakcja wzorców nad `x + y`
// wyzwala W504, ponieważ `+` jest operatorem interpretowanym.
ensures forall x: Int, y: Int. x + y == y + x
```

Przepisanie:

```verum
// Użyj pomocniczej czystej funkcji poddanej refleksji, aby wyodrębniony
// wzorzec miał nieinterpretowaną głowę funkcji (`sum(x, y)`).
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Konkretne recepty naprawcze {#5-concrete-remediation-recipes}

### 5.1 „Solwer zwrócił `unknown`” {#5-1-solver-returned-unknown}

Zacznij tutaj:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Jeśli nadal zwraca `unknown`, zastosuj jedno z poniższych:

1. Ogranicz dziedziny kwantyfikatorów (`forall i in 0..n`) lub opakuj
   głowy interpretowane w czyste funkcje pomocnicze poddane refleksji,
   aby automatyczna ekstrakcja wyzwalaczy dawała czyste wzorce.
2. Nadaj rekurencyjnemu predykatowi sformułowanie nierekurencyjne albo
   pozostaw go bez refleksji i określ jego gwarancję jako jawne
   `requires` / `ensures`.
3. Podziel zobowiązanie na podcele za pomocą kroków `have` w
   ustrukturyzowanym bloku dowodowym.
4. Przejdź do `--mode thorough` (lub `@verify(thorough)`), aby uruchomić
   wyścig portfelowy z dłuższym limitem czasu, jeśli dowód jest prawdziwy,
   ale pojedynczy solwer zawodzi heurystycznie.

### 5.2 „Mój dowód działa wolno w CI” {#5-2-my-proof-is-slow-in-ci}

Sprawdź `verum version --verbose` oraz `verum smt-info` po obu stronach.
Rozjazd wersji zestawu narzędzi lub różne budżety weryfikacji to najczęstsze
przyczyny sytuacji „szybko lokalnie, wolno w CI”. Przypnij dokładne wydanie
zestawu narzędzi `verum` w CI i zadeklaruj jawne budżety `[verify.profiles.ci]`
w `Verum.toml`:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 „Predykat wydaje się nic nie oznaczać” {#5-3-the-predicate-seems-to-mean-nothing}

Cel nad predykatem, który nigdy nie uległ refleksji, nie jest trudny — jest
nieograniczony i zawodzi dokładnie tak samo jak rzeczywiście otwarte
zobowiązanie. Uruchom `VERUM_TRACE_PROOFS=1` i najpierw sprawdź ostrzeżenia
refleksji: pominięty wpis wskazuje liść, który go wykluczył. Strojenie
solwera dla nieograniczonego celu to czas spędzony na niewłaściwej warstwie.

### 5.4 „Rozbieżność w trybie portfolio” {#5-4-portfolio-disagreement}

Strategia `Certified` wymaga zgodności obu backendów. Jeśli się
nie zgadzają:

```bash
verum verify --mode proof <target> --compare-modes
```

Rejestruje to rozbieżność bez przerywania budowania, dzięki czemu możesz
sprawdzić, czy solwer zawiera błąd, czy kodowanie jest niejednoznaczne.
Typowe przyczyny: arytmetyka nieliniowa obsługiwana odmiennie przez każdy
adapter lub zdefiniowana przez użytkownika funkcja bez refleksji, której symbol
każdy solwer pozostawia nieinterpretowany na swój sposób.

### 5.5 „Przekroczenie limitu czasu na zobowiązanie” {#5-5-timeout-per-obligation}

Zwiększ limit przez `--timeout`. Najpierw jednak sprawdź, czy zobowiązanie
w ogóle daje się udowodnić:

```bash
verum verify --solver portfolio --timeout 600
```

Jeśli 600 sekund w obu backendach nie potrafi go domknąć,
zobowiązanie prawdopodobnie wykracza poza rozstrzygalne SMT — potrzebujesz struktury
(bloku `proof by induction(…)`) lub aksjomatu szkieletowego.

### 5.6 „Zmieniłem jedną linię i teraz 100 zobowiązań nie przechodzi” {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Coś w Twojej zmianie unieważniło współdzielony lemat lub
niezmiennik. Użyj:

```bash
verum verify --diff HEAD~1
```

aby pokazać, które zobowiązania uległy regresji względem poprzedniego commita.
Zasada pojedynczej odpowiedzialności mówi, że dodałeś dokładnie jedną
zmianę niezmiennika; wynik wskazuje, które 99 zobowiązań
zależało od tego, który zmieniłeś.

### 5.7 „Dowód działa lokalnie, ale zawodzi po aktualizacji biblioteki standardowej” {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

Aksjomaty uściśleń rejestrowane automatycznie przez bibliotekę standardową zmieniają się
między wydaniami. Przypnij wersję biblioteki standardowej i korzystaj z przewodnika migracji
dla każdego wydania.

---

## 6. Buforowanie (caching) {#6-caching}

Verum buforuje wyniki weryfikacji na wielu poziomach:

1. **Wewnątrz sesji**: każde uruchomienie `verum verify` zapamiętuje
   rozwiązania zobowiązań, których skrót SMT-LIB pasuje do wcześniejszego
   zapytania.
2. **Między sesjami**: przekaż flagę `--cache` do `verum verify` (albo
   `--closure-cache` / `--closure-cache-root PATH` dla buforowania według
   skrótu domknięcia na poziomie twierdzenia w trybie projektu) i skonfiguruj
   przechowywanie oraz usuwanie wpisów w `verum.toml` w sekcjach `[verify]`
   (`cache_dir`, `cache_max_size`, `cache_ttl`, `distributed_cache`) oraz
   `[verify.solver.cache]` (`max_size`, `max_size_bytes`, `ttl`,
   `statistics_driven`). Zobacz [Strojenie solwera](./solver-tuning.md), aby
   poznać wszystkie opcje pamięci podręcznej.

Jeśli ponowne użycie pamięci podręcznej jest niższe niż oczekiwano:

- Sprawdź, czy wartości `obligation_hash` są stabilne — zależą one od
  kanonizacji SMT-LIB. Niestabilne identyfikatory (np. świeże
  stałe `Skolem_<n>` w kodzie użytkownika) niweczą buforowanie.
- Upewnij się, że dla wywołania włączono `--cache` lub `--closure-cache`
  oraz że `[verify.solver.static] enable_caching` nie ma wartości `false`.

### 6.1 Unieważnianie pamięci podręcznej {#6-1-cache-invalidation}

Wpisy pamięci podręcznej są unieważniane, gdy:

- Zmienia się wersja backendu SMT.
- Skrót zobowiązania formuły nie pasuje.
- Podbija się wersja jądra (zmiana schematu).
- Ręcznie poprzez usunięcie `.verum/verify-cache` lub uruchomienie
  `verum clean --all` (uwaga: `verum smt-stats --reset` czyści wyłącznie
  telemetrię trasowania w `smt-stats.json`, a nie buforowane werdykty SMT).

---

## 7. Profilowanie pojedynczego zobowiązania {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Jeśli pojedyncze sprawdzenia są szybkie, lecz polecenie działa wolno, porównaj `timings.analysis_secs` (wczytywanie i sprawdzanie typów), `timings.preparation_secs` (przygotowanie dowodu) oraz `timings.verification_secs` (sprawdzanie). Razem składają się one na `total_time_secs`.

Faza weryfikacji obejmuje bezpośrednie wywołania solwera dla kontraktów (`contract_solver_secs`) i ciał funkcji (`body_solver_secs`). Oba pola znajdują się w `timings`. Dodanie ich do sumy policzyłoby ten czas podwójnie.

Terminal wyświetla do dziesięciu wierszy. `timings.obligations` zawiera wszystkie zarejestrowane próby, łącznie z niepowodzeniami. Każde `name` identyfikuje sprawdzenie takie jak `sort.ensures[0]` lub `sort.body obligations`, a `secs` podaje czas jego trwania. Jeśli nie zarejestrowano żadnych pojedynczych sprawdzeń, terminal wyświetla w zamian sumy dla funkcji.

### 7.2 Poboczne kanały debugowania SMT {#7-2-smt-debugging-side-channels}

Trzy przełączniki zmiennych środowiskowych sterują wyjściem diagnostycznym (eksportowanym przez
flagi CLI lub przez użytkownika):

| Zmienna śr.            | Flaga CLI               | Efekt                                                   |
|------------------------|-------------------------|---------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`   | `--dump-smt DIR`        | Każde zapytanie solwera zapisywane jako `DIR/<prefix>-<NNNNN>.smt2`. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`    | Wiersze `[→]` send + `[←]` recv przesyłane strumieniowo na stderr. |
| `VERUM_LSP_MODE`       | `--lsp-mode`            | Diagnostyki weryfikacji emitowane jako JSON rozdzielony nowymi liniami na stdout. |

Wszystkie trzy działają zgodnie z zasadą **płać tylko za to, czego używasz**: silniki weryfikacji
skracają wywołania diagnostyczne już na sprawdzeniu zmiennej środowiskowej, więc
domyślna konfiguracja CI (bez ustawionych zmiennych śr.) nie ponosi żadnego zauważalnego
narzutu. Wszystkie wewnętrzne silniki korzystają z tych samych
pomocników `solver_diagnostics` — pojedynczy adapter IDE może
jednorodnie przetwarzać dane diagnostyczne bez obsługi przypadków szczególnych.

### 7.3 Zrzuty gotowe do powtórnego uruchomienia {#7-3-round-trippable-dumps}

Wyjście z `--dump-smt` można bezpośrednio odtworzyć:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … zapytania zrzucone jako /tmp/queries/<prefix>-<NNNNN>.smt2
#   (prefiksy: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

Używaj tej pętli, gdy konkretne zobowiązanie działa wolno i
chcesz iterować nad flagami solwera bez uruchamiania za każdym razem
całego potoku Verum.

---

## 8. Kiedy powolność jest właściwą odpowiedzią {#8-when-slow-is-the-right-answer}

Niektóre zobowiązania są z natury kosztowne. Przykłady:

- **Dowody międzystratowe** (twierdzenie na poziomie fizyki wywołujące
  aksjomat teorii kategorii z innej warstwy) mogą trwać
  10–60 s w strategii Certified. To jest koszt
  walidacji krzyżowej.
- **Niezmienniki dużych stanów** w współbieżnych strukturach danych —
  kombinacja teorii jest nietrywialna.
- **Łańcuchy uściśleń** o głębokości 5+ — przechodnio rozwinięty
  predykat staje się duży.

Zaworem bezpieczeństwa jest **degradacja strategii**: uruchamiaj takie zobowiązanie
w strategii `Formal` w CI (szybkie budowanie), a w strategii `Certified`
tylko na gałęziach wydań. Konfiguruj nazwane profile w sekcji
`[verify.profiles.<name>]` w `verum.toml` (wybierane przez
`verum verify --verify-profile <name>`; uwaga: tabele dla poszczególnych
modułów `[verify.modules."..."]` są parsowane jako przyszłościowe wpisy
manifestu i nie są jeszcze podłączone do dyspozytora weryfikacji):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Praktyczny przykład: optymalizacja wolnego dowodu {#9-worked-example-optimising-a-slow-proof}

Załóżmy, że `verum verify src/sort.vr --profile-obligation` raportuje:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Krok 1** — zrzuć zobowiązanie:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Krok 2** — zbadaj zrzucony plik `.smt2` w katalogu `target/dump/`.
Szukaj:

- Nieograniczonej głębokości kwantyfikatorów.
- Definicji poddanych refleksji — `(declare-fun …)` wraz z
  `(assert (forall …))` na każdy predykat, do którego dociera cel.
- Brakującej dekompozycji strukturalnej lub interpretowanych głów
  kwantyfikatorów (`W504`).

**Krok 3** — zastąp zewnętrzny nieograniczony kwantyfikator jawną
sparametryzowaną indukcją po `xs`:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Krok 4** — zweryfikuj ponownie tę jedną funkcję:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Sprawdź zaktualizowany wiersz czasu, aby potwierdzić, że zobowiązanie domyka
się teraz w ramach założonego budżetu.

---

## 10. Zobacz też {#10-see-also}

- [Routing SMT](./smt-routing.md) — który backend jest wybierany
  i dlaczego.
- [Refleksja uściśleń](./refinement-reflection.md) — które
  funkcje podlegają refleksji, na co są tłumaczone i gdzie kończy się fragment.
- [Przepływ pracy w CLI](./cli-workflow.md) §6–7 — polecenia `smt-stats` /
  `smt-info`.
- [Kontrprzykłady](./counterexamples.md) — gdy dowód
  *zawodzi* zamiast działać wolno.
