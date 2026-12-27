---
title: Debugowanie błędów SMT
description: "Gdy solver nie potrafi udowodnić zobowiązania — podręcznik diagnostyczny."
locale: "pl"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/pl/docs/cookbook/smt-debug"
---

# Debugowanie błędów SMT {#debugging-smt-failures}

Dodano `@verify(formal)` do funkcji, kompilator informuje, że solver
nie potrafi udowodnić warunku końcowego, i nie wiadomo dlaczego. Ta
strona to praktyczny podręcznik diagnostyczny.

## Szybki start {#quick-start}

Porównaj błędny kontrprzykład z poprawionym warunkiem końcowym `@verify(formal)`
(`result >= 0`), który solver SMT dowodzi bez błędu:

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### Cztery stany {#the-four-states}

| Odpowiedź solvera | Znaczenie | Twój krok |
|---|---|---|
| `unsat` | zobowiązanie jest prawdziwe | nic — kompilacja przechodzi dalej |
| `sat` + kontrprzykład | **fałsz** — zobowiązanie może zostać naruszone | popraw kod lub osłab kontrakt |
| `unknown` | nie można rozstrzygnąć na czas / zbyt trudne | uprość zobowiązanie |
| timeout | nie zakończono w czasie `solver_timeout_ms` | uprość lub zwiększ limit czasu |

### Odczytywanie kontrprzykładu {#read-the-counter-example}

`verum verify` wypisuje raport dla każdej funkcji zamiast diagnostyki
zakotwiczonej w źródle. Na przykład weryfikacja
`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` daje:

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

Nie ma tu numeru wiersza ani wskaźnika — kontrprzykład to płaska lista
wiązań pod `Counterexample:` i jest to *najsłabsze* naruszające dane
wejściowe znalezione przez solver podczas symbolicznego sprawdzania
funkcji, niekoniecznie wartość powiązana z konkretnym miejscem wywołania.
Dla zobowiązania w stylu `push` zobaczysz ten sam format, z polami `self`
oraz wstawianą wartością zamiast `result`/`x`.

Często kontrprzykład ujawnia przypadek brzegowy, którego nie wzięto pod
uwagę (przepełnienie, pusta kolekcja, NaN).

### Flagi diagnostyczne {#diagnostic-flags}

Poproś narzędzie dowodzące o zrelacjonowanie swoich kroków:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Każdy wiersz podaje nazwę taktyki, cel przed którym stanęła oraz wynik;
`apply` dodatkowo raportuje sposób konkretyzacji lematu, a w razie
niepowodzenia — obie strony unifikacji. Pozwala to odróżnić dwa rodzaje
błędów, które z zewnątrz wyglądają identycznie: cel, który jest
*trudny*, oraz cel, który jest *nieograniczony* (unconstrained), ponieważ
jego predykat nigdy nie został poddany refleksji.

Użyj `verum verify --dump-smt <DIR>`, aby zapisać wygenerowane zapytania
SMT-LIB do inspekcji offline, oraz `--check-smt-formula <FILE>`, aby
odtworzyć pojedyncze zapytanie.

Zmierz czas każdego zobowiązania:

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← wolno
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### Podręcznik — „solver nie potrafi udowodnić prawdziwego zobowiązania” {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. Czy na pewno jest prawdziwe? {#1-is-it-actually-true}

Oczywiste, ale kluczowe. Prześledź ręcznie; napisz test własnościowy:

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Jeśli test własnościowy znajdzie kontrprzykład, twierdzenie jest fałszywe.

#### 2. Brakujący niezmiennik {#2-missing-invariant}

Dla pętli: klauzule `invariant` w połączeniu z warunkiem wyjścia muszą
implikować warunek końcowy. Częste przeoczenia:

- Ograniczenia zmiennej pętli (`0 <= i && i <= n`).
- Niezmienniki akumulatora (`sum == i * (i+1) / 2`).
- Niezmienniki strukturalne (`xs.iter().take(i).all(|x| pred(x))`).

Zapisz stan po zakończeniu pętli jako koniunkcję; każdy składnik wymaga
jawnego wsparcia ze strony niezmiennika.

#### 3. Brakujące `decreases` {#3-missing-decreases}

Zakończenie pętli nie jest dowodzone automatycznie dla złożonych pętli.
Podaj jawną klauzulę `decreases measure;`.

#### 4. Problemy z kwantyfikatorami {#4-quantifier-trouble}

`forall x: Int. P(x)` — nieograniczony — zmusza solver do syntezowania
konkretyzacji. Ogranicz go:

```verum
forall i in 0..n. P(i)               // ma granice
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Arytmetyka nieliniowa {#5-nonlinear-arithmetic}

Poszczególne adaptery solverów różnią się siłą w arytmetyce nieliniowej.
Router możliwości kieruje już cele nieliniowe do najsilniejszego dostępnego
adaptera, ale jeśli to wciąż za mało, eskaluj poziom weryfikacji:

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` dodaje głębszą syntezę niezmienników ponad formalne
portfolio SMT, a `@verify(reliable)` porównuje krzyżowo werdykty solverów
między wieloma adapterami. W przeciwnym razie dostarcz lematy linearyzujące
rozumowanie.

#### 6. Funkcja pomocnicza nie została poddana refleksji {#6-the-helper-never-reflected}

Jeśli predykat wywołuje funkcję pomocniczą, musi ona kwalifikować się do
refleksji (czysta, pojedyncze wyrażenie, sparametryzowana). W przeciwnym
razie solver widzi funkcję nieinterpretowaną, której nie potrafi rozwinąć —
i cel staje się nieograniczony, a nie trudny. Ostrzeżenia refleksji
wskazują nazwę funkcji liścia, która zawiodła.

