---
sidebar_position: 10
title: "Katalog taktyk"
description: "Wszystkie wbudowane taktyki — sygnatury, semantyka oraz kiedy sięgać po którą z nich."
locale: "pl"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/pl/docs/reference/tactics"
---

# Katalog taktyk {#tactic-catalogue}

Taktyki to czasowniki DSL dowodzenia w języku Verum. Taktyka przekształca stan
dowodu — zero lub więcej otwartych celów, każdy z kontekstem hipotez — w nowy
stan dowodu. Konstrukcja `proof by T` kończy się sukcesem, gdy `T` sprowadzi
stan dowodu do zera celów.

Ta strona jest dokumentacją referencyjną każdej **wbudowanej** taktyki.
Składnię DSL opisuje strona [DSL dowodzenia](/pl/docs/language/proof-dsl).

Gramatyka:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Szybki start {#quick-start}

Zamykaj tożsamości arytmetyczne automatycznie za pomocą `proof by auto`
wewnątrz deklaracji `theorem` obok uruchamialnej funkcji `fn main()`:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Taktyki trywialne {#trivial-tactics}

### `trivial` {#trivial}

Rozwiązuje cele prawdziwe definicyjnie: `true`, `0 <= 0`,
`forall x: Unit. x == ()` oraz proste równości zwrotne.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Zamyka cel, jeśli jest on **dokładnie** jedną z bieżących hipotez.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Zamyka dowolny cel, jeśli hipotezy zawierają logiczną sprzeczność
(np. `h: False`, albo `a > b` razem z `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Taktyki wprowadzania {#introduction-tactics}

### `intro` {#intro}

Wprowadza z celu jedną zmienną lub hipotezę:

- `forall x: T. P(x)` → `P(x)` z `x: T` w kontekście.
- `P -> Q` → celem staje się `Q` z `h: P` w kontekście.

```text
// Cel: forall n: Int. n == n
proof {
    intro n;
    // Teraz: n: Int, cel: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Powtarza `intro`, dopóki cel nie przestanie być kwantyfikatorem `forall` ani
implikacją. Częsty ruch otwierający.

### `exact(term)` {#exact-term}

Dostarcza dokładny term dowodowy — używane, gdy wywołujący ma już świadka.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Stosuje lemat lub hipotezę. Dopasowuje cel do konkluzji lematu; pozostałe
przesłanki stają się nowymi podcelami. Backend taktyk podstawia te same
wyinferowane argumenty do konkluzji oraz do każdej przesłanki. Wnioskować można
wyłącznie zadeklarowane parametry lematu; nazwy funkcji i predykatów pozostają
stałe. Jawne argumenty zachowują swoją strukturę wyrażeniową i muszą odpowiadać
zadeklarowanej arności. Nie można zastępować ich innymi wyinferowanymi
wartościami, aby dopasować cel. Kwantyfikatory egzystencjalne nie są
uniwersalnie instancjonowanymi parametrami lematu.

```text
// Cel: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Taktyki upraszczania {#simplification-tactics}

### `simp` {#simp}

Upraszczacz oparty na przepisywaniu. Stosuje wbudowany zestaw lematów
upraszczających oraz równości będące w zasięgu aż do osiągnięcia punktu stałego.

```text
proof by simp
```

`simp` jest pierwszą taktyką, po którą warto sięgnąć w przypadku tożsamości
algebraicznych, trywialnych kontenerów i lematów biblioteki standardowej.

Verum nie posiada składni wywołań z argumentami nazwanymi; aby przekazać do
upraszczania dodatkowe lematy, użyj `simp_with([lemma1, lemma2])`. Backend
taktyk odrzuca `simp at hypothesis`, dopóki nie potrafi sprawdzić
przekształcenia tej konkretnej hipotezy; nie zastępuje żądanej operacji
rozwijaniem definicji ani upraszczaniem celu.

### `unfold(name)` {#unfold-name}

Rozwija definicję o jeden krok. Przydatne, gdy `simp` odmawia z powodu
nieprzezroczystości definicji:

```text
proof {
    unfold is_sorted;          // rozwiń predykat
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Przepisuje cel od strony lewej do prawej przy użyciu podanej równości
(`rewrite` lub jego krótki alias `rw`). Aby przepisać od strony prawej do lewej
(w kierunku odwrotnym), umieść `<` przed termem równości (`rewrite < eq`).
Opcjonalna klauzula `at hyp` wskazuje hipotezę tam, gdzie jest to obsługiwane
przez backend dowodowy:

```text
proof {
    rewrite add_comm(a, b);    // zastępuje `a + b` przez `b + a`
    rewrite < add_zero(a);     // kierunek odwrotny
    simp
}
```

## Taktyki arytmetyczne {#arithmetic-tactics}

### `omega` {#omega}

Procedura decyzyjna dla **arytmetyki Presburgera** — liniowej arytmetyki
całkowitoliczbowej z operacjami +, −, mnożeniem przez stałą, <, ≤, =, ≠ oraz
kwantyfikatorami.

Rozwiązuje:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**Nie** rozwiązuje celów nieliniowych (`a * b == b * a` może się nie powieść,
`a * a >= 0` zawodzi). W takich przypadkach użyj `ring`.

### `ring` {#ring}

Rozstrzyga równości w pierścieniach przemiennych — tożsamości wielomianowe w
`Int`, `Float`, `Rational` oraz pierścieniach zdefiniowanych przez użytkownika.

```verum
proof by ring          // dla (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Podobnie jak `ring`, ale nad ciałami — dopuszcza dzielenie przez wartości
niezerowe. Wymaga hipotez potwierdzających, że mianowniki są niezerowe.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Taktyki strukturalne {#structural-tactics}

### `induction(target)` {#induction-target}

Starszy backend taktyk obsługuje indukcję po liczbach całkowitych ze znakiem.
Tworzy zobowiązania w zerze, w `k + 1` dla nieujemnego `k` oraz w `k - 1` dla
niedodatniego `k`. Warunki wstępne twierdzenia są podstawiane w każdym celu;
nie są one gwarantowane dla niepowiązanego poprzednika.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Każde wygenerowane zobowiązanie wymaga gałęzi. Zapisane dowody gałęzi są
sprawdzane niezależnie od tego, czy pierwotny cel jest rozstrzygalny
automatycznie. Instrukcja `have` musi zostać udowodniona z faktycznie
wygenerowanego kontekstu; nie może wymyślić hipotezy indukcyjnej. Nazwane
wzorce konstruktorów, ogólna indukcja strukturalna, indukcja silna oraz indukcja
dobrze ufundowana wymagają sprawdzonych typowanych eliminatorów, których ten
backend jeszcze nie dostarcza, i są jawnie odrzucane.

### `cases(target)` {#cases-target}

Nazwana taktyka może rozbić parametr logiczny lub hipotezę dysjunktywną.
Przypadki strukturalne używają wzorców literalnych bez wiązań lub jawnych
predykatów. Muszą one udowodnić pokrycie strażników i wykazać pierwotną
konkluzję w każdej gałęzi. Wzorce z wiązaniami i konstruktorami wymagają
osobnych typowanych dowodów odpowiedniości.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Ciężkie przeszukiwanie strukturalne — próbuje `intro`, `cases`, `simp`,
`assumption` oraz ograniczonego zbioru aplikacji lematów. Najlepsze, gdy
`auto` jest zbyt słabe, ale cel wciąż ma charakter rachunku zdań lub prostej
kwantyfikacji.

## Automatyzacja {#automation}

### `auto` {#auto}

Koń roboczy systemu dowodzenia. Łączy `intros`, `simp`, `assumption`, `omega`
oraz ograniczone przeszukiwanie lematów będących w zasięgu. Jest to taktyka
domyślna, gdy funkcja oznaczona `@verify(formal)` nie wskazuje żadnej taktyki.

`auto` nie przyjmuje **żadnych parametrów** — `tactic auto() { auto }`. Nie ma
możliwości przekazania ustawień `depth`, `lemmas` ani `timeout`, a w języku w
ogóle nie istnieje forma wywołania z argumentami nazwanymi: `arg_list` w
`grammar/verum.ebnf` jest listą wyrażeń, więc `auto(depth = 8)` parsuje
`depth = 8` jako przypisanie i kończy się błędem `unbound variable: depth`.

Sposobem biblioteki na różnicowanie działania taktyki jest **osobna taktyka**,
a nie worek opcji — `simp()` obok `simp_with(lemmas)`, `intro()` obok
`intro_as(name)`, `destruct(var)` obok `destruct_as(...)`. Aby włączyć do
przeszukiwania dodatkowe lematy, wymień je po nazwie:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Przekazuje cel do warstwy SMT — pojedynczego adaptera albo portfela,
wybranego przez router. Zobacz
[verification/smt-routing](/pl/docs/verification/smt-routing).

```text
proof by smt
```

Taktyka `smt` również nie przyjmuje parametrów — `tactic smt() { smt }`.
Backend, logika i limit czasu są decyzją routera, a nie argumentem wywołania;
zobacz [verification/smt-routing](/pl/docs/verification/smt-routing), aby
poznać czynniki sterujące wyborem.

## Kubiczna teoria typów {#cubical-type-theory}

### `cubical` {#cubical}

Rozwiązuje równości za pomocą wnioskowania kubicznego: `transport`, `hcomp`
oraz praw koherencji w kubicznej teorii typów. Wymagana w dowodach
obejmujących ścieżki `HottPath<T>(a, b)`.

Zobacz [verification/cubical-hott](/pl/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Teoria kategorii {#category-theory}

### `category_simp` {#categorysimp}

Upraszcza diagramy przemienne i tożsamości kategoryjne. Zna prawa
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, prawa funktorów, prawa monad oraz
prawa sprzężeń.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Zadeklarowana w `core.math.tactics` jako `tactic category_law<C: Category>()`
(bez parametru wartości). Rozsyła automatycznie na podstawie celu kategoryjnego —
stosując prawa identyczności, łączności oraz prawa funktorów/monad bez
przyjmowania argumentu nazwy prawa.

### `descent_check` {#descentcheck}

Weryfikuje, że konstrukcja nad kategorią pokryć jest koherentna — stosowane
w kontekstach weryfikacji z zakresu teorii snopów i teorii schematów.

## Kombinatory {#combinators}

### `;`  (sekwencjonowanie) {#sequencing}

Uruchamia taktyki po kolei. Typowy idiom:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Jeśli `t` zawiedzie (pozostawi cele bez zmian lub zgłosi błąd), uruchamia
zamiast niego `t2`.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Skrót dla `try { t } else { trivial }` — nigdy nie zawodzi, nawet jeśli `t`
nic nie zrobiło.

### `repeat { t }` oraz `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` stosuje `t`, dopóki przestanie robić postępy
(`TacticExpr::Repeat(Heap<TacticExpr>)`). Ograniczona forma `repeat(n) { t }`
jest zarezerwowana w `grammar/verum.ebnf` i nie jest jeszcze akceptowana przez
`verum_fast_parser` ani ewaluator taktyk.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Próbuje każdej taktyki `t_i` po kolei; pierwsza, która się powiedzie, wygrywa.
Jeśli wszystkie zawiodą, `first` zawodzi.

```text
proof by first {
    omega ;         // tanie, często działa
    ring ;
    smt             // ciężka ostateczność
}
```

### `all_goals { t }` {#allgoals-t}

Stosuje `t` do każdego podcelu wygenerowanego przez poprzedzającą taktykę:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

Zaimplementowana forma bezindeksowa stosuje `t` do aktywnego celu. Indeksowany
wybór na jawnym stosie celów nie jest obsługiwany przez tę powierzchnię taktyk;
nie polegaj na `focus(i)` do wyboru gałęzi. Gdy gałęzie wymagają różnych
dowodów, użyj jawnych sprawdzonych ciał przypadków.

## Taktyki definiowane przez użytkownika {#user-defined-tactics}

:::caution{title="Ciało tactic jest parsowane, ale nie sprawdzane"}

Rozwiązywanie nazw i sprawdzanie typów nie wchodzą do ciała `tactic`. Te same
dwa wiersze są odrzucane wewnątrz `fn` i akceptowane wewnątrz `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // zaakceptowane, rc=0
    let best: Int = "not an int";                 // zaakceptowane, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Wychwytywane są jedynie błędy składniowe — parser wchodzi do ciała. Zatem
czysty wynik `verum check` dla pliku zawierającego taktykę nic nie mówi o tym,
do czego odwołuje się jej ciało ani czy jej typy są spójne. Traktuj ciała na
tej stronie jako ilustracje struktury i nie oczekuj pomocy kompilatora
podczas pisania własnych taktyk.

:::

`tactic name<generics>(params) { body }` deklaruje taktykę składającą wbudowane
oraz zdefiniowane przez użytkownika taktyki. Taktyki są polimorficzne,
typowane i strukturalne — mogą przyjmować parametry typowane z wartościami
domyślnymi, otwarte zmienne typowe oraz budować wyszukiwanie dowodu za pomocą
`let`, `match`, `if` i `fail` oprócz zwykłych kombinatorów.

### Forma minimalna {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Taktyki generyczne {#generic-tactics}

Taktyki można parametryzować typami — co jest kluczowe, aby napisać je raz i
stosować w każdym modelu danej teorii:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Argumenty typowe przekazuje się w nawiasach ostrych w miejscach wywołania:
`category_law<C>()`, `functor_law<F.Source>()`.

### Parametry typowane {#typed-parameters}

Parametry akceptują zarówno klasyczne formy *rodzajów* (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`), jak i dowolny typ konkretny. Opcjonalną
wartość domyślną podaje się przez `= expr`:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle nie jest zarejestrowaną funkcją meta"}

`@llm_oracle` nie jest zarejestrowane w `verum_ast::meta_fn::REGISTRY`.
W zwykłej pozycji wyrażenia wywołanie nieznanego `@name(...)` jest odrzucane
błędem `error<E0410>: unknown meta-function`. Wewnątrz ciała `tactic`
(takiego jak `core/math/tactics.vr`, które używa `TacticProp`) ciało jest
parsowane bez sprawdzania typów. Traktuj powyższy blok jako zamierzony kształt
taktyki wyroczni; poniższa tabela rodzajów parametrów pozostaje bez zmian.
:::

| Rodzaj parametru | Znaczenie                                                               |
|------------------|-------------------------------------------------------------------------|
| `Expr`           | Dowolne wyrażenie — wiązane bezpośrednio, podstawiane do ciała          |
| `Type`           | Wyrażenie typowe                                                        |
| `Tactic`         | Taktyka wyższego rzędu (taktyka przyjmująca taktyki)                    |
| `Hypothesis`     | Prosty identyfikator wskazujący na hipotezę w zasięgu                   |
| `Int`            | Literał całkowitoliczbowy                                               |
| `Prop`           | Zdanie logiczne pierwszej klasy                                         |
| *dowolny typ*    | Dowolny parametr typowany — `Float`, `List<T>`, `Maybe<U>`, …           |

### Strukturalne ciała taktyk {#structured-tactic-bodies}

Ciała taktyk to nie tylko sekwencje kombinatorów — mogą przekazywać stan
lokalny oraz rozgałęziać się na podstawie wartości:

- `let name: T = expr;` — wiązanie lokalne, analogiczne do monadycznego
  `let x ← …` w Leanie. Związana wartość jest dostępna w dalszej części
  sekwencji taktyki.
- `match scrutinee { P => tactic, … }` — rozgałęzianie sterowane wzorcem;
  każde ramię jest pełnym wyrażeniem taktyki.
- `if cond { t1 } else { t2 }` — warunkowe wykonanie taktyki.
- `fail("reason")` — przerywa tę gałąź dowodu z komunikatem diagnostycznym;
  przekazuje sterowanie do otaczających kombinatorów `try`/`first` w celu
  odzyskania sterowania.

### Gramatyka {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Ściągawka: po którą taktykę sięgnąć {#cheat-sheet-when-to-reach-for-which}

| Rodzaj celu                                 | Spróbuj najpierw | Rozwiązanie zapasowe                 |
|---------------------------------------------|------------------|--------------------------------------|
| Trywialna równość                           | `trivial`        | —                                    |
| `H ⊢ H`                                     | `assumption`     | —                                    |
| Liniowa arytmetyka całkowitoliczbowa        | `omega`          | `smt`                                |
| Tożsamość wielomianowa                      | `ring`           | `field`, `smt`                       |
| Indukcja po liczbach całkowitych ze znakiem | `induction`      | `auto` na każdym wygenerowanym zobowiązaniu |
| Jednorazowe rozbicie na przypadki           | `cases`          | `blast`                              |
| Przepisanie przez znany lemat               | `rewrite`       | `simp_with([...])`                   |
| Rozwinięcie nazwanej definicji              | `unfold`        | `simp`                               |
| Nieznany — ogólna teoria SMT                | `smt`           | `auto`                               |
| Ścieżka kubiczna / HoTT                     | `cubical`        | —                                    |
| Prawo kategorii / funktora / monady         | `category_simp`  | `category_law`                       |
| „Mam świadka”                               | `exact`          | `apply`                              |
| „Wyeliminuj kwantyfikatory ogólne i implikacje” | `intros`     | `auto`                               |
| Nie wiadomo — niech silnik sam spróbuje     | `auto`           | `smt`, `blast`                       |

## Zobacz także {#see-also}

- **[DSL dowodzenia](/pl/docs/language/proof-dsl)** — deklaracje
  `theorem`/`lemma`/`axiom`, `calc`, dowody strukturalne.
- **[verification/smt-routing](/pl/docs/verification/smt-routing)** — jak
  `smt` wybiera między pojedynczym adapterem a portfelem.
- **[verification/cubical-hott](/pl/docs/verification/cubical-hott)** —
  szczegółowy opis taktyki `cubical`.
- **[cookbook/calc-proofs](/pl/docs/cookbook/calc-proofs)** — przykłady
  łańcuchów `calc`.
