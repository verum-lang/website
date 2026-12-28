---
sidebar_position: 6
title: "CVE — higienitas artikulasi (L6)"
description: "Disiplin yang melindungi kerangka CVE dari jebakan antifilosofis: larangan register, audit aplikasi-diri, dan lapisan L6 tempat kerangka diperiksa terhadap dirinya sendiri."
slug: "/id/docs/architecture-types/cve/articulation-hygiene"
locale: "id"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — higienitas artikulasi (L6) {#cve-articulation-hygiene-l6}

## Aplikasi-diri CVE dokumen {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorema swa-ketahanan L6 (kerangka yang diterapkan
pada dirinya sendiri memenuhi ketiga larangan register — lihat §4 di
bawah). Bidang `self_reference` tidak bernilai `None` karena halaman
ini mendokumentasikan pemeriksaan yang mengaudit dirinya sendiri.

Kerangka CVE bersifat dapat-diterapkan-pada-dirinya-sendiri secara
rekursif: ia mengajukan tiga pertanyaan yang sama kepada *dirinya sendiri*
sebagaimana ia mengajukannya kepada setiap artefak lain. Aplikasi
rekursif inilah yang memberikan status penopang utama bagi kerangka
tersebut — suatu kerangka yang tidak mampu mengartikulasikan dirinya
sendiri dalam kosakatanya sendiri, menurut konstruksinya, lebih lemah
daripada artefak-artefak yang diklaim dapat diklasifikasikannya.

**Higienitas artikulasi** adalah disiplin yang melindungi aplikasi-diri
tersebut dari sekelompok kecil jebakan filosofis yang sudah dikenal
luas. Higienitas ini beroperasi pada lapisan CVE **L6** — lapisan
tempat kerangka diperiksa terhadap dirinya sendiri.

Halaman ini mendokumentasikan larangan register, audit aplikasi-diri,
dan bagaimana Verum memunculkan pelanggaran.

## 1. Mengapa diperlukan disiplin artikulasi? {#1-why-an-articulation-discipline}

Kerangka CVE adalah suatu metadisplin. Ia berlaku untuk:

- kode biasa (L0),
- suku bukti (L1),
- metode bukti (L2),
- metateori (L3),
- bentuk arsitektural (L4),
- laporan audit (L5),
- kerangka itu sendiri (L6).

Pada L6, kerangka sedang diterapkan *pada* kerangka. Rekursi ini
mengundang antipola yang sudah dikenal dari filsafat bahasa:

- **Referensi-diri tanpa operator.** Menyatakan "kalimat ini bersifat
  konstruktif" tanpa menentukan *pada register apa* pernyataan tersebut
  berada.
- **Tabrakan register.** Mencampurkan kosakata tingkat-objek dan
  tingkat-meta dalam satu pernyataan tunggal.
- **Universalitas tak berlandasan.** Menyatakan "setiap klaim bertipe-C"
  tanpa menentukan lapisan tempat universalitas tersebut berlaku.

Jebakan-jebakan ini halus. Mereka tidak muncul sebagai galat yang
mencolok selama pengembangan; mereka muncul sebagai *inkonsistensi logis
dalam kronik audit*. Higienitas artikulasi menangkapnya sebelum hal
itu terjadi.

## 2. Disiplin larangan register {#2-the-register-prohibition-discipline}

Higienitas artikulasi Verum menegakkan tiga larangan register pada L6:

### 2.1 Larangan 1 — tidak ada referensi-diri tanpa operator {#2-1-prohibition-1-no-self-reference-without-operator}

Setiap pernyataan CVE dalam kronik audit HARUS menyebutkan lapisan
tempat pernyataan itu berlaku. Pernyataan berbentuk "artefak ini adalah
C-V-E" hanya dapat diterima apabila lapisannya eksplisit:

- Sah: "Pada CVE-L0, `add(2, 3) = 5` adalah C-V-E."
- Sah: "Pada CVE-L4, `Shape` dari `payment.checkout` adalah C-V-E."
- Tidak sah: "X adalah C-V-E." (lapisan mana? objek? bukti? kerangka?)

