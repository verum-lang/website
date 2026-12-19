---
sidebar_position: 1
title: Principes d’ingénierie
description: "Les principes d’ingénierie qui guident chaque décision dans Verum : paiement à l’usage, honnêteté sémantique, clôture sur trois axes, absence d’environnement d’exécution caché et principes permettant à une même source de couvrir du micrologiciel embarqué aux corpus de théorèmes vérifiés."
locale: "fr"
canonicalId: "foundations/principles"
canonicalSha256: "ef29d40bbe8675e8"
slug: "/fr/docs/foundations/principles"
---

# Principes d’ingénierie {#engineering-principles}

Verum est un langage système polyvalent à expressivité maximale.
Ses principes sont formulés comme des **contraintes** — des lois
d’ingénierie qui tracent une frontière et produisent une conséquence
concrète dans la grammaire, le système de types, le modèle mémoire,
l’environnement d’exécution et la chaîne d’outils. Aucun d’entre eux
n’est une préférence stylistique. Chacun permet au langage de passer
à l’échelle du micrologiciel embarqué au code applicatif, à
l’ingénierie de sûreté et aux mathématiques pures — le tout à partir
de la même source.

Les principes se composent entre eux. En retirer un seul change le
langage ; en affaiblir un seul déplace le public cible. Ils sont
présentés ici dans l’ordre où un lecteur les rencontre en écrivant
du code.

## 1. Ne payer que pour ce que vous utilisez {#1-pay-only-for-what-you-use}

La discipline de coût qui définit un langage système est : *que coûte
cette construction lorsque je ne l’utilise pas ?* La réponse de Verum
est **zéro, par construction, à chaque couche**.

- Une fonction sans annotations exécute le même code machine que la
  fonction C / Rust / Zig équivalente. Il n’y a ni contrôle caché à
  l’exécution, ni allocation fantôme, ni machinerie implicite
  d’exceptions, ni pause de ramasse-miettes.
- Un type de raffinement se compile en obligation à la compilation et
  s’efface à l’exécution. L’environnement d’exécution ne voit que le
  type sous-jacent nu.
- Une déclaration de capacité se compile en discipline du vérificateur
  de types et s’efface à l’exécution. Le binaire ne transporte aucune
  métadonnée architecturale, sauf choix explicite.
- Une clause `using [Logger]` se résout via une injection de
  dépendances vérifiée par les types à la compilation ; le coût à
  l’exécution est une recherche de fournisseur, de l’ordre de
  quelques nanosecondes.
- Un certificat de preuve est un artefact de compilation ;
  l’exécution ne le voit jamais. Passer de `@verify(formal)` à
  `@verify(certified)` modifie le coût de la compilation, jamais
  celui du binaire.

Cette discipline est **structurante pour l’embarqué**. Un binaire
pour microcontrôleur compilé avec Verum ne transporte aucun
environnement d’exécution que le développeur n’ait écrit. Le profil
`@no_std` retire même la bibliothèque standard ; il ne reste que ce
que le développeur a importé. La même discipline monte en gamme : une
application de longue durée compilée en `@verify(formal)` produit un
binaire indiscernable, en taille et en forme, de la même application
compilée en `@verify(runtime)` — le travail de vérification a eu lieu
à la compilation puis s’est effacé.

**Anti-motif :** les langages qui dissimulent un coût à l’exécution
dans une fonctionnalité « sûre par défaut ». Une fonctionnalité
« gratuite » dont le coût apparaît à l’exécution du binaire n’est pas
gratuite. Verum rejette les fonctionnalités dont on ne peut démontrer
le coût nul lorsqu’elles ne sont pas explicitement invoquées.

**Conséquence :** les trois niveaux de références de Verum, l’échelle
de vérification, la surface d’annotation de l’architecture en tant que
types et le système de contextes sont tous explicitement conçus pour
que les niveaux inutilisés ne coûtent rien. Le compilateur ne peut
accepter une fonctionnalité dont le coût à l’exécution ne peut être
maîtrisé par site d’utilisation.

## 2. Honnêteté sémantique {#2-semantic-honesty}

Les noms de types décrivent le **sens**, et non l’**implémentation**.
Une liste est un `List`. Du texte est un `Text`. Une table
d’association est un `Map`. Une valeur allouée sur le tas est un
`Heap`. Une valeur partagée à comptage de références est un `Shared`.
Aucun de ces noms ne divulgue la stratégie d’implémentation.

