---
sidebar_position: 2
title: "CVE — tiga sumbu (C / V / E)"
description: "Constructive / Verifiable / Executable: tiga dimensi independen yang kombinasinya menghasilkan taksonomi tujuh simbol CVE."
slug: "/id/docs/architecture-types/cve/three-axes"
locale: "id"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — tiga sumbu (C / V / E) {#cve-three-axes-c-v-e}

## Penerapan diri CVE dokumen {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definisi (mendefinisikan ketiga sumbu; bukan suatu
teorema untuk dibuktikan). Demonstrasi independensi pada §4 berstatus `[T]`
Teorema (sebuah saksi eksis untuk setiap sel dalam tabel kebenaran).

Kerangka Constructive / Verifiable / Executable bertumpu sepenuhnya pada
**independensi** ketiga sumbunya. Jika salah satu sumbu dapat
diturunkan dari sumbu lain, kerangka ini akan runtuh menjadi kisi
dua dimensi; ketujuh status kanonisnya pun akan ikut menyusut
menjadi empat. Oleh karena itu, independensi ini bukanlah sekadar
estetika — melainkan properti struktural yang membuat kerangka ini
mampu menopang beban.

Halaman ini mendokumentasikan setiap sumbu secara presisi, memberikan contoh di
seluruh rentang hadir/parsial/absen, dan mendemonstrasikan
independensi tersebut dengan memperlihatkan artefak pada setiap kombinasi
yang bermakna.

## 1. Sumbu 1 — Konstruktif (C) {#1-axis-1-constructive-c}

Sebuah klaim bersifat **konstruktif** apabila terdapat prosedur yang menghasilkan
sebuah saksi — suatu nilai, term bukti, objek komputasional — yang dapat
dimanipulasi oleh bahasa sebagai entitas kelas satu.

### 1.1 Rentang kekonstruktifan {#1-1-range-of-constructiveness}

| Mode | Arti | Permukaan Verum |
|------|------|-----------------|
| **Hadir** | Konstruktor direalisasikan; saksi dapat dikomputasi. | `fn id<T>(x: T) -> T { x }` — identitas polimorfik adalah sebuah konstruktor. |
| **Parsial** | Konstruktor dirumuskan; tipe saksi ada namun tidak ada penghuni yang diperlihatkan. | `type Halts is (Program);` (tanpa konstruktor) |
| **Absen** | Tidak ada konstruktor, bahkan secara parsial; klaim sepenuhnya deskriptif. | "Masalah ini sulit." |

### 1.2 Mengapa kekonstruktifan penting {#1-2-why-constructiveness-matters}

Sebuah teorema yang dibuktikan melalui *reductio* klasik tanpa memperlihatkan saksi
bernilai *benar* namun *tidak konstruktif*. Dalam konteks verifikasi,
pembedaan ini memiliki konsekuensi nyata:

- Bukti konstruktif atas `∃ x. P(x)` memungkinkan program *menggunakan*
  saksi tersebut — mengekstraknya, mengirimkannya, menjalankannya.
- Bukti non-konstruktif memberi tahu program bahwa saksi itu ada
  tetapi tidak menawarkan cara apa pun untuk memperolehnya.

Rancangan `verum extract` + alur ekstraksi program milik Verum bergantung pada
kekonstruktifan (`verum extract` saat ini memancarkan kerangka sumber
per-target — `.vr`, `.ml`, `.lean`, `.v` — dari atribut `@extract` /
`@extract_witness` / `@extract_contract` alih-alih melakukan ekstraksi
suku bukti terelaborasi secara penuh). Sebuah `[T]` Teorema dengan konten
bukti klasik semata tetap bersifat metateoretis alih-alih tereduksi
menjadi kode yang dapat dijalankan.

### 1.3 Kekonstruktifan vs relevansi bukti {#1-3-constructiveness-vs-proof-relevance}

Kekonstruktifan *tidaklah* sama dengan disiplin proposisi-sebagai-tipe
mengenai relevansi bukti. Bukti yang relevan secara proposisional
dapat saja tetap bersifat klasik (menggunakan LEM secara internal); bukti konstruktif
dapat saja bersifat tidak relevan secara proposisional (dibangun di `Prop` alih-alih
`Set`/`Type`).

Verum membawa kedua pembedaan ini secara independen:

- Kekonstruktifan hidup pada sumbu C.
- Relevansi bukti hidup dalam disiplin tingkat semesta (`Type
  vs Prop`).

