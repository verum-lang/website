---
sidebar_position: 4
title: Typy uściślające
description: "Dokumentacja języka Verum: Typy uściślające."
locale: "pl"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/pl/docs/language/refinement-types"
---

# Typy uściślające {#refinement-types}

**Typ uściślający** to typ wraz z predykatem, który musi spełniać każda
wartość tego typu. Predykaty zapisuje się w fragmencie uściślającym języka
Verum — rozstrzygalnym podzbiorze, nad którym warstwa SMT potrafi
bezpośrednio rozumować.

## Szybki start {#quick-start}

Zakoduj warunki wstępne dodatniości i dzielnika różnego od zera bezpośrednio
jako typy uściślające (`Positive`, `NonZero`) weryfikowane w czasie kompilacji:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## Składnia {#syntax}

Trzy równoważne formy:

```verum
// 1. Liniowo, w definicji typu
type Positive is Int { self > 0 };

// 2. W wyrażeniu typu
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. Na polu
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Wszystkie trzy formy rozwijają się do tej samej podstawowej konstrukcji:
typu bazowego `B` oraz predykatu `P(x)`, zapisywanych w literaturze jako
`{x: B | P(x)}`.

## Co może znaleźć się w predykacie {#what-can-go-in-a-predicate}

Język uściśleń jest celowo niewielki i rozstrzygalny:

- **Porównania**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Spójniki logiczne**: `&&`, `||`, `!`.
- **Arytmetyka**: `+`, `-`, `*`, `/`, `%` (z nieliniowością kierowaną do
  backendu o silniejszym jądrze nieliniowym).
- **Operacje bitowe**: `&`, `|`, `^`, `<<`, `>>`.

:::info{title="Co nazywa wartość i co się dzieje w przypadku literówki"}
Forma predykatu określa, które nazwy wiążą wartość:

- Uściślenie liniowe akceptuje `self` lub `it`, jak w `Int{ it >= 0 }`.
- Liniowa dziedzina meta akceptuje również nazwę swojego parametru:
  `N: meta USize {N > 0}`.
- Jawny binder, taki jak `T where |x| x > 0`, wiąże wyłącznie `x`.
  Nie wiąże dodatkowo ani `it`, ani `self`.

**Każda inna nazwa w predykatecie musi znajdować się w zasięgu.** Nieznana
nazwa powoduje błąd `error<E100>: unbound variable in refinement predicate`.
Na przykład `type P is Int { slef > 0 };` jest odrzucane, ponieważ `slef`
nie nazywa uściślanej wartości.

Sprawdzenie to dotyczy predykatu należącego do **samej deklaracji typu**.
Uściślenie na parametrze może odwoływać się do sąsiedniego parametru —
`fn combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` jest poprawne — a nazwy
te są lokalne dla funkcji, więc ta pozycja pozostaje nieoceniana zamiast
być zgadywana.
:::

- **Dostęp do pól**: `self.field`, `self.field.subfield`.
- **Indeksowanie**: `xs[i]`, `xs[i..j]`.
- **Wywołania funkcji refleksyjnych**: czysta, jednowyrażeniowa funkcja
  użytkownika jest odzwierciedlana w solwerze jako definicja (zob.
  [Refleksja uściśleń](/pl/docs/verification/refinement-reflection)).
- **Kwantyfikatory** (ograniczone): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Wbudowane predykaty**: `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)` itd.

Ogólne wywołania funkcji, rekurencja, mutacja oraz operacje wejścia/wyjścia
**nie** są dozwolone w predykatach.

### Wywołania zależne zachowują zasięg leksykalny {#dependent-calls-preserve-lexical-scope}

Predykat może zależeć od wcześniejszych parametrów funkcji. W miejscu
wywołania parametry te są podstawiane jednocześnie: wyrażenie ze strony
wywołującego zachowuje swoje znaczenie nawet wtedy, gdy nazwy jego zmiennych
występują również w funkcji wywoływanej. Podmiot samego predykatu pozostaje
związany osobno. Lokalne wiązania `let`, domknięcia, `match` i kwantyfikatory
nie mogą przechwytywać zmiennych od wywołującego; wewnętrzny binder może
zostać przemianowany, aby zachować to rozróżnienie.

Konstrukcja wymagająca nieobsługiwanego zasięgu lub nieobsługiwanej reguły
transportu typów zależnych powoduje błąd kompilatora. Samo zachowanie zasięgu
nie dowodzi prawdziwości predykatu. W szczególności `W0500` oznacza, że
zobowiązanie nie zostało zweryfikowane i nie jest wymuszane w tym miejscu;
pomyślna kompilacja z tym ostrzeżeniem nie stanowi dowodu ani gwarancji
sprawdzenia w czasie wykonania.

## Gdzie sprawdzane są uściślenia {#where-refinements-get-checked}

Wszędzie tam, gdzie wartość przepływa z typu nieuściślonego do typu
uściślonego.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // konkretny niezerowy dzielnik
    if x != 0 {
        divide(10, x);  // OK: uściślenie wrażliwe na przepływ wzmacnia x
    }
}
```

