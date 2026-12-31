---
sidebar_position: 26
title: "core.shell — scripts shell typés"
description: "Framework de scripts shell typés de Verum — littéraux ShellCommand sh#\"...\", Executor avec tentatives/délai/annulation, composition Pipeline et Transducer, DSL GitCmd/DockerCmd/KubectlCmd, descripteurs de fichiers et verrous gérés par CBGR, utilitaires intégrés purs, outils textuels, invites, progression, signaux et utilitaires de script."
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent pour core.shell.escape (complete) et des suites partielles dans core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker et dsl.kubectl). Executor, jobs, stream et les autres sous-modules d'exécution et d'interaction restent non vérifiés ; la répartition par injection de dépendances de portée de ShellContext est câblée dans core.shell.exec, ShellCommand et Executor."
slug: "/fr/docs/stdlib/shell"
locale: "fr"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — scripts shell typés {#core-shell-typed-shell-scripting}

**Couche :** Anneau 5 (`domain`) · **Montage :** `mount core.shell.*;`

`core.shell` est le framework de scripts shell de Verum. Il associe l'ergonomie
shell (littéraux étiquetés `sh#"..."`, pipelines, globs, observateurs de
fichiers, invites, signaux et primitives intégrées de fichiers et de texte en
processus) aux garanties d'un langage système : interpolation de commandes
auto-échappée, valeurs typées `ShellResult` / `ShellError`, ressources OS
affines gérées par CBGR (`ShellFd`, `TempFile`, `FileLock`), politiques de
capacités (`PermissionSet`) et DSL de commandes typés pour `git`, `docker` et
`kubectl`.

Choisissez `core.shell` pour les scripts d'automatisation, de compilation, de
déploiement et de DevOps qui orchestrent des processus et des fichiers.
Choisissez [`core.cli`](./cli.md) pour concevoir des interfaces d'arguments à
drapeaux et sous-commandes complexes, et [`core.script`](./script.md) pour
embarquer un interpréteur de scripts à l'exécution dans une application hôte
Verum.

### Choisir une interface shell {#choosing-a-shell-interface}

| Interface | Exemple | Cas d'usage idéal |
|---|---|---|
| **Littéral étiqueté `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Commandes concises avec échappement automatique contre l'injection shell |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Exécution directe de processus avec annulation explicite et vérification du code de sortie |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Étapes réseau/CI instables nécessitant nouvelles tentatives, temporisation exponentielle et délais |
| **`Pipeline` + transducteurs** | `pipeline(...).pipe(...).run()` | Commandes multi-étapes entrelacées et transformations de lignes en processus |
| **DSL typés (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Entrées raffinées (`GitUrl`, `DockerImage`, `KubeName`) rejetant tôt les arguments malformés |
| **Utilitaires intégrés purs** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Opérations multiplateformes sur fichiers/chemins sans lancer de binaires externes |

## Démarrage rapide {#quick-start}

### Échappement pur de commandes et utilitaires textuels (exécutables sans lancer de processus) {#pure-shell-helpers}

Construisez des commandes protégées par guillemets en toute sécurité et filtrez/dédupliquez des lignes entièrement en processus, sans lancer aucun processus externe :

```verum
mount core.shell.command.ShellCommand;
mount core.shell.escape.{ShellFlavour, shell_join_for};
mount core.shell.text_utils.{grep, sort_unique};

fn main() {
    let args: List<Text> = ["rg".clone(), "--fixed-strings".clone(), "hello world".clone()];
    let joined = shell_join_for(&args, ShellFlavour.Posix);
    assert_eq(joined, "rg --fixed-strings 'hello world'");

    let cmd = ShellCommand.new("echo ok".clone());
    assert_eq(*cmd.as_text(), "echo ok");

    let lines: List<Text> = ["ok:2".clone(), "skip".clone(), "ok:1".clone(), "ok:2".clone()];
    let matched = grep(&"ok:", &lines);
    let sorted = sort_unique(&matched);
    assert_eq(sorted.len(), 2);
    assert_eq(sorted[0], "ok:1");
    assert_eq(sorted[1], "ok:2");
}
```

### Exécution de commandes externes et motifs glob (`async`) {#async-shell-commands}

```verum
mount core.shell.*;

async fn main() -> Result<(), ShellError> {
    let status: ShellResult = git(GitCmd.Status { short: true, porcelain: true }).await?;
    let branch: ShellResult = status.ok()?;
    if !branch.is_empty() {
        print(f"Working tree changes:\n{branch.stdout()}");
    }

    let files = glob_files(&"src/**/*.vr")?;
    let count = f"{files.len()}";
    let cmd_res: ShellResult = sh#"echo Found ${count} Verum sources".run_check().await?;
    let summary: ShellResult = cmd_res.ok()?;
    print(f"{summary.text()}\n");
    Result.Ok(())
}
```

## Organisation des modules {#module-layout}

`mount core.shell.*;` réexporte la surface d'API principale de tous les sous-modules :

| Sous-module | Exportations principales |
| --- | --- |
| `core.shell.command` | `ShellCommand` (le type valeur des littéraux `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (réexportés par `core.shell.*`) ; importez `ExitStatus` et `ShellLinesIter` directement depuis `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (ainsi que `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` depuis `core.base.iterator`) |
| `core.shell.jobs` | `JobHandle`, `JobWait`, `background`, `background_with_grace`, `wait_all`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout` |
| `core.shell.stream` | `OverflowPolicy`, `StreamConfig`, `LineStream`, `stream_lines`, `stream_lines_bounded` |
| `core.shell.resources` | `ShellFd`, `TempFile`, `FileLock`, `LockKind`, `SharedFd` |
| `core.shell.builtins` | `cp`, `mv`, `rm`, `rm_rf`, `mkdir`, `mkdir_p`, `cat`, `cat_bytes`, `write`, `write_str`, `append`, `path_exists`, `is_file`, `is_dir`, `which`, `command_exists`, `temp_dir`, `temp_file` |
| `core.shell.glob` | `glob`, `glob_with_hidden`, `glob_in`, `glob_files`, `glob_dirs` |
| `core.shell.watch` | `WatchEvent`, `WatchFilter`, `WatchHandle`, `watch`, `watch_with`, `watch_native` |
| `core.shell.interactive` | `input`, `input_opt`, `input_default`, `input_required`, `input_validated`, `password`, `confirm`, `confirm_default_yes`, `select`, `multi_select` |
| `core.shell.progress` | `Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop` |
| `core.shell.signal` | `SignalGuard`, `trap`, `on_interrupt`, `on_terminate`, `cleanup_on_exit`, `with_trap`, `with_interrupt_trap`, `with_signal_ignored` |
| `core.shell.text_utils` | `grep`, `grep_i`, `grep_v`, `grep_re`, `grep_capture`, `sed_replace`, `sed_replace_re`, `sed_each_line`, `awk_field`, `awk_field_sep`, `sort`, `uniq`, `sort_unique`, `Counts`, `wc`, `column_format`, `t_grep`, `t_sed` |
| `core.shell.verify` | `NonEmpty<T>`, `BoundedText`, `EnvName`, `EnvValue`, `SemVerRef`, `PortNumber`, `HostName`, `DeployConfig`, `S3Bucket` |
| `core.shell.script` | `args`, `arg`, `args_count`, `exit`, `exit_success`, `exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main` |
| `core.shell.dsl.git` | `GitCmd`, `GitUrl`, `GitRefspec`, `GitBranch`, `ForceMode`, `GitLogFormat`, `git` |
| `core.shell.dsl.docker` | `DockerCmd`, `DockerImage`, `DockerTag`, `PortMapping`, `VolumeMount`, `docker` |
| `core.shell.dsl.kubectl` | `KubectlCmd<R>`, `KubeResource`, `Pod`, `Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`, `KubeName`, `KubeNamespace`, `KubeOutput`, `kubectl` |

## Exécution de commandes (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Fonctions centrales d'exécution {#core-executor-functions}

Les répartiteurs standard résolvent le `ShellContext` actif depuis la pile de
contextes de portée (`current_shell_context()`) ; leurs homologues `*_in`
acceptent un `&ShellContext` explicite sans modifier l'état ambiant :

| Fonction | Type de retour | Comportement |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Exécute le texte de commande via `<shell> -c` ; capture stdout, stderr et le statut de sortie. Les erreurs de répartition produisent un résultat synthétique avec le code de sortie `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Exécute le texte de commande via `<shell> -c` ; fait remonter les erreurs de répartition sous forme de `Result.Err`. Un processus enfant terminé conserve son statut de sortie (appelez `.ok()?` pour rejeter les codes de sortie non nuls). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Exécution directe passant `args: List<Text>` sans interprétation shell. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Exécution shell annulable ; envoie `SIGTERM` puis, après `grace: Duration` (`Duration.zero()` utilise 5 s par défaut), envoie `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Exécution directe annulable avec une fenêtre de grâce d'arrêt identique. |

### `ShellResult` et `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` préserve les octets bruts de stdout et stderr (le décodage UTF-8
est optionnel) : `.stdout()`, `.text()` (rogne les espaces), `.lines()`,
`.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`,
`.command_text()`, `.ok()` (convertit une sortie non nulle en
`ShellError.NonZeroExit`) et `IntoIterator` sur les lignes de stdout via `ShellLinesIter` (qui implémente lui-même à la fois `Iterator` et `IntoIterator`).

