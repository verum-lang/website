---
sidebar_position: 7
title: Mode skrip
description: Skrip Verum berkas tunggal tanpa boilerplate, evaluasi sebaris, prelude sesuai permintaan, propagasi kode keluar, izin granular, serta eksekusi interpreter atau AOT natif.
locale: "id"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/id/docs/getting-started/script-mode"
---

# Mode skrip {#script-mode}

Skrip Verum adalah berkas `.vr` tunggal dengan pernyataan tingkat atas.
Skrip ini memanfaatkan sistem tipe penuh, model memori, dan pustaka standar
bahasa Verum tanpa `verum.toml`, tanpa `fn main()` eksplisit, maupun
boilerplate `mount` yang berulang.

Halaman ini mendokumentasikan fitur yang didukung oleh mode skrip, cara
menulis dan menjalankan skrip Verum, serta kontrak yang ditegakkan oleh
parser, CLI, dan runtime.

---

## Mulai cepat {#quick-start}

Simpan berkas mandiri ini sebagai `squares.vr` dan jalankan langsung dengan
`verum run squares.vr` — tanpa memerlukan manifes `Verum.toml`:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Bentuk sumber dan backend eksekusi {#two-execution-roles-three-invocation-modes}

Verum membedakan dua **peran** yang dapat dimainkan oleh sumber `.vr`:

- Sebuah **aplikasi Verum** mendeklarasikan `fn main()` dan tidak memiliki
  header skrip. Aplikasi dijalankan di dalam interpreter (`verum run file.vr`)
  atau dikompilasi menjadi biner natif (`verum run --aot file.vr` /
  `verum build file.vr`).

- Sebuah **skrip Verum** dimulai dengan shebang `#!` pada byte 0 (toleran
  terhadap UTF-8 BOM) atau blok metadata sebaris bergaya PEP-723
  `// /// script`. Pernyataan tingkat atas dieksekusi sesuai urutan sumber
  melalui pembungkus entri yang disintesis. Sebuah skrip juga dapat
  mendeklarasikan `fn main()` tanpa pernyataan tingkat atas apabila sebuah
  eksekutabel shebang lebih menyukai fungsi entri eksplisit.

Backend eksekusi memilih apakah titik entri tersebut berjalan di dalam
interpreter VBC (bytecode Verum) (Tingkat 0) atau sebagai biner natif
terkompilasi (Tingkat 1 AOT):

| Backend | Bentuk sumber | Pemanggilan | Sinyal |
|---|---|---|---|
| **Interpreter** | Aplikasi | `verum run file.vr [-- args…]` | `fn main()` (sinkron atau asinkron) |
| **AOT** | Aplikasi | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Interpreter** | Skrip | `verum file.vr [args…]` *atau* `./file.vr` | shebang `#!` pada byte 0 |
| **Interpreter** | Skrip | `verum run [--interp] file.vr [-- args…]` | `#!` atau `// /// script` |
| **AOT** | Skrip | `verum run --aot file.vr [-- args…]` | `#!` atau `// /// script` |
| **Biner mandiri** | Skrip | `verum build file.vr` | `#!` atau `// /// script` |
| **Sebaris / Stdin** | Skrip | `verum -e '<code_or_expr>'` / `verum -` | Mode skrip implisit |
| **Pantau (Watch)** | Skrip | `verum watch file.vr [--aot] [--clear] [-- args…]` | Dijalankan ulang saat disimpan |

Berkas `.vr` tanpa shebang tidak dapat menggunakan pintasan singkat
`verum file.vr`; memanggilnya secara langsung akan mencetak saran pemulihan
langsung:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Skrip pertama Anda {#your-first-script}

Simpan kode berikut sebagai `hello.vr` dan jadikan dapat dieksekusi:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # eksekusi shebang OS
verum hello.vr              # pemanggilan langsung (Tingkat 0, VBC ter-cache)
verum run --aot hello.vr    # biner natif (Tingkat 1, AOT ter-cache dengan execve)
verum build hello.vr        # eksekutabel natif mandiri
```

(`-o <FILE>` pada `verum build` dicadangkan untuk keluaran terminal dengan
`--emit-obj` atau `--emit-asm`; membangun eksekutabel natif mandiri menulis
ke jalur keluaran bawaan yang dicetak oleh `verum build`.)

Bytecode terkompilasi disimpan dalam cache di `~/.verum/script-cache/`
(dikompresi LZ4 dengan pengusiran LRU otomatis) dan biner natif terkompilasi
disimpan dalam cache di `~/.verum/script-aot-cache/`. Kedua cache melakukan
hash terhadap sumber entri, identitas kompilator, flag eksekusi, kebijakan izin,
fitur bahasa, digest pustaka standar tertanam, serta setiap dependensi lokal
transitif.

---

## Evaluasi sebaris dan stdin {#inline-eval-and-stdin}

Untuk perintah satu baris cepat dan alur pipa shell, kirimkan kode secara
langsung menggunakan `-e` / `--eval` atau salurkan sumber melalui `-`:

```bash
verum -e '21 * 2'                        # ekspresi murni otomatis tercetak: 42
verum -e 'let x = 21; print(x * 2)'      # skrip multi-pernyataan berjalan apa adanya
echo 'print(f"sum={6 * 7}");' | verum -  # baca skrip dari input standar
```

Pemanggilan sebaris `-e` dan `-` dieksekusi di memori tanpa membuat berkas
sementara atau mengotori cache skrip di disk, serta melaporkan nomor baris
berbasis-1 yang tepat di bawah `<eval>` atau `<stdin>` terlepas dari apakah
direktori kerja saat ini berisi `verum.toml`.

---

## Prelude skrip sesuai permintaan tanpa boilerplate {#script-prelude}

Skrip tidak memerlukan deklarasi `mount` boilerplate untuk tugas penulisan
skrip sehari-hari. Ketika sebuah skrip merujuk salah satu pengenal tak
terikat berikut, kompilator secara otomatis menyuntikkan hanya deklarasi
`mount` selektif yang persis digunakan — tanpa beban berlebih untuk modul
yang tidak terpakai dan tanpa mencemari `core.prelude` pustaka:

- **Proses & lingkungan**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Berkas & jalur**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Data, teks & shell**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Waktu & HTTP**: `Duration`, `Instant`, `Http1Client`

Deklarasi pengguna, pernyataan `mount` eksplisit, dan pengikatan `let`
tingkat atas selalu diprioritaskan dan menimpa nama prelude secara bersih.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Pernyataan tingkat atas, propagasi `?`, dan literal `sh#` {#top-level-statements}

Di dalam mode skrip, pernyataan dan deklarasi bercampur bebas sesuai urutan
sumber:

```verum
#!/usr/bin/env verum

// 1. Pengikatan let dan propagasi kesalahan `?` tingkat atas (Result atau Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Literal perintah shell dengan escaping POSIX otomatis pada ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. Blok defer / errdefer dan unsafe tingkat atas.
defer print("(cleanup ran)");

// 4. Deklarasi pembantu berdampingan dengan pernyataan.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **`?` tingkat atas**: Bekerja baik pada `Result<T, E>` maupun `Maybe<T>` di
  dalam skrip tanpa mendeklarasikan tipe kembalian. Pada `Err(e)` atau `None`,
  baik Tingkat 0 maupun Tingkat 1 AOT mencetak muatan kesalahan ke `stderr` dan
  berhenti dengan status keluar bukan nol.
- **Deteksi `await` tercakup (scoped)**: Sebuah skrip menjadi asinkron hanya
  ketika `await` muncul di tingkat atas. `await` yang bersarang di dalam blok
  `async { ... }`, closure, atau deklarasi `async fn` tidak memaksa skrip
  tingkat atas menjadi asinkron.
- **Literal shell (`sh#"..."`)**: Setiap interpolasi `${expr}` otomatis di-escape
  untuk shell melalui `Escaper.posix` sebelum membangun `ShellCommand`. Gunakan
  `$unsafe{expr}` hanya ketika secara sengaja menyisipkan sintaks shell yang
  tepercaya.

---

## Kode keluar {#exit-codes}

Nilai ekor sebuah skrip mengendalikan status keluar proses secara identik di
Tingkat 0 dan Tingkat 1 AOT:

### Aturan 1 — nilai ekor `Int` menjadi kode keluar {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### Aturan 2 — nilai ekor `Bool` mengikuti konvensi Unix {#rule-2-tail-bool-follows-unix-convention}

`true` keluar dengan `0` (berhasil); `false` keluar dengan `1` (gagal):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Aturan 3 — selain itu keluar dengan `0` {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text`, dan nilai terstruktur keluar dengan `0` kecuali
skrip mengalami panic, mempropagasi kegagalan melalui `?`, atau memanggil
`exit(code)`.

---

## Metadata sebaris (`// /// script`) dan `[profile]` {#frontmatter}

Skrip dapat menyematkan metadata TOML di dalam komentar baris
`// /// script` … `// ///` tepat setelah shebang opsional (atau di bagian paling
atas berkas tanpa shebang):

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Bidang yang dikenali:

- `verum`: Persyaratan versi minimum toolchain Verum (spesifikasi semver,
  diperiksa sebelum eksekusi).
- `dependencies`: Dependensi cog sebaris dalam bentuk singkat (`"json@1"`) atau
  tabel bentuk panjang (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`).
  Dependensi `path` lokal juga diselesaikan secara otomatis oleh `verum lsp`
  untuk hover, pelengkapan otomatis, diagnostik, dan buka-definisi.
- `permissions`: Pemberian kapabilitas granular yang ditegakkan oleh runtime.
- `edition`: String edisi bahasa (bersifat informasional).
- `[profile]`: Nilai bawaan eksekusi per-skrip (`tier = 0 | 1`,
  `opt-level = 0..=3`, `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`).
  Menetapkan `tier = 1` otomatis memilih eksekusi Tingkat 1 AOT ter-cache
  tanpa perlu menyertakan `--aot`.
- `[run]`: Nilai bawaan waktu jalan, termasuk `default-permissions = [...]`,
  yang digabungkan bersama `permissions` dan flag CLI `--allow`.

---

## Mode pantau {#watch-mode}

Gunakan `verum watch` untuk menjalankan ulang skrip mandiri secara otomatis
setiap kali berkasnya atau berkas `.vr` seinduk berubah:

```bash
verum watch deploy.vr --clear               # Interpreter Tingkat 0
verum watch bench.vr --aot -- --iterations 5 # Tingkat 1 AOT dengan argumen diteruskan
```

---

## Mengapa menggunakan skrip dalam bahasa terverifikasi {#why-scripts-in-a-verified-language}

Skrip Verum mewarisi jaminan yang sama seperti aplikasi terkompilasi:

- **Tipe penyempurnaan**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  diperiksa sebelum skrip melakukan I/O.
- **Keamanan memori**: CBGR (referensi generasional berbasis kapabilitas) tiga
  tingkat melindungi referensi bawaan `&T` dengan anggaran pemeriksaan
  `< 15 ns`, sementara `&checked T` diverifikasi aman secara statis dengan
  overhead `0 ns`.
- **Properti komputasional dan konteks eksplisit**: Properti waktu kompilasi
  (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) dan konteks dependensi
  eksplisit `using [...]` bekerja secara identik pada skrip maupun biner.
- **Pustaka standar lengkap**: JSON, TOML, HTTP, SQLite, regex, glob, DSL
  shell, dan nursery konkurensi terstruktur tersedia langsung siap pakai.
- **Verifikator formal yang sama**: Tambahkan `@verify(formal)` ke sebuah
  fungsi di dalam skrip dan alur verifikasi yang sama yang mengaudit pustaka
  akan memverifikasi kontrak skrip tersebut.

---

## Mengisolasi skrip dengan izin {#sandboxing-scripts-with-permissions}

CLI menegakkan pemberian izin eksplisit di seluruh gerbang runtime dan natif.
Sumber tanpa `permissions` di frontmatter maupun flag izin CLI tetap memiliki
eksekusi tanpa batas. `permissions = []` eksplisit, `default-permissions = []`,
atau `--deny-all` memasang kebijakan tolak-semua dengan nol hak akses.

### Mendeklarasikan hak akses {#declaring-grants}

Setiap hak akses memiliki **jenis** dan **daftar target** opsional yang
dipisahkan koma:

| Jenis | Arti | Dapat ditargetkan |
|---|---|---|
| `fs:read` | Membaca berkas dan metadata | Ya (`fs:read=./data`) — awalan jalur dengan normalisasi leksikal `..` |
| `fs:write` | Menulis, membuat, mengubah nama, atau menghapus berkas | Ya (`fs:write=./out`) — terpisah dari `fs:read` |
| `net` | Koneksi keluar dan mendengarkan TCP/UDP/HTTP | Ya (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Membaca, mencacah (`env.vars()`), dan mengubah variabel lingkungan | Ya (`env=PATH,APP_MODE`) |
| `run` | Meluncurkan subproses dan perintah shell | Ya (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Batas FFI mentah / syscall | Ya (nama simbol) |
| `time` | Mutasi jam berhak istimewa | Tidak (hanya menyeluruh) |
| `random` | Pengisian bibit CSPRNG host | Tidak (hanya menyeluruh) |

Hak akses sistem berkas menegakkan pemisahan baca-lawan-tulis yang ketat serta
normalisasi jalur leksikal: memberikan `fs:read=./data` mengizinkan pembacaan
`./data/file.txt`, menolak penulisan `./data/file.txt`, dan memblokir
pelolosan traversal seperti `./data/../secret.txt`. Hak akses lingkungan
menyaring pencacahan `env.vars()` dan membatasi baik pembacaan (`var`,
`var_opt`) maupun mutasi (`set_var`, `remove_var`).

### Penimpaan CLI {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # tambahkan hak akses awalan hanya-baca
verum run --allow=env=APP_MODE script.vr      # berikan satu kunci lingkungan
verum run --deny-all script.vr                # tolak setiap hak akses
verum run --allow-all script.vr               # berikan setiap cakupan
verum script.vr                               # gunakan kebijakan frontmatter
```

Flag CLI `--allow` menambahkan hak akses pada frontmatter. `--deny-all` dan
`--allow-all` adalah penimpaan yang saling eksklusif. Mode izin dan hak
akses dicampurkan ke dalam kunci cache VBC maupun AOT sehingga eksekusi
terbatas tidak pernah menggunakan kembali entri cache yang tidak dibatasi.

### Penegakan: model kebijakan yang sama di seluruh tingkat {#enforcement-same-policy-model-across-tiers}

* **Interpreter (Tingkat 0)**: Sebuah `PermissionRouter` memeriksa kebijakan
  berbasis kunci hash (`PermissionAssert` / syscall mentah) dan kebijakan
  target string terstruktur (`check_target`) di balik cache jalur cepat
  `(scope, target_id)`. Operasi sistem berkas, jaringan, dan shell yang
  ditolak mengembalikan kesalahan bertipe `PermissionDenied`; pemeriksaan
  lingkungan atau syscall mentah yang ditolak memicu panic penolakan izin.

* **AOT (Tingkat 1)**: Kebijakan yang terselesaikan ditanamkan langsung ke
  dalam biner natif saat waktu kompilasi. Titik `PermissionAssert` yang
  diizinkan tanpa syarat dihilangkan sepenuhnya; titik yang ditolak diturunkan
  menjadi abort kesalahan tanpa syarat; hak akses target spesifik diturunkan
  menjadi pemeriksaan target-id yang ringkas.

### Batasan penegakan {#enforcement-limits}

Izin skrip adalah lapisan kapabilitas runtime bahasa, bukan kontainer
tingkat OS atau sandbox kernel. Simbol FFI mentah yang tidak terklasifikasi
di luar tabel batas runtime melewati gerbang FFI, dan cakupan `Memory` serta
`Cryptography` tetap terbuka secara bawaan. Jalur eksekusi `Engine` tertanam,
`Session` terkompilasi, dan `World` bersarang mengelola pewarisan kapabilitas
secara independen. Untuk kode yang tidak tepercaya, gabungkan izin skrip
Verum dengan isolasi tingkat OS (kontainer, seccomp, atau profil sandbox
macOS).

### Kontrak format kabel {#wire-format-contract}

Interpreter dan backend natif berbagi pemetaan tag byte yang stabil untuk
`PermissionAssert`:

| Byte | Cakupan |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Byte yang tidak dikenal (`>= 11`) diruntuhkan menjadi `Syscall` sehingga titik
pemanggilan yang cacat gagal secara tertutup di bawah pembatasan yang lebih
ketat.

---

## Kontrak {#the-contract}

1. **Sinyal skrip eksplisit**: Baik shebang `#!` pada byte 0 (toleran terhadap
   BOM), blok frontmatter sebaris `// /// script`, atau mode sebaris/stdin
   eksplisit (`verum -e` / `verum -`) mengaktifkan penguraian skrip.
2. **Pemisahan bersih dari aplikasi**: Modul pustaka dan aplikasi tanpa header
   skrip tetap tidak terpengaruh dengan nol overhead pembungkus.
3. **Kesetaraan tingkat**: Interpreter (Tingkat 0) dan AOT natif (Tingkat 1)
   sepakat mengenai resolusi entri, kode keluar, penanganan kesalahan `?`
   tingkat atas, escaping `sh#`, dan invalidasi cache.
