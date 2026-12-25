---
sidebar_position: 0
title: "Konvensi Status"
description: "Label kesesuaian, cakupan API dan backend, serta bukti yang diperlukan untuk memperbarui status modul."
locale: "id"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/id/docs/stdlib/status-convention"
---

# Konvensi Status Modul Stdlib {#stdlib-module-status-convention}

Halaman modul menjelaskan API dan backend eksekusi yang dicakup oleh
rangkaian uji kesesuaian di `core-tests/`. Suatu status hanya bermakna bersama
cakupan tersebut dan keterbatasan yang masih tersisa.

Audit per modul mencatat buktinya, `core-tests/INVENTORY.md`
merangkumnya, dan situs web menyajikan perilaku yang didukung kepada pengguna.
Suntingan dokumentasi saja tidak menetapkan hasil kesesuaian yang baru.

## Kata kunci status {#status-keywords}

Baris inventaris dan frontmatter halaman menggunakan label berikut:

| Status | Arti |
|---|---|
| `complete` | Perilaku API publik, hukum aljabar, dan integrasi lintas modul telah tercakup, dengan temuan audit diselesaikan atau dijelaskan secara eksplisit. Penyelesaian mensyaratkan pemeriksaan ujung-ke-ujung pada jalur interpreter maupun native AOT. |
| `stable` | Rangkaian uji interpreter yang tercakup lulus. Cakupan yang lebih luas dan paritas native memerlukan bukti terpisah. |
| `partial` | Sebagian API memiliki cakupan kesesuaian. Halaman dan audit mengidentifikasi jalur yang belum diuji atau gagal. |
| `regression-only` | Cacat di hulu menghalangi sebagian besar penggunaan API publik. Uji regresi mencatat bentuk yang gagal dan subset yang berfungsi. |
| `undocumented` | Bukti kesesuaian belum didokumentasikan untuk permukaan API modul. Referensi sumber saja tidak menetapkan perilaku saat runtime. |
| `unverified` | Inventaris tidak mencatat hasil kesesuaian yang ditegaskan. Ini adalah ketiadaan bukti, bukan hasil lulus ataupun gagal. |

Panel status menampilkan label `undocumented` dari inventaris sebagai
**`unaudited`**: belum ada penilaian kesesuaian yang dipublikasikan untuk permukaan ini;
lihat dokumentasi modul dan pengujiannya. Ini tidak menyatakan bahwa tidak ada
pengujian sama sekali. Label lainnya mempertahankan nama dan arti dari inventaris.

Halaman agregat tidak boleh mengklaim cakupan yang lebih kuat daripada submodulnya.
Baris `unverified` tidak dapat diperlakukan sebagai hasil lulus saat menilai
suatu agregat. Lihat gerbang pembandingan repositori saat menyelaraskan
metadata halaman dengan inventaris:

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Membaca panel status {#reading-the-status-panel}

Status mengidentifikasi tingkat cakupan. Perinciannya menyatakan API,
backend eksekusi, dan batasan yang tersisa. Apabila sebuah panel mencantumkan batasan
yang diketahui, setiap baris mengidentifikasi area yang terdampak dan perilaku yang dapat diamati.
Baris-baris tersebut tetap menjadi bagian dari kontrak modul bahkan ketika kontrol lain lulus.

Tidak adanya panel tidak menyiratkan cakupan yang lengkap atau stabil. Lihat
catatan API modul dan audit kesesuaian sebelum bergantung pada jalur tertentu.

## Konvensi halaman agregat {#aggregate-page-convention}

Halaman keluarga modul seperti `base`, `collections`, dan `async` menyertakan tabel
cakupan submodul. Setiap baris menautkan ke rangkaian uji kesesuaiannya dan menyatakan
backend serta jalur terbuka yang dicakup oleh bukti tersebut.

Konstruktor yang lulus tidak menetapkan kebenaran siklus hidup. Hasil
interpreter tidak menetapkan paritas native. Kontrol native yang terfokus
tidak menetapkan setiap API dalam suatu modul.

## Prosedur pembaruan {#update-procedure}

Ketika cakupan yang terverifikasi berubah:

1. Catat perintah, artefak atau cakupan sumber yang diuji, hasil, dan keterbatasan
   yang tersisa di rangkaian uji kesesuaian per modul di bawah `core-tests/`.
2. Perbarui baris `core-tests/INVENTORY.md` yang sesuai dengan bukti tersebut.
3. Perbarui pernyataan cakupan dan batasan API pada halaman agar mencerminkan
   perilaku yang terverifikasi. Pertahankan batasan yang belum terselesaikan kecuali ada bukti yang menutupnya.
4. Jaga agar panel status dan tabel submodul tetap konsisten dengan bukti tersebut.
5. Commit perubahan dokumentasi yang koheren dan periksa tautan-tautannya.

Bukti verifikasi mendahului inventaris dan referensi publik. Mengubah kata kunci
status mengharuskan pembaruan konsumennya dan pemeriksaan referensi yang dirender;
sebuah label bukanlah pengganti validasi.
