---
sidebar_position: 8
title: "Korpus Bukti"
description: "Bagaimana korpus bukti berskala besar disusun di Verum — tata letak, stratifikasi, pelacakan status, dan CI gerbang rilis."
locale: "id"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/id/docs/verification/proof-corpora"
---

# Korpus bukti {#proof-corpora}

Infrastruktur verifikasi Verum — pengiriman `@verify(...)`
berlapis, atribusi aksioma `@framework(name, "citation")`,
`verum_kernel` bergaya LCF, `verum audit --framework-axioms`,
`verum audit --proof-honesty`, dan `verum check-proof` — dirancang untuk
mendukung **sembarang** korpus bukti berskala besar.

Halaman ini menjelaskan seperti apa korpus bukti di Verum: tata letak
cog-nya, cara ia menstratifikasi teorema berdasarkan kepercayaan, inventaris audit
yang ditegakkan di CI, dan alur kerja publikasi yang menjaga setiap asumsi tepercaya
dan sertifikat tetap dapat diputar ulang.

## Mulai cepat {#quick-start}

Jalankan berkas korpus terstratifikasi minimal yang berisi lema dasar dan teorema turunan yang diverifikasi bersama:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## Apa itu korpus bukti {#what-a-proof-corpus-is}

Korpus bukti adalah proyek eksternal — sebuah cog di registri paket
Verum — yang:

1. Mendeklarasikan kumpulan item `theorem`, `lemma`, `corollary`, dan
   `axiom` yang mencakup subjek matematis atau ilmiah yang terdefinisi.
2. Menstratifikasi deklarasinya dengan penanda `@framework(name, …)` sehingga
   batas tepercaya dapat dienumerasi melalui
   `verum audit --framework-axioms` dan diperiksa konsistensi timbal baliknya
   melalui `verum audit --framework-conflicts`.
3. Memilih strategi `@verify(certified)` untuk teorema gerbang rilis
   dan strategi lebih rendah (`fast` / `static` / `formal` /
   `proof` / `thorough`) untuk lema internal.
4. Memutar ulang sertifikat bukti asli (`verum-native/1`, `.vproof`)
   melalui kernel tepercaya (`verum check-proof`), menjaga setiap
   asumsi yang diterima dan korespondensi sumber tetap eksplisit.

Korpus bukan ekstensi pustaka standar — ia adalah *konsumen* Verum.
Pustaka standar Verum menyediakan primitif (`core.math`,
`core.theory_interop`, `core.proof.tactics`, `core.verify`); korpus
merangkainya menjadi pustaka teorema spesifik disiplin ilmu.

## Tata letak umum {#typical-layout}

Korpus bukti Verum adalah cog biasa dengan konvensi organisasional
tambahan:

- sebuah `Verum.toml` dengan manifes profil riset (batas waktu habis,
  bawaan `[verify]` dan profil bernama, set aksioma kerangka kerja yang diizinkan);
- `src/` yang dipecah menjadi subdirektori berlapis, dari fondasi menuju
  konten yang semakin terstratifikasi. Nama lapisan umum yang digunakan oleh korpus
  fisik / kategoris:
    - **foundations** — tipe atomik korpus, invarian, persamaan
      keseimbangan;
    - **combinatorial** — konten enumeratif atau berstruktur hingga yang
      menopang lapisan analitik;
    - **analytical** — eksponen, asimtotik, konvergensi (Banach atau
      lebih kuat);
    - **statistical** — entropi, metrik, konten teori informasi;
    - **categorical** — situs Grothendieck, modalitas kohesif,
      penutupan ∞-topos (bersyarat kerangka kerja);
    - **hott** — swa-referensi bergaya titik-tetap Lawvere, teorema
      bernilai jalur, penalaran identitas spesifik HoTT;
    - **core_theorems** — hasil tingkat atas tempat korpus
      berpusat;
    - **fundamental_closures** — teorema utama bergerbang rilis
      yang dikutip oleh konsumen di hilir;
