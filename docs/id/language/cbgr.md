---
sidebar_position: 12
title: "CBGR"
description: "Dokumentasi Verum: CBGR."
locale: "id"
canonicalId: "language/cbgr"
canonicalSha256: "f46ad7be4a29bcd9"
slug: "/id/docs/language/cbgr"
---

# CBGR — Referensi Generasional Berbasis Kapabilitas {#cbgr-capability-based-generational-references}

**CBGR** (referensi generasional berbasis kapabilitas) adalah mekanisme keamanan memori bawaan Verum untuk referensi `&T`.
Mekanisme ini mendeteksi *use-after-free* dan *double-free* saat *runtime* dalam **anggaran
desain `< 15 ns`** per dereferensi (terukur sebesar **~1.2–1.7 ns** pada tajuk hangat) —
lebih cepat daripada *malloc*, lebih lambat daripada akses register.

Halaman ini menjelaskan gagasannya. Untuk rincian struktur data, lihat
**[Internal CBGR](/id/docs/architecture/cbgr-internals)**.

## Masalahnya {#the-problem}

Manajemen memori manual mengalami *crash* ketika Anda melakukan dereferensi pointer setelah
objeknya dibebaskan. Pengumpulan sampah (*garbage collection*) menyelesaikannya dengan menolak
membebaskan hingga tidak ada lagi yang dapat menjangkau objek; biayanya adalah lonjakan latensi
dan hilangnya kendali.

Verum menginginkan kendali _sekaligus_ keamanan. CBGR adalah komprominya.

## Gagasan dalam satu paragraf {#the-idea-in-one-paragraph}

Setiap alokasi *heap* membawa **tajuk** (*header*) kecil dengan **pencacah
generasi**. Setiap referensi menyertakan salinan generasi tempat ia
diterbitkan. Ketika Anda melakukan dereferensi, *runtime* membandingkan keduanya. Jika
cocok, objek tersebut masih merupakan objek yang referensinya Anda peroleh, dan
akses dilanjutkan. Jika berbeda, objek telah dibebaskan (atau
dicabut) dan akses ditolak.

## Seperti apa bentuk referensi {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 bita:**

| Offset | Ukuran | Bidang          | Tujuan                               |
|-------:|-------:|-----------------|--------------------------------------|
|      0 | 8 B    | `pointer`       | alamat objek                         |
|      8 | 4 B    | `generation`    | pencacah saat diterbitkan            |
|     12 | 4 B    | `epoch / caps`  | epok cakupan + vektor bit kapabilitas |

Untuk tipe tak berukuran (*unsized*), irisan (*slices*), objek protokol, dan referensi interior,
*runtime* menggunakan `FatRef<T>` — total 32 bita. Ia menumpuk tiga bidang di
atas `ThinRef`: kata metadata 8-bita (panjang untuk irisan, pointer *vtable*
untuk `dyn`), offset 4-bita (untuk referensi interior), dan bidang
cadangan 4-bita untuk perataan dan penggunaan di masa depan.

## Seperti apa bentuk tajuk {#what-a-header-looks-like}

**`AllocationHeader` — 32 bita, `@repr(C, align(32))`, ditempatkan tepat sebelum *payload* objek (`core/mem/header.vr`):**

| Offset | Tipe | Bidang | Tujuan |
|-------:|------|--------|--------|
| 0 | `UInt32` | `size` | ukuran *payload* dalam bita (tidak termasuk tajuk) |
| 4 | `UInt16` | `alignment` | perataan pengguna yang diminta (divalidasi ≤ 4096) |
| 6 | `UInt16` | `base_offset` | alamat tajuk − basis malloc (kelonggaran perataan depan) |
| 8 | `UInt32` | `generation` | pencacah generasi saat ini (atomik; dinaikkan saat pembebasan/pencabutan) |
| 12 | `UInt32` | `epoch_and_caps` | kata atomik terkemas: epok `UInt16` (offset 12, 16 bit rendah) + kapabilitas `UInt16` (offset 14, 16 bit tinggi) |
| 16 | `UInt32` | `type_id` | pengidentifikasi tipe *runtime* |
| 20 | `UInt32` | `flags` | bendera status alokasi |
| 24 | `UInt32` | `ref_count` | pencacah referensi atomik (dimulai dari 1) |
| 28 | `UInt32` | `total` | cakupan malloc penuh (kelonggaran depan + tajuk 32-bita + ukuran pengguna) |

