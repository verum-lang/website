---
title: "Dodawanie @verify(formal) do istniejącej funkcji"
description: "Przeprowadź zwykłą funkcję przez kolejne szczeble drabiny weryfikacji."
locale: "pl"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/pl/docs/cookbook/adding-verification"
---

# Dodawanie `@verify(formal)` {#adding-verify-formal}

Istniejący kod już na starcie otrzymuje `@verify(static)` — analizę przepływu danych, CBGR oraz podstawowe typy uściślające. Oto jak przenieść pojedynczą funkcję na poziom SMT.

## Szybki start {#quick-start}

Przenieś funkcję pomocniczą `clamp` na poziom `@verify(formal)`, dodając uściślenie
parametru (`hi: Int { self >= lo }`) oraz klauzule warunku końcowego (`where ensures ...`):

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Poziomy weryfikacji i klauzule pętli {#verification-levels-summary}

| Adnotacja / klauzula | Co sprawdza | Typowy koszt | Kiedy stosować |
|---|---|---|---|
| `@verify(runtime)` | Emituje wyłącznie asercje czasu wykonania (bez wywołania SMT) | 0 ms kompilacji | Wczesne prototypowanie i dynamiczne granice |
| `@verify(static)` | Analiza przepływu danych, CBGR oraz sprawdzanie typów strukturalnych | &lt; 1 ms | Zwykłe funkcje (domyślna szybka ścieżka) |
| `@verify(fast)` | SMT kierowane przez router możliwości z krótkim limitem czasu (wyniki unknown nie blokują) | ~1–10 ms | Szybka edycja iteracyjna z informacją zwrotną |
| `@verify(formal)` | Pełny dowód SMT dla `requires`, `ensures` i typów uściślających | ~5–100 ms | Produkcyjne niezmienniki i logika biznesowa |
| `@verify(thorough)` / `reliable` / `certified` | Wyścig portfela solwerów, zgodność krzyżowa między solwerami i certyfikaty sprawdzane przez jądro | 50 ms – sekundy | Krytyczne pod względem bezpieczeństwa parsery, kryptografia i alokatory |
| `invariant <pred>` / `decreases <expr>` | Indukcyjny niezmiennik pętli + ścisła miara terminacji | Dowodzone wraz z `@verify(formal)`+ | Każda pętla wewnątrz funkcji weryfikowanej formalnie |

### Punkt wyjścia {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Krok 1 — określ niezmiennik między parametrami {#step-1-state-the-cross-parameter-invariant}

Aby `clamp` miało sens, wymagane jest `hi >= lo`. Zakoduj to:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Wywołujący, którzy nie potrafią udowodnić `hi >= lo`, otrzymają teraz błąd kompilacji.

### Krok 2 — dodaj warunek końcowy {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Krok 3 — włącz SMT {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Kompilacja i weryfikacja:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

Gotowe — router możliwości skierował cel do warstwy SMT i warunek końcowy został udowodniony dla każdej gałęzi.

### Przenoszenie pętli — dodawanie niezmienników {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Trzy składniki:

- **`invariant`** zachodzi przy wejściu do pętli oraz po każdej iteracji.
- **`decreases`** ściśle maleje w każdej iteracji — dowodzi terminacji.
- Niezmiennik + warunek wyjścia z pętli `!(i < n)` implikuje warunek końcowy.

### Przejście do weryfikacji `thorough` i krzyżowej pomiędzy solwerami {#graduating-to-thorough-and-cross-solver-verification}

Dla krytycznego 1% kodu wejdź na poziom wyższy niż `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** łączy pełną weryfikację SMT z głębszym sprawdzaniem
  niezmienników pętli i typów.
- **`@verify(reliable)`** sprawdza zobowiązanie w wielu adapterach solwerów
  i wymaga ich zgodności; rozbieżność powoduje błąd weryfikacji wraz z
  szczegółową diagnostyką.

### Gdy SMT zawodzi {#when-smt-fails}

Typowe tryby niepowodzeń i rozwiązania:

**"Timeout after 10000ms (limit 10000ms)"** (domyślny limit czasu to `10_000` ms): nieograniczony kwantyfikator, złożona nieliniowość albo predykat, którego solver nie potrafi rozłożyć.

- Dodaj pośrednią asercję: `assert(helper_lemma());` — dzieli dowód.
- Przenieś złożony predykat do nazwanej funkcji odzwierciedlonej, którą solver może ponownie wykorzystać.
- Podnieś poziom do `@verify(thorough)` (weryfikacja formalna + pełne sprawdzanie
  niezmienników) albo `@verify(reliable)` (zgodność między solwerami), bądź
  dostarcz jawne wskazówki `lemma` i dowody taktykowe przez `@verify(proof)`.
- Ogranicz kwantyfikatory: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: solver znalazł dane wejściowe naruszające kontrakt.

- Przeczytaj uważnie kontrprzykład — czasem błędny jest kontrakt, a nie kod.
- Albo kod jest błędny dla przypadku, którego nie wziąłeś pod uwagę.

**"Cannot prove termination"**: brakująca lub błędna klauzula `decreases`.

- Działa każda miara dobrze ufundowana: `n - i`, `xs.len()` lub miary leksykograficzne rozdzielone przecinkami (`decreases xs.len(), ys.len()`).
- Dla nietypowej rekurencji dostarcz `decreases measure_fn(&inputs)`.

### Wskazówka dotycząca przepływu pracy {#workflow-tip}

Zacznij rygorystycznie, poluzuj w razie potrzeby:

```
@verify(runtime)      →   prototyp; tylko asercje czasu wykonania
@verify(static)       →   domyślny; zachowawcza analiza przepływu danych
@verify(fast)         →   ograniczone SMT
@verify(formal)       →   pełny portfel SMT
@verify(proof)        →   dowód taktykowy użytkownika
@verify(thorough)     →   formal + pełne niezmienniki
@verify(reliable)     →   zgodność między solwerami
@verify(certified)    →   certyfikat dowodu ponownie sprawdzany przez jądro
```

I przesuwaj elementy w dół tej listy w miarę dojrzewania kodu.

### Zobacz też {#see-also}

- **[Weryfikacja stopniowa](/pl/docs/verification/gradual-verification)**
- **[Routing SMT](/pl/docs/verification/smt-routing)** — jak dobierane są adaptery solverów.
- **[Samouczek zweryfikowanej struktury danych](/pl/docs/tutorials/verified-data-structure)**
  — pełne omówienie z niezmiennikami pętli.
