---
sidebar_position: 9
title: "Ekspor Bukti"
description: "Format ekspor yang didukung, penolakan target bukti asing, jalur keluaran, sidecar provenans, dan persyaratan penerimaan untuk verum export."
locale: "id"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/id/docs/verification/proof-export"
---

# Ekspor Bukti {#proof-export}

`verum export` (beserta aliasnya `verum export-proofs`) menyediakan dua target
ekspor yang diaktifkan — **IR bertipe berversi** (`typed-ir`) dan **Sintaks
Fungsional OWL 2** (`owl2-fs`) — sementara **menolak** target bukti asing
(`lean`, `coq`, `dedukti`, `agda`, dan `metamath`) secara gagal-tertutup
(*fail-closed*) sebelum menemukan atau membuat berkas keluaran apa pun.

:::warning{title="Target bukti asing ditolak sebelum I/O berkas"}
Pengekspor proyek belum mempertahankan pernyataan sumber bertipe secara persis
hingga ke perender asisten-pembuktian eksternal. Mencetak `axiom name : Prop`,
`sorry`, `Admitted`, `postulate`, atau `$= ? $.` tidak akan menetapkan
pernyataan sumber tersebut, dan sitasi sumber maupun sidecar provenans tidak
dapat memperbaiki terjemahan yang hilang tersebut. Meminta `lean`, `coq`,
`dedukti`, `agda`, atau `metamath` akan keluar dengan kode `106`
(`FeatureNotImplemented`) dan membiarkan keluaran pilihan pengguna yang sudah
ada tetap tidak tersentuh.
:::

## Mulai cepat {#quick-start}

