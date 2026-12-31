---
sidebar_position: 26
title: "core.shell — skrip shell bertipe"
description: "Kerangka kerja skrip shell bertipe milik Verum — literal ShellCommand sh#\"...\", Executor dengan percobaan ulang/batas waktu/batal, komposisi Pipeline dan Transducer, DSL GitCmd/DockerCmd/KubectlCmd, FD dan kunci yang dikelola CBGR, bawaan murni, utilitas teks, prompt, progres, sinyal, dan pembantu skrip."
status: partial
status_detail: "Uji kesesuaian interpreter lulus untuk core.shell.escape (complete) dan suite parsial dalam core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker, dan dsl.kubectl). Executor, jobs, stream, serta submodul runtime/interaktif lainnya tetap belum terverifikasi; pengiriman injeksi dependensi ShellContext bercakupan sudah tersambung ke core.shell.exec, ShellCommand, dan Executor."
slug: /id/docs/stdlib/shell
locale: "id"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — skrip shell bertipe {#core-shell-typed-shell-scripting}

**Lapisan:** Ring 5 (`domain`) · **Mount:** `mount core.shell.*;`

`core.shell` adalah kerangka kerja skrip shell milik Verum. Modul ini
memadukan ergonomi shell (literal bertag `sh#"..."`, pipeline, glob, pemantau
berkas, prompt, sinyal, serta bawaan berkas/teks dalam-proses) dengan jaminan
bahasa sistem: interpolasi perintah yang diamankan (*auto-escaped*) secara
otomatis, nilai `ShellResult` / `ShellError` bertipe, sumber daya OS yang
dikelola CBGR bersifat afin (`ShellFd`, `TempFile`, `FileLock`), kebijakan
kapabilitas (`PermissionSet`), dan DSL perintah bertipe untuk `git`,
`docker`, serta `kubectl`.

Pilih `core.shell` untuk skrip otomasi, build, deployment, dan DevOps yang
mengorkestrasi proses dan berkas. Pilih [`core.cli`](./cli.md) saat merancang
antarmuka argumen bendera/subperintah yang kompleks, dan
[`core.script`](./script.md) saat menyematkan interpreter skrip runtime di
dalam aplikasi host Verum.

### Memilih antarmuka shell {#choosing-a-shell-interface}

| Antarmuka | Contoh | Paling cocok untuk |
|---|---|---|
| **Literal bertag `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Perintah ringkas dengan pelolosan injeksi-shell otomatis |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Eksekusi proses langsung dengan pembatalan eksplisit dan pemeriksaan status keluar |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Langkah jaringan/CI yang tidak stabil dan butuh percobaan ulang, backoff, dan batas waktu |
| **`Pipeline` + transduser** | `pipeline(...).pipe(...).run()` | Perintah multi-tahap yang saling bertautan dan transformasi baris dalam-proses |
| **DSL bertipe (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Masukan tersaring (`GitUrl`, `DockerImage`, `KubeName`) yang menolak argumen cacat sejak awal |
| **Bawaan murni** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Langkah berkas/jalur lintas platform tanpa memunculkan biner eksternal |

## Mulai cepat {#quick-start}

### Pengamanan karakter perintah dan utilitas teks murni (dapat dijalankan tanpa memunculkan proses) {#pure-shell-helpers}

Bangun perintah yang dikutip secara aman serta saring dan deduplikasi baris sepenuhnya di dalam proses tanpa memunculkan proses eksternal sama sekali:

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

### Menjalankan perintah eksternal dan glob (`async`) {#async-shell-commands}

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

## Tata letak modul {#module-layout}

`mount core.shell.*;` mengekspor ulang permukaan API utama dari semua
submodul:

| Submodul | Ekspor utama |
| --- | --- |
| `core.shell.command` | `ShellCommand` (tipe nilai dari literal `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (diekspor ulang oleh `core.shell.*`); mount `ExitStatus` dan `ShellLinesIter` langsung dari `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (ditambah `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` dari `core.base.iterator`) |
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

## Eksekusi perintah (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Fungsi eksekutor inti {#core-executor-functions}

Pengirim standar meresolusi `ShellContext` aktif dari tumpukan konteks bercakupan (`current_shell_context()`); padanan `*_in`-nya menerima `&ShellContext` eksplisit tanpa memodifikasi keadaan ambien:

| Fungsi | Tipe kembalian | Perilaku |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Menjalankan teks perintah melalui `<shell> -c`; menangkap stdout, stderr, dan status keluar. Galat pengiriman menghasilkan hasil sintetis dengan kode keluar `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Menjalankan teks perintah melalui `<shell> -c`; memunculkan galat pengiriman sebagai `Result.Err`. Proses anak yang selesai mempertahankan status keluarnya (panggil `.ok()?` untuk menolak keluar tak-nol). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Eksekusi langsung yang meneruskan `args: List<Text>` tanpa interpretasi shell. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Eksekusi shell yang dapat dibatalkan; mengirim `SIGTERM` dan setelah `grace: Duration` (`Duration.zero()` memakai bawaan 5 dtk) mengirim `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Eksekusi langsung yang dapat dibatalkan dengan jendela tenggang penghentian yang identik. |

### `ShellResult` dan `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` mempertahankan byte stdout dan stderr mentah (dekode UTF-8
bersifat opsional): `.stdout()`, `.text()` (terpangkas), `.lines()`,
`.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`,
`.command_text()`, `.ok()` (mengonversi keluar tak-nol ke
`ShellError.NonZeroExit`), serta `IntoIterator` atas baris stdout melalui
`ShellLinesIter` (yang juga mengimplementasikan baik `Iterator` maupun `IntoIterator`).

Setiap varian `ShellError` mengekspos bidang publik `command: Text` (juga
dapat dibaca melalui `.command(&self) -> &Text`) dan mengimplementasikan
`Display`, `Debug`, `Clone`, `PartialEq`, `Eq`, dan `Send` (`NonZeroExit`
membandingkan `command`, `status.code()`, dan `stderr`):

| Varian `ShellError` | Bidang publik tambahan |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` dan literal bertag `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` membangun `ShellCommand` bersemantik-nilai tanpa langsung
mengeksekusinya. Setiap interpolasi `${expr}` diamankan (*escaped*) secara
otomatis melalui `ShellEscape` sehingga data terinterpolasi menjadi satu token
shell yang aman; penyambungan mentah tanpa kutip mensyaratkan `$unsafe{expr}`
di dalam blok `unsafe`.

| Metode pada `ShellCommand` | Tanda tangan | Perilaku |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Membungkus teks perintah yang sudah diamankan |
| `as_text` | `fn(&self) -> &Text` | Meminjam teks perintah tertangkap untuk diagnostik |
| `run` | `async fn(&self) -> ShellResult` | Mengeksekusi melalui `sh` di bawah `ShellContext` aktif |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Mengeksekusi melalui `sh_in` di bawah `ShellContext` eksplisit |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Mengeksekusi melalui `sh_check` di bawah `ShellContext` aktif |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Mengeksekusi melalui `sh_check_in` di bawah `ShellContext` eksplisit |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Mengeksekusi melalui `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Membatalkan setelah `after` dengan tenggang 5 dtk |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Generator asinkron yang menghasilkan baris stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` yang sadar tekanan balik (*backpressure*) |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Menggabungkan sebagai `self \| other` dalam satu pemanggilan shell |
| `merge_stderr` | `fn(self) -> ShellCommand` | Menambahkan `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Menambahkan `> path` (pemanggil harus mengamankan `path`) |

### `Executor` dan percobaan ulang (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` adalah pembangun tak-berubah (`new`, `with_timeout`, `with_retry`,
`with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`).
Memanggil `with_context(ctx: ShellContext)` mengikat penimpaan `ShellContext`
eksplisit sehingga `Executor.sh` dan `Executor.run` mengirim melalui
`sh_with_cancel_in` / `run_with_cancel_in` tanpa melihat atau memutasi
tumpukan ambien; bila diabaikan, `Executor` membaca tumpukan `ShellContext` aktif.
Tanpa kebijakan percobaan ulang, `Executor.sh` dan `Executor.run` mengembalikan
status proses anak yang selesai termasuk keluar tak-nol. Dengan `with_retry(policy)`,
keluar tak-nol dikonversi menjadi `ShellError.NonZeroExit` dan diteruskan ke
`policy.retry_on` selama percobaan masih tersisa (`max_attempts` mencakup
percobaan awal).

Konstruktor `ShellRetryPolicy`: `simple(max)` (jitter penuh eksponensial
1 dtk–30 dtk, mencoba ulang semuanya kecuali `PermissionDenied`),
`on_exit_codes(max, codes)` (jitter 500 mdtk–15 dtk), dan
`custom(max, backoff, retry_on)`.

`with_timeout(duration)` menegakkan satu tenggat waktu total di seluruh
percobaan dan jeda mundur; `with_cancel(token)` mengomposisikan pembatalan
eksternal dengan tenggat waktu tersebut. Keduanya menginterupsi tidur percobaan
ulang dan menghentikan proses anak aktif dengan `ShellError.Cancelled`.

## Pengamanan karakter shell (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` mencegah injeksi shell di empat dialek shell:

| Tipe / Fungsi | Permukaan | Peran |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` di Linux/macOS, `Cmd` di Windows) | Memilih aturan pengutipan shell target |
| `ShellEscape` | Protokol dengan `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Implementasi bawaan: `Text`, `Int`, `Bool`, `&T`, `List<T>` (digabung spasi), `Maybe<T>` (`""` pada `None`), `ShellRaw`. | Batasan wajib untuk `${expr}` di `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Opsi keluar verbatim tanpa kutip yang mendasari `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Pengutipan murni satu lintasan per dialek |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Menggabungkan token terkutip dengan spasi |
| `validate_sh` | `fn(s: &Text) -> Bool` | Memeriksa keseimbangan kutip tunggal/ganda dan garis miring terbalik di akhir |

## Pipeline dan transduser bertipe (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` mengembalikan `Pipeline<Text, Text>` (`len(&self) -> Int` melaporkan jumlah tahapan) yang mengeksekusi tahapan `Command` dan tahapan baris (`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`) yang saling berselingan sesuai urutan deklarasi yang tepat. Tahapan `Command` yang bersebelahan digabung dengan pipa shell; tahapan baris berjalan pada posisi yang dideklarasikan dan mengalirkan keluaran hasil transformasinya ke stdin perintah berikutnya dengan penanganan tekanan balik (*backpressure*) non-blokir, penanganan keluar-dini (*broken-pipe*), serta dukungan pembatalan. Pipeline khusus-perintah dieksekusi secara langsung dan mempertahankan status keluar, stderr, dan byte mentah secara verbatim.

Eksekusi pipeline dengan `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)`, atau `run_with_cancel_in(&ctx, &token, grace)`—mempertahankan batas izin dan lingkungan `ShellContext` aktif atau eksplisit di setiap tahapan.

`core.shell.transducer` menyediakan pabrik berorientasi shell di atas
`core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Kategori | Ekspor |
| --- | --- |
| Operator tak-berkeadaan | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Operator berkeadaan | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Komposisi | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Sink | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Penggerak | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` mengonsumsi `xs` secara berurutan dan langsung berhenti
ketika suatu tahapan atau sink mengembalikan `ReduceResult.Reduced(acc)`.
Untuk lipatan berkeadaan, pasangkan `StatefulTransducer.new(initial_state,
operation)` dengan `let (mut state, operation) = stage.into_parts();` lalu
teruskan `operation` dan `&mut state` ke `transduce_stateful`.

## DSL perintah bertipe (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Ketiga DSL memodelkan perintah sebagai tipe jumlah aljabar dengan atom
penyempurnaan tervalidasi (`parse(Text) -> Result<T, ShellError>`), perender
pengutip `.render() -> Text` / `.render_for(ShellFlavour) -> Text`, dan
eksekutor asinkron kelas satu (`git`, `docker`, `kubectl`) yang merender dan
mengirim melalui `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Atom tervalidasi & enum:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Varian `GitCmd`:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Eksekutor:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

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

- **Atom tervalidasi & pembantu:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **Varian `DockerCmd`:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Eksekutor:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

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

`KubectlCmd<R: KubeResource>` memparameterisasi perintah berdasarkan tipe
penanda yang mengimplementasikan `KubeResource`:

| Tipe penanda | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Atom tervalidasi & enum:** `KubeName.parse` (label DNS-1123, ≤ 63 karakter), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **Varian `KubectlCmd<R>`:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Memanggil `render` pada `Logs` atau `Exec` untuk penanda sumber daya yang `supports_logs()` / `supports_exec()`-nya `false` akan mengalami panik.
- **Eksekutor:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Bawaan murni dan utilitas sistem berkas (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Operasi berkas dan PATH bawaan (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Implementasi pure-Verum di atas `core.io.fs` dan `core.base.env` menghindari
pembuatan subproses dan memunculkan galat `Result<..., ShellError>` yang
seragam:

| Kelompok | Fungsi |
| --- | --- |
| Salin / pindah / hapus | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (mundur ke salin+hapus lintas volume), `rm(path)`, `rm_rf(path)` (berhasil jika path sudah tidak ada) |
| Direktori | `mkdir(path)`, `mkdir_p(path)` |
| Baca / tulis | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Kueri & PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (memeriksa `.exe`/`.cmd`/`.bat` di Windows), `command_exists(&program)` |
| Pembantu sementara | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Pencocokan glob sistem berkas (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` mengembalikan nilai `PathBuf`
terurut leksikografis di bawah direktori dasar eksplisit. `glob`,
`glob_files`, `glob_dirs`, dan `glob_with_hidden` beroperasi dari direktori
kerja proses. `*` tetap berada dalam satu komponen path, `**` melintasi
pemisah, `?` mencocokkan satu byte non-pemisah, dan `[abc]`/`[!abc]`
mencocokkan kelas karakter. Penjelajahan memasuki direktori nyata dan
melewati penurunan melalui tautan simbolik; pola yang tidak valid
mengembalikan `ShellError.SpawnFailed`.

### Pemantauan path (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` melakukan polling direktori saat ini setiap 200 mdtk;
`watch_with(pattern, interval, filter)` mengonfigurasi interval dan
`WatchFilter` (`default()` melewati kecocokan awal dengan debounce 100 mdtk;
`with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` memiliki empat
varian: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`,
`Deleted { path }`, `Renamed { path }` (semuanya mengekspos `.path()`).

Mulai pemantau di dalam `AsyncRuntime` aktif, baca peristiwa melalui
`handle.receiver.recv_fut().await` atau `handle.for_each(f).await`, dan
hentikan melalui `handle.job.kill().await`. Di macOS, `watch_native(pattern)`
menggunakan `kqueue` (berlangganan ke path yang awalnya cocok; `Modified`
membawa stempel waktu `Maybe.None`). Di Linux, kompilasi inotify native saat
ini gagal; di Windows, `watch_native` mundur ke polling.

## Utilitas teks murni (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Alternatif murni dalam-proses alih-alih memunculkan `grep`, `sed`, `awk`,
`sort`, `uniq`, dan `wc`:

| Fungsi / Tipe | Tanda tangan | Perilaku |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Filter baris substring persis, tak-peka huruf besar-kecil, atau terbalik |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Filter baris regex / ekstraksi kecocokan pertama per baris cocok |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Penggantian literal atau regex (mendukung referensi-balik `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Penggantian literal per baris |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Ekstraksi bidang berindeks-0 menurut spasi putih atau pemisah eksplisit (`""` jika hilang) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Pengurutan leksikografis dan deduplikasi berurutan |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; mengimplementasikan `Clone`, `PartialEq`, `Eq`, `Debug`) | Hitungan baris, kata, dan byte |
| `column_format` | `(&List<List<Text>>) -> Text` | Pemformat tabular dengan bantalan spasi berlebar otomatis |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Pembungkus transduser yang kompatibel dengan pipeline |

## Sumber daya yang dikelola CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile`, dan `FileLock` adalah tipe `affine` yang melepaskan
pegangan OS secara otomatis saat di-drop; `SharedFd` menyediakan pemakaian
bersama berhitung-referensi lintas tugas asinkron.

| Tipe | API utama | Perilaku drop |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Menutup deskriptor `File` yang mendasari |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Menutup pegangan dan memutus tautan berkas kecuali dipersistenkan |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Melepaskan kunci seluruh-berkas konsultatif dan menutup berkas |
| `SharedFd` | `new(ShellFd)`, `clone(&self) -> SharedFd` inheren (bukan protokol `Clone`), `as_raw()`, `is_unique()` | Menutup deskriptor ketika klon terakhir di-drop |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // kunci konsultatif dilepaskan secara otomatis di sini
```

## Konteks, izin, dan `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, tumpukan DI bercakupan, dan pembantu bebas (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` membungkus direktori kerja, penimpaan lingkungan aditif,
dialek shell, biner shell, `PermissionSet`, `MockLayer` opsional, `verbose`,
dan `dry_run`:

- **Konstruktor:** `ShellContext.default()`, `ShellContext.for_tests()` (tiruan kosong ketat + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Pembangun berantai:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Pembantu resolusi:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Pembantu bebas:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — masing-masing membaca `ShellContext` aktif melalui `current_shell_context()` dan menurunkan salinan yang diperbarui tanpa memutasi keadaan global proses.

`core.shell.context` memelihara tumpukan `ShellContext` bercakupan yang aman-utas dan dilindungi `Mutex`, yang dirujuk oleh `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor` (saat `.with_context(...)` tidak disetel), dan `cwd` / `cd` / `set_env`:

| Fungsi / Tipe | Tanda tangan | Perilaku |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Mengembalikan klon cuplikan dari `ShellContext` teratas, jatuh kembali ke `ShellContext.default()` saat tumpukan kosong |
| `push_shell_context` | `fn(ctx: ShellContext)` | Mendorong `ctx` sebagai `ShellContext` aktif |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Mengeluarkan dan mengembalikan `ShellContext` yang paling baru didorong, jika ada |
| `set_shell_context` | `fn(ctx: ShellContext)` | Mengganti `ShellContext` aktif di puncak tumpukan (atau mendorongnya saat tumpukan kosong) |
| `reset_shell_context` | `fn()` | Membersihkan seluruh bingkai yang terpasang, memulihkan `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Penjaga RAII yang mendorong `ctx` saat masuk dan mengeluarkannya secara otomatis saat `Drop` (atau lebih awal melalui `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Menjalankan `body` di dalam `ShellContextGuard.enter(ctx)`, memulihkan konteks sebelumnya saat kembali atau *unwind* |

Untuk tugas asinkron konkuren yang memerlukan isolasi per-tugas tanpa menyentuh tumpukan ambien seluruh proses, teruskan `&ctx` secara eksplisit menggunakan `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}`, atau `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Pemasangan RAII bercakupan pada tumpukan ShellContext aktif:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // ShellContext sebelumnya dipulihkan di sini

    // Konteks per-panggilan eksplisit (terisolasi per tugas, tanpa mutasi tumpukan ambien):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Pembantu bercakupan sinkron:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Izin shell (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` membawa daftar-izinkan (*allowlist*) opsional yang independen
(`run`, `fs_read`, `fs_write`, `net`, `env`) bersama tipe jumlah
`PermissionKind` (`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Mulailah dari
`PermissionSet.deny_all()` lalu aktifkan kapabilitas melalui `with_run`,
`with_fs_read`, `with_fs_write`, `with_net`, dan `with_env`, atau gunakan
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

- `check_run` mencocokkan path program persis atau basename-nya.
- `check_fs_read` / `check_fs_write` membandingkan path absolut ternormalisasi leksikal terhadap direktori literal (mencakup turunannya) atau pola glob.
- `check_net(host, port)` mencocokkan host persis, domain wildcard (`*.example.invalid:443`), dan CIDR IPv4/IPv6 (`[::1]:22`); port `0` meminta pemeriksaan khusus host.
- `check_env` mencocokkan nama variabel secara utuh.
- `parse_frontmatter(source)` mengurai direktif `// !@permission(...)` di atas garis dasar `deny_all()` (atau mengembalikan `unrestricted()` bila tidak ada direktif).

### `MockLayer` — skrip shell yang dapat diuji {#8-mocklayer-testable-shell-scripts}

Bangun konteks tiruan dari daftar nilai `MockResponse` menggunakan
`MockResponse.success(pattern, stdout)` dan
`MockResponse.failure(pattern, stderr, code)`:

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

    // Pengiriman konteks eksplisit (tanpa subproses yang dilahirkan):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Atau pasang pada tumpukan ambien bercakupan agar pembantu bersarang mewarisi mock:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` bersifat ketat (`strict_no_match = true`, memunculkan
`ShellError.SpawnFailed` pada perintah yang tidak cocok);
`MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` meneruskan
saat meleset. Pencocokan memeriksa perintah persis terlebih dahulu, lalu
keterkandungan substring, lalu wildcard `"*"`. Saat menggerakkan `MockLayer`
secara langsung dalam uji unit melalui `mock.dispatch(&cmd)`,
`mock.recorded_calls()` mengembalikan log perintah yang dikirim.

## Pekerjaan latar belakang dan pengaliran (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Pekerjaan latar belakang (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Panggil `background(command)` atau `background_with_grace(command, grace)` di
dalam tugas asinkron aktif untuk memperoleh `JobHandle` (`command()`,
`is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Baik `wait()`
maupun `kill()` mengonsumsi pegangan; menunggu `JobWait` mengembalikan
`Result<ShellResult, ShellError>`.

| Orkestrator | Tanda tangan | Semantik |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Menunggu semua pegangan sesuai urutan masukan |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Menjalankan semua perintah secara konkuren; galat tidak membatalkan saudara |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Membatasi perintah konkuren ketika `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Membatalkan rekan pada galat pertama atau keluar tak-nol; menunggu pembersihan sebelum mengembalikan galat pertama |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Eksekusi nurseri terstruktur; keluar tak-nol dipetakan ke `NonZeroExit` per item |

### Pengaliran baris terbatas (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` mengembalikan `LineStream`
(`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, metode
`collect()` dan `for_each(f)`). `StreamConfig` menjaga bidang-bidangnya tetap privat;
`StreamConfig.default()` mengatur
`buffer = 256`, `on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`,
`max_memory = 16 MiB`; prasetel `StreamConfig.lossy(cap)` (`DropOldest`) dan
`StreamConfig.sampled(cap, interval)` (`Sample(interval)`) ditambah
`OverflowPolicy.DropNewest` dan
`OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` mengendalikan tekanan balik.
`stream_lines(&command)` membungkus ini sebagai generator asinkron dengan
`max_memory = 0`.

## Prompt interaktif, progres, dan sinyal (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Prompt interaktif (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Menampilkan prompt dan membaca satu baris (`input_opt` mengembalikan `Maybe.None` pada EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Mengembalikan `default` pada masukan kosong |
| `input_required` | `(&Text) -> Text` | Meminta ulang hingga tidak kosong |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Meminta ulang sambil mencetak `× <msg>` hingga validator mengembalikan `Result.Ok` |
| `password` | `(&Text) -> Text` | Membaca baris kata sandi (shim penonaktifan gema platform saat ini berupa no-op, sehingga masukan tetap bergema hingga intrinsik gema terminal tersambung) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (bawaan `false`) atau `[Y/n]` (bawaan `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Pemilihan menu bernomor (tampilan berbasis-1; `multi_select` mengembalikan indeks berbasis-0) |

### Bilah progres dan spinner (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, mengimplementasikan `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Merender waktu berlalu dan ETA melalui *carriage return*.
- `Spinner` (`@must_consume`, mengimplementasikan `Drop`): `Spinner.start(label)` memunculkan animasi asinkron pada runtime saat ini menggunakan `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` mengembalikan `Future` yang membatalkan tugas, membersihkan baris, dan mencetak pesan akhir.

### Penangkap sinyal (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Item | Tanda tangan | Perilaku |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Memasang penangan sinyal proses bebas-lingkungan |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Memasang penangan untuk `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Mendaftarkan `handler` pada `Int`, `Term`, dan `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Pemasangan bercakupan dengan pemulihan RAII melalui `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Mengabaikan `sig` selama `body`, lalu mengatur ulang disposisi |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Memulihkan disposisi OS sebelumnya saat `release()` atau `Drop` |

Meneruskan sinyal yang tidak dapat ditangkap (`Signal.Kill` atau `Signal.Stop`) ke `trap` atau `SignalGuard.install` mengembalikan `Result.Err(SignalError.Uncatchable(sig))` tanpa mengubah disposisi sinyal proses.

## Konfigurasi skrip bertipe penyempurnaan (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` menyediakan atom konfigurasi terurai yang menolak
masukan tak valid dengan `ShellError.SpawnFailed`:

| Tipe | Kontrak validasi | Pengakses |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — mensyaratkan setidaknya satu elemen | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — memeriksa `min <= len <= max`; mengimplementasikan `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — cocok dengan `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — menolak byte NUL (`\0`) yang disematkan | `as_text()` |
| `SemVerRef` | `parse(s)` — string versi semantik | `as_text()` |
| `PortNumber` | `parse(n)` — bilangan bulat dalam `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — nama host RFC-1123, ≤ 253 karakter | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 karakter huruf kecil/digit/titik/tanda hubung, tanpa `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — menggabungkan `KubeName`, `SemVerRef`, `KubeNamespace`, path `.yaml`/`.yml`, dan `timeout: PortNumber` | Bidang publik (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Pembantu skrip (`core.shell.script`) {#script}

Utilitas terpadu untuk skrip shell mandiri `#!/usr/bin/env verum`:

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Mengembalikan argumen CLI dari pengguna (tidak termasuk `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Mengembalikan argumen pengguna ke-`n` (berindeks-0) |
| `args_count` | `fn() -> Int` | Jumlah argumen pengguna |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Segera keluar dengan `code`, `0`, atau `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Mencetak `msg` ke stderr dan keluar dengan `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Mengurai frontmatter `// !@permission(...)` menjadi `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Membaca `path` dan memanggil `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Keluar `0` pada `Result.Ok(())`, atau mencetak `error: ...` ke stderr dan keluar `1` pada `Result.Err` |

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

## Status {#status}

| Submodul | Status | Suite kesesuaian |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` & `default_flavour` tercakup; metode iterasi-karakter `Escaper` diuji pada tingkat bahasa) |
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
| `exec`, `interactive` | **unverified** | Belum ada direktori suite mandiri |

## Lihat juga {#see-also}

- [Buku Resep: skrip shell](../cookbook/shell-scripting.md) — resep praktis `core.shell`.
- [Buku Resep: membangun alat CLI](../cookbook/cli-tool.md) — menggabungkan `core.cli` dan `core.shell`.
- [Mode skrip](../getting-started/script-mode.md) — skrip mandiri, shebang, dan sandboxing `--allow` CLI.
- [`core.cli`](./cli.md) — penguraian dan verifikasi argumen CLI deklaratif.
- [`core.script`](./script.md) — menyematkan skrip Verum di dalam program Verum host.
- [`core.io`](./io.md) — primitif berkas dan proses yang mendasari.
- [`core.context`](./context.md) — substrat injeksi dependensi untuk `ShellContext`.
