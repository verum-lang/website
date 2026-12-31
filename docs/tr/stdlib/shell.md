---
sidebar_position: 26
title: "core.shell — tür güvenli kabuk betikleme"
description: "Verum'un tür güvenli kabuk betikleme çerçevesi — sh#\"...\" ShellCommand sabitleri, yeniden deneme/zaman aşımı/iptal destekli Executor, Pipeline ve Transducer bileşimi, GitCmd/DockerCmd/KubectlCmd DSL'leri, CBGR yönetimli dosya tanımlayıcıları ve kilitler, saf yerleşikler, metin araçları, istemler, ilerleme, sinyaller ve betik yardımcıları."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core.shell.escape (complete) ve core-tests/shell içindeki kısmi paketler (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker ve dsl.kubectl) için geçer. Executor, jobs, stream ve kalan çalışma zamanı/etkileşimli alt modüller doğrulanmamış durumdadır; kapsamlı ShellContext bağımlılık enjeksiyonu dağıtımı core.shell.exec, ShellCommand ve Executor içine bağlanmıştır."
slug: "/tr/docs/stdlib/shell"
locale: "tr"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — tür güvenli kabuk betikleme {#core-shell-typed-shell-scripting}

**Katman:** Ring 5 (`domain`) · **Bağlama:** `mount core.shell.*;`

`core.shell`, Verum'un kabuk betikleme çerçevesidir. Kabuk ergonomisini (`sh#"..."` etiketli sabitler, ardışık düzenler, glob kalıpları, dosya izleyiciler, istemler, sinyaller ve süreç içi dosya/metin yerleşikleri) sistem dili güvenceleriyle birleştirir: otomatik kaçışlanan komut aradeğerlemesi, türlendirilmiş `ShellResult` / `ShellError` değerleri, afin CBGR yönetimli işletim sistemi kaynakları (`ShellFd`, `TempFile`, `FileLock`), yetkinlik ilkeleri (`PermissionSet`) ve `git`, `docker`, `kubectl` için türlendirilmiş komut DSL'leri.

Süreçleri ve dosyaları düzenleyen otomasyon, derleme, dağıtım ve DevOps betikleri için `core.shell` seçin. Karmaşık bayrak/alt komut argüman arayüzleri tasarlarken [`core.cli`](./cli.md), bir Verum konak uygulamasının içine çalışma zamanı betik yorumlayıcısı gömerken ise [`core.script`](./script.md) seçin.

### Kabuk arayüzü seçimi {#choosing-a-shell-interface}

| Arayüz | Örnek | En iyi kullanım alanı |
|---|---|---|
| **`sh#"..."` etiketli sabiti** | `sh#"rg ${pat} src".run_check().await?` | Otomatik kabuk enjeksiyonu kaçışlaması ile özlü komutlar |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Açık iptal ve çıkış durumu denetimleriyle doğrudan süreç yürütme |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Yeniden deneme, bekleme (backoff) ve zaman aşımı gerektiren kararsız ağ/CI adımları |
| **`Pipeline` + dönüştürücüler (transducers)** | `pipeline(...).pipe(...).run()` | İç içe geçmiş çok aşamalı komut ve süreç içi satır dönüşümleri |
| **Tipli DSL'ler (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Hatalı biçimlendirilmiş argümanları erkenden reddeden iyileştirilmiş girdiler (`GitUrl`, `DockerImage`, `KubeName`) |
| **Saf yerleşikler** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Harici ikili dosya başlatmadan platformlar arası dosya/yol adımları |

## Hızlı başlangıç {#quick-start}

### Saf komut kaçışlama ve metin araçları (süreç başlatmadan çalıştırılabilir) {#pure-shell-helpers}

Hiç harici süreç başlatmadan, tamamen süreç içinde güvenli biçimde alıntılanmış komutlar oluşturun ve satırları süzün/tekilleştirin:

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

### Harici komutları ve glob kalıplarını çalıştırma (`async`) {#async-shell-commands}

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

## Modül düzeni {#module-layout}

`mount core.shell.*;` tüm alt modüllerdeki birincil API yüzeyini yeniden dışa aktarır:

| Alt modül | Birincil dışa aktarımlar |
| --- | --- |
| `core.shell.command` | `ShellCommand` (`sh#"..."` sabitlerinin değer türü) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (`core.shell.*` tarafından yeniden dışa aktarılır); `ExitStatus` ve `ShellLinesIter` türlerini doğrudan `core.shell.result` üzerinden bağlayın |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (ayrıca `core.base.iterator` içinden `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer`) |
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

## Komut yürütme (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Çekirdek yürütücü işlevleri {#core-executor-functions}

Standart dağıtıcılar etkin `ShellContext` değerini kapsamlı bağlam yığınından (`current_shell_context()`) çözümler; `*_in` karşılıkları ise ortam durumunu değiştirmeden açık bir `&ShellContext` kabul eder:

| İşlev | Dönüş türü | Davranış |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Komut metnini `<shell> -c` üzerinden çalıştırır; stdout, stderr ve çıkış durumunu yakalar. Gönderim hataları `255` çıkış kodlu sentezlenmiş bir sonuç verir. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Komut metnini `<shell> -c` üzerinden çalıştırır; gönderim hatalarını `Result.Err` olarak yüzeye çıkarır. Tamamlanan bir alt süreç çıkış durumunu korur (sıfır olmayan çıkışları reddetmek için `.ok()?` çağırın). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Kabuk yorumlaması olmadan `args: List<Text>` geçirerek doğrudan çalıştırır. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | İptal edilebilir kabuk yürütümü; `SIGTERM` gönderir ve `grace: Duration` (`Duration.zero()` ise 5 sn varsayılanı kullanılır) sonrasında `SIGKILL` gönderir. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Aynı ek süre sonlandırmasıyla iptal edilebilir doğrudan çalıştırma. |

### `ShellResult` ve `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` ham stdout ve stderr baytlarını korur (UTF-8 çözümü isteğe bağlıdır): `.stdout()`, `.text()` (kırpılmış), `.lines()`, `.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()` (sıfır olmayan çıkışı `ShellError.NonZeroExit` hatasına dönüştürür) ve `ShellLinesIter` (kendisi de hem `Iterator` hem de `IntoIterator` uygular) aracılığıyla stdout satırları üzerinde `IntoIterator`.

Her `ShellError` varyantı genel bir `command: Text` alanı sunar (`.command(&self) -> &Text` ile de okunabilir) ve `Display`, `Debug`, `Clone`, `PartialEq`, `Eq` ile `Send` uygular (`NonZeroExit`, `command`, `status.code()` ve `stderr` alanlarını karşılaştırır):

| `ShellError` varyantı | Ek genel alanlar |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` ve `sh#"..."` etiketli sabitleri (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."`, hemen çalıştırmadan değer-anlambilimli bir `ShellCommand` oluşturur. Her `${expr}` aradeğerlemesi `ShellEscape` üzerinden otomatik olarak kaçışlanır; böylece aradeğerlenen veri tek ve güvenli bir kabuk belirteci hâline gelir. Ham alıntılanmamış ekleme yalnızca bir `unsafe` bloğu içinde `$unsafe{expr}` gerektirir.

| `ShellCommand` yöntemi | İmza | Davranış |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Önceden kaçışlanmış komut metnini sarmalar |
| `as_text` | `fn(&self) -> &Text` | Tanılama için yakalanan komut metnini ödünç alır |
| `run` | `async fn(&self) -> ShellResult` | Etkin `ShellContext` altında `sh` aracılığıyla yürütür |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Açık bir `ShellContext` altında `sh_in` aracılığıyla yürütür |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Etkin `ShellContext` altında `sh_check` aracılığıyla yürütür |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Açık bir `ShellContext` altında `sh_check_in` aracılığıyla yürütür |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | `sh_with_cancel` aracılığıyla yürütür |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | `after` sonrasında 5 sn ek süreyle iptal eder |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Stdout satırları üreten eşzamansız üreteç |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | Geri basınç duyarlı `LineStream` |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Tek kabuk çağrısında `self \| other` olarak birleştirir |
| `merge_stderr` | `fn(self) -> ShellCommand` | `2>&1` ekler |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | `> path` ekler (çağıran `path` değerini kaçışlamalıdır) |

### `Executor` ve yeniden denemeler (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` değişmez bir oluşturucudur (`new`, `with_timeout`, `with_retry`, `with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`). `with_context(ctx: ShellContext)` çağrısı, `Executor.sh` ve `Executor.run` işlevlerinin ortam yığınına danışmadan veya onu değiştirmeden `sh_with_cancel_in` / `run_with_cancel_in` üzerinden dağıtılmasını sağlayan açık bir `ShellContext` geçersiz kılması bağlar; belirtilmediğinde `Executor` etkin `ShellContext` yığınını okur. Yeniden deneme ilkesi olmadan `Executor.sh` ve `Executor.run` sıfır olmayan çıkışlar dahil tamamlanan alt sürecin durumunu döndürür. `with_retry(policy)` ile sıfır olmayan çıkışlar `ShellError.NonZeroExit` olarak dönüştürülür ve deneme hakkı kaldığı sürece `policy.retry_on` işlevine iletilir (`max_attempts` ilk denemeyi içerir).

`ShellRetryPolicy` kurucuları: `simple(max)` (üstel tam titreşimli 1 sn–30 sn, `PermissionDenied` dışındaki her şeyi yeniden dener), `on_exit_codes(max, codes)` (500 ms–15 sn titreşim) ve `custom(max, backoff, retry_on)`.

`with_timeout(duration)` denemeler ve geri çekilme gecikmeleri boyunca tek bir toplam son süre uygular; `with_cancel(token)` dış iptali son süreyle birleştirir. İkisi de yeniden deneme uyumasını kesebilir ve etkin bir alt süreci `ShellError.Cancelled` ile sonlandırabilir.

## Kabuk kaçışlama (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape`, dört kabuk lehçesi boyunca kabuk enjeksiyonunu önler:

| Tür / İşlev | Yüzey | Görev |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (Linux/macOS'ta `Posix`, Windows'ta `Cmd`) | Hedef kabuk alıntılama kurallarını seçer |
| `ShellEscape` | `fn shell_quote(&self, flavour: ShellFlavour) -> Text` yöntemli protokol. Yerleşik uygulamalar: `Text`, `Int`, `Bool`, `&T`, `List<T>` (boşlukla birleştirilmiş), `Maybe<T>` (`None` için `""`), `ShellRaw`. | `sh#"..."` içinde `${expr}` için gereken kısıt |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | `$unsafe{...}` arkasındaki birebir alıntısız vazgeçme türü |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Lehçe başına tek geçişli saf alıntılama |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Alıntılanmış belirteçleri boşluklarla birleştirir |
| `validate_sh` | `fn(s: &Text) -> Bool` | Dengeli tek/çift tırnakları ve sondaki ters eğik çizgiyi denetler |

## Tür güvenli ardışık düzenler ve dönüştürücüler (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()`, iç içe geçmiş `Command` aşamalarını ve satır aşamalarını (`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`) birebir bildirim sırasıyla yürüten bir `Pipeline<Text, Text>` döndürür (`len(&self) -> Int` aşama sayısını raporlar). Bitişik `Command` aşamaları kabuk borularıyla birleştirilir; satır aşamaları bildirildikleri konumda çalışır ve dönüştürülen çıktılarını, engelleyici olmayan geri basınç (backpressure) yönetimi, erken çıkış (kopuk boru / broken-pipe) yönetimi ve iptal desteğiyle sonraki herhangi bir komutun standart girdisine (stdin) akıtır. Yalnızca komutlardan oluşan ardışık düzenler doğrudan yürütülür ve çıkış durumunu, stderr çıktısını ve ham baytları birebir korur.

Ardışık düzenleri `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)` veya `run_with_cancel_in(&ctx, &token, grace)` ile yürütün — böylece etkin veya açık `ShellContext` izin ve ortam sınırları her aşamada korunur.

`core.shell.transducer`, `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}` üzerinde kabuk odaklı fabrikalar sunar:

| Kategori | Dışa aktarımlar |
| --- | --- |
| Durumsuz işleçler | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Durumlu işleçler | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Bileşim | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Alıcılar (Sinks) | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Sürücüler | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into`, `xs` listesini sırayla tüketir ve bir aşama ya da alıcı `ReduceResult.Reduced(acc)` döndürdüğünde hemen durur. Durumlu katlamalar için `StatefulTransducer.new(initial_state, operation)` yapısını `let (mut state, operation) = stage.into_parts();` ile eşleştirin ve `operation` ile `&mut state` değerlerini `transduce_stateful` işlevine geçirin.

## Tür güvenli komut DSL'leri (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Üç DSL'nin tamamı komutları doğrulanmış iyileştirme atomlarına (`parse(Text) -> Result<T, ShellError>`), bir `.render() -> Text` / `.render_for(ShellFlavour) -> Text` alıntılama oluşturucusuna ve `sh_check` üzerinden işleyip dağıtan birinci sınıf eşzamansız bir yürütücüye (`git`, `docker`, `kubectl`) sahip cebirsel toplam türleri olarak modeller.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Doğrulanmış atomlar ve numaralandırmalar:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **`GitCmd` varyantları:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Yürütücü:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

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

- **Doğrulanmış atomlar ve yardımcılar:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **`DockerCmd` varyantları:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Yürütücü:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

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

`KubectlCmd<R: KubeResource>`, komutları `KubeResource` uygulayan bir işaretçi türüyle parametrelendirir:

| İşaretçi türü | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Doğrulanmış atomlar ve numaralandırmalar:** `KubeName.parse` (DNS-1123 etiketi, ≤ 63 karakter), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **`KubectlCmd<R>` varyantları:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. `supports_logs()` / `supports_exec()` değeri `false` olan bir kaynak işaretçisi için `Logs` veya `Exec` üzerinde `render` çağırmak panikler.
- **Yürütücü:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Saf yerleşikler ve dosya sistemi araçları (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Yerleşik dosya ve PATH işlemleri (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

`core.io.fs` ve `core.base.env` üzerindeki saf Verum uygulamaları alt süreç başlatmaktan kaçınır ve tekdüze `Result<..., ShellError>` hataları üretir:

| Grup | İşlevler |
| --- | --- |
| Kopyalama / taşıma / silme | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (birimler arasında kopyala+sil geri dönüşüne geçer), `rm(path)`, `rm_rf(path)` (yol zaten yoksa başarılı olur) |
| Dizinler | `mkdir(path)`, `mkdir_p(path)` |
| Okuma / yazma | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Sorgular ve PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (Windows'ta `.exe`/`.cmd`/`.bat` denetler), `command_exists(&program)` |
| Geçici yardımcılar | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Dosya sistemi glob eşleştirme (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` açık bir temel dizin altında sözlük sırasına göre sıralanmış `PathBuf` değerleri döndürür. `glob`, `glob_files`, `glob_dirs` ve `glob_with_hidden` sürecin çalışma dizininden çalışır. `*` tek bir yol bileşeni içinde kalır, `**` ayırıcıları aşar, `?` ayırıcı olmayan bir baytla eşleşir ve `[abc]`/`[!abc]` karakter sınıflarıyla eşleşir. Gezinme gerçek dizinlere girer ve sembolik bağlantılar üzerinden inişi atlar; geçersiz örüntüler `ShellError.SpawnFailed` döndürür.

### Yolları izleme (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` geçerli dizini her 200 ms'de bir yoklar; `watch_with(pattern, interval, filter)` aralığı ve `WatchFilter` değerini yapılandırır (`default()`, 100 ms sıçrama önlemeyle başlangıç eşleşmelerini atlar; `with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` dört varyanta sahiptir: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`, `Deleted { path }`, `Renamed { path }` (tümü `.path()` sunar).

İzleyicileri etkin bir `AsyncRuntime` içinde başlatın, olayları `handle.receiver.recv_fut().await` veya `handle.for_each(f).await` ile okuyun ve `handle.job.kill().await` ile durdurun. macOS'ta `watch_native(pattern)` `kqueue` kullanır (başlangıçta eşleşen yollara abone olur; `Modified`, `Maybe.None` zaman damgaları taşır). Linux'ta yerel inotify derlemesi şu anda başarısız olmaktadır; Windows'ta `watch_native` yoklamaya geri döner.

## Saf metin araçları (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

`grep`, `sed`, `awk`, `sort`, `uniq` ve `wc` başlatmaya yönelik süreç içi, saf seçenekler:

| İşlev / Tür | İmza | Davranış |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Tam alt dizgi, büyük/küçük harfe duyarsız veya ters çevrilmiş satır süzgeci |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Düzenli ifade satır süzgeci / eşleşen satır başına ilk eşleşme çıkarma |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Düz veya düzenli ifade değiştirme (`$1`, `$2` geri başvurularını destekler) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Satır başına düz değiştirme |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Boşluk veya açık ayırıcı ile 0-tabanlı alan çıkarma (eksikse `""`) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Sözlüksel sıralama ve ardışık tekilleştirme |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; `Clone`, `PartialEq`, `Eq`, `Debug` uygular) | Satır, sözcük ve bayt sayımı |
| `column_format` | `(&List<List<Text>>) -> Text` | Otomatik genişlikli boşluk dolgulu tablo biçimlendirici |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Ardışık düzen uyumlu dönüştürücü sarmalayıcıları |

