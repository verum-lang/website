---
sidebar_position: 6
title: logic
description: Logique modale (Kripke), logique linéaire et logique de séparation — la métathéorie sous-jacente aux types de session, aux capacités, aux modificateurs affines et au raisonnement sur la forme du tas.
status: partial
status_detail: "core-tests/logic/linear est stable sous l'interpréteur ; core-tests/logic/kripke et core-tests/logic/separation disposent d'une couverture partielle dans l'interpréteur ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/fr/docs/stdlib/logic"
---

# `core.logic` — Logique modale, linéaire et de séparation {#core-logic-modal-and-linear-logic}

Algèbres de termes pour trois systèmes logiques utilisés comme métathéorie de Verum :

- **Logique modale de Kripke** (`kripke.vr`) — mondes, accessibilité,
  modalités `□ / ◇`. Utilisée pour raisonner sur des propriétés dépendant
  de l’état ainsi que par le vérificateur de sécurité et de capacités.
- **Logique linéaire** (`linear.vr`) — connecteurs multiplicatifs / additifs /
  exponentiels. Utilisée pour les analyses de linéarité, les types de
  session et les modificateurs affines / linéaires.
- **Logique de séparation** (`separation.vr`) — propositions sur la forme du
  tas, conjonction séparante, triplets de Hoare et niveaux de capacité de tas
  pour la vérification avec état.

La plupart du code utilisateur n’importe jamais ce module directement. Ces
modules existent afin que les *spécifications* sur lesquelles repose le
compilateur Verum soient elles-mêmes exprimées en Verum, prouvables par le
compilateur et accessibles au code utilisateur riche en preuves qui souhaite
raisonner sur ces systèmes.

| Fichier         | Contenu                                                                                                                          |
|-----------------|----------------------------------------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, prédicats de cadre, aides de vue graphe |
| `linear.vr`     | `LinForm`, constructeurs intelligents, prédicats structurels, normalisateur FNN, utilitaires structurels                         |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, constructeurs intelligents, prédicats de classification                            |

### Choisir un sous-module logique {#choosing-a-logic}

| Sous-module | Connecteurs / Objets principaux | Usage principal en Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Propriétés dépendant de l’état, accessibilité des capacités, axiomes de cadres modaux |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, négation linéaire) | Consommation de ressources, raisonnement `affine`/`linear`, types de session |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Empreintes de tas disjointes, propriété des pointeurs, vérification avec état |

## Démarrage rapide {#quick-start}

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

## Sémantique de Kripke — `kripke.vr` {#kripke-semantics-kripke-vr}

### Cadres {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Constructeurs intelligents
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Un **cadre de Kripke** est un ensemble de mondes muni d’une relation binaire
d’accessibilité. `World`, `KripkeEdge` et `KripkeFrame` implémentent tous
`Clone`. Les formules modales sont évaluées **en un monde**. Le module
fournit également des fonctions auxiliaires de conversion en vue graphe
(`kripke_edge_to_graph`, `kripke_edges_as_graph` et `kripke_out_edges`) qui
projettent les arêtes de Kripke vers `core.collections.graph.Edge<World, ()>`.

### Valuations {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Utilisez `world_fact` pour assigner une valeur de vérité à un atome dans un
monde particulier. Un fait absent s’évalue à `false`.

### Formules {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // atome propositionnel p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — nécessairement
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — possiblement

// Constructeurs intelligents — enveloppent les enfants dans Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Évaluation {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` est vraie en `w` ssi φ est vraie en **tout** monde accessible depuis
  `w`.
- `◇φ` est vraie en `w` ssi φ est vraie en **au moins un** monde accessible
  depuis `w`.

### Classes de cadres {#frame-classes}

| Classe | Axiome        | Contrainte d’accessibilité                         |
|--------|---------------|----------------------------------------------------|
| K      | (aucun)       | Aucune contrainte — logique modale de base.        |
| D      | □p → ◇p       | Sérielle — chaque monde voit au moins un monde.    |
| T      | □p → p        | Réflexive — chaque monde se voit lui-même.         |
| B      | p → □◇p       | Symétrique.                                        |
| 4      | □p → □□p      | Transitive. S4 = T + 4.                            |
| 5      | ◇p → □◇p      | Euclidienne.                                       |
| S5     | (T + B + 4)   | Relation d’équivalence — universelle.              |

Le vérificateur de capacités de Verum utilise **S4** pour raisonner sur des
preuves croissant de manière monotone.

### Exemple {#example}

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

## Logique linéaire — `linear.vr` {#linear-logic-linear-vr}

