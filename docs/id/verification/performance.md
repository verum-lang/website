---
sidebar_position: 12
title: "Penyetelan Kinerja"
description: "Dokumentasi Verum: Penyetelan Kinerja."
locale: "id"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/id/docs/verification/performance"
---

# Kinerja Verifikasi {#verification-performance}

> Waktu verifikasi merupakan sumber daya yang secara mendasar berbeda dari
> waktu kompilasi maupun waktu jalan. Halaman ini adalah panduan pemecahan masalah
> untuk keluhan "bukti saya lambat" — mencakup biaya taksonomi teori,
> biaya penguraian refleksi, pemicu instansiasi kuantor,
> kebijakan tembolok, dan pola perbaikan konkret.

Jika eksekusi `verum verify` Anda selesai dalam hitungan detik, halaman ini
belum Anda perlukan. Jika memakan waktu ber menit-menit, berjam-jam, atau gagal selesai
— mulailah dari sini.

:::note{title="Bendera CLI di halaman ini"}
Setiap bendera yang dirujuk di halaman ini — `--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` —
merupakan bagian dari antarmuka CLI yang dikirimkan.
:::

---

## Mulai cepat {#quick-start}

Pisahkan pemeriksaan yang kritis terhadap verifikasi menjadi pembantu linear kecil agar penyelesai membuktikan invarian dengan cepat tanpa ledakan non-linear:

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. Ke mana waktu verifikasi pergi {#1-where-verification-time-goes}

Setiap kewajiban melewati lima tahap:

1. **Emisi** — konstruksi kewajiban tingkat IR di dalam
   `verum_types`. Murah. O(ukuran badan fungsi).
2. **Penerjemahan** — IR → SMT-LIB melalui `verum_smt::translate`.
   Linear terhadap ukuran proposisi, ditambah satu aksioma pendefinisi per
   fungsi terefleksi yang dijangkau proposisi.
3. **Perutean** — klasifikasi kapabilitas. Murah, O(1) pada
   campuran teori formula hasil terjemahan.
4. **Penyelesaian** — biaya dominan bagi sebagian besar kewajiban.
   Non-linear terhadap ukuran formula; eksponensial dalam kasus terburuk.
5. **Validasi silang dan pemeriksaan kernel** — di bawah `Certified`,
   menjalankan teknik verifikasi ortogonal menambah waktu jam dinding
   penyelesai; memeriksa suku bukti natif tertutup (`.vproof` /
   `verum-native/1`) di `verum_kernel` bersifat linier terhadap ukuran
   suku (perhatikan bahwa `replay_smt_cert` memvalidasi bidang amplop
   dan mengembalikan `Err(KernelError.UnsupportedSmtCertificate)` alih-alih
   memutar ulang jejak penyelesai opak).

Gunakan `verum verify FILE --profile-obligation` untuk memunculkan hingga
sepuluh kewajiban paling lambat, dan `verum smt-stats` / `verum smt-stats --json`
untuk perutean agregat serta statistik per teori.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Profil biaya taksonomi teori {#2-theory-taxonomy-cost-profile}

Di bawah `--solver auto`, perute memilih backend termurah untuk
setiap kelas teori. Anggaran penyelesai per kewajiban yang tipikal di
seluruh kelas teori:

| Teori                      | Waktu tipikal per kewajiban  | Backend              | Biaya eskalasi                      |
|----------------------------|------------------------------|----------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                      | adaptor utama        | Jarang; jika terjadi, refleksikan.   |
| LRA (real linear)          | 5–30 ms                      | adaptor utama        | Lonjakan non-linear.                 |
| Bitvector (< 64 bit)       | 5–20 ms                      | adaptor utama        | Ledakan lebar pada 256+.             |
| Larik + LIA                | 10–50 ms                     | adaptor utama        | Ekstensionalitas ~ 200 ms.           |
| String (dasar)             | 20–200 ms                    | adaptor berkemampuan string | String terkuantifikasi dapat mencapai hitungan detik. |
| Aritmetika non-linear      | 50–5,000 ms                  | adaptor berkemampuan NLA | Sangat bergantung pada derajat.   |
| Kuantor FMF                | 100–10,000 ms                | adaptor berkemampuan FMF | Batasi domain atau gunakan pembantu murni; sering memangkas 10×. |
| Campuran + kuantor         | 500+ ms                      | Portofolio           | Keuntungan terbesar dari petunjuk refleksi. |

Jika kewajiban Anda berada di dua baris teratas, kinerjanya sudah cepat.
Jika berada di dua baris terbawah, pola perbaikan pada §5
berlaku.

---

## 3. Apa biaya refleksi {#3-what-reflection-costs}

Refleksi bersifat otomatis: sebuah fungsi murni, berparameter, berekspresi tunggal
yang badannya berada di dalam fragmen terjemahan menjadi satu
`declare-fun` ditambah satu aksioma pendefinisi yang terkuantifikasi secara universal. Tidak ada
kenop penguraian (unfolding) yang perlu diputar, karena tidak ada penyandian rekursif —
fungsi yang memanggil dirinya sendiri tidak akan direfleksikan.

Biaya per fungsi terefleksi:

- **Satu definisi.** Kesamaan terkuantifikasi yang diinstansiasi penyelesai sesuai
  kebutuhan. Dapat diabaikan jika berdiri sendiri.
- **Deklarasinya.** Sorta parameter opak dan proyeksi bidang atau metode
  apa pun yang digunakan badan menambahkan baris `declare-sort` / `declare-fun`,
  dideduplikasi di seluruh modul.
- **Pemanggilnya.** Predikat komposit adalah sebuah pemanggilan, bukan salinan:
  biaya `a() && b()` adalah dua definisi tersebut ditambah satu lagi, bukan
  badan keduanya yang disisipkan langsung.

Yang benar-benar mahal ada di sisi tujuan — kuantor di dalam badan
predikat, dan aritmetika non-linear di bawahnya.

**Pola perbaikan**:

1. Jaga daun tetap kecil dan tidak terkuantifikasi. Proyeksi bidang atau
   perbandingan bersifat gratis; `forall` di dalam badan tidak.
2. Ketika suatu predikat harus rekursif, biarkan tidak terefleksi dan nyatakan
   jaminannya sebagai `requires` / `ensures` eksplisit. Kewajiban
   menjadi terlihat alih-alih dibiarkan tak terkendala secara diam-diam.
3. Jika sebuah tujuan tidak mau tertutup, jalankan dengan `VERUM_TRACE_PROOFS=1` sebelum
   menyetel apa pun — tujuan yang tidak terbukti akibat predikat yang tidak pernah
   terefleksi terlihat persis sama seperti yang disebabkan oleh kewajiban yang sulit, padahal
   obatnya berlawanan.

Lihat [Refleksi penyempurnaan](./refinement-reflection.md) untuk fragmen,
sorta, dan SMT-LIB yang dipancarkan.

---

## 4. Biaya pemicu kuantor {#4-quantifier-trigger-costs}

Kuantor universal (`forall x. P(x)`) adalah sumber tunggal terbesar
dari pelarian penyelesai. Penyelesai SMT menanganinya melalui
*instansiasi*: setiap kali penyelesai menemukan term yang cocok dengan
suatu pola pemicu, ia menginstansiasi kuantor pada term tersebut.

Penerjemah Verum (`PatternExtractor` internal di dalam `verum_smt::translate`,
yang memunculkan rekaman `TriggerDiagnostic` publik) mengekstraksi
pemicu secara otomatis dari badan kuantor — tidak ada atribut pemicu
manual dalam sintaks permukaan. Ketika badan kuantor hanya berisi operator
terinterpretasi atau pengikat tak terbatas bersarang, ekstraksi pemicu
otomatis dapat gagal menemukan pola yang baik atau melakukan over-instansiasi
hingga terjadi ledakan pencarian bukti.

**Diagnostik**: jalankan `verum smt-stats` (atau periksa `per_theory` di
`verum smt-stats --json`) untuk memeriksa jumlah tujuan per teori dan waktu
penyelesaian rata-rata.

**Pola perbaikan**:

```verum
// Utamakan domain terbatas dibanding kuantor tak terbatas bila memungkinkan:
ensures forall i in 0..xs.len(). xs[i] >= 0

// Bungkus ekspresi aritmetika terinterpretasi dalam pembantu murni terefleksi
// agar ekstraksi pola otomatis memiliki kepala fungsi tak terinterpretasi
// untuk diinstansiasi:
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Hindari kuantor tak terbatas bersarang (`forall x: Int. forall y: Int. ...`);
// uraikan menjadi lema atau induksi eksplisit sebagai gantinya.
```

### 4.1 Diagnostik pemicu (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum menerapkan validasi struktural pada setiap pemicu kuantor yang
diekstraksi (`verum_smt::translate::TriggerDiagnostic`). Pemicu diperiksa
terhadap tiga cacat tingkat bentuk — katalog yang sama yang ditandai
literatur SMT-LIB / Simplify sebagai "pemicu diam-diam gagal menyala":

| Kode  | Cacat                                         | Perbaikan                                                |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | Tidak ada referensi variabel terikat          | Pemicu tidak menyebut variabel kuantor — tidak pernah menyala. Susun ulang badan kuantor agar subterm-nya merujuk ke variabel terikat. |
| W503  | Variabel terikat hilang                       | Cakupan parsial — sebagian variabel terikat tidak tercakup oleh pola yang diekstraksi. Perkenalkan predikat pembantu yang mencakup semua variabel terikat atau pecah kuantornya. |
| W504  | Kepala terinterpretasi                        | Kepala terluar pemicu adalah `+` / `<=` / `=` / kombinator Boolean. Penyelesai SMT tidak pernah menginstansiasi pada kepala terinterpretasi — bungkus operan dalam fungsi pembantu murni terefleksi atau batasi domainnya. |

Validasi berjalan tanpa syarat pada setiap pemicu yang diekstraksi
— proyek yang memancarkan ribuan pemicu akan melihat
cacat struktural apa pun secara langsung. Diagnostik berkode W
membawa `tag()` + `summary()` untuk dikonsumsi oleh perender CLI /
LSP.

Contoh anti-pola `W504`:

```verum
// Kepala terinterpretasi `+`: ekstraksi pola otomatis di atas `x + y`
// memicu W504 karena `+` adalah operator terinterpretasi.
ensures forall x: Int, y: Int. x + y == y + x
```

Tulis ulang:

```verum
// Gunakan fungsi murni bantu terefleksi agar pola yang diekstraksi
// memiliki kepala fungsi tak terinterpretasi (`sum(x, y)`).
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---


## 5. Resep perbaikan konkret {#5-concrete-remediation-recipes}

### 5.1 "Penyelesai mengembalikan `unknown`" {#5-1-solver-returned-unknown}

Mulailah dari sini:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Jika masih `unknown`, lakukan salah satu dari:

1. Batasi domain kuantor (`forall i in 0..n`) atau bungkus kepala
   terinterpretasi ke dalam fungsi pembantu murni terefleksi agar
   ekstraksi pemicu otomatis menghasilkan pola yang bersih.
2. Berikan formulasi non-rekursif bagi predikat rekursif, atau
   biarkan tidak terefleksi dan nyatakan jaminannya sebagai
   `requires` / `ensures` eksplisit.
3. Pecah kewajiban menjadi sub-tujuan melalui langkah `have` di dalam
   blok bukti terstruktur.
4. Eskalasikan ke `--mode thorough` (atau `@verify(thorough)`) untuk
   balapan portofolio dengan batas waktu habis lebih lama jika buktinya
   valid tetapi penyelesai tunggal gagal secara heuristik.

### 5.2 "Bukti saya lambat di CI" {#5-2-my-proof-is-slow-in-ci}

Periksa `verum version --verbose` dan `verum smt-info` di kedua sisi. Pergeseran
rantai alat atau perbedaan anggaran verifikasi adalah penyebab paling umum dari kasus
"cepat di lokal, lambat di CI". Kunci rilis rantai alat `verum` yang persis di CI dan
deklarasikan anggaran `[verify.profiles.ci]` secara eksplisit di `Verum.toml`:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 "Predikat tampaknya tidak bermakna apa pun" {#5-3-the-predicate-seems-to-mean-nothing}

Tujuan atas predikat yang tidak pernah terefleksi bukanlah tujuan yang sulit — ia
tidak terkendala, dan gagal dengan cara yang sama seperti kewajiban yang memang terbuka.
Jalankan `VERUM_TRACE_PROOFS=1` dan periksa peringatan refleksi
terlebih dahulu: entri yang dilewati menyebutkan daun yang menggugurkannya. Menyetel
penyelesai untuk tujuan yang tidak terkendala adalah membuang waktu pada lapisan yang salah.

### 5.4 "Ketidaksepakatan portofolio" {#5-4-portfolio-disagreement}

Strategi `Certified` mensyaratkan kedua backend sepakat. Jika keduanya
tidak sepakat:

```bash
verum verify --mode proof <target> --compare-modes
```

Ini mencatat ketidaksepakatan tanpa menggagalkan build, sehingga Anda dapat
menginspeksi apakah suatu penyelesai bermasalah atau penyandiannya ambigu.
Penyebab umum: aritmetika non-linear yang ditangani berbeda oleh masing-masing
adaptor, atau fungsi buatan pengguna yang tidak terefleksi yang simbolnya dibiarkan
tidak terinterpretasi oleh setiap penyelesai dengan caranya sendiri.

### 5.5 "Batas waktu habis per kewajiban" {#5-5-timeout-per-obligation}

Tingkatkan melalui `--timeout`. Namun pastikan terlebih dahulu kewajiban tersebut
memang dapat dibuktikan:

```bash
verum verify --solver portfolio --timeout 600
```

Jika 600 detik di kedua backend tidak dapat menutupnya,
kewajiban tersebut mungkin berada di luar SMT yang dapat diputuskan — Anda memerlukan struktur
(blok `proof by induction(…)`) atau aksioma kerangka kerja.

### 5.6 "Saya mengubah satu baris dan sekarang 100 kewajiban gagal" {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Sesuatu dalam perubahan Anda membuat lema atau invarian bersama menjadi
tidak valid. Gunakan:

```bash
verum verify --diff HEAD~1
```

untuk melihat kewajiban mana yang mengalami regresi dibandingkan komit sebelumnya.
Aturan tanggung jawab tunggal berarti Anda menambahkan tepat satu
perubahan invarian; keluarannya memberi tahu 99 kewajiban mana yang
bergantung pada bagian yang Anda ubah.

### 5.7 "Bukti berhasil di lokal tetapi gagal setelah peningkatan stdlib" {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

Aksioma penyempurnaan yang didaftarkan otomatis oleh pustaka standar berubah antar-rilis.
Kunci versi pustaka standar dan gunakan panduan migrasi untuk
setiap rilis.

---

## 6. Penembolokan {#6-caching}

Verum menembolokkan hasil verifikasi pada beberapa tingkat:

1. **Intra-sesi**: setiap eksekusi `verum verify` mengingat
   solusi untuk kewajiban yang hash SMT-LIB-nya cocok dengan kueri
   sebelumnya.
2. **Lintas-sesi**: teruskan `--cache` pada `verum verify` (atau
   `--closure-cache` / `--closure-cache-root PATH` untuk penembolokan
   hash-ketertutupan per teorema pada mode proyek) dan konfigurasikan
   penyimpanan serta pengusiran tembolok di `verum.toml` melalui
   `[verify]` (`cache_dir`, `cache_max_size`, `cache_ttl`,
   `distributed_cache`) dan `[verify.solver.cache]` (`max_size`,
   `max_size_bytes`, `ttl`, `statistics_driven`). Lihat
   [Penyetelan penyelesai](./solver-tuning.md) untuk semua kenop tembolok.

Jika penggunaan ulang tembolok lebih rendah dari yang diharapkan:

- Periksa bahwa `obligation_hash` stabil — hash ini bergantung pada
  kanonisasi SMT-LIB. Pengidentifikasi yang tidak stabil (mis. konstanta segar
  `Skolem_<n>` dalam kode pengguna) menggagalkan penembolokan.
- Pastikan bahwa `--cache` atau `--closure-cache` diaktifkan untuk
  pemanggilan tersebut dan `[verify.solver.static] enable_caching` tidak
  disetel ke `false`.

### 6.1 Invalidasi tembolok {#6-1-cache-invalidation}

Entri tembolok diinvalidasi ketika:

- Versi backend SMT berubah.
- Hash kewajiban formula tidak cocok.
- Versi kernel naik (perubahan skema).
- Secara manual dengan menghapus `.verum/verify-cache` atau menjalankan `verum clean --all`
  (perhatikan bahwa `verum smt-stats --reset` hanya membersihkan telemetri perutean
  `smt-stats.json`, bukan putusan SMT yang ditembolokkan).

---

## 7. Memprofilkan satu kewajiban {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Jika pemeriksaan individual cepat tetapi perintahnya lambat, bandingkan `timings.analysis_secs` (pemuatan dan pemeriksaan tipe), `timings.preparation_secs` (penyiapan bukti), dan `timings.verification_secs` (pemeriksaan). Ketiganya bersama-sama menyumbang `total_time_secs`.

Fase verifikasi mencakup pemanggilan penyelesai langsung untuk kontrak (`contract_solver_secs`) dan badan fungsi (`body_solver_secs`). Kedua bidang tersebut berada di bawah `timings`. Menambahkannya ke total akan menghitung waktu tersebut dua kali.

Terminal menampilkan hingga sepuluh baris. `timings.obligations` berisi semua percobaan yang tercatat, termasuk kegagalan. Setiap `name` mengidentifikasi pemeriksaan seperti `sort.ensures[0]` atau `sort.body obligations`, dan `secs` memberikan durasinya. Jika tidak ada pemeriksaan individual yang tercatat, terminal mundur ke total per fungsi.

### 7.2 Saluran samping debugging SMT {#7-2-smt-debugging-side-channels}

Tiga sakelar variabel lingkungan mengendalikan keluaran diagnostik (diekspor oleh
bendera CLI atau oleh pengguna):

| Var lingkungan          | Bendera CLI             | Efek                                                    |
|-------------------------|-------------------------|---------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`    | `--dump-smt DIR`        | Setiap kueri penyelesai ditulis sebagai `DIR/<prefix>-<NNNNN>.smt2`. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`     | Baris `[→]` kirim + `[←]` terima dialirkan ke stderr.  |
| `VERUM_LSP_MODE`        | `--lsp-mode`            | Diagnostik verifikasi dipancarkan sebagai JSON berbatas baris baru pada stdout. |

Ketiganya bersifat **bayar-hanya-untuk-yang-digunakan**: mesin verifikasi
memintas pemanggilan diagnostik pada pemeriksaan variabel lingkungan, sehingga
bawaan CI (tanpa variabel lingkungan yang disetel) tidak membayar beban tambahan
yang teramati. Semua mesin internal mengalir melalui pembantu
`solver_diagnostics` yang sama — satu adaptor IDE dapat
mengonsumsi keluaran diagnostik secara seragam tanpa penanganan khusus.

### 7.3 Pembuangan yang dapat diputar ulang {#7-3-round-trippable-dumps}

Keluaran `--dump-smt` dapat langsung diputar ulang:

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … kueri dibuang sebagai /tmp/queries/<prefix>-<NNNNN>.smt2
#   (prefiks: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

Gunakan putaran ini ketika suatu kewajiban tertentu lambat dan Anda
ingin mengiterasi bendera penyelesai tanpa menjalankan keseluruhan
alur Verum setiap kali.

---

## 8. Ketika lambat adalah jawaban yang benar {#8-when-slow-is-the-right-answer}

Beberapa kewajiban memang mahal secara intrinsik. Contoh:

- **Bukti lintas stratum** (teorema tingkat fisika yang memanggil
  aksioma teori kategori dari lapisan yang berbeda) dapat berjalan
  10d–60d dalam strategi Certified. Ini adalah biaya dari
  validasi silang.
- **Invarian berstatus besar** dalam struktur data konkuren —
  kombinasi teorinya tidak sepele.
- **Rantai penyempurnaan** sedalam 5+ — predikat yang diuraikan secara
  transitif menjadi besar.

Katup pelepasnya adalah **penurunan strategi**: jalankan kewajiban ini
pada strategi `Formal` di CI (build cepat) dan pada strategi `Certified`
hanya di cabang rilis. Konfigurasikan profil bernama di bawah
`[verify.profiles.<name>]` pada `verum.toml` (dipilih melalui
`verum verify --verify-profile <name>`; perhatikan bahwa tabel
`[verify.modules."..."]` per modul diurai sebagai entri manifes
berorientasi ke depan dan belum terhubung ke pengiriman verifikasi):

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Contoh kerja: mengoptimalkan bukti yang lambat {#9-worked-example-optimising-a-slow-proof}

Misalkan `verum verify src/sort.vr --profile-obligation` melaporkan:

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Langkah 1** — buang kewajibannya:

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Langkah 2** — periksa berkas `.smt2` yang dibuang di bawah `target/dump/`.
Cari hal-hal berikut:

- Kedalaman kuantor tanpa batas.
- Definisi terefleksi — sebuah `(declare-fun …)` ditambah
  `(assert (forall …))` per predikat yang dijangkau tujuan.
- Penguraian struktural yang hilang atau kepala kuantor terinterpretasi
  (`W504`).

**Langkah 3** — ganti kuantor tak terbatas terluar dengan induksi
berparameter eksplisit pada `xs`:

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Langkah 4** — verifikasi ulang satu fungsi tersebut:

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Periksa baris pewaktuan yang diperbarui untuk memastikan kewajiban kini
terselesaikan dalam batas anggaran.

---

## 10. Lihat juga {#10-see-also}

- [Perutean SMT](./smt-routing.md) — backend mana yang dipilih
  dan alasannya.
- [Refleksi penyempurnaan](./refinement-reflection.md) — fungsi mana
  yang berefleksi, menjadi apa, dan di mana fragmen berakhir.
- [Alur kerja CLI](./cli-workflow.md) §6–7 — perintah `smt-stats` /
  `smt-info`.
- [Contoh penyangkal](./counterexamples.md) — ketika suatu bukti
  *gagal* alih-alih lambat.
