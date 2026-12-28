---
sidebar_position: 1
title: Principes d'ingénierie
description: Les principes d'ingénierie qui façonnent chaque décision dans Verum — ne payer que ce que l'on utilise, honnêteté sémantique, clôture sur trois axes, zéro runtime caché et les principes permettant à une source unique d'aller du firmware embarqué aux corpus de théorèmes vérifiés.
locale: "fr"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/fr/docs/foundations/principles"
---

# Principes d'ingénierie {#engineering-principles}

Verum est un langage système polyvalent d'une expressivité maximale. Ses
principes sont énoncés comme des **contraintes** — des lois d'ingénierie
qui tracent une limite nette et produisent des effets concrets sur la
grammaire, le système de types, le modèle mémoire, le runtime et la
chaîne d'outils. Aucun n'est une préférence stylistique. Chacun permet
au langage de s'étendre du firmware embarqué au code applicatif, à
l'ingénierie de sûreté et aux mathématiques pures — à partir de la même
source.

Les principes se composent entre eux. En retirer un modifie le langage ;
en affaiblir un déplace le public. Ils sont présentés dans l'ordre où le
lecteur les rencontre en écrivant du code.

## Démarrage rapide {#quick-start}

Exécutez un petit module qui met côte à côte les principes fondamentaux de Verum — types sémantiques, invariants de raffinement et emprunt sans magie :

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Ne payer que pour ce que l'on utilise {#1-pay-only-for-what-you-use}

La discipline de coût qui définit un langage système est : *que coûte
cette construction lorsque je ne l'utilise pas ?* La réponse de Verum
est **zéro, par construction, à chaque couche**.

- Une fonction sans annotation exécute le même code machine que la
  fonction équivalente en C, Rust ou Zig. Aucune vérification cachée à
  l'exécution, aucune allocation fantôme, aucune mécanique implicite
  d'exceptions, aucune pause de ramasse-miettes.
- Un type de raffinement se compile en obligation à la compilation et
  s'efface à l'exécution. Le runtime ne voit que le type sous-jacent nu.
- Une déclaration de capacités se compile en discipline de vérification
  de types et s'efface à l'exécution. Le binaire ne porte aucune
  métadonnée architecturale sans demande explicite.
- Une clause `using [Logger]` se résout par vérification de types d'ID à
  la compilation ; le coût d'exécution est une unique consultation de
  fournisseur, de l'ordre de quelques nanosecondes.
- Un certificat de preuve est un artefact de compilation ; le runtime ne
  le voit jamais. Promouvoir `@verify(formal)` vers `@verify(certified)`
  change le coût de compilation, pas celui du binaire.

Cette discipline est **essentielle pour l'embarqué**. Un binaire de
microcontrôleur compilé en Verum n'emporte aucun runtime que le
développeur n'ait pas choisi. Les compilations autonomes / `no_std` (sélectionnées via la
configuration de profil cible et `@cfg(feature = "no_std")`, ou
`@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` dans `core/`) retirent
le runtime hôte ; il ne reste que ce que le développeur a importé.
La même discipline s'applique vers le haut : une application compilée en
`@verify(formal)` produit un binaire indiscernable en taille et en forme
de celui compilé en `@verify(runtime)` — la vérification s'est déroulée
à la compilation puis effacée.

**Antipattern :** Les langages qui glissent un coût d'exécution caché
dans une fonctionnalité « sûre par défaut ». Une fonctionnalité
« gratuite » dont le coût apparaît à l'exécution n'est pas gratuite.
Verum rejette toute fonctionnalité dont le coût ne peut être démontré
nul lorsqu'elle n'est pas invoquée.

**Conséquence :** Les trois niveaux de références de Verum, l'échelle de
vérification, la surface d'annotations Architecture-as-Types et le
système de contextes sont explicitement conçus pour que les niveaux
inutilisés ne coûtent rien. Le compilateur refuse toute fonctionnalité
dont le coût d'exécution ne peut être contrôlé par site d'utilisation.

## 2. Honnêteté sémantique {#2-semantic-honesty}

