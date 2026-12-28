---
sidebar_position: 6
title: "Teoria kubiczna i HoTT"
description: "Dokumentacja języka Verum: Teoria kubiczna i HoTT."
locale: "pl"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/pl/docs/verification/cubical-hott"
---

# Kubiczna teoria typów i HoTT {#cubical-type-theory-and-hott}

System typów języka Verum zawiera fragment **kubiczny** — typy ścieżek,
wyższe typy indukcyjne oraz obliczeniową uniwalencję. Pozwala to na
rozumowanie równościowe, którego zwykłe SMT nie potrafi wyrazić.

:::caution{title="Uruchamianie operacji na ścieżkach"}

Interpreter kodu bajtowego oblicza ścieżkę zwrotną na dowolnym z końców
przedziału. Dla punktu całkowitoliczbowego ta funkcja zwraca `54`.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Jeśli punkt sam jest funkcją, wywołanie wyniku aplikacji ścieżki w
interpreterze zgłasza `callable ownership requires a declared function carrier`.
W natywnym obniżaniu AOT (`crates/verum_codegen/src/llvm/instruction.rs`)
`CubicalSubOpcode::PathRefl` obniża się bezpośrednio do natywnego IR
(`lower_value_identity`), natomiast `CubicalSubOpcode::PathApp` kończy się
jawnym niepowodzeniem podczas obniżania do LLVM z błędem
`LlvmLoweringError::unsupported`, zamiast emitować nierozwiązane symbole
konsolidacji.

Sprawdzacz kodu źródłowego bada operandy wyrażeń `@builtin_*`, w tym
ciała domknięć. Śledzi zapożyczenia, które wynik może wynieść poza
funkcję wywołującą. Przykładowo zwrócenie `@builtin_refl(&x)` jako
referencji do zmiennej lokalnej `x` jest odrzucane.

Sprawdzacz kodu źródłowego nadal może zaakceptować wejście typu
`HottPath<Int>(2, 5)` jako wynik typu `HottPath<Int>(5, 2)`. Dowód
symetrii wymaga odwrócenia ścieżki.
:::

Funkcja `core.math.hott.happly<A: Copy, B>(f, g, p, x)` przyjmuje ścieżkę
między dwiema funkcjami i aplikuje ją w punkcie `x` typu `A`. Obliczanie
ścieżki może wielokrotnie używać tego punktu. Ograniczenie `Copy`
zapobiega powieleniu referencji wyłącznej przez wyniki.

Argumenty `core.math.cubical.Square<A>` zaczynają się od czterech
wierzchołków `a00, a01, a10, a11`. Górna krawędź biegnie od `a00` do
`a01`, dolna od `a10` do `a11`, lewa od `a00` do `a10`, a prawa od `a01`
do `a11`. Sprawdzacz kodu źródłowego akceptuje odwróconą krawędź na tej
granicy.

## Szybki start {#quick-start}

