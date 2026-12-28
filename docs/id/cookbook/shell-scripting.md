---
title: Pembuatan skrip shell
description: "Skrip shell bermutu produksi dengan escape aman-tipe, konkurensi terstruktur, DSL perintah bertipe, dan verifikasi."
locale: "id"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/id/docs/cookbook/shell-scripting"
---

# Pembuatan skrip shell {#shell-scripting}

Kerangka kerja pembuatan skrip shell Verum (`core/shell/`) menggantikan skrip
`bash` atau bergaya `zx` yang ad-hoc dengan runtime bertipe penuh yang dapat
diverifikasi dan diskalakan dari perintah satu baris hingga daemon yang berjalan
lama. Semua bagian berikut mengasumsikan satu impor tunggal:

```verum
mount core.shell.*;
```

Impor ini memasukkan eksekutor (`run`, `sh`, `Executor`), pembantu konkurensi
terstruktur (`background`, `parallel`, `parallel_bounded`, `fail_fast`,
`fanout`), streaming (`stream_lines`), DSL perintah bertipe (`git`, `docker`,
`kubectl`), fungsi bawaan (`cp`, `which`, `mkdir_p`), dialog interaktif
(`input`, `confirm`, `password`), indikator kemajuan (`Progress`, `Spinner`),
serta pembantu konfigurasi bertipe penyempurnaan ke dalam cakupan.

Untuk referensi API lengkap, lihat
[stdlib → shell](../stdlib/shell.md).

## Mulai cepat {#quick-start}

Escape argumen tak terpercaya dengan aman untuk shell POSIX menggunakan `Escaper.posix`
dan validasi sintaks perintah dengan `validate_sh`:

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

## Memilih API eksekusi shell {#choosing-a-shell-api}

| Kebutuhan | API | Di-escape otomatis? | Catatan |
|---|---|---|---|
| Perintah cepat dengan variabel terinterpolasi | `sh#"cmd ${arg}".run_check().await?` | Ya (`ShellEscape`) | Pilihan bawaan; gagal pada kode keluar bukan nol |
| Memeriksa kode keluar tanpa gagal pada nilai bukan nol | `sh#"cmd ${arg}".run().await` | Ya (`ShellEscape`) | Mengembalikan `ShellResult` secara langsung dengan `code()`, `success()`, `text()`, `stderr()` |
| Mengalirkan stdout besar baris demi baris | `stream_lines(cmd)` | Ya | Memori konstan untuk memantau log atau pipa besar |
| Argumen terprogram, variabel lingkungan, batas waktu, percobaan ulang | `Executor` / `Pipeline` | Ya (daftar argv) | Terbaik untuk pustaka yang dapat digunakan kembali dan alur pipa terstruktur |
| Pembangun subperintah bertipe | `core.shell.dsl.{git, docker, kubectl}` | Ya | Flag bertipe dan keluaran terstruktur untuk perkakas CLI umum |

## Pengiriman literal bertanda dengan auto-escape {#tagged-literal-dispatch-with-auto-escape}

Primitif dasarnya adalah literal bertanda `sh#"..."`. Setiap `${expr}` di
dalam literal otomatis dilewatkan melalui protokol `ShellEscape`, sehingga
data pengguna tidak dapat keluar dari bentuk terpetiknya:

