---
sidebar_position: 4
title: "LSP"
description: "Language Server Protocol 3.17 — diagnostics, complétion, survol, contre-exemples de raffinement, indications CBGR."
locale: "fr"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/fr/docs/tooling/lsp"
---

# Serveur de langage {#language-server}

`verum lsp` exécute par défaut un serveur **Language Server Protocol 3.17** sur
stdin/stdout, et prend également en charge `--transport socket --port <PORT>`
(TCP sur `127.0.0.1`) ainsi que `--transport pipe` (socket de domaine Unix
`/tmp/verum-lsp.sock` ou tube nommé Windows `\\.\pipe\verum-lsp`). Tous les
éditeurs majeurs peuvent s’y connecter. Le serveur partage son infrastructure
d’indexation avec [Studio](/fr/docs/tooling/studio) et le REPL.

## Démarrage rapide {#quick-start}

Ouvrez ce fichier autonome dans n’importe quel éditeur compatible LSP pour inspecter les signatures de raffinement au survol, les niveaux d’emprunt CBGR et les diagnostics en direct fournis par `verum lsp` :

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## Vérifier votre configuration LSP en 60 secondes {#verify-lsp-in-60-seconds}

1. **Confirmer le démarrage du binaire serveur :** exécutez `verum lsp --help` et vérifiez que votre éditeur pointe vers le même exécutable `verum` présent dans `PATH` (utilisez `verum doctor` pour vérifier la disponibilité des métadonnées de la stdlib).
2. **Vérifier le mode de transport :** la plupart des éditeurs lancent `verum lsp` sur stdio ; pour le débogage distant ou l’inspection manuelle, passez `--transport socket --port 9257` ou `--transport pipe`.
3. **Inspecter la portée de l’analyse en direct :** survolez un symbole du prélude (`List`, `Maybe`) ou un import `mount core.*`. Si les diagnostics signalent des métadonnées de stdlib manquantes dans un hôte autonome, vérifiez que l’artefact `.core_metadata` intégré au binaire de version est intact.
4. **Faire correspondre le mode script et le mode module :** les fichiers sans en-tête `#!` ni `// /// script` utilisent la syntaxe de module par défaut ; ouvrez les scripts temporaires de premier niveau avec `languageId: "verum-script"` ou ajoutez un en-tête de script.
5. **Confirmer les vérifications sur l’ensemble du projet :** le LSP analyse les tampons ouverts et les déclarations de dépendances référencées pour offrir un retour à faible latence ; exécutez `verum check` ou `verum verify` depuis la CLI pour la compilation complète du projet et l’acceptation des contrats.

## Fonctionnalités {#features}

### Diagnostics {#diagnostics}

Les documents ouverts sont analysés syntaxiquement et vérifiés en types
par rapport à une génération de sources de projet capturée. Le service
partage avec le compilateur la résolution des modules candidats, la
visibilité des exports, la résolution des imports et la préparation des
déclarations. Les types, fonctions, alias et réexports du projet
alimentent donc les diagnostics, la complétion des noms importés, le
survol et la navigation vers la définition à partir du même registre de
sources.

Les fichiers source commençant par `#!` (tolérant un BOM UTF-8) ou par un bloc
d’en-tête en ligne `// /// script` sont analysés comme des scripts. Leurs
instructions de premier niveau utilisent la portée de script du compilateur, et
les diagnostics conservent les positions d’origine dans la source. Lorsqu’un
bloc d’en-tête `// /// script` ... `// ///` déclare des dépendances locales par
`path` — soit sous forme de tableau de tables
(`dependencies = [{ name = "helper", path = "./helper" }]`), soit sous forme de
table (`[dependencies]` / `helper = { path = "./helper" }`) — le serveur de
langage extrait et résout automatiquement ces modules locaux pour les
diagnostics, le survol, la complétion et la navigation vers la définition sans
exiger de `verum.toml`. Les fichiers sans en-tête de script utilisent par
défaut la syntaxe de module. Les clients peuvent ouvrir explicitement une
entrée avec `languageId: "verum-script"` pour autoriser les instructions de
premier niveau, ou `"verum"` pour préserver les déclarations de source. Ce mode
appartient à ce document, participe à la révision du projet et survit aux
éditions incrémentales. Il n’autorise pas la syntaxe de script dans les
fichiers importés. Pour changer de mode, fermez et rouvrez le document avec
l’identifiant de langage correspondant. Studio expose cette politique partagée
dans ses options d’exécution.

