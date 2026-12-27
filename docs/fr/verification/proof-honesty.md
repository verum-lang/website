---
title: "Audit d’honnêteté des preuves"
sidebar_position: 18
description: "Classer les axiomes, théorèmes, lemmes et corollaires de premier niveau selon la forme de leur corps de preuve avec verum audit --proof-honesty."
locale: "fr"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/fr/docs/verification/proof-honesty"
---

# Audit d’honnêteté des preuves {#proof-honesty-audit}

`verum audit --proof-honesty` classe les axiomes, théorèmes, lemmes et
corollaires de premier niveau selon la forme de leur corps de preuve. Il aide
à repérer les corps manquants, les enveloppes superficielles et les dépendances
concentrées. Il ne vérifie pas le typage des termes de preuve signalés et
n’établit pas qu’un énoncé formel exprime fidèlement un théorème source.

Un corps long peut prouver la mauvaise proposition. Un terme d’une seule ligne
peut prouver la bonne. Utilisez les décomptes d’étapes pour organiser la revue.
Le rejeu des certificats est une vérification distincte.

## Audits compagnons {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Drapeau | Indices observés |
|---|---|
| `--proof-honesty` | Genre de déclaration et forme syntaxique du corps de preuve. |
| `--kernel-discharged-axioms` | Annotations intrinsèques, calculs de diagnostic et citations. |
| `--apply-graph` | Dépendances nommées et leur résolution. |
| `--reflection-tower` | Empreintes d’univers déclarées et échantillons finis de réflexion. |
| `--bridge-admits` | Hypothèses passerelles enregistrées et leur provenance. |
| `--framework-soundness` | Métadonnées de citation de cadre et leur classification. |
| `--coord-consistency` | Coordonnées assignées aux déclarations et à leurs dépendances. |

### Des indices, pas une autorité de preuve {#evidence-not-just-a-count}

`--kernel-discharged-axioms` utilise la version 3 du schéma. Il rapporte
`proof_status: "structural_only"`, `discharge_count: 0` et un champ séparé
`citation_count`. Son champ `evidence_breakdown` préserve l’origine des indices :

- `computed` : un calcul de diagnostic a été exécuté ; cela seul ne fournit
  aucun terme de preuve pour le théorème annoté.
- `cited` : une référence a été enregistrée ; son contenu et sa traduction
  formelle n’ont pas été vérifiés par le simple fait de la citer.
- `needs_structural_args` : le répartiteur manque d’entrées structurelles
  nécessaires à son diagnostic.

La commande se termine avec un code de sortie non nul lorsqu’elle rencontre ces
obligations intrinsèques non vérifiées ou des annotations mal formées. Le nom
historique de la commande ne modifie pas ce contrat.

`--apply-graph` rapporte de manière similaire `dependencies_resolved` séparément
de `proof_status`, compte `unverified_theorems`, et fait échouer la porte de
preuve lorsque ces obligations sont présentes. Un nom résolu ne vérifie ni une
application, ni ses arguments, ni ses prémisses.

Le verdict commun du noyau `StructuralOnly` préserve cette frontière lors de
l’agrégation. Voir [Tour de réflexion](./reflection-tower.md) pour la séparation
analogue entre échantillons positifs et décharge de preuve.

## Couverture des preuves de la bibliothèque standard {#standard-library-proof-coverage}

Aucune estimation fiable de la couverture ne s’obtient en comptant les
déclarations `theorem` ou en soustrayant les déclarations `axiom`. Examinez
chaque résultat revendiqué au regard de son énoncé mathématique, de ses objets
quantifiés, de ses hypothèses et de sa preuve effective. Un accesseur de
porteur, une borne numérique, une année de citation ou un marqueur de
déclaration peuvent exprimer des métadonnées utiles sans prouver le théorème
nommé.

Un inventaire de couverture au niveau source doit distinguer un énoncé non
vérifié, un énoncé admis par hypothèse, un jugement vérifié sous des hypothèses
explicites et un jugement vérifié avec une correspondance validée par rapport à
sa source. Conservez les hypothèses et les identités des vérificateurs à
disposition pour chaque résultat accepté.

## Démarrage rapide {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Utilisez le résultat pour sélectionner les déclarations à inspecter. Exécutez
la certification effective des preuves séparément ; cette commande ne
l’effectue pas implicitement.

### Contrat substantiel exécutable {#runnable-substantive-contract}

