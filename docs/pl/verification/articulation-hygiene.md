---
sidebar_position: 18
title: "Higiena artykulacji"
description: "Dokumentacja Verum: Higiena artykulacji."
locale: "pl"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "6f04547fd5cadb31"
slug: "/pl/docs/verification/articulation-hygiene"
---

# Higiena artykulacji {#articulation-hygiene}

> Każda forma powierzchniowa „self-X" w Verum faktoryzuje się jako
> `(Φ, Φ^κ, t)`, gdzie Φ jest jawnym endofunktorem, Φ^κ jego
> κ-iteracją, a t obiektem końcowym lub stałym. Świadek głębokości
> blokuje schemat paradoksu Yanofsky'ego w czasie kompilacji bez
> potrzeby stosowania sztuczek dla pojedynczych paradoksów.

Higiena artykulacji jest odpowiednikiem na poziomie składni
powierzchniowej dla sprawdzenia głębokości [`K-Refine`](trusted-kernel.md)
w jądrze. Tam, gdzie `K-Refine` egzekwuje ścisłą stratyfikację
głębokości iteracji M na poziomie `CoreTerms`, higiena artykulacji
podnosi tę samą dyscyplinę do składni powierzchniowej języka Verum:
każdy typ rekurencyjny, obserwacja korekurencyjna, komórka ścieżki HIT,
funkcja rekurencyjna lub ciało protokołu zawierające `self` musi
dopuszczać faktoryzację `(Φ, κ, t)`, gdzie Φ jest jawnym
endofunktorem, a κ świadkiem głębokości.

Niniejsza strona ma charakter normatywny dla §13 dokumentu
[VVA](../architecture/verification-pipeline.md).

---

## 1. Zasada (NO-19) {#1-principle-no-19}

Zasada higieny jest pojedynczym prawem przepisywania:

> **NO-19.** Każda forma powierzchniowa Verum, która nazywa samą
> siebie zwrotnie (`Self`, `This`, `Same`, `Own`, własna nazwa typu w
> argumencie konstruktora, znaczniki `@recursive` / `@corecursive`,
> warianty komórek ścieżki typów HIT, składnia cytowania w
> metasystemie), musi być redukowalna do trójki `(Φ, Φ^κ, t)`, gdzie:
>
> - **Φ** jest *jawnym* endofunktorem na kategorii nośnika;
> - **Φ^κ** jest jego κ-iteracją, przy czym κ to określona liczba
>   porządkowa (1, ω, ω^op, …);
> - **t** jest *nazwanym* obiektem końcowym lub stałym osiągniętym
>   przez iterację.

