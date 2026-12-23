---
id: "page:/fr/blog/ai-agents-tests-and-proofs"
slug: "/fr/blog/ai-agents-tests-and-proofs"
title: "Agents d’IA, huit réponses justes et un contrat enfreint"
description: "Comment examiner une modification proposée par un agent d’IA dans Verum quand toutes les réponses sont justes. Suivons un appel et vérifions la portée exacte de la preuve."
publishedAt: "2026-10-28"
authors: ["Équipe Verum"]
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
locale: "fr"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "8f6db5bc9710b8e0"
---

# Agents d’IA, huit réponses justes et un contrat enfreint {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog d’ingénierie de Verum](/fr/blog) · 3 / 3 · *Publié le 2026-10-28 · Équipe Verum*

Confiez à un agent de programmation une fonction à trois paramètres booléens et demandez-lui de tester toutes les combinaisons. Il peut dresser une table de vérité complète, comparer chaque case à une spécification rédigée indépendamment et tout de même passer à côté d’un défaut.

Voici un exercice de revue de code tiré d’un [petit exemple en Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr). Que demanderiez-vous à l’agent de consigner **en plus de la valeur de retour** ?

## Ce qui manque à une table de vérité irréprochable {#the-feedback-loop-can-validate-its-own-misunderstanding}

La fonction `publish(ready, requested, accepted)` doit renvoyer vrai si et seulement si ses trois arguments sont vrais. Si `ready && requested` est vrai, elle appelle `checked_finish(ready, accepted)`. Sinon, elle renvoie faux. La fonction auxiliaire appelle `finish`, dont le corps calcule `ready && accepted`. Les deux fonctions auxiliaires exigent que `ready` soit vrai.

Imaginons qu’une modification réduise la condition à `requested`. Son auteur fait valoir que `finish` vérifie déjà si tout est prêt. Développez les expressions booléennes sur le papier et vous lui donnerez raison pour chacun des résultats. Mais la modification permet aussi d’appeler une fonction auxiliaire en dehors de son domaine de définition.

## Modifiez une condition et suivez l’appel {#more-execution-is-not-necessarily-more-discrimination}

```diff
-    if ready && requested {
+    if requested {
```

Prenons `(false, true, true)`. La version initiale renvoie faux immédiatement. La version modifiée appelle `checked_finish(false, true)`. Si l’on évalue les corps des fonctions comme des formules booléennes, on obtient toujours faux. Une exécution qui contrôle les préconditions peut s’arrêter dès l’appel.

Demandez à l’agent un test qui distingue ces deux chemins. Une trace permet de savoir si la fonction auxiliaire a été exécutée. On peut aller plus loin et vérifier que chaque appel accessible satisfait sa précondition. Les [tests de vérification à partir du code source](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite.rs) examinent cinq obligations dans cet exemple, un contrat par fonction et une précondition à chacun des deux points d’appel. Énumérer les sorties laisse échapper cette seconde dimension.

## Qui peut modifier le critère d’acceptation ? {#a-green-target-can-move-while-the-agent-is-pursuing-it}

Pour faire passer le contrôle, l’agent pourrait supprimer `requires ready`. Il accorderait ainsi un nouveau droit à tous les appelants. Une future implémentation de `finish` pourrait pourtant compter sur cet état de préparation dès l’ouverture d’une ressource. La personne responsable du contrat doit décider s’il convient d’élargir le domaine et examiner toutes les implémentations qui en dépendent.

Nous demandons à voir séparément les modifications du contrat. Quelques lignes sur ce que les appelants peuvent désormais faire sont souvent plus instructives qu’une page de tests générés.

## Conservez un échec reproductible après une refonte {#repositories-evolve-their-obligations-must-survive}

Gardez les données d’entrée et expliquez leur intérêt. Si le corps de la fonction auxiliaire est intégré au point d’appel, vérifier son nom perd son sens. La règle « publier uniquement lorsque tout est prêt » peut subsister. Pour justifier cette formulation, indiquez quelle opération publie réellement les données. Notre exemple booléen ne comporte aucun stockage et n’offre aucune garantie de persistance.

## Sur quoi repose le compte rendu ? {#the-report-is-another-artifact-to-verify}

