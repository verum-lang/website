---
sidebar_position: 21
title: Arsitektur Cincin Pustaka Standar
description: "Arsitektur dependensi asiklik sembilan cincin pada core/ Verum, cincin kohesif, profil runtime, dan arsip terkompilasi awal .vbca."
locale: "id"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/id/docs/architecture/stdlib-ring-architecture"
---

# Arsitektur Cincin Pustaka Standar {#standard-library-ring-architecture}

Pustaka standar Verum berada dalam satu pohon berlapis tunggal — `core/` — yang diatur oleh hukum dependensi terperiksa-mesin pada `core/rings.toml` dan dikompilasi lebih awal (*baked ahead of time*) ke dalam arsip bytecode tertanam (`runtime.vbca`) beserta *sidecar* metadata yang dimuat sesuai permintaan (`runtime.core_metadata`).

Setiap modul di `core/` termasuk dalam salah satu dari **sembilan cincin terurut**, mulai dari kosakata primitif bahasa di Cincin `0` hingga klien integrasi layanan jarak jauh di Cincin `5.5`. Hukum yang mengaturnya sederhana:

> **Sebuah modul pada cincin `N` hanya boleh bergantung pada cincin `< N`, atau secara asiklik di dalam cincin `N`. Tepi mengarah ke atas (*upward edges*) tidak pernah ada, dan siklus di dalam cincin dilarang di luar cincin kohesif yang dideklarasikan secara eksplisit.**

