---
sidebar_position: 16
title: "Import depuis des systèmes externes"
description: "Documentation Verum : Import depuis des systèmes externes."
locale: "fr"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/fr/docs/tooling/foreign-import"
---

# `verum foreign-import` — Lire des théorèmes Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` lit un fichier source Coq, Lean 4, Mizar ou Isabelle et
émet un squelette de déclaration Verum `.vr` pour chaque énoncé extrait,
attribué au fichier et à la ligne source d'origine via
`@framework(<tag>, "<source>:<line>")`.

Les squelettes de théorèmes, lemmes et corollaires sont émis avec un corps
substitutif `proof by axiom;`. Vous traduisez ensuite chaque énoncé externe
(préservé en commentaire) en une proposition Verum et remplacez
`proof by axiom;` par une preuve Verum — ou laissez la déclaration admise et
traitez le système externe comme frontière de confiance. Dans les deux cas, la
**chaîne de citation est préservée** : `verum audit --framework-axioms` met en
évidence chaque déclaration attribuée à un système externe dans le corpus.

## Démarrage rapide {#quick-start}

Définissez une structure d’en-tête `@repr(C)` compatible avec l’ABI C comportant des
champs non signés de largeur fixe (`UInt32`) et validez ses valeurs directement en Verum :

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Modèle mental {#mental-model}

Un corpus Verum et un corpus externe décrivent les mêmes théorèmes sous
des angles fondationnels différents. L’importation rend un inventaire de
théorèmes externe **accessible depuis le code source Verum** : un fichier Lean 4
`Mathlib.Algebra.Group.Basic` devient un fichier `.vr` contenant un
squelette de déclaration Verum par théorème Lean extrait, prêt à être (a) traduit
et déchargé par une preuve Verum, ou (b) conservé comme admission attribuée à un
système externe avec Lean comme frontière de confiance explicite.

## Sous-commande {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Balise système `--from` {#from-system-tag}

Noms canoniques, alias acceptés et balises `@framework` émises :

| Canonique | Alias | Extension source | Balise `@framework` émise |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Seuls ces quatre systèmes disposent d'un importateur d'énoncés
(`verum foreign-import` n'importe pas les fichiers sources Agda, Dedukti ni
Metamath).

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
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Modification des déclarations axiom importées"}
Dans la grammaire Verum (`axiom_decl`), une déclaration `axiom` se termine
directement par `;` et n'accepte **pas** de clause `proof by` (seules les
déclarations `theorem`, `lemma` et `corollary` prennent des corps de preuve).
L'émetteur de squelettes actuel ajoute uniformément `proof by axiom;` à toutes
les déclarations émises — y compris aux squelettes `public axiom` — et fait
référence à `@axiom` dans son commentaire d'en-tête généré (Verum ne possède
pas d'attribut `@axiom` ; `axiom` est un mot-clé de déclaration nu). Lors de la
compilation d'un fichier importé contenant des entrées `public axiom`,
supprimez la clause finale `proof by axiom;` afin que chaque `axiom` se termine
par `;`.
:::

Vous traduisez ensuite les énoncés Coq d’origine (préservés sous forme
de commentaires) en propositions Verum et remplacez `proof by axiom;` sur les
théorèmes et lemmes par un corps de tactiques Verum.

### Importer un fichier Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr contient désormais une déclaration
# Verum squelette par élément Mathlib extrait, attribuée via
# @framework(lean_mathlib4, "<source>:<line>").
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

Les importateurs extraient les **énoncés** (type de déclaration, nom, chemin de
portée, ligne source et texte brut de l'énoncé externe) ; les corps de preuve
ne sont pas traduits et sont émis sous forme de substituts `proof by axiom;`
(les éléments `Definition` / `def` étant transformés en squelettes `axiom`
opaques). L'extraction au niveau des énoncés alimente un corpus Verum avec
l'inventaire des théorèmes externes ; la traduction complète des termes de
preuve n'est pas implémentée.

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

## Relation avec `verum export` {#relationship-to-verum-export}

`verum foreign-import` est un **flux d'importation d'énoncés à sens unique**
depuis des fichiers externes Coq, Lean 4, Mizar et Isabelle vers des squelettes
Verum `.vr` :

```text
   source externe                 corpus Verum                    vérification native Verum
   (Coq / Lean 4 /                (squelette .vr avec             (verum verify /
    Mizar / Isabelle)              attribution @framework)         rejeu natif de preuves)
       │                              │                                │
       │  verum foreign-import        │  traduire l'énoncé et          │
       └────────────────────────────► │  remplacer `proof by axiom;` ► │
```

Il ne forme **pas** actuellement une boucle aller-retour bidirectionnelle avec
`verum export`. `verum export` active `typed-ir` et `owl2-fs` et **refuse** les
cibles de preuve externes (`coq`, `lean`, `dedukti`, `agda` et `metamath`) avant
de créer les fichiers de sortie, car la traduction exacte de preuves préservant
les énoncés vers ces cibles n'est pas encore implémentée. Consultez
**[Vérification → export de preuves](/fr/docs/verification/proof-export)** pour
les limites de l'export et
**[Rejeu natif de preuves](/fr/docs/tooling/native-proof-replay)** pour revérifier
nativement les preuves traduites dans Verum.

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
  — limites actuelles de l'export (`verum export` active `typed-ir` et
  `owl2-fs` et refuse les cibles de preuve externes `coq`, `lean`, `dedukti`,
  `agda` et `metamath` avant écriture).
- **[Vérification → axiomes de framework](/fr/docs/verification/framework-axioms)**
  — ce que signifie l’attribution `@framework(...)` et comment les
  surfaces d’audit la consomment.
- **[Générateur auto-paper](/fr/docs/tooling/auto-paper)** — chaque
  théorème importé apparaît dans l’article généré avec son attribution
  au système source.
- **[Vérification → corpus de preuves](/fr/docs/verification/proof-corpora)**
  — conventions au niveau du corpus (organisation des fichiers,
  attribution, hygiène).
