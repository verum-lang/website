---
sidebar_position: 3
title: Weryfikacja stopniowa
description: Drabina trzynastu strategii — od asercji w czasie wykonania po krzyżowo walidowane certyfikaty dowodowe i sprawdzenia spójności.
locale: "pl"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/pl/docs/foundations/gradual-verification"
---

# Weryfikacja stopniowa {#gradual-verification}

Weryfikacja w Verum jest **spektrum**, a nie trybem pracy. Pojedynczy
program zazwyczaj obejmuje wiele z trzynastu strategii — `runtime`
w prototypach, `formal` w logice biznesowej, `certified` na tej jednej
stronie kodu, która musi być bezbłędna, bo inaczej rakieta spadnie
z nieba.

Niniejsza strona wyjaśnia tę drabinę, jej semantykę, koszty oraz moment,
w którym warto wspiąć się o szczebel wyżej.

## Szybki start {#quick-start}

Połącz typ uściślający, sprawdzany warunek końcowy funkcji oraz twierdzenie rozstrzygane przez solver SMT w jednym wykonywalnym module:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Zasada: intencja, nie backend {#principle-intent-not-backend}

`@verify(...)` przyjmuje **strategię**, a nie nazwę solvera. Kompilator
kieruje zadanie do pojedynczego adaptera, portfela strategii, syntezy
lub czystego przeszukiwania taktyk poprzez swój router uprawnień na
podstawie kształtu celu. Gdy przyszła wersja doda lepszy backend, Twoje
adnotacje się nie zmienią.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

Atrybut `@verify(formal)` mówi: „użyj wszystkiego, co zadziała”. Router
bada teorię zobowiązania — liniową arytmetykę całkowitą, tablice bez
kwantyfikatorów, wektory bitowe — i odpowiednio dobiera adapter.

Zobacz [verification/smt-routing](/pl/docs/verification/smt-routing), aby
poznać reguły kierowania zadań.

## Trzynaście strategii {#the-thirteen-strategies}

Wyliczenie z samej gramatyki (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Intencja**: „sprawdź to w czasie wykonania”.

- `assert`, `requires`, `ensures` oraz predykaty uściślające stają się
  **panikami w czasie wykonania**.
- Brak SMT. Brak dowodu statycznego.
- Koszt: od nanosekund do mikrosekund na wywołanie; sprawdzenie jest
  pomijane przy użyciu `debug_assert` w kompilacji release.
- Zastosowanie: prototypy, kod eksploracyjny, gorące ścieżki, gdzie
  niezmiennik nie jest jeszcze w pełni znany.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures sprawdzane w czasie wykonania
}
```

### `static` {#static}

**Intencja**: „sprawdź to, co potrafi system typów”.

- Przepływ danych: nieużywany stan mutowalny, niezainicjalizowane
  odczyty, brakujące gałęzie dopasowania.
- CBGR: poziomy referencji (zobacz
  [language/cbgr](/pl/docs/language/cbgr)).
- Typowanie uściślające tam, gdzie predykat jest natywny dla SMT
  i rozstrzygalny.
- Dla nietrywialnych zobowiązań nie jest uruchamiany żaden solver —
  stają się one sprawdzeniami w czasie wykonania.
- Koszt: wyłącznie czas kompilacji; włącz za pomocą `@verify(static)`,
  `[verify].default_strategy = "static"` lub `verification = "static"`
  w profilu budowania.
- Zastosowanie: wszędzie tam, gdzie wystarczają statyczne sprawdzenia
  kompilatora.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // sprawdzenie dzielenia przez zero nie jest potrzebne
}
```

### `formal` {#formal}

**Intencja**: „udowodnij każde zobowiązanie silnikiem SMT”.

- Wszystkie cele dające się zamknąć przez SMT są wysyłane do solvera.
- Solver działa ze skonfigurowanym limitem czasu
  (`[verify].solver_timeout_ms` wynosi domyślnie 10 000 ms w `verum.toml`;
  `verum verify --timeout` przyjmuje domyślnie 120 s w CLI).
- Cele niespełnialne stają się błędami kompilacji wraz z kontrprzykładem.
- Koszt: 10 ms – 10 s na zobowiązanie.
- Zastosowanie: logika biznesowa, niezmienniki dziedziny, krytyczne
  funkcje w zwykłych usługach.
- To jest **zalecany szczebel startowy**. Daje zdecydowaną większość
  korzyści z weryfikacji bez nadmiernego wydłużania czasu kompilacji.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Intencja**: „oto mój dowód taktykowy — sprawdź go ponownie”.

Historycznie alias dla `formal`; dziś **odrębna** strategia:

- Użytkownik dostarcza blok taktyk `proof { … }`; zaufane jądro
  sprawdza go ponownie.
- Nieograniczony czas użytkownika, wynik sprawdzony mechanicznie;
  dopuszcza indukcję i wszystko inne, dokąd samo SMT nie sięga
  (ν = ω + 1 — pierwszy szczebel dominujący nad czystym SMT).
- Zastosowanie: twierdzenia (w odróżnieniu od kontraktów kodu), wszystko
  co wymaga indukcji lub dekompozycji na lematy.

### `fast` {#fast}

**Intencja**: „udowodnij szybko tyle, ile się da; resztę zdegraduj
do czasu wykonania”.

- SMT z ciasnym limitem czasu (`0.3×` bazowej wartości `[verify].solver_timeout_ms`).
- Zobowiązania, które przekroczą limit czasu, są po cichu degradowane
  do sprawdzeń w czasie wykonania.
- Kompilator rejestruje czasy weryfikacji oraz zestawienia kosztów
  (zobacz `verum verify --profile --show-cost`).
- Koszt: 3× szybsza kompilacja niż w `formal`; zero dodatkowego kosztu
  w czasie wykonania dla zobowiązań udowodnionych, niewielki koszt
  dla zdegradowanych.
- Zastosowanie: iteracyjne pętle programistyczne, CI na gałęziach, kod
  o niskiej krytyczności, gdzie czas budowania dominuje nad bólem.

Kompromis: możesz scalić kod, który bardziej rygorystyczna strategia by
odrzuciła. Uruchamiaj `@verify(formal)` na gałęzi `main` przed
wydaniem.

### `complexity_typed` {#complexitytyped}

**Intencja**: „zamknij zobowiązania czasu wielomianowego wewnątrz
teorii arytmetyki ograniczonej”.

- Weryfikacja w arytmetyce ograniczonej: zobowiązanie jest kierowane
  przez warstwę `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0`
  wybraną na poziomie dyrektywy pragma.
- Znajduje się ściśle pomiędzy `fast` a `formal` na drabinie (ν = 3).
- Budżet CI ≤ 30 s; wynik UNKNOWN ulega konserwatywnej akceptacji,
  podobnie jak w `fast`.
- Zastosowanie: kod wrażliwy na złożoność obliczeniową, gdzie samo
  *ograniczenie zasobów* stanowi część kontraktu (gwarancje czasu
  wielomianowego, dowody wykonalności).

### `thorough` {#thorough}

**Intencja**: „rzuć na to wszystko równolegle”.

- Ściga równolegle dostępne adaptery solverów oraz strategię
  przeszukiwania taktyk.
- Wygrywa pierwsze udane zamknięcie.
- Nieudane strategie są ponawiane z innymi taktykami, zestawami lematów
  oraz heurystykami.
- Wymaga pełnej dyscypliny specyfikacji: obowiązkowych klauzul
  `decreases`, `invariant`, `frame` (ν = ω · 2).
- Koszt: 2× wolniejsza kompilacja niż `formal`; zero dodatkowego kosztu
  w czasie wykonania.
- Zastosowanie: trudne cele, których `formal` nie zdołał zamknąć; moduły
  intensywnie weryfikowane; przebieg dokręcający przed wydaniem.

### `reliable` {#reliable}

**Intencja**: „dwa niezależne solvery muszą się zgodzić”.

Historycznie alias dla `thorough`; dziś **odrębna** strategia:

- Uruchamia `thorough`, a następnie wymaga, aby **niezależne silniki
  weryfikacji** zwróciły zgodnie UNSAT; jakakolwiek rozbieżność degraduje
  wynik do UNKNOWN (ν = ω · 2 + 1).
- Koszt: ≈ 2× `thorough`.
- Zastosowanie: wyniki, na których wiarygodność będzie się powoływać —
  bramki przeglądowe, paranoja wobec błędów w solverach, sprawdzanie
  krzyżowe przed `certified`.

### `certified` {#certified}

**Intencja**: wymóg niezależnie sprawdzalnego świadectwa dla dokładnego
stwierdzenia.

Sama nazwa strategii nie dostarcza takiego świadectwa. Sprawdź
w raporcie rzeczywisty rodzaj dowodu oraz wynik działania narzędzia
sprawdzającego. Zgodność między solverami, strukturalna koperta
certyfikatu czy zapis pochodzenia źródła nie są natywnym termem
dowodowym. Polecenie `verum check --export-proofs` nie emituje żadnego
ogólnego archiwum obcych certyfikatów.

[Profile natywnego odtwarzania dowodów](/pl/docs/tooling/native-proof-replay)
zapewniają konkretną ścieżkę sprawdzania dla dopuszczanych przez siebie
osądów. Ich dokładne profile źródłowe rozróżniają zależne twierdzenia
logiczne od skończonych kontraktów ciał funkcji. Pomyślne odtworzenie
wymaga, aby rzeczywiste stwierdzenie i certyfikat przeszły oba algorytmy
natywne w ramach wybranego fundamentu i limitów. Nieobsługiwane
stwierdzenia oraz wyczerpanie zasobów są jawnymi niepowodzeniami.

[Eksport dowodów obcych projektu](/pl/docs/verification/proof-export)
pozostaje niedostępny, dopóki kompletne typowane stwierdzenie źródłowe
i dowód nie będą mogły zostać przeniesione przez translację. Etykieta
weryfikacyjna nie ustanawia certyfikacji regulacyjnej ani odpowiedniości
między udowodnionym źródłem a zachowaniem wykonywalnym.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Intencja**: „zweryfikuj nie tylko twierdzenie (α), ale i jego spójność
z historią wykonania (ε)”.

Rodzina spójności sprawdza dwa artefakty względem siebie — statyczny
certyfikat α oraz stronę ε (twierdzenie o zachowaniu w czasie wykonania
dołączone w `@enact(epsilon = ...)`):

- **`coherent_static`** — strona α jest weryfikowana w stylu `certified`,
  strona ε jest zamykana poprzez *symboliczne* twierdzenie ε; brak
  monitora czasu wykonania. Wielomianowe; budżet CI ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — strona α jak `certified`, strona ε sprawdzana
  w czasie wykonania przez warstwę monitora ε czasu wykonania (warto
  odnotować, że `verum audit --coherent` raportuje obecnie status
  oczekujący, dopóki nie zostanie ukończona pełna weryfikacja reguły
  spójności przez jądro). Ograniczone śladem; budżet CI ≤ 5 min
  (ν = ω·2 + 4).
- **`coherent`** — forma ścisła: **zarówno** artykulacja α, jak i
  współrzędna ε są zamykane w czasie kompilacji, a jądro ponownie
  sprawdza oba certyfikaty. Jednowykładnicze; budżet CI ≤ 30 min
  (ν = ω·2 + 5).

Oparte na mechanice spójności `verum_kernel::eps_mu` (zobacz
[Dualność aktyczna](../verification/actic-dual.md) oraz
[weryfikacja stopniowa w sekcji weryfikacji](../verification/gradual-verification.md)).
Zastosowanie: korpusy dowodowe i jądra, w których twierdzenie udowodnione
statycznie musi w sposób dowodliwy odpowiadać semantyce wykonywalnej,
a nie jedynie z nią współistnieć.

### `synthesize` {#synthesize}

**Intencja**: „nie sprawdzaj mojej implementacji; wygeneruj ją ze
specyfikacji”.

- Traktuje specyfikację jako problem syntezy.
- Tworzy ciało funkcji, które w sposób dowodliwy spełnia zadane
  `requires` / `ensures` / sygnaturę typów.
- Przydatne w przypadku prostego kodu algebraicznego, tablic
  przeglądowych, automatów stanowych zbyt żmudnych do ręcznego pisania.
- Koszt: ograniczony głębokością przeszukiwania — 5× `formal` w
  przypadkach praktycznych.
- Zastosowanie: generowanie kodu szkieletowego, problemy typu „wiem,
  czego chcę, nie wiem jak to uzyskać”.

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // ciało zsyntetyzowane przez kompilator
}
```

Silnik syntezy jest ograniczony; złożone cele syntezy (z kwantyfikatorami
egzystencjalnymi lub rekurencją) obecnie kończą się niepowodzeniem.
Preferuj napisanie kodu i użycie `formal`, chyba że funkcja jest naprawdę
mechaniczna.

## Wartość domyślna bez adnotacji `@verify` {#default-without-a-verify-annotation}

Funkcje bez adnotacji stosują się do aktywnego profilu projektu oraz
wartości domyślnych manifestu: profile `application` i `systems` używają
domyślnie **`runtime`** zarówno w trybie `dev`, jak i `release`,
natomiast profil `research` używa domyślnie **`formal`** (`dev` / `test`)
oraz **`certified`** (`release`). Niezależnie od tego klucz
`[verify].default_strategy` w `verum.toml` ma wartość domyślną
**`"formal"`** (z `solver_timeout_ms = 10000`).

Aby jawnie skonfigurować domyślne ustawienia weryfikacji dla całego
projektu:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Realistyczna mieszanka {#a-realistic-mixture}

```verum
// Gorąca ścieżka, agresywnie udowodniona
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Logika dziedziny; SMT z pełną mocą
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Zwykły kod — stosuje się do wartości domyślnej aktywnego profilu
public fn format_duration(d: Duration) -> Text { ... }

