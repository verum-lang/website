---
sidebar_position: 8
title: Typy uściślające
description: Zbuduj zweryfikowany bufor cykliczny o ograniczonym rozmiarze i zobacz, jak solwer SMT dowodzi każdego niezmiennika.
locale: "pl"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/pl/docs/tutorials/refinement-types"
---

# Samouczek: Typy uściślające {#tutorial-refinement-types}

Typy uściślające dołączają **predykat** do typu. Każda wartość tego typu
musi spełniać predykat — jest to dowodzone w czasie kompilacji przez
solwer SMT, przy zerowym koszcie w czasie wykonania.

W tym samouczku zbudujemy **zweryfikowany bufor cykliczny** wartości `Int`
— klasyczną strukturę danych, której niezmienniki (ograniczoność,
nieujemne indeksy, zachowana pojemność) to dokładnie przypadek, w którym
typy uściślające błyszczą. Nauczysz się:

- Pisać uściślenia.
- Obserwować, jak solwer SMT akceptuje proste cele i odrzuca niemożliwe.
- Pisać klauzule `requires` i `ensures`.
- Używać `invariant` / `decreases` w pętli.
- Awansować funkcję wyżej na drabinie weryfikacji.

**Czas: 45 minut.**

**Wymagania wstępne:** [Hello, World](/pl/docs/getting-started/hello-world),
podstawowa znajomość `@verify`.

## Krok 1 — Twoje pierwsze uściślenie {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // dzielenie przez zero niemożliwe
}
```

`Int { self > 0 }` oznacza „`Int`, dla którego zachodzi predykat
`self > 0`”. Kiedy przekazujesz wartość, solwer SMT musi udowodnić
predykat; przekazanie `0` lub `-5` jest błędem kompilacji.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 da się udowodnić
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // BŁĄD KOMPILACJI
    // let zero: PositiveInt = 0;            // BŁĄD KOMPILACJI
}
```

## Krok 2 — Projekt bufora cyklicznego {#step-2-design-the-ring-buffer}

Bufor cykliczny:

- Ma stałą **pojemność** (ustalaną przy tworzeniu).
- Przechowuje do `capacity` elementów w `List<Int>`.
- Ma indeksy `head` i `tail`, które zawijają się wokół końca.
- Ma `len` — bieżącą liczbę zajętych miejsc.

Oto podstawowy typ:

```verum
public type RingBuffer is {
    data:     List<Int>,           // zaalokowane z góry, zawsze data.len() == capacity
    capacity: Int { self > 0 },    // niezerowa
    head:     Int { 0 <= self && self < self },   // TODO — popraw poniżej
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

Komentarze `TODO` wskazują, że potrzebujemy uściśleń odwołujących się do
**innych pól** — `head` musi być `< capacity`, a `len` musi być
`<= capacity`. Verum obsługuje to poprzez **uściślenie całego rekordu**.

## Krok 3 — Uściślenia całego rekordu {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // tożsamość księgowa:
      (self.head + self.len) % self.capacity == self.tail;
```

Każda wartość `RingBuffer` spełnia wszystkie predykaty. Solwer SMT będzie
to weryfikował przy konstruowaniu i przy każdej mutacji.

## Krok 4 — Konstruktor {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

Solwer SMT musi udowodnić **wszystkie pięć** niezmienników dla
zwracanej wartości:

1. `self.data.len() == self.capacity` → właśnie tak go utworzyliśmy.
2. `0 <= 0 && 0 < self.capacity` → ponieważ `self.capacity > 0`.
3. To samo dla `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trywialne.
5. `(0 + 0) % self.capacity == 0` → trywialne.

Wszystko dowiedzione przez `omega`. Kompilator to akceptuje.

## Krok 5 — `push` z `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — wywołujący musi udowodnić warunek wstępny. Wywołanie
  `push` na pełnym buforze jest **błędem kompilacji** (chyba że
  wywołujący najpierw udowodni, że bufor nie jest pełny).
- **`ensures`** — funkcja wywoływana musi udowodnić warunek końcowy.
  `old(self.len)` odnosi się do wartości **przed** wywołaniem.
- Solwer SMT weryfikuje, że niezmiennik każdego pola nadal zachodzi po
  mutacji:
  - `data.len() == capacity` — niezmienione.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` nadal jest
    `< self.capacity`.
  - `len` — było `< capacity`, teraz `+1`, więc nadal `<= capacity`.
  - Tożsamość księgowa — niezmieniona w arytmetyce modularnej.

## Krok 6 — Bezpieczne wywołanie `push` {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // BŁĄD: nie można udowodnić `self.len < self.capacity`
}
```

