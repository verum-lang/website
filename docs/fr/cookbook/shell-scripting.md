---
title: Scripts shell
description: "Scripts shell de qualité production avec échappement sûr vis-à-vis des types, concurrence structurée, DSL de commandes typés et vérification."
locale: "fr"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/fr/docs/cookbook/shell-scripting"
---

# Scripts shell {#shell-scripting}

Le framework de scripts shell de Verum (`core/shell/`) remplace les scripts ad hoc de type `bash`
ou `zx` par un environnement d'exécution entièrement typé et vérifiable qui s'adapte
des commandes en une ligne aux démons de longue durée. Tout ce qui suit
suppose un unique import :

```verum
mount core.shell.*;
```

Cela met à portée l'exécuteur (`run`, `sh`, `Executor`), les aides à la concurrence
structurée (`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`), la diffusion en continu (`stream_lines`),
les DSL de commandes typés (`git`, `docker`, `kubectl`), les primitives intégrées (`cp`, `which`,
`mkdir_p`), les invites interactives (`input`, `confirm`, `password`), les indicateurs de
progression (`Progress`, `Spinner`), ainsi que les aides de configuration à types de raffinement.

Pour la référence complète de l'API, voir
[stdlib → shell](../stdlib/shell.md).

## Démarrage rapide {#quick-start}

Échappez en toute sécurité des arguments non fiables pour les shells POSIX avec `Escaper.posix` et
validez la syntaxe des commandes avec `validate_sh` :

```verum
mount core.shell.escape.{Escaper, validate_sh};

fn main() {
    assert(Escaper.posix_safe_unquoted(&"plain-arg"));
    assert(!Escaper.posix_safe_unquoted(&"hello world"));

    let escaped = Escaper.posix(&"'; rm -rf /");
    assert(escaped.starts_with(&"'"));
    assert(escaped.ends_with(&"'"));
    assert(validate_sh(&"echo hello"));
    print(f"shell ok: {escaped}");
}
```

## Choisir une API d’exécution shell {#choosing-a-shell-api}

| Besoin | API | Échappé automatiquement ? | Notes |
|---|---|---|---|
| Commande rapide avec variables interpolées | `sh#"cmd ${arg}".run_check().await?` | Oui (`ShellEscape`) | Choix par défaut ; échoue si le code de sortie est non nul |
| Inspecter le code de sortie sans échouer s’il est non nul | `sh#"cmd ${arg}".run().await` | Oui (`ShellEscape`) | Retourne `ShellResult` directement avec `code()`, `success()`, `text()`, `stderr()` |
| Lire une grande sortie stdout ligne par ligne en flux | `stream_lines(cmd)` | Oui | Mémoire constante pour suivre des journaux ou de grands tubes |
| Arguments programmatiques, variables d’env, délais, tentatives | `Executor` / `Pipeline` | Oui (liste argv) | Idéal pour les bibliothèques réutilisables et les pipelines structurés |
| Constructeurs de sous-commandes typés | `core.shell.dsl.{git, docker, kubectl}` | Oui | Drapeaux typés et sorties structurées pour les outils CLI courants |

## Distribution par littéral étiqueté avec échappement automatique {#tagged-literal-dispatch-with-auto-escape}

La primitive fondamentale est le littéral étiqueté `sh#"..."`. Chaque `${expr}`
à l'intérieur du littéral passe automatiquement par le protocole
`ShellEscape`, de sorte que les données utilisateur ne peuvent pas sortir
de leur forme protégée :

