---
sidebar_position: 10
title: "Kompilasi Inkremental"
description: "Singgahan kompilasi, batas invalidasi, pemeriksaan pustaka standar paralel, dan pemrofilan."
locale: "id"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/id/docs/architecture/incremental-compilation"
---

# Kompilasi Inkremental {#incremental-compilation}

Verum menggunakan beberapa singgahan (*cache*) pada berbagai tahap kompilasi.
Modul yang telah diurai, skrip yang dikompilasi, dan objek natif memiliki
masukan dan syarat validitas yang berbeda. Kecocokan (*hit*) pada satu
singgahan tidak membuktikan bahwa sisa proses build dapat dilewati.

## Mulai cepat {#quick-start}

Jalankan modul murni deterministik yang sidik jari kontennya tetap stabil di seluruh eksekusi inkremental `verum check` / `verum build` yang berulang:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Batas singgahan {#cache-boundaries}

| Singgahan | Pekerjaan yang digunakan ulang | Cakupan |
|---|---|---|
| Modul terurai | Penguraian sumber | Status pemuat modul, dengan hash sumber dan metadata berkas |
| Analisis inkremental | Sidik jari antarmuka tak-peka-rentang & hash item | Analisis kompilator & LSP; suntingan hanya-isi-badan menggunakan ulang pemeriksaan konsumen tersinggah dan menyegarkan rentang definisi tanpa memeriksa ulang tipe konsumen yang tidak berubah |
| `CheckCache` CLI persisten | Putusan `verum check` seluruh proyek yang bersih dan diagnostik peringatan | `target/.verum-check-cache/v1.bin`, dikunci pada sidik jari proyek BLAKE3 (dinonaktifkan melalui `VERUM_NO_CHECK_CACHE=1`) |
| Arsip pustaka standar & metadata `VRMETA2` | Badan pustaka terkompilasi dan metadata tipe `CoreMetadataIndex` terpecah | Arsip `.vbca` tervalidasi ditambah metadata `VRMETA2` terpecah *zero-copy* yang didekode sesuai permintaan per modul stdlib yang direferensikan |
| Bytecode skrip | Kompilasi seluruh skrip | `verum run` dan ketertutupan dependensi yang tercatat |
| Objek natif | Penurunan LLVM dan pemancaran objek | Kompilasi AOT berulang yang memenuhi syarat dengan masukan yang sama |

Mekanisme-mekanisme ini tidak membentuk satu singgahan per fungsi yang seragam
untuk VBC, LLVM IR, berkas objek, dan sertifikat bukti. Infrastruktur analisis
inkremental bukanlah jaminan bahwa setiap perintah melewati setiap fungsi yang
tidak berubah.

## Identitas singgahan {#cache-identity}

Singgahan bytecode skrip, `CheckCache` persisten, dan objek natif menyertakan
digest konten dari executable kompilator. Kompilator yang berubah tidak dapat
menggunakan ulang entri hanya karena versi, panjang berkas, dan stempel waktunya
cocok. Executable identik yang disalin ke jalur lain mempertahankan identitas
konten yang sama. Executable harus tetap tidak berubah saat berjalan.

### CheckCache CLI persisten {#persistent-cli-checkcache}

`verum check` menyimpan secara persisten putusan pemeriksaan proyek yang bersih
(`0` galat) di `target/.verum-check-cache/v1.bin`. Kunci singgahan BLAKE3
mencakup:

- identitas konten executable kompilator,
- identitas pustaka standar yang teresolusi dan penimpaan lingkungan (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- mode build, mode verifikasi, target triple/CPU/fitur, flag `cfg`, dan fitur bahasa,
- byte manifes `Verum.toml`, dan
- setiap entri `(module_path, physical_path, content_blake3)` yang terurut di seluruh modul proyek dan cog dependensi jalur lokal.

Eksekusi yang gagal tidak pernah disinggah. Eksekusi bersih yang menghasilkan
peringatan menserialisasikan rekaman `Diagnostic` tersebut dan memutarnya
ulang secara persis saat singgahan cocok. Galat I/O disk mengalami degradasi
secara diam-diam, dan menyetel `VERUM_NO_CHECK_CACHE=1` melewati singgahan
sepenuhnya.

### Sidik jari antarmuka tak-peka-rentang dan metadata VRMETA2 terpecah {#interface-fingerprinting-and-vrmeta2}

Selama analisis IDE dan kompilator inkremental, antarmuka modul yang diekspor
diberi sidik jari secara independen dari offset byte sumber dan badan fungsi.
Ketika suntingan hanya-isi-badan masuk di dalam sebuah dependensi, konsumen
yang sidik jari antarmukanya tidak berubah menggunakan ulang hasil pemeriksaan
tipe tersinggahnya sementara rentang definisi disegarkan di tempat. Perubahan
pada tanda tangan yang diekspor, definisi tipe, atau ekspor ulang membatalkan
validitas sidik jari antarmuka dan memeriksa ulang konsumen dependen.

Metadata tipe pustaka standar dikirim dalam format biner `VRMETA2` terpecah
yang dibuka melalui `CoreMetadataIndex`. Membuka indeks `VRMETA2` tersemat
atau pendamping (*sidecar*) hanya mendekode direktori modul tingkat atas yang
ringkas di awal (*zero-copy* untuk pendamping rilis tersemat) dan memuat
pecahan modul individual secara malas pada impor pertama, menghindari
deserialisasi penuh stdlib pada pemeriksaan dingin atau permulaan LSP.

Kunci skrip juga menyertakan byte sumber, flag kompilasi, dan skema bytecode.
Pencarian memeriksa sumber yang tercatat dan metadata dependensi. Jika
identitas kompilator tidak dapat dibaca, kunci skrip tidak dapat dibuat.

Kunci objek natif menyertakan byte sumber masukan, digest executable
kompilator, digest arsip pustaka standar tersemat yang dipilih dan metadata
deklarasi yang cocok, serta konfigurasi target dan penurunan—sehingga biner
SDK mandiri menggunakan ulang objek AOT tersinggah tanpa memerlukan pohon
sumber `core/` yang berdampingan. Identitas kompilator yang tidak tersedia
menonaktifkan penggunaan ulang objek untuk kompilasi tersebut. Singgahan natif
dilewati ketika kuncinya tidak dapat mencakup kompilasi tersebut, termasuk
penimpaan sumber stdlib eksplisit, deklarasi yang disuntikkan, modul proyek
yang digabungkan atau cog eksternal, build tanpa arsip pustaka tersemat, dan
mode yang memerlukan keluaran LLVM langsung seperti LTO atau pemancaran IR.

Penerimaan singgahan tidak menggantikan kewajiban verifikasi program. Lihat
[singgahan verifikasi](/id/docs/architecture/verification-pipeline#5-6-caching)
untuk jalur verifikasi yang terpisah.

## Kompilasi pustaka standar {#standard-library-compilation}

Prakompilator pustaka standar mengambil cuplikan (*snapshot*) masukan sumbernya
sebelum memeriksa dan memancarkan arsip. Identitas penghasilnya mencakup
ketertutupan dependensi Cargo lokal dan masukan build yang didukung. Manifes
Cargo, lockfile, sumber dependensi lokal, dan konfigurasi kompilator ikut
serta dalam invalidasi. Ini bukan klaim eksekusi hermetis untuk variabel
lingkungan skrip build sembarang atau alat natif eksternal.

Pemeriksaan sumber asli yang independen menggunakan status pemeriksaan tipe
terisolasi dan kumpulan pekerja (*worker pool*) terbatas. Semua modul yang
dipilih harus lulus sebelum penurunan berlanjut. Kegagalan independen
dikumpulkan bersama; diagnostik akhir mempertahankan urutan sumber. Eksekusi
yang gagal tidak menerbitkan arsip tahapannya sebagai hasil yang berhasil.

Dari salinan kerja sumber Verum, anggaran pekerja dapat dipilih secara
eksplisit:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` memilih penerimaan serial. Menghilangkan opsi ini menggunakan
nilai bawaan paralelisme kompilator yang tersedia. Anggaran pekerja mengontrol
pemeriksaan sumber independen; ini tidak membuat setiap fase pembuatan kode
atau penautan menjadi paralel. Build kompilator otomatis menerima anggaran yang
sama melalui `VERUM_PRECOMPILE_THREADS`.

Arsip diterbitkan dengan metadata yang cocok dan tanda terima penghasil. Arsip
tersinggah harus cocok dengan masukan tersebut; build berhasil yang usang tidak
memenuhi syarat pohon sumber atau kompilator yang berbeda. Lihat
[referensi CLI](/id/docs/tooling/cli) untuk pembuatan dan pemasangan arsip.

## Alat inspeksi {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` mengelola singgahan bytecode skrip, biasanya di bawah
`~/.verum/script-cache`. Perintah ini tidak melaporkan tingkat kecocokan
kompilator per fungsi atau mengelola singgahan objek natif. Objek natif
menggunakan direktori `target/aot-object-cache` milik proyek.

Untuk investigasi kompilator, `RUST_LOG=verum_compiler::profile=info`
menampilkan interval fase kompilasi yang tercatat. Menambahkan
`verum_compiler::phases::semantic_analysis=debug` mengidentifikasi pemeriksaan
sumber pustaka standar beserta pekerjanya. Simpan identitas penghasil yang
tepat, cuplikan sumber, target, jumlah pekerja, dan hasil proses bersama
setiap pengukuran.

## Menafsirkan performa {#interpreting-performance}

Ukur build bersih, pembangunan ulang singgahan hangat (*warm-cache*), dan
lintasan diagnostik yang gagal secara terpisah. Lintasan penerimaan yang gagal
bukanlah waktu kompilasi penuh. Build kompilator yang tidak dioptimalkan juga
merupakan pengukuran yang berbeda dari executable terdistribusi yang
dioptimalkan.

Jumlah pekerja dapat meningkatkan throughput jika pemeriksaan bersifat
independen, sekaligus meningkatkan penggunaan memori konkuren. Bandingkan beban
kerja lengkap dalam kondisi yang sama; baik kecocokan singgahan maupun
perlengkapan paralel kecil tidak membuktikan percepatan universal atau
determinisme byte-demi-byte untuk setiap build natif.

## Lihat juga {#see-also}

- [Alur kompilasi](/id/docs/architecture/compilation-pipeline)
- [Performa](/id/docs/guides/performance)
- [Modul dan impor](/id/docs/language/modules)
