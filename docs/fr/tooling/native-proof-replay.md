---
sidebar_position: 21
title: Rejeu de preuves natif
description: "Documentation Verum : Rejeu de preuves natif."
locale: "fr"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/fr/docs/tooling/native-proof-replay"
---

# Rejeu de preuves natif {#native-proof-replay}

`verum_proof` est l’implémentation portable du vérificateur de termes natif de Verum. Le
noyau du compilateur réexporte cette implémentation, de sorte que les intégrations
embarquées et les consommateurs du compilateur utilisent les mêmes règles. Le paquet ne
nécessite ni le compilateur, ni LLVM, ni un solveur SMT.

## Démarrage rapide {#quick-start}

Exécutez l’équivalent Verum exécutable du jugement d’identité polymorphe vérifié par `verum_proof` sous le profil `verum-native/1` :

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Jugement exact {#exact-judgment}

Le profil `verum-native/1` admet un jugement clos `term : statement`. Ses termes prennent
en charge les fonctions dépendantes, les paires dépendantes, les univers et les types
identité avec élimination. Les variables utilisent des indices de de Bruijn. Les variables
d’univers nommées sont des paramètres formels ; aucun axiome de terme arbitraire n’est
importé depuis les métadonnées.

Un jugement contient un `statement` fourni indépendamment ainsi qu’un `certificate`
comportant `term`, `claimed_type` et des `metadata` inertes. Le `statement` doit
correspondre exactement au type revendiqué décodé. Le vérificateur par substitution et le
vérificateur par normalisation par évaluation doivent tous deux accepter. La vérification
inclut la bonne formation du type revendiqué, et pas uniquement la comparaison avec le
type inféré.

Cet exemple complet prouve que chaque type du premier univers possède une fonction
identité :

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Enregistrez-le sous le nom `identity.json`, puis exécutez depuis l’arborescence source de
Verum :

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

Le processus émet un rapport JSON unique. Un rapport réussi comporte
`outcome: "accepted"`, `accepted: true`, `diagnostic: null`, le profil logique et une
identité dérivée des sources exactes de vérification. Les rapports consignent également
les limites d’admission sélectionnées et, pour le rejeu isolé, la politique de processus
demandée ainsi que les plafonds système installés. En cas d’échec, le code de sortie est
non nul. L’identité du vérificateur favorise la reproductibilité ; ce n’est ni une
signature numérique ni une preuve de la correction du vérificateur.

## Égalité définitionnelle {#definitional-equality}

Pour une fonction dépendante, la conversion compare les deux membres sur le même argument
lié frais. Par exemple, si `g c` est une fonction, alors `λx. g ((λy. c) x) x` et `g c`
sont définitionnellement égaux. L’application interne se réduit à `c`. La remplacer par
`x` préserve une dépendance réelle, de sorte que la réflexivité seule ne peut établir
cette égalité pour un `g` quelconque. Le profil intensionnel admet la première égalité par
réflexivité.

Les paramètres d’univers parcourent indépendamment les entiers naturels. Deux expressions
de niveau sont égales exactement lorsque chaque affectation leur donne la même valeur. Par
exemple, `max(u, u + 1)` égale `u + 1`. Les expressions `max(u, v)` et `u` diffèrent
lorsque `v > u`. Les décalages compacts conservent leur valeur mathématique au passage de
la frontière d’entier sur le fil.

## Extensionnalité fonctionnelle {#function-extensionality}

Le profil distinct `verum-native-funext/1` ajoute l’extensionnalité des fonctions
dépendantes. Un terme `FunExt` fournit `function_type`, `lhs`, `rhs` et `pointwise`. Pour
un type fonction Π(x : A). B(x), le vérificateur exige que les deux fonctions aient ce
type ainsi qu’une preuve de Id(B(x), lhs(x), rhs(x)) pour tout x. Il produit alors
Id(Π(x : A). B(x), lhs, rhs). Les domaines arbitraires et les familles de codomaines
dépendantes sont pris en charge ; tester un nombre fini d’entrées ne peut fournir cette
prémisse.

Le vérificateur doit sélectionner explicitement le fondement, et le jugement doit nommer
ce profil exact :

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

Les appelants embarqués sélectionnent `Foundation::FunctionExtensionality` via
`process::replay_with_foundation`. Les API par défaut de rejeu et de certificat restent
intensionnelles. Les métadonnées et un nom de profil soumis ne peuvent pas activer ce
principe supplémentaire à eux seuls. Un rapport réussi consigne le profil sélectionné.

Les preuves d’extensionnalité restent opaques : elles ne se réduisent pas à la
réflexivité, même pour des extrémités identiques. La règle n’ajoute ni réflexion d’égalité
ni non-pertinence des preuves. Les deux algorithmes natifs et le vérificateur Lean
indépendant valident la prémisse dépendante. La formulation Lean directe utilise `funext`,
dont l’audit de fondement signale `Quot.sound`. Il s’agit d’une hypothèse fondationnelle
explicite, et non d’un axiome spécifique au projet ni d’une preuve de correction de
l’ensemble du vérificateur. L’élaboration source sous `verum-source-pi-id/1` reste
intensionnelle ; cette capacité native n’ajoute pas de tactique `funext` au niveau source.

## Contrats de fonctions sources finis {#finite-source-function-contracts}

Le profil explicite `verum-source-finite/1` relie les corps de fonctions ordinaires à
leurs clauses `requires` et `ensures`. Il admet les valeurs booléennes et les types
variantes clos sans champs, les variables locales immuables, les filtrages complets sans
garde, les conditionnelles et les appels acycliques à des fonctions auxiliaires locales, y
compris des fonctions auxiliaires sous contrat. Les constructeurs doivent être qualifiés
par leur type déclarant. Les opérateurs d’égalité dans ce profil comparent des booléens ;
les relations entre variantes peuvent recourir au filtrage par motifs.

Par exemple, la branche dans `publish` établit l’exigence de `finish` :

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

Le producteur traduit chaque corps de fonction effectif et lie sa valeur calculée à
`result` dans ses postconditions. Pour chaque fonction sous contrat, il construit une
preuve que, pour toute combinaison de constructeurs d’entrée, la conjonction des
préconditions implique la conjonction des postconditions. Chaque appel à une fonction
auxiliaire dotée d’une précondition contribue une preuve distincte attestant que
l’exigence est satisfaite chaque fois que cet appel s’exécute. Ces obligations incluent
les appels dans les contrats aussi bien que les appels dans les corps de fonctions.

Les obligations suivent l’évaluation : `if`, `match`, `&&` et `||` gardent les branches
qu’ils sélectionnent ; les arguments de fonction et les initialiseurs locaux restent
stricts même si leurs valeurs ne sont pas utilisées. Les clauses de contrat forment une
conjonction ordonnée en court-circuit. Un appel utilisé pour évaluer une précondition ne
peut pas supposer cette précondition ni une clause ultérieure. Une fonction auxiliaire
sans `requires` doit justifier ses propres appels pour toute entrée, même lorsque son
appelant fournit un argument constant.

L’induction dépendante complète fournit tous les cas d’entrée ; les deux vérificateurs
natifs valident les feuilles par réduction. Les contrats des fonctions auxiliaires, les
exigences d’appel et le contrat de la fonction sélectionnée forment un unique faisceau de
preuves équilibré en paire dépendante. Chaque composante doit être vérifiée :
`ensures true` ne peut dissimuler un appel invalide ni une promesse auxiliaire fausse. Ni
un résultat booléen de l’hôte ni un champ de statut d’obligation ne se substitue à une
preuve. Le rejeu Lean indépendant vérifie le même certificat, et la traduction Lean
directe vérifie les termes de preuve émis.

Soumettez l’exemple complet en tant que `source` dans une requête avec
`"profile": "verum-source-finite/1"` et `"declaration": "publish"` :

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Pour vérifier que les préconditions admettent une entrée, exécutez `verum-source-replay --check-requires < request.json` avec une version qui prend en charge cette option. Sélectionnez `finish` dans l’exemple ci-dessus. Tout témoin doit avoir `ready = true`. Le champ `implementation.requires_evidence.status` donne un résultat distinct du verdict sur le contrat. La valeur `inhabited` fournit un tuple vérifié, `empty` prouve qu’aucun tuple ne convient et `inconclusive` laisse la question ouverte. Pour `publish`, le résultat est `unconditional` car cette fonction n’a aucune précondition.

Un rapport réussi inclut le jugement clos, la fonction traduite et son type, les hachages
exacts de la source et de la déclaration, ainsi que les hachages des déclarations
auxiliaires et de types utilisées par la preuve. Ses entrées `implementation.obligations`
localisent chaque composante du faisceau par propriétaire, genre et, pour les obligations
d’appel, plage d’appel exacte et cible appelée. Une composante en échec identifie l’appel
ou le contrat de fonction dans la plage source du diagnostic. La fonction sélectionnée
doit posséder une postcondition explicite. Les constructions non prises en charge sont
refusées même dans les arguments inutilisés ou les branches inatteignables. L’épuisement
d’un budget d’entrées, de preuve, de processus ou de sortie est non concluant ; il
n’établit jamais une preuve ni un contre-exemple.

Exécutez `verum-source-replay --supervised < request.json` pour surveiller le temps écoulé et la mémoire résidente du processus enfant. Utilisez `--supervised --check-requires` pour vérifier aussi les préconditions. Le reçu `verum-source-supervised/1` indique les limites demandées dans `worker.requested` et celles que le système d’exploitation a confirmées dans `worker.installed`. Sans confirmation, `worker.installed` vaut `null`.

Consultez d’abord le résultat global `outcome`. Le superviseur distingue l’épuisement des ressources (`resource_exhausted`), le rejet (`rejected`) et l’absence de prise en charge (`unsupported`). Une vérification incomplète des préconditions exclut `accepted`, même si le contrat est démontré. Le champ `report` contient le résultat direct lorsqu’il est disponible. La vérification native s’effectue dans le processus qui vérifie le code source, donc `report.native.worker` vaut `null`. Pour obtenir un reçu natif distinct, transmettez `report.judgment` à `verum-proof`.

La
[fixture de transition](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
exprime la préservation d’invariant et le raffinement point par point comme des fonctions
Verum ordinaires. La
[fixture d’appels sous contrat](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
ajoute des fonctions auxiliaires imbriquées et des appels gardés. Toutes deux incluent des
vérifications exécutables sur l’ensemble des entrées satisfaisant les préconditions de
leurs points d’entrée.

La preuve établit les contrats sources traduits sous des préconditions explicites. Elle
n’établit pas que ces préconditions sont satisfaisables ni que les contrats capturent
toute exigence voulue. Les définitions auxiliaires demeurent dans le calcul traduit ; il
ne s’agit pas de réutilisation de preuves sur module opaque. L’élaborateur source fait
partie de la frontière de confiance ; l’abaissement du compilateur, le comportement
exécutable, la propriété sur le tas, l’ordonnancement et la vivacité exigent des arguments
de correspondance distincts. Le profil refuse l’arithmétique, la mutation, la récursion,
les appels externes et les déclarations dotées d’attributs ou dépendantes de contextes.
Les spécifications circulaires sont refusées au même titre que les corps récursifs. Dans
Studio, ouvrez **Execution options**, sélectionnez **Finite function contract** sous
**Proof scope**, puis saisissez le nom de la fonction sous **Proof declaration**. **Check
a declaration** utilise ce profil exact ; **Logical theorem** sélectionne le profil
intensionnel distinct de théorème. Les outils d’agent audités acceptent la même sélection
explicite `proof_profile`.

## Observations réversibles et lectures {#reversible-observations-and-readouts}

La batterie de rejeu `verification/certificates/check_adaptive_observation.py` vérifie des
lois universelles pour l’ajout d’une observation XOR tout en conservant sa source, la
récupération de l’état initial en appliquant le relèvement deux fois, et le transport
d’une lecture à travers un raffinement prouvé. Les lectures partielles préservent la
valeur `Option` complète, y compris l’absence. Un théorème de fibres séparées prouve
pourquoi une observation qui fusionne des cibles distinctes ne peut pas les reconstruire
toutes les deux.

Ces preuves quantifient sur des types et fonctions arbitraires avec des niveaux d’univers
indépendants. Les lois de relèvement à valeur fonctionnelle utilisent le fondement
extensionnel explicite ; les autres lois restent intensionnelles. Les contrôles rejettent
l’effacement de la source, la reconstruction de bits arbitraires via une lecture constante
et l’omission des preuves requises. La source Lean correspondante est
`VerumExternalReplay/AdaptiveObservation.lean`. Aucun des deux rejeux n’établit une
traduction de code d’exécution, un registre physique fini, un coût d’exécution ou des
garanties de risque statistique.

## Facteurs observationnels conditionnés par l’action {#action-conditioned-observational-factors}

Le module de rejeu Lean
[ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)
vérifie une projection d’états concrets vers des états abstraits. Son contrat `Factor`
préserve le résultat de chaque action et de chaque requête, y compris l’indéfinition
sémantique. Ces lois en un pas préservent le comportement sous toute séquence finie
d’actions. Les états concrets peuvent être infinis : une projection de compteur prouvée
universellement peut tout de même posséder un espace d’états abstraits fini.

`check_sound` exige une couverture complète des états concrets, des actions et des
requêtes. Une vérification réussie sur des lignes échantillonnées ne fournit pas cette
couverture. Pour un domaine infini, le contrat nécessite une preuve universelle ou une
restriction justifiée à un invariant clos. L’épuisement du vérificateur et la suspension
sur ressources restent non concluants ; ils ne peuvent pas tenir lieu d’indéfinition
sémantique.

Un espace d’états fini n’implique pas une horloge finie autonome. Un transducteur à un
état peut renvoyer en écho un âge externe non borné. `Separating` exige en outre que des
états abstraits distincts aient un comportement futur discernable ; il identifie des
classes comportementales dans l’image de la projection, sans prouver l’accessibilité de
tous les états abstraits. La divisibilité d’horloge requiert une action de phase qui
commute et une horloge de monde close prouvée. Relier sa période à l’ordre d’un groupe des
unités exige un argument distinct de théorie des groupes et de correspondance
d’implémentation.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
inclut l’environnement source dans l’état concret. Un témoin exige la couverture du monde
déclaré, l’accord des actions achevées avec ses transitions, et la préservation de chaque
lecture. Il transporte donc vers l’observateur toutes les relations d’actions du monde, y
compris les actions identité. La dépendance à des entrées externes peut être valide
lorsque ces entrées respectent ce contrat. Une lecture d’âge absolu ne peut pas descendre
vers une phase périodique si deux âges de même phase ont des valeurs de lecture
différentes. La divisibilité d’horloge exige en outre un incrément de phase prouvé et une
clôture effective du monde ; un cycle interne au programme ne fournit seul ni l’un ni
l’autre.

Il s’agit de preuves sur modèles Lean. Elles ne certifient ni un exécutable arbitraire, ni
une représentation apprise, ni une acquisition sous budget, ni une correspondance avec un
monde externe. Ce ne sont pas des tactiques supplémentaires de preuve source ni une passe
automatique de vérification Rust-vers-Verum.

## Réutilisation des preuves d’exécution {#reusing-execution-evidence}

Le module Lean
[ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)
prouve l’accord complet des rapports pour le modèle fini existant d’exécution
primitive/appel. À code, sémantique des primitives, limites et usage initial identiques,
les entrées ne doivent concorder que sur l’empreinte d’entrée conservative du modèle.
Cette empreinte inclut tous les opérandes d’entrée de chaque instruction, y compris les
appels stricts et les instructions dont les résultats sont inutilisés. Les entrées
manquantes restent distinctes des valeurs présentes. Le théorème préserve les arrêts, tous
les registres retenus, l’usage et les diagnostics, plutôt que la seule sortie
sélectionnée.

Le modèle utilise le compteur borné spécifié et ne couvre pas les instructions natives de
branchement ou de repliement. Une trace d’exécution enregistrant l’environnement d’entrée
entier requiert un accord plus fort que celui fourni par cette empreinte. La réutilisation
native exige également une propriété sémantique immuable, des vérifications d’interface et
de cycle de vie propres au destinataire, ainsi qu’une sélection de racine réussie.
Réutiliser une preuve d’exécution historique ne compte pas comme réexécuter le programme :
un adaptateur doit comptabiliser séparément l’exécution effectivement partagée et le
travail d’admission du destinataire. Ces preuves n’installent pas de cache d’exécution et
ne certifient pas un adaptateur externe arbitraire.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
relie cette empreinte à la sémantique existante de liaison d’entrée. Son certificat
calculé ne peut exclure un état ou des ports externes sélectionnés que lorsqu’aucun
opérande d’entrée évalué strictement n’y fait référence. Une instruction inutilisée
susceptible d’échouer contribue tout de même à l’empreinte. Une lecture à une coupe et une
requête fixes peut conserver sa valeur tandis qu’un port exclu du préfixe révélé change ;
les lectures dépendantes du préfixe ne satisfont pas ce certificat. Des emplacements de
liaison valides par construction et la largeur d’entrée vérifiée impliquent le succès de
la liaison dans le modèle pur de valeurs ; le succès de la liaison n’a pas à être supposé
séparément. Tous les ports pertinents doivent concorder, y compris quant à la présence
d’une valeur. À largeurs d’entrée égales, interface identique et budget initial identique,
le modèle préserve également le résultat complet d’admission, le rapport d’exécution et le
budget résultant, y compris les refus. Une complétion réussie et la sortie sélectionnée
prouvent alors la même valeur dans l’abaissement pur typé existant.

Ce modèle de liaison projette des valeurs ; il n’exécute pas de code de clonage externe.
Une implémentation native peut cloner chaque emplacement de liaison, y compris les ports
inutilisés. Une implémentation Rust arbitraire de `Clone` peut paniquer ou modifier un
état observable, et une borne `Copy` seule n’empêche pas une implémentation personnalisée
de `Clone`. L’indépendance vis-à-vis des instructions n’établit donc pas l’indépendance
complète des appels natifs. Le clonage, la comparaison d’interfaces, l’allocation et les
traces capturées exigent leur propre correspondance d’implémentation.

Cela permet de raisonner sur le partage d’une valeur de lecture réussie entre des
candidats observateurs distincts. Chaque candidat conserve son propre domaine de mise à
jour, sa coupe, son nom, son prix et sa preuve. Des valeurs lues égales ne transfèrent pas
une capacité `Reading` entre coupes, et un échec de mise à jour ultérieur appartient à son
propre candidat. Un refus de ressource ne peut pas être mis en cache en tant
qu’indéfinition sémantique. Le théorème ne fournit aucun cache d’exécution ni permission
de contourner l’admission du destinataire ; implémenter la réutilisation requiert toujours
la propriété native et la correspondance comptable.

## Support de domaine et balayages retenus {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
sépare les lois générales de support d’un modèle fini de transitions mémoïsées exportées.
Les lois générales préservent le support sous des sorties égales point par point,
combinent des prédicats de cas distincts par conjonction, et composent un balayage
partiellement accumulé avec son suffixe restant. La réutilisation requiert une clé de
domaine exacte et une entrée retenue dont la valeur est le support des mêmes sorties
enfants immuables.

Intersecter des **supports de cas** est différent d’intersecter des champs de bits de
domaine. Un champ de bits de sortie `3` intersecte à la fois le domaine `1` et le domaine
`2`, alors que ces deux domaines ont une intersection vide. Remplacer les deux
vérifications de support par une unique vérification sur l’intersection des domaines
écarterait un cas valide.

Le rejeu figé `synarc-domain-support-native-v1` vérifie les étapes mémoïsées unaires
capturées, les variations locales de nombre de cellules, les refus facturés et les états
de continuation. Il conserve la portée de ce format d’export ; il ne certifie pas des
conceptions de producteurs de remplacement. Les totaux des voies de producteur non
enregistrées sont vérifiés pour leur cohérence arithmétique, et non reconstruits à partir
de l’exécution. Son contrôle de propriétaire externe concerne la frontière d’aplatissement
existante. Ces observations finies et lois algébriques générales n’établissent ni
l’ordonnancement, ni le comportement d’allocation, ni un raffinement universel de code
Rust.

L’adaptateur `synarc-domain-incidence-native-v2` vérifie une autre représentation : des
groupes immuables de positions de constructeurs d’origine, indexés par le domaine
d’argument exact.
[DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)
prouve que le regroupement préserve chaque position indexée et sa multiplicité. Le plan
capturé doit égaler le regroupement canonique des positions d’origine consommées, y
compris leur ordre. Le rejeu d’expansion vérifie les masques de cas partiels et complets,
le saut des groupes vides, les continuations enfants détenues, les refus facturés et les
variations locales de cellules retenues.

Cet export décrit des constructeurs unaires. Il enregistre les curseurs d’expansion et les
nombres de cellules, mais pas le contenu du bloc contigu ajouté par Rust. Ces observations
ne prouvent donc pas l’écriture de publication, le comportement d’arité supérieure ni des
implémentations de producteurs de remplacement. Les lois générales de regroupement et les
observations natives finies conservent ces portées distinctes.

## Engagement d’ajout et observations de transfert {#append-commitment-and-handoff-observations}

L’[adaptateur
d’ajout-transfert](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)
vérifie les formats d’observation explicites `synarc-causal-constructor-native-v4` et
`synarc-causal-constructor-native-v5`. Il vérifie que l’index du catalogue est validé
avant la remise d’une expression, qu’une transaction en attente conserve son identité et
ses curseurs ordinaires d’ordonnancement, et que les étapes refusées préservent chaque
champ d’instantané enregistré. Le propriétaire émis et les sorties doivent correspondre à
la même arrivée précédemment observée par l’indexeur. L’égalité d’instantané utilise les
données exactes, et non une égalité d’empreinte de hachage ou un indicateur de succès
fourni par le producteur.

Les
[lois générales de transfert](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
énoncent les conditions de la fonction de transfert projetée. Le format le plus ancien
enregistre un drapeau `append_ready` sans le curseur nécessaire pour le dériver. Le format
le plus récent exporte à la fois le curseur de réveil brut et le propriétaire du catalogue
en attente. Son
[modèle de réveil](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)
dérive la disponibilité à partir de l’index en attente, de la longueur du catalogue validé
et du parcours achevé des constructeurs. Le rejeu vérifie la réinitialisation du curseur
lors de la validation, chaque visite payée et mise à jour de constructeur, et la séquence
ordonnée complète des visites avant le transfert. L’induction prouve qu’une séquence
achevée visite exactement les indices de constructeurs dans l’ordre, sans visite omise ni
répétée.

Le propriétaire en attente doit concorder avec la même arrivée indexée et le même
propriétaire émis. Pendant l’indexation, l’affichage de publication d’un constructeur peut
changer car il s’agit d’une consultation dans la banque de publications en croissance. Le
rejeu vérifie cette consultation par rapport à la banque enregistrée séparément des champs
retenus du constructeur.

Les deux formats décrivent des observations finies figées. Le rejeu conserve les identités
de source, de binaire, d’export et de reçu, et vérifie des contrôles de mutation
indépendants. Il ne produit ni certificat Verum natif ni preuve d’exécutions arbitraires
de Rust. L’état d’exécution caché, le comportement d’allocation, la sémantique des
expressions et la correspondance universelle d’implémentation exigent des preuves
supplémentaires. Le succès sur cet export borné n’implique pas que d’autres tests du même
producteur réussissent. Les implémentations de producteurs modifiées restent des cibles de
vérification distinctes.

La
[preuve de fusion dérivée des sources](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
va au-delà de ces observations pour la méthode `merge` effective du constructeur. Elle
compile des déclarations de méthode et de types inchangées à partir des sources natives
retenues. Les métadonnées rustdoc sont vérifiées par rapport à des témoins exhaustifs de
champs et de variantes compilés avec la configuration MIR native : le `cfg(doc)` implicite
de rustdoc ne doit pas modifier la disposition admise. Le MIR de la méthode sélectionnée
doit rester identique lorsque ces témoins sont présents. Lean vérifie l’égalité complète
d’enregistrement pour des entrées et des champs retenus arbitraires. Le même modèle de
réveil accepte un cadre retenu arbitraire, de sorte que la preuve relie la
réinitialisation de l’implémentation au modèle lorsque sa condition d’activation est
satisfaite. Aucune prémisse ne suppose que les champs non touchés ont été préservés.

Le profil de ticket de naissance extrait également l’accesseur partagé effectif `idle`.
Son résultat est le drapeau explicite de sommeil ; un nom de phase seul n’établit pas
l’éligibilité. La preuve compose cet accesseur avec la réinitialisation et préserve
l’ensemble du cadre building-ticket, admitted-ticket, active-ticket, tas et tuple. Il
s’agit d’un résultat de primitive par visite. L’achèvement de la boucle de réveil Rust
environnante demeure une obligation de correspondance distincte.

Les champs porteurs de propriété demeurent des valeurs arbitraires, plutôt que des
substituts de conteneurs vides. Le frontal refuse les opérations sur des champs non
interprétés et conserve les écritures précédant une panique arithmétique vérifiée. Les
mutations sémantiques compilées doivent produire des contre-exemples. Cette preuve de
primitive suppose une référence exclusive valide et fait confiance à la sélection source
auditée, au compilateur Rust et au traducteur MIR, y compris ses vérifications de
métadonnées natives. Cet adaptateur d’extraction expérimental est un outil de vérification
externe, et non le noyau de preuve de Verum ni un certificat Verum natif. Il ne prouve pas
encore l’indexation du tas environnante, le comptage de références, la boucle de réveil,
l’ordonnanceur ou le code machine. Les vérifications d’allocation natives sont des
contrôles finis distincts ; elles n’établissent pas ces revendications universelles.

## Valeurs partagées dans les exports externes {#shared-values-in-foreign-exports}

Le
[codec d’observateur acquis](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
accepte les arbres de valeurs historiques et le format de graphe explicite
`synarc.value-dag.v1`. Un `ValueDag` possède une racine zéro et une table de nœuds non
vide. Les enfants de paires font référence à des indices entiers locaux de nœuds ; les
autres nœuds utilisent les codecs stricts de feuilles existants. Chaque nœud doit être
atteignable. Les cycles, indices étrangers, indices booléens, nœuds de graphe imbriqués et
champs inattendus sont refusés. Les références avant et arrière sont valides lorsque le
graphe est acyclique.

L’extraction utilise un parcours itératif et émet une liaison Lean partagée par nœud,
évitant l’expansion vers un arbre exponentiellement plus grand. Les indices de nœuds et le
partage d’allocation ne sont pas des identités sémantiques : partager une feuille et
allouer deux feuilles égales peuvent représenter la même valeur. L’égalité des valeurs est
vérifiée dans le modèle Lean, et non inférée de l’égalité JSON. Une extraction compacte ne
borne pas le coût des preuves ultérieures de normalisation ou d’égalité. En particulier,
un graphe partagé profond peut passer la validation structurelle tandis que sa définition
Lean émise dépasse le budget de récursion ou de mémoire. Un tel rejeu est non concluant :
l’acceptation structurelle, le réexport identique octet pour octet et des preuves
d’égalité plus petites réussies ne peuvent se substituer à la vérification sémantique
inachevée.

Le vérificateur périodique de frontière de titulaire valide l’encodage de valeur de chaque
coupe tout en vérifiant sa projection de frontière et de propriété. Il ne rejoue pas les
transitions de valeurs de la VM. Une vérification structurelle réussie ne fournit donc
aucune preuve de ces transitions ni de l’implémentation native complète.

## Continuation exacte de banque de compteurs {#exact-count-bank-continuation}

Le module Lean
[CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)
prouve que l’ajout de lignes acceptées concorde avec l’addition de leurs banques de
compteurs étiquetées. Il relie ces banques au scoreur catégoriel existant, de sorte que le
calcul du score sur les comptes fusionnés concorde avec le score des lignes concaténées.
Un recensement complet des cellules peut changer d’ordre ; les étiquettes, les
multiplicités et l’alphabet déclaré doivent rester exacts. Le support des cellules
distinctes se combine par union ensembliste, et non par addition des cardinalités.

Les rapports finaux ne suffisent pas pour la continuation : deux préfixes ayant le même
score peuvent obtenir des scores différents après la même observation suivante. Le modèle
inclut des contre-exemples pour les identités de cellules perdues, les preuves dupliquées
et les prédicteurs réinitialisés indépendamment. Son théorème de correspondance sur étape
réussie accepte toute représentation de stockage qui prouve la loi de consultation-mise à
jour.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
ajoute une jointure vérifiée pour les résumés d’intervalles d’observations physiques. Les
deux résumés doivent avoir le même propriétaire, identifiant un registre d’entrées
immuable et une révision compatible de partition/classifieur. Tous les intervalles doivent
être disjoints, y compris les intervalles déjà présents dans l’une ou l’autre entrée. Deux
branches contenant le même préfixe non vide sont refusées ; des valeurs égales à des
positions physiques différentes contribuent néanmoins séparément. Les découpes vérifiées
rejettent les coupes hors de l’intervalle initial, et la jointure de banques préfixe/delta
valides restitue la banque non découpée.

Le théorème de jointure acceptée préserve les comptes exacts et la multiplicité des
observations physiques lorsque les résumés d’entrée correspondent à ce registre et à ce
classifieur. La jointure conserve l’ordre des intervalles fourni ; l’équivalence des
tables de comptes n’autorise pas à réordonner des événements physiques ni à traiter le
rejeu comme une exécution originale. Un adaptateur externe doit établir l’identité réelle
du propriétaire, la correspondance des entrées, la gestion du débordement de compteurs
finis, la priorité d’allocation et de refus, ainsi que la durée de vie des preuves. L’état
d’exécution en attente demeure une obligation distincte. Ce sont des lois de rejeu Lean,
et non des tactiques supplémentaires de preuve source Verum ni un cache d’exécution.

Pour un maximum exact sur les partitions préservant un histogramme complet de résultats,
voir
[Maximum KT à comptes fixes](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
Ses certificats natifs universels et son rejeu indépendant de termes Lean sont distincts
des vérifications sur exports figés finis et des preuves d’implémentations externes.

## Mises à jour de score exactes en ligne {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
prouve les mises à jour incrémentales directement à partir du scoreur catégoriel fini
existant. Pour un alphabet fixe de taille `K`, un ancien total de contexte `N` et un
ancien compte `n` du symbole sélectionné, le multiplicateur KT vaut `(2n + 1) / (2N + K)`.
Le multiplicateur empirique de vraisemblance parentale vaut
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`, avec `0^0 = 1`. Par conséquent, une
première observation a un multiplicateur de vraisemblance parentale égal à un et un
multiplicateur KT égal à `1 / K`.

Le même multiplicateur peut être factorisé en `(n + 1) / (N + 1)` multiplié par
`((n + 1) / n)^n` multiplié par `(N / (N + 1))^N`. L’égalité exacte et la positivité de
ses étapes sont prouvées. Un exposant nul saute son étape avant de construire la base :
`n = 0` créerait autrement un dénominateur nul, et `N = 0` un numérateur nul qu’un curseur
de rapport positif doit refuser. La factorisation spécifie une valeur, et non une borne de
travail arithmétique ni de stockage.

Les deux scores conservent le KT enfant au numérateur. La compression multiplie par le
facteur KT de l’enfant sélectionné divisé par le facteur KT de son parent ; le score
prédictif divise plutôt par le facteur de vraisemblance parentale. Les comptes
sélectionnés sont lus avant incrémentation. Le théorème complet sur banque préserve chaque
autre cellule, et un enfant vide nouvellement alloué contribue un avant sa première
observation. Une loi multilignes transporte la correspondance à travers une mise à jour
admise existante, en préservant des dénominateurs positifs. Les refus restent persistants
à travers la sémantique partagée de continuation ; écarter une ligne rejetée ne peut pas
produire un score réussi.

Ces lois rationnelles exactes permettent à une implémentation native d’éviter de copier
toute la banque uniquement pour recalculer un score. Elles n’éliminent pas les comptes
retenus, n’établissent pas de borne mémoire et ne certifient pas une migration native. Un
adaptateur doit préserver l’alphabet figé, l’association enfant-vers-parent, les anciens
comptes, la multiplicité des échantillons et le comportement d’admission. Le débordement
d’entiers machine, les coûts d’arithmétique en précision arbitraire, la suspension et
l’allocation restent des obligations distinctes. Le comparateur fini demeure un oracle de
validation indépendant.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
prouve que des multiplicités complètes de facteurs peuvent être regroupées en puissances
rationnelles exactes. Le regroupement doit préserver chaque facteur initial et sa
multiplicité. Les exposants communs peuvent être simplifiés dans un quotient lorsque le
facteur partagé est strictement positif ; les probabilités absolues restent distinctes.
Ces lois supposent un modèle fixe unique tout au long du calcul. Des facteurs de
probabilité égaux ne rendent pas les positions d’observation interchangeables : les mises
à jour de banque de compteurs doivent conserver leurs clés complètes. L’énumération
native, les limites d’entiers, les coûts d’exécution et la publication après achèvement
réussi exigent des vérifications de correspondance distinctes.

## Traduction de programmes et budgets de ressources {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` vérifie les traductions exactes
entre sémantiques partielles de programmes. Les plongements de programmes, d’entrées et de
sorties possèdent des types indépendants. La composition préserve l’absence sémantique et
les résultats réussis ; refléter une valeur réussie particulière exige un plongement de
sortie injectif. L’absence sémantique est distincte de la suspension opérationnelle.

Une application monotone de budget transporte une borne de coût explicite. Les
applications scalaires de budget ne se composent que lorsque les deux contrats utilisent
la même sémantique de coûts accumulés, incluant les frais revendiqués de traduction, de
recherche, d’acquisition de bibliothèque et d’exécution. Une application décroissante ne
peut justifier d’écarter un travail déjà payé.

Le modèle distinct de travail payé transporte une paire `(A, B)` : le travail
d’acquisition déjà payé et le budget d’exécution restant. Des étapes successives avec des
surcoûts `a`, `b` et des applications d’exécution `f`, `g` produisent
`(A + a + b, g(f(B)))`. Le travail payé ne décroît jamais, et l’exécution dans la limite
du budget final donne une borne sur la durée de vie de `A + a + b + g(f(B))`. Cette
comptabilité additive ne décrit pas le pic mémoire ; chaque dimension de ressource
nécessite sa propre loi de composition.

Les deux vérificateurs natifs et le rejeu Lean indépendant vérifient les termes. La source
correspondante est `VerumExternalReplay/ResourceTransfer.lean`. Le transport point par
point des pertes requiert des pertes compatibles sur les issues terminales exactes. Une
agrégation fixe de ces pertes est préservée sous le fondement explicite d’extensionnalité
fonctionnelle. Ces contrats n’établissent ni mesures de coût à l’exécution, ni recherche
optimale, ni approximation probabiliste, ni validité statistique. Les contrôles de
corruption rejettent le surcoût effacé, le travail payé écarté et la substitution du
succès à l’absence.

## Propriété d’allocation partagée {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` est un modèle Lean externe de comptabilité
d’allocation partagée. Un emplacement dénote une allocation ; les alias modifient son
compteur de références sans dupliquer sa charge en octets. La libération finale supprime
la charge. Le stockage de remplacement coexiste avec l’ancienne allocation jusqu’à la
libération, de sorte que le retour arrière préserve le pic enregistré. L’empoisonnement
bloque toute nouvelle admission tout en conservant l’autorité existante sur les alias et
la libération. La reprise préserve l’identité de calcul fournie lorsque ses conditions de
compte et de capacité sont satisfaites.

`VerumExternalReplay/ResourceWake.lean` modélise la consommation d’une attente éligible
avant la reprise du travail. Des changements ultérieurs de capacité ne peuvent pas
réactiver cette porte consommée. Les attentes d’allocation encore bloquées et les
frontières inchangées portant uniquement des preuves restent bloquées. La disponibilité ne
réserve pas de capacité ni ne garantit de progression : un autre propriétaire ou la
continuation reprise peut la consommer, nécessitant un nouveau refus.

`VerumExternalReplay/AdmissionRound.lean` sépare les visites en file d’attente de
l’emplacement actif. Sa dette mathématique exacte peut dépasser d’une unité un mot machine
sans faire boucler les compteurs stockés. Les preuves établissent la comptabilité des
visites et les sommes diagnostiques vérifiées ; la couverture FIFO des propriétaires
demeure une obligation distincte de l’appelant.

`VerumExternalReplay/PaidPrefix.lean` suit l’identité exacte suivante dans un préfixe figé
de membres en ajout seul. L’achèvement implique une visite à coût positif payé pour chaque
identité capturée. Les visites impayées, dupliquées ou hors ordre ne peuvent pas décharger
des identités non visitées. L’appelant natif doit préserver ces identités et fournir les
répartitions effectivement payées ; la preuve n’implique ni progression sémantique ni que
l’ordonnanceur distribuera finalement chaque membre.

Le modèle garde explicite le maximum d’octets représentable. L’adaptateur d’export natif
`verification/external/lean/check_resource_ledger_export.py` compare des instantanés figés
de compte avec les opérations prouvées de réserve, d’octroi, d’alias et de libération. Il
vérifie le quota, les octets détenus, le pic, les charges de classe et le nombre de
réservations, en conservant le maximum exact non signé sur 64 bits. La porte de régression
recompile le modèle en isolation, audite les axiomes des théorèmes et exige le rejet
sémantique d’observations altérées. L’épuisement du vérificateur ne compte pas comme une
fausse revendication rejetée.

Il s’agit de lois de modèle et de vérifications de correspondance finies, et non de
certificats Verum natifs portables ni d’une preuve de l’ensemble de l’implémentation
externe. Les compteurs de refus diagnostiques, les métadonnées d’allocateur, le stockage
de charges utiles imbriquées, la mémoire totale du processus et la vivacité de
l’ordonnanceur sont hors de cette projection comptable. Le déballage décrit la charge
utile après le retour de son prédicat de disponibilité ; il ne suppose pas la pureté du
rappel. De nouvelles modifications d’exécution exigent de nouveaux exports liés aux
sources avant de revendiquer une correspondance.

## Bornage de l’information à partir d’une partition binaire finie {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` modélise la prédiction binaire fixe de
Krichevsky–Trofimov avec des probabilités rationnelles exactes. Pour toute partition finie
d’observations, il prouve que la vraisemblance conditionnelle divisée par la vraisemblance
parentale est au plus égale au coefficient binomial `C(n, k)`, où `n` compte toutes les
observations et `k` compte les issues positives. Séparer les issues en cellules pures
atteint la borne. Le modèle prouve également la récurrence de prédiction et la positivité
de la probabilité parentale.

Les issues positives seules ne bornent pas le gain d’information. Quatre observations
positives et quatre négatives réparties en cellules pures donnent un rapport de
vraisemblance de 70 ; mélanger ces mêmes comptes en deux cellules équilibrées donne 18/35.
Les coûts de nommage restent partie intégrante de la comparaison : multiplier un facteur
de prix de 20 par huit noms l’élève au-dessus de 70. Des contre-exemples exacts et des
contrôles de refus sémantique vérifient ces distinctions sans logarithmes en virgule
flottante.

Il s’agit de preuves sur modèles mathématiques finis vérifiées par Lean. Elles ne prouvent
ni une garantie statistique à tout instant, ni une correspondance avec un scoreur natif,
ni une acquisition réussie à partir d’une trace d’exécution dont les comptes effectifs
n’ont pas été exportés. L’exécution native et les termes de preuve Verum portables ont des
exigences de preuve distinctes.

## Construction de nombres sans littéraux {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` vérifie l’itération partielle : zéro
itération préserve le résultat initial, une itération supplémentaire applique le
successeur partiel, et un résultat indéfini reste indéfini. L’induction prouve que zéro
suivi de successeurs exprime chaque entier naturel mathématique. Les deux vérificateurs
natifs et le rejeu Lean indépendant vérifient ce cœur structurel.

`VerumExternalReplay/NumeralPrograms.lean` relie le résultat aux programmes à registres
intrinsèquement typés existants et à leur théorème de composition. Le programme clos n’a
aucune entrée et son type littéral est vide. Une interprétation bornée distincte renvoie
un nombre exactement lorsqu’il tient dans la plage déclarée ; le successeur au maximum est
indéfini. Pour une plage non signée sur 64 bits, cela signifie que le débordement refuse,
plutôt que de boucler à zéro ou de produire une valeur non bornée. Le lien avec les
programmes typés et l’arithmétique bornée sont des théorèmes Lean, et non des primitives
natives supplémentaires ni une preuve qu’un énumérateur d’exécution émet chaque programme
de ce type en temps ou mémoire finis. `VerumExternalReplay/CheckedNumerals.lean` relie le
successeur vérifié du modèle de VM d’observateur à cette interprétation bornée, y compris
la classification des débordements, l’arité et les erreurs de type. Le décodeur d’export
d’exécution étendu admet explicitement cette instruction ; le décodeur historique conserve
son vocabulaire d’origine.

`verification/external/lean/check_numeral_export.py` vérifie des programmes numéraux
natifs figés, des appels imbriqués et des rapports d’exécution aux limites par rapport au
modèle de VM. La comparaison inclut chaque registre retenu, les compteurs de répartition
et d’appels, la complétion ou le refus, ainsi que l’emplacement exact et la raison de
l’arrêt. Elle vérifie aussi que les arbres de programme d’origine et décodés exportés
concordent. Les exemples figés couvrent les numéraux clos, le plus grand successeur
représentable, le débordement, la mauvaise arité et le mauvais type d’argument ; des
rapports altérés doivent échouer à la vérification du noyau. Il s’agit de vérifications de
correspondance finies. Le décodage portable d’octets, la liaison et la comptabilité des
cellules syntaxiques, le comportement d’allocation et la complétude de l’énumération à
l’exécution exigent des preuves distinctes.

## Histoires physiques et ordonnancement {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` vérifie des lois universelles
pour une machine à états dont les observations physiques mettent à jour l’état et dont les
événements de service le laissent inchangé. Effacer les événements de service préserve
l’état final complet. Deux histoires ayant les mêmes observations physiques ordonnées,
démarrées depuis le même état, produisent donc le même résultat. Les charges utiles
d’observation peuvent conserver des identités sources et des identifiants d’événements
physiques ; ni l’ordre ni l’identité de charge utile n’est écarté.

Les termes quantifient sur des types arbitraires d’état, d’observation et de service à des
niveaux d’univers indépendants. Les deux vérificateurs natifs et le rejeu Lean indépendant
valident les preuves inductives. Les contrôles rejettent la modification d’état pendant le
service, l’effacement d’une observation et l’échange d’observations. La source
correspondante est `VerumExternalReplay/PhysicalTransducers.lean`. Le bégaiement de
service fait partie de ce modèle mathématique : appliquer le théorème à un environnement
d’exécution requiert des preuves distinctes pour ses transitions effectives, y compris la
capacité, le débordement et le comportement de refus. Il ne certifie ni un algorithme de
calibration ni une garantie statistique.

## Temps physique détenu et redémarrage {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` modélise une horloge d’envoi comportant des
phases prête, en vol et en attente de terminaison. Un reçu doit correspondre à l’origine
de l’horloge, à l’épisode et à l’âge avant action. Une étape observée ou un refus fait
avancer l’âge d’une unité ; une terminaison réinitialise l’âge tout en conservant l’ancien
épisode jusqu’à la clôture terminale. Une livraison inconnue laisse la propriété en
attente. Publier une entrée de journal ne rend pas jetable son reçu temporel non validé,
et un envoi non suivi bloque tout de même le redémarrage tant qu’il est en attente. Un
redémarrage refusé préserve l’horloge et l’état local à l’épisode de l’appelant.
L’épuisement vérifié d’épisodes ne boucle jamais à zéro.

`verification/external/lean/check_physical_clock_export.py` compare des transferts natifs
figés à ces opérations. Il vérifie la continuité d’état, les reçus retenus, la
consommation, les nouvelles origines de redémarrage et l’état projeté de redémarrage. Le
corpus retenu inclut l’exécution ordinaire et des limites arithmétiques injectées
explicitement étiquetées à la limite exacte non signée sur 64 bits. Les régressions de
preuve auditent les axiomes et exigent le rejet sémantique d’observations altérées.

L’exportateur Lean fournit une preuve finie de correspondance native. Des vérifications
Rust complémentaires liées aux sources exécutent les méthodes d’horloge de production via
[Kani](https://model-checking.github.io/kani/usage.html), à l’aide d’entiers symboliques
pleine largeur et d’identités `Arc` effectives de la bibliothèque standard. Elles
vérifient la propriété des primitives, la préservation lors d’un redémarrage refusé, les
nouvelles origines, les reçus rejetés retenus et le débordement terminal sur l’ensemble
des entrées admises par leurs harnais. Les cas d’atteignabilité requis exercent les
limites arithmétiques et les branches de refus ; des gardes délibérément cassées, des
vérifications d’origine et des comportements de débordement doivent produire des
contre-exemples.

La
[régression exécutable d’horloge native](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
vérifie également qu’une consommation réussie conserve l’arête exacte dans `Applied`,
qu’une preuve terminale ne peut pas produire un successeur de tic, et qu’un redémarrage
admis invalide les points retenus de l’ancienne origine. Ses octets sources de production
sont appariés au même reçu de construction natif utilisé par le corpus de traces.

`verification/external/kani/rust_replay.py` conserve les octets sources exacts, les
sélections sources explicites, les harnais, les identités de chaîne d’outils et les
résultats bruts de vérification. Il rejette les obligations manquantes, les assertions de
contrat inatteignables et les couvertures requises non satisfaites. Ce résultat symbolique
externe est distinct d’un certificat de noyau Verum ou Lean. La sélection source et les
hypothèses de harnais demeurent des parties révisables du contrat ; un hachage source ne
prouve pas qu’une spécification est adéquate.

Ces vérifications de primitives utilisent la sémantique Rust séquentielle et font
confiance au compilateur, au modèle de bibliothèque standard/d’allocateur et au solveur.
Elles ne vérifient pas les entrelacements concurrents, la composition complète des
appelants de l’organisme ni l’authenticité de capture. La discipline affine de l’API
privée de reçus est imposée par le vérificateur de types de Rust. Une nouvelle exécution
déclarée ne certifie pas que le monde externe s’est réinitialisé, et ces lois
n’établissent ni une période finie ni une représentation en facteur fini de ce monde.

## Cycles d’observateur à travers les transitions physiques {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
relie les modèles de propriété d’observateur et d’horloge physique. Un facteur de phase
fini doit avancer à chaque mise à jour admise dans son invariant et déterminer les
lectures pour toute requête. Renvoyer en écho un âge de requête externe ne satisfait pas
ce contrat d’autonomie. Le facteur n’a pas à posséder une période minimale ni à accepter
toute entrée possible.

Une étape appariée lie les deux reçus à une unique identité d’envoi retenue, à l’entrée
effective, à la coupe exacte de l’observateur et à la transition physique validée. Un tic
préserve le décalage relatif de phase par rapport à l’état et à l’âge retenus de l’ancre.
L’âge physique n’a pas à être égal à la phase de l’observateur modulo la période. Une
étape terminale valide tout de même la mise à jour de l’observateur, puis invalide l’ancre
d’âge. Une nouvelle exécution admise change l’origine d’horloge et invalide cette ancre
tout en conservant l’état de l’observateur ; un redémarrage refusé préserve les deux. Le
réancrage utilise la phase effective de l’état retenu et ne peut fabriquer une phase
nulle.

Il s’agit de lois de modèle conditionnelles universelles, accompagnées de contrôles de
rejet sémantique pour les successeurs forgés, les envois étrangers, les allocations
périmées et les réinitialisations inventées. L’adaptateur natif doit établir que les
identités privées d’envoi authentifient les deux reçus et leur entrée, et que l’évaluation
effective de l’observateur implémente le facteur de phase. Des exemples figés seuls ne
peuvent décharger ces obligations. Les lois n’établissent ni une période du monde physique
ni la découverte automatique d’un facteur approprié.

`verification/external/lean/check_source_cycle_export.py` joint les reçus natifs de
préparation et de validation de la VM avec l’envoi capturé, le reçu physique consommé et
la transition d’horloge appliquée. Il vérifie les valeurs complètes de porteur et les
rapports d’exécution, les identités exactes d’allocation, l’inspection publique, les
moitiés en attente et la préservation au redémarrage. Une mauvaise action ne peut pas
devenir une paire valide simplement parce qu’une mise à jour autonome produit la même
valeur successeur.

Pour les programmes pris en charge à primitives et appels lexicaux, l’adaptateur vérifie
indépendamment toute l’empreinte d’entrée stricte et prouve l’accord d’exécution sous des
modifications d’entrées externes exclues. Une lecture externe inutilisée empêche tout de
même ce certificat. Le drapeau d’autonomie exporté seul ne fournit aucune preuve.
L’argument utilise une sémantique fixe de primitives et des liaisons indépendamment
valides ; les effets étrangers, l’authenticité de capture et la couverture complète des
appelants demeurent des obligations d’implémentation.

Le rejeu d’appartenance différée dérive les mises à jour écoulées à partir de la chaîne de
validation enregistrée et vérifie son résumé borné et l’indice final de porteur. Il
n’infère pas l’historique à partir du résumé. Les reçus de travail natifs doivent
conserver leur octroi ; les rapports d’exécution utilisent des budgets de vérification
explicites, sans prétendre reconstituer le débit natif de ressources. Les préfixes omis et
les contrôles synthétiques restent des portées de preuve explicites.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
prouve comment un résultat d’appartenance différée peut suivre un graphe de transition
déterministe clos doté d’un chemin initial et d’un cycle répétitif. Pour un porteur de
taille `N` dont l’état final revient à l’indice `c`, il représente tout nombre `k` de
mises à jour par `min(k, N)` et `k mod (N - c)`. La loi de transport préserve le chemin
initial avant d’appliquer le modulo du cycle, fonctionne depuis chaque indice de porteur
et prouve une composition incrémentale exacte. L’arithmétique gardée borne les valeurs
stockées et évite d’additionner deux résidus pleine largeur.

Ce résumé représente une fonction de transition, et non un historique unique ou un nombre
de validations : des tours complets de cycle peuvent avoir le même résumé. Les
vérifications effectives de propriété et de révision doivent toujours imposer un incrément
par mise à jour validée. La preuve fournit un contrat arithmétique pour transporter
l’analyse différée ; elle n’établit ni progression d’ordonnancement native, ni
correspondance d’implémentation, ni cycle du monde physique.

Le
[rejeu arithmétique adossé au compilateur](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
relie une implémentation native figée de transport à ce modèle. Il compile la source Rust
effective sélectionnée vers MIR, traduit son sous-ensemble pris en charge d’opérations non
signées et de flot de contrôle, et vérifie l’arithmétique résultante avec Lean. La preuve
couvre tous les états 64 bits satisfaisant l’invariant du lasso ainsi que des comptes
logiques écoulés arbitraires. Les gardes de débordement, les vérifications de division par
zéro et l’échec d’appartenance initial restent explicites. Les vérifications natives aux
limites et les mutations sémantiques compilées séparément complètent la preuve
universelle.

Cet adaptateur prend en charge un sous-ensemble scalaire acyclique restreint et rejette
les instructions non prises en charge. Le compilateur Rust, la sélection source auditée et
le traducteur MIR restent des composants frontaux de confiance ; le noyau Lean vérifie la
preuve traduite. Ce résultat supplémentaire ne possède pas encore de certificat Verum
natif. Il ne certifie ni le code machine Rust, ni des programmes externes généraux, ni les
appelants qui font avancer et consomment le résumé. Les expirations de délai et les échecs
d’outils restent non concluants et ne peuvent satisfaire un contrôle de rejet sémantique.

## Partitions canoniques de construction {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` partitionne chaque tuple fini non vide
d’identifiants d’arrivée enfants selon son identifiant maximal et la première position
atteignant ce maximum. Les positions avant l’ancre parcourent des valeurs strictement
inférieures au maximum ; les positions après elle peuvent égaler le maximum. Le sélecteur
constructif prouve la couverture complète et la disjonction pour une arité arbitraire, y
compris en cas de maxima répétés.

Un prédicat d’admission exact, tel qu’une borne sur la taille d’arbre, préserve cette
partition unique pour les tuples admis. Cela permet d’ordonnancer incrémentalement des
régions cartésiennes finies sans exiger d’abord une couche de taille complète. Les lois
concernent des identifiants immuables et la partition mathématique ; elles n’établissent
ni gestion native des débordements, ni équité de l’ordonnanceur, ni bornes de ressources,
ni correction des programmes générés. Les tuples vides exigent un cas distinct de
constructeur nullaire.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
prouve des rangs pour des blocs d’alternatives ordonnés et des mots d’instructions
cartésiens. Une alternative occupe `pool^arity × product(child cardinalities)` noms. Les
alternatives primitives et d’appels déjà capturés ont un poids enfant égal à un ; une
famille d’enfants vide rend vide tout son bloc d’alternatives. La sélection d’un
sous-ensemble plat uniquement préserve les bases pondérées complètes du catalogue
d’origine.

Les lois établissent la couverture, l’injectivité et les bornes de rang, l’étape
arithmétique `rank′ = rank × radix + digit`, ainsi que des blocs de longueurs cumulées
disjoints incluant la sélection de sortie. Les adresses précédentes n’ont pas à être
énumérées. Les comptes d’enfants doivent être exacts : des bornes inférieures saturées ne
déterminent pas un ordinal. Appliquer ces lois à un environnement d’exécution requiert en
outre le même catalogue immuable, la même propriété des facteurs et le même ordre que son
énumération et son encodage natifs.

## Service FIFO avec travail reprenable {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` étend le modèle partagé de service FIFO avec des
micro-étapes à tête maintenue. Les arrivées s’ajoutent à la fin tandis que le propriétaire
sélectionné reste en tête ; un quantum achevé retire ce propriétaire ou le remet en file
après les arrivées déjà admises. Un refus de travail ou de stockage préserve la file et ne
compte pas comme service achevé.

Un propriétaire déjà présent dans une file finie reçoit un service achevé en au plus un
quantum par prédécesseur initial plus le sien, pourvu que chaque quantum intermédiaire
dispose d’un témoin de complétion fini. Appliquer cette prémisse requiert un stockage
retenu, des octrois de travail et de stockage finalement utilisables, des entrées finies
figées et des rappels de primitives terminants. Des préfixes de pause arbitraires ne
fournissent aucune garantie de service. La borne compte des quanta achevés ; elle ne
fournit ni latence fixe, ni acceptation garantie de candidat, ni rétention non bornée en
mémoire fixe, ni raffinement Rust.

`VerumExternalReplay/WorkDrain.lean` prouve la comptabilité d’une visite de service
externe utilisant l’octroi de travail existant du rappel. Un octroi positif est transmis
inchangé au rappel ; son travail restant ne doit pas augmenter. S’il ne dépense rien, le
transfert consomme une unité. Sinon il n’y a aucun frais supplémentaire. Le coût exact de
la visite est `max(1, travail natif dépensé)`, avec un reste non négatif strictement
inférieur. Cette charge externe ne refacture pas les changements de phase impayés à
l’intérieur d’un rappel.

Pour toute séquence finie admise, les coûts de visite plus le reste final égalent l’octroi
initial. Tant leur somme que le nombre de visites sont bornés par cet octroi ; l’ajout de
tours adjacents préserve l’égalité. Les octrois nuls n’admettent aucune visite. Le surcoût
administratif peut varier selon le découpage des octrois. Ces lois arithmétiques
n’établissent ni terminaison des rappels, ni préservation de propriété, ni correspondance
d’implémentation native.

## Réservation des preuves avant le calcul {#reserving-evidence-before-computation}

Un calcul différé doit conserver la déclaration qui a déterminé son budget de preuve.
`verification/certificates/check_predeclared_evidence.py` vérifie des lois de modèle pour
des indices de réservation croissants et injectifs, des réservations inchangées à
l’achèvement et le refus sans remboursement d’indice. La déclaration est une valeur
immuable : elle peut contenir la source, l’origine, la fin de calibration, la signature,
l’adresse de famille et le critère. Achever des calculs dans un ordre différent ne leur
attribue pas de nouveaux indices de réservation.

Les tampons ordonnés conservent leur réservation et leur séquence exacte de lignes.
L’ajout de lots se compose par concaténation ; la mise en pause laisse le préfixe
inchangé, et le transfert conserve ce préfixe. Un tampon de validation distinct démarre
vide à une frontière de sélection fournie. Ces lois structurelles possèdent des termes de
preuve portables vérifiés à la fois par les vérificateurs natifs et par le rejeu Lean
indépendant.

`VerumExternalReplay/PredeclaredEvidence.lean` prouve également des lois exactes
d’admission et de comptabilité des risques. Sa transition liée à la source rejette les
sources étrangères, les ordinaux de lignes non croissants et la capacité épuisée. La
calibration consigne la dernière ligne consommée, de sorte que les lignes d’essai doivent
avoir des ordinaux strictement supérieurs. La sélection consigne le prochain ordinal
physique : la validation admet cet ordinal et les suivants, tout en conservant les mêmes
vérifications de source, d’ordre et de capacité. L’allocation rationnelle
`1 / ((j + 1) * (j + 2))` a une masse totale de préfixe fini au plus égale à un, y compris
pour les préfixes avec réservations sautées. Ces extensions arithmétiques et d’admission
sont des preuves Lean ; ce ne sont pas des primitives arithmétiques supplémentaires dans
le vérificateur de termes natif.

`verification/external/lean/check_predeclared_export.py` vérifie des instantanés figés de
déclaration et de sélection par rapport à ces lois. Il compare l’identité de déclaration,
les ordinaux natifs payés, la source et l’origine retenues, les préfixes ordonnés
d’échantillons, la capacité, les entrées en cache par rapport aux entrées dérivées
indépendamment, et l’admission de validation. Pour une ligne de présélection refusée, il
vérifie que les gardes ordinaires de source, d’ordre et de capacité l’admettraient, tandis
que la frontière de sélection la refuse et préserve le tampon. La première ligne fraîche
doit satisfaire les mêmes gardes avec la frontière appliquée. Une signature manquante
demeure manquante ; des champs nuls concordants ne peuvent établir une signature. Le
rapport énumère les obligations non vérifiées, notamment le texte de diagnostic de refus,
les sources de remplacement inter-époques, la sémantique de critère et la cardinalité
exacte de la grammaire.

Appliquer le modèle à un programme requiert des témoins exportés pour la déclaration figée
effective, la provenance des lignes, les refus de ressources et la frontière de sélection.
Le modèle seul n’établit ni la consommation unique d’une ressource à l’exécution, ni
l’indépendance statistique, ni que la validation a commencé après la sélection physique.

## Entrées non fiables et limites {#untrusted-inputs-and-limits}

Utilisez l’adaptateur de processus pour les artefacts non fiables. Il démarre un processus
enfant neuf avant d’analyser les termes, efface les variables d’environnement héritées et
récupère l’enfant à l’achèvement, en cas d’erreur ou à l’expiration du délai. Le parent
valide le profil logique du travailleur, l’identité du vérificateur, la politique de
ressources et la cohérence du résultat. Les métadonnées de preuve ne peuvent ni
sélectionner ni élargir le budget du vérificateur.

La politique d’admission par défaut autorise 1 Mio d’entrée, 65 536 nœuds de termes et
d’univers, et une profondeur structurelle logique de 128. Une vérification itérative
d’enveloppe JSON borne l’imbrication physique avant le décodage ; les bornes logiques sont
vérifiées séparément. `verum_source_proof` applique cette même vérification itérative
d’enveloppe JSON en espace de pile `O(1)` (`REPORT_JSON_NESTING_LIMIT` /
`RECEIPT_JSON_NESTING_LIMIT`) conjointement avec les bornes structurelles d’`AdmissionLimits`
dans `SourceReport::decode_bounded` et `SourceReport::decode_for`, permettant aux rapports de
preuve sérialisés valides et aux reçus persistés de Studio dépassant 128 conteneurs JSON de se
décoder proprement sur des piles ordinaires sans heurter un plafond fixe de 128 conteneurs du
parseur. La politique par défaut du travailleur autorise cinq secondes de
temps réel, trois secondes de temps CPU, une pile de 16 Mio, 64 Kio de sortie et un seuil
d’arrêt mémoire de 512 Mio. Il s’agit de valeurs par défaut du vérificateur, et non de
limites sur la taille des théorèmes mathématiques.

Les appelants sélectionnent une politique explicitement. Pour l’exemple d’identité
ci-dessus :

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

La CLI accepte également `--max-bytes`, `--max-depth`, `--cpu-seconds`, `--memory-bytes`,
`--stack-bytes` et `--output-bytes`. Les intégrations embarquées utilisent
`process::replay_with_limits` avec une valeur `limits::ReplayLimits`. Le rejeu direct de
confiance utilise `admission::replay_with_limits` avec `limits::AdmissionLimits`. Les
politiques explicites ne sont pas silencieusement ramenées aux valeurs par défaut. Les
limites système héritées peuvent imposer des plafonds plus stricts, que le travailleur
consigne. Les configurations de limites de processus non prises en charge ne se rabattent
pas sur un rejeu non borné.

Les rapports distinguent `accepted`, `rejected`, `unsupported`, `resource_exhausted` et
`inconclusive`. Un épuisement structurel ou d’un budget de processus connu est
`resource_exhausted` ; un travailleur indisponible, un plantage ou une réponse invalide du
travailleur est `inconclusive`. Les codes de sortie sont 0 pour l’acceptation, 1 pour le
rejet, 2 pour une requête non prise en charge ou erreur d’utilisation, 3 pour l’épuisement
des ressources et 4 pour un résultat non concluant. Ni l’épuisement ni un résultat non
concluant n’établit que le théorème est faux. Augmenter un budget autorise davantage de
travail de vérification ; cela ne fournit pas les preuves manquantes.

Les systèmes Unix prenant en charge les limites d’espace d’adressage appliquent la borne
sélectionnée. macOS utilise une surveillance échantillonnée de la mémoire résidente : le
seuil peut être dépassé entre deux échantillons et ne constitue pas une garantie
d’allocation instantanée. Les déploiements exigeant une frontière mémoire agrégée stricte
doivent contraindre en plus le service travailleur au niveau du système d’exploitation ou
du conteneur.

Le rejeu natif vérifie d’abord un jugement par substitution explicite, puis par
normalisation par évaluation. Chaque algorithme suit les prémisses de typage qu’il doit
encore établir sur une pile de travail explicite. Si une dérivation épuise son budget de
prémisses, le rapport porte `resource_exhausted` avec le code de diagnostic
`derivation_limit`. Le vérificateur par substitution signale séparément
`normalization_limit` lorsque la réduction faible de tête manque d’étapes. Les deux issues
laissent le jugement ouvert.

Le rejeu Lean indépendant exécute ses propres règles de typage et signale ses propres
limites de ressources. Son budget de profondeur de récursion et les budgets de prémisses
et de réduction des vérificateurs natifs comptent des opérations différentes. Utilisez le
rejeu isolé pour les entrées non fiables afin de borner également le temps CPU et la
mémoire.

Les contrôles de certificats portables exigent des verdicts sémantiques achevés provenant
de la vérification native et de la vérification indépendante. Les batteries vides, les
résultats non pris en charge, les vérifications épuisées et les rapports incohérents font
échouer la porte. Les campagnes différentielles exigent également un travail non vide et
au moins deux vérificateurs enregistrés distincts. L’accord entre algorithmes est une
preuve de non-régression, et non une preuve de la correction du noyau.

Les reçus de rejeu portables lient un UUID d’invocation neuf à la batterie exacte, aux
issues attendues, aux fondements, aux sources productrices et aux hachages d’exécutables
de vérification. Utilisez `--run-id` avec un UUID neuf généré par l’appelant pour les flux
de travail automatisés ; ne le réutilisez jamais lors d’une nouvelle tentative. La
publication utilise un remplacement atomique. Le travail interrompu reste à l’état
`running` ou `failed`, et les reçus par exécution résident à côté du rapport dans son
répertoire `.runs`. Les consommateurs utilisent `certificate_runner.require_replay_report`
avec l’identifiant d’exécution attendu, le manifeste de requête et le code de sortie du
processus. La comparaison de requêtes préserve les valeurs JSON exactes à chaque
profondeur : `true`, `1` et `1.0` ne peuvent se substituer l’un à l’autre. Un chemin, un
ancien reçu ou un code de sortie seul ne peut établir que le rejeu demandé s’est achevé.

Les artefacts historiques d’audit CLI n’ont pas une telle liaison entrée/exécution.
`verum audit --bundle` consigne l’état actuel d’exécution des portes et l’identité de
l’exécutable, et ne charge pas ces fichiers comme preuves. Son champ `checks_passed`
décrit l’exécution configurée des portes ; `l4_load_bearing` vaut false. L’admission
indépendante des preuves exige toujours un énoncé exact, des hypothèses et un certificat
vérifié.

Les niveaux d’univers utilisent des entiers bornés pour la sérialisation compacte et des
successeurs structurés pour les valeurs plus grandes. La largeur d’entier ne plafonne pas
la hiérarchie des univers. Les deux algorithmes natifs et le rejeu Lean indépendant
vérifient la formation ordinaire à ces niveaux, y compris la sorte du type revendiqué,
sans exemptions de débordement. Le théorème Lean du successeur prouve l’incrément exact et
la croissance stricte. L’implémentation effective à décalage compact est structurellement
totale ; Lean prouve la dénotation exacte, la préservation des littéraux bornés sur le fil
et l’annulation d’un décalage commun sous les conditions déclarées de domaine sur le fil.
L’extraction et la suppression de préfixe sont également structurellement totales. Lean
prouve que la suppression d’un préfixe disponible soustrait exactement cette quantité,
préserve les littéraux valides sur le fil et restaure la dénotation d’origine lorsque le
préfixe est réajouté. La condition de disponibilité est essentielle : une suppression
excédentaire n’est pas justifiée par une soustraction tronquée sur entiers naturels.
L’aplatissement et le réassemblage de maximum sont des fonctions totales dans le
vérificateur Lean. Leurs preuves préservent le maximum fini complet, y compris l’entrée
vide et la suppression de zéro, et conservent une syntaxe valide sur le fil sous
conditions d’entrées valides. Ces lois n’établissent pas la correction de l’ensemble du
normalisateur de niveaux ni du vérificateur de types.

## Portée des preuves {#scope-of-the-evidence}

L’acceptation concerne exactement le jugement formel fourni. Elle ne certifie pas qu’un
théorème en prose a été traduit correctement, qu’un programme d’exécution implémente un
modèle mathématique, ni que des citations externes et des arêtes de graphe sont des
prémisses valides. L’élaboration source et les théories importées exigent des contrats et
des preuves distincts.

Un système de connaissances doit lier les résultats de rejeu à l’artefact source exact, à
la révision et au vérificateur. Des octets modifiés exigent un autre rejeu. Un JSON
importé revendiquant une vérification réussie ne doit jamais être cru sur parole à la
place d’exécuter le vérificateur. L’actualité des dépendances et la validité des preuves
sont des propriétés distinctes : une preuve d’un énoncé exact ne justifie pas un énoncé
modifié.
