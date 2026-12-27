---
title: "Audit kejujuran bukti"
sidebar_position: 18
description: "Klasifikasikan aksioma, teorema, lema, dan korolari tingkat atas berdasarkan bentuk badan bukti dengan verum audit --proof-honesty."
locale: "id"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/id/docs/verification/proof-honesty"
---

# Audit kejujuran bukti {#proof-honesty-audit}

`verum audit --proof-honesty` mengklasifikasikan aksioma, teorema, lema, dan korolari tingkat atas
berdasarkan bentuk badan buktinya. Perintah ini membantu menemukan badan yang hilang, pembungkus dangkal, dan
dependensi yang terkonsentrasi. Perintah ini tidak memeriksa tipe term bukti yang dilaporkan
atau menetapkan bahwa pernyataan formal mengungkapkan teorema sumber secara setia.

Badan yang panjang dapat membuktikan proposisi yang salah. Term satu baris dapat membuktikan yang
benar. Gunakan jumlah langkah untuk mengatur peninjauan. Pemutaran ulang sertifikat adalah
pemeriksaan terpisah.

## Audit pendamping {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Bendera | Bukti yang diamati |
|---|---|
| `--proof-honesty` | Jenis deklarasi dan bentuk badan bukti secara sintaktis. |
| `--kernel-discharged-axioms` | Anotasi intrinsik, perhitungan diagnostik, dan kutipan. |
| `--apply-graph` | Dependensi bernama dan resolusinya. |
| `--reflection-tower` | Jejak semesta yang dideklarasikan dan sampel refleksi hingga. |
| `--bridge-admits` | Asumsi jembatan yang terdaftar dan provenansnya. |
| `--framework-soundness` | Metadata kutipan kerangka kerja dan klasifikasinya. |
| `--coord-consistency` | Koordinat yang ditetapkan pada deklarasi dan dependensinya. |

### Bukti amatan, bukan otoritas bukti {#evidence-not-just-a-count}

`--kernel-discharged-axioms` menggunakan skema versi 3. Perintah ini melaporkan
`proof_status: "structural_only"`, `discharge_count: 0`, dan
`citation_count` terpisah. `evidence_breakdown`-nya menjaga asal bukti amatan:

- `computed`: perhitungan diagnostik telah dijalankan; ini saja tidak menyediakan term bukti
  untuk teorema yang dianotasi.
- `cited`: suatu referensi dicatat; isi dan terjemahan formalnya tidak
  diperiksa hanya dengan mengutipnya.
- `needs_structural_args`: pengirim tugas kekurangan masukan struktural yang diperlukan untuk
  diagnostiknya.

Perintah ini keluar dengan kode bukan nol ketika menjumpai kewajiban intrinsik yang belum terverifikasi
atau anotasi yang salah bentuk. Nama perintah historis tidak
mengubah kontrak ini.

`--apply-graph` juga melaporkan `dependencies_resolved` secara terpisah dari
`proof_status`, menghitung `unverified_theorems`, dan menggagalkan gerbang bukti ketika
kewajiban tersebut hadir. Nama yang terselesaikan tidak memeriksa suatu aplikasi,
argumennya, atau premisnya.

Putusan kernel bersama `StructuralOnly` menjaga batas ini selama
agregasi. Lihat [Menara refleksi](./reflection-tower.md) untuk pemisahan yang serupa
antara sampel positif dan penuntasan bukti.

## Cakupan bukti pustaka standar {#standard-library-proof-coverage}

Tidak ada estimasi cakupan yang sahih yang diperoleh dengan menghitung deklarasi `theorem`
atau mengurangi deklarasi `axiom`. Tinjau setiap hasil yang diklaim
terhadap pernyataan matematisnya, objek terkuantifikasinya, asumsinya, dan
bukti aktualnya. Pengakses pembawa, batas numerik, tahun kutipan, atau penanda deklarasi
dapat mengungkapkan metadata yang berguna tanpa membuktikan teorema yang dinamai.

