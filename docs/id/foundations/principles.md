---
sidebar_position: 1
title: "Prinsip Rekayasa"
description: "Prinsip rekayasa yang membentuk setiap keputusan di Verum — bayar sesuai pemakaian, kejujuran semantik, ketertutupan tiga sumbu, tanpa runtime tersembunyi, dan prinsip yang memungkinkan satu sumber tunggal menjangkau firmware mikrokontroler hingga korpus teorema terverifikasi."
locale: "id"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/id/docs/foundations/principles"
---

# Prinsip Rekayasa {#engineering-principles}

Verum adalah bahasa sistem serbaguna yang sangat ekspresif.
Prinsip-prinsipnya dinyatakan sebagai **batasan** — hukum rekayasa
yang menarik garis tegas dan memiliki konsekuensi konkret pada tata bahasa,
sistem tipe, model memori, runtime, dan rantai perkakas.
Tak satu pun darinya merupakan preferensi gaya. Masing-masing adalah hal yang membuat
bahasa ini mampu menskala melintasi firmware tertanam, kode aplikasi,
rekayasa kebenaran, dan matematika murni — semuanya dari
sumber yang sama.

Prinsip-prinsip ini saling berkomposisi. Menghapus salah satunya mengubah
bahasa ini; melemahkan salah satunya menggeser audiensnya. Prinsip-prinsip tersebut
dinyatakan di sini sesuai urutan saat pembaca menemuinya ketika
menulis kode.

## Mulai cepat {#quick-start}