`generation` (`UInt32` pada offset 8) dan `epoch_and_caps` (`UInt32` pada
offset 12) duduk berdampingan pada batas 8-bita agar muat ke dalam satu
pemuatan atomik `Acquire` 64-bit pada jalur panas; membebaskan atau mencabut
objek memperbaruinya dengan pengurutan `Release`/`AcqRel`. Lihat
**[arsitektur → Internal CBGR](/id/docs/architecture/cbgr-internals#allocationheader)**
untuk tata letak bit persisnya.

## Pemeriksaannya {#the-check}

Dalam kode pengguna, referensi `&T` dan `&mut T` biasa membawa validasi CBGR
secara otomatis, sementara `&checked T` menghilangkan pemeriksaan *runtime*
setelah analisis pelolosan membuktikan keamanannya:

```verum
fn read_point(p: &Int) -> Int {
    *p
}

fn add_checked(a: &checked Int, b: &checked Int) -> Int {
    *a + *b
}

fn main() {
    let x = Heap.new(40);
    let y = 2;
    assert_eq(read_point(&*x) + add_checked(&checked y, &checked 0), 42);
}
```

Secara konseptual, setiap dereferensi Tingkat 0 melakukan pemeriksaan generasi dan epok:

```text
deref(r: ThinRef<T>) -> &T:
    hdr = allocation_header(r.pointer)
    if hdr.generation != r.generation || hdr.epoch != r.epoch:
        panic("use after free / expired reference")
    return &*r.pointer
```

Tiga pemuatan, satu perbandingan, satu percabangan kondisional — menjaga validasi
Tingkat 0 tetap berada jauh di dalam anggaran desain `< 15 ns` Verum (model referensi
tiga tingkat). Mekanismenya sendiri dijelaskan di
[Arsitektur → Internal CBGR](/id/docs/architecture/cbgr-internals).

Pada AOT nativ Tingkat 1, validasi *runtime* (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) dan
pencabutan (`verum_cbgr_invalidate`) memverifikasi keanggotaan alokasi aktif di bawah
kunci ember (*bucket lock*) registri alokasi sebelum membaca bidang generasi, epok, atau
kapabilitas. Ini mencegah kesalahan pada alokasi yang tidak dipetakan atau telah dilepaskan
(termasuk halaman besar yang dilepas pemetaannya oleh OS) dan menghilangkan kondisi balap TOCTOU penghentian
konkuren tanpa penyembunyian sinyal maupun pembacaan tajuk pasca-validasi yang tidak diperiksa.

Dereferensi terperiksa melalui `ThinRef<T>.try_deref` atau `deref_thin` mengembalikan
`ThinRefGuard<T>` bertipe `affine` berlingkup (`Deref<Target = T>`, `as_ref`, `as_ptr`,
`release`, dan `Drop`). Setelah menolak pointer null dan kapabilitas baca yang tidak ada,
ia menerbitkan *hazard pointer* dengan pengurutan `SeqCst` sebelum
menjalankan validasi generasi dan epok penuh pada setiap tingkat eksekusi termasuk
AOT (tanpa jalan pintas *null-only*) serta mempertahankan slot *hazard* di seluruh pembacaan
hingga dilepaskan, yang secara statis mengikat peminjaman turunan ke lingkup penjaga tersebut.
`Heap<T>.drop` dan `cbgr_dealloc` mencabut generasi segera sembari
menunda penghancuran *payload* dan dealokasi fisik hingga penjaga *hazard* yang aktif
dilepaskan, lalu mengklaim ulang secara deterministik ketika penjaga pelindung terakhir
dilepaskan.

## Mengapa tidak sekadar memeriksa batas indeks? {#why-not-just-bounds-check}

Pemeriksaan batas mencegah pengindeksan di luar jangkauan; ia tidak berbuat apa-apa terhadap
pointer basi setelah pembebasan. Sebaliknya, CBGR mencegah akses pointer basi
tetapi ia sendiri tidak memeriksa batas indeks. Keduanya adalah mekanisme keamanan
yang ortogonal — dan Verum menggunakan keduanya.

## Penggulungan ulang generasi {#generation-wraparound}

Generasi berukuran 32-bit. Pada satu alokasi per objek per nanodetik,
penggulungan ulang (*wraparound*) memakan waktu ~4,3 detik. Untuk mencegah penggunaan ulang generasi sementara
referensi lama masih menunjuk padanya, pengalokasi menggunakan **epok**: ketika
generasi 32-bit mengalami penggulungan ulang, operasi CAS atomik memajukan epok 16-bit
dan mengatur ulang generasi (epok maju secara eksplisit saat penggulungan ulang, bukan
berdasarkan jam latar belakang berkala), sehingga membatalkan referensi yang dicap dengan
epok sebelumnya. Hal ini ditangani secara otomatis oleh *runtime*.

## Bit kapabilitas {#capability-bits}

Kata `epoch / caps` pada sebuah referensi dibagi antara
identitas epok dan **delapan bit kapabilitas**, yang diambil dari himpunan tetap
dengan **atenuasi monoton** (kapabilitas hanya dapat dikurangi saat
referensi diteruskan):

| Bit | Nama | Arti |
|-----|------|------|
| 0 | `READ`       | pembacaan diizinkan (disetel untuk setiap referensi aktif) |
| 1 | `WRITE`      | penulisan diizinkan |
| 2 | `EXECUTE`    | target dapat dipanggil |
| 3 | `DELEGATE`   | dapat diserahkan ke konteks lain |
| 4 | `REVOKE`     | pemegang dapat mencabut salinan yang beredar |
| 5 | `BORROWED`   | ini adalah pinjaman, bukan pemilik |
| 6 | `MUTABLE`    | semantik `&mut` (akses eksklusif) |
| 7 | `NO_ESCAPE`  | petunjuk optimasi — tidak dapat lolos |

Beginilah cara `Database with [Read]` menjadi nilai saat *runtime* — referensi
`Database` memiliki `Write` yang dibersihkan, dan pemanggilan ke
`Database.write(...)` gagal pada pemeriksaan kapabilitas yang hanya berupa satu AND ditambah
satu percabangan (~1 ns).

Pada waktu kompilasi, subpengetikan kapabilitas menegakkan atenuasi monoton
hanya dalam satu arah:

    nilai [ReadWrite] di tempat [Read] diperlukan     diterima
    nilai [Read] di tempat [ReadWrite] diperlukan     error<E411>

`ReadWrite` memberikan `Read` dan `Write`, dan `Admin` memberikan segalanya, sehingga
melepaskan suatu kapabilitas tidak memerlukan upacara — cukup teruskan nilainya. Memperolehnya
ditolak: "suatu kapabilitas dapat diberikan, tidak pernah diperoleh".

Di situs pemanggilan, atenuasi terjadi langsung dari himpunan kapabilitas yang dideklarasikan
oleh parameter. Referensi juga dapat diatenuasi secara eksplisit dengan
`r.attenuate(Capability.ReadOnly)` atau `r.attenuate(Capability.ReadWrite)`,
yang menyandikan *bitmask* kapabilitas CBGR yang berwenang (`READ` atau
`READ | WRITE`) dan menegakkan ketidakmelebaran monoton di Tingkat 0
(interpreter VBC) maupun Tingkat 1 (AOT nativ) untuk `ThinRef`, `FatRef`,
slot terproyeksi, dan peminjaman bidang yang diekspos. Mengatenuasi referensi hanya-baca atau
yang sudah diatenuasi dengan `Capability.ReadWrite` tidak pernah memperoleh kembali
izin tulis, dan kapabilitas yang tidak didukung atau *mask* kapabilitas kawat yang dipalsukan
ditolak secara eksplisit selama *codegen*, dekode bytecode, pengiriman Tingkat 0,
dan *lowering* Tingkat 1. Hibah peminjaman hanya-baca lokal juga
ditegakkan secara nativ di seluruh penyimpanan mentah berlebar tetap (`store_byte`,
`store_i32`, `store_i64`, dan `*ptr = value` mentah), sehingga pointer yang diturunkan
dari pinjaman imutabel tidak dapat memintas perlindungan hanya-baca.

## Kapan pemeriksaan dihilangkan {#when-the-check-is-elided}

Kompiler memancarkan pemeriksaan CBGR penuh (menargetkan `< 15 ns`) untuk
`&T`. Ia **tidak memancarkan apa pun** untuk `&checked T` — analisis pelolosan (*escape analysis*)
(salah satu dari sebelas analisis waktu-kompilasi di `verum_cbgr`) telah membuktikan
bahwa pemeriksaan tersebut tidak diperlukan. Bukti tersebut disaksikan dalam artefak
kompilasi; Anda dapat memeriksa referensi mana yang dipromosikan dengan:

```bash
$ verum analyze --escape
CBGR Escape Analysis Report
  Functions analyzed: 12
  Tier 1 (0ns):       47 references promoted (94.0%)
  Tier 0 (~1.5ns):     3 references retained (6.0%)
```

Atau tampilkan rangkaian analisis lengkap dengan `verum analyze --all`. Pada
kode idiomatik, tingkat promosi umumnya berkisar antara 60–95 %.

## Eksekusi bertingkat {#tiered-execution}

Di dalam interpreter VBC, pemeriksaan CBGR berjalan dalam perangkat lunak. Di dalam *backend* AOT LLVM,
pemeriksaan tersebut diturunkan menjadi instruksi nativ dan sering kali
diciutkan oleh pengoptimal LLVM ketika bersebelahan atau berada di dalam
perulangan ketat. Di dalam kernel GPU, CBGR dinonaktifkan secara konstruksi (kernel
beroperasi pada arena memori terpisah dengan akses yang diperiksa secara statis).

## Angka performa {#performance-numbers}

Anggaran desain arsitektur Verum untuk validasi CBGR Tingkat 0 adalah
`< 15 ns` per pemeriksaan. *Microbenchmark* Criterion di
`crates/verum_cbgr/benches/production_targets.rs` mengukur rutinitas validasi
jalur panas jauh di bawah anggaran tersebut:

| Operasi | Terukur / target | Catatan |
|-----------|-------------------|-------|
| Dereferensi `&checked T` / `&unsafe T` | *overhead* pemeriksaan `0 ns` | Diverifikasi pada waktu kompilasi atau pembuktian manual; tanpa pemuatan tajuk CBGR |
| Pemeriksaan CBGR `&T` valid | `~1.6 ns` (target `< 15 ns`) | Validasi generasi + epok pada tajuk hangat |
| Pemeriksaan CBGR `&T` tidak valid | `~1.2 ns` | Penolakan jalur cepat pada ketidakcocokan generasi |
| Batch 100 pemeriksaan `&T` | `~1.25 ns` / pemeriksaan | Validasi tajuk tembolok hangat teramortisasi |

Ukur ulang pada perangkat keras target Anda dengan `cargo bench -p verum_cbgr --bench production_targets`.
Tajuk ditempatkan bersebelahan dengan alokasi sehingga pola akses biasa
menjaganya tetap berada di garis tembolok (*cache line*) yang sama dengan *payload*.

## Model mental {#mental-model}

Anggaplah CBGR sebagai **menukar *overhead* faktor konstan kecil pada setiap
dereferensi referensi demi penghapusan total seluruh kelas
of CVEs**. Pada beberapa nanodetik per pemeriksaan *overhead* tersebut tidak terlihat di sebagian besar kode. Untuk *hot
loop*, analisis pelolosan
menghilangkan pemeriksaannya. Untuk kode yang tidak dapat dianalisisnya, Anda dapat menyatakan
secara eksplisit bahwa Anda menginginkan `&checked T` dan membiarkan kompiler memberi tahu bagian mana yang
perlu direfaktor.

## Lihat juga {#see-also}

- **[Referensi](/id/docs/language/references)** — ketiga tingkat dari sudut
  pandang pengguna.
- **[Internal CBGR](/id/docs/architecture/cbgr-internals)** —
  *runtime*, algoritma analisis pelolosan (*escape analysis*), dan rincian implementasi.
- **[Perkakas → analyze](/id/docs/tooling/cli)** — menjalankan laporan
  promosi CBGR.
