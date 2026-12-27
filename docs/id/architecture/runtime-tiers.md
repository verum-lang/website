---
sidebar_position: 4
title: Tingkat dan Profil Runtime
description: "Mode eksekusi (juru bahasa vs AOT), tingkat keamanan CBGR, dan enam profil runtime yang menjadi dasar pengorganisasian stdlib — disertai penandaan apa yang telah diimplementasikan pada setiap sumbu."
locale: "id"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "397d176ebe752b50"
slug: "/id/docs/architecture/runtime-tiers"
---

# Tingkat dan Profil Runtime {#runtime-tiers-and-profiles}

Tiga sumbu independen membentuk cara program Verum berjalan. Ketiganya
sering dicampuradukkan; halaman ini memisahkannya dengan tegas.

| Sumbu                   | Apa yang dipilihnya                                         | Di mana tempatnya                           |
|-------------------------|-------------------------------------------------------------|---------------------------------------------|
| **Mode eksekusi**       | VBC terinterpretasi vs kode asli terkompilasi *ahead-of-time* | `--interp` / `--aot`, `[codegen].tier`      |
| **Tingkat keamanan CBGR** | seberapa banyak pemeriksaan keamanan memori waktu-jalan yang dipancarkan | Sintaks referensi dan analisis kompiler |
| **Profil runtime**      | himpunan bagian runtime mana yang dapat didukung target Anda | `@cfg(runtime = "...")` saat waktu-bangun   |

Bagian selanjutnya membahas setiap sumbu secara bergiliran lalu
menguraikan bagaimana ketiganya bergabung.

## Mulai cepat {#quick-start}

Eksekusi kernel numerik deterministik yang sama pada Tingkat 0 (`verum run --interp`) dan Tingkat 1 (`verum run --aot`) untuk memastikan hasil yang identik per bit di seluruh tingkat runtime:

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## Sumbu 1 — Mode eksekusi {#axis-1-execution-mode}

Verum menyediakan interpretasi VBC dan kompilasi asli *ahead-of-time*.
`verum check` memeriksa sumber tanpa mengeksekusinya; ini bukan tingkat
eksekusi ketiga.

| Mode | Perintah | Hasil |
|---|---|---|
| Juru bahasa | `verum run --interp app.vr` | Kompilasi ke VBC lalu eksekusi di juru bahasa. |
| AOT | `verum run --aot app.vr` | Kompilasi berkas eksekusi asli melalui LLVM lalu jalankan. |
| Periksa saja | `verum check app.vr` | Laporkan diagnostik sumber tanpa menjalankan program. |

Untuk eksekusi proyek, mode CLI eksplisit diutamakan daripada
`[codegen].tier`. Nilai proyek bawaan adalah `"aot"`, termasuk ketika
bagian tersebut atau kunci `tier`-nya dihilangkan. Setel `tier = "interpret"` atau
lewatkan `--interp` untuk menjalankan proyek melalui juru bahasa. `--release`
memilih setelan bangun; ia tidak menimpa mode eksekusi yang dikonfigurasi.

Pemanggilan berkas secara eksplisit seperti `verum run app.vr` secara bawaan menggunakan
juru bahasa. Gunakan bendera eksplisit saat membandingkan backend.

**Keterbatasan yang diketahui:** perilaku juru bahasa dan kode asli
belum sepenuhnya dapat saling dipertukarkan. Rantai pemanggil generik,
informasi tipe yang diimpor, penanganan panik, dan pembersihan sumber daya milik sendiri
masih memiliki kasus yang gagal. Keberhasilan eksekusi di juru bahasa tidak memvalidasi
program asli. Perubahan kompiler yang masih tertunda bukan merupakan jaminan paritas yang sudah dirilis.

### Juru bahasa — VBC {#interpreter-vbc}

Juru bahasa VBC mengeksekusi bytecode tanpa langkah kompilasi LLVM.
Ini berguna untuk pengembangan interaktif, REPL, dan pemeriksaan
tingkat sumber. Biaya mulai dan eksekusi bergantung pada program dan jumlah
kode pustaka standar yang dimuatnya.