Skonstruuj ścieżkę zwrotności (`refl(x)`) poświadczającą `HottPath<T>(x, x)`
z modułu `core.math.hott`:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Dlaczego teoria kubiczna {#why-cubical}

Tradycyjna równość jest albo:
- **Zdaniowa**: `a == b` jest zdaniem; dowody żyją w osobnym
  uniwersum.
- **Definicyjna**: `a ≡ b`, jeśli redukują się do tej samej postaci
  normalnej; zbyt gruboziarnista.

**Równość ścieżkowa** jest lepsza: `HottPath<A>(a, b)` jest _ciągłą
ścieżką_ od `a` do `b` w typie `A`. Ścieżki składają się, odwracają i
transportują wartości — i mają charakter obliczeniowy, co oznacza, że
`transport refl x` rzeczywiście redukuje się do `x`.

## Typy ścieżek {#path-types}

Plik `core/math/hott.vr` w bibliotece standardowej deklaruje ten typ oraz
jego formy wprowadzenia i eliminacji. Są to kanoniczne sygnatury —
kompilator wiąże każde `@builtin_*` z podoperacją VBC `CubicalExtended`
poprzez gałęzie `@builtin_refl` / `@builtin_transport` / `@builtin_sym` /
`@builtin_trans` w `verum_vbc::codegen::expressions::try_compile_builtin`.

```verum
// Ścieżka w typie A od a do b. Koncepcyjnie funkcja z przedziału [0, 1]
// do A taka, że p(i0) = a oraz p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Zwrotność
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Odwrócenie (symetria)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Konkatenacja (przechodniość)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Deklaracja `@builtin_path` wiąże jeden typ nośnika i dwa końce. Oba typy
końców muszą rozwiązywać się do tego nośnika w module deklarującym.
Przezroczysty alias typu może nazywać ten nośnik.

Obie formy docierają do swoich gałęzi generowania kodu i emitują
odpowiednią podoperację `CubicalExtended`. Sprawdzacz typów akceptuje
przestrzeń nazw `builtin_`; obniżanie (lowering) musi zachować wybraną
operację.

## Przedział `I` {#the-interval-i}

`core.math.hott` dostarcza dwa domknięte końce `i0` oraz `i1`.
Odwrócenie je zamienia. Kres dolny (meet) wybiera niższy koniec, a kres
górny (join) wybiera wyższy koniec. Każda z tych operacji przyjmuje
współrzędne typu `I`.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` porównuje dwa końce i zwraca `Bool`.

## Transport {#transport}

Transport przenosi wartość wzdłuż ścieżki na poziomie typów:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Kluczowa własność: `transport(refl(A), x) ≡ x` redukuje się definicyjnie.
Transport wzdłuż ścieżki niebędącej `refl` wykonuje obliczenie
zakodowane w ścieżce — dla ścieżek uniwalencji jest to funkcja
równoważności.

## Wyższe typy indukcyjne {#higher-inductive-types}

HIT-y pozwalają na konstruktory ścieżek:

```verum
// Okrąg: jeden punkt i jedna nietrywialna pętla.
type Circle is
    | Base
    | Loop() = Base..Base;

// Przedział: dwa końce i jedna ścieżka między nimi.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Obcięcie zdaniowe: dowolne dwa elementy są ścieżkowo równe.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

Dopasowanie wzorca na HIT musi obsługiwać zarówno konstruktory wartości,
jak i ścieżek; kompilator sprawdza koherencję.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Obliczeniowa uniwalencja {#computational-univalence}

Aksjomat uniwalencji mówi: _równoważność typów implikuje równość typów_.
Normalizator kubiczny Verum implementuje to obliczeniowo. `ua` jest
zadeklarowane jako aksjomat Verum w `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Ponieważ `ua` jest zadeklarowane w `core/math/hott.vr` bez atrybutu
`@framework(...)`, nie jest ono zgłaszane przez
`verum audit --framework-axioms` (które wylicza deklaracje opatrzone
atrybutem `@framework`). Mając konkretną równoważność, transport wzdłuż
`ua(e)` redukuje się według reguł normalizatora kubicznego
(zaimplementowanych w `verum_smt/src/cubical_tactic.rs`):

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

Nazwane jądro implementuje zwykły `Transport` nad zwrotnością oraz
redukcję zwrotnego `PathOver` w
`crates/verum_kernel/src/support.rs::normalize_core`. Reguły te nie
ustanawiają pełnych zobowiązań włóknistości Kana.

Surowe nazwane `CoreTerm::HComp` i `CoreTerm::Glue` są odrzucane z błędem
`UnsupportedCubical`. Ich składnia jest zachowana na potrzeby diagnostyki,
ale ani typowanie, ani normalizacja nie interpretują nazw zmiennych jako
świadectwa ściany ani nie przypisują ogólnych reguł dowolnym termom
`CoreTerm::HComp` lub `CoreTerm::Glue`. Abstrakcyjny wyeksportowany
schemat reguły ani wpis w katalogu nie stanowią dowodu akceptacji przez
nazwane jądro.

Algebra ścian w `crates/verum_kernel/src/cofibration.rs` dostarcza
kanonicznych skończonych kresów górnych, kresów dolnych, implikacji
oraz ograniczeń końców. Jej niezmienne postaci normalne usuwają
sprzeczności, zduplikowane klauzule i klauzule pochłonięte. Parser
weryfikacji obniża wyrażenie do tej współdzielonej algebry dopiero po
sprawdzeniu wszystkich wymienionych wymiarów względem jawnego zakresu,
w tym wymiarów, których wystąpienia znikają podczas upraszczania.
Sprawdza to formułę ściany; nie rozstrzyga pozostałych zobowiązań termu
kubicznego. W szczególności `(i = 0) ∨ (i = 1)` nie jest całym
przedziałem.

`crates/verum_kernel/src/interval.rs` udostępnia osobną algebrę
przedziału De Morgana: końce, wymiary, kres dolny, kres górny,
inwolucję i podstawienie. Jej kanoniczne wyrażenia zachowują
`i ∧ ~i ≠ 0` oraz `i ∨ ~i ≠ 1`; traktowanie przedziałów jako wartości
boolowskich unieważniłoby rozumowanie kubiczne. Rzutowanie na końce
odwzorowuje wyrażenie przedziałowe we współdzieloną algebrę ścian.
`Context::extend_dimension` i `Context::check_interval` sprawdzają
osobną przestrzeń nazw wymiarów w `crates/verum_kernel/src/ctx.rs`.
`Context::assume_face` dodaje zakresowe założenia ścian; `entails_face`
sprawdza pokrycie, a `intervals_equal` sprawdza równość przedziałów
w ramach każdego członu dysjunkcji założenia. Wymiary wolne zachowują
swoją pełną strukturę De Morgana: zgodność na samych końcach jest
niewystarczająca. Błędy zakresu są odrzucane nawet przy założeniach
sprzecznych. Ogólne podstawienie przedziałowe na ścianach jest przemienne
z rzutowaniem na końce.

Niezależnie od surowego `CoreTerm::Glue`,
`crates/verum_kernel/src/total_glue.rs` dostarcza **wyprowadzone reguły
ścisłego Glue** nad ograniczonym fragmentem `Pi`/`Sigma`/`Path`
(co najwyżej 256 węzłów AST i głębokość zagnieżdżenia 16 na wejście,
pusty rejestr aksjomatów oraz zgodne domknięte poziomy uniwersów):

- **Ściana całkowita (`GlueIndex` / `TotalGlue`):**
  `GlueIndex::introduce` sprawdza ścisły izomorfizm (`f : T → A`,
  `g : A → T`, definicyjną sekcję, retrakcję i koherencję trójkątną) na
  wynikającej ścianie w niesprzecznym `Context`, zwracając sprawdzony
  świadek grafu `Sigma`, którego `TotalGlue::unglue` i
  `GlueIndex::unglue_function` odtwarzają się przez zwykłe sądy
  `Pi`/`Sigma`/`Path`. `GlueIndex::unglue_from_equivalence` waliduje
  każde pole wyspecjalizowanego `GlueEquivalence` (`forward`, `backward`,
  `fwd`, `bwd` oraz zagnieżdżony `proof` typu `GlueHalfAdjoint`) względem
  ścisłych ścieżek definicyjnych przed wyprowadzeniem `T → A`.
- **Skończone pokrycie częściowe (`GlueCover` / `PartialGlue`):**
  `GlueCover::introduce` sprawdza globalny nośnik i podstawę ze
  skończonym układem ścianek pokrywającym zakresową ścianę (co najwyżej
  8 klauzul łącznie i 16 literałów na klauzulę), weryfikuje dokładne
  pokrycie ścianek oraz zgodność par na przecięciach dotyczącą włókien,
  obu odwzorowań i punktów na każdym niepustym przecięciu ścianek,
  a także obsługuje globalne rzutowanie (`project`), ograniczenie do
  pojedynczej ścianki (`restrict`), reindeksację przedziałową
  (`reindex`), abstrakcję parametru (`unglue_function`) i konkretyzację
  termu (`instantiate`) z odtwarzalnymi ścieżkami `GlueAgreement`.

Wyrażenia przedziałowe nie są zwykłymi termami w uniwersum włóknistym.
Te wyprowadzone reguły ścisłego Glue obejmują jedynie ścisłe izomorfizmy
w ograniczonym fragmencie `Pi`/`Sigma`/`Path`; nie dostarczają ogólnych
wiązań ścieżek kubicznych, ogólnego składania Kana `HComp`, dowolnych
równoważności zależnych ani reguł typowania i redukcji dla surowego
`CoreTerm::Glue` czy wartości wykonawczych VBC.

Nazwany term `Transport(p, x)` wymaga `p : Path(Type(u), A, B)` oraz
`x : A`, i zwraca term typu `B`. Redukuje się do `x` tylko wtedy, gdy
`p` normalizuje się do `Refl(A)`. Ścieżki neutralne pozostają jawne.
Nazwy lokalne takie jak `i1`, `true` lub `1` nie niosą żadnego autorytetu
obliczeniowego. Zserializowany nazwany term używa znacznika `Transport`
z polami `path` i `value`; starsze ładunki `Transp` z argumentem
regularności są odrzucane.

Operacja ta nie implementuje uogólnionego kubicznego `transp`. Ta
operacja wymaga typowanego przedziału oraz sądu stałości na wskazanej
ścianie, zgodnie z opisem w [regułach transportu Cubical Agda](https://agda.readthedocs.io/en/latest/language/cubical.html#transport).
Nazwane jądro nie dostarcza tego sądu. Jego reguła zwrotności należy do
zwykłej eliminacji identyczności i nie wolno jej przedstawiać jako
równości definicyjnej Cubical Agda.

Dla `PathOver(M, p, x, y)` nazwane jądro wymaga świadectwa
`p : Path(B, a, b)`, rodziny `M : B → U` oraz końców `x : M(a)`
i `y : M(b)`. Adnotacja typu ścieżki nie może zastąpić świadectwa
ścieżki. `PathOver(M, Refl(a), x, y)` redukuje się do jednorodnej ścieżki
`Path(M(a), x, y)`. Zbiegające się końce skądinąd neutralnej pętli nie
uprawniają do tej redukcji. Jest to przypadek zwrotny ścieżek zależnych
opisany w [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf).
Eliminacja wyższych typów indukcyjnych pozostaje odrzucana do czasu
sprawdzenia jej świadectwa koherencji ścieżek; zobacz [bieżące ograniczenia](/pl/docs/architecture/verification-pipeline#current-limitations).

## Inwentarz Cubical Agda {#cubical-agda-inventory}

Wyeksportowany plik `verification/external/agda/KernelSoundness.agda`
opisuje składnię oraz wymienia nazwy obsługiwanych reguł i pominięcia.
Tryb kubiczny Agdy może sprawdzać te deklaracje. Artefakt nie zawiera
wyprowadzenia transportu, składania ani klejenia dla sprawdzacza Verum.
Natywny sprawdzacz odrzuca `HComp` i `Glue` tam, gdzie wymagane byłoby
świadectwo granicy. Odtwarzanie CLI uruchamia Lean, Coq oraz Isabelle.
[Weryfikacja przez zewnętrzne dowodziciele](/pl/docs/architecture/external-prover-verification)

Zastosowania:
- **Typy ilorazowe**: wyraź `Q = A / R` jako HIT, udowodnij własność
  uniwersalną, używaj jej obliczeniowo.
- **Kodowania efektów**: wolne monady i procedury obsługi jako
  równoważności między fragmentami programów.
- **Formalizacja matematyki**: grupy, pierścienie, kategorie, w których
  „równoważne” i „równe” nie powinny się rozchodzić.

## Wymazywanie dowodów {#proof-erasure}

Maszyneria kubiczna jest **wymazywana** podczas generowania kodu VBC
(`verum_compiler::phases::proof_erasure`). Ścieżki, transporty oraz
przypadki ścieżkowe HIT kompilują się do operacji identycznościowych /
przepuszczających. Twój kod działa z pełną prędkością; typy są narzędziem
czasu kompilacji.

## `Equiv<A, B>` {#equiv}

Równoważność to funkcja `A → B` sparowana z obustronną odwrotnością oraz
pełnym pakietem koherencji HoTT. Plik `core/math/hott.vr` w bibliotece
standardowej deklaruje ten typ jako:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

Rekord przechowuje cztery oddzielne czyste wartości funkcyjne. Wewnątrz
`core.math.hott` wyrażenie `(e.forward)(a)` aplikuje funkcję zapisaną
w `e.forward` do `a`. Moduł importujący nie może odczytać tych
prywatnych pól. Pole `proof` przenosi świadek quasi-odwrotności
`IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* Koherencja HoTT — dwa sposoby pokazania, że
                   f(g(f(a))) = f(a) są zgodne */
};
```

Konstrukcja wewnątrz `core.math.hott` dostarcza wszystkie cztery funkcje
oraz rekord dowodu. Typy pól pozwalają na dostarczenie tych czterech
funkcji niezależnie.

## Taktyki dla logiki kubicznej {#tactics-for-cubical}

Gramatyka udostępnia trzy taktyki specyficzne dla logiki kubicznej
w swojej produkcji `tactic_name`: `cubical`, `category_simp` oraz
`category_law`, a także weryfikator zstępowania `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` kieruje cel do normalizatora kubicznego
(`verum_smt::cubical_tactic`), który normalizuje równości `lhs == rhs`
nad `CubicalNorm` — obejmując redukcję ścieżek (osiem reguł powyżej)
oraz normalizację transportu wzdłuż `refl` / `ua(e)` / `sym(ua(e))`.
Ogólne sprawdzanie koherencji gałęzi przypadków ścieżkowych HIT oraz
redukcje `Glue` / `Unglue` nie są zaimplementowane w
`verum_smt::cubical_tactic` (ścisłe wyprowadzone reguły Glue rezydują
osobno w `verum_kernel::total_glue`).

Zobacz `verum_smt/src/cubical_tactic.rs`, aby poznać szczegóły trasowania.

## Ograniczenia {#limitations}

- **Rozstrzygalna równość** we fragmencie kubicznym nie jest uniwersalna;
  niektóre cele ścieżkowe wymagają termów dowodowych, a nie `by auto`.
- **Dopasowanie wzorca na HIT** wymaga dowodów koherencji dla gałęzi
  konstruktorów ścieżek — kompilator emituje je, gdy zobowiązanie ma
  charakter składniowy, w przeciwnym razie prosi użytkownika.
- **Wydajność**: redukcja kubiczna może być kosztowna w czasie kompilacji
  dla kodu intensywnie korzystającego z typów ilorazowych. Buforowanie
  łagodzi ten koszt.
- **Dostarczana powierzchnia biblioteki standardowej zgłasza `Unit`.**
  Powyższe deklaracje działają, gdy zapiszesz je samodzielnie — lokalne
  `type MyPath<A>(a, b) is @builtin_path;` z własnym konstruktorem
  `@builtin_refl` kompiluje się i uruchamia. Wywołanie tych
  ZARCHIWIZOWANYCH nie działa: `mount core.math.hott.{refl}; let x: Int
  = refl(7);` odpowiada `expected 'Int', found 'Unit'`, więc archiwum
  nie zachowało zadeklarowanego typu zwracanego funkcji `refl`. Wszystko
  inne na tej stronie — aksjomat, normalizator, podoperacje — jest obecne
  i sprawdzane.

## Kiedy stosować {#when-to-use}

- Formalizacja struktur algebraicznych (grup, monoidów, pierścieni).
- Typy ilorazowe, które muszą faktycznie się obliczać.
- Równoważności efektów / programów, których chcesz używać jako reguł
  przepisywania.
- Badania — zastosowania HoTT w Twojej dziedzinie.

Dla większości kodu w Verum — CRUD, protokołów, logiki systemowej —
typy uściślające i typy zależne są wystarczające. Fragment kubiczny jest
dostępny, gdy go potrzebujesz.

## Zobacz także {#see-also}

- **[Typy zależne](/pl/docs/language/dependent-types)** — Σ, Π, ścieżki
  na poziomie powierzchniowym; jak przeplatają się z resztą języka.
- **[Dowody](/pl/docs/verification/proofs)** — DSL taktyk oraz rola jądra
  w ponownym sprawdzaniu każdego kubicznego termu dowodowego.
- **[Aksjomaty ramowe](/pl/docs/verification/framework-axioms)** —
  postulowanie zewnętrznych wyników pokrewnych HoTT (∞-toposy Lurie HTT,
  koherencja Baeza–Dolana, superkohezja Schreibera DCCT), których
  mechanizacja wykracza poza zakres.
- **[Architektura → Integracja SMT](/pl/docs/architecture/smt-integration)**
  — trasowanie taktyk kubicznych.
- **[Architektura → Zaufane jądro](/pl/docs/architecture/trusted-kernel)**
  — obsługiwane reguły ścieżek i granice natywnej akceptacji dowodów.
