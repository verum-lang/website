---
sidebar_position: 14
title: Alur Verifikasi
description: "Subsistem verifikasi SMT — VCGen, perutean, portofolio, ekstraksi bukti dan batas pemutaran ulang, caching, serta API pemeriksaan kernel tepercaya."
locale: "id"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/id/docs/architecture/verification-pipeline"
---

# Alur Verifikasi {#verification-pipeline}

Halaman ini mendokumentasikan arsitektur internal **subsistem verifikasi SMT**
Verum bagi para pengembang kompilator. Subsistem ini memiliki dua titik
pemanggilan dalam alur kompilasi:

:::note{title="Pemilihan solver adalah detail implementasi"}
Lapisan bahasa berkomunikasi dengan backend SMT abstrak melalui trait adaptor
`SmtBackend`. Kompilator mengirimkan kewajiban ke satu atau beberapa adaptor
solver melalui perute kapabilitas; pemilihan adaptor spesifik merupakan detail
implementasi internal, bukan bagian dari kontrak bahasa Verum.
:::

- **Fase 3a — verifikasi kontrak** — menyelesaikan literal `contract#"..."`
  sebelum pemeriksa tipe melihat fungsi yang dianotasi.
- **Fase 4 — verifikasi penyempurnaan / dependen** — berjalan sebagai sublangkah
  analisis semantik (`DependentVerifier`), mengumpulkan kewajiban tipe
  penyempurnaan, klausa `ensures` / `requires`, serta invarian perulangan.

Hasil dari keduanya mengalir ke kodegen VBC Fase 5 sebagai petunjuk promosi
tingkat dan eliminasi batas. Untuk model yang berhadapan dengan pengguna, lihat
**[Verifikasi bertahap](/id/docs/verification/gradual-verification)**;
untuk kebijakan pemilihan solver, lihat **[Perutean SMT](/id/docs/verification/smt-routing)**.

## Mulai cepat {#quick-start}

