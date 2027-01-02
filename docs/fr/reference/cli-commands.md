---
sidebar_position: 5
title: Commandes CLI
description: "Documentation Verum : Commandes CLI."
locale: "fr"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/fr/docs/reference/cli-commands"
---

# Commandes CLI {#cli-commands}

Référence complète des commandes `verum`. Pour une présentation axée sur l’usage, consultez
**[Outillage → CLI](/fr/docs/tooling/cli)**.

## Projet {#project}

### `verum new <name>` {#verum-new}

Crée un nouveau projet Verum.

Options :
- `-p, --profile <application|systems|research>` — profil de langage contrôlant les fonctionnalités disponibles.
- `-t, --template <binary|library|web-api|cli-app>` — modèle de projet à générer (par défaut `binary`).
- `--lib` — crée un projet de bibliothèque (raccourci pour `--template library`).
- `--vcs <git|none>` — système de gestion de versions à initialiser (par défaut `git`).
- `--path <DIR>` — crée le projet dans un répertoire personnalisé plutôt que `./<name>`.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Initialise un projet Verum dans le répertoire courant.

Options :
- `-p, --profile <application|systems|research>` (requis) — profil de langage contrôlant les fonctionnalités disponibles.
- `-t, --template <binary|library|web-api|cli-app>` — modèle de projet à générer (par défaut `binary`).
- `--lib` — crée un projet de bibliothèque (raccourci pour `--template library`).
- `--force` — écrase un fichier `verum.toml` existant.
- `--name <NAME>` — remplace le nom du projet (par défaut : nom du répertoire courant).

### `verum deps add <name>` {#verum-deps-add}

Ajoute une dépendance. Options :
- `--version <version>` — fige la version.
- `--dev` — dépendance de développement uniquement.
- `--build` — dépendance de compilation uniquement.

### `verum deps remove <name>` {#verum-deps-remove}

Supprime une dépendance.

Options : `--dev`, `--build` — supprime de la section dev/build.

### `verum deps update [<package>]` {#verum-deps-update}

Met à jour les dépendances (toutes, ou une en particulier).

### `verum deps list` {#verum-deps-list}

Options :
- `--tree` — affiche sous forme d’arborescence.

## Compilation et exécution {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` compile un projet ou un seul fichier `.vr`. Omettez `PATH` pour compiler le projet courant.

Options :
- `--profile <NAME>` — nom du profil de compilation.
- `--refs <managed|checked|mixed>` — mode de sûreté des références (`managed`, `checked` ou `mixed`).
- `--release` — sélectionne le même profil que `--profile release`. Les projets utilisent `dev` par défaut.
- `--target <triple>` — compilation croisée.
- `--target-cpu <CPU>` — Sélectionne le modèle de processeur cible. Pour une carte AVR, choisissez le modèle du microcontrôleur installé, par exemple `atmega328p`.
- `--target-features <FEATURES>` — Séparez les fonctionnalités par des virgules sans espaces et préfixez-les par `+` ou `-` pour les activer ou les désactiver. Utilisez `=` si la valeur commence par un signe moins. Ces deux options remplacent indépendamment `[llvm].target_cpu` et `[llvm].target_features`.
- `--features <list>` — active des fonctionnalités.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — tâches en parallèle.
- `--timings` — rapport de temps par phase.
- `--verify <strategy>` — remplace la stratégie de vérification
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — affiche la télémétrie de routage de la vérification après la compilation.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Génère un fichier objet relogeable (`.o`) sans édition de liens. Incompatible avec `--emit-asm`, `--emit-llvm`, `--emit-bc` et `--emit-vbc`.
- `--emit-asm` — Produit le code assembleur (`.s`) de la cible choisie sans édition de liens.
- `-o <FILE>` / `--output <FILE>` — Indique le fichier de sortie uniquement avec `--emit-obj` ou `--emit-asm`. Utilisez un chemin distinct de celui de l’entrée. Les chemins relatifs partent du répertoire d’où vous lancez la commande.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — sous-système PE Windows (`console` par défaut ou `gui` ; ignoré sur les cibles non Windows).
- `--keep-temps` — conserve les artefacts intermédiaires.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Pour exiger la documentation de l’API publique et contrôler sa cohérence avant la génération du code, compilez le projet ou un fichier `.vr` avec ces options.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Code | Règle de compilation | Par défaut | Correction |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Ajoutez une description `///` avant la déclaration publique. |
| `DOC002` | `doc_integrity` | `-W` | Un lien tel que `[Type](#Type)` doit désigner une seule déclaration visible du même module. |
| `DOC003` | `doc_integrity` | `-W` | Après `@param`, indiquez le nom du paramètre tel qu’il est déclaré, puis sa description sur la même ligne. Gardez une seule entrée par paramètre. |
| `DOC004` | `missing_param_docs` | `-A` | Ajoutez `@param value description` pour chaque paramètre nommé en reprenant son nom dans la signature. |
| `DOC005` | `doc_integrity` | `-W` | Corrigez la syntaxe du bloc `verum,check`. L’analyseur ignore les exemples `verum` ordinaires. |
| `DOC006` | `doc_integrity` | `-W` | Donnez à chaque déclaration publique une ancre de documentation unique. |

`-A` désactive la règle, `-W` émet un avertissement et `-D` ou `-F` font échouer la compilation en cas d’infraction. Le réglage le plus strict prévaut. `-D warnings` transforme les avertissements en erreurs sans réactiver les règles désactivées par `-A`.

### `verum run [FILE]` {#verum-run-file}

Exécute un fichier `.vr` unique (interpréteur par défaut), un répertoire de
projet (`[codegen].tier`, par défaut `aot`) ou `-` pour exécuter un script
depuis l’entrée standard.

Options :
- `-e, --eval <EXPR>` — évalue du code ou une expression Verum directement en
  mémoire (les expressions pures s’affichent automatiquement ; les scripts
  multi-instructions s’exécutent tels quels).
- `--interp` — exécute via l’interpréteur VBC Tier 0 (remplace le niveau du projet).
- `--aot` — compile en natif via LLVM AOT et exécute ; mutuellement exclusif avec `--interp`.
- `--tier <interpret|aot>` — sélecteur explicite du niveau d’exécution remplaçant `[codegen].tier`.
- `-r, --release` — applique les paramètres de `release` sans changer le niveau d’exécution sélectionné. La valeur explicite de `[profile].opt-level` dans le script est prioritaire.
- `--timings` — affiche sur `stderr` le mode d’exécution effectif et la durée, y compris lorsque le cache est utilisé. En AOT, la mesure s’arrête avant le lancement du programme natif.
  Relancez `verum run --interp --timings .` à la racine du projet. `ProjectCachedVbc` indique que
  l’interpréteur a réutilisé le bytecode en cache. `ProjectInterpreter` indique que Verum a
  recompilé le projet.
  Sur la machine virtuelle, `stderr` affiche aussi `Baseline JIT` suivi de JSON, même avec du bytecode en cache. `policy` indique l’autorisation, `code_bytes` compte les octets générés et `returned` compte les retours logiques vers la machine virtuelle, y compris les sorties normales de boucle.
