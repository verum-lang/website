---
title: Pisanie skryptów powłoki
description: Produkcyjne skrypty powłoki z bezpiecznym pod względem typów escapowaniem, ustrukturyzowaną współbieżnością, typowanymi DSL-ami poleceń i weryfikacją.
locale: "pl"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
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

## Szybki start {#quick-start}

Bezpiecznie escapuj niezaufane argumenty dla powłok POSIX za pomocą `Escaper.posix`
i weryfikuj składnię poleceń przez `validate_sh`:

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

## Wybór API do uruchamiania powłoki {#choosing-a-shell-api}

| Potrzeba | API | Automatyczne escapowanie? | Uwagi |
|---|---|---|---|
| Szybkie polecenie z interpolowanymi zmiennymi | `sh#"cmd ${arg}".run_check().await?` | Tak (`ShellEscape`) | Wybór domyślny; kończy się błędem przy niezerowym kodzie wyjścia |
| Sprawdzenie kodu wyjścia bez błędu przy niezerowym statusie | `sh#"cmd ${arg}".run().await` | Tak (`ShellEscape`) | Zwraca bezpośrednio `ShellResult` z `code()`, `success()`, `text()`, `stderr()` |
| Strumieniowanie dużego wyjścia stdout wiersz po wierszu | `stream_lines(cmd)` | Tak | Stałe zużycie pamięci przy śledzeniu logów lub dużych potokach |
| Programistyczne argumenty, zmienne środowiskowe, limity czasu, ponowienia | `Executor` / `Pipeline` | Tak (lista argv) | Najlepsze dla wielokrotnie używanych bibliotek i ustrukturyzowanych potoków |
| Typowane konstruktory podpoleceń | `core.shell.dsl.{git, docker, kubectl}` | Tak | Typowane flagi i ustrukturyzowane wyjścia dla popularnych narzędzi CLI |

## Wywołanie przez otagowany literał z automatycznym escapowaniem {#tagged-literal-dispatch-with-auto-escape}

Podstawowym prymitywem jest otagowany literał `sh#"..."`. Każde `${expr}`
wewnątrz literału jest automatycznie przepuszczane przez protokół
`ShellEscape`, dzięki czemu dane użytkownika nie mogą wydostać się poza swoją
cytowaną postać:

`sh#"..."` buduje wartość `ShellCommand` — automatycznie zescapowaną, ale
jeszcze nieuruchomioną. Jej wykonanie to osobny, jawny krok (`.run()` lub
`.run_check()`, oba `async`), odczytujący aktywny kontekst `ShellContext`
lokalny dla wątku (`core.shell.context.current_shell_context()`, lub przekaż
jawny kontekst przez `.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // bezpieczne — nawet jeśli user_input to "'; rm -rf /"
    Result.Ok(())
}
```

Gdy naprawdę chcesz wstawić nieescapowany tekst powłoki (rzadkie, niebezpieczne),
użyj `$unsafe{...}` wewnątrz bloku `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Szybkie receptury {#quick-recipes}

### Uruchomienie polecenia i przechwycenie wyjścia {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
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

Jeśli Twój program potrzebuje pełnych rekordów `Pod` zamiast samej liczby,
rozszerz powyższą gałąź `match` pole po polu (`JsonValue.JsonString` dla `name`,
`JsonValue.JsonBool` dla `ready`); nie ma dziś makra `@derive`, które robiłoby
to automatycznie poza ścieżką procedur obsługi Weft.

### Równoległe uruchamianie poleceń {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Strumieniowanie długotrwałego wyjścia {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Dla bardzo szybkich producentów użyj wariantu ograniczonego z jawną polityką
przepełnienia:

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

### Anulowanie z okresem karencji {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

Egzekutor wysyła najpierw `SIGTERM`, czeka maksymalnie `5s` na łagodne
zakończenie, a następnie eskaluje do `SIGKILL` — zgodnie ze standardowymi
konwencjami zamykania w systemach Unix.

### Ponawianie z wykładniczym wycofywaniem (backoff) {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## Typowane DSL-e poleceń {#typed-command-dsls}

Dla często wywoływanych narzędzi preferuj algebraiczne typy poleceń zamiast
swobodnego `sh#`. Każdy DSL dostarcza atomy argumentów z typami uściślającymi
oraz metodę `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Niepoprawne adresy URL i specyfikacje referencji (refspecs) są odrzucane przy
konstrukcji:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — naruszone uściślenie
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

DSL dla kubectl jest sparametryzowany typem znacznikowym `KubeResource`
(`Pod`, `Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`),
który dostarcza nazwę zasobu oraz flagi możliwości (`supports_logs()`,
`supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Podczas renderowania `KubectlCmd.Logs` lub `KubectlCmd.Exec` metoda
`render()` sprawdza `R.supports_logs()` i `R.supports_exec()` w czasie
wykonania i panikuje, jeśli zostanie wywołana na zasobie, który nie obsługuje
danej operacji (na przykład `KubectlCmd<ConfigMap>.Logs`).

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
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Wskaźniki postępu {#progress-indicators}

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

## Zakresowy `ShellContext` i testowanie z mockami {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` zarządza bezpiecznym wątkowo stosem wartości `ShellContext`
(katalog roboczy, addytywne nadpisania środowiska, dialekt powłoki,
uprawnienia oraz `MockLayer`) odczytywanym automatycznie przez `sh`,
`sh_check`, `run`, `sh_with_cancel`, `run_with_cancel` oraz literały
`sh#"..."`:

- **Zakres synchroniczny**: `with_shell_context(ctx, || { ... })` odkłada
  `ctx`, uruchamia domknięcie i przywraca poprzedni kontekst przy powrocie lub
  odwijaniu.
- **Strażnik RAII (idealny dla `async fn`)**: `let _guard = ShellContextGuard.enter(ctx);`
  odkłada `ctx` i zdejmuje go automatycznie przy zniszczeniu `_guard` (lub
  wcześniej przez `guard.release()`). Aktywną migawkę odczytasz w dowolnej
  chwili za pomocą `current_shell_context()`.
- **Jawne dyspozytory per wywołanie**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` oraz `ShellCommand.{run_in, run_check_in}` wykonują się
  pod jawnym `&ShellContext` bez dotykania stosu otoczenia — idealne dla
  współbieżnych zadań w `nursery`.
- **Powiązany `Executor`**: `Executor.new().with_context(ctx)` dołącza
  `ShellContext` bezpośrednio do potoku limitów czasu, ponowień i anulowania
  egzekutora.

Twórz gotowe odpowiedzi `ShellContext.mock([...])`, aby hermetycznie testować
logikę powłoki bez uruchamiania prawdziwych procesów:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Zakresowy kontekst otoczenia przez strażnika RAII (przechwytuje sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Jawna dyspozycja per wywołanie (zero mutacji otoczenia):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor powiązany z kontekstem mockującym:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Użyj `ShellContext.for_tests()` dla ścisłej pustej warstwy mockującej
sparowanej z `PermissionSet.deny_all()`, oraz `cd(&path)` / `set_env(&key, &val)`
do wyprowadzania zmodyfikowanych kontekstów z `current_shell_context()`.
Zobacz [stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts),
aby poznać kolejność dopasowania (dokładne → podciąg → symbol wieloznaczny `"*"`)
oraz `recorded_calls()`.

## Zobacz także {#see-also}

- [stdlib → shell](../stdlib/shell.md) — pełna dokumentacja API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implementacja
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — pokrycie kontroli typów
