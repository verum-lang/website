---
sidebar_position: 26
title: "core.shell — typowane skrypty powłoki"
description: "Framework Verum do skryptów powłoki — literały znacznikowe sh#\"...\", typowane Pipeline / Transducer, DSL-e GitCmd / DockerCmd, deskryptory plików zarządzane przez CBGR, kontekst powłoki z typowanymi uprawnieniami."
status: regression-only
slug: "/pl/docs/stdlib/shell"
locale: "pl"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — typowane skrypty powłoki {#core-shell-typed-shell-scripting}

`core.shell` to framework języka Verum do pisania skryptów powłoki. Jest to
praktyczny odpowiednik `bash` / `zsh` / `fish` wzbogacony o typowaną
dyscyplinę, jaką Verum wnosi do zadań systemowych: każde polecenie zwraca
typowany `ShellResult`, każdy deskryptor pliku jest zasobem zarządzanym przez
CBGR, każde uprawnienie jest typowaną zdolnością (capability), a każde
zewnętrzne polecenie dopuszcza warstwę `MockLayer` do celów testowych.

Framework celuje w skrypty klasy powłokowej (zadania zastępujące `bash`)
bez kompromisów względem gwarancji weryfikacyjnych, które wyróżniają Verum
jako język systemowy. 20-linijkowy skrypt `core.shell` zyskuje typy
uściślające, dyscyplinę uprawnień oraz opcjonalną weryfikację formalną obok
typowej ergonomii powłoki.

## 1. Powierzchnia pojedynczego importu {#1-single-import-surface}

```verum
mount core.shell.*;
```

Po tej jednej linii `mount` wywołujący uzyskuje dostęp do:

- `sh#"..."` — wywołanie powłoki przez literał znacznikowy (na poziomie parsera)
- `sh()` / `sh_check()` / `run()` — funkcje wykonawcze
- `Executor` — runner poleceń z obsługą limitu czasu / ponowień / anulowania
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — współbieżność
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — strumieniowanie
- `Pipeline<A,B>` — typowany konstruktor dla płynnych potoków
- `Transducer<A,B>` — komponowalne operatory strumieni
- `GitCmd` / `DockerCmd` — typowane DSL-e poleceń
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — wbudowane polecenia
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — zasoby zarządzane przez CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — prymitywy wstrzykiwania zależności (DI)
- `Escaper` / `ShellEscape` / `ShellRaw` — protokół eskejpowania
- `ShellResult` / `ShellError` — typy wyników i błędów

## 2. Trzy funkcje wykonawcze {#2-the-three-executor-functions}

| Funkcja | Zwraca | Zachowanie |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Uruchamia tekst polecenia powłoki oraz przechwytuje stdout, stderr i kod wyjścia. Błąd uruchomienia zwraca wynik z kodem wyjścia 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Uruchamia tekst polecenia powłoki i zwraca błędy uruchomienia do wywołującego. Zakończony proces potomny zachowuje swój kod wyjścia. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Przekazuje `List<Text>` argumentów bezpośrednio do programu i przechwytuje jego wyjście. |

Użyj `result.code()`, `result.stdout()` oraz `result.stderr()`, aby zbadać zakończony proces. Wywołanie `result.ok()` konwertuje niepomyślne zakończenie na `ShellError.NonZeroExit` z poleceniem, statusem i strumieniem stderr.

### Ponawianie polecenia {#retrying-a-command}

`Executor.new().sh(&command).await` oraz `Executor.new().run(&program, args).await` zwracają status zakończonego procesu potomnego, włącznie z niezerowym kodem wyjścia. Skonfiguruj `with_retry(policy)`, aby traktować taki kod jako `ShellError.NonZeroExit`. Predykat otrzymuje błąd, dopóki dostępna jest kolejna próba. Pierwsze wywołanie wlicza się do limitu. Późniejsza udana próba zwraca własne wyjście. Odrzucone lub wyczerpane ponowienia zwracają ostatni błąd.

`with_timeout(duration)` stosuje jeden wspólny limit czasu obejmujący wszystkie próby i czasy oczekiwania (backoff). `with_cancel(token)` przyjmuje również anulowanie ze strony wywołującego. Każde z nich może przerwać opóźnienie przed ponowieniem. Gdy działające polecenie zostaje anulowane, egzekutor zatrzymuje proces potomny i zwraca `ShellError.Cancelled`.

Wywołujący w innym module może skonstruować wariant `ShellError` lub powiązać jego
nazwane pola w instrukcji `match`. Każdy wariant identyfikuje powiązane polecenie
w publicznym polu `command: Text`.

| Wariant | Pozostałe pola publiczne |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Wzorce nazw plików (globbing) w systemie plików {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` zwraca posortowane
wartości `PathBuf` dla dopasowań poniżej jawnego katalogu bazowego. `glob`,
`glob_files` i `glob_dirs` korzystają z bieżącego katalogu roboczego procesu i
pomijają nazwy zaczynające się od kropki. `glob_with_hidden` pozwala wywołującemu
je uwzględnić. `glob_files` wybiera zwykłe pliki, a `glob_dirs` wybiera
katalogi. Dowiązanie symboliczne może pasować do rodzaju swojego celu. Przechodzenie wchodzi do rzeczywistych
katalogów i pomija schodzenie przez dowiązania, w tym dowiązania do przodków.
Nieprawidłowy wzorzec zwraca `ShellError.SpawnFailed`.

`*` pozostaje w obrębie jednego składnika ścieżki. Końcowe `**` może pochłonąć całą
pozostałą ścieżkę, łącznie z separatorami. We wzorcu `**/file` prefiks dopasowuje zero
lub więcej pełnych składników katalogu. Wzorzec dopasowuje `file` oraz
`src/file`, a wyklucza `profile`. Znak wieloznaczny `?` dopasowuje jeden bajt.

## 3. Wywołanie powłoki przez literał znacznikowy {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` tworzy wartość `ShellCommand` bez natychmiastowego uruchamiania;
wywołaj `.run().await` lub `.run_check().await?`, aby wykonać polecenie. Każda
interpolacja `${expr}` jest automatycznie eskejpowana przez `Escaper` / `ShellEscape`, dzięki czemu
osadzone wartości pozostają pojedynczymi, bezpiecznymi tokenami powłoki. Używaj `$unsafe{expr}` wyłącznie wewnątrz
bloku `unsafe`, gdy celowo wstawiasz zaufaną składnię powłoki.

## 4. Typowane potoki + transduktory {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` zwraca `Pipeline<Text, Text>`, którego etapy poleceń łączą się za pomocą
potoków powłoki (`|`), a etapy wierszowe (`with_filter`, `with_map`,
`with_take`, `with_drop`, `with_transducer`) działają w zadeklarowanej kolejności na
przechwyconym stdout. `core.base.iterator.Transducer<A, B>` przekształca reduktor
nad `B` w reduktor nad `A`. Każde wywołanie wybiera własny typ akumulatora.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` konsumuje
listę w kolejności wejściowej. Transformacja tożsamościowa przekazuje każdy element do
ujścia (`sink`). Zwrócenie `ReduceResult.Reduced(acc)` zatrzymuje przetwarzanie przed kolejnym elementem.
Pusta lista zwraca początkowy akumulator bez wywoływania ujścia.

Przekaż `counter` jako ujście, aby zliczać elementy od początkowej liczby całkowitej.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` zwalnia element i zwraca `ReduceResult.Continue(())`.
Synchroniczny reduktor wymaga synchronicznego czyszczenia dla swojego typu wejściowego.

Dla zwijania stanowego (stateful fold) przekaż operację i stan wywołującego osobno do
`transduce_stateful(inputs, operation, &mut state, initial, sink)`.
Operacja otrzymuje ujście oraz mutowalny stan raz, przed pierwszym
elementem. Zwrócony reduktor przetwarza elementy w kolejności i zatrzymuje się na `Reduced`.
`StatefulTransducer.new(initial_state, operation)` łączy je w parę do przechowywania.
Użyj `let (mut state, operation) = stage.into_parts();`, aby odzyskać oba
przez wartość i zbadać stan po zwijaniu. Jeśli akumulator przechowuje
referencję, wskazywany obiekt musi pozostać żywy tak długo, jak używany jest wynik.

## 5. Typowane DSL-e poleceń — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` i `DockerCmd` są TYPAMI SUMARYCZNYMI z wariantami rekordowymi, a nie płynnymi
konstruktorami (fluent builders): wskazujesz podpolecenie i wypełniasz jego pola. Nie wykonują one również
same poleceń — `render()` tworzy zacytowany tekst polecenia, a uruchamia go `sh`.
Żaden z tych typów nie posiada metody `.run()` ani konstruktorów `GitCmd.log()` /
`DockerCmd.build(..)`.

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
    build_args: [("VERSION", "1.2.3")],   // POLE, nie metoda `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

Wartość tego DSL-a polega na RENDEROWANIU: każde pole przechodzi przez
reguły cytowania hosta (`render_for(flav)` wybiera inny wariant
`ShellFlavour`), dzięki czemu nazwa gałęzi lub tag zawierający spację albo cudzysłów
nie może wydostać się poza swój argument.
Każde pole wariantu odwzorowuje się na typowaną flagę lub argument, więc literówki w nazwach
ujawniają się jako błędy czasu kompilacji.

## 6. Zasoby zarządzane przez CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` oraz `SharedFd` są właścicielami swoich uchwytów systemu operacyjnego i
zwalniają je automatycznie przy usunięciu z pamięci (`close`, `unlink`, doradcze odblokowanie)
bez konieczności stosowania ceremonii `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // wyłączna blokada utrzymywana przez czas życia `lock`
    do_critical_work();
}  // blokada zwalniana jest tutaj automatycznie
```

## 7. Uprawnienia powłoki {#7-shell-permissions}

`PermissionSet` przechowuje oddzielne reguły dla uruchamiania programów, odczytu i zapisu ścieżek, łączenia się z hostami oraz dostępu do zmiennych środowiskowych. Zbuduj politykę za pomocą `PermissionSet.deny_all()` i włącz każdą potrzebną zdolność (capability). Każda metoda `with_*` zastępuje listę dozwolonych elementów dla danej zdolności. Pusta lista odrzuca wszystkie żądania dla tej zdolności.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Przekaż politykę do `ShellContext.with_permissions`. Runner poleceń sprawdza program przed jego uruchomieniem i zwraca `ShellError.PermissionDenied`, gdy sprawdzenie zakończy się niepowodzeniem. Reguły programów akceptują dokładną ścieżkę polecenia lub jego nazwę bazową (basename). Reguły zmiennych środowiskowych dopasowują pełną nazwę zmiennej.

Użyj `with_fs_read` oraz `with_fs_write` dla reguł ścieżek. Oba sprawdzenia porównują ścieżkę bezwzględną po leksykalnej normalizacji. Dosłowny katalog obejmuje swoich potomków. Wzorce glob, takie jak `/project/out/*.log`, wybierają pasujące ścieżki. Dowiązania symboliczne są rozwiązywane przez system plików w momencie, gdy wywołujący używa ścieżki.

Użyj `with_net` dla dokładnych hostów, domen wieloznacznych (wildcard) oraz sieci IPv4 lub IPv6. Dopisz port, aby ograniczyć regułę, na przykład `*.example.invalid:443` lub `[::1]:22`. Wywołujący podający port zero żąda sprawdzenia samego hosta.

`core.shell.permissions.parse_frontmatter` odczytuje dyrektywy `// !@permission(...)`, zaczynając od polityki `deny_all` i zbierając wymienione uprawnienia. Skrypt bez dyrektywy otrzymuje `PermissionSet.unrestricted()`. Aby wymusić uprawnienia skryptów przez CLI na Poziomie 0 i Poziomie 1 AOT, użyj frontmatteru TOML `// /// script` z `permissions = [...]` oraz `verum run --allow` / `--deny-all` (zob. [Tryb skryptowy](../getting-started/script-mode.md#frontmatter)).

## 8. MockLayer — testowalne skrypty powłoki {#8-mocklayer-testable-shell-scripts}

Warstwa mocków budowana jest z listy obiektów `MockResponse` i przekazywana do
`ShellContext` przez konstruktor statyczny — nie istnieje łańcuchowy
konstruktor `.mock(pattern, output)`:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` oraz
`MockResponse.failure(pattern, stderr, code)` to dwa dostępne konstruktory.
Wzorzec dopasowywany jest najpierw dokładnie, następnie przez podciąg; `"*"` jest
dopasowaniem ogólnym (catch-all). `ShellContext.lenient_mock([..])` działa tak samo, ale z wyłączoną
flagą `strict_no_match`, więc niedopasowane polecenie spada do rzeczywistej
powłoki zamiast zgłaszać błąd.

:::caution{title="Jeszcze niepodpięte do systemu kontekstów"}
`provide ShellContext = ctx;` nie dociera jeszcze do `sh()` / `sh_check()`.
Obie funkcje rozwiązują swój kontekst poprzez wewnętrzne wywołanie `ShellContext.default()`
(`core/shell/exec.vr`), więc dostarczony kontekst mocków jest
konstruowany, a następnie ignorowany — polecenie nadal uruchamia się naprawdę.

Specyfikacja `vcs/specs/L2-standard/shell/mock_context_integration.vr` stwierdza to samo
we własnym komentarzu i jest specyfikacją typu `typecheck-pass` dokładnie
z tego powodu: utrwala powierzchnię konstrukcyjną, która JEST dostarczona, i
nie deklaruje działania wywołania, które nie jest jeszcze zaimplementowane.

Dopóki to połączenie nie zostanie dodane, używaj warstwy mocków poprzez `ShellContext`
przekazywany jawnie i odczytuj wyniki z `ShellResult` —
`.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Zadania w tle {#9-background-jobs}

Wywołaj `background(command)` lub `background_with_grace(command, grace)` wewnątrz działającego zadania asynchronicznego. Zadanie przejmuje własność tekstu polecenia i natychmiast zwraca `JobHandle`. Użyj `command()`, aby sprawdzić przesłane polecenie, oraz `is_finished()`, aby sprawdzić jego stan.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Zarówno `wait()`, jak i `kill()` konsumują uchwyt i zwracają future `JobWait`. Oczekuj na niego (await), aby otrzymać `Result<ShellResult, ShellError>`. Normalne zakończenie zachowuje kod wyjścia procesu, w tym kod niezerowy, wraz ze strumieniami stdout i stderr. Anulowanie następuje w momencie żądania. Działający proces ma określony okres karencji (grace period) na zakończenie, zanim środowisko uruchomieniowe wymusi jego zakończenie i zbierze status (reap).

`parallel(commands).await` zwraca wynik każdego polecenia w kolejności wejściowej. `parallel_bounded(commands, limit).await` utrzymuje do `limit` poleceń w locie, gdy limit jest dodatni. Oba zachowują status wyjścia każdego zakończonego procesu.

`fail_fast(commands).await` zwraca pomyślne wyniki w kolejności wejściowej. Jeśli jakieś polecenie zawiedzie, gdy wcześniejsze wciąż działa, grupa anuluje pozostałe zadania i czeka na ich posprzątanie przed zwróceniem pierwszego zaobserwowanego błędu. Niezerowy kod wyjścia daje `ShellError.NonZeroExit` z oryginalnym statusem i stderr.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` uruchamia polecenia w żłobku (nursery) i zwraca po jednym wyniku dla każdego wejścia. Polecenie kończące się niepowodzeniem wnosi `ShellError.NonZeroExit` na swojej pozycji. Żłobek zgłasza własne błędy zadań poprzez zewnętrzny `Result`.

## 10. Strumieniowanie — ograniczone czytniki wierszy {#10-streaming-bounded-line-readers}

Wywołaj `core.shell.stream.stream_lines_bounded(&command, config).await` z aktywnego `AsyncRuntime`. Funkcja uruchamia polecenie powłoki i zwraca `Result<LineStream, ShellError>`. Odbiornik dostarcza wiersze stdout jako UTF-8. Zakończenia wierszy są usuwane, a ostatni wiersz może kończyć się na EOF. Nieprawidłowy UTF-8 powoduje `ShellError.SpawnFailed` z informacją o poleceniu.

`StreamConfig.default()` buforuje do 256 wierszy, czyta do 8192 bajtów naraz i ogranicza łączne wyjście stdout do 16 MiB łącznie z zakończeniami wierszy. Pełny bufor wstrzymuje producenta. `StreamConfig.lossy(capacity)` odrzuca najstarszy zbuforowany wiersz przy przepełnieniu. `StreamConfig.sampled(capacity, interval)` zachowuje pierwszy wiersz, a następnie po jednym wierszu co `interval` pozycji. Pojemność i interwał muszą być dodatnie.

`stream.collect().await` opróżnia `LineStream` do `Result<List<Text>, ShellError>`. Oczekuj na `stream.job.wait()`, aby uzyskać kod wyjścia polecenia. Asynchroniczny generator `stream_lines(&command)` używa ograniczonego pobierania z wyprzedzeniem (prefetch) i nie ma całkowitego limitu bajtów.

### Obserwowanie ścieżek {#watching-paths}

`core.shell.watch.watch(pattern)` odpytuje bieżący katalog co 200 ms. Użyj
`watch_with(pattern, interval, filter)`, aby zmienić interwał lub skonfigurować
`WatchFilter`. Główny wzorzec glob oraz dowolny wzorzec filtrujący dopasowują ścieżki względne do
obserwowanego katalogu. Między składnikami we wzorcu glob używaj `/`.

`WatchFilter.default()` pomija istniejące ścieżki i używa 100 ms okna
tłumienia drgań (debounce). `with_initial(true)` zgłasza istniejące dopasowania jako `Created`.
`with_pattern(pattern)` dodatkowo zawęża dopasowania. `with_debounce(window)`
publikuje zmiany netto podczas pierwszego skanowania w chwili upływu okna lub po nim.
Zmiana, która cofnie się przed tym skanowaniem, nie generuje zdarzenia. Zerowe okno
publikuje zmiany w tym skanowaniu, które je zaobserwuje. Odpytywanie porównuje
czasy modyfikacji z rozdzielczością jednej sekundy.

Uruchom obserwatora wewnątrz aktywnego `AsyncRuntime`. Na macOS `watch_native(pattern)` używa mechanizmu kqueue do subskrybowania ścieżek pasujących przy starcie. Natywna zmiana nazwy zawiera ścieżkę zgłoszoną przez system operacyjny. Natywne modyfikacje niosą `Maybe.None` dla obu znaczników czasu. Modyfikacje z odpytywania niosą `Maybe.Some` z poprzednim i bieżącym uniksowym znacznikiem czasu.

Odczytaj zdarzenie przez `handle.receiver.recv_fut().await`. Oczekiwanie na `handle.job.kill()` zleca anulowanie i zwraca `ShellError.Cancelled` po zatrzymaniu workera. Odbiornik zdarzeń zamyka się wraz z zakończeniem workera. Oczekuj na `handle.job.wait()`, aby zaobserwować błąd rejestracji lub systemu plików.

Natywny backend dla systemu Linux wybiera inotify i obecnie nie kompiluje się. W systemie Windows `watch_native` przełącza się awaryjnie na obserwator odpytujący, który wykorzystuje `core.io.fs.read_dir` i `core.io.fs.metadata` oparte na natywnych uchwytach wyszukiwania katalogów i zapytaniach o informacje o plikach systemu Windows.

## 11. Odsyłacze {#11-cross-references}

- [Książka kucharska → Narzędzie CLI](../cookbook/cli-tool.md) — budowanie
  kompletnej aplikacji CLI z użyciem `core.shell`.
- [Książka kucharska → Skrypty powłoki](../cookbook/shell-scripting.md) —
  przepisy `core.shell`.
- [Samouczki → Narzędzie CLI](../tutorials/cli-tool.md) — prowadzony
  przewodnik.
- [Stdlib → io](./io.md) — fundament operacji wejścia/wyjścia na plikach.
- [Stdlib → context](./context.md) — mechanizm DI dla
  `ShellContext`.
- [Język → system kontekstów](../language/context-system.md) —
  bazowa powierzchnia języka.
- [Typy architektury → Capability](../architecture-types/primitives/capability.md)
  — architektoniczny odpowiednik `PermissionSet`.