- `--allow <SCOPE>` (répétable) — ajoute une autorisation de script (`<kind>[=<targets>]`,
  par ex. `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — accorde toutes les catégories de permissions de script sans condition ; mutuellement exclusif avec `--deny-all`.
- `--deny-all` — retire toutes les permissions du script, y compris celles du frontmatter ; mutuellement exclusif avec `--allow-all`.
- `--stdin-filepath PATH` — résout l’entrée standard interprétée (`-`) comme ce fichier de projet
  sans l’écrire sur disque, y compris ses imports de projet.
- `--stdin-mode source|script` — politique d’analyse syntaxique pour cette entrée stdin. `source`
  préserve les déclarations de module et les en-têtes de script ; `script` autorise également les
  instructions nues de premier niveau. Requiert `--stdin-filepath` ; si le mode est omis, le
  comportement de script par défaut de la CLI sur stdin est conservé. Les fichiers importés conservent
  leur mode déclaré dans leur source.
- Les arguments après `--` sont transmis au programme.
- `--runtime-report FILE` — écrit des erreurs CBGR bornées, des mesures de répartition de méthodes VBC
  et les résultats des tâches asynchrones ; requiert `--interp` et un fichier source, stdin (`-`) ou une
  expression (`-e`), et non une exécution de projet. La sortie doit être un nouveau fichier ; les fichiers
  existants et les liens symboliques sont refusés.
- `--runtime-run-id ID` — identifiant d’invocation facultatif pour `--runtime-report` ;
  sinon un UUID est généré. Accepte de 1 à 128 lettres ASCII, chiffres, `-`, `_` ou `.`.

Le rapport d’exécution identifie séparément les octets source soumis et la source préparée par la CLI.
Pour `-e`, la source soumise est l’instruction `print` générée.
Un refus du compilateur laisse les observations indisponibles ; l’arrêt brutal du processus peut
laisser un rapport incomplet. Les consommateurs doivent vérifier le schéma, l’identité d’exécution et le hachage
de la source avant de l’utiliser. Voir [observations d’exécution Studio](../tooling/studio.md#inspect-runtime-diagnostics)
pour les limites de capture et la navigation dans la source. Les observations d’exécution n’établissent pas
la sûreté mémoire pour les chemins non exécutés.

### `verum check [PATH]` {#verum-check-path}

Vérification de types uniquement.

Options :
- `--workspace` — vérifie chaque membre de l’espace de travail.
- `--parse-only` — s’arrête explicitement après la vérification syntaxique.
- `--script` — autorise les instructions de premier niveau dans le fichier d’entrée sélectionné ; ne peut pas
  être utilisé pour un projet ou avec `--workspace`.

La vérification ordinaire effectue une analyse de types. Les commentaires du lanceur de tests tels que `@skip`,
`@test: parser` ou `@expect` ne modifient pas la vérification du compilateur.

Les vérifications propres de projet (`0` erreur) sont mises en cache sur disque dans
`target/.verum-check-cache/v1.bin` (`CheckCache`), indexées par une empreinte BLAKE3 du projet
couvrant l’identité du binaire du compilateur, l’identité résolue de la stdlib et ses
surcharges, les options de cible / `cfg` / vérification / langage, les octets du manifeste
et chaque entrée triée `(module_path, physical_path, content_blake3)` des cogs du projet et
des dépendances de chemin locales. Les exécutions en échec ne sont jamais mises en cache ; les
exécutions propres comportant des avertissements rejouent exactement les diagnostics sérialisés
lors des accès en cache à chaud. Définissez `VERUM_NO_CHECK_CACHE=1` pour contourner le cache.

### `verum test` {#verum-test}

Découvre les fonctions `@test`, `@property` et `@test_case` dans `tests/` et `core-tests/`
et les exécute directement sur l’archive précompilée embarquée de la bibliothèque
standard du binaire (`runtime.vbca` et `runtime.core_metadata`), sans nécessiter
de répertoire source `core/` adjacent. Le niveau d’exécution est contrôlé par `--interp` / `--aot` (par défaut :
AOT ; les tests de propriétés passent toujours par l’interpréteur quoi qu’il en soit
— voir **[Outillage → Tests de propriétés](/fr/docs/tooling/property-testing)**).

Seul un paquet nommé `core` dans un répertoire `core/` contenant `mod.vr` étend la recherche à `../core-tests/`.

Filtrage :
- `--filter <STR>` — correspondance par sous-chaîne sur le nom du test.
- `--exact` — exige une correspondance exacte plutôt qu’une sous-chaîne.
- `--skip <PATTERN>` — exclut les tests dont le nom contient `PATTERN` ; répétable.
- `--include-ignored` — exécute tous les tests, y compris ceux marqués `@ignore`.
- `--ignored` — exécute UNIQUEMENT les tests marqués `@ignore`.
- `--list` — affiche les tests découverts et quitte sans les exécuter.

Niveau :
- `--interp` — interpréteur de Niveau 0. Si plusieurs fichiers de test sont sélectionnés, Verum lance généralement un processus par fichier.
- `--aot` — binaire natif de Niveau 1 par test (par défaut).
- `--tier interpret|aot` — identique, forme longue.

Exécution :
- `--release`.
- `--nocapture` — ne supprime pas stdout/stderr.
- `--test-threads <N>` — Les exécutions utilisant le même répertoire d’état se partagent deux places pour `--interp` et `--aot`. Utilisez `--test-threads 1` pour exécuter une suite en série.
- `--coverage` — active l’instrumentation de couverture par compteurs d’entrée par fonction sur les binaires de test AOT (sans exportation de profils vers des outils externes).

Sortie :
- `--format pretty|terse|json|junit|tap|sarif` (par défaut `pretty`).
  `json` est au format NDJSON (un événement par test plus un résumé). `junit`, `tap`
  et `sarif` suppriment le préambule et émettent un unique document analysable
  pour l’ingestion CI.

### `verum bench` {#verum-bench}

Découvre les fonctions `@bench` et mesure le temps par fonction à l’aide d’un
échantillonnage guidé par un budget temps (convention Criterion).

Filtrage :
- `--filter <STR>`.

Niveau :
- `--interp` / `--aot` / `--tier interpret|aot` — AOT par défaut.
  L’interpréteur s’exécute en processus (aucun `fn main()` requis) ; AOT synthétise
  un binaire pilote par fonction `@bench`.

Échantillonnage :
- `--warm-up-time <SECS>` (par défaut `3.0`).
- `--measurement-time <SECS>` (par défaut `5.0`).
- `--min-samples <N>` (par défaut `10`).
- `--max-samples <N>` (par défaut `100`).
- `--sample-size <N>` — nombre fixe d’itérations (remplace le budget temps).

Sortie :
- `--format table|json|csv|markdown` (par défaut `table`).
  Statistiques rapportées : médiane, moyenne, écart-type, MAD, IC bootstrap à 95 %,
  nombre de valeurs aberrantes selon Tukey 1,5×IQR.

Références (baselines) :
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — compare l’exécution courante à la référence enregistrée.
- `--noise-threshold <PCT>` (par défaut `2.0`) — pourcentage en dessous duquel
  une régression est classée comme bruit.

### `verum fmt` {#verum-fmt}

Options :
- `--check` — échoue si non formaté (mode CI).
- `--stdin` — lit la source depuis l’entrée standard et écrit la sortie formatée sur stdout.
- `--stdin-filename <PATH>` — nom de fichier utilisé pour les diagnostics lors de la lecture depuis `--stdin`.
- `--threads <N>` — nombre de threads de travail pour le formatage multi-fichiers.
- `--on-parse-error <MODE>` — comportement lorsqu’un fichier échoue à l’analyse syntaxique (`fallback`, `skip` ou `error` ; par défaut `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

La suite d’analyse statique de Verum. Configurable via le bloc `[lint]`
dans `verum.toml` ; voir **[Référence → Configuration du linter](/fr/docs/reference/lint-configuration)**
pour le schéma complet (sévérité par règle, profils, surcharges par fichier,
couches d’architecture, conventions de nommage, ainsi que les blocs de politiques propres
à Verum pour le raffinement / les capacités / les contextes / les niveaux CBGR / la vérification).

Options (étendant les options existantes `--fix` / `--deny-warnings`) :

- `--fix` — applique les corrections automatiques lorsqu’elles sont disponibles.
- `--deny-warnings` — chaque avertissement devient une erreur (porte CI).
- `--profile <NAME>` — applique `[lint.profiles.<NAME>]`. Également sélectionnable
  via la variable d’environnement `VERUM_LINT_PROFILE`.
- `--explain <RULE>` — affiche la documentation de la règle, des exemples de
  violations et la correction recommandée.
- `--open` — ouvre la page de documentation en ligne de la règle dans le
  navigateur du système (requiert `--explain <RULE>`).
- `--inspect` — inspecte les sources enregistrées de l’espace de travail et émet
  un rapport JSON lié à la révision avec les modifications révisées
  (mutuellement exclusif avec les options de lint standard).
- `--list-rules` — chaque règle connue + sa catégorie et sa sévérité
  par défaut.
- `--validate-config` — exécute uniquement le validateur du chargeur de configuration ;
  quitte avec 0 / non-zéro. À utiliser dans les hooks pre-commit.
- `--since <GIT_REF>` — analyse uniquement les fichiers modifiés depuis la référence
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — signale à ce niveau ou supérieur
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (par défaut) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — ré-analyse lors des modifications de fichiers. L’analyse initiale s’exécute, puis
  le surveillant regroupe les événements du système de fichiers (300 ms) et relance le
  pipeline. Les lignes de bannière (`Watching for changes`, `change detected`)
  sont envoyées sur stderr.
- `--watch-clear` — comme `--watch`, mais efface l’écran avant
  chaque ré-exécution (ANSI `2J` + retour curseur en haut).
- `--threads <N>` — nombre de workers rayon pour la phase par fichier.
  `0` = séquentiel (aide au débogage). Par défaut égal au nombre de CPU logiques.
- `--no-cache` — contourne le cache de condensats par fichier pour cette exécution
  (également `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — vide `target/lint-cache/` et quitte. Idempotent.
- `--baseline <FILE>` — lit un ensemble de suppressions pré-enregistré ; les problèmes
  actifs qui correspondent à une entrée sont passés sous silence (avec une ligne de décompte).
- `--write-baseline` — prend un instantané de l’ensemble de problèmes de l’exécution courante vers
  `.verum/lint-baseline.json` (ou le chemin passé via `--baseline`)
  et quitte avec 0 quel que soit le nombre de problèmes.
- `--no-baseline` — désactive la lecture de la référence même lorsqu’un
  fichier au chemin par défaut existe.
- `--max-warnings <N>` — fait échouer l’exécution si le nombre d’avertissements dépasse `N`
  (remplace `--deny-warnings` lorsque les deux sont définis ; `N=0` est
  identique à `--deny-warnings`).
- `--new-only-since <GIT_REF>` — comme `--since`, mais filtre en plus
  les problèmes qui étaient déjà présents à `<GIT_REF>` —
  ne fait remonter que les problèmes introduits par la branche courante
  (mutuellement exclusif avec `--since`).
- `--list-groups` — liste chaque groupe de lint (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) et les règles que chacun contient.

Les surcharges de sévérité par règle pour `verum lint` se configurent dans
`[lint.severity]` dans `verum.toml` ou avec les attributs en source
`@allow` / `@warn` / `@deny` ; les options `-D` / `-W` / `-A` / `-F` s’appliquent
aux lints du compilateur lors de `verum build` plutôt qu’à `verum lint`.

#### Ordre de sortie avec `--format json` {#output-ordering-with-format-json}

Lorsque `--format json` est actif ET qu’aucune des options `--baseline` /
`--write-baseline` / `--fix` n’est définie, `verum lint` s’exécute en
**mode streaming** : les diagnostics de chaque fichier sont envoyés sur stdout dès
que la phase par fichier de ce fichier se termine. L’ordre est
non déterministe (achèvement des threads workers). L’identité stable au schéma
est `(rule, file, line, column)` ; les consommateurs qui ont besoin d’une liste
triée effectuent un tri a posteriori sur ces clés. Les autres formats (pretty /
human / sarif / tap / gha) et les chemins baseline / fix mettent en tampon
vers un bloc unique dans l’ordre trié existant.

### `verum doc` {#verum-doc}

Lancez la commande à la racine du projet. Le générateur lit la présentation du module dans `//!` et les descriptions dans `///` ou `@doc` des fichiers `src/**/*.vr`. Il ignore les fichiers `.md` autonomes.

- `--format <html|markdown|md|json>` — L’index de l’API publique et les pages des modules sont écrits dans `target/doc`. L’index est `index.html` par défaut, `index.md` pour les deux variantes Markdown ou `index.json` pour JSON.
- `--document-private-items` — Inclut les déclarations privées et écrit le résultat séparément dans `target/doc-private`. Publiez uniquement le répertoire de l’API publique.
- `--open` — Ouvre l’index après une génération réussie.
- `--no-deps` — Limite l’export au projet courant, ce qui est déjà le comportement par défaut.

Les problèmes de documentation donnent lieu à des diagnostics. En cas d’erreur de syntaxe du fichier source, les pages partielles sont conservées (`"partial": true` en JSON) et le code de sortie est non nul. Le générateur ne vérifie pas les types des exemples et ne les exécute pas. Les annotations indiquent les vérifications demandées. Le résultat de la preuve s’obtient séparément.

### `verum doc-render` {#verum-doc-render}

Le générateur automatique de documentation scientifique — restitue un corpus de
documents `.vr` à références croisées (théorèmes, citations) en un unique
artefact publiable. Sous-commandes :

- `render` — restitue le corpus sous forme d’un document unique.
- `graph` — exporte le graphe de citations (citant → cité).
- `check-refs` — audite les références croisées cassées et **quitte avec un code non-zéro** sur
  toute citation orpheline (adapté à la CI).

Options communes : `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Options :
- `--all` — vide également les caches, pas seulement `target/`.

### `verum watch [COMMAND]` {#verum-watch-command}

Surveille les modifications des sources et recompile un projet (`build`,
`test`, `run`) ou réexécute un script `.vr` autonome. `COMMAND` vaut `build`
par défaut. Les arguments après `--` sont transmis au script surveillé.

Options :
- `--clear` — efface le terminal avant chaque exécution.
- `--aot` — compile et exécute le script surveillé en Tier 1 AOT au lieu de l’interpréteur.

## Vérification {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Exécute le pipeline de vérification formelle sur le fichier donné (ou sur l’ensemble
du projet, lorsque `FILE` est omis). Voir aussi
**[Vérification → Flux de travail CLI](/fr/docs/verification/cli-workflow)**.

**Stratégie** :
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Par défaut `proof`**.
  (`runtime` n’exécute que les vérifications à l’exécution ; `thorough` applique
  les invariants de boucle et les mesures de terminaison ; `certified`
  revérifie la formation du noyau de preuve avant le solveur SMT ; `compare`
  met en contraste le coût entre exécution et preuve ; `cubical` et
  `dependent` activent des pipelines de tactiques dédiés.)
- `--solver <auto|portfolio|capability>` — par défaut `auto`.
  Sélectionne le mode de répartition de la vérification (`auto`, `portfolio` parallèle
  ou routage `capability`). Les valeurs inconnues échouent en affichant la liste des
  valeurs acceptées.
- `--timeout <SECONDS>` — délai d’expiration de base du solveur (par défaut `120`).
  Des multiplicateurs propres à chaque stratégie s’appliquent : `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — format de certificat de preuve privilégié lorsque
  la stratégie `Certified` exporte des traces de preuves (`verum-native | canonical |
  alethe`). Par défaut `verum-native`. N’affecte que l’exportation de certificats ; ne
  change pas quel moteur interne décharge une obligation.

**Portée** :
- `--function <NAME>` — vérifie une seule fonction.
- `--diff <GIT_REF>` — vérifie uniquement les fonctions dont la source a changé
  depuis la référence donnée (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Idéal pour la CI : `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — applique un profil nommé `[verify.profiles.<NAME>]`
  issu de `verum.toml`. Les options CLI l’emportent toujours sur le profil ; le
  profil l’emporte sur le bloc `[verify]` de premier niveau.

**Budget et cache** :
- `--budget <DURATION>` — fixe le budget du projet (`120s`, `2m`, `1h` ou un nombre de secondes). Avec `FILE`, la commande signale que ce budget sera ignoré.
- `--cache` — alimente et lit le cache de preuves sur disque (par défaut dans
  `.verum/verify-cache`).
- `--closure-cache` — active le cache de vérification incrémental par hachage
  de fermeture par théorème (racine par défaut
  `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — remplace le répertoire racine du cache par
  hachage de fermeture (implique `--closure-cache`).
- `--distributed-cache <URL>` — annonce un cache partagé, par ex.
  `s3://bucket/path` ou `redis://host/`. Câblé pour la réutilisation de preuves en CI
  entre exécutions.
- `--ladder` — achemine les obligations `@verify(strategy)` via le répartiteur
  typé d’échelle de vérification et émet des verdicts par théorème (`Closed`,
  `Open`, `DispatchPending`, `Timeout`).
  Un théorème en attente compte une fois dans `pending_strict` si au moins une stratégie déclarée est `thorough` ou `certified`. Dans `totals`, `dispatch_pending` inclut `pending_strict`. Une valeur positive de `hard_failures` donne le code de sortie `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — format de sortie pour `--ladder` (par défaut `plain`).

**Profilage** :
- `--profile` — affiche la durée de l’analyse, de la préparation des preuves et de la vérification.
- `--profile-obligation` — active `--profile` et affiche jusqu’à dix des vérifications les plus lentes, y compris celles qui ont échoué.
- `--export <PATH>` — active `--profile` et enregistre un rapport JSON. Pour un seul fichier, utilisez `verum verify src/main.vr --export report.json`.
  Le rapport du projet indique le résultat de chaque fichier dans `files[].status`. La stratégie de preuve figure dans `mode`, sauf si `mode` vaut `compare`. Elle figure alors dans `comparison_strategy`. Pour un projet, `--mode runtime` sans comparaison produit du texte brut et ignore `--budget` et `--export`.
  Pour un théorème, consultez d’abord `status`. La valeur `timeout` indique que le délai a expiré, `interrupted` que le solveur a été interrompu et `inconclusive` que la vérification n’a pas permis de conclure. Si `status` vaut `failed` et que `counterexample` est vide, consultez `diagnostic` pour comprendre pourquoi la preuve reste inachevée. Pour reproduire l’échec, utilisez les valeurs du modèle.

**Débogage** :
- `--dump-smt <DIR>` — extrait chaque requête SMT-LIB générée, un fichier par
  obligation (`<function>-<idx>.smt2`). Le vérificateur s’exécute tout de même ; l’extraction est un
  effet de bord. Rejouez une requête extraite avec `--check-smt-formula`.
- `--check-smt-formula <SMT_FILE>` — contourne le vérificateur, envoie un fichier
  SMT-LIB 2 brut au solveur configuré et affiche
  `sat | unsat | unknown`. Incompatible avec l’argument positionnel `FILE`.
- `--solver-protocol` — journalise chaque envoi/réception du solveur sur stderr (préfixé
  `[→]` / `[←]`). Utile pour diagnostiquer les particularités entre solveurs.
- `--show-cost` — affiche le modèle de coût des obligations SMT.
- Pour un projet, `--compare-modes` compare la vérification des preuves au contrôle simple.

**Interactif / intégration** :
- `--interactive` — parcourt les obligations une par une.
- `--interactive-tactic` — REPL de tactiques de style Ltac2, affiche le but +
  accepte les tactiques une ligne à la fois.
- `--lsp-mode` — émet les diagnostics sous forme de `Diagnostic` LSP JSON délimités par des retours à la ligne
  sur stdout (supprime le rapport humain). Pour les intégrations IDE
  redirigeant `verum verify` via JSON-RPC.

### `verum analyze` {#verum-analyze}

Exécute une suite d’analyse statique.

Options :
- `--escape` — analyse d’échappement CBGR.
- `--context` — analyse de contexte de capacités.
- `--refinement` — analyse de types de raffinement.
- `--all` — les exécute toutes.

### `verum audit` {#verum-audit}

Auditeur multimodal des frontières de confiance — une seule commande, de nombreux audits
orthogonaux déclenchés par des options explicites. Le mode par défaut (sans option) exécute
les **avis de dépendances** + l’**audit coord par théorème**.

Options (modes d’audit spécifiques ; en choisir un) :
- `--framework-axioms` — énumère chaque marqueur `@framework(name, "citation")`
  regroupé par cadre (framework). Code de sortie non-zéro en cas de marqueurs mal formés.
- `--kernel-rules` — affiche les 38 règles d’inférence du noyau implémentées
  par `verum_kernel` (énumération TCB destinée à l’auditeur : 9 Structurelles,
  6 Cubiques, 4 Raffinement, 3 Quotient, 3 Inductives, 2 SMT/Axiome,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  re-vérifie les artefacts de preuve, inspecte la couverture de correction
  logique du noyau et signale les extensions de confiance enregistrées.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — rejoue les
  artefacts exportés sur les prouveurs externes configurés.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  compare les verdicts de certificats entre des implémentations indépendantes
  de vérificateurs.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  inspecte l’attestation des passes de génération de code, les niveaux de la
  tour de réflexion, les acquittements architecturaux ATS-V, les acquittements
  de ponts inter-cadres, ou émet le paquet d’audit combiné.
- `--dependent-theorems <AXIOM>` — liste chaque théorème dont la preuve
  transitive dépend de `<AXIOM>`.
- `--epsilon` — chaque marqueur `@enact(epsilon = …)` regroupé par
  primitive ε (dual de `--framework-axioms`).
- `--coord` — coordonnée MSFS `(Framework, ν, τ)` par théorème
  (activé par défaut ; `--no-coord` désactive la passe coord par défaut d’un `audit` nu).
- `--accessibility` — marqueurs `@enact` / `EpsilonOf` sans
  annotation `@accessibility(λ)` (vérification de fermeture Diakrisis Axi-4).
- `--hygiene` — contrôle consultatif faisant remonter chaque forme de surface
  auto-référentielle reconnue.
- `--hygiene-strict` — application stricte parcourant chaque corps de fonction
  libre de premier niveau à la recherche de `self` brut ; les fonctions non-méthodes ne peuvent pas
  légalement lier `self`. Sortie non-zéro sur les violations `E_HYGIENE_UNFACTORED_SELF`.
- `--owl2-classify` — audit de classification OWL 2 (fermeture des sous-classes +
  violations de cycles / disjonction).
- `--framework-conflicts` — paires de cadres connues comme incompatibles
  (uip ⊥ univalence, etc.) — sortie non-zéro sur tout conflit.
- `--round-trip` — statut aller-retour 108.T par théorème
  (Decidable / SemiDecidable / Undecidable).
- `--coherent` — statut de correspondance α-cert ⟺ ε-cert `@verify(coherent*)`
  par théorème.
- `--proof-honesty` — [inventaire des corps de preuve](../verification/proof-honesty.md).
  Rapporte les formes de déclaration, les cibles à application unique et les diagnostics de fichiers.
  Utilisez `--format json` pour le rapport lisible par machine. La commande quitte
  avec une erreur si l’analyse syntaxique ou les vérifications des sources rejettent un fichier.
- `--framework-soundness` — classification K-FwAx par axiome
  (`sound` / `trivial-placeholder`). Reflète au moment de l’audit la porte
  `SubsingletonRegime.ClosedPropositionOnly` côté noyau.
- `--coord-consistency` — invariant de supremum (Fw, ν, τ) par théorème
  (`consistent` / `verify-lift` / `missing-framework`).
  Reflète au moment de l’audit le contrôle `check_coord_cite` côté noyau et quitte
  avec un code non-zéro sur toute violation `missing-framework`.

Options communes :
- `--details` — détails complets par avis.
- `--direct-only` — ignore les dépendances transitives.
- `--no-coord` — désactive l’audit coord par théorème activé par défaut.
- `--format <plain|json>` — par défaut `plain`. `json` est une sortie à schéma stable
  pour l’application en CI (par ex. faire échouer la compilation si une PR ajoute une nouvelle
  dépendance à un axiome de cadre).

Chaque mode d’audit émet l’un des fichiers suivants :
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`
lorsqu’il est invoqué avec `--format json`.

Pour plus de détails sur les audits individuels :
- [Audit d’honnêteté des preuves](/fr/docs/verification/proof-honesty)
- [Cohérence des coordonnées + solidité des cadres](/fr/docs/verification/coord-consistency-audit)
- [Coordonnée MSFS](/fr/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Diagnostique la chaîne d’outils de vérification — backends liés, matrice des
capacités avancées (interpolation, synthèse, abduction) et activations de fonctionnalités
suggérées. Ne touche pas au code utilisateur.

Options : `--json`.

### `verum smt-stats` {#verum-smt-stats}

Lit les statistiques de routage de la session de vérification la plus récente.

Options :
- `--json`.
- `--reset` — efface les statistiques après affichage.

## Outillage de preuve {#proof-tooling}

Les commandes de la voie des preuves opèrent sur des certificats vérifiables par le noyau
(`.vproof`), des scripts de tactiques et le cache de vérification. Toutes acceptent
les options globales `--verbose` / `--quiet` / `--color <auto|always|never>`,
omises dans les listes par commande ci-dessous.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Élabore les théorèmes d’un fichier source `.vr` en certificats `.vproof`
vérifiables par le noyau.

Options :
- `--output-dir <DIR>` — répertoire de sortie pour les fichiers `.vproof` émis
  (par défaut : `<source-dir>/elaborated/`).
- `--allow-empty` — quitte avec 0 même lorsque zéro certificat n’a été produit
  (tous les théorèmes ignorés). Sans cette option, une exécution où tout est ignoré est une
  erreur : un succès vide est indiscernable d’une porte non câblée,
  et passe pour un succès en CI.

### `verum check-proof <FILE>` {#verum-check-proof}

Re-vérifie un certificat de preuve `.vproof` via le noyau.

Options :
- `--meta-mode` — re-vérification par relèvement d’univers : relance le noyau avec chaque
  `Universe(n)` interprété comme `Universe(n + 1)`, c’est-à-dire que la preuve est
  rejouée dans un univers strictement plus fort. Un certificat clos doit être
  accepté au niveau de relèvement 0 si et seulement s’il est accepté à tout niveau supérieur
  (cumulativité des univers) ; un désaccord indique soit un bogue
  d’implémentation du décalage, soit une dépendance invalide à l’identité d’univers
  dans la structure de preuve. Utile comme contrôle de cohérence avant publication.
- `--meta-lift <LIFT>` — niveau de relèvement explicite (`--meta-mode` équivaut à
  `--meta-lift 1` ; `--meta-lift 0` est identique à l’exécution par défaut).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Rédige des suggestions d’obligations de preuve pour un but focalisé.

Options :
- `--theorem <THEOREM>` — nom du théorème (utilisé pour l’étiquetage des diagnostics
  et l’attribution d’historique).
- `--goal <GOAL>` — représentation de la proposition du but focalisé ; passez via
  stdin avec `--goal -` pour les buts multi-lignes.
- `--lemma <NAME:::SIGNATURE>` — un lemme dans la portée (répétable).
- `--max <MAX>` — nombre maximal de suggestions (par défaut 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Suggère des réparations pour une preuve en échec, indexées par type d’échec.

Options :
- `--kind <KIND>` — étiquette du type d’échec.
- `--field <KEY=VALUE>` — champs structurés propres au type (répétable) ;
  les clés requises diffèrent selon le type, et une clé requise manquante produit
  une erreur `InvalidArgument` nommant la clé.
- `--max <MAX>` (par défaut 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

REPL de preuve en direct avec retour de tactiques pas à pas. Sous-commandes :

- `batch` — exécute les commandes REPL de manière non interactive, depuis un fichier
  (`--commands`) et/ou des options `--cmd` répétées, concaténées dans l’ordre de la
  ligne de commande.
- `tree` — applique une suite de tactiques et émet l’arbre de preuve résultant
  au format Graphviz DOT (adapté à `dot -Tsvg`) ; sortie non-zéro en cas
  de rejet par le noyau.

### `verum tactic <COMMAND>` {#verum-tactic}

Interface du catalogue de combinateurs de tactiques. Sous-commandes :

- `list` — chaque combinateur du catalogue canonique avec un résumé de sémantique
  en une ligne.
- `explain` — la documentation structurée complète d’un combinateur unique.
- `laws` — l’inventaire canonique des lois algébriques.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

Proposeur de tactiques LLM de style LCF avec échec sûr (fail-closed) — les propositions ne sont
admises qu’à travers la vérification du noyau, jamais acceptées directement de confiance. Sous-commandes :
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

Inspection de certificats SMT et rapports d’adaptateurs. L’inspection structurelle n’est pas un
rejeu de preuve logique ; voir [comportement pris en charge](/fr/docs/tooling/cert-replay).
Sous-commandes : `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Cache de vérification incrémental par hachage de fermeture. Sous-commandes :

- `stat` — statistiques de synthèse : entrées, taille, taux de succès.
- `list` — chaque nom de théorème mis en cache.
- `get` — un enregistrement unique (empreinte + verdict).
- `clear` — supprime chaque entrée du cache (idempotent).
- `decide` — sonde le cache : indique Skip / Recheck pour l’empreinte
  donnée.

### `verum cubical <COMMAND>` {#verum-cubical}

Catalogue des primitives cubiques / HoTT. Sous-commandes :

- `primitives` — chaque primitive avec un résumé de sémantique en une ligne ;
  `--category` filtre selon `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — documentation structurée complète d’une primitive unique.
- `rules` — chaque règle de calcul / réduction.
- `face` — analyse + valide une formule de face (par ex. `i = 0 ∧ j = 1`).

## Profilage {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Vérifie un fichier source ou le cog courant et rend compte du travail effectué par le compilateur.
Sans option de section, la commande inclut toutes les sections disponibles.

| Option | Éléments consignés dans le rapport |
| --- | --- |
| `--cpu`, `--compilation` | Temps réel écoulé pour la vérification et pour les phases individuelles du compilateur ayant enregistré des mesures temporelles. |
| `--memory` | Niveaux de référence enregistrés par le compilateur et estimations du coût CBGR par fonction à partir des sources. Le rapport JSON inclut les hypothèses du modèle. |
| `--cache` | Nombre d’entrées conservées dans le cache d’analyse CBGR du compilateur. |
| `--all` | Les trois sections issues d’une seule vérification. |
| `--functions a,b` | Filtre les estimations de fonctions par nom exact nu ou qualifié. Les temps du compilateur et les décomptes de niveaux couvrent la vérification complète. |
| `--hot-threshold PCT`, `--suggest` | Signale les fonctions dont le surcoût CBGR modélisé atteint le seuil. La valeur par défaut est de cinq pour cent. |
| `--precision us`, `--precision ns` | Affiche le temps écoulé en microsecondes ou en nanosecondes. |
| `--json`, `-o PATH` | Émet un document JSON unique sur stdout ou écrit le rapport dans le fichier spécifié. Les options peuvent être combinées. |

Le mode projet vérifie les imports et les dépendances installées dans le cadre de la vérification ordinaire du projet. Une erreur de vérification se termine par un échec. Utilisez un benchmark pour mesurer l’exécution du programme.

## Documentation et diagnostics {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

Affiche l’explication détaillée d’un code d’erreur (par ex. `E0312`, ou
`0312` sans le préfixe).

Options : `--no-color`.

### `verum info` {#verum-info}

Informations sur le compilateur.

Options :
- `--features` — fonctionnalités de compilation activées.
- `--llvm` — version / fonctionnalités de LLVM.
- `--all`.

### `verum diagnose` {#verum-diagnose}

Inspecte et exporte les rapports de plantage capturés par le rapporteur de plantages
`verum` (paniques + signaux fatals, conservés sous
`~/.verum/crashes/`). Voir
**[Outillage → Diagnostics de plantage](/fr/docs/tooling/diagnostics)** pour le
format complet, la politique d’expurgation et les règles de rétention.

Toutes les sous-commandes lisent depuis `~/.verum/crashes/` à moins que
`VERUM_HOME` ne le remplace.

#### `verum diagnose list` {#verum-diagnose-list}

Liste les rapports récents, du plus récent au plus ancien.

Options :
- `--limit <N>` (par défaut 20) — limite le nombre d’entrées affichées.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

Affiche un rapport unique sur stdout. Par défaut, le plus récent.

Options :
- `REPORT` — chemin vers un fichier `.log` ou `.json`.
- `--json` — affiche la forme structurée au lieu du journal lisible par l’humain.
- `--scrub-paths` — remplace `$HOME` par `~` et le nom d’utilisateur courant
  par `<user>` dans la sortie affichée. Le rapport sur disque
  n’est pas modifié.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Empaquette les rapports récents (paires `.log` + `.json`) dans une archive
`.tar.gz` unique adaptée à être jointe à un ticket.

Options :
- `-o, --output <path>` (par défaut `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (par défaut 5).
- `--scrub-paths` — assainit chaque fichier placé dans l’archive.
  Les originaux dans `~/.verum/crashes/` restent intacts.

#### `verum diagnose submit` {#verum-diagnose-submit}

Ouvre un nouveau ticket GitHub avec les rapports les plus récents via la CLI
`gh`. Les chemins sont toujours assainis avant l’envoi ; le chemin de l’archive est
affiché afin que l’utilisateur puisse la joindre manuellement (la CLI `gh` n’accepte pas
les pièces jointes lors de la création du ticket).

Options :
- `--repo <owner/name>` (par défaut `verum-lang/verum`).
- `--recent <N>` (par défaut 3).
- `--dry-run` — affiche la commande `gh` sans l’exécuter.

Requiert `gh auth login`. Quitte avec une erreur explicite si `gh` n’est pas
installé.

#### `verum diagnose env` {#verum-diagnose-env}

Affiche l’instantané d’environnement de compilation/hôte capturé par le rapporteur à
l’installation — version de `verum`, SHA git, profil de compilation, triplet
cible, `rustc --version`, OS, architecture, nombre de cœurs CPU.

Options : `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Supprime chaque rapport dans le répertoire des plantages.

Options :
- `--yes` — ignore la confirmation.

## Services {#services}

### `verum lsp` {#verum-lsp}

Serveur de langage.

Options :
- `--transport <stdio|socket>` (par défaut `stdio`).
- `--port <N>` (requis pour `socket`).
- Surcharges de fonctionnalités du langage.

Le client peut attribuer la valeur `true` à `initializationOptions.verumStdlibSource`. Si le SDK contient les sources correspondantes et que le serveur annonce `capabilities.experimental.verumStdlibSource`, la navigation vers une définition et l’aperçu Peek peuvent ouvrir un document `verum-stdlib://<id>/core/…` en lecture seule. Demandez son texte via `verum/stdlibSource` avec l’URI exact renvoyé par le serveur.

### `verum dap` {#verum-dap}

Adaptateur de débogage.

Options : même forme que `lsp`.

## Interactif {#interactive}

### `verum repl` {#verum-repl}

Options :
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (alias `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Ouvre l’espace de travail graphique en local ou sur un nœud distant de développement,
de compilation ou GPU. `WORKSPACE` vaut le répertoire courant (`.`) par défaut.

Options :
- `--host <IP_OR_HOST>` — adresse IP d’interface ou nom d’hôte à lier (par défaut `127.0.0.1` ;
  également `VERUM_STUDIO_HOST`). Utilisez `0.0.0.0`, `::`, ou une adresse IP LAN / WireGuard
  / Tailscale précise pour l’hébergement sur nœud distant.
- `--port <PORT>` — port TCP d’écoute (`0` sélectionne un port éphémère disponible).
- `--public-origin <ORIGIN>` (répétable) — origine(s) publique(s) explicite(s) pour
  l’hébergement derrière un proxy inverse (par ex. `https://studio.node1.example.com` ;
  également `VERUM_STUDIO_PUBLIC_ORIGIN` séparé par des virgules). Épingle les en-têtes
  `Host` et `Origin` autorisés.
- `--token <TOKEN>` — jeton de session Bearer prépartagé facultatif (`>= 24`
  caractères imprimables sans espaces ; également `VERUM_STUDIO_TOKEN`). Lorsqu’il est omis, Studio génère un jeton CSPRNG
  frais de 256 bits au démarrage.
- `--codex <PATH>` / `--agy <PATH>` — sélectionne les exécutables CLI locaux Codex ou Antigravity.
- `--proof <PATH>` — sélectionne le worker de preuve source `verum-source-replay`.

Lors d’une liaison sur une adresse générique (`0.0.0.0` ou `::`) sans
`--public-origin`, Studio exige que l’hôte et le port de `Origin` correspondent
à `Host`. Studio sert du HTTP en clair sur son socket d’écoute ; terminez TLS
via un proxy inverse HTTPS, WireGuard/Tailscale ou une redirection de ports SSH
lors d’une exposition au-delà du loopback.

Voir **[Verum Studio](/fr/studio)** et **[Manuel de référence de Studio](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Consulte et gère le cache persistant de VBC. Les scripts et les projets locaux utilisent des
entrées distinctes dans un même répertoire, par défaut `$HOME/.verum/script-cache`. Chaque
sous-commande accepte `--root <DIR>` pour choisir un autre répertoire.

Pour un projet local sans dépendances externes ni paramètres redéfinis par des variables
d’environnement, l’interpréteur peut réutiliser le bytecode si la vérification précédente n’a
produit ni erreur ni avertissement. Verum vérifie au préalable que le manifeste, la liste des
fichiers sources et leur contenu sont inchangés.

Sous-commandes :
- `path` — affiche le répertoire racine de cache résolu.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — affiche les entrées en cache (`--limit 0` sans limite ; `--json` émet du NDJSON).
- `clear [-y|--yes]` — supprime toutes les entrées du cache (`--yes` ignore la confirmation).
- `gc [--max-size BYTES] [--dry-run]` — évince les entrées les moins récemment accédées jusqu’à ce que la taille totale soit au plus `--max-size` (accepte les suffixes binaires `K`/`M`/`G` ; par défaut `256M`).
- `show <KEY>` — affiche les métadonnées d’une entrée à partir de sa clé hexadécimale BLAKE3 de 64 caractères ou d’un préfixe unique (au moins 4 caractères hexadécimaux).

### `verum serve --agent` {#verum-serve-agent}

Sert le protocole Agent orienté machine sur stdio en utilisant JSON-RPC avec
cadrage `Content-Length` (`stdout` n’émet que des trames du protocole).

### `verum hooks <COMMAND>` {#verum-hooks}

Gère les hooks git appartenant à Verum pour le dépôt courant.

Sous-commandes :
- `install` — installe `.git/hooks/pre-commit` exécutant `verum lint --since HEAD --severity error` et `verum fmt --check`.
- `uninstall` — supprime le hook pre-commit géré par Verum (refuse de supprimer les hooks non gérés).
- `status` — indique si un hook est installé et géré par Verum.

## Diagnostics, parité et architecture {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Exécute une vérification de santé de l’installation de la chaîne d’outils.

Options :
- `--json` — émet un objet NDJSON par vérification au lieu d’une sortie humaine.
- `--strict` — quitte avec un code non-zéro sur les avertissements aussi bien que sur les échecs.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

Exécute le fichier `.vr` avec l’interpréteur VBC puis avec LLVM AOT. Le code `3` signale un échec, un mode d’exécution non confirmé ou une différence entre les octets de `stdout`.

Options :
- `--json` — émet un rapport de parité lisible par machine.

### `verum inspect <BINARY>` {#verum-inspect}

Lit le manifeste `Shape` ATS-V embarqué dans un binaire Verum AOT compilé sans
nécessiter de fichiers source.

Options :
- `--json` — affiche le manifeste JSON brut.

### `verum arch <COMMAND>` {#verum-arch}

Opérations du système de types architectural ATS-V.

Sous-commandes :
- `query` — inspecte la surface de capacités transitive inférée, l’épinglage `@arch_module` et le jugement bidirectionnel (`--json` émet le contrat machine).
- `explain` — produit les données structurées `Shape`, les résultats d’anti-motifs et des suggestions pour un cog.
- `catalog` — liste les codes canoniques d’anti-motifs (`ATS-V-AP-NNN`).
- `check` — analyse un fichier `.vr`, extrait les attributs `@arch_module(...)`, exécute le catalogue d’anti-motifs et signale les violations.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Exécute et compare des suites de benchmarks de vérification formelle entre systèmes de preuve.

Sous-commandes :
- `run` — exécute la suite contre un système unique et émet les résultats bruts.
- `compare` — exécute sur plusieurs systèmes (`--system` filtre les cibles) et émet une matrice de comparaison.
- `metrics` — liste les métriques prises en charge et leurs sens `higher_is_better`.

## Empaquetage {#packaging}

### `verum package publish` {#verum-package-publish}

Publie sur le registre.

Options :
- `--dry-run`.
- `--allow-dirty` — publie avec des modifications non validées.

### `verum package search <query>` {#verum-package-search}

Options : `--limit <N>` (par défaut 10).

### `verum package install <name>` {#verum-package-install}

Options : `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Précompile un cog local vers une archive `.vbca` — le même
pipeline d’enregistrement global avec lequel la bibliothèque standard est elle-même cuite, appliqué
à votre cog. Lit `Verum.toml` pour obtenir le nom et la version du cog, parcourt l’arborescence
source et écrit l’archive au chemin canonique du registre
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Distribuer un
cog précompilé permet aux consommateurs d’éviter de recompiler sa source lorsque son format
et ses métadonnées de déclaration sont compatibles avec la chaîne d’outils consommatrice.

Si le compilateur signale une visibilité de champ archivé inconnue, une identité de chaîne
ambiguë ou une autorité de déclaration appelable manquante, recompilez le cog déclarant
avec `verum cog precompile --cog-dir <DIR>` à l’aide de la chaîne d’outils courante. Le
répertoire source doit contenir `Verum.toml`. La recompilation régénère également les
caches de métadonnées du compilateur pour le schéma courant. L’édition des en-têtes de version
ne peut pas restaurer les politiques de champs manquantes, les équations de types source ni la possession
des captures. Voir [compatibilité des archives](/fr/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Options :
- `--cog-dir <DIR>` — répertoire du cog contenant `Verum.toml` (par défaut :
  répertoire courant).
- `--out <FILE>` — remplace le chemin `.vbca` de sortie.
- `--target <TRIPLE>` — triplet cible pour lequel compiler (par défaut : hôte).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Vérifie qu’un `.vbca` distribué par le registre est **identique octet pour octet** à une nouvelle
précompilation locale de sa source — un contrôle de reproductibilité et d’intégrité. Trois
modes :

- **Local :** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Archive tar :** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Distant :** `<name>@<version> [--registry <URL>]` — récupère à la fois l’archive tar
  source et l’archive de référence depuis le registre, précompile
  localement et compare octet par octet.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Opérations du registre de distribution des cogs.

Sous-commandes : `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Gestion de l’archive `.vbca` de la bibliothèque standard et des sources SDK locales.
Les commandes ordinaires `verum build`, `verum run` et `verum test` utilisent
directement l’archive précompilée embarquée du binaire sans nécessiter
d’arborescence source `core/` adjacente ; l’arborescence source SDK locale n’est
requise que par les outils d’analyse de sources (`verum audit`, accès à la
définition LSP, exécution pas à pas dans le débogueur).

Sous-commandes :
- `check` — vérifie les types des modules nommés de la bibliothèque standard par rapport aux déclarations de la cible sélectionnée.
- `precompile` — précompile `core/` en une archive `.vbca` (par défaut `target/precompiled-stdlib/runtime.vbca` ; remplacez la source avec `--stdlib-path`).
- `install` — installe l’arborescence source SDK correspondante dans `~/.verum/sdk-<blake3-prefix>/core/` pour les outils d’analyse de sources (`verum audit`, LSP, débogueur).
- `verify` — recalcule le condensat blake3 du SDK sur disque par rapport au préfixe d’archive embarqué du compilateur actif et quitte avec un code non-zéro en cas de discordance.
- `list` — liste les arborescences SDK Verum installées sous `~/.verum/`, en marquant celle qui correspond au binaire actif.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Inspecte l’en-tête ou la charge utile bytecode d’une archive `.vbc` / `.vbca`.

Options :
- `--raw` — émet une sortie `key=value` sur une seule ligne pour les scripts.
- `--dump-fn <SUBSTRING>` — extrait le bytecode pour chaque fonction dont le nom contient `<SUBSTRING>`.
- `--string <ID>` — résout un identifiant de la table des chaînes (tel qu’un sélecteur de méthode `CallM`) vers son nom.

### `verum tree` {#verum-tree}

Arbre des dépendances.

Options :
- `--duplicates`.
- `--depth <N>`.

## Espace de travail {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Exécute une commande dans chaque membre de l’espace de travail.

## Configuration {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` valide `verum.toml` après application des options de la ligne de commande. La commande affiche la valeur explicite de `debug_info` en tenant compte de `-Z codegen.debug_info=<MODE>`. Si aucune valeur n’est précisée, elle utilise `[profile.dev].debug` et affiche `line` pour `true` et `none` pour `false`. Le champ JSON est `features.codegen.debug_info`.

Options :
- `--json` — sortie lisible par machine (schéma stable d’une version à l’autre).
- `-Z key=val` — remplace la valeur d’un paramètre pris en charge pour les fonctionnalités du langage.
- `--tier interpret|aot` — prévisualise l’effet d’une surcharge du niveau.
- Toutes les autres surcharges de fonctionnalités du langage (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …) sont honorées.

### `verum config validate` {#verum-config-validate}

Valide `verum.toml` sans compiler. Quitte avec 0 en cas de succès, non-zéro
avec des diagnostics sur les valeurs invalides (y compris des suggestions « vouliez-vous dire »
pour les fautes de frappe d’énumérations).

Options :
- `-Z key=val` et surcharges de fonctionnalités du langage — la validation s’exécute
  sur la configuration effective fusionnée, de sorte que les combinaisons non prises en charge
  issues des options CLI soient également détectées.

## Exportation de preuves {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Exporte une représentation intermédiaire typée et versionnée (`typed-ir`) pour
un fichier source unique ou une ontologie en syntaxe fonctionnelle OWL 2
(`owl2-fs`) pour un projet. Les cibles d’assistants de preuve externes
(`dedukti`, `coq`, `lean`, `agda`, `metamath`) sont reconnues et rejetées
avant la création ou le remplacement de fichiers de sortie, car aucune
traduction de preuve exacte préservant les énoncés n’est disponible.

`verum export-proofs` est un alias de `verum export` soumis aux mêmes
restrictions de format et au même refus des cibles de preuve — voir
[Exportation de preuves](../verification/proof-export.md) et
[Flux de travail CLI de vérification](../verification/cli-workflow.md).

Options :
- `--to <FORMAT>` — `typed-ir` (AST typé versionné) ou `owl2-fs` (ontologie).
- `[FILE]` — fichier source requis pour `typed-ir` ; inutilisé par `owl2-fs`.
- `-o <PATH>` / `--output <PATH>` — chemin du fichier de sortie (par défaut :
  `<source>.vtir` pour `typed-ir`, `certificates/owl2-fs/export.ofn` pour
  `owl2-fs`).
- `--with-provenance` — émet un fichier compagnon de provenance d’ontologie à
  `<output>.provenance.json` (consigne l’attribution source, pas un théorème
  vérifié ; inutilisé par `typed-ir`).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

La contrepartie entrante de `verum export` — importe des énoncés de théorèmes
*depuis* un autre système de preuve vers Verum. Analyse un fichier source provenant de
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle` ou
`hol`, et restitue les déclarations qu’il trouve.

Options :
- `--from <SYSTEM>` — le système source (voir la liste ci-dessus).
- `--out <PATH>` — écrit la sortie restituée dans un fichier au lieu de stdout.
- `--format <FORMAT>` — `skeleton` (par défaut — émet une source `.vr`),
  `json` (charge utile structurée pour l’outillage) ou `summary` (liste
  lisible par l’humain).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Importe un format de base de connaissances en types Verum. Le format source
pris en charge est la syntaxe fonctionnelle **OWL 2** (`--from owl2-fs`, également écrite
`ofn`) ; l’importateur émet un fichier `.vr` (par défaut `<input>.vr`, remplaçable
avec `-o/--output`) modélisant les classes et relations de l’ontologie sous forme de
déclarations Verum.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Parcourt les marqueurs `@extract` / `@extract_witness` / `@extract_contract`
à travers le projet et émet des fichiers de programme par cible (Verum, OCaml,
Lean ou Coq) à `<DIR>/<decl>.<ext>` (par défaut `extracted/`).

Il s’agit d’extraction de *programme* (le contenu computationnel de
Curry-Howard), distincte de `verum export` qui émet des *certificats de preuve*
pour des prouveurs externes.

Options :
- `[FILE]` — entrée `.vr` explicite facultative. Sans elle, tous les fichiers `.vr`
  sous le répertoire du manifeste sont analysés.
- `--output <DIR>` — répertoire de sortie (par défaut `extracted/`).

Comportement :
- Chaque marqueur émet un fichier par cible. Une déclaration portant
  plusieurs attributs `@extract(<target>)` produit un fichier par
  cible.
- Le mot-clé `realize="<fn_name>"` sur tout attribut `@extract*`
  court-circuite la synthèse du corps et émet une fine enveloppe qui
  délègue à la fonction native nommée — utile pour lier une
  interface vérifiée à une primitive d’exécution.

Voir **[Vérification → Extraction de programmes](/fr/docs/verification/program-extraction)**
pour le guide complet.

### `verum completions <SHELL>` {#verum-completions}

Génère des scripts de complétion pour le shell.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Shells : `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Version {#version}

### `verum version` {#verum-version}

Options : `--verbose`.

La sortie détaillée inclut la révision Git embarquée et l’état dirty, l’horodatage de compilation
en secondes Unix, la version réelle du compilateur Rust et le triplet cible.
Ce sont les mêmes valeurs appartenant à l’application qui sont utilisées dans les rapports de plantage. Les compilations
à partir de sources sans Git rapportent `unknown` pour la révision et l’état dirty.

## Surcharges de fonctionnalités du langage {#language-feature-overrides}

Toutes les commandes qui compilent ou vérifient du code (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`) acceptent le même ensemble de
surcharges de fonctionnalités du langage :

:::caution{title="verum verify n’en fait pas partie"}
`verum verify` n’accepte pas les options de surcharge de fonctionnalités de compilation —
`verum verify --tier interpret file.vr` quitte avec `error: unexpected
argument '--tier' found`. Elle porte plutôt son propre axe de vérification (`--mode`,
`--solver`, `--timeout`, `--budget`) ; voir
[Vérification → Flux de travail CLI](../verification/cli-workflow.md).
:::

**Options de haut niveau :**

| Option | Équivalent verum.toml |
| --- | --- |
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Trappe générique :**

```
-Z <section>.<field>=<value>
```

Tout chemin pointé dans le manifeste (par ex. `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Priorité** (croissante) : valeurs par défaut < `verum.toml` < options de haut
niveau < surcharges `-Z`.

Les clés `-Z` invalides produisent une erreur descriptive énumérant tous les préfixes
valides. Les fautes de frappe déclenchent des suggestions « vouliez-vous dire ».

## Variables d’environnement {#environment-variables}

```
VERUM_HOME                  # racine de la chaîne d'outils (par défaut ~/.verum)
VERUM_LOG                   # niveau de journalisation (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # jeton bearer pour package publish
VERUM_NO_CHECK_CACHE        # définir à 1 pour contourner le CheckCache persistant de verum check
VERUM_STUDIO_HOST           # valeur --host par défaut pour verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # liste --public-origin séparée par des virgules pour les proxys inverses Studio
VERUM_STUDIO_TOKEN          # jeton de session Studio prépartagé (>= 24 caractères)
```

La télémétrie de routage SMT se configure via `verum build --smt-stats` ou
`[verify].enable_telemetry` / `[verify].persist_stats` dans `verum.toml`
plutôt que par une variable d’environnement.

`verum package publish` lit `VERUM_REGISTRY_TOKEN` avant son fichier d’identifiants.
Voir [Paquets Cog](/fr/docs/tooling/cog-packages#publishing) pour l’authentification
et les exigences de publication.

## Voir aussi {#see-also}

- **[Outillage → CLI](/fr/docs/tooling/cli)** — présentation orientée usage.
- **[Vérification → Vérification graduelle](/fr/docs/verification/gradual-verification)** — stratégies `--mode` de verify.
- **[Architecture → Intégration SMT](/fr/docs/architecture/smt-integration)** — fonctionnement interne de `smt-info` / `smt-stats`.