Kedua sumbu berinteraksi pada waktu ekstraksi: bukti konstruktif +
relevan terekstrak secara bersih; bukti non-konstruktif + tidak relevan
tidak terekstrak sama sekali. Rujuk
[verifikasi → ekstraksi program](../../verification/program-extraction.md)
untuk matriks ekstraksi selengkapnya.

## 2. Sumbu 2 — Dapat diverifikasi (V) {#2-axis-2-verifiable-v}

Sebuah klaim bersifat **dapat diverifikasi** apabila terdapat prosedur efektif — sebuah
pemeriksa tipe, kernel, pemutaran ulang sertifikat bukti, atau prosedur
keputusan — yang, apabila diberi kandidat saksi, memutuskan apakah ia
memenuhi klaim tersebut.

### 2.1 Rentang keterverifikasian {#2-1-range-of-verifiability}

| Mode | Arti | Permukaan Verum |
|------|------|-----------------|
| **Hadir** | Pemeriksaan algoritmik, waktu terbatas. | `Int { self > 0 }` — mesin verifikasi otomatis memutuskan instansnya. |
| **Kondisional** | Efektif hanya di bawah asumsi yang dinyatakan. | "Berhenti pada masukan yang berterminasi" — pemeriksaan kondisional. |
| **Eksternal** | Pemeriksaan didelegasikan ke basis tepercaya eksternal. | `[P]` Postulat yang mengutip teorema terpublikasi. |
| **Absen** | Tidak ada pemeriksaan, bahkan secara parsial. | Klaim yang ditegaskan tanpa prosedur. |

### 2.2 Keterverifikasian adalah substrat audit {#2-2-verifiability-is-the-audit-substrate}

Keterverifikasian penting karena *audit* suatu klaim bergantung pada
penjalanan ulang pemverifikasi. Klaim yang konstruktif tetapi tidak
dapat diverifikasi memang *berguna* (saksinya ada), tetapi *tidak dapat diaudit* —
tidak ada pihak ketiga yang dapat mengonfirmasinya tanpa menurunkan ulang saksi tersebut.

Inilah sebabnya status `[T]` Teorema milik Verum mensyaratkan baik C maupun V:
teorema harus dapat dibuktikan secara konstruktif *dan* buktinya harus
dapat diperiksa ulang oleh suatu prosedur — umumnya kernel tepercaya
yang melakukan pemutaran ulang sertifikat bukti.

### 2.3 Hierarki pemverifikasi {#2-3-the-verifier-hierarchy}

Tangga `VerifyStrategy` milik Verum pada `core.architecture.types` (sembilan
strategi yang terurut secara ketat; lihat
[verifikasi → gradual-verification](../../verification/gradual-verification.md)
untuk tangga tata bahasa `@verify(...)` lengkap) adalah secara presisi
hierarki dari V:

- `runtime` — keterverifikasiannya adalah "asersi berjalan saat waktu jalan";
  V terlemah.
- `static` — pemeriksaan tingkat aliran data; tingkat tipe saja.
- `fast` — pelepasan otomatis terbatas.
- `formal` — pelepasan otomatis penuh; V tipikal untuk kode yang dirilis.
- `proof` — bukti taktik terperiksa kernel.
- `thorough` / `reliable` / `certified` / `synthesize` —
  V yang secara progresif lebih kuat (dengan `certified` menambahkan materialisasi
  sertifikat dan pemeriksaan ulang kernel).

*V terkuat* sebuah klaim adalah strategi terkuat yang menerimanya.
Verum melaporkan strategi terkuat yang tercatat untuk setiap artefak —
klaim yang menerima `formal` dicatat demikian, bukan diturunkan
diam-diam ke `runtime`.

## 3. Sumbu 3 — Dapat dieksekusi (E) {#3-axis-3-executable-e}

Sebuah klaim bersifat **dapat dieksekusi** apabila konstruktornya tereduksi menjadi
kode mesin yang dapat dijalankan — bytecode, asli, kernel GPU — tanpa kehilangan
properti yang ditegaskan klaim tersebut.

### 3.0 Tiga makna keterlaksanaan {#three-senses}

Istilah "dapat dieksekusi" dalam penggunaan sehari-hari membawa beberapa
makna operasional yang berbeda. Mencampuradukkannya merupakan sumber
umum penilaian kabur yang menutupi keadaan nyata sebuah
artefak. Sumbu CVE-E bertumpu pada **satu** dari makna ini dan
harus membedakannya dari makna di sekitarnya. Enum
`ExecutabilitySense` milik Verum
(`core.architecture.types.ExecutabilitySense`)
memaparkan ketiganya; pin kesahihan
`executability_sense_canonical_unique`
(`core/architecture/types.vr`)
menegakkan bahwa tepat satu di antaranya (`StructuralReadiness`)
menjangkarkan CVE-E.