Juru bahasa menyatakan asumsi kepercayaannya saat konstruksi. Pemuatan
**longgar** (*lenient*) diperuntukkan bagi bytecode yang baru keluar dari kompiler
dalam proses yang sama; pemuatan **tervalidasi** (*validated*) menjalankan validator
bytecode per-instruksi ditambah verifikasi hash konten dan ketergantungan
terhadap bytecode yang berasal dari disk, jaringan, atau arsip cog bersama.
Lihat **[Bytecode VBC → Batas kepercayaan pemuatan
modul](/id/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Lapisan intersepsi asli {#native-intercept-layer}

Juru bahasa menyelesaikan panggilan stdlib tertentu secara asli sebelum
menjalankan badan bytecode-nya. Dua kelas permukaan mengalir
melalui lapisan ini:

  - *Permukaan berbentuk syscall* — I/O berkas, operasi variabel lingkungan, stdin /
    stdout, kelahiran proses shell, jaringan. Juru bahasa
    melayani panggilan ini melalui penangan runtime sisi-host. Sebagian
    menggunakan `std` Rust dan libc, termasuk jaringan. Ini diizinkan
    untuk juru bahasa host, dengan syarat kompatibilitas CLI target-bersih
    serta semantik API yang sama dengan AOT. Intersepsi asli tidak berarti
    syscall langsung; lihat [kontrak terpisah host dan AOT](/id/docs/architecture/no-libc-architecture).
  - *Pabrik stdlib kanonik* — konstruktor terkenal
    yang kontraknya tetap (`Path.new`, `Text.new`,
    `Text.with_capacity`, `Text.from_str`, `Text.from_char`,
    …). Juru bahasa mengembalikan nilai kanonik tanpa
    menelusuri ulang badan stdlib.

Permukaan yang ditangani oleh lapisan intersepsi asli:

| Permukaan         | Contoh                                                 |
|-------------------|--------------------------------------------------------|
| Shell             | `sh#"..."`, `sh_check`, `sh`                           |
| Sistem berkas     | fungsi bebas `core.io.fs.*`                            |
| Lingkungan        | `core.env.var`, `set_var`, `remove_var`                |
| Stdin             | `read_line`, `read_int`, `read_to_end`                 |
| Path / PathBuf    | `Path.new`, `PathBuf.from`, metode path inheren        |
| Pabrik Text       | `Text.new`, `Text.with_capacity`, `Text.from_str`, …   |
| Proses            | `Process.spawn`, `Command.*`                           |

Intersepsi ini dimaksudkan untuk mengimplementasikan kontrak API yang sama dengan
badan bytecode-nya. Meski demikian, hasil juru bahasa dapat menjalankan
implementasi yang berbeda dari kode asli; validasi keduanya bila
pembedaan tersebut penting.

:::note{title="Himpunan jatuh-balik juru bahasa"}

Secara desain, juru bahasa mengembalikan `NotImplemented` untuk tiga keluarga
fitur yang memerlukan rantai perkakas asli:

- **Dispat GPU** — peluncuran kernel `@device(GPU)` sesungguhnya. Gunakan
  `verum run --aot --gpu` atau `verum build` dengan backend GPU yang
  sesuai (`metal`, `cuda`, `rocm`, `vulkan`).
- **Resolusi FFI dinamis** — pencarian simbol bergaya `dlopen`/`LoadLibrary`.
  Deklarasi `extern "C"` statis yang diselesaikan saat waktu-taut
  berfungsi di AOT.
- **ML `vmap` / `pmap`** — JIT kernel yang dipetakan secara vektor/paralel.
  Gunakan AOT dengan jalur kompilasi operasi tensor.

Fitur lain juga memerlukan validasi khusus-backend. Khususnya,
lihat [kontrak evaluasi async](/id/docs/language/async-concurrency#async-functions) saat ini.

:::

### AOT — LLVM {#aot-llvm}

Jalur asli menurunkan VBC melalui LLVM dan menautkan berkas eksekusi.
Gunakan jalur ini untuk menilai penerapan asli, pembangkitan kode, dan perilaku
sumber daya. Optimasi LLVM, dukungan target, dan konfigurasi penautan
dijelaskan di [pembangkitan kode](/id/docs/architecture/codegen).

**Perilaku terverifikasi:** ketika eksekusi AOT diminta
secara eksplisit, kegagalan kompilasi mengembalikan galat alih-alih
menjalankan sumber melalui juru bahasa. Untuk penerimaan asli,
periksa status keluar dan diagnostik, serta pastikan bahwa berkas eksekusi
kompilasi baru yang benar-benar dijalankan. Keluaran dari jatuh-balik juru bahasa pada bangun yang lebih lama
tidak memvalidasi jalur asli.

## Kompilasi jalur-ganda (CPU vs GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR bukan sebuah tingkat. Ia digunakan **hanya untuk jalur GPU**. Kode CPU
diturunkan langsung melalui LLVM:

```mermaid
flowchart TD
    VBC[["VBC bytecode"]]
    CPU["Jalur CPU<br/>VBC → LLVM IR → asli x86_64 / aarch64"]
    GPU["Jalur GPU<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>pemicu:</b> @device(GPU) atau ambang operasi-tensor"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

Lihat **[pembangkitan kode](/id/docs/architecture/codegen)** untuk tumpukan dialek MLIR
dan ukuran ubin (*tile*) per target.

## Mengapa dua mode eksekusi {#why-two-execution-modes}

Interpretasi menyediakan jalur pengembangan tanpa kompilasi asli;
AOT menghasilkan berkas eksekusi untuk platform target. Keduanya adalah
pilihan eksekusi CLI yang didukung. Ketersediaannya tidak berarti
bahwa setiap fitur bahasa memiliki cakupan backend yang identik.

MLIR JIT eksperimental dipertahankan untuk pengembangan internal. Itu
bukan pilihan `--tier` ketiga. Lihat [pembangkitan kode](/id/docs/architecture/codegen)
untuk jalur kompiler dan backend target.

## Sumbu 2 — Tingkat keamanan CBGR {#axis-2-cbgr-safety-tiers}

Keamanan referensi bersifat independen dari eksekusi juru bahasa versus asli.
`ReferenceTier` dan `CbgrTier` milik kompiler menggunakan tiga varian:

| Referensi | Tingkat kompiler | Kewajiban keamanan |
|---|---|---|
| `&T`, `&mut T` | Tingkat 0 | Validasi CBGR waktu jalan di tempat analisis statis tidak dapat menghilangkannya. |
| `&checked T`, `&checked mut T` | Tingkat 1 | Validitas masa hidup dan akses yang dibuktikan oleh kompiler. |
| `&unsafe T`, `&unsafe mut T` | Tingkat 2 | Pemrogram menyediakan argumen keamanannya. |

Oleh karena itu, tingkat eksekusi yang bernama “Tingkat 1” berarti kompilasi asli,
sedangkan tingkat referensi yang bernama “Tingkat 1” berarti referensi yang dibuktikan kompiler.
Memilih AOT tidak mengubah semua referensi menjadi referensi terperiksa (`&checked`).

Pustaka standar juga memiliki enum kebijakan lingkup-bangun di
`core/runtime/env.vr`, yang diekspos melalui `MemoryContext.cbgr_tier`. Keempat
namanya (`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen`, dan
`Tier3_Unchecked`) milik struktur runtime tersebut. Mereka bukan
pilihan per-referensi milik kompiler dan tidak boleh digunakan untuk menafsirkan
`&checked T` atau `&unsafe T`.

### Pemilihan tingkat di dalam kompiler {#tier-selection-in-the-compiler}

Analisis CBGR mempertimbangkan fakta pelolosan, masa hidup, aliasing, dan aliran
kendali. Referensi terkelola dapat dipromosikan ketika fakta-fakta tersebut membuktikan
penggunaannya aman. Analisis yang tidak konklusif mempertahankan pemeriksaan waktu jalan.

`&checked T` menyatakan syarat pembuktian; `&unsafe T` mengalihkan
kewajiban kepada pemrogram. Tidak satu pun dari kedua anotasi tersebut merupakan jaminan
kepemilikan atau pembersihan sumber daya. Lihat [referensi](/id/docs/language/references)
untuk sintaks dan keterbatasan masa hidup saat ini.

## Sumbu 3 — Profil runtime {#axis-3-runtime-profiles}

Sumbu ketiga menamai **himpunan bagian runtime mana** yang dituju oleh suatu
potongan kode. Pustaka standar menandai kelompok-kelompok ini dengan
atribut `@cfg(runtime = "…")`.

:::caution{title="Pemilihan profil runtime"}

**Keterbatasan yang diketahui:** pustaka standar menganotasi modul dengan
atribut `@cfg(runtime = "...")`, tetapi `verum_cli` tidak mengekspos
pemilih profil. `TargetConfig::matches` mengevaluasi `target_os`,
`target_arch`, `target_family`, `target_pointer_width`, `target_endian`,
`target_env`, `target_vendor`, dan `feature`, serta mendelegasikan semua kunci lain
ke peta `custom` yang hanya diisi melalui `CompilerOptions::with_cfg_custom`.
`verum_cli` tidak memiliki bendera `--cfg`, dan `[build]` di `Verum.toml` tidak memiliki
bidang `runtime` (bidangnya adalah `target`, `opt_level`, `incremental`, `lto`,
`codegen_units`, `panic`, `windows_subsystem`, dan `strict_codegen`).

Selama prakompilasi pustaka standar, `DEFAULT_EXCLUDED_RUNTIMES =
["embedded", "none"]` di `verum_compiler::module_utils` mengecualikan berkas
yang membawa dua tag profil tersebut berdasarkan nilai atributnya, sementara keempat
profil lainnya tetap dikompilasi ke dalam arsip.
:::

| Profil           | Eksekutor               | Heap              | Utas          | Penggerak I/O            | Kasus penggunaan                     |
|------------------|-------------------------|-------------------|---------------|--------------------------|--------------------------------------|
| `full`           | *Work-stealing*         | Alokator sistem   | Utas OS       | `io_uring` / `kqueue` / IOCP | Server, CLI, aplikasi desktop        |
| `single_thread`  | Kooperatif              | Alokator sistem   | Saat ini saja | Reaktor utas-tunggal     | WASM, peramban, terbenam inti-tunggal |
| `no_async`       | —                       | Alokator sistem   | Utas OS       | POSIX / Windows pemblokir | Perkakas batch, CLI tanpa future     |
| `no_heap`        | Kooperatif              | Tumpukan saja     | Saat ini saja | Polling saja             | Waktu nyata, kritis-keselamatan      |
| `embedded`       | —                       | Tumpukan saja     | Saat ini saja | MMIO / register saja     | Mikrokontroler, *freestanding*       |
| `none`           | —                       | Tumpukan saja     | Saat ini saja | Tidak ada                | Tanpa runtime sama sekali — `core/sys/no_runtime.vr` |

Penegakan profil waktu-bangun — seperti menolak menautkan alokasi transitif
`Heap<T>` di bawah `no_heap` — tidak dilakukan oleh `verum build`.
Menulis `runtime = "..."` di bawah `[build]` pada `verum.toml` tidak berpengaruh, dan
`core/collections` dikompilasi di seluruh profil yang tidak dikecualikan alih-alih
digantikan oleh modul `core/stack` terpisah.

## Penjadwal async {#async-scheduler}

Runtime menggunakan eksekutor *work-stealing*:

- **Utas pekerja per-inti**: jumlah = `num_cpus()` secara bawaan
  (`async_worker_threads = 0` di `[runtime]`).
- Setiap pekerja mengambil tugas terbarunya (*newest*). Pencuri mengambil tugas tertua. Pengambilan yang
  berhasil memindahkan kepemilikan tugas ke pemanggil, yang dapat mempertahankannya
  setelah slot pekerja dihancurkan. Ketika antrean lokal penuh, operasi dorong (*push*)
  mengembalikan tugas yang dikirimkan ke pemanggil.
- **Antrean global**: untuk tugas yang dilahirkan dari luar eksekutor.
- **Reaktor IO**: satu utas yang menggerakkan `io_uring` (Linux) / `kqueue`
  (macOS/BSD) / `IOCP` (Windows).

Runtime tugas membawa konteks eksekusi melintasi batas tugas.
Bedakan hal ini dari evaluasi `async fn` langsung: panggilan *eager*
tidak menjadi tugas yang dapat ditangguhkan hanya karena muncul di sebelah `.await`.
Lihat [async dan konkurensi](/id/docs/language/async-concurrency).

## Memori: arena CBGR terpadu {#memory-unified-cbgr-arena}

Model manajemen memori menggunakan metadata CBGR untuk melacak alokasi
dan validitas referensi. Berbagi model tersebut tidak membuat nilai sembarang
pada juru bahasa dan kode asli kompatibel secara ABI. Gunakan batas penyematan
atau FFI yang dideklarasikan saat melintasi runtime. Lihat [internal
alokasi](/id/docs/language/memory-model#allocation-internals).

## Memilih mode eksekusi {#selecting-the-execution-mode}

### Per pemanggilan {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # bangun proyek saat ini
```

`--interp`, `--aot`, dan `--tier` adalah pemilih alternatif. Nama
`--tier` yang diterima adalah `interpret` (juga `interpreter`) dan `aot`.
`--tier check` ditolak: gunakan perintah `check`.

### Per proyek (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # interpret | aot untuk verum run
```

Pemilih CLI eksplisit menimpa nilai ini. Menghilangkan bagian tersebut atau
kunci `tier` tetap memilih nilai bawaannya, `"aot"`. Setelan lama
`[profile.dev].tier` dan `[profile.release].tier` hanya dirujuk
ketika nilai *codegen* efektif tidak dikenali; menghilangkan kunci tersebut
tidak mengaktifkan jatuh-balik itu. `[build].tier` bukan merupakan
setelan mode eksekusi.

Meskipun model konfigurasi juga mengenali `"check"`,
`verum run` menolak `[codegen].tier = "check"` karena tidak dapat mengeksekusi
bangunan periksa-saja.

## Biaya pemeriksaan CBGR, menurut mode eksekusi {#cost-of-a-cbgr-check-by-execution-mode}

Pemeriksaan referensi, dispat bytecode, dan pekerjaan yang dilakukan oleh
program merupakan biaya yang berbeda. Ukur keseluruhan beban kerja di backend
yang dipilih sebelum memutuskan apakah eliminasi pemeriksaan referensi berpengaruh.

### Juru bahasa {#interpreter}

Juru bahasa melakukan dispat instruksi dan pembukuan waktu jalan.
Mikro-tolok-ukur asli atas jalur cepat CBGR tidak memprediksi biaya
akses bidang atau pemanggilan metode yang diinterpretasikan.

### AOT {#aot}

Penurunan sadar-tingkat dapat menghilangkan validasi waktu jalan untuk referensi yang terbukti aman.
Pemeriksaan referensi terkelola yang tersisa tetap melakukan validasi. Jumlah
pekerjaan yang dieliminasi bergantung pada apa yang dibuktikan analisis bagi program tersebut;
bukan persentase tetap yang dipilih oleh profil debug atau rilis.

### Transisi lintas-tingkat {#cross-tier-transitions}

API penyematan dapat melintasi batas juru bahasa/kode asli. Konvensi
pemanggilan, tata letak nilai, dan aturan masa hidup referensinya harus selaras;
jangan menyimpulkan transisi nol-biaya hanya dari fakta bahwa kedua backend
mengonsumsi VBC.

## Biaya memori lintas tingkat {#memory-costs-across-tiers}

Kedua backend menggunakan model manajemen memori Verum, tetapi penurunan dan
representasi runtime memengaruhi biaya alokasi dan akses. Ukur tolok ukur pada
platform dan beban kerja target alih-alih memperlakukan satu angka waktu alokasi
atau dereferensi sebagai jaminan bahasa.

### Status bersama vs per-tingkat {#shared-vs-per-tier-state}

Singgahan kode dan status spesialisasi bergantung pada backend eksekusi.
API yang dipilih menentukan sumber daya runtime mana yang dipakai bersama. Lihat
[lingkungan eksekusi](/id/docs/architecture/execution-environment) untuk
struktur runtime dan [model memori](/id/docs/language/memory-model)
untuk kepemilikan serta alokasi.

## Lihat juga {#see-also}

- **[Bytecode VBC](/id/docs/architecture/vbc-bytecode)** — IR yang dipakai bersama
  oleh kedua tingkat.
- **[Pembangkitan kode](/id/docs/architecture/codegen)** — pipeline LLVM AOT ditambah
  jalur-ganda GPU MLIR.
- **[Internal CBGR](/id/docs/architecture/cbgr-internals)** — referensi
  lintas tingkat, baris opcode 0x70–0x77.
- **[Stdlib → runtime](/id/docs/stdlib/runtime)** — konfigurasi runtime.
- **[Referensi → verum.toml](/id/docs/reference/verum-toml)** —
  `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