Verifikasi teorema aritmetika yang bersih secara lokal sebelum mengekspor IR bukti bertipenya dengan `verum export --to typed-ir` (atau alias `verum export-proofs`):

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Sinopsis perintah {#command-synopsis}

Baik `verum export` maupun `verum export-proofs` diarahkan melalui implementasi
yang sama di `crates/verum_cli/src/commands/export.rs`:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Flag / Argumen | Wajib | Perilaku |
|---|---|---|
| `--to <FORMAT>` | Ya | Memilih format target (lihat tabel target di bawah). |
| `[FILE]` | Hanya untuk `typed-ir` | Berkas sumber `.vr` tunggal untuk diperiksa tipenya dan diekspor. Tidak digunakan oleh `owl2-fs`, yang menelusuri proyek yang berakar pada `Verum.toml`. |
| `-o`, `--output <PATH>` | Tidak | Jalur berkas tujuan. Bawaannya `<source>.vtir` untuk `typed-ir` dan `certificates/owl2-fs/export.ofn` untuk `owl2-fs`. Direktori induk dibuat secara otomatis. |
| `--with-provenance` | Tidak | Untuk `owl2-fs`, menulis sidecar atribusi di `<output>.provenance.json`. Diabaikan oleh `typed-ir`. Tidak mengaktifkan target bukti asing yang ditolak dan tidak membawa otoritas pembuktian apa pun. |

## Format target {#target-formats}

| Target (`--to`) | Alias yang diterima | Ekstensi | Status | Jalur keluaran bawaan | Perilaku keluar |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Diaktifkan | `<source>.vtir` | `0` pada ekspor terperiksa; bukan nol jika pemeriksaan tipe gagal atau `<FILE>` dihilangkan |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Diaktifkan | `certificates/owl2-fs/export.ofn` | `0` pada ekspor; bukan nol jika manifes tidak ditemukan atau I/O berkas gagal |
| `lean` | `lean4` | `.lean` | Ditolak | Tidak ada yang ditulis | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Ditolak | Tidak ada yang ditulis | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Ditolak | Tidak ada yang ditulis | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Ditolak | Tidak ada yang ditulis | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Ditolak | Tidak ada yang ditulis | `106` (`FeatureNotImplemented`) |

Nama format apa pun yang tidak dikenali (misalnya `isabelle`) ditolak saat
penguraian argumen dengan diagnostik argumen-tidak-valid dan kode keluar `1`.

## Mengekspor IR bertipe (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir` memancarkan serialisasi JSON kanonik, berversi, dan
mendeskripsikan-diri dari satu modul Verum terperiksa
(`verum_compiler::typed_export`, skema `verum-typed-ir` versi `2.0.0`)
setelah pemeriksaan tipe front-end dan sebelum penurunan bytecode atau natif.

```bash
# Keluaran bawaan: src/main.vtir
verum export --to typed-ir src/main.vr

# Jalur keluaran eksplisit
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Kontrak dan bita kanonik {#contract-and-canonical-bytes}

1. **Diperiksa-sebelum-ekspor.** Front-end menjalankan penguraian, pendaftaran,
   dan inferensi tipe penuh (`check_only`) sebelum membangun artefak. Berkas
   dengan galat tipe apa pun ditolak dan tidak menulis berkas `.vtir`.
2. **Batas skema eksplisit.** Tipe kawat (*wire types*) dikonversi secara
   eksplisit alih-alih diserialisasi langsung dari struktur AST internal.
3. **Determinisme bita.** Peta menggunakan kunci terurut, deklarasi diurutkan
   berdasarkan nama, item bersarang mempertahankan urutan sumber, dan keluaran
   berupa JSON yang diformat rapi dengan baris baru di akhir. Tidak ada
   cap waktu, jalur sistem berkas absolut, maupun nilai lingkungan yang masuk
   ke dalam berkas.
4. **Ekspresi terstruktur dengan cadangan nirkehilangan (*lossless fallback*).**
   Kontrak (`requires`, `ensures`, `decreases`), atribut, dan badan fungsi
   dipancarkan secara struktural bila tercakup, dan mundur ke simpul
   `Opaque { source }` eksplisit yang dirender oleh pencetak-rapi kanonik
   untuk bentuk yang belum tercakup.
5. **Atribut verbatim.** Atribut dipertahankan beserta nama dan argumennya
   yang dirender dari sumber sehingga backend eksternal dapat mengindeksnya.

Amplop tingkat atas yang representatif:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## Mengekspor ontologi OWL 2 (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` menelusuri semua berkas `.vr` di bawah direktori manifes proyek saat
ini (melewati direktori tersembunyi, `target/`, dan `node_modules/`), membangun
`Owl2Graph` kanonik yang dibagikan dengan `verum audit --owl2-classify`, dan
menulis dokumen `.ofn` W3C OWL 2 Functional-Style Syntax yang diurutkan untuk
diff CI yang deterministik.

```bash
# Keluaran bawaan: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Jalur keluaran kustom ditambah sidecar provenans (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Lihat [Integrasi OWL 2](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
untuk pemetaan atribut-ke-aksioma yang persis, aturan IRI dasar, dan alur
kerja bolak-balik (*round-trip*) dengan `verum import --from owl2-fs`.

### Sidecar provenans (`--with-provenance`) {#provenance-sidecar-with-provenance}

Ketika `--with-provenance` diteruskan bersama `--to owl2-fs`, Verum menulis
`<output>.provenance.json` di samping berkas `.ofn`.
Setiap entri mencatat atribusi deklarasi yang ditemukan selama penelusuran
proyek:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

Berkas pendamping mencakup aksioma, teorema, lema, dan korolari yang dideklarasikan di tingkat teratas dalam berkas sumber yang ditemukan. Jika `--with-provenance` digunakan, kesalahan saat menelusuri atau mengurai berkas, format penanda `@framework` yang salah pada salah satu deklarasi tersebut, atau rentang kode sumber yang ambigu akan menghentikan ekspor sebelum salah satu dari kedua berkas keluaran ditulis.

| Bidang sidecar | Makna |
|---|---|
| `schema_version` | Jika ada deklarasi dengan beberapa penanda `@framework`, seluruh berkas menggunakan versi `2`. Jika tidak, versinya `1`. |
| `target_format` | String target kanonik (`"owl2-fs"`). |
| `declaration_count` | Jumlah deklarasi `axiom`, `theorem`, `lemma`, dan `corollary` yang terkumpul. |
| `declarations[].name`, `kind`, `source_file` | Pengidentifikasi terdeklarasi, jenis kata kunci, dan jalur relatif terhadap manifes. |
| `declarations[].framework_name`, `framework_citation` | Kedua bidang menjelaskan satu penanda. Jika tidak ada penanda atau ada lebih dari satu, keduanya bernilai `null`. |
| `declarations[].frameworks` | Hanya pada versi `2`. Setiap deklarasi memuat pasangan `{name, citation}` sesuai urutan dalam kode sumber, termasuk pengulangan dan nama yang tidak dikenal. Tanpa penanda, daftarnya `[]`. |
| `declarations[].discharge_strategy` | Selalu `"statement_only"` — menandakan metadata atribusi tanpa term bukti yang diturunkan. |
| `declarations[].obligation_hash`, `proof_term` | Bidang cadangan (`null`); provenans tidak mensertifikasi atau memutar ulang bukti. |

## Penolakan target bukti asing {#refusal-of-foreign-proof-targets}

Memanggil `verum export` atau `verum export-proofs` dengan `lean`, `coq`,
`dedukti`, `agda`, atau `metamath` langsung gagal sebelum memindai berkas proyek
atau memodifikasi sistem berkas:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Mengulangi perintah tidak pernah menimpa artefak yang sudah ada dan tidak pernah
menggantinya dengan kerangka yang diterima begitu saja (*admitted scaffold*).
Kerangka historis apa pun yang tersimpan di tempat lain tetap menjadi masukan
migrasi yang belum terverifikasi, bukan sertifikat bukti.

## Artefak yang berbeda {#distinct-artifacts}

| Artefak | Makna |
|---|---|
| Penilaian `verum-native/1` | Pernyataan asli yang persis dan sertifikat yang diputar ulang oleh pemeriksa portabel |
| Penilaian `verum-native-funext/1` | Pemutaran ulang asli di bawah ekstensionalitas fungsi dependen yang dipilih secara eksplisit |
| Pembawa `verum-source-pi-id/1` | Sumber aktual ditambah deklarasi terpilih, dielaborasi di bawah profil logis eksplisit |
| Pembawa `verum-source-finite/1` | Badan fungsi hingga aktual dan kontrak, dielaborasi menjadi penilaian asli untuk semua masukan |
| `.vproof` | Sertifikat tertutup minimal yang diterima oleh `verum check-proof` di bawah kontrak masukannya sendiri |
| `SmtCertificate` | Amplop penyelesai tak tepercaya yang membawa bita jejak buram dan hash kewajiban; ditolak oleh `replay_smt_cert` dengan `UnsupportedSmtCertificate` |
| IR Bertipe (`.vtir`) | Representasi program terperiksa kanonik (`verum-typed-ir` v`2.0.0`), bukan bukti teorema eksternal |
| Keluaran OWL 2 (`.ofn`) | Representasi ontologi yang dipancarkan dari atribut `@owl2_*`, bukan bukti dari kontrak sumber |
| Sidecar provenans (`.provenance.json`) | Metadata atribusi sumber dan `@framework(...)`, bukan sertifikat teorema |

## Perender asing yang dipertahankan vs. jalur penerimaan yang diaktifkan {#retained-foreign-renderers-vs-enabled-admission-paths}

Perender asing internal yang dipertahankan di dalam basis kode merupakan komponen
implementasi yang diuji oleh kontrol regresi perenderan, bukan jalur
penerimaan bukti proyek yang diaktifkan. Aplikasi yang didukung menjaga setiap
argumen eksplisit, dan perender menolak proposisi perantara, ikatan bercakupan,
atau instansiasi generik yang tidak dapat diterjemahkan secara setia alih-alih
menjatuhkan langkah-langkah tersebut demi membuktikan kesimpulan akhir semata.

Pemeriksaan pemformatan saja tidak menetapkan penerimaan pemeriksa target.
Kontrol Lean independen yang terarah memeriksa aplikasi aktual yang dirender
dan menolak aplikasi yang sama dengan argumen yang diubah, tanpa mengklaim
keabsahan terjemahan secara umum.

Untuk pemeriksaan bukti sumber dan asli, gunakan
[profil sistem pengetahuan](./knowledge-systems.md) atau
[profil fungsi sumber berhingga](../tooling/native-proof-replay.md#finite-source-function-contracts)
eksplisit.

## Syarat untuk mengaktifkan target bukti {#conditions-for-enabling-a-proof-target}

Mengaktifkan target bukti asing sebagai pengekspor sertifikat proyek
mensyaratkan seluruh hal berikut:

1. **Pelestarian pernyataan secara penuh.** Pengikat (*binders*), tingkat
   semesta, tipe dependen, premis, definisi, dan aksioma yang diterima harus
   diterjemahkan secara setia tanpa meruntuhkan pernyataan menjadi placeholder
   `Prop` telanjang.
2. **Term bukti yang berpenghuni (*inhabited*).** Suatu term bukti harus
   menghuni pernyataan terjemahannya; pernyataan proposisi bukanlah bukti bagi
   dirinya sendiri.
3. **Pemutaran ulang pemeriksa target.** Pemeriksa target harus memutar ulang
   term yang dipancarkan tanpa asumsi yang tidak dideklarasikan atau lubang
   yang diterima tanpa bukti (*admitted hole*).
4. **Provenans dan hasil yang dipertahankan.** Identitas sumber, identitas
   target, dan hasil pemeriksa harus dicatat bersama sertifikat.

Pelestarian bukti lebih lemah daripada konservativitas, kesetiaan
(*faithfulness*), atau ekuivalensi fondasi. Setiap properti metateori yang
lebih kuat memerlukan buktinya sendiri; label kerangka kerja tidak dapat
menetapkan satu pun di antaranya.

## Implementasi dan dokumentasi terkait {#implementation-and-related-documentation}

- Gerbang penerimaan ekspor proyek:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Penyerialisasi Typed-IR:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Pengelaborator sumber independen:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [Alur kerja verifikasi CLI](./cli-workflow.md): kode keluar (`101`, `105`, `106`) dan kontrak perintah.
- [Profil sistem pengetahuan](./knowledge-systems.md): pemutaran ulang asli dan tertaut-sumber yang dapat direproduksi.
- [Integrasi OWL 2](./owl2.md): alur kerja ekspor dan impor Functional-Style Syntax.