// Kod prototypowy; do uściślenia później
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Każda adnotacja jest jawna. Podczas przeglądu kodu możesz przeskanować
etykiety strategii i zapytać: „dlaczego to nadal jest `runtime`?” albo
„czy to zasługuje na `certified`?”.

## Wspinaczka po drabinie {#moving-up-the-ladder}

Promocja jest **mechaniczna**:

1. Zacznij od `runtime`. Napisz asercje. Przetestuj.
2. Sprawdź `verum verify --profile --show-cost` (lub
   `verum verify --ladder`) — raportuje ono czasy wykonania dla
   poszczególnych funkcji, zestawienia kosztów oraz werdykty strategii.
3. Opatrz gorące niezmienniki typami uściślającymi lub klauzulami
   `ensures`.
4. Podnieś do `@verify(formal)`; kompilator wyemituje zobowiązania SMT.
5. Dla wycinka krytycznego eskaluj do `@verify(thorough)` lub
   `@verify(certified)`.

Na każdym kroku **kod się nie zmienia** — zmienia się tylko gwarancja.

## Podsumowanie kosztów {#costs-summary}

| Strategia          | Czas kompilacji względem bazy | Koszt w czasie wykonania |
|--------------------|-------------------------------|--------------------------|
| `runtime`          | taki sam                      | sprawdzenie paniki przy każdym wywołaniu |
| `static`           | taki sam (baza)               | zero                     |
| `fast`             | +5–15% na funkcję             | część sprawdzeń paniki   |
| `complexity_typed` | ograniczony (≤ 30 s budżetu CI) | zero (UNKNOWN degradowane jak `fast`) |
| `formal`           | +20–50% na funkcję            | zero                     |
| `proof`            | czas pisania taktyk przez użytkownika; ponowne sprawdzenie przez jądro jest szybkie | zero |
| `thorough`         | +50–150% na funkcję           | zero                     |
| `reliable`         | ≈2× `thorough` (dwa solvery)  | zero                     |
| `certified`        | +200–500% na funkcję          | zero                     |
| `coherent_static`  | wielomianowy (≤ 60 s budżetu CI) | zero                  |
| `coherent_runtime` | ≤ 5 min budżetu CI            | monitor ε na śledzonych ścieżkach |
| `coherent`         | najgorszy przypadek jednowykładniczy | zero              |
| `synthesize`       | +500%+ na funkcję             | zero                     |

