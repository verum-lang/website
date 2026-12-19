---
sidebar_position: 6
title: logic
description: Logique modale (Kripke) et logique linéaire — la métathéorie sous-jacente aux types de session, aux capacités et aux modificateurs affines.
status: regression-only
locale: "fr"
canonicalId: "stdlib/logic"
canonicalSha256: "82bdd1dc9b4588ca"
slug: "/fr/docs/stdlib/logic"
---

# `core.logic` — Logique modale et linéaire {#core-logic-modal-and-linear-logic}

Algèbres de termes pour deux systèmes logiques utilisés comme métathéorie de Verum :

- **Logique modale de Kripke** (`kripke.vr`) — mondes, accessibilité,
  modalités `□ / ◇`. Utilisée pour raisonner sur des propriétés dépendant
  de l’état ainsi que par le vérificateur de sécurité et de capacités.
- **Logique linéaire** (`linear.vr`) — connecteurs multiplicatifs / additifs /
  exponentiels. Utilisée pour les analyses de linéarité, les types de
  session et les modificateurs affines / linéaires.

La plupart du code utilisateur n’importe jamais ce module directement. Ces
modules existent afin que les *spécifications* sur lesquelles repose le
compilateur Verum soient elles-mêmes exprimées en Verum, prouvables par le
compilateur et accessibles au code utilisateur riche en preuves qui souhaite
raisonner sur ces systèmes.

| Fichier     | Contenu                                                             |
|-------------|---------------------------------------------------------------------|
| `kripke.vr` | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate` |
| `linear.vr` | `LinForm` + constructeurs intelligents + dualités + prédicats       |

---

## Sémantique de Kripke — `kripke.vr` {#kripke-semantics-kripke-vr}

### Cadres {#frames}

```verum
public type World       is { id: Text };
public type KripkeEdge  is { from: World, to: World };
public type KripkeFrame is { worlds: List<World>, edges: List<KripkeEdge> };

// Constructeurs intelligents
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Un **cadre de Kripke** est un ensemble de mondes muni d’une relation binaire
d’accessibilité. Les formules modales sont évaluées **en un monde**.

### Valuations {#valuations}

```verum
public type WorldFact  is { world_id: Text, atom: Text, truth: Bool };
public type Valuation  is { facts: List<WorldFact> };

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
    | Atom    { name: Text }                               // atome propositionnel p
    | Not     { inner: Heap<ModalForm> }                   // ¬φ
    | And     { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Or      { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Implies { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Box     { inner: Heap<ModalForm> }                   // □φ — nécessairement
    | Diamond { inner: Heap<ModalForm> };                  // ◇φ — possiblement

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

| Classe | Axiome        | Contrainte d’accessibilité                 |
|--------|---------------|--------------------------------------------|
| K      | (aucun)       | Aucune contrainte — logique modale de base.|
| T      | □p → p        | Réflexive — chaque monde se voit lui-même. |
| B      | p → □◇p       | Symétrique.                                |
| 4      | □p → □□p      | Transitive. S4 = T + 4.                    |
| 5      | ◇p → □◇p      | Euclidienne.                               |
| S5     | (T + B + 4)   | Relation d’équivalence — universelle.      |

Le vérificateur de capacités de Verum utilise **S4** pour raisonner sur des
preuves croissant de manière monotone.

### Exemple {#example}

```verum
mount core.logic.kripke.{world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate};

let source = world("w0");
let target = world("w1");
let model = frame([source.clone(), target.clone()], [edge(source.clone(), target.clone())]);
let v = valuation([world_fact(&target, "p", true)]);
let atom = modal_atom("p");
let necessary = modal_box(modal_atom("p"));

assert(evaluate(&necessary, &model, &v, &source));
assert(!evaluate(&atom, &model, &v, &source));
assert(evaluate(&atom, &model, &v, &target));
```

---

## Logique linéaire — `linear.vr` {#linear-logic-linear-vr}

### Connecteurs {#connectives}

```verum
type LinForm is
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
lin_atom(name: Text) -> LinForm

lin_tensor(a: LinForm, b: LinForm) -> LinForm
lin_par(a: LinForm, b: LinForm) -> LinForm
lin_with(a: LinForm, b: LinForm) -> LinForm
lin_plus(a: LinForm, b: LinForm) -> LinForm

lin_of_course(a: LinForm) -> LinForm
lin_why_not(a: LinForm) -> LinForm

lin_dual(a: LinForm) -> LinForm

// Connecteur dérivé
lin_lolli(a: LinForm, b: LinForm) -> LinForm
    // A ⊸ B := A^⊥ ⅋ B  (implication linéaire)
```

---

## Prédicats {#predicates}

```verum
public fn is_unrestricted(f: LinForm) -> Bool;
    // vrai ssi f est de la forme !A — peut être dupliqué librement

public fn is_weakenable(f: LinForm) -> Bool;
    // vrai ssi f est de la forme !A — peut être ignoré librement
```

Une proposition est **linéaire** par défaut (elle doit être utilisée exactement
une fois). Les modalités `!` / `?` assouplissent cette contrainte :
- `!A` est toujours réutilisable et jetable.
- `?A` est le dual — le côté « promesse ».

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
let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
let g = lin_to_nnf(f);
// g ≡ lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
assert(lin_is_nnf(g));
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

Chaque appel emprunte la formule et le modèle, de sorte que la même formule
puisse être vérifiée à travers les mondes et comparée à d’autres formules.
L’égalité structurelle compare les opérateurs, les atomes et les enfants
ordonnés. L’équivalence sémantique vérifie les valeurs de vérité dans chaque
monde du modèle fourni.

`valid_in_frame` élève la fonction `evaluate` par monde vers un jugement au
niveau du cadre « vraie dans tout monde ». Les cinq prédicats de propriété
de cadre correspondent aux axiomes modaux du tableau ci-dessus — vérifier
`is_reflexive(f) && is_transitive(f) && is_symmetric(f)` constitue le pont
entre `evaluate` et « ce cadre est un modèle S5 ».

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
// Une ressource qui peut être soit lue, soit écrite, mais une seule fois.
let read_or_write = lin_with(
    lin_atom("ReadDB"),
    lin_atom("WriteDB"),
);

// Équivalent en Verum à :
//   Database with [Read] & Database with [Write]

// Son dual :
let req = lin_dual(read_or_write);
// = ReadDB^⊥ ⊕ WriteDB^⊥  — « promesse d’honorer soit une requête de lecture, soit une requête d’écriture »
```

---

## Voir aussi {#see-also}

- **[concurrence → types de session](/fr/docs/stdlib/concurrency#session-types-session-vr)** — la lecture en logique linéaire des protocoles de canaux.
- **[Langage → types → affines](/fr/docs/language/types#affine-types)** — les modificateurs `affine` / `linear` au niveau utilisateur.