## CBGR yönetimli kaynaklar (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` ve `FileLock`, bırakılma anında işletim sistemi tutamaçlarını otomatik olarak serbest bırakan `affine` türlerdir; `SharedFd` eşzamansız görevler arasında başvuru sayımlı paylaşım sağlar.

| Tür | Anahtar API | Bırakma (drop) davranışı |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Alttaki `File` tanımlayıcısını kapatır |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Tutamacı kapatır ve kalıcı kılınmadıkça dosyanın bağlantısını keser |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Önerisel tüm-dosya kilidini serbest bırakır ve dosyayı kapatır |
| `SharedFd` | `new(ShellFd)`, içsel `clone(&self) -> SharedFd` (`Clone` protokolü değil), `as_raw()`, `is_unique()` | Son klon bırakıldığında tanımlayıcıyı kapatır |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // önerisel kilit burada otomatik olarak serbest bırakılır
```

## Bağlam, izinler ve `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, kapsamlı DI yığını ve serbest yardımcılar (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext`; çalışma dizinini, eklemeli ortam geçersiz kılmalarını, kabuk lehçesini, kabuk ikilisini, `PermissionSet`, isteğe bağlı `MockLayer`, `verbose` ve `dry_run` değerlerini kapsüller:

- **Kurucular:** `ShellContext.default()`, `ShellContext.for_tests()` (katı boş taklit + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Zincirlenebilir oluşturucular:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Çözümleme yardımcıları:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Serbest yardımcılar:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — her biri etkin `ShellContext` değerini `current_shell_context()` üzerinden okur ve süreç geneli durumu değiştirmeden güncellenmiş bir kopya türetir.

`core.shell.context`; `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor` (`.with_context(...)` ayarlanmadığında) ve `cwd` / `cd` / `set_env` tarafından başvurulan, iş parçacığı güvenli ve `Mutex` korumalı bir kapsamlı `ShellContext` yığını tutar:

| İşlev / Tür | İmza | Davranış |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | En üstteki `ShellContext` değerinin anlık kopyasını döndürür; yığın boşken `ShellContext.default()` değerine düşer |
| `push_shell_context` | `fn(ctx: ShellContext)` | `ctx` değerini etkin `ShellContext` olarak yığına iter |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Varsa en son itilen `ShellContext` değerini çıkarır ve döndürür |
| `set_shell_context` | `fn(ctx: ShellContext)` | Yığının tepesindeki etkin `ShellContext` değerini değiştirir (veya yığın boşsa iter) |
| `reset_shell_context` | `fn()` | Kurulmuş tüm çerçeveleri temizleyerek `ShellContext.default()` değerini geri yükler |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Girişte `ctx` değerini iten ve `Drop` sırasında (ya da `release()` ile daha erken) otomatik olarak çıkaran RAII koruyucusu |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | `body` işlevini `ShellContextGuard.enter(ctx)` içinde çalıştırır, dönüşte veya geri sarmada önceki bağlamı geri yükler |

Süreç geneli ortam yığınına dokunmadan görev başına yalıtım gerektiren eşzamanlı `async` görevler için `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}` veya `Executor.new().with_context(ctx)` kullanarak `&ctx` değerini açıkça geçirin.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Etkin ShellContext yığınında kapsamlı RAII kurulumu:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // önceki ShellContext burada geri yüklenir

    // Çağrı başına açık bağlam (görev yalıtımlı, ortam yığını değişmez):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Eşzamanlı kapsamlı yardımcı:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Kabuk izinleri (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet`, `PermissionKind` toplam türü (`Run`, `FsRead`, `FsWrite`, `Net`, `Env`) yanında bağımsız isteğe bağlı izin listeleri (`run`, `fs_read`, `fs_write`, `net`, `env`) taşır. `PermissionSet.deny_all()` ile başlayıp `with_run`, `with_fs_read`, `with_fs_write`, `with_net` ve `with_env` aracılığıyla yetkinlikleri etkinleştirin veya `PermissionSet.unrestricted()` kullanın.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` tam bir program yoluyla veya temel adıyla eşleşir.
- `check_fs_read` / `check_fs_write` sözcüksel olarak normalleştirilmiş mutlak yolları sabit dizinlerle (alt öğeleri kapsayarak) veya glob örüntüleriyle karşılaştırır.
- `check_net(host, port)` tam konaklarla, joker etki alanlarıyla (`*.example.invalid:443`) ve IPv4/IPv6 CIDR'larıyla (`[::1]:22`) eşleşir; `0` kapısı yalnızca konak denetimi ister.
- `check_env` tam değişken adlarıyla eşleşir.
- `parse_frontmatter(source)`, `// !@permission(...)` yönergelerini bir `deny_all()` tabanı üzerine ayrıştırır (yönerge yoksa `unrestricted()` döndürür).