- pohon `tests/` dengan pengujian regresi, pemeriksaan silang
  referensi numerik, dan kontrol negatif yang memverifikasi kesimpulan yang diubah
  ditolak;
- pohon `certificates/` yang menyimpan sertifikat `.vproof` asli yang diperiksa
  oleh `verum check-proof` (ditambah ekspor IR bertipe atau ontologi OWL 2
  yang dihasilkan oleh `verum export --to typed-ir` atau
  `verum export --to owl2-fs`);
- laporan audit yang dihasilkan mesin yang dipancarkan dari `verum audit` dan
  `verum verify --ladder --ladder-format json`.

Setiap korpus yang mengikuti tata letak ini memenuhi syarat untuk perlakuan
CI gerbang rilis yang dijelaskan di bawah.

## Stratifikasi {#stratification}

Korpus yang mencampurkan konten inti ketat dan konten bersyarat kerangka kerja
menstratifikasi teorema ke dalam empat tingkat:

| Stratum                       | Deskripsi |
|-------------------------------|-------------|
| **Inti ketat**                | Dapat dibuktikan dari prinsip dasar di dalam teori tipe dependen / penyempurnaan / kubik Verum. Tingkat ketelitian tertinggi; tanpa penanda `@framework` pada teorema itu sendiri. |
| **Bersyarat kerangka kerja**  | Bergantung pada hasil terpostulasi dari kerangka kerja matematis eksternal (mis. Lurie HTT, Schreiber DCCT, rekonstruksi Connes, klasifikasi Petz, bencana Arnold–Mather, koherensi Baez–Dolan). Setiap dependensi tersebut dideklarasikan melalui `@framework(name, "citation")`. |
| **Terstratifikasi / interpretatif** | Konten ketelitian campuran — sebagian ketat, sebagian interpretatif; dipisahkan dengan jelas dari inti tersertifikasi. |
| **Lain-lain**                 | Catatan historis, korolari, penguraian definisional. |

Penanda `@framework` membuat strata dapat diperiksa oleh mesin:
`verum audit --framework-axioms` mengenumerasi setiap deklarasi bersyarat kerangka kerja
di dalam korpus beserta kutipannya, dan
`verum audit --framework-conflicts` menolak kombinasi fondasi yang tidak
kompatibel (seperti UIP yang dipasangkan dengan univalensi).

## Mengapa setiap fitur Verum penting bagi korpus {#why-every-verum-feature-matters-for-a-corpus}

| Fitur Verum             | Penggunaan dalam korpus |
|-------------------------|-----------------|
| **Tipe penyempurnaan**  | `type FiniteDim is Dimension { self == 7 };` mengunci batasan domain pada tingkat tipe — mesin verifikasi menuntaskan kompatibilitas di setiap situs pemanggilan tanpa pemeriksaan waktu jalan. |
| **Σ / Π Dependen**      | Larik terindeks panjang (mis. operator Kraus); tipe-Π untuk konstruksi menara; tipe-Σ untuk data tripel spektral. |
| **HoTT Kubik**          | Teorema bernilai jalur (`Path<A>(ρ*, φ(ρ*))` bersifat komputasional, bukan aksiomatik). Meta-argumen masalah sulit (positivitas Gödel-Lawvere) memerlukan tipe jalur. |
| **`@framework(...)`**   | Setiap kutipan dari Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan adalah atribut bertipe. `verum audit --framework-axioms` mengenumerasi himpunan persisnya. |
| **`verum verify`**      | Menuntaskan kewajiban penyempurnaan dan `ensures` melalui perute kapabilitas verifikasi, serta mengevaluasi anotasi `@verify(...)` di seluruh tangga 13 strategi (`--ladder`). Contoh penyangkal muncul otomatis di diagnostik ketika suatu langkah gagal. |
| **`verum check-proof`** | Memutar ulang sertifikat `.vproof` tertutup melalui `verum_kernel`, termasuk meta-pemeriksaan pengangkatan semesta (`--meta-mode`). |
| **`verum export`**      | Memancarkan IR bertipe berversi (`--to typed-ir`) dan ontologi Sintaks Fungsional OWL 2 (`--to owl2-fs`). Target bukti eksternal (`coq`, `lean`, `dedukti`, `agda`, `metamath`) ditolak hingga penerjemahan bukti pelestari-pernyataan yang persis diaktifkan; lihat **[Ekspor bukti](./proof-export.md)**. |
| **`verum audit`**       | Auditor gerbang rilis. Mengenumerasi aksioma kerangka kerja (`--framework-axioms`), mendeteksi konflik fondasi (`--framework-conflicts`), memeriksa bentuk badan bukti sintaktis (`--proof-honesty`), dan memeriksa monotonisitas tangga `@verify(...)` (`--verify-ladder`). |

