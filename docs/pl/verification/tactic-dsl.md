---
sidebar_position: 6
title: "DSL taktyk"
description: "Dokumentacja Verum: DSL taktyk."
locale: "pl"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/pl/docs/verification/tactic-dsl"
---

# DSL taktyk {#tactic-dsl}

> Taktyka to mały program, który przyjmuje cel dowodowy i zwraca term
> jądra — albo zero lub więcej mniejszych celów. DSL taktyk Verum jest
> pierwszoklasowy i refleksyjny: taktyki pisze się w samym języku Verum
> (jako `@tactic meta fn`), widzą one cele jako dane podlegające
> introspekcji i emitują wartości `CoreTerm`, które waliduje jądro.

Wbudowane taktyki opisane w rozdziale [Dowody](./proofs.md) stanowią
jedynie jądro tego DSL; wszystko, co może napisać użytkownik, może też
napisać biblioteka standardowa. Ta strona jest przeznaczona dla autorów
własnych taktyk — twórców bibliotek, integratorów frameworków i każdego,
kto potrzebuje wzorca dowodowego spoza standardowego zestawu.

:::note
DSL taktyk jest komponowalny na wielu poziomach szczegółowości:
powierzchniowe wyrażenia taktyk (`auto; simp`), deklaracje `@tactic`
dla nazwanych taktyk wielokrotnego użytku oraz `@tactic meta fn` dla
metaprogramowanych taktyk badających i przekształcających kształt celu.
Przejście tam i z powrotem (quote/unquote) jest egzekwowane
strukturalnie dla termów zdaniowych i pierwszego rzędu; bogatsze
cytowanie dla termów zależnych (Π/Σ/Path) stanowi naturalne
rozszerzenie.
:::

---

## 1. Model wykonania {#1-the-execution-model}

Taktyka wykonuje się w **etapie 1** — na etapie metaprogramowania. Działa
podczas fazy przeszukiwania dowodu w ramach `verum verify`, po tym jak
kontroler typów opracował treść twierdzenia, a zanim jądro dokona
walidacji termu dowodowego.

```mermaid
flowchart LR
    A["Treść twierdzenia<br/>opracowane AST"] --> B["Orkiestrator przeszukiwania dowodu"]
    B --> C["Środowisko wykonawcze DSL taktyk"]
    C --> D{"Wynik taktyki"}
    D -->|"jeden podcel"| B
    D -->|"wiele podcelów"| B
    D -->|"zamknięty"| E["Wartość CoreTerm"]
    E --> F["Walidacja przez jądro"]
    F --> G["Twierdzenie przyjęte"]
```

Środowisko wykonawcze taktyk dostarcza każdej taktyce:

- **Cel (Goal).** Bieżące zobowiązanie dowodowe: zdanie `Proposition`
  wraz z listą założeń `Hypothesis`.
- **Kontekst (Context).** Informacje o zasięgu — parametry typowe w
  zasięgu, dostępne predykaty refleksyjne, wyliczalne aksjomaty
  frameworka.
- **Pamięć podręczna (Cache).** Tablica memoizacji dla wcześniej
  udowodnionych podcelów (ograniczona do bieżącego przeszukiwania
  dowodu).

Taktyka zwraca jeden z czterech wyników:

| Wynik | Semantyka |
|-------|-----------|
| `Closed(ct)` | Taktyka znalazła dowód. `ct` to wartość `CoreTerm`, którą waliduje jądro. |
| `Subgoals(g)` | Taktyka rozłożyła cel na zero lub więcej podcelów. |
| `Unknown` | Taktyka nie stosuje się do tego celu. Wypróbuj kolejną. |
| `Failed(r)` | Taktyka stosuje się, lecz nie może kontynuować. `r` to komunikat diagnostyczny. |

---

