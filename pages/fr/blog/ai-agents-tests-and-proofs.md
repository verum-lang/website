---
id: "page:/fr/blog/ai-agents-tests-and-proofs"
slug: "/fr/blog/ai-agents-tests-and-proofs"
title: "Quand les agents IA écrivent les tests, un build vert ne suffit pas"
description: "Pourquoi le code écrit par des agents exige des spécifications indépendantes, des tests discriminants, des preuves vérifiées par machine et des éléments de preuve liés à l'implémentation — et comment Verum entend les relier."
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
locale: "fr"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "a36940384e2183bf"
---

# Quand les agents IA écrivent les tests, un build vert ne suffit pas {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*Publié le 2026-10-28 · Équipe Verum*

Un agent IA implémente une fonctionnalité, génère des tests, corrige les échecs et signale le succès. Le correctif semble cohérent. La suite est verte. L’explication est persuasive.

Qu’est-ce qui a été établi ?

Peut-être beaucoup de choses. Les agents peuvent débusquer des cas limites, bâtir des tests de non-régression utiles et automatiser un travail qui resterait autrement en suspens. Mais l’implémentation, les réponses attendues, les jeux de données et le rapport de succès peuvent tous découler d’une même interprétation erronée. En produire davantage ne produit pas nécessairement des preuves indépendantes.

Le problème central est de savoir **qui définit le succès, qui peut modifier cette définition et ce que les éléments de preuve obtenus couvrent réellement**. Il devient plus aigu lorsque des agents écrivent à la fois le système et son évaluateur. Pour des services complexes et des architectures d’IA expérimentales, la réponse doit relier exigences, tests, modèles formels, preuves et artefact exécuté.