La discipline va loin :

- `List<T>` est une liste — l’implémentation peut être un tampon
  contigu, une corde par blocs ou un arbre B, selon les passes
  d’optimisation insérées. Le code utilisateur ne dépend jamais de la
  représentation.
- `Map<K, V>` est une table d’association — table de hachage, arbre B,
  hachage Robin Hood, le tout masqué derrière la même surface.
- `Heap<T>` signifie « cette valeur vit sur le tas ». Si l’optimiseur
  prouve que l’allocation sur le tas est inutile, il l’élide.
- `Shared<T>` signifie « cette valeur possède une propriété partagée ».
  La mécanique de comptage de références ne fait pas partie du
  vocabulaire de l’utilisateur.

**Anti-motif :** `Vec` (vecteur — un choix d’implémentation
spécifique). `String` (un tampon d’octets UTF-8 spécifique). `HashMap`
(une stratégie de hachage spécifique). `Box` (un nom spécifique pour
l’allocation sur le tas qui ne se généralise ni aux motifs à
allocation unique en embarqué ni aux contextes à arènes).

**Conséquence :** la bibliothèque standard de Verum est
*interchangeable* par implémentation. Une cible où l’allocation sur le
tas est interdite peut fournir un `List` adossé à une arène sans
modifier le code utilisateur. Une cible où les tables de hachage sont
trop coûteuses peut fournir un `Map` adossé à un arbre B sans
changement dans les sources. Un utilisateur qui importe
`core.collections.{List, Map, Text}` écrit un code qui s’exécute sur
toute cible prise en charge par la bibliothèque standard.

## 3. Clôture sur trois axes — C / V / E {#3-three-axis-closure-c-v-e}

Pour toute assertion digne d’intérêt, il convient de poser trois
questions :

- **Constructive (C) — existe-t-il un témoin ?** Quelqu’un peut-il
  vous remettre une instance de ce qui est affirmé (une valeur, un
  terme de preuve, un habitant du type) ?
- **Vérifiable (V) — existe-t-il un contrôle ?** Existe-t-il une
  procédure effective qui, étant donné un témoin candidat, décide
  s’il satisfait l’assertion ?
- **Exécutable (E) — s’exécute-t-elle ?** Le témoin se réduit-il en
  code exécutable sur une machine cible ?

Les trois axes sont *indépendants*. Leurs différentes combinaisons
produisent des statuts qualitativement distincts. La taxonomie du
cycle de vie de Verum utilise ces trois axes pour attribuer à chaque
artefact de la base de code l’un des sept statuts canoniques —
`Theorem`, `Definition`, `Conditional`, `Postulate`, `Hypothesis`,
`Interpretation`, `Retracted`. Le statut fait partie de l’interface
observable de l’artefact, exposé via les jalons d’audit et le système
de types, et n’est jamais relégué à un commentaire.

Voici le **cycle de vie opérationnel** de chaque assertion :

```text
Hypothèse → Postulat / Conditionnel → Théorème
   [H]          [P]   /   [C]            [T]
```

Un Théorème `[T]` ne peut reposer sur une Hypothèse `[H]`. Le
compilateur parcourt le graphe de citations et rejette toute
régression. Promouvoir un statut est une action d’ingénierie
explicite.

La discipline des trois axes n’est *pas* spécifique à Verum. C’est un
motif universel qui organise :

- Les mathématiques (une preuve constructive est C-positive ; une
  preuve d’existence non constructive est C-absente).
- Le génie logiciel (un commentaire TODO est C-absent ; un test par
  propriétés qui passe 1000 entrées est C-partiel / V-partiel /
  E-positif).
- La documentation (une citation d’une source externe est C-externe /
  V-externe / E-triviale).
- L’architecture (un schéma dessiné à la main est C-partiel /
  V-absent / E-absent ; une annotation typée `@arch_module(...)` est
  C-positive / V-positive / E-triviale).

L’apport de Verum est la *mécanisation* de cette discipline : le statut
C/V/E de chaque artefact est calculé par le compilateur, remonté par
l’outillage et contraignant dans les jalons d’audit. **Voir
[L’architecture en tant que types → vue d’ensemble
CVE](/fr/docs/architecture-types/cve).**

## 4. La vérification est un spectre {#4-verification-is-a-spectrum}

