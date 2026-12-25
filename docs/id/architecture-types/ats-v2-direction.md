---
sidebar_position: 90
title: "ATS-V-2 — Arsitektur Mengutamakan Inferensi"
description: "Pengetikan arsitektural yang mengutamakan inferensi: baris kapabilitas terkomputasi, maksud tersemat, penilaian dua arah, batas protokol terbatas, dan kontrak verum arch query."
locale: "id"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/id/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Mengutamakan Inferensi {#ats-v-2-inference-first}

ATS-V-1, yang didokumentasikan di seluruh bagian ini, adalah sistem *deklaratif*:
penulis menuliskan `@arch_module(...)`, dan kompilator mengaudit klaim yang
dideklarasikan tersebut. Pengalaman dengan anotasi deklaratif menunjukkan mode
kegagalan yang dipicu oleh arah tersebut — lapisan anotasi yang tidak terus-menerus
dibandingkan dengan kode aktual akan mengakumulasi klaim keliru yang tampak meyakinkan
(lihat catatan pembaruan pada
[artikel blog Architecture-as-Types](/id/blog/architecture-as-types)).

ATS-V-2 membalik arah kebenaran tersebut: kompilator menyimpulkan fakta kapabilitas
secara langsung dari kode terlebih dahulu, lalu membandingkan fakta yang disimpulkan
tersebut terhadap setiap pin `@arch_module(...)` yang ditulis oleh penulis.

## Hukum dua lapisan {#the-two-layer-law}

1. **Inferred Shape.** Kompilator mengumpulkan fakta kapabilitas untuk operasi yang
   dikenali dan merambatkannya melalui pemanggilan yang terselesaikan, termasuk
   pembantu yang saling rekursif. Suatu sesi kompilasi dapat menyediakan ringkasan
   untuk modul yang telah dikompilasi sebelumnya. Kueri berkas tunggal mencantumkan
   pihak yang dipanggil (*callee*) termuat yang tidak dapat diselesaikan. Ringkasan
   orde tinggi dapat mempertahankan baris terbuka (*open row*) bagi suatu *callback*
   sampai pemanggilnya menyediakan argumen.
2. **Pinned Shape.** Suatu modul dapat membatasi kapabilitas yang dibutuhkan dengan
   `requires`. Perbandingan tersebut mengidentifikasi kapabilitas terinferensi di luar
   batasan tersebut (`escalations`). Ketika seluruh sisi terlacak dan variabel baris
   telah terselesaikan, perbandingan itu juga mengidentifikasi hak yang dideklarasikan
   tetapi tidak hadir dalam fakta yang diekstrak (`dead_rights`). `requires` yang
   dihilangkan tidak membatasi permukaan ini; `requires: []` secara eksplisit tidak
   mengizinkan kapabilitas wajib apa pun. `exposes` secara independen mendeklarasikan
   permukaan yang ditawarkan dan tidak memberikan izin untuk menggunakan kapabilitas
   tersebut di dalam badan modul.

Setiap fakta membawa asal-usulnya (*provenance*). Fakta `computed` berasal langsung
dari analisis badan modul. Fakta `cited` bergantung pada batas yang dideklarasikan
(misalnya, protokol `@max_shape` atau anotasi FFI). Sitasi yang ditemukan di mana saja
dalam rantai pemanggilan rekursif merambat ke pemanggil yang bergantung padanya.
Argumen *callback* yang tidak ada membuat barisnya tetap terbuka; untuk menutup
*callback* sebagai murni (*pure*), argumen aktualnya harus menyediakan baris kosong.

## Batas terbatas {#bounded-seams}

- **Protokol mendeklarasikan `@max_shape(...)`** — batas atas dari implementasinya
  (misalnya,
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Pemanggilan melalui parameter bertipe protokol menyumbangkan batas tersebut sebagai
  fakta tersitasi dan menjaga ringkasan pemanggil tetap tertutup. Penghapusan tipe
  (*erasure*) tidak menyelundupkan kapabilitas: penyimpanan ke dalam slot bertipe
  protokol dinilai berdasarkan batas yang sama.
- **Extern / FFI** tidak pernah disimpulkan melintasi batas eksternal: batas ini
  membawa pin wajib, yang dicatat sebagai `cited` atas otoritas penulis.

## Batas penegakan tingkat proses {#process-level-enforcement-boundary}

Sasaran desain lebih lanjut untuk ATS-V-2 adalah mengompilasi bentuk kapabilitas yang
dideklarasikan menjadi penegakan tingkat OS — filter panggilan sistem (*syscall*)
proses yang diturunkan dari Shape, dipasangkan dengan pemeriksaan aliran nilai lintas
domain secara statis yang menolak muatan (*payload*) pembawa hak yang dilarang oleh
domain tujuan pada waktu kompilasi. Karena filter *syscall* OS hanya mempersempit,
memperluas hak memerlukan batas proses baru alih-alih mengubah filter yang sudah ada.

**Keterbatasan saat ini:** pemancaran filter *syscall* tingkat proses dan penegakan
aliran kapabilitas lintas domain adalah spesifikasi desain dan belum dipancarkan oleh
kompilator. Inferensi statis, batas protokol `@max_shape`, dan perbandingan
`verum arch query` merupakan permukaan yang telah diimplementasikan.

## Permukaan kueri dan inferensi saat ini {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — melaporkan permukaan kapabilitas
  terinferensi, pin yang ditulis penulis, asal-usul per atom (`computed` atau
  `cited: <source>`), ringkasan per fungsi (`function`, `atoms`, `open_over`), dan
  `unresolved_calls`. Pada keluaran JSON:
  - `comparison` membedakan `unpinned`, `partial`, `ground_match`, dan
    `ground_difference`.
  - Hasil `partial` mempertahankan `escalations` yang diketahui dan membiarkan
    `dead_rights` bernilai `null` (baris terbuka atau pemanggilan yang belum
    terselesaikan mencegah klaim bahwa suatu hak tidak terpakai).
  - `pinned` melaporkan batasan `requires` yang ditulis penulis; `pinned_exposes`
    melaporkan `exposes` secara terpisah. Di kedua bidang tersebut, `null` berarti
    dihilangkan dan `[]` berarti eksplisit kosong. Metadata non-kapabilitas saja
    tidak menciptakan batasan kosong.
  - Deklarasi `@arch_module(...)` yang tidak valid membuat kueri gagal.
  - `ground_match` membandingkan fakta kapabilitas yang diekstrak dengan batasan
    `requires`; hasil ini tidak membuktikan ekuivalensi perilaku ataupun memverifikasi
    permukaan `exposes`.
- **Inferensi transitif lintas modul** pada fase ATS-V kompilator
  (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`), yang memasok diagnostik
  `ATS-V-AP-001` (`CapabilityEscalation`) yang sama sebagaimana didokumentasikan di
  seluruh bagian ini.
- **Deklarasi protokol `@max_shape`**, yang dikumpulkan per modul ke dalam sesi
  kompilator dan ditegakkan di seluruh batas pemanggilan bertipe protokol.
