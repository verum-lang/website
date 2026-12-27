---
sidebar_position: 9
title: Batas Kepercayaan Kernel
description: "Pemeriksa ganda verum_proof yang berdiri sendiri (verum-native/1), batas di luar proses verum_source_proof, infrastruktur CoreTerm verum_kernel yang lebih luas, serta jaminan tepat dari pemutaran ulang sertifikat, atestasi solver, dan registri audit."
locale: "id"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/id/docs/architecture/trusted-kernel"
---

# Batas Kepercayaan Kernel {#kernel-trust-boundaries}

Verum memisahkan konstruksi bukti dari pemeriksaan bukti. Batasnya adalah
sebuah kontrak yang dapat dieksekusi: suatu pemeriksa tertentu menerima suatu term tertentu
pada suatu tipe tertentu. Tiga crate terpisah membentuk tumpukan pemeriksaan —
`verum_proof`, `verum_source_proof`, dan `verum_kernel` — dan menyebut sebuah
crate saja tidak mengidentifikasi kontrak kepercayaan mana yang dijalankan.

Tujuan arsitekturalnya adalah bahasa sistem di mana bukti, program yang dapat
dieksekusi, dan asumsi eksplisit tetap terhubung. Koneksi yang dapat diandalkan
mengharuskan pembedaan permukaan-permukaan berikut.

| Permukaan | Crate | Masukan dan otoritas | Apa yang dibuktikan oleh penerimaan |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | JSON `Judgment` ketat (`profile`, `statement`, `certificate`), diperiksa oleh **keduanya**: `proof_checker` (substitusi + WHNF) dan `proof_checker_nbe` (NbE) | Kedua algoritma menerima `Term` tertutup pada `statement == claimed_type` di bawah fondasi yang dipilih (`Intensional` atau `FunctionExtensionality` pilihan) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | `Judgment` `verum-native/1` yang sama dalam proses anak terisolasi dengan batas atas `setrlimit` OS dan pengawasan waktu-dinding | Putusan pemeriksa ganda yang sama, ditambah `WorkerReceipt` terverifikasi yang mengisolasi masukan tak tepercaya dari proses induk |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | `SourceRequest` ketat (`verum-source-pi-id/1` atau `verum-source-finite/1`), diurai melalui `verum_fast_parser` dan dielaborasi menjadi judgment `verum-native/1` dalam worker terisolasi | Byte sumber UTF-8 dan rentang persis cocok dengan pengikatan SHA-256, pendekodean terbatas menegakkan amplop JSON dan anggaran `AdmissionLimits`, serta judgment hasil elaborasi lolos `verum_proof`; **tidak** mensertifikasi penurunan kompilator atau eksekusi natif |
| `proof_checker::Certificate::verify` & `proof_checker_nbe::verify_certificate` | `verum_proof` (diekspor ulang oleh `verum_kernel`) | `Term` tertutup dan `claimed_type` | Pemeriksaan algoritma-tunggal langsung atas fungsi dependen, pasangan, tipe identitas, tipe data orde-pertama/terindeks, dan definisi lokal |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | `CoreTerm` bernama yang lebih luas, konteks, serta registri aksioma/induktif | Penerimaan di bawah aturan API tersebut dan asumsi yang terdaftar |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | Amplop `SmtCertificate` dan hash kewajiban yang diharapkan | Pemeriksaan amplop dan asosiasi tujuan, diikuti penolakan eksplisit (`KernelError::UnsupportedSmtCertificate`) hingga rekonstruksi terperiksa aturan-demi-aturan tersedia |
| Registri audit & `VerificationVerdict::StructuralOnly` | `verum_kernel` | Manifes aturan, sitasi, dan persyaratan terdeklarasi | Inspeksi struktural dan catatan provenans (`StructuralOnly`), berbeda dari pemutaran ulang teorema `Discharged` |