Les noms de types décrivent le **sens**, non **l'implémentation**. Une
liste est `List`. Le texte est `Text`. Une table associative est `Map`.
Une valeur allouée sur le tas est `Heap`. Une valeur partagée à comptage
de références est `Shared`. Aucun de ces noms ne trahit la stratégie
d'implémentation.

La discipline va en profondeur :

- `List<T>` est une liste — les appelants s'appuient sur l'indexation
  ordonnée et l'itération plutôt que sur une disposition mémoire fixe.
- `Map<K, V>` est une table associative — hachage ou arbre restent
  masqués derrière la même surface publique.
- `Heap<T>` signifie « cette valeur vit sur le tas ». Si l'optimiseur
  prouve l'allocation inutile, il l'élide.
- `Shared<T>` signifie « cette valeur a une propriété partagée ». La
  mécanique du comptage de références n'appartient pas au vocabulaire
  utilisateur.

**Antipattern :** `Vec` (vecteur — un choix précis d'implémentation).
`String` (un tampon UTF-8 particulier). `HashMap` (une stratégie de
hachage précise). `Box` (un nom d'allocation sur le tas qui ne se
généralise ni aux allocations uniques embarquées ni aux arènes).

**Conséquence :** La bibliothèque standard de Verum est *interchangeable*
par implémentation. Une cible interdisant le tas peut fournir une `List`
sur arène sans modifier le code utilisateur. Une cible où les tables de
hachage coûtent trop cher peut fournir une `Map` par arbre B sans
changer les sources. Quiconque importe `core.collections.{List, Map}` et
`core.text.Text` (ou utilise les réexports de `core.prelude`) écrit un
code portable sur toutes les cibles prises en charge.

## 3. Clôture sur trois axes — C / V / E {#3-three-axis-closure-c-v-e}

Toute affirmation digne d'être formulée mérite trois questions :

- **Constructive (C) — y a-t-il un témoin ?** Peut-on fournir une
  instance concrète de ce qui est affirmé (une valeur, un terme de
  preuve, un habitant du type) ?
- **Vérifiable (V) — y a-t-il une vérification ?** Existe-t-il une
  procédure effective qui, face à un témoin candidat, décide s'il
  satisfait l'affirmation ?
- **Exécutable (E) — cela s'exécute-t-il ?** Le témoin se réduit-il à du
  code exécutable sur une machine cible ?

Les trois axes sont *indépendants*. Leurs combinaisons produisent des
statuts qualitativement distincts. La taxonomie de cycle de vie de Verum
classe chaque artefact selon sept symboles épistémiques canoniques —
Theorem (`[T]`), Definition (`[D]`), Conditional (`[C]`), Postulate
(`[P]`), Hypothesis (`[H]`), Interpretation (`[I]`) et Retracted (`[✗]`)
— représentés dans `core.architecture.types.Lifecycle` aux côtés des
variantes héritées de planification et d'obsolescence (`Plan` et
`Obsolete`). Le statut appartient à l'interface observable externe de
l'artefact, exposé par les portes d'audit et le système de types, jamais
relégué dans un commentaire.

Voici le **cycle de vie opérationnel** de chaque affirmation :

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Un théorème `[T]` ne peut reposer sur une hypothèse `[H]`. Le
compilateur parcourt le graphe des citations et rejette toute
régression. Promouvoir un statut est une action d'ingénierie explicite.

La discipline des trois axes *n'est pas* propre à Verum. C'est un motif
universel qui organise :

- Les mathématiques (une preuve constructive est C-positive ; une preuve
  d'existence non constructive est C-absente).
- L'ingénierie logicielle (un commentaire TODO est C-absent ; un test de
  propriétés sur des entrées échantillonnées est C-partiel / V-partiel /
  E-positif).
- La documentation (une citation externe est C-externe / V-externe /
  E-triviale).
- L'architecture (un diagramme dessiné à la main est C-partiel /
  V-absent / E-absent ; une annotation typée `@arch_module(...)` est
  C-positive / V-positive / E-triviale).

La contribution de Verum est la *mécanisation* de cette discipline : le
compilateur calcule le statut C/V/E de chaque artefact, l'outillage
l'affiche et les portes d'audit l'appliquent. **Voir
[Architecture-as-Types → vue d'ensemble
CVE](/fr/docs/architecture-types/cve).**

