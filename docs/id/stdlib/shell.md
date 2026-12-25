---
sidebar_position: 26
title: "core.shell — skrip shell bertipe"
description: "Kerangka kerja skrip shell Verum — literal bertag sh#\"...\", Pipeline / Transducer bertipe, DSL GitCmd / DockerCmd, FD yang dikelola CBGR, konteks shell bertipe izin."
status: regression-only
slug: "/id/docs/stdlib/shell"
locale: "id"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — skrip shell bertipe {#core-shell-typed-shell-scripting}

`core.shell` adalah kerangka kerja skrip shell milik Verum. Modul ini merupakan
padanan praktis dari `bash` / `zsh` / `fish` ditambah disiplin bertipe
yang dibawa Verum ke tugas sistem: setiap perintah adalah
`ShellResult` bertipe, setiap deskriptor berkas adalah sumber daya yang dikelola CBGR,
setiap izin adalah kapabilitas bertipe, dan setiap
perintah eksternal menerima `MockLayer` untuk pengujian.

Kerangka kerja ini menyasar skrip setingkat shell (pekerjaan pengganti `bash`)
tanpa mengorbankan jaminan verifikasi yang
membedakan Verum sebagai bahasa sistem. Skrip `core.shell` sepanjang 20 baris
mendapatkan tipe penyempurnaan, disiplin kapabilitas, dan
opsi verifikasi formal di samping ergonomi shell yang lazim.

## 1. Permukaan impor tunggal {#1-single-import-surface}

```verum
mount core.shell.*;
```

Setelah satu baris `mount` ini, pemanggil memiliki akses ke:

- `sh#"..."` — pengiriman (dispatch) shell literal bertag (tingkat parser)
- `sh()` / `sh_check()` / `run()` — eksekutor tingkat fungsi
- `Executor` — pelaksana perintah dengan dukungan batas waktu / coba ulang / pembatalan
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — konkurensi
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — aliran (streaming)
- `Pipeline<A,B>` — pembangun bertipe untuk pipeline yang fasih (fluent)
- `Transducer<A,B>` — operator aliran yang dapat dikomposisikan
- `GitCmd` / `DockerCmd` — DSL perintah bertipe
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — bawaan
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — sumber daya yang dikelola CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — primitif DI (injeksi dependensi)
- `Escaper` / `ShellEscape` / `ShellRaw` — protokol pelolosan (escape)
- `ShellResult` / `ShellError` — tipe kembalian / galat

## 2. Tiga fungsi eksekutor {#2-the-three-executor-functions}

| Fungsi | Mengembalikan | Perilaku |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Menjalankan teks shell dan menangkap stdout, stderr, serta status keluar. Galat pengiriman menghasilkan hasil dengan kode keluar 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Menjalankan teks shell dan mengembalikan galat pengiriman kepada pemanggil. Proses anak yang selesai mempertahankan status keluarnya. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Meneruskan `List<Text>` berisi argumen langsung ke program dan menangkap keluarannya. |

Gunakan `result.code()`, `result.stdout()`, dan `result.stderr()` untuk memeriksa proses yang telah selesai. Memanggil `result.ok()` mengubah status keluar yang tidak berhasil menjadi `ShellError.NonZeroExit` berisi perintah, status, dan stderr.

### Mencoba ulang perintah {#retrying-a-command}

`Executor.new().sh(&command).await` dan `Executor.new().run(&program, args).await` mengembalikan status proses anak yang telah selesai, termasuk status keluar bukan nol. Konfigurasikan `with_retry(policy)` untuk memperlakukan keluaran tersebut sebagai `ShellError.NonZeroExit`. Predikat menerima galat tersebut selama masih tersedia percobaan lain. Pengiriman pertama turut dihitung terhadap batas percobaan. Percobaan berikutnya yang berhasil mengembalikan keluarannya sendiri. Percobaan ulang yang ditolak atau kehabisan batas mengembalikan galat terakhir.

`with_timeout(duration)` menerapkan satu tenggat waktu untuk seluruh percobaan dan backoff. `with_cancel(token)` juga menerima pembatalan dari pemanggil. Keduanya dapat menginterupsi jeda coba ulang. Ketika perintah yang sedang berjalan dibatalkan, eksekutor menghentikan proses anak dan mengembalikan `ShellError.Cancelled`.

Pemanggil di modul lain dapat membangun varian `ShellError` atau mengikat
field bernamanya di dalam `match`. Setiap varian mengidentifikasi perintah terkait
dalam field publik `command: Text`.

| Varian | Field publik lainnya |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Globbing sistem berkas {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` mengembalikan nilai
`PathBuf` terurut untuk kecocokan di bawah direktori dasar eksplisit. `glob`,
`glob_files`, dan `glob_dirs` menggunakan direktori kerja proses dan
mengecualikan nama yang diawali titik. `glob_with_hidden` memungkinkan pemanggil
menyertakannya. `glob_files` memilih berkas reguler dan `glob_dirs` memilih
direktori. Suatu tautan dapat cocok dengan jenis targetnya. Penelusuran memasuki direktori
nyata dan melewati penurunan melalui tautan, termasuk tautan ke leluhur.
Pola yang tidak valid mengembalikan `ShellError.SpawnFailed`.

`*` tetap berada di dalam satu komponen jalur. Akhiran `**` dapat mengonsumsi seluruh
jalur yang tersisa, termasuk pemisah. Dalam `**/file`, prefiks cocok dengan nol
atau lebih komponen direktori lengkap. Pola tersebut cocok dengan `file` dan
`src/file` serta mengecualikan `profile`. Wildcard `?` cocok dengan satu byte.

## 3. Pengiriman shell literal bertag {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` membangun nilai `ShellCommand` tanpa langsung menjalankannya;
panggil `.run().await` atau `.run_check().await?` untuk mengeksekusi. Setiap interpolasi `${expr}`
diloloskan secara otomatis melalui `Escaper` / `ShellEscape` sehingga
nilai yang disisipkan tetap menjadi satu token shell yang aman. Gunakan `$unsafe{expr}` hanya di dalam
blok `unsafe` ketika menyambungkan sintaks shell tepercaya secara sengaja.

## 4. Pipeline bertipe + transducer {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` mengembalikan `Pipeline<Text, Text>` yang tahapan perintahnya digabungkan dengan
pipa shell (`|`) dan tahapan barisnya (`with_filter`, `with_map`,
`with_take`, `with_drop`, `with_transducer`) berjalan sesuai urutan deklarasi atas
stdout yang tertangkap. Sebuah `core.base.iterator.Transducer<A, B>` mengubah reducer
atas `B` menjadi reducer atas `A`. Setiap pemanggilan memilih tipe akumulatornya sendiri.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` mengonsumsi
daftar sesuai urutan masukan. Transformasi identitas meneruskan setiap item ke
sink. Mengembalikan `ReduceResult.Reduced(acc)` berhenti sebelum item berikutnya.
Daftar kosong mengembalikan akumulator awal tanpa memanggil sink.

Teruskan `counter` sebagai sink untuk menghitung item mulai dari bilangan bulat awal.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` melepaskan item dan mengembalikan `ReduceResult.Continue(())`.
Reducer sinkron memerlukan pembersihan sinkron untuk tipe masukannya.

Untuk lipatan (fold) berstatus, teruskan operasi dan status pemanggil secara terpisah ke
`transduce_stateful(inputs, operation, &mut state, initial, sink)`.
Operasi tersebut menerima sink dan status mutabel satu kali, sebelum item
pertama. Reducer yang dikembalikan memproses item secara berurutan dan berhenti pada `Reduced`.
`StatefulTransducer.new(initial_state, operation)` memasangkan keduanya untuk penyimpanan.
Gunakan `let (mut state, operation) = stage.into_parts();` untuk memulihkan keduanya berdasarkan
nilai dan memeriksa status setelah lipatan. Jika akumulator menyimpan
referensi, referennya harus tetap hidup selama hasilnya digunakan.

## 5. DSL perintah bertipe — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` dan `DockerCmd` adalah TIPE JUMLAH (sum type) dengan varian rekaman, bukan pembangun
fasih (fluent builder): Anda menyebut subperintah dan mengisi field-nya. Keduanya juga tidak
langsung mengeksekusi — `render()` menghasilkan teks perintah yang dikutip, dan `sh` menjalankannya.
Tidak ada `.run()` pada kedua tipe tersebut, dan tidak ada konstruktor `GitCmd.log()` /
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
    build_args: [("VERSION", "1.2.3")],   // sebuah FIELD, bukan langkah `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

Nilai utama DSL ini terletak pada PERENDERAN (rendering): setiap field melewati aturan
pengutipan host (`render_for(flav)` memilih `ShellFlavour` yang berbeda),
sehingga nama cabang atau tag yang mengandung spasi atau tanda kutip
tidak dapat keluar dari argumennya.
Setiap field varian dipetakan ke flag atau operan bertipe, sehingga nama yang salah ketik
muncul sebagai galat waktu kompilasi.

## 6. Sumber daya yang dikelola CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock`, dan `SharedFd` memiliki handle OS-nya dan
melepaskannya secara otomatis saat di-drop (`close`, `unlink`, pembukaan kunci advisory)
tanpa seremoni `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // kunci eksklusif ditahan selama masa hidup `lock`
    do_critical_work();
}  // kunci dilepaskan di sini, secara otomatis
```

## 7. Izin shell {#7-shell-permissions}

`PermissionSet` menyimpan aturan terpisah untuk menjalankan program, membaca dan menulis jalur, menghubungi host, serta mengakses variabel lingkungan. Bangun kebijakan dengan `PermissionSet.deny_all()` lalu aktifkan setiap kapabilitas yang diperlukan. Setiap metode `with_*` menggantikan daftar izin (allowlist) kapabilitas tersebut. Daftar kosong menolak semua permintaan untuk kapabilitas itu.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Teruskan kebijakan tersebut ke `ShellContext.with_permissions`. Pelaksana perintah memeriksa program sebelum menjalankannya dan mengembalikan `ShellError.PermissionDenied` jika pemeriksaan gagal. Aturan program menerima perintah persis atau nama dasarnya (basename). Aturan lingkungan mencocokkan nama variabel secara lengkap.

Gunakan `with_fs_read` dan `with_fs_write` untuk aturan jalur. Kedua pemeriksaan membandingkan jalur absolut setelah normalisasi leksikal. Direktori literal mencakup turunannya. Pola glob seperti `/project/out/*.log` memilih jalur yang cocok. Tautan simbolis diselesaikan oleh sistem berkas ketika pemanggil menggunakan jalur tersebut.

Gunakan `with_net` untuk host persis, domain wildcard, serta jaringan IPv4 atau IPv6. Tambahkan port untuk membatasi aturan, misalnya `*.example.invalid:443` atau `[::1]:22`. Pemanggil yang meneruskan port nol meminta pemeriksaan host saja.

`core.shell.permissions.parse_frontmatter` membaca direktif `// !@permission(...)`, dimulai dengan kebijakan tolak-semua dan mengumpulkan izin yang tercantum. Skrip tanpa direktif menerima `PermissionSet.unrestricted()`. Untuk izin skrip yang ditegakkan CLI di Tingkat 0 dan Tingkat 1 AOT, gunakan frontmatter TOML `permissions = [...]` pada `// /// script` dan `verum run --allow` / `--deny-all` (lihat [Mode skrip](../getting-started/script-mode.md#frontmatter)).

## 8. MockLayer — skrip shell yang dapat diuji {#8-mocklayer-testable-shell-scripts}

Lapisan tiruan (mock layer) dibangun dari daftar `MockResponse` dan diberikan ke
`ShellContext` melalui konstruktor statis — tidak ada pembangun berantai
`.mock(pattern, output)`:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` dan
`MockResponse.failure(pattern, stderr, code)` adalah dua konstruktor yang tersedia.
Pola dicocokkan secara persis terlebih dahulu, lalu berdasarkan sub-string; `"*"` berfungsi sebagai
penangkap semua (catch-all). `ShellContext.lenient_mock([..])` melakukan hal yang sama dengan
`strict_no_match` dimatikan, sehingga perintah yang tidak cocok diteruskan ke shell
nyata alih-alih memunculkan galat.

:::caution{title="Belum terhubung ke sistem konteks"}
`provide ShellContext = ctx;` belum menjangkau `sh()` / `sh_check()`.
Keduanya menyelesaikan konteksnya dengan memanggil `ShellContext.default()`
SECARA INTERNAL (`core/shell/exec.vr`), sehingga konteks tiruan yang diberikan
dibangun lalu diabaikan — perintah tetap berjalan secara nyata.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` menyatakan hal yang
sama dalam komentarnya dan merupakan spesifikasi `typecheck-pass` tepat karena
alasan tersebut: ia mengunci permukaan konstruksi yang SUDAH tersedia, dan
tidak mengklaim pengiriman (dispatch) yang belum tersedia.

Hingga koneksi tersebut selesai, gunakan lapisan tiruan melalui `ShellContext`
yang Anda teruskan secara eksplisit, dan baca hasilnya dari `ShellResult` —
`.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Pekerjaan latar belakang {#9-background-jobs}

Panggil `background(command)` atau `background_with_grace(command, grace)` di dalam tugas asinkron yang sedang berjalan. Pekerjaan tersebut mengambil kepemilikan teks perintah dan langsung mengembalikan `JobHandle`. Gunakan `command()` untuk memeriksa perintah yang dikirimkan dan `is_finished()` untuk memeriksa statusnya.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Baik `wait()` maupun `kill()` mengonsumsi handle tersebut dan mengembalikan future `JobWait`. Await future itu untuk menerima `Result<ShellResult, ShellError>`. Keluar normal mempertahankan kode keluar proses, termasuk kode bukan nol, bersama stdout dan stderr. Pembatalan berlaku saat diminta. Proses yang sedang berjalan memiliki masa tenggang (grace period) yang ditentukan untuk berhenti sebelum runtime memaksa penghentian dan menuainya (reap).

`parallel(commands).await` mengembalikan hasil setiap perintah sesuai urutan masukan. `parallel_bounded(commands, limit).await` menjaga hingga `limit` perintah berjalan bersamaan ketika batas tersebut bernilai positif. Keduanya mempertahankan status keluar setiap proses yang selesai.

`fail_fast(commands).await` mengembalikan hasil yang berhasil sesuai urutan masukan. Jika sebuah perintah gagal sementara perintah sebelumnya masih berjalan, grup tersebut membatalkan rekan-rekannya dan menunggu pembersihannya sebelum mengembalikan galat pertama yang teramati. Keluaran bukan nol menghasilkan `ShellError.NonZeroExit` dengan status dan stderr aslinya.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` menjalankan perintah-perintah tersebut dalam sebuah nursery dan mengembalikan satu hasil per masukan. Perintah yang keluar tidak berhasil menyumbangkan `ShellError.NonZeroExit` pada posisinya. Nursery melaporkan kegagalan tugasnya sendiri melalui `Result` terluar.

## 10. Streaming — pembaca baris terbatas {#10-streaming-bounded-line-readers}

Panggil `core.shell.stream.stream_lines_bounded(&command, config).await` dari `AsyncRuntime` yang aktif. Fungsi ini memulai perintah shell dan mengembalikan `Result<LineStream, ShellError>`. Penerima menghasilkan baris-baris stdout sebagai UTF-8. Akhiran baris dihapus, dan baris terakhir dapat berakhir pada EOF. UTF-8 yang tidak valid menghasilkan `ShellError.SpawnFailed` yang membawa perintah tersebut.

`StreamConfig.default()` menyangga (buffer) hingga 256 baris, membaca hingga 8192 byte sekaligus, dan membatasi total stdout hingga 16 MiB termasuk akhiran baris. Penyangga yang penuh membuat produsen menunggu. `StreamConfig.lossy(capacity)` membuang baris tersangga tertua saat penuh. `StreamConfig.sampled(capacity, interval)` menyimpan baris pertama lalu satu baris setiap `interval` posisi. Kapasitas dan interval harus positif.

`stream.collect().await` menguras `LineStream` menjadi `Result<List<Text>, ShellError>`. Await `stream.job.wait()` untuk mendapatkan status keluar perintah. Generator asinkron `stream_lines(&command)` menggunakan prefetch terbatas dan tidak memiliki batas total byte.

### Memantau jalur {#watching-paths}

`core.shell.watch.watch(pattern)` melakukan polling pada direktori saat ini setiap 200 ms. Gunakan
`watch_with(pattern, interval, filter)` untuk mengubah interval atau mengonfigurasi
`WatchFilter`. Glob utama dan pola filter apa pun mencocokkan jalur relatif terhadap
direktori yang dipantau. Gunakan `/` di antara komponen dalam glob.

`WatchFilter.default()` melewati jalur yang sudah ada dan menggunakan jendela debounce 100 ms.
`with_initial(true)` melaporkan kecocokan yang sudah ada sebagai `Created`.
`with_pattern(pattern)` membatasi kecocokan lebih lanjut. `with_debounce(window)`
memublikasikan perubahan bersih pada pemindaian pertama pada atau setelah jendela berakhir.
Perubahan yang kembali seperti semula sebelum pemindaian tersebut tidak menghasilkan kejadian. Jendela nol
memublikasikan perubahan pada pemindaian yang mengamatinya. Polling membandingkan
waktu modifikasi pada resolusi satu detik.

Mulai pemantau di dalam `AsyncRuntime` yang aktif. Di macOS, `watch_native(pattern)` menggunakan kqueue untuk berlangganan jalur yang cocok saat startup. Pengubahan nama (rename) native membawa jalur yang dilaporkan oleh OS. Modifikasi native membawa `Maybe.None` untuk kedua stempel waktu. Modifikasi polling membawa `Maybe.Some` dengan stempel waktu Unix sebelumnya dan saat ini.

Baca kejadian dengan `handle.receiver.recv_fut().await`. Melakukan await pada `handle.job.kill()` meminta pembatalan dan mengembalikan `ShellError.Cancelled` setelah pekerja berhenti. Penerima kejadian menutup ketika pekerja keluar. Await `handle.job.wait()` untuk mengamati galat pendaftaran atau sistem berkas.

Backend native Linux memilih inotify dan saat ini gagal dikompilasi. Di Windows, `watch_native` mundur ke pemantau polling, yang menggunakan `core.io.fs.read_dir` dan `core.io.fs.metadata` yang didukung oleh handle pencarian direktori Windows native dan kueri informasi berkas.

## 11. Referensi silang {#11-cross-references}

- [Buku Resep → Alat CLI](../cookbook/cli-tool.md) — membangun
  aplikasi CLI lengkap dengan `core.shell`.
- [Buku Resep → Skrip shell](../cookbook/shell-scripting.md) —
  resep `core.shell`.
- [Tutorial → Alat CLI](../tutorials/cli-tool.md) — panduan
  langkah demi langkah.
- [Stdlib → io](./io.md) — fondasi I/O berkas.
- [Stdlib → context](./context.md) — mekanisme DI untuk
  `ShellContext`.
- [Bahasa → sistem konteks](../language/context-system.md) —
  permukaan bahasa yang mendasarinya.
- [Tipe Arsitektur → Kapabilitas](../architecture-types/primitives/capability.md)
  — padanan arsitektural bagi `PermissionSet`.