Względem w pełni niezweryfikowanej bazy. Rzeczywiste liczby zależą od
złożoności celu; spodziewaj się wartości bliższych 10× dla dobrze
dostrojonych projektów i 100× w rzadkich przypadkach patologicznych.

## Czego stopniowość *nie* oznacza {#what-gradual-does-not-mean}

Weryfikacja stopniowa nie oznacza „płać więcej, żeby dostać więcej”.
Zamknięcie przez SMT jest **darmowe w czasie wykonania** — udowodnione
zobowiązania są całkowicie wymazywane.

Płacisz czasem kompilacji oraz kosztem poznawczym zapisania niezmiennika.
*Produkt* — plik binarny — jest często **mniejszy**, gdy więcej zostanie
udowodnione, ponieważ nadmiarowe sprawdzenia w czasie wykonania odpadają.

Stopniowość nie oznacza też **ciągłości** zaufania: funkcja `runtime`
nie jest częściowo zaufana dla wywołującego `formal`. Własna adnotacja
`formal` po stronie wywołującego oznacza „udowodnij swoje zobowiązania”;
jeśli część z nich pochodzi z wywołanej funkcji `runtime`, solver
zobaczy je jako aksjomaty — co jest wyraźnie oznaczone w wyjściu
dowodowym oraz w każdym wypracowanym certyfikacie `.vproof` (ponownie
sprawdzanym za pomocą `verum check-proof`).

