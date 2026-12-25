---
sidebar_position: 1
title: "CVE — Konstruktif / Dapat Diverifikasi / Dapat Dieksekusi"
description: "Kerangka kebenaran universal yang diterapkan Verum pada setiap proposisi: tipe, teorema, bentuk arsitektural, serta pembuktian."
slug: "/id/docs/architecture-types/cve"
locale: "id"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Konstruktif / Dapat Diverifikasi / Dapat Dieksekusi {#cve-constructive-verifiable-executable}

## Penerapan diri CVE pada dokumen {#document-cve-declarations}

Halaman ini sendiri adalah artefak CVE-L0 yang tunduk pada disiplin
yang didokumentasikannya. Sesuai [§4.3 terminasi audit](#purpose-disclosure),
halaman ini mendeklarasikan tujuan dan ambang batasnya secara eksplisit agar
auditnya sendiri dapat berakhir:

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // setiap konsep didefinisikan secara eksplisit
        v_min: CveThresholdV.NamedCertification, // lolos gerbang build dan validasi situs web
        e_min: CveThresholdE.StructurallyReady,  // halaman siap diterapkan dan dibaca di situs web
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[P]` Postulat hukum arsitektural CVE
(halaman ini **menyatakan** hukum tersebut; hukum ini **diterapkan** oleh
halaman-halaman hilir dan dioperasionalkan oleh
[pita CVE-AH](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)).

CVE — **C**onstructive (Konstruktif) / **V**erifiable (Dapat Diverifikasi) / **E**xecutable (Dapat Dieksekusi) — adalah
kerangka kebenaran universal yang diterapkan Verum pada setiap
proposisi yang dapat dibawa oleh sistem. Ini bukan fitur khusus
Verum; ini adalah *meta-disiplin* yang diimpor oleh bahasa, diterapkan
pada dirinya sendiri secara rekursif, dan digunakan untuk menyajikan batas kepercayaan dari
setiap artefak dalam satu bentuk tunggal yang dapat dibaca mesin.

Intuisi yang melatarbelakanginya adalah sebagai berikut: setiap klaim yang layak dibuat layak
untuk dipertanyakan dengan tiga pertanyaan.

1. **Apakah ada konstruktornya?** — apakah ada prosedur yang
   menghasilkan sebuah instans dari hal yang diklaim (sebuah saksi, sebuah
   term pembuktian, sebuah nilai)?
2. **Apakah ada pemeriksaannya?** — apakah ada prosedur efektif yang,
   jika diberikan sebuah kandidat, memutuskan apakah kandidat tersebut benar-benar merupakan instans?
3. **Apakah ia dapat dieksekusi?** — apakah konstruktor tersebut tereduksi menjadi kode
   mesin yang dapat dijalankan, atau tetap menjadi artefak di atas kertas?

Ketiga pertanyaan tersebut membentuk sumbu-sumbu yang ortogonal. Kombinasi yang berbeda
menghasilkan status yang berbeda secara kualitatif, yang direpresentasikan oleh
[tujuh simbol CVE kanonis](./seven-symbols.md).

## 1. Mengapa kerangka universal? {#1-why-a-universal-frame}

Tim rekayasa secara rutin menggunakan terminologi ad-hoc — "ini masih
draf", "nanti kita verifikasi", "sudah berjalan tetapi belum dibuktikan",
"ini masih stub" — tanpa pemetaan yang presisi dari prosa ke
status yang dapat diperiksa oleh mesin. Biaya dari kelonggaran ini terus terakumulasi:

- Sebuah fungsi "draf" dapat dirujuk dari kode produksi tanpa
  ada yang menyadari rantai ketergantungannya.
- Sebuah teorema "stub" dapat menjadi landasan bagi klaim audit tanpa
  ada yang menyadari bahwa audit tersebut tereduksi menjadi referensi melingkar.
- Sebuah tipe "deprecated" (usang) dapat dirujuk dari batas "terverifikasi"
  tanpa menghasilkan diagnostik yang jelas — verifikator melihat
  tipenya, tidak melihat status usangnya, dan menandatangani klaim tersebut.

CVE menghilangkan kelonggaran ini dengan memberikan setiap artefak satu
status kanonis yang diambil dari kosakata yang terbatas dan menyeluruh. Tidak
ada status "agak terverifikasi" atau "hampir menjadi teorema". Setiap artefak berada
dalam tepat satu konfigurasi CVE, ditampilkan melalui tepat satu glif CVE,
dan glif tersebut merupakan bagian dari antarmuka artefak yang dapat diamati secara eksternal.

### 1.1 Rekayasa pengetahuan sebagai objek {#knowledge-engineering}

CVE menangani kelas artefak yang lebih luas daripada satu disiplin ilmu
mana pun: teori dan teorema matematika, model fisika
dan prediksinya, sistem perangkat lunak dan spesifikasinya, jaringan
saraf tiruan beserta pelatihannya, peraturan perundang-undangan dan penerapannya,
standar dan protokol, mata kuliah dan kurikulum, struktur
organisasi, serta **setiap artefak lain di mana pengetahuan
diekspresikan untuk digunakan**. Kelas ini bersifat terbuka: seiring munculnya disiplin
baru — hukum yang dapat diprogram, sains yang dapat diperiksa mesin, ekosistem
agen otonom, infrastruktur ketahanan peradaban —
masing-masing membutuhkan disiplin arsitektural yang sama. CVE adalah
hukum arsitektural universal yang berlaku di seluruh bidang tersebut.

### 1.2 Tiga erosi yang harus dilalui oleh sistem pengetahuan {#three-erosions}

Setiap sistem pengetahuan pada CVE-L5 (tingkat korpus) yang tujuan
terdeklarasinya mencakup rentang hidup melebihi satu generasi akan mengalami
tiga kelas erosi. Kerangka CVE pada CVE-L4 bertahan
melawan ketiganya secara bersamaan ketika diterapkan melalui CVE-L0
hingga CVE-L6:

1. **Erosi leksikal.** Istilah mengalami pergeseran makna. Apa yang terbaca
   secara presisi pada saat penulisan menjadi ambigu,
   multivalen, atau tidak dapat diterapkan beberapa dekade kemudian. Hal ini memengaruhi
   teorema matematika (perubahan konvensi meta-matematika),
   peraturan hukum (evolusi doktrin yuridis),
   antarmuka perangkat lunak (ketidakcocokan versi), serta model
   ilmiah (perubahan paradigma).

2. **Erosi instrumental.** Sistem verifikasi, model
   komputasional, instrumen pengukuran, bahasa pemrograman
   silih berganti. Sebuah bukti dalam satu sistem, ketika rantai alat
   berubah, memerlukan derivasi ulang. Sebuah program yang dikompilasi untuk satu
   format memerlukan pemortingan; pengukuran yang diambil dengan satu
   instrumen memerlukan kalibrasi ulang pada generasi berikutnya. Sistem
   pengetahuan yang terikat pada implementasi tertentu akan menyimpang
   dari lingkungan eksekusinya.

3. **Erosi register.** Tanpa kriteria eksplisit, batas
   antara asersi formal, prinsip metodologis,
   observasi deskriptif, dan gestur retoris menjadi kabur. Sistem
   pengetahuan dipenuhi oleh asersi yang statusnya tidak dapat
   dibedakan: mana yang dapat diperiksa, mana yang diterima atas dasar kepercayaan,
   mana yang dapat dieksekusi, dan mana yang sekadar pengiring retoris?

Penutupan tri-sumbu CVE — saksi konstruktif (melindungi terhadap
klaim tanpa dasar), pemeriksaan yang dapat diverifikasi (melindungi terhadap
klaim yang tidak dapat ditelaah), representasi yang dapat dieksekusi (melindungi terhadap
klaim yang murni verbal) — mengatasi ketiga erosi tersebut
secara bersamaan. Setiap korpus CVE-L5 yang dibangun tertutup-CVE akan bertahan
melintasi generasi perubahan perkakas; setiap korpus CVE-L5 yang tidak tertutup-CVE
akan terurai oleh erosi pada laju yang sebanding dengan sumbu-sumbu yang hilang.

### 1.3 Prinsip dalam satu kalimat {#cve-principle}

Setiap artefak pengetahuan $A$ — teorema, model teoretis,
program, hukum, protokol, arsitektur jaringan saraf tiruan, simulasi,
spesifikasi, program pendidikan, struktur organisasi
— harus memenuhi tiga sumbu secara bersamaan:

1. **Konstruktivitas (C).** $A$ memiliki saksi konstruktif
   eksplisit: sebuah objek konkret yang merealisasikan $A$, atau prosedur
   formal yang menghasilkan objek tersebut.
2. **Verifiabilitas (V).** $A$ memiliki pemeriksaan formal atas
   properti yang dideklarasikannya, yang dapat dieksekusi secara mekanis — baik berupa bukti
   dalam sistem verifikasi, rangkaian pengujian dengan cakupan yang
   dinyatakan, kesesuaian kontrak formal, atau kelulusan melalui
   protokol sertifikasi yang ditetapkan.
3. **Eksekutabilitas (E).** $A$ memiliki representasi kerja dalam
   arti **kesiapan struktural untuk eksekusi**: sebuah
   program yang dapat diterapkan di lingkungan yang sesuai; sebuah funktor
   yang bekerja di antara kategori; sebuah protokol yang dapat diterapkan antar
   pihak; instruksi bagi eksekutor; hukum dengan
   prosedur penerapan; model terlatih yang siap menerima
   masukan; atau skenario simulasi. Kesiapan sebagai properti dari
   artefak itu sendiri, berbeda dari fakta eksekusi saat ini
   maupun dari kronik pasca-fakta atas eksekusi masa lalu — lihat
   [tiga makna E](./three-axes.md#three-senses).

Pelanggaran terhadap salah satu sumbu **relatif terhadap tujuan terdeklarasi
artefak tersebut** (lihat [terminasi audit](#purpose-disclosure))
mengkualifikasikan $A$ sebagai cacat dan memicu salah satu dari tiga tindakan:
pelengkapan komponen yang hilang, penurunan status,
atau penghapusan. CVE bersifat **arsitektural**, bukan spesifik
subjek keilmuan tertentu: ia tidak diturunkan dari dalam satu domain saja, melainkan
**dipilih** sebagai hukum konstruksi. Pembenarannya bersifat
operasional — ketika diterapkan secara konsisten, CVE melindungi sistem
pengetahuan mana pun dari ketiga erosi pada §1.2, memastikan
kompatibilitas dengan evolusi rantai alat, dan mendukung
ketahanan jangka panjang.

CVE adalah **salah satu** hukum arsitektural rekayasa pengetahuan
yang mungkin ada, bukan satu-satunya yang dapat dibayangkan. Tri-partisi
alternatif dapat dibayangkan dan mungkin rasional di bawah
tujuan yang berbeda. Keunggulan CVE adalah penutupan operasional pada
tiga sumbu yang dipilih sedemikian rupa sehingga mencakup siklus penuh mulai dari
konstruksi artefak melalui verifikasinya hingga penggunaan
yang dapat dieksekusi. Mengadopsi CVE berarti mengadopsinya demi properti-properti ini,
bukan sebagai dogma. Pengungkapan substrat kognitif
(lihat §4.1 di bawah) merupakan bagian dari kejujuran operasional tersebut.

## 2. Tiga sumbu secara rinci {#2-the-three-axes-in-detail}

### 2.1 Konstruktif (C) {#2-1-constructive-c}

Sebuah klaim bersifat **konstruktif** apabila terdapat prosedur yang menghasilkan
suatu instans — sebuah nilai, sebuah term pembuktian, sebuah saksi — yang dapat
dimanipulasi oleh sistem sebagai objek kelas satu.

| Mode | Makna | Contoh |
|---|---|---|
| **Present** (Ada) | Konstruktor direalisasikan dalam bahasa; saksinya dapat dikomputasi. | `fn id<T>(x: T) -> T { x }` — konstruktor untuk identitas polimorfik. |
| **Partial** (Parsial) | Konstruktor *dirumuskan* tetapi tidak direalisasikan; tipe saksi ada namun tidak ada penghuni yang ditampilkan. | `type Halts is (Program);` dideklarasikan tanpa penghasil saksi konstruktif. |
| **Absent** (Tidak ada) | Tidak ada konstruktor, bahkan secara parsial; klaim murni deskriptif. | "X adalah masalah yang sulit." |

Konstruktivitas bukanlah hal yang biner; ia merupakan klaim bahwa Anda dapat
*menyerahkan* sebuah instans kepada seseorang. Teorema yang dibuktikan dengan reduksi
klasik tanpa konstruksi saksi adalah *kurang* konstruktif dibandingkan teorema yang
dibuktikan dengan menampilkan saksinya — meskipun keduanya sama-sama benar.

### 2.2 Dapat Diverifikasi (V) {#2-2-verifiable-v}

Sebuah klaim bersifat **dapat diverifikasi** apabila terdapat prosedur efektif
(prosedur keputusan, pemeriksa tipe, pemeriksa ulang kernel, atau
pemutaran ulang sertifikat pembuktian) yang, jika diberikan saksi kandidat,
memutuskan apakah kandidat tersebut memenuhi klaim.

| Mode | Makna | Contoh |
|---|---|---|
| **Present** (Ada) | Sistem membawa pemeriksaan algoritmik yang berjalan dalam waktu terbatas. | Tipe penyempurnaan `Int { self > 0 }` — mesin verifikasi formal memutuskan instansnya. |
| **Conditional** (Bersyarat) | Pemeriksaan efektif hanya di bawah asumsi yang dinyatakan. | "Berhenti pada masukan yang berakhir" — hanya dapat diperiksa jika terminasi diberikan. |
| **Absent** (Tidak ada) | Tidak ada pemeriksaan, bahkan secara parsial; klaim ditegaskan tanpa prosedur. | Postulat `[P]` yang dikutip dari korpus eksternal (V internal tidak ada, didelegasikan ke luar). |

Verifiabilitas adalah *substrat audit*. Klaim yang konstruktif
tetapi tidak dapat diverifikasi tetap dapat berguna (saksinya ada), tetapi
tidak ada pihak ketiga yang dapat mengonfirmasinya tanpa menurunkan ulang saksi tersebut dari
awal.

### 2.3 Dapat Dieksekusi (E) {#2-3-executable-e}

Sebuah klaim bersifat **dapat dieksekusi** apabila konstruktornya tereduksi menjadi kode
yang dapat dijalankan pada mesin target — bytecode, native, kernel GPU — tanpa
kehilangan properti yang ditegaskan oleh klaim tersebut.

| Mode | Makna | Contoh |
|---|---|---|
| **Present** (Ada) | Konstruktor diekstraksi menjadi program atau biner yang dapat dijalankan pada kecepatan native (tolok ukur paritas). | Fungsi `@verify(formal)` dengan `@extract(verum)`. |
| **Trivial** (Trivial) | Eksekutabilitas tidak dipersoalkan; klaim adalah sebuah definisi atau penanda batas. | Deklarasi `type X is …;`. |
| **Absent** (Tidak ada) | Konstruktor ada dalam meta-teori tetapi tidak tereduksi menjadi kode yang dapat dijalankan. | Banyak teorema matematika klasik yang pembuktiannya menggunakan Aksioma Pilihan (AC). |

Eksekutabilitas adalah hal yang membuat verifikasi *terwujud* dalam produksi.
Verum secara agresif memprioritaskan pembuktian yang positif terhadap C, V, dan E karena
pembuktian itulah yang menghasilkan kode siap kirim; penalaran klasik saja
diizinkan tetapi diberi penanda.

## 3. Ortogonalitas ketiga sumbu {#3-the-orthogonality-of-the-three-axes}

Ketiga sumbu tersebut bersifat *independen*. Setiap kombinasi ada /
tidak ada di ketiga sumbu merupakan status yang bermakna, dan
[tujuh simbol CVE kanonis](./seven-symbols.md) mencakup secara tepat
kombinasi yang muncul dalam praktik. Beberapa sel ilustratif:

| C | V | E | Glif | Nama status |
|---|---|---|---|---|
| ada | ada | ada | `[T]` | **Theorem** (Teorema) — penutupan penuh; klaim terkuat yang dapat dibuat Verum. |
| ada | trivial | ada | `[D]` | **Definition** (Definisi) — batas yang ditetapkan secara ketetapan; tidak ada yang perlu dibuktikan. |
| bersyarat | bersyarat | bersyarat | `[C]` | **Conditional** (Bersyarat) — dibuktikan di bawah hipotesis yang tercantum. |
| ada | ekst. | ada | `[P]` | **Postulate** (Postulat) — diterima melalui rujukan eksternal. |
| parsial | tidak ada | tidak ada | `[H]` | **Hypothesis** (Hipotesis) — spekulatif, dengan rencana pematangan. |
| tidak ada | tidak ada | tidak ada | `[I]` | **Interpretation** (Interpretasi) — hanya deskriptif; status transisional. |
| t/a | t/a | t/a | `[✗]` | **Retracted** (Ditarik kembali) — dicabut, disimpan untuk catatan. |

Tabel lengkap beserta interpretasi setiap sel tersedia di
[Tujuh konfigurasi](./seven-configurations.md).

## 4. CVE berlaku secara rekursif — terhadap dirinya sendiri {#4-cve-applies-recursively-to-itself}

CVE bersifat *dapat diterapkan pada diri sendiri* (self-applicable). Kerangka CVE itu sendiri adalah sebuah proposisi
yang kepadanya kerangka ini menanyakan tiga pertanyaan yang sama:

- Apakah kerangka ini **konstruktif**? Ya — ketujuh simbolnya
  direalisasikan sebagai varian dari tipe Verum `type Lifecycle is …`;
  tabel konfigurasinya direalisasikan sebagai `seven_configurations_closure_witness`.
- Apakah kerangka ini **dapat diverifikasi**? Ya — manifes sisi-kernel
  dari simbol-simbol CVE dan uji pin lintas-sisi memeriksa paritas
  varian terhadap permukaan sumber Verum.
- Apakah kerangka ini **dapat dieksekusi**? Ya — setiap gerbang audit yang
  mengkonsumsi status CVE merupakan subperintah yang dapat dijalankan dari `verum audit`.

Rekursi ini bukanlah hiasan. Ini adalah disiplin **kebersihan artikulasi
L6**: sebuah kerangka yang tidak mampu mengartikulasikan
dirinya sendiri dalam kosakatanya sendiri, secara konstruksi, lebih lemah daripada
artefak yang diklaim dapat diklasifikasikannya. CVE bertahan terhadap penerapan diri.

### 4.1 Pengungkapan substrat kognitif {#substrate-disclosure}

CVE beroperasi di bawah mode kognitif tertentu — substrat
**analitik-dekomposisional**. Dekomposisi CVE
bertumpu pada cara membaca artefak pengetahuan yang konkret: kesatuan
dari $A$ didekomposisi menjadi tiga proyeksi yang dapat dibedakan
(C, V, E), dan kematangannya dibaca sebagai pemenuhan
ketiganya secara bersamaan. Operasinya adalah: membedakan
proyeksi, memeriksa masing-masing secara terpisah, lalu merangkai
putusannya. Ini adalah substrat kognitif kerja dari
prinsip tersebut.

Mode analitik-dekomposisional **bukan satu-satunya** cara untuk
bekerja dengan artefak pengetahuan. Substrat alternatif ada:
mode **holistik-relasional** mengevaluasi artefak sebagai
simpul yang tidak dapat didekomposisi dalam jaringan relasi (misalnya,
kehidupan sebuah ansambel kriya, kematangan jaringan
profesional, ketahanan tradisi melalui reproduksi
lintas-generasi); mode **berpusat-tindakan** memperlakukan tindakan itu sendiri
sebagai artefak (penguasaan kriya, disiplin pertunjukan);
mode **penerus-tradisi** menempatkan identitas dalam
reproduksi lintas-generasi.

Kebersihan operasional menuntut kerangka ini untuk **mengetahui modenya
sendiri** dan tidak menyamar sebagai aparatus yang universal-netral.
CVE tidak menelan substrat-substrat ini; ia hanya mengklaim bahwa
dekomposisinya produktif secara operasional dan berlaku untuk
**setiap artefak yang memungkinkan artikulasi eksplisit**. Artefak
yang berada dalam mode ketidakmungkinan artikulasi secara prinsipal (pengalaman
hidup seorang empu, gaya idiosinkratik, kepekaan halus
terhadap situasi) tidak dicakup oleh audit CVE — itu merupakan
batas keberlakuan eksplisit, yakni
[pembedaan zona-CVE vs luar-zona-CVE](#cve-zone).

Substrat alternatif tetap kompatibel dengan CVE di bawah
penandaan batas yang eksplisit: di mana objek-objeknya beririsan dengan
kontur yang dapat diartikulasikan, CVE berlaku; di luar itu, kriteria
kematangannya sendirilah yang mengatur. Kompatibilitas, bukan konsesi.

| Substrat | Mode operasional | Kapan zona-CVE berlaku |
|---|---|---|
| **`AnalyticDecompositional`** | Artefak didekomposisi menjadi proyeksi K/V/E, masing-masing dievaluasi secara terpisah, lalu putusan dirangkai. | Bawaan untuk `@arch_module(...)`; substrat CVE kanonis. |
| **`HolisticRelational`** | Artefak dievaluasi sebagai simpul tak-terdekomposisi dalam jaringan relasi. | Tradisi hidup, kematangan jaringan profesional, ansambel historis — CVE hanya menangkap *kontur terartikulasikan yang dapat ditransmisikan*. |
| **`ActionCentric`** | Tindakan itu SENDIRI adalah artefaknya (penguasaan kriya, disiplin pertunjukan). | CVE menangkap protokol + penanda terukur; penguasaan yang tidak dapat diartikulasikan berada di luar zona-CVE. |
| **`TraditionTransmitting`** | Identitas artefak berada dalam reproduksi lintas-generasi. | CVE menangkap invarian terartikulasikan dari garis transmisi tersebut. |

Enum `CognitiveSubstrate` di sisi Verum
(`core/architecture/types.vr::CognitiveSubstrate`) mengekspos keempatnya.
Pada cog `[T]` mode ketat, mengabaikan deklarasi substrat
eksplisit akan memicu
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038):
secara operasional tidak dapat dibedakan dari klaim universalitas yang hampa.

#### Zona-CVE vs luar-zona-CVE {#cve-zone}

CVE menangkap **kontur terartikulasikan yang dapat ditransmisikan** dari setiap
artefak — bagian yang bertahan saat terjadi pergantian pelaksana tanpa
kehilangan identitas. Terdapat aspek-aspek penguasaan yang tidak dapat
ditransmisikan melalui instruksi dan hanya muncul melalui kerja
individual: estetika seorang perajin, solusi orisinal dalam situasi
baru, ciri tangan yang khas. Hal-hal ini **bukanlah** cangkang
luar yang membungkus kernel yang dapat diformalkan dan **bukanlah**
esensi ekstra-formal dari praktik tersebut — melainkan **objek
terpisah** yang secara konstruksi tidak ditangani oleh CVE, sama halnya
dengan fenomena individual yang tidak reguler lainnya. Keberadaannya sah;
ia hanya tidak jatuh ke dalam zona-CVE dari kontur yang dapat
ditransmisikan dan tidak tunduk pada audit CVE. Praktik yang matang
**mengetahui dengan jelas** bagian apa dari dirinya yang ditransmisikan
(zona-CVE) dan apa yang muncul dalam karya individual sang empu (di luar
zona-CVE), serta tidak mencampuradukkan register keduanya.

Kritik CVE terhadap mode berpusat-tindakan atau berpusat-tradisi yang *naif*
menargetkan pelanggaran register L6 yang tidak tertangani: dalih terhadap
"intuisi individual sang empu", "pengalaman yang tidak dapat ditransmisikan",
"kualitas yang hanya dapat diakses oleh mereka yang terinisiasi" —
hal-hal ini melanggar sumbu C (tidak ada prosedur yang dapat ditransmisikan) dan sumbu V
(tidak ada kriteria yang dapat diperiksa). Praktik berpusat-tindakan yang matang
menghapus dalih-dalih ini melalui protokol eksplisit, penanda
terukur, dan prosedur sertifikasi. Hal ini tidak membuat praktik menjadi kurang
"mendalam" — melainkan menjadikannya **dapat ditransmisikan secara terverifikasi**.

### 4.2 Batas penjangkaran formal {#anchoring-disclosure}

> **Deklarasi bagian.** `FormalAnchoring`:
> `CurryHowardLawvere` — bagian ini ADALAH rumusan kanonis
> dari penjangkaran CHL. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definisi (penjangkaran CHL
> didefinisikan di sini; bukan teorema yang harus dibuktikan).

Dalam tradisi fondasi matematika, penutupan tri-sumbu CVE
memiliki **penjangkaran formal** yang telah berkembang — triad
**Curry-Howard-Lawvere** (CHL):

| Sumbu CVE | Register | Korespondensi formal |
|---|---|---|
| **C** — Konstruktivitas | teori tipe | program sebagai term (interpretasi BHK: proposisi adalah tipe, bukti adalah term) |
| **V** — Verifiabilitas | logika formal | proposisi sebagai tipe (Curry-Howard) |
| **E** — Eksekutabilitas | teori kategori | funktor sebagai transformasi (semantik kategoris Lawvere) |

**Korespondensi Curry-Howard** (CVE-L4): terdapat sebuah
bijeksi $\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$
antara bukti deduksi-alami dari proposisi $P$ dan term
bertipe $P$ dalam kalkulus lambda bertipe sederhana, serta hal serupa untuk
teori tipe yang lebih kaya. Dalam sistem bertipe dependen (Idris,
Lean 4, Agda, Coq) korespondensi ini bersifat operasional:
pemeriksaan tipe mengimplementasikan verifikasi formal melalui
bijeksi tersebut.

**Semantik kategoris Lawvere** (CVE-L4): untuk setiap sistem logika
$\mathcal{L}$ terdapat kategori $\mathsf{Syn}(\mathcal{L})$
di mana keterdapatan derivasi $\Gamma \vdash \varphi$ berkorespondensi dengan
keberadaan morfisma $\Gamma \to \varphi$. Sebuah funktor
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
mentransportasikan derivasi secara kanonis antar sistem.

**Fondasi univalen (Voevodsky)** (CVE-L4): dalam teori tipe
homotopi, aksioma univalensi $(A \simeq B) \simeq (A = B)$
mengidentifikasi tipe-tipe yang ekuivalen dengan tipe-tipe yang sama. Di bawah
identifikasi ini, proposisi, bukti, dan program menjadi
tiga proyeksi dari satu objek; kompatibilitas struktural dari
ketiga register CVE dijamin oleh univalensi.

CHL adalah penjangkaran yang **eponim dan paling berkembang**. Namun ia
**bukan** satu-satunya yang sah. Domain lain memiliki tri-registernya
sendiri pada berbagai tahap formalisasi. Enum Verum
`FormalAnchoring` membuat hal ini eksplisit:

| Penjangkaran | Tri-register | Tahap formalisasi |
|---|---|---|
| **`CurryHowardLawvere`** | logika ↔ tipe ↔ kategori | Paling berkembang; kanonis untuk matematika/rekayasa perangkat lunak |
| **`AutomataTheory`** | tata bahasa ↔ automata ↔ bahasa | Matang, dapat diformalkan |
| **`ControlTheory`** | persamaan keadaan ↔ fungsi transfer ↔ realisasi | Matang dalam konteks klasik |
| **`DistributedProtocols`** | spesifikasi ↔ model eksekusi ↔ jejak teramati | Riset aktif |
| **`FunctionalSystems`** | sintesis aferen ↔ program tindakan ↔ akseptor hasil | Biologi perilaku, fisiologi kognitif |
| **`InstitutionalDesign`** | struktur normatif ↔ prosedur keputusan ↔ praktik terstabilkan | Institusi sosial |
| **`CustomAnchoring(name)`** | didaftarkan pengguna | Katalog terbuka |

CHL adalah eponim, **bukan** satu-satunya penjangkaran yang sah. CVE berlaku
dalam dua rezim: **CVE metodologis** (sebelum penjangkaran formal dalam
suatu domain) dan **CVE formal-terjangkar** (sesudahnya). Sebuah cog Teorema `[T]`
di bawah fondasi non-CHL (`CustomFoundation`) tanpa deklarasi
`FormalAnchoring` (`core/architecture/types.vr::FormalAnchoring`)
memicu [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` pada mode ketat, `Warning` selainnya; predikat
`check_anchoring_overextension` di
`crates/verum_kernel/src/arch_anti_pattern.rs`): artefak tersebut
secara diam-diam mewarisi semantik CHL yang tidak dipenuhinya.

Penjangkaran formal ini **tidak** menyatakan bahwa CVE hanya berlaku di tempat
CHL dapat diturunkan secara langsung. Prinsip CVE berlaku **sebelum**
dan **sesudah** membangun penjangkaran formal lengkap dalam suatu
domain. *Sebelum* — sebagai disiplin metodologis dengan
kriteria C/V/E spesifik-domain. *Sesudah* — sebagai teorema formal
tentang penutupan rangkap tiga, dengan jaminan invariansi rantai alat
yang analog dengan invariansi-Yoneda dalam matematika kategoris.
Membedakan kedua rezim ini sangat penting: paradigma CHL
tidak boleh diekstrapolasikan ke domain-domain yang di dalamnya
formalisasi terkait belum dibangun.

### 4.3 Terminasi audit melalui Purpose terdeklarasi {#purpose-disclosure}

Audit CVE yang naif tidak memiliki kriteria terminasi bawaan: setiap
inspeksi dapat mengungkap penyempurnaan baru, dan audit pun hanyut ke dalam
pemolesan tanpa akhir. Aturan penentuan (lengkapi / turunkan /
hapus; lihat [seven-configurations §10](./seven-configurations.md#deciding-rule))
menjawab *apa yang harus dilakukan terhadap artefak yang cacat* tetapi bukan *kapan
audit selesai*. Tanpa kriteria terminasi eksplisit,
audit berputar selamanya — setiap inspeksi menemukan suatu
penyempurnaan, artefak "membaik" tetapi tidak pernah ditutup sebagai
matang, dan sumber daya audit terbakar pada pemolesan abadi. Ini
merupakan bentuk pembusukan senyap: audit tampak berjalan,
padahal tidak pernah berakhir.

Audit ditutup secara relatif terhadap **tujuan terdeklarasi** dari setiap
artefak: peran yang untuknya ia dibangun, dengan ambang batas
eksplisit pada masing-masing dari ketiga sumbu. Deklarasi tersebut ditetapkan
**sebelum** pekerjaan dimulai:

- **tingkat sumbu C** mana yang memadai (saksi konstruktif
  penuh / skema konstruksi dengan parameter bertipe /
  implementasi referensi dalam domain terbatas);
- **kedalaman sumbu V** mana yang disyaratkan (verifikasi formal
  penuh / pemeriksaan tipe ditambah rangkaian pengujian dengan cakupan
  yang dinyatakan / kelulusan sertifikasi bernama);
- **bentuk sumbu E** mana yang harus dicapai (kesiapan struktural
  untuk penerapan di lingkungan mana pun dari kelas yang
  dideklarasikan / kesiapan di satu lingkungan spesifik / representasi
  funktorial dalam satu kategori).

Rekaman `Purpose` dan enum ambang batas di sisi Verum
(`CveThresholdK`, `CveThresholdV`, `CveThresholdE`) di
`core/architecture/types.vr` (dicerminkan di
`crates/verum_kernel/src/arch.rs`) merinci tingkat-tingkat per sumbu:

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Ketika konfigurasi memenuhi ambang batas, audit ditutup —
**tidak ada tindakan lebih lanjut yang diambil**, artefak tersebut sahih untuk
peran terdeklarasinya. Tanpa tujuan terdeklarasi,
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(predikat `check_boundless_audit` di
`crates/verum_kernel/src/arch_anti_pattern.rs`) aktif pada tingkat keparahan `Error`
pada setiap cog `strict: true`: audit berubah menjadi kritik abadi
alih-alih prosedur yang berujung pada terminasi.

Terminasi melalui tujuan terdeklarasi bukanlah pelonggaran
ketelitian — ini adalah pembedaan penopang utama antara **audit
bertujuan** dan **pemolesan tak berujung** yang, bagi sistem
Turing-complete, dilarang oleh teorema Rice dan, bagi model terlatih,
dilarang oleh opasitas alami dari bobot berdimensi tinggi.

#### Empat fungsi setiap putaran audit {#four-functions-of-every-audit-round}

Setiap putaran audit yang lengkap menjalankan empat fungsi yang berbeda secara operasional:

1. **Membedakan** — menentukan pada sumbu mana artefak
   telah tertutup dan pada sumbu mana ia belum.
2. **Mengarahkan tujuan** — membandingkan konfigurasi teramati terhadap
   ambang batas yang dideklarasikan.
3. **Menerjemahkan** — mengubah cacat yang teramati menjadi salah satu dari
   tiga tindakan penentuan:
   [lengkapi, turunkan, hapus](./seven-configurations.md#deciding-rule).
4. **Mengakhiri** — mengeluarkan putusan "audit selesai" atau "putaran lain
   diperlukan" berdasarkan perbandingan tersebut.

Tiga fungsi pertama beroperasi di setiap putaran; fungsi keempat menentukan
apakah ada putaran berikutnya. Tanpa fungsi pengakhiran eksplisit,
ketiga fungsi pertama berputar sia-sia. Audit CVE yang tidak
sampai pada kesimpulan "selesai" atau "belum selesai, tindakan berikut
diperlukan" bukanlah audit melainkan **kritik abadi**.

#### Resolusi keempat — pertahankan tanpa perubahan {#the-fourth-resolution-preserve-unchanged}

Aturan penentuan (yang dicerminkan dalam
[tujuh konfigurasi](./seven-configurations.md#deciding-rule))
menerapkan ketiga tindakan ketika konfigurasi **gagal mencapai**
ambang batas yang dideklarasikan. Ketika konfigurasi **berhasil mencapainya**,
tidak satu pun dari ketiga tindakan tersebut diterapkan: artefak
dipertahankan dalam bentuknya saat ini, dan audit ditutup. Resolusi
keempat ini — **pemertahanan tanpa perubahan** — adalah hasil
normal dari audit yang berhasil; ia tidak dicantumkan sebagai
tindakan terpisah karena merupakan *ketidakberlakuan* dari ketiga tindakan
tersebut, bukan alternatif keempat.

### 4.4 Stabilitas di bawah evolusi perkakas {#tool-stability}

CVE bertahan melintasi generasi perubahan perkakas melalui tiga
pengaman yang saling tumpang tindih:

1. **Invariansi alat per sumbu.**
   - **Sumbu C** tidak terikat pada paradigma konstruktif tertentu
     mana pun. BHK, teori tipe Martin-Löf, teori tipe kubikal,
     maupun paradigma konstruktif masa depan mana pun — semuanya memenuhi
     persyaratan saksi konstruktif eksplisit.
   - **Sumbu V** tidak terikat pada sistem verifikasi
     tertentu. Lean, Coq, Agda, Isabelle, kerangka pengujian,
     prosedur sertifikasi, atau penerusnya semuanya
     menghadirkan keterperiksaan secara mekanis.
   - **Sumbu E** tidak terikat pada model komputasional
     tertentu. Mesin Turing, kalkulus lambda, program terstruktur
     monadik, komputasi homotopis, arsitektur saraf,
     protokol yang dapat diterapkan, undang-undang — masing-masing
     menyediakan representasi yang dapat dieksekusi di domainnya.

   Ketika rantai alat berubah, CVE **menjangkar ulang** dirinya ke
   instrumen yang baru. Prinsip arsitekturalnya tidak terikat pada
   implementasi tertentu.

2. **Invariansi-Yoneda dari definisi universal.** Konsep yang
   didefinisikan melalui properti universal tertransportasi secara kanonis
   antar kategori — inilah pengaman kedua. Penggantian nama
   aparatus kategoris tidak menghilangkan makna dari
   karakterisasi universal.

3. **Asuransi-meta stratifikasi.** Pada CVE-L1 (meta-bahasa),
   setiap ruang sistem formal yang cukup kaya untuk mengkodekan
   aritmetika rekursif primitif terstratifikasi menurut kekuatan
   formalisasi: sistem efektif, fondasi dengan kelengkapan
   memadai, pengklasifikasi, pengklasifikasi maksimal, serta kelas
   absolut hipotetis. Teorema no-go yang ada
   (Gödel, Tarski, Lawvere beserta generalisasinya)
   menunjukkan: kelas absolut teratas adalah kosong.
   Invariansi stratum ini bertahan terhadap perubahan dalam formalisme
   konkret — hanya sistem di dalam satu stratum saja yang berubah.

Efek gabungan dari ketiga pengaman ini adalah bahwa korpus
yang dibangun tertutup-CVE bertahan melintasi generasi perubahan rantai alat
tanpa kehilangan isi. Korpus yang **tidak** dibangun tertutup-CVE
tidak bertahan menghadapi evolusi instrumental; korpus yang dibangun tertutup-CVE
akan bertahan. Inilah alasan penopang utama untuk memilih CVE sebagai
prinsip arsitektural.

## 5. CVE dan tujuh lapisan {#5-cve-and-the-seven-layers}

CVE bersifat berlapis. Ketiga pertanyaan yang sama menghasilkan jawaban berbeda
ketika ditanyakan pada tingkat *objek* dibandingkan tingkat *meta* dibandingkan tingkat
*meta-meta*. Verum menggunakan stratifikasi tujuh lapisan:

| Lapisan | Subjek | Contoh penanya |
|---|---|---|
| **L0** | Objek — kode, nilai, pernyataan teorema | "Apakah `add(2, 3) = 5` itu C-V-E?" |
| **L1** | Bukti — term pembuktian atau sertifikat | "Apakah bukti dari `add(2, 3) = 5` itu C-V-E?" |
| **L2** | Metode pembuktian — taktik / strategi / mesin verifikasi | "Apakah *taktik* yang digunakan itu C-V-E?" |
| **L3** | Fondasi metode pembuktian — meta-teori | "Apakah ZFC + 2-inacc itu C-V-E?" |
| **L4** | Bentuk arsitektural yang membawa bukti | "Apakah `Shape` milik cog itu C-V-E?" |
| **L5** | Komunikasi bukti kepada pembaca | "Apakah laporan audit itu C-V-E?" |
| **L6** | Kerangka itu sendiri — CVE diterapkan pada CVE | "Apakah CVE itu C-V-E?" |

Setiap gerbang audit menargetkan lapisan tertentu, dan `verum audit --bundle`
mencatat hasil eksekusi gerbang terkini di bawah ID eksekusi baru
(`l4_load_bearing: false`, `proof_status: "no_bound_proof_evidence"`).
Menunaikan kewajiban pada lapisan tertentu memerlukan bukti
yang tepat untuk lapisan tersebut alih-alih menyimpulkannya dari ringkasan
bundel.

Pembahasan lengkapnya ada di [Tujuh lapisan](./seven-layers.md). Pembahasan
pendamping mengenai **larangan register L6** — jebakan anti-filosofis
spesifik yang dilarang L6 — ada di
[Kebersihan artikulasi](./articulation-hygiene.md).

## 6. Mengapa hal ini penting dalam tinjauan kode {#6-why-this-matters-in-code-review}

Misalkan Anda sedang meninjau sebuah PR. PR tersebut menambahkan fungsi yang memanggil
ke dalam modul bertanda `Lifecycle.Hypothesis(ConfidenceLevel.High)`.
Peninjau mengajukan tiga pertanyaan CVE:

- C: apakah hipotesis tersebut memiliki konstruktor? — biasanya tidak, itulah yang
  menjadikannya sebuah hipotesis.
- V: apakah ada pemeriksaannya? — biasanya tidak.
- E: apakah ia dieksekusi? — biasanya tidak.

Oleh karena itu, PR tersebut merujuk `[H]` dari konteks yang diklaim oleh tipe
fungsi setidaknya bertingkat `[C]`.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) milik ATS-V
mengenali pola ini secara statis dan menolak build. Peninjau
tidak perlu *mengingat* bahwa `Hypothesis` berada di bawah
`Conditional` dalam poset siklus hidup; fase arsitektural
menanganinya secara otomatis.

Inilah manfaat praktis dari CVE: setiap pertanyaan tinjauan kode
yang sebelumnya membutuhkan pengetahuan kesukuan menjadi diagnostik RFC yang
stabil dengan satu nama kanonis.

## 7. CVE tidak terbatas pada Verum {#7-cve-is-not-verum-specific}

Ketiga sumbu C / V / E adalah sebuah *meta-disiplin*. Mereka berlaku untuk:

- **Matematika** — bukti konstruktif atas teorema klasik
  bersifat C-positif; bukti eksistensi non-konstruktif bersifat C-tidak-ada.
- **Rekayasa perangkat lunak** — komentar "TODO" bersifat C-tidak-ada /
  V-tidak-ada / E-tidak-ada (`[I]` kanonis); pengujian properti yang
  lolos pada 1000 masukan acak bersifat C-parsial / V-parsial / E-positif.
- **Dokumentasi** — postulat yang diterima dengan dukungan rujukan
  eksternal bersifat C-ada / V-eksternal / E-ada (`[P]` kanonis).
- **Desain arsitektural** — diagram gambar tangan bersifat C-parsial /
  V-tidak-ada / E-tidak-ada; anotasi `Shape` ATS-V bersifat C-positif /
  V-positif (pemeriksa arsitektural adalah prosedur keputusannya) /
  E-trivial (definisi tidak dieksekusi).

Kontribusi Verum bukanlah kerangkanya — kerangka ini lebih tua
daripada Verum — melainkan *mekanisasi* kerangka tersebut: status
CVE setiap artefak dihitung oleh kompilator, ditampilkan oleh
perkakas, dan menjadi penopang utama dalam pemeriksaan arsitektural.

### 7.1 Batas silsilah {#lineage-boundary}

CVE Verum mewarisi lima jalur formal dari **tradisi
matematis-rekayasa Barat** dalam fondasi dan perancangan
sistem — jalur di mana CHL (lihat §4.2 di atas) paling berkembang
dan disiplin rekayasa mencapai tingkat standar
internasional dengan perancangan kontraktual yang eksplisit.

| Silsilah | Sumbu yang dicakup | Kontribusi |
|---|---|---|
| **Program Hilbert** | V | menuntut verifiabilitas lengkap matematika melalui reduksi ke himpunan aturan formal berhingga; digugat oleh ketaklengkapan Gödel, namun kontribusi metodologisnya — verifikasi eksplisit — menjadi standar setiap sistem formal yang matang |
| **Konstruktivisme Brouwer–Bishop** | C | menuntut saksi konstruktif untuk setiap klaim eksistensial; CVE mewarisi keutamaan kesaksian konstruktif tetapi tidak mewajibkannya secara eksklusif (langkah klasik dapat diterima dengan penandaan status eksplisit) |
| **Korespondensi Curry–Howard** | C ↔ V | contoh sistematis pertama dari penutupan dua-sumbu; fondasi sistem bertipe dependen (Idris, Lean 4, Agda) |
| **Semantik kategoris Lawvere** | V ↔ E | jembatan kedua: setiap sistem logika memiliki semantik kategoris; penggunaan sistematis aparatus kategoris untuk representasi yang dapat dieksekusi |
| **Fondasi univalen (Voevodsky)** | C ↔ V ↔ E | penutupan rangkap tiga sistematis pertama dalam teori tipe homotopi; aksioma univalensi menjamin kompatibilitas struktural ketiga register dalam konteks univalen |

CVE juga mewarisi program-program rekayasa: **Hoare** (semantik
program formal, kontrak, invarian — C dan V dalam perangkat lunak);
**bahasa pola Alexander** (realisasi proto-formal dari
ketiga sumbu dalam arsitektur); **rekayasa sistem**
(ISO/IEC/IEEE 15288, model-V, perancangan berbasis kontrak — tiga
sumbu pada tingkat sistem besar); **bukti keamanan
kriptografis** (model adversari, bukti formal, audit implementasi —
tiga sumbu dalam kriptografi). CVE adalah generalisasi
sistematis dari semua program ini — suatu hukum yang mewarisi
praktik terbaik disiplin formal dan rekayasa, bukan suatu
doktrin dan bukan suatu sikap filosofis.

Pilihan silsilah matematis-rekayasa Barat **bukanlah
netral**: itu adalah jalur di mana CHL telah mengkristal dalam
bentuk modern dan disiplin rekayasa telah mencapai tingkat
standar internasional dengan perancangan kontraktual yang eksplisit.
Silsilah tersebut adalah sebuah *konstatasi atas kesiapan formal saat ini*,
bukan sebuah preferensi.

Tradisi paralel dalam kerja pengetahuan yang ketat ada dalam konteks
budaya-formal lain dan tetap menjadi arah yang terbuka:

- **Logika India klasik (Nyāya)** — teori inferensi formal
  melalui silogistik lima-anggota, tipologi sistematis
  kesalahan penalaran, serta *pramāṇa* (kriteria kognisi
  yang sahih).
- **Metodologi Islam abad pertengahan (kalām, uṣūl al-fiqh)** —
  karya fondasi sistematis, hierarki sumber, prosedur
  terformalkan untuk menyelaraskan preseden; taksonomi status yang
  matang sejajar dengan skema tujuh simbol.
- **Kodifikasi hukum Tiongkok** — kitab undang-undang sistemik Tang/Song/Ming/Qing
  dengan prosedur penerapan eksplisit, disiplin
  preseden, serta protokol meta-administratif terintegrasi.
- **Analisis konseptual Buddhis** — tetralema Mādhyamika sebagai
  prosedur sanggahan formal, taksonomi dharma abhidharma,
  epistemologi Dignāga–Dharmakīrti.
- **Silogistik Kuno dan Helenistik** — logika Peripatetik /
  Stoik yang diteruskan melalui para komentator Arab dan Latin;
  sebagian terserap ke dalam jalur Barat dan sebagian
  terjaga sebagai silsilah paralel.

Tradisi-tradisi ini **tidak** dikutip sebagai penjangkaran fondasional
karena korespondensi formalnya dengan sumbu K/V/E
memerlukan kerja sistematis independen yang belum diselesaikan dalam
dokumentasi ini. Membangun korespondensi semacam itu adalah arah
riset yang terbuka; CVE tidak mengklaim keunikan Barat, dan
penjangkaran paralel (sesuai §4.2) disambut baik seiring matangnya
formalisasi mereka.

## 8. Cara membaca basis kode yang diklasifikasikan-CVE {#8-how-to-read-a-cve-classified-codebase}

Setiap cog Verum mendeklarasikan `Shape.lifecycle` miliknya sebagai salah satu dari
[tujuh glif kanonis](./seven-symbols.md). Sekilas melihat
`@arch_module(lifecycle: …)` memberi tahu Anda status CVE cog tersebut pada
satu lapisan (L4 — bentuk arsitektural). Untuk mendapatkan gambaran
tujuh lapisan yang lengkap, periksa setiap kewajiban beserta buktinya. Perintah
`verum audit --bundle` menjalankan gerbang yang dikonfigurasi dan mencatat hasil
eksekusi saat ini. Perintah ini tidak menetapkan bukti tujuh lapisan: `l4_load_bearing` bernilai false,
dan berkas per-gerbang warisan tidak diimpor sebagai bukti terikat. Lihat
[protokol audit](../audit-protocol.md) dan
[pemutaran ulang native](../../tooling/native-proof-replay.md).

## 9. CVE dalam tiga kalimat {#9-cve-in-three-sentences}

Jika halaman ini terlalu panjang, berikut intinya:

> Sebuah klaim adalah nyata sejauh ia bersifat **konstruktif**
> (seseorang dapat menghasilkan saksi), **dapat diverifikasi** (sebuah prosedur
> memutuskan saksi tersebut), dan **dapat dieksekusi** (saksi tersebut tereduksi menjadi
> kode yang dapat dijalankan). Setiap artefak Verum membawa salah satu dari tujuh
> status CVE kanonis, ditampilkan sebagai glif dan ditegakkan di seluruh
> pemeriksaan arsitektural. Kerangka CVE diterapkan secara rekursif
> pada dirinya sendiri — ia bertahan saat diklasifikasikan oleh dirinya sendiri, yang
> merupakan properti yang menjadikannya layak sebagai fondasi alih-alih
> sekadar konvensi.

Untuk mekanika teknisnya lihat
[three-axes](./three-axes.md), [seven-configurations](./seven-configurations.md),
[seven-symbols](./seven-symbols.md), [seven-layers](./seven-layers.md),
[articulation-hygiene](./articulation-hygiene.md). Untuk cara
CVE terhubung ke dalam primitif `Lifecycle` ATS-V lihat
[primitives/lifecycle](../primitives/lifecycle.md).