Jalankan modul kecil yang menempatkan prinsip inti Verum — tipe semantik, invarian penyempurnaan, dan peminjaman tanpa keajaiban — secara berdampingan:

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Bayar hanya untuk apa yang Anda gunakan {#1-pay-only-for-what-you-use}

Disiplin biaya yang mendefinisikan bahasa sistem adalah *berapa
biaya konstruksi ini ketika saya tidak menggunakannya?* Jawaban Verum adalah
**nol, secara konstruksi, di setiap lapisan**.

- Fungsi tanpa anotasi menjalankan kode mesin yang sama dengan yang
  dijalankan fungsi C / Rust / Zig yang setara. Tidak ada
  pemeriksaan runtime tersembunyi, tidak ada alokasi bayangan, tidak ada mekanisme
  pengecualian implisit, tidak ada jeda pengumpul sampah (garbage collector).
- Tipe penyempurnaan dikompilasi menjadi kewajiban waktu kompilasi dan
  dihapus saat runtime. Runtime hanya melihat tipe dasar telanjangnya.
- Deklarasi kapabilitas dikompilasi menjadi disiplin pemeriksa tipe
  dan dihapus saat runtime. Biner tidak membawa metadata
  arsitektural kecuali Anda secara eksplisit memilih mengaktifkannya.
- Klausa `using [Logger]` diselesaikan melalui pengetikan DI waktu
  kompilasi; biaya runtime-nya adalah satu pencarian penyedia, dalam
  orde nanodetik.
- Sertifikat bukti adalah artefak waktu kompilasi;
  runtime tidak pernah melihatnya. Mempromosikan dari `@verify(formal)` ke
  `@verify(certified)` mengubah biaya build, bukan biaya
  biner.

Disiplin ini **menopang penggunaan sistem tertanam**. Biner
mikrokontroler yang dibangun dengan Verum tidak membawa runtime yang
tidak ditulis oleh pengembang. Build freestanding / `no_std` (dipilih melalui
konfigurasi profil target dan `@cfg(feature = "no_std")`, atau
`@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` di dalam `core/`)
memangkas runtime host; yang tersisa hanyalah apa yang diimpor oleh
pengembang. Disiplin yang sama menskala ke atas: aplikasi yang berjalan lama
yang dibangun pada `@verify(formal)` menghasilkan biner yang tidak dapat
dibedakan ukuran dan bentuknya dari aplikasi yang sama yang
dibangun pada `@verify(runtime)` — pekerjaan verifikasi berlangsung pada
waktu build dan terhapus.

**Anti-pola:** Bahasa yang menyelundupkan biaya runtime ke dalam fitur
"aman secara default". Fitur "gratis" yang biayanya muncul
saat biner dijalankan tidaklah gratis. Verum menolak fitur yang
tidak dapat dibuktikan berbiaya nol kecuali dipanggil secara eksplisit.

**Konsekuensi:** Tiga tingkat referensi Verum, tangga
verifikasi, permukaan anotasi arsitektur-sebagai-tipe, dan
sistem konteks semuanya dirancang secara eksplisit agar tingkat yang tidak
digunakan tidak berbiaya apa pun. Kompilator tidak dapat menerima fitur yang
biaya runtime-nya tidak dapat dikendalikan per titik penggunaan.

## 2. Kejujuran semantik {#2-semantic-honesty}

Nama tipe mendeskripsikan **makna**, bukan **implementasi**. Sebuah daftar
adalah `List`. Teks adalah `Text`. Sebuah peta adalah `Map`. Nilai
yang dialokasikan di heap adalah `Heap`. Nilai bersama yang dihitung referensinya adalah
`Shared`. Tak satu pun dari nama-nama ini membocorkan strategi
implementasi.

Disiplin ini mengakar dalam:

- `List<T>` adalah sebuah daftar — pemanggil bergantung pada semantik pengindeksan
  terurut dan iterasi alih-alih tata letak penyimpanan tetap.
- `Map<K, V>` adalah sebuah peta — strategi hashing atau penopang pohon tetap berada
  di balik permukaan publik yang sama.
- `Heap<T>` berarti "nilai ini hidup di heap". Jika pengoptimal
  dapat membuktikan alokasi heap tidak diperlukan, pengoptimal mengeliminasinya.
- `Shared<T>` berarti "nilai ini memiliki kepemilikan bersama". Mekanika
  penghitungan referensi bukan bagian dari kosakata
  pengguna.

**Anti-pola:** `Vec` (vektor — pilihan implementasi
spesifik). `String` (buffer byte UTF-8 spesifik). `HashMap` (strategi
hash spesifik). `Box` (nama spesifik untuk
alokasi heap yang tidak menggeneralisasi ke pola alokasi-tunggal
sistem tertanam atau konteks berbasis arena).

**Konsekuensi:** Pustaka standar Verum *dapat ditukar* berdasarkan
implementasinya. Target di mana alokasi heap dilarang dapat
menyediakan `List` berpenopang arena dan kode pengguna tidak
berubah. Target di mana hash map terlalu mahal dapat menyediakan
`Map` berpenopang B-tree tanpa perubahan kode sumber. Pengguna yang mengimpor
`core.collections.{List, Map}` dan `core.text.Text` (atau menggunakan
ekspor ulang di `core.prelude`) menulis kode yang berjalan di target mana pun
yang didukung pustaka standar.

## 3. Ketertutupan tiga sumbu — C / V / E {#3-three-axis-closure-c-v-e}

Setiap klaim yang layak dibuat layak ditanyakan tiga pertanyaan:

- **Konstruktif (C) — apakah ada saksi?** Dapatkah seseorang menyerahkan
  kepada Anda suatu instans dari hal yang diklaim (sebuah nilai, sebuah term
  bukti, sebuah penghuni tipe)?
- **Terverifikasi (V) — apakah ada pemeriksaan?** Apakah ada prosedur
  efektif yang, jika diberi kandidat saksi, memutuskan apakah ia
  memenuhi klaim?
- **Dapat dieksekusi (E) — apakah ia berjalan?** Apakah saksi tersebut tereduksi menjadi
  kode yang dapat dijalankan pada mesin target?

Ketiga sumbu tersebut bersifat *independen*. Kombinasi yang berbeda
menghasilkan status yang berbeda secara kualitatif. Taksonomi siklus hidup
Verum menggunakan ketiga sumbu untuk mengklasifikasikan setiap artefak ke dalam
tujuh simbol epistemik kanonis — Teorema (`[T]`), Definisi (`[D]`),
Kondisional (`[C]`), Postulat (`[P]`), Hipotesis (`[H]`),
Interpretasi (`[I]`), dan Ditarik (`[✗]`) — yang direpresentasikan dalam
`core.architecture.types.Lifecycle` bersama varian perencanaan dan
pengusangan warisan (`Plan` dan `Obsolete`). Status adalah bagian
dari antarmuka artefak yang dapat diamati secara eksternal, dimunculkan melalui
gerbang audit dan sistem tipe, tidak pernah diturunkan menjadi sekadar komentar.

Inilah **siklus hidup operasional** setiap klaim:

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Sebuah Teorema `[T]` tidak dapat bertumpu pada Hipotesis `[H]`. Kompilator
menelusuri graf sitasi dan menolak regresi. Mempromosikan sebuah
status adalah tindakan rekayasa yang eksplisit.

Disiplin tiga sumbu ini *bukan* eksklusif milik Verum. Ini adalah
pola universal yang mengorganisasi:

- Matematika (bukti konstruktif bernilai C-positif; bukti
  eksistensi non-konstruktif bernilai C-absen).
- Rekayasa perangkat lunak (komentar TODO bernilai C-absen; pengujian
  properti yang menguji sampel masukan bernilai C-parsial / V-parsial /
  E-positif).
- Dokumentasi (sitasi ke sumber eksternal bernilai
  C-eksternal / V-eksternal / E-trivial).
- Arsitektur (diagram yang digambar tangan bernilai C-parsial / V-absen /
  E-absen; anotasi `@arch_module(...)` bertipe bernilai
  C-positif / V-positif / E-trivial).

Kontribusi Verum adalah *mekanisasi* disiplin tersebut:
status C/V/E setiap artefak dihitung oleh kompilator,
dimunculkan oleh perkakas, dan menjadi penopang utama dalam gerbang audit.
**Lihat [Arsitektur-sebagai-Tipe → Ikhtisar
CVE](/id/docs/architecture-types/cve).**

## 4. Verifikasi adalah spektrum {#4-verification-is-a-spectrum}

Bahasa yang menuntut bukti di mana-mana mematok biaya di luar jangkauan
ruang rekayasa sistem. Bahasa yang tidak menerima bukti di mana pun
mematok biaya di luar jangkauan ruang kritis-keselamatan. Verum
menerima kedua ujung dan setiap tingkat di antaranya, diindeks oleh ordinal
monoton ketat sehingga kekuatan setiap tingkat dapat dibandingkan.

Tangga verifikasi membentang dari asersi runtime (`runtime`)
dan pemeriksaan tingkat tipe statis (`static`) hingga verifikasi formal
otomatis (`fast`, `formal`, `thorough`, `reliable`,
`complexity_typed`), taktik yang disediakan pengguna dan bukti yang diperiksa
kernel (`proof`), kesepakatan multi-backend yang divalidasi silang dengan
ekspor sertifikat (`certified`), koherensi operasional di bawah
jembatan dua arah (`coherent`, `coherent_static`,
`coherent_runtime`), dan sintesis program (`synthesize`). Setiap
tingkat **setidaknya sekuat** setiap tingkat yang lebih lemah — mempromosikan
suatu fungsi tidak pernah melemahkan jaminan.

Disiplin ini berlaku per fungsi, per modul, atau per proyek. Sebuah
prototipe dimulai di `runtime`. Fitur yang digabungkan naik ke
`static` atau `formal`. Fungsi kritis-keselamatan naik ke
`certified`. Teorema yang sentral bagi kisah kebenaran proyek
naik ke `proof` atau `coherent`. Setiap promosi adalah satu
perubahan atribut; badan fungsinya tidak berpindah.

**Anti-pola:** Pembedaan biner "terverifikasi" atau "tidak terverifikasi".
Fungsi yang "tidak dapat dikompilasi dalam mode terverifikasi"
karena verifikasi merupakan kasus penggunaan utama bahasa tersebut.
Verum tidak memiliki mode terverifikasi — verifikasi bersifat opt-in per titik
pemanggilan, dan kode biasa tidak membayar biaya verifikasi formal kecuali
ia memintanya.

**Konsekuensi:** Verum nyaman berperan sebagai bahasa implementasi
untuk bootloader mikrokontroler (nol verifikasi formal),
penangan jaringan (tipe penyempurnaan pada parser),
primitif kriptografi (`@verify(formal)` pada
properti waktu-konstan), buku besar pembayaran
(`@verify(certified)` pada invarian entri-ganda), dan korpus
teorema riset (`@verify(proof)` di seluruh
modul) — *dalam proyek yang sama*. **Lihat [Verifikasi →
verifikasi bertahap](/id/docs/verification/gradual-verification).**

## 5. Tanpa state tersembunyi, tanpa dependensi tersembunyi {#5-no-hidden-state-no-hidden-dependencies}

Setiap dependensi bersifat **eksplisit**. Fungsi yang membutuhkan
`Database` mendeklarasikan `using [Database]`. Fungsi yang membutuhkan
`Logger` mendeklarasikan `using [Logger]`. Fungsi yang membutuhkan
waktu saat ini mendeklarasikan `using [Clock]`. Pemanggil menyediakan penyedia
yang cocok melalui pernyataan `provide` (seperti
`provide Database = prod;` atau `provide Logger = sink in { ... }`);
tidak ada yang disuntikkan secara implisit.

Tata bahasa `using [...]` yang sama menggerakkan **DI runtime** dan
**meta waktu kompilasi**:

- Runtime (`core.context.standard`): `Database`, `Logger`,
  `Clock`, `FileSystem`, `Config`, `Metrics`, `Auth`, `Cache`,
  `Tracer` — penyedia dirangkai secara eksplisit melalui `provide`.
- Waktu kompilasi (`core.meta.contexts`): `TypeInfo`, `AstAccess`,
  `CodeSearch`, `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`,
  `CompileDiag`, `StageInfo` — kapabilitas yang disediakan kompilator
  yang dideklarasikan di titik pemanggilan metapemrograman.

Satu disiplin pencarian, satu model biaya. Biaya runtime adalah
pencarian penyedia (nanodetik); biaya waktu kompilasi adalah nol.
Tidak ada thread-local, tidak ada state ambien, tidak ada singleton
global, tidak ada variabel lingkungan yang dibaca secara implisit oleh
pustaka standar.

**Anti-pola:** Global tersembunyi (pemeriksaan "jika `LOG_LEVEL` disetel..."
di dalam logger), pustaka standar yang di-monkey-patch (pengujian yang
diam-diam menulis ulang jam sistem), pengecualian implisit
(melempar pengecualian mengubah tanda tangan fungsi tanpa mengubah
deklarasinya). Verum menolak masing-masing hal ini — setiap properti
komputasional yang dimiliki fungsi dilacak pada waktu kompilasi, dan setiap
dependensi menjadi bagian dari tanda tangannya.

**Konsekuensi:** Pemfaktoran ulang bersifat mekanis. Memindahkan fungsi ke
konteks berbeda merupakan pertanyaan mengenai penyedia mana yang diekspos oleh konteks baru;
tanda tangan fungsi memberi tahu Anda apakah perpindahan tersebut
diizinkan. Pengujian bersifat mekanis: pengujian merangkai
penyedia yang diinginkannya. Tidak ada pustaka standar "mode-uji" — setiap
target dibangun dengan pustaka standar yang sama.

## 6. Arsitektur adalah tipe {#6-architecture-is-a-type}

Maksud arsitektural — *apa yang boleh dilakukan modul ini, pada apa ia
bergantung, invarian apa yang ia pertahankan, pada tahap kematangan apa ia
berada, fondasi metateoretis apa yang menopangnya* — adalah anotasi bertipe yang ditegakkan kompilator. Delapan
primitif (Capability, Boundary, Composition, Lifecycle,
Foundation, Tier, Stratum, Shape) mencakup kosakatanya; anotasi
`@arch_module(...)` membawa tipe arsitektural penuh milik
sebuah cog.

Eskalasi kapabilitas, pelanggaran batas, regresi siklus hidup,
pergeseran fondasi, pencampuran tingkat, pencampuran register, putusnya asosiatifitas
komposisi, regresi sitasi transitif — masing-masing adalah
diagnostik stabil yang dipancarkan saat waktu build, dengan kode galat
stabil yang bertahan melewati penulisan ulang prosa. Diagnostik adalah keluaran
terstruktur yang dapat dikonsumsi oleh perkakas hilir.

Ini adalah prinsip yang membuat Verum menskala ke **sistem
terfederasi** tanpa kehilangan disiplin yang membuatnya bekerja pada satu
chip tertanam tunggal. Federasi layanan, masing-masing dengan
invarian batas dan permukaan kapabilitasnya sendiri, adalah sebuah
tipe arsitektural yang divalidasi kompilator di seluruh proyek. Pergeseran
pada anotasi layanan mana pun muncul sebagai diagnostik, bukan sebagai
insiden produksi.

**Anti-pola:** Arsitektur-melalui-diagram. Diagram bergeser dari
kode; kode adalah sumber kebenaran, dan diagram mendokumentasikan keadaan
historis. Verum meruntuhkan celah diagram-vs-kode dengan
menjadikan diagram sebuah anotasi bertipe: hanya ada satu sumber
kebenaran, dan ia diperiksa.

**Konsekuensi:** Peninjauan kode atas perubahan arsitektural menjadi
peninjauan diff anotasi tunggal. Kompilator melakukan
penelusuran graf. Kronik audit mencatat perubahannya. **Lihat
[Arsitektur-sebagai-Tipe](/id/docs/architecture-types).**

## 7. Basis tepercaya cukup kecil untuk dibaca sekali duduk {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

Kisah kebenaran Verum *bukanlah* "pemverifikasi otomatis mengatakannya demikian,
percayalah pada kami". Basis tepercaya bersifat **eksplisit, berlapis, dan
dapat diaudit**:

- Kernel bootstrap bersumber Verum yang dapat dibaca langsung — aturan
  inferensi minimal, diorganisasi sebagai satu berkas per aturan, ditambah
  perancah konteks, penilaian, dan keabsahan (soundness) pendukung. Peninjau
  dapat membacanya dari awal hingga akhir tanpa dependensi eksternal.
- Pemeriksa bukti basis tepercaya minimal, yang melakukan pencocokan aturan
  langsung dengan substitusi eksplisit. Peninjau dapat membaca
  ini dari awal hingga akhir juga.
- Registri audit yang mengurai jejak metateoretis setiap aturan
  kernel — aksioma teori himpunan mana yang
  menopangnya, semesta Grothendieck mana yang dibutuhkannya, sitasi
  eksternal apa yang diterimanya.

Kernel algoritmik kedua — normalisasi-melalui-evaluasi (normalisation-by-evaluation),
yang berbeda secara struktural dari yang pertama — berjalan secara paralel.
Pengujian diferensial menggagalkan audit tepat pada saat keduanya
tidak sepakat pada sertifikat apa pun. Fuzzing mutasi memperluas
pemeriksaan diferensial ke sertifikat berbentuk sembarang yang tidak tercakup
daftar kanonis. Pin kelangsungan sintetis yang selalu-menerima
menjaga pemeriksaan diferensial tetap non-hampa.

Setiap sitasi eksternal didaftarkan dengan rangkap tiga terstruktur
(nama kerangka kerja, jalur lemma, string sitasi). Mengutip aksioma
yang tidak terdaftar merupakan galat kompilasi. Batas kepercayaan dapat
*dihitung satu per satu*: `verum audit --framework-axioms` mendaftar setiap
asumsi eksternal yang diandalkan proyek.

**Anti-pola:** Basis tepercaya yang terlalu besar untuk dibaca dalam satu
kali duduk. Batas "kami mempercayai LLVM" yang didokumentasikan tetapi tidak
dihitung satu per satu. Sistem pembuktian yang aksioma sitasinya menjadi tak terlihat
karena menjadi bagian dari prelude pustaka standar. Verum
menolak masing-masing — batas kepercayaan adalah apa yang dapat diaudit peninjau,
dan audit mensyaratkan enumerasi.

**Konsekuensi:** Menambahkan aksioma kerangka kerja baru adalah keputusan
rekayasa penopang yang terlihat dalam kronik audit. Menghapus
aksioma yang disitasi merupakan pengurangan basis kepercayaan yang terukur. Mempromosikan
aturan diterima-dengan-IOU menjadi dilepaskan-oleh-kerangka-kerja merupakan
peningkatan yang konkret dan dapat diatribusikan. **Lihat [Arsitektur →
kernel tepercaya](/id/docs/architecture/trusted-kernel).**

## 8. Sumber tunggal, tanpa percabangan antar dialek {#8-single-source-no-fork-between-dialects}

Kode sumber proyek Verum dikompilasi untuk interpreter, target AOT,
target GPU, target tertanam, audit verifikasi,
ekspor bukti, dan ekstraksi program — semuanya dari
berkas `.vr` yang sama. Tidak ada "dialek riset" vs
"dialek produksi", tidak ada "mode terperiksa" vs "mode tak terperiksa", tidak ada
"mode ketat" yang menonaktifkan separuh bahasa.

Profil mempersempit apa yang dipancarkan rantai perkakas (profil tertanam
menghapus dependensi alokator-heap; profil `no_std`
menghapus pustaka standar), tetapi tidak mengubah bahasa
sumber. Fungsi yang bekerja pada profil desktop dikompilasi
secara identik pada profil tertanam jika tidak bergantung pada fitur
yang dibatasi profil.

Disiplin yang sama berlaku untuk tingkat verifikasi:
`@verify(runtime)` dan `@verify(certified)` adalah dua nilai
atribut; badan fungsinya identik. Mempromosikan tingkat
verifikasi adalah perubahan atribut murni, bukan penulisan ulang.

**Anti-pola:** Bahasa yang bercabang menjadi dialek yang tidak kompatibel
melintasi sumbu verifikasi atau target platform. Bahasa yang
memerlukan "bahasa spesifikasi" terpisah di samping bahasa
implementasi. Bahasa di mana subset terverifikasinya
jauh lebih sempit daripada bahasa implementasi dan memaksa
implementasi ulang ketika fungsi diverifikasi. Verum menolak
masing-masing.

**Konsekuensi:** Memfaktor ulang fungsi dari "dirilis tanpa
verifikasi" menjadi "dirilis dengan verifikasi formal" adalah
promosi tingkat verifikasi ditambah kemungkinan deklarasi tipe
penyempurnaan. Badan fungsi tidak berpindah. Hal yang sama berlaku
sebaliknya — menurunkan tingkat fungsi (prototipe riset yang kembali
menjadi eksperimen cepat) adalah perubahan satu atribut.

## 9. Ramah audit secara konstruksi {#9-audit-friendly-by-construction}

Setiap klaim yang dibuat Verum **dapat diamati secara mekanis**. Gerbang
audit memancarkan JSON terstruktur — berversi skema, terikat pada
versi kernel, cocok untuk pengarsipan. Bandingkan (diff) dua laporan antar
rilis untuk melihat secara persis apa yang berubah dalam postur
kepercayaan proyek.

Kategori audit disusun dalam pita-pita — keabsahan kernel,
pengetikan arsitektural, sitasi kerangka kerja, higienitas artikulasi,
ekspor bukti lintas format, rencana mekanisasi, perkakas, dan
satu agregator bundel tunggal yang menghasilkan putusan penopang
di seluruh proyek. Bundel hijau adalah komitmen terstruktur
bahwa *setiap* klaim yang tercantum diverifikasi secara mekanis pada saat
audit.

**Anti-pola:** Klaim "percayalah pada saya, ini terverifikasi" yang tidak didukung
artefak terstruktur. Lencana status yang maknanya bergantung pada
eksekusi CI mana ia berasal. Mode verifikasi yang ketiadaan
peringatannya ditafsirkan sebagai keberhasilan. Verum menolak masing-masing — audit
hijau adalah artefak terstruktur dengan skema stabil dan
bentuk yang dapat di-diff.

**Konsekuensi:** Postur verifikasi proyek adalah artefak
yang dapat dipelihara. Pengenalan kontributor baru mencakup
membaca kronik audit, bukan menanyai insinyur senior
tentang batas kepercayaan "nyata" proyek. Audit kepatuhan
menjadi operasi perbandingan-kronik otomatis. **Lihat
[Arsitektur-sebagai-Tipe → protokol
audit](/id/docs/architecture-types/audit-protocol).**

## 10. Ekspresivitas radikal di tempat yang layak {#10-radical-expressiveness-where-it-earns-its-keep}

Prinsip-prinsip di atas adalah batasan. Sisi sebaliknya — apa yang *diterima*
Verum — dibangun di sekitar disiplin "ekspresivitas
di tempat yang layak". Bahasa ini menerima:

- **Tipe penyempurnaan** di dalam sistem tipe, bukan sebagai lapisan
  terpisah. `Int { self > 0 }` adalah sebuah tipe; fungsi atasnya bekerja
  melalui inferensi tipe normal; mesin verifikasi
  melepaskan predikatnya di titik penggunaan; runtime tidak pernah melihat
  penyempurnaan tersebut.
- **Tipe dependen** dengan Σ, Π, tipe identitas, dan path
  cubical. Larik terindeks-panjang `[T; n]` (atau pasangan dependen
  `type SizedVec is n: Int, data: [Int; n];`) yang panjangnya merupakan
  bilangan bulat tingkat-tipe berkomposisi dengan titik pemanggilan generik
  normal. Sebuah path `Path<A>(a, b)` antara dua nilai adalah bukti kelas
  satu atas kesetaraannya.
- **Tipe linear dan afine** untuk sumber daya yang harus digunakan
  tepat satu kali atau paling banyak satu kali. Atribut pengikat `@quantity(0)`, `@quantity(1)`,
  dan `@quantity(omega)` memilih kuantitas substruktural
  bersama deklarasi tipe `affine` tanpa meninggalkan
  disiplin pemeriksaan tipe standar.
- **Polimorfisme tingkat tinggi (higher-rank)** (`fn<R>(...)`) untuk
  abstraksi bergaya transduser dan kode bertransformasi-CPS.
- **Polimorfisme baris (row polymorphism)** untuk rekaman bertipe struktural dan
  tipe pesan ujung-terbuka yang digunakan oleh kerangka kerja sistem terdistribusi.
- **Tipe induktif kuosien dan HIT** untuk bernalar tentang
  kelas ekuivalensi, monad bebas, dan struktur kategori-tingkat-lebih-tinggi.
- **DSL Taktik dengan metapemrograman** untuk bukti yang tidak dapat ditutup
  mesin verifikasi otomatis sendirian. Taktik menghasilkan
  term kernel; kernel memeriksanya; tidak ada yang lolos dari batas
  kepercayaan.
- **Evaluasi waktu kompilasi** melalui sistem konteks yang sama dengan yang
  digunakan runtime. Metapemrograman memiliki akses ke informasi
  tipe, akses AST, pencarian kode, refleksi skema.
- **Penurunan GPU** melalui MLIR untuk pekerjaan berbentuk tensor yang
  membutuhkan paralelisme melampaui apa yang disediakan lapisan SIMD
  CPU.

Setiap fitur dibatasi oleh disiplin yang sama seperti bagian bahasa
lainnya: bayar hanya untuk apa yang Anda gunakan, tanpa state tersembunyi, tanpa runtime
tersembunyi, mekanisme terhapus kecuali Anda memintanya secara eksplisit. Proyek
yang tidak memerlukan path cubical tidak melihat mesin path-cubical
di dalam biner terkompilasinya.

## Bagaimana prinsip-prinsip ini berkomposisi {#how-the-principles-compose}

Prinsip-prinsip ini berkomposisi menjadi satu disiplin yang koheren:

- **Bayar-sesuai-pemakaian** + **kejujuran semantik** → pustaka
  standar yang implementasinya dapat ditukar per target tanpa
  mengubah titik pemanggilan.
- **Ketertutupan tiga sumbu** + **arsitektur adalah tipe** → taksonomi
  siklus hidup arsitektural di mana status setiap cog
  terlihat oleh kompilator dan dimunculkan dalam laporan audit.
- **Verifikasi adalah spektrum** + **sumber tunggal tanpa
  dialek** → migrasi mulus dari prototipe ke kode terverifikasi
  tanpa menulis ulang badan fungsi.
- **Tanpa state tersembunyi** + **basis tepercaya cukup kecil untuk dibaca** →
  batas kepercayaan yang dapat dienumerasi dan diperiksa dari ujung ke ujung.
- **Ramah audit** + **arsitektur adalah tipe** → kronik audit yang dapat
  di-diff di mana setiap perubahan arsitektural meninggalkan
  jejak.
- **Bayar-sesuai-pemakaian** + **ekspresivitas radikal** → bahasa
  yang menerima tipe dependen, path cubical, sumber daya
  linear, dan metapemrograman tanpa membebankan biaya pada
  kasus penggunaan sederhana.

Menghapus salah satu dari sepuluh prinsip mengubah bahasa ini. Melemahkan salah
satu dari sepuluh prinsip menggeser audiensnya. Kombinasi inilah yang menjadikan
Verum satu bahasa sumber tunggal melintasi firmware tertanam,
kode aplikasi, rekayasa kebenaran, dan matematika
murni.

## Ke mana melangkah selanjutnya {#where-to-go-next}

- [Tur bahasa](/id/docs/getting-started/tour) menunjukkan
  disiplin ini dalam kode.
- [Arsitektur-sebagai-Tipe](/id/docs/architecture-types) adalah tempat
  prinsip ketertutupan tiga sumbu dan "arsitektur adalah tipe"
  bertemu dalam skala besar.
- [Verifikasi](/id/docs/category/verification) adalah tempat
  spektrum diwujudkan dari ujung ke ujung.
- [Referensi tata bahasa](/id/docs/reference/grammar-ebnf) adalah
  tempat bentuk permukaan dipatok.
- [Protokol audit](/id/docs/architecture-types/audit-protocol)
  adalah tempat keteramatan mekanis dioperasionalkan.