| Makna | Arti operasional | Kanonis untuk CVE-E? |
|-------|------------------|----------------------|
| **`StructuralReadiness`** | Artefak memiliki representasi kerja yang dapat diterapkan di lingkungan mana pun dalam kelas yang dideklarasikan. Kesiapan sebagai **properti artefak**, bukan fakta eksekusi saat ini. | Ya — INILAH isi sumbu E. |
| **`CurrentExecution`** | Artefak, pada saat ini, sedang berjalan di produksi: program berjalan di produksi, hukum berlaku di pengadilan, model melayani permintaan. | Lebih kuat; mencirikan kematangan L0 penuh (`[T]` Teorema dalam arti [seven-symbols](./seven-symbols.md)), tetapi BUKAN sumbu E. |
| **`PostFactumChronicle`** | Riwayat terakumulasi dari eksekusi masa lalu: log eksekusi, jejak historis artefak. | Bahan untuk kronik antifragilitas (lihat [overview §1.2 erosions](./overview.md#three-erosions) dan [kronik revisi arsitektural](./architectural-revisions.md)), BUKAN sumbu E. |

**Pencampuradukan yang khas.** *"Artefak dapat dieksekusi karena pernah
dieksekusi"* (makna ketiga merampas makna pertama); *"artefak
dapat dieksekusi karena saat ini sedang berjalan"* (makna kedua
merampas makna pertama, meskipun operasi saat ini belum tentu
menyiratkan kesiapan struktural untuk penerapan baru); *"artefak
dapat dieksekusi karena pada prinsipnya dapat dieksekusi"* —
tanpa konfirmasi kesiapan struktural — adalah retorika
tanpa isi.

Audit-CVE atas sumbu E selalu memeriksa makna **pertama**: berdasarkan
deskripsi artefak, dimungkinkan untuk membangun atau
menerapkan representasi kerja di lingkungan yang sesuai
tanpa bergantung pada sumber daya eksternal yang tidak dapat diverifikasi. Itulah
"representasi kerja" dalam rumusan kanonisnya.

Kanonisitas ini menopang beban: sebuah `[T]` Teorema mensyaratkan
**kesiapan struktural**, bukan "sedang berjalan" atau "pernah berjalan
di masa lalu". Mengutip eksekusi masa lalu sebagai bukti E adalah
titik masuk khas bagi tabrakan register
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
— audit yang membaca "dapat dieksekusi" padahal
artefak tidak dapat diterapkan ulang.

Pembantu Verum `executability_sense_is_canonical_e` (yang mencerminkan
metode kernel `verum_kernel::arch::ExecutabilitySense::is_canonical_e`) memastikan
bahwa di antara ketiga konstruktornya hanya `StructuralReadiness` yang
merupakan E-kanonis:

| Konstruktor              | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Sisi Verum — deklarasikan maknanya secara eksplisit bila diperlukan
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Rentang keterlaksanaan {#3-1-range-of-executability}

| Mode | Arti | Permukaan Verum |
|------|------|-----------------|
| **Hadir** | Konstruktor terekstrak menjadi artefak yang dapat dijalankan pada kecepatan asli (batas paritas). | Fungsi `@verify(formal)` dengan `@extract(verum)`. |
| **Trivial** | Keterlaksanaan tidak dipermasalahkan; klaim berupa definisi atau batas. | Deklarasi `type X is …;`. |
| **Absen** | Konstruktor ada dalam metateori tetapi tidak tereduksi menjadi kode yang dapat dijalankan. | Banyak teorema matematika klasik yang pembuktiannya menggunakan AC. |

### 3.2 Keterlaksanaan mendaratkan verifikasi {#3-2-executability-lands-verification}

Keterlaksanaan adalah hal yang membuat verifikasi *mendarat di produksi*.
Sertifikat bukti yang tidak tereduksi menjadi kode yang dapat dieksekusi tinggal
selamanya di dalam korpus bukti namun tidak pernah memengaruhi program
yang berjalan. Verum secara agresif mengutamakan bukti bernilai C-dan-V-dan-E-positif
karena bukti itulah yang dapat dikirim ke produksi.

Inilah pula mengapa [alur ekstraksi program](../../verification/program-extraction.md)
milik Verum merupakan subsistem kelas satu alih-alih fitur sampingan: ekstraksi
dirancang untuk mengoperasionalkan sumbu E (dengan `verum extract`
saat ini memancarkan kerangka sumber `.vr`, `.ml`, `.lean`, dan `.v`
per-target dari atribut `@extract`, sementara penurunan suku bukti
terelaborasi secara penuh tetap terpisah).

### 3.3 Keterlaksanaan vs efisiensi {#3-3-executability-vs-efficiency}

Keterlaksanaan bersifat biner (apakah program berjalan? ya/tidak). Efisiensi
bersifat ortogonal — program yang lambat tetap bernilai E-positif. Verum melacak
kinerja sebagai perhatian terpisah melalui gerbang
[verifikasi → kinerja](../../verification/performance.md).

## 4. Mendemonstrasikan independensi {#4-demonstrating-the-independence}

Independensi ketiga sumbu dapat didemonstrasikan dengan memperlihatkan
artefak pada setiap kombinasi yang menarik.

| C | V | E | Glif | Contoh dunia nyata |
|---|---|---|-------|--------------------|
| hadir | hadir | hadir | `[T]` Teorema | Fungsi `@verify(certified)` dengan ekstraksi. |
| hadir | trivial | hadir | `[D]` Definisi | `type DatabaseUrl is Text { … };`. |
| kond. | kond. | kond. | `[C]` Kondisional | Hasil kernel yang hanya berlaku pada host POSIX. |
| hadir | eksternal | hadir | `[P]` Postulat | Batas bawah Joux 2009, dikutip tetapi tidak diinternalisasi. |
| parsial | absen | absen | `[H]` Hipotesis | Gagasan desain tak terbukti dengan atribut `@plan(...)`. |
| absen | absen | absen | `[I]` Interpretasi | Rangka prosa murni yang menanti realisasi. |
| hadir | hadir | absen | (jarang) | Bukti di atas kertas yang dipaparkan dalam korpus tanpa ekstraksi. |
| absen | hadir | hadir | (jarang) | Pemeriksaan terkomputasi tanpa saksi — mis., asersi waktu jalan. |
| hadir | absen | hadir | (jarang) | Kode yang berjalan tetapi tanpa spesifikasi — tipikal "TODO: prove later". |

Baris "(jarang)" nyata adanya tetapi tidak umum. Ketujuh glif
kanonis mencakup kombinasi produktif yang *umum*; kombinasi
jarang ada di lapangan tetapi biasanya bermigrasi ke salah satu dari
tujuh glif kanonis sepanjang masa hidup proyek.

Uji sederhana untuk independensi: *tunjukkan dua artefak yang
sepakat pada dua sumbu dan berbeda pada sumbu ketiga.* Ketiga sumbu
memenuhi uji ini, sehingga ketiganya independen.

## 5. Rujukan silang {#5-cross-references}

Setiap rujukan silang menyandang **penanda relasi** bercetak miring:
*frame* (pernyataan kanonis yang dikhususkan oleh halaman ini),
*specialisation* (kasus yang lebih spesifik dari konten halaman ini),
*refinement* (menambah detail tanpa mengubah cakupan),
*instantiation* (penerapan konkret dari konten halaman ini),
*operationalisation* (memekanisasi konten halaman ini), atau
*pin* (pengujian invarian lintas-sisi).

- *frame:* [Ikhtisar CVE](./overview.md) — hukum arsitektural CVE
  universal, termasuk
  [pengungkapan substrat kognitif](./overview.md#substrate-disclosure)
  dan [batas penjangkaran formal](./overview.md#anchoring-disclosure).
- *specialisation:* [Tujuh konfigurasi](./seven-configurations.md)
  — tabel kebenaran atas C/V/E yang menghasilkan tujuh sel produktif.
- *specialisation:* [Tujuh simbol kanonis](./seven-symbols.md)
  — taksonomi glif dari sumbu C/V/E.
- *refinement:* [Tujuh lapisan](./seven-layers.md) — penerapan
  berlapis dari ketiga sumbu yang sama.
- *refinement:* [Higienitas artikulasi](./articulation-hygiene.md)
  — penerapan diri CVE-L6 + antipola pita CVE-AH.
- *frame:* [Kronik revisi arsitektural](./architectural-revisions.md)
  — kronik L4 yang mengatur evolusi sumbu-sumbu itu sendiri.
- *operationalisation:* [Primitif Lifecycle](../primitives/lifecycle.md)
  — primitif ATS-V yang membawa ketujuh glif tersebut.
- *operationalisation:* [Protokol audit](../audit-protocol.md)
  — penghentian melalui `Purpose` yang dideklarasikan
  (lihat [overview §4.3](./overview.md#purpose-disclosure)).