### Connecteurs {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // atome propositionnel
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — conjonction multiplicative (« MTensor » pour éviter la collision avec `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — disjonction multiplicative
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — conjonction additive (« choisir un »)
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — disjonction additive (« l’un des deux »)
    | OfCourse { inner: Heap<LinForm> }                                // !A      — exponentielle (réutilisable)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — dual de l’exponentielle
    | One                                                               // 1       — unité multiplicative
    | Bottom                                                            // ⊥       — unité de ⅋
    | Top                                                               // ⊤       — unité de &
    | Zero                                                              // 0       — unité de ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — négation involutive
```

---

## Constructeurs intelligents {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Connecteur dérivé : A ⊸ B := A^⊥ ⅋ B (implication linéaire)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Prédicats {#predicates}

```verum
// Vrai ssi f est OfCourse (!A), WhyNot (?A) ou Top (⊤) — admet à la fois
// l’affaiblissement et la contraction en logique linéaire classique.
public fn is_unrestricted(f: LinForm) -> Bool;

// Délègue à is_unrestricted(f) ; classe les mêmes trois formes.
public fn is_weakenable(f: LinForm) -> Bool;
```

Une proposition est **linéaire** par défaut (elle doit être utilisée exactement
une fois). Dans `core.logic.linear`, `is_unrestricted` et `is_weakenable`
renvoient tous deux `true` pour les mêmes trois formes :
- `!A` (`OfCourse`) — modalité exponentielle admettant affaiblissement et contraction.
- `?A` (`WhyNot`) — modalité exponentielle duale admettant affaiblissement et contraction.
- `⊤` (`Top`) — vérité additive, qui absorbe tout contexte environnant.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), les atomes nus et tous les autres
connecteurs renvoient `false`.

---

## Dualités de De Morgan {#de-morgan-dualities}

La logique linéaire possède une dualité parfaite via `(·)^⊥` :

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

## Normalisateur FNN + utilitaires structurels {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` réécrit toute formule en **forme normale négative** —
  chaque constructeur `Dual` enveloppe uniquement un `Atom` ; tout autre
  connecteur apparaît avec des arguments positifs (non dualisés). La
  fonction applique les réécritures de De Morgan / d’involutivité ci-dessus.
  Idempotente : `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` est le prédicat de postcondition.
- `lin_eq` est l’égalité **structurelle** sur l’arbre de constructeurs
  (`LinForm` n’a pas de lieurs). Pour l’équivalence sémantique, normalisez
  d’abord les deux côtés avec `lin_to_nnf`.
- `lin_size` compte les connecteurs non-feuilles (chaque connecteur binaire
  contribue pour 1 ; chaque modalité unaire contribue pour 1 ; les atomes /
  unités contribuent pour 0). À utiliser comme métrique de terminaison pour
  la recherche de preuves.
- `lin_atom_count` — nombre de feuilles `Atom`.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g vaut lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Validité dans un cadre + prédicats de correspondance d’axiomes (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // axiome D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // axiome T
public fn is_transitive(f: KripkeFrame) -> Bool;   // axiome 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // axiome B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // axiome 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` et `semantically_equivalent` empruntent la
formule et le modèle (`&KripkeFrame`, `&Valuation`, `&ModalForm`), de sorte que
la même formule puisse être vérifiée à travers les mondes et comparée à d’autres
formules. L’égalité structurelle (`PartialEq` / `Eq` sur `ModalForm`) compare
les opérateurs, les atomes et les enfants ordonnés. L’équivalence sémantique
vérifie les valeurs de vérité dans chaque monde du modèle fourni.

`valid_in_frame` élève la fonction `evaluate` par monde vers un jugement au
niveau du cadre « vraie dans tout monde ». Les prédicats de propriété de cadre
(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`, `is_euclidean`
et `is_s5`) prennent `KripkeFrame` par valeur et correspondent aux axiomes
modaux du tableau ci-dessus — vérifier `is_s5(f)` (réflexif, transitif et
symétrique) identifie un modèle S5.

---

## Logique de séparation — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` expose la surface propositionnelle pour le raisonnement
sur la forme du tas : tas vide (`emp`), singleton pointe-vers (`addr ↦ value`),
conjonction séparante (`P ∗ Q`), conjonction stable sur le tas (`P ∧ Q`),
propositions pures, prédicats nommés, triplets de Hoare et niveaux de capacité
de tas.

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

- `can_read` renvoie `true` pour `Read`, `Write` et `Own`, et `false` pour
  `NoCap`. `can_write` renvoie `true` uniquement pour `Write` et `Own`.
- `is_pure` renvoie `true` pour `HeapPredicate.Pure` et récursivement pour
  `HeapPredicate.And` lorsque les deux opérandes sont purs.
- `linear_to_separation` est actuellement un bouchon qui renvoie toujours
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

## Lien avec le système de types de Verum {#connection-to-verum-s-type-system}

- Les **types affines** (`type affine T is …`) correspondent aux propositions
  sans modalités `!`/`?` mais avec affaiblissement (peuvent être ignorés).
- Les **types linéaires** (`type linear T is …`) correspondent aux
  propositions linéaires strictes (exactement une fois).
- Les **types de session** sont encodés sous forme de propositions de logique
  linéaire — `Send` devient `!`, `Recv` devient `?`, `Offer` devient `&`,
  `Select` devient `⊕`.
- Les **capacités de contexte** (`Database with [Read]`) utilisent la relation
  d’ordre par inclusion qu’induit le `&` de la logique linéaire.

---

## Exemple {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Une ressource qui peut être soit lue, soit écrite, mais une seule fois.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Équivalent en Verum à :
    //   Database with [Read] & Database with [Write]

    // Son dual : ReadDB^⊥ ⊕ WriteDB^⊥
    // (« promesse d’honorer soit une requête de lecture, soit une requête d’écriture »)
    let _req = lin_dual(read_or_write);
}
```

---

## Voir aussi {#see-also}

- **[concurrence → types de session](/fr/docs/stdlib/concurrency#session-types-session-vr)** — la lecture en logique linéaire des protocoles de canaux.
- **[Langage → types → affines](/fr/docs/language/types#affine-types)** — les modificateurs `affine` / `linear` au niveau utilisateur.
