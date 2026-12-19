---
sidebar_position: 4
title: "Composition — algèbre de composition des cogs"
description: "La primitive Composition : comment les cogs se composent, les lois de conservation et la discipline de composes_with."
slug: "/fr/docs/architecture-types/primitives/composition"
locale: "fr"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "4b4a72fa535e8623"
---

# Composition — algèbre de composition des cogs {#composition-cog-composition-algebra}

Une **composition** dans ATS-V est la relation entre deux cogs dans
laquelle l'un monte (importe / utilise) l'autre. La primitive
Composition est la plus simple des huit — elle apparaît comme un
champ unique sur `Shape` :

```verum
public composes_with: List<Text>,    // noms des cogs avec lesquels ce cog peut se composer
```

Derrière ce champ simple se cache une *algèbre* de la composition :
quels cogs peuvent légalement se composer avec quels autres, ce qui
circule à travers la composition et quelles lois de conservation la
composition satisfait.

## 1. Le champ composes_with {#1-the-composeswith-field}

Chaque cog déclare l'ensemble des cogs avec lesquels il *se compose
légalement* :

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Trois régimes sémantiques :

- **`composes_with: ["a", "b", "c"]`** — liste d'autorisation
  explicite. Le cog ne peut importer que depuis `a`, `b`, `c`
  (transitivement, via les réexportations).
- **`composes_with: []`** — liste vide explicite. Le cog *ne peut
  pas* entrer dans une composition avec un autre cog. Utilisé pour
  les cogs qui sont des binaires finaux ou des feuilles
  intentionnellement isolées.
- **champ omis** — valeur par défaut permissive. Les importations
  sont autorisées sous réserve des vérifications de capacité et de
  frontière (`Boundary`).

L'asymétrie : un `[]` explicite signifie « je refuse que l'on se
compose avec moi » ; une liste d'autorisation explicite signifie
« je refuse de me composer avec des cogs absents de la liste ».
Ensemble, ils forment un filtre d'admissibilité précis.

## 2. Le graphe de composition {#2-the-composition-graph}

À l'échelle du projet, les déclarations `composes_with` induisent un
graphe orienté : une arête va du cog A vers le cog B si la liste
d'autorisation de A contient B (ou si A omet le champ et que les
vérifications de capacité et de frontière admettent l'importation).

Ce graphe constitue le *squelette architectural* du projet. Trois
propriétés sont déterminantes :

