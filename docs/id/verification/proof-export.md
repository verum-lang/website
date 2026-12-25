---
sidebar_position: 9
title: "Ekspor Bukti"
description: "Dokumentasi Verum: Ekspor Bukti."
locale: "id"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/id/docs/verification/proof-export"
---

# Ekspor Bukti {#proof-export}

`verum export` saat ini **menolak** target bukti Lean, Coq, Dedukti, Metamath, dan Agda
sebelum membuat berkas keluaran. Pengekspor proyek belum
membawa pernyataan sumber bertipe secara persis ke perender-perender ini. Mencetak
`axiom name : Prop`, `sorry`, `Admitted`, atau badan bukti yang tidak dikenal tidak akan
menetapkan pernyataan tersebut. Kutipan sumber atau sidecar provenans tidak dapat memperbaiki
terjemahan yang hilang tersebut.

Penolakan ini menjaga keluaran pilihan pengguna yang sudah ada dan memancarkan diagnostik
ketidakdukungan secara eksplisit. Mengulangi perintah tidak menimpa artefak lama
atau menggantinya secara diam-diam dengan kerangka. Kerangka historis tetap menjadi
masukan migrasi yang belum selesai di mana pun sebelumnya disimpan.

## Artefak yang berbeda {#distinct-artifacts}

| Artefak | Makna |
|---|---|
| Penilaian `verum-native/1` | Pernyataan asli yang persis dan sertifikat yang diputar ulang oleh pemeriksa portabel |
| Penilaian `verum-native-funext/1` | Pemutaran ulang asli di bawah ekstensionalitas fungsi dependen yang dipilih secara eksplisit |
| Pembawa `verum-source-pi-id/1` | Sumber aktual ditambah deklarasi terpilih, dielaborasi di bawah profil logis eksplisit |
| Pembawa `verum-source-finite/1` | Badan fungsi hingga aktual dan kontrak, dielaborasi menjadi penilaian asli untuk semua masukan |
| `.vproof` | Sertifikat tertutup minimal yang diterima oleh `check-proof` di bawah kontrak masukannya sendiri |
| `SmtCertificate` | Amplop penyelesai dengan batas kepercayaan pemutaran ulang yang terpisah; pemutaran ulang struktural bukan otoritas bukti |
| IR Bertipe | Representasi program, bukan bukti teorema eksternal |
| Keluaran OWL 2 | Representasi ontologi, tidak otomatis merupakan bukti dari kontrak sumber |
| Sidecar provenans historis | Atribusi sumber, bukan sertifikat teorema |

Perender eksternal yang dipertahankan merupakan komponen implementasi, bukan jalur
penerimaan bukti proyek yang diaktifkan. Aplikasi yang didukung menjaga setiap argumen
eksplisit. Sebuah perender menolak proposisi perantara, pengikatan berskop, atau
instansiasi generik yang tidak dapat diterjemahkan secara setia; perender tidak boleh membuang
langkah-langkah tersebut dan hanya membuktikan kesimpulan akhirnya. Pengujian pemformatan saja tidak
menetapkan penerimaan oleh pemeriksa target. Kontrol Lean independen yang terarah memeriksa
aplikasi yang benar-benar dirender dan menolak aplikasi yang sama dengan
argumen yang salah. Ini tidak menetapkan kesahihan terjemahan secara umum. Untuk pemeriksaan sumber/asli saat ini, gunakan
[profil sistem pengetahuan](./knowledge-systems.md) atau
[profil fungsi sumber hingga](../tooling/native-proof-replay.md#finite-source-function-contracts) eksplisit.

## Syarat untuk mengaktifkan target bukti {#conditions-for-enabling-a-proof-target}

Terjemahan yang lengkap harus mempertahankan pernyataan sumber secara penuh: pengikat,
semesta, tipe dependen, premis, definisi, dan aksioma yang diterima. Sebuah term bukti
harus menghuni pernyataan terjemahannya; proposisi itu sendiri bukanlah
buktinya. Pemeriksa target harus memutar ulang term tersebut tanpa asumsi yang tidak dideklarasikan
atau lubang yang diterima (`admit`). Identitas sumber/target dan hasil pemeriksa harus dipertahankan.

Pelestarian bukti lebih lemah daripada konservativitas, kesetiaan, atau ekuivalensi
fondasi. Properti-properti tersebut memerlukan buktinya sendiri. Satu label
kerangka kerja saja tidak dapat menetapkan salah satunya.

Gerbang penerimaan proyek berada di
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs).
Elaborator sumber independen berada di
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof).
