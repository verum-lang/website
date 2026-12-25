---
title: Pisanie skryptów powłoki
description: Produkcyjne skrypty powłoki z bezpiecznym pod względem typów escapowaniem, ustrukturyzowaną współbieżnością, typowanymi DSL-ami poleceń i weryfikacją.
locale: "pl"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "a3f074e93c2d0ec4"
slug: "/pl/docs/cookbook/shell-scripting"
---

# Pisanie skryptów powłoki {#shell-scripting}

Framework do pisania skryptów powłoki w języku Verum (`core/shell/`) zastępuje
doraźne skrypty `bash` lub w stylu `zx` w pełni typowanym, weryfikowalnym
środowiskiem uruchomieniowym, które skaluje się od jednorazowych jednolinijkowców
po długotrwałe demony. Wszystko poniżej zakłada jeden import:

```verum
mount core.shell.*;
```

Wprowadza to do zakresu egzekutor (`run`, `sh`, `Executor`), funkcje pomocnicze
ustrukturyzowanej współbieżności (`background`, `parallel`, `parallel_bounded`,
`fail_fast`, `fanout`), strumieniowanie (`stream_lines`), typowane DSL-e
poleceń (`git`, `docker`, `kubectl`), funkcje wbudowane (`cp`, `which`,
`mkdir_p`), interaktywne zapytania (`input`, `confirm`, `password`), wskaźniki
postępu (`Progress`, `Spinner`) oraz pomocniki konfiguracji z typami
uściślającymi.

Pełną dokumentację API znajdziesz w
[stdlib → shell](../stdlib/shell.md).

## Wywołanie przez otagowany literał z automatycznym escapowaniem {#tagged-literal-dispatch-with-auto-escape}

Podstawowym prymitywem jest otagowany literał `sh#"..."`. Każde `${expr}`
wewnątrz literału jest automatycznie przepuszczane przez protokół
`ShellEscape`, dzięki czemu dane użytkownika nie mogą wydostać się poza swoją
cytowaną postać:

`sh#"..."` buduje wartość `ShellCommand` — automatycznie zescapowaną, ale
jeszcze nieuruchomioną. Jej wykonanie to osobny, jawny krok (`.run()` lub
`.run_check()`, oba `async`), tak jak w każdym poniższym przykładzie:

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> using [ShellContext] {
    sh#"echo ${user_input}".run_check().await?;     // bezpieczne — nawet jeśli user_input to "'; rm -rf /"
    Result.Ok(())
}
```

Gdy naprawdę chcesz wstawić nieescapowany tekst powłoki (rzadkie, niebezpieczne),
użyj `$unsafe{...}` wewnątrz bloku `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> using [ShellContext] {
    let raw_pipeline: Text = "grep error | head -10".into();
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Szybkie receptury {#quick-recipes}

### Uruchomienie polecenia i przechwycenie wyjścia {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> using [ShellContext] {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, przycięte
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Przetwarzanie potokowe przez kilka poleceń {#pipe-through-several-commands}

`Text` nie ma metody `parse` — konwersja jest protokołem `from_str` wywoływanym
**na typie docelowym**, a nie łączonym łańcuchowo na ciągu źródłowym:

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

### Parsowanie wyjścia JSON do wartości o określonym typie {#parse-json-output-into-a-typed-value}

Nie istnieje ogólny mechanizm „parsuj tekst JSON jako typ `T`”. Jedyny protokół
typowanej deserializacji JSON do wartości w bibliotece standardowej
(`JsonDeserialize<T>`) należy do ekstraktora ciała żądania HTTP w Weft — jest
powiązany ze sprawdzeniami `Content-Type` oraz kodami statusu HTTP i nie jest
dostępny dla dowolnego tekstu. Ogólnie dostępna jest funkcja
`core.encoding.json.parse`, która zwraca nietypowane drzewo `JsonValue`, po
którym przechodzisz ręcznie:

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

Jeśli Twój program potrzebuje pełnych rekordów `Pod` zamiast samej liczby,
rozszerz powyższą gałąź `match` pole po polu (`JsonValue.JsonString` dla `name`,
`JsonValue.JsonBool` dla `ready`); nie ma dziś makra `@derive`, które robiłoby
to automatycznie poza ścieżką procedur obsługi Weft.

### Równoległe uruchamianie poleceń {#run-commands-in-parallel}

```verum
async fn ci() using [ShellContext] {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Strumieniowanie długotrwałego wyjścia {#stream-long-running-output}

```verum
async fn tail_logs() using [ShellContext] {
    for await line in stream_lines(&"journalctl -u myservice -f".into()) {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
}
```

Dla bardzo szybkich producentów użyj wariantu ograniczonego z jawną polityką
przepełnienia:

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

### Anulowanie z okresem karencji {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(d#"30s");
match sh_with_cancel(&"./long-task.sh".into(), &token, d#"5s").await {
    Ok(r)  => print(r.text()),
    Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Err(e) => die(&f"{e}", 1),
}
```

Egzekutor wysyła najpierw `SIGTERM`, czeka maksymalnie `5s` na łagodne
zakończenie, a następnie eskaluje do `SIGKILL` — zgodnie ze standardowymi
konwencjami zamykania w systemach Unix.

### Ponawianie z wykładniczym wycofywaniem (backoff) {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(d#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh".into(), []).await?;
```

## Typowane DSL-e poleceń {#typed-command-dsls}

Dla często wywoływanych narzędzi preferuj algebraiczne typy poleceń zamiast
swobodnego `sh#`. Każdy DSL dostarcza atomy argumentów z typami uściślającymi
oraz metodę `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git".into())?;
git(GitCmd.Clone {
    url, dest: Some(PathBuf.from("/tmp/work")),
    depth: Some(1), branch: Some(GitBranch.parse("main".into())?),
    recurse_submodules: false,
}).await?;
```

Niepoprawne adresy URL i specyfikacje referencji (refspecs) są odrzucane przy
konstrukcji:

```verum
GitUrl.parse("'; rm -rf /".into())?;     // Err — naruszone uściślenie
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

DSL dla kubectl jest sparametryzowany rodzajem zasobu, dzięki czemu
semantycznie niespójne wywołania nie przechodzą kontroli typów:

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz".into())?,
    namespace: Some(KubeNamespace.parse("default".into())?),
    container: None, follow: true, tail: Some(100), since: None,
};
kubectl(cmd).await?;

// KubectlCmd<ConfigMap> NIE obsługuje .Logs — spowodowałoby to błąd typu.
```

## Funkcje wbudowane (bez uruchamiania procesów) {#built-ins-no-spawning}

Implementacje typowych operacji na plikach w czystym Verum. Szybsze niż
uruchamianie `cp`/`rm`/`which` przy każdym wywołaniu i identycznie przenośne
między platformami:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Konfiguracje z typami uściślającymi {#refinement-typed-configurations}

`core/shell/verify.vr` dostarcza atomy uściśleń wielokrotnego użytku.
Konstruktory zwracają `Err` dla niepoprawnego wejścia. `NonEmpty.from_list`
przyjmuje listę na własność i zgłasza `ShellError.SpawnFailed` dla pustego
wejścia. Dla niepustego wejścia `first()` pożycza pierwszy element, a
`into_list()` zwraca elementy w ich pierwotnej kolejności.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` sprawdza również nazwę usługi, wersję, przestrzeń nazw,
rozszerzenie manifestu oraz limit czasu.

## Interaktywne zapytania {#interactive-prompts}

```verum
let name = input_required(&"Project name: ".into());
let template = select(&"Template:".into(), &[
    ("CLI App".into(), "cli"),
    ("Web Service".into(), "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ".into());
```

## Wskaźniki postępu {#progress-indicators}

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

Uruchom spinner z zadania działającego na aktywnym środowisku uruchomieniowym.
Pobieranie może zachować zwrócony uchwyt aż do zdarzenia zakończenia. Zwróć
obiekt future zatrzymania do harmonogramu, aby wypisać końcową liczbę bajtów
po zatrzymaniu animacji. Porzucenie (drop) uchwytu anuluje animację i czyści
wiersz.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Uprawnienia (frontmatter) {#permissions-frontmatter}

W przypadku samodzielnych skryptów Verum uruchamianych przez `verum` lub
`verum run` deklaruj egzekwowane nadania uprawnień w bloku metadanych TOML
`// /// script` (oraz nadpisuj lub rozszerzaj je flagami `--allow`,
`--allow-all` lub `--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Zobacz [Tryb skryptowy — piaskownica skryptów z uprawnieniami](../getting-started/script-mode.md#frontmatter),
aby poznać pełną gramatykę uprawnień CLI dla Poziomu 0 oraz Poziomu 1 AOT.

Na poziomie biblioteki funkcje `core.shell.permissions.parse_frontmatter` oraz
`bootstrap_from_file` parsują także dyrektywy `// !@permission(...)` do
`PermissionSet` / `ShellContext`, które można sprawdzać bezpośrednio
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

## Testowalność — kontekst zaślepiony (mock) {#testability-mock-context}

Twórz gotowe odpowiedzi `ShellContext.mock([...])` do testowania logiki
powłoki bez uruchamiania prawdziwych procesów:

```verum
@test
fn mock_context_records_responses() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply".into(), "created".into()),
        MockResponse.success("kubectl rollout".into(), "rolled out".into()),
    ]);
    // Przekazuj `ctx` jawnie do testowanych funkcji pomocniczych; `provide ShellContext = ctx`
    // nie jest jeszcze podpięte do dyspozycji `sh()` / `sh_check()` w `core.shell.exec`.
}
```

Zobacz [stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts),
aby poznać bieżące ograniczenia dyspozycji `ShellContext`.

## Zobacz także {#see-also}

- [stdlib → shell](../stdlib/shell.md) — pełna dokumentacja API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implementacja
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — pokrycie kontroli typów