Pour un contrôle négatif, précisez à quel stade le rejet intervient. Une dépendance manquante peut interrompre le processus avant que le vérificateur n’atteigne l’appel. Conservez le texte source exact, la déclaration choisie, l’identité de l’outil, la commande, le code de sortie et la réponse complète. Une autre personne doit pouvoir relancer la vérification et retrouver la même obligation.

## Ce que révèle un redémarrage {#why-stateful-systems-expose-the-weakness}

Supposons qu’un service s’engage à conserver toute version confirmée après un redémarrage. Suspendez l’écriture entre la mise en file d’attente et la validation durable. Si le service confirme la version, arrêtez le processus, rouvrez le stockage et lisez cette version à partir de son identifiant. Un contrôle limité à la mise en file laisserait passer la perte. Même le contrôle de persistance laisserait passer un service qui ne confirme jamais rien. Une exigence de progression distincte doit préciser quand un service en bon état est tenu de répondre au client.

## Ce que nous avons appris avec SYNARC {#lessons-from-an-agent-developed-learning-system}

Notre collaboration avec [SYNARC](https://synarc.ai) nous a confrontés à la même question lors de l’évaluation d’un système apprenant. Trois exemples illustrent comment le choix de l’observation modifie la conclusion.

### Quand a-t-on intérêt à réunir deux historiques ? {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

Le prédicteur binaire de Krichevsky–Trofimov (KT) initialise le compteur de chaque symbole à ½. Soit `Q` la probabilité qu’il attribue à une suite ordonnée de symboles. Coder deux mots séparément ramène les compteurs à leur valeur initiale entre les deux. Les réunir conserve les effectifs du premier mot.

Avec un poids fixé à un tiers, la fusion est avantageuse si la probabilité du mot concaténé divisée par le produit des probabilités séparées dépasse trois. Prenons seize zéros suivis de seize autres zéros ou de seize uns. Le [modèle en Lean](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean) déduit les deux rapports du prédicteur séquentiel.

$$
\frac{Q(0^{32})}{Q(0^{16})\,Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
$$

$$
\frac{Q(0^{16}1^{16})}{Q(0^{16})\,Q(1^{16})}
=\frac{1}{601080390}<1.
$$

Pour des lancers indépendants d’une pièce équilibrée, chacune de ces suites complètes a une probabilité de `2⁻³²`. La première amortit le coût de la fusion. La seconde est perdante avant même de le payer. La perte persiste pour des séries opposées de toute longueur `n` strictement positive. Après `j` uns, la probabilité du prochain un a le même numérateur `j + 1/2` dans les deux cas, mais le dénominateur après fusion vaut `n + j + 1` au lieu de `j + 1`. Chaque facteur est plus petit. Une même loi de probabilité à la source ne garantit donc aucun seuil de longueur à partir duquel la fusion serait toujours rentable.

Prouver que la première fraction dépasse trois ne règle que la question arithmétique. Le lien avec le prédicteur fait l’objet de [contrôles et de variantes délibérément fausses](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py).

### Une action ultérieure distingue deux observations identiques {#equal-observations-now-do-not-imply-equal-behavior-later}

Si seule la parité est visible, les états 0 et 2 se confondent. Effectuons une division entière par deux et observons de nouveau. L’un est pair, l’autre impair. Avant de fusionner deux états, vérifiez que chaque action autorisée préserve l’équivalence proposée. Pour des transitions déterministes, cette condition et l’égalité des observations présentes suffisent à établir par récurrence leur égalité le long de toute suite finie d’actions.

### Une réinitialisation peut effacer l’événement évalué {#a-successful-reset-can-erase-the-event-being-judged}

Une action clôt un épisode. La réinitialisation fournit la première observation du suivant. Sur quelle observation faut-il entraîner le prédicteur pour l’action initiale ? Le [modèle de capture des actions](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean) les conserve dans deux champs distincts. Un redémarrage réussi ne peut pas remplacer une observation finale manquante.

### Testez l’évaluateur en omettant volontairement une entrée {#the-evaluator-itself-can-be-wrong}

Le [vérificateur des exports](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py) compare les enregistrements reçus au modèle. Lesquels lui sont parvenus ? Si le producteur omet un épisode entier qui a échoué, le fichier peut rester parfaitement cohérent. Pour déceler cette omission, comparez l’export à un journal indépendant des actions envoyées. L’accord sur les cas fournis ne dit rien de celui qui manque.

## Figez la prédiction avant de révéler le résultat {#frontier-ai-adds-a-moving-evaluator}

Avec un prédicteur adaptatif, enregistrez la prédiction et la version de l’état qui l’a produite avant de dévoiler l’observation suivante. Évaluez la prédiction enregistrée, puis autorisez la mise à jour. En guise de contrôle, changez uniquement l’observation future en conservant le même historique et les mêmes tirages aléatoires. Si la prédiction antérieure change, cherchez comment des informations ont remonté le temps. Un bon résultat reproductible peut aussi reproduire une fuite de données.

## Ce qu’un vérificateur de preuves peut établir {#proof-producing-agents-need-an-independent-checker-too}

On veut déduire `x < 8` de `x == 7`. Remplacez la conclusion par `x == 8`. L’affectation `x = 7` satisfait la prémisse et réfute le nouvel énoncé. C’est un **modèle de la prémisse et de la négation de la conclusion**. Un certificat de preuve contient une dérivation d’un jugement précis. Le vérificateur peut la valider sous les hypothèses déclarées.

Rendez maintenant la prémisse contradictoire. Les deux implications sont vraies, mais aucune ne décrit un appel possible. Nous demandons donc séparément un témoin qui satisfait les préconditions.

## Confiez à l’agent une tâche reproductible en Verum {#the-verum-workflow-we-want-to-make-ordinary}

Enregistrez l’exemple donné en lien dans `contracted_transition.vr`. Avec `jq` et `verum-source-replay` dans le `PATH`, exécutez ces commandes dans le même répertoire. La requête et la réponse complète seront conservées pour la revue.

```bash
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, diagnostic, obligations: .implementation.obligations}' report.json
```

1. Suivez le [guide de vérification native](/fr/docs/tooling/native-proof-replay). Insérez l’exemple complet dans le champ `source` de la requête JSON, choisissez `verum-source-finite/1` et donnez à `declaration` la valeur `publish`. Transmettez la requête sur l’entrée standard de `verum-source-replay --worker`. Dans notre essai, le champ `status` de la réponse JSON valait `verified` et `implementation.obligations` comptait cinq entrées. Examinez les plages de code des appels.
2. Modifiez la condition de branchement. **Le processus a renvoyé le code de sortie 0 dans les deux cas.** Après modification, `status` valait `rejected`, `diagnostic.code` indiquait `type_mismatch` et `diagnostic.message` désignait l’obligation `BodyCall` dans `publish`. Une syntaxe non prise en charge ou un budget épuisé laisse la question ouverte.
3. Sélectionnez `finish` et utilisez `--check-requires`. Consultez `implementation.requires_evidence.status`. Nous avons obtenu `inhabited` avec un témoin satisfaisant `ready = true`. Les [tests du processus de vérification](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite_requires_worker.rs) montrent aussi une implication prouvée sous `a && !a` avec le statut `empty`. L’absence de précondition donne `unconditional`. Avec `inconclusive`, l’existence d’une entrée admissible reste à établir.
4. Vérifiez à nouveau le certificat de manière indépendante pour l’énoncé attendu. Le test de régression retire une preuve auxiliaire et exige que les deux procédures natives rejettent l’ensemble modifié.

## Quelle conclusion accepterions-nous ? {#what-exists-and-what-remains-to-build}

Le compilateur consigne des métadonnées de vérification dans [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs). La [chaîne de vérification](/fr/docs/architecture/verification-pipeline) et la revérification à partir du code source apportent des éléments différents. Ici, nous accepterions un énoncé vérifié sur les fonctions traduites et leurs appels. Nous demanderions toujours à l’équipe du service de mener l’expérience du redémarrage avec le binaire destiné à la distribution.

Dans cette série, nous avons déjà vu [comment exprimer l’intention d’un programme en Verum](/fr/blog/verum-examined) et [comment décrire l’architecture par les types](/fr/blog/architecture-as-types).