## 2. Pisanie taktyki {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspekcja; zwróć Subgoals lub Closed
}
```

`meta fn` oznacza funkcję jako metaprogram etapu 1. `@tactic` rejestruje
ją w orkiestratorze przeszukiwania dowodu, dzięki czemu można się do
niej odwołać po nazwie w `proof by my_tactic`.

### 2.1 Introspekcja celu {#2-1-goal-introspection}

Typ `Goal` udostępnia trzy pola dostępowe:

```verum
// Source: `core/math/tactics.vr`.
public type Goal is {
    /// Zdanie do udowodnienia.
    proposition: TacticProp,
    /// Lokalne hipotezy w zasięgu, identyfikowane przez nazwę.
    hypotheses:  List<Hypothesis>,
    /// Opcjonalna wskazówka wyświetlania używana przez tryb interaktywny.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Ten blok nie zgadzał się z biblioteką w żadnym polu"}
Wcześniej widniały w nim pola `prop: Proposition`, `hyps: List<Hypothesis>`
oraz `scope: ScopeInfo`. Zadeklarowane nazwy to `proposition`,
`hypotheses` oraz `label`; zadeklarowanym typem jest `TacticProp` (nowy
typ nad `Int`, a nie bogaty typ sumaryczny `Proposition` opisany
poniżej); a **`ScopeInfo` nie jest nigdzie zadeklarowane** — ani w
`core/`, ani na tej stronie — więc czytelnik kopiujący ten blok otrzymywał
pole odwołujące się do nieistniejącego typu. Podobnie `Hypothesis` ma dwa
pola (`name`, `hyp`), a nie trzy, i nie istnieje `HypSource`.

Typ sumaryczny `Proposition` pokazany w kolejnym bloku jest SZKICEM
PROJEKTOWYM bogatszego widoku zdań, a nie typem, który obecnie niesie
`Goal`. Traktuj go jako kształt, ku któremu zmierza DSL; tym, co taktyka
otrzymuje dzisiaj, jest `TacticProp`.
:::

`Proposition` jest dyskryminowanym widokiem nad `CoreTerm`:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // równość zdaniowa
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // wyjście awaryjne
```

`@quote` podnosi wyrażenie Verum do wartości `CoreTerm`:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` buduje wartość `CoreTerm` reprezentującą `expr` z
podstawionymi interpolacjami `?{…}`. `prop_eq` to funkcja pomocnicza
biblioteki standardowej do równości strukturalnej na obiektach
`Proposition`.

### 2.2 Emitowanie podcelów {#2-2-subgoal-emission}

Taktyki strukturalne rozkładają cel:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

Lista podcelów jest konsumowana przez orkiestrator; następnie każdy
podcel jest dowodzony przez pozostałą część skryptu taktyk.

### 2.3 Kompozycja {#2-3-composition}

Taktyki komponują się poprzez kombinatory:

```verum
// Wypróbuj kolejno każdą taktykę; pierwsze powodzenie wygrywa.
proof by first(refl_if_identical, split_conjunction, smt)

// Zastosuj pierwszą, a następnie zastosuj drugą do każdego wynikowego podcelu.
proof by split_conjunction; auto

// Stosuj tak długo, aż nie będzie dalszego postępu.
proof by repeat(split_conjunction)

// Stosuj co najwyżej N razy.
proof by repeat(n: 5, simp)
```

Kombinatory same są taktykami. Wbudowany zestaw (zobacz [Dowody](./proofs.md)
§„Kombinatory”) można rozszerzać.

### 2.4 Przepisywanie {#2-4-rewriting}

Taktyka przepisywania stosuje lemat jako przepisanie od lewej do prawej:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Odszukaj treść lematu.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Oczekuj, że będzie to równość l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Znajdź wystąpienia lhs w celu; zastąp przez rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // brak dopasowań do przepisania
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Wbudowane w Verum `rewrite` jest specjalizacją tego wzorca; warianty
zdefiniowane przez użytkownika (jednokierunkowe, o ograniczonej
głębokości, warunkowe) realizują ten sam schemat.

---

## 3. Kombinatory taktyk: algebra {#3-tactic-combinators-the-algebra}

Orkiestrator traktuje taktyki jako wartości typu `Tactic` o niewielkiej
algebrze:

```text
Tactic ::= atomic        -- dowolna @tactic meta fn
        |  Tactic ; Tactic     -- sekwencja
        |  Tactic | Tactic     -- wybór (wygrywa pierwsze powodzenie)
        |  repeat(Tactic)
        |  try(Tactic)         -- nigdy nie zawodzi; Unknown przy Failed
        |  all(Tactic)         -- zastosuj do każdego podcelu
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → wypróbuj drugą
        |  fail(msg: Text)     -- nigdy się nie udaje
```

Zachodzi dwanaście praw semantycznych. Są one zestawione w jednym
miejscu — w
[katalogu taktyk](/pl/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
który jest generowany z pliku `crates/verum_smt/src/tactic_laws.rs` —
jednego źródła prawdy, z którego korzystają upraszczacz, CLI
`verum tactic laws` oraz `verum_verification::tactic_combinator`.

Dwie kwestie istotne przy czytaniu taktyki w tym miejscu:

- Elementem neutralnym jest **`skip`**, a nie `ok`. `skip` to 0-iteracyjne
  powtórzenie uproszczenia identycznościowego.
- Kompozycja sekwencyjna oraz `orelse` tworzą monoidy: `;` z elementem
  neutralnym `skip`, `||` z elementem neutralnym `fail`. To właśnie
  pozwala orkiestratorowi wyciągać wspólne prefiksy przed nawias i
  spłaszczać łańcuchy alternatyw.

`tactic_laws::normalize()` jest przepisywaniem do punktu stałego,
stosującym każde prawo z `SIMPLIFIER_APPLIES`, i każda taktyka
użytkownika jest przez nie normalizowana w trakcie kompilacji — więc
wykonywana jest postać kanoniczna, a nie dosłowny zapis użytkownika.

---

## 4. Taktyki biblioteki standardowej {#4-stdlib-tactics}

Biblioteka standardowa dostarcza kilka rodzin taktyk. Wszystkie znajdują
się w `core.proof.tactics`:

| Rodzina | Plik | Przeznaczenie |
|---------|------|---------------|
| `basic` | `basic.vr` | refl, assumption, intro, split, left, right. |
| `decision` | `decision.vr` | auto, smt, omega, ring, field, simp, blast. |
| `structural` | `structural.vr` | exists, witness, case, induction. |
| `cubical` | `cubical.vr` | transport, path, glue, hcomp. |
| `combinators` | `combinators.vr` | first, repeat, try, all, fail, orelse. |
| `scaffolding` | `scaffolding.vr` | have, show, suffices, let, obtain, calc. |
| `unfolding` | `unfolding.vr` | rewrite, unfold, reduce. |

Każdy plik można przeglądać niezależnie. Taktyki pisane przez
użytkowników trafiają do pakietów cog użytkowników; taktyki zasługujące
na status „standardowych” przechodzą proces RFC biblioteki standardowej.

---

## 5. Taktyki świadome aksjomatów frameworka {#5-framework-axiom-aware-tactics}

Taktyka może powołać się na aksjomat `@framework` jako swój krok
domykający:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emituje twierdzenie Baeza-Dolana jako asercjonowany aksjomat.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

Atrybut `@framework` na taktyce jest **dziedziczony** przez każde
twierdzenie, które ta taktyka zamyka — tzn. każde twierdzenie kończące
się przez `proof by g2_symmetry` niesie w swoim certyfikacie zależność od
aksjomatu `baez_dolan`. Polecenie `verum audit --framework-axioms --cone <mod>`
wykrywa ją automatycznie.

Zobacz [Aksjomaty frameworka](./framework-axioms.md), aby poznać model
zaufania.

---

## 6. Diagnostyka {#6-diagnostics}

### 6.1 Diagnostyka niepowodzenia taktyki {#6-1-tactic-failure-diagnostic}

Gdy `Failed(reason)` propaguje się na samą górę, błąd budowania zawiera
nieudaną taktykę oraz jej rezydualny cel:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

„Sugerowane kolejne taktyki” to heurystyki z `tactic_heuristics.rs`; nie
gwarantują zamknięcia celu — stanowią punkty wyjścia dla człowieka.

### 6.2 Telemetria {#6-2-telemetry}

`verum smt-stats --tactics` przedstawia zestawienie użycia poszczególnych
taktyk:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Jest to przydatne przy podejmowaniu decyzji, które taktyki zasługują na
optymalizację, lub przy zauważaniu, kiedy użycie nowej taktyki wskazuje
na jej szerokie przyjęcie.

---

## 7. Rozszerzanie orkiestratora {#7-extending-the-orchestrator}

W rzadkich przypadkach, gdy pojedyncza funkcja `@tactic meta fn` nie
wystarcza (np. skoordynowane przeszukiwanie wieloetapowe wymagające
nawrotów), można zarejestrować **dostawcę taktyk (tactic provider)** —
metafunkcję etapu 1, która rejestruje wiele taktyk w trakcie kompilacji:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

Dostawca uruchamia się podczas fazy inicjalizacji przeszukiwania dowodu,
a jego rejestracje są widoczne dla kolejnych skryptów taktyk. Zobacz
[Metaprogramowanie → etapowanie](../language/meta/staging.md), aby
poznać semantykę etapów.

---

## 8. Testowanie taktyk {#8-testing-tactics}

Taktyki można testować tak samo jak każdy inny kod Verum:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Testy taktyk uruchamiają się w etapie 1 (wykonanie meta) za pomocą
`verum test --meta`; nie tworzą binarnych plików wykonywalnych.

---

## 9. Antywzorce {#9-anti-patterns}

Pięć wzorców, których należy unikać podczas tworzenia taktyk.

:::caution{title="Żaden linter nie oznacza ich obecnie"}
Nic w `verum_smt` ani `verum_verification` nie sprawdza drzewa taktyk pod
kątem tych kształtów, a `W501` nie występuje w żadnym rejestrze kodów
błędów. Każde wystąpienie tego napisu w kompilatorze jest komentarzem
dokumentacyjnym w jednym pliku i nazywa ostrzeżenie o miękkim
awaryjnym wycofaniu — zupełnie inną diagnostykę:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
Traktuj tę listę jako wskazówkę autorską, a nie coś, co kompilator
wyłapie za Ciebie.
:::

1. **Nieograniczone `repeat` bez sprawdzenia postępu** — `repeat(smt)`
   może zapętlić się w nieskończoność na nieznanych celach. Zawsze
   ograniczaj przez `repeat(n: 10, smt)` lub używaj `try(repeat(smt))`.
2. **Taktyka polegająca na bezwzględnych nazwach hipotez** — użytkownicy
   zmieniają nazwy hipotez; taktyka psuje się wtedy po cichu. Zamiast
   tego użyj `hyps.find(|h| h.ty == expected_ty)`.
3. **Efekty uboczne z `@tactic meta fn`** — metafunkcje muszą być z
   definicji czyste; jakiekolwiek operacje I/O lub mutacje stanowią
   naruszenie etapowania. Kontroler etapów odrzuca nieczyste ciała
   taktyk.
4. **Taktyka bez komunikatu diagnostycznego przy `Failed`** — zawsze
   dołączaj napis z powodem; samo „failed” jest nieprzydatne.
5. **Atrybut `@framework` bez cytowania** — puste cytowanie oznacza, że
   granica zaufania nie jest wyliczalna; `verum audit` oznacza to jako
   regresję.

---

## 10. Prymitywy metaprogramowania {#10-meta-programming-primitives}

Trzy warianty wyrażeń taktykowych metaprogramowania stanowią fundament
czasu kompilacji dla generowania skryptów dowodowych w stylu Ltac2:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Nie ma skrótu z odwrotnym apostrofem: `` `(auto; simp) `` nie jest
tokenem znanym lekserowi, a `quote { … }` to forma definiowana przez
gramatykę i używana przez `core/` w 105 plikach.

`Quote(t)` zwraca wartość pierwszoklasową reprezentującą `t` *bez* jej
wykonywania. Uchwyt można przekazać jako argument do taktyki
zdefiniowanej przez użytkownika, skomponować z innymi uchwytami lub
wywołać później poprzez `Unquote`. Podczas kompilacji węzeł `Quote`
kompiluje się do kombinatora `skip_strategy()` — skutki uboczne
wewnętrznej taktyki nie uruchamiają się, dopóki nie wykona się
odpowiadający `Unquote`.
Kontrakt semantyczny: `Quote(t)` jest `t`-obojętny. Solver nie obserwuje
skutków `t`, dopóki nie wykona się `Unquote`.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` wplata wewnętrzną taktykę w bieżący kontekst dowodu i
ją wykonuje. Niezmiennik przejścia tam i z powrotem
`Unquote(Quote(t)) ≡ t` jest egzekwowany strukturalnie —
`compile_tactic` dopasowuje wzorzec `Unquote(Quote(_))` i zdejmuje
pośrednie opakowanie, dając na warstwie kombinatorów wynik identyczny z
bezpośrednią kompilacją `t`.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` przechwytuje migawkę wyrażenia bieżącego celu i zwraca
uchwyt, który metataktyki mogą destrukturyzować, badać lub przekazywać
do innej metataktyki. Późniejsze taktyki modyfikujące cel nie aktualizują
wstecznie tej migawki — jest to wartość, a nie widok.

---

## 11. Prawa algebraiczne i normalizacja {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` dostarcza prawa algebraiczne spełniane przez
każdy kombinator oraz upraszczacz punktu stałego `normalize()`, włączony
w gorącą ścieżkę `compile_tactic`. Każda skompilowana taktyka znajduje się
w postaci kanonicznej, zanim dotrze do wykonawcy.

### 11.1 Prawa {#11-1-the-laws}

| Prawo | Twierdzenie |
|-------|-------------|
| L1 Lewostronny element neutralny AndThen | `skip ; t ≡ t` |
| L2 Prawostronny element neutralny AndThen | `t ; skip ≡ t` |
| L3 Łączność AndThen | `(a;b);c ≡ a;(b;c)` (postać kanoniczna: prawostronnie łączna) |
| L4 Lewostronny element neutralny OrElse | `fail \| t ≡ t` |
| L5 Prawostronny element neutralny OrElse | `t \| fail ≡ t` |
| L7 Zerowe rozwinięcie Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Jednokrotne rozwinięcie Repeat | `Repeat(t, 1) ≡ t` |
| L9 Idempotentność OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Nie** jest stosowane: `t ; t ≡ t`. Skutki uboczne śladu solvera mogą
różnić się między wywołaniami, więc idempotentność `AndThen` jest
niebezpieczna. L9 dotyczy wyłącznie liści `Single`, gdzie drugie
wywołanie w praktyce nigdy nie może się wykonać (`OrElse` stosuje
krótkie spięcie przy sukcesie).

### 11.2 Dlaczego normalizacja ma znaczenie {#11-2-why-normalization-matters}

Taktyka napisana przez użytkownika `Seq(GoalIntro, body)` przed poprawką
kompilowała się do `AndThen(skip, body)`, a wykonawca wywoływał pusty
krok `skip` przed `body`. Z podłączonym `normalize` każdy wynik
kompilacji jest prawostronnie łączny z usuniętymi elementami neutralnymi
`skip`/`fail` — kształt, który widzi wykonawca, jest kształtem
zapisanym przez użytkownika.

### 11.3 Elementy neutralne {#11-3-identity-elements}

  * `skip()` — zerowa liczba iteracji `Repeat` dla `Simplify` (kończy się powodzeniem, bez efektu)
  * `fail()` — `Single(Custom("fail"))` (zawsze zawodzi)

`skip` oraz `fail` mają celowo różne kształty, ponieważ są elementami
pochłaniającymi (neutralnymi) dla *różnych* monoidów (odpowiednio
`AndThen` i `OrElse`).

---

## 12. Układ biblioteki taktyk w bibliotece standardowej {#12-stdlib-tactic-library-layout}

Standardowa biblioteka taktyk jest zorganizowana w siedmiu plikach
tematycznych w `core.proof.tactics`:

| Plik | Taktyki | Liczba |
|------|---------|--------|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Łącznie: 51 zadeklarowanych taktyk. `mount core.proof.tactics.*` wciąga
całą bibliotekę; tematyczne `mount core.proof.tactics.arithmetic.*` jest
idiomatyczne, gdy potrzebujesz tylko wybranego podzbioru.

---

## 13. Rejestr pakietów taktyk {#13-tactic-package-registry}

Rejestr pakietów taktyk na poziomie cog wiąże nazwy taktyk w warstwie
zależności, a nie w warstwie intrynseków. Cztery klasy konsumentów:

  1. **biblioteka standardowa** (zakres `Stdlib`) — `core.proof.tactics.*`
  2. **projekt użytkownika** (zakres `Project`) — lokalne deklaracje
     `@tactic`
  3. **zaimportowane cogi** (zakres `ImportedCog`) — zewnętrzne pakiety
     taktyk
  4. **verify CLI** — wyszukiwanie nazw dla każdego odwołania w DSL

### 13.1 Przesłanianie {#13-1-shadowing}

Kolejność wyszukiwania:

```
Project > ImportedCog (registration order) > Stdlib
```

Wygrywa pierwsze dopasowanie. Taktyka lokalna dla projektu zawsze
przesłania bibliotekę standardową lub zaimportowany cog o tej samej
nazwie. Przesłanianie jest jawne, a nie przypadkowe — dwa zaimportowane
cogi definiujące `auto` nie walczą ze sobą; wygrywa deterministycznie
cog zarejestrowany wcześniej.

### 13.2 Zduplikowana rejestracja {#13-2-duplicate-registration}

Dwukrotna rejestracja tej samej pary `(package, name)` kończy się błędem
`E701 duplicate_tactic_registration`. Rejestracja pakietu w dwóch różnych
zakresach (np. raz jako `Project`, raz jako `Stdlib`) kończy się błędem
`E702 package_scope_conflict` — zwykle jest to błąd łączenia manifestów.

---

## 14. Punkty rozszerzeń {#14-extension-points}

- **Pakiety taktyk przez manifesty cog**: `cog add @math/ring-proofs`
  automatycznie podłącza zaimportowany pakiet taktyk do zakresu
  `ImportedCog`.
- **Synteza taktyk sterowana SyGuS**: strategia `synthesize` rozszerza
  się z syntezy ciał funkcji na proponowanie całych kompozycji taktyk.
- **Quote/unquote dla typów zależnych**: obecne cytowanie obsługuje
  zdania i termy pierwszego rzędu; bogatsze cytowanie dla termów Π / Σ /
  Path stanowi naturalne rozszerzenie.
- **Profilowanie taktyk**: graf płomieniowy (flamegraph) dla
  poszczególnych taktyk z przebiegu dowodu, wskazujący, które taktyki
  dominują czas przeszukiwania dowodu.

---

## 11. Zobacz także {#11-see-also}

- [Dowody](./proofs.md) — dokumentacja referencyjna wbudowanych taktyk.
- [Zaufane jądro](./trusted-kernel.md) — co ostatecznie wytwarza każda
  taktyka.
- [Aksjomaty frameworka](./framework-axioms.md) — system etykiet zaufania
  dziedziczony przez taktyki.
- [Metaprogramowanie](../language/meta/overview.md) — model wykonania
  etapu 1 uruchamiający taktyki.
- [Dokumentacja → taktyki](../reference/tactics.md) — dokumentacja
  składniowa bloków `proof by …`.
