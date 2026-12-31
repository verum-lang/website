---
sidebar_position: 9
title: cog
description: "API pustaka Verum untuk manifes cog (verum.toml), inspeksi arsip .vbca terkompilasi, amplop tanda tangan Ed25519, dan resolusi dependensi PubGrub."
status: partial
status_detail: "Uji kesesuaian interpreter lulus di seluruh core.cog.{manifest,sign,resolve} (penguraian manifes dan round-trip TOML, penandatanganan/verifikasi Ed25519 dan pengakses CogSignature, serta aljabar PubGrub VersionRange/Term/PartialSolution dengan Dependency). Pendekodean penuh .vbca read_header dan perulangan asinkron resolve() pada interpreter tetap dilacak secara terpisah, dan API pustaka ini tetap terpisah dari implementasi Rust milik CLI host."
locale: "id"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/id/docs/stdlib/cog"
---

# `core.cog` — Subsistem perkakas cog {#core-cog-cog-tooling-subsystem}

**Lapisan:** Ring 4 (`language-services`) · **Mount:** `mount core.cog.*;` atau per submodul `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` menyediakan API pustaka pure-Verum untuk mengurai dan memformat
manifes cog, memeriksa arsip bytecode `.vbca` terkompilasi, membuat dan
memverifikasi amplop tanda tangan Ed25519 atas manifes dan arsip sumber,
serta menjalankan pemecah dependensi bergaya PubGrub.

CLI paket host menggunakan implementasi Rust di
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)
dan menerbitkan tarball sumber melalui
[alur kerja paket](../tooling/cog-packages.md). API pustaka ini memiliki
skema dan batas integrasi independen; keberadaannya tidak menyiratkan bahwa
perintah CLI atau layanan registri memanggilnya secara langsung.

## Memilih API cog {#choosing-a-cog-api}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Mengurai, memvalidasi, dan memformat manifes `[cog]` `verum.toml` dalam pure-Verum | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Memeriksa header arsip `.vbca` terkompilasi, tabel modul, dan graf dependensi | `ArchiveHeader`, `ModuleEntry`, pembaca `.vbca` | `core.cog.archive` |
| Menandatangani atau memverifikasi amplop Ed25519 atas digest SHA-256 manifes dan arsip sumber | `CogSignature`, pembantu penandatanganan & verifikasi | `core.cog.sign` |
| Memecahkan kendala versi dengan aljabar rentang PubGrub dan penjelasan konflik | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Membangun, menguji, dan menerbitkan paket dari baris perintah | CLI `verum` host ([alur kerja paket](../tooling/cog-packages.md)) | Toolchain host (`verum_cli`) |

## Mulai cepat {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## Tata letak modul {#module-layout}

| Submodul | Tujuan |
| --- | --- |
| `core.cog` (`mod.vr`) | Ekspor ulang datar dari `manifest`, `archive`, `sign`, dan `resolve` |
| `core.cog.manifest` | Pengurai, validator, dan pemformat TOML/`ConfigValue` `CogManifest` |
| `core.cog.archive` | Inspeksi header `.vbca`, indeks modul, muatan, dan graf dependensi |
| `core.cog.sign` | Amplop tanda tangan Ed25519 atas digest SHA-256 manifes dan arsip sumber |
| `core.cog.resolve` | Pemecah dependensi PubGrub, aljabar himpunan rentang-versi, dan penjelasan konflik |

## Manifes {#manifest}