## 4. La vérification est un spectre {#4-verification-is-a-spectrum}

Un langage exigeant des preuves partout s'exclut de l'ingénierie
système. Un langage n'en admettant nulle part s'exclut des domaines
critiques. Verum admet les deux extrémités et chaque niveau
intermédiaire, indexés par un ordinal strictement monotone permettant de
comparer la force de chaque palier.

L'échelle de vérification va des assertions à l'exécution (`runtime`) et
contrôles statiques sur les types (`static`) jusqu'à la vérification
formelle automatisée (`fast`, `formal`, `thorough`, `reliable`,
`complexity_typed`), les tactiques utilisateur et preuves vérifiées par
le noyau (`proof`), l'accord croisé entre plusieurs moteurs avec export
de certificats (`certified`), la cohérence opérationnelle sous ponts
bidirectionnels (`coherent`, `coherent_static`, `coherent_runtime`) et
la synthèse de programmes (`synthesize`). Chaque niveau est **au moins
aussi fort** que tout niveau inférieur — promouvoir une fonction
n'affaiblit jamais une garantie.

La discipline s'applique par fonction, module ou projet. Un prototype
démarre en `runtime`. Une fonctionnalité fusionnée passe en `static` ou
`formal`. Une fonction critique monte en `certified`. Un théorème
central monte en `proof` ou `coherent`. Chaque promotion est un seul
changement d'attribut ; le corps de la fonction ne bouge pas.

**Antipattern :** Une distinction binaire « vérifié » contre « non
vérifié ». Une fonction qui « ne compile pas en mode vérifié » parce que
la vérification est l'usage central du langage. Verum n'a pas de mode
vérifié distinct — la vérification est opt-in par site d'appel, et le
code ordinaire ne paie aucun coût formel sans le demander.