Écrivez des postconditions non triviales qui relient la sortie à l’entrée afin que le vérificateur d’honnêteté des preuves accepte le théorème sans diagnostic de tautologie :

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Sémantique de classification {#classification-semantics}

| Catégorie | Ce que l’audit a trouvé |
|---|---|
| `axiom-placeholder` | Une déclaration d’axiome, y compris privée. |
| `theorem-admitted` | Un `admit` ou un `sorry` dans le corps, même dans une tactique imbriquée. |
| `theorem-vacuous` | La vérification de contrat a signalé l’énoncé, par exemple parce que la conclusion répète une prémisse. |
| `theorem-no-proof-body` | La déclaration ne possède pas de corps de preuve. |
| `theorem-trivial-true` | Le corps ne contient aucune étape comptée. L’étiquette ne dit rien sur la vérité de la proposition. |
| `theorem-axiom-only` | La seule tête de preuve correspond à une déclaration d’axiome dans le même fichier. Un paramètre du théorème portant le même nom a priorité. |
| `theorem-single-application` | Une seule application avec une autre cible, y compris un nom non résolu. |
| `theorem-single-step` | Une autre étape unique, telle qu’une tactique de solveur ou une hypothèse nue. |
| `theorem-multi-step` | Plus d’une étape comptée. |

Le parcours compte les appels imbriqués et les fermetures dans les termes de
preuve et les expressions `exact`. Il compte `apply` comme une seule tactique,
arguments compris. Il visite les branches même si une exécution particulière
pourrait les ignorer. Une admission a priorité sur toutes les autres
classifications du corps.

La tête constitue un indice syntaxique. L’audit ne peut pas établir vers quelle
déclaration importée un appel est résolu ni quels axiomes un certificat
utilise transitivement. Un paramètre peut fournir une preuve, et une clause
`requires` peut rendre le résultat conditionnel. Ni l’un ni l’autre n’établit
qu’un témoin existe.

## Schéma JSON (v3) {#json-schema-v3}

| Champ | Contenu |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | Fichiers inspectés et fichiers dotés d’un arbre syntaxique exploitable. |
| `parse_errors`, `parse_error_details` | Fichiers que l’inventaire n’a pas pu lire ou analyser, avec le chemin et la raison. |
| `rejected_files`, `source_errors`, `source_error_details` | Fichiers analysés comportant des diagnostics bloquants, le nombre de diagnostics et leurs détails. Les lignes de ces fichiers restent visibles. |
| `totals`, `by_lineage` | Décomptes par catégorie. Les composantes de chemin `msfs` et `diakrisis` définissent les deux groupes de lignée. |
| `rows` | Fichier, nom de déclaration, catégorie, décomptes d’étapes, `parameter_count` et `requires_count`. |

Pour une seule étape nommée, `head` donne le nom et `head_origin` décrit la
déclaration ou le paramètre correspondant. Un nom sans correspondance a pour
origine `unresolved`. Les deux champs valent null lorsqu’il n’y a pas un unique
nom nu. L’indicateur `review_required` met en évidence les corps superficiels
ou manquants, les admissions, les anomalies de contrat et les déclarations
d’axiomes. Une valeur fausse laisse la preuve non vérifiée.

Une vérification de fichier en échec produit un code de sortie non nul même
lorsque l’inventaire JSON contient des lignes. Vérifiez à la fois le code de
sortie et les tableaux de diagnostics avant d’utiliser les décomptes.

## Modèle de porte CI {#ci-gate-pattern}

Un projet peut utiliser l’inventaire pour rejeter les corps de preuve manquants
ou les déclarations d’axiomes inattendues. De tels contrôles imposent l’hygiène
du code source. N’exigez pas davantage d’étapes de preuve comme indicateur de
correction : cela incite à découper un terme en liaisons intermédiaires sans
pertinence.

Pour l’admission des preuves, exigez un énoncé formel correspondant, des
hypothèses explicites et un rejeu réussi du certificat. Ajoutez des contrôles
négatifs qui modifient la conclusion, une prémisse ou une variable liée et
exigez leur rejet. L’inventaire syntaxique et la porte de certificat servent
des objectifs différents.

## Promouvoir `axiom` en `theorem` {#promoting-axiom-to-theorem}

1. Énoncez l’affirmation mathématique d’origine avec toute sa portée et ses hypothèses.
2. Définissez les porteurs et les relations qui donnent un sens formel à ces termes.
3. Construisez un terme de preuve de cet énoncé exact. Toute prémisse restante
   fait partie du théorème conditionnel résultant et doit rester visible.
4. Vérifiez le terme, préservez sa correspondance avec la source et assurez-vous
   que les conclusions modifiées de manière substantielle sont rejetées.

Remplacer une assertion par un accesseur retournant `true`, admettre la
conclusion par hypothèse ou ajouter des étapes `apply` ne mène pas ce processus
à terme. Un théorème abstrait utile peut quantifier sur une interface, mais son
application à un modèle concret exige tout de même d’établir les conditions de
cette interface.

## Protocoles porteurs livrés dans `core.math` {#carrier-protocols-shipped-in-core-math}

Des modules tels que `core.math.s_definable.class_s_s`,
`core.math.absolute_layer`, `core.math.strata` et
`core.math.diakrisis_primitive` fournissent des interfaces de porteurs. Leurs
noms et leurs accesseurs booléens ne certifient pas les résultats mathématiques
correspondants. Par exemple, un champ de profondeur de clôture positif ou nul
n’établit pas l’appartenance à une classe de clôture sémantique sans les
preuves de représentation et de clôture.

## Déclarations `theorem` agrégatrices {#aggregator-theorem-declarations}

Combiner des résultats nommés exige de vérifier les types exacts et les
prémisses de leurs applications. Résoudre chaque dépendance dans un graphe
`apply` est utile, mais ne prouve pas la conclusion agrégée. La même règle
s’applique lorsque certaines dépendances possèdent déjà des certificats natifs
valides : leurs jugements doivent correspondre aux énoncés utilisés par la
preuve agrégée.

## Surfaces associées {#related-surfaces}

- [Export de preuves](./proof-export.md) : formats admis et certification liée à la source.
- [Axiomes de cadre](./framework-axioms.md) : inventaire explicite de confiance.
- [Carte des modules du noyau](./kernel-module-map.md) : vérificateurs et modules de diagnostic.
- [Protocole d’audit](../architecture-types/audit-protocol.md) : indices et comportement de sortie par porte.
