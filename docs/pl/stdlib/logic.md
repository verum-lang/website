---
sidebar_position: 6
title: logic
description: "Logika modalna (Kripkego), logika liniowa i logika separacji — metateoria stojąca za typami sesyjnymi, uprawnieniami, modyfikatorami afinicznymi oraz rozumowaniem o strukturze sterty."
status: partial
status_detail: "core-tests/logic/linear jest stabilny w interpreterze; core-tests/logic/kripke oraz core-tests/logic/separation mają częściowe pokrycie w interpreterze; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/pl/docs/stdlib/logic"
---

# `core.logic` — Logika modalna, liniowa i separacji {#core-logic-modal-and-linear-logic}

Algebry termów dla trzech systemów logicznych wykorzystywanych jako
metateoria języka Verum:

- **Logika modalna Kripkego** (`kripke.vr`) — światy, dostępność,
  modalności `□ / ◇`. Wykorzystywana do rozumowania o własnościach
  zależnych od stanu oraz przez weryfikator bezpieczeństwa i uprawnień.
- **Logika liniowa** (`linear.vr`) — spójniki multiplikatywne, addytywne
  i wykładnicze. Wykorzystywana do analiz liniowości, typów sesyjnych
  oraz modyfikatorów afinicznych i liniowych.
- **Logika separacji** (`separation.vr`) — zdania opisujące kształt
  sterty, koniunkcja separująca, trójki Hoare'a oraz poziomy uprawnień
  do sterty na potrzeby weryfikacji stanowej.

Większość kodu użytkownika nigdy nie importuje tego modułu bezpośrednio.
Moduły te istnieją po to, aby *specyfikacje*, na których opiera się
kompilator Verum, były wyrażone w samym języku Verum, dowodliwe przez
kompilator oraz dostępne dla kodu użytkownika bogatego w dowody, który
chce rozumować o tych systemach.

| Plik            | Zawartość                                                                                         |
|-----------------|---------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, predykaty ramek, pomocnicze funkcje widoku grafowego |
| `linear.vr`     | `LinForm`, inteligentne konstruktory, predykaty strukturalne, normalizator NNF, narzędzia strukturalne |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, inteligentne konstruktory, predykaty klasyfikujące |

### Wybór podmodułu logiki {#choosing-a-logic}

| Podmoduł | Spójniki / Obiekty bazowe | Główne zastosowanie w Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Własności zależne od stanu, dostępność uprawnień, aksjomaty ramek modalnych |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, negacja liniowa) | Zużycie zasobów, rozumowanie `affine`/`linear`, typy sesyjne |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Rozłączne fragmenty sterty, własność wskaźników, weryfikacja stanowa |

## Szybki start {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Semantyka Kripkego — `kripke.vr` {#kripke-semantics-kripke-vr}

### Ramki {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Inteligentne konstruktory
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Ramka Kripkego** to zbiór światów wraz z binarną relacją dostępności.
Typy `World`, `KripkeEdge` oraz `KripkeFrame` implementują `Clone`.
Formuły modalne ewaluuje się **w danym świecie**. Moduł udostępnia
również funkcje konwersji do widoku grafowego (`kripke_edge_to_graph`,
`kripke_edges_as_graph` oraz `kripke_out_edges`), które rzutują krawędzie
Kripkego na `core.collections.graph.Edge<World, ()>`.

### Wartościowania {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Użyj `world_fact`, aby przypisać wartość logiczną atomowi w konkretnym
świecie. Brakujący fakt ewaluuje się do `false`.

### Formuły {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // atom zdaniowy p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — koniecznie
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — możliwie

// Inteligentne konstruktory — opakowują dzieci w Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Ewaluacja {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` jest prawdziwe w świecie `w` wtedy i tylko wtedy, gdy `φ` jest
  prawdziwe w **każdym** świecie osiągalnym z `w`.