Jalankan satu modul yang melatih pengumpulan kewajiban, pengodean SMT, dan pelunasan teorema secara menyeluruh:

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Ikhtisar subfase {#sub-phase-overview}

Penomoran internal (5.1–5.7) di bawah ini adalah tahapan internal subsistem
itu sendiri — pekerjaan solver, bukan fase alur publik.

| Subfase | Tahap                                     | Ringkasan                                                                                    |
|---------|-------------------------------------------|----------------------------------------------------------------------------------------------|
| **5.1** | Pengumpulan kewajiban                     | tipe penyempurnaan, `requires` / `ensures`, invarian perulangan, petunjuk CBGR               |
| **5.2** | Pengodean SMT                             | `verum_smt::expr_to_smtlib` + injeksi definisi terefleksi                                    |
| **5.3** | Perute kapabilitas                        | klasifikasi teori → adaptor / portofolio                                                     |
| **5.4** | Eksekutor                                 | sinkron / portofolio / validasi-silang, batas waktu per kewajiban                            |
| **5.5** | Ekstraksi bukti & batas pemutaran ulang   | ekstraksi log solver diagnostik; kernel menolak jejak SMT opaq (`UnsupportedSmtCertificate`) |
| **5.6** | Caching                                   | sidik jari SMT-LIB → hasil, `target/smt-cache/`                                              |
| **5.7** | Eliminasi batas & petunjuk CBGR           | memberi tahu codegen VBC Fase 5 dan monomorfisasi Fase 6 tentang akses larik dan tingkat referensi yang terbukti aman |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(dari Fase 4)"]]
    S1["5.1 · Pengumpulan kewajiban<br/><i>penyempurnaan, ensures/requires,<br/>invarian perulangan, petunjuk CBGR</i>"]
    S2["5.2 · Pengodean SMT<br/><i>expr_to_smtlib + definisi terefleksi</i>"]
    S3["5.3 · Perute kapabilitas<br/><i>klasifikasi teori →<br/>adaptor / portofolio</i>"]
    S4["5.4 · Eksekutor<br/><i>sinkron · portofolio ·<br/>validasi-silang · batas waktu</i>"]
    S5["5.5 · Ekstraksi bukti & batas pemutaran ulang<br/><i>ekstraksi log solver · batas kernel eksplisit</i>"]
    S6["5.6 · Caching<br/><i>sidik jari SMT-LIB → hasil</i>"]
    S7["5.7 · Eliminasi batas & petunjuk CBGR<br/><i>akses larik aman · tingkat</i>"]
    OUT[["TypedAST Teranotasi + bukti verifikasi"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Pengumpulan kewajiban {#5-1-obligation-collection}

Menelusuri `TypedAST` (dan MIR jalur-verifikasi bila diturunkan) dan memancarkan satu `VerificationObligation` per klaim
logis yang harus berlaku:

Setiap `VerificationObligation` membawa pengenal, jenis, pengikatan dalam
lingkup yang membentuk konteksnya, predikat tujuan, rentang sumber tempat
ia dipancarkan, dan mode verifikasi (`runtime` / `static` / `smt` / `portfolio`
/ `certified`).

Dua enumerasi `ObligationKind` memodelkan kewajiban yang dibawa melalui
`verum_verification`:

- **`verum_verification::context::ObligationKind`**: `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination`, dan `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (bentuk
  *wire* telemetri/diagnostik kanonis): `Precondition`, `Postcondition`,
  `InvariantEstablishment`, `InvariantPreservation`, `Termination`,
  `Assertion`, `Refinement`, `MemorySafety`, dan `UserGoal`.

| Jenis | Sumber |
|---|---|
| `RefinementConstraint` / `Refinement` | Tipe penyempurnaan seperti `Int { self > 0 }` atau batas penyempitan. |
| `Precondition` | Klausa `where requires`. |
| `Postcondition` | Klausa `where ensures`. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Klausa `invariant` pada sebuah perulangan. |
| `Termination` | Ukuran terminasi `decreases`. |
| `MemorySafety` | Pemeriksaan CBGR / keamanan referensi. |
| `DataRaceFreedom` | Pemeriksaan keamanan konkurensi. |
| `Assertion` / `UserGoal` / `Custom` | Asersi eksplisit dan tujuan pembuktian yang dipasok pengguna. |

Sumber: `verum_verification::context`, `verum_verification::proof_validator`,
serta kait di `verum_compiler::phases::verification_phase` dan
`verum_types::infer` yang memancarkan kewajiban selama analisis aliran.

## 5.2 — Pengodean SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` menerjemahkan ekspresi Verum ke SMT-LIB 2.6.
Penerjemah ini menangani:

- Tipe primitif → sort SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Tipe data aljabar → `declare-datatypes` SMT.
- Predikat terefleksi → `declare-fun` ditambah aksioma pendefinisi
  terkuantifikasi secara universal (tanpa pengodean rekursif).
- Instansiasi generik → sort SMT termonomorfisasi.
- Tipe kubikal / jalur → diproyeksikan ke konten komputasionalnya.

Injeksi definisi terefleksi: subhimpunan fungsi terefleksi yang dapat dijangkau
dari kewajiban saat ini dikumpulkan (melalui penutupan transitif), dan tubuhnya
dipancarkan sebagai `(define-fun-rec …)` sebelum `(assert (not goal))` milik
kewajiban tersebut.

## 5.3 — Perute kapabilitas {#5-3-capability-router}

`verum_smt::capability_router` mengklasifikasikan setiap kewajiban berdasarkan
penggunaan teori. Pengklasifikasi menelusuri AST tujuan dan menandainya dengan
teori yang disentuhnya; perute kemudian memetakan himpunan teori tersebut ke
pilihan adaptor.

| Bentuk AST yang ditemui          | Tag teori yang ditambahkan |
|----------------------------------|----------------------------|
| Add / Sub / Mul                  | LIA                        |
| Mul dari dua non-konstanta       | NIA (nonlinier)            |
| Bit-and / Bit-or / Shift         | BV                         |
| Index / Length                   | Array                      |
| Concat / Matches                 | String                     |
| Forall / Exists                  | Quantifier                 |

Pemetaan dari himpunan tag yang dihasilkan ke pilihan adaptor mengikuti aturan
di bawah ini. Perute tidak menyebutkan solver spesifik apa pun — ia memilih
adaptor berperingkat tertinggi yang kapabilitas terdeklarasinya mencakup
himpunan tag tersebut. Ketika mode portofolio aktif, beberapa adaptor saling
berlomba.

| Himpunan tag                                         | Pilihan adaptor |
|------------------------------------------------------|-----------------|
| Subhimpunan dari `LIA ∪ BV ∪ Array ∪ Quantifier`     | Adaptor terkuat pada aritmetika linier. |
| Berisi `String` atau `NIA`                           | Adaptor terkuat pada teori-teori tersebut. |
| Berisi `FiniteModelFinding`                          | Adaptor yang mengiklankan pencarian model berhingga. |
| Lainnya (dan mode portofolio aktif)                  | Perlombakan adaptor yang tersedia secara paralel. |
| Lainnya                                              | Adaptor berperingkat bawaan. |

## 5.4 — Eksekutor {#5-4-executor}

Tiga strategi eksekusi:

| Mode | Perilaku | Pemicu |
|---|---|---|
| **Single** | Kirim ke solver pilihan perute; tunggu hasil | `@verify(formal)` |
| **Portfolio** | Kedua solver ditambah pencarian bukti secara paralel; jawaban pertama menang | `@verify(thorough)` / `@verify(reliable)` |
| **Cross-validate** | Portofolio ditambah teknik ortogonal; wajibkan kesepakatan; galat jika tidak sepakat | `@verify(certified)` |

Batas waktu: bawaan 10 dtk (`10_000` ms) per kewajiban, dapat dikonfigurasi melalui
`verum.toml [verify] solver_timeout_ms`. Saat batas waktu habis, strategi
cadangan (`other-solver` secara bawaan) mencoba ulang dengan solver non-pilihan
utama.

## 5.5 — Ekstraksi & sertifikasi bukti {#5-5-proof-extraction-certification}

Ketika ekstraksi bukti diaktifkan, `verum_smt::proof_extraction` dapat meminta
objek bukti dan inti unsat minimal dari respons solver `unsat`, lalu
menormalkannya menjadi pohon bukti diagnostik terstruktur untuk inspeksi,
caching, dan ekspor.

:::caution{title="Batas pemutaran ulang sertifikat SMT"}
Log bukti solver adalah **bukti diagnostik**, bukan sertifikat bukti yang
diputar ulang oleh kernel. Di `verum_kernel`, `replay_smt_cert` dan
`replay_smt_cert_with_obligation` memvalidasi amplop `SmtCertificate`
(versi skema, tag backend yang dikenali, jejak non-kosong, tag aturan, dan
hash kewajiban yang dipasok pemanggil) lalu **secara eksplisit menolak jejak
solver opaq dengan `KernelError::UnsupportedSmtCertificate`**.

Inspeksi struktural terhadap metadata solver atau kutipan audit tanpa bukti
yang diputar ulang secara independen dari proposisi yang dinyatakan menghasilkan
`VerificationVerdict::StructuralOnly`, bukan pelepasan teorema. Penerimaan
yang diperiksa mesin di luar batas kepercayaan solver menggunakan term bukti
asli tertutup yang diperiksa oleh `verum_proof` (pemeriksa substitusi ganda
dan normalisasi-dengan-evaluasi `verum-native/1`); lihat
**[Batas Kepercayaan Kernel](/id/docs/architecture/trusted-kernel)**.
:::

**Penghapusan bukti** (bawaan, dikontrol oleh `[codegen] proof_erasure = true`):
deklarasi bukti dan konten bukti bayangan dihapus sebelum kodegen VBC Fase 5
sehingga eksekusi terkompilasi tidak menanggung biaya pemeriksaan bukti saat
runtime.

## 5.6 — Caching {#5-6-caching}

**Kunci**: SHA-256 dari teks kueri SMT-LIB terkanonisasi ditambah tupel versi
solver dan hash konfigurasi.

**Penyimpanan**: `.verum/verify-cache`, dikunci per sidik jari kewajiban,
menyimpan hasil verifikasi (`sat` / `unsat` / `unknown` / `timeout`) beserta
metadata terkait.

**Invalidasi**:
- Perubahan teks kewajiban → hash baru, cache miss.
- Pembaruan solver atau perubahan konfigurasi → ketidakcocokan tupel versi / hash konfigurasi, invalidasi.
- Manual: hapus `.verum/verify-cache` atau jalankan `verum clean --all`.

Penerimaan cache menggunakan kembali putusan verifikasi tersimpan untuk
kewajiban yang tidak berubah; ia tidak meningkatkan putusan solver SMT menjadi
bukti asli yang diperiksa kernel.

## 5.7 — Eliminasi batas & petunjuk CBGR {#5-7-bounds-elimination-cbgr-hints}

Hasil pemverifikasi diteruskan ke kodegen VBC Fase 5 dan monomorfisasi Fase 6:

- **Eliminasi batas larik**: jika solver membuktikan `i < xs.len()` untuk setiap
  situs panggilan, pemeriksaan batas dihapus sebelum kodegen.
- **Promosi tingkat referensi**: jika hasil analisis pelolosan + penyempurnaan
  membuktikan referensi `&T` tidak pernah disimpan melampaui lingkupnya, ia
  dipromosikan menjadi `&checked T` — kodegen memancarkan `RefChecked` alih-alih
  `Ref`, tanpa biaya.
- **Penghilangan kapabilitas**: `Database with [Read]` yang tidak pernah mencapai
  metode yang memerlukan `Write` melewati pemeriksaan kapabilitas.

Keluaran subsistem membawa `VerificationPhaseResults`
(`BoundsEliminationResults`, `CBGROptimizationResults`, dan
`SmtVerificationResults`) yang dikonsumsi oleh kodegen VBC dan lintasan
sadar-penyempurnaan berikutnya (`passes/cbgr_integration.rs`).

## Performa {#performance}

Latensi verifikasi sangat bervariasi menurut fragmen teori dan ukuran kewajiban:

| Fragmen teori | Profil perutean & biaya |
|---|---|
| `LIA` saja / `LIA + BV` | Fragmen linier dan bitvector yang dapat diputuskan dikirim ke adaptor aritmetika linier utama; biasanya cepat di bawah batas waktu kueri bawaan. |
| `LIA + String` | Dirutekan ke adaptor berkemampuan string; biaya pencarian meningkat seiring kendala string dan interaksi panjang. |
| Nonlinier (`NIA`) | Dirutekan ke adaptor berkemampuan nonlinier atau perlombaan portofolio; jauh lebih mahal dan sensitif terhadap anggaran batas waktu. |
| Kubikal / jalur | Didekomposisi oleh taktik kubikal sebelum menyerahkan subkewajiban yang dapat diputuskan ke lapisan SMT. |

Ukur distribusi aktual dan waktu untuk basis kode tertentu dengan
`verum build --smt-stats`, `verum smt-stats`, atau `[verify].enable_telemetry` /
`[verify].persist_stats`.

## Telemetri {#telemetry}

Menjalankan `verum build --smt-stats` (atau mengaktifkan
`[verify].persist_stats = true` di `verum.toml`) menyimpan secara persisten
statistik perutean teragregasi dan pewaktuan solver ke
`.verum/state/smt-stats.json`, yang dapat diperiksa atau disetel ulang dengan
`verum smt-stats [--json] [--reset]`.

Digunakan untuk menyetel perute kapabilitas dan mendeteksi regresi di seluruh
pembaruan solver.

## Kernel tepercaya {#trusted-kernel}

Verifikasi memiliki jalur pemeriksaan yang berbeda. Kalkulus `CoreTerm`
bernama diperiksa oleh `verum_kernel`; sertifikat tertutup portabel menggunakan
crate `verum_proof` yang lebih kecil (pemeriksa substitusi ganda dan
normalisasi-dengan-evaluasi `verum-native/1`, dengan batas pekerja luar-proses),
dan elaborasi ikut-serta sumber-persis menggunakan `verum_source_proof`.
Pemutaran ulang Lean independen mencakup bentuk sertifikat portabel terpilih.
Pemeriksaan yang berhasil dalam satu representasi tidak menetapkan cakupan
bagi representasi lainnya.

### API pemeriksaan {#checking-apis}

| Titik masuk | Peran |
|---|---|
| `verum_proof::admission::replay` | Mendekode `Judgment` `verum-native/1` secara ketat, menegakkan batas struktural, dan mewajibkan pemeriksa substitusi maupun NbE untuk menerima. |
| `verum_source_proof::replay` | Mengelaborasi deklarasi sumber terpilih (`verum-source-pi-id/1` atau `verum-source-finite/1`), mendelegasikan ke `verum_proof`, serta mengikat hash sumber SHA-256 dan rentang. |
| `infer` | Menyimpulkan tipe `CoreTerm` bernama dari konteks dan registri aksiomanya di `verum_kernel`. |
| `verify_full` | Memeriksa pembentukan tujuan dan membandingkan tipe bukti dengan tujuan pada fragmen `CoreTerm` bebas-induktif. |
| `infer_with_inductives` | Menyimpulkan dengan registri eksplisit deklarasi induktif. |
| `verify_with_inductives` | Memeriksa pembentukan tujuan dan sebuah bukti terhadap registri tersebut. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Memvalidasi amplop `SmtCertificate` dan hash kewajiban yang dipasok pemanggil, lalu menolak jejak solver opaq dengan `KernelError::UnsupportedSmtCertificate`. |

Eliminasi induktif biasa memeriksa keluarga cabang lengkap, kepemilikan
konstruktor, instansiasi parameter, dan hipotesis rekursif. Konstruktor membawa
deklarasi pemiliknya; variabel lokal dengan ejaan yang sama bukanlah
konstruktor. Bidang rekursif berasal dari deklarasi sebelum substitusi
parameter. Rekursi tersarang mensyaratkan kepositifan ketat yang diperiksa dari
definisi kontainer, bukan diasumsikan dari namanya.

Konversi tipe mempertahankan pengikatan leksikal dan membedakan variabel bebas
dari variabel terikat. Parameter tipe dan bidang konstruktor harus mematuhi
semesta deklarasi. Skema deklarasi tidak menyediakan teleskop parameter semesta
terpisah untuk setiap parameter tipe data.

Deklarasi diperiksa sebelum diterima. Definisi transparan harus memiliki tubuh
tertutup dan bertipe baik pada tipe terdeklarasinya. Tipe induktif yang saling
bergantung diterima secara atomik setelah memeriksa tipe bidang, batas semesta,
lingkup parameter, dan kepositifan ketat terhadap setiap anggota kelompok. Nama
tipe yang tidak dikenal merupakan galat. Registri mempertahankan identitas
ketergantungan dan menolak lingkungan berikutnya yang mengganti ketergantungan
dengan deklarasi lain bernama sama.

Eliminasi kuosien mendukung pemetaan yang menghormati relasi ke tipe hasil
konstan. `QuotElim` membawa bukti `respect` eksplisit: masukan yang berelasi
harus menghasilkan keluaran yang sama. Pembentukan, introduksi, fungsi kasus,
dan bukti tersebut diperiksa di dalam kernel. Motif kuosien yang benar-benar
dependen ditolak karena koherensi transport dependen berada di luar aturan
kernel yang didukung. Transport biasa memeriksa bahwa jalur menghubungkan tipe
dan nilai menghuni tipe sumbernya.

### Basis komputasi tepercaya {#trusted-computing-base}

Klaim bukti bergantung pada pemeriksa yang benar-benar dipanggil, implementasi
dan runtime-nya, serta asumsi apa pun yang dipasok melalui konteks atau registri
aksiomanya. Pemutaran ulang independen menambahkan pemeriksaan terpisah hanya
untuk pernyataan dan representasi sertifikat yang tepat yang diterimanya.
Kompilator Rust, ketergantungan tertaut, dan lingkungan eksekusi tetap menjadi
bagian dari batas pemeriksaan asli.

Taktik, elaborasi, dan pencarian solver dimaksudkan untuk menghasilkan bukti
yang dapat diperiksa. Keluarannya, entri audit, diagnostik
`VerificationVerdict::StructuralOnly`, atau pohon bukti diagnostik hasil
rekonstruksi bukanlah penerimaan bukti itu sendiri. Lihat
[kejujuran bukti](/id/docs/verification/proof-honesty)
untuk perbedaan antara bukti dan metadata audit.

### Batasan saat ini {#current-limitations}

Eliminasi induktif tingkat lebih tinggi ditolak karena API term bernama tidak
memeriksa bukti koherensi-jalur yang diperlukan. Data deklarasi dan tanda
tangannya tidak boleh ditafsirkan sebagai bukti induktif tingkat lebih tinggi
yang diterima.

Kalkulus sertifikat portabel mendukung deklarasi induktif orde-pertama,
konstruktor termiliki, induksi dependen, dan definisi lokal transparan.
Pemeriksa substitusi serta normalisasi-dengan-evaluasinya dan pemeriksa
referensi Lean independen memutar ulang fragmen ini. Bidang rekursif langsung
menerima hipotesis induksi eksplisit. Tipe bidang konstruktor dapat bergantung
pada bidang-bidang sebelumnya; konstruksi menyubstitusikan nilai aktualnya,
dan induksi mempertahankan ketergantungan tersebut sambil menyisipkan hipotesis
rekursif. Referensi diri dan referensi maju dalam tipe bidang ditolak. Keluarga
terindeks membawa teleskop indeks terperiksa, indeks hasil konstruktor, dan
bidang rekursif langsung pada indeks eksplisit. Motif induksinya menguantifikasi
atas indeks maupun nilai. Kelompok saling rekursif dan rekursi tersarang atau
bernilai-fungsi tetap berada di luar fragmen portabel ini. Deklarasi bernama
harus diterjemahkan dan diperiksa; mereka tidak otomatis menjadi sertifikat
portabel. Eliminasi rekaman dependen umum dan kontrol bukti yang diubah
diputar ulang oleh `verification/certificates/check_dependent_constructors.py`.
Pelestarian panjang vektor terindeks umum dan kontrol indeks cacat diputar
ulang oleh `verification/certificates/check_indexed_induction.py`.

Introduksi pasangan dependen menggunakan keluarga yang diharapkan: untuk tujuan
`Σ(y : A). B(y)`, pemeriksa memverifikasi nilai pertama pada `A` dan nilai kedua
pada `B(first)`. Tipe yang diharapkan ini merambat melalui fungsi, argumen,
bidang konstruktor, cabang induksi, dan eliminasi identitas. Saksi yang
dipasangkan dengan bukti tentang nilai yang berbeda ditolak. Algoritma
substitusi dan normalisasi-dengan-evaluasi portabel serta pemutaran ulang Lean
independen memeriksa aturan ini. Hal ini tidak menetapkan kesahihan penuh
pemeriksa atau memperluas tata bahasa deklarasi induktif yang didukung.

Keluarga yang diharapkan juga mencapai introduksi melalui definisi lokal
transparan, termasuk rantai alias dan penggunaan di bawah pengikat berikutnya.
Setiap definisi diperiksa sebelum digunakan, bahkan ketika tidak terpakai. Ini
tidak menyempurnakan tipe terdeklarasi dari hasil fungsi sembarang atau asumsi
konteks: keduanya mempertahankan tipe yang dinyatakan. Menormalkan ekspresi
yang tidak diperiksa akan menghapus kewajiban yang relevan.

Pemeriksa referensi Lean menggunakan operasi total untuk penelusuran pengikat,
substitusi, dan reduksi kepala-lemah berbatas bahan bakar. Bukti umum
menetapkan komposisi penelusuran, pembatalan pengangkatan/penurunan, dan
substitusi setelah menyisipkan pengikat baru, termasuk bidang tipe data
tersarang. Bukti-bukti ini menyangkut operasi term yang dapat dieksekusi;
pelestarian pengetikan, algoritma pemeriksaan lengkap, dan korespondensi dengan
implementasi Rust tetap menjadi kewajiban terpisah. Modul buktinya adalah
`VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` membuktikan pelestarian lingkup di bawah
perluasan konteks, pengangkatan, dan substitusi, serta bahwa setiap sertifikat
yang diterima oleh pemverifikasi referensi memiliki bukti dan tujuan tertutup.
Penerimaan asli dan pemutaran ulang independen memeriksa lingkup sebelum
normalisasi. Lingkup menetapkan bahwa variabel terikat; ia tidak menetapkan
pengetikan atau kesahihan logis.

`VerumExternalReplay.ReductionScope` membuktikan bahwa setiap reduksi
kepala-lemah berbatas bahan bakar mempertahankan lingkup, termasuk induksi
konstruktor dan eksekusi terpotong. `VerumExternalReplay.ReductionSemantics`
menghubungkan setiap hasil evaluator dengan barisan berhingga langkah beta,
let, proyeksi, transport-identitas, dan induksi eksplisit. Aturannya tidak
mengasumsikan kebenaran evaluator. Kehabisan bahan bakar dapat menyisakan term
yang dapat direduksi, sehingga keterjangkauan tidak menyiratkan kenormalan. Hasil
ini tidak menetapkan pelestarian pengetikan atau korespondensi pemeriksa Rust.

Sertifikat kebijakan eksekusi juga memeriksa identitas aksi dan kelanjutan
bersyarat, pelestarian antrean asing, penolakan kredit setelah galat atau
unwind, dan pelestarian tanda terima melalui interpretasi. Interpretasi yang
gagal tetap tidak dapat diterima setelah transformasi berikutnya. Konfirmasi
transport dan kelayakan untuk kredit hasil adalah fakta yang terpisah. Ini
adalah hukum umum model kebijakan eksplisit, yang diperiksa bersama kontrol
penolakan kebijakan yang diubah; korespondensi dengan kode aplikasi, konsumsi
afine, kesetiaan adaptor, dan pengiriman tahan lama tetap menjadi kewajiban
terpisah. Titik masuk yang dapat direproduksi adalah
`verification/certificates/check_dispatch_contract.py`.

Lokalitas dukungan-kandidat diperiksa sebagai kontrak bersyarat terpisah. Pada
kandidat valid yang tetap, mempertahankan keanggotaan dan saksi dukungan pada
domain diterima yang tidak kosong akan mempertahankan penerimaan domain yang
sama tersebut. Dukungan waktu dan peristiwa dapat memiliki saksi yang berbeda.
Pemilihan dari himpunan yang memenuhi syarat mempertahankan keanggotaan dalam
semesta situasi penuh; perbandingan identitas mensyaratkan domain dan konteks
penilaian yang sama. Hukum tingkat-predikat ini tidak membuktikan ambang batas
aritmetika, kepercayaan statistik, kelengkapan pengoptimal, atau korespondensi
aplikasi. Memperluas semesta penuh dapat mengubah biaya pemilihan. Titik masuk
pemeriksa yang dapat direproduksi adalah
`verification/certificates/check_candidate_locality.py`.

Eksekusi berhingga umum dan pelestarian pengamatan diperiksa menggunakan
fragmen ini. Pernyataannya mensyaratkan komutasi langkah pada setiap aksi
diterima yang dieksekusi serta mempertahankan status yang dikunjungi, terminasi,
dan muatan penolakan. Ini tidak menetapkan pemilihan program, pembelajaran, efek
eksternal aktual, atau korespondensi implementasi sembarang terhadap premis
tersebut. Lihat
[sertifikat jejak umum](/id/docs/architecture/differential-lean-checker#general-trace-certificates).

Inisialisasi retrospektif memiliki kriteria konstruktif: pada setiap serat
riwayat-terjangkau yang terisi, status yang dikueri memiliki nilai kompatibel
yang unik jika dan hanya jika kueri bernilai konstan pada serat tersebut. Tidak
ada nilai yang disyaratkan untuk diagnostik yang tidak terjangkau. Penyempurnaan
mentransportasikan seluruh keluarga status-kompatibel dengan mempertahankan setiap
saksi riwayat; ia tidak memilih wakil sembarang atau mengatur ulang status ke
nilai bawaan. Pernyataan-pernyataan ini dibuktikan dalam
`VerumExternalReplay.DiagnosticFactorization` dan diputar ulang secara asli
melalui `verification/certificates/check_diagnostic_fibres.py`. Kriteria
keunikan itu sendiri tidak menyediakan algoritma rekonstruksi yang dapat
dieksekusi.

Transport satu-langkah yang persis juga dapat dikomposisikan: jika setiap
penyematan berkomutasi dengan eksekusi parsialnya melalui `Option.map`, maka
kompositnya juga demikian. Keterdefinisian dipertahankan dan direfleksikan;
injektivitas komposit secara tambahan mensyaratkan injektivitas kedua penyematan.
Hukum bersyarat ini memiliki bukti Lean langsung di
`VerumExternalReplay.ExactTransports` dan pemutaran ulang portabel melalui
`verification/certificates/check_exact_transports.py`. Mereka tidak
memverifikasi tata bahasa akuisisi, pemelajar, implementasi, atau generalisasi
empiris.

Program register berhingga bertipe memiliki teorema pelestarian struktural
terpisah dalam `VerumExternalReplay.TypedPrograms`. Referensi terindeks-konteks
mengizinkan masukan dan register sebelumnya, termasuk hasil antara yang dipakai
bersama; daftar argumen heterogen menegakkan tanda tangan setiap primitif.
Terjemahan memperluas setiap primitif sumber menjadi program target berhingga,
dengan substitusi penghindar-penangkapan dan penyambungan kelanjutan. Dengan
korespondensi primitif dan literal yang persis, teorema ini mempertahankan
seluruh hasil eksekusi `Option` pada setiap masukan terjemahan, termasuk
kegagalan pada instruksi yang hasilnya tidak terpakai.

Sort sumber dan target dapat berbeda, dan beberapa sort sumber dapat memetakan
ke sort target yang sama. Pelabelan ulang register mempertahankan posisi, dan
program yang diperluas dapat menggunakan sort antara di luar citra pemetaan
tersebut. Keterdefinisian dipertahankan dan direfleksikan; refleksi hasil
tertentu secara tambahan mensyaratkan terjemahan nilai yang injektif untuk sort
hasil tersebut. Pernyataan ini mencakup operasi parsial deterministik murni dan
program rakus berhingga. Mereka tidak menetapkan efek, eksekusi rekursif, biaya
sumber daya, atau korespondensi kompilator/runtime. Pemutaran ulang dan kontrol
bukti yang diubah tersedia melalui
`verification/external/lean/check_typed_programs.py`.

`ProgramTotality` menurunkan kondisi keberhasilan persis dari IR bertipe ini.
Sebuah sertifikat memasok prakondisi masukan dan relasi keluaran; prakondisi
terlemahnya berlaku tepat ketika evaluator yang ada mengembalikan nilai yang
memenuhi relasi tersebut. Bukti domain-primitif dikomposisikan dengan kontrak
kelanjutan dan penyambungan program yang terbukti. Kondisi yang sama berlaku
melalui penurunan kode-berhingga, sehingga panggilan gagal yang tidak terpakai,
operan yang tidak terselesaikan, dan pihak yang dipanggil yang absen tidak dapat
menghilang dari argumen totalitas. Kondisi tertutup dapat diputuskan ketika
predikat keluaran dapat diputuskan. Hukum-hukum ini mencakup kode rakus berhingga;
penyelesaian sumber daya asli, eksekusi rekursif, dan korespondensi Branch/Fold
memerlukan bukti terpisah.

Kalkulus portabel asli memeriksa hukum pelestarian-makro umum yang sama,
termasuk korolari keterdefinisian dan refleksi-hasil-injektifnya. Referensi
terindeks-konteks, lingkungan heterogen, substitusi, dan penyambungan
kelanjutan adalah definisi terperiksa biasa. Lingkungan adalah produk dependen
turunan; bukti menggunakan induksi struktural dan transport identitas tanpa
mengasumsikan ekstensionalitas fungsi. Baik algoritma asli maupun pemeriksa
pemutaran ulang Lean independen memvalidasi sertifikat yang dihasilkan melalui
`verification/certificates/check_typed_programs.py`. Kontrol bukti yang diubah
menolak premis korespondensi dan injektivitas yang dihilangkan. Kontrol eksekusi
mencakup sort sumber yang digabung, sort antara khusus-target, instruksi gagal
yang tidak terpakai, dan penangkapan register.

Sertifikat asli menguantifikasi atas pembawa sort dan nilai semesta-dasar;
teorema Lean langsung mengizinkan tingkat semesta independen. Ini adalah hasil
pelestarian model. Korespondensi dengan elaborasi bahasa-sumber dan
kompilator/runtime aktual tetap menjadi kewajiban terpisah. Produsen sertifikat
bernama bukanlah elaborator bahasa-sumber Verum.

Pengamat parsial murni menggunakan status awal, operasi pembaruan, dan operasi
baca terpisah. Pemutaran ulang sepakat dengan lipatan daring pada setiap
riwayat peristiwa berhingga terurut. Komutasi status-awal, pembaruan, dan baca
menyiratkan pelestarian pengamatan yang persis dan refleksi keterdefinisian;
transport-transport ini dapat dikomposisikan. Produk mensyaratkan kedua
komponen: domain pembaruan dan bacaannya adalah irisan dari domain komponen
masing-masing. Pembacaan yang tidak terdefinisi tidak memblokir pembaruan
status secara diam-diam, dan produk yang tertunda tidak dapat mengembalikan
keluaran hanya dari satu komponen.

Pengamat dapat berbagi eksekusi pembaruan ketika mereka memiliki status awal
yang sama dan pembaruan parsial deterministik murni yang sama secara ekstensional
pada riwayat terurut yang sama. `VerumExternalReplay/SharedUpdates.lean`
membuktikan bahwa setiap pembacaan terpisah menerima status hasil yang sama.
Pembaruan yang gagal mempertahankan posisi kegagalan pertamanya, status
sebelumnya, peristiwa masukan, dan galat; menambahkan peristiwa tidak dapat
menghapus atau menggantikan penolakan tersebut. Nama, hash, atau keluaran sampel
yang sama tidak menetapkan premis tersebut, dan status host yang dapat diubah
secara tersembunyi membatalkannya. Hukum-hukum ini membenarkan pemfaktoran
komputasi model; kepemilikan asli, penjadwalan, dan biaya sumber daya tetap
memerlukan bukti korespondensi independen.

`VerumExternalReplay/SealedAppend.lean` mengikat bukti penambahan terperiksa ke
sumber, identitas riwayat pendahulu dan penerus yang persis, serta panjang
awalan penuh. Konten yang sama di bawah identitas berbeda tidak mengizinkan
penggunaan ulang. Bukti yang hilang memilih pemindaian yang ada; bukti yang
tidak cocok menolak batas tersebut. Induksi atas batas bersebelahan yang
diterima mempertahankan sumber dan peristiwa asli. Melanjutkan evaluator
pembaruan yang ada atas akhiran yang persis mempertahankan hasilnya, termasuk
penolakan pertama. Hukum-hukum ini mensyaratkan riwayat yang tidak dapat diubah
serta kesamaan peristiwa yang sah dan stabil; sebuah `Arc` dengan sendirinya
tidak membuktikan salah satu premis tersebut. Akuntansi kerja asli dan
kepemilikan yang dipertahankan tetap merupakan pemeriksaan terpisah.

`VerumExternalReplay/PersistentEvents.lean` menghubungkan hutan bongkahan yang
tidak dapat diubah ke daftar peristiwa terurut. Setiap cabang harus menyimpan
cache jumlah peristiwanya yang persis, dan panjang luar cuplikan harus sama
dengan jumlah di seluruh akarnya. Di bawah invarian ini, pencarian pohon dan
cuplikan sepakat dengan pengindeksan daftar, termasuk batas akhir. Penggabungan
bawaan terurut mempertahankan pendahulu diikuti oleh akhiran baru; penambahan
yang selesai mempertahankan indeks lama dan memaparkan indeks akhiran pada
offset yang benar. Melanjutkan evaluator pembaruan bersama oleh karena itu
mempertahankan hasilnya dan penolakan pertama. Ukuran bongkahan dan percabangan
yang dipertahankan berbeda tidak mengubah urutan peristiwa. Mengikat identitas
peristiwa ke pemilik runtime aktual, memeriksa transisi asli, dan membenarkan
batas keseimbangan atau sumber daya merupakan kewajiban terpisah. Hukum
representasi ini tidak menggantikan pemeriksaan kesamaan-awalan berbayar.

`check_persistent_history_export.py` memeriksa operasi penambahan asli yang
dibekukan terhadap representasi ini, dengan mempertahankan identitas cuplikan,
simpul, dan pemilik-masukan yang persis. Ia memeriksa penolakan kerja, urutan
publikasi, pengindeksan, dan jumlah pemilik yang dipertahankan; kapasitas
penyimpanan yang dilaporkan hanya diperiksa sebagai batas bawah. Bidang siklus
hidup yang hilang atau skema yang tidak dikenal menolak pemutaran ulang. Skema
tepi yang lebih kaya juga memeriksa pemilik penambahan yang dikembalikan, racun
setelah unwind pengukur-kerja, perilaku coba ulang, dan batas iterator
maju/mundur campuran. Label tidak menggantikan identitas pemilik; masa hidup
kursor mengikuti operasi yang direkam. Ekspor berhingga ini menggunakan asal
abstrak dan tidak menetapkan kepemilikan runtime fisik, perilaku panik sembarang,
atau kebenaran mesin secara keseluruhan.

`check_periodic_routing_export.py` memeriksa proyeksi perutean Otomatis asli
terpisah: setiap aksi fisik menerima paling banyak satu sewa akuisisinya, batas
periodik mempertahankan pemilik yang tertunda, dan penolakan retensi pertama
tetap melekat. Tanda terima yang diselesaikan harus mengonservasi hibah
aktualnya dan sepakat dengan total buku besar. Eksekusi asli independen
mencakup hak nol, materialisator yang dijeda, dan penolakan kapasitas di
beberapa jendela retensi. Eksekusi ini tidak memiliki petahana terpasang; mereka
tidak menetapkan retensi petahana atau keputusan bahaya, kepemilikan VM
tersembunyi, atau teorema penyempurnaan universal.

`VerumExternalReplay/ObservableLasso.lean` mencakup lintasan status berhingga
otonom yang menutup dengan kembali ke status sebelumnya. Untuk status `0..n-1`
yang menutup di `r`, proyeksi kronologis `i mod p` mempertahankan setiap transisi
tepat ketika periode positif `p` membagi `n-r`. Mencocokkan label persis setiap
status dengan label di `i mod p` kemudian mempertahankan semua pengamatan
berhingga melalui model eksekusi bersama. Transien internal yang tak terlihat
diizinkan: status `0,1,2,1,2,…` dengan label `0,1,0` menghasilkan siklus murni
yang dapat diamati `0,1,0,1,…`.

Kandidat valid terkecil adalah periode positif terkecil dari seluruh kata yang
dapat diamati tak berhingga. Sebaliknya, periode murni yang dapat diamati
positif apa pun menyiratkan bahwa panjang siklus mentah adalah kandidat yang
valid, sehingga penolakan menyeluruh atas keluarga kandidat terbatas membuktikan
ketiadaan periodisitas murni. Bukti ini menggunakan periodisitas di bawah sisa
dan pembagi persekutuan terbesar; ia tidak menyimpulkan periode dari sampel
berhingga saja. Periode yang dapat diamati nonminimal sembarang tidak harus
membagi panjang siklus konkret. Penggunaan asli mensyaratkan pembawa tertutup
lengkap, label persis yang tidak dapat diubah, dan korespondensi dengan eksekusi
pembaruan dan pembacaan aktual. Pengikatan revisi dan kepemilikan publikasi saat
ini adalah kewajiban tambahan; hasil ini tidak menetapkan periode lingkungan
fisik atau efisiensi akuisisi.

Konstruksi pengamat mengkhususkan teorema program-bertipe ke baris masukan
peristiwa dan kueri-baca heterogen sembarang. Substitusi register merepresentasikan
pengikatan masukan eksplisit, termasuk referensi berulang atau terurut ulang.
Baik pemeriksa asli maupun pemutaran ulang Lean independen memvalidasi sertifikat
pelestarian pengamat program-bertipe lengkap dan keterdefinisian melalui
`verification/certificates/check_partial_observers.py`. Teorema Lean langsung dan
kontrol bukti kausal diperiksa melalui
`verification/external/lean/check_partial_observers.py`. Pelestarian status
yang dikunjungi juga menggunakan kembali model eksekusi penyempurnaan-konservatif.

Setiap teorema menyangkut satu riwayat terurut dari asal terdeklarasinya.
Riwayat independen tidak dapat digabungkan dengan menjumlahkan status akhirnya,
dan status yang memadai untuk satu pengamat tidak harus mendukung pengamat
lain. Hasil ini mengasumsikan korespondensi primitif murni dan masukan yang
dinyatakan. Mereka tidak menetapkan pemelajar, adaptor runtime konkret,
asal-usul peristiwa fisik, atau biaya sumber daya. Ketidakterdefinisian semantik
dan anggaran pemeriksaan atau eksekusi yang habis adalah hal yang berbeda.

Format ekspor pengamat yang didukung dapat diperiksa terhadap model ini dengan
`verification/external/lean/check_observer_export.py`. Ekstraksi mempertahankan
pohon kode termiliki berhingga, panggilan leksikal, aritas operan terdeklarasi,
setiap instruksi rakus, keluaran eksplisit atau register-terakhir, dan pengikatan
masukan terurut. Penurunan menggunakan substitusi register dan penyambungan
terperiksa. Model semantik konkret merepresentasikan aritmetika 64-bit
terperiksa, pengepakan bita pemotongan, dan penolakan primitif yang persis.
Klasifikasi penolakan-primitif yang dipasok diperiksa secara eksplisit;
penolakan sumber daya tidak dapat disubstitusikan untuk ketidakterdefinisian
semantik.

Model operasional mempertahankan posisi henti, register awalan, jumlah pengiriman,
dan akuntansi kerja struktural. Penerimaan pengamat memeriksa lebar antarmuka
dan masukan, membagi kuota pengiriman antara pembacaan dan pembaruan, serta
membebankan pemilihan akar secara terpisah dari eksekusi tubuh. Teorema
`execute_projection` dalam
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
membuktikan bahwa setiap eksekusi berhingga yang selesai atau ditolak secara
semantik memiliki hasil parsial yang sama dengan penurunan bertipe. Penghentian
anggaran tidak memberi kesimpulan apa pun tentang keterdefinisian komputasi
murni.

Setiap kesamaan yang diekspor diperiksa oleh kernel Lean terhadap cuplikan
model privat. Laporan mempertahankan sumber bukti, mengidentifikasi bita model,
ekspor, dan pemeriksa, serta mengaudit aksioma teorema. Pengulangan yang gagal
menggantikan putusan sebelumnya; hanya laporan lengkap dengan `status: verified`
yang menetapkan penerimaan. Pengamatan aktual oleh karena itu dapat diperiksa
untuk penolakan persis dan kerja kumulatif, termasuk kegagalan setelah tubuh
selesai. Akuntansi ini memodelkan pengukur terbatas yang diekspor dan pencacah
64-bit, dengan pengikatan valid dan status anggaran yang dapat dijangkau. Ini
tidak menetapkan perilaku pengukur sembarang, batas waktu atau memori fisik,
kepemilikan asing, perilaku panik, atau asal-usul peristiwa. Kesesuaian berhingga
berbeda dari bukti universal atas runtime asing dan dari pemutaran ulang
sertifikat Verum asli.

Model siklus hidup dalam `VerumExternalReplay/ObserverOwnership.lean` memeriksa
identitas instans sebelum identitas status. Commit yang ditolak mempertahankan
persiapan aslinya dan membiarkan tujuan tidak berubah. Alokasi status baru
membatalkan persiapan sebelumnya bahkan ketika nilainya tidak berubah. Pembacaan
mempertahankan potongan yang tidak dapat diubah; percabangan memiliki pemilik
instans independen. Menghubungkan identitas ini dengan alokasi langsung dan
konstruktor privat merupakan kewajiban implementasi asing yang eksplisit; model
ini tidak menetapkan keamanan memori afine atau perilaku panik.

`VerumExternalReplay/ObserverInstallation.lean` memeriksa jalur instalasi
semantik: awalan penerima yang kompatibel tidak mengandung celah dan diputar
ulang dari status awal definisi. Riwayat yang dipertahankan yang bertentangan
di bawah asal yang sama ditolak. Pemeriksaan penolakan struktural mempertahankan
urutan asli: potongan yang tidak valid mendahului perbandingan riwayat,
perbandingan pelatihan mendahului perbandingan baru, dan konflik pertama
mendahului celah pertama. Potongan bersifat relatif terhadap kelahiran bahasa
masukan dalam jurnal; posisi peristiwa global tidak dapat menggantikan panjang
relatif tersebut. Penerimaan, kesetiaan asal, dan penolakan sumber daya runtime
tetap menjadi kewajiban terpisah.

`VerumExternalReplay/ExactNames.lean` membuktikan bahwa tabel tambah-saja berisi
kunci persis menetapkan nama yang stabil dan injektif dalam satu ruang nama
bersama. Sebuah kunci dapat berisi masukan penuh maupun keluaran terstruktur
sembarang. Nama yang ada tetap tersedia pada kapasitas; menolak kunci baru
mempertahankan tabel. Percabangan harus berbagi ruang nama agar jaminan ini
berlaku lintas cabang. Tabel independen dapat menetapkan angka yang sama untuk
kunci yang berbeda, sehingga label epok numerik yang sama saja tidak menetapkan
kepemilikan bersama. Ini adalah hukum model umum; pengamatan implementasi yang
dibekukan diperiksa secara terpisah.

`verification/external/lean/check_lifecycle_export.py` memeriksa ekspor siklus
hidup terpisah. Ia mempertahankan nilai terstruktur penuh, identitas sumber
bertipe, riwayat terurut, dan kelas identitas alokasi yang dipertahankan. Pemilik
berulang harus mempertahankan definisi dan muatan tidak dapat diubahnya;
percabangan dan persiapan baru harus memiliki identitas baru. Instalasi diputar
ulang secara independen dari awalan penerima. Pemeriksaan penamaan
mempertahankan tabel bersama lintas pengamatan serta memeriksa biaya
perbandingan dan perilaku penolakan.

Pemanggilan yang dapat dilanjutkan dapat melaporkan `Suspended` dengan fase
pengamatnya, alasan penolakan kerja atau pengiriman, jumlah pengiriman
kumulatif, dan keberadaan galat-pengukur eksplisit. Pemeriksa siklus hidup
mempertahankan ini sebagai penolakan sumber daya tanpa membangun laporan
eksekusi. Ia memeriksa monotonisitas anggaran yang dapat diamati dan membatasi
delta pengiriman hibah saat ini oleh jumlah pemanggilan kumulatif. Metadata ini
tidak membawa bingkai yang dipertahankan, operan, atau kepemilikan yang
diperlukan untuk melanjutkan. Kebenaran kelanjutan mensyaratkan bukti
transisi-status terpisah; pemutaran ulang eksekusi-selesai warisan tidak
menetapkannya.

`verification/external/lean/check_transfer_export.py` memeriksa kode yang
ditransfer terhadap kartu portabel asli dan tripel penginisialisasi/pembaruan/baca
berkorelasi terdeklarasinya. Pemberi skor persis mempertahankan alfabet beku
lengkap untuk setiap konteks, termasuk hasil yang tidak teramati, dan
mengelompokkan anak berdasarkan nilai baca penuh di dalam setiap konteks. Ia
memeriksa KT anak terhadap KT induk dan kemungkinan maksimum induk empiris,
menggunakan aritmetika persis serta ambang batas pemilihan dan risiko yang
ketat. Konfirmasi membandingkan skor gabungan dengan pelatihan dan menerapkan
ambang batas keluarga asli; ia tidak mensyaratkan skor baru-saja untuk lulus
secara independen. Penerima yang terpasang harus telah membeli pelatihan dan
mengonfirmasi validasi gabungan; menghitung ulang keputusan negatif dengan benar
tidak menetapkan penerimaan.

Instalasi dan status saat ini adalah batas pemutaran ulang yang terpisah.
Pemeriksa melipat awalan instalasi asli dan riwayat penuh saat ini terhadap
potongan yang dipertahankan masing-masing, memeriksa awalan yang tidak dapat
diubah dan bukti berikutnya, serta menolak cuplikan yang dipasangkan dengan
riwayat yang salah. Publikasi mencabangkan pengamat yang terpasang, sehingga
pemilik yang diterbitkan berbeda dari pemilik instalasi yang dipertahankan. Tanpa
pengamatan transisi, pemeriksaan ini hanya menetapkan nilai titik akhir dan
pemisahan identitas. Ketika jejak asli asalnya dipasok, pemeriksa mengikuti
commit susulan, percabangan publikasi, dan pembacaan dalam urutan aktualnya.
Setiap commit yang berhasil harus mengonsumsi peristiwa riwayat yang
dipertahankan berikutnya. Potongan sebelum/sesudah, nilai penuh, dan laporan
eksekusi tubuh yang dipaparkan harus sepakat dengan model independen; transisi
yang hilang, identitas yang digunakan ulang, dan laporan yang diubah ditolak.

Laporan tubuh diputar ulang dengan kerja model yang memadai. Mereka tidak
merekonstruksi anggaran kerja asli atau mensertifikasi biaya alokasi. Adaptor
ini juga tidak menetapkan asal-usul peristiwa fisik, transisi yang ditolak atau
tidak teramati, validitas waktu-henti sembarang, atau batas pemasukan seluruh
huruf.

`VerumExternalReplay/RetainedExecution.lean` memberi VM yang dipertahankan
bingkai eksplisit, lingkup leksikal, register, awalan argumen terselesaikan,
dan fase instruksi. Satu tampilan sumber yang tidak dapat diubah memasok
pengiriman, operan, dan keluaran terpilih setiap lingkup. Adaptor kode-berhingga
termiliki mempertahankan pengamatan ini; menyelesaikan sebuah instruksi tidak
menyalin daftar instruksi di sekitarnya. Eksekusi atomik, bertahap, dan tanpa
pengukur berbagi transisi dan antarmuka sumber yang sama.
`RetainedExecutionTrace.lean` membuktikan bahwa layanan yang diselesaikan dari
status yang sama dan semantik tetap memiliki status akhir dan hasil callback
terurut yang identik, terlepas dari pemotongan. Ia juga membuktikan kuota asli
yang tidak dapat diubah, penggunaan monoton, dan akuntansi yang persis lintas
hibah. Upaya yang ditolak tetap berada di riwayat layanan; hibah atomik
berukuran kurang yang dibuang tidak terakumulasi menjadi instruksi yang
diterima. Ini adalah hukum model; penerapannya pada suatu implementasi
mensyaratkan pengamatan transisi asli dan adaptor semantik eksplisit.

`VerumExternalReplay/WorkDrain.lean` memasok kontrak terminasi dan komposisi
untuk layanan yang menguras hibah kerja yang ada. Setiap callback yang
berlanjut harus mengurangi sisa kerja atau menurunkan peringkat fase yang
dipertahankan pada kerja yang tidak berubah. Langkah berbayar dapat mengatur
ulang peringkat; serah terima tak berbayar tidak dapat membentuk siklus. Sebuah
callback dapat alih-alih menyerah secara eksplisit, mempertahankan statusnya
dan mengembalikan kendali tanpa mengklaim penyelesaian. Hibah nol tidak pernah
memanggil callback, serta serahan, hasil selesai, dan penolakan mempertahankan
status persis, sisa kerja, dan efek terurutnya.

`GuardedDrain.lean` membangun kontrak kemajuan ini dari penjaga runtime.
Callback tertunda yang meningkatkan kerja ditolak; yang tidak membelanjakan
kerja dan tidak menurunkan peringkatnya akan menyerah. Penjaga mempertahankan
semua status callback, kerja, dan efek, serta mempertahankan hasil siap/ditolak
yang telah dikembalikan. Ia tidak menyembunyikan pengukur yang tidak valid
dengan memotong nilainya. Akuntansi kerja-terbatas oleh karena itu tetap
mensyaratkan pengukur yang monoton. Pengodean peringkat berhingga yang terbukti
mempertahankan perbandingan leksikografis dari ordinal terbatas terbalik,
tingkat siklus hidup, dan fase lokal, tanpa menambahkan aritmetika ke
implementasi asli. Membalikkan ordinal tak terbatas tidak akan memberikan
argumen terminasi yang sama.

Pengemudi menggunakan callback yang dipasok secara langsung, tanpa batas
iterasi sembarang atau biaya tambahan untuk perulangan luar. Bukti
mengomposisikan invarian callback, akuntansi, dan korespondensi transisi, serta
menolak eksekusi terpotong yang masih memiliki kerja dan kemajuan tertunda.
Menerapkan kontrak ini pada layanan asli mensyaratkan bukti untuk peringkat
kemajuannya dan setiap callback aktual, termasuk penolakan sumber daya.
Pencacah akhir yang sama atau pemutaran ulang perulangan penilaian dalam saja
tidak menetapkan korespondensi tersebut. Kontrak ini juga tidak membuktikan
batas waktu dinding atau terminasi di dalam callback asing.

`check_guarded_driver_export.py` memeriksa pengamatan pengemudi asli yang
dibekukan terhadap `GuardedDrainTrace.lean`: setiap hibah kerja, pasangan
kerja/peringkat callback, dan serahan eksplisit atau kehabisan harus mengikuti
penjaga dan mempertahankan kontinuitas di dalam hibahnya. Hibah nol tidak
dapat berisi callback. Pemeriksaan ini menggunakan rentang ordinal, tingkat, dan
fase berhingga dari representasi asli yang diekspor. Asal-usul sumber dan
biner harus ditetapkan secara terpisah. Pengembalian luar siap dan ditolak
mengikuti cabang sumber yang diinspeksi; paket tidak mengamati nilai
pengembalian luar tersebut secara terpisah. Proyeksi peringkat juga mengabaikan
muatan transaksi yang dipertahankan, sehingga pemutaran ulang ini tidak
menetapkan kepemilikan penerima atau VM yang lengkap.

`check_service_export.py` memeriksa operasi aktual di dalam layanan yang
dipertahankan: penyelesaian validasi, gerbang publikasi berbayar, persiapan
penerima, dan instalasi. Setiap operasi yang diekspor harus menyambung dengan
proyeksi cuplikan lengkap pendahulunya. Pemeriksa pengemudi yang ada
memverifikasi konsumsi kerja, kemajuan fase, dan penghentian; hasil luar yang
diamati secara terpisah harus sepakat dengan operasi akhir. Hibah nol tidak
mengandung operasi, dan baik galat publikasi maupun penerima yang diblokir
mempertahankan fakta kerja dan kepemilikan aktualnya.

Adaptor memeriksa identitas upaya, definisi, publikasi, penerimaan tanda
tangan, dan lantai terpasang dalam setiap jejak. Garis keturunan fisik dan
ordinal tetap tetap selama layanan; instalasi memajukan epok keluaran sambil
mempertahankan pengikatan sumber asli. Identitas Arc adalah label lokal-proses
opaq, sehingga eksekusi independen dibandingkan melalui penamaan ulang bijektif
dalam setiap jejak. Hasil publikasi yang didukung mempertahankan tanda tangan
yang menunggu sumbernya. Cuplikan mengabaikan muatan VM, status alokasi, dan
entri antrean lainnya; pemeriksaan ini menetapkan korespondensi kontrol dan
kepemilikan yang diekspor, bukan penyempurnaan VM lengkap, kebenaran FIFO, atau
terminasi di dalam callback.

`check_preaction_export.py` memeriksa batas pendaftaran yang dipaparkan.
Prediktor yang dipertahankan harus sepakat dengan alokasi kueri/peristiwanya,
dan penjaga cuplikan saat ini yang asli harus sepakat dengan identitas revisi
dan skor-terpelajar milik prediktor. Pemilik bercabang tetap berbeda bahkan
ketika nilainya cocok. `RetainedOwnership.lean` memeriksa setiap pendaftaran
terhadap pengikatan sebelumnya: alokasi sampel, kueri, peristiwa, dan prediktor
yang dipertahankan tidak dapat berubah di bawah kunci pemilik/pemanggilan yang
sama. Penghapusan atau penggantian yang teramati memensiunkan pengikatan
tersebut, yang tidak dapat muncul kembali nanti. Properti ini berkomposisi di
seluruh urutan titik pemeriksaan yang diterima, termasuk pengamatan pemilik yang
tidak terkait. Evaluasi terdaftar dan terlambat dibandingkan dengan pendaftaran
yang teramati sebelumnya dan identitas pemanggilan yang selesai. Titik
pemeriksaan pemanggilan yang dipasok harus mengikuti model fase: pembatalan dan
pengiriman tak dikenal tidak dapat menjadi penyelesaian. Model memasok jalur
transisi yang mungkin di antara titik pemeriksaan; fase antara yang dihilangkan
tidak diperlakukan sebagai pengamatan.

Adaptor juga memeriksa bahwa penolakan pemanggilan dan target yang dipaparkan
mempertahankan garis depan runtime, pendaftaran, dan penerima. Predikat
kecocokan-tangkapan asli tetap merupakan pengamatan: paket ini tidak secara
terpisah memaparkan masukan kesamaan slot dan keberadaannya. Konstruktor privat
pendaftaran menghubungkan prediktor ke cuplikannya; memeriksa bidang yang
dipaparkan tidak membuktikan konstruktor tersebut atau alokator. Muatan
transaksi tertunda, penjadwalan daftar, eksekusi VM, dan aritmetika skor
memerlukan buktinya sendiri. Label fase saja tidak dapat menetapkan kepemilikan
melalui prediksi, pengamatan, dan pembelajaran.

`verification/external/lean/check_retained_execution_export.py` memutar ulang
pengamatan mesin asli yang dibekukan terhadap `RetainedNative.lean`. Ia
memeriksa bingkai terikat-sumber, operan terselesaikan, urutan callback, penjaga
aktif, urutan penerimaan, pembebanan kerja parsial, dan laporan yang
mengonsumsi. Panggilan primitif yang terputus mempertahankan racun dan kerja
yang dibebankannya; tidak ada nilai kembalian yang diciptakan untuk suatu
unwind. Eksekusi utuh dan terpotong harus berbagi sumber, semantik, dan otoritas
masukan aktualnya sebelum status akhir dan aliran callback-nya dibandingkan.

`verification/external/lean/check_retained_invocation_export.py` memperluas
batas ini ke panggilan yang melingkupinya. Ia memeriksa kepemilikan potongan
dan masukan yang dipertahankan, awalan pengikatan berbayar, kuota asli yang
tidak dapat diubah, biaya pengiriman per layanan, pelestarian tubuh yang
selesai di seluruh kerja keluaran yang ditolak, serta pembacaan terpilih atau
pembaruan yang disiapkan. Nilai pengikatan dan keluaran diputar ulang secara
independen di Lean; kelas identitas alokasi dan cuplikan pembungkus antara
diperiksa oleh protokol ekstraksi. Kedua pemeriksa tidak mengautentikasi
pengekspor ataupun membuktikan kemurnian callback sembarang, keberhasilan
alokasi, perilaku instalasi dan commit yang tidak teramati, atau kebenaran asli
universal.

`VerumExternalReplay/AffineService.lean` memisahkan kepemilikan yang
dipertahankan, hasil yang dikonsumsi, dan peracunan. Hukum umumnya membuktikan
bahwa percobaan ulang yang telah dikonsumsi mempertahankan hasil sebelumnya dan
tidak dapat mengubah muatan atau memancarkan efek; racun lebih diutamakan
daripada konsumsi. Klasifikasi galat bersifat independen dari kepemilikan:
kegagalan sumber daya terminal mengonsumsi panggilan, sementara penangguhan pada
batas asli yang tidak dapat diubah mempertahankan status tanpa menjanjikan
kemajuan lebih lanjut.

Adaptor pemanggilan mempertahankan cacat status-terminal skema asli dan
secara eksplisit mendukung skema yang telah dikoreksi. Percobaan ulang terminal
yang dikoreksi mempertahankan `AlreadyReturned`, `Undefined`, atau `Resource`
sebagaimana mestinya, tanpa kerja, callback, atau publikasi berulang. Pemutaran
ulang mengikat pengembalian normal dan penjaga entri ke model siklus hidup
afine. Pengamatan yang dipertahankan menguji coba ulang melalui panggilan yang
melingkupinya; mereka tidak menguji penjaga terkonsumsi dari pemanggilan
langsung atau setiap proyeksi klasifikasi dan keterlanjutan. Cabang-cabang
tersebut memerlukan pengamatan aslinya sendiri. Lulusnya pemutaran ulang
berhingga ini juga tidak mengesampingkan kegagalan dalam rangkaian integrasi
produsen yang lebih luas.

`VerumExternalReplay/RetainedNames.lean` memodelkan satu perbandingan atau
penyisipan yang diterima dalam pemindaian nama-persis yang dapat dilanjutkan.
Invarian awalan-terperiksanya bertahan terhadap penambahan tabel bersama. Kerja
yang ditolak mempertahankan kursor; penamaan yang berhasil memproyeksikan ke
interner yang persis dan mempertahankan injektivitas lintas cabang. Ini
mensyaratkan kunci penuh dan pemilik ruang nama yang sama, pembaruan tambah-saja
terserialisasi, perbandingan persis, dan alokasi yang berhasil. Ini tidak
menetapkan korespondensi dengan kelanjutan asli tanpa pengamatan statusnya.

`verification/external/lean/check_retained_names_export.py` memeriksa ekspor
terpisah dari kursor penamaan asli setelah evaluasi tubuh. Hibah nol- dan
satu-unit diperiksa terhadap transisi pemindaian-dipertahankan. Ekspor membawa
identitas kursor dan pemilik-masukan aktual, kueri penuh dan nilai terpilih,
potongan asli, dan ruang nama milik-kursor. Penambahan saudara secara kronologis
dan hibah kapasitas diperiksa terhadap tabel yang sama. Cuplikan yang hilang,
kunci yang diganti, dan kemajuan yang tidak teramati ditolak. Batas ini
mencakup penamaan; ia tidak memverifikasi evaluasi VM sebelumnya atau
mengautentikasi identitas penunjuk yang diekspor. CI memutar ulang pengamatan
kursor asli asalnya yang dibekukan dan menolak kepemilikan masukan, posisi
pemindaian, hasil saudara, tabel bersama, dan batas kapasitas yang diubah.
Kueri yang dipertahankan juga harus berbagi pemilik masukan asli aktual dan
konten lengkapnya dengan panggilan yang menghasilkan nilai terpilih.

Adaptor semantik pengamat-terakuisisi memodelkan operasi 64-bit terperiksa,
jejak peristiwa tertua-lebih-dulu, kueri, dan hasil terstruktur. Kapasitas
jejak primitif adalah penolakan sumber daya; data yang hilang adalah
ketidakterdefinisian semantik. Kontrol positif sintetis dan ekspor-rusak
memvalidasi pemeriksa itu sendiri. Penerimaan suatu implementasi mensyaratkan
ekspor dibekukan aktual dan identitas produsen terekamnya lulus pemutaran ulang;
kontrol tersebut saja bukanlah bukti runtime. Batas ini mengecualikan kegagalan
alokator, pengukur sembarang, target 32-bit, kebenaran pembelajaran, dan
pendaftaran bawaan.

Versi adaptor bersifat eksplisit. `AcquiredV1` mempertahankan format peristiwa
warisan; `AcquiredV2` mensyaratkan bidang `pose` opsional pada setiap peristiwa
dan mendukung `Unit`, `Zero`, `EmptyTrace`, `Identity`, `EventPose`, dan
`QueryPose`. Pose historis yang absen menghasilkan penolakan data-hilang,
sedangkan nol yang hadir adalah suatu nilai. Versi, primitif, bidang, dan
kombinasi versi yang tidak dikenal ditolak; bidang baru tidak pernah
disimpulkan dari status langsung saat ini.

`VerumExternalReplay/SensoryPort.lean` menentukan cuplikan sensorik tidak
dapat diubah sebagai bita skema dan tubuh yang persis yang ditangkap bersama
pengamatan. Keberadaan port adalah bagian dari identitas antarmuka; isi muatan
tetap berupa data biasa. Muatan kosong yang hadir berbeda dari port yang absen.
Pembacaan peristiwa dan kueri memaparkan bita tertangkap yang sama, dan bendera
antarmuka palsu tidak dapat memproduksi data yang hilang. Model ini mendukung
panjang bita dan akses terindeks tanpa menafsirkan skema atau memulihkan
konten dari kunci ringkas.

Bukti mempertahankan nilai tertangkap di bawah penambahan riwayat mendatang dan
menetapkan kesepakatan antara pembaruan daring dan pemutaran ulang atas
peristiwa lengkap. Instalasi menolak muatan atau keberadaan yang berubah bahkan
ketika bidang skalar lama cocok.
`verification/external/lean/check_sensory_export.py` memutar ulang ekspor
siklus hidup sensorik asli yang dibekukan dengan definisi `AcquiredV3`
eksplisit. Format ini menggunakan `sensory: true` untuk port sumber yang hadir
dan objek skema/tubuh untuk muatan tertangkap; port dan muatan yang absen
menghilangkan bidang tersebut. Nilai false eksplisit, null, nilai non-bita, dan
bidang tak dikenal ditolak. Adaptor mempertahankan metadata antarmuka palsu
sehingga model harus mereproduksi penolakan data-hilang yang dilaporkan.
Adaptor warisan mempertahankan kosakata tertutupnya.

Ekspor gabungan memilih adaptor eksplisit yang sama untuk inisialisasi, tata
bahasa struktural, program termaterialisasi, status yang dipertahankan, dan
pemutaran ulang riwayat. `AcquiredV3` juga mendukung port biasa tanpa data
sensorik dan primitif `Succ` terperiksa; mendeklarasikan `AcquiredV2` tidak
mengotorisasi primitif tersebut. Penamaan struktural dan terindeks dapat
membawa `declared_triples: null`, tetapi deklarasi keluarga berkorelasi
non-null memerlukan adaptornya sendiri. Bidang tak dikenal tetap merupakan
galat.

Bagian pemutaran ulang fisik membawa satu definisi dan bertaut ke instalasi
berhasil yang pertama. Verifikasi memeriksa awalan riwayat terpasang lengkap,
lipatan akhiran dari status terpasang, lipatan penuh dari penginisialisasi,
dan kesamaan status semantik langsung dan yang diputar ulang yang dilaporkan.
Penolakan riwayat-berubah mempertahankan permintaan instalasi lengkap. Ketika
ekspor menghilangkan potongan instans sebelum/sesudah, ia tidak memasok bukti
pelestarian bingkai-langsung. Nilai pemutaran ulang fisik tidak memiliki
pengenal pemilik terpisah; muatan yang sama tidak menetapkan identitas nominal.
Kepemilikan diperiksa melalui operasi siklus hidup yang benar-benar memasok
pengenal tersebut. Pemeriksaan berhingga dan hukum model universal ini tidak
menetapkan waktu tangkapan perangkat asli, kepemilikan alokator, atau
korespondensi untuk eksekusi asli sembarang.

`VerumExternalReplay/SignatureCatalogues.lean` memisahkan publikasi tanda tangan
yang tidak dapat diubah dari pemilihan panggilan awal, pembaruan, dan baca yang
khusus bagi konsumen. Identitas sumber dan semantik eksekusi harus sepakat
sebelum fase apa pun disertakan. Ketidakcocokan port dapat mengecualikan
pembaruan atau pembacaan sementara tetap mempertahankan penginisialisasi. Hukum
proyeksi universal mempertahankan urutan serta identitas tanda tangan dan tubuh
yang persis; nomor versi yang sama atau program tercetak yang sama tidak dapat
menggantikan pemilik nominal.

`verification/external/lean/check_signature_catalogue_export.py` memutar ulang
transisi katalog yang diekspor secara independen. Ia memeriksa penelusuran
induk, indeks fase, identitas tubuh, aritas, kerja berbayar, penolakan
kapasitas, dan serah terima konstruktor. Kelanjutan harus dimulai pada status
dipertahankan yang teramati di bawah sumber, semantik, dan port yang sama;
kapasitas dapat meningkat saat dicoba ulang. Serah terima yang berhasil
mensyaratkan katalog yang lengkap dan belum diambil serta hanya mengubah status
pengambilannya. Kegagalan alokasi tidak dimodelkan sebagai penolakan kapasitas.

Laporan pemutaran ulang memisahkan peristiwa katalog terperiksa dari peristiwa
publikasi, penautan, pengantrean, pembekuan, dan eksekusi yang tidak diperiksa.
Bukti berhingganya tidak menetapkan eksekusi VM sembarang atau penerimaan
empiris. Ekspor mempertahankan pemilik tanda tangan dan tubuh tetapi tidak
mengidentifikasi setiap instans pustaka yang dapat diubah setelah penelusuran
selesai. Akibatnya, nilai status dipertahankan yang cocok tidak dapat
mengautentikasi kepemilikan di antara instans berbeda dengan isi yang identik.

`VerumExternalReplay/SourceCalibration.lean` memodelkan kalibrasi milik-sumber,
pemeriksaan prapenerbangan terbatas, dan kepemilikan token-tersiapkan. Relasi
representasinya membandingkan keanggotaan dukungan sambil mempertahankan
metadata sumber, revisi, dan pemilik yang persis; peta asli terurut tidak harus
sama dengan daftar berurut-penyisipan.

`verification/external/lean/check_source_calibration_export.py` memeriksa
transisi profil yang dibekukan, penolakan prapenerbangan bertipe, cuplikan
deklarasi tidak dapat diubah, dan gagap layanan. Ekspor kalibrasi berversinya
menambahkan ordinal reservasi prospektif dan identitas baris-pembuka. Model
reservasi yang ada memeriksa bahwa deklarasi membelanjakan ordinal berikutnya
sebelum pemasukan, bahwa upaya yang dipertahankan mempertahankannya, dan bahwa
pengamatan fisik tidak mengalokasikan atau mengembalikan pandangan. Baris pembuka
harus mengikuti batas kalibrasi yang dibekukan dalam urutan sumber. Skema
warisan tetap ketat dan tidak memasok bukti tersebut. Ini adalah proyeksi
pemilik penemuan yang terlihat; mereka tidak menetapkan inventaris risiko
global, identitas alokasi aktual, atau kesetiaan muatan baris. Status awal
adalah batas yang dipasok. Laporan mengidentifikasi proyeksi lapisan-potongan,
token tersiapkan, dan tulang punggung materialisator yang hilang secara
terpisah: kesepakatan profil saja tidak dapat menetapkan kepemilikan atau
kausalitas operasi tersebut. Akuntansi kerja logis tidak membuktikan penelusuran
cuplikan yang persis. Pemeriksaan ini menetapkan korespondensi berhingga untuk
proyeksi yang dinyatakan, tanpa membuktikan agenda pengamat lengkap atau
validitas statistik.

`VerumExternalReplay/ActionCapture.lean` memisahkan pengamatan hasil suatu
aksi dari pengamatan kelahiran yang dilanjutkan di kemudian hari. Masing-masing
memiliki keberadaan opsional independen; data terminal yang hilang tidak dapat
direkonstruksi dari status saat ini atau yang dilanjutkan. Aksi yang gagal dapat
memasok hasil hanya ketika terminalnya milik operasi aksi yang sama dan
memiliki lingkup aksi. Kegagalan asli, termasuk detail diagnostiknya, tetap
merupakan kegagalan. Data yang dilanjutkan mensyaratkan hasil terminal yang
berhasil dengan pelanjutan; mereka tidak mengubah pengaktifan ulang yang gagal
menjadi keberhasilan.

Target semantik lengkap mempertahankan jenis hasil yang teramati dan bita
skema/tubuh yang persis. Status pelanjutan bersifat terpisah. Penerus yang
berlanjut adalah hasil untuk langkah atau penolakan biasa, kelahiran tersendiri
untuk pengaktifan ulang yang berhasil, dan absen setelah kegagalan atau terminal
yang dihentikan. Penjaga penerus membandingkan dua pengamatan yang hadir secara
persis. Lolos dengan data yang hilang tidak menetapkan kesamaan apa pun dan
tidak memasok bita yang hilang.

Model mempertahankan potongan pengiriman dan pengamatan pra-aksi secara terpisah
dari penyelesaian. Ia menolak lampiran untuk aksi yang berbeda dan menurunkan
kueri hanya dari permintaan yang dipertahankan. Memulai pemanggilan mengosongkan
slot tangkapan sebelumnya, termasuk ketika nilai aksi berulang. Permintaan
mempertahankan nilai aksi penuh; kueri sensorik menggunakan pengode bita yang
dipasok secara eksplisit. Ini tidak menetapkan serialisasi injektif atas tipe
aksi sembarang.

`VerumExternalReplay/ActionTargetWire.lean` mengodekan jenis hasil dan kedua
bidang sensorik berbatas-panjang. Dekodernya adalah invers kiri untuk bidang
yang panjangnya muat ke dalam bilangan bulat tak bertanda 64-bit, membuktikan
bahwa pengodean yang sama menyiratkan target semantik yang sama. Setiap
materialisasi yang berhasil didekode ke target asli dan muat ke dalam kapasitas
total-bita eksplisit. Alfabet bita penuh didukung; bidang kosong tetap berbeda
dari pengamatan yang absen. Keberhasilan alokasi asli adalah kewajiban terpisah.

`verification/external/lean/check_action_capture_export.py` memutar ulang
pengamatan konstruktor dan eksekusi terstruktur yang dibekukan. Ia memeriksa
penerimaan konstruktor atau penolakan persis, setiap bidang tangkapan yang
dikembalikan, bita target atau penolakan data-hilang, aksi bernilai-bita yang
dikirimkan, kueri sensorik pra-aksi yang dipertahankan, dan bita pemasukan
aktual. Tahap kegagalan, konteks, dan penyebab dipertahankan sebagai data.
Pemuat JSON bersama menolak kunci duplikat dan konstanta numerik non-JSON seperti
`NaN` dan `Infinity`, termasuk dalam metadata di luar proyeksi model. Dekoder
menolak bidang tak dikenal, hasil ambigu, dan pengamatan kapasitas-alokator
yang ekspor ini tidak memasok buktinya.

Pengamatan berhingga ini tidak menetapkan waktu tangkapan asli, kesamaan yang
sah untuk tipe aksi sembarang, pengosongan slot aktual, panggilan penjaga-penerus,
atau kesetiaan adaptor fisik. Hukum model umum yang bersesuaian tetap bersyarat
pada kewajiban implementasi tersebut. Baik kawat maupun pemutaran ulang tidak
menetapkan aturan keputusan atas prakiraan atau normalisasi atas subhimpunan
hasil yang mungkin yang diingat.

`verification/external/lean/check_joint_export.py` menerima ekspor produsen
gabungan yang terpisah. Ia menghitung ulang penginisialisasi dan laporan
eksekusi asli, status awalan-penerima, transisi percabangan, dan pemutaran ulang
penuh. Ia memeriksa tanda terima definisi nominal yang dipertahankan,
konsistensi keluarga/indeks/pandangan asli, dan aritmetika biaya Uniform atau
Kraft yang persis, sambil mempertahankan otoritas terdeklarasi kandidat.
Bilangan bulat asli yang besar mempertahankan representasi desimal kanonisnya;
mereka tidak pernah dibulatkan ke peringkat floating-point atau berukuran mesin.
Kata kode struktural dan metadata profil-penerimaan dipertahankan secara
eksplisit. Skema gabungan asli mempertahankan kata-kata ini tanpa menegaskan
korespondensi program. Skema saksi-struktural mencakup katalog tidak dapat
diubah aktual, alamat termiliki, alamat terdekode asli, dan kedua program
termaterialisasi. `VerumExternalReplay/StructuralNames.lean` secara independen
menghitung ulang pendekodean, pengodean, dan materialisasi panjang-gamma serta
lebar-tetap. Pemutaran ulang memeriksa katalog lengkap, lingkup operan, akar
terpilih, dan pustaka tertangkap, lalu mengikat hasilnya ke program
penginisialisasi, pembaruan, dan baca yang diakuisisi. Nama yang lolos
pendekodean dalam katalog tidak dapat diubah yang sama memiliki alamat
struktural unik. Pemeriksaan ini tidak membuktikan korespondensi indeks
enumerasi, kardinalitas tata bahasa, keterjumlahan Kraft, biaya pengukur-audit
yang persis, penerimaan statistik, atau evaluasi biaya floating-point. Deklarasi
tepercaya baru adalah premis produsen baru, bukan bukti independensi dari bukti
sebelumnya. CI juga memutar ulang ekspor asli yang dibekukan dari akuisisi
otomatis biasa, memeriksa penginisialisasi asli, tanda terima otoritas yang
dipertahankan, riwayat penerima, dan kesepakatan percabangan/langsung/pemutaran-ulang-penuh.
Riwayat panjang mengomposisikan kesamaan transisi yang diperiksa kernel tanpa
memperbesar batas bukti. Bukti ini mencakup produsen teridentifikasi dan
pengamatan yang diekspor; kontrol sintetis saja tidak menetapkan korespondensi
asli, dan perilaku baca gabungan tidak diekspor di sini.

`CompositionalFamily` membuktikan hitungan persis untuk ruang berhingga bebas
duplikat dari alternatif instruksi, pilihan operan, nama program-anak, dan
register keluaran. Sebuah cabang menyertakan kedua keluarga anak; sebuah lipatan
menyertakan keluarga tubuh lengkapnya. Hitungan menggunakan perkalian dan
penjumlahan tanpa mengenumerasi setiap nama. Ketergantungan harus mendahului
deklarasi induknya, serta pemilik berulang, anak yang hilang, dan lebar tubuh
yang tidak kompatibel ditolak. Kondisi cabang yang ditambahkan harus sesuai
dengan lebar indeks-masukan asli, bahkan ketika keluarga anak kosong. Sebelum
memproyeksikan aritas, konstruktor terperiksa generik memverifikasi identitas
primitif unik, nilai literal unik, dan himpunan alternatif instruksi yang tidak
kosong. Spesifikasinya membuktikan kondisi penerimaan maupun penolakan.
Primitif yang berbeda dapat berbagi aritas; panggilan tertangkap tetap merupakan
alternatif yang berbeda bahkan ketika tubuhnya sama, sesuai dengan kontrak
deklarasi asli. `check_compositional_census.py` memeriksa sensus deklarasi ini
dan penyebut pandangan-berbayar Uniform terhadap ekspor akuisisi asli yang
dibekukan. Kodek sumbernya mempertahankan identitas primitif produsen dan nilai
Bit/Sequence lengkap serta memvalidasi struktur program tertangkap. Kosakata
primitif dan nilai lainnya memerlukan kodek terikat-sumbernya sendiri.
Pemeriksaan ini tidak menetapkan bahwa program tertangkap berhasil dieksekusi,
ataupun pemetaan dari indeks enumerasi asli ke kata kode, kebenaran kodek-kata,
eksekusi VM Branch/Fold, batas sumber daya, atau kualitas akuisisi. Itu semua
memerlukan bukti korespondensi terpisah.

`DeclarationCoverage` membuktikan cakupan pohon program leksikal berhingga atas
alfabet primitif dan literal tetap yang tervalidasi. Ia menghitung batas terpisah
untuk instruksi per tubuh, kedalaman bersarang, dan lebar masukan anak. Setiap
pohon berbentuk baik termasuk dalam keluarga deklarasi berlapis di bawah batas
apa pun yang memenuhi persyaratan tersebut. Kedua tubuh cabang dipilih secara
independen dari katalog anak bersamanya; lipatan mensyaratkan port akumulator
dan elemen. Pemeriksaan keanggotaan mempertahankan lingkup operan, tubuh tidak
kosong, keluaran terpilih, dan lebar anak yang persis, serta teorema
kesahihannya mengesampingkan pohon yang cacat. Teorema ini menyangkut skema
deklarasi matematis. Pemeriksaan luapan konstruktor asli, batas retensi dan
alokasi, penamaan ulang dan materialisasi indeks-pustaka, transisi kursor, serta
kemajuan penjadwal memerlukan bukti korespondensi terpisah. Memperbesar batas
matematis tidak membuktikan bahwa mesin berhingga dapat membangun atau mencari
deklarasi yang dihasilkan.

Perlengkapan siklus hidup asli yang dipertahankan menguji penolakan commit asing
dan basi, commit berhasil, pembacaan yang dipertahankan dan saat ini, instalasi
dan pemutaran ulang penerima, kegagalan instalasi struktural, serta penamaan
persis lintas percabangan. Ia juga memeriksa kehabisan anggaran kanonis dan
kapasitas jejak terakuisisi melalui batas penolakan runtime aktual. CI memutar
ulang pengamatan ini terhadap model dan menolak mutasi yang memulihkan
klasifikasi penolakan yang salah. Penerimaan ini milik produsen dibekukan yang
teridentifikasi; perubahan sumber berikutnya memerlukan bukti baru, dan
kegagalan regresi asli yang tidak terkait tetap terpisah.

`verification/external/lean/check_physical_read_export.py` memutar ulang
pembacaan dan commit asli yang dipertahankan pada batas fisik terukur. Ia
memeriksa pemilik dan potongan kronologis, hasil kueri/pembaruan penuh dan
laporan eksekusi, port peristiwa sebelumnya, transisi ruang nama, dan perilaku
tabel terminal. Kueri hipotetis diperiksa sebagai kueri; korespondensi fisik
secara tambahan mensyaratkan pembacaan yang port dan namanya lengkap cocok
dengan status sebelum atau penerus yang terukur. Kunci `Next` mentah korpus dan
nama tabel-transisi yang diakuisisi diperiksa secara terpisah. Hasil `End` tidak
boleh memiliki penerus tabel, bahkan jika runtime telah melanjutkan episode lain.

CI mempertahankan pengamatan penerus dan terminal dibekukan yang lengkap dalam
perlengkapan terkompresi tanpa kehilangan. Asal-usulnya merekam ekspor asli,
JSON ringkas, biner produsen, dan hash sumber. Fakta jejak panjang dibuktikan
dari daftar peristiwa lengkap, dikompilasi sekali dalam cuplikan model privat,
dan diimpor oleh kumpulan klaim terbatas; setiap teorema yang dihasilkan
menerima audit aksioma yang sama.

Skema `synarc-physical-observer-read-v2` mensyaratkan metadata awalan-bawah
eksplisit. Pemeriksa saat ini menerima lantai pertama yang teramati tanpa
lantai bawah atau kamus tingkat, memeriksa bahwa lantai tersebut ada dan
menggunakan epok masukan dasar, serta membuktikan bahwa setiap masukan kueri dan
pembaruan sama dengan pengamatan mentahnya. Awalan tidak kosong mensyaratkan
bukti proyeksi tambahan dan ditolak. Skema warisan tidak menerima bidang baru
ini atau menyimpulkan nilainya. Koreksi skema apa pun yang diterapkan pada
ekspor yang dibekukan merekam hash asli maupun turunan dan mempertahankan setiap
pengamatan.

Pencarian hasil produsen dibekukan yang teridentifikasi cocok dengan identitas
sampel, epok, waktu, dan peristiwa lengkap, serta menolak beberapa rekaman yang
cocok. Ini adalah audit sumber produsen yang dipasangkan, terpisah dari
pemutaran ulang kernel atas pengamatan yang diekspornya. Pemutaran ulang
berhingga tidak menetapkan penerimaan anggaran-kerja asli, kesetiaan proyeksi
awalan-bawah umum, kesetiaan dunia sembarang, atau pemensiunan. Perubahan
produsen berikutnya memerlukan pemutaran ulang dibekukan yang baru; lulusnya
pengamatan ini tidak menyiratkan bahwa regresi asli yang tidak terkait lulus.

`VerumExternalReplay/ObserverRetirement.lean` menentukan pemensiunan bersyarat
dari pengamat terakuisisi parsial. Hanya tanda terima ketidakterdefinisian
semantik yang dimiliki oleh instans dan potongan saat ini yang dapat menghapus
pengamat yang gagal dan akhiran dependennya. Kosakata dan epok sebelumnya
dipulihkan sementara awalan yang bertahan mempertahankan status pengamatnya saat
ini. Penyimpanan tanda terima dibatasi, dan percobaan ulang mengonsumsi satu
kuota kerja bersama yang menurun secara ketat.

Pemensiunan mempertahankan rekaman fisik lengkap yang dipasok kepadanya. Sebelum
suatu aksi, ini mendukung percobaan ulang pemilihan dan persiapan ketika bahasa
sebelumnya masih menerimanya dalam sisa anggaran. Setelah suatu aksi, rekaman
yang dipasok harus sudah memuat aksi dan hasil yang di-commit. Kelanjutan
menciptakan tepi hanya ketika potongan asli memproyeksikan tepat pada epok yang
dipulihkan dan nilai berikutnya didefinisikan oleh pengamat yang di-commit yang
bertahan. Kehabisan sumber daya dan penolakan sumber-asing bukan merupakan
contoh penyangkal semantik. Ini adalah hukum model bersyarat: tanda terima yang
setia, transisi asli atomik, rekaman fisik, dan akuntansi kerja aktual
mensyaratkan bukti implementasi yang dibekukan. Kontrol model saja tidak
menetapkan korespondensi tersebut.

`check_retirement_export.py` memeriksa kontrak batas
`synarc-observer-retirement-v1`. Produsennya harus secara independen mencuplik
entri upaya langsung, titik tepat sebelum mutasi representasi pertama, dan
keluarnya. Cuplikan pracommit oleh karena itu menyertakan pembaruan sebelumnya
apa pun pada pengamat bawah yang bertahan. Baik tanda terima berhasil maupun
penolakan sumber daya dibandingkan dengan pengamatan ini; tanda terima tidak
dapat memasok bukti sebelum/sesudahnya sendiri. Pemeriksa memutar ulang hasil
`Undefined` bertipe, membandingkan identitas instans/status aktual dan port
fisik, mempertahankan awalan saat ini dan hasil yang di-commit, serta memeriksa
jurnal tambah-saja lengkap dengan biaya slot berbobot. Kerja yang dikonsumsi
sebelum penolakan berikutnya tetap dikonsumsi. Model menggunakan panjang jurnal
sebagai revisi logisnya; perbandingan terpisah memeriksa identitas potongan asli.
Cakupan asli dilaporkan secara terpisah untuk BeforeAct, AfterAct, dan awalan
bertahan yang tidak kosong. CI mempertahankan ekspor asli yang dibekukan yang
mencakup kedua batas aksi, penolakan sumber daya, dan pengamat bawah bertahan
yang dimajukan. Bita aslinya diputar ulang terhadap model, termasuk potongan
pracommit independen. Mutasi sintetis memeriksa perilaku penolakan. Bukti
berhingga ini tidak menetapkan kebenaran untuk eksekusi sembarang atau
menggantikan tinjauan atas kait cuplikan produsen.

`VerumExternalReplay/CommonDescriptionCost.lean` membuktikan hukum pemeringkatan
persis untuk korpus dan interpretasi pengodean tetap: meminimalkan biaya
deskripsi lengkap ekuivalen dengan memaksimalkan perolehan pengodean bersama
dikurangi biaya nama kandidat itu sendiri. Biaya konteks yang tidak dipilih
saling meniadakan hanya ketika tidak berubah; biaya domain dan nama tetap harus
dibayar. Bukti ini menggunakan grup aditif terurut yang persis, bukan
reasosiasi floating-point. Evaluasi logaritma yang benar, identitas korpus dan
alfabet bersama, bukti penerimaan, dan korespondensi penilaian asli tetap
menjadi kewajiban terpisah.

`VerumExternalReplay/EnumerableMass.lean` menentukan alokasi persis untuk
keluarga yang dapat dienumerasi tanpa mensyaratkan kardinalitas totalnya. Buku
besar massa-tersisa membatasi setiap jumlah parsial berhingga; bobot pandangan
berbayar secara independen adalah `1 / ((j + 1) * (j + 2))`. Menggabungkan
massa program dan pandangan mempertahankan batas tersebut. Untuk nama awalan
sepanjang `L`, massa yang dialokasikan tepat
`1 / (2^L * (j + 1) * (j + 2))`. Kata yang tidak valid atau tidak terpakai
tidak mendistribusikan ulang massanya, dan pengukuran berulang mensyaratkan nama
pandangan berbayar yang berbeda.

Model aritmetika dalam `VerumExternalReplay/ExactMass.lean` menggunakan penyebut
bilangan bulat positif dan perkalian-silang persis. Komposisi kodek
mempertahankan nilai terdekode maupun akhiran yang belum dibaca. Saksi
enumerasi terpisah memasok indeks stabil untuk setiap kode, pendekodean persis,
dan kerja kumulatif berhingga untuk mencapainya seiring anggaran tumbuh. Massa
positif saja tidak membuktikan penjadwalan yang adil. Hukum dekoder tingkat
antarmuka merupakan premis. Sertifikat bukti asli konkret dalam
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
menurunkan pendekodean pelestari-akhiran dan kebebasan-awalan untuk pohon
penguraian biner dengan penolakan eksplisit, termasuk bidang lebar-tetap, lubang
ordinal yang ditolak, batas gamma, dan pohon kelanjutan bergantung-nilai. Mereka
menurunkan subprobabilitas Kraft, massa gamma tak terpakai yang persis, harga
kata terangkai, serta jumlah berbayar-pandangan berhingga dan ekornya. Term
bukti yang sama diperiksa secara independen di Lean, dengan daftar aksioma
kosong. Ini adalah sertifikat portabel, bukan taktik bukti-sumber Verum
tambahan atau terjemahan Rust umum.

Untuk tajuk gamma/opcode yang dipancarkan dan sisa sembarang, sertifikat
membuktikan panjang persis `1 + opcodeWidth + 2*high + restLength`. Minimum
wajibnya menghasilkan batas harga-diadik yang optimistis. Kata penuh yang
dipancarkan tetap menentukan biaya kandidat; batas tajuk tidak dapat
menggantikan biaya tersebut.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
memutar ulang katalog, kata kode, dan tubuh termaterialisasi asli yang dibekukan
secara lengkap terhadap pengurai struktural independen. Ia memeriksa urutan
anak Branch/Fold leksikal, bidang leluhur/anggota/aritas rekursif, akhiran yang
belum dibaca sembarang, dan harga yang persis. Laporan membedakan kontrol
terpilih aktual dari entri katalog yang tidak terpakai, dan tanda terima
kandidat gabungan dari komponen terenumerasi mandiri. Mengubah pemilik, urutan
anak, tubuh, kata, tepi rekursif, atau harga akan ditolak. Pengamatan kerja
asli diperiksa untuk konsistensi aritmetika dan kuota; ini bukanlah teorema
biaya umum atau bukti kepemilikan penunjuk fisik.

Hukum kode universal dan pengamatan asli berhingga memiliki lingkup yang berbeda.
Korespondensi umum antara kodek Rust dan modelnya, penelusuran menyeluruh,
eksekusi VM rekursif, integrasi batas-pembukaan asli, dan kalibrasi statistik
tetap menjadi kewajiban terpisah. Protokol awalan tidak menafsirkan ulang nama
seragam-berhingga yang dipertahankan.

[Massa peristiwa terklasifikasi](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
membatasi probabilitas tujuan dari himpunan saling lepas dari hasil selesai yang
diklasifikasikan dengan benar: titik akhir bawah adalah massa yang diketahui
memenuhi tujuan; titik akhir atas adalah satu dikurangi massa yang diketahui
tidak memenuhinya. Kerja yang tidak dikenal, cacat, belum dikunjungi, atau
tidak berhenti tidak membenarkan normalisasi ulang massa-massa ini. Model
rasional persis menerima penyelesaian tujuan di luar pembawa mana pun yang sesuai
dengan sisa anggaran massa. Menambahkan bukti klasifikasi atau nama unik baru
dengan bobot lama yang tidak berubah mempersempit selang tersebut. Titik akhir
bawah yang secara ketat berada di atas titik akhir atas aksi lain menetapkan
pemeringkatan satu-langkah yang ketat.

[Proses STOP/BIT parsial](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
memasok bobot peristiwa-selesai untuk kernel biner kausal yang massa keluarnya
paling banyak satu. Bank KT beku dengan pemilih parsial adalah salah satu kernel
tersebut: pemilihan tak terdefinisi menyumbang nol tanpa mengondisikan jalur
yang tersisa. Setiap potongan berhingga mengenumerasi blok lengkap yang diikuti
oleh STOP akhir, memiliki nama unik dan massa total paling banyak satu, serta
memperoleh massa secara monoton seiring potongan tumbuh. Lebar blok positif
tetap membuat nama kawat yang diratakan menjadi injektif. Bobot-bobot ini dapat
langsung diumpankan ke hukum peristiwa-terklasifikasi. Memetakan penolakan atau
nonterminasi asli ke pemilihan tak terdefinisi, penguraian yang setia, dan
kemurnian pemilih tetap mensyaratkan korespondensi implementasi; teorema ini
tidak menetapkan terminasi hampir-pasti atau prosedur keputusan yang dapat
dieksekusi untuk divergensi.

Ini adalah hukum model Lean yang dapat digunakan ulang. Bobot peristiwa-selesai,
callback klasifikasi yang setia dan murni, serta korespondensi antara prakiraan
terpelajar dan dinamika fisik tetap menjadi premis. Batas pencarian awalan
tidak dapat memasok massa peristiwa selesai. Semantik ukuran-tak-berhingga dan
korespondensi implementasi asli memerlukan bukti terpisah.

`VerumExternalReplay/CanonicalProduct.lean` membuktikan kapan hasil kali
rasional persis dapat melewati lintasan normalisasi kedua setelah pembatalan
silang. Kedua masukan harus sudah memiliki pembilang dan penyebut yang koprima;
pasangan yang dihasilkan kemudian sama persis dengan hasil kali biasa yang
dinormalisasi penuh. Pembilang nol didukung, sedangkan pembagian mensyaratkan
pembagi positif. Saksi kanonis yang dibawa oleh akumulator mempertahankan
invarian ini di seluruh perkalian. Pecahan mentah tidak dapat memperoleh saksi
tersebut tanpa normalisasi atau bukti. Perbandingan ketat mempertahankan hasil
persisnya. Model ini juga membuktikan terminasi dan kebenaran reduksi sisa
Euklides yang persis, termasuk pengurutan operan awal dan jalur cepat satuan.
Menerapkan hukum ini ke pembantu aritmetika asli tetap mensyaratkan pemeriksaan
konstruktor, batas mutasi, dan perilaku kegagalannya; teorema aritmetika saja
tidak memasok batas waktu eksekusi.

`VerumExternalReplay/AdditiveTraversal.lean` membuktikan pencarian produk
menyeluruh berdasarkan jumlah biaya komponen. Setiap lapisan biaya harus
berhingga, tidak mengandung duplikat, dan mendeskripsikan keanggotaannya secara
persis. Setiap tupel yang diterima kemudian termasuk dalam satu ember dan
dicapai dalam awalan berhingga, bahkan untuk dukungan tak berhingga. Dukungan
berhingga dapat memiliki ukuran berbeda atau kosong. Instans diadik menyimpan
ordinal nol sendirian dan mengelompokkan ordinal positif ke dalam
`[2^(e-1), 2^e)`; pemotongan mempertahankan nilai komponen asli. Posisi
penelusuran bukanlah pengganti untuk nama yang ada atau alokasi probabilitas.
Ini adalah jaminan enumerasi, bukan batas waktu eksekusi atau kerja asli;
implementasi yang dapat dilanjutkan harus secara terpisah mempertahankan kursor
dan asal-usulnya.

`VerumExternalReplay/RectangularNames.lean` mempertahankan nama asli ketika
produk persegi panjang berhingga mengubah urutan layanannya. Koordinat
komponen maksimum memilih sebuah cangkang; ukuran kotak yang dipotong dan urutan
seri eksplisit mendefinisikan peringkat aslinya. Pendekodean pencarian-biner
dan pemeringkatan adalah invers pada domain validnya, dan tupel valid yang
berbeda memiliki nama yang berbeda. Nama di luar rentang dan produk kosong
ditolak. Bukti menggunakan bilangan asli tak terbatas; implementasi kata-mesin
secara tambahan mensyaratkan aritmetika antara yang dapat direpresentasikan.
Pencacah layanan tidak dapat menggantikan nama asli, dan nama berikutnya dari
sebuah kursor tidak mengidentifikasi materialisator yang sudah dipertahankan.
Kepemilikan runtime dan korespondensi jeda memerlukan bukti terpisah.

`VerumExternalReplay/ExactCardinality.lean` membuktikan pelestarian hitungan
struktural berhingga ketika hasil selesai dimemoisasi oleh identitas pemilik
tidak dapat diubah. Peringkat ketergantungan yang menurun membangun hitungan
unik untuk graf deklarasi asiklik. Referensi berulang tetap menyumbang faktor
pilihan independen: cabang yang menggunakan anak yang sama dua kali menyumbang
kuadrat dari hitungannya. Hitungan yang sama tidak membuat pemilik berbeda
dapat dipertukarkan.

Kumpulan operan mencakup masukan, literal, dan register sebelumnya. Memangkas
alternatif beraritas-positif mensyaratkan kumpulan operan nol pada setiap posisi
yang direpresentasikan; alternatif nol-aritas mempertahankan tupel operan kosong
tunggalnya. Bahasa anak yang kosong mengembalikan nol tanpa entri memo.
Publikasi hanya memaparkan hitungan selesai, dan induksi atas publikasi
mempertahankan ketepatan. Rekurensi mencakup pilihan register keluaran untuk
setiap tubuh tidak kosong. Ini adalah hukum model aritmetika dan tingkat
penyelesaian. Pengujian asli yang dibekukan memeriksa sensus konkret, penggunaan
ulang, dan perilaku penolakan; mereka tidak menetapkan bijeksi enumerasi asli
universal, latensi bigint terbatas, atau kemajuan alokasi.

`check_dyadic_ownership_export.py` memeriksa proyeksi kepemilikan diadik
berhingga yang diekspor terhadap model nama-asli dan penelusuran-aditif. Setiap
pemilihan yang diterbitkan memiliki satu pemilik yang dipertahankan; nama
enumerasi yang tertunda terpisah dari kerja yang diterbitkan. Pemeriksaan
mempertahankan identitas penginisialisasi sementara materialisasi dijeda,
mensyaratkan kerja yang dievaluasi sebelum promosi, dan mempertahankan penolakan
yang dilaporkan saat memindahkan kerja ke himpunan tak dikenal. Langkah
kerja-nol dan perpanjangan kapasitas mempertahankan status yang diekspor. Format
ini berversi secara eksplisit dan tidak mundur ke interpretasi keluarga
berkorelasi.

Format kepemilikan yang lebih kaya secara tambahan memeriksa identitas
penginisialisasi melalui promosi, identitas pencarian dan sumber yang persis
saat mematerialisasikan, serta otoritas, indeks, dan penyebut pandangan-berbayar
secara bersama-sama. Alasan penghentian bertipe membedakan kekurangan kerja
dari batas pengiriman yang tidak dapat diubah; keterlanjutan juga bergantung
pada status eksekusi yang dipertahankan. Operasi coba ulang yang ditolak secara
eksplisit mempertahankan status yang dipertahankan. Perpanjangan kapasitas
mengambil maksimum dari batas yang ada dan hibah yang diminta, sehingga hibah
yang lebih kecil adalah tanpa-operasi. Pemilik dan penolakan yang diparkir harus
tetap utuh atau berpindah bersama ke dalam himpunan tak dikenal; kandidat yang
selesai tidak dapat kembali ke materialisator sebelumnya. Bidang wajib yang
hilang menolak pemeriksaan alih-alih memilih interpretasi yang lebih lama. Teks
diagnostik opaq tidak digunakan sebagai semantik VM.

Format dengan otoritas asal-usul juga mempertahankan pemilik tata bahasa persis
dan otoritas sumbernya melalui materialisasi, promosi kandidat, dan pendaftaran
anggota. Tata bahasa yang dipertahankan memetakan ke satu otoritas yang tidak
dapat diubah; tata bahasa yang berbeda dapat berbagi satu otoritas. Otoritas
sumber dan asal-usul menggunakan satu ruang nama identitas, sementara identitas
tata bahasa, pencarian, penginisialisasi, dan pandangan-berbayar tetap
terpisah. Asal-usul harus ada sebelum inisialisasi dan tidak dapat menghilang
setelah dipertahankan. Bidang yang hilang tidak memilih format yang lebih lama.

Pengikatan ini menyangkut identitas otoritas. Identitas objek-asal-usul yang
persis dan penautannya ke definisi yang dapat dieksekusi, peristiwa
alokasi/pembayaran pandangan, serta tanda terima pemanggilan privat tetap
menjadi kewajiban terpisah. Mengeksekusi pengujian asli yang dibekukan dan
memeriksa proyeksi yang diekspornya tidak menetapkan kebenaran untuk setiap
eksekusi runtime.

`VerumExternalReplay/AcquisitionScheduling.lean` memisahkan alamat deklarasi,
pembukaan berbayar, dan giliran layanan. Enumerasi diagonalnya menjangkau
setiap kedalaman positif berhingga dan putaran bukti. Dalam proyeksi antrean
ke identitas upaya termiliki yang stabil, entri dengan `k` pendahulu dipilih
dalam `k + 1` giliran layanan ketika kedatangan baru dan upaya belum selesai
masuk di ekor. Hanya pembukaan yang mengonsumsi pandangan berbayar; sumber yang
belum dibuka dan tertunda sumber daya menerima pandangan saat ini ketika
akhirnya terbuka. Penolakan sumber daya tidak memasok penilaian semantik
negatif.

Putaran sumber tetap mempertahankan identitas pemilik nominal bahkan ketika posisi
penyimpanannya berubah. Dengan setiap pemilik terjadwal yang masih tersedia,
pemilihan mengembalikan tepat awalan daftar yang dibekukan; pendatang baru
menunggu putaran berikutnya. Kehilangan pemilik menolak pemilihan alih-alih
mengganti atau melewatinya.

Pencarian persisten bergantian antara garis depan tanpa gangguan dan kursor
kunjungan ulang. Revisi profil mengganti kursor kunjungan ulang tanpa mengatur
ulang giliran tersebut atau garis depan. Untuk kursor yang penerus berhasilnya
meningkatkan peringkatnya sebesar satu, `n` deklarasi yang selesai memajukan
peringkat garis depan setidaknya sebesar `floor(n / 2)`, bahkan dengan revisi
dan penangguhan yang disisipkan. Deklarasi dihitung ketika alamat dan
penerusnya dipertahankan: pembukaan mungkin kemudian kehabisan kerja. Mencoba
ulang alamat yang ada, penerus yang ditolak, dan jajak pendapat layanan biasa
tidak dihitung sebagai deklarasi baru.

Ketika kursor kunjungan ulang tersedia, hitungannya persis: memulai dengan
giliran garis depan menghasilkan `ceil(n / 2)` kemajuan garis depan, sedangkan
memulai dengan giliran kunjungan ulang menghasilkan `floor(n / 2)`. Revisi
mempertahankan fase; penangguhan mempertahankan seluruh status. Premis
ketersediaan penting: tanpa kursor kunjungan ulang, cadangan dapat memajukan
garis depan pada kedua giliran. Ini adalah hitungan deklarasi yang selesai,
bukan batas jumlah panggilan atau waktu eksekusi.

Menerapkan batas ini mensyaratkan kepemilikan yang dipertahankan, profil
pemasukan yang kompatibel, callback yang kembali, kerja yang dapat dipakai
setelah penangkapan dan perutean, serta kerja atomik yang memadai atau
kelanjutan VM aktual. Proyeksi penjadwalan tidak membuktikan bahwa sumber daya
tersebut akan tersedia atau bahwa muatan kelanjutan yang diarsipkan tetap utuh.
Menyelesaikan pemasukan deklarasi juga mensyaratkan pengamatan masuk aktual;
keadilan CPU saja tidak dapat menyelesaikan pengumpulan. Batas ini tidak
menetapkan kecepatan akuisisi, retensi tak berhingga dalam memori tetap, maupun
kesesuaian penjadwal asli. `check_acquisition_scheduling.py` memeriksa bukti
dan menolak klaim yang diubah tentang penggantian pemilik, pengaturan ulang
garis depan, penolakan sumber daya, harga, dan penyimpanan.

`VerumExternalReplay/FiniteDecoder.lean` membuktikan batas empiris untuk
representasi tetap pada kohort berlabel berhingga. Jika `n[z,y]` menghitung
pengamatan dengan nilai representasi `z` dan label `y`, tidak ada dekoder
deterministik dari representasi tersebut yang dapat melabeli dengan benar lebih
dari `sum_z max_y n[z,y]` pengamatan. Label mayoritas yang dipilih secara
konstruktif di setiap serat mencapai batas tersebut. Status atau riwayat
dekoder apa pun yang digunakan untuk membedakan pengamatan harus disertakan
dalam representasi. Pengamatan berulang mempertahankan multiplisitasnya; label
yang bertentangan dalam satu serat mencegah pendekodean sempurna bahkan ketika
masukan mentah itu sendiri telah dipertahankan.

Jika representasi kasar memfaktor melalui representasi yang lebih halus, setiap
dekoder kasar dapat diangkat ke representasi yang lebih halus, sehingga hitungan
terbaik yang dapat dicapainya tidak dapat menurun. Ini mendeskripsikan pembedaan
yang tersedia, bukan apakah pemelajar akan mengakuisisi atau
mengeksploitasinya. Bukti mensyaratkan pengodean yang setia dari kelas
kesamaan aktual kohort dan domain label berhingga. Ia tidak mensertifikasi
pengekstrak asli ataupun mengekstrapolasi akurasi pelatihan ke pengamatan baru.
`test_finite_decoder.py` memeriksa graf bukti konstruktif dan menolak batas
yang membuang pengulangan, membalikkan penyempurnaan, atau mentransfer hasil
khusus-kohort ke data yang belum terlihat.

`VerumExternalReplay/CategoricalPrediction.lean` membuktikan prediksi
setengah-hitungan Dirichlet alfabet-berhingga yang persis: label dengan hitungan
`c` memiliki probabilitas `(2*c + 1) / (2*total + K)`, di mana `K` adalah
ukuran alfabet tetap. Setiap pengamatan dinilai sebelum hitungannya ditambah.
Label yang tidak dikenal ditolak. Bukti menetapkan probabilitas jalur positif,
normalisasi atas setiap pohon masa depan berhingga, hitungan independen untuk
setiap konteks, dan normalisasi ketika konteks berikutnya dipilih dari
pengamatan sebelumnya. Akhiran yang ditahan dimulai dari hitungan pelatihan yang
dipasok; mengomposisikan sampel mempertahankan setiap faktor dan hitungan tanpa
mengatur ulang prediktor.

`VerumExternalReplay/CommonWindow.lean` memisahkan penilaian ulang deskriptif
dari penerimaan. Dalam setiap konteks bersama, kedua partisi menggunakan
alfabet terdeklarasi yang sama, termasuk hasil yang absen dari jendela yang
teramati. Himpunan sel, hitungan yang dipertahankan, dan pemilihnya dapat
berbeda. Pemilihan konteks menggunakan awalan sebelum hasil berikutnya. Model
membuktikan bahwa kedua partisi menerima kata berhingga yang persis sama dan
bahwa setiap distribusi berjumlah satu di seluruh ruang kata lengkap tersebut.
Label yang tidak dikenal ditolak; dukungan tidak ditumbuhkan dari hasil yang
sedang dinilai. Menetapkan deklarasi sebelum pemasukan tetap menjadi kewajiban
sumber.

Untuk probabilitas anak `q_old`, `q_new`, dan referensi positif bersama `p`,
rasio `(q_new / p) / (q_old / p)` sama dengan `q_new / q_old`. Anak lama juga
harus memiliki probabilitas positif. Perbandingan mempertahankan nama asli dan
massa pandangan-berbayar: rasio terbobotinnya adalah
`(q_new * mass_new) / (q_old * mass_old)`. Pecahan tak tereduksi yang ekuivalen
diterima. Pemeriksa kewajiban model mensyaratkan identitas jendela yang
dipertahankan, dukungan terurut, dan nilai referensi yang sama; baris yang sama
pada jendela yang dimiliki secara terpisah tidak memenuhi persyaratan identitas
tersebut. Kesamaan penunjuk asli bergantung pada konstruksi tidak dapat diubah
untuk menetapkan properti lainnya. Hukum-hukum ini tidak memutar ulang
implementasi asing ataupun menetapkan jaminan penerimaan statistik. Skor
penggantian deskriptif tidak dapat menciptakan bukti baru atau otoritas
instalasi.

`check_common_window_export.py` memutar ulang probabilitas KT induk dan kedua
anak dari pembacaan asli yang diekspor dan dukungan terdeklarasi bersama. Ia
memeriksa rasio kompresi yang diekspor dan pembatalan referensi bersama. Setiap
konteks mempertahankan alfabetnya sendiri, termasuk label yang tidak teramati.
Bidang harga asli harus sepakat dengan faktor nama dan pandangan
terdeklarasinya; alokasi sekali pakai tidak menciptakan pandangan berbayar.

Pemutaran ulang ini mengambil pembacaan dan pengamatan pemilik-bersama sebagai
masukan. Deskripsi debug program dan metadata kueri tidak membuktikan eksekusi
VM atau akses kausal. Ekspor tidak memaparkan tahap perbandingan berbobot-harga
asli, sehingga korespondensinya tetap menjadi kewajiban terpisah. Skor yang
cocok tidak menetapkan bahwa dukungan dideklarasikan sebelum hasil ataupun
mengotorisasi penerimaan statistik.

`VerumExternalReplay/CausalCoding.lean` menyediakan kernel prediksi biner yang
probabilitasnya bergantung pada status yang dipertahankan sebelum setiap bit
diamati. Ruang kata berhingga lengkap dinormalisasi dari setiap status awal.
Penilaian kelanjutan mempertahankan status terlatih dan setiap faktor
probabilitas. Masker XOR residual yang ditetapkan sebelum tubuh mempertahankan
panjangnya dan mempermutasi ruang ini, termasuk ketika masker lebih pendek atau
lebih panjang dari tubuh. Memilih masker atau status awal dari tubuh yang sedang
dinilai tidak memenuhi kontrak ini.

`VerumExternalReplay/BinaryPrediction.lean` menginstansiasi kernel tersebut
menggunakan prediktor setengah-hitungan kategorikal yang ada. Teorema
korespondensinya mengidentifikasi baik kemungkinan jalur yang persis maupun
hitungan akhir yang dipertahankan dengan penilaian kategorikal. Setiap tubuh bit
berhingga memiliki massa positif. Pustaka pecahan persis juga membuktikan
pembatalan faktor positif bersama dalam rasio kemungkinan, sehingga faktor
panjang yang identik dapat dibatalkan dari kedua skor tanpa mengubah rasio.

`VerumExternalReplay/KTMerge.lean` membandingkan dua kata biner yang
diinisialisasi secara terpisah dengan penggabungannya di bawah prediktor KT
persis yang sama. Untuk dua kata berisi enam belas angka nol, rasio
penggabungan adalah `315208830571481 / 62142696120150 > 3`; untuk enam belas
angka nol diikuti enam belas angka satu, rasionya adalah `1 / 601080390 < 1`.
Bobot penamaan tetap `1/3` oleh karena itu mengizinkan pembelian pertama dan
menolak yang kedua. Kesamaan pada harga tidak memberi perolehan. Kedua pasangan
kata memiliki probabilitas positif di bawah sumber IID adil yang sama, sehingga
hukum sumber bersama tidak memaksa hitungan sampel yang cocok atau penggabungan
yang menguntungkan.

Ini adalah probabilitas kata-terurut, bukan probabilitas peristiwa-hitungan
dengan faktor multinomial. Bukti mengidentifikasi pecahan dengan penilaian
sekuensial; mereka tidak menyimpulkan waktu pembelian universal,
ketidakmungkinan pembelajaran biner, jaminan pemilihan adaptif, atau penyesalan
berhingga independen-sumber dari aproksimasi asimtotik. Audit aksioma Lean hanya
mengizinkan ketergantungan ekstensionalitas proposisional dan kesahihan kuosien
yang diwarisi. Memeriksa pertidaksamaan bilangan bulat yang bersesuaian dengan
taktik teorema Verum adalah pemeriksaan terpisah: metadata pelepasan taktik
bukanlah sertifikat kernel yang dapat diputar ulang secara asli.

`VerumExternalReplay/PositionPrediction.lean` memodelkan sel pencacah
independen yang dipilih oleh kunci yang persis. Ia membuktikan bahwa menilai
tubuh terhadap pencacah beku sepakat dengan penilaian inkremental ketika jadwal
posisi bersifat injektif. Kondisi ini penting: menggunakan kembali sebuah sel di
dalam tubuh mengubah probabilitas berikutnya. Prediktor residual menggunakan
bita konteks lengkap dan posisi bit sebagai kuncinya; referensi mentah hanya
menggunakan posisi bit.

`VerumExternalReplay/ResidualPrediction.lean` memutar ulang baris bita selesai
dalam urutan bit-paling-tidak-signifikan, mempertahankan kedua bank pencacah
dan rasio persis di seluruh pelatihan, evaluasi baru, dan kelanjutan langsung.
Adaptor ekspor aslinya yang ketat memeriksa setiap garis depan yang dipasok,
termasuk semua kunci dan hitungan yang dialokasikan, serta mengonsumsi seluruh
aliran. Saksi transisi antara adalah petunjuk komputasi yang tidak dipercaya:
Lean membuktikan setiap transisi sebelum menggunakannya kembali dalam teorema
aliran-lengkap. Pemeriksa mengaudit aksioma teorema dan mengikat identitas
ekspor, model, dan produsen ke cuplikan pemutaran ulang yang tidak dapat diubah.

Ini menetapkan korespondensi untuk bukti baris-selesai yang dipasok. Ia tidak
membuktikan eksekusi VM asli, kausalitas fisik pra-pengamatan, perilaku
transaksi parsial, penolakan luapan, atau jaminan penghentian statistik. Itu
semua memerlukan bukti implementasinya sendiri dan asumsi eksplisit.

`VerumExternalReplay/FiniteWire.lean` menggabungkan kernel tersebut dengan
hukum panjang yang tepat. Hukum ini mengonservasi massa pada setiap potongan
berhingga dan membuktikan bahwa massa yang tersisa menjadi lebih kecil
daripada setiap toleransi rasional positif. Konservasi saja tidak cukup:
distribusi dapat menyisakan massa positif pada tubuh tak berhingga. Hukum
geometris konkret menetapkan massa `2^-(n+1)` untuk panjang `n` dan membuktikan
ekornya lenyap. Lebar satuan tetap mendukung panjang bit atau bita; penilaian
menurunkan panjang dari tubuh lengkap dan menolak satuan yang tidak lengkap.

`VerumExternalReplay/AdaptiveLength.lean` memperluas hukum tepat ini dengan
histogram bersama dari panjang bita selesai. Dengan hitungan `C(n)` dan total
`N = sum C(n)`, panjang berikutnya memiliki probabilitas
`(C(n) + 2^-(n+1)) / (N+1)`. Awalan sepanjang `m` bita menggunakan ekor
inklusif `(sum(n >= m) C(n) + 2^-m) / (N+1)`. Bukti menetapkan konservasi persis,
ekor yang lenyap, dukungan positif untuk panjang yang belum terlihat, dan satu
penambahan hitungan per baris selesai, termasuk baris kosong. Berbagi faktor
positif ini antara kandidat dan referensi mempertahankan rasio kemungkinannya
secara persis; ia tetap mengubah probabilitas absolutnya.

`VerumExternalReplay/AdaptiveResidual.lean` mengomposisikan bank panjang
terpelajar dengan prediktor posisional yang dipertahankan. Partisi awalannya
mencakup penghentian pada panjang bita saat ini dan seluruh 256 kemungkinan bita
berikutnya. Ini mensyaratkan kernel kausal bersama, status dipertahankan, dan
masker tetap di seluruh panjang akhir; normalisasi terpisah pada setiap panjang
tidak menyiratkan konsistensi tersebut. Adaptor baris-selesai memeriksa
histogram terpelajar terhadap setiap garis depan yang dipasok. Adaptor kueri
dan batas asli terpisah memeriksa probabilitas kandidat dan referensi yang
persis, prakiraan yang dipertahankan, bank baris-parsial privat, serta hasil
penolakan dan publikasi yang teramati terhadap rekaman yang dibekukan. Riwayat
berulang menggunakan kembali bukti transisi yang diperiksa kernel; setiap
prakiraan dan kueri yang dipasok tetap memiliki klaim terperiksanya sendiri.
Pemutaran ulang berhingga ini tidak membuktikan setiap eksekusi asli, kegagalan
alokator, jalur luapan, atau peristiwa pencuplikan fisik.

`VerumExternalReplay/AtomicPublication.lean` memodelkan publikasi yang memiliki
revisi pengamat maupun bank terpelajar yang tidak dapat diubah. Penerimaan
mensyaratkan identitas potongan pembacaan dan bank sebelumnya yang persis.
Pembaruan terperiksa juga membuktikan bahwa transisi yang disiapkannya milik
pembacaan tersebut; invarian konstruktor-privat ini membenarkan commit pengamat
yang mendasarinya. Penolakan asing dan basi mempertahankan kedua komponen yang
diterbitkan dan mengembalikan pembaruan yang sama. Transfer yang ditolak ke
saudara oleh karena itu mempertahankan otoritas pembaruan pada pemilik aslinya.

`VerumExternalReplay/PredictiveReplay.lean` mengomposisikan pembacaan
pra-peristiwa, pembaruan VM, dan pembelajaran target-lengkap. Memutar ulang
ekor yang dipertahankan secara sepotong-sepotong memberikan hasil yang sama
dengan memutar ulangnya secara bersama-sama. Setiap baris selesai menambahkan
satu sampel dan satu pengamatan panjang, termasuk target kosong. Memajukan VM
saja oleh karena itu tidak dapat menghasilkan garis depan terpelajar yang
koheren untuk ekor yang tidak kosong.
`VerumExternalReplay/ResidualContinuation.lean` menghubungkan penilaian bit
inkremental ke operasi baris-lengkap ini. Langkah akhir-baris terpisah
menerbitkan sampel, total bit, dan pengamatan panjang; memproses bit terakhir
tidaklah cukup. Langkah penilaian atomik yang ditolak mempertahankan seluruh
kursor privat, dan jeda sembarang mempertahankan hasil selesai tanpa menghitung
baris dua kali.

`verification/external/lean/check_predictive_transactions.py` menghubungkan
hukum-hukum ini ke aliran peristiwa asli lengkap yang dibekukan. Ia memeriksa
identitas potongan, masukan, skor, dan model yang dipertahankan; mengevaluasi
program baca dan pembaruan yang diekspor; serta membandingkan setiap status
pemberi skor parsial yang teramati dengan awalan terperiksa dari model
inkremental. Penerimaan commit diturunkan dari identitas potongan dan skor
aktual. Penolakan harus mempertahankan kedua komponen yang diterbitkan dan
mengembalikan pembaruan yang sama. Identitas revisi, skor, dan model yang baru
tidak dapat menggunakan kembali alokasi yang dipertahankan sebelumnya, bahkan
ketika muatannya sepakat. Prakiraan yang dibekukan mempertahankan hitungan model
aslinya di seluruh commit berikutnya. Bukti awalan bersama diperiksa sebelum
digunakan ulang, dan setiap pengamatan yang dipasok mempertahankan kewajibannya
sendiri.

Garis depan skor awal dan pengodean callback yang dideklarasikan secara
eksplisit merupakan premis masukan untuk pemutaran ulang transaksi ini.
Panggilan persiapan VM dapat memperoleh kemajuan sebelum penolakan sumber daya
berikutnya; hukum kursor-tak-berubah berlaku untuk langkah penilaian atomik
yang ditolak. Bingkai VM internal dan klasifikasi galat asli memerlukan bukti
kelanjutan terpisah. Pengamatan berhingga ini tidak menetapkan perilaku luapan,
alokator, racun, atau kausalitas-fisik asli yang universal.

Ekspresivitas merupakan kewajiban terpisah dari kepemilikan, normalisasi, dan
pemutaran ulang yang berhasil. `AcquiredBytes` memodelkan bahasa primitif
pengamat-terakuisisi yang operasinya mempertahankan daun untai-bita yang ada.
Keluaran yang berhasil hanya dapat berisi untai bita dari masukannya, riwayat
yang dipertahankan, atau literal program berhingga. Pengindeksan bita
menghasilkan angka; pemasangan, pemilihan, dan ekstraksi sensorik tidak
membangun untai bita baru. Bukti mengangkat invarian ini melalui semantik
program-bertipe yang ada dan kode berhingga dengan panggilan bersarang. Dekoder
`(Bytes context, Bytes mask)` yang persis mempertahankan pembatasan yang sama.

Model membuktikan transformasi bergantung-masukan yang memisahkan: menambahkan
satu bita ke masukan tidak dapat diimplementasikan untuk setiap masukan berhingga
oleh program lama tetap mana pun. Argumen umum memperhitungkan literal
berhingganya; kasus bebas-literal sudah memiliki contoh penyangkal satu-bita.
Hasil masukan-tak-terbatas tidak mengasumsikan bahwa mesin asli memiliki
sumber daya tak terbatas. Sumber Rust yang dipasangkan memiliki korespondensi
tertinjau dengan model primitif; tinjauan ini bukanlah terjemahan terperiksa-mesin
dari semantik Rust.

`ProgramProperties` memasok kontrak perluasan umum: program lama yang disematkan
harus mempertahankan semantik parsial persisnya, sementara ekspresivitas
tambahan yang ketat mensyaratkan perilaku yang tidak dapat diwujudkan oleh
program lama mana pun. Konstruktor urutan umum menginstansiasi kontrak ini
sebagai contoh model. Ini bukan klaim bahwa konstruktor tersebut saja
memberikan universalitas. Iterasi struktural, kelanjutan yang dipertahankan,
simulasi semantik arsitektur lain, akuisisi, dan biaya komputasi memerlukan
bukti lebih lanjut. Callback dekoder eksternal sembarang dan VM penuh berada
di luar model primitif pelestari-bita.

`ConditionalExpressiveness` memisahkan model probabilitas ternormalisasi dari
kelas ketergantungan yang dapat diekspresikannya. Dengan model, konteks, masker,
dan panjang yang tetap, faktor posisional independen mematuhi
`P(00) × P(11) = P(01) × P(10)`. Faktor panjang bersama dan bit tersisa
mempertahankan identitas ini. Hukum positif ketat dengan probabilitas diagonal
`3/8` dan probabilitas luar-diagonal `1/8` melanggarnya, meskipun ternormalisasi.
Ini mengisolasi batas independensi alih-alih masalah pemulusan bermassa-nol.

Model kernel-kausal yang ada dapat mempertahankan awalan target dan
mewujudkan hukum berkorelasi tersebut. Model posisional disematkan secara persis,
dan teorema transport umum mensyaratkan kesepakatan probabilitas maupun
pelestarian transisi status mendatang. Ini adalah hasil ekspresivitas semantik.
Mereka tidak membuktikan akuisisi, efisiensi komputasi, atau korespondensi
implementasi asli, serta tidak memberlakukan pembatasan tersebut pada campuran
atau keluarga model lainnya. Bukti normalisasi dan kepemilikan model posisional
asli tetap berlaku.

`check_expressiveness_export.py` memeriksa saksi pemisah asli yang dibekukan.
Ia memutar ulang baris pelatihan lengkap, prakiraan, massa titik persis, dan
peristiwa pengondisian terdeklarasi. Ia juga mengevaluasi program pembaruan
pra-peristiwa warisan atas urutan hasil yang berlawanan, membandingkan nilai VM
yang dihasilkan, keseluruhan bank terpelajar, bita target yang dikembalikan, dan
identitas nominal yang teramati. Pemutaran ulang menggunakan penyematan persis
ke dalam kontrak bergantung-hasil. Identitas sumber, biner, dan log yang
terekam mengikat data yang dipasok; kontrol ketat menolak program, kepemilikan,
dan probabilitas yang diubah. Ini adalah pengamatan berhingga dengan premis
bank-benih dan callback eksplisit, bukan pemutaran ulang siklus hidup kausal
yang lebih baru atau bukti eksekusi asli sembarang.

`FrozenTraining` memisahkan parameter yang dipertahankan oleh prakiraan dari
jalur kausal yang berevolusi dan delta pelatihan yang tertunda. Jalur dapat
bergantung pada bit target sebelumnya; penilaian selalu membaca bank parameter
asli. Kunjungan berulang ke sel statistik yang sama mengakumulasikan
multiplisitas penuhnya. Baris lengkap menerbitkan delta tersebut sekali.
Pemotongan dan langkah penilaian yang ditolak mempertahankan hasil akhir, dan
baris parsial tidak dapat mengembalikan bank yang lengkap.

Pembedaan ini penting ketika kunci mengalami aliasing. Dimulai dengan sel KT
biner kosong, dua bit nol memiliki kemungkinan beku `1/4`. Memperbarui sel
tersebut di antara bit justru menghasilkan `3/8`: kontrak prakiraan yang
berbeda. Model generik membuktikan kesamaan dengan prakiraan beku terdeklarasi
tanpa mensyaratkan kunci yang berbeda, dan mempertahankan teorema normalisasi
tubuh-berhingga.

`StoppedProcess` memperluas prediksi kausal ke blok lengkap dengan pilihan STOP
pada setiap batas. Probabilitas titik menyertakan STOP akhirnya; silinder awalan
menghilangkannya. Setiap potongan berhingga dari kelanjutan yang mungkin,
bersama dengan ekornya yang tersisa, sama dengan silinder yang sama tersebut.
Antarmuka penilaian menolak blok parsial atau berukuran berlebih. Batas
kelanjutan seragam memasok ekor geometris dan batas berhingga eksplisit untuk
setiap toleransi galat positif, membuktikan bahwa tidak ada massa yang tersisa
pada keluaran tak berhingga. Probabilitas penghentian positif pada awalan
individu saja tidak memasok jaminan ini.

`ContextualStop` menginstansiasi model ini dengan sel KT STOP dan BIT terpisah.
Pemilih total menerima jenis keputusan dan bit mentah yang sudah diungkap dalam
urutan terbaru-lebih-dulu. Ia memilih konteks dan inversi hasil opsional;
penilaian membaca satu bank beku di seluruh baris. Hasil pelatihan kanonis
mempertahankan inversi dan setiap kunjungan sel berulang, termasuk STOP akhir.
Jika setiap hitungan STOP beku paling banyak `C`, kedua hasil memiliki
probabilitas setidaknya `1 / (4*C + 2)`, secara seragam atas awalan. Ini
menetapkan terminasi yang tepat tanpa mensyaratkan kunci konteks yang berbeda.
Hitungan lebar-tetap asli mensyaratkan aritmetika yang lebih lebar sebelum
jumlahnya digandakan.

Ini adalah hukum model yang persis. Korespondensi tetap mensyaratkan pemilih
aktual, urutan bit kawat, aritmetika pencacah, jeda yang dipertahankan, dan
publikasi baris-lengkap agar cocok dengannya. Pemilih tak terdefinisi adalah
penolakan, dan kehabisan sumber daya mempertahankan kerja yang tertunda; tidak
satu pun yang dapat ditafsirkan ulang sebagai hasil berprobabilitas nol. Model
posisional asli tetap menjadi kontrak terpisah yang didukung.

Adaptor ekspor kontekstual dibekukan memeriksa setiap upaya asli yang dipasok
untuk perlengkapan pemilih terdeklarasinya: urutan awalan mentah, konteks dan
inversi terpilih, penolakan kerja, bank beku dan bertahap, probabilitas titik
dan referensi yang persis, serta langkah publikasi baris-lengkap terpisah.
Perbandingan bank-jarang mencakup kunci yang dipasok maupun yang diharapkan;
perbandingan dukungan terperiksa membuktikan kesepakatan hitungan pada setiap
kunci. Kunjungan berulang mempertahankan multiplisitas penuhnya.
`verification/external/lean/check_contextual_rows_export.py` mengikat pemutaran
ulang ke identitas sumber dan artefak yang dibekukan. Pemeriksaan proyeksi
berhingga ini tidak menetapkan totalitas pemilih-terakuisisi sembarang,
penyempurnaan Branch/Fold asli, perilaku alokator, atau kepemilikan penunjuk.

`PartialPrediction` memasok kontrak terpisah untuk pemilih parsial. Setiap
keputusan terselesaikan memiliki pasangan bobot ternormalisasi; pemilihan yang
ditolak dan tertunda mempertahankan hasil eksplisit dan massa masuknya. Jejak
lengkap yang berhasil memiliki tepat hasil kali dari faktor-faktor
terselesaikannya. Setiap potongan berhingga mengonservasi massa total di
seluruh daun selesai, ditolak, dan tertunda, sementara bagian selesai paling
banyak satu. Setiap jejak berhingga yang berhasil muncul di semua potongan yang
cukup dalam, sehingga batas tidak mengabaikan keberhasilan yang sulit.

Hasil kali awalan terdefinisi oleh karena itu membatasi massa kelanjutan
berhingga yang berhasil. Kesamaan mensyaratkan bukti totalitas dan ekor-lenyap
tambahan. Pemilihan tak terdefinisi tetap merupakan penolakan bertipe, jeda
sumber daya tetap tertunda, dan kehabisan horizon bukti mempertahankan massa
yang belum terselesaikan. Antarmuka STOP/BIT parsial menggunakan protokol blok
yang sama dan menerima model berhenti total sebagai kasus khusus. Korespondensi
asli dan totalitas pemilih tetap memerlukan buktinya sendiri.

`OutcomeTransitions` memberi eksekusi langsung dan pemutaran ulang riwayat satu
kontrak baris-lengkap. Prediksi mendahului hasil; hasil tertangkap yang sama
mendorong transisi status maupun pembelajaran. Tangkapan dari pengiriman
dipertahankan yang berbeda ditolak. Pembaruan lama menyematkan diri dengan
mengabaikan hasil, yang membuktikan keterbatasannya: riwayat pra-peristiwa yang
sama memberi hasil VM yang sama terlepas dari urutan hasil. Model berkomposisi
dengan pelatihan baris-beku dan penjaga publikasi nominal yang ada. Pendekodean
status dan bank tetap menjadi premis eksplisit.

Suatu implementasi harus mempertahankan hasil selesai aktual secara independen
dari pemilihan sampel-pelatihan, mempertahankan urutan dan kepemilikan
pengirimannya, serta menggunakan semantik pembaruan yang sama selama akuisisi,
instalasi, dan eksekusi langsung. Perbandingan jangkar saja tidak menetapkan
dari mana tangkapan fisik berasal. Model-model ini menentukan kewajiban
korespondensi; mereka tidak mensertifikasi setiap jalur asli atau menggantikan
pemutaran ulang terikat-sumber.

`CausalJournal` memisahkan peristiwa fisik selesai dari ketersediaan bita
targetnya. Pengikatan memeriksa jurnal lengkap dan jangkar revisi dipertahankan
yang persis. Pengiriman menutup jurnal tersebut hingga penyelesaian; aksi asing
atau pengiriman yang tidak teramati mengembalikan pemanggilan yang dipertahankan.
Publikasi yang berhasil mempertahankan riwayat sebelumnya, mengisi slot yang
direservasi, dan mempertahankan hasil aktual. Aksi yang diketahui tanpa bita
sensor dapat direkam, sementara targetnya tetap tidak tersedia. Konfirmasi
warisan tidak membawa hasil dan tidak dapat diperlakukan sebagai pemutaran ulang
kausal lengkap. Proyeksi tangkapan sepakat dengan semantik target yang ada dan
mengabaikan bita pengaktifan ulang. Identitas jangkar dan slot asli, kesetiaan
callback, dan perilaku kursor internal memerlukan bukti korespondensi terpisah.

`check_physical_causal_export.py` memeriksa reservasi fisik yang dibekukan,
kegagalan aksi terstruktur, bita target persis, dan pengamatan publikasi jurnal
lengkap. Pemutaran ulang memeriksa setiap konjungsi penjaga-kepemilikan yang
diekspor, kesegaran slot-terreservasi, penolakan yang dipertahankan, urutan
penyelesaian independen, dan pelestarian masukan warisan. Laporan membedakan
`captured_publications`, yang mempertahankan hasil selesai, dari
`legacy_publications`, yang merekam peristiwa tanpa hasil. Persiapan diperiksa
untuk kontinuitas tahap-luar, kepemilikan diterbitkan yang tidak berubah, dan
batas anggaran-kerja. Perbandingan penunjuk dan akar-asli tetap merupakan
pengamatan eksekusi yang dipasok; kursor pohon internal, perilaku alokator, dan
kebenaran adaptor fisik berada di luar bukti ini.

`CausalObservation` menghubungkan kontrak baris-lengkap ke callback skalar asli
terdeklarasi: dekode hasil little-endian delapan-bita yang persis, tambahkan ke
masukan pra-peristiwa yang dipertahankan, dan pertahankan pengenal
antarmukanya. Lebar yang salah dan bita di luar rentang ditolak. Pembacaan
tetap menggunakan kueri pra-hasil; pembaruan menjalankan program terakuisisi
yang diekspor pada masukan yang telah dilengkapi.

`AcquiredCausalObservation` memperluas kontrak tersebut ke peristiwa, kueri,
jejak terstruktur, dan bita hasil yang persis. Kedua adaptor menggunakan hukum
pelengkapan-masukan yang sama: tambahkan satu nilai terdekode sambil
mempertahankan antarmuka dan seluruh awalan masukan. Dekoder bita memiliki
perjalanan bolak-balik yang terbukti dan tidak dapat mengaliaskan kawat diterima
yang berbeda. Penerimaan baris penerima membandingkan sumber, kueri, dan
konteks pra-peristiwa lengkap, termasuk data sensorik, pose, dan aksi.
Pemeriksaan jurnal terpisah mensyaratkan masukan pra-peristiwa dan kawat hasil
lengkap yang sama. Ini adalah hukum model; adaptor asli harus tetap memasok
baris yang dibandingkan dan pengamatan publikasi untuk menetapkan korespondensi
implementasi.

`check_causal_snapshot.py` memutar ulang riwayat yang diekspor secara lengkap,
termasuk pengamatan sebelum setiap pembacaan yang dinilai, dan memeriksa
instalasi terhadap riwayat yang dipertahankan. Bank pelatihan dan penilaian baru,
cabang urutan hasil, masukan pembaruan lengkap, pembacaan akhir, prakiraan, dan
publikasi nominal diperiksa bersama-sama. Kontrol ketat menolak riwayat, status,
masukan hasil, nilai bank palsu, dan revisi yang digunakan ulang. Identitas
tanda terima sumber dan asli dipertahankan bersama ekspor yang dibekukan. Ini
menetapkan korespondensi untuk cuplikan yang diekspor. Kesetiaan tangkapan asli,
otoritas jurnal fisik, identitas penunjuk antarmuka, penerimaan akuisisi, dan
kelanjutan VM internal tetap berada di luar bukti tersebut; semantik callback
skalar dan asosiasi ekspor-ke-program merupakan premis eksplisit.

Serialisasi bertipe tanpa kehilangan merupakan kewajiban terpisah. Perjalanan
bolak-balik dekodernya membuktikan injektivitas, dan pengodean ulang
mengidentifikasi citra kanonis, mengecualikan alias yang diterima. Membatasi
probabilitas kawat ke citra tersebut memberi massa total paling banyak satu. Ia
dinormalisasi pada panjang terpilih tepat ketika massa yang dihilangkan adalah
nol; XOR tidak menghilangkan kondisi ini. Model yang dapat dieksekusi ini
menetapkan akuntansi massa, tanpa menetapkan representasi terpelajar,
korespondensi pemberi skor asli, dominasi model-nol, atau batas statistik
horizon tak berhingga.

### Maksimum KT jumlah tetap {#fixed-count-kt-maximum}

Sertifikat bukti asli menetapkan maksimum KT yang persis ketika histogram
per-hasil penuh bersifat tetap. Untuk ukuran alfabet terdeklarasi `K > 0`,
definisikan `R(a,n) = product(i < n, a + 2*i)`. Sebuah sel dengan hitungan `n_y`
memiliki kemungkinan `product_y R(1,n_y) / R(K,sum_y n_y)`. Di antara semua
partisi berhingga yang mempertahankan setiap hitungan hasil, maksimumnya adalah
`product_y (R(1,n_y) / R(K,n_y))`.

Bukti membangun partisi yang mencapai nilai ini: satu sel murni per hasil,
termasuk koordinat berhitungan nol. Ia menurunkan kepositifan, pemecahan,
penggabungan, pelestarian histogram penuh, penghapusan sel-nol, dan pembagian
oleh kemungkinan induk empiris yang tetap. Hukum rentang-faktor terpisah
menghubungkan penelusuran pencacah terkelompok yang dimulai dari nol ke hasil
kali naik yang sama. Hitungan total yang sama atau jumlah hasil yang teramati
tidak dapat menggantikan histogram penuh atau alfabet terdeklarasi.

[Sertifikat aritmetika konstruktif](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
menggunakan induksi dan eliminasi identitas. Kedua algoritma pemeriksaan asli
memverifikasi term buktinya; pemutaran ulang Lean independen memeriksa term yang
persis dengan daftar aksioma kosong. Produsen berbagi lema terperiksa melalui
aplikasi biasa dan hasil kali seimbang, menghindari perluasan berulang tanpa
memperbesar kernel tepercaya. Ini adalah sertifikat portabel, bukan taktik
bahasa-sumber tambahan.

[Pemutaran ulang pemberi skor beku](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
merekonstruksi hitungan dari koordinat konteks, sel, dan hasil yang terurut,
lalu memeriksa pecahan KT dan kemungkinan-induk yang persis serta selubungnya
di Lean. Perbandingan pecahan mensyaratkan pembilang dan penyebut positif.
Pemutaran ulang mengikat identitas ekspor, model tertangkap, produsen, dan
pemeriksa, serta mensyaratkan daftar kandidat yang ditetapkan secara independen.
Ini adalah korespondensi ekspor berhingga; terjemahan Rust, hukum
`Clone`/`Ord` generik, kebenaran implementasi BigUint, dan kepemilikan fisik
tetap menjadi kewajiban terpisah. Batas ini bersifat diagnostik: ia tidak
mengotorisasi prediktor, penerimaan, pemangkasan, atau penetapan harga ulang.

### Kapasitas buta-hasil {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` membuktikan batas atas berhingga
yang tajam pada kemungkinan KT anak dibagi oleh kemungkinan maksimum induk
empiris. Untuk ukuran alfabet positif tetap `K` dan `n` pengamatan, misalkan
`q = n / K` dan `r = n % K`, menggunakan pembagian bilangan bulat. Dengan
faktorial naik `(a)_m` dan `w(K,m) = (1/2)_m / ((K/2)_m * m^m)`, batasnya adalah
`G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, dengan `0^0 = 1`.
Bukti mencakup setiap partisi penyempurnaan berhingga selebar `K` dan membangun
partisi yang mencapai kesamaan: total label seimbang dipecah menjadi anak-anak
berlabel-murni. Konteks kosong menyumbang satu; batas dikalikan lintas konteks.

`VerumExternalReplay/CapacityRecurrence.lean` membuktikan pembaruan
satu-pengamatan yang persis, termasuk pergantian kuosien. Batas ini tidak
monoton terhadap jumlah sampel: misalnya, `G(8,1) = 1/8` tetapi `G(8,2) = 1/16`.
Ia dapat menyingkirkan ambang batas pada awalan tertentu; ia tidak dapat
membenarkan pembuangan kandidat secara permanen atau penerimaan kandidat tanpa
skor persisnya. Konteks tunggal memiliki kapasitas `1/K`, sehingga
menyempurnakan konteks status-persis yang unik tidak dapat dengan sendirinya
memberikan generalisasi prediktif bersama di seluruh status yang belum terlihat.

Bukti aritmetika-rasional ini menggunakan aksioma standar Lean `propext`,
`Classical.choice`, dan `Quot.sound`. Mereka menetapkan maksimum aljabar
berhingga, bukan batas galat statistik, eksekusi asli, atau kebenaran akuntansi
sumber daya. Pemeriksa pemutaran ulang asli berhingga mempertahankan kebijakan
aksiomanya yang terpisah dan lebih sempit.

Untuk kemungkinan induk positif dan `alpha*q` positif, perbandingan persis
`Q / Pmax > 1 / (alpha*q)` ekuivalen dengan `alpha*q*Q > Pmax`. Di sini `q`
adalah massa program-dan-pandangan yang dialokasikan. Perbandingan
preferensi-kode terpisah `q*Qchild > QparentPredictive` tidak menetapkan batas
positif-palsu semua-nol.

`VerumExternalReplay/FiniteAdmission.lean` membuktikan batas galat berhingga
bersyarat pada ruang hasil bersama yang atomnya adalah jalur eksperimen lengkap.
Jika massa prediktif berjumlah paling banyak satu dan kemungkinan maksimum induk
secara titik demi titik mendominasi probabilitas nol sejati, probabilitas
penolakan satu pengujian paling banyak `alpha*q`. Gabungan atas keluarga berbayar
berhingga paling banyak `alpha*sum(q)`, sehingga paling banyak `alpha` ketika
alokasi berjumlah paling banyak satu. Peristiwa penolakan yang tumpang tindih
tidak memerlukan asumsi independensi. Pemilihan bergantung-data tercakup hanya
ketika penolakannya menyiratkan salah satu pengujian berbayar yang sama
tersebut menolak. Setiap entri berulang dikenai biaya; nama atau pandangan
baru tidaklah gratis. Gunakan `0 < alpha < 1` untuk tingkat galat nontrivial.

`VerumExternalReplay/FiniteRisk.lean` memperluas fondasi ini ke persilangan
pertama pada horizon berhingga sembarang. Massa prediktif nonnegatif mengalir
dari setiap riwayat ke himpunan lengkap hasil berikutnya yang mungkin tanpa
meningkat. Riwayat persilangan-pertama membentuk potongan: turunan dari
persilangan sebelumnya tidak dihitung lagi. Model membuktikan bahwa massanya
sama dengan peristiwa jalur penuh di bawah aliran nol yang terkonservasi. Jika
massa nol dibatasi oleh selubung `D`, maka persilangan `D <= alpha*q*Q` memiliki
massa peristiwa paling banyak `alpha*q`. Perbandingan ini tidak menggunakan
pembagian dan tetap terdefinisi pada riwayat bermassa-nol; rasio itu sendiri
tidak harus merupakan supermartingale. Keluarga berhingga yang dideklarasikan
sebelumnya dengan total alokasi paling banyak satu memiliki risiko gabungan
paling banyak `alpha`, termasuk peristiwa yang tumpang tindih.

Publikasi tertunda tercakup ketika setiap jalur yang diterbitkan mempertahankan
persilangan ambang batas sebelumnya yang asli dari eksperimen yang sama
tersebut. Peristiwa jalur terpilih kemudian menjadi subhimpunan dari peristiwa
persilangan, sehingga probabilitasnya mematuhi batas yang sama. Pemilihan dapat
bergantung pada riwayat berhingga lengkap; ia tidak harus menerbitkan
persilangan paling awal. Ini tidak mengotorisasi prediktor baru, batas
eksperimen retrospektif, alokasi yang diubah, atau tanda terima persilangan
buatan. Suatu implementasi harus mempertahankan kepemilikan dan awalan kausal
yang menghubungkan publikasi ke persilangan aslinya.

Teorema mensyaratkan cabang hasil lengkap, massa prediktif kausal, dan dominasi
nol titik demi titik. Ia tidak menyimpulkan properti ini dari jejak asli yang
berhasil. Semantik probabilitas horizon tak berhingga, deklarasi adaptif,
kepemilikan baris yang dipertahankan, dan penghitungan kemungkinan yang persis
pada implementasi memerlukan bukti korespondensinya sendiri.

Ini adalah jaminan bersyarat eksplisit. Bukti tidak menurunkan dominasi
kemungkinan nol, pemilihan konteks kausal, atau protokol pelatihan dan evaluasi
beku yang valid dari hitungan. Setiap prediktor pengujian harus memiliki massa
total paling banyak satu pada ruang sampel lengkap yang sama; skor marginal atau
awalan saja tidak memasok premis tersebut. Penghentian horizon tak berhingga,
pembaruan hitungan asli, identitas alfabet, komputasi kemungkinan, dan
keputusan penerimaan aktual tetap memerlukan bukti terpisah.

Pembentukan jalur-dependen bernama memeriksa bukti jalur dasar, pembawa
keluarga, dan kedua serat titik akhir. Reduksi homogen mensyaratkan bukti
refleksivitas aktual; titik akhir perulangan yang sama saja tidaklah cukup.
Lihat [reduksi kubikal](/id/docs/verification/cubical-hott#computational-univalence)
untuk batas pemeriksa di sekitarnya dan pembukti eksternal.

Transport jalur biasa memeriksa nilai sumber terhadap tipe kiri jalur dan
mengembalikan tipe kanannya. Hanya bukti refleksif yang berkomputasi ke nilai
sumber. Transport kubikal yang diperumum dengan muka regularitas tidak didukung
oleh term bernama ini.

`CoreTerm::HComp` dan `CoreTerm::Glue` bernama mentah ditolak
(`UnsupportedCubical`) karena pengikatan dimensi umum, elemen parsial sembarang,
dan ekuivalensi perekatan dependen sembarang berada di luar pemeriksa inti
bernama. Sintaks mentahnya tidak dapat mengotorisasi reduksi muka. Secara
terpisah, `crates/verum_kernel/src/total_glue.rs` menyediakan aturan Glue-ketat
turunan (`GlueIndex`, `TotalGlue`, `GlueEquivalence`, `GlueCover`,
`PartialGlue`) untuk isomorfisme ketat atas fragmen `Pi`/`Sigma`/`Path` terbatas
pada muka yang tersirat atau penutup parsial berhingga, memutar ulang proyeksi
serta substitusi selang atau term melalui putusan kernel biasa; aturan turunan
ini tidak menetapkan aturan pengetikan atau reduksi untuk `CoreTerm::Glue`
sembarang atau ekuivalensi dependen umum. Aljabar muka kanonis bersama
(`cofibration.rs`) dan penurunan pengurai berlingkupnya, bersama dengan
aljabar selang De Morgan (`interval.rs`) dan lingkup dimensi eksplisit di
`Context`, tidak menggantikan komposisi Kan umum. Eliminasi induktif tingkat
lebih tinggi ditolak karena bukti koherensi-jalur tidak diperiksa.

Kesahihan penuh kalkulus bernama dan cakupan ujung-ke-ujung lengkap dari bukti
permukaan belum ditetapkan. Ekspor bukti eksternal tetap tunduk pada pembatasan
yang dijelaskan dalam [ekspor bukti](/id/docs/verification/proof-export).

## Lihat juga {#see-also}

- **[Integrasi SMT](/id/docs/architecture/smt-integration)** — subsistem SMT di
  sekitarnya (adaptor solver, taktik pencarian bukti).
- **[Verifikasi → verifikasi bertahap](/id/docs/verification/gradual-verification)** — model berhadapan-pengguna, atribut `@framework(...)`, audit batas-tepercaya.
- **[Verifikasi → perutean SMT](/id/docs/verification/smt-routing)** —
  kebijakan pemilihan solver.
- **[stdlib bukti → PCC](/id/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  format sertifikat.