Tabel identitasnya adalah `[cog]` (bukan `[package]`), dan dependensi berupa
peta dari nama paket ke `DependencySpec`. Tidak ada bidang tingkat atas
`build`, `publish`, atau `workspace`.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### Fungsi dan galat manifes {#manifest-functions-and-errors}

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Mengurai teks TOML melalui `core.configuration.toml` dan mendelegasikan ke `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Mendekode tabel `ConfigValue` yang ada ke `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Memformat `CogManifest` sebagai TOML yang tercetak rapi (komentar tidak dipertahankan) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Menserialisasikan `CogManifest` ke `ConfigValue` (menggunakan bentuk string pendek untuk spesifikasi registri kanonis) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Memeriksa `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` secara eksplisit (`parse_text` tidak menjalankannya otomatis) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Mengembalikan `"application"`, `"systems"`, atau `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Mengurai tag profil (`parse_value` mengebawaankan tag yang hilang atau tak dikenal ke `LanguageProfile.Application`) |

| Varian `ManifestError` | Pemicu |
| --- | --- |
| `InvalidToml(Text)` | Kegagalan sintaksis atau serialisasi TOML |
| `MissingField(Text)` | Tabel atau bidang wajib tidak ada (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Nilai bertipe `ConfigValue` yang salah (`ManifestError` mengimplementasikan `Display` dan `Debug`) |
| `InvalidName(Text)` | Nama cog cacat |
| `InvalidVersion(Text)` | Kegagalan `SemVer.parse` pada `cog.version` |
| `InvalidConstraint(Text)` | `SemVerConstraint` tidak valid pada dependensi |
| `InvalidLanguageProfile(Text)` | Profil bahasa tidak valid |
| `InvalidDependencySource(Text)` | Sumber dependensi cacat |
| `InvalidLicense(Text)` | Ekspresi lisensi SPDX tidak valid |

Catatan tentang semantik penguraian:

- `default_features` diekstrak dari kunci `"default"` di dalam `[features]`.
- Dalam spesifikasi dependensi berbentuk tabel, preseden sumbernya adalah `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- Pustaka membaca `[dev-dependencies]` dan `[build-dependencies]` (bertanda hubung), sedangkan [manifes CLI host](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) menggunakan garis bawah dan menolak bidang registry/workspace per dependensi. Perlakukan keduanya sebagai skema yang berbeda saat menjembatani perkakas.