### `MockLayer` — test edilebilir kabuk betikleri {#8-mocklayer-testable-shell-scripts}

`MockResponse.success(pattern, stdout)` ve `MockResponse.failure(pattern, stderr, code)` kullanarak bir `MockResponse` listesinden taklit bağlam oluşturun:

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

    // Açık bağlam dağıtımı (alt süreç başlatılmaz):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Veya iç içe yardımcıların taklidi devralması için kapsamlı ortam yığınına kurun:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` katıdır (`strict_no_match = true`, eşleşmeyen komutlarda `ShellError.SpawnFailed` yükseltir); `MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` eşleşme olmadığında gerçek yürütmeye düşer. Eşleştirme önce tam komutu, sonra alt dizgi içermeyi, sonra `"*"` joker karakterini denetler. Birim testlerinde bir `MockLayer` örneğini doğrudan `mock.dispatch(&cmd)` üzerinden sürerken `mock.recorded_calls()` dağıtılan komutların günlüğünü döndürür.

## Arka plan işleri ve akış (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Arka plan işleri (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Bir `JobHandle` (`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`) elde etmek için etkin bir eşzamansız görev içinde `background(command)` veya `background_with_grace(command, grace)` çağırın. Hem `wait()` hem de `kill()` tutamacı tüketir; `JobWait` beklenilmesi `Result<ShellResult, ShellError>` döndürür.

