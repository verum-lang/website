---
sidebar_position: 5
title: Kinerja
description: Mengukur, memahami, dan meningkatkan kinerja Verum.
locale: "id"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/id/docs/guides/performance"
---

# Kinerja {#performance}

Kode Verum sudah cepat sejak awal (LLVM AOT, analisis pelolosan (escape analysis)
CBGR) dan dapat dibuat sangat cepat dengan upaya yang terarah. Panduan ini
membahas cara mengukur dan ke mana harus mengarahkan upaya tersebut.

## Mulai cepat {#quick-start}

Promosikan parameter slice atau larik berukuran tetap pada perulangan dalam yang
panas secara eksplisit ke referensi Tingkat 1 `&checked` sehingga analisis
pelolosan (escape analysis) menjamin nol overhead pemeriksaan CBGR:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## Kecepatan Verum {#the-speed-of-verum}

Harapkan secara langsung (out of the box):

| Beban kerja | Tolok ukur vs C |
|---|---|
| Perulangan numerik ketat | 1× — paritas |
| Struktur padat-pointer | 1× — paritas (pemeriksaan CBGR dihilangkan oleh analisis tingkat) |
| Server Async / IO-bound | sebanding dengan tokio Rust |
| Operasi matematika / tensor | ≥1× dengan SIMD |
| Beban kerja padat-alokator | kelas Mimalloc |

Paritas dengan C adalah ambang penerimaan untuk setiap kelas beban kerja —
tolok ukur di bawah 1× adalah cacat yang sedang ditutup, bukan target yang
dipublikasikan. Hasil di atas paritas adalah tujuan desain ketika optimasi
seluruh program (fusi, devirtualisasi, eliminasi pemeriksaan batas) melihat
lebih banyak daripada yang dapat dilihat kompilator C.

Varians dalam rentang ini melacak seberapa baik analisis pelolosan (escape analysis)
CBGR (referensi generasional berbasis kapabilitas) mempromosikan referensi
dalam kode spesifik Anda.

## Ukur terlebih dahulu {#measure-first}

```bash
verum bench                              # jalankan semua fungsi @bench
verum profile --cpu [file.vr]            # waktu kompilator berlalu
verum profile --memory [file.vr]         # tingkat referensi kompilator dan model biaya statis
verum profile --compilation [file.vr]    # pengaturan waktu kompilasi per fase
verum analyze --escape                   # laporan promosi tingkat referensi
verum analyze --refinement               # cakupan penyempurnaan
verum build --timings                    # waktu kompilasi per fase
```

Tulis tolok ukur sebagai fungsi `@bench` tanpa argumen (ditemukan di
`benches/`, `tests/`, dan `src/` oleh `verum bench`):

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` memanggil setiap fungsi `@bench` tanpa argumen melintasi fase
pemanasan (*warm-up*) dan pengukuran, serta menghitung median dan interval
kepercayaan. (Untuk harness pewaktuan terprogram di dalam kode di luar
`verum bench`, `core.runtime.Bencher` menyediakan `Bencher.new()` dan
`.iter(...)`.)

Jangan pernah melakukan mikro-optimasi sebelum memrofilkan. Secara khusus:

- **Overhead CBGR sering kali nol** (dipromosikan ke `&checked T`).
- **LLVM melakukan inlining secara agresif** pada `[optimization] level = 3` (build rilis).
- **`Iterator.fold` umumnya sama cepatnya dengan perulangan tulisan tangan.**

## 5 peningkatan terbesar {#the-top-5-wins}

### 1. Aktifkan mode rilis {#1-turn-on-release-mode}

```bash
verum build --release
```

Build debug bawaan 2–20× lebih lambat. Ini adalah peningkatan terbesar tunggal;
selalu ukur pada build rilis.

### 2. Aktifkan LTO pada profil rilis {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # unit translasi lebih sedikit = inlining lebih baik

[lto]
enabled = true
mode = "thin"          # atau "full" untuk satu persen tambahan dengan biaya kompilasi jauh lebih tinggi
```

LTO `thin` memberikan sebagian besar manfaat dengan ~2× waktu kompilasi tanpa
LTO. LTO `full` menambah beberapa persen ekstra dengan 5–10× waktu kompilasi.

