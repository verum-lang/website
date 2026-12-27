---
sidebar_position: 22
title: Katalog Cubical / HoTT
description: "Dokumentacja Verum: Katalog Cubical / HoTT."
locale: "pl"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/pl/docs/tooling/cubical"
---

# `verum cubical` — Katalog prymitywów kubicznej teorii typów + HoTT {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum jest neutralny wobec fundamentów logicznych: logika klasyczna, kubiczna
teoria typów oraz HoTT współistnieją pod przełącznikami definiowanymi dla
poszczególnych korpusów. Niniejsza strona omawia **typowany inwentarz prymitywów**
dla warstwy kubicznej / HoTT — klocki konstrukcyjne sprawdzane przez jądro i
cytowane przez dowody, gdy potrzebują indukcji po ścieżkach, transportu,
sklejania (`Glue`) lub uniwalencji.

## Szybki start {#quick-start}

Skonstruuj świadectwo zwrotności `refl(x)` typu `HottPath<T>(x, x)` z
`core.math.hott` w uruchamialnym module:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Model pojęciowy {#mental-model}

Kubiczna teoria typów zastępuje równość zdaniową **typowanymi ścieżkami**.
Ścieżka między `x` i `y` w typie `A` to typowany obiekt typu `Path A x y`.
Funkcje działają na ścieżkach funktorialnie (`ap`), ścieżki można odwracać
(`sym`) i składać (`trans`), a uniwersalny eliminator (`J` / indukcja po
ścieżkach) pozwala sprowadzić dowolne motywy nad ścieżkami do przypadku
zwrotnego.

Ponad ścieżkami warstwa kubiczna dodaje:

- **Transport** (`transp` / `coe` / `subst`) — przenoszenie termów wzdłuż linii
  typów. Podstawowy prymityw obliczeniowy.
- **Kompozycja** (`hcomp` / `comp`) — wypełnianie kostki; struktura fibracji
  Kana zapewniająca obliczeniowo poprawne zachowanie ścieżek.
- **Sklejanie** (`Glue` / `unglue`) — wklejanie typów częściowych wzdłuż ściany.
  To prymityw sprawiający, że **uniwalencja jest konstruktywna**.
- **Uniwalencja** (`ua : Equiv A B → Path U A B`) — typy równoważne są równe
  (w uniwersum `U`). Wyprowadzalna konstruktywnie z `Glue`.

Verum dostarcza je jako jeden typowany katalog; IDE, dokumentacja oraz CI
korzystają z tych samych danych.

## Dokumentacja podpoleceń {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Wypisuje każdy wpis katalogu wraz z jednowierszowym podsumowaniem semantyki.
Flaga `--category` filtruje po grupie koncepcyjnej; poprawne wartości to
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Pełna ustrukturyzowana dokumentacja pojedynczego prymitywu: sygnatura,
semantyka, kanoniczny przykład, reguły obliczeniowe, w których uczestniczy, oraz
stabilna kotwica dokumentacji.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Aliasy: `transport` → `transp`, `ua` → `univalence`, `J` / `path_induction` →
`j_rule`, `coercion` → `coe` itd. Nieznane nazwy powodują niezerowy kod wyjścia.

### `rules` {#rules}

Pełny inwentarz reguł obliczeniowych — każda reguła redukcji dokumentowana
przez katalog. Katalog dokumentuje **32 reguły kanoniczne** obejmujące
identyczność (`path-refl`, `path-J`, `path-J-refl-elim`), operacje na ścieżkach
(`sym-sym-id`, `sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), transport
(`transp-const`, `transp-fill`, `coe-uncurry`, `subst-refl`), kompozycję
(`hcomp-id-when-empty-system`, `comp-collapses-to-hcomp`), sklejanie
(`glue-on-true-face`, `glue-on-false-face`, `glue-equiv`, `unglue-glue`),
równoważność (`equiv-id`, `equiv-trans`, `equiv-sym`) oraz uniwalencję
(`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`).

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Parsuje i waliduje formułę ściany CCHM — warunki brzegowe sterujące operacjami
`hcomp` / `comp` / `Glue`.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

Parser akceptuje kanoniczną gramatykę Unicode (`∧` / `∨` / `⊤` / `⊥`) oraz
odpowiedniki ASCII (`/\` / `\/` / `top` / `bot` / `and` / `or`). Priorytet:
`∧` wiąże silniej niż `∨`; nawiasy zmieniają kolejność. Stałe: `0` / `1` / `⊤` /
`⊥` / `top` / `bot`.

Wyjście JSON dostarcza sparsowane AST + postać kanoniczną + zmienne wolne —
przydatne dla integracji IDE wymagających programowego badania struktury
granic kostki.

## 17 prymitywów kanonicznych {#the-17-canonical-primitives}

### Identyczność (3) {#identity-3}

- **`path`** — równość typowana. `Path A x y` jest typem ścieżek od `x` do `y`
  w `A`.
- **`path_over`** — ścieżka heterogeniczna nad ścieżką bazową. Używana w
  funktorialności zależnej.
- **`refl`** — zwrotność. `refl A x : Path A x x`.

### Operacje na ścieżkach (4) {#path-operations-4}

- **`sym`** — symetria ścieżek. Inwolutywna: `sym (sym p) ≡ p`.
- **`trans`** — konkatenacja ścieżek. Łączna; elementem neutralnym lewo- i
  prawostronnym jest `refl`.
- **`ap`** — działanie funktorialne na ścieżkach.
- **`apd`** — zależne działanie funktorialne.

### Indukcja (1) {#induction-1}

- **`j_rule`** (aliasy: `j`, `path_induction`) — reguła J. Indukcja po
  ścieżkach; redukuje eliminator na `refl` do przypadku bazowego.

### Transport (3) {#transport-3}

- **`transp`** (alias: `transport`) — transport wzdłuż linii typów. Prymityw
  HoTT.
- **`coe`** (alias: `coercion`) — koercja w poprzek ścieżki. Definiowalna jako
  `transp`.
- **`subst`** — podstawienie wzdłuż ścieżki.

### Kompozycja (2) {#composition-2}

- **`hcomp`** — kompozycja jednorodna. Prymityw CCHM napędzający fibrację Kana.
- **`comp`** — kompozycja niejednorodna. Uogólnienie `hcomp` nad zmienną linią
  typów.

### Sklejanie (2) {#glue-2}

- **`glue`** — sklejanie typów częściowych wzdłuż ściany. Prymityw
  umożliwiający uniwalencję.
- **`unglue`** — destruktor termów sklejonych.

### Uniwersum (2) {#universe-2}

- **`equiv`** — typ równoważności typowanych.
- **`univalence`** (alias: `ua`) — `Equiv A B → Path U A B`. Wyprowadzalna
  konstruktywnie z `Glue`. Reguła `ua-unique` wymusza jednoznaczność z
  dokładnością do ścieżki kanonicznej.

## Granice implementacji {#implementation-boundaries}

CLI udostępnia katalog prymitywów, nazwane reguły obliczeniowe oraz parser
formuł ścian ze składnią Unicode i ASCII, priorytetem operatorów, nawiasami i
śledzeniem zmiennych wolnych. Parsowanie i renderowanie ściany nie certyfikuje
dowodu kubicznego.

Konsumenci biblioteczni mogą używać funkcji `FaceFormula::lower_scoped` z modułu
`verum_verification::cubical`, aby sprawdzić jawny zakres wymiarów i obniżyć
formułę do kanonicznej algebry ścian jądra. Nieznane wymiary są odrzucane przed
uproszczeniem. Normalizacja zachowuje rozróżnienie między dwiema ścianami
końcowymi a całym przedziałem.

Nazwane jądro obsługuje zwykły transport po ścieżkach oraz formowanie ścieżek
zależnych. Ogólne `CoreTerm::HComp`, dowolne `CoreTerm::Glue` oraz eliminacja
wyższych typów indukcyjnych (HIT) są odrzucane przez `verum_kernel::infer` do
czasu zaimplementowania ich pełnych sądów brzegowych i koherencyjnych, podczas
gdy `verum_kernel::total_glue` udostępnia wyprowadzone reguły sklejania ścisłego
izomorfizmu (`TotalGlue`, `PartialGlue`, `GlueCover`) nad ścianami całkowitymi i
skończonymi pokryciami częściowymi. Reguły matematyczne katalogu opisują pełne
operacje kubiczne; nie stanowią dowodu na to, że każda operacja jest
zaimplementowana w pełnej ogólności. Zobacz
[granice dowodów kubicznych](/pl/docs/verification/cubical-hott#computational-univalence).

## Użycie w CI {#ci-usage}

Przypnij kształt katalogu, aby każdy przyszły commit dodający lub usuwający
prymityw bez aktualizacji konsumentów kończył się błędem:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Odsyłacze krzyżowe {#cross-references}

- **[Katalog taktyk](/pl/docs/tooling/tactic-catalogue)** — warstwa
  kombinatorów sterująca ciałami dowodów; prymitywy kubiczne to operacje
  poziomu jądra manipulowane przez taktyki.
- **[Weryfikacja → cubical-hott](/pl/docs/verification/cubical-hott)** —
  integracja po stronie weryfikacji: jak prymitywy kubiczne uczestniczą w
  `@verify(formal)`.
- **[Generator publikacji (auto-paper)](/pl/docs/tooling/auto-paper)** — pole
  `doc_anchor` każdego prymitywu służy do tworzenia stabilnych hiperłączy
  międzyformatowych w renderowanych pracach.
