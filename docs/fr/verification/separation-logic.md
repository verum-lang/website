---
sidebar_position: 10
title: "Logique de séparation"
description: "Possession exacte du tas, assertions de séparation prises en charge et frontière entre implication SMT et vérification de programme."
slug: "/fr/docs/verification/separation-logic"
locale: "fr"
canonicalId: "verification/separation-logic"
canonicalSha256: "e8338af9d44f4fb7"
---

# Logique de séparation {#separation-logic}

La logique de séparation décrit ce qu’un programme possède en mémoire. Une
assertion pointe-vers (*points-to*) possède une cellule ; la conjonction
séparante combine des assertions sur des cellules disjointes. Cela rend le
raisonnement local possible : une opération peut préserver une région sans
rapport sans décrire chaque cellule de cette région.

L’encodeur de séparation SMT de Verum vérifie des implications entre assertions
sur le tas. Il ne vérifie pas, à lui seul, l’exécution d’un corps de fonction
et ne produit pas de preuve vérifiée par le noyau. Cette distinction importe
lors du choix des preuves requises pour une garantie de sûreté mémoire.

## Démarrage rapide {#quick-start}

Mutez des champs disjoints de façon exclusive via une unique référence `&mut`
(`swap_slots`) sans aucun conflit d’aliasing :

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Relation avec la bibliothèque standard et les couches de vérification de Verum {#relationship-to-stdlib}

| Couche | Emplacement | Ce qu’elle fournit |
|---|---|---|
| Modèle algébrique de logique de séparation | [`core.logic.separation`](/fr/docs/stdlib/logic) | Types de données Verum purs (`HeapPredicate`, conjonction séparante, modèle de règle de cadre) pour les outils utilisateur et les tests |
| Encodeur d’implication SMT (cette page) | `verum_smt::separation_logic::SepLogicEncoder` | Vérifications automatisées par solveur (`Valid` / `Invalid` / `Unknown`) sur des assertions `PartialHeap` |
| Triplets sur le tas au niveau programme | `verum_verification::separation_logic::verify_triple` | Vérification d’une unique commande explicite sur le tas avec la même algèbre spatiale |
| Acceptation de preuve de confiance | `verum_kernel` | Revérification indépendante par le noyau requise pour les revendications de preuves certifiées |

## Assertions sur le tas {#heap-assertions}

Le dorsal d’implication est `verum_smt::separation_logic::SepLogicEncoder`.
Ses opérations spatiales utilisent l’algèbre partagée
`verum_smt::partial_heap::PartialHeap`. Elle représente un tas partiel à l’aide
d’un tableau de valeurs et d’une carte booléenne d’allocation, tous deux indexés
par des adresses de 64 bits. Les valeurs sont des mots de 64 bits. Seules les
cellules allouées appartiennent au tas.

La notation ci-dessous décrit la logique, et non une syntaxe Verum exécutable.

| Assertion | Signification |
|---|---|
| `emp` | Le domaine possédé est vide. |
| `x ↦ v` | Le domaine possédé contient exactement `x`, dont la valeur est `v`. |
| `P ∗ Q` | L’ensemble du domaine possédé se scinde en deux parties disjointes satisfaisant `P` et `Q`. |
| `P ∧ Q`, `P ∨ Q` | Conjonction ou disjonction ordinaire sur le même tas. |
| `pure(b)` | Une proposition booléenne indépendante de la possession du tas. Elle n’exige pas un tas vide. |
| `∃x. P`, `∀x. P` | Quantification sur des valeurs de mots, avec liaison lexicale et masquage (*shadowing*). |
| `P −∗ Q` | Toute extension disjointe satisfaisant `P` fait que le tas combiné satisfait `Q`. |
| Prédicat nommé | Une relation opaque de son nom, de tous ses arguments et du tas possédé. Elle ne peut pas inspecter des valeurs non possédées. |

Par exemple, `x ↦ a ∗ y ↦ b` exige des adresses distinctes et possède exactement
deux cellules. Elle n’implique pas `x ↦ a` : cette conclusion abandonnerait la
seconde cellule possédée. En revanche, `P ∗ emp` et `emp ∗ P` ont le même sens
que `P`. Les témoins de partition sont locaux à chaque assertion, y compris les
assertions dans la conclusion.

Les variables libres répétées conservent leur identité tout au long d’une
obligation. Les variables liées masquent une variable externe uniquement à
l’intérieur du corps de leur quantificateur. Les prédicats nommés n’ont aucune
définition implicite : supposer un prédicat n’établit pas un nom différent, des
arguments différents ou une forme particulière.

## Expressions scalaires et dispositions non prises en charge {#scalar-expressions-and-unsupported-layouts}

L’encodeur accepte la logique booléenne, l’égalité sur mots et les
comparaisons signées, ainsi que l’addition, la soustraction, la multiplication
et la négation sur mots. L’arithmétique s’effectue modulo la taille du mot de
64 bits. Les littéraux entiers doivent tenir dans l’intervalle signé sur
64 bits et être sans suffixe ou explicitement `i64`. D’autres largeurs, des
suffixes non signés, des suffixes d’unité, des appels arbitraires et des
formes d’expression non prises en charge produisent une erreur d’encodage.
Une variable ne peut pas être à la fois un booléen et un mot dans la même
obligation. Il s’agit de la sémantique de l’encodeur, et non d’une garantie de
traduction pour des types sources arbitraires ou une arithmétique vérifiée.

Le cas de base d’un segment de liste vide exige des extrémités égales et un tas
vide. Les segments de liste non vides, les arbres, les blocs et les segments
de tableau manquent d’une définition exacte de disposition/domaine dans cet
encodeur et sont rejetés. Augmenter un budget de dépliage ne fournit pas cette
définition manquante. Atteindre une limite de travail ne remplace jamais une
assertion inachevée par `true`.

## Résultats et preuves {#results-and-evidence}

`verify_entailment` demande si l’antécédent et la conclusion niée peuvent être
satisfaits ensemble :

| Résultat | Interprétation |
|---|---|
| `Valid` | Le solveur a trouvé la condition de contre-exemple encodée insatisfaisable. |
| `Invalid` | Le solveur a trouvé un contre-exemple à l’implication encodée. |
| `Unknown` | Le solveur n’a pas pu décider, y compris par dépassement de délai ou prise en charge incomplète de la théorie. |
| Erreur d’encodage | L’assertion utilise une sémantique que l’encodeur ne peut pas représenter. |

L’API explicite d’interprétation d’AST dans `verum_smt::separation_recognizer`
projette les erreurs d’encodage sur `Unknown`. Elle ne résout pas les
déclarations sources. Un résultat du solveur constitue une indication à propos
des assertions encodées. La certification par le noyau exige en outre une
preuve de la même proposition que celle vérifiée par le noyau.

## Commandes explicites sur le tas {#explicit-heap-commands}

L’API de compatibilité Rust `verum_verification::separation_logic::verify_triple`
et sa variante diagnostique adossée au solveur vérifient une unique commande
explicite sur le tas avec la même algèbre spatiale. Ce frontal utilise des
adresses et des valeurs entières mathématiques. Il ne les convertit pas
silencieusement en mots machine modulaires et n’établit pas de correspondance
avec un corps de fonction Verum arbitraire.

Une écriture met à jour la valeur adressée et préserve les autres cellules. Une
lecture affecte la valeur sélectionnée à sa destination après évaluation de
l’adresse ; une libération retire cette cellule du domaine possédé. Chaque
opération doit établir la possession, même lorsque la postcondition est `true`.
L’allocation exige une adresse disponible, préserve les cellules occupées et
vérifie la postcondition pour chaque choix frais. L’épuisement ne peut pas
faire passer l’obligation de manière triviale.

Les termes scalaires pris en charge sont les littéraux et variables entiers,
l’addition, la soustraction, la multiplication, la négation, la valeur absolue
et les conditionnelles sur des comparaisons entières prises en charge. Les
quantificateurs spatiaux lient des entiers lexicalement. Les champs nécessitent
une disposition déclarée ; les valeurs de tas structurées et booléennes
nécessitent une représentation explicite. L’API rejette ces interprétations
manquantes et les formules pures non prises en charge. L’incertitude du
solveur demeure une erreur. Les anciens utilitaires symboliques de génération
de formules ne sont pas couverts par cette voie de vérification de commandes.

## Intégration au source et raisonnement local {#source-integration-and-local-reasoning}

Les théorèmes sources et la traduction SMT générique conservent les appels de
fonctions sous leur forme déclarée. Des noms tels que `emp` et `points_to` ne
confèrent aucune autorité logique particulière. Le vérificateur de théorèmes
contrôle la proposition effective et son corps de preuve ; faire correspondre
des préconditions et des postconditions ne peut pas se substituer à cette
proposition ni contourner une tactique en échec.

Le compilateur retourne un `ProofSummary` contenant le but élaboré, les
hypothèses initiales et le type d’indice : hypothèse, décharge par tactique ou
admission explicite. Ces métadonnées ne sont pas un certificat du noyau.
L’élaboration liée aux déclarations des prédicats spatiaux et une chaîne de
preuve source-vers-noyau spécifique à la séparation ne sont pas encore
implémentées. N’utilisez l’API explicite d’assertions SMT qu’avec son
interprétation documentée.

Les porteurs `HeapPredicate` et `HoareTriple` dans `core/logic/separation.vr`
et `verum_kernel::separation_logic` décrivent des assertions et des triplets.
Leur existence n’établit pas une élaboration sans perte de charges utiles
textuelles, une vérification du corps ou un rejeu de preuves. Un texte opaque
n’est pas un modèle de tas exécutable.

La règle de cadrage (*frame rule*) préserve une région du tas sans rapport
lorsqu’une opération ne peut pas la modifier. Appliquer cette règle à de vrais
programmes exige des empreintes de possession complètes et les accès mémoire
effectifs de l’opération. Les utilitaires d’empreinte existants n’établissent
pas encore cela pour des dispositions arbitraires ou des prédicats nommés. Le
cadrage automatique général et les preuves sur des régions de tableaux ne
doivent pas être tenus pour acquis à partir du support de base de l’implication
décrit ici.

Pour les contrats de programme ordinaires, commencez par [Contrats](./contracts.md).
Pour les preuves de vérification et leur frontière de confiance, voir [Noyau de confiance](./trusted-kernel.md).
