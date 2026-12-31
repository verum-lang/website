---
sidebar_position: 2
title: proof
description: "Paquets de code porteur de preuve (Proof-Carrying Code), réflexion de raffinement, instantanés de contrats pré-état, bibliothèque standard de tactiques et déclarations de pont avec le noyau."
status: partial
status_detail: "core.proof.pcc est stable et core.proof.{reflection, contracts_old, kernel_bridge} disposent d'une couverture partielle sous l'interpréteur (réflectibilité de raffinement, instantané pré-état ContractsSnapshot et analyse des obligations de cadre, ainsi que les alias porteurs K-Refine) ; core.proof.tactics reste non audité. Les conteneurs de preuves à l'exécution conservent des artefacts et n'établissent pas eux-mêmes l'acceptation logique."
locale: "fr"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/fr/docs/stdlib/proof"
---

# `core.proof` — Infrastructure de preuve {#core-proof-proof-infrastructure}

`core.proof` se situe dans l'**Anneau 4 (`language-services` dans `core/rings.toml`)**
et fournit l'infrastructure de preuve de la bibliothèque standard de Verum :
paquets de code porteur de preuve (*Proof-Carrying Code*), réflexion de
raffinement, analyse de cadre des contrats pré-état, bibliothèque standard de
tactiques et déclarations de pont avec le noyau.

`core.proof` déclare ses cinq sous-modules sans les réexporter à la racine, afin
que les consommateurs ne montent que la sous-surface précise dont ils ont besoin
(par exemple, `mount core.proof.pcc.*;` ou `mount core.proof.tactics.*;`).

:::warning{title="Les conteneurs et ponts n'établissent pas l'acceptation logique"}
Les conteneurs d'exécution dans `core.proof` conservent des artefacts de preuve
et des métadonnées ; construire un `ProofBundle`, attacher `@verify(certified)`
ou citer une déclaration `kernel_bridge` ne constitue **pas** une acceptation
logique. Le vérificateur de preuves portable et l'élaborateur de source à portée
sont distincts de ces porteurs d'exécution ; voir le
[profil de vérification](../verification/knowledge-systems.md).

Le modèle `core.verify.kernel_v0` de la bibliothèque est également distinct du
vérificateur natif et ne doit pas être interprété comme une implémentation
vérifiée ni comme une preuve de sûreté du noyau de production.
:::

## Choisir un sous-module de preuve {#choosing-a-proof-submodule}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Empaqueter et consulter des certificats de preuve SMT adressés par contenu dans des modules VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Réfléchir des fonctions Verum pures en déclarations et axiomes de définition SMT-LIB | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Suivre les instantanés de contrats pré-état `old(...)` et calculer les obligations de cadre | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Composer des tactiques de preuve standard (arithmétique, logique, structurelle, réécriture, méta) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Référencer les alias de préconditions K-Refine et les types de pont `@framework` avec le noyau | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, déclarations de pont | `core.proof.kernel_bridge` |
| Configurer les niveaux/certificats de vérification graduelle ou les logiques modale/linéaire/de séparation | [`core.verify`](./verify) ou [`core.logic`](./logic) | Modules voisins de vérification et de logique |

## Démarrage rapide {#quick-start}

