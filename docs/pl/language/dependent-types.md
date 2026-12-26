---
sidebar_position: 5
title: Typy zależne
description: "Dokumentacja języka Verum: Typy zależne."
locale: "pl"
canonicalId: "language/dependent-types"
canonicalSha256: "093fa3fb48e8283a"
slug: "/pl/docs/language/dependent-types"
---

# Typy zależne {#dependent-types}

Verum obsługuje pełne typy zależne — typy, które zależą od wartości.
Praktyczne zastosowania obejmują tablice indeksowane długością, interfejsy API
przenoszące dowody oraz kubiczne typy wyżej indukcyjne.

:::caution{title="Sekcja o typach ścieżek opisuje zamierzoną składnię, a nie działającą jeszcze funkcjonalność"}

Typy Σ, typy Π oraz przykłady indeksowane długością na tej stronie działają.
Znajdujący się niżej blok dotyczący **ścieżek / HoTT** ma dwa problemy,
na które czytelnik natrafia natychmiast.

**Import z dostarczonej biblioteki zatrzymuje się na etapie sprawdzania typów.**
`core/math/hott.vr` nazywa ten typ `HottPath`, a nie `Path`:

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**Samodzielne napisanie deklaracji kompiluje się i uruchamia — ale niczego nie
sprawdza.** Wywołania `@builtin_*` faktycznie docierają do prawdziwego kodu bajtowego
`CubicalExtended`, więc tak zbudowany program wytwarza wartość. Typ, który
produkuje, unifikuje się jednak z dowolnym innym typem:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

Ten plik przechodzi sprawdzanie typów bez błędów, uruchamia się i wypisuje
`x=nil` — typ ścieżki zaakceptowany tam, gdzie wymagano `Int`, i niedostarczający
niczego. Nie wynika to z faktu, że kontroler typów nie widzi takiego kształtu;
zwykły typ w tej samej pozycji zostaje odrzucony:

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — ten blok to kontrprzykład; odrzucenie JEST tu celem.
```

Odrzucenie zanika konkretnie dla typu zadeklarowanego przez `@builtin_path`,
a przyczyna leży w mechanizmie sprawdzania typów, a nie w generowaniu kodu.
`@builtin_*` to otwarta przestrzeń nazw, której znaczenie znajduje się w miejscu
deklaracji w bibliotece standardowej, więc wnioskowanie przypisuje każdej nazwie
w jej obrębie *świeżą zmienną typową* — która unifikuje się z `Int`, z `Wrapped`,
z czymkolwiek, co zadeklaruje otaczająca sygnatura.

Chociaż `@builtin_refl(x)` kompiluje się do swojej gałęzi kodu bajtowego
`CubicalExtended` bez emitowania `E0410`, wnioskowanie nadal przypisuje
wywołaniom `@builtin_*` tę świeżą zmienną typową — dlatego niezgodna
sygnatura taka jak `let x: Int = myrefl(7);` nie jest odrzucana na etapie
sprawdzania typów. Traktuj gwarancje na poziomie typów w poniższych
przykładach HoTT jako zamysł projektowy, dopóki typowanie `@builtin_*` nie
zostanie powiązane z ich deklaracjami w bibliotece standardowej.
:::

## Typy sigma (pary zależne) {#sigma-types-dependent-pairs}

```verum
// Wektor, którego długość jest częścią jego typu.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

Składnia `name: Type` w pozycji `type ... is` wprowadza wiązanie zależne.
Drugi i kolejne składniki mogą odwoływać się do wcześniejszych nazw.

## Typy pi (funkcje zależne) {#pi-types-dependent-functions}