Chaque variante de `ShellError` expose un champ public `command: Text` (également
lisible via `.command(&self) -> &Text`) et implémente `Display`, `Debug`, `Clone`,
`PartialEq`, `Eq` et `Send` (`NonZeroExit` compare `command`, `status.code()` et
`stderr`) :

| Variante `ShellError` | Champs publics supplémentaires |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` et littéraux étiquetés `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` construit un `ShellCommand` à sémantique de valeur sans l'exécuter
immédiatement. Chaque interpolation `${expr}` est automatiquement échappée via
`ShellEscape` de sorte que la donnée interpolée devienne un unique jeton shell
sûr ; une insertion brute sans guillemets requiert `$unsafe{expr}` à l'intérieur
d'un bloc `unsafe`.

| Méthode sur `ShellCommand` | Signature | Comportement |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Encapsule un texte de commande déjà échappé |
| `as_text` | `fn(&self) -> &Text` | Emprunte le texte de commande capturé pour les diagnostics |
| `run` | `async fn(&self) -> ShellResult` | Exécute via `sh` sous le `ShellContext` actif |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Exécute via `sh_in` sous un `ShellContext` explicite |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Exécute via `sh_check` sous le `ShellContext` actif |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Exécute via `sh_check_in` sous un `ShellContext` explicite |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Exécute via `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Annule après `after` avec une grâce de 5 s |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Générateur asynchrone produisant les lignes de stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` sensible à la contre-pression |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Joint sous la forme `self \| other` en une seule invocation shell |
| `merge_stderr` | `fn(self) -> ShellCommand` | Ajoute `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Ajoute `> path` (l'appelant doit échapper `path`) |

### `Executor` et reprises (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` est un constructeur immuable (`new`, `with_timeout`, `with_retry`,
`with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`).
Appeler `with_context(ctx: ShellContext)` lie une surcharge explicite de
`ShellContext` afin que `Executor.sh` et `Executor.run` passent par
`sh_with_cancel_in` / `run_with_cancel_in` sans consulter ni faire muter la pile
ambiante ; lorsqu'il est omis, `Executor` lit la pile active de `ShellContext`.
Sans politique de reprise, `Executor.sh` et `Executor.run` renvoient le statut
du processus enfant terminé, y compris les codes de sortie non nuls. Avec
`with_retry(policy)`, les sorties non nulles sont converties en
`ShellError.NonZeroExit` et passées à `policy.retry_on` tant qu'il reste des
tentatives (`max_attempts` inclut la tentative initiale).