## Pelacakan status {#status-tracking}

Korpus melacak status teorema langsung dari keluaran CLI yang dapat dibaca mesin,
bukan dari tabel yang dipelihara secara manual:

- `verum audit --framework-axioms --format json` — setiap dependensi
  `@framework` dan kutipannya;
- `verum audit --proof-honesty --format json` — klasifikasi sintaktis
  dari setiap `axiom`, `theorem`, `lemma`, dan `corollary` tingkat atas
  (termasuk diagnostik penguraian dan sumber);
- `verum verify --ladder --ladder-format json` — putusan pengiriman
  `@verify(strategy)` per deklarasi di seluruh tangga verifikasi.

Skrip CI korpus membandingkan laporan JSON ini dengan garis dasar
yang dikomit sehingga regresi — seperti teorema inti ketat yang turun ke
strategi `@verify(...)` lebih kasar, dependensi `@framework` baru yang diam-diam masuk,
atau `axiom` maupun `admit` yang tidak terduga — menggagalkan build secara eksplisit.

## Integrasi CI gerbang rilis {#release-gate-ci-integration}

Alur CI yang umum untuk korpus bukti di Verum menjalankan empat gerbang:

1. **Penguraian + pemeriksaan tipe** — `verum check`. Gagal pada galat penguraian
   atau tipe apa pun.
2. **Verifikasi penuh** — `verum verify --mode proof` (dan
   `verum verify --ladder --ladder-format json` untuk menegakkan strategi
   `@verify(...)` yang dideklarasikan per deklarasi). Gagal pada kewajiban
   yang tidak terbukti atau kegagalan verifikasi apa pun.
3. **Audit aksioma kerangka kerja dan konflik** —
   `verum audit --framework-axioms --format json` dan
   `verum audit --framework-conflicts`. Keluaran dibandingkan dengan
   garis dasar yang dikomit; CI gagal jika himpunan aksioma tepercaya bergeser atau
   memperkenalkan pasangan fondasi yang tidak kompatibel.
4. **Inventaris kejujuran bukti + pemutaran ulang sertifikat** —
   `verum audit --proof-honesty --format json` untuk menandai badan bukti yang hilang,
   penerimaan (`admit`), atau kontrak hampa, dipasangkan dengan
   `verum check-proof` pada sertifikat `.vproof` yang dikomit milik korpus
   serta pengujian kontrol negatif yang memastikan kesimpulan yang diubah
   ditolak.

Korpus besar dapat mengaktifkan tembolok hash-penutupan per teorema
(`verum verify --closure-cache`) atau tembolok verifikasi terdistribusi
bersama (`verum verify --distributed-cache <URL>`) untuk menggunakan kembali hasil
terverifikasi lintas eksekusi CI.

## Publikasi dan pemeriksaan ulang {#publication-and-re-check}

Sebuah korpus dikirim sebagai tiga artefak:

