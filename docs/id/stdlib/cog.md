---
sidebar_position: 9
title: cog
description: "API pustaka Verum untuk manifes, inspeksi arsip terkompilasi, tanda tangan, dan resolusi dependensi."
status: regression-only
locale: "id"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/id/docs/stdlib/cog"
---

# `core.cog` — Subsistem perkakas cog {#core-cog-cog-tooling-subsystem}

`core.cog` menyediakan API pustaka Verum untuk mengurai manifes, memeriksa
arsip `.vbca` terkompilasi, menandatangani bita manifes dan sumber, serta menyelesaikan dependensi.

CLI paket host menggunakan implementasi Rust di
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Ia menerbitkan tarball sumber melalui
[alur kerja paket](/id/docs/tooling/cog-packages). API pustaka ini memiliki skema dan
batas integrasi terpisah; keberadaannya tidak membuktikan bahwa perintah CLI
atau layanan registri menggunakannya.

## Tata letak {#layout}

| Berkas | Isinya |
|---|---|
| `mod.vr` | ekspor ulang |
| `manifest.vr` | pengurai dan pemformat `CogManifest` |
| `archive.vr` | inspeksi header, indeks modul, dan muatan `.vbca` |
| `sign.vr` | tanda tangan Ed25519 atas hash manifes dan sumber |
| `resolve.vr` | resolusi dependensi bergaya Pubgrub |

## Manifes {#manifest}

Tabel identitasnya adalah `[cog]`, bukan `[package]`, dan dependensi adalah
PETA dari nama ke spesifikasi alih-alih daftar yang membawa namanya sendiri. Tidak
ada bidang `build`, `publish`, atau `workspace`.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // tabel `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // `[meta]` bentuk bebas
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // ekspresi SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // mis. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Namanya adalah KUNCI PETA, sehingga spesifikasinya tidak mengulanginya, dan
// kendala versi bersifat opsional karena sumber path/git/workspace
// membawa versinya secara implisit.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` mengurai TOML menjadi `Result<CogManifest, ManifestError>`;
`parse_value(&value)` menerima `ConfigValue` yang ada. `format_text(&manifest)`
mengembalikan `Result<Text, ManifestError>`, dan `format_value(&manifest)` menghasilkan
`ConfigValue`. Bidang wajib yang hilang mengembalikan `ManifestError.MissingField`.
`default_features` diisi dari kunci `"default"` di dalam `[features]`,
nilai `[language].profile` yang dihilangkan atau tidak dikenali secara bawaan menjadi
`LanguageProfile.Application`, dan `is_valid_cog_name(&name)` memeriksa sintaks
`CogName` secara eksplisit (`parse_text` tidak menjalankannya pada nama yang diurai).

