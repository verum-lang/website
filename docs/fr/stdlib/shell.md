---
sidebar_position: 26
title: "core.shell — scripts shell typés"
description: "Framework de scripts shell de Verum — littéraux étiquetés sh#\"...\", Pipeline / Transducer typés, DSL GitCmd / DockerCmd, descripteurs de fichiers gérés par CBGR, contexte shell à permissions typées."
status: regression-only
slug: "/fr/docs/stdlib/shell"
locale: "fr"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — scripts shell typés {#core-shell-typed-shell-scripting}

`core.shell` est le framework de scripts shell de Verum. C’est l’équivalent pratique de `bash` / `zsh` / `fish`, augmenté de la discipline typée que Verum apporte aux tâches système : chaque commande est un `ShellResult` typé, chaque descripteur de fichier est une ressource gérée par CBGR, chaque permission est une capacité typée, chaque commande externe accepte une `MockLayer` pour les tests.

Le framework cible les scripts de niveau shell (travaux de remplacement de `bash`) sans compromettre les garanties de vérification qui distinguent Verum en tant que langage système. Un script `core.shell` de 20 lignes bénéficie des types de raffinement, de la discipline des capacités et de l’activation optionnelle de la vérification formelle en plus de l’ergonomie shell habituelle.

## 1. Surface d’importation unique {#1-single-import-surface}

```verum
mount core.shell.*;
```

Après cette unique ligne `mount`, l’appelant a accès à :

- `sh#"..."` — exécution shell par littéral étiqueté (au niveau de l’analyseur syntaxique)
- `sh()` / `sh_check()` / `run()` — exécuteurs au niveau fonction
- `Executor` — exécuteur de commandes gérant délai d’expiration / réessai / annulation
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — concurrence
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — diffusion en flux continu
- `Pipeline<A,B>` — constructeur typé pour pipelines fluides
- `Transducer<A,B>` — opérateurs de flux composables
- `GitCmd` / `DockerCmd` — DSL de commandes typés
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — fonctions intégrées
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — ressources gérées par CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — primitives d’injection de dépendances
- `Escaper` / `ShellEscape` / `ShellRaw` — protocole d’échappement
- `ShellResult` / `ShellError` — types de retour / d’erreur

## 2. Les trois fonctions d’exécution {#2-the-three-executor-functions}

| Fonction | Retourne | Comportement |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Exécute le texte shell et capture stdout, stderr et le statut de sortie. Une erreur d’exécution produit un résultat avec le code de sortie 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Exécute le texte shell et renvoie les erreurs d’exécution à l’appelant. Un processus fils terminé conserve son statut de sortie. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Passe directement une `List<Text>` d’arguments au programme et capture sa sortie. |

Utilisez `result.code()`, `result.stdout()` et `result.stderr()` pour inspecter un processus terminé. L’appel à `result.ok()` convertit une sortie en échec en `ShellError.NonZeroExit` avec la commande, le statut et stderr.

### Réessayer une commande {#retrying-a-command}

`Executor.new().sh(&command).await` et `Executor.new().run(&program, args).await` renvoient le statut du processus fils terminé, y compris une sortie non nulle. Configurez `with_retry(policy)` pour traiter cette sortie comme un `ShellError.NonZeroExit`. Le prédicat reçoit l’erreur tant qu’une autre tentative est disponible. La première exécution compte dans la limite. Une tentative ultérieure réussie renvoie sa propre sortie. Un réessai rejeté ou épuisé renvoie la dernière erreur.

`with_timeout(duration)` applique une échéance unique couvrant les tentatives et le délai d’attente entre réessais. `with_cancel(token)` accepte également une annulation de la part de l’appelant. L’un comme l’autre peut interrompre le délai de réessai. Lorsqu’une commande en cours d’exécution est annulée, l’exécuteur arrête le processus fils et renvoie `ShellError.Cancelled`.

Un appelant dans un autre module peut construire une variante de `ShellError` ou lier ses champs nommés dans un `match`. Chaque variante identifie la commande associée dans un champ public `command: Text`.

| Variante | Autres champs publics |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Expansion de motifs sur le système de fichiers (globbing) {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` renvoie des valeurs `PathBuf` triées pour les correspondances sous un répertoire de base explicite. `glob`, `glob_files` et `glob_dirs` utilisent le répertoire de travail du processus et excluent les noms commençant par un point. `glob_with_hidden` permet à l’appelant de les inclure. `glob_files` sélectionne les fichiers réguliers et `glob_dirs` sélectionne les répertoires. Un lien peut correspondre au type de sa cible. Le parcours entre dans les répertoires réels et évite de descendre à travers les liens, y compris les liens vers des ancêtres. Un motif invalide renvoie `ShellError.SpawnFailed`.

`*` reste à l’intérieur d’un seul composant de chemin. Un `**` final peut consommer tout le reste du chemin, séparateurs inclus. Dans `**/file`, le préfixe correspond à zéro ou plusieurs composants de répertoire complets. Le motif correspond à `file` et `src/file` et exclut `profile`. Le joker `?` correspond à un octet.

## 3. Exécution shell par littéral étiqueté {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` construit une valeur `ShellCommand` sans l'exécuter immédiatement ;
appelez `.run().await` ou `.run_check().await?` pour la lancer. Chaque
interpolation `${expr}` est automatiquement échappée via `Escaper` /
`ShellEscape` afin que les valeurs insérées restent un seul jeton shell sûr.
N'utilisez `$unsafe{expr}` dans un bloc `unsafe` que lorsque vous souhaitez
insérer délibérément de la syntaxe shell de confiance.

## 4. Pipelines typés + transducteurs {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` renvoie un `Pipeline<Text, Text>` dont les étapes de commande sont
reliées par des tubes shell (`|`) et dont les étapes de ligne (`with_filter`,
`with_map`, `with_take`, `with_drop`, `with_transducer`) s'appliquent dans
l'ordre déclaré sur la sortie standard capturée. Un
`core.base.iterator.Transducer<A, B>` transforme un réducteur sur `B` en un
réducteur sur `A`. Chaque appel choisit son type d’accumulateur.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` consomme la liste dans l’ordre d’entrée. La transformation identité transmet chaque élément au puits (`sink`). Renvoyer `ReduceResult.Reduced(acc)` arrête avant l’élément suivant. Une liste vide renvoie l’accumulateur initial sans appeler le puits.

Passez `counter` comme puits pour compter les éléments à partir d’un entier initial.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` libère l’élément et renvoie `ReduceResult.Continue(())`. Un réducteur synchrone exige un nettoyage synchrone pour son type d’entrée.

Pour un pliage avec état, passez l’opération et l’état de l’appelant séparément à `transduce_stateful(inputs, operation, &mut state, initial, sink)`. L’opération reçoit le puits et l’état mutable une seule fois, avant le premier élément. Le réducteur renvoyé traite les éléments dans l’ordre et s’arrête sur `Reduced`. `StatefulTransducer.new(initial_state, operation)` les associe pour le stockage. Utilisez `let (mut state, operation) = stage.into_parts();` pour les récupérer tous deux par valeur et inspecter l’état après le pliage. Si l’accumulateur détient une référence, son référent doit rester en vie tant que le résultat est utilisé.

## 5. DSL de commandes typés — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` et `DockerCmd` sont des TYPES SOMMES à variantes d’enregistrement, et non des constructeurs fluides : vous nommez la sous-commande et remplissez ses champs. Ils n’exécutent pas non plus — `render()` produit le texte de la commande correctement cité, et `sh` l’exécute. Il n’y a ni `.run()` sur l’un ou l’autre type, ni constructeur `GitCmd.log()` / `DockerCmd.build(..)`.

```verum
mount core.shell.{GitCmd, GitLogFormat, DockerCmd, DockerImage, sh};

let cmd = GitCmd.Log {
    format:    GitLogFormat.Oneline,   // Oneline | Short | Medium | Full | Custom(Text)
    max_count: Maybe.None,
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
};
let log = sh(&cmd.render()).await.ok()?;

let build = DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],   // un CHAMP, pas une étape `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

La valeur du DSL réside dans le RENDU : chaque champ passe par les règles de mise entre guillemets de l’hôte (`render_for(flav)` choisit un autre `ShellFlavour`), de sorte qu’un nom de branche ou une étiquette contenant un espace ou un guillemet ne puisse pas s’échapper de son argument. Chaque champ de variante correspond à une option ou un opérande typé, si bien que les noms mal orthographiés déclenchent une erreur à la compilation.

## 6. Ressources gérées par CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` et `SharedFd` possèdent leurs descripteurs
système et les libèrent automatiquement à la destruction (`close`, `unlink`,
déverrouillage consultatif) sans cérémonie `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // verrou exclusif détenu pendant la durée de vie de `lock`
    do_critical_work();
}  // verrou libéré ici, automatiquement
```

## 7. Permissions shell {#7-shell-permissions}

Un `PermissionSet` détient des règles distinctes pour le lancement de programmes, la lecture et l’écriture de chemins, la connexion à des hôtes et l’accès aux variables d’environnement. Construisez une politique avec `PermissionSet.deny_all()` et activez chaque capacité dont elle a besoin. Chaque méthode `with_*` remplace la liste blanche de cette capacité. Une liste vide refuse toutes les requêtes pour cette capacité.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Passez la politique à `ShellContext.with_permissions`. L’exécuteur de commandes vérifie le programme avant de le lancer et renvoie `ShellError.PermissionDenied` lorsque la vérification échoue. Les règles de programme acceptent une commande exacte ou son nom de base. Les règles d’environnement correspondent au nom complet de la variable.

Utilisez `with_fs_read` et `with_fs_write` pour les règles de chemin. Les deux vérifications comparent un chemin absolu après normalisation lexicale. Un répertoire littéral couvre ses descendants. Les motifs glob tels que `/project/out/*.log` sélectionnent les chemins correspondants. Les liens symboliques sont résolus par le système de fichiers lorsque l’appelant utilise le chemin.

Utilisez `with_net` pour les hôtes exacts, les domaines génériques et les réseaux IPv4 ou IPv6. Ajoutez un port pour restreindre une règle, par exemple `*.example.invalid:443` ou `[::1]:22`. Un appelant qui passe le port zéro demande une vérification portant uniquement sur l’hôte.

`core.shell.permissions.parse_frontmatter` lit les directives `// !@permission(...)`, en partant d’une politique refusant tout par défaut et en collectant les autorisations listées. Un script sans directive reçoit `PermissionSet.unrestricted()`. Pour les permissions de script appliquées par la CLI en Tier 0 et Tier 1 AOT, utilisez l'en-tête TOML `// /// script` avec `permissions = [...]` et `verum run --allow` / `--deny-all` (voir [Mode script](../getting-started/script-mode.md#frontmatter)).

## 8. MockLayer — scripts shell testables {#8-mocklayer-testable-shell-scripts}

La couche de simulation (mock) est construite à partir d’une liste de `MockResponse` et transmise à un `ShellContext` via un constructeur statique — il n’existe pas de constructeur chaînable `.mock(pattern, output)` :

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` et `MockResponse.failure(pattern, stderr, code)` sont les deux constructeurs. Un motif correspond d’abord exactement, puis par sous-chaîne ; `"*"` est un attrape-tout. `ShellContext.lenient_mock([..])` fait la même chose avec `strict_no_match` désactivé, de sorte qu’une commande sans correspondance retombe sur un vrai shell au lieu de lever une erreur.

:::caution{title="Pas encore raccordé au système de contextes"}
`provide ShellContext = ctx;` n’atteint pas encore `sh()` / `sh_check()`. Tous deux résolvent leur contexte en appelant `ShellContext.default()` EN INTERNE (`core/shell/exec.vr`), de sorte qu’un contexte simulé fourni est construit puis ignoré — la commande s’exécute tout de même pour de vrai.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` dit la même chose dans son propre commentaire et constitue une spécification `typecheck-pass` précisément pour cette raison : elle fixe la surface de construction, qui EST livrée, et ne prétend pas à la délégation d’exécution, qui ne l’est pas.

Tant que ce raccordement n’est pas en place, utilisez la couche de simulation via un `ShellContext` passé explicitement, et lisez les résultats sur `ShellResult` — `.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Tâches en arrière-plan {#9-background-jobs}

Appelez `background(command)` ou `background_with_grace(command, grace)` à l’intérieur d’une tâche asynchrone en cours d’exécution. La tâche prend possession du texte de la commande et renvoie immédiatement un `JobHandle`. Utilisez `command()` pour inspecter la commande soumise et `is_finished()` pour vérifier son état.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

`wait()` et `kill()` consomment tous deux le descripteur et renvoient un futur `JobWait`. Attendez-le avec `.await` pour recevoir `Result<ShellResult, ShellError>`. Une sortie normale préserve le code de sortie du processus, y compris un code non nul, ainsi que stdout et stderr. L’annulation prend effet lorsqu’elle est demandée. Un processus en cours dispose du délai de grâce spécifié pour se terminer avant que le runtime ne force son arrêt et ne le recueille.

`parallel(commands).await` renvoie le résultat de chaque commande dans l’ordre d’entrée. `parallel_bounded(commands, limit).await` maintient jusqu’à `limit` commandes en vol lorsque la limite est positive. Les deux préservent le statut de sortie de chaque processus terminé.

`fail_fast(commands).await` renvoie les résultats réussis dans l’ordre d’entrée. Si une commande échoue alors qu’une commande antérieure est encore en cours d’exécution, le groupe annule ses pairs et attend leur nettoyage avant de renvoyer la première erreur observée. Une sortie non nulle produit `ShellError.NonZeroExit` avec le statut et la sortie stderr d’origine.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` exécute les commandes dans une pépinière (`nursery`) et renvoie un résultat par entrée. Une commande qui se termine en échec contribue un `ShellError.NonZeroExit` à sa position. La pépinière rapporte ses propres échecs de tâche via le `Result` externe.

## 10. Diffusion en flux — lecteurs de lignes bornés {#10-streaming-bounded-line-readers}

Appelez `core.shell.stream.stream_lines_bounded(&command, config).await` depuis un `AsyncRuntime` actif. Il démarre la commande shell et renvoie `Result<LineStream, ShellError>`. Le récepteur produit les lignes de stdout en UTF-8. Les fins de ligne sont supprimées, et une dernière ligne peut se terminer à l’EOF. Un UTF-8 invalide produit un `ShellError.SpawnFailed` portant la commande.

`StreamConfig.default()` met en tampon jusqu’à 256 lignes, lit jusqu’à 8192 octets à la fois et limite le total de stdout à 16 Mio, fins de ligne comprises. Un tampon plein met le producteur en attente. `StreamConfig.lossy(capacity)` écarte la plus ancienne ligne mise en tampon lorsqu’il est plein. `StreamConfig.sampled(capacity, interval)` conserve la première ligne puis une ligne toutes les `interval` positions. La capacité et l’intervalle doivent être positifs.

`stream.collect().await` vide un `LineStream` dans un `Result<List<Text>, ShellError>`. Attendez `stream.job.wait()` pour obtenir le statut de sortie de la commande. Le générateur asynchrone `stream_lines(&command)` utilise une prélecture bornée et n’a pas de limite totale d’octets.

### Surveillance de chemins {#watching-paths}

`core.shell.watch.watch(pattern)` scrute le répertoire courant toutes les 200 ms. Utilisez `watch_with(pattern, interval, filter)` pour modifier l’intervalle ou configurer un `WatchFilter`. Le glob principal et tout motif de filtre correspondent à des chemins relatifs au répertoire surveillé. Utilisez `/` entre les composants d’un glob.

`WatchFilter.default()` ignore les chemins existants et utilise une fenêtre anti-rebond de 100 ms. `with_initial(true)` signale les correspondances existantes comme `Created`. `with_pattern(pattern)` restreint davantage les correspondances. `with_debounce(window)` publie les changements nets lors du premier balayage à l’expiration ou après l’expiration de la fenêtre. Un changement annulé avant ce balayage ne produit aucun événement. Une fenêtre nulle publie les changements dès le balayage qui les observe. La scrutation compare les dates de modification à une résolution d’une seconde.

Démarrez un observateur à l’intérieur d’un `AsyncRuntime` actif. Sous macOS, `watch_native(pattern)` utilise kqueue pour s’abonner aux chemins qui correspondent au démarrage. Un renommage natif porte le chemin signalé par le système d’exploitation. Les modifications natives portent `Maybe.None` pour les deux horodatages. Les modifications par scrutation portent `Maybe.Some` avec les horodatages Unix précédent et courant.

Lisez un événement avec `handle.receiver.recv_fut().await`. Attendre `handle.job.kill()` demande l’annulation et renvoie `ShellError.Cancelled` une fois le travailleur arrêté. Le récepteur d’événements se ferme lorsque le travailleur s’arrête. Attendez `handle.job.wait()` pour observer une erreur d’enregistrement ou de système de fichiers.

Le backend natif Linux sélectionne inotify et échoue actuellement à la compilation. Sous Windows, `watch_native` bascule vers l’observateur par scrutation, qui utilise `core.io.fs.read_dir` et `core.io.fs.metadata` appuyés sur les descripteurs natifs de recherche de répertoires et les requêtes d’informations de fichiers de Windows.

## 11. Références croisées {#11-cross-references}

- [Livre de recettes → Outil CLI](../cookbook/cli-tool.md) — construire une application CLI complète avec `core.shell`.
- [Livre de recettes → Scripts shell](../cookbook/shell-scripting.md) — recettes `core.shell`.
- [Tutoriels → Outil CLI](../tutorials/cli-tool.md) — visite guidée.
- [Stdlib → io](./io.md) — la fondation d’E/S sur les fichiers.
- [Stdlib → context](./context.md) — le mécanisme d’injection de dépendances pour `ShellContext`.
- [Langage → système de contextes](../language/context-system.md) — la surface linguistique sous-jacente.
- [Types d’architecture → Capability](../architecture-types/primitives/capability.md) — le pendant architectural de `PermissionSet`.
