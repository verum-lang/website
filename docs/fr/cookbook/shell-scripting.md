---
title: Scripts shell
description: "Scripts shell de qualité production avec échappement sûr vis-à-vis des types, concurrence structurée, DSL de commandes typés et vérification."
locale: "fr"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "a3f074e93c2d0ec4"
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

## Distribution par littéral étiqueté avec échappement automatique {#tagged-literal-dispatch-with-auto-escape}

La primitive fondamentale est le littéral étiqueté `sh#"..."`. Chaque `${expr}`
à l'intérieur du littéral passe automatiquement par le protocole
`ShellEscape`, de sorte que les données utilisateur ne peuvent pas sortir
de leur forme protégée :

`sh#"..."` construit une valeur `ShellCommand` — échappée automatiquement, mais pas encore
exécutée. Son exécution est une étape distincte et explicite (`.run()` ou
`.run_check()`, toutes deux `async`), comme dans chaque exemple ci-dessous :

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> using [ShellContext] {
    sh#"echo ${user_input}".run_check().await?;     // sûr — même si user_input vaut "'; rm -rf /"
    Result.Ok(())
}
```

Lorsque vous souhaitez réellement injecter du texte shell non échappé (rare, dangereux),
utilisez `$unsafe{...}` à l'intérieur d'un bloc `unsafe` :

```verum
async fn tail_service_errors() -> Result<(), ShellError> using [ShellContext] {
    let raw_pipeline: Text = "grep error | head -10".into();
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Recettes rapides {#quick-recipes}

### Exécuter une commande et capturer la sortie {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> using [ShellContext] {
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
async fn feature_commit_count() -> Result<Int, ShellError> using [ShellContext] {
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

async fn pod_count() -> Result<Int, ShellError> using [ShellContext] {
    let result = sh#"kubectl get pods -o json".run_check().await?;
    let value  = parse(&result.text()).map_err(|e| ShellError.ParseError {
        command: "kubectl get pods -o json".to_text(),
        format:  "json".to_text(),
        cause:   f"{e}",
    })?;
    let count = match &value {
        JsonValue.JsonObject(fields) => match fields.get(&"items".to_text()) {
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
async fn ci() using [ShellContext] {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Diffuser en continu une sortie de longue durée {#stream-long-running-output}

```verum
async fn tail_logs() using [ShellContext] {
    for await line in stream_lines(&"journalctl -u myservice -f".into()) {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
}
```

Pour les producteurs très rapides, utilisez la variante bornée avec une politique de débordement explicite :

```verum
let mut stream = stream_lines_bounded(
    &"vmstat 1".into(),
    StreamConfig.lossy(16),
).await?;
stream.for_each(|line| {
    update_metrics(line);
    true
}).await?;
```

### Annulation avec délai de grâce {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(d#"30s");
match sh_with_cancel(&"./long-task.sh".into(), &token, d#"5s").await {
    Ok(r)  => print(r.text()),
    Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Err(e) => die(&f"{e}", 1),
}
```

L'exécuteur envoie d'abord `SIGTERM`, attend jusqu'à `5s` une sortie gracieuse,
puis escalade vers `SIGKILL` — conformément aux conventions standard d'arrêt Unix.

### Nouvelle tentative avec recul exponentiel {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(d#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh".into(), []).await?;
```

## DSL de commandes typés {#typed-command-dsls}

Pour les outils fréquemment invoqués, préférez les types algébriques de commandes à
`sh#` en texte libre. Chaque DSL fournit des atomes d'arguments à types de raffinement et une
méthode `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git".into())?;
git(GitCmd.Clone {
    url, dest: Some(PathBuf.from("/tmp/work")),
    depth: Some(1), branch: Some(GitBranch.parse("main".into())?),
    recurse_submodules: false,
}).await?;
```

Les URL et refspecs invalides sont rejetées à la construction :

```verum
GitUrl.parse("'; rm -rf /".into())?;     // Err — raffinement violé
```

### Docker {#docker}

```verum
let image = DockerImage.parse("myorg/api:1.2.3".into())?;
docker(DockerCmd.Run {
    image, cmd: ["serve".into()],
    env: [("PORT".into(), "8080".into())],
    volumes: [VolumeMount.rw(PathBuf.from("/data"), PathBuf.from("/app/data"))],
    ports: [PortMapping.tcp(8080, 8080)],
    rm: true, detach: true, name: Some("api".into()),
}).await?;
```

### Kubectl {#kubectl}

Le DSL kubectl est paramétré sur le type de ressource, de sorte que les appels sémantiquement
incohérents ne passent pas la vérification de types :

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz".into())?,
    namespace: Some(KubeNamespace.parse("default".into())?),
    container: None, follow: true, tail: Some(100), since: None,
};
kubectl(cmd).await?;

// KubectlCmd<ConfigMap> ne supporte PAS .Logs — ce serait une erreur de type.
```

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
let name = input_required(&"Project name: ".into());
let template = select(&"Template:".into(), &[
    ("CLI App".into(), "cli"),
    ("Web Service".into(), "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ".into());
```

## Indicateurs de progression {#progress-indicators}

```verum
async fn build_and_release() -> Result<(), ShellError> using [ShellContext] {
    let mut progress = Progress.new("Building".into(), 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released".into());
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

## Testabilité — contexte simulé {#testability-mock-context}

Construisez des réponses simulées `ShellContext.mock([...])` pour tester la
logique shell sans lancer de processus réels :

```verum
@test
fn mock_context_records_responses() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply".into(), "created".into()),
        MockResponse.success("kubectl rollout".into(), "rolled out".into()),
    ]);
    // Transmettez `ctx` explicitement aux fonctions testées ;
    // `provide ShellContext = ctx` n'est pas encore relié à la
    // répartition de `sh()` / `sh_check()` dans `core.shell.exec`.
}
```

Voir [stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
pour les limites actuelles de la répartition de `ShellContext`.

## Voir aussi {#see-also}

- [stdlib → shell](../stdlib/shell.md) — référence complète de l'API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implémentation
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — couverture de vérification de types