`sh#"..."` construit une valeur `ShellCommand` — échappée automatiquement, mais pas encore
exécutée. Son exécution est une étape distincte et explicite (`.run()` ou
`.run_check()`, toutes deux `async`), lisant le `ShellContext` local au thread
actif (`core.shell.context.current_shell_context()`, ou passez un contexte
explicite avec `.run_in(&ctx)` / `.run_check_in(&ctx)`) :

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // sûr — même si user_input vaut "'; rm -rf /"
    Result.Ok(())
}
```

Lorsque vous souhaitez réellement injecter du texte shell non échappé (rare, dangereux),
utilisez `$unsafe{...}` à l'intérieur d'un bloc `unsafe` :

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Recettes rapides {#quick-recipes}

### Exécuter une commande et capturer la sortie {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, espaces de bord supprimés
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Enchaîner plusieurs commandes par tube {#pipe-through-several-commands}

`Text` ne possède pas de méthode `parse` — la conversion est un protocole `from_str` appelé
**sur le type cible**, et non chaîné sur la chaîne source :

```verum
async fn feature_commit_count() -> Result<Int, ShellError> {
    let result = sh#"git log --oneline | grep feat: | wc -l".run_check().await?;
    let count: Int = Int.from_str(&result.text()).map_err(|e| ShellError.ParseError {
        command: "git log --oneline | grep feat: | wc -l".to_text(),
        format:  "int".to_text(),
        cause:   e.message,
    })?;
    Result.Ok(count)
}
```

### Analyser une sortie JSON dans une valeur typée {#parse-json-output-into-a-typed-value}

Il n'existe pas de mécanisme général « analyser du texte JSON comme type `T` ». Le seul
protocole de JSON typé vers valeur dans la stdlib (`JsonDeserialize<T>`) appartient
à l'extracteur de corps de requête HTTP de Weft — il est câblé sur les vérifications de `Content-Type`
et les codes d'état HTTP, et n'est pas disponible pour du texte arbitraire. Ce qui est
disponible de manière générale est `core.encoding.json.parse`, qui renvoie un arbre
`JsonValue` non typé que vous parcourez manuellement :

```verum
mount core.encoding.json.{parse, JsonValue, JsonError};

type Pod is { name: Text, ready: Bool };

async fn pod_count() -> Result<Int, ShellError> {
    let result = sh#"kubectl get pods -o json".run_check().await?;
    let value  = parse(&result.text()).map_err(|e| ShellError.ParseError {
        command: "kubectl get pods -o json".to_text(),
        format:  "json".to_text(),
        cause:   f"{e}",
    })?;
    let count = match &value {
        JsonValue.JsonObject(fields) => match fields.get("items") {
            Maybe.Some(JsonValue.JsonArray(items)) => items.len(),
            _ => 0,
        },
        _ => 0,
    };
    Result.Ok(count)
}
```

Si votre programme a besoin d'enregistrements `Pod` complets plutôt que d'un décompte, étendez
la branche de correspondance ci-dessus champ par champ (`JsonValue.JsonString` pour `name`,
`JsonValue.JsonBool` pour `ready`) ; il n'existe pas aujourd'hui de dérivation qui le fasse pour
vous en dehors du chemin des gestionnaires Weft.

### Exécuter des commandes en parallèle {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Diffuser en continu une sortie de longue durée {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Pour les producteurs très rapides, utilisez la variante bornée avec une politique de débordement explicite :

```verum
let mut stream = stream_lines_bounded(
    &"vmstat 1",
    StreamConfig.lossy(16),
).await?;
stream.for_each(|line| {
    update_metrics(line);
    true
}).await?;
```

### Annulation avec délai de grâce {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

L'exécuteur envoie d'abord `SIGTERM`, attend jusqu'à `5s` une sortie gracieuse,
puis escalade vers `SIGKILL` — conformément aux conventions standard d'arrêt Unix.

### Nouvelle tentative avec recul exponentiel {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## DSL de commandes typés {#typed-command-dsls}

Pour les outils fréquemment invoqués, préférez les types algébriques de commandes à
`sh#` en texte libre. Chaque DSL fournit des atomes d'arguments à types de raffinement et une
méthode `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Les URL et refspecs invalides sont rejetées à la construction :

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — raffinement violé
```

### Docker {#docker}

```verum
let image = DockerImage.parse("myorg/api:1.2.3")?;
docker(DockerCmd.Run {
    image, cmd: ["serve"],
    env: [("PORT", "8080")],
    volumes: [VolumeMount.rw(PathBuf.from("/data"), PathBuf.from("/app/data"))],
    ports: [PortMapping.tcp(8080, 8080)],
    rm: true, detach: true, name: Maybe.Some("api"),
}).await?;
```

### Kubectl {#kubectl}

Le DSL kubectl est paramétré sur un type marqueur `KubeResource` (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), qui fournit le
nom de la ressource et ses indicateurs de capacité (`supports_logs()`,
`supports_exec()`) :

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Lors du rendu de `KubectlCmd.Logs` ou `KubectlCmd.Exec`, `render()` vérifie
`R.supports_logs()` et `R.supports_exec()` à l'exécution et déclenche une
panique si la méthode est invoquée sur une ressource qui ne prend pas en charge
cette opération (par exemple `KubectlCmd<ConfigMap>.Logs`).

## Primitives intégrées (sans création de processus) {#built-ins-no-spawning}