Trójka stanowi *świadka głębokości*: istnienie `(Φ, κ, t)` oznacza,
że odniesienie do siebie przechodzi przez określoną liczbę kroków
iteracji M, dzięki czemu jądro może odrzucić każde użycie zwrotne,
które wymusiłoby `dp(self) ≥ dp(carrier) + 1`. Jest to dokładnie
nierówność, o której [Yanofsky 2003](https://arxiv.org/abs/math/0305282)
pokazuje, że jest wymagana dla uniwersalnego schematu paradoksów;
zablokowanie jej na powierzchni zamyka jednocześnie paradoksy
Russella, Curry'ego, Cantora, Burali-Fortiego, Tarskiego, Lawvere'a,
Girarda, konstrukcje diagonalne w stylu Gödla, Löba oraz
Grellinga–Nelsona.

Verum zajmuje tu pozycję pośrednią między dwiema skrajnościami:

- **Coq / Lean / Agda**: zakazują impredykatywności przez ścisłe
  sprawdzenie dodatniości na konstruktorach indukcyjnych, a następnie
  łatają pozostałe problemy przypadek po przypadku (przełącznik
  impredykatywnego `Prop` w `Set` Coqa, dowód poprawności aksjomatu
  ilorazu w Leanie, flaga `--without-K` w Agdzie). Każdy system
  internalizuje *inny* zestaw blokerów paradoksów.
- **Haskell / OCaml**: nie blokują paradoksów w ogóle (System F
  dopuszcza typowanie Russella, jeśli `forall a. a` jest zamieszkane;
  poprawność pochodzi z czasu wykonania).

Stanowisko Verum: jedna reguła (`K-Refine` + higiena artykulacji jako
jej podniesienie na powierzchnię) zamyka jednocześnie wszystkie
schematy paradoksów, a koszt implementacji jest ograniczony rozmiarem
tabeli faktoryzacji z §13.2 — ośmiu wierszy.

---

## 2. Tabela higieny (§13.2) {#2-the-hygiene-table-13-2}

| Forma powierzchniowa | Faktoryzacja `(Φ, κ, t)` |
|---|---|
| `Self` (w ciele protokołu) | `(Id, 1, receiver_object)` |
| `Self::Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| Mutowalne `&mut self` | `(Id_via_write, 1, current)` |
| Indukcyjne `Rec(...)` w `type T is Base \| Rec(T)` | `(T_succ, ω, least_fp)` |
| Koindukcyjne `Stream<A> = Cons(A, Stream<A>)` | `(T_prod_A, ω^op, greatest_fp)` |
| HIT `S1` z `Loop() = Base..Base` | `(loop_action, ω, base)` |
| Cytowanie `` `expr `` (meta) | `(Meta_lift, 1, expr_ast)` |

**Odczytywanie trójek.** Każdą trójkę należy czytać następująco:
dana forma powierzchniowa oznacza κ-tą iterację Φ zastosowaną do t.

- `(Id, 1, receiver_object)` — trywialna faktoryzacja: `self` w ciele
  protokołu jest odbiornikiem po jednokrotnym zastosowaniu funktora
  identycznościowego.
- `(T_succ, ω, least_fp)` — typ indukcyjny jest najmniejszym punktem
  stałym *funktora następnika* `T_succ(X) = Base + Rec(X)`,
  osiąganym po ω iteracjach od `Base`.
- `(T_prod_A, ω^op, greatest_fp)` — typ koindukcyjny jest
  *największym* punktem stałym (ω^op = konstrukcja granicy odwrotnej)
  funktora `T_prod_A(X) = A × X`.
- `(loop_action, ω, base)` — wariant komórki ścieżki HIT `Loop() =
  Base..Base` oznacza działanie pętli `Loop : base = base` po ω
  iteracjach.
- `(Meta_lift, 1, expr_ast)` — cytowanie wyrażenia w metasystemie to
  jedno zastosowanie `Meta_lift`, funktora promocji składni do AST.

Faktoryzacje mają znaczenie w dwóch miejscach: **jako dokumentacja**
pozwalają czytelnikowi zrozumieć strukturę kategoryjną każdej
konstrukcji; **jako dyscyplina kompilatora** dostarczają jądru
określone κ do podstawienia w obliczeniach `dp` reguły `K-Refine`.

---

## 3. Egzekwowanie przez kompilator {#3-compiler-enforcement}

Higiena jest rozłożona na dwie warstwy — *raporter*, który uwidacznia
profil korpusu, oraz wiążący *przebieg jądra*, który zamienia
niefaktoryzowalne odniesienia zwrotne w błędy czasu kompilacji.

### 3.1 Raporter audytu {#3-1-the-audit-reporter}

```bash
verum audit --hygiene src/
verum audit --hygiene --format json src/   # przyjazne dla CI
```

Raporter przechodzi przez każdą deklarację typu i funkcji w projekcie
oraz klasyfikuje każdą autoreferencyjną formę powierzchniową zgodnie z
tabelą §13.2. Ma charakter niewiążący — jego celem jest pokazanie
profilu higieny korpusu, aby autorzy mogli go przejrzeć.

Rozpoznawane powierzchnie:

| Wykryta powierzchnia | Klasa higieny | Faktoryzacja |
|---|---|---|
| `type T is Base \| Rec(T)` (autoreferencja ścieżki) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (autoreferencja generyczna) | `inductive` | jak wyżej |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (wariant komórki ścieżki) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (ciało typu newtype) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

Przeglądarka rekurencji jest celowo konserwatywna: schodzi przez
`TypeKind::{Path, Generic, Tuple, Array, Slice, Function, Reference,
DependentApp, PathType}`, tak aby wykryć rekurencję w każdej
zagnieżdżonej pozycji typowej, ale nie podąża za aliasami typów.
Konserwatyzm w tym kierunku (fałszywe negatywy) jest akceptowalny;
przeciwny kierunek (nadmierne flagowanie) blokowałby poprawny kod.

**Przykładowy wynik:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

Wyjście JSON odzwierciedla te same dane ze strukturą
`schema_version: 1` na potrzeby deterministycznego użycia w CI.

### 3.2 Przebieg jądra {#3-2-the-kernel-pass}

```bash
verum audit --hygiene-strict
```

Przebieg jądra podnosi profil higieny z poziomu metadanych
informacyjnych do wiążącego niezmiennika. Przebieg ten:

1. Przechodzi *surowe* wystąpienia `self` wewnątrz ciał funkcji
   (raporter patrzy wyłącznie na powierzchnię AST — przebieg jądra
   wymaga analizatora drzewa wyrażeń).
2. Rozwiązuje pozycje z §13.2 wymagające typowanego rozwiązywania nazw:
   `Self::Item` (projekcja typu stowarzyszonego), `&mut self`
   (faktoryzacja świadoma trybu referencji) oraz `self` w pozycjach
   *ciała* protokołu, gdzie typ odbiornika jest wyznaczany przez
   deklarację protokołu.
3. Emituje `E_HYGIENE_UNFACTORED_SELF` dla każdego odniesienia do
   siebie, którego faktoryzacji nie da się zrekonstruować z tabeli
   §13.2.

Gdy przebieg jądra jest włączony, higiena jest egzekwowana
mechanicznie; bez niego wyjście raportera pozostaje użytecznym
sygnałem dla całego korpusu, na który mogą reagować autorzy i
recenzenci.

---

## 4. Przykłady praktyczne {#4-worked-examples}

### 4.1 `Nat` — kanoniczny typ indukcyjny {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Klasyfikacja raportera: `inductive`, faktoryzacja `(T_succ, ω,
least_fp)`. Funktor następnika `T_succ(X) = 1 + X` ma swój najmniejszy
punkt stały po ω iteracjach od `Zero` — to dobrze znana konstrukcja
ℕ jako algebry początkowej monady `Maybe`.

W terminach `K-Refine`: `dp(Nat) = 1` (jeden krok iteracji M ponad
uniwersum swoich konstruktorów), więc każdy predykat nad `Nat` musi
spełniać `dp(P) < 2` — tj. `P` żyje w uniwersum ≤ 1. Predykat taki jak
`Nat.eq` żyje w uniwersum 0 i spełnia nierówność; predykat diagonalny
`λ n. ¬(P_n n)` (w stylu Russella) wypchnąłby `dp(P)` poza próg i
zostaje odrzucony.

### 4.2 `Stream<A>` — kanoniczny typ koindukcyjny {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Klasyfikacja raportera: `coinductive`, faktoryzacja `(T_prod,
ω^op, greatest_fp)`. Funktor `T_prod_A(X) = A × X` ma swój największy
punkt stały jako granicę odwrotną — kategoryjny dual przypadku
indukcyjnego. Produktywność (każdy krok obserwacji się kończy) to
korekurencyjna strona `K-Refine`.

### 4.3 `S1` — okrąg (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Klasyfikacja raportera: `higher-inductive`, faktoryzacja
`(path_action, ω, base)`. Wariant komórki ścieżki `Loop() =
Base..Base` oznacza działanie pętli w nośniku — treść
homotopijno-teoretyczną odróżniającą HIT od zwykłego typu
indukcyjnego. Faktoryzacja κ = ω wskazuje, że dopuszczalne jest
dowolnie wiele iteracji działania pętli (`Loop ∘ Loop ∘ Loop = Loop` w
homotopii).

### 4.4 Funkcje `@recursive` i `@corecursive` {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` faktoryzuje się jako `(unfold_f, ω, fix_f)` — jawne
rozwijanie funkcji aż do jej punktu stałego. `@corecursive` faktoryzuje
się dualnie jako `(corec_g, ω^op, fix_g)`. Atrybut jest znacznikiem
powierzchniowym klasyfikowanym przez raporter; przebieg jądra
dodatkowo sprawdza terminację / produktywność wewnątrz ciała.

