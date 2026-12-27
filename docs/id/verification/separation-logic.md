---
sidebar_position: 10
title: "Logika pemisahan"
description: "Kepemilikan heap yang tepat, asersi pemisahan yang didukung, dan batas antara konsekuensi logis SMT dan verifikasi program."
slug: "/id/docs/verification/separation-logic"
locale: "id"
canonicalId: "verification/separation-logic"
canonicalSha256: "6c5e2ee53c477d45"
---

# Logika pemisahan {#separation-logic}

Logika pemisahan (*separation logic*) mendeskripsikan apa yang dimiliki sebuah program di memori. Asersi
*points-to* memiliki satu sel; konjungsi pemisahan (*separating conjunction*) menggabungkan asersi atas
sel-sel yang saling lepas (*disjoint*). Hal ini memungkinkan penalaran lokal: suatu operasi dapat
mempertahankan wilayah yang tidak terkait tanpa harus mendeskripsikan setiap sel dalam wilayah tersebut.

Pengode pemisahan SMT Verum memeriksa implikasi antar asersi *heap*.
Ia tidak, dengan sendirinya, memverifikasi eksekusi badan fungsi atau menghasilkan
bukti yang diperiksa kernel. Pembedaan ini penting ketika memilih bukti pendukung
yang diperlukan untuk klaim keamanan memori.

## Mulai cepat {#quick-start}