Inventaris cakupan tingkat sumber harus membedakan pernyataan yang belum diperiksa,
pernyataan yang diasumsikan, penilaian yang diperiksa di bawah asumsi eksplisit, dan
penilaian yang diperiksa dengan korespondensi tervalidasi terhadap sumbernya. Simpan selalu
asumsi dan identitas pemeriksa untuk setiap hasil yang diterima.

## Mulai cepat {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Gunakan hasilnya untuk memilih deklarasi yang perlu diinspeksi. Jalankan sertifikasi bukti
aktual secara terpisah; perintah ini tidak melakukannya secara implisit.

### Kontrak substantif yang dapat dijalankan {#runnable-substantive-contract}

Tuliskan pascakondisi non-hampa yang mengaitkan keluaran dengan masukan sehingga pemeriksa kejujuran bukti menerima teorema tanpa diagnostik tautologi:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Semantik klasifikasi {#classification-semantics}

| Jenis | Temuan audit |
|---|---|
| `axiom-placeholder` | Deklarasi aksioma, termasuk yang bersifat privat. |
| `theorem-admitted` | Adanya `admit` atau `sorry` dalam badan, bahkan di dalam taktik bersarang. |
| `theorem-vacuous` | Pemeriksaan kontrak menandai pernyataan tersebut, misalnya karena kesimpulan mengulang premis. |
| `theorem-no-proof-body` | Deklarasi tidak memiliki badan bukti. |
| `theorem-trivial-true` | Badan tidak mengandung langkah yang dihitung. Label ini tidak mengatakan apa pun tentang kebenaran proposisi. |
| `theorem-axiom-only` | Kepala bukti tunggal cocok dengan deklarasi aksioma di berkas yang sama. Parameter teorema dengan nama yang sama lebih diutamakan. |
| `theorem-single-application` | Aplikasi tunggal dengan target lain, termasuk nama yang belum terselesaikan. |
| `theorem-single-step` | Satu langkah lain, seperti taktik penyelesai atau hipotesis telanjang. |
| `theorem-multi-step` | Lebih dari satu langkah yang dihitung. |

Penelusur menghitung pemanggilan bersarang dan penutupan (closure) dalam term bukti dan ekspresi `exact`.
Penelusur menghitung `apply` sebagai satu taktik, termasuk argumennya.
Penelusur mengunjungi cabang meskipun eksekusi tertentu mungkin melewatinya.
Penerimaan (`admit`) lebih diutamakan di atas semua klasifikasi badan lainnya.

Kepala bukti adalah petunjuk sintaktis. Audit tidak dapat menetapkan deklarasi terimpor mana
yang menjadi tujuan resolusi suatu pemanggilan atau aksioma mana yang digunakan secara transitif oleh sebuah sertifikat.
Parameter dapat menyediakan bukti amatan, dan klausa `requires` dapat membuat
hasil menjadi bersyarat. Keduanya tidak menetapkan bahwa suatu saksi eksis.

## Skema JSON (v3) {#json-schema-v3}

| Bidang | Isi |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | Berkas yang diperiksa dan berkas dengan pohon sintaks yang dapat digunakan. |
| `parse_errors`, `parse_error_details` | Berkas yang tidak dapat dibaca atau diurai oleh inventaris, beserta jalur dan alasannya. |
| `rejected_files`, `source_errors`, `source_error_details` | Berkas terurai dengan diagnostik pemblokiran, jumlah diagnostik, dan rinciannya. Baris dari berkas tersebut tetap terlihat. |
| `totals`, `by_lineage` | Jumlah menurut jenis. Komponen jalur `msfs` dan `diakrisis` mendefinisikan dua kelompok garis keturunan. |
| `rows` | Berkas, nama deklarasi, jenis, hitungan langkah, `parameter_count`, dan `requires_count`. |

Untuk langkah bernama tunggal, `head` memberikan namanya dan `head_origin` menjelaskan
deklarasi atau parameter yang cocok. Nama yang tidak cocok memiliki asal
`unresolved`. Kedua bidang bernilai null ketika tidak ada satu nama tunggal.
Bendera `review_required` menyoroti badan yang dangkal atau hilang, penerimaan (`admit`),
temuan kontrak, dan deklarasi aksioma. Nilai false tetap membiarkan bukti
tidak terverifikasi.

Pemeriksaan berkas yang gagal menghasilkan status keluar bukan nol meskipun inventaris JSON
berisi baris data. Periksa status keluar maupun larik diagnostik
sebelum menggunakan angka hitungannya.

## Pola gerbang CI {#ci-gate-pattern}

Sebuah proyek dapat menggunakan inventaris untuk menolak badan bukti yang hilang atau deklarasi aksioma
yang tidak terduga. Pemeriksaan semacam itu menegakkan kebersihan sumber. Jangan mensyaratkan lebih banyak
langkah bukti sebagai proksi kebenaran: hal itu justru mendorong pemecahan term menjadi
pengikatan perantara yang tidak relevan.

Untuk penerimaan bukti, syaratkan pernyataan formal yang cocok, asumsi eksplisit,
dan pemutaran ulang sertifikat yang berhasil. Tambahkan kontrol negatif yang
mengubah kesimpulan, premis, atau variabel terikat dan syaratkan penolakan.
Inventaris sintaktis dan gerbang sertifikat melayani tujuan yang berbeda.

## Mempromosikan `axiom` ke `theorem` {#promoting-axiom-to-theorem}

1. Nyatakan klaim matematis asli dengan cakupan dan asumsi penuh.
2. Definisikan pembawa dan relasi yang memberi kata-kata tersebut makna formal.
3. Konstruksikan term bukti dari pernyataan yang persis tersebut. Setiap premis yang tersisa merupakan
   bagian dari teorema bersyarat yang dihasilkan dan harus tetap terlihat.
4. Periksa term tersebut, pertahankan korespondensi sumbernya, dan verifikasi bahwa
   kesimpulan yang diubah secara material ditolak.

Mengganti asersi dengan pengakses yang mengembalikan `true`, mengasumsikan
kesimpulan, atau menambahkan langkah `apply` tidak menyelesaikan proses ini. Teorema abstrak
yang berguna dapat mengkuantifikasi atas suatu antarmuka, tetapi menerapkannya ke model konkret
tetap mensyaratkan penegakan syarat-syarat antarmuka tersebut.

## Protokol pembawa yang dikirim dalam `core.math` {#carrier-protocols-shipped-in-core-math}

Modul seperti `core.math.s_definable.class_s_s`,
`core.math.absolute_layer`, `core.math.strata`, dan
`core.math.diakrisis_primitive` menyediakan antarmuka pembawa. Nama dan
pengakses Boolean-nya tidak mensertifikasi hasil matematis yang sesuai.
Sebagai contoh, bidang kedalaman penutupan nonnegatif tidak menetapkan keanggotaan
dalam kelas penutupan semantik tanpa bukti representasi dan penutupan.

## Deklarasi `theorem` agregator {#aggregator-theorem-declarations}

Menggabungkan hasil bernama mensyaratkan pemeriksaan tipe dan premis yang persis dari
aplikasinya. Menyelesaikan setiap dependensi dalam grafik `apply` memang berguna,
tetapi tidak membuktikan kesimpulan agregat. Aturan yang sama berlaku ketika
beberapa dependensi sudah memiliki sertifikat asli yang sah: penilaiannya
harus cocok dengan pernyataan yang digunakan oleh bukti agregat.

## Permukaan terkait {#related-surfaces}

- [Ekspor bukti](./proof-export.md): format yang diterima dan sertifikasi tertaut-sumber.
- [Aksioma kerangka kerja](./framework-axioms.md): inventaris kepercayaan eksplisit.
- [Peta modul kernel](./kernel-module-map.md): pemeriksa dan modul diagnostik.
- [Protokol audit](../architecture-types/audit-protocol.md): bukti per-gerbang dan perilaku keluar.