- `◇φ` jest prawdziwe w świecie `w` wtedy i tylko wtedy, gdy `φ` jest
  prawdziwe w **pewnym** świecie osiągalnym z `w`.

### Klasy ramek {#frame-classes}

| Klasa | Aksjomat    | Ograniczenie relacji dostępności |
|-------|-------------|----------------------------------|
| K     | (brak)      | Brak ograniczeń — bazowa logika modalna. |
| D     | □p → ◇p     | Szeregowa (serial) — każdy świat widzi co najmniej jeden świat. |
| T     | □p → p      | Zwrotna — każdy świat widzi samego siebie. |
| B     | p → □◇p     | Symetryczna. |
| 4     | □p → □□p    | Przechodnia. S4 = T + 4. |
| 5     | ◇p → □◇p    | Euklidesowa. |
| S5    | (T + B + 4) | Relacja równoważności — uniwersalna. |

Weryfikator uprawnień w języku Verum używa logiki **S4** do rozumowania
o monotonicznie przyrastających dowodach.

### Przykład {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Logika liniowa — `linear.vr` {#linear-logic-linear-vr}

### Spójniki {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // atom zdaniowy
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — koniunkcja multiplikatywna ("MTensor" w celu uniknięcia kolizji z `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — alternatywa multiplikatywna
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — koniunkcja addytywna ("wybierz jeden")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — alternatywa addytywna ("jeden z")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — modalność wykładnicza (wielokrotnego użycia)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — dualna modalność wykładnicza
    | One                                                               // 1       — jedność multiplikatywna
    | Bottom                                                            // ⊥       — jedność dla ⅋
    | Top                                                               // ⊤       — jedność dla &
    | Zero                                                              // 0       — jedność dla ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — negacja inwolutywna
```

---

## Inteligentne konstruktory {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Spójnik pochodny: A ⊸ B := A^⊥ ⅋ B (implikacja liniowa)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Predykaty {#predicates}

```verum
// Prawda wtw f jest OfCourse (!A), WhyNot (?A) lub Top (⊤) — dopuszcza
// zarówno osłabianie, jak i kontrakcję w klasycznej logice liniowej.
public fn is_unrestricted(f: LinForm) -> Bool;

// Deleguje do is_unrestricted(f); klasyfikuje te same trzy postaci.
public fn is_weakenable(f: LinForm) -> Bool;
```

Zdanie jest domyślnie **liniowe** (musi zostać użyte dokładnie raz).
W module `core.logic.linear` zarówno `is_unrestricted`, jak i
`is_weakenable` zwracają `true` dla tych samych trzech postaci:
- `!A` (`OfCourse`) — modalność wykładnicza dopuszczająca osłabianie i kontrakcję.
- `?A` (`WhyNot`) — dualna modalność wykładnicza dopuszczająca osłabianie i kontrakcję.
- `⊤` (`Top`) — prawda addytywna, która pochłania dowolny otaczający kontekst.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), gołe atomy oraz wszystkie
pozostałe spójniki zwracają `false`.

---

## Dualności De Morgana {#de-morgan-dualities}

