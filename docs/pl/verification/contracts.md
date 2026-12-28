---
sidebar_position: 4
title: Kontrakty
description: "Dokumentacja języka Verum: Kontrakty."
locale: "pl"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/pl/docs/verification/contracts"
---

# Kontrakty {#contracts}

Kontrakty dołączają warunki wstępne, warunki końcowe oraz niezmienniki do
funkcji i pętli. Stanowią one pomost między stwierdzeniem „wydaje mi się,
że to zachodzi” a „kompilator udowodnił, że to zachodzi”.

:::note{title="Polecenie verum check nie uruchamia przebiegu zobowiązań SMT"}
`verum check` przeprowadza sprawdzanie typów i dla wszystkiego, czego
nie potrafi rozstrzygnąć statycznie, przechodzi na asercję w czasie
wykonania — nie wywołuje solvera, więc nie może zgłosić naruszenia
kontraktu żadnego rodzaju. `verum verify` jest dedykowanym punktem
wejścia, który rozstrzyga zobowiązania `requires`/`ensures`/typów
uściślających za pomocą SMT i może na nich zgłaszać błędy. Jeśli
próbujesz zobaczyć naruszenie kontraktu, a `verum check` niczego nie
raportuje, jest to zachowanie oczekiwane — użyj `verum verify`.
:::

## Wybór formy kontraktu {#choosing-a-contract-form}

