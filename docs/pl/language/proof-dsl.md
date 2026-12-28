---
sidebar_position: 27
title: "DSL dowodowy"
description: "Twierdzenia, lematy, taktyki i dowody rachunkowe w języku Verum."
locale: "pl"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/pl/docs/language/proof-dsl"
---

# DSL dowodowy {#the-proof-dsl}

DSL dowodowy w Verum to warstwa składniowa na poziomie języka przeznaczona do weryfikacji formalnej wykraczającej poza typy uściślające oraz klauzule `ensures`. Pozwala formułować i dowodzić twierdzenia bezpośrednio w kodzie źródłowym, pisać własne taktyki oraz wyodrębniać certyfikaty sprawdzalne maszynowo.

Niniejsza strona dokumentuje składnię i semantykę konstrukcji `theorem`, `lemma`, `axiom`, `corollary`, `tactic`, `calc` oraz dowodów strukturalnych (`have`/`show`). Katalog taktyk znajduje się w **[reference/tactics](/pl/docs/reference/tactics)**. Informacje o tym, jak silnik wybiera backend, opisano w **[verification/smt-routing](/pl/docs/verification/smt-routing)**.

:::caution{title="Ciało tactic jest parsowane, ale nie sprawdzane"}

Rozwiązywanie nazw i sprawdzanie typów nie wchodzą do wnętrza ciała `tactic`. Te same dwie linie są odrzucane wewnątrz `fn`, a akceptowane wewnątrz `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // zaakceptowano, rc=0
    let best: Int = "not an int";                 // zaakceptowano, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Wykrywane są wyłącznie błędy składniowe — parser wchodzi do wnętrza ciała. Dlatego czysty wynik `verum check` dla pliku zawierającego taktykę nic nie mówi o tym, do czego odwołuje się ciało taktyki ani czy zgadzają się jej typy. Ciała taktyk na tej stronie należy traktować jako ilustrację ich kształtu i nie oczekiwać pomocy kompilatora podczas pisania własnych.

:::

## Szybki start {#quick-start}

Sformułuj `theorem` oraz `lemma` rozstrzygane automatycznie przez `proof by auto`
wraz z uruchamialną funkcją `fn main()` sprawdzającą te tożsamości na
konkretnych liczbach całkowitych:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Pięć form deklaracji {#five-declaration-forms}

### `theorem` — forma kanoniczna {#theorem-the-canonical-form}

Twierdzenie to nazwana propozycja wraz z dowodem.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- Lista parametrów określa zmienne kwantyfikowane uniwersalnie.
- `requires` / `ensures` określają warunki wstępne i końcowe.
- Jeśli po jednej lub więcej klauzulach `ensures` następuje `: P`, dowód musi wykazać każdy warunek końcowy oraz `P` przy tych samych założeniach.
- Ciało `proof` stanowi term dowodowy — wyrażenie taktyki, jawny term lub blok strukturalny.

### `lemma` — wyniki pomocnicze {#lemma-auxiliary-results}

Składniowo identyczne z `theorem`; przeznaczone dla twierdzeń pomocniczych używanych wyłącznie wewnątrz innych dowodów. Lematy uczestniczą w przeszukiwaniu przez taktyki (`auto`, `blast`, `smt`), gdy ich nazwa znajduje się w zasięgu.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — nieudowodnione założenia {#axiom-unproven-assumptions}

Konstrukcja `axiom` formułuje propozycję bez dowodu. Kompilator ją akceptuje; strategia weryfikacji **certified** odmawia zakończenia na dowodzie, który przechodnio zależy od aksjomatów (dzięki czemu użycie aksjomatów jest jawne i podlega audytowi).

Ciało aksjomatu stanowi jego deklarowana propozycja — kwantyfikowana uniwersalnie po parametrach. Kanonicznym sposobem zapisu jest `ensures`:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  ORAZ  0 + a == a  ORAZ  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Semantyka:

| Obecne klauzule                 | Deklarowana propozycja                      |
|---------------------------------|---------------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                               |
| `requires R` + `ensures E`      | `R → E`                                     |
| `requires R₁, …, Rₖ` (starsze)  | `R₁ ∧ … ∧ Rₖ` (traktowane jako ensures)     |
| Żadna                           | `true`                                      |

Stosować oszczędnie — każdy aksjomat stanowi wyłom w modelu zaufania.

#### Aksjomaty na poziomie protokołu {#protocol-level-axioms}

Aksjomaty mogą znajdować się wewnątrz ciała protokołu. Stają się częścią **teorii** tego protokołu — każdy blok `implement` dla danego protokołu niesie ze sobą zobowiązanie dowodowe dla każdego aksjomatu, wymuszając modelowo-teoretyczną interpretację protokołu:

> Blok `implement P for T` **jest** modelem teorii `P` wtedy i tylko wtedy, gdy każdy aksjomat `P` zachodzi dla konkretnych operacji typu `T`.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Podczas weryfikacji każdy blok `implement P for T` konkretyzuje każdy aksjomat protokołu `P` względem konkretnych operacji typu `T` i sprawdza je w trybie zamkniętym na błąd (fail-closed):

- Jawne klauzule `proof <name> by <tactic>;` wewnątrz bloku `implement` muszą odpowiadać zadeklarowanemu aksjomatowi w `P` (nieznane nazwy są odrzucane) i zamykać każdy podcel bez niedozwolonego użycia `admit`/`sorry`.
- Aksjomaty protokołu bez jawnej klauzuli `proof` są rozstrzygane automatycznie przez backend weryfikacji (`auto`), obalając implementacje naruszające prawa przy użyciu kontrprzykładu zamiast milczącej akceptacji.

### `corollary` — wnioski {#corollary-consequences}

Konstrukcja `corollary` formułuje wniosek jako jawną propozycję lub warunek końcowy. Jej dowód wykorzystuje te same sprawdzane mechanizmy co twierdzenie lub lemat; sama nazwa nie wprowadza żadnych założeń ani zależności od innej deklaracji.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — własne strategie dowodzenia {#tactic-custom-proof-strategies}

Taktyka zdefiniowana przez użytkownika składa istniejące taktyki w nowe:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Nazwane taktyki mogą następnie pojawiać się w dowolnym miejscu po `by`:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Taktyki są **generyczne**, **typowane** i **strukturalne**. Pojedyncza deklaracja taktyki może:

- wprowadzać zmienne typowe — `tactic category_law<C>() { … }`, wywoływane jako `category_law<F.Source>()`;
- przyjmować typowane parametry z wartościami domyślnymi — `oracle(goal: Prop, confidence: Float = 0.9)`;
- używać wewnątrz ciała konstrukcji `let`, `match`, `if`/`else` oraz `fail` do kompozycji monadycznej i przeszukiwania dowodów sterowanego wzorcami.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle nie jest zarejestrowaną metafunkcją kompilatora"}

Każde `@name(...)` na pozycji wyrażenia jest sprawdzane względem jednego źródła
prawdy `verum_ast::meta_fn::REGISTRY` przed wnioskowaniem typów. Ponieważ
`@llm_oracle` nie jest ani zarejestrowaną metafunkcją kompilatora, ani
deklaracją `meta` w zasięgu, wywołanie jej w sprawdzanym kodzie jest wprost
odrzucane błędem

    error<E0410>: unknown meta-function `@llm_oracle`

zamiast otrzymania typu `Unit` czy obniżenia do `nil` (wywołania nierozwiniętej
lokalnej deklaracji `meta` są podobnie odrzucane z błędem `error<E0441>`).
Wewnątrz ciała `tactic` sprawdzanie typów nie wchodzi do wnętrza ciała (jak
wspomniano wyżej), więc obowiązuje tam jedynie ostrzeżenie parsera `E0410`.
W `core/math/tactics.vr` `tactic oracle` ma atrybut `@verify(formal)` (a nie
bramkę cechy `@cfg`) jako taktyka szablonowa. Powyższy blok należy traktować
jako zamierzony kształt taktyki wyroczni, a nie kod gotowy do uruchomienia.
:::

Pełną gramatykę, tabelę rodzajów parametrów oraz opis kombinatorów można znaleźć w **[reference/tactics — Taktyki definiowane przez użytkownika](/pl/docs/reference/tactics#user-defined-tactics)**.

## Trzy postaci ciała dowodu {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

Forma zwięzła. Wyrażenie taktyki może być pojedynczą taktyką, sekwencją (`t1; t2`) lub dowolnym kombinatorem.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Strukturalna metoda `proof by induction`, `proof by cases` lub `proof by contradiction` jest właścicielem dowodów swoich gałęzi. Umieszczanie kolejnych taktyk po takiej metodzie jest odrzucane: żadna końcowa taktyka nie może zostać porzucona. Materiał dowodowy dla gałęzi należy umieścić wewnątrz metody. Nazwane taktyki eliminacji bez bloku przypadków, takie jak `induction path; exact(base)`, pozostają zwykłymi sekwencjami taktyk; ich obsługa zależy od wybranego backendu dowodzenia.

Składnia dowodu jest sprawdzana bez odrzucania dostarczonego materiału dowodowego. Indukcja silna i dobrze ufundowana zachowują swoje odrębne tożsamości metod; indukcja dobrze ufundowana wymaga swojej relacji `ordered_by`. Starszy backend taktyk odmawia obu metod bez sprawdzonego eliminatora i dowodu dobrego ufundowania; nie podstawia w ich miejsce zwykłej indukcji. Nieznane nazwy metod są odrzucane. Odrzucane są również zagnieżdżone ciała metod lub termów użyte jako pojedyncze kroki dowodu strukturalnego, modyfikatory `using` oraz nieobsługiwane bloki konfiguracji taktyk. Dla nazwanych hipotez należy używać zwykłych typowanych parametrów twierdzenia, a konkluzję wniosku formułować jawnie; `verum_fast_parser` odrzuca starsze klauzule `given` i `from` (które pozostały jedynie w starszych produkcjach w `grammar/verum.ebnf`) i akceptuje `proof by cases on <expr> { case ... }`.

Adnotacje typów przy wiązaniach `let` w dowodach strukturalnych są zachowywane w drzewie składniowym. Zachowanie w drzewie jest odrębne od weryfikacji: starszy backend taktyk odmawia lokalnych definicji, ekstrakcji świadków egzystencjalnych oraz operacji wiązania wzorców, ponieważ nie sprawdza ich zasięgu, typowania ani określoności. Nie wolno mu zamieniać obliczonej wartości w założoną propozycję ani wprowadzać równania dla istniejącej nazwy wolnej. [Profile dowodów źródłowych](../tooling/proof-repl.md) określają formy wytwarzające sprawdzone certyfikaty.

### `proof = term` {#proof-term}

Term dowodowy — jawne wyrażenie typu odpowiadającego propozycji. Stosowany wtedy, gdy dysponujemy już konstruktywnym świadkiem.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Termy dowodowe współpracują z typami zależnymi — ciało jest zwykłym wyrażeniem na poziomie typów.

### Dowody strukturalne — `proof { ... }` {#structured-proofs-proof}

Czytelne dla człowieka dowody krok po kroku, które nadają nazwy faktom pośrednim.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` sprawdza propozycję pośrednią przed dodaniem jej do kontekstu. Pominięte uzasadnienie nie nadaje hipotezy indukcyjnej.
- `show prop by ...` sprawdza sformułowaną propozycję; otaczający dowód musi również zamknąć własną konkluzję.
- Sama taktyka bez nagłówka jest sprawdzana względem bieżącego aktywnego celu. Niepowodzenie jest błędem, nawet jeśli inna taktyka mogłaby udowodnić twierdzenie.
- `obtain` jest parsowane, jednak starszy backend odmawia jego obsługi, ponieważ wprowadzanie świadka w zasięgu nie jest sprawdzane.

