---
sidebar_position: 20
title: Inspeksi sertifikat SMT
description: "Dokumentasi Verum: Inspeksi sertifikat SMT."
locale: "id"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/id/docs/tooling/cert-replay"
---

# Inspeksi sertifikat SMT {#smt-certificate-inspection}

`verum cert-replay` memeriksa format sertifikat SMT dan mengumpulkan hasil adaptor. Adaptor khusus kernel (*kernel-only*) memeriksa hash badan, teori yang dikenali, sintaks, serta nama aturan yang terdaftar. Adaptor ini **tidak** memverifikasi validitas logis dari setiap inferensi dari premis-premisnya ke kesimpulannya. Hasil keberhasilannya adalah `StructuralOnly`, bukan `Accepted`.

Sebuah sertifikat dapat berisi kesimpulan yang salah sekaligus hash yang baru dihitung dan cocok sempurna. Demikian pula, mengenali nama `refl` tidak membuktikan bahwa kedua suku dalam kesimpulannya setara. Integritas dan cakupan nama aturan merupakan diagnostik yang berguna, tetapi keduanya tidak mengeluarkan pemecah SMT dari basis komputasi tepercaya.

Untuk suku pembuktian asli, gunakan [pemutaran ulang penilaian asli](./native-proof-replay.md), yang memeriksa pernyataan persis menggunakan kedua pemeriksa asli Verum.

## Perintah {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` dan `cross-check` selalu mempertahankan hasil inspeksi kernel. Keduanya mengembalikan status keluar bukan nol ketika hanya bukti struktural yang tersedia, termasuk `cross-check` tanpa `--require-consensus`. Laporan tetap tersedia dalam teks biasa, JSON, dan Markdown saat terjadi kegagalan. Adaptor atau alat yang diminta yang tidak tersedia juga menghalangi keberhasilan; menghapus `--require-consensus` tidak melewati persyaratan ini.

Adaptor pemutaran ulang inferensi eksternal belum diimplementasikan. Memilih adaptor pemutaran ulang pemecah eksternal mana pun menghasilkan `Error` yang menyebutkan adaptor yang tidak ada. Memasang berkas eksekusi pemecah tidak mengimplementasikan adaptor tersebut. *Test double* hanya ada di build pengujian unit dan tidak dapat dipilih melalui CLI. Tercantumnya suatu backend atau format tidak menyiratkan dukungan pemutaran ulang semantik.

## Otoritas hasil {#result-authority}

| Hasil | Arti |
| --- | --- |
| `StructuralOnly` | Integritas dan sintaks telah diperiksa; validitas inferensi belum ditetapkan. |
| `Accepted` | Adaptor yang dipilih melaporkan pemutaran ulang berhasil. Implementasi dan batas kepercayaannya harus diidentifikasi. |
| `Rejected` | Inspeksi atau pemutaran ulang menolak artefak; periksa tahap diagnostik. |
| `ToolMissing` | Adaptor yang diminta tidak dapat dijalankan. |
| `Error` | Pemutaran ulang tidak menghasilkan hasil yang dapat digunakan. |

Sertifikasi teorema asli memerlukan pernyataan yang terbentuk dengan baik, suku pembuktian yang diperiksa terhadap pernyataan tersebut, asumsi eksplisit, serta elaborasi yang setia dari sumbernya. Sertifikasi lintas format selain itu memerlukan penerjemahan yang mempertahankan pernyataan dan pemeriksaan nyata oleh sistem tujuan. Baik nama berkas sertifikat maupun perintah ekspor yang berhasil tidak menetapkan kewajiban-kewajiban ini.
