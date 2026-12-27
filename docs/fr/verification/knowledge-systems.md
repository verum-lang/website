---
sidebar_position: 5
title: Profil de vérification pour systèmes de connaissances
description: Un profil de termes de preuve reproductible et un contrat d’intégration explicite pour Noesis et d’autres systèmes qui gèrent des théories, des hypothèses et des preuves de vérification.
locale: "fr"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/fr/docs/verification/knowledge-systems"
---

# Profil de vérification pour systèmes de connaissances {#knowledge-system-verification-profile}

Un système de connaissances a besoin de plus qu’un champ booléen « vérifié ». Il doit
conserver ce qui a été vérifié, sous quelles hypothèses, par quel mécanisme,
et si cette vérification s’est achevée. Cette page définit un profil Verum étroit
et reproductible ainsi que les exigences d’interface pour l’utiliser dans Noesis.
Le vérificateur natif portable et l’élaborateur de source à portée sont disponibles.
Noesis les intègre via des travailleurs bornés ; des indicateurs de succès stockés ne
remplacent jamais le rejeu de l’artefact exact.

## Démarrage rapide {#quick-start}

Modélisez le rapport structuré `Accepted` / `Rejected` renvoyé lors de la validation d’un énoncé clos de terme de preuve :

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## Le profil minimal de termes de preuve {#the-minimal-proof-term-profile}

L’entrée est un certificat JSON `.vproof` clos contenant `term` et
`claimed_type`. L’autorité est
`verum_proof::proof_checker::Certificate::verify` (réexportée par
`verum_kernel`), exposée par
`verum check-proof`. Son calcul inclut les fonctions dépendantes, les paires
dépendantes et les types d’identité avec induction d’identité basée complète. Il ne dispose
d’aucun axiome arbitraire ni de constructeur témoin de solveur.

Au niveau des termes de preuve, les hypothèses prises en charge peuvent être des lieurs Π explicites
dans un théorème conditionnel. Une fondation ou une construction non prise en charge requiert
un autre profil de vérificateur déclaré ; une étiquette de fondation ne peut pas étendre les
règles d’inférence de celui-ci.

### Profil exact de source Verum {#exact-verum-source-profile}

`verum_source_proof` utilise le FastParser de production et une interprétation
logique explicite, `verum-source-pi-id/1`. Il conserve un contexte de lieurs ordonné
et typé avec des identités stables avant abaissement vers des termes de de Bruijn natifs.
Types, valeurs, prémisses explicites et noms d’univers restent distincts. L’énoncé
clos inclut **tous** les paramètres : accepter `Π(h : P). P`
n’établit pas `P` sans `h`.

Le transport est une enveloppe JSON stricte contenant `profile`, `source` (texte
UTF-8 Verum réel) et `declaration` (la déclaration de haut niveau sélectionnée).
Il s’agit d’un porteur de source, et non d’un second langage de théorèmes. Un petit exemple :

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

Dans ce **profil logique**, les types de fonctions désignent des fonctions dépendantes totales.
Cela ne certifie pas la terminaison ni les contrats de fonctions exécutables arbitraires.
Le fragment pris en charge comprend les types/univers explicites, les familles de fonctions
dépendantes, les hypothèses de lois dépendantes de rang 2 uniquement sur méta-paramètres
(`fn<i: meta X>() -> E(...)`, instanciées directement par application explicite d’un terme
`law(j)` sans argument factice à l’exécution et élaborées vers le même produit dépendant que
`forall i: X. ...`), l’application, les types d’égalité/d’identité et les constructeurs de preuve
pris en charge. Par exemple :

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

Les noms inconnus sont rejetés ; les imports et axiomes de haut niveau sans rapport ne sont pas
admis silencieusement dans le contexte du théorème sélectionné. Les imports de bibliothèques, effets,
définitions récursives et syntaxes non prises en charge nécessitent leurs propres extensions vérifiées.

### Transport d’égalité et tactiques à portée {#equality-transport-and-scoped-tactics}

