---
sidebar_position: 8
title: Verifikasi Kernel Diferensial
description: Pemeriksaan bukti langsung dan NbE, pembungkus kebijakan berbasis manifes, serta cakupan verifikasi lintas-implementasi.
slug: "/id/docs/verification/two-kernel-architecture"
locale: "id"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Verifikasi Kernel Diferensial {#differential-kernel-verification}

Registri Verum menjalankan beberapa mekanisme verifikasi atas sertifikat
yang sama. Pemeriksa langsung dan pemeriksa NbE menggunakan algoritma yang
berbeda. Slot `kernel_v0` membungkus pemeriksa langsung dengan pemeriksaan
tambahan atas manifes dan kebijakan metateori. Pembedaan ini menentukan
jenis cacat bersama mana yang dapat diungkap oleh sebuah perbandingan.

## Mulai cepat {#quick-start}

Verifikasi identitas aritmetika tertutup yang divalidasi secara identik oleh pemeriksa substitusi Verum dan pemeriksa NbE:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. Mengapa banyak kernel? {#1-why-multiple-kernels}

Implementasi yang independen dapat berselisih karena cacat substitusi,
konversi, pengetipan, atau penanganan semesta. Membandingkan keduanya pada
sertifikat yang valid dan tidak valid membuat ketidaksepakatan semacam itu
dapat direproduksi. Kesepakatan tidak menyingkirkan kemungkinan kesalahan
spesifikasi bersama, bug pembantu bersama, atau kasus yang tidak teruji.

Satuan perbandingannya adalah sebuah sertifikat dalam fragmen yang didukung,
bukan setiap fitur yang direpresentasikan oleh crate `verum_kernel` yang
lebih luas. Hasil perbandingan harus mengidentifikasi implementasi yang
berpartisipasi serta apakah pemeriksaannya selesai di bawah batas yang
dipilih.

## 2. Kernel basis-tepercaya — Algoritma A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` memeriksa bahasa `Term` de Bruijn dengan
fungsi dependen, pasangan dependen, ekspresi level semesta, serta tipe
identitas bersama eliminator transpor yang diimplementasikan. Modul ini
melakukan pergeseran/substitusi eksplisit dan pemeriksaan konversi.

Sebuah `Certificate` tertutup memuat term dan tipe yang diklaimnya.
`Certificate::verify` memeriksa tipe yang diklaim dan term tersebut dalam
konteks kosong. Simpul SMT, tipe penyempurnaan, kubikal, dan aksioma
kerangka kerja sembarang bukan merupakan bagian dari bahasa ini. Lihat
[referensi aturan](./trusted-kernel.md).

## 3. Kernel NbE — Algoritma B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` memeriksa bahasa term yang sama
menggunakan Normalisasi melalui Evaluasi (Normalisation by Evaluation). Term
dievaluasi menjadi nilai dan penutup (closure); kuotasi (quotation)
merekonstruksi bentuk normal untuk perbandingan.

Algoritma evaluasi dan penanganan pengikatnya berbeda dari pemeriksa
langsung. Kedua implementasi berbagi sintaks, representasi level, dan tipe
galat, termasuk fungsi pembantu level. Oleh karena itu, cacat pada
normalisasi semesta bersama dapat memengaruhi keduanya. "Algoritma yang
berbeda" adalah properti rekayasa yang berguna, bukan klaim independensi
implementasi yang sepenuhnya utuh.

## 4. Pemverifikasi manifes `kernel_v0` — Algoritma C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` menjalankan operasi berikut:

1. Memanggil `Certificate::verify`, yaitu pemeriksa langsung.
2. Memeriksa kebijakan status pelepasan dari manifes bootstrap.
3. Memeriksa persyaratan metateori yang dideklarasikan terhadap plafon yang
   dikonfigurasi.
4. Memeriksa hasil pengiriman intrinsik-ketat yang sesuai.

Pembungkus ini dapat mendeteksi penyimpangan manifes atau kebijakan. Ia tidak
dapat secara independen membantah putusan term yang keliru yang sudah
dibagi dengan langkah pertamanya. Ia juga tidak mengompilasi dan menjalankan
korpus bootstrap berbahasa Verum sebagai pemeriksa bukti terpisah. Label
"Algoritma C" menamai sebuah slot registri, bukan implementasi konversi
independen ketiga.

Otoritasnya terlihat di
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs).

## 5. Gerbang diferensial {#5-the-differential-gate}

Jalankan dari checkout Verum dengan biner yang dituju telah dipilih:

```bash
verum audit --differential-kernel --format json
```

Audit ini menggunakan baterai kanonik dari
`verum_kernel::canonical_battery`. Registri melaporkan penerimaan bulat,
penolakan bulat, atau ketidaksepakatan beserta diagnostik pemeriksa yang
berpartisipasi. Baterai tersebut menyertakan kasus penolakan yang
diharapkan: menerima setiap masukan merupakan sebuah cacat, bukan audit yang
berhasil.

`verum check-proof file.vproof` menggunakan pemeriksa langsung. Perintah ini
tidak secara implisit menjalankan seluruh registri. Konsumen yang
memerlukan beberapa pemeriksaan harus memanggil profil perbandingan yang
dipilih dan menyimpan hasilnya.

Galat dari salah satu pemeriksa dapat mencerminkan masukan yang tidak
didukung, batas sumber daya, atau pembatasan kebijakan. Selidiki hasil
konkretnya sebelum menyatakan bahwa pemeriksa lain menerima teorema yang
tidak valid. Sertifikat yang cacat bentuk dan proposisi matematis yang
salah juga merupakan dua klaim yang berbeda.

## 6. Lapisan fuzz mutasi {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

Audit mutasi mengeksplorasi perubahan terhadap sertifikat benih dan
menyimpan contoh penyangkal atas kesepakatan. Cakupan bergantung pada
korpus benih, operasi mutasi, dan anggaran. Ketidaksepakatan yang
diminimalkan merupakan bukti regresi yang berguna; ketiadaan
ketidaksepakatan bukan verifikasi menyeluruh atas kalkulus maupun
implementasinya.

Untuk perbandingan lintas bahasa:

```bash
verum audit --differential-lean-checker --format json
```

Perintah ini menjalankan pemeriksa referensi Verum yang dapat dieksekusi
dan ditulis di Lean. Hal tersebut berbeda dari membuktikan bahwa pemeriksa
tersebut sahih di Lean, dan berbeda pula dari mengekspor setiap bukti Verum
sebagai derivasi dalam teori tipe milik Lean sendiri. Lihat
[protokol perbandingan Lean](../architecture/differential-lean-checker.md).

## 7. Penanda keaktifan — pemeriksaan audit itu sendiri {#7-liveness-pin-the-audit-s-own-check}

Pemeriksa yang sengaja selalu menerima merupakan pengganti uji (test
double) yang berguna: ia harus berselisih pada kontrol penolakan. Hal ini
memeriksa bahwa perangkat uji benar-benar membandingkan hasil aktual.
Kontrol positif juga mencegah implementasi rusak yang selalu menolak
tampak berhasil.

Pisahkan kontrol-kontrol ini dari otoritas produksi. Sebuah pengganti uji
boleh melatih audit; ia tidak pernah boleh menyumbangkan suara yang
mengesahkan suatu teorema.

## 8. Mengapa hal ini penting dalam praktik {#8-why-this-matters-in-practice}

Bagi sistem manajemen teori, tanda terima perbandingan mengidentifikasi
sebuah artefak, mekanisme yang memeriksanya, hasilnya, serta setiap
ketidaksepakatan. Hal ini mendukung pelaporan regresi yang presisi dan
pemeriksaan ulang setelah pembaruan pemeriksa.
[Profil Noesis](./knowledge-systems.md) memisahkan bukti ini dari asumsi
fondasional dan klaim translasi.

Teknik ini memiliki preseden. Dokumentasi Lean sendiri mendeskripsikan
implementasi pemeriksa yang independen; kontribusi Verum harus dinilai
berdasarkan cakupan yang terimplementasi dan integrasi yang bermanfaat,
alih-alih klaim bahwa sistem lain tidak memiliki pemeriksaan independen.
[Dokumentasi kernel Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. Delegasi kepercayaan {#9-the-trust-delegation}

Setiap sertifikat yang diterima tetap bergantung pada kebenaran pemeriksa
yang dipilih, dekoder, dan lingkungan eksekusinya. Membandingkan algoritma
mengurangi keterpaparan terhadap sebagian kesalahan implementasi. Hal ini
tidak menghapus ketergantungan pada kode bersama, kompiler, atau perangkat
keras, dan tidak membuktikan korespondensi antara pernyataan formal dan
klaim eksternal yang dimaksud.

Entri manifes dan sitasi kerangka kerja mendokumentasikan asumsi tambahan;
keduanya tidak dapat menggantikan derivasi yang hilang. Pisahkan
pemeriksaan bukti, inventaris asumsi, dan bukti pelestarian kompilasi.

## 10. Kontrak swa-inang {#10-self-hosting-contract}

Pemeriksa swa-inang (self-hosted) akan memerlukan implementasi yang dapat
dieksekusi dalam Verum, jalur bootstrap/kompiler yang dipatok, serta uji
perbandingan atas bahasa sertifikat yang sama. Kompilasi dan metateorinya
sendiri tetap akan memerlukan argumen kepercayaan yang eksplisit.
Pembungkus manifes yang ada tidak menegakkan properti-properti tersebut
hanya dengan membaca deklarasi yang ditulis dalam Verum.

## 11. Referensi silang {#11-cross-references}

- [Aturan term bukti](./trusted-kernel.md)
- [Batas kepercayaan kernel](../architecture/trusted-kernel.md)
- [Protokol diferensial dalam-proses](../architecture/three-kernel-differential.md)
- [Pemutaran ulang pembuktian eksternal](../architecture/external-prover-verification.md)
- [Profil verifikasi sistem pengetahuan](./knowledge-systems.md)
