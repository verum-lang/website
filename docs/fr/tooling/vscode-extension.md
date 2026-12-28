---
sidebar_position: 7
title: Extension VS Code
description: Support du langage Verum pour Visual Studio Code — syntaxe, LSP, indicateurs contextuels (inlay hints), débogueur, tableau de bord de profilage.
locale: "fr"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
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

## Démarrage rapide {#quick-start}

Créez un unique fichier `.vr` dans votre espace de travail VS Code pour confirmer de bout en bout la coloration syntaxique, les types au survol, les indicateurs contextuels et le débogage avec `verum run` / `verum dap` :

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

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
- Démarrage ou résolution d’une session de débogage de `type: verum` (`onDebugResolve:verum`).
- Exécution ou résolution d’une tâche Verum (`onTaskType:verum`).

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
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | Exécute `verum run <file>` comme tâche VS Code (en ajoutant `-- <args>` lorsque `verum.run.defaultArgs` est non vide). |
| `Verum: Run Test` | — | Exécute `verum test --filter <fn>` lorsque le curseur est sur une déclaration `fn`, ou `verum test` sur l’ensemble du projet (`verum test` découvre les tests du projet et ne prend pas d’argument positionnel `<file>`). |
| `Verum: Show Architecture` | — | Donne le focus à la vue explorateur `Verum Architecture` adossée à `verum/documentSnapshot`. |
| `Verum: Show Escape Analysis` | — | Affiche le rapport d’analyse d’échappement CBGR pour le sigle `&` au curseur en déclenchant `editor.action.showHover` (l’infobulle affiche niveau, mutabilité, verdict d’échappement et disponibilité de promotion). Émis par l’action de code LSP « View escape analysis details ». |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | Demande `verum/promoteToChecked` pour promouvoir `&T` → `&checked T` avec commentaire de preuve. |
| `Verum: Show Quick Fixes` | — | Déclenche les actions de correction rapide de l’éditeur (y compris les replis par vérification à l’exécution lorsque la promotion par analyse d’échappement n’est pas disponible). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Demande `verum/inferRefinement` pour le symbole au curseur. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | Demande `verum/validateRefinement` pour une validation ponctuelle explicite du raffinement au curseur. |
| `Verum: Profile Current File` | — | Demande `verum/getProfile` pour le fichier actif et alimente le tableau de bord de profilage. |
| `Verum: Open Profile Dashboard` | — | Donne le focus à la webview explorateur `Verum Profile`. |
| `Verum: Show CBGR Performance Profile` | — | Affiche la répartition CBGR à partir du profil du fichier actif. |
| `Verum: Show Verification Timing Availability` | — | Indique si des données de temps de vérification par fonction sont disponibles pour le fichier actif. |
| `Verum: Show Type Hierarchy` | — | Ouvre la vue LSP de hiérarchie des types pour le symbole au curseur. |
| `Verum: Find All References` | — | Ouvre la vue LSP des références pour le symbole au curseur. |
| `Verum: Show Implementations` | — | Ouvre la vue LSP des implémentations pour le symbole au curseur. |
| `Verum: Restart Language Server` | — | Arrête et relance `verum lsp`. |
| `Verum: Show Language Server Status` | — | Journalise l’état actuel du serveur dans le canal de sortie *Verum Language Server*. |
| `Verum: Format Document` | `Cmd+Shift+F` | Délègue à `editor.action.formatDocument` via le formateur LSP. |