```verum
// Mount selektif eksplisit menjaga dependensi cincin rendah tetap jujur:
// me-mount submodul pendefinisi menargetkan Cincin 0 alih-alih payung Cincin 2.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Mulai cepat {#quick-start}

Gabungkan primitif Cincin 0 (`core.base`, `core.collections.list`,
`core.text.text`) dari arsip `core/` yang dikompilasi awal dalam satu skrip yang
dapat dijalankan (Cincin 1 menampung lapisan `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — dan
Cincin 2 menyediakan payung `core.collections` serta `core.text`):

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Mengapa Pustaka `core/` Berlapis Tunggal {#single-layered-core}

### Model Mental {#mental-model}

Alih-alih memecah pustaka standar ke dalam crate `core`, `alloc`, dan `std` yang terpisah — di mana protokol dan adaptor yang identik harus diduplikasi melintasi batas crate — Verum mengorganisasi seluruh pustaka sebagai **satu cog `core/` terpadu** yang dikompilasi ke dalam `runtime.vbca`. Subset kapabilitas khusus target dipilih pada waktu kompilasi melalui profil `@cfg(runtime = ...)` alih-alih mengganti crate pustaka.

### Profil Runtime (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Profil | Selektor `@cfg` | Konfigurasi Runtime (`core.runtime`) | Kapabilitas & Kasus Penggunaan Target |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | Eksekutor asinkron *work-stealing*, alokator heap CBGR, thread OS, driver I/O bawaan (`io_uring` / `kqueue` / `IOCP`) |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Loop peristiwa asinkron *single-threaded* untuk WASM dan lingkungan terbatas |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | I/O pemblokiran sinkron dan thread tanpa penjadwal asinkron |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Alokator stack, arena, dan *fixed-pool* (`core.runtime.stack_alloc`) tanpa heap dinamis |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Intrinsik inti minimal, buffer cincin statis, dan penangan panik *bare-metal* untuk mikrokontroler |
| No-runtime | `@cfg(runtime = "none")` (juga mode `no_runtime`) | `core.sys.no_runtime` | Stub sinkron (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) dengan nol *bootstrap* runtime |

Selama prakompilasi arsip bawaan, `crates/verum_compiler/src/module_utils.rs` mengecualikan submodul berkas yang digerbangkan ke runtime tereduksi (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — khususnya `core/sys/embedded.vr` dan `core/sys/no_runtime.vr`) sehingga stub runtime tereduksi tidak pernah bertabrakan dengan tipe runtime penuh di dalam `runtime.vbca`. Gerbang target-OS dan target-arsitektur (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) tetap berada dalam graf modul sehingga kompilasi lintas-target selalu melihat setiap deklarasi platform.

### Disiplin Prelude Terkurasi {#curated-prelude-discipline}

`core/mod.vr` menegakkan hukum inklusi yang ketat untuk `core.prelude`: **sebuah nama hanya masuk ke prelude jika tata bahasa bahasa, pemeriksa tipe, atau `@derive` mensyaratkan nama tersebut berada dalam cakupan di mana saja**.

- Prelude secara eksplisit mengekspor ulang submodul `base` terkurasi (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, protokol `iterator` inti dan konstruktor rentang, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, pemformat debug yang ditargetkan kompilator (`text.format.{format_debug, format_debug_text}`), serta `List`, `Map`, `Set` yang di-*mount* langsung dari submodul pendefinisi Cincin `0` (`collections.{list,map,set}`).
- Utilitas domain, primitif sinkronisasi, fungsi matematika, dan layanan `context` standar (`Database`, `Logger`, `Clock`, `FileSystem`) tidak pernah diekspor secara ambien — kode me-*mount*-nya secara eksplisit, menghormati prinsip dependensi eksplisit Verum.

---

## 2. Hukum Dependensi Sembilan Cincin (`core/rings.toml`) {#nine-ring-dependency-law}

Pelapisan `core/` dideklarasikan sebagai data di `core/rings.toml`. Cincin menggunakan indeks numerik — termasuk indeks pecahan (`0.5`, `1.5`, `5.5`) — karena hukum dependensi hanya membandingkan urutan numerik (`ring(src) < ring(dst)`). Menyisipkan batas semantik perantara hanya membutuhkan satu bagian TOML tanpa menomori ulang cincin yang sudah ada.

```mermaid
flowchart BT
    R0["Cincin 0 · primitive (kohesif)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Cincin 0.5 · contract<br/>context.random, base.serde"]
    R1["Cincin 1 · platform (kohesif)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Cincin 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Cincin 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Cincin 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Cincin 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Cincin 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Cincin 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Daftar Lengkap Cincin {#complete-ring-roster}

Setiap modul pustaka standar dan penimpaan submodul yang dideklarasikan di `core/rings.toml`:

| Cincin | Nama | Kohesif | Modul Terdeklarasi (`core/rings.toml`) | Peran Arsitektural |
|---|---|---|---|---|
| `0` | `primitive` | Ya (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Kosakata bahasa yang dirujuk oleh tata bahasa, pemeriksa tipe, `@derive`, dan prelude |
| `0.5` | `contract` | Tidak | `context.random`, `base.serde` | Protokol murni dan kontrak `context` yang hanya bergantung pada Cincin `0`, tanpa implementasi platform atau I/O |
| `1` | `platform` | Ya | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Batas perangkat keras, metadata target, primitif SIMD, syscall, alokator CBGR, pengurutan memori, lingkungan proses, dan nilai alamat |
| `1.5` | `byte-primitive` | Tidak | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Komputasi murni atas byte: digest, MAC berkunci, entropi, operasi waktu-konstan, kurva eliptik, KDF, cipher, dan AEAD |
| `2` | `data` | Tidak | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Kontainer, pemformatan, serialisasi, matematika aljabar, pembantu SIMD tingkat-byte, penguraian URL, pembantu interupsi, I/O sinkron, jam dinding/monotonik, kunci sinkronisasi, dan algoritma nilai |
| `3` | `runtime` | Tidak | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Layanan eksekusi: eksekutor asinkron, tugas, kanal, supervisi terstruktur, cakupan sistem konteks DI, pemantauan sinyal, observabilitas, dan matematika berbasis runtime |
| `4` | `language-services` | Tidak | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Metapemrograman waktu-kompilasi, manifes/penandatanganan paket, jembatan kernel pembuktian, API verifikasi, skrip tertanam, dan diagnostik |
| `5` | `domain` | Tidak | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Subsistem aplikasi penuh: klien SQLite/Postgres/MySQL, jaringan HTTP/TLS/QUIC, keamanan X.509/kebijakan, TUI, DSL CLI/shell, adaptor |
| `5.5` | `integration-client` | Tidak | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Klien integrasi pemanggil jaringan yang duduk tepat di atas `net` (Cincin `5`) |

:::tip{title="Penempatan Mengikuti Jaminan, Bukan Topik"}
Nama direktori mencerminkan topik yang dihadapi pengguna, sedangkan penempatan cincin mencerminkan **jaminan dependensi**. Sebagai contoh, `security.cipher`, `security.aead`, `security.ecc`, dan `security.kdf.{hkdf,pbkdf2}` berada di bawah `core/security/` karena merupakan algoritma kriptografi, namun ditempatkan pada Cincin `1.5` agar TLS dan QUIC di `net` (Cincin `5`) dapat mengenkripsi paket tanpa menciptakan siklus `net <-> security`. Sebaliknya, `security.x509.crl_client` dan `ocsp_client` melakukan perjalanan bolak-balik HTTP dan berada pada Cincin `5.5` di atas `net`, sementara penguraian sertifikat luring tetap berada di Cincin `5`.
:::

---

## 3. Cincin Kohesif, `inherited_budget` & Pengecualian Terdeklarasi {#cohesive-rings-and-enforcement}

### Penegakan Mekanis di CI {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (dipanggil melalui `make check-rings`) mengurai setiap pernyataan `mount` di seluruh `core/**/*.vr` dan menegakkan empat invarian:

```bash
# Tegakkan hukum cincin (kode keluar non-nol untuk modul tak berpenempatan, tepi ke atas, siklus, atau pelanggaran anggaran)
python3 scripts/ci/check_core_rings.py

# Cetak sensus lengkap dependensi antarmodul
python3 scripts/ci/check_core_rings.py --census
```

1. **Kelengkapan**: setiap berkas `.vr` di bawah `core/` harus dapat diresolusi ke sebuah cincin melalui awalan terpanjang yang dideklarasikan di `core/rings.toml`. Menambahkan modul tingkat atas baru tanpa menetapkan cincinnya akan menggagalkan gerbang.
2. **Larangan tepi ke atas**: setiap `mount` dari cincin `rs` ke cincin `rd` dengan `rd > rs` gagal kecuali terdaftar secara eksplisit di bawah `[exceptions]`.
3. **Asiklisitas di dalam cincin**: tepi antara dua modul berbeda dalam cincin yang *sama* (`text -> collections`, `io -> time`) merupakan struktur lateral yang sah, tetapi siklus apa pun antara dua unit yang ditempatkan secara terpisah dalam cincin non-kohesif akan menggagalkan gerbang.
4. **Visibilitas mount penuh**:
   - **Mount akar (`mount core.*;` / `mount core.{...};`)** diperluas menjadi submodul pendefinisi persis yang diekspor ulang oleh `core/mod.vr`, mencegah ekspor ulang akar menyelundupkan tepi ke atas ke ratusan berkas.
   - **Mount relatif `super.`** diresolusi terhadap sistem berkas sehingga pendakian lintas modul (seperti `mount super.super.mem.allocator.{...};`) diperiksa secara identik dengan mount absolut.
   - **Pencocokan jalur peka huruf besar/kecil (*case-sensitive*)** memastikan macOS dan Linux menghitung tepi modul yang identik ketika nama simbol hanya berbeda kapitalisasi dari nama berkas (misalnya `collections.List` vs. `collections/list.vr`).

### Mengapa Cincin `0` dan Cincin `1` Bersifat Kohesif {#why-ring-0-and-ring-1-are-cohesive}

Sebuah cincin menetapkan `cohesive = true` hanya ketika anggota-anggotanya saling bergantung secara matematis atau karena kebutuhan sistem, sehingga memutus siklus akan memaksa duplikasi kode buatan:

- **Cincin `0` (`primitive`)**: `Maybe.ok_or` mengonversi ke `Result` sementara `Result.ok` mengonversi kembali ke `Maybe`; `base` dan `intrinsics` saling bergantung satu sama lain; `base` menggunakan `List`, `Map`, `Set`, dan `Text` dalam tanda tangan inti sementara `collections.list` bergantung pada `base.{coercion,memory,ordering}`.
- **Cincin `1` (`platform`)**: atomik pemblokiran di `sync.atomic` memanggil syscall futex OS di `sys.{linux,darwin,windows}.thread`, sementara `sys.windows.winsock2` memerlukan `AtomicInt` untuk menjaga inisialisasi Winsock; `intrinsics.lowlevel` membaca `sys.linux.auxv` untuk memeriksa kapabilitas CPU sementara `sys` dibangun di atas intrinsik tingkat rendah; `mem` memanggil syscall memori virtual `sys` secara langsung.

Pemeriksaan siklus *hanya* melewati cincin yang ditandai secara eksplisit `cohesive = true`. Setiap cincin lainnya (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) menegakkan pengurutan DAG yang ketat di antara unit-unit yang ditempatkan di dalamnya.

### Resolusi Awalan Terpanjang & Penimpaan Submodul Sempit {#longest-prefix-resolution-narrow-submodule-overrides}

Cincin sebuah berkas diresolusi oleh **awalan terpanjang yang dideklarasikan** di `core/rings.toml`. Hal ini memungkinkan satu direktori yang dihadapi pengguna membentang di beberapa cincin secara rapi:

- **Penimpaan ke bawah**: `collections.{list,map,set,slice}` dan `text.{text,char,binary64}` turun ke Cincin `0` sementara kontainer khusus (`deque`, `btree`, `bloom`) serta regex/pemformatan tetap di Cincin `2`; `sync.atomic` dan `net.addr` turun ke Cincin `1` sementara mutex tetap di Cincin `2` dan resolusi DNS (`net.resolve`) tetap di Cincin `5`; `net.url` turun ke Cincin `2`.
- **Penimpaan ke atas**: `base.serde` naik ke Cincin `0.5` (protokol serialisasi yang tidak dipakai Cincin `0`), `base.env` naik ke Cincin `1` (kueri lingkungan OS), `simd.bytes`, `sys.interrupt`, dan algoritma nilai (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) naik ke Cincin `2`, dan `sys.signal` naik ke Cincin `3` bersama `signal`.

Karena resolusi awalan melihat modul payung pada cincinnya sendiri, berkas Cincin `0` harus mengimpor submodul pendefinisi (`mount core.collections.list.List;`) alih-alih payung Cincin `2` (`mount core.collections.List;`), yang akan memunculkan dependensi ke atas.

### Mekanisme Ratchet `inherited_budget` Cincin `0` {#the-ring-0-inheritedbudget-ratchet}

Pewarisan awalan terpanjang berarti berkas baru yang dibuat di dalam `core/base/` atau `core/intrinsics/` diam-diam masuk ke Cincin `0` kecuali diberi penimpaan eksplisit. Untuk mencegah pembengkakan fondasi tanpa mewajibkan entri *boilerplate* untuk setiap berkas primitif, `[ring.0]` mendeklarasikan:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` menghitung setiap modul yang masuk ke Cincin `0` semata-mata karena mewarisi awalan induk (tidak termasuk entri yang terdaftar secara eksplisit di `ring.0.modules`). Jumlah tersebut boleh turun dengan bebas (dan pemeriksa akan mendorong penurunan anggaran untuk mengunci pengurangan); melampaui `inherited_budget` akan menggagalkan CI dan mengharuskan penempatan berkas baru di cincin aslinya atau pembenaran kenaikan anggaran di `core/rings.toml`.

### Pengecualian Terdeklarasi (`[exceptions]`) {#declared-exceptions-exceptions}

Ketika memindahkan suatu tepi ke salah satu arah akan menurunkan kualitas arsitektur, `core/rings.toml` mengizinkan entri berlingkup sempit di bawah `[exceptions]`. Setiap pengecualian **dicetak secara mencolok pada setiap eksekusi pemeriksa** (tidak pernah disembunyikan) dan harus mendokumentasikan baik mengapa alternatif lain lebih buruk maupun perubahan arsitektural apa yang akan memensiunkannya:

| Pengecualian Terdeklarasi | Alasan | Jalur Penghentian |
|---|---|---|
| `base.memory -> mem` | Pemeriksaan referensi CBGR di Cincin `0` memerlukan `AllocationHeader`, `HEADER_SIZE`, dan `cbgr_alloc`/`cbgr_dealloc`, sementara `mem` bergantung pada syscall `mmap` OS di Cincin `1`. | Pisahkan `mem/header.vr` yang bebas syscall ke Cincin `0` dan ikat alokasi langsung melalui intrinsik CBGR (atau pisahkan validasi referensi murni dari pembantu pengalokasi). |
| `random.deterministic -> math.constants` | Pengambilan sampel normal Box-Muller di Cincin `1.5` memerlukan `PI`; menaikkan `random.deterministic` memecahkan `math.{tensor,simple}` di Cincin `2`, sementara menurunkan `math.constants` memperlebar Cincin `1` demi satu konsumen. | Ekstrak pengambil sampel transendental atau sediakan konstanta mandiri jika Cincin `1.5` suatu saat dipersempit hanya untuk PRNG seragam. |
| `random.deterministic -> math.elementary` | Distribusi transendental (`normal_01`, `exponential`, `gamma`) memerlukan fungsi skalar `sqrt`, `log`, `cos`, `sin`, `exp`, `abs`, dan `floor`. | Dipasangkan dengan `math.constants` di atas. |

---

## 4. Arsip Terkompilasi Awal (`.vbca` v1.2) & Metadata (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Mengompilasi semua 53 modul tingkat atas `core/` dari sumber pada setiap `verum check` atau `verum build` akan menambah latensi *cold-start* yang sangat besar. Sebagai gantinya, Verum mengompilasi awal `core/` satu kali pada waktu pembangunan toolchain melalui biner mandiri `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) dan menanamkan keluaran terverifikasi langsung ke dalam biner kompilator.

### Alur Pembangunan & Kebijakan Publikasi Ketat {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` secara sengaja tidak membawa arsip tertanam (memutus siklus ayam-dan-telur *bootstrap*). Berjalan pada stack worker OS biasa di bawah `verum_common::memory_budget::BudgetedAllocator`, `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) mengeksekusi lima tahap atomik:

1. **Snapshot sumber & verifikasi permintaan**: mengambil snapshot `core/` ke direktori pementasan terisolasi sehingga suntingan ruang kerja bersamaan tidak dapat merusak proses *bake*.
2. **Kompilasi VBC bootstrap**: menjalankan `CompilationPipeline::compile_core` di seluruh 53 modul tingkat atas (ditambah `prelude` sebaris), menggunakan singgahan per-modul `.vbcm` persisten opsional yang dikunci oleh digest kompilator, target, mode validasi, dan AST modul. Kesalahan kompilasi apa pun membatalkan publikasi (`!result.errors.is_empty()` menggagalkan *bake*).
3. **Pembacaan balik arsip & pembuatan sidecar**: membaca balik dan memvalidasi `runtime.vbca` yang dipentaskan, lalu memancarkan `runtime.core_metadata` (`VRMETA2\0` v51) dan `runtime.symbol_graph` (indeks fungsi/simbol prapindai untuk pencarian arsip malas yang cepat).
4. **Penandatanganan tanda terima & publikasi atomik**: mencatat digest konten BLAKE3 dalam tanda terima *bake*, mengganti nama semua keluaran pementasan ke tempatnya secara atomik, dan memverifikasi arsip yang dipublikasikan terhadap tanda terima tersebut.
5. **Penanaman ke kompilator**: `crates/verum_compiler/build.rs` menanamkan `runtime.vbca`, `runtime.core_metadata`, dan `runtime.symbol_graph` ke segmen data baca-saja (`.rodata`) milik eksekutabel `verum`.

### Tata Letak Wire: `runtime.vbca` (VBCA v1.2) & `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Arsip VBC v1.2 (crates/verum_vbc/src/archive.rs)         │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 byte)                                                        │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ FRAME MODUL & HALAMAN BERSAMA RINGKAS (ArchiveFlags::SHARED_BASE)       │
│   FRAME    (tag 0): VbcModule dasar independen terkompresi zstd         │
│   PAGE     (tag 1): anchor_id + tabel baris + tambalan zstd + BLAKE3(32B)│
│                     (VBCA 1.2 menambah prediktor delta 8-byte reversibel)│
│   FOLLOWER (tag 2): indeks halaman pemilik 4-byte (non-rekursif)        │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEKS (pada index_offset)                                              │
│   Per modul: name, data_offset, data_size, content_hash, dep indices    │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 byte, zero-copy di .rodata)                                  │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (dapat dibaca O(1) tanpa mendekode)            │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ DIREKTORI RINGKAS (MetadataDirectory terkompresi zstd, dekode < 2 ms)   │
│   TOC Shard (offset, panjang, digest BLAKE3) + indeks tipe/protokol/fn  │
│   + penanda koersi + ctor varian + konstanta publik + deklarasi konteks │
├─────────────────────────────────────────────────────────────────────────┤
│ SHARD PER MODUL (frame ModuleMetadataShard terkompresi zstd bersebelahan)│
│   Diverifikasi BLAKE3, didekompresi terbatas, disinggah bebas-kunci (OnceLock)│
└─────────────────────────────────────────────────────────────────────────┘
```

Properti efisiensi utama dari kedua format tersebut:

- **Halaman bersama VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: beberapa modul stdlib terserialisasi berbagi rentang panjang kumpulan konstanta, deskriptor tipe, dan tabel `(FunctionId, StringId)` yang berkorelasi. Frame `PAGE` meminjam rentang byte yang tidak berubah dari satu jangkar `FRAME` normal (referensi tidak pernah bersifat rekursif), memverifikasi integritas dengan sidik jari halaman BLAKE3 32-byte di akhir, dan menerapkan prediktor delta berstride 8-byte yang reversibel pada rentang literal berkorelasi panjang tanpa perlu mengurai tabel VBC. `PageCache` aman-thread per arsip menyinggah basis dan halaman terdekode sehingga penelusuran arsip tidak pernah mendekompresi halaman yang sama dua kali.
- **Skema `VRMETA2\0` v51 yang dimuat sesuai permintaan (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: saat mulai, proses membuka *sidecar* tertanam secara *zero-copy* dari `.rodata`, membaca `content_hash` 32-byte dalam waktu konstan, dan mendekode **hanya** `MetadataDirectory` (anggaran di bawah 2 ms, nol shard modul yang dimaterialisasi). Pemeriksaan tipe mendekode frame `ModuleMetadataShard` individual sesuai permintaan — memverifikasi digest BLAKE3 tiap shard dan membatasi keluaran zstd (batas atas shard 32 MiB, batas atas direktori 16 MiB) — meniadakan penguraian ulang `core/` pada setiap pemanggilan kompilator.

---

## 5. Batas Subpohon Platform & Runtime {#platform-and-runtime-boundaries}

Antarmuka OS khusus platform, intrinsik `@llvm_only` khusus arsitektur, dan stub runtime tereduksi diisolasi di balik gerbang modul `@cfg` eksplisit sehingga cincin atas yang portabel tidak pernah membocorkan dependensi khusus OS:

| Subpohon | Gerbang `@cfg` | Tanggung Jawab Batas |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Pemantauan sinyal asinkron milik proses yang didukung oleh `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | ABI kernel `syscall` / `svc #0` langsung, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | ABI `libSystem.B.dylib` yang didukung, `kqueue`, `errno` Darwin, threading Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, primitif sinkronisasi Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Alokator stack *bare-metal*, buffer cincin statis, penangan panik *abort/halt* |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` dan `@cfg(runtime = "embedded")` | Stub sinkron nol-runtime (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, I/O port, register istimewa (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, register sistem, pembatas memori, operasi singgahan (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Mode terminal mentah `termios` POSIX (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Mode input/output dan tunggu handle Windows Console API |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Antrean tugas *work-stealing* / lokal bersama untuk eksekutor asinkron |

Fasad portabel berada tepat di atas subpohon bergerbang ini sehingga pemanggil memilih kapabilitas perangkat keras atau OS melalui satu API seragam:

```verum
// Pola yang digunakan di core/intrinsics/lowlevel/mod.vr dan core/term/raw/mod.vr:
// subpohon platform digerbangi @cfg, sementara titik masuk portabel melakukan dispatch secara bersih.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Perhatikan bahwa `core.runtime.stack_alloc` (alokator stack, arena, dan *fixed-pool*) secara sengaja **tidak** digerbangi `@cfg`: alokator buffer tetapnya membawa nol dependensi OS dan tetap sama-sama dapat digunakan dalam cakupan latensi deterministik di bawah profil runtime `full` maupun pada target `no_heap` dan `embedded`.

---

## Lihat Juga {#see-also}

- [Ringkasan Pustaka Standar](/id/docs/stdlib/overview) — direktori modul yang dihadapi pengguna, lembar contekan tipe semantik, dan konvensi penamaan.
- [Konvensi Status Modul Stdlib](/id/docs/stdlib/status-convention) — label kesesuaian (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) dan aturan bukti audit.
- [Kontrak Intrinsik, Penyalinan Nilai & ABI](/id/docs/architecture/intrinsic-and-abi-contracts) — dispatch intrinsik VBC, referensi yang dikembalikan, penyalinan nilai, buffer byte FFI, dan penurunan target-triple.
- [Arsitektur Tanpa Libc](/id/docs/architecture/no-libc-architecture) — batas platform AOT tergenerasi yang ketat dan inspeksi artefak.
- [Bytecode VBC](/id/docs/architecture/vbc-bytecode) — keluarga opcode VBC dan pengkodean instruksi.
- [Sistem Modul](/id/docs/architecture/module-system) — resolusi `mount`, pengubah visibilitas, dan struktur cog.
