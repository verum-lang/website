---
id: "page:/fr/studio"
slug: "/fr/studio"
title: "Verum Studio"
description: "Un espace de travail graphique dans le navigateur pour l’édition Verum en local et sur nœud distant, les diagnostics LSP en direct, le débogage VBC interactif, Proof Infoview, la promotion CBGR, les points de contrôle et la collaboration supervisée avec des agents."
locale: "fr"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** est l’espace de travail graphique dans le navigateur, intégré directement à la plateforme Verum (`verum_workbench`), conçu aussi bien pour les postes locaux que pour les nœuds distants de développement ou de compilation. Il réunit dans une interface cohérente l’édition multi-onglets de code source, les diagnostics en direct du serveur de langage, la recherche et le lint à l’échelle du projet, les points de contrôle, le débogage VBC (Verum Bytecode) interactif de Niveau 0, l’exécution native des tests, Proof Infoview et la promotion CBGR (références générationnelles à capacités), le rejeu de preuves lié aux sources, l’inspection d’architecture ATS-V et les sessions d’agents révisées — avec des thèmes complets **Sombre** et **Clair** et aucune dépendance CDN.

<StudioGallery hydrate="load" locale="fr" />

## Pourquoi Studio existe {#why-studio-exists}

Verum couvre la programmation système, la vérification graduelle, les types architecturaux et les flux de travail d’agents locaux. Lire une erreur du compilateur, exécuter un script, rejouer un certificat de théorème via `verum-source-replay` et examiner le diff proposé par un agent dépendent tous des révisions exactes des sources.

Studio maintient le tampon de l’éditeur, l’analyse du compilateur, le reçu d’exécution et les preuves formelles liés au même condensat SHA-256 des sources et à la même révision du projet. Modifier une ligne invalide les plans obsolètes et marque explicitement les anciens reçus plutôt que de laisser des vérifications périmées se faire passer pour des preuves actuelles.

## Fonctionnalités principales {#core-capabilities}