### Pokrycie przypadków i zobowiązania indukcyjne {#case-coverage-and-induction-obligations}

Przypadki ze strażnikami najpierw dowodzą, że ich strażniki pokrywają pierwotny kontekst, a następnie sprawdzają pierwotną konkluzję pod każdym strażnikiem. Wzorce i strażniki `where` są łączone koniunkcją. Nakładające się strażniki są dozwolone; brak pełnego pokrycia — nie.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

W starszym backendzie taktyk indukcja po liczbach całkowitych generuje trzy zobowiązania: przypadek zerowy, krok następnika dla liczb nieujemnych oraz krok poprzednika dla liczb niedodatnich. Dla twierdzenia `H(n) → P(n)` hipotezą kroku jest `H(n) → P(n)`; warunek wstępny jest sprawdzany dla rzeczywistego celu kroku. Obejmuje to całą dziedzinę liczb całkowitych w sensie matematycznym, w tym wartości ujemne. Nie ustanawia to równoważności ze stałoszerokościową arytmetyką maszynową.

Wygenerowane zobowiązania indukcyjne akceptują gałęzie z symbolem wieloznacznym (`_`) w kolejności zapisu. Nazwane wzorce konstruktorów wymagają sprawdzonej korespondencji typów i są przez ten backend odrzucane. Pełny przykład znajduje się w [dokumentacji taktyk](/pl/docs/reference/tactics#induction-target). Starszy backend raportuje rozstrzygnięcie przez taktykę/SMT, a nie odtworzony certyfikat natywnego jądra dowodzenia. Profile dowodów źródłowych zachowują swoje odrębne obsługiwane fragmenty i niezależne wymagania dotyczące odtwarzania dowodów.

## Dowody rachunkowe — `calc` {#calculational-proofs-calc}

Łańcuch relacji, z których każda jest uzasadniona — przydatny przy przekształceniach algebraicznych:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

Relacją może być dowolny z operatorów `==`, `!=`, `<`, `<=`, `>`, `>=`. Uzasadnienie każdego kroku przekazywane jest do wskazanej taktyki lub lematu.

## Kombinatory taktyk {#tactic-combinators}

Gramatyka taktyk obsługuje pięć kombinatorów pozwalających budować większe strategie:

| Kombinator                           | Znaczenie                                                         |
|--------------------------------------|-------------------------------------------------------------------|
| `t1 ; t2`                            | Zastosuj `t1`, a następnie `t2` dla pozostałych celów.            |
| `try { t } else { t2 }`              | Uruchom `t`; w razie niepowodzenia użyj awaryjnie `t2`.          |
| `try { t }`                          | Uruchom `t`; w razie niepowodzenia nie rób nic.                   |
| `repeat { t }`                       | Stosuj `t` aż do niepowodzenia lub `repeat(n) { t }` z limitem.   |
| `first { t1 ; t2 ; t3 }`             | Zastosuj pierwszą z taktyk `t*`, która zakończy się sukcesem.     |
| `all_goals { t }`                    | Zastosuj `t` do każdego otwartego celu.                          |
| `focus(i) { t }`                     | Zastosuj `t` wyłącznie do *i*-tego otwartego celu.                  |

Przykład:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Katalog wbudowanych taktyk {#built-in-tactic-catalogue}

Zwięzłe podsumowanie — sygnatury i kontrprzykłady znajdują się w [reference/tactics](/pl/docs/reference/tactics).

| Grupa          | Taktyki                                                                 |
|----------------|-------------------------------------------------------------------------|
| Trywialne      | `trivial`, `assumption`, `contradiction`                                |
| Wprowadzające  | `intro`, `intros`, `exact`, `apply`                                     |
| Upraszczające  | `simp`, `unfold`, `rewrite`                                             |
| Arytmetyczne   | `omega` (Presburgera), `ring` (pierścienie przemienne), `field`         |
| Strukturalne   | `induction`, `cases`, `blast`                                           |
| Automatyzacja  | `auto`, `smt`                                                           |
| Kubiczne       | `cubical`                                                               |
| Kategoryjne    | `category_simp`, `category_law`, `descent_check`                        |

Taktyka `auto` jest podstawowym narzędziem roboczym — łączy `simp`, `assumption` oraz ograniczone przeszukiwanie hipotez i lematów w zasięgu.

Taktyka `smt` przekazuje zadanie do silnika SMT z użyciem backendu, który wygra w **routerze możliwości** (capability router) — zobacz [verification/smt-routing](/pl/docs/verification/smt-routing).

## Interakcja z `@verify` {#interaction-with-verify}

Funkcja z adnotacją `@verify(formal)` i klauzulą `ensures` jest równoważna wygenerowaniu anonimowego twierdzenia na granicy tej funkcji:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

jest dla weryfikatora tym samym, co:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

Gdy `@verify(formal)` zakończy się niepowodzeniem, można przejść do jawnej formy `theorem`, napisać dowód strukturalny i zdiagnozować, dlaczego `auto` nie zamknęło celu.

### Umiejscowienie `@verify` przy twierdzeniach {#verify-placement-on-theorems}

Oprócz umiejscowienia jako atrybut deklaracji przed `theorem`, atrybut może również znajdować się **między listą parametrów a klauzulami kontraktu** — z takiego zapisu korzysta biblioteka standardowa HoTT / ∞-toposów:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Ten przykład pochodzi z wnętrza modułu splotu Daya (Day convolution). Jego kontrakt sprawdza, że zamiana presnopów (presheaves) zachowuje przechowywany uchwyt kategorii bazowej.

Parser dołącza atrybuty `@attr(args)` umieszczone w środku deklaracji do listy atrybutów deklaracji wraz z atrybutami poprzedzającymi, więc akceptacja weryfikacji honoruje żądany tryb identycznie w obu położeniach (`formal | certified | runtime`).

## Kwantyfikatory {#quantifiers}

Wyrażenia z kwantyfikatorami mogą pojawiać się wszędzie tam, gdzie oczekiwane jest wyrażenie — w specyfikacjach, uściśleniach i argumentach taktyk.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Są to stwierdzenia rozstrzygane przez solver. Przesłanka egzystencjalna dostarcza wyłącznie swoich zadeklarowanych ograniczeń: istnienie nieujemnego świadka nie implikuje istnienia świadka poniżej dowolnego górnego ograniczenia. Typowane lub obwarowane strażnikami kwantyfikatory nie mogą też zostać wymazane, gdy backend konkretyzuje lemat.

Pełną gramatykę opisano w rozdziale [Kwantyfikatory](/pl/docs/language/quantifiers).

## Granice zaufania i certyfikaty {#trust-boundaries-and-certificates}

Adnotacja weryfikacyjna żąda określonego trybu; nie jest dowodem na to, że dowód został sprawdzony. Rozstrzyganie przez solver, natywne sprawdzanie dowodów, tłumaczenie na języki zewnętrzne oraz zgodność z kodem wykonywalnym mają różne granice zaufania.

[Natywne profile źródłowe](/pl/docs/tooling/native-proof-replay) sprawdzają obsługiwane osądy źródłowe przy użyciu obu algorytmów natywnego mechanizmu sprawdzającego. Profil logiczny zachowuje typy zależne i dowody identyczności; profil funkcji skończonych łączy obsługiwane ciała funkcji, wywołania pomocnicze i kontrakty. Każdy profil ma jawne limity dopuszczalności. Nieobsługiwana składnia oraz wyczerpane zasoby nie liczą się jako udowodnione stwierdzenia. Niezależne odtwarzanie w Lean zapewnia osobne sprawdzenie obsługiwanych certyfikatów, a nie dowód poprawności całego kompilatora Rust.

Eksporter projektu odrzuca zewnętrzne cele dowodowe, ponieważ nie zachowuje kompletnych typowanych stwierdzeń źródłowych. Nie istnieje obsługiwany skrót certyfikacji `verum check --export-proofs`. Zachowane komponenty renderujące zachowują obsługiwane jawne argumenty i odrzucają ciała dowodów, których propozycji, wiązań lub konkretyzacji generycznych nie potrafią przetłumaczyć. Rozwiązanie zastępcze ani niedokończony szkielet nie stanowi certyfikatu. Znaczenie artefaktów oraz warunki wymagane dla zewnętrznych celów dowodowych opisano w [Eksporcie dowodów](/pl/docs/verification/proof-export).

## Zobacz też {#see-also}

- **[reference/tactics](/pl/docs/reference/tactics)** — katalog taktyk.
- **[verification/gradual-verification](/pl/docs/verification/gradual-verification)** — pełna drabina weryfikacji.
- **[verification/smt-routing](/pl/docs/verification/smt-routing)** — sposób wyboru adapterów solvera.
- **[verification/proofs](/pl/docs/verification/proofs)** — samouczek z przykładami.
- **[verification/cubical-hott](/pl/docs/verification/cubical-hott)** — taktyki kubiczne i typy ścieżek.
- **[language/quantifiers](/pl/docs/language/quantifiers)** — `forall`, `exists`.