Un manifeste `Verum.toml` ou `verum.toml` fournit le nom du cog et les
dépendances par chemin local, et sélectionne `src/` comme racine des
sources lorsque ce répertoire existe. Sans manifeste, le répertoire de
l’espace de travail reste la racine des sources. Les tampons ouverts
remplacent le contenu capturé sur disque. Les modifications apportées au
contenu effectif des dépendances revérifient les consommateurs ouverts,
y compris ceux dont la version de document n’a pas changé. L’ouverture ou
la fermeture d’une source enregistrée inchangée réutilise l’analyse des
autres documents. La fermeture d’une dépendance modifiée dans
l’arborescence des sources restaure son contenu sur disque et invalide
les consommateurs lorsque ce contenu diffère. La fermeture d’un fichier
jamais enregistré retire ses déclarations de la génération. La
réutilisation repose sur les données de module réellement lues par le
vérificateur, y compris les recherches échouées et les alias. Des
modifications sans rapport peuvent conserver une vérification achevée
tout en faisant progresser son reçu de génération de projet. Les
réexports, les changements de déclarations observées et les imports
nouvellement résolubles invalident cette réutilisation ; un balayage de
catalogue dépend de manière conservatrice du catalogue complet. Les
notifications du observateur de fichiers et les requêtes d’analyse
détectent également les sources et manifestes modifiés sur disque.

Les entrées ouvertes à l’intérieur du projet mais en dehors de sa racine
de sources configurée participent aussi à l’analyse. Leur appartenance
de module relative au projet et les octets exacts de leur tampon entrent
dans la même génération de sources ; le service n’a pas besoin de les
enregistrer d’abord ni de parcourir des répertoires supplémentaires. Ces
entrées participent tant qu’elles sont ouvertes. Les imports, les types
et la navigation utilisent le même registre que les sources régulières
du projet. Deux fichiers source revendiquant le même module sont rejetés
comme ambigus ; aucun fichier ne supplante l’autre. Le mode script
explicite ne contourne pas cette règle et ne permet pas à une entrée de
remplacer un module de bibliothèque installé. L’appartenance de module
est préservée lorsque l’espace de noms du projet est configuré. Les
modules locaux et de dépendance partageant le même suffixe conservent
des identités distinctes ; une requête relative ambiguë doit être
qualifiée plutôt que d’en sélectionner un selon l’ordre d’enregistrement.

Chaque ensemble de diagnostics publié inclut la version de son
document ; les requêtes d’instantané renvoient également un hachage de
génération de projet dérivé des sources effectives, de la configuration
du projet et de l’identité des bibliothèques. Les versions de document et
les incarnations de réouverture restent des garde-fous de publication
distincts. Des générations de diagnostics obsolètes ne peuvent pas
remplacer des résultats courants. `verum/getProfile` rapporte les
vérifications de projet achevées dans `compilationMetrics.projectChecks`,
rendant ainsi observable la réutilisation des documents inchangés. Les
positions utilisent les colonnes UTF-16 de LSP, y compris pour les
caractères hors BMP et les fins de ligne CRLF. Sans racine d’espace de
travail, l’analyse reste locale au module.

La CLI de publication fournit ses métadonnées de types de la
bibliothèque standard embarquée à ce service. Les imports de
bibliothèques utilisent la projection d’export de modules et le
vérificateur de types du compilateur, incluant la propriété des
déclarations, la visibilité publique, les constantes et les valeurs
statiques. Les instantanés incluent `library_metadata.sha256` ;
l’identité de l’artefact participe également au hachage de génération du
projet. Les symboles de bibliothèque sans texte source fournissent les
informations de type sans inventer d’emplacement de navigation.