1. **Acyclicité.** Le graphe doit être un DAG. Un cycle déclenche
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003).
2. **Clôture par conservation des capacités.** Si A se compose avec
   B, alors l'ensemble effectif de capacités de A acquiert
   (transitivement) les capacités exposées par B — à moins que A ne
   les encapsule explicitement. Voir
   [la primitive Capability](./capability.md#3-capability-conservation-across-composition).
3. **Clôture par ordre sur le cycle de vie.** Si A se compose avec
   B et que le `Lifecycle` de A a le rang R, alors le `Lifecycle` de
   B doit avoir un rang ≥ R. Voir
   [la primitive Lifecycle](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Ces trois clôtures forment l'*algèbre de composition*.

## 3. Les quatre mouvements canoniques de composition {#3-the-four-canonical-composition-moves}

L'[analyseur d'adjonctions](../adjunctions.md) reconnaît quatre
mouvements sur le graphe de composition :

| Mouvement | Effet sur le graphe |
|-----------|---------------------|
| **Inline** | Supprimer un nœud ; fusionner les arêtes entrantes/sortantes dans l'appelant. |
| **Extract** | Scinder un nœud en deux ; redistribuer les arêtes. |
| **Compose** | Fusionner deux nœuds adjacents en un seul ; combiner leurs `Shape`. |
| **Decompose** | Scinder un nœud le long d'une jointure ; produire deux nœuds dotés de `Shape` distinctes. |

Chaque mouvement dispose d'un manifeste de préservation/gain
documenté dans [adjonctions](../adjunctions.md).

## 4. Flux de capacités inter-cogs {#4-cross-cog-capability-flow}

Lorsque le cog A se compose avec le cog B, le système de types
architectural impose le flux de données suivant :

```text
   B expose :    [Cap1, Cap2, Cap3]
   B requiert :  [Cap_x]
                    │
                    │ A "composes_with B"
                    ▼
   Vue effective de A :
     - Peut exercer Cap1, Cap2, Cap3 via B (contribue transitivement à A.exposes)
     - Doit satisfaire Cap_x à l'exécution (A doit la fournir ou la requérir transitivement)
```

La liste `requires` effective de A s'agrandit de `B.requires`. La
liste `exposes` effective de A s'agrandit de `B.exposes`, *sauf si* A
encapsule la capacité — c'est-à-dire confine son usage dans du code
privé afin que la surface publique de A ne laisse pas la capacité
s'échapper.

[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)
et [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
vérifient conjointement que les capacités *déclarées* de A reflètent
fidèlement ses capacités effectives.

## 5. La loi d'associativité {#5-the-associativity-law}

La composition architecturale doit être **associative** :

```text
   (A ∘ B) ∘ C   ≡   A ∘ (B ∘ C)
```

Deux compositions des mêmes cogs parenthésées différemment doivent
produire des `Shape` équivalentes. Cela vaut trivialement pour les
compositions écrites à la main ; la loi devient structurante pour les
compositions *générées par macros*, où une macro `@derive(...)`
pourrait injecter des dépendances synthétiques sensibles au
parenthésage.

La loi d'associativité est appliquée par l'axiome de décharge du
noyau
[`kernel_arch_composition_associative`](../operationalisation.md)
déclaré dans `core.architecture.composition`. Le harnais proptest du
noyau, dans le module de composition architecturale du noyau,
échantillonne des triplets de `Shape` valides et asserte
repliement à gauche ≡ repliement à droite sur tout l'espace d'entrée.
Une violation ne correspond pas à un code AP-NNN distinct dans le
catalogue canonique à 40 motifs (AP-001..AP-040) — elle remonte
directement comme un échec de broche de sûreté (*soundness-pin*) du
moteur.

## 6. L'élément neutre {#6-the-identity-element}

L'algèbre de composition possède un élément neutre : un cog qui
se compose avec n'importe quoi *à vide* — déclarant une `Shape` avec
`exposes` vide, `requires` vide et `composes_with: ["*"]`. Un tel cog
n'ajoute aucun contenu architectural ; se composer avec lui laisse
la `Shape` environnante inchangée.

En pratique, l'élément neutre est rarement déclaré explicitement. Il
est utile comme *test unitaire* — pour confirmer que le vérificateur
de types architectural traite correctement l'identité.
L'[analyseur d'adjonctions](../adjunctions.md) vérifie la loi
d'identité dans le cadre de son manifeste de préservation.

## 7. Composition de paquets de cogs vs composition dans l'arborescence source {#7-cog-package-composition-vs-source-tree-composition}

Le champ `composes_with` est fondé sur le *nom du cog*, et non sur le
chemin de fichier. Les mêmes règles compositionnelles s'appliquent,
que le cog composé réside :

- dans la même arborescence source (cog local) ;
- dans une dépendance d'espace de travail (cog frère) ;
- dans un paquet de cog récupéré depuis un registre (cog distant).

Le vérificateur de types architectural parcourt le graphe des noms
de cogs indépendamment de leur emplacement physique. Cela rend
l'algèbre de composition invariante par refactorisation (déplacement
de cogs entre fichiers, paquets ou dépôts).

## 8. La discipline de composition transitive {#8-the-transitive-composition-discipline}

Une question subtile : *si A se compose avec B, et que B se compose
avec C, A se compose-t-il avec C ?*