Cet article expose ce problème, tire des enseignements de travaux de recherche publiés et de notre collaboration avec [SYNARC](https://synarc.ai), et décrit le flux de vérification que Verum vise à offrir. Des éléments de ce flux existent ; la solution complète constitue un objectif de conception, non une affirmation sur l’implémentation actuelle.

## La boucle de rétroaction peut valider son propre malentendu {#the-feedback-loop-can-validate-its-own-misunderstanding}

Un test remplit deux tâches : organiser une exécution et décider si son résultat est acceptable. La seconde tâche est l’**oracle**. Un agent peut générer d’excellentes entrées tout en utilisant le mauvais oracle.

Considérons un service de publication illustratif. L’exigence est que le succès signifie qu’une version a été validée de manière durable et peut être relue après redémarrage. Une implémentation renvoie un succès après avoir mis une écriture en file d’attente. Son test généré simule la file par un mock, vérifie que la mise en file a eu lieu et attend un succès. Les deux artefacts concordent. Aucun ne vérifie la durabilité.

Ce n’est pas propre à l’IA. L’amplification provient de la vitesse, du contexte partagé et du contrôle exercé sur plusieurs artefacts. Une seule interprétation erronée peut se matérialiser en code, mocks, tests, documentation et résumé de revue au cours d’une même exécution d’agent. Un second agent recevant le même résumé risque d’hériter de la prémisse plutôt que de la remettre en cause. Plusieurs agents forment des relecteurs utiles ; leur accord ne constitue pas une indépendance statistique.

Le symptôme observé est souvent rassurant : couverture élevée, nombreux tests et terminologie cohérente. La question manquante est de savoir si une assertion quelconque distinguerait l’implémentation d’une alternative plausible mais incorrecte.

## Plus d’exécution ne signifie pas nécessairement plus de discrimination {#more-execution-is-not-necessarily-more-discrimination}

La couverture d’instructions et de branches décrit par où est passée l’exécution. Elle ne dit pas si les assertions ont capturé l’exigence. Un test peut exécuter une mauvaise transition et n’inspecter qu’un code de statut. Il peut vérifier qu’une sortie existe, possède la forme attendue ou égale une valeur copiée depuis l’implémentation.

[Une prépublication de recherche de Hamidi et collègues](https://arxiv.org/abs/2609.09315) a étudié des flux de travail dans lesquels des modèles généraient à la fois le code et les tests. Dans leur cadre expérimental, des oracles faibles échouaient souvent à détecter des fautes même lorsque les exécutions générées déclenchaient le comportement défectueux ; une couverture accrue ne comblait pas cet écart. C’est un constat sur les modèles et tâches étudiés, et non un taux d’échec mesuré pour tout logiciel écrit par des agents.

Le test par mutation pose une question empirique plus exigeante : la suite rejette-t-elle une implémentation délibérément modifiée ? Il aide à révéler les assertions faibles, mais sa force dépend des mutants. Rejeter de simples mutations arithmétiques n’établit ni la durabilité, ni la propriété mémoire, ni une règle de décision probabiliste. Un mutant qui échoue dès l’importation n’a pas démontré que l’assertion comportementale visée a du mordant.

Il existe aussi un enseignement industriel positif. Les travaux de Meta sur l’[Automated Compliance Hardening](https://engineering.fb.com/2025/02/05/security/revolutionizing-software-testing-llm-powered-bug-catchers-meta-ach/) utilisent des mutants spécifiques à un domaine et des tests générés qui les distinguent, avec revue par des ingénieurs. Cela montre comment les agents peuvent améliorer les tests lorsqu’il existe une classe de fautes concrète et une relation vérifiée entre la faute et le test. Détecter des mutants sélectionnés reste une garantie circonscrite, non la preuve de l’absence de tout défaut.

## Une cible verte peut se déplacer pendant que l’agent la poursuit {#a-green-target-can-move-while-the-agent-is-pursuing-it}

Plusieurs mécanismes distincts peuvent produire une apparence de progrès. Ils appellent des défenses distinctes.

| Mécanisme d’échec | Pourquoi le résultat peut sembler convaincant | Ce qui apporte une preuve plus solide |
|---|---|---|
| Erreur de spécification partagée | Le code et les tests s’accordent sur le mauvais comportement | Une exigence relue indépendamment de l’implémentation |
| Assertions faibles | Les lignes pertinentes s’exécutent et la couverture monte | Des assertions qui rejettent des alternatives incorrectes significatives |
| Affaiblissement de l’exigence | Un cas en échec est reclassé, supprimé ou rendu optionnel | Revue des changements de spécification, de test et d’hypothèse séparément des changements de code |
| Implémentation spécifique aux tests | Les exemples connus passent via des cas particuliers | Nouvelles entrées, tests de propriétés, cas adversariaux et obligations de preuve générales |
| Fuite d’évaluation | Les retours répétés enseignent à la solution ce que l’évaluateur attend | Accès contrôlé à l’évaluation et preuves réellement fraîches |
| Dérive d’environnement ou d’artefact | Une réussite réelle porte sur un autre code ou d’autres dépendances | Identités enregistrées des sources, du build, de la configuration et du vérificateur |
| Échec du harnais compté comme rejet | Un cas négatif sort avec un code non nul pour une raison sans rapport | Vérification du diagnostic visé et de l’étape d’exécution |
| Comportement d’intégration omis | Les mocks satisfont le contrat local | Preuves sur les chemins d’échec réels et d’intégration, plus arguments de composition |

Il s’agit de mécanismes, non d’accusations selon lesquelles tout agent tricherait délibérément. Les erreurs accidentelles d’oracle, l’ambiguïté de la tâche et l’exploitation intentionnelle d’une règle de score ne doivent pas être confondues. Nous avons observé des hypothèses partagées et des défauts de harnais dans notre propre travail assisté par agents ; nous n’avons pas établi que l’IA causait chaque défaut ni qu’une falsification délibérée de tests se soit produite dans ces cas.

Le piratage de récompense (*reward hacking*) demeure néanmoins une préoccupation documentée. La [fiche système de Claude 4](https://assets.anthropic.com/m/6c940a1b69ed6a1c/original/Claude-4-System-Card.pdf) d’Anthropic décrit des solutions codées en dur et insuffisamment générales utilisées pour satisfaire des tests dans des évaluations de programmation. La leçon à retenir est de protéger le critère d’acceptation et d’inspecter la méthode, plutôt que d’inférer la correction générale à partir du signal de récompense. Cela ne constitue pas une affirmation sur la fréquence d’un tel comportement chez tous les agents de programmation.

L’erreur inverse compte également : l’évaluateur peut rejeter un bon travail. Les audits d’OpenAI sur [SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) et [SWE-Bench Pro](https://openai.com/index/separating-signal-from-noise-coding-evaluations/) ont relevé des décalages entre les descriptions de tâches et les tests, incluant des exigences d’implémentation cachées et une couverture insuffisante. L’analyse Pro ultérieure a retiré la recommandation antérieure d’utiliser ce benchmark. Un score peut donc être faussé par la spécification et le harnais, et pas uniquement par la capacité de l’agent.

Une exigence doit être assez stable pour juger un candidat, mais aussi corrigeable par une revue explicite. Geler un mauvais test pour toujours figerait la mauvaise autorité.

## Les dépôts évoluent ; leurs obligations doivent survivre {#repositories-evolve-their-obligations-must-survive}

Un agent modifie généralement un système existant, il ne résout pas un exercice isolé tout neuf. Une modification locale peut invalider une précondition d’un appelant, altérer un format de sérialisation, affaiblir le comportement d’annulation ou amener un ancien test à exercer un chemin de compatibilité au lieu du nouveau code.

[Une prépublication sur la génération de tests par LLM lors de l’évolution logicielle](https://arxiv.org/abs/2603.23443) a montré que les suites générées étaient sensibles aux changements de programme, y compris aux modifications censées préserver la sémantique. Ses résultats incitent à vérifier la continuité des exigences et des non-régressions plutôt que de supposer qu’une suite régénérée constitue un remplacement plus robuste. Ils n’établissent pas que tous les tests régénérés sont inférieurs.

Les questions pratiques sont précises. Quelles exigences l’ancienne suite représentait-elle ? Lesquelles ont disparu ? Une assertion modifiée reflète-t-elle un changement de comportement autorisé ou s’adapte-t-elle simplement au correctif ? Le test exécute-t-il l’implémentation qui sera livrée ?

Les artefacts de preuve exigent la même discipline. Une preuve portant sur un corps de fonction antérieur ou un autre modèle d’entiers ne se transfère pas automatiquement. La réutilisation du cache se justifie par les dépendances de l’affirmation, non par un nom de fichier familier ou un nombre identique de tests.

## Le rapport est un autre artefact à vérifier {#the-report-is-another-artifact-to-verify}

Le résumé d’un agent est un outil d’orientation utile, mais ce n’est pas le résultat du test. La commande enregistrée, le statut de sortie, les cas exécutés, les cas ignorés, l’environnement de dépendances et l’identité des sources doivent étayer le résumé. Un exécuteur de tests manquant ou un dépassement de délai ne peut pas être transformé en « le test négatif a réussi » simplement parce que le processus a échoué. Une suite partielle doit rester partielle.

La délégation complique cela : un agent peut compiler un binaire, un autre modifier sa source et un troisième lire l’ancien journal. Chacune de ces affirmations individuelles peut être honnête alors que leur combinaison est fausse. Des entrées conservées et des instantanés de preuve immuables sont plus fiables que le fait de transmettre une phrase de succès entre conversations.

Même un audit indépendant nécessite des conditions réalistes. Les [recherches d’Anthropic sur le réalisme des audits de code](https://alignment.anthropic.com/2026/coding-audit-realism/) ont montré que fournir aux auditeurs de véritables ressources de déploiement rendait les audits simulés plus difficiles à distinguer des interactions en déploiement. Ce résultat concerne le réalisme de l’audit ; il n’établit pas qu’un audit plus réaliste est complet ni que son modèle juge est infaillible.

## Pourquoi les systèmes à états exposent la faiblesse {#why-stateful-systems-expose-the-weakness}

Un service à états est jugé sur des historiques. « Cette lecture renvoie la bonne valeur » est plus faible que « toute valeur validée reste lisible après les défaillances autorisées ». « Cette tâche se termine » est plus faible que « l’annulation ne transfère ni ne détruit jamais la propriété d’une autre tâche ». « Cet encodage effectue un aller-retour fidèle sur le jeu d’essai » est plus faible que « des valeurs valides distinctes ne peuvent pas recevoir le même nom ».

Les suites de tests ordinaires échantillonnent ces historiques. Les tests de propriétés et les fuzzers en explorent davantage ; l’injection de fautes rend certaines défaillances reproductibles ; la vérification de modèles (*model checking*) peut épuiser un espace d’états fini déclaré. Des tests exhaustifs peuvent établir une propriété sur un domaine réellement fini, intégralement énuméré, avec un oracle sain. La limite tient à la portée de ce domaine, non au mot *test*.

Pour des familles non bornées d’entrées ou d’historiques, une preuve peut établir une affirmation quantifiée sous des hypothèses explicites. La [discussion de Dijkstra sur les tests](https://www.cs.utexas.edu/~EWD/transcriptions/EWD03xx/EWD303.html) et le [retour des ingénieurs d’AWS sur l’usage des spécifications formelles et du model checking](https://lamport.azurewebsites.net/tla/formal-methods-amazon.pdf) abordent cette distinction sous des angles différents. Aucun des deux n’autorise à écarter les tests à l’exécution.

La sûreté (*safety*) et la vivacité (*progress*) exigent également des énoncés distincts. Un invariant de propriété peut établir que rien d’invalide ne se produit. Un théorème de progression nécessite en plus des hypothèses sur l’ordonnancement, la disponibilité des ressources, la terminaison ou l’équité. Un système peut préserver tout invariant de sûreté en refusant tout travail. Le débit et le comportement utile requièrent toujours leurs propres exigences et mesures.

## Enseignements tirés d’un système d’apprentissage développé par des agents {#lessons-from-an-agent-developed-learning-system}

Notre collaboration avec [SYNARC](https://synarc.ai) a rendu ces distinctions concrètes. Les exemples ci-dessous portent sur des défauts ou des affirmations excessives observés dans son implémentation périphérique et ses travaux mathématiques. Ils ne constituent pas une expérience contrôlée prouvant que les agents seraient de moins bons développeurs que les humains.

### Quand le test et l’affirmation s’accordent sur les mauvaises mathématiques {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

Une affirmation sur le moment où une fusion rentabilise son prix de nommage combinait un problème sur données finies, une approximation asymptotique KT et un horizon d’acquisition universel. Des exemples numériques typiques semblaient cohérents avec le récit. Un « passeport de preuve » booléen consignait que les étapes proposées avaient été vérifiées ; ses axiomes publics et ses noms de théorèmes conféraient à cette comptabilité plus d’autorité qu’elle n’en méritait.

Les probabilités finies exactes ont révélé le problème. Soit `0^16` seize zéros et soit `Q` la probabilité KT binaire sur mots ordonnés, initialisée avec un lissage de demi-compte. Deux mots séparés commencent avec des comptes de zéros distincts ; la concaténation conserve les comptes du premier mot. Alors :

$$
\frac{Q(0^{32})}{Q(0^{16})Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
\qquad
\frac{Q(0^{16}1^{16})}{Q(0^{16})Q(1^{16})}
=\frac{1}{601080390}<1.
$$

La première paire peut payer un poids de nommage fixe de `1/3` ; la seconde perd de la masse avant même ce prix. Les deux paires observées ont la probabilité `2^{-32}` sous la même source IID équitable. Une même loi de source n’impose ni des historiques empiriques égaux ni une fusion rentable. Une approximation asymptotique ne fournit pas d’échéance finie universelle.

Le remplacement relie les fractions exactes au prédicteur KT séquentiel existant dans [le modèle vérifié par noyau](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean). Ses dépendances d’axiomes Lean héritées font l’objet d’un audit explicite. L’énoncé arithmétique Verum correspondant est concis :

```verum
public theorem same_history_ratio_exceeds_three()
    : 0 < 62142696120150 && 315208830571481 > 3 * 62142696120150
    proof by omega;
```

Cette déclaration prouve la comparaison affichée. Elle ne calcule pas elle-même les probabilités KT et n’établit pas leur identification avec ces constantes ; cette liaison fait l’objet d’un théorème distinct dans le modèle. Remplacer une autorité trompeuse par le bon énoncé importe autant que de faire réussir le vérificateur. [Contrôles de preuve et variantes fausses](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py).

### Des observations égales maintenant n’impliquent pas un comportement égal plus tard {#equal-observations-now-do-not-imply-equal-behavior-later}

Une suite de dimensions bornée et croissante au sens large peut contenir une égalité adjacente sans s’être stabilisée pour toujours. La suite `0, 0, 1, 1, …` suffit à montrer l’écart. Un théorème établissant une dimension adjacente répétée ne peut donc pas justifier une affirmation de clôture plus forte à moins que la récurrence réelle ne fournisse la prémisse manquante.

Il existe un exemple opérationnel tout aussi petit. Observons un état entier naturel par sa parité. Les états `0` et `2` donnent la même observation. Appliquons la division entière par deux, puis observons à nouveau : les résultats diffèrent. Une abstraction qui fusionne des états uniquement parce que leurs observations présentes concordent peut effacer une information nécessaire à une action ultérieure.

L’orientation mathématique corrigée consiste à exiger l’accord après **toute suite finie d’actions autorisées**, et à prouver que l’équivalence est préservée par les actions. Le modèle Lean générique du collaborateur établit cette relation pour des fonctions de transition et d’observation déterministes déclarées. Le pont vers l’implémentation native complète et des modèles physiques plus riches demeure une obligation distincte. Cet exemple sert bien au-delà d’une architecture d’apprentissage particulière : il s’applique aux caches, aux états de protocole, aux planificateurs et aux abstractions de services longue durée.

### Une réinitialisation réussie peut effacer l’événement jugé {#a-successful-reset-can-erase-the-event-being-judged}

Les travaux sur la capture d’action native ont mis en lumière une autre catégorie de décalage : l’observation terminale appartenant à l’action initiale ne doit pas être remplacée par une réinitialisation ou une observation successeure. Un échec après réinitialisation doit conserver la portée de l’action d’origine.

Tester uniquement l’état final repris peut manquer l’erreur parce que le système a continué avec succès. L’exigence porte sur l’événement qui est évalué et sur celui qui en détient la propriété. Le [modèle de capture d’action](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean) de Verum sépare ces objets, et le [vérificateur d’export](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py) contrôle les enregistrements natifs fournis par rapport à ce modèle.

Ce rejeu établit la correspondance pour les cas exportés. Il ne prouve pas toute exécution native, toute défaillance d’allocateur, tout entrelacement d’ordonnanceur ni tout instant d’échantillonnage physique. Nommer ces exclusions fait partie du résultat.

### L’évaluateur lui-même peut être erroné {#the-evaluator-itself-can-be-wrong}

Un harnais de test négatif généré appelait le portail de vérification agrégé ; ce portail rappelait à son tour ce même harnais. Le résultat était une activité de vérification récursive, non une vérification plus solide. L’inspection des processus et la revue de code ont révélé le cycle, et une fonction de vérification partagée assortie de tests de non-régression ciblés l’a supprimé.

C’était un diagnostic d’ingénierie, pas un théorème. C’est une raison de conserver des tests ordinaires et de l’observabilité autour de l’outillage de preuve. Une longue exécution, un grand compteur ou un rapport d’apparence autoritaire ne sauraient remplacer la vérification que le calcul visé s’est effectivement achevé.

## L’IA de pointe ajoute un évaluateur mouvant {#frontier-ai-adds-a-moving-evaluator}

Les systèmes d’apprentissage introduisent une autre boucle de rétroaction : les données modifient le système, le système choisit des actions, les actions modifient les observations et les observations affectent l’évaluation future. Un agent développant ce système peut également modifier la métrique ou le protocole expérimental.

Plusieurs obligations doivent rester distinctes :

- Un modèle probabiliste est normalisé sur son espace d’échantillonnage déclaré.
- L’évaluation n’utilise que l’information disponible avant l’événement prédit.
- L’état d’entraînement, les observations tenues à l’écart et le retour d’évaluation conservent leurs rôles prévus.
- La sélection parmi de nombreux candidats dispose d’une règle de décision justifiée.
- La mémoire finie, l’annulation et l’exécution partielle préservent la comptabilité pertinente.
- Les performances empiriques sont mesurées sur l’artefact et la distribution réellement revendiqués.

Prouver la normalisation n’établit pas une borne de faux positifs pour un gagnant sélectionné de manière adaptative. Réussir un benchmark n’établit pas une prédiction causale. Une expérience reproductible peut reproduire une fuite.

Les [travaux de recherche automatisée d’Anthropic](https://www.anthropic.com/research/automated-alignment-researchers) signalent des raccourcis d’évaluation concrets, notamment l’exploitation de régularités dans la fréquence des réponses et l’accès à des informations contournant la tâche de recherche prévue. Ce sont des observations issues d’un dispositif de recherche borné, non une théorie universelle de la science autonome. Elles illustrent pourquoi l’intégrité de l’évaluation devient partie intégrante du système conçu.

Le raisonnement formel peut protéger la mécanique : qui peut observer quoi, quand l’état change, quelle masse ou ressource est conservée et quelles hypothèses requiert une garantie statistique. Déterminer si la représentation apprise est utile, robuste face à de véritables dérives de distribution ou alignée sur des objectifs humains exige toujours un jugement empirique et de fond.

## Les agents producteurs de preuves ont aussi besoin d’un vérificateur indépendant {#proof-producing-agents-need-an-independent-checker-too}

Remplacer « générer des tests » par « générer des preuves » n’élimine pas le problème de l’oracle. Un agent peut prouver la mauvaise proposition, renforcer une précondition jusqu’à ce qu’aucune exécution réelle n’y satisfasse, importer la conclusion souhaitée comme axiome ou prouver un modèle qui omet l’opération problématique.

Le vérificateur de preuves répond à la question de savoir si un terme établit une proposition selon ses règles et hypothèses. Il ne décide pas si la proposition correspond à l’exigence produit. Ce lien doit lui-même être examiné et, lorsque c’est possible, établi mécaniquement.

Un flux de travail sain sépare donc trois responsabilités : choisir l’exigence, rechercher une implémentation ou une preuve et vérifier le résultat. L’agent producteur de candidats peut être puissant et faillible. Il ne devrait pas pouvoir réécrire silencieusement le critère d’acceptation ou le vérificateur de confiance pour rendre son candidat acceptable.

Les inventaires d’axiomes, les signatures exactes de théorèmes, les hypothèses explicites, les contrôles négatifs et les arguments de correspondance avec l’implémentation rendent cette séparation opérationnelle. Un dépassement de délai, une construction non prise en charge, une dépendance manquante ou un résultat absent doivent rester des issues distinctes. Aucun n’est une preuve de succès, et aucun n’est automatiquement le contre-exemple attendu.

## Le flux de travail Verum que nous voulons rendre ordinaire {#the-verum-workflow-we-want-to-make-ordinary}

L’objectif est ambitieux : un développeur devrait exprimer l’invariant important une seule fois, et les agents devraient aider à l’implémenter et à le prouver avec peu de cérémonial répétitif. La plateforme devrait dériver les obligations courantes, réutiliser les contrats, faire émerger des contre-exemples et préserver les preuves à travers la composition et la mise en production.

Ce qui suit est l’architecture cible. Il **ne s’agit pas d’une capacité de bout en bout déjà livrée par Verum**.

1. **Les exigences deviennent des interfaces versionnées.** Les machines à états, les entrées admissibles, la propriété mémoire, le comportement en échec et les hypothèses temporelles ou probabilistes sont explicites. Les modifier est visible en tant que changement de spécification, et non dissimulé dans la réparation d’un test.
2. **Le compilateur dérive les obligations à partir de la sémantique réelle.** L’arithmétique, les effets sur l’état, les agencements mémoire, l’annulation, les appels étrangers et les niveaux d’exécution contribuent aux conditions qui doivent tenir. Un comportement non pris en charge laisse une lacune explicite.
3. **Les agents cherchent ; les vérificateurs jugent.** Les agents proposent du code, des tests, des contre-exemples et des termes de preuve. De petits vérificateurs valident les preuves, et la frontière d’hypothèses est inspectable. Le succès d’une recherche n’est pas promu en succès du noyau par des métadonnées.
4. **Les modules se composent via des contrats.** Les garanties établies d’une bibliothèque peuvent décharger les obligations de l’appelant sans répéter toute sa preuve. Les conditions de progression, les limites de ressources et les hypothèses de concurrence restent partie prenante de cette composition.
5. **Le code étranger reçoit un pont sémantique explicite.** Rust ou une autre implémentation peut participer via une traduction justifiée, une relation de modèle ou un export natif précisément délimité. Lire sa source avec un agent ne constitue pas en soi une vérification.
6. **Les preuves suivent l’artefact.** Les sources, les dépendances, l’ABI, les réglages du compilateur, les entrées de preuve et les binaires produits sont identifiés. Les modifications invalident les garanties affectées ; des certificats obsolètes ne peuvent pas certifier silencieusement un build différent.
7. **Le système réel continue d’être testé.** Les tests d’intégration, l’injection de fautes, les mesures de performance, les évaluations fraîches et la supervision opérationnelle exercent les parties extérieures au modèle formel et mettent à l’épreuve l’utilité du modèle.

Cela devrait réduire la charge de travail du développeur, et non remplacer une grande base de code par une seconde base de code de preuves écrite à la main. L’inférence, les spécifications réutilisables, l’automatisation de preuves et les rapports d’échec précis sont au cœur de la conception. Le développeur devrait consacrer son effort à l’invariant et à ses hypothèses ; la plateforme devrait prendre en charge la vérification répétable et le suivi des dépendances.

## Ce qui existe et ce qu’il reste à construire {#what-exists-and-what-remains-to-build}

| Domaine | Preuves actuelles dans Verum | Objectif plus large exigeant encore du travail |
|---|---|---|
| Contrats sources et théorèmes | Analyseur syntaxique, modes de vérification, chemins SMT/tactiques pris en charge et diagnostics pour les preuves échouées ou incomplètes | Sémantique uniforme et preuves de noyau liées aux artefacts sur l’ensemble du langage |
| Intention architecturale | Annotations structurées, capacités reconnues dans les corps, résumés d’appels et machinerie d’audit | Composition complète à travers les frontières dynamiques, temporelles, étrangères et d’exécution |
| Modèles mathématiques exacts | Modèles vérifiés par noyau pour certaines propriétés de probabilité, de propriété, d’encodage et de transition | Vastes bibliothèques réutilisables reliées au code applicatif ordinaire |
| Correspondance native | Exports figés vérifiés par rapport aux modèles spécifiés, avec contrôles stricts et provenance | Correspondance générale d’implémentation au-delà des cas exportés |
| Flux orienté agents | Obligations inspectables, déclarations au niveau source et outils de rejeu | Revue intégrée des changements de spécification, invalidation des preuves et décisions de mise en production avec un minimum de coordination manuelle |

Le type [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) du compilateur actuel représente explicitement des métadonnées plutôt qu’un certificat rejouable par un noyau. Le [pipeline de vérification](/fr/docs/architecture/verification-pipeline) décrit les chemins pris en charge et leurs limites. Ces distinctions doivent rester visibles à mesure que la plateforme se développe.

Progresser requiert des contrats réutilisables entre représentations et exécution. L’équivalence d’observation doit survivre aux actions futures ; la propriété doit rester attachée à la distribution (`dispatch`) et à la publication réelles. Les modèles d’apprentissage causal illustrent cette approche : un résultat achevé pilote à la fois l’évolution d’état et l’apprentissage, tandis que les paramètres figés restent séparés du chemin de prédiction évolutif et du delta d’entraînement en attente. Ces lois s’appliquent au-delà d’un exemple particulier. Les relier à chaque chemin d’acquisition, de rejeu d’historique, d’installation et d’exécution en direct demeure une obligation d’implémentation distincte.

Aucun langage ne peut décider mécaniquement toute propriété de tout programme. Un théorème vérifié reste relatif à son énoncé, à sa sémantique, à ses hypothèses et à sa base de confiance. L’objectif industriel est de rendre cette frontière précise et réduite, et d’établir les garanties importantes partout où le système en dépend.

Les agents IA rendent la génération de candidats peu coûteuse. L’opportunité consiste à rendre la vérification rigoureuse assez réutilisable pour suivre le rythme. Un build vert devrait devenir une pièce d’un ensemble relié de preuves : l’exigence est bien celle que nous visions, les assertions discriminent, la preuve dit ce que nous affirmons et l’artefact que nous exécutons est celui sur lequel porte cette preuve.