Le profil prend en charge `intro`, `rewrite`, `cases` et `induction` sur l’identité,
`exact`, `assumption`, `reflexivity` et la composition séquentielle avec `;`. Chaque preuve réussie produit un certificat
natif ordinaire, vérifié à la fois par substitution et par normalisation par évaluation.
Par exemple, l’égalité de deux indices transporte une valeur entre les types
correspondants d’une famille dépendante :

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` remplace les occurrences de l’extrémité gauche de `h` dans le but par
son extrémité droite ; `rewrite < h` inverse ce sens. L’appariement utilise la
structure de terme à portée, incluant les identités de lieurs, plutôt que le texte d’identifiant.
`intro(name)` introduit un lieur de fonction dépendante ; `intro(x, y)` en introduit
deux. Un `intro` sans nom crée un lieur anonyme utilisable par `assumption`.
Les séquences imbriquées préservent cette portée. Une preuve doit fermer son but restant ;
les séquences inachevées et les tactiques après une preuve achevée sont rejetées.

Les annotations de quantificateurs partagent l’analyseur de types standard, y compris les familles
dépendantes et les types d’identité. Cela permet à une preuve d’introduire directement une hypothèse
d’égalité à partir de son énoncé quantifié :

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Mettez la liaison entre parenthèses lorsque son type contient un nom qualifié : hors de ces
parenthèses, le premier point termine l’annotation et commence le corps quantifié.
Les points à l’intérieur d’arguments de types délimités restent partie intégrante de leurs noms qualifiés.

La réécriture construit une famille de types et transporte l’évidence via l’éliminateur
d’identité natif. Les chemins inverses sont dérivés à l’aide de la même règle, sans axiome
de symétrie. La famille construite doit elle-même être bien typée : changer un
indice ne peut pas retyper silencieusement une valeur locale qui dépend de l’indice d’origine.
La réécriture d’hypothèses avec `at` et l’appariement implicite par conversion sont hors
de ce profil. Les vérifications finales du noyau utilisent toujours l’égalité définitionnelle.

### Induction d’identité dépendante de la preuve {#proof-dependent-identity-induction}

Une preuve d’égalité peut apparaître dans la propriété démontrée. Pour un chemin
`path: Path<a>(x, y)`, l’induction d’identité basée vérifie une famille qui dépend à la fois
de l’extrémité `y` et du chemin lui-même. Une évidence au point de base, avec
la réflexivité, s’étend à toute extrémité et à tout chemin :

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` construit la preuve de réflexivité de `Path<a>(x, x)` dans ce
profil logique. Il n’introduit aucune hypothèse. `induction path` abstrait le
chemin et son extrémité droite hors du but et réduit l’obligation restante
au cas réflexif. Ici `exact(base)` fournit cette évidence. `cases path`
est équivalent pour les preuves d’identité ; les deux se composent avec `intro` et les autres
tactiques prises en charge. La même règle prend en charge des familles dans des univers explicites distincts.

