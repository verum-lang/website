---
sidebar_position: 9
title: "Menara refleksi — diagnostik struktural"
description: "Memeriksa jejak semesta yang dideklarasikan dan sampel refleksi hingga tanpa menganggapnya sebagai bukti matematis yang telah diperiksa."
slug: "/id/docs/verification/reflection-tower"
locale: "id"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Menara refleksi {#reflection-tower}

`verum audit --reflection-tower` memeriksa jejak aturan yang dideklarasikan dan
sampel refleksi hingga. Perintah ini tidak melakukan pemutaran ulang bukti
konsistensi, stabilisasi meta-klasifikasi, batas kardinal, ataupun stratum
absolut yang kosong. Status buktinya adalah `structural_only`, bahkan ketika setiap
kondisi struktural yang diamati terpenuhi.

Pembedaan ini menentukan cara menggunakan laporan tersebut. Laporan ini dapat
mengungkapkan penyimpangan pada metadata dan perhitungan tersampel. Ia tidak dapat
menetapkan teorema universal dari himpunan indeks hingga, mengubah sitasi menjadi
bukti, atau menghindari teorema ketidaklengkapan Gödel.

## Apa yang dijelaskan oleh setiap tahap {#what-the-stages-describe}

Laporan mempertahankan empat tahap bernama dari model refleksi:

| Konstruktor | Data yang diperiksa | Apa yang tidak ditetapkan |
|---|---|---|
| `Base` | Aksioma per-aturan yang dideklarasikan dan jejak kardinal tak terjangkau (*inaccessible cardinal*). | Bahwa aturan tersebut dapat diturunkan dari asumsi-asumsi tersebut. |
| `StableUnderUniverseAscent` | Bendera saksi tersampel pada indeks semesta terpilih. | Stabilisasi pada setiap indeks atau ekuivalensi teori-teori yang mendasarinya. |
| `BoundedByOneInaccessible` | Perbandingan indeks kardinal yang dideklarasikan dengan batas atas yang dikonfigurasi. | Teorema konsistensi relatif untuk keseluruhan menara refleksi. |
| `AbsoluteBoundaryEmpty` | Kondisi batas tercatat dari model beserta sitasinya. | Ketidakberadaan objek matematis yang memenuhi pernyataan sumber. |

Nama seperti `ConstructiveMetaStabilisationWitness` dan bidang lama yang
mengandung `discharge` termasuk dalam API model. Nilai Boolean-nya adalah
observasi, bukan penghuni (*inhabitants*) dari proposisi yang dinamai oleh model.
Status bukti otoritatif menyertainya secara eksplisit.

## Jalankan diagnostik {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

Perintah ini menulis `target/audit-reports/reflection-tower.json`. Perintah
keluar dengan kode bukan nol karena laporan memuat kewajiban bukti yang belum
diverifikasi. Observasi struktural yang positif tidak membuat gerbang bukti tersebut lolos.

Laporan menggunakan `schema_version: 4` dan memisahkan bidang-bidang berikut:

| Bidang | Arti |
|---|---|
| `proof_status` | `structural_only`: tidak ada bukti matematis yang diputar ulang oleh audit ini. |
| `load_bearing` | `false`: diagnostik struktural tidak menyelesaikan kewajiban yang dinyatakan. |
| `structurally_consistent` | Apakah kondisi struktural yang diperiksa saling selaras. |
| `structurally_positive_stage_count` | Jumlah tahap dengan diagnostik positif. |
| `structurally_positive_sample_count` | Jumlah indeks tersampel dengan diagnostik positif. |
| `discharged_stage_count` | Nol; bukan alias untuk jumlah tahap positif. |
| `constructive_discharged_count` | Nol; bukan alias untuk jumlah sampel positif. |
| `base_footprint.declared_footprint_within_ceiling` | Apakah jejak yang dideklarasikan muat dalam batas atas yang dikonfigurasi. |

Setiap entri dalam `stages` memuat `diagnostic_holds`,
`proof_status: "structural_only"`, dan `discharges: false`. Entri dalam larik
lama `constructive_discharges_at_sampled_indices` memiliki pemisahan yang sama.
Referensi bibliografis dan jalur sumber mengidentifikasi matematika yang dimaksudkan;
keduanya tidak mensertifikasi terjemahan maupun pembuktiannya.

## Batas kepercayaan {#trust-boundary}

`VerificationVerdict::StructuralOnly` mencegah agregasi memperlakukan
diagnostik positif sebagai sebuah bukti. Sertifikat yang diterima untuk pernyataan lain
tidak dapat menyelesaikan kewajiban yang tersisa ini.

Untuk menetapkan salah satu klaim matematis tersebut, sediakan pernyataan formalnya
yang persis, seluruh asumsi, dan sebuah term bukti yang diperiksa terhadap pernyataan tersebut.
Rute bukti asli memutar ulang penilaian (*judgments*) menggunakan pemeriksa
substitusi dan normalisasi di `verum_proof`. Sertifikasi tingkat sumber juga
memerlukan elaborasi yang setia atas deklarasi sumber yang dipilih. Tidak ada rute
yang menurunkan teorema eksternal dari bendera model refleksi.

Implementasinya berada di `crates/verum_kernel/src/reflection_tower.rs`;
serialisasi CLI dan perilaku keluar berada di
`crates/verum_cli/src/commands/audit.rs`.

## Dokumentasi terkait {#related-documentation}

- [Audit kejujuran bukti](./proof-honesty.md): bentuk badan bukti dan inventaris bukti pendukung.
- [Ekspor bukti](./proof-export.md): korespondensi sumber dan batas sertifikat.
- [Peta modul kernel](./kernel-module-map.md): permukaan verifikasi dan audit yang berbeda.
- [Protokol audit](../architecture-types/audit-protocol.md): interpretasi laporan per-gerbang.
