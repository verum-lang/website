---
title: "Predykaty przyjazne refleksji"
description: "Pisanie czystych funkcji, które solver może rozwijać, oraz co zrobić, gdy predykat wykracza poza obsługiwany fragment."
locale: "pl"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/pl/docs/cookbook/logic-functions"
---

# Predykaty przyjazne refleksji {#reflection-friendly-predicates}

Typy uściślające i cele twierdzeń są bardziej użyteczne, gdy mogą wywoływać
predykaty już zdefiniowane w programie. Działa to wtedy, gdy predykat jest
**poddany refleksji** (reflected) — zamieniony na definicję SMT rozwijaną
przez solver. Refleksja zachodzi automatycznie: nie trzeba dopisywać
żadnego atrybutu. To, co kontrolujesz, to fakt, czy dana funkcja *się kwalifikuje*.

Mechanizm, dokładny tłumaczony fragment oraz generowany kod SMT-LIB są
udokumentowane w sekcji
**[Weryfikacja → Refleksja uściśleń](/pl/docs/verification/refinement-reflection)**.
Ta strona dotyczy pisania kodu, który trafia po właściwej stronie tej granicy.

## Szybki start {#quick-start}

Zdefiniuj czyste predykaty bez kontekstów, które kwalifikują się do refleksji
uściśleń SMT, i wywołuj je bezpośrednio w czasie wykonania:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## Kształt, który się kwalifikuje {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Cztery wymagania, wszystkie sprawdzane mechanicznie:

- **Brak kontekstów** — brak klauzul `using [...]`. Funkcja, której wynik
  może zależeć od wstrzykniętego stanu, nie ma ustalonego znaczenia do
  aksjomatyzacji.
- **Sparametryzowana i z ciałem** — funkcja zeroargumentowa jest stałą,
  a nie rozwijaną definicją, natomiast deklaracja bez ciała nie ma czego
  rozwijać.
- **Zwijalna do jednego wyrażenia** — ciało jest pojedynczym wyrażeniem
  albo blokiem zakończonym wyrażeniem końcowym, którego instrukcje składają
  się z liniowych wiązań `let`, zwykłych przypisań `=` do zmiennych
  wprowadzonych lokalnie, strażników wczesnego powrotu (`if c { return e; }`)
  oraz pętli `while` o stałej liczbie iteracji (rozwijanych w granicach
  budżetu instrukcji i węzłów procesu zwijania).
- **Wewnątrz fragmentu** — arytmetyka, 64-bitowe operacje bitowe na liczbach
  całkowitych (`&`, `|`, `^`), porównania, spójniki logiczne, `if`/`else`,
  wywołania innych funkcji poddanych refleksji, niestrzeżone `match` po
  wariantach zeroargumentowych i z ładunkiem, rozszerzające rzutowania,
  dostęp do pól rekordów, dostęp pozycyjny w krotkach i typach newtype
  (`a.0`), indeksowanie (`xs[i]`) oraz wywołania metod protokołów i bloków
  `implement`.

Funkcja zadeklarowana jako `pure` (i niebędąca `async`, generatorem,
`extern` ani `throws`), która ma parametry i ciało wykraczające poza ten
fragment, nie jest odrzucana — otrzymuje **deklarację nieprzezroczystą**
(opaque declaration) `(declare-fun f …)` bez aksjomatu definiującego, dzięki
czemu kongruencja (`f(x) == f(x)`) nadal zachodzi, a cele ją wymieniające
pozostają poprawnie zbudowane, choć jej ciało nie zostanie rozwinięte.
Funkcje niebędące `pure`, zeroargumentowe, pozbawione ciała lub korzystające
z kontekstów są odrzucane całkowicie. Na tę ciszę warto zwracać uwagę.

Liniowe wiązania `let` i strażniki wczesnego powrotu zwijają się do
wyrażenia końcowego automatycznie:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## Predykaty nad rekordami {#predicates-over-records}

Dostęp do pól podlega refleksji, więc predykat na rekordzie świadka jest
zwykłą funkcją:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

Obie podlegają refleksji: pierwsza przez projekcję pola, druga przez tę
projekcję oraz wywołanie pierwszej.

## Predykaty na odbiorcach protokołów {#predicates-over-protocol-receivers}

