---
sidebar_position: 1
title: CLI
description: "Documentation Verum : CLI."
locale: "fr"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/fr/docs/tooling/cli"
---

# `verum` — Interface en ligne de commande {#verum-command-line-interface}

Le binaire `verum` est autonome : compilateur, interpréteur, éditeur de liens,
gestionnaire de paquets, serveur LSP et formateur réunis en un seul exécutable. Il
expose les sous-commandes suivantes.

## Démarrage rapide — de la tâche à la commande {#task-to-command}

| Objectif | Commande |
|---|---|
| Créer un nouveau projet | `verum new my_app` (ou `--template cli-app` / `web-api` / `library`) |
| Exécuter rapidement un seul fichier `.vr` (interpréteur de Niveau 0) | `verum run --interp src/main.vr` |
| Vérifier les types sans produire de binaire | `verum check` |
| Décharger les raffinements et contrats avec SMT | `verum verify` (`--mode proof` par défaut) |
| Exécuter les tests unitaires et de propriétés sous `tests/` | `verum test` (ou `verum test --interp --filter <substr>`) |
| Produire un binaire AOT natif optimisé (Niveau 1) | `verum build --release` |
| Formater et analyser le code en CI | `verum fmt --check && verum lint --deny-warnings` |
| Lancer l’EDI visuel Studio | `verum studio` |

### Cible CLI exécutable {#runnable-cli-target}