Pustaka membaca `[dev-dependencies]` dan `[build-dependencies]`, sementara
[manifes CLI host](/id/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
menggunakan garis bawah. Pustaka ini juga merepresentasikan sumber registri dan
ruang kerja per-dependensi yang ditolak oleh pengurai dependensi CLI. Perlakukan keduanya sebagai
skema terpisah saat membangun perkakas; konversi di antara keduanya memerlukan validasi
eksplisit pada setiap bidang.

Sumber: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Format arsip (`.vbca`) {#archive-format-vbca}

Header 32-bita little-endian berisi angka ajaib `VBCA`, versi mayor dan
minor, bendera, jumlah modul, offset indeks, dan ukuran indeks. Versi 1.0 menyimpan
muatan modul di antara header dan indeks. Penulis 1.0 yang lebih lama membiarkan
ukuran indeks bernilai nol. Pembaca dapat menentukan rentangnya dari panjang berkas.

Setiap entri indeks berisi nama UTF-8 yang diawali dengan panjang bita 32-bit-nya,
tiga bidang 64-bit tak-bertanda (offset muatan, ukuran tersimpan, dan hash konten),
serta jumlah dependensi 32-bit diikuti indeks modul 32-bit.
Penulis menghitung hash modul dari delapan bita digest BLAKE3 pertama
dari modul asli, yang ditafsirkan sebagai `UInt64` little-endian.

| Bendera header | Nilai |
| --- | --- |
| Pustaka standar | 0x01 |
| Muatan terkompresi | 0x02 |
| Informasi debug | 0x04 |
| Peta sumber | 0x08 |
| Nama bidang dilucuti | 0x10 |
| Nama varian dilucuti | 0x20 |
| Kendala dilucuti | 0x40 |
| Detail protokol dilucuti | 0x80 |

`read_header(&bytes)` mengembalikan `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` memvalidasi indeks, termasuk nama UTF-8,
nama duplikat, indeks dependensi, dan batas muatan, lalu mengembalikan
`Result<CogArchive, ArchiveError>`. `CogArchive` yang dihasilkan mengekspos
`header()` dan `sha256()`, yakni SHA-256 heksadesimal huruf kecil dari seluruh masukan.
`find_module` mengembalikan `Maybe<&ModuleEntry>`, dan `module_bytes` mengembalikan
`Maybe<&List<Byte>>` yang meminjam bita tersimpannya, termasuk awalan kompresi
dalam arsip terkompresi. `total_payload_size` menjumlahkan ukuran tersimpan.
Pembantu bendera header `is_stdlib`, `is_compressed`, `has_debug_info`,
`has_source_map`, dan `is_stripped` memeriksa `ArchiveHeader.flags`.

`dependency_graph` memetakan nama modul ke nama dependensinya.
`topological_order` mengembalikan `Result<List<Text>, Text>` dalam urutan dependensi-pertama
dan melaporkan siklus. `read_archive(&path)` yang asinkron membaca melalui
`core.io.file.read_async`. Galat berkas membawa `StreamError` aslinya dalam
`ArchiveError.IoFailure`, sehingga pemanggil dapat memeriksa `kind()`-nya.

[Pembaca Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
dan [penulis arsip](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Penandatanganan Ed25519 {#ed25519-signing}

Modul penandatanganan menerima bita JSON manifes kanonis dan bita arsip
sumber secara terpisah:

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` membawa `public_key`, `signature`, `manifest_sha256`,
`source_sha256`, dan `signed_at`. Pesan yang ditandatangani adalah penggabungan
dua digest SHA-256 mentah, dengan digest manifes terlebih dahulu. Pemanggil memasok
representasi JSON kanonis; fungsi penandatanganan tidak mengkanonikalisasi JSON.
Stempel waktu dicatat dalam amplop dan bukan bagian dari pesan yang ditandatangani.

`verify_cog` menghitung ulang kedua digest, membandingkannya dengan amplop, dan memeriksa
tanda tangan menggunakan kunci publiknya. Pemanggil harus memastikan secara terpisah bahwa
kunci ini milik penerbit yang berwenang.
`verify_cog_precomputed_hashes` menerima dua digest `&[Byte; 32]` yang sudah ada dan
melewati penghitungan hash bita masukan; pemanggil memiliki tanggung jawab atas asal-usul digest tersebut.
`signing_message` menghitung dan mengembalikan muatan digest gabungan 64-bita
yang ditandatangani oleh `sign_cog`.

Tanda tangan pustaka ini tidak diterima oleh
[protokol publikasi sumber](/id/docs/tooling/cog-packages#source-archive).

Sumber: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Resolusi dependensi {#dependency-resolution}

Resolusi bersifat asinkron dan memperoleh informasi paket dari
`DependencyProvider`:

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

Penyedia mengimplementasikan `list_versions` dan `get_dependencies`. Penyedia juga dapat
mengendalikan prioritas paket dan pilihan versi. Pemecah menggunakan rentang versi,
propagasi kendala, dan penjelasan konflik untuk memilih versi konkret.
Pemecah tidak mengambil atau mengautentikasi bita arsip.

`range_from_constraint(&requirement, available)` mengambil katalog penyedia berdasarkan nilai. Fungsi ini mengembalikan satu interval tunggal untuk setiap preseden versi berbeda yang diterima oleh `matches_default`. Katalog dapat tidak terurut dan berisi duplikat. Untuk persyaratan seperti `1.2.*`, katalog yang hanya berisi `1.2.1` dan `1.2.3` menghasilkan kedua titik tersebut. Rilis berikutnya dari `1.2.2` menjadi dapat dipilih ketika pemanggil mengevaluasi persyaratan terhadap katalog yang diperbarui. Admisi prarilis mengikuti setiap alternatif dalam persyaratan terurai.

Rekaman `Dependency`-nya hanya berisi paket dan rentang versi. Aktivasi
fitur dan kebijakan dependensi-pengembangan harus ditangani sebelum menghasilkan
sisi tersebut; keduanya tidak direpresentasikan dalam `Lockfile` yang dikembalikan. Nilai pustaka
ini juga berbeda dari skema berkas-kunci pada diska milik CLI host.

Sumber: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status {#status}

| Berkas | Status |
|---|---|
| `mod.vr` | **belum didokumentasikan** — ekspor ulang — belum ada rangkaian kesesuaian |
| `manifest.vr` | **hanya regresi** — penguraian dan pemformatan manifes — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **belum terverifikasi** — pembacaan arsip — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **belum terverifikasi** — tanda tangan + verifikasi Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **belum terverifikasi** — resolusi berbasis penyedia; kebijakan fitur dan sisi-pengembangan merupakan tanggung jawab pemanggil — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Batasan integrasi {#integration-boundaries}

Gunakan [referensi manifes host](/id/docs/reference/verum-toml) dan
[perintah paket](/id/docs/tooling/cog-packages) saat bekerja dengan CLI.
Gunakan tipe dan deklarasi sumber pustaka ini saat mengimplementasikan perkakas Verum.
Pengurai, pembaca arsip, pemecah, atau pembantu tanda tangan yang lulus pemeriksaannya sendiri
tidak membuktikan alur kerja publikasi, pemasangan, dan pembangunan yang lengkap.