Logika liniowa posiada doskonałą dualność przez operator `(·)^⊥`:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## Normalizator NNF i narzędzia strukturalne {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` przepisuje każdą formułę do **negacyjnej postaci normalnej** —
  każdy konstruktor `Dual` opakowuje wyłącznie `Atom`; każdy inny spójnik
  występuje z argumentami dodatnimi (bez dualizacji). Funkcja stosuje
  powyższe reguły przepisywania De Morgana i inwolutywności. Jest
  idempotentna: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` jest predykatem warunku końcowego.
- `lin_eq` to równość **strukturalna** na drzewie konstruktorów (`LinForm`
  nie ma wiązaczy). Aby sprawdzić równoważność semantyczną, należy
  najpierw znormalizować obie strony za pomocą `lin_to_nnf`.
- `lin_size` zlicza spójniki niebędące liśćmi (każdy spójnik binarny
  dodaje 1; każda modalność unarna dodaje 1; atomy i jedności dodają 0).
  Służy jako metryka terminacji dla przeszukiwania dowodów.
- `lin_atom_count` — liczba liści typu `Atom`.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g jest równe lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Prawdziwość w ramce i predykaty korespondencji aksjomatów (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // aksjomat D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // aksjomat T
public fn is_transitive(f: KripkeFrame) -> Bool;   // aksjomat 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // aksjomat B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // aksjomat 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` i `semantically_equivalent` pożyczają formułę
oraz model (`&KripkeFrame`, `&Valuation`, `&ModalForm`), dzięki czemu tę
samą formułę można sprawdzać w różnych światach i porównywać z innymi
formułami. Równość strukturalna (`PartialEq` / `Eq` dla `ModalForm`)
porównuje operatory, atomy i uporządkowane dzieci. Równoważność semantyczna
sprawdza wartości logiczne w każdym świecie dostarczonego modelu.

`valid_in_frame` podnosi funkcję `evaluate` (ocenianą dla pojedynczego
świata) do sądu na poziomie całej ramki „zachodzi w każdym świecie”.
Predykaty własności ramki (`is_serial`, `is_reflexive`, `is_transitive`,
`is_symmetric`, `is_euclidean` oraz `is_s5`) przyjmują `KripkeFrame` przez
wartość i odpowiadają aksjomatom modalnym w powyższej tabeli —
sprawdzenie `is_s5(f)` (zwrotna, przechodnia i symetryczna) identyfikuje
model S5.

---

## Logika separacji — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` udostępnia interfejs zdaniowy do rozumowania
o kształcie sterty: pusta sterta (`emp`), pojedyncza komórka wskazująca
(`addr ↦ value`), koniunkcja separująca (`P ∗ Q`), koniunkcja niezmiennicza
względem sterty (`P ∧ Q`), zdania czyste, predykaty nazwane, trójki Hoare'a
oraz poziomy uprawnień do sterty.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` zwraca `true` dla `Read`, `Write` i `Own` oraz `false` dla
  `NoCap`. `can_write` zwraca `true` wyłącznie dla `Write` i `Own`.
- `is_pure` zwraca `true` dla `HeapPredicate.Pure` oraz rekurencyjnie dla
  `HeapPredicate.And`, gdy oba człony koniunkcji są czyste.
- `linear_to_separation` jest obecnie zaślepką, która zawsze zwraca
  `Maybe.None`.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Związek z systemem typów Verum {#connection-to-verum-s-type-system}

- **Typy afiniczne** (`type affine T is …`) odpowiadają zdaniom bez
  modalności `!`/`?`, ale z osłabianiem (mogą zostać odrzucone).
- **Typy liniowe** (`type linear T is …`) odpowiadają ściśle liniowym
  zdaniom (użycie dokładnie raz).
- **Typy sesyjne** są kodowane jako zdania logiki liniowej — `Send`
  staje się `!`, `Recv` staje się `?`, `Offer` staje się `&`, a `Select`
  staje się `⊕`.
- **Uprawnienia kontekstowe** (`Database with [Read]`) wykorzystują
  porządek zawierania indukowany przez spójnik `&` logiki liniowej.

---

## Przykład {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Zasób, który można albo odczytać, albo zapisać, ale tylko raz.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Odpowiednik zapisu Verum:
    //   Database with [Read] & Database with [Write]

    // Jego postać dualna: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("obietnica obsłużenia żądania odczytu albo zapisu")
    let _req = lin_dual(read_or_write);
}
```

---

## Zobacz też {#see-also}

- **[współbieżność → typy sesyjne](/pl/docs/stdlib/concurrency#session-types-session-vr)** — interpretacja protokołów kanałów w logice liniowej.
- **[Język → typy → afiniczne](/pl/docs/language/types#affine-types)** — modyfikatory `affine` / `linear` na poziomie użytkownika.