```verum
// Funkcja, której typ zwracany zależy od argumentu.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// Konsument
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Typy Π powstają naturalnie z typów uściślających: typ zwracany `[T; n]`
zależy od _wartości_ `n`, a nie od liczebnika na poziomie typów.

### Dwie powierzchniowe postaci Π {#the-two-surface-forms-of-π}

Verum pozwala zapisać funkcję zależną na dwa równoważne sposoby. Oba
przekształcają się do tego samego bazowego typu funkcji zależnej (`Π`) w
jądrze.

**1. Sygnatura `fn` zależna od wartości** — codzienna postać:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. Klauzula kontraktu `requires` / `ensures`** — preferowana, gdy relacja jest
złożona lub gdy chcesz jawnie powiązać wejścia i wyjścia:

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="Nie istnieje jawna składnia powierzchniowa `Pi`"}
`Π` to wewnętrzna nazwa typu funkcji zależnej w jądrze, a nie coś, co się
zapisuje w kodzie. `type ReplicateOf<T> is Pi (n: Int) . [T; n];` powoduje błąd
parsowania — parser zatrzymuje się na `.`. Zapisz samą funkcję zależną w jednej
z dwóch powyższych postaci i pozwól jej się przetworzyć.

To samo dotyczy opisanego niżej zapisu wiązania niejawnego:
`Pi { k: K } (m: Map<K, V>) . Maybe<V>` również się nie parsuje.
Parametry niejawne zapisuje się na własnej liście parametrów generycznych
funkcji. W sygnaturach twierdzeń przetwarzanych w ramach `verum-source-pi-id/1`
hipotezy praw zależnych wyższego rzędu można także zapisywać jako czysto
metapoziomowe typy funkcji rzędu 2 `fn<i: meta X>() -> E(...)` i konkretyzować
przez jawną aplikację termu `law(j)`, co odpowiada `forall i: X. ...` przy
natywnym odtwarzaniu.
:::

### Parametry niejawne {#implicit-parameters}

Wiązanie Π zapisane w nawiasach klamrowych jest **niejawne** — uzupełniane przez
wnioskowanie w miejscu wywołania, podobnie jak w Agdzie i Leanie:

W języku Verum tym wiązaniem jest własna lista parametrów generycznych funkcji —
nie ma osobnej pisowni `Pi`, w której można by je zapisać:

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

Wywołujący pisze `lookup(my_map)`, a kompilator syntetyzuje `K` oraz `V` na
podstawie argumentu. Używaj parametrów niejawnych dla indeksów istotnych
dowodowo, które nie powinny zaśmiecać miejsca wywołania.

### Uniwersum typu Π {#universe-of-a-π}

Typ Π domyślnie rezyduje w `max(u_domain, u_codomain)`, gdzie uniwersa odpowiadają
wiązaniu oraz ciału. Jeśli ciało trafia do `Prop`, to Π również trafia do
`Prop` — jest to reguła `imax`, dzięki której zdania są impredykatywne. Pełny
opis znajdziesz w rozdziale [Uniwersa](./universes.md).

### Związek z typami uściślającymi {#relationship-to-refinement-types}

Uściślenie `T { P(self) }` jest dokładnie typem Σ (parą zależną)
`Σ (x: T) . P(x)` z `P(x) : Prop`. Dualne do niego uściślenie na *wyjściu*
funkcji jest dokładnie typem Π: `Π (x: A) . { y: B | Q(x, y) }`.
Oba zapisano tutaj w notacji matematycznej, a nie w składni Verum.
Typy uściślające i typy zależne to **dwie składnie dla jednego mechanizmu**.

## Obliczenia na poziomie typów {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // kształt jest sprawdzany na poziomie typów
    ...
}
```

Wywołanie `mul` z niezgodnymi kształtami to błąd kompilacji, a nie panika
w czasie wykonania.

## Typy ścieżek (kubiczne) {#path-types-cubical}

`Path<A>(a, b)` to dowód na to, że `a` i `b` są równe jako elementy `A`.
Typy ścieżek mają w Verum znaczenie obliczeniowe — dowody równości są _danymi_,
wzdłuż których można transportować wartości.