Constructeurs de `ShellRetryPolicy` : `simple(max)` (gigue complète
exponentielle de 1 s à 30 s, réessaie tout sauf `PermissionDenied`),
`on_exit_codes(max, codes)` (gigue de 500 ms à 15 s) et
`custom(max, backoff, retry_on)`.

`with_timeout(duration)` applique une unique échéance globale sur l'ensemble des
tentatives et des délais d'attente ; `with_cancel(token)` compose l'annulation
externe avec l'échéance. L'une comme l'autre interrompt le sommeil entre deux
tentatives et termine un enfant actif avec `ShellError.Cancelled`.

## Échappement shell (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` prévient l'injection shell dans quatre dialectes de shell :

| Type / Fonction | Surface | Rôle |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`) ; `default_flavour()` (`Posix` sous Linux/macOS, `Cmd` sous Windows) | Sélectionne les règles de mise entre guillemets du shell cible |
| `ShellEscape` | Protocole avec `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Implémentations intégrées : `Text`, `Int`, `Bool`, `&T`, `List<T>` (joint par espaces), `Maybe<T>` (`""` sur `None`), `ShellRaw`. | Contrainte requise pour `${expr}` dans `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Dérogation textuelle sans guillemets sous-jacente à `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Mise entre guillemets pure en une passe par dialecte |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Joint des jetons mis entre guillemets par des espaces |
| `validate_sh` | `fn(s: &Text) -> Bool` | Vérifie l'équilibre des guillemets simples/doubles et l'absence de barre oblique inverse finale |