1. **Sumber Verum** (cog itu sendiri). Siapa pun dengan rantai alat Verum
   dapat menjalankan ulang `verum check` dan `verum verify` serta mereproduksi
   putusan verifikasi yang persis.
2. **Sertifikat bukti asli** (pohon `certificates/` berisi artefak
   `.vproof` / `verum-native/1`). Peninjau dapat memutar ulang sertifikat tersebut
   melalui `verum check-proof` (termasuk `--meta-mode`) dan memeriksa silang
   ekspor `typed-ir` atau `owl2-fs` pendamping apa pun.
3. **Laporan audit** (dari `verum audit --framework-axioms
   --format json` dan `verum audit --proof-honesty --format json`).
   Siapa pun yang membacanya langsung melihat batas tepercaya penuh dan inventaris
   deklarasi secara sekilas.

Kombinasi ini menjaga setiap klaim dapat diperiksa di seluruh alur
verifikasi Verum, pemeriksa kernel tepercaya, dan
inventaris aksioma yang dapat ditinjau manusia.

## Kemajuan promosi: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` menyediakan inventaris **khusus sintaks**
(`schema_version: 3`, `evidence: "syntax-only"`,
`kernel_replayed: false`) yang mengklasifikasikan setiap `axiom`,
`theorem`, `lemma`, dan `corollary` tingkat atas ke dalam sembilan jenis
(`axiom-placeholder`, `theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`,
`theorem-multi-step`) dan menulis teks polos atau JSON (`--format json`) ke
stdout. Karena ia memeriksa sintaks alih-alih memutar ulang sertifikat,
gunakan untuk mengorganisasi peninjauan dan bukan sebagai otoritas bukti.

Mempromosikan `axiom` yang dipostulatkan menjadi `theorem` sejati mensyaratkan:

1. **Nyatakan klaim matematis secara penuh** — pertahankan kuantornya,
   cakupannya, dan asumsi eksplisitnya alih-alih menyusutkannya menjadi
   `ensures true` yang hampa atau pemeriksaan pengakses boolean.
2. **Definisikan pembawa dan relasi formal** — hubungkan term-term
   teorema ke antarmuka yang dikirim di bawah `core.math.*` (atau modul
   fondasi milik korpus sendiri) dengan invarian yang nyata.
3. **Konstruksikan term bukti yang terperiksa dari pernyataan persis tersebut** — pertahankan
   setiap premis tersisa tetap terlihat di tanda tangan teorema dan
   tuntaskan bukti tanpa penerimaan diam-diam.
4. **Verifikasi dengan pemutaran ulang sertifikat dan kontrol negatif** — putar ulang
   sertifikat melalui kernel dan pastikan bahwa kesimpulan yang diubah secara material
   atau premis yang diperlemah ditolak.

Lihat **[Audit kejujuran bukti](./proof-honesty.md)** untuk penelusur audit,
kesembilan jenis klasifikasi, skema JSON v3, dan batas
antara inventaris sintaktis serta pemutaran ulang sertifikat.

## Lihat juga {#see-also}

- **[Kernel tepercaya](./trusted-kernel.md)** — inti LCF yang dilalui
  oleh setiap sertifikat korpus.
- **[Aksioma kerangka kerja](./framework-axioms.md)** — bagaimana
  `@framework(name, "citation")` memunculkan stratifikasi.
- **[Ekspor bukti](./proof-export.md)** — target ekspor yang diterima,
  format sertifikat asli, dan syarat untuk ekspor bukti eksternal.
- **[Audit kejujuran bukti](./proof-honesty.md)** — penelusur
  `verum audit --proof-honesty`, klasifikasi sembilan jenis, dan
  disiplin promosi `axiom` → `theorem`.
- **[Alur kerja CLI](./cli-workflow.md)** — referensi perintah `verum audit`,
  `verum verify`, `verum check-proof`, dan `verum export`.