`sh#"..."` membangun nilai `ShellCommand` — sudah di-escape otomatis, tetapi
belum dijalankan. Mengeksekusinya adalah langkah eksplisit yang terpisah
(`.run()` atau `.run_check()`, keduanya `async`), membaca `ShellContext`
lokal-utas yang aktif (`core.shell.context.current_shell_context()`, atau
teruskan konteks eksplisit dengan `.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // aman — bahkan jika user_input adalah "'; rm -rf /"
    Result.Ok(())
}
```

Ketika Anda benar-benar ingin menyambungkan teks shell tanpa escape (jarang,
berbahaya), gunakan `$unsafe{...}` di dalam blok `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Resep cepat {#quick-recipes}

### Menjalankan perintah dan menangkap keluaran {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, sudah dipangkas
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Menyambung pipa melintasi beberapa perintah {#pipe-through-several-commands}

`Text` tidak memiliki metode `parse` — konversi adalah protokol `from_str`
yang dipanggil **pada tipe target**, bukan dirangkai dari string sumber:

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

### Mengurai keluaran JSON menjadi nilai bertipe {#parse-json-output-into-a-typed-value}

Tidak ada fasilitas umum untuk "mengurai teks JSON sebagai tipe `T`".
Satu-satunya protokol JSON-bertipe-ke-nilai di pustaka standar
(`JsonDeserialize<T>`) milik ekstraktor badan permintaan HTTP Weft — protokol
tersebut terhubung ke pemeriksaan `Content-Type` dan kode status HTTP, tidak
tersedia untuk teks sembarang. Yang tersedia secara umum adalah
`core.encoding.json.parse`, yang mengembalikan pohon `JsonValue` tak bertipe
yang Anda telusuri sendiri:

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

Jika program Anda memerlukan rekaman `Pod` lengkap alih-alih hitungan,
perluas cabang `match` di atas medan demi medan (`JsonValue.JsonString` untuk
`name`, `JsonValue.JsonBool` untuk `ready`); belum ada derive yang melakukannya
untuk Anda di luar jalur penangan Weft saat ini.

### Menjalankan perintah secara paralel {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Mengalirkan keluaran berdurasi panjang {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Untuk produser yang sangat cepat, gunakan varian terbatas dengan kebijakan
luapan eksplisit:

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

### Pembatalan dengan masa tenggang {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

Eksekutor mengirim `SIGTERM` terlebih dahulu, menunggu hingga `5s` untuk
keluar secara anggun, lalu meningkatkan ke `SIGKILL` — sesuai konvensi
penutupan Unix standar.

### Percobaan ulang dengan backoff eksponensial {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## DSL perintah bertipe {#typed-command-dsls}

Untuk perkakas yang sering dipanggil, utamakan tipe perintah aljabar daripada
`sh#` bentuk bebas. Setiap DSL menyediakan atom argumen bertipe penyempurnaan
dan metode `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

URL dan refspec yang tidak valid ditolak saat konstruksi:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — penyempurnaan dilanggar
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

DSL kubectl diparameterisasi atas tipe penanda `KubeResource` (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), yang memasok
kata benda sumber daya serta bendera kapabilitas (`supports_logs()`, `supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Saat merender `KubectlCmd.Logs` atau `KubectlCmd.Exec`, `render()` memeriksa
`R.supports_logs()` dan `R.supports_exec()` pada waktu eksekusi serta mengalami
panik jika dipanggil pada sumber daya yang tidak mendukung operasi tersebut
(misalnya, `KubectlCmd<ConfigMap>.Logs`).

## Bawaan (tanpa spawning) {#built-ins-no-spawning}

Implementasi murni-Verum untuk operasi berkas umum. Lebih cepat daripada
melahirkan proses `cp`/`rm`/`which` setiap kali dipanggil, dan portabel secara
identik di seluruh platform:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Konfigurasi bertipe penyempurnaan {#refinement-typed-configurations}

`core/shell/verify.vr` menyediakan atom penyempurnaan yang dapat digunakan
kembali. Konstruktor mengembalikan `Err` pada masukan yang tidak valid.
`NonEmpty.from_list` menerima daftar milik sendiri dan melaporkan
`ShellError.SpawnFailed` untuk masukan kosong. Untuk masukan tak-kosong,
`first()` meminjam elemen pertamanya dan `into_list()` mengembalikan elemen
dalam urutan aslinya.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` juga memeriksa nama layanan, versi, namespace, ekstensi
manifes, dan batas waktu.

## Dialog interaktif {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Indikator kemajuan {#progress-indicators}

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

Mulai spinner dari sebuah tugas pada runtime yang aktif. Proses unduhan dapat
menyimpan pegangan yang dikembalikan hingga peristiwa penyelesaiannya.
Kembalikan future penghentian ke penjadwal untuk mencetak jumlah byte akhir
setelah animasi berhenti. Men-drop pegangan akan membatalkan animasi dan
membersihkan baris.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Izin (frontmatter) {#permissions-frontmatter}

Untuk skrip Verum mandiri yang dijalankan melalui `verum` atau `verum run`,
deklarasikan pemberian kapabilitas yang diberlakukan dalam blok metadata TOML
`// /// script` (dan timpa atau perluas dengan `--allow`, `--allow-all`, atau
`--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Lihat [Mode skrip — Mengotakpasirkan skrip dengan izin](../getting-started/script-mode.md#frontmatter)
untuk tata bahasa izin CLI lengkap di Tingkat 0 dan AOT Tingkat 1.

Pada tingkat pustaka, `core.shell.permissions.parse_frontmatter` dan
`bootstrap_from_file` juga mengurai direktif `// !@permission(...)` menjadi
`PermissionSet` / `ShellContext` yang dapat Anda periksa secara langsung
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

## Konteks `ShellContext` bercakupan dan pengujian dengan mock {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` mengelola tumpukan nilai `ShellContext` yang aman-utas
(direktori kerja, penimpaan lingkungan aditif, dialek shell, izin, dan
`MockLayer`) yang dibaca secara otomatis oleh `sh`, `sh_check`, `run`,
`sh_with_cancel`, `run_with_cancel`, dan literal `sh#"..."`:

- **Cakupan sinkron**: `with_shell_context(ctx, || { ... })` mendorong `ctx`,
  menjalankan *closure*, dan memulihkan konteks sebelumnya saat kembali atau *unwind*.
- **Penjaga RAII (ideal untuk `async fn`)**: `let _guard = ShellContextGuard.enter(ctx);`
  mendorong `ctx` dan mengeluarkannya secara otomatis saat `_guard` di-*drop*
  (atau lebih awal melalui `guard.release()`). Baca cuplikan aktif kapan saja
  dengan `current_shell_context()`.
- **Pengirim per-panggilan eksplisit**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in`, dan `ShellCommand.{run_in, run_check_in}` dieksekusi di
  bawah `&ShellContext` eksplisit tanpa menyentuh tumpukan ambien — ideal untuk
  tugas konkuren dalam `nursery`.
- **`Executor` terikat**: `Executor.new().with_context(ctx)` melampirkan
  `ShellContext` langsung ke pipeline batas waktu, percobaan ulang, dan
  pembatalan milik eksekutor.

Bangun respons `ShellContext.mock([...])` yang telah disiapkan untuk menguji
logika shell secara hermetik tanpa melahirkan proses nyata:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Konteks ambien bercakupan melalui penjaga RAII (mencegat sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Pengiriman per-panggilan eksplisit (tanpa mutasi ambien):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor yang terikat pada konteks tiruan:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Gunakan `ShellContext.for_tests()` untuk lapisan tiruan kosong yang ketat yang
dipasangkan dengan `PermissionSet.deny_all()`, dan `cd(&path)` /
`set_env(&key, &val)` untuk menurunkan konteks termodifikasi dari
`current_shell_context()`. Lihat
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
untuk urutan prioritas pencocokan (persis → substring → wildcard `"*"`) dan
`recorded_calls()`.

## Lihat juga {#see-also}

- [stdlib → shell](../stdlib/shell.md) — referensi API lengkap
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implementasi
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — cakupan pemeriksaan tipe
