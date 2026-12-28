---
sidebar_position: 1
title: Weryfikacja stopniowalna
description: "Dokumentacja Verum: Weryfikacja stopniowalna."
locale: "pl"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/pl/docs/verification/gradual-verification"
---

# Weryfikacja stopniowalna {#gradual-verification}

> Pojedynczy program rozciąga się na całe spektrum weryfikacji —
> sprawdzenia w czasie wykonania dla prototypów, analiza statyczna dla
> zwykłego kodu, dowody formalne dla krytycznych niezmienników,
> certyfikowane i krzyżowo walidowane dowody dla jądra.

Weryfikacja w Verum jest **semantyczna, a nie zależna od backendu**.
Wybierasz, jak wiele ma zostać udowodnione (*intencja*); kompilator
wybiera technikę (*implementacja*). Pozwala to ulepszać wewnętrzny
solver bez zmiany kodu użytkownika oraz łączyć różne strategie w ramach
jednego projektu, plik po pliku.

## Szybki start {#quick-start}

Łącz `@verify(static)` dla zwykłych funkcji pomocniczych z `@verify(formal)`
tam, gdzie funkcja musi dowieść warunku końcowego (`ensures result >= 0`) za
pomocą SMT:

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## Wybór strategii startowej {#choosing-a-starting-strategy}

Większość projektów wspina się po czterech szczeblach drabiny w miarę dojrzewania kodu:

| Etap | Atrybut | Co zyskujesz | Typowe zastosowanie |
|---|---|---|---|
| 1. Prototyp | `@verify(runtime)` | Dynamiczne sprawdzenia asercji, zerowy narzut kompilacji SMT | Skrypty eksperymentalne i gałęzie próbne |
| 2. Codzienny kod | `@verify(static)` | Sprawdzanie typów, analiza CBGR i szybkie sprawdzenia strukturalne | Domyślnie dla logiki aplikacji |
| 3. Główne niezmienniki | `@verify(formal)` | Dowód SMT kierowany według możliwości dla `requires`/`ensures` i uściśleń | Niezmienniki domenowe, parsery, automaty stanowe |
| 4. Krytyczne gwarancje | `@verify(thorough)` / `reliable` / `certified` | Wyścig portfolio solverów, zgodność międzysolverowa oraz certyfikaty sprawdzane ponownie przez jądro | Prymitywy kryptograficzne, alokatory, jądra bezpieczeństwa |

## Architektura dwuwarstwowa {#two-layer-architecture}

Intencja weryfikacyjna w Verum przechodzi przez **dwie odrębne warstwy**.
Zrozumienie obu stanowi różnicę między pisaniem adnotacji, które akurat
się kompilują, a pisaniem adnotacji kierujących zobowiązanie tam, gdzie
naprawdę chcesz je skierować.

### Warstwa 1 — gradient czasu kompilacji (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

Jest to zgrubny, trójwartościowy przełącznik `Runtime | Static | Proof`,
który steruje decyzjami *potoku*: czy wywoływana jest warstwa SMT, czy
emitowane są sprawdzenia asercji w czasie wykonania, czy wytwarzany jest
certyfikat dowodu. Zdefiniowany w `verum_verification::level`.

### Warstwa 2 — strategia operacyjna (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

Jest to trzynastostrategiowe wyliczenie na poziomie pojedynczego
zobowiązania
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`,
które steruje decyzjami *solvera i weryfikacji*: który backend wybrać,
jak agresywny ustawić limit czasu, czy uruchamiać wyścig portfolio,
czy wymagać walidacji krzyżowej, czy egzekwować koherencję operacyjną
oraz czy traktować cel jako syntezę. Zdefiniowana w
`verum_smt::verify_strategy`; funkcje pomocnicze przełącznika uwzględniające
strategię znajdują się w
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`.

Każdy napisany przez Ciebie atrybut `@verify(strategy)` jest rzutowany na
*obie* warstwy — zgrubny gradient steruje potokiem, a szczegółowa
strategia steruje solverem.

## Trzynaście strategii {#the-thirteen-strategies}

