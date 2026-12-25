---
title: "Dodawanie `@verify(formal)` do istniejącej funkcji"
description: "Przeprowadź zwykłą funkcję przez kolejne szczeble drabiny weryfikacji."
locale: "pl"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "642fb694b3cd98a3"
slug: "/pl/docs/cookbook/adding-verification"
---

# Dodawanie `@verify(formal)` {#adding-verify-formal}

Istniejący kod już na starcie otrzymuje `@verify(static)` — analizę przepływu danych, CBGR oraz podstawowe typy uściślające. Oto jak przenieść pojedynczą funkcję na poziom SMT.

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

Kompilacja:

```
[verify] clamp   ✓ (formal, 6 ms)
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

### Przejście do trybu portfelowego {#graduating-to-portfolio}

Dla krytycznego 1% kodu:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Uruchamia równolegle wiele adapterów solverów i potwierdza, że są zgodne. Około 2× wyższy koszt kompilacji dla tej jednej funkcji. Rozbieżność → błąd CI ze szczegółową diagnostyką.

### Gdy SMT zawodzi {#when-smt-fails}

Typowe tryby niepowodzeń i rozwiązania:

**"Timed out after 5000 ms"**: nieograniczony kwantyfikator, złożona nieliniowość albo predykat, którego solver nie potrafi rozłożyć.

- Dodaj pośrednią asercję: `assert(helper_lemma());` — dzieli dowód.
- Przenieś złożony predykat do nazwanej funkcji odzwierciedlonej, którą solver może ponownie wykorzystać.
- Podnieś poziom do `@verify(thorough)` — uruchamia w wyścigu dostępne adaptery solverów oraz wyszukiwanie dowodów oparte na taktykach równolegle; różne adaptery mają różne mocne strony w arytmetyce nieliniowej i obsłudze napisów, więc taki wyścig często odblokowuje trudne cele.
- Ogranicz kwantyfikatory: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: solver znalazł dane wejściowe naruszające kontrakt.

- Przeczytaj uważnie kontrprzykład — czasem błędny jest kontrakt, a nie kod.
- Albo kod jest błędny dla przypadku, którego nie wziąłeś pod uwagę.

**"Cannot prove termination"**: brakująca lub błędna klauzula `decreases`.

- Działa każda miara dobrze ufundowana: `n - i`, `xs.len()`, porządek leksykograficzny par `(xs.len(), ys.len())`.
- Dla nietypowej rekurencji dostarcz `decreases measure_fn(&inputs)`.

### Wskazówka dotycząca przepływu pracy {#workflow-tip}

Zacznij rygorystycznie, poluzuj w razie potrzeby:

```
@verify(runtime)      →   prototyp; tylko asercje
@verify(static)       →   domyślny; bez narzutu
@verify(formal)       →   oznacz niezmienniki; dowodzi warstwa SMT
@verify(thorough)     →   krytyczne dla bezpieczeństwa; wiele adapterów
@verify(certified)    →   klasa jądra; wymagany term dowodowy
```

I przesuwaj elementy w dół tej listy w miarę dojrzewania kodu.

### Zobacz też {#see-also}

- **[Weryfikacja stopniowa](/pl/docs/verification/gradual-verification)**
- **[Routing SMT](/pl/docs/verification/smt-routing)** — jak dobierane są adaptery solverów.
- **[Samouczek zweryfikowanej struktury danych](/pl/docs/tutorials/verified-data-structure)**
  — pełne omówienie z niezmiennikami pętli.