## Interakcja między strategiami `@verify` na granicach wywołań {#interaction-with-verify-strategies-across-call-boundaries}

Gdy funkcja `@verify(formal)` wywołuje funkcję `@verify(runtime)`:

- `ensures` wywoływanej funkcji staje się **założeniem czasu kompilacji**
  w kontekście wywołującego.
- `requires` wywoływanej funkcji nadal musi zostać zamknięte w miejscu
  wywołania (przez strategię wywołującego).

To jedyne miejsce, w którym strategie nie są ściśle addytywne — ale jest
to właściwe zachowanie domyślne. Pozwala działać architekturze „formalny
rdzeń, powłoka czasu wykonania”: funkcje powłoki używają `runtime`, niczego
nie dowodzą, ale ich sygnatury zasilają dowody rdzenia.

## Narzędzia {#tooling}

- **`verum check`** — sprawdza typy i uruchamia kontrole statyczne zgodnie
  z aktywną konfiguracją.
- **`verum check -Z verify.default_strategy=formal`** (lub
  **`verum build --verify formal`**) — tymczasowo nadpisuje z poziomu
  CLI domyślną strategię weryfikacji.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — raportuje
  czasy weryfikacji dla poszczególnych funkcji, zestawienia kosztów oraz
  werdykty drabiny 13 strategii (przekaż `--export <PATH>`, aby zapisać
  JSON).
- **[Natywne odtwarzanie dowodów](/pl/docs/tooling/native-proof-replay)**
  — sprawdza dokładny osąd natywny lub wspieraną deklarację źródłową
  w ramach jawnego profilu.

Zobacz [tooling/cli](/pl/docs/tooling/cli), aby poznać pełną powierzchnię
poleceń.

## Zobacz także {#see-also}

- **[Zasady inżynierskie](/pl/docs/foundations/principles)** — zasada 4.
- **[verification/gradual-verification](/pl/docs/verification/gradual-verification)**
  — mechanika komponowania strategii.
- **[verification/smt-routing](/pl/docs/verification/smt-routing)** —
  jak router dobiera backendy.
- **[verification/proofs](/pl/docs/verification/proofs)** — opracowany
  przykład podnoszenia funkcji w górę drabiny.
- **[language/proof-dsl](/pl/docs/language/proof-dsl)** — dowody na
  poziomie twierdzeń wspierające strategie `formal` / `certified`.
