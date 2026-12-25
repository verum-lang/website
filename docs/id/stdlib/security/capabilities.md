---
sidebar_position: 14
title: "capabilities — batasan yang didukung"
description: "Pembatasan kapabilitas tingkat nilai, gerbang izin waktu eksekusi, anotasi otorisasi yang tidak didukung, dan perbedaannya dari label klasifikasi waktu eksekusi."
locale: "id"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/id/docs/stdlib/security/capabilities"
---

# Batasan kapabilitas dan klasifikasi {#capabilities-and-classification-boundaries}

`core.security.capabilities` bukan modul pustaka standar yang tersedia,
dan `@cap(...)` bukan kontrak otorisasi bawaan. Jangan menggunakannya
untuk menetapkan siapa yang boleh memanggil suatu fungsi atau merilis
data sensitif. Atribut yang tidak dikenali dapat diterima dengan
peringatan; kompilasi yang berhasil tidak membuktikan bahwa anotasi
tersebut menegakkan suatu kebijakan. Lihat
[registri atribut](/id/docs/reference/attribute-registry).

Untuk pemeriksaan izin waktu eksekusi yang eksplisit pada cakupan
syscall dan sumber daya, pustaka standar menyediakan modul terpisah
`core.security.permission` (`check_permission`, `PermissionScope`,
`PermissionDenied`), yang beroperasi secara independen dari tipe
kapabilitas tingkat nilai dan anotasi klasifikasi kompilator.

## Pembatasan kapabilitas pada nilai {#capability-restrictions-on-values}

Bahasa ini memiliki bentuk tipe terpisah yang dibatasi kapabilitas,
`T with [Read, Write]`. Bentuk ini mendeskripsikan pembatasan pada suatu
nilai, bukan memberikan otoritas kepada sebuah fungsi. Lihat
[pelemahan kapabilitas](/id/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
untuk relasi tipe yang didukung beserta batasannya.

Pembatasan ini tidak mengimplementasikan autentikasi pengguna ataupun
menurunkan izin dari label keamanan waktu eksekusi. Kode aplikasi harus
memvalidasi kredensial dan menerapkan kebijakan otorisasinya sebelum
operasi yang dilindungi dijalankan.

## Label waktu eksekusi dan deklasifikasi {#runtime-labels-and-declassification}

[`core.security.labels`](/id/docs/stdlib/security/labels) menyediakan tag
klasifikasi waktu eksekusi. Sebuah `Labeled<T>` memiliki field `Label`
waktu eksekusi, bukan parameter tipe label. API-nya tidak memiliki fungsi
`declassify(Labeled<T>)`, ekstraktor yang digerbangi kapabilitas, ataupun
audit otomatis atas perubahan label.

Callback `combine` pada modul ini menerima nilai mentah. Tag keluarannya
tidak membatasi apa yang boleh dikirimkan callback ke log atau keluaran
lainnya. Tinjau operasi tersebut secara langsung alih-alih mengandalkan
anotasi `@cap` atau laporan deklasifikasi yang disimpulkan.

## Anotasi klasifikasi kompilator {#compiler-classification-annotations}

Penanganan kompilator untuk `@classification` dan `@declassify` terpisah
dari tag `Labeled<T>` waktu eksekusi. Di dalam penelusur aliran turun
klasifikasi, `@declassify` pada suatu fungsi menyebabkan isi fungsi
tersebut dilewati. Anotasi tersebut tidak mengekstrak `Labeled<T>`, tidak
mensyaratkan pemberian `@cap`, maupun membuktikan bahwa pelepasan data
bersifat aman.

Alur kompilasi biasa menegakkan pemeriksaan deklarasi dan batas konteks
di bawah `mls_level` yang ditinggikan. Penelusur klasifikasi pemanggilan
tidak terintegrasi ke dalam alur tersebut, dan sidecar klasifikasinya
tidak menyediakan pelacakan tanda tangan leksikal maupun yang diimpor.
Oleh karena itu, lolos dari pemeriksaan deklarasi tidak membuktikan
noninterference maupun mencegah setiap pengungkapan antarprosedural.

Pembaca dan penelusur anotasi didefinisikan di
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
dan
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Label waktu eksekusi tidak secara otomatis mengonfigurasi analisis ini.
Perlakukan penanganan anotasi, otorisasi aplikasi, dan perbandingan
label waktu eksekusi sebagai urusan yang terpisah saat meninjau suatu
aliran data.

## Panduan terkait {#related-guidance}

- [Label](/id/docs/stdlib/security/labels) — API yang diekspor, pengurutan
  tag, dan keterbatasan callback.
- [Panduan keamanan](/id/docs/guides/security) — praktik keamanan aplikasi.
- [Tipe yang dibatasi kapabilitas](/id/docs/language/types#capability-restricted-types)
  — sintaks tipe tingkat nilai.