Un langage qui exige des preuves partout s’exclut par son coût du
domaine de l’ingénierie systèmes. Un langage qui n’admet de preuves
nulle part s’exclut du domaine des systèmes critiques. Verum admet les
deux extrémités et chaque niveau intermédiaire, indexé par un ordinal
strictement monotone afin que la force de chaque niveau soit
comparable.

L’échelle de vérification va des assertions à l’exécution aux contrôles
statiques au niveau des types, au SMT à un seul solveur, au SMT en
portfolio, aux tactiques fournies par l’utilisateur avec revérification
par le noyau, aux spécifications obligatoires (`decreases` /
`invariant` / `frame`), à l’accord contre-validé de plusieurs solveurs,
à l’exportation de certificats avec revérification par le noyau, à la
cohérence opérationnelle sous ponts bidirectionnels et à la synthèse.
Chaque niveau est **au moins aussi fort** que tout niveau plus faible —
promouvoir une fonction n’affaiblit jamais une garantie.

La discipline s’applique par fonction, par module ou par projet. Un
prototype démarre en `runtime`. Une fonctionnalité intégrée monte en
`static` ou `formal`. Une fonction critique pour la sûreté monte en
`certified`. Un théorème central pour la correction du projet monte en
`proof` ou `coherent`. Chaque promotion se résume au changement d’un
attribut ; le corps de la fonction ne bouge pas.

**Anti-motif :** une distinction binaire « vérifié » ou « non
vérifié ». Une fonction qui « ne compile pas en mode vérifié » parce
que la vérification constitue le cas d’usage central du langage. Verum
n’a pas de mode vérifié — la vérification est activable à la demande
par site d’appel, et la valeur par défaut sans annotation est celle
sur laquelle vit la majorité des utilisateurs.

**Conséquence :** Verum est à l’aise comme langage d’implémentation
d’un chargeur d’amorçage sur microcontrôleur (zéro vérification), d’un
gestionnaire réseau (types de raffinement sur l’analyseur syntaxique),
de primitives cryptographiques (`@verify(formal)` sur les propriétés
en temps constant), d’un grand livre de paiements
(`@verify(certified)` sur l’invariant de comptabilité en partie
double) et d’un corpus de théorèmes de recherche (`@verify(proof)` sur
tout le module) — *dans le même projet*. **Voir [Vérification →
vérification graduelle](/fr/docs/verification/gradual-verification).**

## 5. Aucun état caché, aucun effet caché {#5-no-hidden-state-no-hidden-effects}

Chaque dépendance est **explicite**. Une fonction qui a besoin d’une
`Database` déclare `using [Database]`. Une fonction qui a besoin d’un
`Logger` déclare `using [Logger]`. Une fonction qui a besoin de
l’heure courante déclare `using [Clock]`. Les appelants doivent fournir
des fournisseurs correspondants via un bloc `provide { ... }` ; rien
n’est injecté implicitement.

La même grammaire `using [...]` pilote l’**injection de dépendances à
l’exécution** et la **métaprogrammation à la compilation** :

- À l’exécution : `Database`, `Logger`, `Clock`, `FileSystem`, `Random`
  — des fournisseurs câblés à la racine de l’application.
- À la compilation : `TypeInfo`, `AstAccess`, `CodeSearch`, `Schema`,
  `DepGraph`, `Hygiene` — des fournisseurs câblés au site d’appel de
  la métaprogrammation.

Une seule discipline de résolution, un seul modèle de coût. Le coût à
l’exécution est une recherche de fournisseur (quelques
nanosecondes) ; le coût à la compilation est nul. Il n’y a ni
variables locales de fil d’exécution implicites, ni état ambiant, ni
singletons globaux, ni variables d’environnement lues implicitement par
la bibliothèque standard.

**Anti-motif :** les variables globales cachées (un test « si
`LOG_LEVEL` est défini... » à l’intérieur d’un journaliseur), une
bibliothèque standard modifiée dynamiquement (un test qui réécrit
silencieusement l’horloge système), des exceptions implicites (lever
une exception modifie la signature d’une fonction sans changer sa
déclaration). Verum rejette chacun de ces travers — tout effet qu’une
fonction produit fait partie de son type, toute dépendance fait partie
de sa signature.

**Conséquence :** la refactorisation est mécanique. Déplacer une
fonction vers un autre contexte revient à vérifier quels fournisseurs
le nouveau contexte expose ; la signature de la fonction vous indique
si le déplacement est admissible. Les tests sont mécaniques : le test
câble les fournisseurs qu’il souhaite. Il n’existe pas de bibliothèque
standard « mode test » — chaque cible compile avec la même
bibliothèque standard.

