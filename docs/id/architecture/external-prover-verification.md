---
sidebar_position: 10
title: "Verifikasi Pembukti Eksternal"
description: "Cakupan, asumsi, dan cakupan backend dari skema aturan kernel yang diekspor."
locale: "id"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/id/docs/architecture/external-prover-verification"
---

# Verifikasi Pembukti Eksternal {#external-prover-verification}

Verum mengekspor putusan pengetikan abstrak untuk tinjauan eksternal. Lean dan
Coq dapat memeriksa bahwa kesimpulan suatu aturan mengikuti premis-premis yang
dinyatakan dengan menerapkan konstruktor yang sesuai dari putusan tersebut.
Sebagai contoh, aturan aplikasi mengambil bukti bahwa fungsi tersebut memiliki
tipe fungsi dependen dan bahwa argumennya memiliki tipe domain. Aturan ini
menyimpulkan bahwa aplikasi tersebut memiliki kodomain dengan argumen
disubstitusikan untuk pengikat (*binder*).

Hasil ini berkaitan dengan definisi pengetikan di dalam berkas yang diekspor.
Menunjukkan bahwa Rust memeriksa premis-premis tersebut memerlukan bukti
korespondensi untuk pemeriksa yang dapat dieksekusi. Mengaitkan putusan
tersebut dengan sumber Verum juga memerlukan pembenaran penguraian dan
elaborasi. [Alur verifikasi](./verification-pipeline.md)

## Mulai cepat {#quick-start}