Produkcja gramatyczna `verify_strategy` (zobacz
[Referencja gramatyki — Funkcje](../reference/grammar-ebnf.md#2-5-functions))
dopuszcza trzynaście słów kluczowych kanonicznych, obejmujących dziewięć
strategii podstawowych, trzy strategie *koherencji* oraz jedną strategię
*złożonościowo typowaną*. Każda ma **odmienne** zachowanie operacyjne
(bez zlewania aliasów `proof` do `formal` ani `reliable` do `thorough`):

| Strategia           | Liczba porządkowa ν | Gradient | Co robi | Kiedy stosować |
|---------------------|:-------------------:|----------|---------|----------------|
| `runtime`           | 0                   | Runtime  | wyłącznie sprawdzenie asercji w czasie wykonania; bez SMT | prototypowanie, kompilacje deweloperskie |
| `static`            | 1                   | Static   | statyczna weryfikacja na poziomie typów; brak wywołań solvera na szybkiej ścieżce | domyślna szybka ścieżka |
| `fast`              | 2                   | Proof    | router możliwości z limitem czasu 0.3×; wyniki nieznane nie blokują | rozwój iteracyjny |
| `complexity_typed`  | 3                   | Proof    | weryfikacja w arytmetyce ograniczonej (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); czas wielomianowy; budżet CI ≤ 30 s | protokoły kryptograficzne, czas rzeczywisty, systemy wbudowane |
| `formal`            | ω                   | Proof    | pełna weryfikacja SMT, router możliwości wybiera backend | zalecane ustawienie domyślne dla produkcji |
| `proof`             | ω + 1               | Proof    | blok taktyk dostarczony przez użytkownika; jądro sprawdza ponownie. Dominuje nad SMT i dopuszcza indukcję. | twierdzenia, lematy fundamentalne |
| `thorough`          | ω · 2               | Proof    | wyścig portfolio z limitem czasu 2× — wygrywa pierwszy sukces; obowiązkowe `decreases` / `invariant` / `frame` | trudne zobowiązania |
| `reliable`          | ω · 2 + 1           | Proof    | `thorough` + oba adaptery solverów muszą zwrócić UNSAT; każda rozbieżność → UNKNOWN | kod krytyczny, audyty bezpieczeństwa |
| `certified`         | ω · 2 + 2           | Proof    | `reliable` + walidacja krzyżowa i sprawdzenia formacji w jądrze (natywne certyfikaty używają `.vproof` / `verum-native/1`) | kod krytyczny dla bezpieczeństwa, audyty z walidacją krzyżową |
| `coherent_static`   | ω · 2 + 3           | Proof    | α-certyfikat + symboliczne twierdzenie ε; wielomianowe względem `\|P\|·\|φ\|`; CI ≤ 60 s | słaba koherencja; zapasowy wariant produkcyjny |
| `coherent_runtime`  | ω · 2 + 4           | Proof    | α-certyfikat + monitor ε w czasie wykonania; ograniczone śladem; CI ≤ 5 min | koherencja hybrydowa; monitorowanie w czasie wykonania |
| `coherent`          | ω · 2 + 5           | Proof    | dwukierunkowe sprawdzenie α/ε przez most 108.T; pojedynczo wykładnicze; CI ≤ 30 min | kod o krytycznym bezpieczeństwie wymagający pełnej koherencji operacyjnej |
| `synthesize`        | ≤ ω · 3 + 1         | Proof    | traktuje cel jako problem syntezy; router możliwości kieruje go do adaptera zdolnego do syntezy (opartego na SyGuS) | synteza programów, wypełnianie dziur, generowanie niezmienników |

**Ścisła monotoniczność.** Liczby porządkowe ν są przypięte tak, aby
drabina była ściśle monotoniczna:

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Trójka koherencji.** Rodzina `coherent_*` realizuje Twierdzenie 18.T1
(koherencja operacyjna): dla programu `P` z własnością `φ` ścisła
strategia `coherent` weryfikuje ZARÓWNO statyczny α-certyfikat, JAK I
monitor ε czasu wykonania dla dualnego `T_108(φ)` oraz odrzuca werdykt
wtedy i tylko wtedy, gdy któraś ze stron zawiedzie lub strony są ze sobą
niezgodne. Warianty wielomianowe i ograniczone śladem stanowią praktyczne
opcje awaryjne. Zobacz [Koherencja operacyjna](./coherence.md), aby
poznać typy nośników biblioteki standardowej oraz semantykę.

**Strategia `complexity_typed`.** Kieruje cel przez warstwę arytmetyki
ograniczonej (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0 zgodnie z
`core.math.frameworks.bounded_arithmetic`). Weryfikacja działa w *czasie
wielomianowym* właściwym dla klasy złożoności systemu, a wynik
weak-AFN-T (Twierdzenie 137.T) gwarantuje, że wewnątrz warstwy słabej nie
można zrealizować żadnego L_Abs — weryfikacja w arytmetyce ograniczonej
jest ściśle słabsza niż weryfikacja w pełnej arytmetyce, ale mieści się
w przewidywalnym budżecie wydajnościowym.

Niezmiennik ν Diakrisis żyje na poziomie przeliczalnych liczb
porządkowych; wyliczenie `verum_smt::verify_strategy::NuOrdinal` w Verum
koduje trzynaście warstw dokładnie tak, aby sprawdzenie CI mogło
egzekwować odrębne rangi dla każdej strategii. Zobacz stronę
[współrzędnych MSFS](msfs-coord.md#2-the-ordinal-type), aby poznać pełne
kodowanie w postaci normalnej Cantora stosowane dla współrzędnych na
poziomie twierdzeń.

**Ortogonalność `synthesize`.** Strategia `synthesize` jest *modalnie
ortogonalna* względem drabiny liniowej: zwraca parę
`(GoalShape, WitnessShape)` zamiast werdyktu typu Bool, więc jej ν jest
**ograniczeniem górnym**, a nie stałą wartością. Pomyślna synteza
zapada się do ν strategii świadka (zgodnie z MSFS Tw. 4.4).

`proof` jest tym, co `verum verify` wybiera, gdy nie podano `--mode`;
`@verify` bez argumentu domyślnie przyjmuje `formal` (pełne rozstrzyganie SMT).

### Gdzie znajduje się dyspozycja {#where-the-dispatch-lives}

Gdy kompilator napotka `@verify(thorough)` przy funkcji, łańcuch wygląda
następująco:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (wywoływane przez `verum_verification::ladder_dispatch::dispatch_via_smt_solver`,
   gdy dostarczone są ustrukturyzowane `ast_assertions`; produkcyjne fazy
   weryfikacji kompilatora nie konstruują jeszcze bezpośrednio
   `SmtBackendSwitcher`)
   tymczasowo przełącza się na `BackendChoice::Portfolio`, uruchamia
   równolegle każdy zdolny do obsługi backend, przyjmuje pierwszy
   sukces i przywraca backend wywołującego.

Strategia `certified` dodatkowo łączy wykonanie portfolio z
`verum_smt::portfolio_executor::solve_cross_validate`, które uruchamia dwie
ortogonalne techniki weryfikacji i zgłasza twardy błąd, jeśli się nie
zgadzają — wyłapując niezgodności solverów lub kodowania zamiast po cichu
włączać je do zaakceptowanego twierdzenia.

### Mapowanie na poziomie projektu {#project-level-mapping}

Odpowiadającą konfigurację na poziomie projektu oraz nadpisania dla
poszczególnych modułów opisuje schemat `[verify]` / `[verify.modules."..."]`
poniżej.

## Żądanie strategii {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

Odpowiadające wywołania CLI (w tym tryby sterownika CLI `compare`,
`cubical` i `dependent`):

```bash
verum verify --mode runtime      # wyłącznie asercje w czasie wykonania
verum verify --mode proof        # pełne SMT (domyślnie)
verum verify --mode thorough     # wyścig portfolio + obowiązkowa terminacja/niezmienniki
verum verify --mode certified    # walidacja krzyżowa + certyfikaty ponownie sprawdzane przez jądro
verum verify --mode compare      # czas wykonania + dowód obok siebie
verum verify --mode cubical      # dowód ukierunkowany na taktyki kubiczne
verum verify --mode dependent    # dowód ukierunkowany na typy zależne
```

Na poziomie projektu ustaw wartości domyślne w sekcji `[verify]` pliku `verum.toml`
(uwaga: nadpisania dla poszczególnych modułów `[verify.modules."..."]` są parsowane przez schemat manifestu jako klucze przyszłościowe i nie są jeszcze podpięte do dyspozycji weryfikacji):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # zapisuje .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Obowiązują mnożniki limitu czasu specyficzne dla strategii:
`fast 0.3×`, `thorough 2×`, `certified 3×`, `synthesize 5×`.

## Co faktycznie robi każda strategia {#what-each-strategy-actually-does}

### `runtime` {#runtime}

Typy uściślające stają się wywołaniami `assert`. Klauzule `ensures`
stają się sprawdzeniami po powrocie z funkcji. Niepowodzenie wywołuje
panikę bieżącego zadania. Przydatne przy szybkiej iteracji.

### `static` {#static}

- **Przepływ danych (Dataflow)**: zawęża typy według przepływu
  sterowania. `if x > 0 { ... }` wzmacnia typ `x` wewnątrz gałęzi.
- **CBGR**: eliminacja sprawdzeń generacji, analiza ucieczki (escape
  analysis), promocja poziomu referencji (udokumentowane w
  **[szczegółach wewnętrznych CBGR](/pl/docs/architecture/cbgr-internals#compile-time-analysis-suite)**).
- **Typowanie uściślające**: predykaty sprawdzane regułami podtypowania;
  brak wywołań solvera na szybkiej ścieżce.

### `formal` {#formal}

Gdy typu uściślającego lub kontraktu nie można rozstrzygnąć
syntaktycznie, kompilator tłumaczy go do SMT-LIB i przekazuje przez
**router możliwości** (zobacz **[Trasowanie SMT](/pl/docs/verification/smt-routing)**).
Router wybiera adapter na podstawie mieszanki teorii występujących w
zobowiązaniu.

Wyniki są buforowane w pamięci podręcznej pod kluczem odcisku SMT-LIB —
dowód pozostaje ważny dopóty, dopóki funkcja lub jej zależności się nie
zmienią. Czas kompilacji skaluje się liniowo względem liczby *nowych*
zobowiązań.

### `proof` {#proof}

Wykorzystuje jawny blok taktyk `proof { … }` / `proof by …` dostarczony
przez użytkownika i sprawdzany przez jądro dowodowe, obsługujący indukcję
oraz ustrukturyzowane kroki wykraczające poza czysto zautomatyzowane
rozstrzyganie SMT.

### `fast` {#fast}

Podobnie jak `formal`, ale limit czasu solvera zostaje zmniejszony do
30% wartości bazowej, a nietrywialne strategie (portfolio, ekstrakcja
dowodów) są pomijane. Cele wymagające więcej niż kilkuset milisekund
zwracane są jako „unknown” zamiast blokować budowanie.

### `thorough` {#thorough}

Uruchamia dostępne strategie równolegle w wyścigu — bezpośredni SMT,
SMT ze wskazówkami dla kwantyfikatorów, przeszukiwanie dowodów,
domknięcie kongruencyjne — i akceptuje pierwszy sukces, jednocześnie
egzekwując obowiązkowe specyfikacje `decreases`, `invariant` i `frame`.
Limit czasu wynosi 2× wartości bazowej.

### `reliable` {#reliable}

Uruchamia `thorough` i wymaga, aby niezależne adaptery solverów zgodziły
się co do wyniku `unsat`. Każda rozbieżność między backendami zamienia
się w `unknown`, zamiast po cichu akceptować jedną ze stron.

### `certified` {#certified}

Uruchamia `reliable` wraz z walidacją krzyżową przy użyciu ortogonalnej
techniki weryfikacji (`solve_cross_validate`) oraz sprawdzeniami formacji
w jądrze. Rozbieżność między oboma potokami jest twardym błędem
kompilacji. Zamknięte natywne termy dowodowe są sprawdzane przez
`verum check-proof` (`.vproof`) oraz przenośny weryfikator
`verum-native/1`. Zwróć uwagę, że `verum export` obsługuje `typed-ir`
oraz `owl2-fs` i odrzuca zewnętrzne formaty asystentów dowodzenia (Lean,
Coq, Agda, Dedukti, Metamath) z kodem wyjścia `106` przed zapisaniem
wyjścia — zobacz [Eksport dowodów](./proof-export.md).

### `synthesize` {#synthesize}

Traktuje cel jako *problem syntezy*: mając specyfikację, wygeneruj
term (ciało funkcji, świadka, taktykę), który ją spełnia. Przydatne do
wypełniania zobowiązań dowodowych lub szkicowania kodu względem
kontraktu.

## Zobowiązania dowodowe {#proof-obligations}

Gdy kompilator nie może rozstrzygnąć zobowiązania syntaktycznie,
wytwarza zobowiązanie wyglądające następująco:

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

Zobowiązanie jest kierowane przez router możliwości i przekazywane do
pojedynczego adaptera, wykonawcy portfolio lub ewaluatora taktyk, w
zależności od wybranej strategii.

## Telemetria i statystyki {#telemetry-and-stats}

Telemetrię można wyłączyć za pomocą `[verify] enable_telemetry`. Po
budowaniu, które dotknęło jakiejkolwiek weryfikacji:

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # czytelne maszynowo
$ verum smt-stats --reset       # wyczyść po wypisaniu
```

Statystyki są utrwalane w `.verum/state/smt-stats.json`, gdy
`[verify] persist_stats = true` (wartość domyślna).

## Aksjomaty ramowe — uwidacznianie granic zaufania {#framework-axioms-making-trusted-boundaries-visible}

Nie każde twierdzenie można — lub należy — dowodzić od nowa na podstawie
pierwszych zasad. Niektóre wyniki pochodzą z pozostałych dziedzin
matematyki: Higher Topos Theory Luriego, Differential Cohesion
Schreibera, twierdzenie o rekonstrukcji Connesa, klasyfikacja
monotonicznych metryk kwantowych Petza, postacie normalne katastrof
Arnolda–Mathera, koherencja trikategorii Baeza–Dolana itd. Verum
pozwala *postulować* te wyniki jako aksjomaty, utrzymując absolutnie
jawną granicę zaufania.

### Deklarowanie aksjomatu ramowego {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` to typowany atrybut.
Identyfikator jest krótką, czytelną maszynowo nazwą ramy (zgodnie z
konwencją odpowiadającą plikowi w `core/math/frameworks/<name>.vr`);
cytat to dowolne czytelne dla człowieka odniesienie do konkretnego
postulowanego wyniku.

### Wyliczanie granicy zaufania {#enumerating-the-trusted-boundary}

Przed przyjęciem korpusu dowodowego każdy zewnętrzny recenzent chce
zobaczyć dokładny zbiór zaufanych wyników, na których się on opiera.
Verum wypisuje ten zbiór na żądanie:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Niepoprawne atrybuty `@framework(...)` (błędny kształt argumentów)
powodują zakończenie polecenia niezerowym kodem wyjścia, dzięki czemu
CI wymusza regułę „brak ukrytych aksjomatów”.

### Warstwowe znaczniki twierdzeń {#stratified-theorem-tags}

Dla korpusów rozróżniających twierdzenia rygorystyczne, warunkowe
względem ramy i warstwowe (kanonicznym przykładem jest formalizacja
Unitary Holonomic Monism) konwencja polega na oznaczeniu uzasadnienia
każdego aksjomatu w wierszu `@framework` oraz użyciu wyjścia
`verum audit --framework-axioms` jako kanonicznego śladu audytowego —
baza zaufania każdego twierdzenia znajduje się na wyciągnięcie prostego
`grep` po pliku.

## Zaufane jądro — `verum_kernel` {#the-trusted-kernel-verumkernel}

Cała powyższa maszyneria dowodowa (elaboracja w `verum_types`, taktyki
w `verum_verification`, dyspozycja SMT w `verum_smt`, kubiczny NbE,
rejestr aksjomatów ramowych) wytwarza termy dowodowe w **jawnym
rachunku typowanym**. Osobna skrzynka (crate) — `verum_kernel`,
utrzymywana w budżecie audytowym pojedynczego recenzenta / pojedynczej
sesji — jest **jedynym zaufanym mechanizmem sprawdzającym**. Jeśli jądro
akceptuje term, twierdzenie uznaje się za udowodnione; jeśli go
odrzuca, żaden późniejszy przebieg nie może go uratować.

Jądro udostępnia trzy punkty wejścia:

| Punkt wejścia      | Rola |
|--------------------|------|
| `infer`            | Mając `CoreTerm` i rejestr aksjomatów, zwraca wywnioskowany typ termu albo typowany błąd `KernelError`. |
| `verify_full`      | Mając `CoreTerm` oraz *oczekiwany* typ, potwierdza, że `infer` zgadza się z typem oczekiwanym. |
| `replay_smt_cert`  | Waliduje kopertę `SmtCertificate` (wersję schematu, znany backend, niepusty ślad, znacznik reguły, skrót zobowiązania), a następnie zwraca `Err(KernelError.UnsupportedSmtCertificate)`, ponieważ nieprzejrzyste ślady solvera nie są niezależnie rekonstruowane ani uznawane za zaufane w jądrze. (`replay_smt_cert_with_obligation` dodatkowo weryfikuje oczekiwany skrót zobowiązania przed wywołaniem `replay_smt_cert`.) |

Każdy z nich przyjmuje kontekst typowania oraz rejestr aksjomatów jako
dane wejściowe tylko do odczytu.

Z tej granicy wynikają bezpośrednio dwie własności:

1. **Certyfikaty SMT nie są zaufane przez jądro.** Ponieważ
   `replay_smt_cert` bezwarunkowo odrzuca nieprzejrzyste ślady solvera
   błędem `Err(KernelError.UnsupportedSmtCertificate)` po sprawdzeniu
   koperty, wynik SMT nie może zostać po cichu zamieniony w term dowodowy
   sprawdzony przez jądro. Zobowiązania rozstrzygnięte wyłącznie przez
   SMT (`fast`, `formal`, `thorough`, `reliable` oraz sprawdzenia
   `certified` wspierane przez SMT) zachowują zaufanie do solvera SMT i
   potoku tłumaczenia; niezależne dopuszczenie przez jądro wymaga
   zamkniętego natywnego termu dowodowego (`.vproof` / `verum-native/1`)
   sprawdzonego przez `infer` i `verify_full`.

2. **Taktyki znajdują się poza TCB.** Każda taktyka konstruująca
   `CoreTerm` przekazuje ten term do jądra w celu sprawdzenia typów.
   Błędna taktyka może odmówić zbudowania termu albo zbudować term źle
   otypowany, ale nigdy nie przekona `verum_kernel` do zaakceptowania
   źle otypionego wyprowadzenia.

Dla weryfikacji natywnych termów dowodowych jawna zaufana baza
obliczeniowa (TCB) składa się zatem z:

- kompilatora hosta i jego skonsolidowanych zależności (nieuniknione),
- pętli `verum_kernel::{check, infer, verify_full}` oraz jej podprocedur
  (`substitute`, `structural_eq`, reguły uniwersów), oraz
- aksjomatów zarejestrowanych przez `AxiomRegistry::register` (każdy
  z nich niesie swoją atrybucję `FrameworkId`).

Dla zobowiązań rozstrzyganych przez SMT zamiast przez natywny
`CoreTerm`, backend solvera SMT oraz przebieg tłumaczenia
`verum_smt::translate` są częścią granicy zaufania dla tych zobowiązań.
Zobacz [Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel),
aby zapoznać się z pełnym rozliczeniem granicy zaufania.

## Wspinanie się po drabinie {#moving-up-the-ladder}

Nie ma tu żadnego jednorazowego przejścia — funkcje awansują niezależnie:

1. Napisz na poziomie `@verify(runtime)`.
2. Dodaj adnotacje niezmienników; kompilator raportuje, co udowodnił
   przy `@verify(static)`.
3. Uzupełnij `ensures` / typy uściślające dla niezmienników, na których
   Ci zależy, i dodaj `@verify(formal)`.
4. Dla trudnych do udowodnienia niezmienników przejdź wyżej do
   `@verify(thorough)` lub `@verify(reliable)`.
5. Dla krytycznych 0,01% użyj `@verify(certified)` w celu krzyżowo
   walidowanego sprawdzania, sprawdzaj ponownie zamknięte natywne
   termy dowodowe przez `verum check-proof` i audytuj założenia za
   pomocą `verum audit`.

## Powierzchnia stdlib `core.verify` {#the-core-verify-stdlib-surface}

Kod biblioteczny, który musi rozumować o własnej postawie
weryfikacyjnej, używa skierowanego do użytkownika lustra wewnętrznych
typów polityki udostępnionego w `core.verify`:

| Moduł                       | Powierzchnia                                                                              |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [Strategie `VerificationLevel`](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + dyspozycja polityki `evaluate_attempt` |
| `core.verify.certificate`   | `CertificateSummary` (widok tylko do odczytu pól koperty `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | Protokół `CoherenceCert`, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert` oraz `verify_alpha_epsilon_correspondence` (zobacz [Koherencja operacyjna](./coherence.md)) |

Moduły weryfikacji metateoretycznej w `core.verify`
(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`,
`codegen_soundness`, `separation_soundness`) montuje się przez pełną
kwalifikowaną ścieżkę, a nie poprzez zbiorczy reeksport `core.verify.*`.

Wywołujący, którzy chcą tej samej semantyki „udowodnij albo przejdź do
trybu awaryjnego” egzekwowanej przez kompilator, korzystają z
`evaluate_attempt(level, attempt) -> outcome`. Tabela wyników:

| Poziom  | `Proven`     | `Failed(r)`                | `Unattempted`                |
|---------|--------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`  | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| Wszystkie pozostałe strategie, w tym `Fast` i tryby koherencji | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

API źródłowe oraz kompilator stosują tę politykę dla każdej strategii.
`allows_runtime_fallback` jest prawdziwe wyłącznie dla `Runtime` i
`Static`; sama ranga porządkowa nie decyduje o trybie awaryjnym.
`Failed(r)` zachowuje swój powód, podczas gdy `Unattempted` wytwarza
diagnostykę brakującej próby. Wywołanie `evaluate_attempt` mapuje
dostarczony wynik na rezultat; nie uruchamia solvera ani nie ustanawia
dowodu.

Konstrukcja rzeczywistych certyfikatów pozostaje po stronie jądra;
`CertificateSummary` jest widokiem wyłącznie inspekcyjnym, więc kod
użytkownika nie może sfałszować bajtów śladu. Koperta zawiera pole
`schema_version` oraz dowolną listę par klucz–wartość `metadata` dla
kontekstu diagnostycznego; `validate_schema` odrzuca każdy certyfikat,
którego wersja przekracza bieżącą wartość `CERTIFICATE_SCHEMA_VERSION`
jądra.

## Zobacz też {#see-also}

- **[Refleksja uściśleń](/pl/docs/verification/refinement-reflection)**
  — udostępnianie predykatów poddanych refleksji solverowi.
- **[Trasowanie SMT](/pl/docs/verification/smt-routing)** — jak router
  możliwości wybiera spośród dostępnych backendów SMT.
- **[Kontrakty](/pl/docs/verification/contracts)** — `requires`,
  `ensures`, `invariant`.
- **[Dowody](/pl/docs/verification/proofs)** — DSL taktyk.
- **[Kubiczność i HoTT](/pl/docs/verification/cubical-hott)** —
  wyższe rozumowanie równościowe.
- **[Referencja → verum.toml](/pl/docs/reference/verum-toml#verify-formal-verification)**
  — pełny schemat `[verify]`.
- **[Architektura → potok weryfikacji](/pl/docs/architecture/verification-pipeline)**
  — szczegóły wewnętrzne po stronie solvera.
- **[Architektura → zaufane jądro](/pl/docs/architecture/verification-pipeline#trusted-kernel)**
  — ścieżki sprawdzania nazwanych i przenośnych termów, ich granice
  zaufania oraz obecne ograniczenia pokrycia.