Ubah field yang saling lepas secara eksklusif melalui satu referensi `&mut` (`swap_slots`)
tanpa konflik aliasing:

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Hubungan dengan stdlib Verum dan lapisan verifikasi {#relationship-to-stdlib}

| Lapisan | Lokasi | Apa yang disediakan |
|---|---|---|
| Model logika pemisahan aljabar | [`core.logic.separation`](/id/docs/stdlib/logic) | Tipe data Verum murni (`HeapAssertion`, konjungsi pemisahan, model aturan bingkai) untuk perkakas dan pengujian pengguna |
| Pengode konsekuensi logis SMT (halaman ini) | `verum_smt::separation_logic::SepLogicEncoder` | Pemeriksaan solver otomatis (`Valid` / `Invalid` / `Unknown`) atas asersi `PartialHeap` |
| Tripel heap tingkat program | `verum_verification::separation_logic::verify_triple` | Pemeriksaan satu perintah heap eksplisit atas aljabar spasial yang sama |
| Penerimaan bukti tepercaya | `verum_kernel` | Pemeriksaan ulang kernel secara independen yang diperlukan untuk klaim bukti tersertifikasi |

## Asersi heap {#heap-assertions}

Backend konsekuensi logis (*entailment*) adalah `verum_smt::separation_logic::SepLogicEncoder`.
Operasi spasialnya menggunakan aljabar `verum_smt::partial_heap::PartialHeap`
bersama. Aljabar ini merepresentasikan *heap* parsial menggunakan larik nilai dan peta alokasi
Boolean, keduanya diindeks oleh alamat 64-bit. Nilai berupa *word* 64-bit. Hanya
sel yang dialokasikan yang termasuk dalam *heap*.

Notasi di bawah mendeskripsikan logika, bukan sintaksis Verum yang dapat dieksekusi.

| Asersi | Arti |
|--------|------|
| `emp` | Domain yang dimiliki kosong. |
| `x ↦ v` | Domain yang dimiliki tepat berisi `x`, yang nilainya adalah `v`. |
| `P ∗ Q` | Seluruh domain yang dimiliki terpecah menjadi dua bagian saling lepas yang memenuhi `P` dan `Q`. |
| `P ∧ Q`, `P ∨ Q` | Konjungsi atau disjungsi biasa pada *heap* yang sama. |
| `pure(b)` | Proposisi Boolean yang independen dari kepemilikan *heap*. Tidak memerlukan *heap* kosong. |
| `∃x. P`, `∀x. P` | Kuantifikasi atas nilai *word*, dengan pengikatan leksikal dan pembayangan (*shadowing*). |
| `P −∗ Q` | Setiap perluasan saling lepas yang memenuhi `P` membuat *heap* gabungan memenuhi `Q`. |
| Predikat bernama | Relasi buram atas namanya, semua argumen, dan *heap* yang dimiliki. Tidak dapat memeriksa nilai yang tidak dimiliki. |

Sebagai contoh, `x ↦ a ∗ y ↦ b` memerlukan alamat yang berbeda dan memiliki tepat
dua sel. Ia tidak berimplikasi pada `x ↦ a`: kesimpulan tersebut akan membuang
sel kedua yang dimiliki. Sebaliknya, `P ∗ emp` dan `emp ∗ P` memiliki arti yang sama
dengan `P`. Saksi partisi bersifat lokal pada setiap asersi,
termasuk asersi dalam kesimpulan.

Variabel bebas yang berulang mempertahankan identitasnya sepanjang suatu kewajiban.
Variabel terikat menyembunyikan variabel luar hanya di dalam badan kuantornya.
Predikat bernama tidak memiliki definisi implisit: mengasumsikan satu predikat tidak
menetapkan nama yang berbeda, argumen yang berbeda, atau bentuk tertentu.

## Ekspresi skalar dan tata letak yang tidak didukung {#scalar-expressions-and-unsupported-layouts}

Pengode menerima logika Boolean, kesamaan *word* dan perbandingan bertanda,
serta penjumlahan, pengurangan, perkalian, dan negasi *word*. Aritmetika bersifat
modulo ukuran *word* 64-bit. Literal bilangan bulat harus muat dalam rentang bertanda 64-bit
dan tidak bersufiks atau secara eksplisit `i64`. Lebar lain, sufiks tak bertanda,
sufiks satuan, pemanggilan sembarang, dan bentuk ekspresi yang tidak didukung menghasilkan
galat pengodean. Sebuah variabel tidak boleh menjadi Boolean sekaligus *word* dalam kewajiban yang sama.
Ini adalah semantik pengode, bukan jaminan terjemahan untuk
tipe sumber sembarang atau aritmetika terperiksa.

Kasus dasar segmen-daftar kosong memerlukan titik akhir yang sama dan *heap*
kosong. Segmen daftar tak kosong, pohon, blok, dan segmen larik tidak memiliki definisi
tata letak/domain yang tepat dalam pengode ini dan akan ditolak. Menaikkan anggaran
pembukaan (*unfolding budget*) tidak menyediakan definisi yang hilang tersebut. Mencapai batas
kerja tidak pernah mengganti asersi yang belum selesai dengan `true`.

## Hasil dan bukti {#results-and-evidence}

`verify_entailment` menanyakan apakah anteseden dan negasi kesimpulan
dapat berlaku bersamaan:

| Hasil | Interpretasi |
|-------|--------------|
| `Valid` | Solver mendapati kondisi contoh penyangkal yang dikodekan tidak dapat dipenuhi (*unsatisfiable*). |
| `Invalid` | Solver menemukan contoh penyangkal untuk implikasi yang dikodekan. |
| `Unknown` | Solver tidak dapat memutuskan, termasuk batas waktu habis atau dukungan teori tidak lengkap. |
| Galat pengodean | Asersi menggunakan semantik yang tidak dapat direpresentasikan oleh pengode. |

API interpretasi AST eksplisit di `verum_smt::separation_recognizer`
memetakan galat pengodean ke `Unknown`. Ia tidak menyelesaikan deklarasi sumber. Hasil solver adalah bukti pendukung tentang
asersi yang dikodekan. Sertifikasi kernel sebagai tambahan memerlukan bukti dari proposisi
yang sama yang diperiksa oleh kernel.

## Perintah heap eksplisit {#explicit-heap-commands}

API kompatibilitas Rust `verum_verification::separation_logic::verify_triple`
dan varian diagnostiknya yang didukung solver memeriksa satu perintah *heap*
eksplisit dengan aljabar spasial yang sama. Frontend ini menggunakan alamat dan nilai
bilangan bulat matematis. Ia tidak secara diam-diam mengubahnya menjadi *word* mesin yang melingkar (*wrapping*)
atau menetapkan korespondensi dengan badan fungsi Verum sembarang.

Penulisan memperbarui nilai yang dialamatkan dan mempertahankan sel-sel lainnya. Pembacaan
menetapkan nilai terpilih ke tujuannya setelah mengevaluasi alamat;
pembebasan (*free*) menghapus sel tersebut dari domain yang dimiliki. Setiap operasi harus menetapkan
kepemilikan, bahkan ketika pascakondisinya adalah `true`. Alokasi memerlukan alamat
yang tersedia, mempertahankan sel yang terisi, dan memeriksa pascakondisi untuk
setiap pilihan baru (*fresh choice*). Kehabisan ruang tidak dapat membuat kewajiban lolos secara hampa (*vacuously*).

Term skalar yang didukung adalah literal dan variabel bilangan bulat, penjumlahan,
pengurangan, perkalian, negasi, nilai mutlak, dan kondisional atas
perbandingan bilangan bulat yang didukung. Kuantor spasial mengikat bilangan bulat secara leksikal.
Bidang memerlukan tata letak yang dideklarasikan; nilai *heap* terstruktur dan Boolean memerlukan
representasi eksplisit. API menolak interpretasi yang hilang ini dan
formula murni yang tidak didukung. Ketidakpastian solver tetap merupakan galat. Pembantu
pembuatan formula simbolik yang lebih lama tidak tercakup oleh jalur verifikasi perintah ini.

## Integrasi sumber dan penalaran lokal {#source-integration-and-local-reasoning}

Teorema sumber dan terjemahan SMT generik mempertahankan pemanggilan fungsi dalam bentuk
yang dideklarasikannya. Nama seperti `emp` dan `points_to` tidak memberikan otoritas logis
khusus apa pun. Pemverifikasi teorema memeriksa proposisi aktual beserta badan buktinya;
prakondisi dan pascakondisi yang cocok tidak dapat menggantikan proposisi tersebut
atau melewati taktik yang gagal.

Kompiler mengembalikan `ProofSummary` yang berisi sasaran terelaborasikan,
hipotesis awal, dan jenis bukti pendukung: asumsi, penyelesaian taktik, atau
pengakuan eksplisit (*explicit admission*). Metadata ini bukanlah sertifikat kernel. Elaborasi
predikat spasial yang terikat deklarasi dan rantai bukti sumber-ke-kernel khusus
pemisahan belum diimplementasikan. Gunakan API asersi SMT eksplisit hanya
sesuai interpretasi yang terdokumentasi.

Pembawa `HeapPredicate` dan `HoareTriple` di `core/logic/separation.vr`
dan `verum_kernel::separation_logic` mendeskripsikan asersi dan tripel. Keberadaannya
tidak menetapkan elaborasi tanpa kehilangan (*lossless*) atas muatan teks, verifikasi badan,
atau pemutaran ulang bukti. Teks buram bukanlah model *heap* yang dapat dieksekusi.

Aturan bingkai (*frame rule*) mempertahankan wilayah *heap* yang tidak terkait ketika suatu operasi tidak dapat
memodifikasinya. Penerapan aturan tersebut pada program nyata memerlukan jejak kepemilikan
yang lengkap dan akses memori aktual dari operasi tersebut. Pembantu jejak yang ada
belum menetapkan hal ini untuk tata letak sembarang atau predikat bernama.
Pembingkaian otomatis umum dan bukti wilayah larik tidak boleh
diasumsikan dari dukungan konsekuensi logis inti yang dijelaskan di sini.

Untuk kontrak program biasa, mulailah dengan [Kontrak](./contracts.md).
Untuk bukti pendukung beserta batas kepercayaannya, lihat [Kernel tepercaya](./trusted-kernel.md).