La vérification des contrats à l’échelle d’une fonction (`verum.verifyFunction`)
n’est pas exposée par le serveur de langage ; utilisez `verum verify` en ligne de
commande pour les obligations de preuve de fonctions entières.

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
| `verum.lsp.enable` | `true` | Interrupteur principal pour le serveur de langage Verum. |
| `verum.lsp.serverPath` | `"verum"` | Chemin vers l’exécutable CLI `verum` (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (échéance < 100 ms) / `thorough` (< 1 s) / `complete` (utilise le délai configuré). |
| `verum.lsp.enableRefinementValidation` | `true` | Active la validation explicite des raffinements au curseur ; les diagnostics standard du compilateur restent indépendants. |
| `verum.lsp.showCounterexamples` | `true` | Joint des valeurs témoins concrètes aux erreurs de raffinement. |
| `verum.lsp.showInlayHints` | `true` | Affiche en ligne les types inférés et les indicateurs contextuels LSP standard. |
| `verum.lsp.diagnosticDelay` | `200` ms | Temporisation (`0`–`2000` ms) avant actualisation de la vue Architecture après une modification. |
| `verum.lsp.smtTimeout` | `50` ms | Délai maximal de vérification par obligation (`10`–`1000` ms) pour la validation en direct au curseur, transmis à `verum lsp` (le délai au moment de la compilation est distinct ; voir `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Met en cache les résultats au curseur par contenu source, position, mode et configuration. |
| `verum.lsp.cacheTtlSeconds` | `300` | Durée de vie (TTL) des entrées en cache (`60`–`3600` s). Le serveur permute à chaud la capacité/TTL sur `workspace/didChangeConfiguration` — sans redémarrage. |
| `verum.lsp.cacheMaxEntries` | `1000` | Capacité du cache (`100`–`10000`). En cas de réduction, les entrées les plus anciennes sont évincées. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Nombre maximal d’étapes de trace d’exécution (`1`–`20`) jointes à un contre-exemple. |
| `verum.lsp.showBreakingFixes` | `true` | Inclut des corrections rapides susceptibles de casser des appelants existants. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` journalise le trafic LSP dans le canal de sortie. |

:::note{title="Paramètres de l’extension vs options d’initialisation du serveur LSP"}
`verum lsp` accepte des clés supplémentaires côté serveur dans `initializationOptions`
LSP et `workspace/didChangeConfiguration` — notamment `verificationEngine`
(`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`),
`verificationTimeout` (qui accepte `smtTimeout` comme alias),
`lint.{enabled, profile, binary}` et `fmt.{enabled, binary}` (voir
[LSP → Configuration](/fr/docs/tooling/lsp#configuration)). Le schéma actuel de
l’extension VS Code déclare `verum.lsp.smtTimeout` ci-dessus et ne déclare pas les
paramètres `verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*` ou `verum.fmt.*` ; dans VS Code, ces réglages côté serveur
conservent les valeurs par défaut de `verum lsp` (`verificationEngine: "auto"`,
`lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR {#cbgr}

| Paramètre | Défaut | Signification |
|-----------|--------|---------------|
| `verum.cbgr.enableProfiling` | `false` | Active les estimations CBGR détaillées depuis le serveur de langage (objectif `< 15 ns` par vérification). |
| `verum.cbgr.showOptimizationHints` | `false` | Indicateurs contextuels optionnels sur chaque référence `&` suggérant la promotion vers `&checked T`. Désactivés par défaut ; l’infobulle de survol affiche déjà cette information à la demande. |

### Vérification {#verification}

| Paramètre | Défaut | Signification |
|-----------|--------|---------------|
| `verum.verification.showCostWarnings` | `true` | Avertit lorsqu’une obligation unique dépasse le seuil de lenteur. |
| `verum.verification.slowThresholdMs` | `5000` | Seuil de vérification lente (`100`–`60000` ms). |

### CodeLens, exécution, formatage et débogage {#code-lens-run-formatting-and-debug}

| Paramètre | Défaut | Signification |
|-----------|--------|---------------|
| `verum.codeLens.enable` | `true` | Active/désactive tous les CodeLens. |
| `verum.codeLens.showRunButton` | `true` | « ▶ Run » au-dessus de `fn main`. |
| `verum.codeLens.showTestButton` | `true` | « ▶ Test » au-dessus de `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Nombre de références au-dessus des symboles de haut niveau. |
| `verum.run.defaultArgs` | `[]` | Arguments de ligne de commande par défaut passés après `--` par `Verum: Run Current File`. |
| `verum.formatting.enable` | `true` | Active le formatage via le serveur de langage Verum (utilisez `editor.formatOnSave` pour formater à l’enregistrement). |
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
  principaux (`type` / `where` / `using`), flux de contrôle, asynchrone, preuve et
  modificateurs de propriété (`ref` / `move`) — sont reconnus de manière exhaustive.
  Les déclarations de style Rust `struct` / `enum` / `trait` et les macros `!` ne sont
  **pas** de la syntaxe Verum et ne sont pas colorés comme des mots-clés Verum.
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
| `sql` / `regex` / `json` / `html` / `url` / `date` | Modèles de littéraux étiquetés |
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

Le détecteur de problèmes `$verum` reconnaît les en-têtes de diagnostics entre
crochets de la forme `(error|warning|info)[A-Z\d+]: …` suivis de
`--> file.vr:L:C`. Comme la CLI Verum actuelle formate les codes de diagnostic
entre chevrons (par exemple `error<E400>: …`), la mise en correspondance des
sorties de tâches ne capture que les lignes entre crochets ; utilisez les
diagnostics LSP en direct dans le panneau Problèmes ou les liens cliquables du
terminal fournis par l’extension (`file.vr:L:C`) pour accéder directement aux
erreurs de la CLI.

## Dépannage {#troubleshooting}

### La barre d’état affiche `Verum: Error` {#status-bar-shows-verum-error}

Le serveur LSP n’a pas pu démarrer. Consultez le canal de sortie *Verum Language Server*
pour voir la sortie stderr réelle. Causes les plus probables :

- `verum` absent de `$PATH` — corrigez `verum.lsp.serverPath`.
- Version de `verum` trop ancienne pour la grammaire de votre fichier — téléchargez de nouveau le
  binaire depuis [GitHub Releases](https://github.com/verum-lang/verum/releases)
  et remplacez `/usr/local/bin/verum`.
- Un VPN d’entreprise réécrit les certificats — sans rapport ; le LSP utilise stdio.

### La validation de raffinement au curseur renvoie `unknown` ou ignore les raffinements complexes {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

Lorsque la validation en direct au curseur renvoie `unknown` pour un
raffinement complexe, faites passer `verum.lsp.validationMode` de `"quick"`
(< 100 ms) à `"thorough"` (< 1 s) ou `"complete"`, et augmentez
`verum.lsp.smtTimeout` (par défaut `50` ms, jusqu’à `1000` ms). Dans les
clients LSP personnalisés qui configurent directement `verificationEngine`,
notez que `"fast"` utilise un budget réduit et que `"disabled"` désactive les
requêtes des travailleurs (en renvoyant toujours `unknown`). Pour des budgets
de solveur complets, exécutez `verum verify` depuis la CLI. Consultez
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
Utilisez plutôt `Verum: Show Quick Fixes` pour insérer un repli par
vérification à l’exécution lorsqu’un tel repli est proposé pour cette référence.

## Voir aussi {#see-also}

- **[LSP](/fr/docs/tooling/lsp)** — l’ensemble des fonctionnalités au niveau protocole que
  l’extension expose.
- **[CLI](/fr/docs/tooling/cli)** — les commandes invoquées par les actions de tâche /
  d’exécution / de test / de débogage.
- **[Installation](/fr/docs/getting-started/installation)** — installer
  le binaire `verum` piloté par l’extension.
- **[Studio](/fr/docs/tooling/studio)** — espace de travail graphique utilisant le service de langage partagé.