Zobacz [Funkcje logiczne](/pl/docs/cookbook/logic-functions).

#### 7. Zbyt wiele zobowiązań w jednej funkcji {#7-too-many-obligations-in-one-function}

Podziel funkcję. Każde zobowiązanie jest rozwiązywane niezależnie;
mniejsze cele są łatwiejsze.

### Podręcznik — „solver przekracza limit czasu” {#playbook-solver-times-out}

1. **Zwiększ limit czasu** (tymczasowo, aby sprawdzić, czy to kwestia
   twardego limitu):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Uprość ciało funkcji**. Wydziel obliczenia pośrednie do funkcji
   pomocniczych z własnymi kontraktami. Podziel koniunkcyjne warunki
   końcowe.

3. **Eskaluj strategię**:

   ```verum
   @verify(thorough)    // formalne portfolio SMT + pełne sprawdzanie niezmienników
   @verify(reliable)    // zgodność krzyżowa między wieloma adapterami solverów
   @verify(certified)   // certyfikat dowodu ponownie sprawdzany przez jądro dowodowe
   ```

   Router możliwości automatycznie kieruje cele nieliniowe, napisowe oraz
   związane z wyszukiwaniem skończonych modeli do najsilniejszego
   dostępnego adaptera, a cele LIA / wektorów bitowych / tablic do
   najtańszego, więc nie musisz przypinać konkretnego backendu — właściwą
   dźwignią jest eskalacja strategii.

4. **Podaj wskazówki indukcyjne**:

   ```verum
   // Udowodnij lemat osobno; użyj go wewnątrz głównego dowodu.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **Używaj `assume` wyłącznie jako przesłanki `unsafe` ostatniej szansy**
   (kiedykolwiek to możliwe, preferuj udowodnione `lemma` lub sprawdzoną
   asercję `assert(...)` — fałszywe `assume` to niezdefiniowane zachowanie w
   czasie wykonania):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: niezmiennik wywołującego gwarantuje tutaj `condition_that_holds`.
   unsafe { assume(condition_that_holds); }
   // ... reszta funkcji ...
   ```

### Podręcznik — „kontrprzykład jest dziwny” {#playbook-counter-example-is-weird}

„Dziwny” oznacza zazwyczaj jedną z poniższych sytuacji:

- **Przepełnienie liczb całkowitych**: `Int` jest 64-bitowy; kontrprzykład
  może obejmować wartości bliskie `Int.MAX`. Dodaj jawne ograniczenia.
- **NaN / nieskończoność**: liczby zmiennoprzecinkowe dopuszczają NaN,
  które nie jest równe niczemu (`!=`). Użyj strażnika `is_finite()`.
- **Pusta kolekcja**: rozmiar zero łamie wiele niezmienników. Dodaj
  uściślenie `self.len() > 0` lub obsłuż przypadek pusty.
- **Pole widmowe (ghost field)**: pole, którego wartość jest
  nieograniczona. Dodaj niezmiennik łączący je z obserwowalnym stanem.

### Podręcznik — „rozbieżność solverów” {#playbook-solver-disagreement}

W trybie `@verify(reliable)` wiele adapterów solverów sprawdza to samo
zobowiązanie i musi się zgadzać. Jeśli dwa z nich zwrócą sprzeczne werdykty,
jest to potencjalny błąd solvera, a nie defekt w Twoim kodzie. Działanie:

1. **Sprawdź surowe zapytania oraz ślad protokołu** poleceniami
   `verum verify --dump-smt <DIR>` i `verum verify --solver-protocol`.
2. **Sprawdź limity czasu** — czasami `unknown` przy limitach zasobów
   ujawnia się różnie pomiędzy adapterami.
3. **Zgłoś błąd** wraz z minimalną reprodukcją — zarówno do zespołu Verum,
   jak i do opiekunów nadrzędnego solvera.

### Wskazówki ogólne {#general-tips}

- **Zacznij od małych kroków**: zweryfikuj w pełni jedną krótką funkcję,
  zanim dodasz `@verify(formal)` w całym projekcie.
- **Dowodzenie przyrostowe**: dowódź podtwierdzenia jako nazwane `lemma`,
  które główne twierdzenie może wywołać przez `apply`.
- **Świadomość pamięci podręcznej**: jeśli edytujesz wyłącznie ciało
  funkcji, a solver nagle zaczyna zgłaszać błędy, spróbuj
  `verum smt-stats --reset`.
- **Wypisuj informacje debugowania**: uruchom `VERUM_TRACE_PROOFS=1 verum verify <file>`
  dla śladów przeszukiwania taktyk, `verum verify --solver-protocol <file>`,
  aby zapisać każde polecenie i odpowiedź solvera (`[→]` / `[←]`) na stderr,
  albo `verum verify --profile-obligation --function <name> <file>`, aby
  zmierzyć czas każdej klauzuli kontraktu jednej funkcji.

### Zobacz także {#see-also}

- **[Weryfikacja → routing SMT](/pl/docs/verification/smt-routing)** —
  który solver obsługuje jakie cele.
- **[Weryfikacja → dowody](/pl/docs/verification/proofs)** — gdy SMT
  nie wystarcza, napisz dowód.
- **[Architektura → potok weryfikacji](/pl/docs/architecture/verification-pipeline)**
  — wewnętrzna architektura podsystemu weryfikacji SMT.