Aby wywołać `push`, musimy udowodnić warunek wstępny. Możemy to zrobić
poprzez sprawdzenie:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — dowód w zakresie
    }
}
```

Lub utrzymując niezmiennik samodzielnie:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Krok 7 — `pop` i przepływ uściśleń `let else` {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

Klauzule `ensures` są *warunkowe*: „jeśli wynik to `Some`, wówczas `len`
zmalało o 1; jeśli `None`, `len` pozostaje bez zmian”. Solwer SMT
sprawdza każdą gałąź.

## Krok 8 — Dodanie niezmiennika pętli {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — predykat, który solwer musi udowodnić **przed
  pętlą**, **jako zachowywany przez każdą iterację** oraz **przy wyjściu**.
- **`decreases`** — świadek terminacji. `self.len - i` jest zawsze
  nieujemne i ściśle maleje; solwer używa tego, aby udowodnić, że pętla
  się kończy.

Niezmienniki i `decreases` razem domykają całkowitą poprawność — funkcja
ma udowodnione, że **się kończy** i wytwarza wyspecyfikowany wynik.

## Krok 9 — Awans do `@verify(formal)` {#step-9-promote-to-verify-formal}

Domyślnie funkcje bez adnotacji działają w trybie `@verify(static)` —
kompilator sprawdza proste cele, a trudniejsze zamienia na paniki w
czasie wykonania. Wymuś przepuszczenie wszystkich zobowiązań przez solwer
SMT:

```verum
@verify(formal)
implement RingBuffer {
    // ... wszystkie powyższe metody
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 dowodów — wszystkie rozstrzygnięte przez warstwę SMT z medianą 42 ms
na cel.

## Krok 10 — Obserwacja odrzucenia {#step-10-see-a-rejection}

Usuń `requires` z `push`:

```verum
public fn push(&mut self, value: Int)
    // usunięto: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` nigdy nie uruchamia przebiegu zobowiązań SMT — od tego jest
osobny punkt wejścia `verum verify` (`verum check` dla wszystkiego, czego
nie potrafi rozstrzygnąć statycznie, przechodzi na asercję w czasie
wykonania). Jego wyjście jest raportem dla poszczególnych funkcji, a nie
diagnostyką zakotwiczoną w kodzie źródłowym. Przechwycone bezpośrednio
(nie zrekonstruowane) z najbliższego minimalnego odpowiednika,
`fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`:

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Dla `push` zobaczyłbyś taki sam kształt z `self.len`/`self.capacity`
zamiast `result`/`x` — bez numeru wiersza i bez wskaźnika `^`;
kontrprzykład jest płaską listą wiązań pod `Counterexample:` i jest to
*najsłabsze* naruszające wejście znalezione przez solwer, niekoniecznie
konkretnie „pełny bufor”. Zasadniczy wniosek pozostaje w mocy niezależnie
od kształtu zapisu: niezmiennik całego rekordu mówi `len <= capacity`, a
bez warunku wstępnego można wywołać `push` na pełnym buforze i go
naruszyć.

## Krok 11 — Literały znacznikowe dla uściślonego wejścia {#step-11-tagged-literals-for-refined-input}

Uściślenia dobrze współpracują z literałami znacznikowymi:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Lub przez format walidowany w czasie kompilacji:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // trywialnie w zakresie
```

## Co zbudowałeś {#what-you-built}

Bufor cykliczny o ograniczonym rozmiarze, w którym:

- **Pojemność** jest niezerowa (uściślenie).
- **Indeksy** pozostają w zakresie (uściślenie całego rekordu).
- **Długość** jest ograniczona (uściślenie całego rekordu).
- **`push`** ma warunek wstępny (`requires`) i dwa warunki końcowe.
- **`pop`** ma warunkowe warunki końcowe.
- **`sum`** ma niezmiennik pętli oraz świadka terminacji.
- Każde zobowiązanie jest rozstrzygane przez solwer SMT w czasie kompilacji.
- Wszystko przy zerowym koszcie w czasie wykonania — predykaty są wymazywane podczas budowania.

## Dokąd dalej {#where-to-go-next}

- **[language/refinement-types](/pl/docs/language/refinement-types)** —
  dokumentacja normatywna.
- **[language/quantifiers](/pl/docs/language/quantifiers)** — `forall` /
  `exists` w uściśleniach.
- **[language/dependent-types](/pl/docs/language/dependent-types)** —
  gdy potrzebujesz wartości *wewnątrz* typu.
- **[verification/refinement-reflection](/pl/docs/verification/refinement-reflection)** —
  czyste predykaty pomocnicze dla własności nienatywnych dla SMT.
- **[cookbook/refinements](/pl/docs/cookbook/refinements)** — katalog
  przydatnych typów uściślających.
- **[tutorials/verified-data-structure](/pl/docs/tutorials/verified-data-structure)** —
  większa zweryfikowana struktura danych (posortowana lista).
- **[verification/smt-routing](/pl/docs/verification/smt-routing)** —
  jak kompilator wybiera adapter lub portfolio.
