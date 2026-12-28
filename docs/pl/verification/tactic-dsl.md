---
sidebar_position: 6
title: "DSL taktyk"
description: "Dokumentacja Verum: DSL taktyk."
locale: "pl"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/pl/docs/verification/tactic-dsl"
---

# DSL taktyk {#tactic-dsl}

> Taktyka to ustrukturyzowana strategia dowodowa, która przekształca lub
> zamyka cel dowodowy. DSL taktyk w Verum jest wbudowany bezpośrednio w
> gramatykę za pomocą słowa kluczowego `tactic`, komponuje się poprzez
> algebraiczną warstwę kombinatorów i dostarcza bibliotekę standardową
> 56 taktyk w ośmiu modułach tematycznych w `core.proof.tactics`.

Wbudowane taktyki opisane w rozdziale [Dowody](./proofs.md) stanowią
prymitywy tego DSL; biblioteki użytkowników i biblioteka standardowa
budują strategie wyższego poziomu na dokładnie tej samej powierzchni.
Ta strona opisuje własne deklaracje `tactic`, typy stanu dowodu, algebrę
kombinatorów, prymitywy metaprogramowania oraz układ biblioteki
standardowej.

:::note{title="Formy powierzchniowe i granica zaufania"}
Własne taktyki deklaruje się słowem kluczowym `tactic` (`tactic
name(...) { ... }`), a nie atrybutami. Wszystkie taktyki — wbudowane, z
biblioteki standardowej oraz pisane przez użytkowników — znajdują się
poza zaufaną bazą obliczeniową Verum: każdy term dowodowy skonstruowany
przez taktykę jest ponownie sprawdzany przez `verum_kernel`, a taktyki
wspierane przez SMT podlegają granicy zaufania solvera (`replay_smt_cert`
zwraca `Err(KernelError.UnsupportedSmtCertificate)` zamiast dopuszczać
nieprzejrzyste ślady solvera jako wyprowadzenia jądra).
:::

---

## Szybki start — własne taktyki i zweryfikowane twierdzenia {#quick-start}

Deklaruj wielokrotnego użytku kombinatory taktyk za pomocą słowa kluczowego `tactic` obok
twierdzeń `@verify(formal)` rozstrzyganych przez wbudowane taktyki (`auto`,
`omega`, `cases`, `refl`, `apply`):

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Uruchom `verum verify`, aby sprawdzić typy deklaracji taktyki oraz rozstrzygnąć
twierdzenie przez solver i jądro dowodowe:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Obecna granica rozwijania taktyk"}
Deklaracje własnych `tactic` parsują się, przechodzą kontrolę typów i kompilują przez
`compile_tactic` / `tactic_laws::normalize()`. Bezpośrednie przekazywanie do przeszukiwania
dowodu własnych nazwanych taktyk z `proof by custom_tactic()` jest wciąż
podłączane do `verum verify`; używaj wbudowanych taktyk (`auto`, `omega`,
`cases`, `refl`, `apply`), aby już dziś rozstrzygać zobowiązania od końca do końca.
:::

---

### Uruchamialny przykład taktyki {#runnable-tactic-example}