Sumber: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Format arsip (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Arsip VBCA v1.0 terdiri atas header little-endian 32-byte, muatan modul
tersimpan, dan indeks modul di akhir. Setiap entri indeks menyimpan panjang
nama UTF-8 32-bit dan byte nama, tiga bidang tak bertanda 64-bit (offset
muatan, ukuran tersimpan, hash konten — 8 byte pertama digest BLAKE3 yang
ditafsirkan sebagai `UInt64` little-endian), serta hitungan dependensi 32-bit
diikuti indeks modul 32-bit. Penulis v1.0 lama membiarkan `index_size` bernilai
`0`, yang dalam kasus tersebut indeks membentang hingga EOF.

### Konstanta dan bendera {#constants-and-flags}

| Konstanta | Nilai | Makna |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Versi format mayor yang didukung |
| `ARCHIVE_VERSION_MINOR` | `0` | Versi format minor yang didukung |
| `ARCHIVE_HEADER_SIZE` | `32` | Ukuran header tetap dalam byte |
| `FLAG_IS_STDLIB` | `0x01` | Arsip pustaka standar |
| `FLAG_COMPRESSED` | `0x02` | Muatan membawa pembingkaian kompresi |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Metadata debug disertakan |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Peta sumber disertakan |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Nama bidang rekaman dilucuti |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Nama varian jumlah dilucuti |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Batasan dilucuti |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Rincian protokol dilucuti |

### Tipe dan varian galat {#types-and-error-variants}

| Tipe | Bidang / Metode |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (heksadesimal huruf kecil 64-karakter SHA-256 dari seluruh arsip) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, metode `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Fungsi arsip {#archive-functions}

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Validasi khusus header yang murah (magic, versi, batas jumlah modul) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Memvalidasi indeks penuh (UTF-8, nama duplikat, batas dependensi, batas muatan), menyalin muatan tersimpan, menghitung SHA-256 arsip |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Membaca berkas secara asinkron melalui `core.io.file.read_async` dan mendekode; galat I/O muncul dalam `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Pencarian linear berdasarkan nama modul berkualifikasi lengkap |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Meminjam byte muatan tersimpan (termasuk awalan kompresi jika `FLAG_COMPRESSED` disetel) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Menjumlahkan `data_size` di seluruh entri modul |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Meresolusi dependensi berbasis indeks ke nama modul |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Pengurutan topologis dependensi-lebih-dulu; mengembalikan `Result.Err` yang menyebutkan siklus apa pun |
| Pembantu bendera | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Pemeriksaan bitmask atas `ArchiveHeader.flags` |

Sumber: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) dan [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Penandatanganan Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` mengikat manifes dan arsip sumber bersama dengan satu tanda
tangan Ed25519 atas konkatenasi 64-byte `SHA-256(manifest_canonical_json) ||
SHA-256(source_archive)`. Pemanggil menyediakan representasi JSON kanonis;
`sign_cog` tidak mengkanonikalisasi JSON. Stempel waktu `signed_at` adalah
metadata yang disimpan di dalam amplop dan bukan bagian dari pesan yang
ditandatangani.

### Tipe {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // privat; kunci publik Ed25519 (heksadesimal)
    signature:       Text { self.len() == 128 },  // privat; tanda tangan Ed25519 (heksadesimal)
    manifest_sha256: Text { self.len() == 64 },   // privat; SHA-256 dari JSON manifes kanonis
    source_sha256:   Text { self.len() == 64 },   // privat; SHA-256 dari arsip sumber
    signed_at:       Rfc3339Time,                 // privat
};
```

`CogSignature` juga mengimplementasikan `Clone` dan menyediakan pengakses baca-saja `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text`, dan `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` mengimplementasikan `Display` dan `Debug`.

| Varian `CogSignatureError` | Makna |
| --- | --- |
| `InvalidPublicKey(Text)` | Kunci heksadesimal salah panjang atau bukan heksadesimal valid |
| `InvalidSignature(Text)` | Tanda tangan heksadesimal salah panjang atau bukan heksadesimal valid |
| `InvalidManifestHash(Text)` | Digest manifes cacat |
| `InvalidSourceHash(Text)` | Digest sumber cacat |
| `HashMismatch { public expected, public computed }` | Digest yang dihitung ulang atau dipasok tidak cocok dengan amplop |
| `SignatureFailed(Ed25519Error)` | Galat penandatanganan Ed25519 yang mendasari |
| `VerificationFailed` | Verifikasi kriptografis Ed25519 gagal |
| `EncodingError(Text)` | Galat pengkodean amplop |

### Fungsi {#functions}

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Menghitung kedua digest SHA-256, menandatangani konkatenasi 64-byte-nya, dan mencap `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Menghitung ulang kedua digest secara independen, memeriksa `HashMismatch`, mendekode kunci/tanda tangan heksadesimal, dan menjalankan verifikasi Ed25519 ketat |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Memverifikasi amplop terhadap digest 32-byte yang dipasok pemanggil tanpa meng-hash ulang byte masukan |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Mengembalikan muatan digest tergabung tepat 64-byte yang ditandatangani oleh `sign_cog` |

Pemanggil harus memeriksa kepercayaan penerbit secara independen dengan
membandingkan `sig.public_key()` terhadap kunci penerbit yang disematkan atau
tepercaya bersama verifikasi kriptografis. Amplop pustaka ini berbeda dari
[protokol publikasi sumber](../tooling/cog-packages.md#source-archive).

Sumber: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Resolusi dependensi (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` mengimplementasikan pemecah batasan PubGrub asinkron:
aljabar himpunan rentang-versi kanonis, suku positif/negatif, derivasi
ketidakcocokan berbasis konflik dengan *backjumping*, dan penjelasan konflik
terstruktur.

### Tipe inti dan protokol {#core-types-and-protocol}

| Tipe | Bentuk / Varian | Peran |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Pengidentifikasi paket opak (polos atau `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Titik ujung interval |
| `Interval` | `{ lo: Bound, hi: Bound }` | Satu interval versi yang berdampingan |
| `VersionRange` | `{ public intervals: List<Interval> }` | Daftar terurut kanonis dari interval yang saling lepas dan tidak bersebelahan |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(bidang privat)* | Batasan positif (harus berada di `range`) atau negatif (harus di luar `range`) |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(bidang varian privat)* | Simpul pohon derivasi untuk penjelasan konflik yang dapat dibaca manusia |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(bidang privat)* | Klausa konflik (konjungsi suku yang tidak dapat berlaku bersamaan) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(bidang varian privat)* | Entri dalam tumpukan solusi parsial |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(bidang privat)* | Catatan berjalan atas keputusan pemecah dan derivasi propagasi unit |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, konstruktor `Dependency.new(package, constraint)`) | Satu sisi dependensi yang dikembalikan oleh penyedia |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Respons penyedia untuk `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Kegagalan penyedia yang dimunculkan di dalam `ResolveError.Provider` |
| `DependencyProvider` | Protokol: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, bawaan `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), bawaan `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (tertinggi yang diizinkan) | Batas antara logika pemecah murni dan indeks/tembolok paket |
| `Lockfile` | Pengakses `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Peta paket-ke-versi transitif yang terselesaikan (tidak termasuk akar) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Graf dependensi tak terpenuhi atau kegagalan penyedia |

### Aljabar dan fungsi pemecah {#algebra-and-solver-functions}

| Kelompok | Fungsi |
| --- | --- |
| Konstruktor rentang | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Predikat & op rentang | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Suku | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Ketidakcocokan | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Solusi parsial | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Pemecah tingkat-atas | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` menerima katalog penyedia
berdasarkan nilai (daftar tak terurut dan duplikat dinormalisasi) dan
menghasilkan satu interval tunggal per preseden berbeda yang diterima oleh
`matches_default`, mempertahankan aturan prarilis per cabang.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` hanya membawa nama paket dan `VersionRange`: penyatuan fitur dan
penyaringan dev-dependensi harus diterapkan oleh pemanggil sebelum
menghasilkan sisi, dan `Lockfile` tidak mengambil atau memverifikasi byte
arsip.

Sumber: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status {#status}

| Submodul | Status | Suite kesesuaian |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (ekspor ulang payung dari submodul terverifikasi) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) dan [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — konstanta format biner, bendera, dan `IoFailure`/`io_error_kind` tercakup; pendekodean penuh `.vbca` `read_header` di bawah interpreter dilacak secara terpisah |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution`, dan `Dependency` tercakup; perulangan asinkron `resolve()` di bawah interpreter dilacak secara terpisah |

## Batas integrasi {#integration-boundaries}

Gunakan [referensi manifes host](../reference/verum-toml.md) dan
[perintah paket](../tooling/cog-packages.md) saat mengoperasikan CLI `verum`.
Gunakan `core.cog` saat membangun perkakas, registri, atau validator
native-Verum. Lulusnya pemeriksaan unit pada satu pengurai, pembaca arsip,
pembantu tanda tangan, atau pemecah tidak menetapkan alur kerja publikasi,
pemasangan, dan build ujung-ke-ujung.

## Lihat juga {#see-also}

- [Referensi manifes Cog (`verum.toml`)](../reference/verum-toml.md) — skema manifes CLI host.
- [Paket Cog](../tooling/cog-packages.md) — alur kerja publikasi dan pemasangan CLI.
- [`core.configuration`](./configuration.md) — `ConfigValue` dan adaptor TOML yang digunakan oleh `core.cog.manifest`.
- [`core.security`](./security.md) — primitif Ed25519 yang digunakan oleh `core.cog.sign`.
- [`core.hash`](./hash.md) — hashing SHA-256 yang digunakan oleh `core.cog.archive` dan `core.cog.sign`.