| Düzenleyici | İmza | Anlambilim |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Tüm tutamaçları girdi sırasıyla bekler |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Tüm komutları eşzamanlı çalıştırır; hatalar kardeşleri iptal etmez |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | `max_in_flight > 0` olduğunda eşzamanlı komut sayısını sınırlar |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | İlk hatada veya sıfır olmayan çıkışta eşleri iptal eder; ilk hatayı döndürmeden önce temizliği bekler |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Yapılandırılmış kreş yürütümü; sıfır olmayan çıkışlar öğe başına `NonZeroExit` olarak eşlenir |

### Sınırlı satır akışı (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await`, bir `LineStream` (`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, `collect()` ve `for_each(f)` yöntemleri) döndürür. `StreamConfig` alanlarını özel tutar; `StreamConfig.default()`, `buffer = 256`, `on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`, `max_memory = 16 MiB` ayarlar; `StreamConfig.lossy(cap)` (`DropOldest`) ve `StreamConfig.sampled(cap, interval)` (`Sample(interval)`) ön ayarları ile `OverflowPolicy.DropNewest` ve `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` geri basıncı denetler. `stream_lines(&command)` bunu `max_memory = 0` ile eşzamansız bir üreteç olarak sarmalar.

## Etkileşimli istemler, ilerleme ve sinyaller (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Etkileşimli istemler (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | İstem gösterir ve bir satır okur (`input_opt` EOF'ta `Maybe.None` döndürür) |
| `input_default` | `(&Text, &Text) -> Text` | Boş girdide `default` döndürür |
| `input_required` | `(&Text) -> Text` | Boş olmayan girdi gelene kadar yeniden ister |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Doğrulayıcı `Result.Ok` döndürene kadar `× <msg>` yazdırarak yeniden ister |
| `password` | `(&Text) -> Text` | Bir parola satırı okur (platform yankı-devre-dışı-bırakma ara katmanları şu anda boş işlemdir; dolayısıyla uçbirim yankı yerleşik işlevleri bağlanana kadar girdi yankılanmaya devam eder) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (varsayılan `false`) veya `[Y/n]` (varsayılan `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Numaralı menü seçimi (1 tabanlı görünüm; `multi_select` 0 tabanlı dizinler döndürür) |

### İlerleme çubukları ve döndürücüler (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, `Drop` uygular): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Satır başı karakteriyle geçen süreyi ve tahmini kalan süreyi (ETA) çizer.
- `Spinner` (`@must_consume`, `Drop` uygular): `Spinner.start(label)` geçerli çalışma zamanında `SpinnerFrames.dots()` kullanarak eşzamansız bir animasyon başlatır; `.stop(message) -> SpinnerStop` görevi iptal eden, satırı temizleyen ve son iletiyi yazdıran bir `Future` döndürür.

### Sinyal tuzakları (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Öğe | İmza | Davranış |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Ortamdan bağımsız bir süreç sinyal işleyicisi kurar |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | `Signal.Int` / `Signal.Term` için işleyici kurar |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | `handler` işleyicisini `Int`, `Term` ve `Hup` üzerine kaydeder |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | `SignalGuard` aracılığıyla RAII geri yüklemeli kapsamlı kurulum |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | `body` süresince `sig` sinyalini yoksayar, ardından önceki davranışı sıfırlar |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | `release()` veya `Drop` sırasında önceki işletim sistemi sinyal davranışını geri yükler |

Yakalanamayan bir sinyali (`Signal.Kill` veya `Signal.Stop`) `trap` ya da `SignalGuard.install` işlevine geçirmek, süreç sinyal davranışlarını değiştirmeden `Result.Err(SignalError.Uncatchable(sig))` döndürür.

## İyileştirme türlendirilmiş betik yapılandırması (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify`, geçersiz girdileri `ShellError.SpawnFailed` ile reddeden ayrıştırılmış yapılandırma atomları sağlar:

| Tür | Doğrulama sözleşmesi | Erişimciler |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — en az bir eleman gerektirir | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — `min <= len <= max` denetler; `ShellEscape` uygular | `as_text()` |
| `EnvName` | `parse(s)` — `^[A-Za-z_][A-Za-z0-9_]*$` ile eşleşir | `as_text()` |
| `EnvValue` | `parse(s)` — gömülü NUL (`\0`) baytlarını reddeder | `as_text()` |
| `SemVerRef` | `parse(s)` — anlamsal sürüm dizgisi | `as_text()` |
| `PortNumber` | `parse(n)` — `1..=65535` aralığında tam sayı | `as_int()` |
| `HostName` | `parse(s)` — RFC-1123 konak adı, ≤ 253 karakter | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 küçük harf/rakam/nokta/tire karakteri, `..` yok | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — `KubeName`, `SemVerRef`, `KubeNamespace`, `.yaml`/`.yml` yolu ve `timeout: PortNumber` birleştirir | Genel alanlar (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Betik yardımcıları (`core.shell.script`) {#script}

`#!/usr/bin/env verum` tek başına kabuk betikleri için tek duraklı araçlar:

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Kullanıcı tarafından sağlanan CLI argümanlarını (`argv[0]` hariç) döndürür |
| `arg` | `fn(n: Int) -> Maybe<Text>` | `n`. kullanıcı argümanını döndürür (0 tabanlı) |
| `args_count` | `fn() -> Int` | Kullanıcı argümanlarının sayısı |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | `code`, `0` veya `1` ile hemen çıkış yapar |
| `die` | `fn(msg: &Text, code: Int) -> !` | `msg` iletisini stderr'e yazdırır ve `code` ile çıkar |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | `// !@permission(...)` ön bilgisini bir `ShellContext` içine ayrıştırır |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | `path` dosyasını okur ve `bootstrap` çağırır |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | `Result.Ok(())` durumunda `0` ile çıkar; `Result.Err` durumunda stderr'e `error: ...` yazdırıp `1` ile çıkar |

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

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` ve `default_flavour` kapsanır; `Escaper` karakter-yineleme yöntemleri dil düzeyinde sınanır) |
| `core.shell.command` | **kısmi** | [core-tests/shell/command](https://github.com/verum-lang/verum/tree/main/core-tests/shell/command) |
| `core.shell.context` | **kısmi** | [core-tests/shell/context](https://github.com/verum-lang/verum/tree/main/core-tests/shell/context) |
| `core.shell.permissions` | **kısmi** | [core-tests/shell/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/shell/permissions) |
| `core.shell.result` | **kısmi** | [core-tests/shell/result](https://github.com/verum-lang/verum/tree/main/core-tests/shell/result) |
| `core.shell.builtins` | **kısmi** | [core-tests/shell/builtins](https://github.com/verum-lang/verum/tree/main/core-tests/shell/builtins) |
| `core.shell.executor` | **doğrulanmamış** | [core-tests/shell/executor](https://github.com/verum-lang/verum/tree/main/core-tests/shell/executor) |
| `core.shell.jobs` | **doğrulanmamış** | [core-tests/shell/jobs](https://github.com/verum-lang/verum/tree/main/core-tests/shell/jobs) |
| `core.shell.pipeline` | **kısmi** | [core-tests/shell/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/shell/pipeline) |
| `core.shell.stream` | **doğrulanmamış** | [core-tests/shell/stream](https://github.com/verum-lang/verum/tree/main/core-tests/shell/stream) |
| `core.shell.text_utils` | **kısmi** | [core-tests/shell/text_utils](https://github.com/verum-lang/verum/tree/main/core-tests/shell/text_utils) |
| `core.shell.verify` | **kısmi** | [core-tests/shell/verify](https://github.com/verum-lang/verum/tree/main/core-tests/shell/verify) |
| `core.shell.dsl.git` | **kısmi** | [core-tests/shell/dsl/git](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/git) |
| `core.shell.dsl.docker` | **kısmi** | [core-tests/shell/dsl/docker](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/docker) |
| `core.shell.dsl.kubectl` | **kısmi** | [core-tests/shell/dsl/kubectl](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/kubectl) |
| `core.shell.glob` | **kısmi** | [core-tests/shell/glob](https://github.com/verum-lang/verum/tree/main/core-tests/shell/glob) |
| `core.shell.progress` | **kısmi** | [core-tests/shell/progress](https://github.com/verum-lang/verum/tree/main/core-tests/shell/progress) |
| `core.shell.resources` | **kısmi** | [core-tests/shell/resources](https://github.com/verum-lang/verum/tree/main/core-tests/shell/resources) |
| `core.shell.script` | **kısmi** | [core-tests/shell/script](https://github.com/verum-lang/verum/tree/main/core-tests/shell/script) |
| `core.shell.signal` | **kısmi** | [core-tests/shell/signal](https://github.com/verum-lang/verum/tree/main/core-tests/shell/signal) |
| `core.shell.transducer` | **kısmi** | [core-tests/shell/transducer](https://github.com/verum-lang/verum/tree/main/core-tests/shell/transducer) |
| `core.shell.watch` | **kısmi** | [core-tests/shell/watch](https://github.com/verum-lang/verum/tree/main/core-tests/shell/watch) |
| `exec`, `interactive` | **doğrulanmamış** | Henüz bağımsız paket dizini yok |

## Ayrıca bkz. {#see-also}

- [Tarif Kitabı: kabuk betikleme](../cookbook/shell-scripting.md) — pratik `core.shell` tarifleri.
- [Tarif Kitabı: CLI aracı oluşturma](../cookbook/cli-tool.md) — `core.cli` ve `core.shell` birleşimi.
- [Betik kipi](../getting-started/script-mode.md) — tek başına betikler, shebang satırları ve CLI `--allow` korumalı alan çalıştırması.
- [`core.cli`](./cli.md) — bildirimli CLI argüman ayrıştırma ve doğrulama.
- [`core.script`](./script.md) — konak Verum programının içine Verum betikleri gömme.
- [`core.io`](./io.md) — alttaki dosya ve süreç ilkelleri.
- [`core.context`](./context.md) — `ShellContext` için bağımlılık enjeksiyonu alt katmanı.
