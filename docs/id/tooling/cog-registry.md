---
sidebar_position: 21
title: Registri manifes cog lokal
description: "Dokumentasi Verum: Registri manifes cog lokal."
locale: "id"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/id/docs/tooling/cog-registry"
---

# Registri manifes cog lokal {#local-cog-manifest-registry}

`verum cog-registry` menyimpan dan mencari manifes JSON untuk konten matematika
terverifikasi di direktori lokal. Setiap manifes mendeskripsikan sebuah cog, dependensi
yang dideklarasikan, amplop reproduktibilitas, atestasi, dan tag penemuan.

Untuk menerbitkan paket sumber ke registri jaringan dan mengelola dependensi
proyek, gunakan [perintah paket cog](/id/docs/tooling/cog-packages).
Katalog manifes lokal memiliki format JSON dan penyimpanannya sendiri. Alat ini tidak
mengunggah arsip sumber, memasang dependensi, atau memverifikasi penutupan dependensi.

## Mulai cepat {#quick-start}

Bandingkan versi cog yang diterbitkan menggunakan urutan `core.base.semver.SemVer`
untuk memverifikasi kompatibilitas di seluruh peningkatan minor:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## Apa yang diverifikasi perintah {#what-the-commands-verify}

`publish` dan `verify` memeriksa bahwa hash rantai yang tercatat pada amplop dapat
dihitung ulang dari ketiga string hash komponennya. Keduanya tidak menghitung ulang
hash komponen tersebut dari berkas sumber, lingkungan build, atau artefak terkompilasi.
Oleh karena itu, amplop yang konsisten menetapkan hubungan internal di antara
nilai-nilai yang tersimpan, tanpa menetapkan reproduktibilitas atau kebenaran matematis.

Atestasi disimpan sebagai metadata sesuai yang diberikan. CLI dapat melaporkan atau menyaring berdasarkan
jenis atestasi, tetapi tidak mengautentikasi penanda tangan, memverifikasi tanda tangan Ed25519,
menjalankan pemeriksaan bukti, atau memutar ulang sertifikat. Sebuah manifes tanpa atestasi dapat
lolos baik `publish` maupun `verify`.

## Perintah dan penyimpanan {#commands-and-storage}