Uruchom samodzielny plik, którego twierdzenie zamyka wbudowana taktyka `auto` wraz z wykonywalną funkcją `main`:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. Model wykonania {#1-the-execution-model}

Taktyka wykonuje się w fazie przeszukiwania dowodu polecenia `verum
verify`, po tym jak kontroler typów opracuje treść twierdzenia, a przed
walidacją termu dowodowego.

```mermaid
flowchart LR
    A["Treść twierdzenia<br/>opracowane AST"] --> B["Parser taktyk<br/>TacticExpr"]
    B --> C["compile_tactic +<br/>tactic_laws::normalize"]
    C --> D["Wykonawca<br/>TacticCombinator"]
    D -->|podcele| D
    D -->|term dowodowy| E["Walidacja przez jądro"]
    E --> F["Twierdzenie sprawdzone"]
```

Powierzchniowe wyrażenia taktyk (`tactic_expr` w `grammar/verum.ebnf`)
parsują się do `verum_ast::decl::TacticExpr` (odrębnego od wewnętrznej
reprezentacji `verum_smt::user_tactic::TacticExpr`), kompilują do drzew
`TacticCombinator` za pomocą `compile_tactic` i normalizują przez
`verum_smt::tactic_laws::normalize()` przed wykonaniem.

Na poziomie biblioteki standardowej Verum (`core.math.tactics`) wykonanie
taktyk modelują typy `ProofState` i `TacticResult`:

| Wariant | Semantyka |
|---|---|
| `TacticResult.Success { remaining_goals }` | Taktyka zakończyła się powodzeniem; pusta lista `remaining_goals` zamyka dowód, natomiast niepuste wpisy reprezentują otwarte podcele. |
| `TacticResult.Failure { reason }` | Taktyka nie zdołała zamknąć ani posunąć celu naprzód; `reason` przenosi tekst diagnostyczny. |

---

## 2. Pisanie taktyki {#2-writing-a-tactic}

### 2.1 Gramatyka deklaracji {#2-1-declaration-grammar}

Własne taktyki deklaruje się za pomocą słowa kluczowego `tactic`
(`tactic_decl` w `grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // wiązania let, if/else, match, fail(...) oraz wyrażenia taktyk
}
```

Parametry przyjmują zarówno rodzaje DSL taktyk (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`), jak i dowolne konkretne typy Verum (takie
jak `Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`), z opcjonalnymi
wartościami domyślnymi.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Sparametryzowane taktyki polimorficzne mogą nakładać ograniczenia na
parametry typowe i komponować inne nazwane taktyki:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Wewnątrz bloku dowodu twierdzenia własne taktyki wywołuje się po nazwie
(z opcjonalnymi argumentami typowymi i nawiasami):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Stan dowodu i typy celów (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

Biblioteka standardowa udostępnia model danych stanu dowodu w
`core/math/tactics.vr`:

```verum
// Source: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Funkcje pomocnicze w `core.math.tactics` operują bezpośrednio na
`ProofState`:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — buduje
  początkowy stan dowodu ze zdań najwyższego poziomu.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — stosuje funkcję taktyki przekształcającą stan.
- `all_solved(state: ProofState) -> Bool` — zwraca `true`, gdy
  `state.goals` jest puste.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — dopisuje na początku lokalną hipotezę do wybranego celu.
- `close_goal(state: ProofState) -> ProofState` — odrzuca wybrany cel po
  jego rozliczeniu.

### 2.3 Przepływ sterowania wewnątrz bloków taktyk {#2-3-control-flow-inside-tactic-blocks}

Ciała bloków taktyk (`tactic_stmt` w `grammar/verum.ebnf`) obsługują
lokalne wiązania `let`, łańcuchy `if`/`else`, dopasowanie `match` oraz
jawne wyjścia `fail(expr)`:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle nie jest zarejestrowaną metafunkcją"}
`@llm_oracle` nie jest zarejestrowane w `verum_ast::meta_fn::REGISTRY`. W zwykłej
pozycji wyrażenia wywołanie nieznanego `@name(...)` jest odrzucane z błędem
`error<E0410>: unknown meta-function`. Wewnątrz ciała `tactic` kod jest
parsowany bez sprawdzania metafunkcji w pozycji wyrażenia; traktuj powyższy blok
jako zamierzoną postać taktyki wyroczni, a nie wykonywalną wyrocznię czasu
wykonania.
:::

### 2.4 Kompozycja i kombinatory {#2-4-composition-and-combinators}

Taktyki komponują się za pomocą kombinatorów blokowych i listowych
zdefiniowanych przez `grammar/verum.ebnf` (`tactic_expr`):

```verum
// Wypróbuj warianty po kolei; wygrywa pierwszy sukces (forma blokowa używa `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// Forma listowa używa `,` wewnątrz nawiasów kwadratowych.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Kompozycja sekwencyjna: zastosuj pierwszą, a potem drugą do podcelów.
tactic split_and_close() {
    split; auto
}

// Próba z jawnym wariantem awaryjnym.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Powtarzaj do punktu stałego (`repeat(n)` jest zarezerwowane w grammar/verum.ebnf
// i nie jest jeszcze akceptowane przez verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Zastosuj do każdego otwartego celu albo skup się na aktywnym celu (`focus(n)`
// jest zarezerwowane w grammar/verum.ebnf i nie jest jeszcze akceptowane przez verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Kombinatory taktyk: algebra {#3-tactic-combinators-the-algebra}

Wewnętrznie `compile_tactic` obniża powierzchniowe wyrażenia taktyk do
drzew `TacticCombinator` (`Single`, `AndThen`, `OrElse`, `Repeat`,
`TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Tymi kombinatorami rządzi dwanaście praw semantycznych. Pełna lista
znajduje się w
[katalogu taktyk](/pl/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
opartym na pliku `crates/verum_smt/src/tactic_laws.rs` — jednym źródle
prawdy odczytywanym przez upraszczacz, CLI `verum tactic laws` oraz
`verum_verification::tactic_combinator`.

Dwie tożsamości algebraiczne są szczególnie istotne:

- Elementem neutralnym kompozycji sekwencyjnej (`;`) jest **`skip`**
  (powtórzenie `Simplify` o zerowej liczbie iteracji: kończy się
  powodzeniem bez działania).
- Elementem neutralnym alternatywy (`|`) jest **`fail`**
  (`Single(Custom("fail"))`: zawsze zawodzi).

Zarówno kompozycja sekwencyjna `(; , skip)`, jak i alternatywa
`(| , fail)` tworzą monoid, co umożliwia kanoniczną normalizację bez
zmiany semantyki dowodu.

---

## 4. Prawa algebraiczne i normalizacja {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` jest upraszczaczem punktu stałego
wywoływanym dla każdego wyniku `Ok` funkcji `compile_tactic`. Zanim
skompilowana taktyka dotrze do wykonawcy, prawostronna łączność i
eliminacja elementów neutralnych zostały już przeprowadzone.

### 4.1 Podstawowe prawa przepisywania {#4-1-core-rewrite-laws}

| Prawo | Twierdzenie |
|---|---|
| L1 Lewostronny element neutralny AndThen | `skip ; t ≡ t` |
| L2 Prawostronny element neutralny AndThen | `t ; skip ≡ t` |
| L3 Łączność AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (kanoniczna postać prawostronnie łączna) |
| L4 Lewostronny element neutralny OrElse | `fail \| t ≡ t` |
| L5 Prawostronny element neutralny OrElse | `t \| fail ≡ t` |
| L6 Łączność OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (kanoniczna postać prawostronnie łączna) |
| L7 Zerowe rozwinięcie Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Jednokrotne rozwinięcie Repeat | `Repeat(t, 1) ≡ t` |
| L9 Idempotentność OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Nie** jest upraszczane: `t ; t ≡ t`. Wpływ na ślad solvera i liczniki
statystyk może różnić się między kolejnymi wywołaniami, więc
idempotentność `AndThen` jest celowo pominięta. L9 dotyczy wyłącznie
taktyk-liści `Single`, w których krótkie spięcie gwarantuje, że druga
gałąź nigdy się nie wykona, jeśli pierwsza zakończy się powodzeniem.

### 4.2 Dlaczego normalizacja ma znaczenie {#4-2-why-normalization-matters}

Węzły metaprogramowania takie jak `Quote` oraz `GoalIntro` kompilują się
w warstwie kombinatorów do kroków `skip`. Uruchomienie `normalize()`
wewnątrz `compile_tactic` usuwa nadmiarowe opakowania
`AndThen(skip, body)` i wytwarza deterministyczne, kanoniczne drzewa
kombinatorów, dzięki czemu strukturalnie równoważne taktyki są równe
między pakietami.

---

## 5. Prymitywy metaprogramowania {#5-meta-programming-primitives}

Cztery metataktyki biblioteki standardowej znajdują się w
`core/proof/tactics/meta.vr` i mapują się na warianty `Quote`,
`Unquote` oraz `GoalIntro` w `verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` przechwytuje wyrażenie taktyki jako pierwszoklasową
wartość bez jego wykonywania. (W lekserze nie istnieje skrót z odwrotnym
apostrofem; formą gramatyczną jest `quote { ... }`.) Podczas kompilacji
`Quote(t)` obniża się do `skip()` — działanie wewnętrznej taktyki nie
uruchamia się, dopóki nie wykona go pasujące `unquote`.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` wplata cytowaną taktykę w bieżący kontekst dowodu i ją
wykonuje. Niezmiennik przejścia tam i z powrotem `Unquote(Quote(t)) ≡ t`
jest egzekwowany strukturalnie przez `compile_tactic`, które bezpośrednio
zdejmuje nadmiarowe opakowania quote/unquote.

### 5.3 `goal_intro` i `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` wykonuje migawkę bieżącego celu dowodowego do lokalnego
uchwytu, który można badać lub przekazywać do taktyk pomocniczych;
`hypotheses_intro` wykonuje migawkę lokalnej listy hipotez. Kolejne
taktyki przekształcające stan dowodu nie mutują wstecznie wcześniejszej
migawki.

---

## 6. Dowody i taktyki świadome aksjomatów frameworka {#6-framework-axiom-aware-tactics}

Atrybuty `@framework(id, "citation")` należy umieszczać na deklaracjach
`axiom`, `theorem`, `lemma` lub `corollary` (`verum_fast_parser`
obecnie pomija zewnętrzne atrybuty przy elementach `tactic`, a
`verum audit --framework-axioms` analizuje deklaracje `Theorem`,
`Lemma`, `Corollary` oraz `Axiom`):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

Identyfikator frameworka w `@framework(id, "citation")` jest
niecytowanym identyfikatorem (a nie literałem tekstowym). Aby przejrzeć
każde cytowanie frameworka w całym projekcie i prześledzić, które
twierdzenia zależą od danego aksjomatu, uruchom:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Zobacz [Aksjomaty frameworka](./framework-axioms.md), aby poznać model
zaufania i reguły cytowania.

---

## 7. Diagnostyka i profilowanie {#7-diagnostics-and-profiling}

### 7.1 Diagnostyka niepowodzenia taktyki {#7-1-tactic-failure-diagnostics}

Gdy taktyka nie zdoła zamknąć celu, weryfikator zgłasza krok taktyki,
który zawiódł, wraz z rezydualnym celem i hipotezami w zasięgu:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Profilowanie czasu weryfikacji {#7-2-profiling-verification-time}

Użyj `--profile-obligation`, aby zbadać czas weryfikacji poszczególnych
zobowiązań (w tym dowodów twierdzeń i sprawdzeń kontraktów), oraz
`verum smt-stats`, aby uzyskać zbiorcze statystyki solvera i
poszczególnych teorii:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Pakietowanie modułowe taktyk {#8-modular-tactic-packaging}

Aby współdzielić rodzinę taktyk dziedzinowych między modułami lub
pakietami cog, zadeklaruj sparametryzowane elementy `tactic` w
dedykowanym module i reeksportuj je za pomocą `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Moduły podrzędne montują całą rodzinę za pomocą
`mount my_cog.ring_tactics.*;`, tak jak `core.proof.tactics` reeksportuje
swoje osiem podmodułów.

---

## 9. Testowanie taktyk {#9-testing-tactics}

Testuj funkcje pomocnicze stanu dowodu za pomocą standardowych funkcji
`@test` i sprawdzaj własne deklaracje `tactic` na reprezentatywnych
deklaracjach `theorem`:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Uruchamiaj testy jednostkowe poleceniem `verum test` (filtrując za pomocą
`--filter`) i weryfikuj twierdzenia rozliczane taktykami poleceniem
`verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Wskazówki autorskie {#10-authoring-guidelines}

Dbaj o przewidywalność i łatwość utrzymania własnych taktyk, stosując
pięć praktycznych zasad:

1. **Zabezpieczaj pętle `repeat`.** Nieograniczone `repeat { smt }` może
   kręcić się bez końca na nierozstrzygalnych celach; preferuj
   kończące się kroki upraszczające albo otaczaj zawodne kroki przez
   `try { ... } else { ... }` (zauważ, że ograniczone `repeat(n)` jest
   zarezerwowane w EBNF i nie jest jeszcze parsowane).
2. **Unikaj kruchych nazw hipotez.** Użytkownicy zmieniają nazwy
   lokalnych wiązań; preferuj taktyki wyszukujące według kształtu zdania
   (`assumption`, `contradiction`, `rewrite`) zamiast wpisywać na
   sztywno nazwy zmiennych lokalnych.
3. **Utrzymuj taktyki jako czyste.** Taktyki działają podczas elaboracji
   i przeszukiwania dowodu; nie polegaj na zewnętrznym I/O ani ukrytym
   stanie mutowalnym.
4. **Podawaj jasne powody niepowodzeń.** Wywołując `fail(...)`, dołączaj
   brakujący warunek wstępny lub nieobsługiwany kształt celu, aby
   wywołujący mogli zareagować na diagnostykę.
5. **Zawsze cytuj aksjomaty frameworka.** Każdy znacznik
   `@framework(id, "citation")` musi zawierać niepusty napis cytatu;
   niepoprawnie sformułowane znaczniki nie przechodzą
   `verum audit --framework-axioms`.

---

## 11. Układ biblioteki taktyk w bibliotece standardowej {#11-stdlib-tactic-library-layout}

Standardowa biblioteka taktyk (`core/proof/tactics/`) jest zorganizowana
w **ośmiu** plikach tematycznych deklarujących **56** taktyk (wszystkie
publicznie reeksportowane przez `core/proof/tactics/mod.vr`):

| Plik | Taktyki | Liczba |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Łącznie: **56 zadeklarowanych taktyk** w **8 plikach**.
`mount core.proof.tactics.*;` wprowadza do zakresu całą bibliotekę;
tematyczne importy, takie jak `mount core.proof.tactics.arithmetic.*;`,
są idiomatyczne, gdy potrzebna jest tylko jedna rodzina.

Specyficzne dla dziedziny taktyki algebraiczne, kategorialne oraz HoTT
(`ring_law`, `field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`,
`topos_simp`, `homotopy`, `oracle`, `norm_num`, `decide`, `assumption`,
`contradiction`) znajdują się dodatkowo w `core.math.tactics`.

---

## 12. Rejestr pakietów taktyk {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` wiąże nazwy taktyk
na warstwie zależności cog, a nie jako wpisane na stałe intrynseki
kompilatora. Obsługuje cztery zakresy konsumentów:

1. **Biblioteka standardowa (zakres `Stdlib`)** — `core.proof.tactics.*`.
2. **Projekt użytkownika (zakres `Project`)** — lokalne deklaracje
   `tactic` w plikach `.vr` bieżącego projektu.
3. **Zaimportowane cogi (zakres `ImportedCog`)** — pakiety taktyk stron
   trzecich dodane do manifestu projektu (np. przez
   `verum deps add <package>`).
4. **Verifier CLI** — rozwiązywanie nazw dla odwołań do taktyk w
   skryptach dowodowych.

### 12.1 Przesłanianie {#12-1-shadowing}

Wyszukiwanie przeszukuje zakresy w deterministycznej kolejności
pierwszeństwa:

```text
Project > ImportedCog (kolejność rejestracji) > Stdlib
```

Wygrywa pierwsze dopasowanie. Taktyka lokalna dla projektu przesłania
taktykę o tej samej nazwie z zaimportowanego coga lub z biblioteki
standardowej, a wśród zaimportowanych cogów deterministycznie wygrywa
pakiet zarejestrowany wcześniej.

### 12.2 Zduplikowana rejestracja i konflikty zakresów {#12-2-duplicate-registration-and-scope-conflicts}

Dwukrotna rejestracja tej samej pary `(package, name)` zwraca błąd
`E701 duplicate_tactic_registration`. Rejestracja pakietu w dwóch
różnych zakresach (na przykład raz jako `Project` i raz jako `Stdlib`)
zwraca błąd `E702 package_scope_conflict`.

---

## 13. Zobacz także {#13-see-also}

- [Dowody](./proofs.md) — wbudowane taktyki i składnia dowodów
  strukturalnych.
- [Narzędzia → katalog taktyk](../tooling/tactic-catalogue.md) —
  12 algebraicznych praw kombinatorów oraz podpolecenia CLI `verum tactic`.
- [Zaufane jądro](./trusted-kernel.md) — reguły jądra sprawdzające
  natywne termy dowodowe.
- [Aksjomaty frameworka](./framework-axioms.md) — jawne cytaty zaufania
  audytowane w całym korpusie.
- [Dokumentacja → taktyki](../reference/tactics.md) — referencja
  składniowa bloków `proof by …`.