```verum
// Zwrotność: każda wartość jest ścieżkowo równa samej sobie.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// Symetria: odwrócenie ścieżki.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// Transport wzdłuż ścieżki: przenosi wartość z jednego równego typu do drugiego.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Podobnie jak `@builtin_refl` powyżej, `@builtin_sym` oraz `@builtin_transport`
docierają do swoich gałęzi kodu bajtowego `CubicalExtended` bez `warning<E0410>`,
podczas gdy wnioskowanie typów przypisuje obecnie wywołaniom `@builtin_*` świeżą
zmienną typową — traktuj więc ten blok jako zamierzoną składnię powierzchniową,
a nie równość ścieżek wymuszaną przez system typów.

Biblioteka standardowa dostarcza je w `core/math/hott.vr` pod nazwą `HottPath` —
zapisaną tu jako `Path` dla czytelności, dlatego kopiuj nazwy z biblioteki,
a nie z tego bloku. Operacje wbudowane `@builtin_*` po prawej stronie są naprawdę
powiązane przez kompilator z rodziną kodów operacji VBC `CubicalExtended`, po jednej
gałęzi na każdą w `verum_vbc::codegen::expressions::try_compile_builtin`.

To, czego *jeszcze* brakuje, to ich TYP — a przyczyna jest bardziej konkretna niż
„brak gałęzi”. Wnioskowanie ma dedykowaną gałąź dla całego prefiksu `builtin_` i
zwraca z niej *świeżą zmienną typową*: prawdziwy typ nazwy mieszka w miejscu jej
deklaracji w bibliotece standardowej, a nie w tabeli wewnątrz kompilatora, więc
dwukierunkowe sprawdzanie typów ma zunifikować tę zmienną z typem zadeklarowanym
przez otaczającą sygnaturę. Świeża zmienna unifikuje się z dowolnym typem, dlatego
sygnatura jest akceptowana, mimo że ciało nigdy jej nie przeczy — zobacz ramkę na
górze tej strony, aby dowiedzieć się, jakie to niesie konsekwencje.

## Typ przedziału {#interval-type}

Wbudowany typ prymitywny `Interval` (aliasowany jako `I` w `core.math.hott`)
jest dziedziną ścieżek: ma dwa punkty końcowe `i0` i `i1` oraz strukturę
ciągłej algebry De Morgana.

```verum
type PathLike<A> is fn(i: Interval) -> A;
// gdzie p(i0) = a oraz p(i1) = b
```

Operacje prymitywne:
- `i0, i1` — punkty końcowe.
- `meet(i, j)` — minimum.
- `join(i, j)` — maksimum.
- `rev(i)` — odwrócenie (`1 - i`).

## Typy wyżej indukcyjne {#higher-inductive-types}

HIT-y pozwalają deklarować **konstruktory ścieżek** — nie tylko wartości, lecz
także równości między nimi.

Verum akceptuje dwie równoważne pisownie metadanych punktów końcowych dla
konstruktora ścieżki. Postać przedziałowa jest zwięzła:

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // ścieżka z Base do Base

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

**Postać z adnotacją typu** odzwierciedla matematyczną prezentację `Path<C>(a, b)`
(i używa `HottPath<...>` w `core/math/hott.vr`, jak w `Pushout`):

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Obie postaci obniżają się do tych samych metadanych `PathConstructor` dla danego
wariantu i obie obsługują ładunki jednostkowe, krotkowe oraz rekordowe w
konstruktorze. Nazwy wariantów można wybierać z przestrzeni słów kluczowych języka
Verum (`loop`, `merid` itd.) — konstruktory wariantów żyją we własnej przestrzeni
nazw i nigdy nie kolidują z identyfikatorami zarezerwowanymi.

Dopasowanie wzorca na typie HIT musi obsługiwać zarówno konstruktory punktowe,
jak i konstruktory ścieżek (sprawdzane pod kątem spójności przez kompilator).

## Uniwalekcja (obliczeniowa) {#univalence-computational}

Kubiczny normalizator języka Verum implementuje **uniwalencję obliczeniową** —
równoważność między typami staje się ścieżką między nimi, a transport wzdłuż tej
ścieżki zachowuje się operacyjnie.

`ua` jest postulowane jako aksjomat w Verum (kanoniczny postulat uniwalencji)
i znajduje się w `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

