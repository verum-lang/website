---
sidebar_position: 1
title: Pengenalan
description: Jelajahi platform bahasa Verum — bahasa, eksekusi, pustaka, perkakas, dan verifikasi — lalu pilih titik awal Anda.
slug: "/id/docs/intro"
locale: "id"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Platform bahasa Verum {#the-verum-language-platform}

**Verum menyatukan bahasa pemrograman sistem, mesin eksekusi, pustaka
standar, perkakas pengembang, dan infrastruktur verifikasi ke dalam satu
platform.** Pertanyaan desain utamanya adalah bagaimana membuat tipe,
memori, dependensi, kontrak, dan arsitektur saling bekerja sama
sepanjang siklus hidup program.

Anda dapat memulai dengan fungsi biasa, rekaman, dan pencocokan pola.
Penyempurnaan menyatakan batasan pada nilai; konteks menamai dependensi;
kontrak dan bukti memungkinkan Anda menyatakan serta memeriksa properti
yang lebih kuat. Ambisi platform ini adalah menghubungkan lapisan-lapisan
tersebut secara cukup erat sehingga setiap klaim tentang suatu sistem
dapat ditelusuri baik ke implementasinya maupun ke validasinya.

## Verum dalam 30 detik {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Simpan kode ini sebagai `order.vr` lalu jalankan
`verum run --interp order.vr` (`--interp` adalah bentuk singkat untuk
`--tier interpret`, mencetak `Order 1 paid: 42`) atau
`verum verify order.vr` untuk menuntaskan tipe penyempurnaan `Positive`
secara statis. Satu bentuk `type ... is` yang terpadu mencakup tipe
penyempurnaan, rekaman, dan tipe jumlah; `implement` melekatkan metode;
`match` memeriksa kelengkapan kasus; `print(f"...")` memformat dan
menulis keluaran tanpa sintaks makro.

## Pilih titik awal {#choose-a-starting-point}

| Tujuan Anda | Mulai di sini | Lanjutkan dengan |
|-------------|---------------|------------------|
| Berasal dari Rust, TypeScript, Go, atau C++ | [Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model) | [Panduan migrasi](/id/docs/migrating/from-rust) |
| Menjalankan program | [Instalasi](/id/docs/getting-started/installation) | [Satu jam pertama Anda](/id/docs/getting-started/first-hour) |
| Mempelajari sintaks | [Tur bahasa](/id/docs/getting-started/tour) | [Referensi bahasa](/id/docs/language/overview) |
| Membangun aplikasi | [Struktur proyek](/id/docs/getting-started/project-structure) | [Pustaka standar](/id/docs/stdlib/overview) |
| Menambahkan pemeriksaan kebenaran | [Tipe penyempurnaan](/id/docs/language/refinement-types) | [Kontrak](/id/docs/verification/contracts) |
| Memahami eksekusi | [Tingkat runtime](/id/docs/architecture/runtime-tiers) | [Alur kompilasi](/id/docs/architecture/compilation-pipeline) |
| Menyelidiki diagnostik | [Diagnostik](/id/docs/reference/diagnostics) | [Referensi CLI](/id/docs/reference/cli-commands) |

## Bagaimana lapisan-lapisannya saling terhubung {#how-the-layers-fit-together}

### Bahasa dan data {#language-and-data}

Rekaman, tipe jumlah, dan pencocokan menyeluruh memodelkan domain Anda.
Protokol dan generik menyatakan perilaku yang dapat digunakan kembali.
`List`, `Map`, `Set`, dan `Text` menyediakan kosakata koleksi bersama,
sementara `Result` dan `Maybe` merepresentasikan operasi yang dapat
gagal dan nilai opsional.

Mulailah dengan [tipe](/id/docs/language/types), lalu jelajahi
[protokol](/id/docs/language/protocols) dan
[generik](/id/docs/language/generics). Nama tipe berkualifikasi
mengidentifikasi modul yang memiliki deklarasi; dua rekaman dengan
bidang yang identik tetap dapat menjadi tipe yang berbeda.

### Eksekusi dan memori {#execution-and-memory}

Kompilator menurunkan kode sumber ke bytecode Verum (VBC). Interpreter
mengeksekusi bytecode tersebut secara langsung, sementara LLVM AOT
mengompilasinya menjadi program natif. Gunakan mode eksplisit saat
membandingkan perilaku:

```bash
verum run --tier interpret events.vr   # bentuk singkat: verum run --interp events.vr
verum run --tier aot events.vr         # bentuk singkat: verum run --aot events.vr
```

`--interp` dan `--aot` adalah bentuk singkat untuk `--tier interpret`
dan `--tier aot`. Kedua mode tersebut berbagi bahasa dan representasi
perantara yang sama, tetapi cakupan implementasinya harus dievaluasi
sesuai beban kerja yang Anda gunakan.
[Panduan runtime](/id/docs/architecture/runtime-tiers) menjelaskan pemilihan
mode dan batasannya.

Kualifikasi referensi menjelaskan kebijakan akses dan pemeriksaan.
Kualifikasi ini terpisah dari mode eksekusi serta dari kepemilikan atau
pembersihan sumber daya. Baca [panduan referensi](/id/docs/language/references)
sebelum mengandalkan kualifikasi referensi untuk menyatakan jaminan masa
hidup.

### Dependensi, konkurensi, dan pustaka {#dependencies-concurrency-and-libraries}

Klausa `using [...]` pada sebuah fungsi menyebutkan konteks yang
dibutuhkannya. Hal ini menjadikan dependensi seperti pencatatan log dan
jam sebagai bagian dari antarmukanya. Lihat
[sistem konteks](/id/docs/language/context-system).

API asinkron juga memiliki kontrak eksekusi. Pada implementasi saat
ini, memanggil fungsi asinkron langsung menjalankan tubuhnya secara
*eager*; jangan berasumsi bahwa meneruskan hasil yang sudah dihitung ke
pembungkus batas waktu (*timeout*) atau pembatalan membuat operasi
aslinya dapat diinterupsi.
[Panduan asinkron](/id/docs/language/async-concurrency) menjelaskan
batasan operasi tersebut.

[Pustaka standar](/id/docs/stdlib/overview) mencakup koleksi dasar, I/O,
konkurensi, dan modul aplikasi. Gunakan referensi dan status
terdokumentasi masing-masing modul untuk menilai API dan jalur yang
didukung.

### Kontrak, bukti, dan arsitektur {#contracts-proofs-and-architecture}

Tipe penyempurnaan menempatkan predikat pada tipe. Kontrak menyatakan
prasyarat dan pascakondisi. Pengaturan verifikasi menentukan apakah
suatu kewajiban diperiksa saat eksekusi, dituntaskan secara statis, atau
disertai sertifikat. Pemeriksaan saat runtime memiliki biaya runtime;
jaminan bukti bergantung pada properti, konstruksi yang didukung, dan
asumsi yang dinyatakan.

Baca [kontrak](/id/docs/verification/contracts) untuk properti tingkat
aplikasi, [bukti](/id/docs/verification/proofs) untuk pekerjaan
pembuktian eksplisit, dan
[kernel tepercaya](/id/docs/architecture/trusted-kernel) untuk batasan
pemeriksaan. Verifikasi suatu properti tidak dengan sendirinya
mensertifikasi kompilator, pustaka, atau lingkungan penerapan.

[Arsitektur sebagai tipe](/id/docs/architecture-types) memperluas gagasan
yang sama ke kapabilitas, dependensi, dan invarian batas. Klaim
arsitektural beserta status siklus hidupnya menjadikan struktur yang
dimaksudkan dapat diperiksa.

### Perkakas dan siklus pengembangan {#tools-and-the-development-loop}

CLI menyatukan kompilasi dan eksekusi bersama perintah untuk pemformatan,
pengujian, dan analisis. Untuk ruang kerja lokal terintegrasi dengan
editor, tampilan arsitektur sumber, dan hasil eksekusi yang terikat pada
sumber, luncurkan **Verum Studio** dengan `verum studio .` (lihat
[Ikhtisar Studio](/id/studio) dan
[Manual Studio](/id/docs/tooling/studio)). Integrasi editor menggunakan
server bahasa. Mulailah dengan [perkakas CLI](/id/docs/tooling/cli),
[dukungan editor](/id/docs/tooling/lsp), atau
[referensi perintah](/id/docs/reference/cli-commands).

## Implementasi saat ini {#current-implementation}

**Keterbatasan yang diketahui:** cakupan interpreter dan AOT natif tidak
saling menggantikan. Penghancuran sumber daya natif serta beberapa
kombinasi tipe generik impor dan tipe yang dapat dipanggil masih
memiliki celah kebenaran yang terbuka. Keberadaan suatu API, pemeriksaan
tipe yang berhasil, atau eksekusi interpreter yang lolos tidak
memastikan bahwa program yang sama siap untuk penerapan natif.
Konsultasikan [panduan eksekusi](/id/docs/architecture/runtime-tiers)
dan [referensi](/id/docs/language/references) untuk kontrak yang
terdampak.

Untuk evaluasi konkret, catat versi toolchain, target, mode eksekusi,
dan pengaturannya; ujilah jalur keberhasilan dan kegagalan program dalam
konfigurasi tersebut. Periksa keluaran yang dapat diamati dan perilaku
sumber daya selain status keluar proses. Simpan pemeriksaan tersebut
bersama aplikasi agar perubahan pada toolchain dapat dievaluasi terhadap
persyaratan yang sama.

Keandalan tingkat industri adalah tujuan rekayasa platform ini. Kesiapan
adalah properti dari konfigurasi yang didukung dan beban kerja yang telah
divalidasi, dengan batasan yang eksplisit serta bukti di balik jaminan
yang Anda andalkan.