Analiza wrażliwa na przepływ kompilatora zawęża typ `x` wewnątrz gałęzi
`if` z `Int` do `Int { self != 0 }`, dzięki czemu drugie wywołanie kończy
się powodzeniem.

### Które pozycje niosą sprawdzenie {#which-positions-carry-a-check}

Założeniem jest „wszędzie tam, gdzie wartość trafia do typu uściślonego”.
Pozycje, które obecnie realizują to sprawdzenie, są następujące:

| Gdzie zapisano uściślenie | Sprawdzane |
|---|---|
| Typ parametru | tak |
| Typ zwracany | tak |
| Typ pola rekordu | tak |
| Adnotacja `let`, w tym destrukturyzacja | tak |
| Ładunek wariantu — `Consistent(Int{it >= 0})` | tak |
| Za **nazwanym typem** — `type Positive is Int{it > 0}` | tak |
| Wewnątrz **argumentu generycznego** — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **nie** |

Wiersz dotyczący nazwanego typu warto wskazać wyraźnie, ponieważ jest to
zapis rzeczywiście stosowany w programach — raz nazywasz typ domenowy
(`Positive`, `Port`, `NonEmpty`), a potem wszędzie używasz tej nazwy.
Wartość, którą kompilator potrafi obalić, jest odrzucana w czasie kompilacji
(`error<E500>: refinement constraint failed`), natomiast nierozstrzygnięte
zobowiązanie wymaga zbadania komunikatu diagnostycznego oraz trybu
weryfikacji; nie należy zakładać, że posiada ono sprawdzenie w czasie
wykonania.

Archiwum biblioteki zachowuje zarówno zadeklarowaną reprezentację bazową,
jak i oryginalny predykat nazwanego uściślenia. Układ w pamięci i własność
korzystają z typu bazowego; typowanie i generowane sprawdzenia w czasie
wykonania wykorzystują predykat wybranej deklaracji. Kwalifikowane oraz
przemianowane importy zachowują tego właściciela, nawet gdy inny moduł
deklaruje typ o tej samej nazwie. Reprezentacja bazowa ani nie dowodzi
predykatu, ani nie ustanawia równoważności semantycznej z typem bazowym.
Zapytania o tożsamość typów VBC odrzucają uściślone nośniki, gdy ich
predykat nie może zostać reprezentowany, zamiast zwracać tożsamość typu
bazowego.

Gdy generowanie kodu bajtowego wybierze predykat czasu wykonania, błąd jego
rozwiązania lub kompilacji jest błędem; kompilator nie może po cichu
pominąć jego asercji. Sprawdzenia ładunku wariantu również wymagają
deklaracji wybranego typu: sama nazwa konstruktora i znacznik nie wystarczą.
Sprawdzenia czasu wykonania zachowują obie niejawne nazwy podmiotu (`it`
oraz `self`) albo wyłącznie jawny binder, jeśli został zadeklarowany.

Dla nazwanych adnotacji parametrów, typów zwracanych oraz wiązań obniżanie
czasu wykonania podąża za zadeklarowanym łańcuchem aliasów i sprawdza każdy
predykat w jego własnym module, przy jego zadeklarowanych argumentach typu
i wartości. Lokalne zmienne po stronie konsumenta oraz funkcje pomocnicze
lub stałe o tych samych nazwach nie mogą zastąpić tych wiązań. Skompilowany
predykat musi dawać wynik typu `Bool`; liczba całkowita ani iterator nie są
wartością logiczną. Niegeneryczne predykaty ładunków wariantów również
zachowują swój moduł deklarujący.