Les hôtes autonomes peuvent fournir l’artefact `.core_metadata` de
publication correspondant. Sans lui, `analysis_scope` signale une
analyse avec les primitives intégrées uniquement. Les cogs binaires
installés via le registre ne sont pas chargés par le service d’éditeur.
L’amorçage des protocoles génériques (*blanket*) uniquement en source
reste une responsabilité du compilateur. Une liste de diagnostics vide
couvre les corps des modules ouverts et les déclarations de dépendances
disponibles, mais pas tous les corps de dépendances ni les contrats à
l’échelle du projet entier. Utilisez le vérificateur de projet de la
CLI pour valider une compilation. L’analyse lint optionnelle sur disque
ne s’exécute que lorsque la source enregistrée correspond au tampon ; la
validation de raffinement au curseur constitue une requête distincte.

Les plages de diagnostics appartiennent au fichier et à la révision de
source qui les ont produits. Les erreurs découvertes lors de
l’importation d’une dépendance sont publiées pour cette dépendance, y
compris pour les fichiers fermés ; les réponses de tirage de diagnostics
les incluent comme rapports de documents liés. Les instantanés de
documents les exposent dans `dependency_diagnostics`, avec l’URI source
et le SHA-256, séparément des diagnostics du tampon courant. Les
colonnes Unicode utilisent les coordonnées UTF-16 de LSP.

Les requêtes `verum/documentSnapshot` et `verum/projectSnapshot`
exposent ces mêmes déclarations, liaisons résolues, hachages de source,
révision du projet et problèmes de capture à Studio, à la vue
Architecture de VS Code et aux outils d’agents habilités. La capture des
sources est bornée à 4 096 fichiers, 512 Kio par fichier et 64 Mio au
total ; le dépassement d’une limite signale une analyse indisponible au
lieu de conserver une génération antérieure. Des répertoires explicites
de bibliothèques source peuvent être fournis via la table
`initializationOptions.libraryRoots` au démarrage, associant le nom du
cog à la racine source absolue. La sélection de fonctionnalités de
compilation personnalisées, les montages relatifs au fichier et le
chargement d’archives binaires restent des responsabilités de compilation
du compilateur.

### Arbre syntaxique d’IDE sans perte {#lossless-ide-syntax-tree}

Les documents ouverts sont analysés par le pipeline incrémental d’arbre
syntaxique sans perte (`LosslessParser` / `EventBasedParser` avec `AstSink`),
qui préserve à l’identique le texte source en aller-retour parallèlement à
l’AST sémantique utilisé pour les diagnostics, la navigation et le refactoring.