## 6. L’architecture est un type {#6-architecture-is-a-type}

L’intention architecturale — *ce que ce module peut faire, ce dont il
dépend, quels invariants il préserve, à quel stade de maturité il se
trouve, sur quel fondement métathéorique il repose* — est une
annotation typée que le compilateur fait respecter. Huit primitives
(`Capability`, `Boundary`, `Composition`, `Lifecycle`, `Foundation`,
`Tier`, `Stratum`, `Shape`) couvrent le vocabulaire ; une annotation
`@arch_module(...)` porte le type architectural complet d’un `cog`.

Escalade de capacité, violation de frontière, régression de cycle de
vie, dérive de fondement, mélange de niveaux, mélange de registres,
rupture d’associativité de composition, régression transitive de
citation — chacun donne lieu à un diagnostic stable émis à la
compilation, doté d’un code d’erreur stable qui survit aux
réécritures textuelles. Le diagnostic est une sortie structurée que
les outils en aval peuvent exploiter.

C’est ce principe qui permet à Verum de passer à l’échelle des
**systèmes fédérés** sans perdre la discipline qui le fait fonctionner
sur une puce embarquée unique. Une fédération de services, chacun avec
ses propres invariants de frontière et sa surface de capacités, est un
type architectural que le compilateur valide à l’échelle du projet.
Une dérive dans l’annotation d’un service quelconque remonte comme un
diagnostic, et non comme un incident en production.

**Anti-motif :** l’architecture par schémas. Les schémas dérivent par
rapport au code ; le code est la source de vérité, et les schémas
documentent un état historique. Verum comble le fossé entre schéma et
code en faisant du schéma une annotation typée : il n’y a qu’une
seule source de vérité, et elle est vérifiée.

**Conséquence :** la revue de code d’un changement architectural
devient la revue d’un seul diff d’annotation. Le compilateur effectue
le parcours du graphe. La chronique d’audit enregistre la
modification. **Voir [L’architecture en tant que
types](/fr/docs/architecture-types).**

## 7. La base de confiance tient en une seule lecture {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

La garantie de correction de Verum n’est *pas* « le solveur SMT l’a
dit, faites-nous confiance ». La base de confiance est **explicite,
stratifiée et auditable** :

- Un noyau d’amorçage lisible à la main en source Verum — des règles
  d’inférence minimales, organisées à raison d’un fichier par règle,
  accompagnées du contexte, des jugements et de l’échafaudage de
  sûreté. Un relecteur peut le lire de bout en bout sans dépendances
  externes.
- Un vérificateur de preuves minimal de la base de confiance,
  effectuant une mise en correspondance directe des règles avec
  substitution explicite. Un relecteur peut également le lire de bout
  en bout.
- Un registre d’audit décomposant l’empreinte métathéorique de chaque
  règle du noyau — sur quels axiomes de la théorie des ensembles elle
  repose, quels univers de Grothendieck elle requiert, quelles
  citations externes elle admet.

Un second noyau algorithmique — par normalisation par évaluation,
structurellement distinct du premier — s’exécute en parallèle. Le test
différentiel fait échouer l’audit dès que les deux noyaux divergent
sur un certificat quelconque. Le fuzzing par mutation étend le
contrôle différentiel à des certificats de forme arbitraire que le
répertoire canonique ne couvre pas. Une sonde synthétique de vivacité
« accepte toujours » garantit que le contrôle différentiel ne devient
jamais vide.

Chaque citation externe est enregistrée avec un triplet structuré
(nom du cadre, chemin du lemme, chaîne de citation). Citer un axiome
non enregistré provoque une erreur de compilation. La frontière de
confiance est *énumérable* : `verum audit --framework-axioms` liste
chaque hypothèse externe dont dépend le projet.

**Anti-motif :** une base de confiance trop volumineuse pour être lue
d’une traite. Une frontière « nous faisons confiance à LLVM »
documentée mais non énumérée. Un système de preuves dont les axiomes
cités deviennent invisibles parce qu’ils appartiennent au prélude de
la bibliothèque standard. Verum rejette tout cela — la frontière de
confiance est ce que les relecteurs peuvent auditer, et l’audit exige
l’énumération.

