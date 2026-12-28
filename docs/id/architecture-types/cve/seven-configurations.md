---
sidebar_position: 3
title: "CVE — tujuh konfigurasi"
description: "Tabel kebenaran atas sumbu C/V/E yang menghasilkan tepat tujuh simbol kanonis CVE. Mengapa tidak ada sel lain yang memetakan ke status yang stabil."
slug: "/id/docs/architecture-types/cve/seven-configurations"
locale: "id"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — tujuh konfigurasi {#cve-seven-configurations}

## Penerapan diri CVE dokumen {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[T]` Teorema penutupan tujuh sel — ruang konfigurasi
27-sel $\mathcal{M}^3$ di mana
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ mengerut
di bawah peta migrasi menjadi konfigurasi produktif pada §1
(enam glif produktif, ditambah metastatus `[✗]` Ditarik kembali di luar
$\mathcal{M}^3$). Saksi konstruktif: §9 di bawah mencacah seluruh 27
sel beserta target migrasinya secara eksplisit. Pemverifikasi: pin lintas-sisi
`pin_seven_configurations_closure_exhaustive` pada
`crates/verum_kernel/tests/k_arch_v_alignment.rs` menjalankan ulang
analisis kasus pada waktu pengujian. Dapat dieksekusi: fungsi saksi
`seven_configurations_closure_witness(c, v, e)` pada
`core/architecture/types.vr` (dicerminkan pada
`crates/verum_kernel/src/arch.rs`) mengembalikan glif produktif
kanonis untuk sembarang sel masukan.

Ketiga sumbu C / V / E masing-masing mengambil tiga nilai (hadir /
parsial-atau-kondisional / absen), menghasilkan ruang berjumlah 27 sel.
Dari 27 sel tersebut, hanya **tujuh yang produktif** dalam praktik —
sisanya tidak koheren (klaim yang dapat diverifikasi tanpa
konstruktor bersifat degeneratif) atau tidak stabil (klaim yang dapat
dieksekusi namun tidak memiliki konstruktor secara operasional hanyalah
rangka kosong).

Ketujuh sel produktif tersebut adalah tujuh konfigurasi CVE
kanonis. Halaman ini menjabarkan semantik tabel kebenaran,
menunjukkan mengapa sel non-produktif disaring, serta memberikan
contoh terperinci untuk setiap sel produktif.

## 1. Tujuh konfigurasi produktif {#1-the-seven-productive-configurations}

| # | C | V | E | Glif | Status |
|---|---|---|---|---|---|
| 1 | hadir | hadir | hadir | `[T]` | Teorema (`Theorem`) |
| 2 | hadir | trivial | hadir | `[D]` | Definisi (`Definition`) |
| 3 | kondisional | kondisional | kondisional | `[C]` | Kondisional (`Conditional`) |
| 4 | hadir | eksternal | hadir | `[P]` | Postulat (`Postulate`) |
| 5 | parsial | absen | absen | `[H]` | Hipotesis (`Hypothesis`) |
| 6 | absen | absen | absen | `[I]` | Interpretasi (`Interpretation`) |
| 7 | n/a | n/a | n/a | `[✗]` | Ditarik kembali (`Retracted`) |

Setiap sel produktif menjawab sebuah *pertanyaan rekayasa* yang berbeda.

## 2. Sel 1 — C∧V∧E = `[T]` Teorema {#2-cell-1-c-v-e-t-theorem}

**Pertanyaan:** *apakah artefak ini menopang beban sistem?*

`[T]` Teorema adalah status terkuat yang dimungkinkan. Ketiga
sumbu bernilai positif: sebuah konstruktor tersedia, pemeriksaan tersedia,
dan artefak tereduksi menjadi kode yang dapat dieksekusi. Artefak kelas Teorema
dapat dikutip dari konteks mana pun dan dapat diekstrak ke target mana pun.

**Contoh terperinci:** implementasi `@verify(certified)` untuk
pembalikan `List<T>` di tempat maupun fungsional (seperti `List.reverse`
yang dipasangkan dengan kontrak `ensures` untuk membuktikan pelestarian
panjang dan pembalikan urutan elemen) yang terkompilasi menjadi biner AOT
yang dapat dijalankan dan memenuhi kedua properti tersebut.

## 3. Sel 2 — C∧trivial(V)∧E = `[D]` Definisi {#3-cell-2-c-trivial-v-e-d-definition}

**Pertanyaan:** *apakah ini sebuah batas atau sebuah teorema?*

`[D]` Definisi menetapkan batas melalui ketetapan (*by fiat*). Tidak ada
teorema yang perlu dibuktikan (sumbu V bersifat *trivial* — artefak itu
sendiri merupakan pemeriksaannya). Konstruktornya hadir (definisi itu sendiri).
Sumbu E hadir dalam arti trivial (definisi tereduksi menjadi dirinya sendiri).

**Contoh terperinci:** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. Tipe penyempurnaan tersebut menetapkan batas; tidak ada
teorema yang ditegaskan pada lapisan ini.

Sel "trivial" pada sumbu V inilah yang membedakan definisi dari teorema.
Pemverifikasi sebuah definisi adalah "definisi cocok dengan bentuk
yang dideklarasikannya" — sebuah tautologi. Pemverifikasi sebuah teorema
adalah prosedur keputusan non-trivial.

## 4. Sel 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Kondisional {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Pertanyaan:** *di bawah asumsi apa artefak ini berlaku?*

`[C]` Kondisional berstatus kelas-`[T]` *relatif terhadap asumsi
yang dicantumkan*. Di luar asumsi tersebut, artefak tidak terdefinisi.
Di dalamnya, ia terbaca sebagai `[T]` Teorema.

**Contoh terperinci:** `fn realpath(path: &Text) -> Result<Text,
Error>` adalah artefak kelas Teorema *yang kondisional pada* OS host
yang memenuhi semantik POSIX `realpath(3)`. Di luar POSIX, artefak ini
tidak terdefinisi.

Kronik audit mencatat kondisi-kondisi tersebut secara verbatim, sehingga
auditor yang memverifikasi kondisi itu secara eksternal dapat mengangkat
vonis cog dari `[C]` menjadi `[T]` untuk cakupan spesifik audit tersebut.

## 5. Sel 4 — C∧external(V)∧E = `[P]` Postulat {#5-cell-4-c-external-v-e-p-postulate}

**Pertanyaan:** *apakah ini dibuktikan secara internal atau dikutip secara eksternal?*

`[P]` Postulat memiliki sumbu C dan E yang positif (konstruktor
tersedia, artefak berjalan), tetapi sumbu V bersifat *eksternal* —
verifikasinya didelegasikan ke basis tepercaya eksternal melalui kutipan.

**Contoh terperinci:** aturan kernel basis tepercaya `K-Universe-Ascent`
adalah `[P]` Postulat yang dikutip di bawah `@framework(verum_internal_meta,
"K-Universe-Ascent")`. Verifikasinya bersifat *eksternal* dalam arti bahwa
kesahihan aturan tersebut diterima dari metateori alih-alih diturunkan
ulang secara internal.

Pembedaan V eksternal/internal ini bersifat nyata. Klaim yang diverifikasi
*secara internal* melalui pemutaran ulang sertifikat bukti adalah `[T]`;
klaim yang diverifikasi *secara eksternal* melalui kutipan adalah `[P]`.
Keduanya memperoleh perlakuan kronik audit yang berbeda.

## 6. Sel 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hipotesis {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Pertanyaan:** *apakah ini spekulasi, draf, atau produksi?*

`[H]` Hipotesis hanya memiliki C *parsial* — artefak telah
*dirumuskan*, tetapi belum direalisasikan. Sumbu V dan E absen. Sebuah
Hipotesis dirancang untuk menyertakan rencana pematangan
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
yang diperiksa oleh
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034).
(Pada lintasan kompilator saat ini, `@plan(...)` belum diurai ke dalam
`DiagnosticContext.has_plan_attribute`, sehingga `AP-034` saat ini terpicu
pada setiap cog `Lifecycle.Hypothesis` tanpa memandang apakah atribut
`@plan(...)` terlampir.)

