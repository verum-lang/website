---
sidebar_position: 16
title: "Import depuis des systèmes externes"
description: "Documentation Verum : Import depuis des systèmes externes."
locale: "fr"
canonicalId: "tooling/foreign-import"
canonicalSha256: "f0fa73c56dc9f6be"
slug: "/fr/docs/tooling/foreign-import"
---

# `verum foreign-import` — Lire des théorèmes Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` est l’**inverse de l’export multi-format**.
Il lit un fichier source Coq / Lean4 / Mizar / Isabelle et émet un
squelette Verum `.vr` contenant une déclaration à corps `@axiom` par
théorème importé, attribuée à la source d’origine via
`@framework(<system>, "<source>:<line>")`.

L’utilisateur ou la tactique LLM remplit ensuite le corps de la preuve
avec des tactiques Verum, ou conserve `@axiom` et traite le système
externe comme frontière de confiance. Dans les deux cas, la **chaîne de
citation est préservée** : `verum audit --framework-axioms` met en
évidence chaque théorème attribué à un système externe dans le corpus.

## Modèle mental {#mental-model}

Un corpus Verum et un corpus externe décrivent les mêmes théorèmes sous
des angles fondationnels différents. L’importation rend le corpus externe
**accessible depuis le code source Verum** : un fichier Lean4
`Mathlib.Algebra.Group.Basic` devient un fichier `.vr` contenant un
squelette de théorème Verum par théorème Lean, prêt à être (a) déchargé
par une tactique Verum, ou (b) admis via `@axiom` tout en conservant
Lean comme frontière de confiance.

## Sous-commande {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Balise système `--from` {#from-system-tag}

Noms canoniques et alias :

| Canonique | Alias | Extension source |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| Format | Sortie |
|---|---|
| `skeleton` (par défaut) | Une source `.vr` complète prête à être copiée dans votre projet. |
| `json` | Charge utile structurée pour l’outillage — chaque théorème importé est listé avec `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Décompte lisible et liste des noms. |

### `--out` {#out}

Sans `--out`, la sortie est envoyée sur stdout. Avec `--out <PATH>`, elle
est écrite sur disque.

## Exemples {#examples}

### Importer un fichier Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Vous traduisez ensuite les énoncés Coq d’origine (préservés sous forme
de commentaires) en propositions Verum et remplacez `proof by axiom` par
un corps de tactiques Verum.

### Importer un fichier Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr contient désormais une déclaration Verum
# à corps `@axiom` par théorème Mathlib, attribuée aux numéros de ligne
# d’origine.
```

### Sortie JSON pour l’outillage {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Sortie résumée {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Contrat d’extraction par système {#per-system-extraction-contract}

Les importateurs V0 extraient les **énoncés** (signature + proposition) ;
les corps de preuve sont admis en `@axiom`. L’extraction au niveau des
énoncés suffit pour peupler un corpus Verum avec l’inventaire des
théorèmes externes ; la traduction complète des termes de preuve fait
l’objet d’une étape ultérieure.

### Coq {#coq}

Reconnaît les mots-clés de premier niveau `Theorem` / `Lemma` /
`Corollary` / `Axiom` / `Definition`. L’énoncé s’étend du `:` après
le nom jusqu’au `.` final (le terminateur d’énoncé de Coq). Les
commentaires `(* ... *)` sont supprimés avant l’extraction.

### Lean 4 {#lean-4}

Reconnaît `theorem` / `lemma` / `axiom` / `def`. L’énoncé s’étend du
`:` après le nom jusqu’à `:=` (le séparateur de preuve). S’arrête en fin
de ligne s’il n’y a pas de `:=` (axiomes). Les commentaires de ligne
`-- ...` sont supprimés avant l’extraction.

### Mizar {#mizar}

Reconnaît `theorem` / `definition`. L’énoncé s’étend jusqu’au `;`
suivant (le terminateur d’énoncé de Mizar). Les commentaires de ligne
`:: ...` sont supprimés avant l’extraction.

### Isabelle/HOL {#isabelle-hol}

Reconnaît `theorem` / `lemma` / `axiomatization`. L’énoncé s’étend
jusqu’au mot-clé `proof` / `by` / `apply` suivant (où commence le corps
de la preuve). Les commentaires de bloc `(* ... *)` sont supprimés
avant l’extraction.

## Contrat de validation — `verum foreign-import` {#validation-contract}

| Règle | Erreur |
|---|---|
| `--from` absent de la liste canonique / des alias | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` différent de `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Le fichier source n’existe pas | Erreur d’E/S signalée sur stderr, code de sortie non nul. |

## Enveloppe de reproductibilité {#reproducibility-envelope}

L’attribution `@framework(<system>, "<source>:<line>")` est conservée
jusque dans le pipeline d’audit de Verum : `verum audit --framework-axioms`
liste chaque théorème importé regroupé par système source, afin que les
relecteurs voient exactement quels théorèmes Verum délègue à quelle
fondation externe. Combiné avec le générateur auto-paper, vos artefacts
publiés citent la source du système externe comme une frontière de
confiance de premier plan.

## Reproductibilité bidirectionnelle {#bidirectional-reproducibility}

Conjointement avec `verum export`, cette commande boucle la boucle
indépendante des fondations :

```text
   source externe                 corpus Verum                   cible externe
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  corps de preuve côté Verum
                                      │  (ou conservé en @axiom)
```

Un théorème prouvé en Verum peut être exporté vers Lean ; un théorème
prouvé en Lean peut être importé dans Verum et (re)prouvé par le noyau
de Verum. Tout désaccord à n’importe quelle étape révèle un bogue
quelque part dans la chaîne — la **vérification de cohérence
inter-systèmes** utilise l’identité aller-retour pour débusquer les
bogues dans le noyau de l’un ou l’autre système.

## Utilisation en CI {#ci-usage}

```bash
# Import quotidien de Mathlib : récupérer la dernière version de Mathlib,
# régénérer les squelettes d’axiomes Verum, exécuter `verum audit --framework-axioms`
# pour voir le delta par rapport à l’import de la veille.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Références croisées {#cross-references}

- **[Vérification → export de preuves](/fr/docs/verification/proof-export)**
  — la direction inverse (Verum → externe).
- **[Vérification → axiomes de framework](/fr/docs/verification/framework-axioms)**
  — ce que signifie l’attribution `@framework(...)` et comment les
  surfaces d’audit la consomment.
- **[Générateur auto-paper](/fr/docs/tooling/auto-paper)** — chaque
  théorème importé apparaît dans l’article généré avec son attribution
  au système source.
- **[Vérification → corpus de preuves](/fr/docs/verification/proof-corpora)**
  — conventions au niveau du corpus (organisation des fichiers,
  attribution, hygiène).
