---
sidebar_position: 14
title: Cache verifikasi inkremental
description: "Dokumentasi Verum: Cache verifikasi inkremental."
locale: "id"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/id/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Cache verifikasi inkremental per teorema {#verum-cache-closure-per-theorem-incremental-verification-cache}

Untuk korpus dengan ratusan teorema (korpus riset tipikal
berkisar antara 30 hingga 1000+ teorema), pemeriksaan ulang penuh pada setiap penyimpanan
tidak dapat diterima. **Cache inkremental hash-closure** milik Verum menyimpan
rekaman `(fingerprint → verdict)` per teorema di disk; ketika
eksekusi verifikasi menemukan kecocokan sidik jari untuk putusan `Ok`, ia melewati
pemeriksaan ulang kernel / SMT sepenuhnya.

## Mulai cepat {#quick-start}

Hitung konstanta sidik jari waktu kompilasi yang deterministik melalui `@const fn`
dan pastikan hasil yang identik saat runtime:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Model mental {#mental-model}

Setiap teorema memiliki **sidik jari closure** bertipe:

```text
ClosureFingerprint = blake3(
    kernel_version       // disematkan per rilis kernel Verum
    +  signature         // muatan tanda tangan teorema
    +  body              // muatan badan bukti
    +  citations         // sitasi @framework yang diurutkan+didedup
)
```

Sidik jari berubah ketika:

- Tanda tangan teorema berubah (ganti nama, tambah klausa `requires`,
  ubah tipe kembalian).
- Badan bukti berubah (tambah taktik, tukar target `apply`).
- Himpunan sitasi `@framework(name, "citation")` transitif berubah (pengurutan
  + dedup berlaku sebelum hashing — urutan tidak berpengaruh).
- **Versi kernel berubah.** Setiap suntingan aturan kernel mengubah
  versi kernel yang disematkan, yang membatalkan SEMUA cache
  tanpa syarat — batas kepercayaan telah bergeser.

Pencarian cache mengembalikan **keputusan** bertipe:

| Keputusan | Arti |
|---|---|
| `Skip` | Sidik jari cocok, putusan yang di-cache adalah Ok — lewati pemeriksaan ulang kernel sepenuhnya. |
| `Recheck (no_cache_entry)` | Pertama kali kita melihat teorema ini. |
| `Recheck (fingerprint_mismatch)` | Teorema berubah sejak cache ditulis. |
| `Recheck (kernel_version_changed)` | Pergeseran versi kernel — seluruh cache dibatalkan. |
| `Recheck (previous_verdict_failed)` | Putusan yang di-cache adalah kegagalan; harus dikonfirmasi ulang (kernel mungkin telah mempelajari aturan baru). |

Setiap pemeriksaan ulang dapat **dilacak ke penyebab spesifik** — tidak ada
lolos diam-diam (silent fall-through). Inilah inti dari kontrak ini.

## Integrasi produksi {#production-wiring}

Cache terhubung ke dalam pipeline pembuktian teorema milik `verum verify`.
Dua bendera mengendalikannya:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — mengaktifkan cache. Bawaannya nonaktif.
- `--closure-cache-root <PATH>` — menimpa root cache. Menyiratkan
  `--closure-cache`. Penggunaan CI standar adalah mengarahkan ini ke jalur
  NFS bersama agar beberapa agen dapat menggunakan ulang putusan yang di-cache.

Saat tidak disetel, root cache secara bawaan adalah:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— mencerminkan tata letak keluaran build `target/` milik Verum.

Ringkasan eksekusi verifikasi menyertakan baris rasio hit cache:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Cache closure dikonfigurasi melalui bendera CLI (`--closure-cache` dan
`--closure-cache-root` pada `verum verify`, serta `--root` pada
`verum cache-closure`). Bagian `[verify]` pada `verum.toml` **tidak**
mendefinisikan kunci `closure_cache_*`; kunci `cache_dir`, `cache_max_size`,
`cache_ttl`, `distributed_cache`, dan `distributed_cache_trust` miliknya
mengonfigurasi cache verifikasi umum yang terpisah (lihat
[Referensi → verum.toml](/id/docs/reference/verum-toml)).

## Referensi subperintah {#subcommand-reference}

Subperintah `verum cache-closure` adalah permukaan inspektur / kontrol
untuk cache:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` menimpa lokasi cache bawaan (bawaan yang sama dengan
bendera sisi verify). Setiap subperintah otomatis membuat direktori root
jika belum ada.

### `stat` {#stat}

Statistik ringkasan:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` dan `misses` adalah penghitung langsung yang dikelola oleh instans
cache dalam-proses; subperintah stat melaporkan status **di disk**
ditambah penghitung tersimpan (yang dimulai dari 0 untuk handle baru — ini
ditujukan untuk telemetri per eksekusi pipeline verifikasi).

### `list` {#list}

Setiap nama teorema yang saat ini di-cache, satu per baris.

### `get <theorem>` {#get}

Mencetak satu rekaman (sidik jari + putusan). Teks biasa:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Mengembalikan nilai bukan nol jika nama teorema tidak ditemukan.

### `clear` {#clear}

Menghapus setiap entri. Idempoten (membersihkan cache kosong keluar dengan
kode nol dan `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Memeriksa cache: melaporkan Skip / Recheck untuk sidik jari yang diberikan
tanpa memanggil kernel. Muatan signature / body / citations
di-hash dengan blake3 untuk menghasilkan sidik jari. Serialisasi
stabil apa pun dari teorema yang telah dielaborasi dapat digunakan (pipeline
verifikasi melakukannya secara otomatis); untuk penggunaan ad-hoc dari CLI,
cukup berikan string kanonik.

`--kernel-version` secara bawaan menggunakan versi kernel yang sedang berjalan.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Kontrak validasi {#validation-contract}

<!-- Sengaja tidak diatribusikan ke satu perintah: aturan di bawah
     mencakup beberapa subperintah dari keluarga ini, sehingga gerbang bendera CLI
     tidak dapat membacanya sebagai tabel opsi satu perintah. -->

| Aturan | Kesalahan |
|---|---|
| `--format` bukan `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` kosong | `--signature must be non-empty` |
| `decide --body` kosong | `--body must be non-empty` |
| `get <theorem>` tidak ada | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` bersifat tidak bisa gagal (mengembalikan exit 0 bahkan pada
root cache yang kosong — mereka otomatis membuatnya).

## Tata letak penyimpanan {#storage-layout}

Cache menyimpan satu berkas JSON per teorema di bawah root cache:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Nama berkas = `<sanitized_name>-<short_blake3>.json`. Nama
disanitasi (alfanumerik / `.` / `-` / `_` dipertahankan; yang lainnya
diganti dengan `_`); akhiran blake3 32-bit memastikan nama yang berbeda
dipetakan ke berkas yang berbeda bahkan ketika batang yang disanitasi bertabrakan.

Bentuk berkas JSON:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Berkas yang rusak / tidak terbaca secara diam-diam diperlakukan sebagai "tidak ada entri" —
kegagalan penguraian terdegradasi dengan mulus menjadi pemeriksaan ulang alih-alih
meracuni eksekusi.

## Cache terdistribusi (CI) {#distributed-cache-ci}

Untuk agen CI yang berbagi cache, arahkan `--closure-cache-root` ke jalur
NFS yang di-mount (atau sinkronkan via `rsync` / penyimpanan objek):

```bash
# Agen CI A, berjalan pukul 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# Agen CI B, berjalan pukul 09:05 pada cabang yang sama:
#   theorem 137 → SKIP (hit dari eksekusi agen A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Pola shared-root berfungsi untuk backend penyimpanan apa pun yang mengekspos
direktori POSIX (disk lokal, NFS, ZFS, EFS). Untuk penembolokan verifikasi
berbasis penyimpanan objek atau Redis, gunakan lapisan cache terpisah
`verum verify --distributed-cache URL` (`[verify].distributed_cache`).

## Kebijakan invalidasi cache {#cache-invalidation-policies}

Cache membatalkan entri secara otomatis — tidak ada langkah deteksi
"entri kedaluwarsa" manual. Keempat pemicu invalidasi tersebut adalah:

1. **Pergeseran versi kernel** — setiap entri yang `kernel_version`
   tersimpannya berbeda dari kernel yang sedang berjalan diperlakukan sebagai
   `Recheck`. Suntingan aturan kernel menaikkan versi, sehingga pengguna
   otomatis memverifikasi ulang saat peningkatan toolchain.
2. **Ketidakcocokan sidik jari** — perubahan apa pun pada tanda tangan
   teorema, badan bukti, atau himpunan sitasi menghasilkan sidik jari
   baru.
3. **Kegagalan sebelumnya** — putusan `Failed` yang di-cache dijalankan ulang pada
   setiap pemeriksaan. Hal ini disengaja: kernel mungkin telah mempelajari
   aturan baru yang menutup kewajiban yang sebelumnya Terbuka; Anda tidak
   ingin terus memercayai kegagalan jika toolchain telah maju.
4. **`clear` manual** — `verum cache-closure clear` menghapus setiap
   entri; berguna sebelum melakukan benchmark build baru.

## Referensi silang {#cross-references}

- **[Verifikasi → alur kerja CLI](/id/docs/verification/cli-workflow)**
  — matriks bendera lengkap perintah `verum verify`, termasuk
  integrasi `--closure-cache`.
- **[Arsitektur → kompilasi inkremental](/id/docs/architecture/incremental-compilation)**
  — pipeline kompilasi inkremental yang lebih luas (cache build, cache VBC,
  cache bukti).
- **[Generator makalah otomatis](/id/docs/tooling/auto-paper)** — setiap
  teorema yang dirender membawa hash closure yang sama untuk
  amplop reproduksibilitas.