Konstrukcja rekordu i przypisanie do pola, w tym przypisanie złożone,
wybierają pole z pełnego zadeklarowanego zastosowania rekordu. Ich
sprawdzenia czasu wykonania podążają za uściślonymi aliasami pól w module
właściciela. Skompilowane biblioteki zachowują deklaracje i zależności
pomocnicze potrzebne do przeprowadzenia tych sprawdzeń u nowego konsumenta;
niedostępna deklaracja lub predykat uniemożliwia wygenerowanie kodu
bajtowego.

Predykaty zależne od innych przechowywanych wartości pól oraz w pełni
skonkretyzowane generyczne ładunki wariantów wciąż nie mają pełnego
transportu zasięgu deklaracji. Obsługa nazwanych adnotacji nie ustanawia
tych gwarancji.

Ostatni wiersz tabeli jest tym, o którym należy wiedzieć, ponieważ nic przy
deklaracji go nie oznacza: uściślenie jest akceptowane, wygląda jak
gwarancja, ale żadne sprawdzenie nie jest emitowane. Wynika to z
*konkretyzacji* typu generycznego, którego własna deklaracja (`Result<T, E>`)
nie niesie uściślenia, więc nie istnieje miejsce deklaracji przechowujące
ten predykat.

Jeśli potrzebujesz tam takiej gwarancji, umieść ją tam, gdzie jest
przenoszona — w nazwanym typie z uściślonym polem albo w uściślonym typie
zwracanym funkcji wytwarzającej wartość:

```verum
// Nie jest sprawdzane: uściślenie znajduje się na argumencie typu.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// uściślenie znajduje się na typie zwracanym.
fn count() -> Int{it >= 0} { 0 }
```

### Odczytywanie i zastępowanie wartości złożonych {#reading-and-replacing-compound-values}

Uściślenie zachowuje czytelną strukturę swojego nośnika. Projekcje krotek,
takie jak `.0` i `.1`, działają poprzez nazwane uściślenia, aliasy oraz
referencje wszystkich trzech poziomów. Indeks i typ wyniku są sprawdzane
względem nośnika; uściślenie skalara nie czyni z tego skalara krotki.

Odczyt pola nie daje uprawnienia do zmiany wartości otaczającej. Przypisanie
przez projekcję oraz mutowalne pożyczenie pola są odrzucane, gdy
wystawiłyby część uściślonego nośnika na mutację. Zamiast tego zastąp całą
wartość inną wartością spełniającą zadeklarowany typ. Ograniczenie to
obowiązuje również poprzez aliasy i referencje zwracane przez funkcje;
kompilator nie dowodzi jeszcze zachowania niezmienników dla dowolnych
aktualizacji pól.

Metody wybierane poprzez aliasy zachowują swoje zadeklarowane własności
obliczeniowe oraz zobowiązania generyczne. Czysty wywołujący nie może uzyskać
uprawnienia do wywołania nieczystej metody, przechodząc przez alias.

## Typowe wzorce {#common-patterns}

### Niezerowe / dodatnie {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Przedziały ograniczone {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Kolekcje uściślone długością {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### Posortowanie / struktura {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### Kształt tekstowy {#textual-shape}