Les déclarations de protocoles dans toutes leurs formes de surface — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol` et
`unsafe type ... is protocol` — délèguent directement à la grammaire canonique
du compilateur plutôt qu’à un analyseur réduit distinct. L’arbre syntaxique
concret sans perte comme le porteur canonique abaissé `TypeDecl` du protocole
conservent l’identité exacte `FileId`, les plages exactes à l’octet près, les
attributs externes de tête contigus (tels que `@cfg` et `@deprecated`), les
modificateurs de visibilité (y compris `public(in ...)` restreint), les
paramètres génériques, les bornes `extends`, les clauses `where` et
`where meta`, les types et constantes associés ainsi que les signatures de
méthodes de contexte. Lorsque la récupération syntaxique s’exécute à
l’intérieur d’une déclaration de protocole mal formée, chaque diagnostic
d’analyseur récupéré est émis sur la plage exacte du jeton fautif.

### Navigation dans le code {#code-navigation}

- **Aller à la définition / déclaration / définition de type / implémentation.**
- **Rechercher les références** — y compris les répartitions dynamiques de
  méthodes de protocole. Pour une fonction montée, le serveur suit la
  déclaration à travers les fichiers ouverts, y compris les appels via
  un alias d’import. Une liaison locale portant le même nom appartient à
  une déclaration différente.
- **Symboles du document** — arborescence repliable des éléments de
  premier niveau.
- **Symboles de l’espace de travail** — recherche floue à travers les
  cogs.
- **Mises en évidence et liens du document** — mise en évidence du même symbole
  et liens `mount` cliquables.
- **Plages de sélection et de pliage** — extension/réduction de sélection
  guidée par la syntaxe et pliage de code.
- **Hiérarchie d’appels** — qui appelle cette fonction, qui appelle-t-elle.
- **Hiérarchie de types** — qui implémente ce protocole, qui étend tel
  autre.
- **Code lens et valeurs de débogage en ligne** — points d’entrée exécutables
  et inspection des valeurs du débogueur.

### Édition {#editing}

- **Complétion** — sensible au contexte, méthodes de protocole après `.`,
  complétions de motifs dans `match`, éléments de module après `mount`.
  Les arguments d’attributs disposant d’un ensemble fini de valeurs
  autorisées émettent des extraits à choix LSP : saisir `@inline(`
  propose en ligne `always | never | hint | release` ; `@repr(` propose
  `C | packed | transparent | cache_optimal` ; `@optimize(` propose
  `none | size | speed | balanced` ; `@device(` propose `cpu | gpu`.
- **Aide à la signature** — indications d’arguments en direct pendant la
  saisie d’un appel.
- **Survol** — type complet, raffinements, contrats, attributs,
  commentaires de documentation et propriétés **effectives** calculées
  (par ex. « promu en `&checked` »).
- **Indications intégrées (Inlay hints)** :
  - Types inférés sur les liaisons `let`.
  - Niveau CBGR (`&T` → `&checked T` après promotion).
  - Bits de capacité (`Database with [Read]`).
  - Clauses de contexte `using [...]` (lorsqu’elles sont implicites).
  - Prédicats de raffinement (lorsqu’ils sont inférés).
- **Renommage** — sensible aux symboles, respecte la visibilité. Pour
  les fonctions montées, ouvrez les fichiers importateurs avant de
  renommer la déclaration. Si le graphe du projet identifie un
  importateur fermé, le serveur décline le renommage pour éviter une
  modification partielle. Il décline également les modifications ambiguës
  et les changements qui écraseraient un alias d’import local.
- **Actions de code** :
  - Auto-import.
  - Dériver les méthodes de protocole manquantes.
  - Ajouter l’annotation `@verify(...)`.
  - Scinder / fusionner des branches `match`.
  - Promouvoir en `&checked` lorsque la preuve réussit.
  - Convertir `if let` en `match`.
  - Développer les macros en ligne.
  - « Extraire la fonction » avec propagation automatique de `using [...]`.

### Formatage {#formatting}

- **Formatage complet du fichier, de plages et à la frappe** (déclenché sur `}`,
  `;`, `\n` et `>` pour les pipelines `|>`) via `verum fmt` (avec repli sur le
  formateur intégré au LSP lorsque `fmt.enabled` vaut `false`).
- Configurable via `[fmt]` (ou `[format]`) dans `verum.toml` ou `.verum.toml` :

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Refactoring {#refactoring}

- **Extraire une fonction / variable.**
- **Mettre en ligne (*inline*) une fonction / variable.**
- **Convertir la forme de raffinement** — en ligne ↔ au niveau du type ↔
  clause `requires` nue.
- **Élever / abaisser** — déplacer une liaison vers le haut ou le bas de
  la structure de blocs.
- **Désucrer** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Jetons sémantiques {#semantic-tokens}

Coloration syntaxique fine fondée sur l’analyse statique :

- Distingue les variables **inutilisées** / mutées / déplacées.
- Colore différemment les **références porteuses de capacités**.
- Indique les chemins de code **vérifiés** par rapport aux non
  vérifiés.
- Nuance distincte pour les fonctions **pures** par rapport aux fonctions
  utilisant des contextes ou à effets de bord.

## Configuration {#configuration}

Le serveur honore chaque paramètre de configuration que le client envoie
via `initializationOptions` (au démarrage) **et** via
`workspace/didChangeConfiguration` (à chaud, sans redémarrage). Les objets
imbriqués `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
poussés via `workspace/didChangeConfiguration` sont aplatis sur les mêmes
clés `LspConfig` indiquées ci-dessous.

### Clés `initializationOptions` {#initializationoptions-keys}

| Clé | Type | Défaut | Rôle |
|-----|------|--------|------|
| `enableRefinementValidation` | bool | `true` | Interrupteur principal des diagnostics de raffinement. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Délai par appel : 100 ms, 1 s, ou le `verificationTimeout` configuré. |
| `showCounterexamples` | bool | `true` | Inclure des contre-exemples concrets dans les diagnostics. |
| `maxCounterexampleTraces` | int | `5` | Plafond d’étapes de trace d’exécution dans un contre-exemple. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Stratégie de vérification indépendante du solveur pour la validation des raffinements au curseur (`"disabled"` désactive les requêtes du travailleur et renvoie `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Délai maximal de vérification par requête pour la validation en direct au curseur (accepte également l’alias `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Mettre en cache les requêtes de vérification afin de ne pas réexécuter les raffinements inchangés. |
| `cacheTtlSeconds` | int | `300` | Durée de vie (TTL) d’une entrée en cache. |
| `cacheMaxEntries` | int | `1000` | Capacité du cache. En cas de réduction, les entrées les plus anciennes sont évincées. |
| `cbgrEnableProfiling` | bool | `false` | Activer l’instrumentation de profilage d’exécution CBGR. |
| `cbgrShowOptimizationHints` | bool | `false` | Indications intégrées CBGR optionnelles (badges `0ns` / `~1.5ns`). |
| `verificationShowCostWarnings` | bool | `true` | Publier des diagnostics lorsqu’une fonction est lente à vérifier. |
| `verificationSlowThresholdMs` | int | `5000` | Seuil au-delà duquel une fonction est considérée comme « lente ». |
| `lint.enabled` | bool | `true` | Exécuter `verum lint` sur les documents enregistrés lors de la publication des diagnostics (alias plat : `lintEnabled`). |
| `lint.profile` | string \| null | `null` | Option `--profile NAME` facultative transmise à `verum lint` (alias plat : `lintProfile`). |
| `lint.binary` | string \| null | `null` | Chemin explicite vers le binaire `verum` pour le lint (`null` utilise `PATH` ; alias plat : `lintBinary`). |
| `fmt.enabled` | bool | `true` | Acheminer `textDocument/formatting` via `verum fmt` (`false` revient au formateur intégré au LSP ; alias plat : `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Chemin explicite vers le binaire `verum` pour le formatage (`null` utilise `PATH` ; alias plat : `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Table de correspondance optionnelle au démarrage entre le nom d’un cog et le répertoire racine source absolu pour les bibliothèques source. |

Le serveur applique ces clés une fois lors de `initialize` et les
réapplique chaque fois qu’il reçoit `workspace/didChangeConfiguration`.
Le cache est redimensionné (`resize`) sur place — les entrées chaudes
survivent lorsque la nouvelle capacité le permet. Notez que `verum_lsp` lit sa
configuration depuis `initializationOptions` et
`workspace/didChangeConfiguration` du protocole LSP, et non depuis une section
`[lsp]` dans `verum.toml`.

### Surcharges côté éditeur (VS Code) {#editor-side-overrides-vs-code}

L’extension VS Code fournit ces paramètres `verum.*` dans `settings.json`
et transmet ses clés destinées au serveur au démarrage ainsi que lors des
modifications de configuration en direct :

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="Schéma VS Code vs options d’initialisation LSP complètes"}
`verum.lsp.smtTimeout` est transmis en tant que `smtTimeout` (que `verum lsp`
accepte aux côtés de `verificationTimeout`). Les clés supplémentaires côté
serveur `verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*` et
`libraryRoots` sont acceptées directement par `verum lsp` via
`initializationOptions` du protocole LSP (par exemple dans Neovim ou des
clients LSP personnalisés) plutôt que d’être déclarées comme réglages dans le
manifeste de l’extension VS Code.
:::

### Méthodes JSON-RPC personnalisées `verum/*` — architecture {#custom-verum-json-rpc-methods-architecture}

Les méthodes `verum/*` prises en charge sont listées sous [Extensions LSP
personnalisées](#custom-lsp-extensions). Leur chemin d’appel est :

1. Le client envoie `verum/validateRefinement` (ou équivalent) sur le
   transport stdio / TCP / pipe.
2. Le routeur LSP distribue vers la méthode asynchrone `handle_*`
   correspondante, enregistrée via la chaîne standard de méthodes
   personnalisées.
3. Les gestionnaires de raffinement capturent le document ouvert et
   analysent cette source exacte. La validation envoie le travail SMT à
   un thread dédié `verum-smt-worker`. Une réponse est refusée si le
   document a été modifié, fermé ou rouvert pendant l’analyse.
4. Le thread travailleur détient exclusivement le contexte de
   l’adaptateur de solveur ; il renvoie `SmtCheckResult` via un
   `tokio.sync.oneshot`. Seuls des types `Send` traversent la frontière
   `await`.
5. `getEscapeAnalysis` et `getProfile` ne touchent pas à la couche SMT —
   ils s’exécutent directement dans le contexte asynchrone du
   gestionnaire.

Surfaces complémentaires côté client :

- `verum.showEscapeAnalysis` (commande VS Code) repositionne le curseur
  et invoque `editor.action.showHover` — la bulle de survol contient
  déjà le markdown CBGR complet renvoyé par le serveur.
- Les correctifs rapides / promotions en `&checked` sont également
  disponibles via le `textDocument/codeAction` standard, que le LSP
  achemine déjà.
- Les commandes CLI `verum profile` / `verum verify --profile` restent
  les points d’entrée non interactifs.

## Intégration dans les éditeurs {#editor-integration}

### VS Code {#vs-code}

Installez [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) depuis le Marketplace ou exécutez la commande suivante dans un terminal. VS Code 1.150 ou une version ultérieure est nécessaire.

```bash
code --install-extension MaximSereda.verum-vscode
```

Fonctionnalités propres à l’extension VS Code :

- Explorateur de contre-exemples en ligne.
- Code lens « Exécuter le test au curseur ».
- Validation explicite de raffinement au curseur avec des résultats
  non concluants distincts.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### IDE JetBrains {#jetbrains-ides}

Installez l’extension **Verum** depuis la place de marché. Elle
enregistre un client LSP natif et expose les correctifs rapides
spécifiques à Verum dans le menu d’intentions IntelliJ.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / tout éditeur compatible LSP {#kate-sublime-any-lsp-capable-editor}

Configuration LSP générique : commande `verum lsp`, marqueur racine
`verum.toml`, type de fichier `.vr`.

## Extensions LSP personnalisées {#custom-lsp-extensions}

Au-delà de LSP 3.17 standard, le serveur Verum achemine ces méthodes
JSON-RPC :

| Méthode                      | Rôle                                                                                                        |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | Renvoyer le texte source embarqué de la bibliothèque standard pour un URI de module `core.*` (utilisé pour l’accès à la définition dans la stdlib). |
| `verum/validateRefinement`   | Valider le raffinement à une position du curseur ; renvoie `{ status, valid, diagnostics, performance_ms }` avec contre-exemples et modifications de correction rapide. |
| `verum/promoteToChecked`     | Promouvoir `&T` → `&checked T` avec commentaire de preuve ; renvoie les `TextEdit` à appliquer.             |
| `verum/inferRefinement`      | Inférer le type de raffinement le plus serré pour un symbole d’après ses usages ; renvoie `{ inferred_type, confidence, usages, edits }`. |
| `verum/getEscapeAnalysis`    | Rapport d’analyse d’échappement CBGR pour le sigle de référence sous le curseur ; renvoie `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile`           | Renvoyer le résumé de profilage de compilation / CBGR en cache par document utilisé par la vue web du tableau de bord. |
| `verum/documentSnapshot`     | Renvoyer `verum-document-analysis/1` pour un document ouvert (hachage source, version, diagnostics, déclarations, contextes, montages, diagnostics de dépendances). |
| `verum/documentEvidence`     | Renvoyer des éléments de preuve structurés de vérification et d’analyse pour un instantané de document ouvert. |
| `verum/projectSnapshot`      | Renvoyer `verum-project-analysis/1` sur les documents ouverts et les dépendances source (`coverage: "open-documents-and-source-dependencies"`), y compris la topologie d’importation et les métadonnées de bibliothèque. |
| `verum/checkSnapshot`        | Vérifier un document ouvert (chemin chaud) ou un brouillon source alternatif transitoire tout en restaurant le tampon ouvert au retour. |

Ces méthodes sont enregistrées via la chaîne de méthodes personnalisées
du service LSP. La session d’adaptateur SMT pilotant les méthodes de
raffinement s’exécute sur un thread OS dédié (`verum-smt-worker`) isolé
du runtime asynchrone, de sorte que les futures qui traversent la borne
`Send` ne capturent jamais de types de liaison d’adaptateur non-`Send`.

## Révisions d’analyse et résultats de vérification {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` accepte `{ textDocument: { uri }, version }` et
renvoie `verum-document-analysis/1` : le hachage source exact, la version,
les diagnostics du compilateur, les plages de déclarations, les
exigences de contexte et les montages. Une version discordante est
refusée avec `ContentModified`. `verum/documentEvidence` inspecte les
éléments de preuve structurés d’un instantané de document ouvert, et
`verum/checkSnapshot` vérifie soit le tampon ouvert à chaud soit un brouillon
source transitoire tout en restaurant le tampon ouvert à la sortie.
`verum/projectSnapshot` renvoie `verum-project-analysis/1` sur les documents
ouverts et les dépendances source avec
`coverage: "open-documents-and-source-dependencies"` ; il ne s’agit pas d’une
preuve à l’échelle du projet entier. [Studio](./studio.md) et
l’[extension VS Code](./vscode-extension.md) consomment ces projections
partagées.

Les méthodes de raffinement utilisent des champs en snake_case :
`text_document`, `include_proof`, `inferred_type` et `performance_ms`.
Le document doit être ouvert dans la session LSP.
`verum/validateRefinement` signale l’un des statuts suivants :

| Statut | Signification |
|--------|---------------|
| `valid` | L’obligation de raffinement sélectionnée a été déchargée. |
| `invalid` | Un contre-exemple a été trouvé pour cette obligation. |
| `unknown` | La validation était désactivée, non prise en charge par le travailleur sélectionné, a expiré ou n’était pas concluante. |
| `not_applicable` | Aucune obligation de raffinement prise en charge n’a été trouvée au curseur. |

Le champ de compatibilité `valid` vaut `true` uniquement pour le statut
`valid`. Une obligation absente, un résultat manquant ou une expiration
de délai ne doit jamais être présenté comme une preuve. Les caches de
validation sont liés au contenu source, à la position du curseur, au
mode et à la configuration. Les résultats non concluants ne sont pas mis
en cache. Définir `verificationEngine` sur `"disabled"` produit `unknown`
plutôt que de prétendre à la validité. Cette opération au curseur n’établit
pas la correction d’une fonction entière ni du projet entier ; utilisez les
commandes de vérification pour ces obligations.

## Performances {#performance}

Le serveur de langage combine trois mécanismes incrémentaux afin de préserver
la réactivité d’édition sur les grands espaces de travail :

- **Empreintes d’interface déclarations contre corps** : chaque module calcule
  un hachage insensible aux positions de ses déclarations exportées, séparé
  des corps de fonctions. Les modifications limitées au corps dans une
  dépendance réutilisent les résultats de vérification de types en cache pour
  les consommateurs inchangés et rafraîchissent les plages de définition sur
  place sans revérifier le typage des modules dépendants ; les changements de
  signature ou d’exportation déclenchent la revérification des consommateurs
  concernés.
- **Travailleur de vérification paresseux** : le thread travailleur dédié en
  arrière-plan pour la vérification est lancé paresseusement lors de la
  première requête de validation de raffinement plutôt qu’au démarrage du
  serveur, ce qui réduit le temps de démarrage à froid pour l’édition
  ordinaire. Les requêtes de raffinement respectent des échéances par appel et
  réutilisent les résultats en cache pour une source et des réglages
  identiques ; un dépassement d’échéance ne vaut jamais succès de vérification.
- **`CoreMetadataIndex` `VRMETA2` partitionné** : les métadonnées de types de
  la bibliothèque standard sont chargées depuis un fichier annexe `VRMETA2`
  partitionné qui ne décode d’emblée que le répertoire des modules (sans copie
  pour les métadonnées embarquées de release) et décode à la demande chaque
  fragment de module de la stdlib au fur et à mesure des imports.

## Journalisation et diagnostics {#logging-and-diagnostics}

Comme `stdout` et `stderr` transportent le flux JSON-RPC LSP en mode stdio,
`verum lsp` ajoute les journaux de traçage du serveur dans `/tmp/verum-lsp.log` :

```bash
tail -f /tmp/verum-lsp.log
```

Vous pouvez également régler le niveau de trace LSP de l’éditeur sur `"verbose"`
pour inspecter les messages JSON-RPC, les temps de requête, les taux de succès
du cache et les décisions du travailleur de vérification directement dans le
panneau de sortie de votre éditeur.

## Robustesse face aux entrées adverses {#robustness-against-adversarial-input}

Le LSP s’exécute dans le processus de l’éditeur ou comme sous-processus
serveur persistant ; une panique dans n’importe quel gestionnaire de
requête tue la connexion du serveur de langage et impose un redémarrage
manuel. Le LSP de Verum maintient un contrat strict de **zéro panique
sur toute entrée** : chaque point d’entrée qui ingère un texte de
document arbitraire et une position de curseur doit se terminer sans
planter, même sur :

- **Curseurs UTF-8 multi-octets** — accents combinants (`U+0301`),
  points de code sur 4 octets du plan supplémentaire (`U+1F980`), identifiants
  CJK (`测试`, `函数`), lettres grecques / cyrilliques / hébraïques / arabes
  en position d’identifiant ou de commentaire. La position du curseur
  transportée par LSP peut tomber à l’intérieur d’une séquence multi-octets
  (arrondi de colonne UTF-16 ↔ UTF-8) ; le serveur borne vers la frontière de
  caractère précédente la plus proche plutôt que de paniquer lors du découpage.
- **Délimiteurs déséquilibrés** (par ex. `((((((`, `}}}}}}`,
  `({[<({[<({[<` entrelacés).
- **Jetons tronqués** — chaque mot-clé et forme structurelle coupés en
  plein milieu.
- **Entrées structurelles pathologiques** — génériques imbriqués sur 256
  niveaux, `match` à 1 000 branches, chaîne d’appels de méthodes à 1 000
  étapes, 256 attributs `@inline` empilés, documents d’une seule ligne de
  64 Ko, documents de 100 000 lignes vides.
- **Séquences d’échappement malformées** dans les littéraux chaîne et
  caractère, y compris les formes non terminées.
- **Octets NUL** au milieu de la source.

Les primitives texte sûres pour UTF-8 du serveur résident dans
`verum_common::text_utf8` et sont partagées entre le LSP, le REPL, les
diagnostics et le désassembleur de bytecode :

- `clamp_to_char_boundary(text, byte_offset)` — arrondit un décalage en
  octets VERS LE BAS jusqu’à la frontière de caractère précédente la plus
  proche.
- `safe_prefix(text, byte_offset)` — remplacement sûr pour UTF-8 de
  `&text[..n]`.
- `truncate_chars(text, max_chars)` — troncature par nombre de
  caractères (pour les extraits d’aperçu de diagnostics).
- `find_word_bounds(text, byte_offset, is_word_char)` — renvoie les
  bornes de début/fin de mot en octets aux frontières de caractères ;
  utilisé par `prepare_rename`, `word_at_position`,
  `complete_at_position`.

Ces primitives sont sans allocation sur le chemin critique, reposent
uniquement sur la bibliothèque standard (`is_char_boundary` /
`char_indices`), et s’exécutent en `O(prefix-length)` — la même borne
que le code ad hoc bogué qu’elles remplacent.

## Voir aussi {#see-also}

- **[CLI](/fr/docs/tooling/cli)** — sous-commande `verum lsp`.
- **[Studio](/fr/docs/tooling/studio)** — espace de travail graphique
  utilisant le même service de langage.
- **[REPL](/fr/docs/tooling/repl)** — mode interactif orienté ligne.
- **[Installation](/fr/docs/getting-started/installation)** —
  configuration des éditeurs.