Ponieważ jest to aksjomat, a nie meta-operacja wbudowana, każde użycie `ua`
jest widoczne dla podrzędnych narzędzi badających granicę zaufania. Dysponując
konkretną równoważnością, można wykonywać transport:

```verum
// Teraz możemy transportować wartość wzdłuż równoważności:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// A kubiczny normalizator wylicza, co robi transport —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — więc nie ma pośrednika w czasie wykonania; równoważność jest
// obliczeniowo eliminowana przez kubiczne reguły redukcji w
// verum_types::cubical oraz verum_smt::cubical_tactic.
```

## Wymazywanie dowodów {#proof-erasure}

Mechanika typów zależnych jest **wymazywana** podczas fazy generowania kodu VBC.
Wartości ścieżek, zastosowania uniwalencji i transporty stają się w kodzie
bajtowym operacjami pustymi lub tożsamościowymi. Model kosztów:

- Obliczenia na poziomie typów: wyłącznie w czasie kompilacji.
- Termy dowodowe: kompilowane do funkcji tożsamościowych, które optymalizator
  eliminuje.
- Zależne dopasowanie wzorca: ten sam kod co przy zwykłym dopasowaniu.

## Kiedy sięgać po typy zależne {#when-to-reach-for-dependent-types}

- **Operacje na tablicach, gdzie liczy się kształt**: mnożenie macierzy,
  zmiana kształtu tensorów, statyczny broadcasting.
- **Niezmienniki protokołów**: „ten automat stanów wraca do `Idle`, zanim będzie
  mógł przyjąć kolejne żądanie”.
- **Walidacja bez narzutu**: `Vec` z długością w typie oznacza, że nigdy nie jest
  potrzebne sprawdzanie granic.
- **Rozumowanie w stylu HoTT**: typy ilorazowe, lokalizacje i struktury
  algebraiczne wyrażone z dokładnością do równoważności.

## Kiedy tego nie robić {#when-not-to}

- Zwykły kod CRUD. Typy uściślające zazwyczaj wystarczają.
- Pierwsza lektura języka Verum. Zacznij od typów uściślających, przejdź wyżej,
  gdy będziesz mieć ku temu powód.

## Tensory — kształty statyczne i czasu wykonania {#tensors-shape-in-the-type}

Verum rozdziela śledzenie kształtów w czasie kompilacji od obliczeń na
N-wymiarowych tensorach o kształtach czasu wykonania w trzech warstwach:

1. **Językowe literały tensorów CPU** (`tensor<D1, D2> Float32 { ... }`) —
   konkretne wymiary są śledzone bezpośrednio przez kompilator, co pozwala
   wyłapać niezgodności broadcastingu przed uruchomieniem (zob.
   **[Typy tensorowe](/pl/docs/language/tensor-types)**).
2. **Tablice i macierze o kształtach znanych w czasie kompilacji** (`[T; N]`
   oraz `StaticVector<T, N>` i `StaticMatrix<T, M, N>` w `core.math.linalg`) —
   wymiary są parametrami `meta` (`N: meta USize`), a kod użytkownika może
   budować statycznie kształtowane opakowania parametryzowane przez
   `Shape: meta [USize]`.
3. **N-wymiarowe tensory o kształtach czasu wykonania** (`core.math.tensor`) —
   `public type Tensor<T> is DynTensor<T>;` przyjmuje pojedynczy parametr typu
   elementu i udostępnia wolne operacje (`matmul`, `transpose`, `permute`,
   `softmax`, `reshape`), które walidują kształty dynamicznie.

