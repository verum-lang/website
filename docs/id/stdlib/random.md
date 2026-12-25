---
sidebar_position: 9
title: "random — aman vs deterministik"
description: "Dua jenis keacakan di bawah satu nama, sehingga pilihan dibuat satu kali, secara sengaja, pada baris mount."
status: partial
locale: "id"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
slug: "/id/docs/stdlib/random"
---

# `core.random` — keacakan, dipisahkan menurut jaminan yang dibawanya {#core-random-randomness-split-by-the-guarantee-it-carries}

Dua jenis keacakan berada di sini, dan memilih yang salah merupakan
kegagalan total yang senyap: keluarannya terlihat sama acaknya dalam
pengujian maupun dalam debugger. Keduanya berdampingan, di bawah satu nama,
sehingga pilihan dibuat satu kali, secara sengaja, pada baris `mount`.

| modul | jaminan | gunakan untuk |
|---|---|---|
| `core.random.secure` | tidak dapat diprediksi oleh penyerang yang telah melihat keluaran sebelumnya dalam jumlah berapa pun | setiap pengambilan yang membawa rahasia: kunci, nonce, IV, salt, token sesi, pembutaan pertukaran kunci (key-share blinding), token reset |
| `core.random.deterministic` | sebuah seed mereproduksi keseluruhan aliran secara persis | Monte Carlo, simulasi, pengujian properti, pengacakan (shuffles), inisialisasi tensor |

## Aturan pemilihan {#the-choice-rule}

Jika penyerang tidak boleh memprediksi nilainya, gunakan `secure`. Jika
suatu eksekusi harus dapat diulang dari sebuah seed, gunakan `deterministic`.
Tidak ada yang membutuhkan keduanya — pengambilan yang harus tidak dapat
diprediksi tidak akan pernah bisa direproduksi.

Kecepatan bukanlah alasan untuk memilih `deterministic`: CSPRNG platform
hanya memakan biaya satu syscall yang diamortisasi atas sebuah buffer, dan
setiap protokol nyata mengambil keacakan jauh lebih sedikit daripada yang
di-hash-nya.

Mengamati beberapa keluaran `deterministic` (PCG, XorShift128+, SplitMix64)
mengungkap keadaan internalnya, yang menjadikannya tidak dapat digunakan
untuk apa pun yang rahasia — dan justru menjadikannya berguna untuk simulasi
yang dapat direproduksi.

## `core.random.secure` {#core-random-secure}

`core.random.secure` mengambil dari CSPRNG sistem operasi melalui operasi
acak VBC runtime (`RandomU64`, diekspos melalui `@intrinsic("random_u64")`,
dan `RandomFloat`). Baik interpretasi Tingkat 0 maupun AOT Tingkat 1
menurunkan pengambilan ini melalui satu otoritas CSPRNG OS yang terperiksa:

- **Linux** → syscall `getrandom(2)` langsung yang mencoba ulang `EINTR` (tanpa libc).
- **macOS** → `getentropy(3)` melalui `libSystem`.
- **Windows** → `BCryptGenRandom` (Tingkat 0) / `ProcessPrng` (AOT Tingkat 1).
- **Target lain** → penghentian paksa proses (tanpa fallback PRNG berbasis jam atau userland).

Pengambilan titik-ambang (floating-point) mengekstrak `Float` IEEE 754
seragam dalam `[0.0, 1.0)` dari 53 bit teratas kata kriptografis 64-bit
(`(bits >> 11) * 2^-53`), sehingga setiap nilai diadik yang dapat
direpresentasikan dalam `[0.0, 1.0)` berpeluang sama dan pembulatan tidak
pernah menghasilkan `1.0`. Pengambilan `RandomFloat` berskala rentang
memvalidasi batas numerik `Float`/`Int` (menolak operan non-numerik dengan
ketidakcocokan tipe) dan mempertahankan pengetikan register float di baik
interpreter maupun codegen asli.

Kode runtime dan alokator tingkat rendah yang membutuhkan pengambilan
irisan byte yang dapat gagal (seperti penyemaian kunci pengodean pointer
heap di `core.mem.init_encoding_keys`) memanggil
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.
Di Linux ini mengeluarkan syscall `getrandom(2)` langsung; di Windows
memanggil `BCryptGenRandom`; di macOS memecahnya melalui
`core.sys.darwin.libsystem.safe_getentropy(buf, len)`, yang mengirim melalui
`@intrinsic("sys_getentropy", buf, len)` baik di Tingkat 0 maupun AOT
Tingkat 1 (memvalidasi `0 <= len <= 256` dan `buf` non-null untuk `len > 0`).
Di AOT Tingkat 1, `verum_sys_getentropy` menggunakan entropi OS
target-triple (`getentropy` + `__error` Darwin, syscall sebaris
`SYS_GETRANDOM` Linux langsung yang mencoba ulang `-EINTR`, `ProcessPrng`
Windows, dan `-ENOSYS` pada target yang tidak didukung) tanpa stub isi-nol
dan tanpa libc di luar ABI OS yang terdokumentasi.