**Conséquence :** ajouter un nouvel axiome de cadre est une décision
d’ingénierie structurante visible dans la chronique d’audit. Retirer
un axiome cité est une réduction mesurable de la base de confiance.
Promouvoir une règle admise avec reconnaissance de dette vers une
règle déchargée par le cadre constitue une amélioration concrète et
attribuable. **Voir [Vérification → noyau de
confiance](/fr/docs/verification/trusted-kernel).**

## 8. Une source unique, aucune bifurcation entre dialectes {#8-single-source-no-fork-between-dialects}

Les sources d’un projet Verum se compilent pour l’interpréteur, la
cible AOT, la cible GPU, la cible embarquée, l’audit de vérification,
l’exportation de preuves et l’extraction de programmes — le tout à
partir des mêmes fichiers `.vr`. Il n’existe ni « dialecte de
recherche » face à un « dialecte de production », ni « mode vérifié »
face à un « mode non vérifié », ni « mode strict » qui désactive la
moitié du langage.

Les profils restreignent ce que la chaîne d’outils émet (un profil
embarqué supprime la dépendance à l’allocateur de tas ; un profil
`@no_std` retire la bibliothèque standard), mais ils ne modifient pas
le langage source. Une fonction qui fonctionne dans le profil poste de
travail se compile à l’identique dans le profil embarqué si elle ne
dépend pas d’une fonctionnalité restreinte par le profil.

La même discipline s’applique aux niveaux de vérification :
`@verify(runtime)` et `@verify(certified)` sont deux valeurs
d’attribut ; le corps de la fonction est identique. Promouvoir un
niveau de vérification est un pur changement d’attribut, et non une
réécriture.

**Anti-motif :** les langages qui bifurquent en dialectes
incompatibles selon l’axe de vérification ou la cible matérielle. Les
langages qui exigent un « langage de spécification » distinct à côté
du langage d’implémentation. Les langages où le sous-ensemble vérifié
est strictement plus petit que le langage d’implémentation et impose
une réimplémentation lorsqu’une fonction passe à la vérification.
Verum rejette chacun de ces schémas.

**Conséquence :** faire passer une fonction de « livrée sans
vérification » à « livrée avec vérification formelle » revient à une
promotion de niveau de vérification, éventuellement assortie d’une
déclaration de type de raffinement. Le corps de la fonction ne bouge
pas. Il en va de même en sens inverse — rétrograder une fonction (un
prototype de recherche qui redevient une expérimentation rapide) se
résume au changement d’un seul attribut.

## 9. Auditable par construction {#9-audit-friendly-by-construction}

Chaque assertion formulée par Verum est **mécaniquement observable**.
Les jalons d’audit émettent du JSON structuré — versionné par schéma,
épinglé à une version de noyau, adapté à l’archivage. Comparez deux
rapports d’une version à l’autre pour voir exactement ce qui a changé
dans la posture de confiance du projet.

Les catégories d’audit sont organisées par bandes — sûreté du noyau,
typage architectural, citations de cadres, hygiène d’articulation,
exportation de preuves multiformat, feuilles de route de mécanisation,
outillage — et un agrégateur de lot unique produit un verdict
structurant à l’échelle du projet. Un lot vert constitue un engagement
structuré attestant que *chaque* assertion listée est mécaniquement
vérifiée au moment de l’audit.

**Anti-motif :** une assertion « faites-moi confiance, c’est
vérifié » qu’aucun artefact structuré n’étaye. Un badge de statut
dont le sens dépend de l’exécution CI qui l’a produit. Un mode de
vérification dont l’absence d’avertissements est interprétée comme un
succès. Verum rejette tout cela — un audit vert est un artefact
structuré doté d’un schéma stable et d’une forme comparable par diff.

**Conséquence :** la posture de vérification d’un projet est un
artefact maintenable. L’intégration d’un nouveau contributeur inclut la
lecture de la chronique d’audit, et non l’interrogatoire des
ingénieurs seniors sur la « vraie » frontière de confiance du projet.
Les audits de conformité deviennent une opération automatisée de
comparaison de chroniques. **Voir [L’architecture en tant que types →
protocole d’audit](/fr/docs/architecture-types/audit-protocol).**

## 10. Expressivité radicale là où elle se justifie {#10-radical-expressiveness-where-it-earns-its-keep}

Les principes précédents sont des contraintes. Le revers — ce que
Verum *admet* — s’articule autour de la discipline de « l’expressivité
là où elle se justifie ». Le langage admet :