Wywołania metod również podlegają refleksji, w tym łańcuchy — typ odbiorcy
zewnętrznego wywołania jest typem zwracanym wywołania wewnętrznego:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Komponowanie {#composing}

Komponuj swobodnie; każda funkcja poddana refleksji jest niezależną
definicją, a złożenie jest dla solvera zwykłym wywołaniem.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Utrzymuj liście małe. Liść wykraczający poza obsługiwany fragment pociąga
za sobą swoich wywołujących — zobacz poniżej.

## Gdy liść zawodzi, raportowany jest agregat {#when-a-leaf-fails-the-aggregate-is-reported}

Rejestr refleksji domyka się względem swojego grafu wywołań: jeśli liść
nie podlega refleksji, każda wywołująca go funkcja również zostaje
pominięta, ponieważ blok wymieniający niezadeklarowany symbol sprawia, że
solver odrzuca cały blok. Ostrzeżenie wskazuje **liść**:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Traktuj ten komunikat jako wskazówkę dotyczącą `helper`, a nie wyrok w
sprawie `chain_predicate`. Spraw, by liść się kwalifikował, a agregat
podąży za nim.

## Rekurencja {#recursion}

Predykaty rekurencyjne **nie** podlegają dziś refleksji: brakuje kodowania
rekurencyjnego sprawdzanego przez `decreases`, więc funkcja wywołująca samą
siebie pozostaje nieinterpretowana. Własności strukturalne nad danymi
rekurencyjnymi (posortowanie listy cons, zbalansowanie drzewa) wyraża się
zatem jako metody protokołów lub pola rekordów i wnioskuje o nich poprzez
ich projekcje.

Tam, gdzie potrzebujesz sformułowania rekurencyjnego, pozostaw funkcję bez
refleksji i zapisz to, co gwarantuje, jako jawne `requires` / `ensures`
w twierdzeniu, które z niej korzysta. To uczciwe podejście: zobowiązanie
przenosi się w miejsce widoczne dla czytelnika, zamiast polegać na
rozwinięciu, które nigdy nie następuje.

## Gdy cel nie chce się domknąć {#when-a-goal-will-not-close}

Zapytaj dowodzący, co zrobił:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

Ślad wymienia każdą taktykę, cel, przed jakim stanęła, sposób instancjacji
lematu oraz obie strony nieudanej unifikacji. Dwie porażki wyglądają
z zewnątrz podobnie, a w środku są przeciwieństwami: predykat, który
nigdy nie przeszedł refleksji (cel nieograniczony), oraz przesłanka,
której rzeczywiście nie ma wśród hipotez. Uruchom narzędzie z
`VERUM_LOG=debug`, aby zobaczyć, która bramka refleksji odrzuciła funkcję
albo zadeklarowała ją jako nieprzezroczystą.

## Pułapki {#pitfalls}

- **Funkcja czasu wykonania i definicja to ta sama rzecz.**
  Ponieważ refleksja jest automatyczna i czyta napisane przez Ciebie ciało,
  nie mogą się one rozjechać — ale oznacza to też, że edycja `pure fn`
  zmienia aksjomat. Traktuj takie edycje jako wpływające na dowody.
- **Predykaty wyższego rzędu.** Funkcja poddana refleksji nie może
  przyjmować funkcji jako argumentu; wyspecjalizuj ją.
- **Nieograniczone kwantyfikatory egzystencjalne w pozycji negatywnej.**
  `!exists x: Int. P(x)` prosi solver o dowód nieistnienia w zbiorze
  wszystkich liczb całkowitych; ogranicz przeszukiwanie albo dostarcz dowód.
- **Arytmetyka nieliniowa pod kwantyfikatorami.** Eskaluj strategię —
  zobacz **[stopniowa weryfikacja](/pl/docs/verification/gradual-verification)**,
  aby poznać drabinę strategii i koszt każdego szczebla.

## Zobacz także {#see-also}

- **[Weryfikacja → refleksja uściśleń](/pl/docs/verification/refinement-reflection)**
  — fragment, sorty, emitowany SMT-LIB, bramka domknięcia.
- **[Uczciwość dowodów](/pl/docs/verification/proof-honesty)** — co może
  twierdzić werdykt i jak musi wskazywać swoje źródło.
- **[proof](/pl/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  wewnętrzne typy danych.