CSPRNG OS ini menyemai ulang dari entropi perangkat keras (RDRAND pada x86,
`arch_get_random_*` pada ARM, keacakan PMU, interupsi fisik) dan memenuhi
persyaratan generator bit acak `NIST SP 800-90B`.

### Kapan Anda membutuhkan byte acak {#when-you-need-random-bytes}

Sebagian besar waktu, Anda tidak membutuhkannya — API tingkat tinggi menanganinya:

- `X25519.generate_secret_key()` — menggunakan CSPRNG.
- `ml_kem_keygen(variant)` — menggunakan CSPRNG.
- `ml_dsa_sign(...)` — menggunakan CSPRNG untuk penandatanganan terlindung (hedged signing).

Ketika Anda membutuhkan byte acak mentah secara langsung (misalnya, membuat
nonce untuk protokol kustom), gunakan pembantu di `core.random.secure`:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // bentuk ukuran-tetap
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // bentuk in-place ukuran-dinamis

let salt: List<Byte> = secure_random_bytes(16); // bentuk praktis dengan alokasi
```

Ketiganya adalah fungsi bebas di `core.random.secure`. Gunakan
`List.from_elem(value, n)` untuk membangun daftar dengan panjang `n`, dan
panjang itulah yang diisi oleh `fill_secure` (ia membaca `buf.len()`,
sehingga daftar `with_capacity` dengan panjang nol akan kembali kosong).

Gunakan `fill_secure_array<N>` untuk kunci atau nonce berukuran tetap dan
berikan panjang yang dideklarasikan sebagai `N`. Gunakan `fill_secure` untuk
mengisi daftar yang sudah ada, atau `secure_random_bytes(n)` untuk
mengalokasikan `List<Byte>` baru sebanyak `n` byte acak yang aman.
Pengambilan entropi OS yang gagal menghentikan proses sebelum salah satu
fungsi ini dapat kembali ke pemanggilnya. Oleh karena itu, generator kunci
dan nonce menerbitkan hasilnya hanya setelah semua pengambilan yang
diperlukan berhasil.

### Apa yang TIDAK boleh digunakan {#what-not-to-use}

**Jangan** gunakan `core.random.deterministic` atau PRNG userland lainnya
untuk tujuan kriptografis. Keduanya bersifat deterministik, dapat
direproduksi, dan dioptimalkan untuk kecepatan — sempurna untuk simulasi
dan pengujian, fatal untuk kripto.

Aturan praktis: **jika keluarannya akan digunakan sebagai kunci, nonce, IV,
salt, atau keacakan tanda tangan**, keluaran tersebut harus berasal dari
`core.random.secure` (atau `core.sys.common.random_bytes` untuk pengambilan
entropi OS tingkat rendah yang dapat gagal).

### Kegagalan tidaklah senyap {#failure-is-not-silent}

Permintaan keacakan aman akan berhasil atau proses berhenti. Sengaja tidak
ada fallback PRNG dan tidak ada jalur "upaya terbaik": pemanggil meminta
keacakan aman karena kunci, nonce, salt, atau token sesi bergantung padanya,
dan jawaban yang dapat ditebak lebih buruk daripada tidak ada jawaban sama
sekali — ia gagal secara senyap, lolos setiap pengujian, dan ditemukan oleh
penyerang alih-alih oleh kita.

### Pengodean kabel bytecode dan aritmetika tak bertanda terperiksa {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **Amplop kabel berlolos `0xFF`.** `RandomU64` dan `RandomFloat` dikodekan
  di dalam amplop opcode-diperluas berawalan-panjang yang diloloskan dengan
  `0xFF`, dan dekoder menolak byte operan berlebih di dalam amplop. Opcode
  RNG telanjang tanpa pelolosan versi lama tetap dapat didekodekan hanya
  untuk migrasi dan ditolak sebelum eksekusi hingga dikodekan ulang.
- **Pembagian dan modulo tak bertanda terperiksa.** Di baik interpreter VBC
  maupun penurunan AOT asli, pembagian dan modulo bilangan bulat tak bertanda
  (`UDivI` dan `UModI`) memeriksa tipe operan di seluruh bilangan bulat
  sebaris, bilangan bulat 64-bit berkotak (boxed), dan bilangan bulat
  128-bit. Mencampur bilangan bulat tak bertanda 64-bit sempit dengan operan
  128-bit memperpanjang nol (zero-extends) pola bit 64-bit (mempertahankan
  bit 63 alih-alih memperpanjang tanda), operan non-bilangan bulat
  memunculkan galat ketidakcocokan tipe, dan pembagi nol memunculkan
  pembagian-dengan-nol secara bersih.

## `core.random.deterministic` {#core-random-deterministic}

Generator yang dapat direproduksi (PCG, XorShift128+, SplitMix64) serta
distribusi probabilitas (seragam, normal, eksponensial), ditambah utilitas
pengacakan dan permutasi. Ditulis dalam Verum murni; `RandomKey` membuat
suatu aliran bersifat fungsional dan dapat diparalelkan.

## Lihat juga {#see-also}

- [`core.subtle`](/id/docs/stdlib/subtle) — perbandingan waktu-konstan dan penolan
- [`core.hash`](/id/docs/stdlib/hash) — intisari, dikelompokkan berdasarkan jaminan