---

## 5. Odniesienie do innych systemów {#5-relation-to-other-systems}

| System | Jak blokuje schemat paradoksu Yanofsky'ego |
|---|---|
| Coq | Ścisłe sprawdzenie dodatniości w `Inductive`; przełącznik impredykatywnego `Prop`; przegląd poprawności dla pojedynczych aksjomatów (`Acc` dla rekursji dobrze ufundowanej). |
| Lean 4 | Ścisła dodatniość; poprawność aksjomatu ilorazu wbudowana w jądro; brak impredykatywnego `Type`. |
| Agda | Flaga `--without-K`; sprawdzanie dodatniości; brak impredykatywności; typy rozmiarowane jako opcja. |
| Idris 2 | Ilościowa teoria typów (Quantitative Type Theory); weryfikator totalności odrzuca nieproduktywną korekursję. |
| F* | Podtypy uściślające z rozstrzyganiem SMT; brak wbudowanego wsparcia HIT. |
| Verum (niniejszy) | Pojedyncza reguła jądra `K-Refine` (`dp(P) < dp(A) + 1`) + higiena artykulacji jako jej podniesienie na powierzchnię. Tabela §13.2 stanowi *kompletne* wyliczenie autoreferencyjnych form powierzchniowych; każda forma odwzorowuje się na trójkę, którą jądro może podstawić do sprawdzenia głębokości. |