### 3. CPU spesifik-target {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # untuk mesin tempat Anda melakukan deployment
# atau untuk baseline ISA tertentu:
target_cpu = "x86_64-v3"
```

`native` membuka AVX2 / AVX-512 / BMI / FMA / apa pun yang dimiliki target.
Untuk biner rilis yang dikirim ke perangkat keras heterogen, gunakan
`@multiversion` pada fungsi panas (lihat di bawah).

### 4. Promosi tingkat CBGR {#4-cbgr-tier-promotion}

Jika `verum analyze --escape` menunjukkan tingkat promosi yang rendah pada
fungsi panas, tulis ulang agar kompilator dapat membuktikan cakupan lokal.
Penyebab umum pelolosan:

- Menyimpan referensi dalam rekaman yang hidup lebih lama daripada cakupan
  (gunakan `Heap<T>` untuk memiliki, atau `Shared<T>` untuk berbagi).
- Mengoper referensi ke fungsi opak (kompilator tidak dapat melihat apa yang
  terjadi padanya).
- Mengembalikan referensi dari fungsi yang semua masukannya dimiliki (referensi
  tidak memiliki apa pun untuk dipinjam).

Setelah penulisan ulang, minta `&checked T` secara eksplisit — kompilator
akan mengonfirmasi bahwa promosi dimungkinkan.

### 5. Pilih struktur data yang tepat {#5-choose-the-right-data-structure}

- **Pemindaian linier pada n kecil**: `List<T>` mengalahkan `Set<T>` hingga
  himpunan cukup besar untuk mengamortisasi hashing. Aturan praktis: < 16 item,
  utamakan `List`.
- **Iterasi terurut + pencarian**: `BTreeMap` dibanding `Map`. Pertukaran O(log n)
  vs O(1) yang sama seperti Rust.
- **Produsen/konsumen**: utamakan `channel` (MPSC) daripada `Mutex<List<T>>`
  + `Condvar`.

## Optimasi terarah {#targeted-optimisations}

### SIMD eksplisit melalui `core.simd` {#explicit-simd-via-core-simd}

SIMD eksplisit memerlukan target deployment yang diketahui. Kueri fitur-CPU
platform tidak memiliki implementasi yang dapat dieksekusi, sehingga
`@cfg(target_has_feature("avx2"))` tidak dapat menetapkan bahwa target mendukung
AVX2. Pilih instruksi hanya ketika target deployment menjaminnya.

Lihat [`simd`](/id/docs/stdlib/simd).

### Pengiriman CPU waktu-jalan dengan `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Kompilasi versi tunggal"}

`@multiversion` memerlukan setidaknya satu entri `variant = "features"`
bernamai; variannya dicatat oleh *front end*, tetapi kompilator memancarkan
satu badan terkompilasi tunggal tanpa pengiriman CPUID waktu-jalan. Tulis
implementasi bawaan agar lengkap dan benar dengan sendirinya, karena itu
adalah satu-satunya versi yang dieksekusi.

:::

### `@inline(always)` dan `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Gunakan seperlunya — heuristik milik LLVM sendiri sudah sangat baik. Cadangkan
ini untuk kasus yang ditunjukkan pemrofilan sebagai hal penting.

### Petunjuk unrolling perulangan dan vektorisasi {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // jumlah posisional N, atau @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // atau posisional @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Optimasi terpandu profil {#profile-guided-optimisation}