Semua subperintah menerima `--output plain|json|markdown`; bawaannya adalah `plain`.
Berikut ini adalah sintaks perintah, dengan argumen opsional di dalam tanda kurung siku:

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` memilih direktori sistem berkas. Tanpanya, CLI mencari di direktori saat ini
dan leluhurnya untuk menemukan `Verum.toml`, dengan menerima `verum.toml` lama, lalu
menggunakan `<project>/target/.verum_cache/cog-registry`. Di luar proyek, berikan
akar secara eksplisit. Membuka suatu akar akan membuat direktori tersebut jika belum ada,
termasuk untuk perintah pencarian dan cermin (*mirror*).

`--registry-id` secara bawaan bernilai `local`. Opsi ini melabeli registri lokal; tidak
memilih layanan jaringan, mengautentikasi penerbit, atau mengubah jalur penyimpanan.
Manifes disimpan di bawah `<root>/<sanitized-name>/<version>.json`, di mana
karakter di luar alfanumerik ASCII, `.`, `-`, dan `_` diganti dengan `_`.

`--version` menerima `major.minor.patch` dengan sufiks `-prerelease` tidak kosong
secara opsional. Ketiga komponen numeriknya harus muat dalam bilangan bulat tak bertanda 32-bit. Perintah-perintah
ini menerima versi persis, bukan rentang versi dependensi.

### `publish` {#publish}

Membaca berkas JSON `CogManifest` dan menyimpannya di bawah akar yang dipilih:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

Perintah menolak amplop yang tidak konsisten. Jika manifes yang sudah ada ditemukan
pada jalur penyimpanan yang sama, hash rantai yang berbeda menghasilkan `VersionConflict` dan
keluaran bukan nol. Hash rantai yang sama diterima sebagai *no-op*: manifes yang tersimpan
dibiarkan tidak berubah, termasuk deskripsi, tag, dan atestasinya.

Perbandingan ini menyangkut hash amplop yang tercatat. Perintah tidak membandingkan arsip
sumber atau menghitung hash seluruh manifes, dan berkas JSON tetap berupa berkas biasa yang
dapat disunting di disk. Penerbitan tidak menyelesaikan atau memvalidasi dependensi yang dideklarasikan.

### `lookup` {#lookup}

Membaca manifes pada nama dan versi persis:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Entri yang hilang, berkas yang tidak dapat dibaca, atau JSON tidak valid menghasilkan keluaran bukan nol.
Keluaran JSON yang berhasil berupa hasil pencarian dengan `"kind": "Found"` dan sebuah
`"manifest"` bersarang, bukan manifes polos yang cocok untuk `publish --manifest`.
Pencarian langsung ini tidak mewajibkan amplop yang valid atau memeriksa apakah nama dan
versi yang tersimpan cocok dengan jalur yang diminta.

### `search` {#search}

Menggabungkan salah satu atau beberapa penyaring opsional. Setiap penyaring yang diberikan harus cocok:

| Opsi | Kecocokan |
|---|---|
| `--name` | Substring peka huruf besar/kecil dari nama manifes |
| `--paper-doi` | Entri persis dalam `tags.paper_doi` |
| `--framework` | Entri persis dalam `tags.framework_lineage` |
| `--theorem` | Entri persis dalam `tags.theorem_catalogue` |
| `--require-attestation` | Keberadaan jenis atestasi yang ditentukan |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Tanpa penyaring, pencarian mencantumkan semua manifes yang dapat dibacanya. Entri yang tidak dapat
dibaca atau rusak dilewati. Pencarian adalah operasi penemuan: kecocokan tidak menetapkan
validitas amplop ataupun kebenaran suatu atestasi.

### `verify` {#verify}

Menghitung ulang hash rantai dan melaporkan jenis atestasi mana yang ada:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Perintah gagal jika pencarian gagal atau amplop tidak konsisten. Atestasi yang tidak ada
tidak membuatnya gagal. Nilai `attestations` pada JSON adalah boolean keberadaan,
bukan hasil verifikasi tanda tangan atau pemeriksaan bukti.

### `consensus` {#consensus}

Membandingkan hash rantai yang tercatat di berbagai akar direktori lokal. Berikan setidaknya satu
`--mirror`; masing-masing berupa jalur sistem berkas, bukan URL:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

CLI menggunakan kebijakan bawaan pustaka, yang hanya membandingkan manifes yang dikembalikan
sebagai `Found`. Hasilnya memiliki batas-batas berikut:

| Hasil pencarian cermin | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Semua manifes yang ditemukan membawa hash rantai yang sama | `true` | Hash tersebut |
| Manifes yang ditemukan membawa hash rantai yang berbeda | `false` | `null` |
| Tidak ada manifes yang ditemukan | `true` | `null` |

`NotFound` dan galat pencarian per cermin tidak memutus kesepakatan di antara manifes
yang ditemukan. Akar yang tidak dapat dibuka menggagalkan perintah sebelum perbandingan.
Perintah mengembalikan keluaran bukan nol saat `consensus` bernilai false, namun pencarian yang
semuanya hilang pun dapat keluar dengan sukses. Periksa `per_mirror` dan wajibkan hasil
`Found` yang diharapkan sebelum memperlakukan keluaran sebagai bukti ketersediaan.

Perbandingan tidak memeriksa validitas amplop, identitas nama/versi yang tersimpan,
tanda tangan, atau jumlah minimum cermin yang berhasil. Hash yang cocok saja
tidak membuktikan bahwa setiap cermin memiliki paket tersebut atau bahwa kontennya tepercaya.
Tidak ada flag CLI untuk kuorum atau kunci penerbit tepercaya.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Membuat sampel dalam memori dan mencetak hasil pencariannya. Tidak ada yang ditulis ke akar
registri lokal. Sampel menggunakan konten sintetis dan data atestasi
penampung (*placeholder*); ini adalah demonstrasi metadata. Seperti pada `lookup`, JSON membungkus manifes
di dalam hasil `Found`.

## Amplop reproduktibilitas {#reproducibility-envelope}

Penghasil menyediakan byte yang direpresentasikan oleh `input_hash`, `build_env_hash`,
dan `output_hash`. Bidang-bidang ini dimaksudkan untuk mendeskripsikan masukan, lingkungan
build, dan keluaran secara berurutan. Fungsi pembantu `CogReproEnvelope::compute` milik pustaka
menghitung hash setiap urutan byte yang diberikan dengan BLAKE3 dan mengkodekan hasilnya sebagai
heksadesimal huruf kecil. Fungsi ini tidak menemukan berkas atau menyusun catatan rantai alat.

Hash rantai dihitung di atas string komponen UTF-8 dengan pemisah baris baru
dan tanpa baris baru di akhir:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

Pemeriksaan amplop CLI menerapkan rumus ini pada string di dalam manifes.
Pemeriksaan tidak memvalidasi format heksadesimalnya secara terpisah atau menghitung ulang
byte dasarnya. Bidang manifes lainnya, termasuk dependensi dan atestasi,
tidak disertakan secara langsung dalam rumus ini.

## Manifes JSON {#manifest-json}

Berikut adalah struktur manifes, dengan penampung hash dan tanda tangan ilustratif.
Gantikan dengan nilai yang dihasilkan untuk konten Anda sebelum menggunakan berkas dengan
`publish`.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

Stempel waktu berupa detik Unix yang diberikan dalam manifes. Batasan dependensi adalah
string yang tersimpan; tidak ada perintah dalam keluarga ini yang menyelesaikannya, menelusuri dependensi,
atau memeriksa penutupan dependensi.

### Jenis atestasi {#attestation-kinds}

Nama jenis yang diterima mendeskripsikan bukti yang dideklarasikan oleh penerbit:

| Jenis | Kategori bukti yang dideklarasikan |
|---|---|
| `verified_ci` | Verifikasi di CI |
| `honesty` | Audit kejujuran pembuktian (*proof-honesty*) |
| `coord` | Konsistensi anotasi verifikasi/kerangka kerja |
| `cross_format` | Verifikasi lintas format atau pemeriksaan ekspor |
| `framework_soundness` | Audit kesahihan kerangka kerja |

Jenis, label penanda tangan, tanda tangan, dan stempel waktu adalah nilai yang tersimpan. Menerbitkan
salah satu catatan ini tidak mengeksekusi audit yang disebutkannya. Penyaring pencarian
`--require-attestation` hanya memeriksa jenisnya.

Untuk pemanggil yang mengintegrasikan pustaka Rust, `sign_attestation` dan
`verify_attestation` menyediakan operasi Ed25519 dengan kunci yang diberikan secara eksplisit.
`MultiMirrorClient::lookup_with_consensus_policy` juga menerima persyaratan eksplisit untuk kuorum,
identitas, dan kunci atestasi. Ini merupakan API pustaka yang terpisah;
perintah CLI di atas tidak mengaktifkan pemeriksaan tersebut.

## Alat terkait dan implementasi {#related-tools-and-implementation}

- [Paket cog](/id/docs/tooling/cog-packages) mendeskripsikan perintah paket sumber dan
  dependensi proyek.
- [Inspeksi sertifikat SMT](/id/docs/tooling/cert-replay) mendokumentasikan alat inspeksi
  sertifikat terpisah; katalog manifes lokal tidak memanggilnya.
- [Penangan CLI](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  mendefinisikan validasi perintah, keluaran, dan perilaku keluar.
- [Pustaka registri](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  mendefinisikan `CogManifest`, penghitungan amplop, penyimpanan lokal, dan kebijakan cermin.
