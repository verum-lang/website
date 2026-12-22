---
id: "page:/fr/blog"
slug: "/fr/blog"
title: "Blog d’ingénierie de Verum"
description: "Trois enquêtes avec Verum sur une borne erronée dans un script, une écriture perdue et une violation de contrat qui échappe aux tests."
locale: "fr"
canonicalId: "page:/blog"
canonicalSha256: "42942e0c6187d224"
---

# Blog d’ingénierie de Verum {#verum-engineering-blog}

Comment une erreur peut-elle passer les contrôles ? Commençons par un script à exécuter. Dans chaque article, nous modifions un détail et cherchons ce qu’il faut observer pour détecter le défaut.

## [Que peut prouver Verum à propos d’un numéro de port ?](/fr/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Équipe Verum*

Le service accepte le port 443 mais refuse le port 65535. Exécutez le script, modifiez une comparaison et demandez au vérificateur quelle entrée enfreint le contrat.

## [Quand peut-on considérer une écriture comme terminée ?](/fr/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Équipe Verum*

Le client reçoit la confirmation de l’enregistrement de la version 42. Après redémarrage, il lit la version 41. Suivons l’écriture pour décider à quel moment simuler une panne.

## [Agents d’IA, huit réponses justes et un contrat enfreint](/fr/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Équipe Verum*

Un agent modifie une condition. Les huit résultats restent identiques. L’examen des appels révèle la précondition qui a échappé aux tests.