**Contoh terperinci:** cog riset `my_app.experimental.zk_proof`
merumuskan fitur bukti tanpa-pengetahuan (*zero-knowledge proof*) masa depan,
tetapi belum memiliki implementasi, pengujian, maupun bukti. Cog tersebut
berstatus `[H]` `Lifecycle.Hypothesis(ConfidenceLevel.High)` disertai
rencana pematangannya (`@plan(target: "v0.5", ...)`).

## 7. Sel 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretasi {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Pertanyaan:** *apakah ini lebih dari sekadar prosa?*

`[I]` Interpretasi memiliki *ketiga sumbu yang absen*. Artefak ini hanya
berupa prosa deskriptif — tertulis, tetapi belum direalisasikan, diverifikasi,
atau diekstrak.

`[I]` Interpretasi bersifat **transisional semata**. Korpus yang matang
tidak mengandung entri `[I]` sama sekali; dalam mode `strict: true` atau
di dalam korpus yang matang, mendeklarasikan cog `[I]` akan memicu
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035).

**Mengapa status ini ada:** selama fase eksplorasi, beberapa artefak
dituliskan sebelum salah satu dari C/V/E direalisasikan. Menamai status ini
`[I]` alih-alih "todo" atau "draf" memaksa terjadinya transisi eksplisit
alih-alih peluruhan diam-diam.