Sumber:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Mulai cepat {#quick-start}

Jalankan teorema aritmetika tertutup yang diverifikasi tanpa aksioma eksternal bersama fungsi `main`-nya yang dapat dieksekusi:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Di mana kernel berada {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Deklarasi sumber Verum"] --> SP["verum_source_proof<br/>(worker terisolasi: pi-id/1 atau finite/1)"]
    SP --> C["Judgment verum-native/1 tertutup"]
    P["Penghasil sertifikat langsung"] --> C
    C --> ADM["verum_proof::admission<br/>(dekode ketat + batas struktural)"]
    ADM --> A["proof_checker (substitusi + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(keduanya harus sepakat)"]
    B --> V
    S["Hasil solver SMT + SmtCertificate"] --> R["Pemeriksaan amplop + hash verum_kernel"]
    R --> W["Ditolak: UnsupportedSmtCertificate"]
    F["Deklarasi kerangka kerja & manifes"] --> T["VerificationVerdict::StructuralOnly"]
```

Untuk rute sertifikat minimal, pencarian taktik dan elaborasi tidak perlu
dipercaya menghasilkan term yang tertipisasi dengan baik: hasilnya diperiksa ulang.
Namun, memeriksa suatu term tidak membuktikan bahwa tipe terklaimnya adalah
pernyataan yang dimaksudkan pengguna. Mengikat pernyataan sumber, definisi yang
diimpor, dan sertifikat adalah kewajiban terpisah dari penghasil dan konsumen.

Jembatan AST-ke-tujuan-minimal secara eksplisit menolak parameter teorema dan
klausa `requires`, kontrak fungsi sumber, serta tipe penyempurnaan sumber.
Rute-rute ini mengembalikan `UnsupportedExpression` sebelum membentuk tujuan
kernel. Masukan `VerificationGoal` formal eksplisit tetap menjadi API terpisah. Lihat [batas sumber-ke-tujuan](../verification/knowledge-systems.md#source-to-goal-boundary)
untuk fragmen yang diterima dan hasil penolakan.

## `verum_proof` dan pemeriksa ganda `verum-native/1` {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`) adalah crate pemeriksa term-bukti
portabel yang berdiri sendiri; `verum_kernel::proof_checker` dan
`verum_kernel::proof_checker_nbe` merupakan ekspor ulang tipis dari modul-modulnya.

Titik masuk penerimaan `verum_proof::admission::replay` menegakkan alur
multi-tahap yang ketat untuk profil **`verum-native/1`** (intensional; pemverifikasi
juga dapat memilih secara eksplisit ke `verum-native-funext/1` untuk ekstensionalitas
fungsi, dan artefak yang diajukan tidak dapat secara diam-diam memperkuat profil
yang dipilih):

1. **Pendekodean ketat dan batas struktural (`AdmissionLimits`)**: menegakkan
   batas maksimum byte masukan, kedalaman penyarangan kontainer JSON secara iteratif,
   jumlah simpul, dan kedalaman term tanpa luapan deserialisasi rekursif; menolak
   bidang JSON yang tidak dikenal atau duplikat.
2. **Pengikatan cakupan dan pernyataan**: memeriksa bahwa semua variabel de Bruijn
   tertutup di dalam pengikatnya dan bahwa `judgment.statement ==
   judgment.certificate.claimed_type`.
3. **Pemeriksaan term ganda independen**: menjalankan **keduanya**, pemeriksa
   substitusi/WHNF (`Certificate::verify_with_foundation`) dan pemeriksa
   *normalization-by-evaluation* (`proof_checker_nbe::verify_certificate_with_foundation`). Keduanya
   harus berhasil untuk menghasilkan `ReplayOutcome::Accepted`.
4. **Hasil operasional bertipe dan identitas pemeriksa**: setiap kegagalan dipetakan ke
   `ReplayOutcome` eksplisit (`Accepted`, `Rejected`, `Unsupported`,
   `ResourceExhausted`, `Inconclusive`) sehingga batas bahan bakar normalisasi atau
   batas struktural tidak pernah menyamar sebagai penolakan semantik. Setiap `Report` membawa
   digest BLAKE3 `checker_identity()` atas kebijakan penerimaan, profil,
   dan sumber pemeriksa.

Untuk masukan yang tidak tepercaya, `verum_proof::process` (dan biner `verum-proof`)
menjalankan pemutaran ulang dalam proses anak terisolasi dengan batas atas `setrlimit` OS
(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0`, dan
`RLIMIT_AS` pada Unix non-macOS) ditambah pengawasan waktu-dinding induk, memverifikasi
`WorkerReceipt` yang dikembalikan sebelum menerima putusan.

## Batas sumber di luar proses `verum_source_proof` {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` menyediakan elaborasi sumber-persis pilihan di atas
pengurai produksi (`verum_fast_parser`) dan `verum_proof`:

- **Dua profil eksplisit**: `verum-source-pi-id/1` mengelaborasi deklarasi
  `theorem`, `lemma`, atau `corollary` tingkat atas yang dipilih (termasuk produk
  dependen yang ditulis dengan `forall` atau hipotesis hukum dependen rank-2 khusus-meta
  `fn<i: meta X>() -> E(...)` yang diinstansiasi melalui aplikasi term eksplisit
  `law(j)`, sambil menolak deklarasi dengan atribut yang memerlukan semantik
  eksplisit); `verum-source-finite/1` memeriksa kontrak dari fragmen sumber
  terbatas total.
- **Pengikatan sumber persis**: setiap `SourceReport` mengikat digest SHA-256 dari
  keseluruhan byte sumber, rentang deklarasi UTF-8 persis, identitas elaborator,
  serta `Report` dan `Judgment` `verum-native/1` yang tertanam
  (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Isolasi di luar proses dan pendekodean laporan terbatas**: permintaan sumber tak tepercaya
  berjalan dalam proses worker terbatas (`WORKER_LIMITS`,
  biner `verum-source-replay`) alih-alih di dalam proses server atau IDE.
  Pemanggil mendekode dan memvalidasi keluaran worker melalui `SourceReport::decode_for(&bytes, &request)`
  (atau `SourceReport::decode_bounded` + `validate_for`), yang melakukan pemeriksaan
  amplop JSON iteratif dengan stack `O(1)` (`REPORT_JSON_NESTING_LIMIT`) dan
  menegakkan batas struktural `AdmissionLimits` — menangani laporan bukti valid
  yang lebih dalam dari 128 kontainer JSON pada stack biasa — sebelum memverifikasi profil,
  deklarasi, hash sumber/rentang, identitas elaborator, dan konsistensi pemeriksa
  natif.
- **Batas cakupan**: tidak ada profil sumber yang mensertifikasi penurunan kompilator,
  eksekusi bytecode, atau pembangkitan kode natif.

Untuk graf bukti Pi/Id, `verum-source-replay --modules-review` mengusulkan sasaran untuk ditinjau. Simpan sasaran yang disetujui secara terpisah dari masukan. `verum-source-replay --modules-replay approved.json` mencocokkan seluruh graf impor dengan sasaran tersebut dan meneruskan setiap penilaian tertutup ke `verum-proof` di direktori yang sama. Usulan saja tidak membuktikan teorema.

## Kalkulus CoreTerm {#the-coreterm-calculus}

Dua bahasa term memiliki peran yang berbeda:

- **`proof_checker::Term`** menggunakan indeks de Bruijn, ekspresi
  tingkat-semesta, fungsi dan pasangan dependen, tipe identitas, refleksivitas,
  serta eliminator transpor terindeks-titik-akhir. Bahasa ini juga membawa deklarasi
  tipe data orde-pertama lengkap dengan bidang dan indeks dependen, konstruktor
  milik sendiri, induksi terindeks, dan definisi lokal terperiksa. Ia tidak memiliki
  konstruktor `Axiom`, SMT, penyempurnaan, atau kubikal sembarang.
- **`term::CoreTerm`** adalah representasi pengikat bernama yang lebih luas dan
  digunakan oleh infrastruktur elaborasi dan verifikasi. Bahasa ini juga merepresentasikan
  penyempurnaan, operasi kubikal, kuosien, induktif, modalitas, dan aksioma
  terdaftar. Keberadaan sebuah konstruktor bukan merupakan bukti bahwa setiap penggunaan
  bahasa permukaan diturunkan ke bahasa sertifikat minimal.

Lihat [referensi aturan term-bukti](../verification/trusted-kernel.md)
untuk fragmen yang diterima. Konsumen harus menyebutkan kalkulus mana yang digunakan
artefak tersimpan; keduanya tidak dapat dipertukarkan hanya dengan mengubah label format.

## Aturan pengetipan {#typing-rules}

Pemeriksa sertifikat minimal dimulai dari konteks kosong. Ia memvalidasi
tipe terklaim, menyimpulkan tipe term bukti, lalu memeriksa konversi.
Tingkat semesta dan substitusi dependen merupakan bagian dari pemeriksaan ini.
Judgment konteks terbuka yang diterima bersifat kondisional terhadap konteks tersebut; ia
bukan teorema tertutup hingga asumsi-asumsinya dilunasi atau diabstraksikan.

Fungsi bernama `verify_full` menerima registri aksioma; `verify_with_inductives`
juga menerima registri induktif. Batas kepercayaannya mencakup
deklarasi terperiksa dan asumsi eksplisit yang digunakan oleh rute tersebut. Audit
registri yang berhasil bukanlah pengganti untuk memeriksa suatu bukti tertentu
terhadap pernyataannya yang lengkap.

Untuk `CoreTerm::Refine` bernama, pembentukan memerlukan tipe dasar dalam suatu semesta
dan predikat terbuka bertipe `Prop` dalam konteks yang diperluas oleh pengikat
penyempurnaan. Pemeriksa menormalkan tipe predikat yang disimpulkan dan secara independen
menegakkan batasan kedalaman. Boolean biasa, nilai data, tipe, atau bukti dari
proposisi lain tidak dapat menggantikan proposisi itu sendiri. Predikat sumber
Boolean memerlukan refleksi terperiksa ke dalam proposisi sebelum batas ini.
Pembentukan membuktikan bahwa penyempurnaan adalah suatu tipe; ia tidak menyediakan penghuni
dan tidak membuktikan instansiasi predikatnya. Aturan ini tidak memperluas kalkulus
sertifikat portabel yang terpisah dengan konstruktor penyempurnaan.

## Fungsi substitute {#the-substitute-function}

Pemeriksa minimal mengimplementasikan penghindaran penangkapan variabel (*capture avoidance*) melalui penggeseran
dan substitusi de Bruijn. Implementasi `CoreTerm` yang lebih luas menggunakan
pengikat bernama dan pembangkitan nama segar. Kedua algoritma beroperasi pada
pembawa yang berbeda dan diuji secara terpisah.

Pengujian substitusi dapat mendeteksi cacat implementasi konkret. Teorema
pelestarian metateoretik yang lengkap akan mengaitkan pula seluruh masukan, konteks,
dan reduksi yang diizinkan. Keduanya adalah bentuk bukti yang berbeda.

## Kesetaraan definisional {#definitional-equality}

Konversi bergantung pada pemeriksa yang dipilih dan lingkungan yang tersedia baginya.
Normalizer yang lebih luas dapat membuka lipatan definisi registri transparan apabila
disediakan registrinya; aksioma buram tetap buram. Dengan demikian, menambahkan
registri dapat memungkinkan kesetaraan yang tidak dapat ditetapkan oleh panggilan bebas-registri.
Kode normalisasi yang sama tidak membuat titik masuknya dapat saling dipertukarkan.

Pemeriksa terbatas mungkin gagal menyelesaikan suatu konversi. Konsumen harus
mempertahankan hasil sumber daya tersebut alih-alih menyimpulkan bahwa proposisinya salah.
[Profil sistem pengetahuan](../verification/knowledge-systems.md)
menentukan cara mempertahankan pembedaan ini dalam bukti verifikasi yang tersimpan.

## `AxiomRegistry` {#axiomregistry}

Registri mencatat deklarasi bernama, tipe terdeklarasi, dan atribusi kerangka kerja.
Definisi transparan dan asumsi buram memiliki peran berbeda: suatu definisi
memiliki badan untuk diperiksa; suatu postulat memperluas apa yang boleh diasumsikan.
Referensi bibliografi menjelaskan provenans sebuah asumsi, bukan term bukti
yang meneguhkan asumsi tersebut.

Klasifikasi profil fondasi dapat menyingkap ketidakcocokan terdeklarasi
dan sitasi yang belum terselesaikan. Hal tersebut tidak membuktikan konsistensi relatif atau
membangun interpretasi setia di antara fondasi sembarang.

## Sertifikat SMT {#the-smt-certificate}

`SmtCertificate` membawa versi amplop, identitas backend, byte jejak,
hash kewajiban, dan metadata diagnostik. Kernel yang dapat dieksekusi memvalidasi
amplop sebelum melaporkan `UnsupportedSmtCertificate`: keluaran solver buram
tidak memiliki rekonstruksi terperiksa dan tidak dapat menghasilkan saksi aksioma maupun bukti.
Amplop yang cacat tetap mempertahankan kesalahan validasinya masing-masing.

`replay_smt_cert_with_obligation` juga membandingkan hash yang diharapkan yang
dipasok sebelum menolak bukti yang tidak didukung. Ini mendeteksi amplop untuk
kewajiban yang berbeda; hash yang cocok bukanlah bukti ataupun izin untuk menerima
hasil solver. Hash yang diharapkan harus berasal dari tujuan konsumen, bukan
dari sertifikat itu sendiri.

Penerimaan memerlukan rekonstruksi terperiksa aturan-demi-aturan atau prosedur
keputusan terverifikasi yang diterapkan pada kewajiban persis tersebut. Diagnostik
dan jejak solver tetap menjadi bukti yang berguna untuk investigasi, tetapi bukan derivasi
`.vproof` minimal. Inventaris aturan abstrak mencatat `K_Smt` sebagai `Unsupported` dan
mengecualikannya dari aturan inferensi yang diekspor serta agregat teorema. Dalam
`verum_kernel::verdict`, inspeksi struktural, audit manifes, dan pemeriksaan sitasi melaporkan
`VerificationVerdict::StructuralOnly` — yang secara eksplisit terpisah dari
`VerificationVerdict::Discharged` — sehingga pengamatan diagnostik tidak pernah memberikan
otoritas pelunasan teorema.

## Enumerasi TCB {#tcb-enumeration}

Untuk sertifikat minimal tertutup, batas eksekusi mencakup pemeriksa
yang dipilih, pendekode sertifikat, toolchain/runtime host, dan mesin.
Batas makna selain itu mencakup korespondensi antara
`claimed_type` dan pernyataan yang dimaksudkan pengguna.

Rute yang lebih luas menambahkan asumsinya sendiri: registri, atestasi solver,
asumsi bukti asing, atau semantik kompilasi. Pertahankan dependensi ini
melekat pada hasil. *Self-hosting* mengubah bahasa implementasi;
hal itu dengan sendirinya tidak menghilangkan kepercayaan kompilator atau membuktikan konsistensi.

`KernelV0Kernel` memanggil pemeriksa sertifikat langsung sebelum memeriksa
manifes bootstrap dan persyaratan metateori yang dideklarasikan. Oleh karena itu, ia
menambahkan pemeriksaan kebijakan, alih-alih algoritma pemeriksaan term ketiga yang independen.
Lihat [verifikasi diferensial](../verification/two-kernel-architecture.md).

## Cakupan pengujian {#test-coverage}

Jalankan dari checkout bahasa Verum:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Perintah audit menggunakan biner `verum` pada jalur yang dipilih. Catat identitasnya
dan simpan kontrol positif dan penolak bersama laporan. Rangkaian pengujian yang lulus
memberikan bukti untuk kasus yang diuji; manifes yang bersih atau kesepakatan
antar pemeriksa bukanlah bukti kesahihan implementasi secara keseluruhan.

## Lihat juga {#see-also}

- [Profil verifikasi sistem pengetahuan](../verification/knowledge-systems.md)
  — pemeriksaan yang dapat direproduksi dan kontrak integrasi Noesis.
- [Pemeriksa term-bukti tepercaya](../verification/trusted-kernel.md)
  — aturan, bahasa sertifikat, dan batasan.
- [Verifikasi pembukti eksternal](./external-prover-verification.md)
  — apa yang dibuktikan oleh penerimaan alat eksternal.
- [Alur verifikasi](./verification-pipeline.md)
  — integrasi yang menghadap kompilator.