Kompromisem wybieranym przez Verum jest *jednolitość ponad szerokość*:
jedna reguła pokrywa wszystkie kształty paradoksów kosztem wymogu, aby
każda konstrukcja autoreferencyjna miała wpis w §13.2. Nowe
konstrukcje autoreferencyjne wymagają rozszerzenia tabeli higieny,
zanim staną się legalną składnią powierzchniową.

---

## 6. Gdzie szukać w bazie kodu {#6-where-to-look-in-the-codebase}

| Powierzchnia | Źródło |
|---|---|
| Raporter — `verum audit --hygiene` | moduł `audit` |
| Zestaw testów regresyjnych form powierzchniowych | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Przebieg jądra — `verum check --hygiene` | moduł `kernel`, `verum_types::hygiene_check` |
| Diagnostyka `E_HYGIENE_UNFACTORED_SELF` | emitowana przez przebieg jądra, gdy nie pasuje żadna faktoryzacja z §13.2 |
| API rozszerzania tabeli higieny | Otwarte — dla definiowanych przez użytkownika konstrukcji autoreferencyjnych |

---

## 7. Powierzchnia implementacyjna — prymitywy po stronie jądra {#7-implementation-surface-the-kernel-side-primitives}

Dyscyplina higieny artykulacji rezyduje w trzech modułach jądra
(skatalogowanych w [mapie modułów jądra](./kernel-module-map.md)):

| Moduł | Rola |
|---|---|
| `verum_kernel::factorisation` | Typy danych `FactorisationSystem` + `Factorisation`, rozstrzygalny predykat `is_orthogonal`, algorytmiczny konstruktor `factorise`, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | `m_depth(term)` dla skończonej głębokości iteracji M (Diakrisis T-2f*); `m_depth_omega(term) -> OrdinalDepth` dla głębokości modalnej o wartościach porządkowych (stratyfikacja pozaskończona twierdzenia 136.T); punkt wejścia reguły jądra `check_refine_omega` bramkujący tworzenie typów uściślających warunkiem `md^ω(P) < md^ω(A) + 1` |
| `verum_kernel::truncation` | n-obcięcie `τ_{≤n}` (Lurie HTT 5.5.6) używane w faktoryzacji komórek ścieżki HIT `(loop_action, ω, base)` |

Trójka `(Φ, κ, t)` z §1 odpowiada bezpośrednio:
- `Φ` ↔ generator klasy `FactorisationSystem.left`,
- `κ` ↔ wartość `OrdinalDepth` w postaci normalnej Cantora,
- `t` ↔ obiekt końcowy `truncation::Truncated<n>`.

Przebieg audytu kompilatora przechodzi przez każdą adnotowaną
deklarację, wyodrębnia świadka przez API jądra i w razie odrzucenia
emituje rodzinę diagnostyk `E_HYGIENE_*`.

## 8. Dalsza lektura {#8-further-reading}

- [Mapa modułów jądra](./kernel-module-map.md) — pełny inwentarz
  modułów jądra używanych przez tę dyscyplinę.
- [Zaufane jądro](./trusted-kernel.md) — reguła `K-Refine` i jej
  metateoria.
- [Wprowadzenie do Cubical / HoTT](./cubical-hott.md) — komórki
  ścieżek HIT, źródło faktoryzacji `(loop_action, ω, base)`.
- [Aksjomaty frameworków](./framework-axioms.md) — interakcja
  powierzchni związanych aksjomatami ze sprawdzeniem higieny.
- [Wieża refleksji](./reflection-tower.md) — ufundowana na MSFS
  warstwa metapoprawności, w ramach której działa dyscyplina higieny.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