Implémentations en pur Verum des opérations courantes sur les fichiers. Plus rapides que de lancer
`cp`/`rm`/`which` à chaque appel, et portables à l'identique sur toutes les plateformes :

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Configurations à types de raffinement {#refinement-typed-configurations}

`core/shell/verify.vr` fournit des atomes de raffinement réutilisables. Les constructeurs
renvoient `Err` sur entrée invalide. `NonEmpty.from_list` accepte une liste possédée
et signale `ShellError.SpawnFailed` pour une entrée vide. Pour une entrée non vide,
`first()` emprunte son premier élément et `into_list()` renvoie les
éléments dans leur ordre d'origine.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` vérifie également le nom du service, la version, l'espace de noms,
l'extension du manifeste et le délai d'expiration.

## Invites interactives {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Indicateurs de progression {#progress-indicators}

```verum
async fn build_and_release() -> Result<(), ShellError> {
    let mut progress = Progress.new("Building", 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released");
    Result.Ok(())
}
```

Démarrez l'indicateur rotatif depuis une tâche sur l'environnement d'exécution actif. Un téléchargement peut conserver la poignée renvoyée jusqu'à son événement d'achèvement. Renvoyez la future d'arrêt au planificateur pour afficher le nombre final d'octets une fois l'animation arrêtée. La destruction de la poignée annule l'animation et efface la ligne.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Permissions (en-tête) {#permissions-frontmatter}

Pour les scripts Verum autonomes exécutés via `verum` ou `verum run`, déclarez
les autorisations appliquées à l'exécution dans un bloc de métadonnées TOML
`// /// script` (et étendez-les ou remplacez-les avec `--allow`, `--allow-all`
ou `--deny-all`) :

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Consultez [Mode script — Bac à sable par permissions](../getting-started/script-mode.md#frontmatter)
pour la grammaire complète des permissions CLI en Tier 0 et Tier 1 AOT.

Au niveau bibliothèque, `core.shell.permissions.parse_frontmatter` et
`bootstrap_from_file` analysent également les directives `// !@permission(...)`
en un `PermissionSet` / `ShellContext` interrogeable directement (`check_run`,
`check_fs_read`, `check_fs_write`, `check_net`, `check_env`) :

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## `ShellContext` de portée et tests avec des mocks {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` gère une pile sûre vis-à-vis des fils de valeurs
`ShellContext` (répertoire de travail, surcharges additives d'environnement,
dialecte de shell, permissions et `MockLayer`) lue automatiquement par `sh`,
`sh_check`, `run`, `sh_with_cancel`, `run_with_cancel` et les littéraux
`sh#"..."` :

- **Portée synchrone** : `with_shell_context(ctx, || { ... })` empile `ctx`,
  exécute la fermeture et restaure le contexte précédent au retour ou lors du
  déroulement de pile.
- **Garde RAII (idéal pour `async fn`)** : `let _guard = ShellContextGuard.enter(ctx);`
  empile `ctx` et le dépile automatiquement lorsque `_guard` est détruit (ou
  plus tôt via `guard.release()`). Lisez l'instantané actif à tout moment avec
  `current_shell_context()`.
- **Répartiteurs explicites par appel** : `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` et `ShellCommand.{run_in, run_check_in}` s'exécutent sous
  un `&ShellContext` explicite sans toucher à la pile ambiante — idéal pour les
  tâches concurrentes dans une `nursery`.
- **`Executor` lié** : `Executor.new().with_context(ctx)` attache un
  `ShellContext` directement au pipeline de délai d'expiration, de reprise et
  d'annulation d'un exécuteur.

Construisez des réponses simulées `ShellContext.mock([...])` pour tester la
logique shell de manière hermétique sans lancer de processus réels :

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Contexte ambiant de portée via garde RAII (intercepte sh#"..." / sh_check) :
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Répartition explicite par appel (zéro mutation ambiante) :
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor lié à un contexte simulé :
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Utilisez `ShellContext.for_tests()` pour obtenir une couche de mock vide
stricte associée à `PermissionSet.deny_all()`, et `cd(&path)` /
`set_env(&key, &val)` pour dériver des contextes modifiés à partir de
`current_shell_context()`. Voir
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
pour l'ordre de priorité d'appariement (exact → sous-chaîne → joker `"*"`) et
`recorded_calls()`.

## Voir aussi {#see-also}

- [stdlib → shell](../stdlib/shell.md) — référence complète de l'API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implémentation
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — couverture de vérification de types