| Surface de l’espace de travail | Ce qu’elle inspecte et exécute | Référence |
| --- | --- | --- |
| **Explorateur, recherche et Git** | Arborescence paresseuse des répertoires avec CRUD de fichiers, filtre de chemins (`Cmd/Ctrl+P`), recherche ancrable dans l’espace de travail (`Cmd/Ctrl+Shift+F`, filtres regex/mot entier/casse/chemin), badges Git (`M`, `A`, `D`, `R`, `??`), revue des diffs, indexation, désindexation et commit | [Naviguer dans un projet](/fr/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Éditeur LSP partagé** | Éditeur multi-onglets propulsé par `verum lsp` avec files prioritaires rapide/lente, coloration sémantique (`&checked`/`&unsafe`/`deprecated`/`async`), pliage de code, indications intégrées, aide à la signature, hiérarchie d’appels/types, symboles, références, correctifs rapides (`Cmd/Ctrl+.`) et renommage multi-fichiers atomique (`F2`) | [Analyse du langage](/fr/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Points de contrôle et mises à jour en direct** | Points de contrôle de l’espace de travail (`.verum-studio/checkpoints/`) avec aperçu de diff, restauration multi-onglets et instantanés automatiques avant application, accompagnés de notifications temps réel par SSE authentifié (`GET /events`) | [Points de contrôle et recherche dans l’espace de travail](/fr/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Lint du projet et tests natifs** | Linter à l’échelle de l’espace de travail avec recherche d’expressions, filtres de sévérité et aperçus d’édition annulables en une seule action, complété par un exécuteur de tests natif intégré | [Examiner le lint du projet](/fr/docs/tooling/studio#review-project-lint) |
| **Proof Infoview et carte thermique CBGR** | Proof Infoview interactif (`Alt+Shift+P`) avec suggestions de tactiques indépendantes du solveur, REPL de tactiques en ligne et avertissements d’axiomes/dépendances, ainsi que la carte thermique des références CBGR (`Alt+Shift+E`) avec promotion sûre en un clic (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview et carte thermique CBGR](/fr/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Débogueur VBC interactif** | Débogueur de Niveau 0 avec points d’arrêt dans la marge (`F9`), exécution pas à pas (`F5`/`F10`/`F11`/`Shift+F11`), pile d’appels en direct, variables et registres dotés de pastilles de référence CBGR, évaluateur d’expressions, console capturée et télémétrie CBGR | [Débogueur VBC interactif](/fr/docs/tooling/studio#interactive-vbc-debugger) |
| **Rejeu de preuves lié aux sources** | Exécute `verum-source-replay` sur des théorèmes logiques (`verum-source-pi-id/1`) et des contrats de fonctions finis, en affichant les plages d’obligations et les lots de vérificateurs | [Inspecter les preuves](/fr/docs/tooling/studio#inspect-proof-evidence) |
| **Structure et ATS-V** | Arbre de déclarations AST avec les contextes `using`, les clauses `requires`/`ensures`, les interprétations et valeurs par défaut du noyau `@arch_module`, une barrière de vérification synchrone et des paquets de preuves documentaires lisibles par machine | [Structure du projet](/fr/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Exécution et diagnostics d’exécution** | Exécute des scripts et modules via le CLI avec budgets de temps réel configurables, modes de permission, instantanés de répartition des méthodes/CBGR/tâches `verum.runtime-report/2` et reçus persistés dans `.verum-studio/runs/` | [Diagnostics d’exécution](/fr/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Collaborateur agent supervisé** | Connecte les fournisseurs Codex ou Antigravity (`agy acp`) avec des rôles distincts Auteur/Relecteur, une vérification synchrone des propositions, une inspection explicite du plan avant envoi, des relais par boîte aux lettres et des traces vérifiées d’ordre des actions | [Travailler avec un agent](/fr/docs/tooling/studio#work-with-an-agent) |
| **Hébergement local et sur nœud distant** | Écoute sûre par défaut sur `127.0.0.1` avec tunnel SSH, liaison directe LAN/Tailscale/WireGuard (`--host`, `--port`), épinglage d’origine derrière proxy inverse HTTPS (`--public-origin`) et authentification Bearer à temps constant obligatoire (`--token`) | [Hébergement local et sur nœud distant](/fr/docs/tooling/studio#local-and-remote-node-hosting) |
| **Clavier d’abord et double thème** | Palette de commandes (`Cmd/Ctrl+Shift+P`), registre de raccourcis reconfigurables (`F1`), contrôles de taille de police et de ligatures, thèmes Système / Clair / Sombre et changement d’interface anglais / russe en direct sans perdre les brouillons | [Commandes clavier](/fr/docs/tooling/studio#keyboard-commands) |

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

Ouvrez l’URL affichée dans votre navigateur. Par défaut, Studio écoute sur `127.0.0.1` avec un identifiant de session CSPRNG frais de 256 bits vérifié à chaque requête `/api` et `/events`. Les compilations CLI incluant Studio exposent également `verum studio [WORKSPACE]` (alias `verum playground`).

`verum studio` et le binaire autonome `verum-studio` prennent également en charge l’hébergement sur des nœuds distants de développement, de compilation ou GPU via `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) et `--token` (`VERUM_STUDIO_TOKEN`, au moins 24 caractères) :

```bash
# Derrière un proxy inverse HTTPS sur un nœud distant
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

Voir [Hébergement local et sur nœud distant](/fr/docs/tooling/studio#local-and-remote-node-hosting) pour la redirection de ports SSH, la liaison directe WireGuard/Tailscale et la configuration derrière un proxy inverse.

:::note{title="Sécurité et périmètre d’exécution"}
Verum Studio écoute sur `127.0.0.1` par défaut avec une protection stricte contre le DNS-rebinding et exige une authentification par jeton Bearer à temps constant sur chaque requête `/api` et `/events`, en rejetant les requêtes CSRF inter-origines. Lors d’un hébergement sur un nœud distant, terminez TLS via un proxy inverse HTTPS, WireGuard, Tailscale ou un tunnel SSH. Les programmes Verum soumis s’exécutent avec les permissions du compte OS hôte ; les budgets de temps réel et de flux constituent des limites de ressources et non un bac à sable du système d’exploitation. N’ouvrez et n’exécutez que du code auquel vous faites confiance.
:::

## Parité des thèmes Clair et Sombre {#light-and-dark-theme-parity}

Chaque panneau de Verum Studio — Explorateur, éditeur CodeMirror, Diagnostics, Preuves formelles, Structure, Revue de diff, Palette de commandes et Paramètres — repose sur une table unique de jetons CSS sémantiques prenant en charge les modes **Système**, **Clair** et **Sombre**. Utilisez le bouton **Comparer les deux** dans la galerie de captures en direct ci-dessus pour inspecter côte à côte la parité Clair et Sombre, ou cliquez sur n’importe quelle capture pour l’examiner en plein écran.

## Pour aller plus loin {#continue-reading}

- [Manuel de référence complet de Verum Studio](/fr/docs/tooling/studio) — raccourcis, contrats de rejeu de preuves, diagnostics d’exécution, rôles des agents et comparaisons de compilation de la stdlib
- [Rejeu de preuves natif (`verum-native/1`)](/fr/docs/tooling/native-proof-replay) — règles exactes du noyau à double substitution + NbE utilisées par le worker de preuve
- [Language Server Protocol (`verum lsp`)](/fr/docs/tooling/lsp) — service partagé d’analyse du compilateur
- [CLI et outillage](/fr/docs/tooling/cli) — flux de travail en ligne de commande pour la compilation, la vérification formelle et la parité entre niveaux
