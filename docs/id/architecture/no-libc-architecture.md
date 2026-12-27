---
sidebar_position: 7
title: "Tanpa libc — invarian arsitektural penopang utama"
description: "Aturan tanpa interlayer C/C++ pada tingkat sumber di seluruh tingkat, kontrak tanpa libc yang ketat untuk program AOT yang dihasilkan, persyaratan CLI host yang portabel, pemeriksaan yang tersisa, dan verifikasi artefak."
locale: "id"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/id/docs/architecture/no-libc-architecture"
---

# Arsitektur tanpa libc {#no-libc-architecture}

**Status: dua batas arsitektural terpisah berlaku — aturan tanpa interlayer
C/C++ pada tingkat sumber di seluruh tingkat, dan kontrak ketergantungan tanpa
libc yang ketat untuk program AOT yang dihasilkan. CLI host memiliki
persyaratan kompatibilitas OS dan pengemasan yang terpisah.**

## Mulai cepat {#quick-start}

Jalankan pemrosesan byte Verum murni yang diturunkan langsung melalui intrinsik VBC tanpa shim C/C++ buatan sendiri atau pemanggilan libc:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Batas tingkat sumber (semua tingkat) {#source-level-boundary-all-tiers}

Primitif bahasa dan pustaka standar diimplementasikan sebagai **intrinsik VBC**.
Registri intrinsik memiliki identitasnya; interpreter (Tingkat 0) mengeksekusi
operasi VBC-nya secara langsung, dan backend natif (Tingkat 1) menurunkan
operasi VBC tersebut secara langsung ke instruksi mesin target atau LLVM IR.

**Tidak ada interlayer C/C++ buatan proyek yang diizinkan untuk
mengimplementasikan operasi Verum di tingkat mana pun.** Mengompilasi shim
C/C++ menjadi berkas objek atau bitcode LLVM, menyematkannya di Rust, atau
menautkannya secara statis juga sama-sama dilarang. Executable statis tanpa
impor libc dinamis bukanlah bukti bahwa batas sumber ini dipatuhi. Ikatan
host kompilator ke LLVM, LLD, dan TableGen, serta tolok ukur dasar
independen, merupakan infrastruktur toolchain host dan pengukuran — bukan
implementasi operasi Verum. Lihat
**[Kontrak Intrinsik, Salin-Nilai & ABI](/id/docs/architecture/intrinsic-and-abi-contracts)**
untuk kontrak dispatch intrinsik VBC, referensi yang dikembalikan, dan penyangga
byte FFI.

## Batas biner dan runtime {#binary-and-runtime-boundaries}

**Program AOT** yang dihasilkan Verum (Tingkat 1), termasuk runtime yang
dipancarkan, pustaka, dan berkas objeknya, harus mematuhi batas tanpa libc di
bawah ini. Di macOS, ABI `libSystem.B.dylib` Apple yang didukung merupakan
pengecualian platform yang terdokumentasi.

**CLI `verum` dan interpreter VBC** (Tingkat 0) boleh menggunakan libc dan
pustaka sistem dasar lainnya. Keduanya harus berjalan pada instalasi bersih
dari setiap OS target yang didukung dan terdokumentasi, tanpa memerlukan
pustaka pihak ketiga yang dipasang secara terpisah. Ini berarti mendefinisikan
dan menguji garis dasar OS, bukan mengasumsikan bahwa setiap pustaka di mesin
build tersedia di sistem pengguna. Jalur OpenSSL Homebrew merupakan cacat
pengemasan; penggunaan libc oleh alat host bukanlah pelanggaran tanpa libc AOT.

Membangun kompilator juga memerlukan toolchain host Rust/C++/LLVM yang
terdokumentasi. Prasyarat build, dependensi penyebaran CLI, dan dependensi
program yang dihasilkan merupakan tiga pemeriksaan terpisah. Unduhan berkas
tunggal atau keberhasilan `--version` pada host build tidak membuktikan satu
pun di antaranya untuk mesin target yang bersih.

Penangan interpreter dan penurunan AOT harus mengimplementasikan kontrak
bahasa dan operasi platform yang sama. Izin untuk menggunakan pustaka OS dasar
pada Tingkat 0 tidak mengizinkan pemanggilan libc host bocor ke kode AOT yang
dihasilkan.

## 1. Strategi penggantian per platform {#1-per-platform-replacement-strategy}

| Target AOT | Batas runtime yang dihasilkan yang diwajibkan |
|--------|---------------------------|
| Linux | Syscall kernel langsung: `syscall` pada x86_64, `svc #0` pada aarch64; tanpa glibc atau musl. |
| macOS | ABI `libSystem.B.dylib` Apple yang didukung, termasuk titik masuk OS dan threading-nya. |
| Windows | `kernel32.dll` + `ntdll.dll`; tanpa MSVC CRT atau UCRT. |
| FreeBSD | Syscall kernel langsung. |
| Embedded | Fasilitas bare-metal; tanpa runtime OS. |

macOS menggunakan ABI pustaka sistem yang didukung alih-alih bergantung pada
antarmuka syscall langsung yang tidak stabil. Windows menggunakan batas DLL
yang dideklarasikan. Kerangka kerja GPU dan pustaka asing yang diminta
aplikasi memperkenalkan dependensi tambahan yang harus diungkapkan dan diaudit
secara terpisah. Program WASM-WASI menggunakan impor WASI milik host-nya; itu
merupakan batas runtime terpisah, bukan klaim executable natif mandiri.

## 2. Mengapa ini penting {#2-why-this-matters}

Kontrak AOT membuat akses OS dan dependensi runtime menjadi eksplisit. Di
Linux, pemenuhannya menghilangkan ketergantungan pada versi libc distribusi;
fitur kernel dan arsitektur target tetap membatasi kompatibilitas. Kontrak ini
juga membuat implementasi runtime tersedia untuk diperiksa. Baik desain ini
maupun ketiadaan pustaka tertaut tidak membuktikan keamanan atau performa untuk
suatu program tertentu.

## 3. Apa yang dikesampingkan oleh ini {#3-what-this-rules-out}

Berikut adalah persyaratan untuk runtime AOT yang dihasilkan yang sesuai, bukan
deskripsi dari setiap jalur implementasi saat ini ataupun larangan terhadap
libc CLI host:

- Operasi berkas, jaringan, waktu, dan proses harus menggunakan batas target di
  atas. Pembungkus libc Linux seperti `open`, `socket`, `clock_gettime`, dan
  `__errno_location` tidak boleh menggantikan syscall langsung.
- Alokasi harus menggunakan alokator Verum dan primitif pemetaan OS, alih-alih
  `malloc`, `calloc`, `realloc`, atau `free` dari runtime C.
- Operasi byte dan string harus menggunakan implementasi internal atau
  intrinsik LLVM yang sesuai. LLVM dapat menurunkan intrinsik menjadi
  pemanggilan pustaka, sehingga objek akhir dan tautan tetap perlu diperiksa.
- Pemformatan dan penguraian angka harus menggunakan implementasi internal
  alih-alih `printf`, `snprintf`, `strtol`, atau `strtod` dari libc.
- Threading harus mengikuti batas platform. Linux tidak boleh bergantung pada
  `pthread`; titik masuk pthread macOS merupakan bagian dari batas libSystem
  yang diizinkan. Windows menggunakan API OS-nya.
- Penanganan galat harus mengikuti ABI target: misalnya, hasil syscall Linux
  membawa nilai errno negatif; macOS dapat menggunakan `__error` milik
  libSystem.

## 4. Disiplin target-triple {#4-the-target-triple-discipline}

Keputusan per platform dalam kode yang dihasilkan — nomor syscall, tata letak
struktur, titik masuk errno, dan konvensi pemanggilan — harus membaca triple
**target**. Keputusan `#[cfg(target_os = "...")]` milik host tidak dapat
menggantikan target yang diminta.

`crates/verum_codegen/src/llvm/target_triple.rs` menyediakan predikat Linux /
Darwin / Windows dan arsitektur yang kanonik. Konfigurasi tautan, titik masuk,
dan pustaka target harus sepakat pada target yang sama tersebut.

## 5. Prosedur verifikasi {#5-verification-procedure}

Audit unduhan CLI yang persis dan program yang dihasilkan yang persis terhadap
**kriteria yang berbeda**. Catat target, konfigurasi build, dan checksum-nya.
Sebagai contoh:

```bash
# Linux: inspect without executing the binary.
readelf -l ./verum          # program interpreter, if present
readelf -d ./verum          # NEEDED shared libraries, if present
readelf --version-info ./verum
nm -u ./verum               # undefined symbols; also inspect emitted objects

# Repeat for the program produced by verum build.
readelf -l ./program
readelf -d ./program

# macOS: imported libraries and frameworks.
otool -L ./verum
otool -L ./program

# Windows: imported DLLs.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Untuk **program AOT Linux yang dihasilkan**, tolak glibc/musl dan pustaka
runtime yang tidak diinginkan. Klaim **ELF statis penuh** juga mensyaratkan
pemeriksaan bahwa tidak ada interpreter program dan tidak ada dependensi
pustaka dinamis; penautan statis saja tidak mengecualikan libc yang ditautkan
secara statis. Periksa simbol dan masukan tautan juga. Untuk program macOS dan
Windows yang dihasilkan, bandingkan impor dengan batas platform AOT serta
pustaka fitur apa pun yang diminta secara eksplisit.

Untuk **CLI host**, bandingkan impor dan versi simbol dengan instalasi OS yang
didukung yang bersih, lalu jalankan uji kompatibilitas pada garis dasar
tersebut. Persyaratan simbol glibc Linux merupakan kendala kompatibilitas,
bukan pelanggaran tanpa libc CLI. OpenSSL, pustaka runtime C++, dan komponen
Windows CRT tidak boleh diasumsikan ada di setiap instalasi; verifikasi
ketersediaannya pada garis dasar yang dinyatakan dan kemas atau hapus
dependensi yang tidak ada. Pemeriksaan smoke AOT tanpa libc tidak menggantikan
pengujian host bersih ini.

`scripts/ci/check_no_libc_link.sh` membangun **program smoke AOT yang
dihasilkan** di ruang kerja sementara yang unik, atau memeriksa executable yang
ada dengan `--artifact PATH`. Inspektor memilih ELF, Mach-O, atau PE dari
artefak tersebut, terlepas dari host. Impor yang tidak dikenal, alat yang
hilang, kegagalan inspeksi, keluaran cacat, dan format yang tidak didukung
menghasilkan status gagal. Kontrol Linux tidak mengizinkan runtime dinamis atau
pemuat ruang pengguna; kontrol macOS mengizinkan tepat libSystem; kontrol
Windows mengizinkan kernel32/ntdll dan juga memeriksa impor tertunda
(*delayed imports*). Pustaka FFI atau kapabilitas aplikasi eksplisit memerlukan
audit terpisah.

Uji regresi mencakup keputusan dependensi dan isolasi smoke. Pemeriksaan
artefak CLI host ELF, PE, dan Mach-O nyata menolak dependensinya di bawah
kebijakan AOT; kontrol Darwin yang dihasilkan lulus. Inspeksi dependensi tidak
mengeksekusi artefak. Pemeriksaan ini tidak membuktikan ketiadaan libc statis,
cakupan runtime penuh, ataupun eksekusi Linux/Windows. Kompatibilitas CLI host
tetap menjadi persyaratan rilis yang terpisah.

## 6. Implementasi dan pemeriksaan yang tersisa {#6-implementation-and-remaining-checks}

Codegen AOT Linux menghilangkan beberapa kebocoran libc historis dengan
menurunkan langsung melalui LLVM IR yang sadar target dan syscall Linux:

- **Errno dan identitas proses/thread**: AOT Linux menghindari `__errno_location`,
  `getpid`, dan `gettid` milik glibc, menurunkan errno langsung dari nilai
  kembalian syscall Linux yang negatif serta menerbitkan `SYS_getpid` /
  `SYS_gettid` secara langsung.
- **Primitif matematika dan memori**: Sisa titik-ambang (`fmod`) dan rutin
  memori/string massal (`memcpy`, `strlen`) menggunakan penurunan sebaris milik
  sendiri atau intrinsik LLVM yang aman bagi target alih-alih mengimpor simbol
  libc.
- **Disiplin target-triple**: Keputusan penurunan per platform di seluruh
  `verum_codegen` membaca `module.get_triple()` melalui
  `crates/verum_codegen/src/llvm/target_triple.rs`, menghilangkan kebocoran
  `#[cfg(target_os = "...")]` milik host selama kompilasi silang.
- **Pemformatan numerik**: Pencetakan bilangan bulat biasa dan `Float`
  menggunakan pemformat milik sendiri dan penulis bersama yang sadar target.
  Pemeriksaan kode yang dihasilkan yang terfokus mencakup urutan keluaran
  campuran, nilai `f64` terhingga yang sangat kecil dan besar, nol bertanda,
  penulisan parsial, dan impor target.

Pemeriksaan ini mencakup penurunan sumber, eksekusi LLVM/JIT, dan objek yang
dipancarkan; eksekusi CLI lengkap dan penerimaan sistem target tetap terpisah.

Hal-hal berikut masih memerlukan penerimaan AOT yang dihasilkan:

| Permukaan | Keterbatasan saat ini |
|-----------|-----------------------|
| Pemformatan numerik | Pencetakan f64 bawaan dan float-ke-teks menggunakan pemformat bersama milik sendiri. Presisi eksplisit, konversi hanya-sumber, dan mode presentasi yang tersisa memerlukan pemeriksaan semantik terpisah. Pemeriksaan pemformatan yang berhasil tidak mensertifikasi seluruh jalur keluaran atau penaut. |
| Fallback penaut | `NoLibcConfig::nostdlib_cc_driver_enabled` di `crates/verum_codegen/src/link.rs` secara bawaan dinonaktifkan (aktif opsional melalui `VERUM_NOSTDLIB_CC_DRIVER`). Oleh karena itu, fallback penggerak kompilator dapat menambahkan pustaka runtime bawaan ke program yang dihasilkan. Adanya konfigurasi tanpa libc di dalam sumber bukanlah bukti bahwa setiap penautan akhir menggunakannya. |

Jalur terminal pustaka standar (`core/term/raw/termios.vr` dan
`core/term/event/source.vr`) tidak memuat deklarasi `@ffi("libc")`: kontrol
terminal Linux menggunakan syscall `ioctl` langsung (`core.sys.linux.syscall`),
macOS menggunakan batas `libSystem` yang terdokumentasi
(`core.sys.darwin.libsystem`), dan polling kesiapan diarahkan melalui
`core.sys.common` serta `kernel32.dll` Windows.

Permukaan host di bawah ini memiliki **persyaratan portabilitas terpisah**,
bukan larangan tanpa libc secara menyeluruh:

| Permukaan host | Yang harus diperiksa |
|----------------|----------------------|
| CLI yang dikirimkan | Alur kerja build menguji-asap `--version` dan memeriksa executable yang dikemas untuk dependensi Git/OpenSSL eksternal. Pemeriksaan tersebut tidak mensertifikasi versi simbol Linux, ketersediaan runtime Windows, maupun eksekusi pada OS yang bersih. [Instalasi](../getting-started/installation.md#what-the-verum-binary-itself-links-against) menautkan bukti inspeksi artefak dan menjelaskan pemeriksaan kompatibilitas yang diperlukan. |
| Jaringan interpreter | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` menggunakan `std::net` dan operasi soket libc. Ini merupakan pilihan implementasi host yang diizinkan, tunduk pada garis dasar OS yang didukung dan kesetaraan API dengan AOT. |
| FFI interpreter | `crates/verum_vbc/src/ffi/platform/linux.rs` menggunakan fungsi pemuatan dinamis dan pemetaan libc. Dependensi host-nya dan pustaka asing yang diminta secara eksplisit memerlukan pemeriksaan penyebaran tersendiri; keduanya tidak boleh menjadi dependensi runtime AOT implisit. |

Penurunan eksepsi Linux kini menggunakan intrinsik LLVM SJLJ; Darwin
menggunakan `_setjmp` / `longjmp` milik libSystem. Hal ini menghapus klaim lama
bahwa badan Linux selalu memanggil libc, tetapi artefak yang dihasilkan tetap
memerlukan pemeriksaan penautan dan eksekusinya sendiri.

Program smoke AOT yang lulus hanya membuktikan batas yang diperiksa dari
program tersebut. Jalur terbit lainnya masih memerlukan inspeksi dan
pemeriksaan eksekusi. Kesesuaian tanpa libc AOT lengkap masih belum selesai;
portabilitas CLI divalidasi secara terpisah.

## 7. Pemilik dan mekanisme {#7-owner-and-mechanism}

Pemelihara codegen dan runtime memiliki batas AOT terhasil yang ketat dan
invarian tanpa interlayer C/C++ pada tingkat sumber. Pemelihara interpreter
harus menjaga semantik bahasa dan operasi platform di seluruh tingkat.
Pemelihara rilis memiliki kompatibilitas CLI dengan garis dasar OS yang
didukung yang bersih. Tinjauan harus menyatakan artefak mana yang terpengaruh
dan menerapkan pemeriksaan yang sesuai; pelanggaran AOT dan cacat pengemasan
host harus tetap terlihat tanpa mencampuradukkan kedua persyaratan tersebut.

## 8. Referensi silang {#8-cross-references}

- [Kontrak Intrinsik, Salin-Nilai & ABI](/id/docs/architecture/intrinsic-and-abi-contracts) — otoritas dispatch intrinsik VBC, referensi yang dikembalikan, penyalinan nilai, penyangga byte FFI, dan penurunan lintas target
- [Stdlib → Intrinsik](/id/docs/stdlib/intrinsics) — permukaan intrinsik VBC yang disediakan kompilator
- [Instalasi dan dependensi biner yang dikirimkan](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Arsitektur → Alur kompilasi](./compilation-pipeline.md)
- [Arsitektur → Codegen](./codegen.md)
- [Arsitektur → Tingkat runtime](./runtime-tiers.md)
- [Verifikasi → Atestasi codegen](../verification/codegen-attestation.md)