## 8. Sel 7 — n/a = `[✗]` Ditarik kembali {#8-cell-7-n-a-retracted}

**Pertanyaan:** *apa yang pernah dicoba lalu ditolak?*

`[✗]` Ditarik kembali (*Retracted*) bukanlah suatu konfigurasi CVE; ia adalah
*negasi* dari ruang konfigurasi. Artefak tersebut telah ditarik secara
sengaja — dibantah, dinyatakan usang, atau dihapus dari cakupan.
Catatannya tetap disimpan sebagai *contoh negatif* di dalam kronik audit.

Mengutip cog `[✗]` adalah
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Contoh terperinci:** cog yang mengimplementasikan enkripsi DES lawas
ditarik kembali dengan alasan "primitif lemah — dinyatakan usang oleh NIST SP
800-131A" dan digantikan oleh `my_app.crypto.aes256_gcm`.

## 9. Teorema penutupan — analisis kasus menyeluruh {#closure-theorem}

> **Teorema (Penutupan tujuh sel CVE).** Misalkan
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ menyatakan
> mode per sumbu (`CveAxisMode.Positive`, `Partial`, `Absent`).
> Ruang konfigurasi $\mathcal{M}^3$ memiliki 27 sel. Setiap sel
> bermigrasi secara unik di bawah `seven_configurations_closure_witness`
> ke salah satu dari enam glif produktif pada §1 (`[T]`, `[D]`, `[C]`,
> `[P]`, `[H]`, `[I]`), sementara glif ketujuh `[✗]` Ditarik kembali
> berada di luar $\mathcal{M}^3$ sebagai metastatus (penarikan
> yang disengaja).

Pembuktian dilakukan melalui analisis kasus menyeluruh pada $\mathcal{M}^3$.
Mode kasus:
- $\checkmark$ (`Positive`) — sumbu positif (konstruktor hadir,
  pemverifikasi hadir, dapat dieksekusi);
- $\blacklozenge$ (`Partial`) — sumbu parsial (saksi terumuskan,
  verifikasi kondisional, delegasi eksternal, atau trivial-berdasarkan-definisi);
- $\times$ (`Absent`) — sumbu absen.