Le certificat natif contient `IdElim(motive, base, path)`. Son motif a pour type
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`, sa base a pour type
`motive(x, Refl(x))` et son résultat a pour type `motive(y, path)`.
Il s’évalue vers la base uniquement lorsque le chemin se réduit vers la réflexivité. Le simple fait
d’avoir des extrémités égales ne rend pas une preuve neutre réflexive, et la règle
n’affirme pas que toutes les preuves d’une égalité coïncident. Le constructeur de certificat
existant `J` conserve sa sémantique de transport dépendant des extrémités.

### Hypothèses locales dépendantes {#dependent-local-hypotheses}

L’induction d’identité généralise automatiquement les hypothèses locales dont les types dépendent
de l’extrémité ou de la preuve d’égalité, y compris d’autres locales qui dépendent de ces
hypothèses. Cela fonctionne pour les paramètres de déclaration et les locales introduites par `intro`,
même lorsqu’une valeur dépendante apparaît avant le chemin dans la liste de paramètres :

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

Le motif d’induction quantifie `value` à chaque extrémité. Dans la branche réflexive,
`value` a pour type `p(x)`, donc `exact(value)` clôt cette branche. Le certificat
généré abstrait la valeur de branche avec un lambda, effectue l’induction d’identité
et applique la fonction résultante à `value: p(y)` d’origine. Le théorème
conserve tous ses paramètres et hypothèses d’origine ; aucune valeur existante n’est convertie
vers un type différent.

La généralisation préserve l’ordre de dépendance, le masquage lexical et les paramètres
d’univers explicites. Elle gère également les hypothèses dont les types mentionnent la preuve d’égalité
elle-même, et se compose avec d’autres inductions d’identité. Les noms locaux désignent leurs
valeurs de branche réintroduites. Les paramètres d’extrémité et de chemin eux-mêmes restent
disponibles avec leurs types d’origine ; utilisez `x` et `@builtin_refl(x)` pour exprimer
l’extrémité réflexive et la preuve dans un terme de branche.

Le porteur du chemin, l’origine fixe et les paramètres qu’ils requièrent demeurent fixes.
L’abstraction du but utilise un appariement structurel à portée et doit produire une famille
bien typée pour une extrémité et un chemin arbitraires. Une famille mal typée est rejetée ;
la généralisation ne justifie pas l’élimination à boucle fixe ni n’identifie des preuves
arbitraires. Réécrire une hypothèse nommée avec `rewrite ... at ...` reste une opération distincte,
non prise en charge dans ce profil. Les vérificateurs natifs comme le rejeu indépendant de certificats
Lean valident les fonctions dépendantes et éliminateurs d’identité générés à l’aide de leurs règles existantes.

Compilez le travailleur hôte autonome sans LLVM :

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

La chaîne d’outils Rust configurée du dépôt est requise. Un hôte de confiance exécute
`verum-source-replay --worker` avec une enveloppe source sur stdin, via le
superviseur partagé `verum_proof::process::run_worker`. L’exécution du travailleur est soumise
à des limites d’entrée/sortie, de temps réel, de CPU, de pile et de mémoire. L’utilisation directe du travailleur
est une interface de bas niveau ; le superviseur hôte fournit la borne de temps réel.

Un rapport réussi contient le SHA-256 complet du source, l’intervalle d’octets et le condensat
de la déclaration, l’identité de l’élaborateur, le télescope ordonné, la conclusion à portée,
la correspondance d’univers et le jugement natif. L’identité de l’élaborateur couvre
l’analyseur syntaxique et l’implémentation de traduction ; le vérificateur natif possède une identité
distincte. Les rejeux par substitution et par normalisation par évaluation doivent tous deux concorder
(sous `verum-native/1` ou sous `verum-native-funext/1` explicitement sélectionné).
Les consommateurs décodent la sortie du travailleur via `SourceReport::decode_bounded` ou
`SourceReport::decode_for`, qui appliquent une vérification itérative d’enveloppe de conteneurs JSON
en espace de pile `O(1)` (`REPORT_JSON_NESTING_LIMIT`) ainsi que les bornes structurelles
d’`AdmissionLimits`, afin que les rapports de preuve valides dépassant 128 conteneurs JSON se
décodent proprement sur des piles de threads ordinaires.
Le hachage du source identifie l’entrée ; il ne prouve pas que la traduction est correcte.
Des oracles indépendants énoncé/terme et des tests adversariaux de portée mettent cette
frontière supplémentaire à l’épreuve.

Noesis admet ce porteur en tant que `application/vnd.verum.source+json`. Seule la configuration
de démarrage de confiance sélectionne `--verum-source-checker /absolute/path` ; le contenu du corpus
et les requêtes distantes ne peuvent pas choisir un programme. Le moteur vérifie les identités de source
et d’intervalle, reconstruit l’énoncé complet à partir du télescope, vérifie
son égalité avec le type revendiqué du certificat et répète le rejeu natif à l’aide de
son propre vérificateur installé. Un désaccord entre élaborateur et natif est non concluant.

Les dépendances de source exact préservent les citations et révisions d’articles. Elles **ne certifient
pas** l’équivalence sémantique de la prose et de la formalisation. La restauration d’archive
préserve ces octets et ces liens, et la vérification est réexécutée.
Un rapport pour une révision ne peut pas certifier une preuve modifiée ni une révision future
au travers d’un instantané historique.

### Localiser les erreurs de source {#locating-source-errors}

Un rapport de source échoué peut inclure `diagnostic_span` : une plage d’octets UTF-8
semi-ouverte et le SHA-256 de ce fragment exact. Le condensat complet du source et
la déclaration sélectionnée lient son contexte. La plage est indépendante de l’intervalle de la
déclaration sélectionnée ; une erreur d’analyse de module peut survenir hors de cette déclaration.
Une plage vide marque un point d’insertion, y compris en fin d’entrée.

Un consommateur vérifie les bornes, les frontières UTF-8 et les deux condensats avant de surligner.
Les zones de texte utilisent des coordonnées UTF-16 et peuvent normaliser CRLF en LF : la navigation doit
tenir compte de cette projection sans modifier le source stocké. Si le texte,
la déclaration ou la projection ne correspond plus, le client demande une nouvelle vérification
au lieu de chercher un mot similaire ailleurs. Un inspecteur de graphe lit exactement
la révision vérifiée, sans jamais y substituer silencieusement la plus récente.

Le rapport conserve le diagnostic principal de l’analyseur syntaxique ou la plage d’élaboration connue
la plus interne. Ce n’est pas une liste d’erreurs exhaustive. Les rapports historiques sans ce
champ optionnel restent lisibles ; les rapports réussis l’omettent. Les coordonnées ne
confèrent aucune autorité de preuve. Les parenthèses groupent des expressions sans ajouter de règle
logique : le terme inclus doit passer les mêmes vérifications natives.

### Frontière source-vers-objectif {#source-to-goal-boundary}

Une déclaration source et un terme du noyau correctement typé sont des entrées différentes.
L’ancien pont compilateur/tactique est une API distincte du profil de source à portée
ci-dessus. Ses limites d’admission demeurent :

| Point d’entrée | Entrée acceptée ou refus explicite |
|---|---|
| `from_theorem_decl` | Propositions de théorèmes/lemmes sans paramètres ni prémisses dans le vocabulaire de propositions pris en charge ; les paramètres génériques, paramètres de valeur et clauses `requires` renvoient `UnsupportedExpression` |
| `elaborate_theorem` | Utilise la même conversion d’objectif et exige un corps de preuve pris en charge ; une traduction d’objectif non prise en charge ne produit aucun certificat |
| `from_fn_decl` | La conversion de contrat de fonction source renvoie `UnsupportedExpression` ; la signature, le résultat, la relation du corps et la sémantique des connecteurs ne sont pas fournis par ce pont |
| `from_refined_type` | La conversion de raffinement source renvoie `UnsupportedExpression` ; son type de base réel et son lieur ne sont pas remplacés par `Universe(0)` |
| `VerificationGoal` / `from_refinement` | La construction explicite d’objectif formel reste disponible ; `from_refinement` exige un `Term` du noyau fourni par l’appelant pour le type de base et un prédicat/contexte pris en charge |

Les API de bas niveau exigent des entrées formelles correctement portées. Elles n’établissent
pas une traduction d’une déclaration source arbitraire, et construire
un objectif ne le prouve pas. La vérification de contrats à l’exécution et par SMT côté compilateur
constituent des voies distinctes avec leurs propres preuves et frontières de confiance.

Les propositions littérales booléennes sortent de l’encodage pris en charge par le traducteur
de source. La CLI rapporte une élaboration non prise en charge comme `Skipped` ; une exécution dans
laquelle chaque théorème est ignoré échoue sauf si `--allow-empty` est demandé.
Un profil d’admission ne doit pas utiliser cette dérogation pour revendiquer une couverture de preuve.

Les atomes de proposition libres peuvent être généralisés comme paramètres formels opaques ;
cela est distinct de la traduction du type d’un paramètre source déclaré.
Noesis doit lier le `claimed_type` formel exact à son énoncé visé.
Une étiquette « vérifié » d’un producteur n’établit pas cette correspondance.
L’[exportateur de preuves externe](./proof-export.md) refuse les cibles de preuve tant qu’il ne peut pas
préserver exactement l’énoncé source typé.

La frontière source est implémentée dans
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
et [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs).

`Certificate.metadata` n’est pas inspecté pour l’acceptation logique. Un nom de théorème,
un chemin source, une étiquette de fondation ou un décompte de ressources revendiqué qui y est placé
ne doit accorder aucune autorité à un consommateur.

## Reproduire l’acceptation et le rejet {#reproduce-acceptance-and-rejection}

Depuis un dépôt du langage Verum, sélectionnez le binaire explicitement :

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

Le certificat d’identité doit être accepté. Le certificat à variable libre
doit être rejeté avec un diagnostic de variable non liée. Un échec d’installation,
d’analyse ou de processus n’est pas le résultat négatif attendu. Lorsqu’un
vérificateur nouvellement compilé est en cours d’évaluation, réglez `VERUM_BIN` sur cet
exécutable exact ; un exécutable installé globalement peut ne pas contenir les modifications du source.

Pour la collection de certificats intégrée au dépôt et les mécanismes de comparaison :

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Il s’agit de vérifications distinctes. L’audit de bibliothèque exerce les certificats
conservés. La comparaison en processus inclut les algorithmes direct et NbE
ainsi qu’une enveloppe adossée à un manifeste autour de l’algorithme direct. La comparaison Lean
exécute le vérificateur de référence de Verum écrit en Lean ; elle ne
prouve pas chaque théorème Verum dans la logique objet propre de Lean.
Les outils étrangers manquants, les entrées ignorées et les désaccords entre vérificateurs doivent rester
visibles dans le rapport. Noesis doit exiger que les vérifications sélectionnées s’achèvent
avant de publier un reçu d’acceptation.

Pour la propriété du source et des tests, voir
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
et les [exemples canoniques](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples).

## Limites de la reconstruction à partir des diagnostics {#limits-of-reconstruction-from-diagnostics}

Si deux historiques produisent des diagnostics conservés identiques mais exigent des
réponses différentes à une requête historique, aucun décodeur total de ces diagnostics ne peut répondre
correctement pour les deux. Cela exige l’égalité de la représentation conservée **complète** ;
l’égalité d’un sous-ensemble sélectionné de champs est insuffisante.
Le résultat général est prouvé dans `VerumExternalReplay.DiagnosticFactorization`
et vérifié sous forme de certificats portables par
`verification/certificates/check_diagnostic_fibres.py`. L’appliquer à une implémentation de stockage
ou de fusion nécessite des preuves distinctes pour la collision de projection
et les réponses différentes. Cela ne certifie pas cette implémentation.

## Preuves que Noesis doit conserver {#evidence-that-noesis-must-retain}

Ce qui suit est un contrat de consommateur, distinct du format filaire `.vproof`
actuel. Il peut être implémenté sans dépendre de SYNARC.

| Enregistrement | Signification requise |
|---|---|
| Énoncé | Énoncé formel exact, son encodage et un lien stable vers l’affirmation lisible par un humain |
| Environnement | Hypothèses, définitions, imports et leurs identités de contenu ; la fondation logique sélectionnée |
| Artefact | Octets exacts du certificat et un condensat de contenu ; provenance du producteur |
| Profil de vérificateur | Identité de l’exécutable, version du vérificateur/calcul, politique de décodage et invocation |
| Politique de ressources | Limites déclarées, utilisation observée lorsqu’elle est disponible, issue de dépassement de délai ou d’épuisement |
| Résultat | Accepté par ce profil, certificat rejeté ou vérification incomplète/indisponible, avec diagnostics |
| Traduction | Énoncés source/cible et preuve que leurs significations visées correspondent |

Un certificat rejeté ne prouve pas la négation de son théorème revendiqué.
Une vérification incomplète ne prouve ni le théorème ni sa négation. Une vérification
réussie prouve le jugement formel sous les hypothèses du profil ; elle ne
vérifie ni une glose en langue naturelle ni une affirmation empirique sur le monde.

Chaque changement de dépendance crée un nouveau contexte de vérification. Les résultats ne peuvent
être réutilisés que lorsque les identités complètes de l’énoncé, de l’environnement et de la politique
correspondent toujours, ou qu’un transport vérifié établit la préservation requise. Un
titre de théorème ou une chaîne de citation identique est insuffisant. Conservez
l’ancien reçu pour son ancien contexte au lieu d’en réécrire silencieusement le sens.

## Fondations et traductions {#foundations-and-translations}

`foundation_profile::FoundationDistribution` classe les citations de cadre
déclarées, signale les noms non résolus et vérifie une collection finie
d’incompatibilités connues. En particulier, le conflit UIP/univalence doit
être interprété à la même portée de type/d’univers : UIP pour une famille restreinte
d’ensembles diffère de l’assertion d’UIP pour tous les types dans un univers
univalent. Une étiquette de catégorie seule ne peut pas trancher cette distinction.

Noesis doit séparer les environnements de théories et rendre les interprétations
explicites. Pour une traduction `T` d’une théorie `A` vers une théorie `B`, la préservation
de preuve exige une application justifiée de chaque dérivation source admise
`A ⊢ p : P` vers une dérivation cible `B ⊢ T(p) : T(P)`, avec les hypothèses traduites
enregistrées. Fidélité, conservativité et équivalence sont des
propriétés plus fortes et nécessitent leurs propres arguments. Un fichier cible qui
introduit `T(P)` comme axiome a enregistré une hypothèse, et non transporté
sa preuve source.

L’[export de preuves](./proof-export.md) et le
[rejeu par prouveur externe](../architecture/external-prover-verification.md)
doivent donc être classés selon l’artefact qu’ils vérifient réellement :
les échafaudages d’énoncés, les dérivations formelles et les exports de métathéorie
conditionnelle ont une force probante différente.

## Discipline des ressources {#resource-discipline}

L’admission native de certificats vérifie la portée des lieurs lors du parcours structurel.
Une variable hors portée produit `unbound_variable` à l’étape `admission`,
y compris pour les occurrences dans des arguments ignorés, champs de types de données et branches
d’induction. La réussite de la validation de portée n’implique pas la réussite du contrôle de typage.

Un service de preuve accepte des artefacts non fiables. Les limites doivent couvrir le décodage,
la taille et la profondeur des termes, la conversion, les allocations et le processus externe. Un compteur
de carburant sur une routine de réduction ne borne pas l’ensemble de la transaction de vérification
ni son pic de RAM. Utilisez l’isolation de processus et des limites de ressources externes
lorsque le vérificateur sélectionné ne fournit pas ces garanties.

Le contrat visé est monotone en évidence : l’épuisement d’un budget n’accorde
aucune nouvelle autorité logique. Un service peut réessayer avec un budget plus élevé tout en
conservant l’énoncé et l’environnement. Son reçu doit distinguer une
tentative bornée d’un rejet achevé et ne doit pas transformer une forme normale
tronquée en une forme normale affirmée.

## Ce que cette architecture rend possible {#what-this-architecture-makes-possible}

L’orientation utile de Verum est une interface commune et inspectable entre
code exécutable, termes de preuve et dépendances de théories. Pour Noesis, cela
prend en charge plusieurs capacités concrètes :

- **Réutilisation des connaissances consciente des hypothèses :** préserver quels résultats restent
  disponibles lorsqu’une fondation, une définition ou un théorème importé change.
- **Travail inter-théories vérifié :** séparer les traductions de vocabulaire des
  interprétations préservant les preuves et conserver les obligations de chaque pont.
- **Producteurs de preuves multiples :** humains, tactiques, solveurs et agents cognitifs
  peuvent proposer des artefacts via la même interface d’admission. Leur identité
  ne modifie pas l’exigence de preuve.
- **Vérification bornée et révisable :** garder le travail inachevé exploitable,
  reproductible et distinct des affirmations établies.

Il s’agit d’exigences architecturales dotées d’interfaces testables. L’achèvement
signifie qu’un adaptateur réel préserve ces distinctions tout au long de l’import, de la vérification,
du stockage et de la récupération. Le profil ne présuppose ni un décideur général de cohérence,
ni une fondation universelle, ni une traduction automatique de preuves.
