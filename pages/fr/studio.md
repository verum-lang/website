---
id: "page:/fr/studio"
slug: "/fr/studio"
title: "Verum Studio"
description: "Un espace de travail graphique local pour l’édition de sources Verum, les diagnostics LSP en direct, le lint de projet, le rejeu de preuves lié aux sources, l’inspection ATS-V et la collaboration supervisée avec des agents."
locale: "fr"
canonicalId: "page:/studio"
canonicalSha256: "6cd860abd0de6417"
---

# Verum Studio {#verum-studio}

**Verum Studio** est l’espace de travail graphique local dans le navigateur, intégré directement à la plateforme Verum (`verum_workbench`). Il réunit dans une interface cohérente l’édition de code source, les diagnostics en direct du serveur de langage, le lint à l’échelle du projet, les reçus d’exécution bornée, le rejeu de preuves lié aux sources, l’inspection d’architecture ATS-V et les sessions d’agents révisées — avec des thèmes complets **Sombre** et **Clair** et aucune dépendance CDN.

<StudioGallery hydrate="load" locale="fr" />

## Pourquoi Studio existe {#why-studio-exists}

Verum couvre la programmation système, la vérification graduelle, les types architecturaux et les flux de travail d’agents locaux. Lire une erreur du compilateur, exécuter un script, rejouer un certificat de théorème via `verum-source-replay` et examiner le diff proposé par un agent dépendent tous des révisions exactes des sources.

Studio maintient le tampon de l’éditeur, l’analyse du compilateur, le reçu d’exécution et les preuves formelles liés au même condensat SHA-256 des sources et à la même révision du projet. Modifier une ligne invalide les plans obsolètes et marque explicitement les anciens reçus plutôt que de laisser des vérifications périmées se faire passer pour des preuves actuelles.

## Fonctionnalités principales {#core-capabilities}

| Surface de l’espace de travail | Ce qu’elle inspecte et exécute | Référence |
| --- | --- | --- |
| **Explorateur et revue Git** | Arborescence paresseuse des répertoires, filtre de chemins (`Cmd/Ctrl+P`), badges d’index et d’arbre de travail Git (`M`, `A`, `D`, `R`, `??`) et revue en lecture seule des diffs indexés ou non | [Naviguer dans un projet](/fr/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Éditeur LSP partagé** | Éditeur intégré propulsé par le même worker `verum lsp` : diagnostics en direct sur tampon non enregistré, signatures au survol, complétion, formatage, aller à la définition (`F12`), correctifs rapides (`Cmd/Ctrl+.`) et renommage de symboles (`F2`) | [Analyse du langage](/fr/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Lint et diagnostics du projet** | Linter à l’échelle de l’espace de travail avec recherche exacte d’expressions, filtres de sévérité, rapports de diagnostics copiables et aperçus d’édition annulables en une seule action | [Examiner le lint du projet](/fr/docs/tooling/studio#review-project-lint) |
| **Inspecteur de preuves et CBGR** | Vue Infoview de preuve en direct, contrôles d’honnêteté et carte thermique des références CBGR (références générationnelles à capacités) avec promotion sûre en un clic (`&T → &checked T`) | [Inspecter les preuves](/fr/docs/tooling/studio#inspect-proof-evidence) |
| **Débogueur VBC (Verum Bytecode) interactif** | Points d’arrêt dans la marge, exécution pas à pas (franchir/entrer/sortir), pile d’appels en direct, variables et registres, et barre de télémétrie CBGR | [Explorer un script](/fr/docs/tooling/studio#explore-a-script) |
| **Rejeu de preuves lié aux sources** | Exécute `verum-source-replay` sur des théorèmes logiques (`verum-source-pi-id/1`) et des contrats de fonctions finis, en affichant les plages d’obligations et les lots de vérificateurs | [Inspecter les preuves](/fr/docs/tooling/studio#inspect-proof-evidence) |
| **Structure et ATS-V** | Arbre de déclarations AST avec les contextes `using`, les clauses `requires`/`ensures`, les interprétations et valeurs par défaut du noyau `@arch_module`, ainsi que des paquets de preuves documentaires lisibles par machine | [Structure du projet](/fr/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Exécution et diagnostics d’exécution** | Exécute des scripts et modules via le CLI avec budgets de temps réel configurables, modes de permission, instantanés de répartition des méthodes/CBGR/tâches `verum.runtime-report/2` et reçus persistés dans `.verum-studio/runs/` | [Diagnostics d’exécution](/fr/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Collaborateur agent supervisé** | Connecte des fournisseurs locaux Codex ou Antigravity (`agy acp`) avec des rôles distincts Auteur/Relecteur, une inspection explicite du plan avant envoi, des relais par boîte aux lettres et des traces vérifiées d’ordre des actions | [Travailler avec un agent](/fr/docs/tooling/studio#work-with-an-agent) |
| **Clavier d’abord et double thème** | Palette de commandes (`Cmd/Ctrl+Shift+P`), registre de raccourcis reconfigurables (`F1`), thèmes Système / Clair / Sombre et changement d’interface anglais / russe en direct sans perdre les brouillons | [Commandes clavier](/fr/docs/tooling/studio#keyboard-commands) |

## Démarrage rapide {#quick-start}

Compilez l’hôte Studio autonome et le worker natif de preuve de source depuis le dépôt Verum :

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Ouvrez l’URL de bouclage affichée dans votre navigateur. L’URL de lancement contient un jeton d’authentification par session stocké dans l’onglet actif du navigateur et vérifié à chaque appel API. Les compilations CLI incluant Studio exposent également `verum studio DIRECTORY` (et `verum playground`).

:::note{title="Sécurité et périmètre d’exécution"}
Verum Studio écoute exclusivement sur l’interface de bouclage (`127.0.0.1`) pour l’ingénierie locale mono-utilisateur. Les programmes Verum soumis s’exécutent avec les permissions de votre compte OS local ; les budgets de temps réel et de flux constituent des limites de ressources et non un bac à sable du système d’exploitation. N’ouvrez et n’exécutez que du code auquel vous faites confiance.
:::

## Parité des thèmes Clair et Sombre {#light-and-dark-theme-parity}

Chaque panneau de Verum Studio — Explorateur, éditeur CodeMirror, Diagnostics, Preuves formelles, Structure, Revue de diff, Palette de commandes et Paramètres — repose sur une table unique de jetons CSS sémantiques prenant en charge les modes **Système**, **Clair** et **Sombre**. Utilisez le bouton **Comparer les deux** dans la galerie de captures en direct ci-dessus pour inspecter côte à côte la parité Clair et Sombre, ou cliquez sur n’importe quelle capture pour l’examiner en plein écran.

## Pour aller plus loin {#continue-reading}

- [Manuel de référence complet de Verum Studio](/fr/docs/tooling/studio) — raccourcis, contrats de rejeu de preuves, diagnostics d’exécution, rôles des agents et comparaisons de compilation de la stdlib
- [Rejeu de preuves natif (`verum-native/1`)](/fr/docs/tooling/native-proof-replay) — règles exactes du noyau à double substitution + NbE utilisées par le worker de preuve
- [Language Server Protocol (`verum lsp`)](/fr/docs/tooling/lsp) — service partagé d’analyse du compilateur
- [CLI et outillage](/fr/docs/tooling/cli) — flux de travail en ligne de commande pour la compilation, la vérification formelle et la parité entre niveaux