Optimasi terpandu profil (`--pgo`) tidak didukung oleh `verum build`. Untuk
build rilis, gunakan optimasi waktu-tautan dan profil build sebagai gantinya:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` mengekspos `--release`, `--profile <NAME>`, `--lto thin|full`,
dan flag inspeksi `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`,
`--emit-vbc`); baik `--pgo` maupun `--opt-level` tidak diterima pada baris perintah.

## Memori / alokasi {#memory-allocation}

### Gunakan `Shared<T>` / `Heap<T>` secara sengaja {#use-shared-heap-deliberately}

Setiap `Heap.new` / `Shared.new` adalah sebuah alokasi. Untuk jalur panas yang
membuat banyak nilai heap berumur pendek, pertimbangkan:

1. **Penyangga lokal** yang digunakan kembali lintas iterasi.
2. **Arena** (`core.mem.arena.GenerationalArena`) — arena *bump* byte
   non-generik dengan pertumbuhan *pinning* berpotongan (*chunked*) dan
   reset massal O(1).

### Utamakan `&[T]` daripada `List<T>` dalam parameter {#prefer-t-over-list-in-parameters}

Menerima `&List<T>` mengharuskan pemanggil memiliki `List` konkret; menerima
`&[T]` lebih umum dan memungkinkan pemanggil mengoper irisan, larik, atau
sub-rentang dari suatu `List`.

### Pra-alokasikan saat ukuran diketahui {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

vs.

```verum
let out: List<_> = iter.map(transform).collect();   // juga menentukan ukuran dengan tepat via size_hint()
```

Bentuk kedua dapat setara jika iterator memiliki petunjuk ukuran yang presisi.
Profilkan keduanya.

## Kinerja async {#async-performance}

### Jangan `await` di dalam penjaga `Mutex` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` bersifat sinkron dan memblokir utas OS.
Menahan `MutexGuard`-nya melintasi titik `.await` memblokir utas pekerja dan
menserialisasikan tugas lainnya. Kumpulkan pekerjaan yang Anda perlukan,
lepaskan penjaga, lalu lakukan `await`:

```verum
// Jangan
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // memblokir utas pekerja melintasi .await
guard.commit(data);

// Lakukan
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### Gunakan `spawn_blocking` untuk pekerjaan terikat-CPU {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Mencadangkan utas kumpulan-utas sehingga eksekutor async tetap memproses
tugas lainnya.

### Pilih eksekutor yang tepat {#pick-the-right-executor}

Konfigurasikan penjadwal async di bawah `[runtime].async_scheduler` dalam
`verum.toml`. `work_stealing` adalah bawaannya (`multi_threaded` juga
tersedia). Untuk beban kerja berutas-tunggal yang sensitif terhadap latensi
(gim, GUI, embedded), pilih `single_threaded` — menghilangkan overhead
sinkronisasi lintas utas pada setiap kebangkitan tugas.

## Kinerja verifikasi {#verification-performance}

### Singgahkan bukti SMT {#cache-smt-proofs}

Diaktifkan secara bawaan — hasilnya dikunci pada sidik jari SMT-LIB kewajiban.
Di seluruh build, tingkat hit ~85% adalah hal yang umum. Periksa:

```bash
verum smt-stats
```

### Hindari kuantor tak terbatas {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` memaksa pemecah mensintesis pemicu. Kapan pun
memungkinkan, batasi kuantornya: `forall x in 0..n. P(x)`.

### Refleksikan predikat umum {#reflect-common-predicates}

Alih-alih menyisipkan predikat 10 baris ke dalam 50 penyempurnaan berbeda,
ekstraklah ke fungsi yang direfleksikan. Pemecah menggunakan kembali aksioma
tersebut di berbagai kewajiban.

## Kinerja waktu-kompilasi {#compile-time-performance}

Jika `verum build` lambat pada build bersih:

```toml
[profile.dev]
codegen_units = 256      # paralelisme lebih banyak
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` menunjukkan ke mana waktu dihabiskan. Titik panas umum:

- Analisis semantik dan analisis pelolosan (escape analysis) CBGR pada kode yang
  banyak menggunakan generik.
- Verifikasi formal ketika banyak fungsi `@verify(formal)` membawa kewajiban besar.
- Penurunan AOT asli (VBC ke LLVM) ketika LTO adalah `full`.

## Lihat juga {#see-also}

- **[intrinsics](/id/docs/stdlib/intrinsics)** — primitif kinerja tingkat rendah.
- **[simd](/id/docs/stdlib/simd)** — vektorisasi portabel.
- **[Pemecahan masalah](/id/docs/guides/troubleshooting)** — ketika kinerja
  buruk secara fatal.
- **[Arsitektur → tingkat runtime](/id/docs/architecture/runtime-tiers)**
  — model eksekusi penerjemah / AOT, tingkat keamanan CBGR, dan lima profil runtime.