Enregistrez ce fichier sous `src/main.vr` (ou passez-le directement à `verum run --interp`) pour tester rapidement `verum check`, `verum run --interp`, `verum build` et `verum test` :

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Cycle de vie du projet {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Compiler, exécuter, tester {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` utilise l'interpréteur par défaut. L'exécution d'un projet avec
`verum run` ou `verum run ./my-project` utilise `[codegen].tier` depuis son
manifeste, dont la valeur par défaut est `"aot"`. Passez `--interp` ou `--aot` pour sélectionner
explicitement le backend ; `--tier interpret` et `--tier aot` sont des sélecteurs
nommés équivalents. `--release` modifie les paramètres de compilation sans remplacer
le backend sélectionné. Consultez [modes d'exécution](/fr/docs/architecture/runtime-tiers#selecting-the-execution-mode)
pour l'ordre de priorité et la configuration.

Un fichier interprété explicite sélectionne son propre point d'entrée, y compris
lorsque le compilateur réutilise du bytecode mis en cache. Si plusieurs modules d'un
projet déclarent `main`, spécifiez le fichier contenant celui à exécuter.
Consultez [points d'entrée](/fr/docs/getting-started/project-structure#entry-points).

### Invocation de script {#script-invocation}

Les **scripts mono-fichiers** utilisent une ligne shebang `#!` ou un bloc de
métadonnées en ligne `// /// script` pour activer les instructions de premier
niveau sans fonction englobante `fn main()`. L'invocation directe `verum file.vr`
(sans sous-commande `run`) et l'exécution directe `./file.vr` requièrent un
shebang `#!` à l'octet 0 et recourent par défaut à l'interpréteur. Pour compiler
un script en code natif, utilisez `verum run --aot file.vr` (ou définissez
`[profile] tier = 1` dans `// /// script`) ; l'en-tête de script active toujours
l'analyse en mode script. Pour des commandes en une ligne ou des pipelines,
utilisez `verum -e '<code_or_expr>'` ou transmettez la source via `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # exécution shebang au niveau du système (chmod +x d'abord)
$ verum hello.vr                # invocation directe sans `run` (requiert #!)
$ verum -e '21 * 2'             # expression en ligne (affiche automatiquement 42)
$ echo 'print(42);' | verum -   # script lu sur l'entrée standard
```

Un fichier `.vr` dépourvu de shebang doit utiliser la forme explicite `verum run`
— le raccourci direct affiche un avis exploitable qui renvoie vers `verum run`.
Le contrat complet, le schéma du frontmatter et la propagation du code de sortie
figurent dans **[Premiers pas → Mode script](/fr/docs/getting-started/script-mode)**.

#### Indicateurs de permission {#permission-flags}

Utilisez la forme explicite `verum run` pour définir les indicateurs de permission d'un
script. Ces indicateurs complètent les déclarations du frontmatter :

```bash
verum run --allow=<scope>[=<target>] script.vr  # ajouter une autorisation unique
verum run --allow-all script.vr               # ensemble universel d'autorisations
verum run --deny-all script.vr                # ensemble vide d'autorisations
```

`--allow` est répétable : `--allow=net=api.example.com:443
--allow=fs:read=./data` installe les deux. `--allow-all` et
`--deny-all` sont mutuellement exclusifs et prévalent sur les indicateurs
`--allow` répétés.

Les arguments placés après le fichier dans les invocations directes `verum script.vr ...`
sont transmis au script. Utilisez `verum run` lorsque vous définissez des indicateurs d'exécution.

Les indicateurs de permission explicites installent une politique même sans frontmatter. Les
tableaux de permissions vides explicites et `--deny-all` sélectionnent des autorisations vides appliquées ; l'omission
des déclarations et des indicateurs conserve l'exécution historique sans restriction. Le mode de permission
et les autorisations contribuent aux identités de cache VBC et AOT.

Les autorisations système de fichiers `fs:read` et `fs:write` sont appliquées
séparément avec normalisation lexicale des chemins, les autorisations `env`
contrôlent les lectures, les écritures et l'énumération `env.vars()`, et les
autorisations `net` prennent en charge les sous-domaines génériques `*.domain`.
Les symboles FFI bruts non classifiés hors de la table de frontière du runtime
contournent toujours le garde-fou FFI, et ces contrôles à l'exécution ne
remplacent pas une isolation système pour du code non fiable. Consultez
[Permissions de script et limites d'application](/fr/docs/getting-started/script-mode#enforcement-limits).

`verum test` et `verum bench` constituent l'interface de test destinée
aux développeurs — tests basés sur les propriétés avec réduction intégrée (*shrinking*),
tests paramétrés, rejeu déterministe par graine, formats de sortie CI
(JUnit / TAP / SARIF) et benchmarks à budget temporel de style Criterion.
Guide complet dans **[Outillage → Tests](/fr/docs/tooling/testing)** ;
plongée approfondie dans les tests basés sur les propriétés dans **[Outillage → Tests basés sur les propriétés](/fr/docs/tooling/property-testing)**.

## Compilation de la bibliothèque standard {#standard-library-compilation}

Pour vérifier des modules individuels pendant le développement, passez leurs noms qualifiés de module-fichier. Le compilateur résout les importations par rapport à l'arborescence complète des sources sélectionnée pour la cible et vérifie le typage du corps des modules nommés.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

Par défaut, la vérification utilise la plateforme hôte. Utilisez `--target` pour sélectionner les déclarations et les corps de fonctions activés par `@cfg` pour une plateforme différente. Par exemple, vous pouvez vérifier les sources Linux sur macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Un module exclu par la cible échoue à la vérification. Les vérifications de sources ne publient pas d'archive et n'exécutent pas de code cible.

Pour vérifier chaque module et produire l'archive ainsi que ses métadonnées, exécutez la compilation complète.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` borne le nombre de travailleurs indépendants d'admission des sources.
Utilisez `1` pour une admission séquentielle ; omettez l'option pour utiliser la valeur par défaut
de parallélisme disponible du compilateur. Les valeurs nulles et non entières sont rejetées.
Le budget de travailleurs ne parallélise pas chaque phase de compilation. Chaque travailleur
possède son propre état d'inférence, tandis que les déclarations sont partagées via un instantané
immuable du projet. Les diagnostics sources conservent leur ordre d'origine et pointent
vers les fichiers de l'arborescence source sélectionnée. Lorsqu'une méthode échoue, le compilateur
continue de vérifier les autres méthodes actives de la même implémentation.
Chaque diagnostic pointe vers la méthode qui l'a provoqué.

Lorsque plusieurs modules signalent la même plage source associée, le résumé
d'échec liste son fichier, sa ligne, son code de diagnostic lorsqu'il est disponible et le
nombre de modules affectés. Par exemple, plusieurs erreurs d'accès à un champ peuvent
conduire à la même déclaration de visibilité. Chaque erreur individuelle identifie toujours
l'utilisation rejetée par le compilateur.

Tout échec d'admission des sources empêche la publication de l'archive. Un appel
de production réussi écrit l'archive, les métadonnées de types, le graphe de symboles et leur
reçu de validation. `--target`, lorsqu'il est fourni, doit correspondre à la cible de compilation
du producteur de l'archive.

`Modules with unavailable operations` compte les modules sources distincts dans lesquels
le compilateur a trouvé une intrinsèque ou une méta-fonction indisponible. Un membre d'archive
peut contenir plusieurs modules sources. La compilation peut publier l'archive
avec un décompte non nul. Atteindre une opération signalée déclenche une panique.

Avec `--verbose`, `verum stdlib precompile` écrit une ligne de rapport sur la sortie
d'erreur standard après la publication. Supprimez le préfixe `[stdlib-unavailable] `, y compris
l'espace final, et analysez le reste de la ligne en tant que JSON. Le champ
`affected_modules` donne le décompte ci-dessus. Chaque entrée dans `operations`
identifie le `module` source, le décalage d'octets `offset` indexé à partir de zéro dans son fichier
source, la fonction englobante `function` (ou `<top-level>`) et l'`operation`.
Un tableau vide signifie que le compilateur n'a trouvé aucun site de ce type dans cette compilation.
Exécutez le projet pour vérifier les chemins de code qu'il utilise.

Lors de la compilation de la chaîne d'outils Rust, définissez `VERUM_PRECOMPILE_THREADS` sur le même
nombre positif de travailleurs pour contrôler la compilation automatique de la bibliothèque standard. Ce paramètre
d'ordonnancement ne rend pas valide une archive obsolète et ne désactive aucune vérification sémantique.

## Requêtes d'architecture et identité de niveau {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # que peut faire ce code ?
verum diff-tiers FILE [--json]        # les deux niveaux sont-ils d'accord à ce sujet ?
```

**`verum arch query`** répond à la question orientée machine de la
discipline « inférence d'abord » d'ATS-V-2 : la surface de capacités *inférée*
du module (résolue par rangées et transitive — le `Network` d'un assistant
atteint la surface du module à travers le graphe d'appels, et les appelés montés
se résolvent au-delà des frontières de modules), le *verrou* `@arch_module`
s'il en est déclaré un, et le jugement bidirectionnel entre eux —
**escalades** (le code dépasse le verrou) et **droits morts** (verrouillés,
jamais exercés). Les résumés par fonction transportent leurs variables de rangée
ouvertes (paramètres nommés porteurs de capacités), et les appels locaux non résolus
sont *remontés à la surface, jamais devinés*. `--json` émet le schéma machine
en ajout uniquement que les agents de codage consomment dans le cycle demander → corriger → comparer ;
chaque atome porte sa provenance (`computed`, ou la source de citation
pour les verrous externes et les déclarations de protocole `@max_shape`).

**`verum diff-tiers`** exécute le programme deux fois. Utilisez les mêmes entrées et isolez les écritures. Le verdict `identical` exige deux modes d’exécution confirmés, deux codes de sortie `0` et des sorties `stdout` identiques octet par octet. Sinon, la commande indique `DIVERGENT` et renvoie le code `3`. Le rapport `--json` indique la cause dans `reason` et le mode effectif de chaque exécution dans `route`. En cas de différence, il précise la première ligne concernée et le décalage en octets.

## Manifestes de forme binaire {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # que prétend faire ce binaire ?
```

Chaque binaire AOT embarque un **manifeste de forme** : un bloc JSON marqué par un identifiant magique
portant la version du schéma, la chaîne d'outils de compilation et la
surface de capacités du programme (verrouillée et inférée) telle que le compilateur
l'a jugée. `verum inspect` le relit **sans le compilateur** —
depuis n'importe quel binaire Verum, n'importe où — afin qu'un artefact déployé puisse répondre
à « que peux-tu faire ? » des années après sa compilation. Un binaire non-Verum est
refusé avec un diagnostic (code de sortie 1), sans jamais être deviné.

## Vérification et analyse {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` exécute deux moteurs coopérants : un chemin rapide par balayage de texte
(20 règles — tournures Rust, déclarations de contexte manquantes, chemins chauds CBGR, …)
et un chemin piloté par l'AST (règles sur les types de raffinement et autres règles propres à Verum
dont la preuve est structurelle). Consultez **[Référence →
Règles de lint](/fr/docs/reference/lint-rules)** pour l'ensemble de règles
intégré, **[Architecture → Moteur de lint](/fr/docs/architecture/lint-engine)**
pour la conception, et **[Recettes → Recettes du linter](/fr/docs/cookbook/linter-recipes)**
pour les recettes de pré-commit / CI / migration.

Les modes de vérification correspondent aux stratégies documentées dans **[Vérification →
Vérification graduelle](/fr/docs/verification/gradual-verification)**.

### Sous-commandes d'audit — `verum audit` {#audit-subcommands}

`verum audit` est l'outil de frontière de confiance à l'échelle du projet. Il
expose **52 garde-fous** (51 garde-fous individuels organisés en neuf bandes
plus l'agrégateur `--bundle`), ainsi que des modificateurs de garde-fous
(`--no-coord`, `--docker`, `--backend` et `--strict`).
Chaque garde-fou émet à la fois une sortie lisible par l'humain et une sortie
JSON structurée (sous `target/audit-reports/*.json`) ; le JSON est épinglé par
`schema_version` pour l'archivage. Pour la formalisation au niveau des prédicats, consultez
[Vérification → Garde-fous de solidité](../verification/soundness-gates.md) ;
pour le flux de travail, consultez
[ATS-V → Protocole d'audit](../architecture-types/audit-protocol.md).

#### Bande de solidité du noyau (13 garde-fous) {#kernel-soundness-band-13-gates}

| Indicateur | Vérifie |
|------------|---------|
| `--kernel-rules` | La liste des règles d'inférence de la base de confiance (une ligne par règle avec citation) |
| `--kernel-recheck` | Re-vérifie chaque théorème du projet par rapport à la base de confiance |
| `--kernel-soundness` | Vérifie l'inventaire abstrait des règles et émet les fichiers de schéma Lean et Coq. Le rapport liste les opérations non prises en charge et les jugements de modèle manquants. L'exécution d'outils externes et la correspondance Rust disposent de preuves distinctes. |
| `--trust-extension-report` | Liste le statut de schéma de chaque règle, les références de cadre non vérifiées, les admissions explicites, les refus exécutables ou les jugements de modèle manquants. [Axiomes de cadre](/fr/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Exécute Lean, Coq et Isabelle sur leurs exports respectifs. Lean et Coq vérifient les schémas de règles pris en charge. Isabelle couvre le fragment structurel. Un résultat `SchemaElaborated` signifie que l'outil a accepté son schéma généré. `--backend` sélectionne le prouveur et `--strict` exige que chaque prouveur sélectionné soit disponible. [Vérification par prouveurs externes](/fr/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Exécute la batterie canonique de certificats via Rust et l'exécutable Lean et compare les décisions d'acceptation/rejet pour chaque entrée. [Vérificateur différentiel Lean](/fr/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | Le manifeste auto-hébergé Verum `kernel_v0` par rapport au système de fichiers |
| `--kernel-intrinsics` | Le registre des intrinsèques du noyau — chaque entrée de répartition `kernel_*` |
| `--kernel-discharged-axioms` | Inventaire des preuves d'intrinsèques ; `structural_only`, zéro décharge de preuve, non nul pour les obligations non vérifiées |
| `--differential-kernel` | Garde-fou de concordance à N voies sur la batterie canonique de 24 certificats. Exécute chaque certificat dans le registre de noyau par défaut — Emplacement A (bidirectionnel + WHNF), Emplacement B (Normalisation par Évaluation avec fermetures + citation indexée par niveau), Emplacement C (vérificateur de méta-solidité piloté par manifeste) — et impose une acceptation ou un rejet unanime. Complémentaire à `--differential-lean-checker` : ce dernier compare le noyau de la base de confiance à une réimplémentation Lean indépendante inter-langages ; ce garde-fou compare trois algorithmes structurellement distincts au sein du même processus sur la même batterie. Voir [différentiel à trois noyaux](/fr/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Fuzzing de mutation basé sur les propriétés sur le répertoire de graines de la batterie canonique. Chaque itération choisit une graine, échantillonne une chaîne de mutations (longueur 1–3 issue d'une grammaire à 11 variantes — élévations d'univers, échanges de sous-termes, réécritures de domaine de lieur, injections d'applications, substitutions de variables libres), l'applique et exécute le mutant à travers le registre de noyau par défaut (Emplacement A / B / C). Les désaccords sont automatiquement réduits à un cas d'échec minimal par suppression gloutonne d'un élément. Le rapport d'audit contient les compteurs par mutation, les compteurs par graine et la distribution de longueur des chaînes afin que le biais d'échantillonnage soit observable lorsque le garde-fou passe. Voir [fuzzing de propriétés](/fr/docs/architecture/property-fuzz). |
| `--reflection-tower` | Empreintes déclarées et échantillons de réflexion finis ; diagnostics structurels, et non preuves de théorèmes |
| `--codegen-attestation` | Statut de décharge du noyau par passe de génération de code |

#### Bande ATS-V (types architecturaux) (6 garde-fous) {#ats-v-architectural-types-band-6-gates}

| Indicateur | Vérifie |
|------------|---------|
| `--arch-discharges` | Le catalogue des 46 anti-patrons (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Densité d'annotations + rapport sur les `Shape` manquants |
| `--arch-corpus` | Inventaire par `Lifecycle` des cogs annotés |
| `--counterfactual` | Batterie de scénarios non destructifs sur les `Shape` |
| `--adjunctions` | Détection d'adjonctions architecturales (4 paires canoniques) |
| `--yoneda` | Vérificateur d'équivalence de Yoneda selon la spécification ATS-V §20.7 |

#### Bande cadre et citations (10 garde-fous) {#framework-citation-band-10-gates}

| Indicateur | Vérifie |
|------------|---------|
| `--framework-axioms` | chaque marqueur `@framework(name, "citation")`, regroupé |
| `--framework-conflicts` | paires de cadres connues comme incompatibles |
| `--framework-soundness` | classification K-FwAx par axiome (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Inventaire des fondations par cog |
| `--accessibility` | `enact` / `EpsilonOf` sans `@accessibility(λ)` |
| `--soundness-iou` | Liste les règles non résolues par catégorie, en distinguant les admissions explicites, les références non vérifiées, les opérations non prises en charge et les vérifications natives hors du modèle. |
| `--dependent-theorems <axiom>` | parcours du graphe d'application pour l'impact en aval |
| `--apply-graph` | Résolution des dépendances et inventaire des théorèmes non vérifiés ; la résolution ne prouve pas les applications |
| `--bridge-discharge` | Parcourt les appels `apply kernel_*_strict(args)` dans les corps de preuve et rejoue les appels à arguments littéraux via `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | admissions de marqueurs de pont + leurs dettes de citation |

#### Bande hygiène et cohérence (7 garde-fous) {#hygiene-coherence-band-7-gates}

| Indicateur | Vérifie |
|------------|---------|
| `--hygiene` | classification des formes de surface auto-référentielles (rapport de factorisation) |
| `--hygiene-strict` | rejette le `self` brut dans les fonctions libres (garde-fou CI) |
| `--coord` | coordonnée MSFS `(Framework, ν, τ)` par théorème (mode coord uniquement, ignorant l'audit de dépendances) |
| `--coord-consistency` | garde-fou du supremum des coordonnées citées par théorème |
| `--coherent` | statut α-cert ⟺ ε-cert `@verify(coherent*)` par théorème |
| `--epsilon` | chaque marqueur `@enact(epsilon = …)` regroupé par ε-primitive |
| `--proof-honesty` | classification de la forme du corps de preuve par théorème |

#### Bande inter-formats et export (3 garde-fous) {#cross-format-export-band-3-gates}

| Indicateur | Vérifie |
|------------|---------|
| `--round-trip` | statut d'aller-retour 108.T par théorème (Decidable / SemiDecidable / Undecidable) |
| `--cross-format` | matrice de couverture inter-formats (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | fermeture de sous-classes OWL 2 + violations de cycle / disjonction |

#### Bande mécanisation et couverture (6 garde-fous) {#mechanisation-coverage-band-6-gates}

| Indicateur | Vérifie |
|------------|---------|
| `--htt-roadmap` | statut de couverture de mécanisation HTT de Lurie |
| `--ar-roadmap` | statut de couverture de mécanisation d'Adámek-Rosický |
| `--manifest-coverage` | Audite chaque champ de manifeste `verum.toml` et signale son état de raccordement au compilateur (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Audite la couverture de sécurité multiniveau dans les sources `.vr` (frontières `@declassify`, fonctions et paramètres classifiés, et consommateurs à contexte puits) |
| `--verify-ladder` | énumération par cog de l'échelle des stratégies de vérification |
| `--ladder-monotonicity` | vérification de monotonie de l'ordinal ν sur l'échelle de vérification |

#### Bande outillage (2 garde-fous) {#tooling-band-2-gates}

| Indicateur | Vérifie |
|------------|---------|
| `--proof-term-library` | inventaire des exemples canoniques de termes de preuve |
| `--signatures` | audit des signatures d'aller-retour inter-formats |

#### Indicateurs modificateurs de garde-fou {#gate-modifier-flags}

Ces indicateurs modifient un mode d'audit spécifique plutôt que d'agir comme des garde-fous d'audit autonomes :

| Indicateur | Modifie | Effet |
|------------|---------|-------|
| `--no-coord` | `verum audit` nu | Ignore la passe par théorème `--coord` activée par défaut qu'exécute `verum audit` nu en parallèle de l'audit de dépendances ; ignoré lorsqu'un indicateur de garde-fou d'audit spécifique est défini. |
| `--docker` | `--cross-format-roundtrip` | Exécute les outils de preuve externes dans des images de conteneur plutôt que via les binaires du `PATH` hôte (équivalent à `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Sélectionne les backends de prouveurs à invoquer (répétable ; `all` par défaut). |
| `--strict` | `--external-prover-replay` | Fait échouer le garde-fou en cas de prouveurs indisponibles ainsi que sur les erreurs bloquantes. |

#### Bande bibliothèque standard précompilée et registre (4 garde-fous) {#precompiled-stdlib-registry-band-4-gates}

| Indicateur | Vérifie |
|------------|---------|
| `--stdlib-layers` | classification des couches exécution / preuve / méta sur l'archive intégrée de la bibliothèque standard |
| `--proof-archive` | décode la table `theorems` de l'archive intégrée et re-vérifie chaque reçu de décharge |
| `--cross-format-roundtrip` | exportation Coq / Lean 4 par théorème et vérification aller-retour par outil externe |
| `--attribute-registry` | exporte chaque attribut reconnu par le compilateur avec ses cibles et son arité |

#### Bande répartiteur spécifique au domaine {#domain-specific-dispatcher-band}

Des répartiteurs ciblés acheminent certaines formes de prédicats via l’infrastructure existante du routeur de capacités (sans nouvelle surface FFI) et produisent des résultats structurés traduits en verdicts de vérification. Ces répartiteurs s’exécutent automatiquement plutôt que derrière un drapeau CLI distinct de `verum audit` (il n’existe pas d’option `--count-o-dispatch` sur `verum audit`) :

| Répartiteur | Achemine |
|-------------|----------|
| `verum_smt::count_o_dispatch` | Prédicats OWL 2 `count_o_unbounded` dans des contextes bornés par raffinement → Recherche de modèles finis SMT (voir [Vérification → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Agrégateur (1 garde-fou) {#aggregator-1-gate}

| Indicateur | Vérifie |
|------------|---------|
| `--bundle` | Agrège les audits configurés ; un résumé ne constitue pas un certificat pour chaque théorème du corpus |

`--format plain` (par défaut) émet une sortie lisible par l'humain. `--format json`
émet un schéma stable analysable par machine adapté aux tableaux de bord CI
et à l'archivage dans `audit-reports/*.json`. Chaque sous-commande peut être passée
individuellement (par ex. `verum audit --framework-axioms`) ; inspectez le rapport de
l'agrégat pour connaître les garde-fous effectivement inclus.

Les garde-fous de preuve sur les intrinsèques, la réflexion et le graphe d'application signalent les preuves
structurelles séparément du statut de preuve. Ils renvoient une valeur non nulle lorsque des obligations
non vérifiées subsistent. Ni un diagnostic positif ni une entrée bibliographique
ne fournit de terme de preuve natif. Consultez [Audit d'honnêteté des preuves](../verification/proof-honesty.md).

### Profilage et budgets de vérification — `verum verify` {#verification-profiling--budgets}

Le mode par défaut est `--mode proof`. `thorough` et `certified` sélectionnent les stratégies correspondantes. Pour un fichier, `compare`, `cubical` et `dependent` empruntent aussi la voie de la preuve. En mode `runtime`, le projet est contrôlé sans preuve des contrats. Consultez le [guide de vérification](../verification/cli-workflow.md) pour les rapports par fichier et les codes de sortie.

| Indicateur | Rôle |
|------------|------|
| `--profile` | Affiche la durée de l’analyse, de la préparation des preuves et de la vérification. |
| `--profile-obligation` | Active `--profile` et affiche jusqu’à dix des vérifications les plus lentes, y compris celles qui ont échoué. |
| `--budget DURATION` | Fixe le budget du projet (`120s`, `2m`, `1h` ou un nombre de secondes). Avec `FILE`, la commande signale que ce budget sera ignoré. Pour un projet, `--mode runtime` sans comparaison produit du texte brut et ignore `--budget` et `--export`. |
| `--export PATH` | Active `--profile` et enregistre un rapport JSON. Pour un seul fichier, utilisez `verum verify src/main.vr --export report.json`. Le rapport du projet indique le résultat de chaque fichier dans `files[].status`. La stratégie de preuve figure dans `mode`, sauf si `mode` vaut `compare`. Elle figure alors dans `comparison_strategy`. |
| `--distributed-cache URL` | Cache de preuves partagé S3 / Redis (par ex. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Sélectionne un profil du projet dans `[verify.profiles]` du fichier `verum.toml`. |
| `--diff GIT_REF` | La liste des fichiers modifiés obtenue par `--diff` ne garantit pas que la vérification se limite à ces fichiers. Pour isoler un fichier, donnez son chemin. |
| `--dump-smt DIR` | Exporte chaque requête SMT-LIB vers `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Envoie un fichier `.smt2` brut au solveur configuré ; affiche `sat/unsat/unknown`. Ignore l'argument `FILE`. |
| `--solver-protocol` | Journalise chaque envoi/réception du solveur sur stderr, préfixé par `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` ou `VERUM_LSP_MODE` produit un diagnostic JSON par ligne. `--export` et les codes de sortie habituels restent actifs. |
| `--interactive-tactic` | Ouvre la même session de projet que `--interactive`. Omettez `FILE`. |
| `--smt-proof-preference FORMAT` | Valide le format (`verum-native` par défaut, `canonical` ou `alethe`). N’écrit aucun certificat. |
| `--closure-cache` | Pour les projets, `--closure-cache` demande la mise en cache des résultats de théorèmes. `--closure-cache-root PATH` précise aussi le répertoire. Comparez les mêmes [entrées](../tooling/incremental-cache.md) et vérifiez les accès réussis au cache avant de lui attribuer un gain de temps. |
| `--closure-cache-root PATH` | Choisit le répertoire du cache de théorèmes du projet et implique `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) exécute séparément le répartiteur de stratégies du projet. Dans `theorems[].verdict`, `open` et `timeout` signalent un échec. `dispatch_pending` est un échec pour `thorough` et `certified` et un simple avis sinon. Seul `closed` indique que le répartiteur a clos l’obligation. Un théorème en attente compte une fois dans `pending_strict` si au moins une stratégie déclarée est `thorough` ou `certified`. Dans `totals`, `dispatch_pending` inclut `pending_strict`. Une valeur positive de `hard_failures` donne le code de sortie `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Format de sortie pour `--ladder`. JSON adapté à une consommation CI / IDE. |

Équivalents dans le manifeste sous `[verify]` : `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
Les indicateurs CLI prévalent toujours sur le manifeste.

## Catalogue de tactiques {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Expose le catalogue canonique de 15 combinateurs + 12 lois algébriques.
Utilisé par la complétion IDE, le générateur de documentation et le verrouillage de forme en CI.
Guide complet dans **[Outillage → Catalogue de tactiques](/fr/docs/tooling/tactic-catalogue)**.

## Ébauche de preuve {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Suggestions classées de tactiques pour l'étape suivante sur un état de preuve focalisé.
Alimente les panneaux de survol LSP / REPL.
Guide complet dans **[Outillage → Ébauche de preuve](/fr/docs/tooling/proof-drafting)**.

## Réparation de preuve {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Où `<K>` est l'un de : `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Moteur structuré de suggestions de réparation pour les échecs de preuve / noyau
typés. Guide complet dans **[Outillage → Réparation de preuve](/fr/docs/tooling/proof-repair)**.

## Cache incrémental par hachage de fermeture {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Surface d'inspection / de contrôle pour le cache par hachage de fermeture par théorème
(`target/.verum_cache/closure-hashes/`). L'indicateur `verum verify
--closure-cache` est le lecteur/scripteur de production ; cette
sous-commande est destinée à l'inspection ponctuelle + scripts CI. Guide complet dans
**[Outillage → Cache incrémental](/fr/docs/tooling/incremental-cache)**.

## Importation de théorèmes de systèmes externes {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Lit un fichier source Coq / Lean 4 / Mizar / Isabelle et émet un
squelette Verum `.vr` avec une déclaration admise par `proof by axiom;` par
théorème importé, attribuée à la source via
`@framework(<system>, "<source>:<line>")`. Notez que `verum export`
refuse actuellement les cibles de preuves externes (`coq`, `lean`, `dedukti`,
`agda`, `metamath`) ; consultez **[Outillage → Importation de systèmes
externes](/fr/docs/tooling/foreign-import)** pour le flux de travail complet et
la mise en garde sur les squelettes `axiom`.

## Protocole de tactique LLM {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Proposeur de preuves LLM de style LCF à échec sécurisé (*fail-closed*). Un LLM peut proposer
des séquences de tactiques pour un but focalisé mais le noyau re-vérifie chaque
étape avant validation — tout rejet rejette la proposition.
Chaque invocation est enregistrée dans une piste d'audit en ajout uniquement indexée
par identifiant de modèle + hachage de prompt + hachage de complétion afin que la preuve soit
reproductible à partir du journal. Guide complet dans **[Outillage → Protocole de tactique
LLM](/fr/docs/tooling/llm-tactic)**.

## REPL de preuve {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Pilote non interactif en lot pour la machine à états du REPL de preuve.
Appliquez des tactiques, naviguez avec `undo` / `redo`, demandez des indices et
émettez l'arbre de preuve en Graphviz DOT — le tout depuis le shell, avec un
retour complet au niveau du noyau à chaque étape. Code de sortie non nul en cas de
rejet par le noyau (adapté à la CI). Guide complet dans **[Outillage →
REPL de preuve](/fr/docs/tooling/proof-repl)**.

## Registre de distribution des cogs {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Ces commandes maintiennent un catalogue local de manifestes de vérification JSON.
`publish` et `verify` recalculent le hachage en chaîne à partir des chaînes de hachage
stockées dans l'enveloppe. Elles ne hachent pas les fichiers sources ou les sorties de compilation,
n'authentifient pas les attestations et n'établissent pas la reproductibilité.

Pour un nom et une version existants, un hachage en chaîne enregistré différent est refusé.
Le même hachage en chaîne est accepté comme une opération nulle (*no-op*), laissant le manifeste stocké
inchangé même si la description, les étiquettes ou les attestations soumises diffèrent.
`consensus` compare les hachages en chaîne enregistrés entre les racines de systèmes de fichiers.

Consultez le [registre local de manifestes de cogs](/fr/docs/tooling/cog-registry) pour ces
commandes et leurs limites. La publication d'archives sources utilise le
[flux de travail des paquets cog](/fr/docs/tooling/cog-packages) distinct.

## Rejeu de certificats SMT {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

Inspection de certificats SMT et rapports d'adaptateurs. L'adaptateur uniquement noyau vérifie
l'intégrité et la structure ; il n'établit pas la validité logique et ne retire pas les solveurs
de la base informatique de confiance. Les adaptateurs de rejeu d'inférence externe ne sont pas
pris en charge. Les deux commandes de rejeu émettent leurs rapports et échouent lorsque l'autorité de preuve
est absente, y compris les vérifications croisées sans `--require-consensus`. Consultez
[Inspection de certificats SMT](/fr/docs/tooling/cert-replay) pour la signification des résultats et leurs limites.

## Benchmarking continu {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Surface de comparaison directe face à Coq / Lean4 / Isabelle / Agda
sur neuf métriques canoniques (lignes de code du noyau, vitesse de compilation,
pic mémoire, couverture d'export inter-formats, couverture de la bibliothèque
de tactiques, diversification de confiance, acceptation de tactiques LLM, etc.).
La sortie Markdown met en évidence la cellule en tête pour chaque métrique.
Guide complet dans **[Outillage → Benchmarking continu](/fr/docs/tooling/benchmarking)**.

## Documentation auto-article {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Parcourt chaque déclaration `theorem`, `lemma`, `corollary` et `axiom`
du projet (ou uniquement les déclarations `public` lorsque `--public` est
passé) et génère du Markdown / LaTeX / HTML directement à partir du corpus.
Élimine le problème des sources dupliquées (`paper.tex` + corpus Verum) :
le corpus EST le brouillon de l'article. Guide complet dans
**[Outillage → Générateur auto-article](/fr/docs/tooling/auto-paper)**.

## Profilage — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

La première commande chronomètre une vérification du cog courant. La seconde vérifie un
fichier et enregistre le même rapport qu'elle affiche. La dernière restreint le modèle de
coût statique à la fonction nommée. Un rapport de projet qualifie les noms de fonctions
avec leurs modules afin que deux fonctions portant le même nom restent
distinguables.

Utilisez les temps du compilateur pour analyser les vérifications lentes. Utilisez le modèle CBGR pour
inspecter les références et choisir ce qu'il faut benchmarker. L'exécution à l'exécution et
la vérification de preuves disposent de leurs propres mesures.

## Documentation et diagnostics {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # par ex. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # backends de vérification
verum smt-stats [--json] [--reset]     # télémétrie de routage de la dernière session
```

`verum explain` prend le code exactement tel que le diagnostic l'affiche — le
`E400` dans `error<E400>: type mismatch`. Le `E` initial est facultatif, donc
`verum explain 400` fonctionne également. Les codes sont répartis en plages selon la nature de l'erreur :

| Plage | Signification | Exemple |
|-------|---------------|---------|
| `E0xx` | analyse syntaxique | `E001` jeton inattendu |
| `E1xx` | résolution de noms | `E100` variable non définie, `E102` mauvaise arité |
| `E2xx` | modules | `E201` importation circulaire |
| `E3xx` | mémoire et durées de vie | `E305` valeur non initialisée, `E310` utilisation après déplacement |
| `E4xx` | types | `E400` incompatibilité de types, `E404` membre inconnu, type non résolu ou implémentation de protocole manquante |
| `E5xx` | vérification | `E502` prédicat de raffinement faux |
| `E6xx` | contextes | `E600` contexte non fourni |
| `E8xx` | FFI | `E800` convention d'appel externe |
| `E9xx` | interne | `E900` erreur interne du compilateur |

Exécutez `verum explain E404` pour voir comment corriger un champ d'enregistrement et comment
donner un type d'élément à une liste vide. Pour un champ d'enregistrement mal orthographié, le
diagnostic pointe vers l'étiquette. Le compilateur examine les champs visibles sur le
type sélectionné et omet la modification suggérée lorsque plusieurs noms sont également proches.

Lorsque vous exécutez un brouillon depuis l'entrée standard avec `--stdin-filepath`, le
diagnostic affiche le texte vérifié par le compilateur. Le fichier sur disque reste
inchangé. Si un emplacement pouvait désigner plusieurs révisions différentes au cours de
la même session, le compilateur affiche l'emplacement sans extrait source.

Une vérification de projet en échec affiche un seul résumé. Deux erreurs sur des lignes différentes
conservent des emplacements distincts, même lorsque leurs messages correspondent.

Un message tel que `source dependencies changed while loading` nomme une
déclaration dont la vérification de type précédente dépendait d'un registre de modules
différent. Recherchez la consultation, l'alias de module ou le catalogue modifié dans le
message. Une déclaration conflictuelle signifie que deux définitions ont été présentées
sous un même nom qualifié. Les déclarations d’appelables en conflit signalent
les deux emplacements physiques `file:line:column` sous `--interp` (niveau 0)
comme sous `--aot` (niveau 1), dans les sorties de diagnostic lisibles
(`pretty`) et structurées (`--format json`), en citant le nom en conflit une
seule fois sans exposer d’identifiants internes de fonction. Le compilateur
refuse de réutiliser l'un ou l'autre des résultats incohérents. Si cela se
produit dans un projet propre, incluez les importations, la cible, la version
du CLI et le diagnostic exact dans le rapport de bogue.

Conservez tous les zéros initiaux. `verum explain E0801` explique un échec lors de la
spécialisation de code générique pour une compilation native. Vérifiez le premier message pour connaître le
type concret et tout protocole requis. S'il signale une plage de bytecode invalide,
recompilez la bibliothèque affectée avec le compilateur actuel. `E801` fait référence
à une incompatibilité ABI, et `E613` identifie une exigence de contexte non déclarée.

Si la compilation native échoue lors de la vérification d'un type à l'exécution ou de la libération d'une
valeur, le message peut identifier une fonction, une instruction VBC et un
registre. L'indice d'instruction commence à zéro au sein de cette fonction. Par
exemple, `IsType` teste l'identité d'une valeur à l'exécution. Une identité manquante
signifie que le compilateur n'a pas pu déterminer comment effectuer ce
test sur la cible. Incluez l'intégralité du message et la cible dans votre
rapport. Utilisez l'emplacement source pour naviguer lorsqu'il est disponible.

Pour un rappel typé (*typed callback*), `CallClosureTyped` identifie le site d'appel et le
registre contenant le rappel. Si le compilateur a sélectionné une fonction spécifique
pour cet appel, le message peut également la nommer comme producteur. Une signature non résolue
signifie que le compilateur n'a pas pu établir le type complet du rappel
pour le code natif. Incluez la déclaration du rappel et les types utilisés
au site d'appel lorsque vous signalez cette erreur.

## Rapports de plantage {#crash-reports}

La chaîne d'outils capture les paniques et les signaux fatals dans des rapports structurés
sous `~/.verum/crashes/`. Consultez
**[Outillage → Diagnostics de plantage](/fr/docs/tooling/diagnostics)** pour le
flux de travail complet ; les commandes elles-mêmes sont :

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Interactif {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (alias `verum playground`) utilise par défaut `--host 127.0.0.1`
et `--port 0` (port éphémère). Pour l'hébergement sur nœud distant, en LAN/VPN
ou derrière un proxy inverse HTTPS, configurez `--host` (`VERUM_STUDIO_HOST`),
`--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) ainsi qu'un jeton
prépartagé facultatif `--token` (`VERUM_STUDIO_TOKEN`, au moins 24 caractères
imprimables sans espaces). L'authentification par jeton Bearer est toujours
obligatoire ; terminez TLS via un proxy inverse HTTPS, WireGuard/Tailscale ou
une redirection de ports SSH lorsque vous écoutez au-delà du loopback. Voir
**[Verum Studio — Hébergement local et sur nœud distant](./studio.md#local-and-remote-node-hosting)**.

## Empaquetage {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Précompilation et reproductibilité des cogs (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` compile l'arborescence source d'un cog local (depuis
`--cog-dir` ou le `Verum.toml` du répertoire courant) en une archive `.vbca` à
`<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`, sauf
remplacement via `--out`.

`verum cog reproduce` vérifie qu'une archive `.vbca` de référence est
identique octet pour octet à la précompilation locale de sa source. Elle opère
selon trois modes : une arborescence source locale (`--source-dir` +
`--reference-vbca`), une archive source locale (`--source-tar` +
`--reference-vbca`) ou une spécification de registre distant
(`<name>@<version> [--registry URL]`). Passez `--keep-workdir` pour conserver
le répertoire de compilation temporaire une fois la comparaison terminée.

## Espace de travail {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Système de types architecturaux (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Ces commandes fournissent des surfaces structurées lisibles par machine pour
les agents de codage parallèlement à une sortie CLI conviviale pour l'humain (conception
à double audience) :

| Sous-commande | Ce qu'elle expose |
|---|---|
| `query`   | « Que peut faire le code à ce chemin ? » — la surface de capacités inférée (résolue par rangées, transitive), le verrou `@arch_module` et le jugement entre eux. `--json` est le contrat machine en ajout uniquement. |
| `explain` | Informations structurées de type architectural pour un cog : `Shape` + violations d'anti-patrons + suggestions. |
| `catalog` | Le catalogue d'anti-patrons avec des codes stables `ATS-V-AP-NNN`. 46 entrées (`ATS-V-AP-001`..`ATS-V-AP-046`). Équivalent à `verum audit --arch-discharges` filtré sur la table du catalogue. |
| `check`   | Invariants ATS-V sur un fichier `.vr` : l'analyse, parcourt chaque déclaration de module, lit `@arch_module(...)`, exécute le catalogue et signale les violations. Un module sans l'annotation passe de façon vacue (*vacuously*). |

Pour l'inventaire des règles d'inférence du noyau, utilisez `verum audit --kernel-rules`.
Pour le catalogue lui-même, consultez
**[Architecture-as-Types → Aperçu des anti-patrons](/fr/docs/architecture-types/anti-patterns)**.

## Primitives cubiques / HoTT (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Inventaire des primitives cubiques / HoTT typées (Path / Refl /
J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence + 7
autres), du registre des règles de calcul et du validateur de formules
de face. Fondation architecturale pour une théorie des types cubique neutre
vis-à-vis des fondations dans Verum. Consultez
**[Outillage → Cubique](/fr/docs/tooling/cubical)**.

## Importation de bases de connaissances (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Inverse de `verum export`. Lit un format de base de connaissances
externe et émet un fichier `.vr` avec les attributs typés
correspondants. Prend en charge la syntaxe fonctionnelle OWL 2 (*OWL 2 Functional-Style Syntax*) ;
effectue des allers-retours avec `verum export --to owl2-fs`.

Pour l'importation de théorèmes Coq / Lean4 / Mizar / Isabelle, consultez
`verum foreign-import` ci-dessus.

## Extraction de programmes (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Parcourt le projet à la recherche de déclarations marquées par `@extract` /
`@extract_witness` / `@extract_contract`, achemine chacune vers le
pipeline d'extraction de programmes à l'`ExtractTarget` de l'attribut,
et émet les fichiers par cible dans `<output>/<decl>.{vr,ml,lean,v}`.
Le répertoire de sortie par défaut est `extracted/`. Consultez
**[Vérification → Extraction de programmes](/fr/docs/verification/program-extraction)**.

## Vérification de termes de preuve {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` re-vérifie un certificat JSON `.vproof`
(`{ term, claimed_type, metadata }`) via le vérificateur natif portable
(`proof_checker`). Se termine avec le code 0 si et seulement si le terme possède
le type revendiqué. Le vérificateur implémente 17 règles de typage et de
conversion (`T-Var`..`T-Conv`, plus `T-Data`, `T-Construct`, `T-Induct` et
`T-Let`, couvrant Π, Σ, Id, les types inductifs du premier ordre et les
définitions locales transparentes avec polymorphisme d'univers). Passez
`--meta-mode` (équivalent à `--meta-lift 1`) ou `--meta-lift N` pour
re-vérifier le certificat avec chaque `Universe(n)` décalé en `Universe(n + N)`.

`elaborate-proof` parcourt chaque `theorem`, `lemma` et `corollary` dans
`<FILE>` et émet un fichier `<theorem-name>.vproof` par déclaration élaborée
dans `<output-dir>` (par défaut : `<source-dir>/elaborated/`).
La sortie est consommable par `check-proof`. Sans `--allow-empty`,
une exécution où tout est ignoré et qui produit zéro certificat se termine avec
un code non nul.

## Cache en mode script (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # afficher la racine du cache
verum cache list                 # entrées par hachage
verum cache show <ENTRY>         # détail de l'entrée
verum cache gc [--max-size BYTES]  # évincer LRU jusqu'à passer sous la taille
verum cache clear                # tout effacer
```

Le cache VBC en mode script réside dans `~/.verum/script-cache/`. Sa clé
inclut les octets sources, l'empreinte de contenu de l'exécutable, l'identité
de la bibliothèque standard, la version du compilateur et les indicateurs d'exécution. La consultation du cache valide également
les dépendances sources enregistrées. Modifier les octets du compilateur invalide les entrées
même si la version, la taille du fichier et l'horodatage restent identiques ; copier un
exécutable identique préserve son identité. L'exécutable doit rester
inchangé pendant son exécution. Si son identité de contenu ne peut pas être lue, l'exécution du script
signale une erreur au lieu de réutiliser une clé basée uniquement sur la version.

`gc` évince les entrées les moins récemment accédées jusqu'à passer sous un budget ; `clear`
supprime tout.

## Santé et diagnostics (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Bilan de santé de l'installation Verum. Vérifie que le répertoire personnel
est accessible en écriture, inspecte le cache de script et le magasin de
contenus, analyse tout `verum.lock` dans le répertoire courant et sonde la
surface de la grammaire des permissions. `--json` émet du NDJSON pour les scripts ;
`--strict` quitte avec un code non nul sur les avertissements comme sur les échecs.

Pour les rapports de plantage par panique / signal fatal, consultez la famille
[`verum diagnose`](#crash-reports) ci-dessus.

## Inspection d'archives VBC (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Pour un module `.vbc` unique, la commande par défaut lit l'en-tête fixe
et rapporte le nombre magique, la version, les décalages de sections, les hachages et la compatibilité
avec cette chaîne d'outils. Utilisez `--raw` pour une ligne de champs `key=value`.
La vérification d'en-tête ne valide pas les corps de fonctions.

Pour une archive `.vbca`, choisissez une requête. Chaque requête lit les modules
dans l'ordre de l'archive et prend en charge les membres compressés comme non compressés.

- `--dump-fn` affiche les octets et les instructions décodées de chaque fonction
  dont le nom contient la sous-chaîne. Une déclaration sans bytecode est
  marquée `EMPTY BODY`.
- `--string` recherche un identifiant numérique de chaîne dans chaque module. Les identifiants sont locaux
  à un module. Lors de la lecture d'un identifiant de méthode depuis un désassemblage, utilisez la ligne
  du module contenant cette fonction.
- `--find-strings` recherche une sous-chaîne sensible à la casse dans chaque table
  de chaînes, y compris les littéraux et les messages de diagnostic. Le rapport JSON
  contient `is_stdlib`, `module_count`, `modules_scanned`, `string_count`,
  `match_count` et un tableau `matches`. Chaque correspondance comporte `module`, `id` et
  `text`. Une recherche réussie sans correspondance renvoie un tableau vide
  dans `matches`.
  Le champ `archive_blake3` contient l’empreinte de tous les octets de l’archive, compression comprise. Comparez-la à la valeur `archive=` du reçu de compilation de la bibliothèque standard.

Les requêtes sur les chaînes valident tout le bytecode. `--dump-fn` vérifie les hachages des membres
et ne décode que les corps de fonctions correspondants. Un échec de vérification fait quitter
la commande avec une erreur. Vérifiez le code de sortie avant d'utiliser toute
ligne déjà affichée. Le rapport JSON n'est écrit qu'une fois l'analyse
terminée.

## Hooks Git (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Gère les hooks git du projet courant. La sous-commande `install`
branche `verum lint --since HEAD --severity error` + `verum fmt --check`
dans `.git/hooks/pre-commit`. Chaque hook généré porte un
marqueur d'en-tête afin que `uninstall` ne touche qu'aux fichiers que nous avons écrits, et
`status` indique si un hook est installé et s'il s'agit de l'un
des nôtres.

## Complétions shell (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Émet un script de complétion shell pour le shell nommé. Déposez-le dans
le répertoire de complétion du shell (par ex. `~/.zsh/completions/_verum`)
pour activer la complétion par tabulation pour chaque sous-commande et indicateur `verum`.

## Services {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` expose l'Agent Protocol destiné aux agents sur stdio
en JSON-RPC avec encadrement `Content-Length` (`stdout` n'émet que des
trames de protocole).

## Configuration {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # vérifier les fautes de frappe dans verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # alias

verum clean [--all]
verum version [--verbose]
```

`config show` résout `verum.toml` + les surcharges CLI et affiche la
configuration effective — la source de vérité pour « ce qui est réellement
compilé ». Consultez **[Référence → verum.toml](/fr/docs/reference/verum-toml)**
pour le schéma du manifeste.

`typed-ir` exporte un AST typé versionné pour un fichier source. `owl2-fs`
exporte l'ontologie du projet ; son fichier compagnon de provenance optionnel enregistre
l'attribution plutôt que la certification de théorèmes.

Les formats de preuves externes `lean`, `coq`, `dedukti`, `agda` et `metamath` sont
reconnus mais refusés avant de créer ou de remplacer des fichiers : leurs exporteurs
ne préservent pas exactement l'énoncé et la preuve sources. `export-proofs` possède
les mêmes restrictions. Consultez
**[Vérification → Export de preuves](/fr/docs/verification/proof-export)** pour le
chemin distinct de certification native.

## Indicateurs globaux et de compilation partagés {#global-and-shared-compilation-flags}

```
--verbose / -v          # sortie détaillée (global)
--quiet / -q            # supprimer les sorties non essentielles (global)
--color auto|always|never
--tier interpret|aot|check  # remplacer le niveau d'exécution
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # surcharge de manifeste / fonctionnalité du langage
-D <lint>               # refuser la règle de lint (`verum build`)
-W <lint>               # avertir sur la règle de lint (`verum build`)
-A <lint>               # autoriser la règle de lint (`verum build`)
-F <lint>               # interdire la règle de lint (`verum build`)
```

`--tier`, `--cbgr` et `-Z` sont acceptés par les sous-commandes de compilation
et de configuration (`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`,
`doc`, `repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`,
`-A` et `-F` contrôlent les niveaux de lint sur `verum build`.

## Variables d'environnement {#environment-variables}

```
VERUM_HOME=~/.verum               # racine de la chaîne d'outils
VERUM_LOG=debug                   # niveau de journalisation
VERUM_REGISTRY_TOKEN=...          # jeton porteur pour la publication de paquets
```

Les statistiques de routage SMT sont activées via `verum build --smt-stats` ou
`[verify].enable_telemetry` / `[verify].persist_stats` dans `verum.toml`
(persistées dans `.verum/state/smt-stats.json`), plutôt que par une variable
d'environnement.

`verum package publish` lit `VERUM_REGISTRY_TOKEN` avant son fichier
d'identifiants. Consultez [Paquets cog](/fr/docs/tooling/cog-packages#publishing) pour les exigences d'authentification
et de publication.

## Fichiers de configuration {#configuration-files}

- **`verum.toml`** — manifeste du projet (voir [verum.toml](/fr/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — cache de la bibliothèque standard `core` précompilée.
- **`target/.verum-check-cache/v1.bin`** — cache de vérification de types incrémentale.
- **`target/aot-object-cache/`** — cache de fichiers objets AOT.
- **`target/.verum_cache/closure-hashes/`** — cache de vérification des hachages de clôture.
- **`.verum/verify-cache`** — cache persistant de vérification SMT.

## Voir aussi {#see-also}

- **[Système de build](/fr/docs/tooling/build-system)** — comment les invocations
  alimentent le pipeline.
- **[Paquets cog](/fr/docs/tooling/cog-packages)** — flux `verum package`.
- **[Référence → Commandes CLI](/fr/docs/reference/cli-commands)** — référence
  complète par commande avec tous les indicateurs.