Jądro skalowanego iloczynu skalarnego uwagi (scaled dot-product attention) nad
`core.math.tensor.Tensor<T>` korzysta z tych wolnych funkcji o kształtach czasu
wykonania:

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // kształt [B, H, L, D]
    k: &Tensor<Float>,   // kształt [B, H, L, D]
    v: &Tensor<Float>,   // kształt [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // softmax wzdłuż ostatniej osi
    matmul(&probs, v)                            // [B, H, L, D]
}
```

Gdy chcesz statycznie sprawdzać niezmienniki kształtu we własnych opakowaniach
rzędu N, sparametryzuj typ opakowujący kanoniczną składnią `name: meta Type`
i dołącz ograniczenia `where meta`:

```verum
type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta OldShape.product() == NewShape.product()
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## Przykład praktyczny — bezpieczne pod względem kształtu API macierzowe {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // OK
    // let d = mul(&a, &a);                     // błąd kompilacji: 4 != 3
}
```

Błąd kształtu jest niezgodnością typów, a nie błędem `DimensionError` w czasie
wykonania. Zobacz **[Księga przepisów → tensory bezpieczne pod względem kształtu](/pl/docs/cookbook/shape-safe)**,
gdzie opisano `StaticMatrix<T, M, N>` w `core.math.linalg` obok typów
`DynTensor<T>` / `Tensor<T>` o kształtach czasu wykonania w `core.math.tensor`.

## Związek z zaufanym jądrem {#relation-to-the-trusted-kernel}

Π, Σ, Path, zwrotne `Transport` oraz eliminacja indukcyjna mają po jednej
dedykowanej regule typowania w `verum_kernel` (podczas gdy nazwane `HComp` i
`Glue` są obecnie odrzucane z błędem `UnsupportedCubical`), a przenośne
odtwarzanie certyfikatów `verum-native/1` znajduje się w `verum_proof`. Dowody
typów zależnych docierają do jądra jako wartości `CoreTerm` z zachowaną dokładną
strukturą dziedziny / przeciwdziedziny, dzięki czemu reguła App jądra podstawia
argumenty w przeciwdziedziny z unikaniem przechwytywania zmiennych, a reguła Path
sprawdza typy punktów końcowych względem nośnika.

Jądro jest **jedynym** zaufanym kontrolerem — błąd w kubicznym ewaluatorze NbE,
elaboratorze typów zależnych lub taktyce nie może zaakceptować fałszywego
twierdzenia; może jedynie nie zdołać zbudować poprawnego termu dowodowego lub
zostać odrzucony na bramce jądra.

Zobacz **[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**,
aby zapoznać się z pełną tabelą reguł typowania.

## Zobacz także {#see-also}

- **[Kubika i HoTT](/pl/docs/verification/cubical-hott)** — głębsze omówienie
  funkcji kubicznych.
- **[Dowody](/pl/docs/verification/proofs)** — DSL dla theorem/lemma/proof.
- **[Aksjomaty ramowe](/pl/docs/verification/framework-axioms)** — postulowanie
  wyników zależnych z matematyki zewnętrznej (wyniki HTT ∞-toposu Luriego,
  rekonstrukcja Connesa itd.), tak aby uwarstwione korpusy pozostały weryfikowalne.
- **[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**
  — pętla sprawdzania w stylu LCF, przenośne odtwarzanie `verum-native/1` i granice reguł jądra.
- **[Księga przepisów → tensory bezpieczne pod względem kształtu](/pl/docs/cookbook/shape-safe)**
- **[Księga przepisów → dowody calc](/pl/docs/cookbook/calc-proofs)** — pisanie
  dowodów równościowych za pomocą `Path` i DSL dowodów.
- **[Samouczek zweryfikowanych struktur danych](/pl/docs/tutorials/verified-data-structure)**
  — typy zależne spotykają niezmienniki weryfikowane przez SMT.