| Forma | Dołączona do | Najlepsze zastosowanie |
|---|---|---|
| Typ uściślający (`Int { self != 0 }`) | Definicja typu lub parametr | Niezmienniki podróżujące wraz z wartością wszędzie tam, gdzie jest przekazywana lub przechowywana |
| `requires` | Sygnatura funkcji | Warunki wstępne wiążące wiele argumentów (np. `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Sygnatura funkcji | Warunki końcowe na `result` oraz zależności od danych wejściowych |
| `old(expr)` | Wewnątrz `ensures` | Powiązanie zmodyfikowanego stanu końcowego ze stanem sprzed wywołania (np. `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | Pętle `while` / `for` i rekurencja | Indukcyjne własności pętli oraz dobrze ufundowane miary terminacji |

## Szybki start — zaliczenie a kontrprzykład {#quick-start}

Napisz funkcję z warunkiem wstępnym i warunkiem końcowym, a następnie uruchom
`verum verify`, aby solver SMT udowodnił (lub obalił) zobowiązanie:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

Uruchomienie `verum verify` rozstrzyga warunek końcowy dla wszystkich danych wejściowych
spełniających `hi >= 0`:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Jeśli zepsujesz gałąź `else if` (`if x < 0 { 0 } else { x }`), solver
wytworzy konkretny kontrprzykład zamiast cichego błędu w czasie wykonania:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Uruchamialne sprawdzanie kontraktu {#runnable-contract-check}

Uruchom funkcję zabezpieczoną klauzulami `requires` i `ensures`, które weryfikator sprawdza przed wykonaniem:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Składnia klauzul w skrócie {#clause-syntax-at-a-glance}

Verum akceptuje klauzule kontraktów w dwóch równoważnych postaciach.

**Postać goła (bare form)** — każde słowo kluczowe klauzuli wprowadza jeden
lub więcej predykatów rozdzielonych przecinkami (`requires_clause` /
`ensures_clause` w `grammar/verum.ebnf`). Powtarzanie słowa kluczowego
w osobnej linii jest konwencją stosowaną w całej bibliotece standardowej
oraz w specyfikacjach zgodności VCS w `vcs/specs/L1-core/proof/contracts/`:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

Listy rozdzielone przecinkami w pojedynczej klauzuli `requires` lub
`ensures` (np. `requires pre1, pre2` albo `ensures post1, post2`) są
parsowane tą samą regułą i łączone koniunkcyjnie w identyczny sposób.

**Postać `where`** — akceptowana dla warunków końcowych (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Zauważ, że `where requires` nie parsuje się — warunki wstępne zawsze
zapisuj gołym słowem kluczowym `requires` w sygnaturze.

## `requires` — warunki wstępne {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Wiele warunków wstępnych może albo powtarzać słowo kluczowe `requires`, albo
rozdzielać predykaty przecinkami w jednej klauzuli `requires`:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Semantycznie klauzule `requires` są przyjmowane jako hipotezy podczas
weryfikacji ciała funkcji wywoływanej i określają warunek wstępny
oczekiwany od wywołujących.

:::note{title="Bieżąca granica egzekwowania po stronie wywołującego"}
`verum verify` zakłada klauzule `requires` podczas sprawdzania ciała
funkcji wywoływanej, ale rozstrzyganie klauzul `requires` po stronie
wywołującego w dowolnych miejscach wywołania nie jest jeszcze jednolicie
egzekwowane. Gdy wymagane jest natychmiastowe odrzucenie w miejscu
wywołania, dołącz typ uściślający bezpośrednio do parametru (np.
`b: Int { self != 0 }`) lub zabezpiecz wywołanie jawnie.
:::

Warunki wstępne naturalnie łączą się z typami uściślającymi. Powyższy
zapis jest równoważny z:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Wybieraj postać z typem uściślającym, gdy warunek wstępny dotyczy
pojedynczego parametru; wybieraj klauzulę `requires`, gdy obejmuje ona
kilka parametrów lub odwołuje się do stanu zewnętrznego:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — warunki końcowe {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Każda klauzula `ensures` przyjmuje jedno lub więcej wyrażeń logicznych
rozdzielonych przecinkami; powtarzanie `ensures` łączy koniunkcyjnie
wszystkie warunki końcowe. `result` odnosi się do wartości zwracanej.

## Klauzule pętli `invariant` i `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** zachodzi przy wejściu do pętli oraz po każdej iteracji.
- **`decreases`** jest dobrze ufundowaną miarą, która ściśle maleje
  w każdej iteracji — dowodzi terminacji.

Bez jawnego `decreases` kompilator próbuje wywnioskować tę miarę na
podstawie kształtu pętli (`while i < n` z `i += 1`). Gdy wnioskowanie
zawiedzie, podajesz ją samodzielnie.

## `throw` i ramka błędów {#throw-and-the-error-frame}

Funkcja z `throws(E)` zobowiązuje się do spełnienia kontraktu dla swoich
przypadków błędów:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## Kwantyfikatory `forall` / `exists` w kontraktach {#forall-exists-in-contracts}

Ograniczone kwantyfikatory są elementami pierwszej klasy:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Nieograniczone kwantyfikatory (`forall i: Int. ...`) są dozwolone, ale
mogą pogorszyć wydajność dowodzenia; solver często będzie potrzebował
wyzwalaczy (triggers).

## `old()` — odwoływanie się do wcześniejszego stanu {#old-referring-to-prior-state}

W warunkach końcowych metod mutujących `old(self.field)` odnosi się do
wartości pola w chwili wejścia do wywołania:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Dziedziczenie kontraktów {#contract-inheritance}

Protokół może deklarować kontrakty; implementacje muszą je spełniać:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Każdy blok `implement Stack<T> for X` jest zobowiązany spełniać te
kontrakty; kompilator emituje po jednym zobowiązaniu na metodę dla każdej
implementacji.

## Kontrakty jako dokumentacja {#contracts-as-documentation}

Kontrakty, które przechodzą weryfikację, pełnią jednocześnie rolę
dokumentacji. Narzędzie docgen (`verum doc`) wyodrębnia je do
wygenerowanej dokumentacji referencyjnej:

```verum
/// Przelewa kwotę `amount` z `from` na `to`, zakładając, że oba konta
/// są różne oraz że `from` posiada wystarczające saldo.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Logika separacji (wybrane przypadki) {#separation-logic-selected-cases}

Asercje separacji wyrażają dokładną własność komórek sterty oraz
rozłączne składanie. Jawnym interfejsem SMT jest
`verum_smt::separation_logic::SepLogicEncoder`. Sprawdza on implikacje
między asercjami; sam w sobie nie dowodzi poprawności dostępów do pamięci
w ciele funkcji ani nie dostarcza certyfikatu odtwarzalnego przez jądro.
Wywołania w kodzie źródłowym zachowują swoje zadeklarowane znaczenia;
nazwa funkcji nie wybiera semantyki przestrzennej.

Obsługiwane jądro obejmuje puste sterty, własność singletonową,
koniunkcję separującą oraz logikę skalarną z zakresem. Ogólne partycje
tablic i układy rekurencyjne nie są rozstrzygane przez ten koder. Zobacz
[Logika separacji](./separation-logic.md), aby poznać dokładną semantykę,
nieobsługiwane przypadki oraz granicę integracji ze źródłem.

## Zobacz także {#see-also}

- **[Weryfikacja stopniowa](/pl/docs/verification/gradual-verification)** —
  kiedy każdy kontrakt jest sprawdzany.
- **[Refleksja uściśleń](/pl/docs/verification/refinement-reflection)** —
  rozszerzanie słownictwa kontraktów o predykaty poddane refleksji.
- **[Dowody](/pl/docs/verification/proofs)** — gdy kontrakty wymagają
  ręcznego rozstrzygnięcia.