Peta migrasi bersifat operasional: setiap sel *bertepatan* dengan sebuah
sel produktif atau *bermigrasi* ke salah satunya ketika artefak dimatangkan
(berdasarkan [aturan pemutus §10](#deciding-rule)).

| # | C | V | E | Glif saksi | Alasan |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Teorema | penutupan penuh — bertepatan dengan sel 1 pada §1 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Kondisional | E parsial naik menjadi E-kondisional di bawah lingkungan yang dinyatakan |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Kondisional | bukti di atas kertas; kondisi mencatat ekstraktor yang belum ada |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (bawaan; mengkhusus ke `[D]` atau `[P]` sesuai jenis V-parsial) | V parsial dipilah menurut jenis keparsialannya — lihat subklasifikasi V-parsial di bawah |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Kondisional | V dan E keduanya parsial; konjungsinya terbaca sebagai penutupan kondisional |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Kondisional | penutupan kondisional yang mencatat keadaan V-parsial dan E-absen |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Hipotesis | kode berjalan tanpa verifikasi — diturunkan ke `[H]` dengan rencana pematangan hingga terbukti |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hipotesis | konstruktor hadir, tanpa V, E parsial — implementasi spekulatif tanpa spesifikasi |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hipotesis | konstruktor tanpa V maupun E — formulasi polos yang terkompilasi |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Kondisional | C parsial terbaca sebagai konstruksi kondisional (skema bertipe atau implementasi rujukan terbatas) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Kondisional | C dan E parsial dengan V hadir — penutupan kondisional |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Kondisional | C parsial, V hadir, E absen — bukti tanpa eksekusi |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Kondisional | C dan V parsial, E hadir — prototipe berjalan di bawah asumsi |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Kondisional | semua parsial — bertepatan dengan sel 3 pada §1 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hipotesis | C+V parsial, tanpa E — taruhan yang memerlukan rencana pematangan |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hipotesis | C parsial, tanpa V, E hadir — prototipe berjalan tanpa spesifikasi, taruhan dengan rencana |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hipotesis | C parsial, tanpa V, E parsial — keadaan hipotesis |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hipotesis | C parsial saja — bertepatan dengan sel 5 pada §1 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretasi *(transisional)* | V dan E tanpa C adalah pemeriksaan waktu jalan tanpa saksi konstruktif; harus menambahkan saksi-C atau dihapus |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(transisional)* | sama seperti sel 19 dengan E yang lebih lemah — harus dimatangkan atau dihapus |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(transisional)* | V saja kosong secara operasional; transisional |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(transisional)* | E tanpa C adalah artefak kotak hitam; harus dimatangkan ke `[H]` (dengan rencana-C) atau dihapus |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(transisional)* | V dan E parsial tanpa C — deskriptif saja |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(transisional)* | V parsial saja — deskriptif |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(transisional)* | kode berjalan tanpa spesifikasi maupun saksi — harus dimatangkan ke `[H]` dengan rencana pematangan (`@plan(...)`) |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(transisional)* | E parsial saja — deskriptif |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretasi | sel kosong — bertepatan dengan sel 6 pada §1 |
| $\bot$ | n/a | n/a | n/a | `[✗]` Ditarik kembali | metastatus di luar $\mathcal{M}^3$: penarikan disengaja; catatan disimpan sebagai contoh negatif |

**Subklasifikasi V-parsial (digunakan pada sel 4):**

| Mode V-parsial | Bermigrasi ke |
|---|---|
| `trivial` (definisi berdasarkan ketetapan) | `[D]` Definisi (sel 2 pada §1) |
| `external` (didelegasikan ke kutipan tepercaya) | `[P]` Postulat (sel 4 pada §1) |
| `conditional` (di bawah asumsi yang dinyatakan) | `[C]` Kondisional (sel 3 pada §1) |

**Penutupan (akhir bukti).** Setiap sel dalam $\mathcal{M}^3$ telah
memperoleh target migrasi produktif yang unik. Perwakilan langsung
di dalam $\mathcal{M}^3$ adalah sel 1 (`[T]`), 4 (`[D]` /
`[P]` / `[C]` bergantung pada jenis V-parsial), 14 (`[C]`), 18 (`[H]`),
dan 27 (`[I]`); seluruh sel lainnya bersifat *transisional* dan aturan
pemutus (§10) mengarahkannya ke sel produktif (melalui Tindakan A —
pelengkapan, atau Tindakan B — penurunan status) maupun ke penarikan/penghapusan
(Tindakan C). Bersama metastatus `[✗]` Ditarik kembali, ketujuh
konfigurasi pada §1 merupakan **penarik stabil** (*stable attractors*) dari
seluruh ruang konfigurasi. ∎

Saksi penutupan di sisi Verum adalah
`seven_configurations_closure_witness(c, v, e)` pada
`core/architecture/types.vr` (mengembalikan glif produktif paling
umum — `[C]` untuk V-parsial — bagi sembarang sel masukan), dicerminkan pada
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`,
dan diuji-pin oleh `pin_seven_configurations_closure_exhaustive` pada
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 10. Aturan pemutus — tiga tindakan {#deciding-rule}

Ketika penutupan CVE **dilanggar relatif terhadap tujuan yang
dideklarasikan artefak** (lihat
[penghentian audit](./overview.md#purpose-disclosure)),
audit menerapkan salah satu dari tiga tindakan pemutus. Jika tujuan
yang dideklarasikan telah terpenuhi dan tidak ada cacat relatif terhadapnya,
tidak ada tindakan yang diterapkan — artefak dipertahankan apa adanya dan
audit ditutup ([resolusi keempat](./overview.md#purpose-disclosure):
pelestarian tanpa perubahan).

### Tindakan A — Pelengkapan komponen yang hilang {#action-a-replenishment-of-the-missing-component}

Jika komponen yang hilang dapat dibangun dalam waktu yang wajar, maka
komponen tersebut dibangun.

- **Contoh matematika.** *"Terdapat titik tetap dari operator
  $\mathcal{T}$"* dengan $\mathcal{T}$ yang bersifat kontraktif memenuhi
  sumbu V (teorema Banach), tetapi belum memenuhi sumbu C (tidak ada
  saksi eksplisit). Lengkapi: nyatakan prosedur iteratif
  $x_{n+1} = \mathcal{T}(x_n)$ dan buktikan konvergensinya; titik limitnya
  adalah saksi konstruktif, dan sumbu E mengikuti secara otomatis.
  Konfigurasi V → CVE⁺.
- **Contoh rekayasa perangkat lunak.** Sebuah spesifikasi menegaskan suatu
  API tanpa implementasi rujukan: sumbu C dilanggar. Lengkapi: tulis
  implementasi rujukan, validasi melalui rangkaian pengujian.
  Konfigurasi V → CVE⁺.
- **Contoh sistem hukum.** Suatu undang-undang menyatakan sebuah hak tanpa
  prosedur realisasinya: sumbu E dilanggar. Lengkapi: susun prosedur
  penerapan, sahkan melalui peraturan pelaksana. Konfigurasi CV → CVE⁺.

### Tindakan B — Penurunan status {#action-b-status-downgrade}

Jika pelengkapan tidak dimungkinkan dalam waktu yang wajar, status
artefak diturunkan ke status yang mencerminkan konfigurasi aktualnya.
Sebuah hipotesis tanpa bukti atau contoh penyangkal masuk ke status `[H]`
(atau padanan domainnya: item backlog, pertanyaan ilmiah terbuka, rancangan
undang-undang yang tertunda).

### Tindakan C — Penghapusan {#action-c-deletion}

Jika baik pelengkapan maupun penurunan status tidak menghasilkan keluaran
yang masuk akal, artefak tersebut dihapus. Kasus kanonisnya: pernyataan
metafisik *"X adalah Y"* tanpa menyebutkan kategori tempat identifikasi
tersebut terjadi dan tanpa funktor formal di antara konsep-konsepnya
tidak memiliki konfigurasi CVE. Hapus.

### Penghapusan universal atas pernyataan berstatus tidak jelas {#universal-removal-of-unclear-status-assertions}

Setiap korpus CVE-L5 yang mengklaim status agregat matang-`[T]`
menghilangkan pernyataan **tanpa konfigurasi CVE-L0 yang pasti**.
Mekanismenya mengkhusus menurut domain: dalam teori matematika,
pernyataan CVE-L0 berstatus `[I]` dihapus sebelum edisi kanonis;
dalam rekayasa perangkat lunak, komentar *"TODO: figure out"* dibersihkan
sebelum rilis; dalam sistem hukum, norma tanpa prosedur penerapan yang
pasti dihapus pada tahap kodifikasi; dalam standar, rumusan yang kabur
dihapus saat finalisasi. Predikat kematangan CVE-L5 adalah: **setiap
artefak CVE-L0 di dalam korpus memiliki konfigurasi CVE yang ditentukan
secara presisi, ditetapkan oleh status eksplisit dari
[taksonomi tujuh simbol](./seven-symbols.md)**.

### Aturan pemecahan, dalam bentuk tabel {#solving-rule-in-tabular-form}

Sesuai [protokol audit](../audit-protocol.md#purpose-termination)
(di mana `C` bersesuaian dengan `CveThresholdK` pada tipe ambang batas
Verum/kernel):

| Konfigurasi jawaban C / V / E | Tindakan |
|---|---|
| Ketiganya "ya" | Tertutup-CVE, status matang, pertahankan |
| Dua "ya" + satu "tidak" atau "parsial" | Tindakan A (lengkapi) atau Tindakan B (turunkan status) |
| Satu "ya" + dua "tidak" atau "parsial" | Tindakan B (turunkan menjadi hipotesis) atau Tindakan C (hapus) |
| Ketiganya "tidak" | Tindakan C (hapus) |

Aturan pemutus berlaku seragam lintas domain; hanya kriteria
"ya" / "parsial" / "tidak" untuk setiap sumbu yang bervariasi menurut domain.

## 11. Tabel kebenaran ini bersifat *tertutup* {#11-the-truth-table-is-closed}

Menambahkan konfigurasi produktif baru akan mensyaratkan kombinasi baru
dari mode C/V/E atau sebuah mode baru pada salah satu sumbunya
(di luar hadir / parsial / kondisional / eksternal / absen).
Kendala desain Verum menetapkan bahwa ketujuh konfigurasi ini bersifat
*tertutup*: tidak ada varian baru yang diterima tanpa perluasan yang
sepadan pada mode C/V/E.

Penutupan ini adalah *positivitas-C kerangka pada L6* — kerangka CVE,
ketika ditanyakan mengenai dirinya sendiri, menjawab "tujuh konfigurasi
kanonis merupakan tepat sel-sel produktif dari tabel kebenaran". Sebuah
konfigurasi baru akan memalsukan jawaban tersebut.

## 12. Rujukan silang {#12-cross-references}

Penanda relasi mengikuti konvensi yang diperkenalkan pada
[three-axes §5](./three-axes.md#5-cross-references):

- *frame:* [Ikhtisar CVE](./overview.md) — kerangka universal.
- *frame:* [Tiga sumbu](./three-axes.md) — dimensi C / V / E
  yang tabel kebenarannya dicacah pada halaman ini.
- *specialisation:* [Tujuh simbol kanonis](./seven-symbols.md)
  — rujukan glif untuk ketujuh sel tersebut.
- *refinement:* [Tujuh lapisan](./seven-layers.md) — penerapan
  berlapis dari CVE melalui konfigurasi yang sama.
- *refinement:* [Higienitas artikulasi](./articulation-hygiene.md)
  — disiplin pelarangan register CVE-L6.
- *operationalisation:* [Primitif Lifecycle](../primitives/lifecycle.md)
  — primitif ATS-V yang membawa ketujuh glif tersebut.