La réponse dépend de la discipline `Boundary` de B. Si la surface
publique de B réexporte le contenu de C, alors A se compose
*transitivement* avec C. Si B *encapsule* C — en n'exposant que sa
propre surface publique — alors A ne se compose pas avec C au sens
architectural ; il n'y a pas d'arête entre A et C.

Les emplacements `messages_in` / `messages_out` de la primitive
`Boundary` rendent ce transit explicite : une réexportation apparaît
dans `messages_out` de B, tandis qu'une dépendance encapsulée n'y
apparaît pas.

## 9. composes_with et cycle de vie CVE {#9-composeswith-and-cve-lifecycle}

La déclaration `composes_with` *est* une citation au sens de
[CVE](../cve/overview.md). Un cog qui se compose avec B *cite* le
contenu de B comme élément structurant pour lui-même. Trois
conséquences en découlent :

1. **Ordre sur le cycle de vie** — le rang `Lifecycle` de B doit être
   ≥ à celui de A (sinon `AP-009 LifecycleRegression`).
2. **Compatibilité de fondation** — la `Foundation` de B doit se
   composer avec celle de A (sinon `AP-005 FoundationDrift`).
3. **Admissibilité de strate** — si B mentionne du contenu de strate
   supérieure, A doit s'y adapter ou recourir à un pont.

L'algèbre de composition n'est donc *pas* un monoïde libre — elle est
contrainte par les règles d'admissibilité propres à chaque axe.

## 10. Le moteur opérationnel — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

La discussion ci-dessus couvre la surface *déclarative* — le champ
`composes_with`, les règles d'admissibilité, les lois de
conservation. ATS-V fournit également la surface *opérationnelle* sous
la forme d'un cog distinct côté Verum,
`core.architecture.composition`, qui reflète le module
`verum_kernel::arch_composition` côté noyau.

La surface opérationnelle expose :

```verum
public type CompositionResult is
    | Composed(Shape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool
public fn composition_result_tag(r: CompositionResult) -> Text
public fn composition_result_violation_count(r: CompositionResult) -> Int

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool
@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool
```

Le moteur est invoqué à la phase 6.5 d'ATS-V par le marcheur
inter-modules (`verify_composition_chain` dans
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Pour chaque paire `(A, B)` où le graphe de cogs monte B depuis A, le
moteur évalue les cinq règles de composition — flux de capacités,
compatibilité de fondation, compatibilité de niveau, admissibilité de
strate, absence de cycle — et retourne soit une `Shape` fusionnée,
soit une liste de violations structurées portant les codes RFC du
catalogue canonique à 40 motifs (AP-001..AP-040).

La broche d'associativité `kernel_arch_composition_associative`
décharge la règle `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` dès que le triplet est
compatible deux à deux. Le harnais proptest côté noyau échantillonne
des triplets de `Shape` valides et asserte repliement à gauche ≡
repliement à droite sur tout l'espace d'entrée.

## 11. Références croisées {#11-cross-references}

- [Primitive Capability](./capability.md) — ce qui circule à travers
  la composition.
- [Primitive Lifecycle](./lifecycle.md) — la discipline de rang que la
  composition doit respecter.
- [Primitive Foundation](./foundation.md) — le profil métathéorique
  que la composition doit respecter.
- [Primitive Stratum](./stratum.md) — la strate MSFS que la
  composition doit respecter.
- [Primitive Boundary](./boundary.md) — la discipline du trafic aux
  frontières, là où s'opère le transit de la composition.
- [Shape](./shape.md) — le porteur agrégé.
- [Adjonctions](../adjunctions.md) — les quatre mouvements canoniques
  sur le graphe de composition.
- [Surface d'opérationnalisation](../operationalisation.md) — catalogue
  complet des auxiliaires à données pures et des broches de sûreté.
- [Tests de broches croisées](../cross-side-pin.md) — discipline
  d'alignement.
- [Anti-motif AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Anti-motif AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Anti-motif AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Anti-motif AP-018 MissingHandoff](../anti-patterns/articulation.md).
