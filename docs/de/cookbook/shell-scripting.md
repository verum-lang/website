---
title: Shell-Scripting
description: Produktionsreife Shell-Skripte mit typsicherem Escaping, strukturierter Nebenläufigkeit, typisierten Befehls-DSLs und Verifikation.
locale: "de"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/de/docs/cookbook/shell-scripting"
---

# Shell-Scripting {#shell-scripting}

Verums Shell-Scripting-Framework (`core/shell/`) ersetzt Ad-hoc-Skripte in
`bash` oder im Stil von `zx` durch eine vollständig typisierte,
verifizierbare Laufzeitumgebung, die vom Einmal-Einzeiler bis zum langlebigen
Daemon skaliert. Alles Folgende setzt einen einzigen Import voraus:

```verum
mount core.shell.*;
```

Dadurch gelangen der Executor (`run`, `sh`, `Executor`), Hilfsfunktionen für
strukturierte Nebenläufigkeit (`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`),
Streaming (`stream_lines`), typisierte Befehls-DSLs (`git`, `docker`,
`kubectl`), eingebaute Funktionen (`cp`, `which`, `mkdir_p`), interaktive
Eingabeaufforderungen (`input`, `confirm`, `password`), Fortschrittsanzeigen
(`Progress`, `Spinner`) und die mit Verfeinerungstypen versehenen
Konfigurationshelfer in den Gültigkeitsbereich.

Die vollständige API-Referenz finden Sie unter
[stdlib → shell](../stdlib/shell.md).

## Schnellstart {#quick-start}

Maskieren Sie nicht vertrauenswürdige Argumente mit `Escaper.posix` sicher für POSIX-Shells
und validieren Sie die Befehlssyntax mit `validate_sh`:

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

## Die passende Shell-Ausführungs-API wählen {#choosing-a-shell-api}

| Anwendungsfall | API | Auto-Escaping? | Hinweise |
|---|---|---|---|
| Schneller Befehl mit interpolierten Variablen | `sh#"cmd ${arg}".run_check().await?` | Ja (`ShellEscape`) | Standardwahl; schlägt bei Exit-Code ungleich null fehl |
| Exit-Code prüfen, ohne bei ungleich null abzubrechen | `sh#"cmd ${arg}".run().await` | Ja (`ShellEscape`) | Liefert `ShellResult` direkt mit `code()`, `success()`, `text()`, `stderr()` |
| Große Stdout-Ausgabe zeilenweise streamen | `stream_lines(cmd)` | Ja | Konstanter Speicherbedarf für Log-Tailing oder große Pipes |
| Programmatische Argumente, Env-Variablen, Timeouts, Retries | `Executor` / `Pipeline` | Ja (`argv`-Liste) | Ideal für wiederverwendbare Bibliotheken und strukturierte Pipelines |
| Typisierte Unterbefehls-Builder | `core.shell.dsl.{git, docker, kubectl}` | Ja | Typisierte Flags und strukturierte Ausgaben für gängige CLI-Tools |

## Tagged-Literal-Dispatch mit Auto-Escape {#tagged-literal-dispatch-with-auto-escape}

Das grundlegende Primitiv ist das Tagged Literal `sh#"..."`. Jedes `${expr}`
innerhalb des Literals wird automatisch durch das `ShellEscape`-Protokoll
geleitet, sodass Benutzerdaten nicht aus ihrer gequoteten Form ausbrechen
können:

`sh#"..."` erstellt einen `ShellCommand`-Wert — automatisch escaped, aber
noch nicht ausgeführt. Die Ausführung ist ein separater, expliziter Schritt
(`.run()` oder `.run_check()`, beide `async`), wobei der aktive Thread-lokale
`ShellContext` gelesen wird (`core.shell.context.current_shell_context()`, oder
übergeben Sie einen expliziten Kontext mit `.run_in(&ctx)` /
`.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // sicher — selbst wenn user_input "'; rm -rf /" ist
    Result.Ok(())
}
```

Wenn Sie wirklich unescapten Shell-Text einfügen wollen (selten, gefährlich),
verwenden Sie `$unsafe{...}` innerhalb eines `unsafe`-Blocks:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Schnelle Rezepte {#quick-recipes}

### Befehl ausführen und Ausgabe erfassen {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, getrimmt
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Durch mehrere Befehle pipen {#pipe-through-several-commands}

`Text` hat keine `parse`-Methode — die Konvertierung ist ein
`from_str`-Protokoll, das **auf dem Zieltyp** aufgerufen wird, nicht auf der
Quellzeichenkette verkettet:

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

### JSON-Ausgabe in einen typisierten Wert parsen {#parse-json-output-into-a-typed-value}

Es gibt keine allgemeine Funktion „JSON-Text als Typ `T` parsen“. Das
einzige Protokoll für typisiertes JSON-zu-Wert in der Standardbibliothek
(`JsonDeserialize<T>`) gehört zu Wefts HTTP-Request-Body-Extractor — es ist
an `Content-Type`-Prüfungen und HTTP-Statuscodes gekoppelt und steht nicht
für beliebigen Text zur Verfügung. Allgemein verfügbar ist
`core.encoding.json.parse`, das einen untypisierten `JsonValue`-Baum
zurückgibt, den Sie von Hand durchlaufen:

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

Wenn Ihr Programm vollständige `Pod`-Records statt einer Anzahl benötigt,
erweitern Sie den obigen `match`-Zweig Feld für Feld (`JsonValue.JsonString`
für `name`, `JsonValue.JsonBool` für `ready`); es gibt heute außerhalb des
Weft-Handler-Pfads kein Derive, das dies für Sie übernimmt.

### Befehle parallel ausführen {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Langlaufende Ausgabe streamen {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Für sehr schnelle Produzenten verwenden Sie die begrenzte Variante mit
expliziter Überlaufrichtlinie:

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

### Abbruch mit Schonfrist {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

Der Executor sendet zuerst `SIGTERM`, wartet bis zu `5s` auf ein sauberes
Beenden und eskaliert dann zu `SIGKILL` — entsprechend den gängigen
Unix-Shutdown-Konventionen.

### Retry mit exponentiellem Backoff {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## Typisierte Befehls-DSLs {#typed-command-dsls}

Für häufig aufgerufene Werkzeuge bevorzugen Sie die algebraischen
Befehlstypen gegenüber freiem `sh#`. Jede DSL bietet Argument-Atome mit
Verfeinerungstypen und eine `render()`-Methode.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Ungültige URLs und Refspecs werden bereits bei der Konstruktion abgewiesen:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — Verfeinerung verletzt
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

Die kubectl-DSL ist über einen `KubeResource`-Markertyp (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`)
parametrisiert, der das Ressourcen-Substantiv und die Fähigkeits-Flags
(`supports_logs()`, `supports_exec()`) bereitstellt:

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Beim Rendern von `KubectlCmd.Logs` oder `KubectlCmd.Exec` prüft `render()`
zur Laufzeit `R.supports_logs()` bzw. `R.supports_exec()` und löst eine Panic
aus, wenn es auf einer Ressource aufgerufen wird, die diese Operation nicht
unterstützt (zum Beispiel `KubectlCmd<ConfigMap>.Logs`).

## Eingebaute Funktionen (ohne Spawning) {#built-ins-no-spawning}

Reine Verum-Implementierungen gängiger Dateioperationen. Schneller als pro
Aufruf `cp`/`rm`/`which` zu spawnen und über Plattformen hinweg identisch
portabel:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Konfigurationen mit Verfeinerungstypen {#refinement-typed-configurations}

`core/shell/verify.vr` stellt wiederverwendbare Verfeinerungsatome bereit.
Konstruktoren liefern bei ungültiger Eingabe `Err`. `NonEmpty.from_list`
akzeptiert eine besessene Liste und meldet `ShellError.SpawnFailed` für eine
leere Eingabe. Bei nicht-leerer Eingabe leiht `first()` das erste Element
aus und `into_list()` gibt die Elemente in ihrer ursprünglichen Reihenfolge
zurück.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` prüft außerdem Dienstnamen, Version, Namespace,
Manifest-Dateiendung und Timeout.

## Interaktive Eingabeaufforderungen {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Fortschrittsanzeigen {#progress-indicators}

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

Starten Sie den Spinner aus einem Task auf der aktiven Laufzeitumgebung.
Ein Download kann das zurückgegebene Handle bis zu seinem
Abschlussereignis behalten. Geben Sie das Stop-Future an den Scheduler
zurück, um die endgültige Byte-Anzahl auszugeben, nachdem die Animation
gestoppt wurde. Das Verwerfen des Handles bricht die Animation ab und
löscht die Zeile.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Berechtigungen (Frontmatter) {#permissions-frontmatter}

Deklarieren Sie für eigenständige Verum-Skripte, die über `verum` oder
`verum run` ausgeführt werden, durchgesetzte Berechtigungen in einem
`// /// script`-TOML-Metadatenblock (und erweitern oder überschreiben Sie diese
mit `--allow`, `--allow-all` oder `--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Die vollständige CLI-Berechtigungsgrammatik für Tier 0 und Tier 1 AOT finden Sie
unter [Skriptmodus — Skripte mit Berechtigungen einschränken](../getting-started/script-mode.md#frontmatter).

Auf Bibliotheksebene parsen `core.shell.permissions.parse_frontmatter` und
`bootstrap_from_file` zusätzlich `// !@permission(...)`-Direktiven in ein
`PermissionSet` / einen `ShellContext`, der direkt geprüft werden kann
(`check_run`, `check_fs_read`, `check_fs_write`, `check_net`, `check_env`):

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## Bereichsgebundener `ShellContext` und Testen mit Mocks {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` verwaltet einen thread-sicheren Stack aus
`ShellContext`-Werten (Arbeitsverzeichnis, additive Umgebungsüberschreibungen,
Shell-Dialekt, Berechtigungen und `MockLayer`), der automatisch von `sh`,
`sh_check`, `run`, `sh_with_cancel`, `run_with_cancel` und `sh#"..."`-Literalen
gelesen wird:

- **Synchroner Gültigkeitsbereich:** `with_shell_context(ctx, || { ... })`
  legt `ctx` auf den Stack, führt die Closure aus und stellt bei Rückkehr
  oder Unwind den vorherigen Kontext wieder her.
- **RAII-Guard (ideal für `async fn`):** `let _guard = ShellContextGuard.enter(ctx);`
  legt `ctx` auf und entfernt ihn automatisch beim Drop von `_guard` (oder
  früher über `guard.release()`). Den aktiven Snapshot lesen Sie jederzeit
  mit `current_shell_context()`.
- **Explizite Dispatcher pro Aufruf:** `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` und `ShellCommand.{run_in, run_check_in}` führen unter
  einem expliziten `&ShellContext` aus, ohne den Umgebungs-Stack zu berühren —
  ideal für nebenläufige Tasks in einer `nursery`.
- **Gebundener `Executor`:** `Executor.new().with_context(ctx)` heftet einen
  `ShellContext` direkt an die Timeout-, Retry- und Abbruch-Pipeline eines
  Executors.

Erstellen Sie vordefinierte Antworten mit `ShellContext.mock([...])`, um
Shell-Logik hermetisch zu testen, ohne echte Prozesse zu starten:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Bereichsgebundener Umgebungskontext über RAII-Guard (fängt sh#"..." / sh_check ab):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Expliziter Dispatch pro Aufruf (keine Änderung der Umgebung):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor, gebunden an einen Mock-Kontext:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Verwenden Sie `ShellContext.for_tests()` für einen strikten leeren Mock-Layer
gepaart mit `PermissionSet.deny_all()`, sowie `cd(&path)` /
`set_env(&key, &val)`, um modifizierte Kontexte aus `current_shell_context()`
abzuleiten. Siehe
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
zur Matching-Reihenfolge (exakt → Teilstring → `"*"`-Wildcard) und
`recorded_calls()`.

## Siehe auch {#see-also}

- [stdlib → shell](../stdlib/shell.md) — vollständige API-Referenz
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — Implementierung
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — Abdeckung der Typprüfung
