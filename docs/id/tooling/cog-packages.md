---
sidebar_position: 3
title: Paket Cog
description: "Dokumentasi Verum: Paket Cog."
locale: "id"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/id/docs/tooling/cog-packages"
---

# Paket Cog {#cog-packages}

**Cog** adalah unit distribusi paket di Verum. CLI paket menerbitkan
arsip sumber dan metadata ke registri HTTP yang telah dikonfigurasi. Arsip `.vbca`
terkompilasi memiliki [alur kerja prakompilasi](/id/docs/reference/cli-commands#verum-cog-precompile) yang terpisah.

Registri referensi mengimplementasikan autentikasi bearer, penerimaan arsip,
dan catatan rilis yang imutabel. Operator dapat menggunakan penyimpanan sistem berkas bawaan atau memilih PostgreSQL.
Untuk memeriksa cog Anda secara lokal, jalankan `verum package publish --dry-run`.

Interpreter macOS yang dibangun dengan arsip pustaka standar yang lebih lama dapat mengikat
port TCP-nya dan menerima koneksi tanpa mengembalikan respons HTTP. Sebelum
mengunggah paket ke instans yang dihosting sendiri (*self-hosted*), kirimkan permintaan
`GET /api/v1/cogs/publish` tanpa autentikasi. Rute penerbitan yang berfungsi mengembalikan
`405 Method Not Allowed` dengan `Allow: POST`. Langkah ini memeriksa rute HTTP.
Untuk memeriksa persistensi, terbitkan ke registri pengujian, mulai ulang dengan penyimpanan
yang sama, lalu ambil kembali rilis berdasarkan nama dan versi.

Untuk PostgreSQL, terapkan kedua migrasi skema registri secara berurutan, berikan peran
runtime-nya izin `SELECT` dan `INSERT` pada `public.verum_publications`, dan setel
`VERUM_REGISTRY_STORAGE=postgres`. Migrasi proyeksi menolak tabel lama yang sudah terisi;
migrasi ini tidak mengarang metadata rilis yang hilang.

Adaptor menyimpan catatan lengkap beserta nama, versi, dan proyeksi indeksnya
dalam satu penyisipan. Pengulangan yang identik harus cocok dengan byte dan proyeksi aslinya;
konten yang berbeda pada koordinat yang sama mengembalikan konflik. Pemeriksaan tingkat PostgreSQL
menguji penulisan bersamaan, *rollback*, dan pemulihan setelah mulai ulang yang tidak bersih.
Adaptor Verum yang dibangun ulang serta alur kerja lengkap dari penerbitan HTTP hingga pemasangan
masih memerlukan validasi ujung-ke-ujung. Lihat
[konfigurasi registri dan perintah pengujian](https://github.com/verum-lang/registry/blob/main/README.md).

## Mulai cepat {#quick-start}

Urai dan periksa versi paket semantik menggunakan `core.base.semver.SemVer`
yang sesuai dengan string versi yang dideklarasikan di `Verum.toml`:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Mengonfigurasi registri {#configure-a-registry}

Tetapkan URL dasar registri secara eksplisit di berkas `Verum.toml` proyek:

```toml
[registry]
index = "https://registry.example.com"
```

Ganti URL contoh dengan alamat registri Anda. Meskipun bernama `index`,
bidang ini adalah URL dasar: operasi paket menambahkan `/api/v1` dan titik akhirnya.
Jangan sertakan `/api/v1` di dalam `index`.

`verum package publish`, `search`, dan `install` menggunakan pengaturan ini. Manifes
proyek yang tidak valid menyebabkan galat alih-alih memilih registri lain secara diam-diam.
Tanpa pengaturan eksplisit, operasi berbasis manifes maupun tanpa proyek menggunakan
basis bawaan yang sama, yaitu `https://vcogs.io`. Konfigurasikan URL saat menggunakan registri
yang dihosting sendiri. Memilih alamat bawaan tidak menjamin ketersediaan layanan.

[Registri cog lokal](/id/docs/tooling/cog-registry) merupakan katalog manifes
verifikasi yang terpisah, dengan perintah `verum cog-registry` tersendiri.

## Penerbitan {#publishing}

Jalankan perintah berikut dari direktori proyek cog:

```bash
verum package publish --dry-run
verum package publish
```

Uji coba (*dry run*) memvalidasi manifes dan dependensi penerbitan, membuat
arsip sumber, menghitung ringkasan SHA-256-nya, serta memeriksa metadata penerbitan
dan batas ukuran. Uji coba tidak mengunggah ataupun memerlukan token autentikasi.
Arsip sementara dihapus setelah validasi selesai.

Pembuatan arsip memeriksa penyelesaian aliran tar, aliran gzip, dan
pengosongan (*flush*) keluaran akhir. Galat pada salah satu tahap ini menggagalkan perintah sebelum
pengunggahan, termasuk selama uji coba.

Pengunggahan sebenarnya membaca `VERUM_REGISTRY_TOKEN` atau berkas kredensial
(`<config_dir>/verum/credentials`, mencari baris `token = "..."`) dan
mengirimkan permintaan terautentikasi bearer. Sediakan token melalui shell atau
konfigurasi rahasia CI Anda. CLI tidak memiliki subperintah `login`.

Penerbitan dari pohon kerja Git dengan perubahan yang belum di-commit ditolak kecuali
`--allow-dirty` disertakan. Uji coba mengizinkan pohon kerja yang kotor. Kompilasi, pengujian,
linting, dan kompatibilitas dengan rilis sebelumnya merupakan pemeriksaan terpisah;
perintah penerbitan tidak melakukannya.

Klien menerima keberhasilan hanya apabila registri mengembalikan tanda terima JSON yang
nama, versi, dan checksum arsipnya cocok dengan permintaan. Pengalihan (*redirect*) penerbitan
ditolak. Tanda terima yang cocok mengakui byte dan koordinat tersebut; tanda terima ini tidak
mensertifikasi kebenaran sumber ataupun membuktikan penyimpanan yang tahan lama.

### Penerimaan dan rilis imutabel {#admission-and-immutable-releases}

Implementasi penerbitan referensi memeriksa ringkasan arsip, keutuhan aliran gzip
dan tar, batas sumber daya, jalur relatif yang aman, serta kesesuaian antara
`Verum.toml` akar dan metadata sumber yang dikirimkan sebelum menulis rilis.
Jalur arsip harus tetap berbeda setelah pelipatan huruf besar/kecil ASCII (*ASCII case folding*). Sebagai contoh,
`Verum.toml` dan `verum.toml` tidak boleh sama-sama muncul dalam satu arsip. Berkas biasa
dan direktori tidak boleh menempati jalur yang sama, termasuk ketika entri anak
menyiratkan direktori induknya. Registri juga menolak tautan (*link*), aliran yang tidak
lengkap, dan metadata yang tidak cocok.

Satu catatan imutabel menyimpan arsip persisnya, metadata lengkap, penerbit dan otoritas
yang terautentikasi, serta stempel waktu server. Tanda terima keberhasilan mengikuti sinkronisasi
berkas dan direktori. Pengulangan identik oleh penerbit dan otoritas yang sama
mempertahankan catatan dan stempel waktu asli, termasuk setelah rotasi kredensial
atau mulai ulang. Penerbitan valid kedua dengan metadata, byte arsip, penerbit, atau
otoritas yang berbeda pada nama dan versi yang sama menghasilkan konflik.
Catatan tersimpan yang tidak dapat dibaca atau rusak menghasilkan galat; catatan tersebut tidak pernah
diperlakukan sebagai rilis yang tidak ada.

### Arsip sumber {#source-archive}

Perintah paket membuat arsip tar terkompresi gzip yang berisi:

```text
Verum.toml
src/               # berkas dari direktori sumber, jika ada
README.md          # varian README pertama yang tersedia, jika ada
LICENSE            # varian LICENSE pertama yang tersedia, jika ada
```

Entri manifes selalu berupa `Verum.toml`, termasuk untuk proyek yang menggunakan
nama berkas huruf kecil lama. Symlink dan berkas non-reguler di dalam `src/` atau pada
entri akar yang diarsipkan ditolak. Bytecode terkompilasi, dokumentasi API yang dibangkitkan,
dan sertifikat pembuktian tidak dihasilkan oleh perintah ini.

Metadata penerbitan memuat identitas, bidang deskriptif, dependensi,
fitur, dan checksum SHA-256 dari byte arsip persisnya. Batas bawaan
klien adalah 256 KiB metadata terserialisasi dan 64 MiB data arsip.

Penerbitan sumber tidak menerima klaim tanda tangan, pembuktian, profil, IPFS, maupun
artefak turunan. Perintah paket tetap menemukan kunci penandatanganan yang ada secara otomatis;
jika suatu kunci menghasilkan tanda tangan, penerbitan beserta uji cobanya gagal dengan
galat klaim tidak didukung. Penerbitan bertanda tangan memerlukan integrasi lebih lanjut.

## Dependensi {#dependencies}

Entri dalam `[dependencies]` dapat menggunakan persyaratan versi atau deklarasi terperinci:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Metadata penerbitan memproyeksikan tabel `[dependencies]` biasa; tabel dependensi
pengembangan dan build tetap berada di dalam manifes yang diarsipkan. Validasi penerbitan
serta penanganan konsumennya belum terintegrasi. Penerbitan mempertahankan
`features`, `optional`, dan `default-features`, termasuk
daftar kosong eksplisit dan nilai `false`. `default_features` juga diterima di dalam
manifes. Dependensi terperinci yang diterbitkan harus memuat persyaratan versi valid yang
eksplisit; `"*"` eksplisit diperbolehkan, tetapi versi yang hilang merupakan galat.

Periksa [persyaratan penerbitan](/id/docs/reference/verum-toml#version-requirements)
dengan [`parse_cargo`](/id/docs/stdlib/base#version-requirements). Tata bahasa tambahan
dari `parse` menerima ekspresi ekstra. Penguraian saja tidak menyelesaikan atau memasang
dependensi.

Sumber lokal dan Git dapat dideklarasikan untuk pengembangan:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

Format penerbitan sumber tidak dapat merepresentasikan `path`, `git`, `branch`, `tag`,
atau `rev`. Penerbitan menolak dependensi yang memuat salah satunya, bahkan ketika
dependensi tersebut juga menyertakan versi. Ganti sumber pengembangan dengan dependensi registri
secara eksplisit sebelum menerbitkan; tidak ada penulisan ulang jalur-ke-versi secara otomatis.

Bidang dependensi terperinci yang tidak dikenal menjadi galat saat pemuatan manifes. Bidang
seperti `ipfs`, `registry`, `package`, dan `workspace` tidak diterima oleh
skema dependensi CLI.

Mempertahankan deklarasi fitur dalam metadata penerbitan tidak menetapkan
aktivasi fitur secara lengkap di pihak konsumen. Dependensi opsional, fitur bawaan,
dan penyatuan fitur transitif masih memerlukan integrasi ujung-ke-ujung.
Lihat [referensi manifes](/id/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
untuk skema proyek.

## Pencarian dan pemasangan {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Gunakan versi persis dengan `--version`. Meskipun argumennya diurai sebagai
persyaratan versi, perintah ini meneruskan teks yang diberikan ke titik akhir
versi; perintah ini tidak memilih rilis yang cocok dari suatu rentang. Tidak menyertakan flag ini
akan menggunakan titik akhir versi terbaru milik registri.

Pemasangan memperoleh metadata dan arsip dari registri yang dikonfigurasi,
memeriksa checksum arsip, dan memverifikasi tanda tangan jika metadata menyertakannya.
Setelah itu, perintah memperbarui dependensi proyek dan berkas kunci. Singgahan arsip berada di bawah
direktori singgahan sistem operasi, di dalam `verum/cogs`.

Pemasangan satu paket yang diminta tidak menetapkan penutupan dependensi transitif
yang terselesaikan dan terverifikasi. Jalankan build dan pengujian proyek setelah mengubah
dependensinya; pengunduhan yang berhasil saja bukanlah penerimaan build.

## Model kepercayaan {#trust-model}

Perbandingan checksum memastikan kesesuaian dengan metadata yang diambil. Hal ini
tidak secara independen mengautentikasi penerbit. Verifikasi tanda tangan, ketika
metadata menyertakan tanda tangan, terpisah dari penentuan kunci penerbit mana
yang dipercaya. Tidak ada opsi paket yang mewajibkan penerbit tepercaya atau
tingkat verifikasi tertentu.

Sebelum mengunduh arsip, pemasangan meminta laporan kerentanan
dari registri yang dikonfigurasi untuk cog dan versi yang dipilih. Respons HTTP yang gagal,
kegagalan transpor, laporan yang rusak, atau laporan yang menyebutkan cog atau
versi berbeda akan menghentikan pemasangan. Kegagalan ini terjadi sebelum mengunduh atau
menyinggahkan arsip dan sebelum mengubah manifes proyek atau berkas kunci.

Laporan valid yang memuat imbauan keamanan (*advisory*) menghasilkan peringatan dan pemasangan
tetap berlanjut. "No known vulnerabilities" hanya dicetak untuk respons berhasil
dengan laporan kosong yang valid dan cocok. Kalimat tersebut mendeskripsikan laporan registri;
hal ini tidak membuktikan bahwa paket tersebut aman.

Lihat [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
untuk validasi laporan dan
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
untuk urutan pemasangan.

## Manajemen dependensi {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` menerima `--version` (bawaannya `"*"` jika dihilangkan) dan `--dev`
atau `--build` untuk memilih `[dev_dependencies]` atau `[build_dependencies]` alih-alih
`[dependencies]`. `deps remove` menghapus hanya dari tabel yang dipilih ketika
`--dev` atau `--build` diberikan, atau dari ketiga tabel ketika tidak ada flag yang
disertakan. `deps list` mencetak `[dependencies]` dan `[dev_dependencies]` (bukan
`[build_dependencies]`). `deps update` beroperasi pada `[dependencies]` dan
secara opsional menerima satu nama paket. Perintah-perintah ini tidak menyediakan
flag `--require-verification`.

`deps update` memerlukan respons indeks versi yang berhasil. Kegagalan jaringan dan HTTP,
respons yang rusak, serta ketiadaan versi yang cocok dan tidak ditarik (*non-yanked*) merupakan
galat, bukan indikasi bahwa dependensi sudah mutakhir. Pembacaan registri dan
resolusi selesai sebelum perintah menulis manifes atau berkas kunci; kegagalan
pada tahap ini membiarkan kedua berkas tidak berubah.

Klien meminta `GET /api/v1/cogs/{name}/index`, mempertahankan prefiks jalur dasar
yang dikonfigurasi dan mengkodekan nama cog sebagai satu segmen jalur. Klien mensyaratkan
HTTP `200`, identitas paket yang cocok, versi persis yang valid beserta checksum SHA-256,
serta bidang fitur dan pencabutan (*yank*) yang lengkap. Versi atau kunci JSON ganda, respons
parsial, dan pengalihan merupakan galat. Respons lengkap dibatasi hingga 1 MiB
dan 1024 versi; melampaui salah satu batas akan gagal alih-alih mengembalikan himpunan versi
yang terpotong.

Server referensi belum menyediakan titik akhir indeks versi yang dibutuhkan oleh
`deps update`. Menerbitkan rilis imutabel tidak dengan sendirinya memastikan
bahwa pembaruan dependensi tersedia.

## Penerbitan ruang kerja {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Jalankan perintah ini dari akar ruang kerja. Perintah memilih `Verum.toml` terlebih dahulu,
dengan `verum.toml` lama sebagai cadangan ketika berkas kanonis tidak ada. Manifes
kanonis yang tidak valid adalah galat meskipun berkas lama yang valid juga ada.
`workspace add` memvalidasi anggota sebelum menambahkan jalurnya; `workspace remove`
menerima jalur anggota atau nama paket. Keduanya menyimpan perubahan keanggotaan ke dalam
manifes ruang kerja yang dipilih.

`workspace exec` menjalankan perintah yang diberikan secara berurutan di setiap direktori
anggota yang dideklarasikan. Manifes anggota yang hilang atau tidak valid, perintah yang tidak dapat dimulai, atau
keluaran anak bukan nol membuat keseluruhan perintah gagal. Anggota lainnya tetap
dicoba, sehingga pemanggilan yang gagal mungkin telah menyelesaikan pekerjaan di beberapa anggota.

Setiap pemanggilan `package publish` menerapkan pemeriksaan manifes dan dependensinya sendiri.
Perintah ini tidak menulis ulang dependensi anggota atau menyediakan rilis multi-paket
yang atomik.

## Referensi implementasi {#implementation-references}

Pengiriman eksekusi berada di
[`PackageCommands` dan `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
[Penangan paket](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
memiliki tanggung jawab atas pembuatan arsip dan pemasangan;
[proyeksi dependensi penerbitan](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
[pengkodean permintaan](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs),
dan [pemeriksaan tanda terima](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
mendefinisikan batas penerimaan klien.

## Lihat juga {#see-also}

- [Sistem Build](/id/docs/tooling/build-system)
- [Referensi manifes](/id/docs/reference/verum-toml)
- [API pustaka Cog](/id/docs/stdlib/cog)
- [Bytecode VBC](/id/docs/architecture/vbc-bytecode)