Pencampuran register dan ketidakcocokan pengamat/register ditangkap
pada tingkat sistem tipe oleh
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
dan
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
sementara bentuk berreferensi-diri tanpa saksi operator eksplisit
memicu
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Larangan 2 — tidak mencampurkan tingkat-objek dan tingkat-meta {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

Di dalam satu pernyataan tunggal, semua suku harus menghuni lapisan
yang sama. Kalimat yang menggabungkan kosakata L0 dengan kosakata L4
adalah tabrakan register:

- Sah: "Fungsi `f` (L0) memiliki tipe penyempurnaan `Int { self > 0 }`."
- Sah: "Cog `payment.checkout` (L4) memiliki Lifecycle `Theorem`."
- Tidak sah: "Fungsi `f` memiliki Lifecycle `Theorem`." — `f` adalah L0;
  `Lifecycle` adalah L4. Pernyataan tersebut merupakan tabrakan register.

### 2.3 Larangan 3 — tidak ada universalitas tak berlandasan {#2-3-prohibition-3-no-ungrounded-universality}

Kuantifikasi universal (∀, "setiap", "selalu") harus menentukan
lapisan yang menjadi cakupan jangkauannya:

- Sah: "Setiap cog beranotasi (L4) membawa sebuah Lifecycle."
- Sah: "Setiap aturan kernel (L1/L2) dapat diterima pada tahap
  BoundedByOneInaccessible menara-refleksi MSFS (L3)."
- Tidak sah: "Setiap klaim bertipe-C." (atas lapisan apa? L0 saja?
  semua lapisan?)

Universalitas tak berlandasan adalah yang paling halus di antara
ketiganya: pernyataan tak berlandasan *mungkin* benar pada setiap
lapisan, tetapi audit tidak dapat memverifikasinya secara mekanis
karena jangkauan kuantifikasinya tidak terdefinisi.

## 3. Gerbang audit L6 {#3-the-l6-audit-gate}

Aturan-aturan ini merupakan kriteria tinjauan bagi klaim audit.
`verum audit --bundle` saat ini belum mengimplementasikan pemeriksaan
aplikasi-diri L6 yang universal atas seluruh diagnostik, sitasi, dan
bidang laporan. Perintah tersebut memancarkan diagnostik eksekusi
dengan `l4_load_bearing: false`; hal ini tidak boleh disajikan sebagai
bukti bahwa setiap aturan artikulasi telah diperiksa. Lihat
[protokol audit](../audit-protocol.md).

Predikat terstruktur tingkat-tipe dalam pita higienitas artikulasi
CVE (`AP-033`..`AP-040`) diimplementasikan dalam
`crates/verum_kernel/src/arch_anti_pattern.rs`. Selama fase ATS-V
kompilator (`phase_ats_v`), `AP-033`, `AP-035` (melalui `strict: true`),
`AP-037`, dan `AP-038` dihubungkan secara langsung terhadap bentuk
`@arch_module` yang telah diurai; `has_plan_attribute` (`AP-034`),
`in_mature_corpus` (penanda korpus `AP-035`),
`observer_role_register_mismatches` (`AP-036`), dan `self_module_path`
(`AP-040`) belum diisi oleh `phase_ats_v` (dan `parse_foundation` hanya
menerima enam fondasi CHL, sehingga `AP-039` saat ini dijalankan melalui
konteks kernel terprogram serta pengujian unit/probe).

## 4. Aplikasi-diri — apakah kerangka bertahan? {#4-self-application-does-the-frame-survive}

Ujian penentu higienitas artikulasi adalah apakah kerangka CVE, ketika
diterapkan pada dirinya sendiri, *memenuhi* ketiga larangan register
tersebut. Jawabannya adalah **ya** — menurut rancangannya.

Aplikasi-diri kerangka tersebut:

- *"Apakah kerangka CVE konstruktif?"* — Ya, pada CVE-L6. Kerangka
  diwujudkan sebagai tipe-tipe Verum dan pengirim audit.
- *"Apakah kerangka CVE dapat diverifikasi?"* — Ya, pada CVE-L6.
  Manifes glif-CVE-ke-aturan dapat dienumerasi dan diaudit.
- *"Apakah kerangka CVE dapat dieksekusi?"* — Ya, pada CVE-L6.
  Setiap gerbang audit adalah subperintah yang dapat dijalankan.

Setiap jawaban menyebutkan lapisannya (CVE-L6). Kosakata setiap
jawaban tetap berada di dalam L6. Universalitasnya berlandaskan pada
lapisan spesifik tersebut.

Dengan demikian kerangka *bertahan* melewati higienitas artikulasinya
sendiri. Sifat inilah yang menjadikan CVE layak sebagai fondasi,
bukan sekadar konvensi.

## 5. Mengapa larangan-larangan ini diperlukan {#5-why-the-prohibitions-are-necessary}

Skeptisisme yang wajar: *"jika kerangka bertahan melalui penerapan yang
cermat, mengapa perlu memunculkan larangan-larangan tersebut secara
eksplisit?"*

Jawabannya: larangan-larangan tersebut tidak melindungi penggunaan
kerangka yang *dirancang*; mereka melindungi penggunaan kerangka yang
*tidak dimaksudkan*. Basis kode yang mengadopsi CVE dapat menghasilkan
laporan audit yang prosanya melanggar disiplin higienitas. Tanpa
kriteria tinjauan L6, pelanggaran register merambat secara diam-diam ke
dalam kronik audit.

Oleh karena itu, larangan-larangan tersebut adalah *kriteria mutu pada
kronik audit* — analog dengan bagaimana pemeriksa tipe menjadi gerbang
mutu pada kode sumber. Keduanya mencegah artefak yang keliru secara
diam-diam mencapai produksi.

## 6. Pemicu umum larangan register L6 {#6-common-l6-register-prohibition-triggers}

Tiga pola paling sering melanggar kriteria tinjauan L6:

**Pemicu 1.** Pesan diagnostik yang menggunakan kosakata tingkat-objek
untuk mendeskripsikan konsep arsitektural:

- Tidak sah: "*Fungsi* ini memiliki Lifecycle Theorem."
- Sah: "*Cog* ini memiliki Lifecycle Theorem."

**Pemicu 2.** Ringkasan audit yang mengagregasi lintas lapisan tanpa
menyebutkan lapisannya:

- Tidak sah: "Total artefak konstruktif: 1024."
- Sah: "Total artefak konstruktif CVE-L0: 1024.
  Total artefak konstruktif CVE-L4: 64."

**Pemicu 3.** Sitasi kerangka yang mengangkat suatu hasil tanpa
mendokumentasikan transit lapisannya:

- Tidak sah: "Disitir berdasarkan `@framework(joux_2009, "Theorem 4.2")`."
- Sah: "Disitir berdasarkan `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`."
  (sitasi menyebutkan *jenis teorema apa* pada *lapisan mana*)

Perbaikan untuk setiap pemicu bersifat mekanis selama peninjauan
kronik dan penulisan diagnostik.

## 7. Keterhubungan L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

Higienitas artikulasi pada L6 terhubung dengan pita higienitas
artikulasi CVE melalui empat antipola penopang utama:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — peran pengamat tidak cocok dengan register konten pernyataan.
  Berbeda dari [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029)
  milik MTAC: `AP-029` terpicu pada keputusan arsitektural
  (pemfaktoran ulang yang diklaim tanpa adjoin inversnya); `AP-036`
  terpicu pada prosa kronik audit di mana register pengamat dan konten
  pernyataan tidak sejalan.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — cog `[T]` mode ketat tanpa `CognitiveSubstrate` terdeklarasi.
  Pengungkapan-diri substrat adalah bagian dari higienitas L6; lihat
  [ikhtisar §4.1 pengungkapan substrat](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — cog `[T]` di bawah fondasi non-CHL (`CustomFoundation`) tanpa
  `FormalAnchoring` terdeklarasi. Hukum arsitektural meluas lintas
  domain hanya apabila penambatan paralel dinamai secara eksplisit;
  lihat [ikhtisar §4.2 batas penambatan formal](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — pola `Shape` berreferensi-diri tanpa `SelfReferenceWitness`
  terdeklarasi. Mengoperasionalkan
  [disiplin referensi-diri](#self-reference-spec) di bawah
  ("jangan pernah self-X, selalu operator + titik tetap"). Menutup
  invarian terbuka revisi arsitektural **R4**.

Bersama-sama, aturan tinjauan kronik L6 mencakup tabrakan register
tingkat-prosa, sedangkan `AP-036`, `AP-038`, `AP-039`, dan `AP-040`
menangkap tabrakan register tingkat-sistem-tipe serta konstruksi
berreferensi-diri tanpa saksi.

## 8. Referensi-diri: operator + titik tetap sebagai disiplin tingkat-tipe {#self-reference-spec}

> **Deklarasi bagian.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek
> seluruhnya berada dalam penambatan CHL (teorema titik-tetap
> kategorikal). `Substrate`: `AnalyticDecompositional`. `Lifecycle`:
> `[T]` Teorema dari hukum arsitektural (dioperasionalkan melalui
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

Prinsip higienitas artikulasi adalah spesialisasi ketertutupan CVE
pada **konstruk berreferensi-diri**, yang dinyatakan pada CVE-L4
(hukum arsitektural) dan dioperasionalkan pada CVE-L0 melalui
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Prinsip (CVE-L4).** Untuk setiap konstruk berreferensi-diri
> $X$ yang diterima pada CVE-L0, identitas konstruk tersebut bukanlah
> pernyataan telanjang "$X$ adalah $X$" melainkan titik tetap
> $\mathrm{Fix}(\mathcal{T}_X)$ dari suatu operator bernama eksplisit
> $\mathcal{T}_X$ berdasarkan teorema titik-tetap yang disitir pada
> CVE-L4.

Dekomposisi CVE:

| Sumbu | Realisasi |
|---|---|
| **C** | operator $\mathcal{T}_X$ diberikan secara **konstruktif** — aturan transformasi eksplisit atas argumen |
| **V** | keberadaan titik tetap **dibuktikan** melalui teorema titik-tetap: Banach untuk operator kontraktif, Tarski–Knaster untuk monoton, Adamek untuk funktor kontinu pada kategori kokomplit |
| **E** | titik tetap **dikomputasi** — iterasi $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ adalah sebuah program |

Prinsip ini berlaku di setiap domain tempat referensi-diri muncul:

| Domain | Bentuk self-X | Higienitas artikulasi |
|---|---|---|
| Matematika | "himpunan semua himpunan yang tidak memuat dirinya sendiri" | operator + titik tetap dalam suatu kategori tempat titik tersebut ada dan unik |
| Rekayasa perangkat lunak | kode yang memodifikasi dirinya sendiri | lingkungan metapemrograman aman-tipe; konstruksi terlebih dahulu operator transformasi, lalu temukan titik stabilnya |
| Sistem hukum | konstitusi yang mengatur amandemennya sendiri | prosedur amandemen formal (operator) + titik tetap sebagai konstitusi stabil yang bertahan melewati iterasi amandemen |
| Arsitektur AI | proses pelatihan yang memodifikasi dirinya sendiri | operator meta-pembelajaran + titik tetap sebagai arsitektur stabil yang bertahan melewati meta-pelatihan |
| Struktur organisasi | organisasi yang merestrukturisasi dirinya sendiri | prosedur restrukturisasi formal (operator) + titik tetap sebagai struktur stabil |

Teknik higienitas artikulasi adalah **jalan pintas konstruktif**
terhadap keluarga teorema *no-go* (Russell, Gödel, Tarski, Lawvere,
dan perumumannya). Teorema-teorema ini menunjukkan: dalam suatu sistem
lengkap, setiap perumusan "self-X" berujung pada paradoks. Higienitas
memberikan cara operasional untuk bekerja dengan konstruk
berreferensi-diri **tanpa** jatuh ke dalam paradoks: alih-alih
"self-X", gunakan sebuah operator dan titik tetapnya dalam kategori
yang sesuai. Berlaku bukan hanya dalam matematika tetapi dalam domain
mana pun tempat analog teorema *no-go* tersebut bekerja (sistem
perangkat lunak melalui teori komputabilitas, sistem hukum melalui
teorema *no-go* tentang swa-validasi total, dll.).

Pembacaan operasionalnya: **pada CVE-L0 (tingkat objek), suatu klaim
berreferensi-diri hanya dapat diterima apabila diartikulasikan ulang
sebagai titik tetap dari operator bernama eksplisit berdasarkan teorema
kelas titik-tetap CVE-L4.** Setiap deklarasi `Shape` berreferensi-diri
pada CVE-L0 tanpa `SelfReferenceWitness` eksplisit secara operasional
tidak dapat dibedakan dari konstruksi paradoks-Russell; pernyataan
telanjang "X adalah X" (atau analog CVE-L0-nya — cog yang menyitir
dirinya sendiri dalam `composes_with`, kapabilitas yang menargetkan
holon milik cog itu sendiri, konstitusi yang meratifikasi proses
amandemennya sendiri) memicu
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` dalam mode ketat, `Warning` jika tidak).

Verum mengoperasionalkan disiplin ini melalui dua tipe kelas-pertama
dan satu antipola khusus.

### 8.1 Dua tipe kelas-pertama {#8-1-the-two-new-types}

#### Pengklasifikasi sifat universal {#fixpoint-class-universal}

Secara kategoris, teorema titik-tetap adalah pernyataan bahwa untuk
suatu kategori terpilih $\mathcal{C}$ dan suatu kelas endomorfisma
terpilih $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$, setiap
$\mathcal{T} \in \mathcal{E}$ memiliki titik tetap
$\mathrm{Fix}(\mathcal{T})$ — dan, bila berlaku, titik tetap tersebut
unik. Oleh karena itu, tipe saksi titik-tetap diindeks oleh rangkap
tiga $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

`FixpointClass` di sisi Verum
(`core.architecture.types.FixpointClass`, dicerminkan oleh
`verum_kernel::arch::FixpointClass`) menghuni pengklasifikasi
universal ini secara langsung: ia adalah tipe rekaman
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
di mana setiap komponen merupakan tipe jumlah terpisah:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Ketiga teorema bernama tersebut — Banach, Tarski–Knaster, Adamek —
dihasilkan oleh **konstruktor cerdas** yang mengunci rangkap tiga
kanonik $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

| Konstruktor cerdas | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Keunikan |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | unik |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | keberadaan dijamin; keunikan bersyarat |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | unik hingga isomorfisma kanonik (aljabar-awal) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | sesuai sitasi |

Sebuah saksi dikonstruksi secara ergonomis dengan memanggil
`fixpoint_class_banach()` (sepadan dengan
`verum_kernel::arch::FixpointClass::banach()` di
sisi kernel), sambil memaparkan kategori dan kelas endomorfisma sebagai
bidang kelas-pertama yang dapat di-kueri alih-alih menyembunyikannya
di dalam tag datar.

Rangkap tiga ini bersifat **terbuka**: teorema bernama lainnya (varian
kisi Knaster–Tarski, titik tetap Kleene pada dcpo, Brouwer untuk
pemetaan-diri kontinu pada himpunan konveks kompak, Lefschetz untuk
pemetaan aljabar-topologis, ...) diterima melalui
`fixpoint_class_custom_fixpoint(citation)` yang membawa sitasi
`@framework(...)`, dan dapat dienumerasi melalui
`verum audit --framework-axioms`. Seiring ditambahkannya teorema
titik-tetap baru ke registri kerangka suatu proyek, pengklasifikasi
universal meluas tanpa memodifikasi tipe jumlah apa pun.

Paritas lintas sisi: setiap konstruktor cerdas dan setiap varian tipe
jumlah komponen diuji-pin oleh
`pin_fixpoint_class_four_canonical` dalam
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) mengemas pasangan
operator + titik tetap beserta kelas titik tetap yang disitir:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // path to the cog implementing T_X
    fixed_point: Text,     // path to the cog implementing Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

Saksi tersebut berada di `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) bersama
`purpose`, `substrate`, `anchoring`, dan `e_sense`. Predikat `AP-040`
`check_self_reference_without_operator` dalam
`crates/verum_kernel/src/arch_anti_pattern.rs` menegakkan bahwa setiap
cog yang `Shape`-nya menunjukkan pola self-X harus membawa saksi
non-`None`.

### 8.2 Aturan deteksi (AP-040) {#8-2-the-detection-rule-ap-040}

Dalam `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(dijalankan oleh pengujian unit kernel dan `arch_probe`;
`ctx.self_module_path` belum diisi oleh `phase_ats_v` maupun
`verum audit --arch-corpus`), `Shape` suatu cog menunjukkan **pola
self-X** apabila `self_path` tidak kosong dan sekurang-kurangnya satu
dari kondisi berikut terpenuhi:

1. Jalur modul cog itu sendiri (`self_path`) muncul dalam
   `composes_with` (varian paling umum).
2. Entri `Capability.Read` atau `Capability.Write` dalam `exposes` atau
   `requires` menargetkan sumber daya yang string tag-nya memuat
   `self_path` (misalnya `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   dari cog `synarc.governance.constitution`).
3. Suatu `Capability.CustomCapability(tag)` dalam `exposes` atau
   `requires` yang tag-nya memuat `self_path` (misalnya
   `synarc:holon/<self>`).

Ketika self-X hadir, `AP-040` terpicu (`Error` dalam mode ketat,
`Warning` jika tidak) kecuali `Shape.declarations.self_reference`
membawa saksi eksplisit.

### 8.3 Contoh kerja — cog amandemen konstitusi {#8-3-worked-example-a-constitution-amendment-cog}

**Tanpa saksi (memicu AP-040 ketika `self_module_path` disediakan):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omitted: strict mode triggers AP-037/AP-038, and AP-040
    // rejects the unwitnessed self-reference when self_module_path is checked
)
module synarc.governance.constitution;
```

Cog menyitir dirinya sendiri dalam `composes_with` (bentuk
paradoks-Russell: "konstitusi tersusun atas konstitusi"). Di bawah
`check_self_reference_without_operator`, mode ketat menolak deklarasi
tersebut pada tingkat keparahan `Error`.

**Dengan saksi (diterima oleh AP-037, AP-038, dan AP-040):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, witnessed
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

Saksi mengartikulasikan ulang self-X telanjang tersebut sebagai:
*konstitusi adalah titik tetap unik dari operator amandemen menurut
teorema Banach*. `AP-040` menerima cog tersebut karena `self_reference`
hadir; setiap teorema titik-tetap kustom yang diberikan melalui
`fixpoint_class_custom_fixpoint(citation)` dipasangkan dengan penanda
`@framework(...)` sehingga `verum audit --framework-axioms`
mengenumerasi basis yang disitir.

### 8.4 Disiplin yang diterapkan pada fitur rantai yang ada {#8-4-the-discipline-applied-to-existing-chain-features}

Beberapa konsep tingkat-rantai yang tampak seperti referensi-diri
diartikulasikan sebagai operator + titik tetap. Jalur-jalur di bawah ini
menamai modul dalam proyek **rantai** (*chain*), bukan dalam pohon
kompilator/stdlib Verum — tidak ada satu pun yang merujuk ke bawah
`core/` atau `crates/`, dan semuanya merupakan contoh eksternal
ilustratif:

| Konsep | Operator | Titik tetap | Kelas |
|---|---|---|---|
| Rotasi himpunan validator (§A2.6) | `synarc.consensus.rotation_operator` | himpunan validator aktif | `fixpoint_class_tarski()` (monoton pada kisi berbobot-taruhan) |
| Keterjagaan koinduktif holon (§L6) | `synarc.cognition.holon_operator` | holon serupa-diri pada kedalaman-N | `fixpoint_class_adamek()` (funktor kontinu pada koaljabar) |
| Artikulasi kanonik Diakrisis (§A1.1) | `core.math.diakrisis.canonicalize` | bentuk kanonik unik | `fixpoint_class_banach()` (kontraktif pada metrik Bures) |
| Aplikasi-diri bundel-audit (§L4) | `chain.audit.self_audit` | cog audit berstatus `[T]` | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Masing-masing dari contoh ini adalah referensi-diri yang sah karena cog
mendeklarasikan operator dan titik tetapnya secara eksplisit. `AP-040`
menangkap cog yang menunjukkan referensi-diri tanpa mendeklarasikan saksi.

## 9. Penerapan disiplin — contoh tinjauan kronik {#8-the-discipline-applied-a-real-example}

Contoh kerja singkat dari tinjauan L6 pada prosa kronik. Misalkan
sebuah catatan kronik audit berisi:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

Tinjauan terhadap Larangan 3 menandai *universalitas tak berlandasan* —
atas skenario mana? Seluruh skenario yang mungkin, baterai bawaan
lima-entri, atau pasangan kustom?

Ditulis ulang dengan cakupan eksplisit:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

Pernyataan bercakupan tersebut menamai entri yang tepat dan lengan
putusannya sehingga auditor dapat memverifikasi klaim secara langsung
terhadap `target/audit-reports/counterfactual.json`.

## 10. Rujukan silang {#9-cross-references}

Penanda relasi sesuai konvensi yang diperkenalkan pada
[tiga sumbu §5](./three-axes.md#5-cross-references):

- *bingkai:* [Ikhtisar CVE](./overview.md) — hukum arsitektural CVE
  universal (halaman ini mengoperasionalkan L6).
- *bingkai:* [Tiga sumbu](./three-axes.md) — sumbu C/V/E yang
  aplikasi-diri L6-nya diaudit oleh halaman ini.
- *bingkai:* [Tujuh lapisan](./seven-layers.md) — tempat L6 berada
  dalam stratifikasi.
- *operasionalisasi:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  dan [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — padanan sistem-tipe untuk tabrakan register.
- *operasionalisasi:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — pengungkapan-diri substrat (lihat
  [ikhtisar §4.1](./overview.md#substrate-disclosure)).
- *operasionalisasi:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — batas penambatan formal (lihat
  [ikhtisar §4.2](./overview.md#anchoring-disclosure)).
- *operasionalisasi:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — disiplin operator+titik-tetap referensi-diri (lihat
  [§8 di atas](#self-reference-spec)).
- *operasionalisasi:* [Protokol audit](../audit-protocol.md) —
  pelaksana gerbang dan cakupan diagnostik `--bundle`.