Używaj jawnego walidatora zwracającego `Bool`. `Text.matches` jest iteratorem
podłańcuchów, a nie predykatem wyrażeń regularnych, i nie może ustanowić
uściślenia tekstowego. [Identyfikatory konfiguracji](/pl/docs/stdlib/configuration#error-taxonomy)
w bibliotece standardowej używają walidatora bajtowego dla ograniczonej
gramatyki nazewnictwa ASCII.

## Dowodzenie uściślenia podczas konstrukcji {#proving-the-refinement-at-construction}

Gdy tworzysz wartość uściśloną, solwer SMT musi udowodnić, że predykat
zachodzi.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // bezpieczne: xs.len() > 0, więc xs[0] jest dobrze określone
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Uściślenie xs awansowane wewnątrz tej gałęzi.
        let nonempty: &NonEmpty<T> = xs;  // rozstrzygnięcie: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## Warunki końcowe jako uściślenia {#postconditions-as-refinements}

`where ensures P` jest uściśleniem na typie zwracanym:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

Identyfikator `self` w uściśleniu typu zwracanego odnosi się do wartości
zwracanej; w klauzuli `ensures` można również używać `result`.

## Automatyczne sprawdzenia implikacji {#automatic-implication-checks}

Kontroler podtypów potrafi dowodzić implikacji między bezpośrednimi
uściśleniami typu `Int` bez wywoływania solwera. Obsługuje literały
logiczne, koniunkcje, dysjunkcje oraz porównania podmiotu uściślenia z
bezprzyrostkowym literałem całkowitym reprezentowalnym przez `Int`.
Zachowuje zarejestrowane wiązanie: `self` i `it` nazywają podmiot niejawny,
natomiast jawny binder nazywa wyłącznie swój własny podmiot.

Wiodące porównanie może pominąć podmiot. Obowiązuje zwykły priorytet
operatorów, więc `== 1 || == 2 && > 1` oznacza
`it == 1 || (it == 2 && it > 1)`. Wartość `1` spełnia pierwszą alternatywę.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Ten kontroler konstruuje ograniczone wyprowadzenie boolowskie i sprawdza
jego certyfikat względem dokładnych wyrażeń oraz kierunku implikacji.
Osłabianie numeryczne korzysta z reguł porównań całkowitoliczbowych bez
przepełnienia na wartościach brzegowych. Wywołania, zmienne wolne,
arytmetyka na podmiocie, własne porównania i predykaty zmiennoprzecinkowe
wymagają innych mechanizmów weryfikacji; nie stają się poprawne tylko
dlatego, że ich kod źródłowy wygląda podobnie.

Nieudowodniona implikacja lub wyczerpany budżet przeszukiwania nie
dostarcza żadnego dowodu. W szczególności wiedza, że wartość ma typ `Int`,
nie ustanawia dowolnego uściślenia typu `Int`. Ta automatyczna ścieżka
jest oddzielna od zobowiązań wspieranych przez SMT i nie ustanawia tego, że
każda pozycja w języku wymusza swoje uściślenia; poniższe ograniczenia
nadal obowiązują.

## Świadectwo protokołu {#protocol-evidence}

Implementacja protokołu należy do swojego dokładnego typu odbiorcy.
Konwersja wartości z uściślenia do jego nośnika nie przenosi świadka
protokołu. I odwrotnie, implementacja dla nośnika nie dowodzi, że
wytwórcy lub metody mutujące zachowują uściślenie. Zadeklaruj i sprawdź
wymaganą implementację dla samego typu uściślonego.

Implementacje nośnika i typu uściślonego mogą mieć różne stowarzyszone
typy wynikowe; zobowiązanie sprawdza wynik pasującej implementacji.
Symboliczny odbiorca nie może pożyczyć konkretnego świadka uściślonego bez
dowodu wynikającego z własnych ograniczeń.

## Związek z SMT {#relation-to-smt}

Uściślenia są:
- **Zapisywane** w składni wyrażeń języka Verum;
- **Tłumaczone** do SMT-LIB w czasie kompilacji;
- **Rozstrzygane** przez warstwę SMT (router możliwości wybiera adapter);
- **Wymazywane** z końcowego pliku binarnego.

Gdy kompilator obali bezpośrednie uściślenie względem wartości znanej
statycznie (takiej jak przekazanie `0` do `b: Int { self != 0 }`), `verum
check` odrzuca wywołanie z komunikatem `error<E500>: refinement constraint
failed`. Klauzule kontraktów funkcji (`requires` / `ensures`) są
rozstrzygane przez `verum verify`, które raportuje werdykty dla każdej
funkcji i identyfikuje naruszone zobowiązanie w razie błędu — na przykład
wywołanie funkcji z `requires b != 0` na argumencie `0` powoduje błąd
`verum verify` z komunikatem `Violates: call to '...' requires b != 0
(precondition)`.

## Ograniczenia {#limitations}

- **Predykaty spoza fragmentu rozstrzygalnego są raportowane, a nie
  odrzucane.** Kompilator parsuje predykat, emituje `warning<W0500>`, aby
  wskazać, że ograniczenie nie jest w tym miejscu wymuszane, i kontynuuje
  — zgodnie z modelem stopniowej weryfikacji w Verum. Poniżej pokazano
  zarówno wartości naruszające, jak i spełniające warunek, aby odróżnić
  sprawdzenia rozstrzygnięte od predykatów nierozstrzygniętych:

  | predykat | naruszony | spełniony |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | czysto |
  | `Int{it * 2 >= 10}` | `error<E500>` | czysto |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | czysto |
  | `Int{f"{it}" == "…"}` | `error<E500>` | czysto |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  Pierwsze cztery predykaty są rozstrzygane: odrzucają wartość, która je
  narusza, i akceptują tę, która je spełnia. Dwa ostatnie nie są i
  ostrzegają przy obu polaryzacjach zamiast zgadywać — predykat wywołujący
  funkcję, której solwer nie potrafi rozwinąć, albo indeksujący listę, jest
  parsowany i pozostawiany bez wymuszania. To samo ostrzeżenie `W0500`
  pojawia się dla ujemnych lub ujętych w nawiasy wartości czasu kompilacji
  (`-5`, `(5)`) oraz dla gołych nazw predykatów (`Int{is_positive}` lub
  `Int where is_positive`).

  Ostrzeżenie wskazuje predykat i informuje, co należy zrobić:

  > uściślenie `{… >= 10}` NIE zostało zweryfikowane względem wartości
  > znanej w czasie kompilacji (solwer SMT zwrócił unknown), więc
  > ograniczenie nie jest w tym miejscu wymuszane — wyraź predykat w
  > kategoriach rozstrzyganych przez solwer (porównania, arytmetyka,
  > `&&`/`||`/`!`) albo sprawdź go jawnie w kodzie

  Wynikają z tego dwie rzeczy dla każdego, kto polega na uściśleniu.
  Predykat, który kompiluje się czysto, został *sprawdzony*; predykat,
  który kompiluje się z `W0500`, został jedynie *sparsowany*. Ponadto
  ostrzeżenie pojawia się tylko tam, gdzie wartość jest znana w czasie
  kompilacji — solwer odpowiada `unknown` dla każdego predykatu nad
  wartością, której jeszcze nie widział, więc uściślenie na parametrze
  funkcji nie daje takiego sygnału w miejscu deklaracji.

- **Predykaty rekurencyjne nie podlegają refleksji**: nie ma kodowania
  rekurencyjnego sprawdzanego przez `decreases`, więc funkcja wywołująca
  samą siebie pozostaje nieinterpretowana, a jej cele pozostają
  nieograniczone.
- **Mutacji nie można wyrazić**: predykaty uściśleń są czyste;
  `self.is_sorted()` mówi o migawce stanu, a nie o ciągłym niezmienniku.

Niezmienniki obejmujące mutację opisano w sekcji
**[Kontrakty](/pl/docs/verification/contracts)**, a niezmienniki pętli w
sekcji **[Funkcje](/pl/docs/language/functions)**.

## Przykłady praktyczne {#worked-examples}

### Uściślony rekord konta bankowego (granice systemu) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

Solwer SMT rozstrzyga warunki końcowe — pod warunkiem, że wywołujący
ustanowi `from != to` oraz `from.balance >= amount`.

### Zweryfikowany niezmiennik posortowanej listy {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

[Samouczek weryfikowanej struktury danych](/pl/docs/tutorials/verified-data-structure)
przeprowadza przez ten pełny przykład wraz z niezmiennikami pętli i
scalaniem.

## Związek z zaufanym jądrem {#relation-to-the-trusted-kernel}

Typy uściślające trafiają do jądra jako konstruktor
`Refine { base, binder, predicate }` w `verum_kernel::CoreTerm`. Reguła
jądra brzmi:

> `base` zamieszkuje pewne `Universe(u)`; `predicate` jest dobrze
> otypowany w rozszerzonym kontekście ctx ∪ `binder : base`; uściślenie
> również należy do `Universe(u)`.

Gdy predykat nie jest trywialny składniowo, rozstrzygnięcie SMT przebiega
poza TCB. `SmtCertificate` jest zdefiniowane w `verum_kernel::cert` (wraz
z towarzyszącym rekordem certyfikatu w `verum_verification::cert_replay`);
funkcja `replay_smt_cert` w `verum_kernel` obecnie kończy działanie
bezpieczną odmową (`Err(KernelError::UnsupportedSmtCertificate)`), zamiast
po cichu ufać wynikowi solwera lub rekonstruować świadka `CoreTerm` na
podstawie zewnętrznego dowodu SMT.

Zobacz **[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**,
aby poznać regułę `Refine` oraz otaczającą ją architekturę zaufania.

## Opcje konfiguracji kompilatora (elementy wewnętrzne crate'ów Rust) {#configuration-knobs}

W crate'cie `verum_types` kompilatora `RefinementConfig` (przekazywane do
`RefinementChecker::new`) udostępnia cztery pola konfiguracyjne, z których
wszystkie są respektowane przez kontroler:

| Pole             | Domyślnie | Co kontroluje                                            |
|------------------|-----------|----------------------------------------------------------|
| `enable_smt`     | `true`    | Główny przełącznik dla zawierania opartego na SMT. Gdy `false`, działa wyłącznie kontroler składniowy; zobowiązania wymagające SMT zwracają `Unknown`. |
| `timeout_ms`     | `100`     | Limit czasu SMT na zapytanie, przekazywany do backendu przez `SmtBackend::set_timeout_ms(ms)` **przed każdym wywołaniem `check`**. Backendy przekazują budżet czasu na zapytanie do bazowego solwera. |
| `enable_cache`   | `true`    | Memoizacja warunków weryfikacyjnych. Kluczem pamięci podręcznej jest `hash(predicate, value)`; identyczne zobowiązania są rozstrzygane natychmiastowo. |
| `max_cache_size` | `10000`   | Usuwa najniższą 1/10 wpisów, gdy pamięć podręczna osiągnie tę liczbę pozycji (przycinanie w stylu LRU). |

Własne adaptery solwerów wewnątrz kompilatora implementują cechę `SmtBackend`
języka Rust w `verum_smt` i mogą nadpisać `set_timeout_ms`, aby przekazywać
budżet czasu na zapytanie (w przeciwnym razie dziedziczą źródłowo zgodną
domyślną implementację pustą).

## Odsyłacze {#cross-references}

- **[Przepisy → wzorce uściśleń](/pl/docs/cookbook/refinements)** —
  idiomy, których faktycznie będziesz używać.
- **[Przepisy → walidacja](/pl/docs/cookbook/validation)** — uściślenia na
  granicach systemu.
- **[Przepisy → predykaty przyjazne dla refleksji](/pl/docs/cookbook/logic-functions)**
  — rozszerzanie słownika uściśleń.
- **[Przepisy → debugowanie SMT](/pl/docs/cookbook/smt-debug)** — gdy
  solwer nie potrafi udowodnić Twojego zobowiązania.
- **[Samouczek weryfikowanej struktury danych](/pl/docs/tutorials/verified-data-structure)**
  — kompleksowe użycie z niezmiennikami pętli.
- **[Weryfikacja → stopniowa weryfikacja](/pl/docs/verification/gradual-verification)**
  — dziewięć strategii operacyjnych (`runtime`, `static`, `formal`,
  `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`) oraz
  dwuwarstwowa architektura dyspozycji.
- **[Weryfikacja → refleksja uściśleń](/pl/docs/verification/refinement-reflection)**
  — fragment podlegający refleksji oraz bramka domknięcia zapobiegająca
  zatruciu modułu przez błędny liść.
- **[Weryfikacja → aksjomaty szkieletowe](/pl/docs/verification/framework-axioms)**
  — postulowanie wyników istotnych dla uściśleń z zewnętrznej matematyki
  (monotoniczność metryki kwantowej Petza, ograniczenia Buresa, ...).
- **[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**
  — reguła `Refine` oraz sposób utrzymywania rozstrzygania SMT poza TCB.
