---
sidebar_position: 7
title: Extension VS Code
description: Support du langage Verum pour Visual Studio Code — syntaxe, LSP, indicateurs contextuels (inlay hints), débogueur, tableau de bord de profilage.
locale: "fr"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
slug: "/fr/docs/tooling/vscode-extension"
---

# Extension VS Code {#vs-code-extension}

L’extension **Verum for VS Code** constitue l’intégration IDE principale
de Verum. Il s’agit d’une couche légère pour VS Code autour de `verum lsp` et
`verum dap` — le travail lourd (analyse syntaxique, vérification des types, validation des
raffinements, analyse CBGR (références générationnelles à capacités), vérification appuyée par SMT) s’effectue dans le
binaire `verum`. L’extension fournit la surface d’édition :
coloration syntaxique, extraits de code (snippets), commandes, indicateurs contextuels (inlay hints), actions de code,
tableau de bord de profilage et intégration du débogage.

## Installation {#install}

### Depuis le Marketplace {#from-the-marketplace}

Installez [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) depuis le Marketplace ou exécutez la commande suivante dans un terminal. VS Code 1.150 ou une version ultérieure est nécessaire.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Depuis un fichier `.vsix` {#from-a-vsix-file}

Dans la vue Extensions, ouvrez le menu **…**, choisissez **Installer à partir du VSIX…** et sélectionnez le fichier `verum-vscode-<version>.vsix` téléchargé.

L’extension requiert le binaire `verum` dans `$PATH` (ou de définir
`verum.lsp.serverPath` vers un chemin absolu). Installez la chaîne d’outils
selon [Installation](/fr/docs/getting-started/installation).

## Ce qui est inclus {#what-ships-inside}

| Composant | Rôle | Propulsé par |
|-----------|------|--------------|
| **Grammaire TextMate** | Coloration syntaxique hors ligne complète vis-à-vis de la [spécification EBNF](../reference/grammar-ebnf.md) — mots-clés, prédicats de raffinement, chaînes brutes multilignes, littéraux étiquetés, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Coloration sémantique** | Enrichissements pilotés par le LSP au-dessus de TextMate : types de raffinement vs types ordinaires, niveaux de référence CBGR, identifiants de preuve, fournisseurs / consommateurs de contexte. | `verum lsp` → `textDocument/semanticTokens` |
| **Extraits (Snippets)** | Modèles déclenchés par préfixe pour `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, formes de raffinement, littéraux étiquetés, blocs de preuve. | `snippets/verum.json` |
| **Diagnostics** | Diagnostics du compilateur versionnés pour les tampons ouverts ; les résultats de raffinement explicites au curseur disposent d’un statut de preuve distinct. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Actions de code** | Promouvoir `&T` → `&checked T`, insérer un repli par vérification à l’exécution, affaiblir un raffinement, convertir en type sigma. | `textDocument/codeAction` |
| **Indicateurs contextuels (Inlay hints)** | Types de raffinement inférés, paramètres génériques inférés, indicateurs de niveau CBGR. | `textDocument/inlayHint` |
| **Tableau de bord de profilage** | Webview affichant les métriques de vérification / CBGR / compilation, avec navigation vers les points chauds. | requête personnalisée `verum/getProfile` |
| **Adaptateur de débogage** | Lancement / pas-à-pas / points d’arrêt via `verum dap` dialoguant en DAP sur stdio. | `verum dap --transport stdio` |
| **Fournisseur de tâches** | `build` / `run` / `test` / `check` reliés à `verum` avec le détecteur de problèmes `$verum`. | API de tâches VS Code |
| **Liens dans le terminal** | `file.vr:42:10` dans n’importe quel terminal devient un lien cliquable. | API de liens terminal VS Code |

## Activation {#activation}

L’extension s’active dans l’un des cas suivants :

- Ouverture d’un fichier `.vr` (`onLanguage:verum`).
- Ouverture d’un espace de travail contenant `verum.toml` ou un fichier `.vr` quelconque.
- Démarrage d’une session de débogage de `type: verum`.

À l’activation, l’extension lance :

```
${verum.lsp.serverPath} lsp --transport stdio
```

et maintient le client actif pendant toute la durée de vie de la fenêtre. Le premier
fichier `.vr` ouvert est analysé en tant que module. Les modifications ultérieures produisent une
analyse versionnée ; les types importés et les contrats à l’échelle du projet nécessitent une vérification du projet.

## Explorer l’architecture {#explore-architecture}

Ouvrez **Verum: Show Architecture** pour inspecter les déclarations du fichier actif,
les exigences de contexte explicites, les imports et les diagnostics. L’arborescence utilise la même
réponse `verum/documentSnapshot` que [Studio](./studio.md), sans second analyseur syntaxique
dans l’extension. La sélection d’un élément navigue vers sa plage dans le code source.

Un instantané doit correspondre à l’URI, à la version et au hachage source du tampon ouvert. L’édition,
la fermeture ou le changement de document efface les entrées périmées ; les réponses tardives ne peuvent pas
les restaurer. Il s’agit d’une vue au niveau source de l’architecture en tant que type (Architecture as Type), et non d’une preuve
du comportement à l’exécution ni d’une analyse inter-modules complète. Mettez à jour le binaire `verum`
en même temps que l’extension pour disposer de ce protocole.

Les actions de raffinement au curseur sont explicites et nécessitent un source enregistré. Les résultats et
les modifications suggérées sont vérifiés par rapport à la révision du document avant affichage ou
application. Les quatre résultats de validation sont **valid**, **invalid**, **unknown**
et **not applicable** ; une liste de diagnostics vide n’est jamais marquée comme vérifiée.
Consultez [résultats de vérification](./lsp.md#analysis-revisions-and-verification-outcomes)
pour la frontière précise.

## Commandes {#commands}

Toutes les commandes se trouvent dans la catégorie **`Verum`** (Ctrl/Cmd-Maj-P) :

| Commande | Raccourci par défaut | Effet |
|----------|----------------------|-------|
| `Verum: Run Current File` | `Cmd+Shift+R` | Exécute `verum run <file>` dans un terminal de l’éditeur. |
| `Verum: Run Test` | — | Exécute `verum test <file> --filter <fn>` à la position du curseur. |
| `Verum: Verify Function Contracts` | — | La vérification des contrats à l’échelle d’une fonction n’est pas exposée par le serveur de langage ; utilisez le workflow de preuve du compilateur. |
| `Verum: Show Escape Analysis` | — | Affiche le rapport d’analyse d’échappement CBGR pour le sigle `&` au curseur. Redirige vers `editor.action.showHover` ; l’infobulle de survol contient déjà le markdown structuré (niveau, mutabilité, verdict d’échappement, disponibilité de promotion). Émis par l’action de code LSP « View escape analysis details ». |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Demande au serveur de promouvoir `&T` → `&checked T` avec commentaire de preuve. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Enveloppe dans un repli à l’exécution lorsque l’analyse d’échappement échoue. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Demande au serveur une suggestion de type de raffinement pour le symbole au curseur. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Validation SMT ponctuelle du raffinement au curseur. |
| `Verum: Profile Current File` | — | Lance le profilage ; les résultats alimentent le tableau de bord. |
| `Verum: Open Profile Dashboard` | — | Donne le focus à la webview du panneau explorateur. |
| `Verum: Restart Language Server` | — | Termine et relance `verum lsp`. |
| `Verum: Show Language Server Status` | — | État actuel + compteur de plantages. |
| `Verum: Format Document` | `Cmd+Shift+F` | Délègue au formateur LSP. |

Les méthodes JSON-RPC `verum/*` prises en charge qui sous-tendent l’inspection du langage sont partagées avec Studio ;
le serveur les achemine via
`LspService.build(...).custom_method(...)`. La couche SMT est isolée derrière un
thread OS dédié `verum-smt-worker` afin que les futures des gestionnaires soient
`Send` — consultez
[LSP → Méthodes JSON-RPC `verum/*` personnalisées — architecture](/fr/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
pour le chemin d’appel complet.

## Configuration {#configuration}

L’extension lit les paramètres sous `verum.*`. Les valeurs par défaut correspondent aux
recommandations de [CLI](/fr/docs/tooling/cli) et
[LSP](/fr/docs/tooling/lsp).

### LSP {#lsp}

| Paramètre | Défaut | Signification |
|-----------|--------|---------------|
| `verum.lsp.enable` | `true` | Interrupteur principal. |
| `verum.lsp.serverPath` | `"verum"` | Chemin vers le binaire `verum`. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (échéance de 100 ms) / `thorough` (1 s) / `complete` (délai configuré). |
| `verum.lsp.enableRefinementValidation` | `true` | Active la validation explicite des raffinements au curseur ; les diagnostics standard du compilateur restent indépendants. |
| `verum.lsp.showCounterexamples` | `true` | Joint des valeurs témoins concrètes aux erreurs de raffinement. |
| `verum.lsp.showInlayHints` | `true` | Affiche en ligne les types inférés et les niveaux CBGR. |
| `verum.lsp.diagnosticDelay` | `200` ms | Temporisation (debounce) avant actualisation de la vue d’architecture après une modification. |
| `verum.lsp.verificationEngine` | `"auto"` | Mode de vérification indépendant du solveur (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Les moteurs de vérification sous-jacents sont des composants internes du compilateur. |
| `verum.lsp.verificationTimeout` | `50` ms | Délai maximal de vérification par obligation pour la validation en direct au curseur (le délai au moment de la compilation est distinct ; voir `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Met en cache les résultats au curseur par contenu source, position, mode et configuration. |
| `verum.lsp.cacheTtlSeconds` | `300` | Durée de vie (TTL) des entrées en cache. Le serveur permute à chaud la capacité/TTL sur `workspace/didChangeConfiguration` — sans redémarrage. |
| `verum.lsp.cacheMaxEntries` | `1000` | Capacité du cache. En cas de réduction, les entrées les plus anciennes sont évincées. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Nombre maximal d’étapes de trace d’exécution jointes à un contre-exemple. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` journalise le trafic LSP dans le canal de sortie. |

### CBGR {#cbgr}

| Paramètre | Défaut | Signification |
|-----------|--------|---------------|
| `verum.cbgr.enableProfiling` | `false` | Active le profilage CBGR par déréférencement (objectif `< 15 ns` par vérification). |
| `verum.cbgr.showOptimizationHints` | `false` | Indicateurs contextuels optionnels sur chaque référence `&` — badges compacts (`0ns` si éligible à la promotion, `~1.5ns` pour le niveau 0 CBGR, rien sur `&checked` / `&unsafe`). Ignorés en position de type (`fn f(p: &T)`). Désactivés par défaut ; l’infobulle de survol affiche déjà cette information à la demande. |

### Vérification {#verification}

| Paramètre | Défaut | Signification |
|-----------|--------|---------------|
| `verum.verification.showCostWarnings` | `true` | Avertit lorsqu’une obligation unique dépasse le seuil de lenteur. |
| `verum.verification.slowThresholdMs` | `5000` | Seuil de vérification lente. |

### Intégration du linter et du formatage {#lint-and-formatting-integration}

| Paramètre | Défaut | Signification |
|-----------|--------|---------------|
| `verum.lint.enabled` | `true` | Exécute `verum lint` lors de la publication des diagnostics sur les tampons enregistrés. |
| `verum.lint.profile` | `null` | Option `--profile NAME` facultative transmise à `verum lint`. |
| `verum.lint.binary` | `null` | Chemin vers le binaire `verum` utilisé pour le lint (`null` résout via `PATH`). |
| `verum.fmt.enabled` | `true` | Utilise `verum fmt` comme source de vérité pour `textDocument/formatting` (`false` revient au formateur intégré au LSP). |
| `verum.fmt.binary` | `null` | Chemin vers le binaire `verum` utilisé pour le formatage (`null` résout via `PATH`). |

### CodeLens / formatage / débogage {#code-lens-formatting-debug}

| Paramètre | Défaut | Signification |
|-----------|--------|---------------|
| `verum.codeLens.enable` | `true` | Active/désactive tous les CodeLens. |
| `verum.codeLens.showRunButton` | `true` | « ▶ Run » au-dessus de `fn main`. |
| `verum.codeLens.showTestButton` | `true` | « ▶ Test » au-dessus de `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Nombre de références au-dessus de chaque symbole de haut niveau. |
| `verum.formatting.enable` | `true` | Formate à l’enregistrement. |
| `verum.semanticHighlighting.enable` | `true` | Utilise les jetons sémantiques LSP par-dessus TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC (Verum Bytecode), prise en charge complète du pas-à-pas et des points d’arrêt) ou `aot` (LLVM, prise en charge réduite). |
| `verum.debug.dapServerPath` | `""` | Remplace le chemin du serveur DAP ; vide, utilise `verum.lsp.serverPath` par défaut. |

Les modifications de paramètres sont transmises à chaud via
`workspace/didChangeConfiguration` — aucun redémarrage n’est nécessaire pour aucune d’entre elles.

## Modèle de coloration syntaxique {#syntax-highlighting-model}

La grammaire est **pilotée par la grammaire formelle** : chaque mot-clé, forme de littéral et
forme d’attribut de la [spécification EBNF](../reference/grammar-ebnf.md)
dispose d’un motif TextMate correspondant. Points clés :

- **Mots-clés**. Les quatre niveaux — réservés (`let` / `fn` / `is`),
  principaux (`type` / `where` / `using`), flux de contrôle, asynchrone, preuve —
  sont reconnus de manière exhaustive. Les mots-clés de style Rust `struct` / `enum` / `trait` /
  `impl` / `ref` / `move` / `drop` ne sont **pas** de la syntaxe Verum et ne sont
  pas colorés.
- **Chaînes**. Chaînes à triples guillemets `"""..."""` (toujours brutes, toujours
  multilignes), chaînes d’octets `b"..."`, chaînes interpolées `f"..."` /
  `f"""..."""` (avec portée de spécificateur de format `{expr:format}` à l’intérieur),
  littéraux de caractère `'x'`.
- **Littéraux étiquetés**. `sql#"""..."""` et ses ~40 équivalents d’étiquettes de format
  (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`,
  `rx`, `url`, `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`,
  `asm`, …) avec portées imbriquées propres au langage lorsque cela est pertinent,
  plus l’interpolation `${expr}`.
- **Prédicats de raffinement**. La forme `{ self > 0 && self <= 100 }`
  après une référence de type est détectée de manière heuristique et
  associée à la portée `meta.refinement.verum`, avec `self` coloré comme
  variable du langage.
- **Attributs**. `@derive(A, B)` colore chaque dérivation ;
  `@verify(formal)` valide par rapport aux 13 stratégies de la
  grammaire ; `@name(args)` reçoit des portées génériques paramètre/valeur.
- **Pas de `#[...]`**. Verum utilise exclusivement `@` ; il n’existe aucun
  attribut à croisillon de style Rust.
- **Pas de macros `name!`**. Verum ne possède pas de syntaxe de macro avec point d’exclamation —
  les constructions de compilation utilisent toutes `@` (`@derive`, `@const`,
  `@cfg`, `@sql_query`, `@my_macro` défini par l’utilisateur).

## Aide-mémoire des extraits (snippets) {#snippets-cheatsheet}

Les préfixes les plus courants :

| Préfixe | Développement |
|---------|---------------|
| `fn` | Définition de fonction |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Fonction avec frontière d’erreur typée |
| `fn-using` | Fonction avec clause `using [Context]` |
| `type` | Alias de type |
| `type-refined` | Type de raffinement (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Type enregistrement / type somme |
| `type-newtype` | Enveloppe opaque (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Formes `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Imports de modules |
| `match-maybe` / `match-result` | Filtrage par motif sur `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Blocs de gestion d’erreurs |
| `defer` / `errdefer` | Nettoyage à portée lexicale |
| `async-fn` / `spawn` / `nursery` / `select` | Asynchrone / concurrence structurée |
| `ref-checked` / `ref-unsafe` | Sigles de niveau CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Constructions de preuve |
| `sql` / `rx` / `json` / `html` / `url` / `date` | Modèles de littéraux étiquetés |
| `fstring` / `fstring-multi` / `raw-string` | Formes de littéraux de chaîne |

## Débogage {#debugging}

L’extension fournit un type de configuration de débogage VS Code `verum`.
Appuyez sur F5 dans n’importe quel fichier `.vr` pour lancer la configuration par défaut :

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` exécute le programme via l’interpréteur VBC avec
une prise en charge DAP complète (pas à pas détaillé, pas à pas principal, points d’arrêt, inspection
des variables). `tier: "aot"` effectue l’édition de liens native et expose un ensemble réduit
de points d’arrêt. La palette de configuration initiale propose trois
modèles : *Debug Current File*, *Debug with Arguments*, *Debug
(Stop on Entry)*.

## Tâches {#tasks}

L’extension enregistre un type de tâche `verum`. Dans `.vscode/tasks.json` :

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

Le détecteur de problèmes `$verum` analyse les sorties `error[V####]: …` / `--> file.vr:L:C`
et les fait remonter en tant que diagnostics dans le panneau Problèmes.

## Dépannage {#troubleshooting}

### La barre d’état affiche `Verum: Error` {#status-bar-shows-verum-error}

Le serveur LSP n’a pas pu démarrer. Consultez le canal de sortie *Verum Language Server*
pour voir la sortie stderr réelle. Causes les plus probables :

- `verum` absent de `$PATH` — corrigez `verum.lsp.serverPath`.
- Version de `verum` trop ancienne pour la grammaire de votre fichier — téléchargez de nouveau le
  binaire depuis [GitHub Releases](https://github.com/verum-lang/verum/releases)
  et remplacez `/usr/local/bin/verum`.
- Un VPN d’entreprise réécrit les certificats — sans rapport ; le LSP utilise stdio.

### `verum.lsp.verificationEngine` défini sur `fast` ou `disabled` ignore les raffinements complexes {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Comportement attendu — `fast` utilise un budget de vérification réduit pour préserver la latence interactive, tandis que `disabled` désactive les requêtes de raffinement au curseur (en renvoyant `unknown`). Utilisez `auto` ou `balanced` pour la vérification quotidienne des raffinements, ou `thorough` lorsque vous prouvez activement des obligations plus complexes. Consultez
[Vérification / Routage SMT](/fr/docs/verification/smt-routing).

### Les obligations `@verify(formal)` expirent pendant la saisie {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` vaut `quick` par défaut (budget ≤ 100 ms).
Pour les fichiers sensibles que vous êtes en train de prouver activement, passez à `thorough` — ce mode
accepte un plafond de 1 s et réessaie avec une autre tactique. Pour des budgets
de solveur complets, vérifiez au moment de la compilation via `verum check` plutôt qu’à
la frappe.

### « Cannot promote: escape analysis could not prove safety » {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` demande au compilateur de promouvoir
une référence CBGR vers le niveau sans coût. Si l’analyse d’échappement ne parvient pas à
prouver que la référence reste locale à la pile, la promotion est refusée.
Utilisez plutôt `Verum: Add Runtime Check (Result<T, E>)`, qui enveloppe
le déréférencement dans un résultat faillible.

## Voir aussi {#see-also}

- **[LSP](/fr/docs/tooling/lsp)** — l’ensemble des fonctionnalités au niveau protocole que
  l’extension expose.
- **[CLI](/fr/docs/tooling/cli)** — les commandes invoquées par les actions de tâche /
  d’exécution / de test / de débogage.
- **[Installation](/fr/docs/getting-started/installation)** — installer
  le binaire `verum` piloté par l’extension.
- **[Studio](/fr/docs/tooling/studio)** — espace de travail graphique utilisant le service de langage partagé.
