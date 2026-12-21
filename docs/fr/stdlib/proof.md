---
sidebar_position: 2
title: proof
description: "Paquets de code porteur de preuve (Proof-Carrying Code) et réflexion de raffinement — chaque type public."
status: regression-only
locale: "fr"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/fr/docs/stdlib/proof"
---

# `core.proof` — Infrastructure de preuve {#core-proof-proof-infrastructure}

Prise en charge à l’exécution pour le stockage de paquets de preuves, la réflexion
de raffinement, les combinateurs de tactiques et le pont avec le noyau de preuve.
Ces conteneurs conservent des artefacts ; construire un paquet ou attacher
`@verify(certified)` ne vaut pas acceptation logique. Le vérificateur portable et l’élaborateur
de source à portée sont distincts de ces porteurs d’exécution ; voir le
[profil de vérification](../verification/knowledge-systems.md).

L’ancien modèle `core.verify.kernel_v0` de la bibliothèque est également distinct du vérificateur
natif. Ses routines inachevées de substitution/réduction ne doivent pas être interprétées
comme une implémentation vérifiée ni comme une preuve de sûreté du noyau de production.

| Fichier | Contenu |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, opérations sur les paquets |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, validation et rendu SMT-LIB |
| `kernel_bridge.vr` | Primitives de traduction de termes de preuve de l’AST vers le noyau |
| `tactics/` | Combinateurs de tactiques, tactiques par défaut et enregistrement de tactiques personnalisées |
| `contracts_old.vr` | Utilitaires de contrats pour les instantanés `old(...)` |

---

## Code porteur de preuve — `pcc.vr` {#proof-carrying-code-pcc-vr}

Le paquet de preuves à la Necula : un module VBC (Verum Bytecode) peut embarquer des certificats
pour les buts SMT déchargés lors de sa compilation, afin que les consommateurs en aval
puissent revérifier les preuves sans invoquer tout le compilateur.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 du but SMT-LIB

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // but SMT-LIB mis en forme
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // terme de preuve natif du solveur (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Des statistiques cumulées sont accessibles directement sur le paquet via
`b.metadata.certificate_count` et `b.metadata.total_duration_ms` :
`empty_bundle` les initialise à zéro, `bundle_add` les met à jour de façon
idempotente en cas de collision de hachage de but (en remplaçant l’entrée
précédente et en ajustant `total_duration_ms` selon l’écart sans recompter
`certificate_count`), `bundle_remove` décrémente les deux compteurs lorsqu’une
empreinte est présente, et `bundle_clear` réinitialise toutes les entrées tout
en conservant `compiler_version` et `source_path`. `GoalHash` et
`ProofCertificate` implémentent `PartialEq`, `Eq`, `Display` et `Debug`
(`GoalHash` implémente également `Hash` et `Clone`). Pour combiner deux paquets,
repliez `bundle_add` sur les entrées de la table `certificates` du second paquet.

### Exemple {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### Intégration dans VBC {#embedding-into-vbc}

`verum_vbc` sérialise un `ProofBundle` dans la section `proof_certificates`
de l’archive VBC lorsque `@verify(certified)` est actif.
Un consommateur peut :

- **faire confiance** au certificat et ignorer la vérification ;
- **revérifier** hors ligne en réinjectant `cert.goal_text` + `cert.proof_object`
  dans le `solver` nommé ;
- **rejeter** si le paquet est manquant ou invalide.

---

## Réflexion de raffinement — `reflection.vr` {#refinement-reflection-reflection-vr}

Permet à des prédicats purs définis par l’utilisateur d’apparaître comme définitions dans le solveur
SMT. La **porte de sûreté** impose que seules les fonctions pures,
à expression unique et closes soient réfléchissables — les autres sont
laissées non interprétées par le
compilateur.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` vérifie l’égalité de longueur entre paramètres et sortes et
rejette les identifiants ou sortes SMT-LIB non sûrs (en renvoyant `Maybe.None`
au lieu de paniquer sur des entrées non fiables).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Une fonction est réfléchissable si et seulement si les trois conditions sont vérifiées. Motifs
d’échec typiques : appels d’E/S, récursion non structurelle sans
mesure décroissante, variables libres capturées depuis l’environnement.

### Rendu SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` émet `(declare-fun NAME (S₁ … Sₙ) S)` — une
  déclaration de fonction non interprétée.
- `to_smtlib_axiom` émet `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — ou `(assert (= (NAME) BODY))` pour
  les fonctions nullaires. Une équation quantifiée universellement plutôt
  qu’une définition récursive, afin que le solveur reste dans des
  fragments du premier ordre sans nécessiter la prise en charge de `define-fun-rec`.

### Exemple {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Le compilateur génère la ReflectedFunction équivalente :
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// La forme axiomatique est ce que voit le solveur :
let ax = to_smtlib_axiom(r);
```

Désormais `Sorted<Int> is List<Int> { is_sorted(self) }` est un type de raffinement
utilisable, avec `is_sorted` comme prédicat nommé que le solveur SMT peut
déplier à la demande.

---

## Références croisées {#cross-references}

- **[Vérification → réflexion de raffinement](/fr/docs/verification/refinement-reflection)** — surface utilisateur.
- **[Vérification → preuves](/fr/docs/verification/proofs)** — DSL de théorèmes / lemmes produisant ces certificats.
- **[Architecture → intégration SMT](/fr/docs/architecture/smt-integration)** — comment le solveur consomme ces types.
- **[Architecture → bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — la section `proof_certificates` d’une archive VBC.