## Pipelines typés et transducteurs (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` renvoie un `Pipeline<Text, Text>` (`len(&self) -> Int` indique le nombre d'étapes) qui exécute des étapes `Command`
et des étapes sur lignes entrelacées (`with_map`, `with_filter`, `with_take`,
`with_drop`, `with_transducer`) dans l'ordre exact de déclaration. Les étapes
`Command` contiguës se joignent par des tubes shell ; les étapes sur lignes
s'exécutent à leur position déclarée et diffusent leur sortie transformée vers
l'entrée standard (`stdin`) de toute commande suivante avec gestion non
bloquante de la contre-pression, gestion de la sortie anticipée (tube brisé) et
prise en charge de l'annulation. Les pipelines composés uniquement de commandes
s'exécutent directement et préservent à l'identique le code de sortie,
`stderr` et les octets bruts.

Exécutez les pipelines avec `run()`, `run_in(&ctx)`,
`run_with_cancel(&token, grace)` ou
`run_with_cancel_in(&ctx, &token, grace)`, en préservant les limites de
permissions et d'environnement du `ShellContext` actif ou explicite à travers
chaque étape.

`core.shell.transducer` fournit des fabriques orientées shell au-dessus de
`core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}` :

| Catégorie | Exportations |
| --- | --- |
| Opérateurs sans état | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Opérateurs avec état | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Composition | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Puits | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Pilotes | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` consomme `xs` dans l'ordre et s'arrête immédiatement lorsqu'une
étape ou un puits renvoie `ReduceResult.Reduced(acc)`. Pour les replis avec état,
associez `StatefulTransducer.new(initial_state, operation)` à
`let (mut state, operation) = stage.into_parts();` et passez `operation` et
`&mut state` à `transduce_stateful`.

## DSL de commandes typés (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Les trois DSL modélisent les commandes comme des types sommes algébriques dotés
d'atomes raffinés validés (`parse(Text) -> Result<T, ShellError>`), d'un moteur
de rendu avec échappement `.render() -> Text` / `.render_for(ShellFlavour) -> Text`
et d'un exécuteur asynchrone de première classe (`git`, `docker`, `kubectl`) qui
rend la commande et la répartit via `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Atomes et énumérations validés :** `GitUrl.parse`, `GitRefspec.parse`,
  `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat`
  (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Variantes de `GitCmd` :** `Clone`, `Commit`, `Log`, `Push`, `Pull`,
  `Checkout`, `Status`, `Add`, `Diff`.
- **Exécuteur :** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{GitCmd, GitLogFormat, git};

let log = git(GitCmd.Log {
    format:    GitLogFormat.Oneline,
    max_count: Maybe.Some(20),
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
}).await?.ok()?;
```

### `core.shell.dsl.docker` {#core-shell-dsl-docker}

- **Atomes et utilitaires validés :** `DockerImage.parse`, `DockerTag.parse`,
  `PortMapping.tcp(host, container)` / `udp(...)`,
  `VolumeMount.rw(host, container)` / `ro(...)`.
- **Variantes de `DockerCmd` :** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Exécuteur :** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{DockerCmd, DockerImage, docker};
mount core.io.path.PathBuf;

let img = docker(DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],
}).await?.ok()?;
```

### `core.shell.dsl.kubectl` {#core-shell-dsl-kubectl}

`KubectlCmd<R: KubeResource>` paramètre les commandes par un type marqueur
implémentant `KubeResource` :

| Type marqueur | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Atomes et énumérations validés :** `KubeName.parse` (étiquette DNS-1123,
  ≤ 63 caractères), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`,
  `Name`, `Custom(Text)`).
- **Variantes de `KubectlCmd<R>` :** `Apply`, `Get`, `Describe`, `Delete`,
  `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Appeler `render` sur `Logs` ou
  `Exec` pour un marqueur de ressource dont `supports_logs()` /
  `supports_exec()` vaut `false` déclenche une panique.
- **Exécuteur :** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Primitives intégrées pures et utilitaires du système de fichiers (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Opérations intégrées sur les fichiers et `PATH` (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Des implémentations en Verum pur au-dessus de `core.io.fs` et `core.base.env`
évitent de lancer des sous-processus et exposent des erreurs uniformes
`Result<..., ShellError>` :

| Groupe | Fonctions |
| --- | --- |
| Copie / déplacement / suppression | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (bascule sur copie+suppression entre volumes), `rm(path)`, `rm_rf(path)` (réussit si le chemin est déjà absent) |
| Répertoires | `mkdir(path)`, `mkdir_p(path)` |
| Lecture / écriture | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Requêtes et `PATH` | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (vérifie `.exe`/`.cmd`/`.bat` sous Windows), `command_exists(&program)` |
| Utilitaires temporaires | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Globbing sur le système de fichiers (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` renvoie des valeurs `PathBuf` triées
lexicographiquement sous un répertoire de base explicite. `glob`, `glob_files`,
`glob_dirs` et `glob_with_hidden` opèrent depuis le répertoire de travail du
processus. `*` reste à l'intérieur d'un seul composant de chemin, `**` traverse
les séparateurs, `?` correspond à un octet autre qu'un séparateur, et
`[abc]`/`[!abc]` correspondent aux classes de caractères. Le parcours entre dans
les répertoires réels et évite de descendre dans les liens symboliques ; les
motifs invalides renvoient `ShellError.SpawnFailed`.

### Surveillance de chemins (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` sonde le répertoire courant toutes les 200 ms ;
`watch_with(pattern, interval, filter)` configure l'intervalle et `WatchFilter`
(`default()` ignore les correspondances initiales avec un anti-rebond de
100 ms ; `with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` possède
quatre variantes : `Created { path }`,
`Modified { path, prev_mtime, new_mtime }`, `Deleted { path }` et
`Renamed { path }` (toutes exposent `.path()`).

Démarrez les observateurs à l'intérieur d'un `AsyncRuntime` actif, lisez les
événements via `handle.receiver.recv_fut().await` ou `handle.for_each(f).await`,
et arrêtez via `handle.job.kill().await`. Sous macOS, `watch_native(pattern)`
utilise `kqueue` (s'abonnant aux chemins correspondant initialement ; `Modified`
porte des horodatages `Maybe.None`). Sous Linux, la compilation native
d'inotify échoue actuellement ; sous Windows, `watch_native` se replie sur le
sondage.

## Utilitaires textuels purs (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Alternatives pures en processus pour éviter de lancer `grep`, `sed`, `awk`,
`sort`, `uniq` et `wc` :

| Fonction / Type | Signature | Comportement |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Filtre de lignes par sous-chaîne exacte, insensible à la casse ou inversé |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Filtre de lignes par regex / extraction de la première correspondance par ligne correspondante |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Remplacement littéral ou par regex (prend en charge les rétro-références `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Remplacement littéral ligne par ligne |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Extraction de champ indexé à 0 par espaces blancs ou séparateur explicite (`""` si absent) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Tri lexicographique et déduplication consécutive |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes` ; implémente `Clone`, `PartialEq`, `Eq`, `Debug`) | Décompte des lignes, mots et octets |
| `column_format` | `(&List<List<Text>>) -> Text` | Formateur tabulaire à largeur automatique rembourré par espaces |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Enveloppes de transducteurs compatibles avec les pipelines |

## Ressources gérées par CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` et `FileLock` sont des types `affine` qui libèrent
automatiquement les descripteurs OS à la destruction ; `SharedFd` fournit un
partage par comptage de références entre tâches asynchrones.

| Type | API clé | Comportement à la destruction |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Ferme le descripteur `File` sous-jacent |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Ferme le descripteur et supprime le fichier sauf s'il est persisté |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()` ; `LockKind` (`Shared`, `Exclusive`) | Libère le verrou consultatif sur le fichier entier et ferme le fichier |
| `SharedFd` | `new(ShellFd)`, `clone(&self) -> SharedFd` inhérente (pas le protocole `Clone`), `as_raw()`, `is_unique()` | Ferme le descripteur lorsque le dernier clone est détruit |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // verrou consultatif libéré automatiquement ici
```

## Contexte, permissions et `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, pile DI de portée et utilitaires libres (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` encapsule le répertoire de travail, les surcharges additives
d'environnement, le dialecte de shell, le binaire shell, `PermissionSet`, un
`MockLayer` optionnel, `verbose` et `dry_run` :

- **Constructeurs :** `ShellContext.default()`, `ShellContext.for_tests()`
  (mock vide strict + `PermissionSet.deny_all()`), `ShellContext.at(path)`,
  `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Constructeurs chaînables :** `with_cwd`, `with_env`, `with_flavour`,
  `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Utilitaires de résolution :** `effective_cwd() -> Maybe<Text>`,
  `configure_command(&mut Command)`, `resolve_shell() -> Text`,
  `shell_command_flag() -> Text`.
- **Utilitaires libres :** `cwd() -> Maybe<Text>`,
  `cd(path: &Text) -> ShellContext`,
  `set_env(key: &Text, value: &Text) -> ShellContext` — chacun lit le
  `ShellContext` actif via `current_shell_context()` et dérive une copie mise à
  jour sans faire muter l'état global du processus.

`core.shell.context` maintient une pile de `ShellContext` de portée sûre vis-à-vis
des fils, protégée par `Mutex`, consultée par `sh`, `sh_check`, `run`,
`sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor`
(lorsque `.with_context(...)` n'est pas défini) et `cwd` / `cd` / `set_env` :

| Fonction / Type | Signature | Comportement |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Renvoie un clone instantané du `ShellContext` au sommet, en se repliant sur `ShellContext.default()` lorsque la pile est vide |
| `push_shell_context` | `fn(ctx: ShellContext)` | Empile `ctx` comme `ShellContext` actif |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Dépile et renvoie le `ShellContext` empilé le plus récemment, s'il y en a un |
| `set_shell_context` | `fn(ctx: ShellContext)` | Remplace le `ShellContext` actif au sommet de la pile (ou l'empile lorsqu'elle est vide) |
| `reset_shell_context` | `fn()` | Efface tous les cadres installés, restaurant `ShellContext.default()` |
| `ShellContextGuard` | `affine` ; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Garde RAII qui empile `ctx` à l'entrée et le dépile automatiquement à `Drop` (ou plus tôt via `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Exécute `body` dans `ShellContextGuard.enter(ctx)`, en restaurant le contexte précédent au retour ou lors du déroulement de pile |

Pour les tâches asynchrones concurrentes nécessitant une isolation par tâche
sans toucher à la pile ambiante du processus, passez `&ctx` explicitement avec
`sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`,
`ShellCommand.{run_in, run_check_in}` ou `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Installation RAII de portée sur la pile ShellContext active :
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // ShellContext précédent restauré ici

    // Contexte explicite par appel (isolé par tâche, sans mutation de la pile ambiante) :
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Utilitaire synchrone de portée :
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Permissions shell (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` porte des listes blanches optionnelles indépendantes (`run`,
`fs_read`, `fs_write`, `net`, `env`) aux côtés du type somme `PermissionKind`
(`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Partez de
`PermissionSet.deny_all()` et activez des capacités via `with_run`,
`with_fs_read`, `with_fs_write`, `with_net` et `with_env`, ou utilisez
`PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` fait correspondre un chemin de programme exact ou son nom de base.
- `check_fs_read` / `check_fs_write` comparent des chemins absolus normalisés
  lexicalement à des répertoires littéraux (couvrant les descendants) ou à des
  motifs glob.
- `check_net(host, port)` fait correspondre des hôtes exacts, des domaines avec
  joker (`*.example.invalid:443`) et des CIDR IPv4/IPv6 (`[::1]:22`) ; le port
  `0` demande une vérification sur l'hôte uniquement.
- `check_env` fait correspondre les noms complets de variables.
- `parse_frontmatter(source)` analyse les directives `// !@permission(...)` sur
  une base `deny_all()` (ou renvoie `unrestricted()` lorsqu'aucune directive
  n'est présente).

### `MockLayer` — scripts shell testables {#8-mocklayer-testable-shell-scripts}

Construisez un contexte simulé à partir d'une liste de valeurs `MockResponse` à
l'aide de `MockResponse.success(pattern, stdout)` et
`MockResponse.failure(pattern, stderr, code)` :

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, MockResponse,
    sh_check, sh_check_in, ShellError,
};

async fn test_deploy_commands() -> Result<(), ShellError> {
    let ctx = ShellContext.mock([
        MockResponse.success("git status", "On branch main\nnothing to commit\n"),
        MockResponse.success("docker ps", ""),
    ]);

    // Répartition avec contexte explicite (aucun sous-processus lancé) :
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Ou installation sur la pile ambiante de portée pour que les utilitaires imbriqués héritent du mock :
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` est strict (`strict_no_match = true`, levant
`ShellError.SpawnFailed` sur les commandes non appariées) ;
`MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` laisse passer
en cas d'absence de correspondance. L'appariement vérifie d'abord la commande
exacte, puis l'inclusion comme sous-chaîne, puis le joker `"*"`. Lorsque vous
pilotez un `MockLayer` directement dans des tests unitaires via
`mock.dispatch(&cmd)`, `mock.recorded_calls()` renvoie le journal des commandes
réparties.

## Tâches d'arrière-plan et streaming (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Tâches d'arrière-plan (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Appelez `background(command)` ou `background_with_grace(command, grace)` à
l'intérieur d'une tâche asynchrone active pour obtenir un `JobHandle`
(`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`).
`wait()` comme `kill()` consomment le descripteur ; attendre `JobWait` renvoie
`Result<ShellResult, ShellError>`.

| Orchestrateur | Signature | Sémantique |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Attend tous les descripteurs dans l'ordre d'entrée |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Exécute toutes les commandes concurremment ; les erreurs n'interrompent pas les tâches sœurs |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Plafonne les commandes concurrentes lorsque `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Annule les pairs dès la première erreur ou sortie non nulle ; attend le nettoyage avant de renvoyer la première erreur |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Exécution structurée par nurserie ; les sorties non nulles se traduisent par des `NonZeroExit` par élément |

### Streaming de lignes borné (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` renvoie un `LineStream`
(`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, méthodes
`collect()` et `for_each(f)`). `StreamConfig` garde ses champs privés ; `StreamConfig.default()` définit `buffer = 256`,
`on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`,
`max_memory = 16 MiB` ; les préréglages `StreamConfig.lossy(cap)` (`DropOldest`)
et `StreamConfig.sampled(cap, interval)` (`Sample(interval)`), ainsi que
`OverflowPolicy.DropNewest` et
`OverflowPolicy.Coalesce(fn(Text, Text) -> Text)`, contrôlent la
contre-pression. `stream_lines(&command)` encapsule ceci en générateur
asynchrone avec `max_memory = 0`.

## Invites interactives, progression et signaux (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Invites interactives (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Affiche l'invite et lit une ligne (`input_opt` renvoie `Maybe.None` sur EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Renvoie `default` sur une saisie vide |
| `input_required` | `(&Text) -> Text` | Redemande jusqu'à obtenir une saisie non vide |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Redemande en affichant `× <msg>` jusqu'à ce que le validateur renvoie `Result.Ok` |
| `password` | `(&Text) -> Text` | Lit une ligne de mot de passe (les adaptateurs de désactivation d'écho par plateforme sont actuellement sans effet, de sorte que la saisie s'affiche encore jusqu'au câblage des intrinsèques d'écho terminal) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (`false` par défaut) ou `[Y/n]` (`true` par défaut) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Sélection dans un menu numéroté (affichage indexé à 1 ; `multi_select` renvoie des indices à base 0) |

### Barres de progression et indicateurs rotatifs (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, implémente `Drop`) : `Progress.new(label, total)`,
  `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`),
  `.advance()`, `.set(current)`, `.done(message)`. Affiche le temps écoulé et
  l'ETA via retour chariot.
- `Spinner` (`@must_consume`, implémente `Drop`) : `Spinner.start(label)` lance
  une animation asynchrone sur le runtime courant avec `SpinnerFrames.dots()` ;
  `.stop(message) -> SpinnerStop` renvoie un `Future` qui annule la tâche,
  efface la ligne et affiche le message final.

### Interception de signaux (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Élément | Signature | Comportement |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installe un gestionnaire de signal de processus sans environnement capturé |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Installe un gestionnaire pour `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Enregistre `handler` sur `Int`, `Term` et `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Installation à portée limitée avec restauration RAII via `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Ignore `sig` pendant `body`, puis rétablit la disposition |
| `SignalGuard` | `affine`, `@must_consume` ; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Rétablit la disposition OS antérieure à `release()` ou `Drop` |

Passer un signal non interceptable (`Signal.Kill` ou `Signal.Stop`) à `trap` ou `SignalGuard.install` renvoie `Result.Err(SignalError.Uncatchable(sig))` sans modifier les dispositions de signaux du processus.

## Configuration de script typée par raffinement (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` fournit des atomes de configuration analysés qui rejettent
les entrées invalides avec `ShellError.SpawnFailed` :

| Type | Contrat de validation | Accesseurs |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — exige au moins un élément | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — vérifie `min <= len <= max` ; implémente `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — correspond à `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — rejette les octets NUL (`\0`) imbriqués | `as_text()` |
| `SemVerRef` | `parse(s)` — chaîne de version sémantique | `as_text()` |
| `PortNumber` | `parse(n)` — entier dans `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — nom d'hôte RFC-1123, ≤ 253 caractères | `as_text()` |
| `S3Bucket` | `parse(s)` — 3 à 63 caractères minuscules/chiffres/points/tirets, sans `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — combine `KubeName`, `SemVerRef`, `KubeNamespace`, chemin `.yaml`/`.yml` et `timeout: PortNumber` | Champs publics (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Utilitaires de script (`core.shell.script`) {#script}

Utilitaires tout-en-un pour les scripts shell autonomes `#!/usr/bin/env verum` :

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Renvoie les arguments CLI fournis par l'utilisateur (hors `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Renvoie le `n`-ième argument utilisateur (indexé à 0) |
| `args_count` | `fn() -> Int` | Nombre d'arguments utilisateur |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Quitte immédiatement avec `code`, `0` ou `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Écrit `msg` sur stderr et quitte avec `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Analyse l'en-tête `// !@permission(...)` en un `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Lit `path` et appelle `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Quitte avec `0` sur `Result.Ok(())`, ou écrit `error: ...` sur stderr et quitte avec `1` sur `Result.Err` |

```verum
mount core.shell.script.{arg, die, script_main};
mount core.shell.{sh_check, ShellError};

async fn run_task() -> Result<(), ShellError> {
    let target = match arg(0) {
        Maybe.Some(t) => t,
        Maybe.None => die(&"usage: deploy.vr <environment>", 2),
    };
    let out = sh_check(&f"echo Deploying to {target}").await?;
    print(f"{out.stdout()}");
    Result.Ok(())
}

async fn main() {
    script_main(run_task().await).await;
}
```

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` et `default_flavour` couverts ; les méthodes d'itération par caractère d'`Escaper` sont testées au niveau du langage) |
| `core.shell.command` | **partial** | [core-tests/shell/command](https://github.com/verum-lang/verum/tree/main/core-tests/shell/command) |
| `core.shell.context` | **partial** | [core-tests/shell/context](https://github.com/verum-lang/verum/tree/main/core-tests/shell/context) |
| `core.shell.permissions` | **partial** | [core-tests/shell/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/shell/permissions) |
| `core.shell.result` | **partial** | [core-tests/shell/result](https://github.com/verum-lang/verum/tree/main/core-tests/shell/result) |
| `core.shell.builtins` | **partial** | [core-tests/shell/builtins](https://github.com/verum-lang/verum/tree/main/core-tests/shell/builtins) |
| `core.shell.executor` | **unverified** | [core-tests/shell/executor](https://github.com/verum-lang/verum/tree/main/core-tests/shell/executor) |
| `core.shell.jobs` | **unverified** | [core-tests/shell/jobs](https://github.com/verum-lang/verum/tree/main/core-tests/shell/jobs) |
| `core.shell.pipeline` | **partial** | [core-tests/shell/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/shell/pipeline) |
| `core.shell.stream` | **unverified** | [core-tests/shell/stream](https://github.com/verum-lang/verum/tree/main/core-tests/shell/stream) |
| `core.shell.text_utils` | **partial** | [core-tests/shell/text_utils](https://github.com/verum-lang/verum/tree/main/core-tests/shell/text_utils) |
| `core.shell.verify` | **partial** | [core-tests/shell/verify](https://github.com/verum-lang/verum/tree/main/core-tests/shell/verify) |
| `core.shell.dsl.git` | **partial** | [core-tests/shell/dsl/git](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/git) |
| `core.shell.dsl.docker` | **partial** | [core-tests/shell/dsl/docker](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/docker) |
| `core.shell.dsl.kubectl` | **partial** | [core-tests/shell/dsl/kubectl](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/kubectl) |
| `core.shell.glob` | **partial** | [core-tests/shell/glob](https://github.com/verum-lang/verum/tree/main/core-tests/shell/glob) |
| `core.shell.progress` | **partial** | [core-tests/shell/progress](https://github.com/verum-lang/verum/tree/main/core-tests/shell/progress) |
| `core.shell.resources` | **partial** | [core-tests/shell/resources](https://github.com/verum-lang/verum/tree/main/core-tests/shell/resources) |
| `core.shell.script` | **partial** | [core-tests/shell/script](https://github.com/verum-lang/verum/tree/main/core-tests/shell/script) |
| `core.shell.signal` | **partial** | [core-tests/shell/signal](https://github.com/verum-lang/verum/tree/main/core-tests/shell/signal) |
| `core.shell.transducer` | **partial** | [core-tests/shell/transducer](https://github.com/verum-lang/verum/tree/main/core-tests/shell/transducer) |
| `core.shell.watch` | **partial** | [core-tests/shell/watch](https://github.com/verum-lang/verum/tree/main/core-tests/shell/watch) |
| `exec`, `interactive` | **unverified** | Aucun répertoire de suite autonome pour l'instant |

## Voir aussi {#see-also}

- [Livre de recettes : scripts shell](../cookbook/shell-scripting.md) — recettes pratiques `core.shell`.
- [Livre de recettes : construire un outil CLI](../cookbook/cli-tool.md) — combiner `core.cli` et `core.shell`.
- [Mode script](../getting-started/script-mode.md) — scripts autonomes, shebangs et bac à sable `--allow` de la CLI.
- [`core.cli`](./cli.md) — analyse et vérification déclaratives d'arguments CLI.
- [`core.script`](./script.md) — embarquer des scripts Verum dans un programme hôte Verum.
- [`core.io`](./io.md) — primitives sous-jacentes de fichiers et de processus.
- [`core.context`](./context.md) — substrat d'injection de dépendances pour `ShellContext`.