Assemblez un `ProofBundle` adressé par contenu avec `core.proof.pcc` (vérifié **stable** sous l’interpréteur) :

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Carte des modules {#module-map}

| Sous-module | Rôle | Éléments clés |
|---|---|---|
| `core.proof.pcc` | Paquets de preuves adressés par contenu de style Necula | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Réflexion de fonctions pures vers des déclarations et axiomes SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Instantanés de contrats pré-état `old(...)` et analyse de cadre | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Bibliothèque standard de tactiques (8 sous-modules réexportés via `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Alias de préconditions K-Refine et ponts `@framework` vers les intrinsèques du noyau | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 ponts paramétrés stricts, 20 ponts à zéro argument |

---

## Code porteur de preuve — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` représente des paquets de preuves de style Necula : un module
VBC peut transporter des certificats pour les buts SMT que sa compilation a
déchargés afin que les consommateurs en aval puissent revérifier les preuves hors
ligne sans invoquer le compilateur complet.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // empreinte déterministe du but SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // but SMT-LIB rendu
    public solver: Text,                 // p. ex. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // terme de preuve natif du solveur (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` et `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Les certificats sont stockés dans une `Map<Text, ProofCertificate>` indexée par
l'empreinte du but, offrant une consultation en **O(1) amorti**
(`bundle_lookup`) et des requêtes de taille en **O(1)** (`bundle_size`). Les
statistiques cumulées résident dans `b.metadata` :

- `empty_bundle` initialise `certificate_count` et `total_duration_ms` à `0`.
- `bundle_add` est idempotente en cas de collision d'empreinte : remplacer une
  empreinte existante met à jour `total_duration_ms` de l'écart de durée sans
  compter `certificate_count` deux fois.
- `bundle_remove` supprime une entrée obsolète et décrémente les deux compteurs
  lorsque l'empreinte est présente (sinon renvoie le paquet inchangé).
- `bundle_clear` supprime tous les certificats et réinitialise les deux
  compteurs tout en conservant `compiler_version` et `source_path`.

`GoalHash` et `ProofCertificate` implémentent `PartialEq`, `Eq`, `Display` et
`Debug` ; `GoalHash` implémente également `Hash` et `Clone`. Pour fusionner deux
paquets, repliez `bundle_add` sur les entrées de la table `certificates` du
second paquet.

### Exemple {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Embarquement dans VBC {#embedding-into-vbc}

`verum_vbc` sérialise un `ProofBundle` dans la section `proof_certificates` de
l'archive VBC lorsque `@verify(certified)` est actif. Un consommateur peut
accorder sa confiance au certificat selon sa politique de déploiement,
revérifier hors ligne en fournissant `cert.goal_text` et `cert.proof_object` au
vérificateur, ou rejeter les archives dont les paquets sont absents ou
invalides.

---

## Réflexion de raffinement — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` expose le modèle de données et le générateur SMT-LIB
permettant aux prédicats utilisateur purs, totaux et clos d'apparaître comme
axiomes de définition dans le solveur SMT au lieu de rester des symboles non
interprétés.

### `ReflectedFunction` et gardes contre l'injection SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Parce que les axiomes réfléchis entrent dans chaque requête ultérieure au
solveur, la construction applique une validation SMT-LIB v2.6 stricte pour
empêcher l'injection de clauses :

- `parameters.len()` doit être égal à `parameter_sorts.len()`.
- `name` et chaque nom de paramètre doivent satisfaire `is_smtlib_simple_symbol`
  (lettre ASCII ou ponctuation de symbole simple SMT-LIB v2.6 non vide suivie
  des mêmes caractères ou de chiffres ; les symboles entre guillemets `|...|`
  sont intentionnellement rejetés).
- `return_sort` et chaque sorte de paramètre doivent satisfaire
  `is_smtlib_sort_safe` (non vide, au plus 256 octets, parenthèses équilibrées,
  et aucun caractère `;`, `|`, `"`, `\`, DEL ou octet de contrôle C0 autre que
  l'espace et la tabulation).
- `reflected_fn` panique en cas de violation ; `try_reflected_fn` renvoie
  `Maybe.None` pour les entrées non fiables ou désérialisées.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Une fonction franchit la porte de sûreté ssi les trois conditions sont réunies :
pure (aucune propriété computationnelle `Mutates` / `IO` / `Async` /
`Fallible`), prouvablement totale, et close (ne référençant que ses paramètres
et des symboles déjà réfléchis). `ReflectabilityVerdict` implémente `PartialEq`,
`Eq`, `Display` et `Debug`.

### Rendu SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` émet `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` émet
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, ou
  `(assert (= (NAME) BODY))` pour les fonctions nullaires — restant dans des
  fragments du premier ordre sans nécessiter `define-fun-rec`.

### Exemple {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Instantanés de contrats pré-état — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` fournit les structures de données de la bibliothèque
standard et le vérificateur d'analyse de cadre pour les postconditions qui
comparent l'état post-exécution à l'état pré-exécution via `old(expr)` (comme
dans Eiffel, JML, Dafny et SPARK).

:::note{title="Pourquoi le module s'appelle contracts_old"}
Le suffixe `_old` désigne l'**opérateur d'instantané pré-état `old(expr)`**
dans les postconditions de fonctions — ce n'est **pas** un marqueur
d'obsolescence. Ce module est actuel et essentiel pour les fonctions mutantes
dont les clauses `ensures` font référence aux valeurs d'avant appel.
:::

### Types et opérations {#types-and-operations}

Les instantanés reposent sur `Map<Text, Text>` et les postconditions/cadres sur
`Set<Text>`, si bien que les consultations et tests d'appartenance s'exécutent
en temps **O(1) amorti** et l'analyse de cadre en temps
**O(|old_refs| + |modifies|)**.

| Type | Constructeurs et fonctions | Sémantique |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Table pré-état indexée par nom d'emplacement ; la dernière écriture l'emporte ; `Maybe.None` (non suivi) est distinct de `Maybe.Some("")` (chaîne vide suivie) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Référence abstraite vers un emplacement capturé par `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Suit les emplacements lus via `old(...)` et ceux contraints dans l'état post-exécution |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Déclare l'ensemble des emplacements qu'une fonction est autorisée à modifier |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Signale `locations_to_snapshot`, `unconstrained_modifications` (modifiés dans le cadre mais jamais référencés via `old(...)`) et `redundant_old_refs` (référencés via `old(...)` hors du cadre, donc tautologiquement égaux à l'état post-exécution) |

### Exemple : vérifier les obligations de cadre d'un contrat mutant {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Modélise : fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // L'ajout d'un emplacement modifié non contraint déclenche un avertissement
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Bibliothèque standard de tactiques — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` organise les tactiques de preuve intégrées de Verum en
huit sous-modules thématiques et les réexporte tous publiquement afin qu'un
unique `mount core.proof.tactics.*;` mette toute la bibliothèque à portée. Les
définitions de tactiques locales au projet masquent les cogs importés, qui
masquent à leur tour la bibliothèque standard.

### 1. Basique (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Fermetures structurelles sans SMT essayées en premier dans les échelles de décharge :

| Tactique | Comportement |
|---|---|
| `refl()` | Ferme la réflexivité syntaxique (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`) ; ne simplifie pas |
| `assumption()` | Ferme le but à l'aide de l'hypothèse locale correspondante déclarée le plus récemment |
| `trivial()` | Exécute `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Ferme le but avec un terme de preuve fourni explicitement et vérifié structurellement par le noyau |
| `by_axiom(name: Text)` | Recherche et applique un axiome enregistré par son nom, en préservant son attribution de cadre pour les audits |

### 2. Arithmétique (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Ordonnez les tentatives arithmétiques dans les blocs `first { ... }` de la moins
coûteuse (`norm_num` / `omega`) à la plus coûteuse (`nlinarith`) :

| Tactique | Fragment |
|---|---|
| `norm_num()` | Normalisation de littéraux constants (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Arithmétique entière linéaire sans quantificateurs (LIA) sur `Int` avec mise à l'échelle constante |
| `linarith()` | Arithmétique linéaire réelle/rationnelle (LRA) sur `Float` / `Real` |
| `nlinarith()` | Arithmétique polynomiale non linéaire sur les entiers et les réels |
| `ring()` | Normalisation polynomiale d'anneau commutatif (plus rapide que le SMT non linéaire pour les identités d'anneau pures) |
| `field()` | Normalisation de corps admettant la division ; émet des conditions annexes `denominator != 0` |

### 3. Logique (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Tactique | Comportement |
|---|---|
| `intro()` / `intro_as(name: Text)` | Introduit un antécédent d'implication (`P -> Q`) ou un lieur universel (`forall x: T. P(x)`) |
| `split()` | Scinde un but conjonctif `P && Q` en sous-buts `P` et `Q` |
| `left()` / `right()` | Engage vers la branche gauche ou droite d'un but disjonctif `P \|\| Q` |
| `witness(term: Expr)` | Fournit un témoin `t` pour un but existentiel `exists x: T. P(x)` |
| `auto()` | Tactique polyvalente par défaut : `trivial` → `simp` → `intro` → connecteurs structurels → repli `smt` |
| `smt()` | Répartition vers le solveur SMT routée par capacités |
| `blast()` | Recherche en portefeuille parallèle à travers plusieurs tactiques (le premier succès l'emporte) |
| `by_contradiction()` | Preuve classique par l'absurde (nie le but et dérive `False`) |

### 4. Structurelle (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Consomme les principes d'induction et d'analyse de cas dérivés pour les types
sommes inductifs de Verum (`type T is A | B(...)`) :

| Tactique | Comportement |
|---|---|
| `induction(var: Hypothesis)` | Induction structurelle sur `var`, ouvrant un sous-but par constructeur avec des hypothèses d'induction pour les positions récursives |
| `induction_on(measure: Expr)` | Induction bien fondée sur une mesure décroissante `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Analyse de cas non inductive sur les variantes de `var` avec des noms de charge utile frais |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Analyse de cas nommant explicitement chaque charge utile de constructeur |
| `case(prop: Expr)` | Analyse de cas classique sur une proposition (`P` et `¬P`) |
| `cases(var: Hypothesis)` | Raccourci pour `destruct` suivi de la fermeture de chaque branche avec `trivial` / `auto` |

### 5. Réécriture (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Tactique | Comportement |
|---|---|
| `simp()` | Normalise avec l'ensemble actif de simplification jusqu'au point fixe |
| `simp_with(lemmas: List<Expr>)` | Exécute le simplificateur restreint à une liste explicite de lemmes |
| `rewrite(eq: Expr)` | Réécrit les occurrences de `a` en `b` étant donné `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Réécrit les occurrences de `b` en `a` étant donné `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Déplie ou replie une définition annotée `@logic` |
| `change(new_goal: Expr)` | Remplace le but par une expression définitionnellement égale |
| `symm()` | Retourne `a == b` en `b == a` |
| `trans(mid: Expr)` | Scinde `a == c` en `a == mid` et `mid == c` |
| `congr()` | Congruence sur des symboles de tête correspondants (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Combinateurs (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Tactique | Sémantique de surface / programmatique |
|---|---|
| `skip()` / `fail()` | Éléments neutres monoïdaux : `skip` réussit sans modifier l'état ; `fail` échoue toujours |
| `seq(first: Tactic, then: Tactic)` | Composition séquentielle (`first; then`) exécutant `then` sur chaque sous-but produit par `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Essaie `primary` ; en cas d'échec exécute `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Au mieux `try { body }` (équivalent à `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Répétition bornée jusqu'à `count` pas (s'arrête sur échec ou but inchangé) |
| `repeat_until_done(body: Tactic)` | Répétition non bornée s'arrêtant automatiquement lorsque le but cesse de changer |
| `first_of(alternatives: List<Tactic>)` | Essaie les alternatives dans l'ordre et conserve le premier succès |
| `all_goals(body: Tactic)` | Applique `body` indépendamment à chaque sous-but ouvert ; échoue si un sous-but échoue |
| `focus(index: Int, body: Tactic)` | Restreint l'exécution au `index`-ième sous-but |
| `case_focus(label: Text, body: Tactic)` | Cible un sous-but nommé introduit par `intro_as` ou `case` |
| `per_goal_split(branches: List<Tactic>)` | Distribue `branches` un à un sur les sous-buts ouverts (échoue en cas de décalage de nombre) |
| `solve(body: Tactic)` | Garde de décharge totale : exécute `body` et échoue s'il reste un but ouvert |

Lois algébriques des combinateurs appliquées par le simplificateur de tactiques :

- `skip ; t ≡ t` et `t ; skip ≡ t` (élément neutre à gauche et à droite pour la séquence)
- `(t ; u) ; v ≡ t ; (u ; v)` (associativité)
- `fail | t ≡ t` et `t | fail ≡ t` (élément neutre à gauche et à droite pour l'alternance)
- `repeat_n(0, t) ≡ skip` et `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail` dès qu'il reste des buts ouverts

### 7. Raisonnement avant (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Tactique | Comportement |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Prouve un fait intermédiaire `ty` via `proof` et le lie sous `name` dans le contexte d'hypothèses local |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Applique un lemme avec des arguments explicites d'instanciation de types/termes dans l'ordre de déclaration |

### 8. Méta-primitives de tactiques (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Tactique | Comportement |
|---|---|
| `quote(body: Tactic)` | Diffère une expression de tactique sous forme de descripteur manipulable |
| `unquote(handle: Tactic)` | Exécute un descripteur de tactique cité (satisfait la loi structurelle d'aller-retour `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Capture un instantané immuable par valeur de l'expression du but courant pour une répartition selon la forme |
| `hypotheses_intro()` | Capture un instantané par valeur de la liste courante d'hypothèses locales |

### Exemple : combiner chaînage avant et gardes de décharge {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Pont avec le noyau — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` expose des déclarations d'axiomes `@framework`
associées aux répartiteurs algorithmiques du noyau dans `crates/verum_kernel/`
(inspectées via `verum audit --kernel-intrinsics` et
`verum audit --kernel-discharged-axioms`).

:::warning{title="Frontière de confiance"}
Chaque déclaration dans `core.proof.kernel_bridge` est un axiome `@framework`,
et non un corps de preuve Verum autonome. Citer un axiome de pont consigne la
dépendance envers le module noyau Rust correspondant dans le graphe d'audit ;
cela ne construit pas un modèle sémantique concret et ne décharge pas les
prémisses indépendantes d'un théorème.
:::

### Alias de préconditions K-Refine {#k-refine-precondition-aliases}

Quatre alias de types de raffinement élèvent directement les préconditions du
répartiteur du noyau dans les types d'arguments afin que les appels invalides
échouent dès la construction de type selon la règle `K-Refine` du noyau avant
d'atteindre le répartiteur :

| Alias | Définition | Rôle |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Tailles de diagrammes non vides, nombres de fibres et nombres de niveaux témoins |
| `NonNegInt` | `Int{>= 0}` | Niveaux ordinaux positifs ou nuls, indices de troncature et indices d'univers |
| `CatLevelGte1` | `Int{>= 1}` | Niveaux de catégories $(\infty, 1)$ ou supérieurs (p. ex. redressement, factorisation épi-mono) |
| `True` | `Bool{== true}` | Témoins booléens de précondition obligatoires (axiomes de Giraud, Pronk BF1–BF5, conditions SAFT) |

### Ponts paramétrés stricts {#strict-parameterised-bridges}

| Axiome | Paramètres | Routine noyau sous-jacente |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | Règle noyau `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Ponts noyau à zéro argument {#zero-argument-kernel-bridges}

| Famille | Axiomes |
|---|---|
| Yoneda et extensions de Kan | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Fibrations et redressement | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Adjonctions et sous-catégories réflexives | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Équivalences, limites et troncature | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Factorisation, fractions et topos | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Fondations, tactiques et portes d'audit | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## État de conformité {#conformance-status}

| Sous-module | Statut | Suite de conformité et notes |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — ajout/consultation/suppression/vidage/idempotence sur `GoalHash`, `ProofCertificate`, `ProofBundle` |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` et `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — instantané pré-état `ContractsSnapshot` (`None` vs `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` et `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Huit sous-modules standard de tactiques |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — alias porteurs K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`) ; les axiomes `@framework` de pont avec le noyau sont distincts |

## Voir aussi {#see-also}

- **[Vérification → réflexion de raffinement](/fr/docs/verification/refinement-reflection)** — guide utilisateur de la réflexion `@logic`.
- **[Vérification → preuves](/fr/docs/verification/proofs)** — syntaxe des théorèmes et lemmes produisant des certificats de preuve.
- **[Vérification → DSL de tactiques](/fr/docs/verification/tactic-dsl)** — écrire des tactiques et combinateurs personnalisés.
- **[Vérification → contrats](/fr/docs/verification/contracts)** — `requires`, `ensures` et postconditions `old(...)`.
- **[Vérification → noyau de confiance](/fr/docs/verification/trusted-kernel)** — architecture du vérificateur natif de preuves.
- **[Architecture → intégration SMT](/fr/docs/architecture/smt-integration)** — comment le solveur consomme les axiomes réfléchis et les certificats.
- **[Architecture → bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — la section `proof_certificates` d'une archive VBC.
- **[Stdlib → verify](/fr/docs/stdlib/verify)** — niveaux de vérification, politique de tentatives, certificats et inventaires de sûreté.
- **[Stdlib → meta](/fr/docs/stdlib/meta)** — `core.meta.tactic` et métaprogrammation à la compilation.