- **Les types de raffinement** au sein du système de types, et non
  comme une couche séparée. `Int { self > 0 }` est un type ; les
  fonctions qui l’utilisent passent par l’inférence de types normale ;
  la couche SMT décharge les prédicats aux sites d’utilisation ;
  l’exécution ne voit jamais le raffinement.
- **Les types dépendants** avec Σ, Π, types d’identité et chemins
  cubiques. Un `Vec<T, n: Int>` dont la longueur est un entier au
  niveau des types se compose avec les sites d’appel normaux de
  fonctions génériques. Un chemin `Path<A>(a, b)` entre deux valeurs
  est une preuve de première classe de leur égalité.
- **Les types linéaires et affines** pour les ressources qui doivent
  être utilisées exactement une fois ou au plus une fois. L’attribut
  `@quantity(0|1|omega)` sur une liaison sélectionne la quantité
  substructurale sans quitter la discipline standard de vérification
  des types.
- **Le polymorphisme de rang supérieur** (`fn<R>(...)`) pour les
  abstractions de type transducteur et le code en style de passage de
  continuations (CPS).
- **Le polymorphisme de rangées** pour les enregistrements à typage
  structurel et les types de messages ouverts qu’utilisent les cadres
  de systèmes distribués.
- **Les types inductifs quotients et HIT** pour raisonner sur les
  classes d’équivalence, les monades libres et les structures
  catégoriques supérieures.
- **Un DSL de tactiques avec métaprogrammation** pour les preuves que
  la couche SMT ne peut clore. Les tactiques produisent des termes du
  noyau ; le noyau les vérifie ; rien ne s’échappe de la frontière de
  confiance.
- **L’évaluation à la compilation** via le même système de contextes
  que celui utilisé à l’exécution. La métaprogrammation a accès aux
  informations de types, à l’AST, à la recherche dans le code et à la
  réflexion de schémas.
- **L’abaissement GPU** via MLIR pour les calculs tensoriels
  nécessitant un parallélisme au-delà de ce que fournit la couche SIMD
  du processeur.

Chaque fonctionnalité est régie par la même discipline que le reste du
langage : paiement à l’usage, aucun état caché, aucun environnement
d’exécution caché, la machinerie s’efface à moins que vous ne la
demandiez explicitement. Un projet qui n’a pas besoin des chemins
cubiques ne voit aucune machinerie de chemins cubiques dans son binaire
compilé.

## Comment les principes se composent {#how-the-principles-compose}

Les principes se composent en une discipline unique et cohérente :

- **Paiement à l’usage** + **honnêteté sémantique** → une
  bibliothèque standard dont l’implémentation est interchangeable selon
  la cible sans modifier les sites d’appel.
- **Clôture sur trois axes** + **l’architecture est un type** → une
  taxonomie du cycle de vie architectural où le statut de chaque `cog`
  est visible par le compilateur et remonté dans les rapports d’audit.
- **La vérification est un spectre** + **source unique sans
  dialectes** → migration fluide du prototype vers le code vérifié
  sans réécrire les corps de fonctions.
- **Aucun état caché** + **base de confiance assez petite pour être
  lue** → une frontière de confiance énumérable et vérifiable de bout
  en bout.
- **Auditable** + **l’architecture est un type** → chroniques d’audit
  comparables par diff où chaque changement architectural laisse une
  trace.
- **Paiement à l’usage** + **expressivité radicale** → un langage qui
  admet types dépendants, chemins cubiques, ressources linéaires et
  métaprogrammation sans en imposer le coût au cas simple.

Retirer l’un quelconque de ces dix principes change le langage. En
affaiblir l’un quelconque déplace le public cible. Leur combinaison est
ce qui fait de Verum un langage source unique couvrant le
micrologiciel embarqué, le code applicatif, l’ingénierie de sûreté et
les mathématiques pures.

## Où aller ensuite {#where-to-go-next}

- Le [tour du langage](/fr/docs/getting-started/tour) montre cette
  discipline en code.
- [L’architecture en tant que types](/fr/docs/architecture-types) est
  l’endroit où la clôture sur trois axes et le principe
  « l’architecture est un type » se rencontrent à grande échelle.
- [Vérification](/fr/docs/category/verification) est l’endroit où le
  spectre est réalisé de bout en bout.
- La [référence de la grammaire](/fr/docs/reference/grammar-ebnf) est
  l’endroit où les formes de surface sont figées.
- Le [protocole d’audit](/fr/docs/architecture-types/audit-protocol)
  est l’endroit où l’observabilité mécanique est mise en œuvre.