Verifikasi klaim monotonisitas yang sah secara lokal melalui alur SMT Verum sebelum menjalankan baterai audit pembukti eksternal:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Cakupan aturan {#rule-coverage}

Registri aturan Rust dan inventaris Verum di
`core/verify/kernel_soundness/` mendeskripsikan 38 pengidentifikasi aturan.

| Status inventaris | Aturan | Arti |
|---|---:|---|
| `Proved` | 21 | Model Lean dan Coq memiliki derivasi lokal dari aturan yang dideklarasikan dari premis-premisnya. |
| `UnverifiedFrameworkReference` | 7 | Aturan struktural memiliki derivasi skema lokal dan kutipan terpisah. Keberlakuan hasil yang dikutip tetap belum terverifikasi. |
| `Unsupported` | 5 | Kernel yang dapat dieksekusi menolak operasi tersebut atau tidak memiliki aturan yang mengizinkan inferensi yang dinyatakan. Ekspor menghilangkan aturan inferensi tersebut. |
| `ModelUnavailable` | 5 | Pemeriksaan natif memerlukan informasi yang tidak ada dalam model. Ekspor menghilangkan aturan inferensi tersebut. |
| `Admitted` | 0 | Pengekspor mencatat alasan kewajiban yang belum terselesaikan dan menghilangkan teoremanya. |

Ketujuh referensi tersebut menyertai pembentukan fungsi dependen, pengenalan
lambda, aplikasi, pembentukan tipe pasangan dependen, pemasangan, dan kedua
proyeksi. Lema aturan Lean dan Coq yang terkait menggunakan konstruktor lokal.
Pemeriksa bukti yang mencantumkan dependensi dari lema-lema tersebut melihat
deklarasi yang digunakannya. Pengidentifikasi kerangka kerja dan kutipan
bibliografi tersedia di dalam laporan kepercayaan. [Aksioma kerangka kerja](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Kelima entri `Unsupported` mencakup penolakan yang berbeda-beda.

| Aturan | Alasan penghilangan |
|---|---|
| `K_HComp`, `K_Glue` | Pemeriksa natif menolak komposisi dan pengeleman karena pemeriksaan batas dan koherensinya tidak tersedia. |
| `K_Smt` | Amplop pemecah (*solver*) opaq tidak menyediakan rekonstruksi yang diperiksa. Kernel menolaknya bahkan ketika mengenali tag pemecahnya. |
| `K_Eps_Mu`, `K_Round_Trip` | Tidak ada aturan natif yang mengizinkan pemindahan tipe sembarang dari sebuah pemberlakuan (*enactment*) ke artikulasi atau penetapan tipe yang dipulihkan semata-mata berdasarkan klaim perjalanan pulang-pergi (*round-trip*). |

Untuk `ModelUnavailable`, perbedaannya terlihat pada titik masuk natif.
Referensi aksioma memperoleh tipenya dari registri aksioma. Pembentukan
induktif membutuhkan registri deklarasi dan pemeriksaan parameter. Kepositifan
membutuhkan analisis argumen konstruktor, dan eliminasi memeriksa cabang
terhadap deklarasi yang terdaftar. Pembentukan penyempurnaan omega memeriksa
batas ordinal pada kedalaman modal. Model tidak memiliki putusan-putusan
tersebut untuk `K_FwAx`, `K_Inductive`, `K_Pos`, `K_Elim`, dan
`K_Refine_Omega`. Menghilangkan aturan inferensi tetap memungkinkan ekspor
untuk mendeskripsikan sintaks suku (*term*) bagi operasi tersebut.

## Apa yang diperiksa setiap backend {#what-each-backend-checks}

| Backend | Cakupan |
|---|---|
| Lean 4 | Mengodekan skema yang didukung sebagai relasi `Typing` induktif. Lema per aturan menerapkan konstruktornya. |
| Coq / Rocq | Mengodekan skema yang didukung sebagai relasi `Typing` induktif dan memeriksa bukti konstruktor dari lema yang sesuai. |
| Isabelle/HOL | Memeriksa sembilan aturan struktural untuk variabel, semesta, fungsi dependen, dan pasangan dependen. Cakupan buktinya berakhir pada fragmen tersebut. |
| Cubical Agda | Merepresentasikan inventaris aturan dan mencatat kutipan serta penghilangan. Backend ini tidak menyediakan bukti pengetikan per aturan. |

Untuk pengenalan penyempurnaan, premis yang dideklarasikan mencakup saksi
dari predikat yang diinstansiasi pada nilai yang diusulkan. Untuk eliminasi
kuosien, premis tersebut mencakup bukti bahwa fungsi kasus menghormati
relasinya. Untuk konjungsi modal, setiap komponen memiliki premis pengetikan
dan kesimpulannya memiliki sort `Prop`. Keabsahan substitusi, korespondensi
premis-premis ini dengan Rust, dan konsistensi kalkulus lengkap merupakan
kewajiban metateoretis yang terpisah.

## Menjalankan audit {#running-the-audits}

Pada salinan kerja Verum, jalankan perintah-perintah ini dari direktori proyek
`core/` dengan CLI Verum berada pada `PATH` Anda. Perintah pertama melaporkan
cakupan yang dideklarasikan dan memancarkan berkas Lean serta Coq di bawah
`target/audit-reports/kernel-soundness/`. Entri JSON `backend_models`
menghitung derivasi skema pengetikan terhadap seluruh 38 aturan katalog. Lean
dan Coq masing-masing mencakup 28, Isabelle mencakup sembilan, dan Agda
mencakup nol. Bidang otoritas berbunyi `external_replay: "not_run"` dan
`implementation_correspondence: "not_established"`. Perintah kedua mencantumkan
klasifikasi, kutipan, dan alasan penghilangan.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` menghasilkan ulang berkas Lean
(`KernelSoundness.lean`), Coq (`kernel_soundness.v`), dan Isabelle
(`KernelSoundness.thy`) di bawah `target/audit-reports/kernel-soundness/`,
lalu memanggil Lean melalui `lake build`, Coq melalui `coqc`, dan Isabelle
melalui `isabelle build`. `--backend` menerima `lean`, `coq`, `isabelle`, atau
`all`, dan secara bawaan menggunakan ketiga backend yang dapat diputar ulang.
Dengan `--format json`, penggerak juga menulis
`target/audit-reports/kernel-soundness/external-prover-replay.json`. Pasang
versi Lean yang disebutkan di `verification/external/lean/lean-toolchain`.
Inventaris Agda di `verification/external/agda/KernelSoundness.agda` berada di
luar pemutaran ulang CLI ini.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| Putusan pemutaran ulang JSON | Interpretasi |
|---|---|
| `SchemaElaborated` | Alat menerima skema yang dihasilkannya di bawah definisi dan asumsi target. |
| `IouOnly` | Penggerak pemutaran ulang melaporkan penanda pengakuan eksplisit (*explicit admission marker*). |
| `HardError` | Pemutaran ulang gagal. Laporan menyertakan keluaran diagnostik. |
| `NotAvailable` | Alat yang dipilih atau proyeknya tidak dapat ditemukan. Dengan `--strict`, hal ini membuat perintah gagal. |

Ringkasan JSON membedakan `execution_passes` dari
`schema_elaboration_complete`. Sebagai contoh, pembukti yang tidak ada dapat
bersifat imbauan sambil membiarkan elaborasi tetap tidak lengkap. Baca
bidang cakupan bersama hasil prosesnya. Penggerak melaporkan
`axiom_dependencies: "not_inspected"` dan
`implementation_correspondence: "not_established"`.

Untuk membandingkan keputusan yang dapat dieksekusi pada sekumpulan
sertifikat, gunakan pemeriksa diferensial. Alat ini membandingkan penerimaan
atau penolakan Rust dan Lean untuk setiap masukan dalam rangkaian uji.
Hasilnya berlaku untuk sertifikat yang diuji. [Pemeriksa Lean diferensial](./differential-lean-checker.md)