**Conséquence :** Verum convient aussi bien pour un chargeur d'amorçage
de microcontrôleur (sans vérification formelle), un gestionnaire réseau
(types de raffinement sur le parseur), des primitives cryptographiques
(`@verify(formal)` sur le temps constant), un grand livre de paiements
(`@verify(certified)` sur l'invariant de partie double) et un corpus de
théorèmes de recherche (`@verify(proof)` sur tout le module) — *dans le
même projet*. **Voir [Vérification → vérification
graduelle](/fr/docs/verification/gradual-verification).**

## 5. Aucun état caché, aucune dépendance cachée {#5-no-hidden-state-no-hidden-dependencies}

Chaque dépendance est **explicite**. Une fonction ayant besoin d'une
`Database` déclare `using [Database]`. Une fonction ayant besoin d'un
`Logger` déclare `using [Logger]`. Une fonction ayant besoin de l'heure
courante déclare `using [Clock]`. Les appelants fournissent les
fournisseurs correspondants via des instructions `provide` (telles que
`provide Database = prod;` ou `provide Logger = sink in { ... }`) ; rien
n'est injecté implicitement.

La même grammaire `using [...]` pilote **l'injection à l'exécution** et
**la métaprogrammation à la compilation** :

- À l'exécution (`core.context.standard`) : `Database`, `Logger`,
  `Clock`, `FileSystem`, `Config`, `Metrics`, `Auth`, `Cache`, `Tracer`
  — fournisseurs câblés explicitement avec `provide`.
- À la compilation (`core.meta.contexts`) : `TypeInfo`, `AstAccess`,
  `CodeSearch`, `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`,
  `CompileDiag`, `StageInfo` — capacités fournies par le compilateur au
  site d'appel de métaprogrammation.

Une discipline de résolution, un modèle de coût. Le coût à l'exécution
est une consultation de fournisseur (quelques nanosecondes) ; le coût à
l'exécution des contextes de compilation est nul. Aucune variable locale
de thread implicite, aucun état ambiant, aucun singleton global, aucune
variable d'environnement lue implicitement par la bibliothèque standard.

**Antipattern :** Globales cachées (un test « si `LOG_LEVEL` est
définie... » dans un logger), bibliothèque standard patchée en test (un
test réécrivant silencieusement l'horloge système), exceptions
implicites (lancer change le comportement sans modifier la signature).
Verum rejette chacun de ces travers — chaque propriété computationnelle
est suivie à la compilation et chaque dépendance fait partie de la
signature.

**Conséquence :** La refactorisation est mécanique. Déplacer une
fonction dans un autre contexte consiste à vérifier les fournisseurs
exposés par ce contexte ; la signature indique immédiatement si le
déplacement est admissible. Les tests sont mécaniques : ils branchent
exactement les fournisseurs souhaités. Il n'existe pas de bibliothèque
standard « mode test » — chaque cible compile avec la même bibliothèque.

## 6. L'architecture est un type {#6-architecture-is-a-type}

L'intention architecturale — *que peut faire ce module, de quoi
dépend-il, quels invariants préserve-t-il, à quel stade de maturité
est-il, sur quelle fondation métathéorique repose-t-il* — est une
annotation typée que le compilateur vérifie. Huit primitives
(Capability, Boundary, Composition, Lifecycle, Foundation, Tier,
Stratum, Shape) couvrent le vocabulaire ; une annotation
`@arch_module(...)` porte le type architectural complet d'un cog.

Escalade de capacités, violation de frontière, régression de cycle de
vie, dérive de fondation, mélange de niveaux d'exécution, mélange de
registres, rupture d'associativité de composition, régression transitive
de citations — chaque cas produit à la compilation un diagnostic stable
doté d'un code d'erreur fixe résistant aux réécritures de prose. Ce
diagnostic est une sortie structurée exploitable par les outils en aval.

C'est ce principe qui permet à Verum de passer à l'échelle des
**systèmes fédérés** sans perdre la discipline qui le fait exceller sur
une puce embarquée. Une fédération de services, chacun doté de ses
invariants de frontière et de sa surface de capacités, forme un type
architectural validé sur tout le projet. Toute dérive d'annotation se
manifeste comme diagnostic plutôt qu'en incident de production.

**Antipattern :** L'architecture par schémas. Les schémas divergent du
code ; le code est la source de vérité et les diagrammes figent un état
passé. Verum comble l'écart en faisant du diagramme une annotation
typée : il n'y a qu'une source de vérité, et elle est vérifiée.

**Conséquence :** La revue d'un changement architectural devient la
revue d'un simple diff d'annotation. Le compilateur parcourt le graphe.
La chronique d'audit consigne le changement. **Voir
[Architecture-as-Types](/fr/docs/architecture-types).**

## 7. La base de confiance tient en une lecture {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

La promesse de correction de Verum n'est *pas* « le vérificateur
automatisé l'a dit, faites-nous confiance ». La base de confiance est
**explicite, stratifiée et auditable** :

- Un noyau d'amorçage lisible à la main en source Verum — règles
  d'inférence minimales, un fichier par règle, accompagnées de
  l'échafaudage de contexte, de jugement et de sûreté. Un relecteur
  peut le lire de bout en bout sans dépendance externe.
- Un vérificateur minimal de preuves dans la base de confiance réalisant
  un filtrage direct des règles avec substitution explicite, également
  lisible d'une traite.
- Un registre d'audit décomposant l'empreinte métathéorique de chaque
  règle du noyau — axiomes ensemblistes requis, univers de Grothendieck
  nécessaires et citations externes admises.

Un second noyau algorithmique — normalisation par évaluation,
structurellement distinct du premier — s'exécute en parallèle. Les tests
différentiels font échouer l'audit dès que les deux divergent sur un
certificat. Le fuzzing par mutation étend ce contrôle à des certificats
de forme arbitraire hors du catalogue canonique. Un garde-fou
synthétique d'acceptation systématique garantit que le test différentiel
ne reste jamais vide.

Chaque citation externe est enregistrée par un triplet structuré (nom du
cadre, chemin du lemme, chaîne de citation). Citer un axiome non
enregistré est une erreur de compilation. La frontière de confiance est
*énumérable* : `verum audit --framework-axioms` liste chaque hypothèse
externe dont dépend le projet.

**Antipattern :** Une base de confiance trop vaste pour être lue en une
séance. Une frontière « nous faisons confiance à LLVM » mentionnée mais
jamais énumérée. Un système de preuves dont les axiomes cités deviennent
invisibles dans le prélude standard. Verum rejette tout cela — la
frontière de confiance est ce que les relecteurs peuvent auditer, et
l'audit exige l'énumération.

**Conséquence :** Ajouter un nouvel axiome de cadre est une décision
d'ingénierie visible dans la chronique d'audit. Retirer un axiome cité
réduit de manière mesurable la base de confiance. Promouvoir une règle
admise avec reconnaissance de dette vers une règle déchargée par le
cadre constitue une amélioration concrète et attribuable. **Voir
[Architecture → noyau de
confiance](/fr/docs/architecture/trusted-kernel).**

## 8. Source unique, aucune bifurcation de dialectes {#8-single-source-no-fork-between-dialects}

La source d'un projet Verum compile pour l'interpréteur, la cible AOT,
la cible GPU, la cible embarquée, l'audit de vérification, l'export de
preuves et l'extraction de programmes — à partir des mêmes fichiers
`.vr`. Il n'existe ni « dialecte de recherche » face à un « dialecte de
production », ni « mode vérifié » face à un « mode non vérifié », ni
« mode strict » désactivant la moitié du langage.

Les profils restreignent ce que la chaîne d'outils émet (un profil
embarqué retire l'allocateur de tas ; un profil `no_std` retire la
bibliothèque standard), sans altérer le langage source. Une fonction
valide dans le profil bureau compile à l'identique dans le profil
embarqué dès qu'elle n'utilise aucune fonctionnalité exclue par le
profil.

La même discipline régit les niveaux de vérification : `@verify(runtime)`
et `@verify(certified)` sont deux valeurs d'attribut ; le corps de la
fonction reste identique. Promouvoir le niveau de vérification est un
pur changement d'attribut, jamais une réécriture.

**Antipattern :** Les langages scindés en dialectes incompatibles selon
l'axe de vérification ou de cible. Ceux qui imposent un « langage de
spécification » distinct du langage d'implémentation. Ceux dont le
sous-ensemble vérifiable est strictement plus petit et oblige à réécrire
les fonctions à vérifier. Verum les rejette tous.

**Conséquence :** Faire passer une fonction de « livrée sans
vérification » à « livrée avec vérification formelle » revient à élever
l'attribut de vérification et éventuellement ajouter des raffinements.
Le corps ne bouge pas. L'inverse est tout aussi direct : rétrograder une
fonction pour une expérience rapide ne demande qu'un changement
d'attribut.

## 9. Auditable par construction {#9-audit-friendly-by-construction}

Chaque affirmation de Verum est **mécaniquement observable**. Les portes
d'audit produisent du JSON structuré — versionné par schéma, épinglé à
une version du noyau et archivable. Comparez deux rapports entre
versions pour voir exactement l'évolution de la posture de confiance.

Les catégories d'audit sont regroupées par bandes — sûreté du noyau,
typage architectural, citations de cadres, hygiène d'articulation,
export de preuves inter-formats, plans de mécanisation, outillage et un
agrégateur unique rendant un verdict global. Un lot vert constitue un
engagement structuré garantissant que *chaque* affirmation listée a été
vérifiée mécaniquement lors de l'audit.

**Antipattern :** Un « faites-moi confiance, c'est vérifié » sans
artefact structuré. Un badge dont le sens dépend de telle exécution CI.
Un mode de vérification où l'absence d'avertissement vaut succès. Verum
rejette tout cela — un audit vert est un artefact structuré au schéma
stable et comparable.

**Conséquence :** La posture de vérification d'un projet devient un
artefact maintenable. Intégrer un nouveau contributeur inclut la lecture
de la chronique d'audit au lieu d'interroger les anciens sur la « vraie »
frontière de confiance. Les audits de conformité deviennent une
comparaison automatisée de chroniques. **Voir [Architecture-as-Types →
protocole d'audit](/fr/docs/architecture-types/audit-protocol).**

## 10. Une expressivité radicale là où elle se justifie {#10-radical-expressiveness-where-it-earns-its-keep}

Les principes précédents sont des contraintes. Le revers — ce que Verum
*admet* — suit la discipline de « l'expressivité là où elle se justifie ».
Le langage offre :

- **Types de raffinement** intégrés au système de types, pas en couche
  séparée. `Int { self > 0 }` est un type ; les fonctions opérant dessus
  utilisent l'inférence ordinaire ; le moteur de vérification décharge
  les prédicats aux sites d'appel ; le runtime ne voit jamais le
  raffinement.
- **Types dépendants** avec Σ, Π, types d'identité et chemins cubiques.
  Un tableau indexé par sa longueur `[T; n]` (ou une paire dépendante
  `type SizedVec is n: Int, data: [Int; n];`) dont la
  longueur est un entier au niveau des types se compose avec les appels
  génériques ordinaires. Un chemin `Path<A>(a, b)` entre deux valeurs
  constitue une preuve de première classe de leur égalité.
- **Types linéaires et affines** pour les ressources utilisées
  exactement une fois ou au plus une fois. Les attributs de liaison
  `@quantity(0)`, `@quantity(1)` et `@quantity(omega)` sélectionnent les
  quantités sous-structurelles aux côtés des déclarations `affine` sans
  quitter la vérification de types standard.
- **Polymorphisme de rang supérieur** (`fn<R>(...)`) pour les
  abstractions de type transducteur et le code en style CPS.
- **Polymorphisme de lignes** pour les enregistrements typés
  structurellement et les messages ouverts des systèmes distribués.
- **Types inductifs quotients et HITs** pour raisonner sur les classes
  d'équivalence, les monades libres et les structures catégoriques
  supérieures.
- **DSL de tactiques avec métaprogrammation** pour les preuves que le
  moteur automatisé ne peut clore seul. Les tactiques produisent des
  termes du noyau ; le noyau les vérifie ; rien ne sort de la frontière
  de confiance.
- **Évaluation à la compilation** via le même système de contextes que
  le runtime. La métaprogrammation accède aux informations de types, à
  l'AST, à la recherche de code et à la réflexion de schémas.
- **Abaissement GPU** via MLIR pour les charges tensorielles exigeant un
  parallélisme dépassant le SIMD CPU.

Chaque fonctionnalité obéit à la même discipline : ne payer que ce que
l'on utilise, aucun état caché, aucun runtime caché ; la machinerie
s'efface tant qu'elle n'est pas demandée. Un projet sans chemins
cubiques n'embarque aucune machinerie cubique dans son binaire.

## Comment les principes se composent {#how-the-principles-compose}

Les principes forment une discipline unique et cohérente :

- **Ne payer que ce que l'on utilise** + **honnêteté sémantique** → une
  bibliothèque standard interchangeable par cible sans modifier les
  sites d'appel.
- **Clôture sur trois axes** + **l'architecture est un type** → une
  taxonomie de cycle de vie architectural où le statut de chaque cog est
  visible du compilateur et présent dans les rapports d'audit.
- **La vérification est un spectre** + **source unique sans dialectes**
  → passage fluide du prototype au code vérifié sans réécrire les corps.
- **Aucun état caché** + **base de confiance lisible** → une frontière
  de confiance énumérable et vérifiable de bout en bout.
- **Auditable par construction** + **l'architecture est un type** → des
  chroniques d'audit comparables où chaque changement architectural
  laisse une trace.
- **Ne payer que ce que l'on utilise** + **expressivité radicale** → un
  langage doté de types dépendants, chemins cubiques, ressources
  linéaires et métaprogrammation sans surcoût pour le cas simple.

Retirer l'un des dix principes transforme le langage. En affaiblir un
déplace le public. Leur combinaison fait de Verum un langage source
unique couvrant firmware embarqué, code applicatif, ingénierie de
correction et mathématiques pures.

## Pour aller plus loin {#where-to-go-next}

- Le [tour du langage](/fr/docs/getting-started/tour) montre cette
  discipline en pratique.
- [Architecture-as-Types](/fr/docs/architecture-types) montre la
  rencontre à grande échelle de la clôture trois axes et de
  « l'architecture est un type ».
- [Vérification](/fr/docs/category/verification) détaille le spectre de
  bout en bout.
- La [référence grammaticale](/fr/docs/reference/grammar-ebnf) fixe les
  formes syntaxiques.
- Le [protocole d'audit](/fr/docs/architecture-types/audit-protocol)
  opérationnalise l'observabilité mécanique.
