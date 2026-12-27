---
sidebar_position: 21
title: Pemutaran ulang bukti asli
description: "Dokumentasi Verum: Pemutaran ulang bukti asli."
locale: "id"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/id/docs/tooling/native-proof-replay"
---

# Pemutaran ulang bukti asli {#native-proof-replay}

`verum_proof` adalah implementasi portabel dari pemeriksa term asli Verum. Kernel kompilator mengekspor ulang implementasi ini, sehingga integrasi tertanam dan konsumen kompilator menggunakan aturan yang sama. Paket ini tidak memerlukan kompilator, LLVM, atau pemecah SMT.

## Mulai cepat {#quick-start}

Jalankan padanan Verum yang dapat dieksekusi untuk penilaian identitas polimorfik yang diperiksa oleh `verum_proof` di bawah `verum-native/1`:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Penilaian eksak {#exact-judgment}

Profil `verum-native/1` menerima penilaian tertutup `term : statement`. Termnya mendukung fungsi dependen, pasangan dependen, semesta, dan tipe identitas dengan eliminasi. Variabel menggunakan indeks de Bruijn. Variabel semesta bernama merupakan parameter formal; tidak ada aksioma term sembarang yang diimpor dari metadata.

Suatu penilaian memuat `statement` yang dipasok secara independen dan `certificate` dengan `term`, `claimed_type`, serta `metadata` yang lembam (inert). Pernyataan harus cocok secara eksak dengan tipe yang diklaim setelah didekodekan. Baik pemeriksa substitusi maupun pemeriksa normalisasi dengan evaluasi harus menerimanya. Pemeriksaan mencakup keterbentukan yang baik (well-formedness) dari tipe yang diklaim, bukan sekadar perbandingan dengan tipe yang disimpulkan.

Contoh lengkap ini membuktikan bahwa setiap tipe dalam semesta pertama memiliki fungsi identitas:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Simpan sebagai `identity.json`, lalu jalankan dari pohon sumber Verum:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

Proses ini mengeluarkan satu laporan JSON. Laporan yang berhasil memiliki `outcome: "accepted"`, `accepted: true`, `diagnostic: null`, profil logis, dan identitas yang diturunkan dari sumber pemeriksaan eksak. Laporan juga mencatat batas penerimaan yang dipilih dan, untuk pemutaran ulang terisolasi, kebijakan proses yang diminta serta batas atas OS yang terpasang. Kegagalan keluar dengan kode bukan nol. Identitas pemeriksa mendukung keterulangan (reproducibility); identitas tersebut bukan tanda tangan digital ataupun bukti keabsahan pemeriksa.

## Kesamaan definisional {#definitional-equality}

Untuk fungsi dependen, konversi membandingkan kedua sisi pada argumen terikat baru yang sama. Misalnya, jika `g c` adalah sebuah fungsi, maka `λx. g ((λy. c) x) x` dan `g c` sama secara definisional. Aplikasi bagian dalam mereduksi menjadi `c`. Menggantinya dengan `x` mempertahankan dependensi nyata, sehingga refleksivitas saja tidak dapat menetapkan kesamaan tersebut untuk `g` sembarang. Profil intensional menerima kesamaan pertama berdasarkan refleksivitas.

Parameter semesta berkisar secara independen pada bilangan asli. Dua ekspresi level sama persis ketika setiap penugasan memberikan nilai yang sama. Misalnya, `max(u, u + 1)` sama dengan `u + 1`. Ekspresi `max(u, v)` dan `u` berbeda ketika `v > u`. Offset ringkas mempertahankan nilai matematisnya melintasi batas bilangan bulat wire.

## Ekstensionalitas fungsi {#function-extensionality}

Profil `verum-native-funext/1` yang terpisah menambahkan ekstensionalitas fungsi dependen.
Sebuah term `FunExt` memasok `function_type`, `lhs`, `rhs`, dan `pointwise`. Untuk tipe
fungsi Π(x : A). B(x), pemeriksa mensyaratkan kedua fungsi memiliki tipe tersebut dan bukti
Id(B(x), lhs(x), rhs(x)) untuk setiap x. Pemeriksa kemudian menghasilkan Id(Π(x : A). B(x),
lhs, rhs). Domain sembarang dan keluarga kodomain dependen didukung; menguji masukan dalam
jumlah berhingga tidak dapat memenuhi premis ini.

Pemverifikasi harus memilih fondasi secara eksplisit, dan penilaian harus menyebutkan profil
persis tersebut:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

Pemanggil tertanam memilih `Foundation::FunctionExtensionality` melalui
`process::replay_with_foundation`. API pemutaran ulang dan sertifikat bawaan tetap bersifat
intensional. Metadata dan nama profil yang dikirimkan tidak dapat mengaktifkan prinsip
tambahan tersebut dengan sendirinya. Laporan yang berhasil mencatat profil yang dipilih.

Bukti ekstensionalitas tetap buram (opaque): bukti tersebut tidak mereduksi menjadi
refleksivitas, bahkan untuk titik akhir yang identik. Aturan ini tidak menambahkan refleksi
kesamaan ataupun irelevansi bukti. Kedua algoritme asli dan pemeriksa Lean independen
memvalidasi premis dependen tersebut. Formulasi Lean langsung menggunakan `funext`, yang
audit fondasinya melaporkan `Quot.sound`. Ini merupakan asumsi fondasional yang eksplisit,
bukan aksioma khusus proyek atau bukti keabsahan seluruh pemeriksa. Elaborasi sumber di
bawah `verum-source-pi-id/1` tetap bersifat intensional; kapabilitas asli ini tidak
menambahkan taktik `funext` sumber.

## Kontrak fungsi sumber berhingga {#finite-source-function-contracts}

Profil `verum-source-finite/1` yang eksplisit menghubungkan badan fungsi biasa dengan klausa
`requires` dan `ensures`-nya. Profil ini menerima nilai Boolean dan tipe varian tertutup
tanpa bidang, variabel lokal tak berubah, pencocokan lengkap tanpa penjaga, kondisional,
serta panggilan asiklik ke pembantu lokal, termasuk pembantu berkontrak. Konstruktor harus
dikualifikasikan oleh tipe pendeklarasiannya. Operator kesamaan dalam profil ini
membandingkan Boolean; relasi varian dapat menggunakan pencocokan pola.

Sebagai contoh, cabang dalam `publish` menetapkan persyaratan dari `finish`:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

Produsen menerjemahkan setiap badan fungsi aktual dan mengikat nilai yang dihitungnya ke
`result` dalam pascakondisinya. Untuk setiap fungsi berkontrak, produsen membangun bukti
bahwa, untuk setiap kombinasi konstruktor masukan, konjungsi prakondisi mengimplikasikan
konjungsi pascakondisi. Setiap panggilan ke pembantu dengan prakondisi menyumbangkan bukti
terpisah bahwa persyaratan tersebut terpenuhi setiap kali panggilan tersebut dieksekusi.
Kewajiban ini mencakup panggilan dalam kontrak maupun panggilan dalam badan fungsi.

Kewajiban mengikuti evaluasi: `if`, `match`, `&&`, dan `||` menjaga cabang yang dipilihnya;
argumen fungsi dan penginisialisasi lokal tetap bersifat eager meskipun nilainya tidak
digunakan. Klausa kontrak membentuk konjungsi hubung-singkat (short-circuit) yang terurut.
Panggilan yang digunakan untuk mengevaluasi suatu prakondisi tidak dapat mengasumsikan
prakondisi tersebut atau klausa berikutnya. Pembantu tanpa `requires` harus menjustifikasi
panggilannya sendiri untuk setiap masukan, bahkan ketika pemanggilnya memasok argumen
konstan.

Induksi dependen lengkap menyediakan semua kasus masukan; kedua pemeriksa asli memvalidasi
daunnya melalui reduksi. Kontrak pembantu, persyaratan panggilan, dan kontrak fungsi yang
dipilih membentuk satu bundel bukti pasangan dependen yang seimbang. Setiap komponen harus
lolos pemeriksaan: `ensures true` tidak dapat menyembunyikan panggilan yang tidak valid atau
janji pembantu yang salah. Baik hasil Boolean host maupun bidang status kewajiban tidak
dapat menggantikan bukti. Pemutaran ulang Lean independen memeriksa sertifikat yang sama,
dan translasi Lean langsung memeriksa term bukti yang dipancarkan.

Kirimkan contoh lengkap sebagai `source` dalam permintaan dengan
`"profile": "verum-source-finite/1"` dan `"declaration": "publish"`:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Untuk memeriksa apakah prakondisi menerima masukan apa pun, gunakan `verum-source-replay --check-requires < request.json` dengan worker yang mendukung opsi ini. Pilih `finish` pada contoh di atas. Saksi harus memiliki `ready = true`. Baca `implementation.requires_evidence.status` secara terpisah dari vonis kontrak. Nilai `inhabited` menyertakan tupel argumen yang diperiksa, `empty` membuktikan bahwa tidak ada tupel yang memenuhi syarat, dan `inconclusive` membiarkan pertanyaan tetap terbuka. Memilih `publish` menghasilkan `unconditional` karena tidak memiliki prakondisi masuk.

Laporan yang berhasil menyertakan penilaian tertutup, fungsi yang diterjemahkan beserta
tipenya, hash sumber/deklarasi eksak, serta hash deklarasi pembantu dan tipe yang digunakan
oleh bukti. Entri `implementation.obligations`-nya melokalisasi setiap komponen bundel
berdasarkan pemilik, jenis, dan, untuk kewajiban panggilan, rentang panggilan serta pihak
yang dipanggil secara eksak. Komponen yang gagal mengidentifikasi panggilan atau kontrak
fungsi dalam rentang sumber diagnostik. Fungsi yang dipilih harus memiliki pascakondisi
eksplisit. Konstruksi yang tidak didukung ditolak bahkan dalam argumen yang tidak digunakan
atau cabang yang tidak dapat dijangkau. Habisnya anggaran masukan, bukti, proses, atau
keluaran bersifat tidak meyakinkan; hal itu tidak pernah menetapkan bukti maupun contoh
penyangkal.

Jalankan `verum-source-replay --supervised < request.json` untuk memantau waktu berjalan dan penggunaan memori residen proses anak. Gunakan `--supervised --check-requires` untuk memeriksa prakondisi juga. Dalam tanda terima `verum-source-supervised/1`, `worker.requested` mencatat batas yang diminta dan `worker.installed` mencatat batas yang dikonfirmasi oleh sistem operasi. Jika belum ada konfirmasi, `worker.installed` bernilai `null`.

Baca hasil keseluruhan di `outcome` terlebih dahulu. Pengawas membedakan kehabisan sumber daya (`resource_exhausted`), penolakan (`rejected`), dan fitur yang tidak didukung (`unsupported`). Jika pemeriksaan prakondisi belum selesai, hasilnya tidak dapat berupa `accepted` meskipun kontrak itu sendiri sudah terbukti. Kolom `report` memuat hasil langsung jika tersedia. Pemeriksaan asli berjalan di dalam proses pemeriksaan kode sumber sehingga `report.native.worker` bernilai `null`. Untuk memperoleh tanda terima pemeriksaan asli terpisah, kirimkan `report.judgment` ke `verum-proof`.

[Perlengkapan transisi](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
mengekspresikan pelestarian invarian dan penyempurnaan titik-demi-titik sebagai fungsi Verum
biasa.
[Perlengkapan panggilan terkontrak](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
menambahkan pembantu bersarang dan panggilan terjaga. Keduanya menyertakan pemeriksaan yang
dapat dieksekusi atas semua masukan yang memenuhi prakondisi titik masuknya.

Bukti menetapkan kontrak sumber yang diterjemahkan di bawah prakondisi eksplisit. Bukti
tersebut tidak menetapkan bahwa prakondisi tersebut dapat dipenuhi atau bahwa kontrak
menangkap setiap persyaratan yang dimaksudkan. Definisi pembantu tetap berada dalam
komputasi yang diterjemahkan; ini bukan penggunaan ulang bukti modul buram. Elaborator
sumber merupakan bagian dari batas kepercayaan; penurunan kompilator, perilaku yang dapat
dieksekusi, kepemilikan heap, penjadwalan, dan keaktifan (liveness) memerlukan argumen
korespondensi terpisah. Profil ini menolak aritmetika, mutasi, rekursi, panggilan eksternal,
serta deklarasi beratribut atau bergantung konteks. Spesifikasi melingkar ditolak bersama
badan rekursif. Di Studio, buka **Execution options**, pilih **Finite function contract** di
bawah **Proof scope**, lalu masukkan nama fungsi di bawah **Proof declaration**. **Check a
declaration** menggunakan profil persis tersebut; **Logical theorem** memilih profil teorema
intensional yang terpisah. Alat agen yang ditinjau menerima pemilihan `proof_profile`
eksplisit yang sama.

## Pengamatan dan pembacaan yang dapat dibalik {#reversible-observations-and-readouts}

Rangkaian pemutaran ulang `verification/certificates/check_adaptive_observation.py`
memeriksa hukum universal untuk menambahkan pengamatan XOR sambil mempertahankan sumbernya,
memulihkan keadaan awal dengan menerapkan pengangkatan (lift) dua kali, dan mengangkut
pembacaan (readout) melalui penyempurnaan yang terbukti. Pembacaan parsial mempertahankan
nilai Option lengkap, termasuk ketiadaan. Teorema serat terpisah membuktikan mengapa
pengamatan yang menggabungkan target berbeda tidak dapat merekonstruksi keduanya.

Bukti-bukti ini mengkuantifikasi atas tipe dan fungsi sembarang dengan level semesta yang
independen. Hukum pengangkatan bernilai fungsi menggunakan fondasi ekstensional eksplisit;
hukum lainnya tetap bersifat intensional. Kontrol menolak penghapusan sumber, rekonstruksi
bit sembarang melalui pembacaan konstan, dan penghilangan bukti yang diperlukan. Sumber Lean
yang sesuai adalah `VerumExternalReplay/AdaptiveObservation.lean`. Kedua pemutaran ulang
tidak menetapkan translasi kode runtime, register fisik berhingga, biaya eksekusi, atau
jaminan risiko statistik.

## Faktor pengamatan terkondisi aksi {#action-conditioned-observational-factors}

Modul pemutaran ulang Lean
[ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)
memeriksa proyeksi dari keadaan konkret ke keadaan abstrak. Kontrak `Factor`-nya
mempertahankan hasil setiap aksi dan setiap kueri, termasuk ketidakterdefinisian semantik.
Hukum satu langkah ini mempertahankan perilaku di bawah setiap urutan aksi berhingga.
Keadaan konkret boleh tak berhingga: proyeksi pencacah yang terbukti secara universal tetap
dapat memiliki ruang keadaan abstrak yang berhingga.

`check_sound` mensyaratkan cakupan lengkap atas keadaan konkret, aksi, dan kueri.
Pemeriksaan yang berhasil atas baris sampel tidak menyediakan cakupan tersebut. Untuk domain
tak berhingga, kontrak memerlukan bukti universal atau pembatasan yang terjustifikasi pada
invarian tertutup. Kelelahan pemeriksa dan penangguhan sumber daya tetap bersifat tidak
meyakinkan; keduanya tidak dapat menggantikan ketidakterdefinisian semantik.

Ruang keadaan berhingga tidak mengimplikasikan jam berhingga otonom. Transduser satu keadaan
dapat menggemakan usia eksternal yang tak terbatas. `Separating` sebagai tambahan
mensyaratkan keadaan abstrak yang berbeda memiliki perilaku masa depan yang dapat dibedakan;
ini mengidentifikasi kelas perilaku dalam citra proyeksi, tanpa membuktikan keterjangkauan
semua keadaan abstrak. Keterbagian jam memerlukan aksi fase yang berkomutasi dan jam dunia
tertutup yang terbukti. Menghubungkan periodenya dengan orde grup unit memerlukan argumen
grup dan korespondensi implementasi terpisah.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
menyertakan lingkungan sumber dalam keadaan konkret. Sebuah saksi mensyaratkan cakupan dunia
yang dideklarasikan, kesesuaian aksi yang diselesaikan dengan transisinya, dan pelestarian
setiap pembacaan. Oleh karena itu, ini mengangkut semua relasi aksi dunia, termasuk aksi
identitas, ke pengamat. Ketergantungan pada masukan eksternal dapat valid apabila masukan
tersebut mematuhi kontrak ini. Pembacaan usia absolut tidak dapat turun ke fase berulang
jika dua usia dengan fase tersebut memiliki nilai pembacaan berbeda. Keterbagian jam sebagai
tambahan mensyaratkan kenaikan fase yang terbukti dan penutupan dunia aktual; siklus program
internal saja tidak menyediakan keduanya.

Ini merupakan bukti model Lean. Bukti-bukti ini tidak mensertifikasi eksekutabel sembarang,
representasi yang dipelajari, akuisisi dalam anggaran, atau korespondensi dengan dunia
eksternal. Semuanya bukan taktik bukti sumber tambahan ataupun lintasan verifikasi
Rust-ke-Verum otomatis.

## Penggunaan ulang bukti eksekusi {#reusing-execution-evidence}

Modul Lean
[ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)
membuktikan kesesuaian laporan lengkap untuk model eksekusi primitif/panggilan berhingga
yang ada. Dengan kode, semantik primitif, batas, dan penggunaan awal yang identik, masukan
hanya perlu sesuai pada jejak masukan konservatif model tersebut. Jejak tersebut mencakup
operan masukan setiap instruksi, termasuk panggilan eager dan instruksi yang hasilnya tidak
digunakan. Masukan yang hilang tetap berbeda dari nilai yang hadir. Teorema ini
mempertahankan penghentian, semua register yang dipertahankan, penggunaan, dan diagnostik,
bukan hanya keluaran yang dipilih.

Model ini menggunakan meter terikat yang ditentukan dan tidak mencakup instruksi cabang atau
lipat (fold) asli. Jejak runtime yang mencatat seluruh lingkungan masukan memerlukan
kesesuaian yang lebih kuat daripada yang disediakan jejak ini. Penggunaan ulang asli juga
mensyaratkan kepemilikan semantik yang tak berubah, pemeriksaan antarmuka dan siklus hidup
khusus penerima, serta pemilihan akar yang berhasil. Menggunakan ulang bukti eksekusi
historis tidak dihitung sebagai mengeksekusi program lagi: adaptor harus memperhitungkan
eksekusi bersama aktual dan pekerjaan penerimaan penerima secara terpisah. Bukti-bukti ini
tidak memasang cache runtime atau mensertifikasi adaptor asing sembarang.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
menghubungkan jejak ini dengan semantik pengikatan masukan yang ada. Sertifikat terhitungnya
dapat mengecualikan keadaan atau port eksternal terpilih hanya ketika tidak ada operan
masukan yang dieksekusi secara eager merujuk padanya. Instruksi yang tidak digunakan tetapi
dapat gagal tetap berkontribusi pada jejak. Pembacaan pada potongan (cut) dan kueri tetap
dapat mempertahankan nilainya sementara port awalan-terungkap yang dikecualikan berubah;
pembacaan yang bergantung pada awalan tidak memenuhi sertifikat tersebut. Slot pengikatan
yang valid secara konstruktor dan lebar masukan yang diperiksa mengimplikasikan pengikatan
yang berhasil dalam model nilai murni; keberhasilan pengikatan tidak perlu diasumsikan
secara terpisah. Semua port yang relevan harus sesuai, termasuk apakah suatu nilai hadir.
Dengan lebar masukan yang sama, antarmuka yang sama, dan anggaran awal yang sama, model ini
juga mempertahankan hasil penerimaan lengkap, laporan eksekusi, dan anggaran yang
dihasilkan, termasuk penolakan. Penyelesaian yang berhasil dan keluaran yang dipilih
kemudian membuktikan nilai yang sama dalam penurunan bertipe murni yang ada.

Model pengikatan ini memproyeksikan nilai; ia tidak mengeksekusi kode kloning asing.
Implementasi asli dapat mengkloning setiap slot pengikatan, termasuk port yang tidak
digunakan. Implementasi `Clone` Rust sembarang dapat panik atau mengubah keadaan yang dapat
diamati, dan batas `Copy` saja tidak mencegah implementasi `Clone` kustom. Oleh karena itu,
independensi instruksi tidak menetapkan independensi panggilan asli penuh. Kloning,
perbandingan antarmuka, alokasi, dan jejak yang ditangkap memerlukan korespondensi
implementasinya sendiri.

Hal ini memungkinkan penalaran tentang berbagi nilai pembacaan yang berhasil di seluruh
kandidat pengamat yang berbeda. Setiap kandidat mempertahankan domain pembaruan, potongan,
nama, harga, dan buktinya sendiri. Nilai pembacaan yang sama tidak mentransfer kapabilitas
`Reading` antar potongan, dan kegagalan pembaruan di kemudian hari menjadi milik kandidatnya
sendiri. Penolakan sumber daya tidak dapat di-cache sebagai ketidakterdefinisian semantik.
Teorema ini tidak menyediakan cache runtime atau izin untuk melewati penerimaan penerima;
mengimplementasikan penggunaan ulang tetap mensyaratkan kepemilikan asli dan korespondensi
akuntansi.

## Dukungan domain dan pemindaian yang dipertahankan {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
memisahkan hukum dukungan umum dari model transisi memo terekspor berhingga. Hukum umum
mempertahankan dukungan di bawah keluaran yang sama titik-demi-titik, menggabungkan predikat
kasus terpisah melalui konjungsi, dan menyusun pemindaian yang terakumulasi sebagian dengan
akhiran yang tersisa. Penggunaan ulang mensyaratkan kunci domain eksak dan entri yang
dipertahankan yang nilainya merupakan dukungan dari keluaran anak tak berubah yang sama.

Mengiris **dukungan kasus** berbeda dari mengiris bitset domain. Bitset keluaran `3`
mengiris domain `1` maupun domain `2`, sedangkan kedua domain tersebut memiliki irisan
kosong. Mengganti dua pemeriksaan dukungan dengan satu pemeriksaan domain teriris akan
membuang kasus yang valid.

Pemutaran ulang `synarc-domain-support-native-v1` yang dibekukan memeriksa langkah memo uner
yang ditangkap, perubahan jumlah sel lokal, penolakan yang dibebankan, dan keadaan
kelanjutan. Ia mempertahankan cakupan format ekspor tersebut; ia tidak mensertifikasi desain
produsen pengganti. Total untuk jalur produsen yang tidak tercatat diperiksa konsistensi
aritmetikanya, bukan direkonstruksi dari eksekusi. Kontrol pemilik asingnya menyangkut batas
perataan (flatten) yang ada. Pengamatan berhingga dan hukum aljabar umum ini tidak
menetapkan penjadwalan, perilaku alokasi, atau penyempurnaan universal kode Rust.

Adaptor `synarc-domain-incidence-native-v2` memeriksa representasi berbeda: grup tak berubah
dari posisi konstruktor asli, yang dikunci berdasarkan domain argumen eksak.
[DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)
membuktikan bahwa pengelompokan mempertahankan setiap posisi berkunci dan multiplisitasnya.
Rencana yang ditangkap harus sama dengan pengelompokan kanonik dari posisi asli yang
dikonsumsi, termasuk urutannya. Pemutaran ulang ekspansi memeriksa mask kasus parsial dan
lengkap, pelompatan grup kosong, kelanjutan anak yang dimiliki, penolakan yang dibebankan,
dan perubahan sel lokal yang dipertahankan.

Ekspor ini mendeskripsikan konstruktor uner. Ia mencatat kursor ekspansi dan jumlah sel,
tetapi bukan isi slab yang ditambahkan oleh Rust. Oleh karena itu, pengamatan tersebut tidak
membuktikan penulisan publikasi, perilaku aritas lebih tinggi, atau implementasi produsen
pengganti. Hukum pengelompokan umum dan pengamatan asli berhingga mempertahankan cakupan
yang berbeda ini.

## Komitmen penambahan dan pengamatan serah terima {#append-commitment-and-handoff-observations}

[Adaptor append-handoff](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)
memeriksa format pengamatan eksplisit `synarc-causal-constructor-native-v4` dan
`synarc-causal-constructor-native-v5`. Ia memverifikasi bahwa indeks katalog dikomit sebelum
suatu ekspresi diserahkan, bahwa transaksi tertunda mempertahankan identitas dan kursor
penjadwalan biasanya, dan bahwa langkah yang ditolak mempertahankan setiap bidang cuplikan
yang tercatat. Pemilik dan keluaran yang dipancarkan harus cocok dengan kedatangan yang sama
yang sebelumnya diamati oleh pengindeks. Kesamaan cuplikan menggunakan data eksak, bukan
kesamaan digest atau bendera keberhasilan yang dipasok produsen.

[Hukum serah terima umum](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
menyatakan kondisi dari fungsi serah terima yang diproyeksikan. Format lama mencatat bendera
`append_ready` tanpa kursor yang diperlukan untuk menurunkannya. Format yang lebih baru
mengekspor baik kursor wake mentah maupun pemilik katalog tertunda.
[Model wake](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)-nya
menurunkan kesiapan dari indeks tertunda, panjang katalog yang dikomit, dan penjelajahan
konstruktor yang selesai. Pemutaran ulang memeriksa penyetelan ulang kursor saat komitmen,
setiap kunjungan berbayar dan pembaruan konstruktor, serta urutan kunjungan terurut lengkap
sebelum serah terima. Induksi membuktikan bahwa urutan yang selesai mengunjungi secara tepat
indeks konstruktor secara berurutan, tanpa kunjungan yang terlewat atau berulang.

Pemilik tertunda harus sesuai dengan kedatangan terindeks yang sama dan pemilik yang
dipancarkan. Selama pengindeksan, postingan yang ditampilkan konstruktor dapat berubah
karena merupakan pencarian ke dalam bank postingan yang terus bertambah. Pemutaran ulang
memeriksa pencarian tersebut terhadap bank yang tercatat secara terpisah dari bidang
konstruktor yang dipertahankan.

Kedua format mendeskripsikan pengamatan terbeku berhingga. Pemutaran ulang mempertahankan
identitas sumber, biner, ekspor, dan tanda terima serta memeriksa kontrol mutasi independen.
Hal ini tidak menghasilkan sertifikat Verum asli maupun membuktikan eksekusi Rust sembarang.
Keadaan runtime tersembunyi, perilaku alokasi, semantik ekspresi, dan korespondensi
implementasi universal memerlukan bukti tambahan. Keberhasilan untuk ekspor terikat ini
tidak mengimplikasikan bahwa pengujian lain dari produsen yang sama lolos. Implementasi
produsen yang diubah tetap menjadi target verifikasi terpisah.

[Bukti merge turunan sumber](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
melampaui pengamatan ini untuk metode `merge` aktual milik konstruktor. Ia mengompilasi
deklarasi metode dan tipe yang tidak berubah dari sumber asli yang dipertahankan. Metadata
rustdoc diperiksa terhadap saksi bidang dan varian lengkap yang dikompilasi dengan
konfigurasi MIR asli: `cfg(doc)` implisit rustdoc tidak boleh mengubah tata letak yang
diterima. MIR metode yang dipilih harus tetap identik ketika saksi-saksi ini hadir. Lean
memeriksa kesamaan rekaman penuh untuk masukan sembarang dan bidang yang dipertahankan.
Model wake yang sama menerima bingkai yang dipertahankan sembarang, sehingga bukti
menghubungkan penyetelan ulang implementasi ke model ketika kondisi pengaktifannya berlaku.
Tidak ada premis yang mengasumsikan bahwa bidang yang tidak tersentuh dipertahankan.

Profil birth-ticket juga mengekstrak getter `idle` bersama yang sebenarnya. Hasilnya adalah
bendera tidur eksplisit; nama fase saja tidak menetapkan kelayakan. Bukti menyusun getter
tersebut dengan penyetelan ulang dan mempertahankan bingkai building-ticket,
admitted-ticket, active-ticket, heap, dan tupel secara lengkap. Ini merupakan hasil primitif
per kunjungan. Penyelesaian loop wake Rust di sekitarnya tetap menjadi kewajiban
korespondensi terpisah.

Bidang pembawa kepemilikan tetap berupa nilai sembarang, bukan pengganti kontainer kosong.
Frontend menolak operasi pada bidang tak tertafsirkan dan mempertahankan penulisan sebelum
kepanikan aritmetika terperiksa. Mutasi semantik terkompilasi harus menghasilkan contoh
penyangkal. Bukti primitif ini mengasumsikan referensi eksklusif yang valid dan memercayai
pemilihan sumber yang ditinjau, kompilator Rust, dan penerjemah MIR, termasuk pemeriksaan
metadata aslinya. Adaptor ekstraksi eksperimental ini adalah perkakas verifikasi eksternal,
bukan kernel pembuktian Verum atau sertifikat Verum asli. Ia belum membuktikan pengindeksan
heap di sekitarnya, penghitungan referensi, loop wake, penjadwal, atau kode mesin.
Pemeriksaan alokasi asli adalah kontrol berhingga terpisah; pemeriksaan tersebut tidak
menetapkan klaim universal tersebut.

## Nilai bersama dalam ekspor asing {#shared-values-in-foreign-exports}

[Kodek pengamat yang diperoleh](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
menerima pohon nilai historis dan format graf `synarc.value-dag.v1` eksplisit. Sebuah
`ValueDag` memiliki akar nol dan tabel simpul tak kosong. Anak pasangan merujuk pada indeks
simpul bilangan bulat lokal; simpul lain menggunakan kodek daun ketat yang ada. Setiap
simpul harus dapat dijangkau. Siklus, indeks asing, indeks Boolean, simpul graf bersarang,
dan bidang tak terduga ditolak. Referensi maju dan mundur valid apabila graf asiklik.

Ekstraksi menggunakan penjelajahan iteratif dan memancarkan satu pengikatan Lean bersama per
simpul, menghindari ekspansi menjadi pohon yang lebih besar secara eksponensial. Indeks
simpul dan berbagi alokasi bukanlah identitas semantik: berbagi satu daun dan mengalokasikan
dua daun yang sama dapat merepresentasikan nilai yang sama. Kesamaan nilai diperiksa dalam
model Lean, bukan disimpulkan dari kesamaan JSON. Ekstraksi ringkas tidak membatasi biaya
normalisasi atau bukti kesamaan berikutnya. Secara khusus, graf bersama yang dalam dapat
lolos validasi struktural sementara definisi Lean yang dipancarkannya melampaui anggaran
rekursi atau memori. Pemutaran ulang semacam itu bersifat tidak meyakinkan: penerimaan
struktural, ekspor ulang identik-byte, dan bukti kesamaan yang lebih kecil yang berhasil
tidak dapat menggantikan pemeriksaan semantik yang belum selesai.

Pemeriksa batas petahana berkala memvalidasi penyandian nilai setiap potongan sambil
memeriksa proyeksi batas dan kepemilikannya. Ia tidak memutar ulang transisi nilai VM. Oleh
karena itu, pemeriksaan struktural yang berhasil tidak memberikan bukti atas transisi
tersebut atau implementasi asli lengkap.

## Kelanjutan bank hitungan eksak {#exact-count-bank-continuation}

Modul Lean
[CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)
membuktikan bahwa penambahan baris yang diterima sesuai dengan penjumlahan bank hitungan
berlabelnya. Ia menghubungkan bank-bank tersebut ke penilai kategoris yang ada, sehingga
penilaian hitungan gabungan sesuai dengan penilaian baris yang digabungkan. Sensus sel
lengkap dapat berubah urutan; label, multiplisitas, dan alfabet yang dideklarasikan harus
tetap eksak. Dukungan sel berbeda digabungkan melalui gabungan himpunan (set union), bukan
dengan menjumlahkan kardinalitas.

Rasio akhir tidak cukup untuk kelanjutan: dua awalan dengan skor yang sama dapat memiliki
skor berbeda setelah pengamatan berikutnya yang sama. Model menyertakan contoh penyangkal
untuk identitas sel yang hilang, bukti duplikat, dan prediktor yang disetel ulang secara
independen. Teorema korespondensi langkah-berhasilnya menerima representasi penyimpanan apa
pun yang membuktikan hukum pencarian-pembaruan.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
menambahkan penggabungan terperiksa untuk ringkasan interval pengamatan fisik. Kedua
ringkasan harus memiliki pemilik yang sama, yang mengidentifikasi buku besar masukan tak
berubah dan revisi partisi/pengklasifikasi yang kompatibel. Setiap interval harus saling
lepas (disjoint), termasuk interval yang sudah ada di dalam salah satu masukan. Dua cabang
yang memuat awalan tak kosong yang sama ditolak; nilai yang sama pada posisi fisik berbeda
tetap berkontribusi secara terpisah. Pemisahan terperiksa menolak potongan di luar interval
asli, dan penggabungan bank awalan/delta yang valid memulihkan bank yang belum dipisah.

Teorema penggabungan-terima mempertahankan hitungan eksak dan multiplisitas pengamatan fisik
ketika ringkasan masukan berkorespondensi dengan buku besar dan pengklasifikasi tersebut.
Penggabungan mempertahankan urutan interval yang dipasok; kesetaraan tabel hitungan tidak
mengizinkan pengurutan ulang kejadian fisik atau memperlakukan pemutaran ulang sebagai
eksekusi asli. Adaptor asing harus menetapkan identitas pemilik aktual, korespondensi
masukan, penanganan luapan pencacah berhingga, alokasi dan presedensi penolakan, serta masa
pakai bukti. Keadaan eksekusi tertunda tetap menjadi kewajiban terpisah. Ini adalah hukum
pemutaran ulang Lean, bukan taktik bukti sumber Verum tambahan atau cache runtime.

Untuk maksimum eksak atas partisi yang mempertahankan histogram hasil lengkap, lihat
[Maksimum KT hitungan tetap](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
Sertifikat asli universal dan pemutaran ulang term Lean independennya berbeda dari
pemeriksaan ekspor terbeku berhingga dan dari bukti implementasi asing.

## Pembaruan skor eksak daring {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
membuktikan pembaruan inkremental langsung dari penilai kategoris berhingga yang ada. Untuk
alfabet tetap berukuran `K`, total konteks lama `N`, dan hitungan simbol terpilih lama `n`,
pengali KT adalah `(2n + 1) / (2N + K)`. Pengali kemungkinan-induk empiris adalah
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`, dengan `0^0 = 1`. Akibatnya, pengamatan
pertama memiliki pengali kemungkinan-induk satu dan pengali KT `1 / K`.

Pengali yang sama dapat difaktorkan sebagai `(n + 1) / (N + 1)` dikali `((n + 1) / n)^n`
dikali `(N / (N + 1))^N`. Kesamaan eksak dan kepositifan tahap-tahapnya telah dibuktikan.
Eksponen nol melompati tahapnya sebelum membangun basis: `n = 0` sebaliknya akan menciptakan
penyebut nol, dan `N = 0` pembilang nol yang harus ditolak oleh kursor rasio positif.
Faktorisasi ini menentukan sebuah nilai, bukan batas kerja aritmetika atau penyimpanan.

Kedua skor mempertahankan KT anak di pembilang. Kompresi mengalikan dengan faktor KT anak
terpilih dibagi faktor KT induknya; skor prediktif sebagai gantinya membagi dengan faktor
kemungkinan-induk. Hitungan terpilih dibaca sebelum dinaikkan. Teorema bank penuh
mempertahankan setiap sel lain, dan anak kosong yang baru dialokasikan menyumbang satu
sebelum pengamatan pertamanya. Hukum multibaris mengangkut korespondensi melalui pembaruan
yang diterima yang ada, mempertahankan penyebut positif. Penolakan tetap lengket melalui
semantik kelanjutan bersama; membuang baris yang ditolak tidak dapat menghasilkan skor yang
berhasil.

Hukum rasional eksak ini memungkinkan implementasi asli menghindari penyalinan seluruh bank
hanya untuk menghitung ulang skor. Hukum-hukum ini tidak menghilangkan hitungan yang
dipertahankan, menetapkan batas memori, atau mensertifikasi migrasi asli. Adaptor harus
mempertahankan alfabet terbeku, asosiasi anak-ke-induk, hitungan lama, multiplisitas sampel,
dan perilaku penerimaan. Luapan bilangan bulat mesin, biaya aritmetika ukuran sembarang,
penangguhan, dan alokasi tetap menjadi kewajiban terpisah. Pembanding berhingga tetap
menjadi orakel validasi independen.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
membuktikan bahwa multiplisitas faktor lengkap dapat dikelompokkan menjadi pangkat rasional
eksak. Pengelompokan ulang harus mempertahankan setiap faktor asli dan multiplisitasnya.
Eksponen bersama dapat dicoret dalam hasil bagi ketika faktor bersama positif secara ketat;
probabilitas absolut tetap terpisah. Hukum-hukum ini mengasumsikan satu model tetap di
seluruh perhitungan. Faktor probabilitas yang sama tidak membuat posisi pengamatan dapat
dipertukarkan: pembaruan bank hitungan harus mempertahankan kunci lengkapnya. Enumerasi
asli, batas bilangan bulat, biaya eksekusi, dan publikasi setelah penyelesaian yang berhasil
memerlukan pemeriksaan korespondensi terpisah.

## Translasi program dan anggaran sumber daya {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` memeriksa translasi eksak antara
semantik program parsial. Penyematan (embedding) program, masukan, dan keluaran memiliki
tipe independen. Komposisi mempertahankan ketiadaan semantik dan hasil yang berhasil;
merefleksikan nilai berhasil tertentu mensyaratkan penyematan keluaran yang injektif.
Ketiadaan semantik berbeda dari penangguhan operasional.

Peta anggaran monoton mengangkut batas biaya eksplisit. Peta anggaran skalar hanya
berkomposisi ketika kedua kontrak menggunakan semantik biaya terakumulasi yang sama,
termasuk biaya translasi, pencarian, akuisisi pustaka, dan eksekusi yang diklaim. Peta yang
menyusut tidak dapat menjustifikasi pembuangan pekerjaan yang sudah dibayar.

Model kerja berbayar terpisah membawa pasangan `(A, B)`: pekerjaan akuisisi yang sudah
dibayar dan sisa anggaran eksekusi. Langkah berurutan dengan overhead `a`, `b` dan peta
eksekusi `f`, `g` menghasilkan `(A + a + b, g(f(B)))`. Pekerjaan berbayar tidak pernah
berkurang, dan eksekusi dalam anggaran akhir memberikan batas masa pakai
`A + a + b + g(f(B))`. Akuntansi aditif ini tidak mendeskripsikan memori puncak; setiap
dimensi sumber daya memerlukan hukum komposisinya sendiri.

Kedua pemeriksa asli dan pemutaran ulang Lean independen memeriksa term-term tersebut.
Sumber yang sesuai adalah `VerumExternalReplay/ResourceTransfer.lean`. Pengangkutan kerugian
titik-demi-titik mensyaratkan kerugian yang kompatibel pada hasil terminal eksak. Agregasi
tetap dari kerugian tersebut dipertahankan di bawah fondasi ekstensionalitas fungsi
eksplisit. Kontrak-kontrak ini tidak menetapkan pengukuran biaya runtime, pencarian optimal,
aproksimasi probabilistik, atau validitas statistik. Kontrol korupsi menolak overhead yang
dihapus, pekerjaan berbayar yang dibuang, dan substitusi keberhasilan untuk ketiadaan.

## Kepemilikan alokasi bersama {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` adalah model Lean eksternal dari akuntansi alokasi
bersama. Satu slot menandakan satu alokasi; alias mengubah jumlah referensinya tanpa
menggandakan beban byte-nya. Pelepasan akhir menghapus beban tersebut. Penyimpanan pengganti
berdampingan dengan alokasi lama hingga pelepasan, sehingga pemutaran balik mempertahankan
puncak yang tercatat. Racun (poison) memblokir penerimaan baru sambil mempertahankan
otoritas alias dan pelepasan yang ada. Pelanjutan mempertahankan identitas komputasi yang
dipasok ketika kondisi akun dan kapasitasnya berlaku.

`VerumExternalReplay/ResourceWake.lean` memodelkan konsumsi penantian yang memenuhi syarat
sebelum pekerjaan yang dilanjutkan. Perubahan kapasitas di kemudian hari tidak dapat
mengaktifkan kembali gerbang yang telah dikonsumsi tersebut. Penantian alokasi yang masih
terblokir dan batas khusus-bukti yang tidak berubah tetap terblokir. Kesiapan tidak
mencadangkan kapasitas atau menjamin kemajuan: pemilik lain atau kelanjutan yang dilanjutkan
dapat mengonsumsinya, sehingga memerlukan penolakan baru.

`VerumExternalReplay/AdmissionRound.lean` memisahkan kunjungan yang diantrekan dari slot
aktif. Utang matematis eksaknya dapat melampaui satu kata mesin sebesar satu tanpa
membungkus pencacah yang tersimpan. Bukti menetapkan akuntansi kunjungan dan penjumlahan
diagnostik terperiksa; cakupan pemilik FIFO tetap menjadi kewajiban pemanggil terpisah.

`VerumExternalReplay/PaidPrefix.lean` melacak identitas eksak berikutnya dalam awalan
terbeku dari anggota append-only. Penyelesaian mengimplikasikan kunjungan berbayar positif
ke setiap identitas yang ditangkap. Kunjungan tak berbayar, duplikat, dan di luar urutan
tidak dapat melunasi identitas yang belum dikunjungi. Pemanggil asli harus mempertahankan
identitas tersebut dan memasok pengiriman berbayar aktual; bukti tidak mengimplikasikan
kemajuan semantik atau bahwa penjadwal pada akhirnya akan mengirimkan setiap anggota.

Model menjaga maksimum byte yang dapat direpresentasikan tetap eksplisit. Adaptor ekspor
asli `verification/external/lean/check_resource_ledger_export.py` membandingkan cuplikan
akun terbeku dengan operasi pencadangan, pemberian, alias, dan pelepasan yang terbukti. Ia
memeriksa kuota, byte tertahan, puncak, beban kelas, dan jumlah reservasi, mempertahankan
maksimum 64-bit tak bertanda secara eksak. Gerbang regresi mengompilasi ulang model secara
terisolasi, mengaudit aksioma teorema, dan mensyaratkan penolakan semantik atas pengamatan
yang diubah. Kelelahan pemeriksa tidak dihitung sebagai klaim salah yang ditolak.

Ini merupakan hukum model dan pemeriksaan korespondensi berhingga, bukan sertifikat Verum
asli portabel atau bukti keseluruhan implementasi asing. Pencacah penolakan diagnostik,
metadata alokator, penyimpanan muatan bersarang, total memori proses, dan keaktifan
penjadwal berada di luar proyeksi akuntansi ini. Pembukaan kotak (unboxing) mendeskripsikan
muatan setelah predikat kesiapannya kembali; ini tidak mengasumsikan kemurnian callback.
Perubahan runtime baru memerlukan ekspor terikat-sumber baru sebelum mengklaim
korespondensi.

## Membatasi informasi dari partisi biner berhingga {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` memodelkan prediksi Krichevsky–Trofimov biner
tetap dengan probabilitas rasional eksak. Untuk partisi pengamatan berhingga apa pun, ia
membuktikan bahwa kemungkinan bersyarat dibagi kemungkinan induk paling banyak sebesar
koefisien binomial `C(n, k)`, dengan `n` menghitung semua pengamatan dan `k` menghitung
hasil positif. Pemisahan hasil ke dalam sel murni mencapai batas tersebut. Model juga
membuktikan rekurensi prediksi dan kepositifan probabilitas induk.

Hasil positif saja tidak membatasi perolehan informasi. Empat pengamatan positif dan empat
negatif yang dipisah ke dalam sel murni memberikan rasio kemungkinan sebesar 70;
mencampurkan hitungan yang sama ke dalam dua sel seimbang memberikan 18/35. Biaya penamaan
tetap menjadi bagian dari perbandingan: mengalikan faktor harga 20 dengan delapan nama
menaikkan nilainya di atas 70. Contoh penyangkal eksak dan kontrol penolakan semantik
memeriksa perbedaan ini tanpa logaritma titik-ambang.

Ini merupakan bukti model matematis berhingga yang diperiksa oleh Lean. Bukti-bukti ini
tidak membuktikan jaminan statistik setiap saat (anytime), korespondensi dengan penilai
asli, atau akuisisi yang berhasil dari jejak runtime yang hitungan aktualnya belum diekspor.
Eksekusi asli dan term bukti Verum portabel memiliki persyaratan bukti yang terpisah.

## Membangun angka tanpa literal {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` memeriksa iterasi parsial: nol iterasi
mempertahankan hasil awal, iterasi lain menerapkan penerus parsial, dan hasil tak
terdefinisi tetap tak terdefinisi. Induksi membuktikan bahwa nol diikuti oleh penerus
mengekspresikan setiap bilangan asli matematis. Kedua pemeriksa asli dan pemutaran ulang
Lean independen memeriksa inti struktural ini.

`VerumExternalReplay/NumeralPrograms.lean` menghubungkan hasilnya dengan program register
bertipe intrinsik yang ada dan teorema komposisinya. Program tertutup tidak memiliki masukan
dan tipe literalnya kosong. Interpretasi terbatas terpisah mengembalikan angka persis ketika
cocok dengan rentang yang dideklarasikan; penerus pada maksimum bersifat tak terdefinisi.
Untuk rentang 64-bit tak bertanda, ini berarti luapan menolak, bukan membungkus ke nol atau
menghasilkan nilai tak terbatas. Koneksi program-bertipe dan aritmetika terbatas adalah
teorema Lean, bukan primitif asli tambahan atau bukti bahwa enumerator runtime memancarkan
setiap program semacam itu dalam waktu atau memori berhingga.
`VerumExternalReplay/CheckedNumerals.lean` menghubungkan penerus terperiksa model VM
pengamat ke interpretasi terbatas tersebut, termasuk klasifikasi luapan, kesalahan aritas,
dan tipe. Dekoder ekspor runtime yang diperluas menerima instruksi ini secara eksplisit;
dekoder warisan mempertahankan kosakata aslinya.

`verification/external/lean/check_numeral_export.py` memeriksa program numeral asli terbeku,
panggilan bersarang, dan laporan eksekusi batas terhadap model VM. Perbandingan mencakup
setiap register yang dipertahankan, pencacah pengiriman dan panggilan, penyelesaian atau
penolakan, serta lokasi dan alasan penghentian yang tepat. Ia juga memeriksa bahwa pohon
program asli dan terdekode yang diekspor sesuai. Contoh terbeku mencakup numeral tertutup,
penerus terbesar yang dapat direpresentasikan, luapan, aritas salah, dan tipe argumen salah;
laporan yang diubah harus gagal dalam pemeriksaan kernel. Ini merupakan pemeriksaan
korespondensi berhingga. Pendekodean byte portabel, pengikatan dan akuntansi sel-sintaksis,
perilaku alokasi, serta kelengkapan enumerasi runtime memerlukan bukti terpisah.

## Riwayat fisik dan penjadwalan {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` memeriksa hukum universal untuk
mesin keadaan yang pengamatan fisiknya memperbarui keadaan dan kejadian layanannya
membiarkannya tidak berubah. Penghapusan kejadian layanan mempertahankan keadaan akhir
lengkap. Oleh karena itu, dua riwayat dengan pengamatan fisik terurut yang sama, dimulai
dari keadaan yang sama, menghasilkan hasil yang sama. Muatan pengamatan dapat mempertahankan
identitas sumber dan pengenal kejadian fisik; baik urutan maupun identitas muatan tidak
dibuang.

Term-term mengkuantifikasi atas tipe keadaan, pengamatan, dan layanan sembarang pada level
semesta independen. Kedua pemeriksa asli dan pemutaran ulang Lean independen memvalidasi
bukti induktifnya. Kontrol menolak pengubahan keadaan selama layanan, penghapusan
pengamatan, dan pertukaran pengamatan. Sumber yang sesuai adalah
`VerumExternalReplay/PhysicalTransducers.lean`. Pelambatan/pengulangan (stuttering) layanan
adalah bagian dari model matematis ini: menerapkan teorema ke runtime memerlukan bukti
terpisah untuk transisi aktualnya, termasuk kapasitas, luapan, dan perilaku penolakan. Ini
tidak mensertifikasi algoritme kalibrasi atau jaminan statistik.

## Waktu fisik yang dimiliki dan mulai ulang {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` memodelkan jam pengiriman dengan fase siap (ready),
sedang berjalan (in-flight), dan terminal-tertunda (pending-terminal). Sebuah tanda terima
harus cocok dengan asal, episode, dan usia pra-aksi jam tersebut. Langkah atau penolakan
yang diamati memajukan usia sekali; terminal menyetel ulang usia sambil mempertahankan
episode lama hingga penutupan terminal. Pengiriman tak dikenal membiarkan kepemilikan tetap
tertunda. Menerbitkan entri jurnal tidak membuat tanda terima waktu yang belum dikomit
menjadi dapat dibuang, dan pengiriman yang tidak dilacak tetap memblokir mulai ulang selama
tertunda. Mulai ulang yang ditolak mempertahankan jam dan keadaan lokal-episode pemanggil.
Kelelahan episode terperiksa tidak pernah membungkus ke nol.

`verification/external/lean/check_physical_clock_export.py` membandingkan serah terima asli
terbeku dengan operasi-operasi ini. Ia memeriksa kontinuitas keadaan, tanda terima yang
dipertahankan, konsumsi, asal mulai ulang yang baru, dan keadaan mulai ulang yang
diproyeksikan. Korpus yang dipertahankan mencakup eksekusi biasa dan batas aritmetika yang
disuntikkan dengan label eksplisit tepat pada batas 64-bit tak bertanda. Regresi bukti
mengaudit aksioma dan mensyaratkan penolakan semantik terhadap pengamatan yang diubah.

Pengekspor Lean menyediakan bukti korespondensi asli berhingga. Pemeriksaan Rust
terikat-sumber pelengkap mengeksekusi metode jam produksi melalui
[Kani](https://model-checking.github.io/kani/usage.html), menggunakan bilangan bulat
lebar-penuh simbolik dan identitas `Arc` pustaka standar yang sebenarnya. Pemeriksaan ini
menguji kepemilikan primitif, pelestarian mulai ulang yang ditolak, asal yang baru, tanda
terima yang ditolak yang dipertahankan, dan luapan terminal di seluruh masukan yang diterima
oleh harness-nya. Kasus keterjangkauan yang diwajibkan melatih batas aritmetika dan cabang
penolakan; penjaga yang sengaja dirusak, pemeriksaan asal, dan perilaku luapan harus
menghasilkan contoh penyangkal.

[Regresi jam asli](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
yang dapat dieksekusi juga memeriksa bahwa konsumsi yang berhasil mempertahankan tepi eksak
di `Applied`, bahwa bukti terminal tidak dapat menghasilkan penerus detak (tick), dan bahwa
mulai ulang yang diterima membatalkan titik-titik yang dipertahankan dari asal lama. Byte
sumber produksinya dicocokkan dengan tanda terima build asli yang sama yang digunakan oleh
korpus jejak.

`verification/external/kani/rust_replay.py` mempertahankan byte sumber eksak, pemilihan
sumber eksplisit, harness, identitas rantai alat (toolchain), dan hasil verifikasi mentah.
Ia menolak kewajiban yang hilang, asersi kontrak yang tidak dapat dijangkau, dan cakupan
wajib yang tidak terpenuhi. Hasil simbolik eksternal ini terpisah dari sertifikat kernel
Verum atau Lean. Pemilihan sumber dan asumsi harness tetap menjadi bagian kontrak yang dapat
ditinjau; hash sumber tidak membuktikan bahwa spesifikasi memadai.

Pemeriksaan primitif ini menggunakan semantik Rust sekuensial dan memercayai kompilator,
model pustaka-standar/alokator, dan pemecah. Pemeriksaan tersebut tidak memverifikasi
penyisipan (interleaving) konkuren, komposisi pemanggil organisme lengkap, atau keaslian
penangkapan. Disiplin afine API tanda terima privat ditegakkan oleh pemeriksa tipe Rust.
Eksekusi baru yang dideklarasikan tidak mensertifikasi bahwa dunia eksternal disetel ulang,
dan hukum-hukum ini tidak menetapkan periode berhingga ataupun representasi faktor berhingga
dari dunia tersebut.

## Siklus pengamat lintas transisi fisik {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
menghubungkan model kepemilikan pengamat dan jam fisik. Faktor fase berhingga harus maju
pada setiap pembaruan yang diterima dalam invarian-nya dan menentukan pembacaan untuk setiap
kueri. Menggemakan usia kueri eksternal tidak memenuhi kontrak otonomi ini. Faktor tersebut
tidak harus memiliki periode minimal atau menerima setiap masukan yang mungkin.

Langkah berpasangan mengikat kedua tanda terima ke satu identitas pengiriman yang
dipertahankan, masukan aktual, potongan pengamat eksak, dan transisi fisik yang dikomit.
Sebuah detak (tick) mempertahankan offset fase relatif dari keadaan dan usia yang
dipertahankan jangkar. Usia fisik tidak harus sama dengan fase pengamat modulo periode.
Langkah terminal tetap mengomit pembaruan pengamat, lalu membatalkan jangkar usia. Eksekusi
baru yang diterima mengubah asal jam dan membatalkan jangkar tersebut sambil mempertahankan
keadaan pengamat; mulai ulang yang ditolak mempertahankan keduanya. Penjangkaran ulang
menggunakan fase aktual dari keadaan yang dipertahankan dan tidak dapat memfabrikasi fase
nol.

Ini merupakan hukum model kondisional universal, dengan kontrol penolakan semantik untuk
penerus palsu, pengiriman asing, alokasi basi, dan penyetelan ulang yang direkayasa. Adaptor
asli harus menetapkan bahwa identitas pengiriman privat mengautentikasi kedua tanda terima
dan masukannya, dan bahwa evaluasi pengamat aktual mengimplementasikan faktor fase. Contoh
terbeku saja tidak dapat melunasi kewajiban tersebut. Hukum-hukum ini tidak menetapkan
periode dunia fisik maupun penemuan otomatis faktor yang sesuai.

`verification/external/lean/check_source_cycle_export.py` menggabungkan tanda terima
persiapan dan komit VM asli dengan pengiriman yang ditangkap, tanda terima fisik yang
dikonsumsi, dan transisi jam yang diterapkan. Ia memeriksa nilai pembawa dan laporan
eksekusi lengkap, identitas alokasi eksak, inspeksi publik, bagian tertunda, dan pelestarian
mulai ulang. Aksi yang salah tidak dapat menjadi pasangan yang valid hanya karena pembaruan
otonom menghasilkan nilai penerus yang sama.

Untuk program primitif dan panggilan-leksikal yang didukung, adaptor secara independen
memeriksa seluruh jejak masukan eager dan membuktikan kesesuaian eksekusi di bawah perubahan
pada masukan eksternal yang dikecualikan. Pembacaan eksternal yang tidak digunakan tetap
mencegah sertifikat ini. Bendera otonomi yang diekspor saja tidak menyediakan bukti apa pun.
Argumen tersebut menggunakan semantik primitif tetap dan pengikatan yang valid secara
independen; efek asing, keaslian penangkapan, dan cakupan pemanggil lengkap tetap menjadi
kewajiban implementasi.

Pemutaran ulang keanggotaan tertunda menurunkan pembaruan yang berlalu dari rantai komit
yang tercatat dan memeriksa ringkasan terikat dan indeks pembawa akhirnya. Ia tidak
menyimpulkan riwayat dari ringkasan. Tanda terima kerja asli harus menjaga hibahnya; laporan
eksekusi menggunakan anggaran verifikasi eksplisit, tanpa mengklaim merekonstruksi debit
sumber daya asli. Awalan yang dihilangkan dan kontrol sintetis tetap menjadi cakupan bukti
eksplisit.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
membuktikan bagaimana hasil keanggotaan tertunda dapat mengikuti graf transisi deterministik
tertutup dengan jalur awal dan siklus berulang. Untuk pembawa berukuran `N` yang keadaan
akhirnya kembali ke indeks `c`, ia merepresentasikan sejumlah `k` pembaruan dengan
`min(k, N)` dan `k mod (N - c)`. Hukum transport mempertahankan jalur awal sebelum
menerapkan modulus siklus, bekerja dari setiap indeks pembawa, dan membuktikan komposisi
inkremental eksak. Aritmetika terjaga membatasi nilai yang tersimpan dan menghindari
penjumlahan dua residu lebar-penuh.

Ringkasan ini merepresentasikan fungsi transisi, bukan riwayat atau jumlah komit yang unik:
putaran siklus lengkap dapat memiliki ringkasan yang sama. Pemeriksaan kepemilikan dan
revisi aktual tetap harus menegakkan satu kenaikan per pembaruan yang dikomit. Bukti
menyediakan kontrak aritmetika untuk mengangkut analisis tertunda; ia tidak menetapkan
kemajuan penjadwalan asli, korespondensi implementasi, atau siklus dunia fisik.

[Pemutaran ulang aritmetika berbasis kompilator](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
menghubungkan implementasi transport asli terbeku ke model ini. Ia mengompilasi sumber Rust
terpilih yang sebenarnya ke MIR, menerjemahkan operasi tak bertanda dan alur kontrol yang
didukungnya, dan memeriksa aritmetika yang dihasilkan dengan Lean. Bukti mencakup semua
keadaan 64-bit yang memenuhi invarian lasso dan hitungan berlalu logis sembarang. Penjaga
luapan, pemeriksaan pembagian-dengan-nol, dan kegagalan keanggotaan asli tetap eksplisit.
Pemeriksaan batas asli dan mutasi semantik yang dikompilasi terpisah melengkapi bukti
universal.

Adaptor ini mendukung himpunan bagian skalar asiklik terbatas dan menolak instruksi yang
tidak didukung. Kompilator Rust, pemilihan sumber yang ditinjau, dan penerjemah MIR tetap
menjadi komponen frontend tepercaya; kernel Lean memeriksa bukti yang diterjemahkan. Hasil
pelengkap ini belum memiliki sertifikat Verum asli. Ia tidak mensertifikasi kode mesin Rust,
program asing umum, atau pemanggil yang memajukan dan mengonsumsi ringkasan. Batas waktu dan
kegagalan alat tetap bersifat tidak meyakinkan, dan tidak dapat memenuhi kontrol penolakan
semantik.

## Partisi konstruksi kanonik {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` mempartisi setiap tupel berhingga tak kosong dari ID
kedatangan anak berdasarkan ID maksimumnya dan posisi pertama yang mencapai maksimum
tersebut. Posisi sebelum jangkar berkisar secara ketat di bawah maksimum; posisi setelahnya
boleh sama dengan maksimum. Pemilih konstruktif membuktikan cakupan lengkap dan keterpisahan
(disjointness) untuk aritas sembarang, termasuk maksimum berulang.

Predikat penerimaan eksak, seperti batas ukuran-pohon, mempertahankan partisi unik ini untuk
tupel yang diterima. Hal ini memungkinkan wilayah Kartesius berhingga dijadwalkan secara
inkremental tanpa memerlukan lapisan ukuran lengkap terlebih dahulu. Hukum-hukum ini
menyangkut ID tak berubah dan partisi matematis; semuanya tidak menetapkan penanganan luapan
asli, keadilan penjadwal, batas sumber daya, atau kebenaran program yang dihasilkan. Tupel
kosong memerlukan kasus konstruktor nullari terpisah.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
membuktikan peringkat untuk blok alternatif terurut dan kata instruksi Kartesius. Suatu
alternatif menempati `pool^arity × product(child cardinalities)` nama. Alternatif primitif
dan panggilan yang sudah ditangkap memiliki bobot anak satu; keluarga anak kosong membuat
seluruh blok alternatifnya kosong. Memilih hanya himpunan bagian datar mempertahankan radiks
berbobot penuh dari katalog asli.

Hukum-hukum ini menetapkan cakupan, injektivitas, dan batas peringkat, langkah aritmetika
`rank′ = rank × radix + digit`, dan blok panjang kumulatif yang saling lepas termasuk
pemilihan keluaran. Alamat sebelumnya tidak perlu dienumerasi. Hitungan anak harus eksak:
batas bawah jenuh tidak menentukan sebuah ordinal. Penerapan hukum-hukum ini ke runtime juga
mensyaratkan katalog tak berubah, kepemilikan faktor, dan pengurutan yang sama seperti
enumerasi dan penyandian aslinya.

## Layanan FIFO dengan pekerjaan yang dapat dilanjutkan {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` memperluas model layanan FIFO bersama dengan
langkah mikro kepala-tertahan (held-head). Kedatangan ditambahkan sementara pemilik terpilih
tetap berada di kepala; kuantum yang selesai menghapus pemilik tersebut atau mengantrekannya
kembali setelah kedatangan yang sudah diterima. Penolakan pekerjaan atau penyimpanan
mempertahankan antrean dan tidak dihitung sebagai layanan yang selesai.

Pemilik yang sudah berada dalam antrean berhingga menerima layanan selesai dalam satu
kuantum per pendahulu awal ditambah miliknya sendiri, asalkan setiap kuantum di antaranya
memiliki saksi penyelesaian berhingga. Penerapan premis ini mensyaratkan penyimpanan yang
dipertahankan, hibah pekerjaan dan penyimpanan yang pada akhirnya dapat digunakan, masukan
terbeku berhingga, dan callback primitif yang berakhir. Awalan jeda sembarang tidak
memberikan jaminan layanan. Batas ini menghitung kuantum yang diselesaikan; ia tidak
menyediakan latensi tetap, penerimaan kandidat yang dijamin, retensi tak terbatas dalam
memori tetap, atau penyempurnaan Rust.

`VerumExternalReplay/WorkDrain.lean` membuktikan akuntansi untuk kunjungan layanan luar
menggunakan hibah kerja callback yang ada. Hibah positif diteruskan ke callback tanpa
perubahan; sisa pekerjaannya tidak boleh bertambah. Jika ia tidak membelanjakan apa pun,
serah terima mengonsumsi satu unit. Jika tidak, tidak ada beban tambahan. Biaya kunjungan
eksak adalah `max(1, native work spent)`, dengan sisa nonnegatif yang secara ketat lebih
kecil. Beban luar ini tidak menagih ulang perubahan fase tak berbayar di dalam callback.

Untuk setiap urutan berhingga yang diterima, biaya kunjungan ditambah sisa akhir sama dengan
hibah awal. Baik jumlah keduanya maupun jumlah kunjungan dibatasi oleh hibah tersebut;
menggabungkan putaran mempertahankan kesamaan. Hibah nol tidak menerima kunjungan. Overhead
administratif dapat bervariasi dengan pemartisian hibah. Hukum aritmetika ini tidak
menetapkan penghentian callback, pelestarian kepemilikan, atau korespondensi implementasi
asli.

## Mencadangkan bukti sebelum komputasi {#reserving-evidence-before-computation}

Komputasi yang ditangguhkan harus mempertahankan deklarasi yang menentukan anggaran
buktinya. `verification/certificates/check_predeclared_evidence.py` memeriksa hukum model
untuk indeks reservasi yang meningkat dan injektif, reservasi yang tidak berubah saat
penyelesaian, dan penolakan tanpa mengembalikan indeks. Deklarasi adalah nilai tak berubah:
ia dapat memuat sumber, asal, akhir kalibrasi, tanda tangan, alamat keluarga, dan kriteria.
Menyelesaikan komputasi dalam urutan berbeda tidak menetapkan indeks reservasi baru baginya.

Penyangga terurut mempertahankan reservasi dan urutan baris eksaknya. Penambahan batch
berkomposisi melalui penggabungan (concatenation); menjeda membiarkan awalan tidak berubah,
dan transfer mempertahankan awalan tersebut. Penyangga validasi terpisah dimulai kosong pada
batas pemilihan yang dipasok. Hukum struktural ini memiliki term bukti portabel yang
diperiksa oleh kedua pemeriksa asli dan pemutaran ulang Lean independen.

`VerumExternalReplay/PredeclaredEvidence.lean` juga membuktikan hukum penerimaan dan
akuntansi risiko eksak. Transisi terikat-sumbernya menolak sumber asing, ordinal baris yang
tidak meningkat, dan kapasitas yang habis. Kalibrasi mencatat baris terakhir yang
dikonsumsi, sehingga baris uji coba harus memiliki ordinal yang secara ketat lebih besar.
Pemilihan mencatat ordinal fisik berikutnya: validasi menerima ordinal tersebut dan yang
berikutnya, sambil mempertahankan pemeriksaan sumber, urutan, dan kapasitas yang sama.
Alokasi rasional `1 / ((j + 1) * (j + 2))` memiliki total massa awalan-berhingga paling
banyak satu, termasuk awalan dengan reservasi yang dilewati. Ekstensi aritmetika dan
penerimaan ini adalah bukti Lean; ekstensi tersebut bukan primitif aritmetika tambahan dalam
pemeriksa term asli.

`verification/external/lean/check_predeclared_export.py` memeriksa cuplikan deklarasi dan
pemilihan terbeku terhadap hukum-hukum ini. Ia membandingkan identitas deklarasi, ordinal
berbayar asli, sumber dan asal yang dipertahankan, awalan sampel terurut, kapasitas, masukan
ter-cache versus masukan yang diturunkan secara independen, dan penerimaan validasi. Untuk
baris prapemilihan yang ditolak, ia memeriksa bahwa penjaga sumber, urutan, dan kapasitas
biasa akan menerimanya, sementara garis depan pemilihan menolaknya dan mempertahankan
penyangga. Baris baru pertama harus lolos penjaga yang sama dengan garis depan diberlakukan.
Tanda tangan yang hilang tetap hilang; bidang null yang cocok tidak dapat menetapkan tanda
tangan. Laporan mencantumkan kewajiban yang belum diverifikasi, termasuk teks diagnostik
penolakan, sumber pengganti lintas-epoch, semantik kriteria, dan kardinalitas tata bahasa
eksak.

Penerapan model ke suatu program memerlukan saksi terekspor untuk deklarasi terbeku aktual,
asal-usul baris, penolakan sumber daya, dan batas pemilihan. Model saja tidak menetapkan
konsumsi tunggal sumber daya runtime, independensi statistik, atau bahwa validasi dimulai
setelah pemilihan fisik.

## Masukan tidak tepercaya dan batas {#untrusted-inputs-and-limits}

Gunakan adaptor proses untuk artefak yang tidak tepercaya. Adaptor memulai proses anak baru
sebelum mengurai term, membersihkan variabel lingkungan yang diwarisi, dan menuai (reap)
anak tersebut saat selesai, galat, atau habis waktu. Induk memvalidasi profil logis worker,
identitas pemeriksa, kebijakan sumber daya, dan konsistensi hasil. Metadata bukti tidak
dapat memilih atau memperbesar anggaran pemverifikasi.

Kebijakan penerimaan bawaan mengizinkan masukan 1 MiB, 65.536 simpul term dan semesta, dan
kedalaman struktural logis 128. Pemeriksaan amplop JSON iteratif membatasi penyarangan fisik
sebelum pendekodean; batas logis diperiksa secara terpisah. `verum_source_proof` menerapkan
pemeriksaan amplop JSON tumpukan-`O(1)` iteratif yang sama (`REPORT_JSON_NESTING_LIMIT` /
`RECEIPT_JSON_NESTING_LIMIT`) bersama batas struktural `AdmissionLimits` dalam
`SourceReport::decode_bounded` dan `SourceReport::decode_for`, sehingga laporan bukti
berseri yang valid dan tanda terima Studio yang dipersistenkan yang lebih dalam dari 128
kontainer JSON dapat didekodekan dengan bersih pada tumpukan biasa tanpa membentur batas
pengurai 128-kontainer yang tetap. Kebijakan worker bawaan mengizinkan waktu dinding lima
detik, waktu CPU tiga detik, tumpukan 16 MiB, keluaran 64 KiB, dan ambang penghentian memori
512 MiB. Ini adalah nilai bawaan pemverifikasi, bukan batas ukuran teorema matematis.

Pemanggil memilih kebijakan secara eksplisit. Untuk contoh identitas di atas:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

CLI juga menerima `--max-bytes`, `--max-depth`, `--cpu-seconds`, `--memory-bytes`,
`--stack-bytes`, dan `--output-bytes`. Integrasi tertanam menggunakan
`process::replay_with_limits` dengan nilai `limits::ReplayLimits`. Pemutaran ulang tepercaya
langsung menggunakan `admission::replay_with_limits` dengan `limits::AdmissionLimits`.
Kebijakan eksplisit tidak dijepit secara diam-diam ke nilai bawaan. Batas OS yang diwarisi
dapat memberlakukan batas atas yang lebih ketat, yang dicatat oleh worker. Konfigurasi
batas-proses yang tidak didukung tidak mundur ke pemutaran ulang tak terbatas.

Laporan membedakan `accepted`, `rejected`, `unsupported`, `resource_exhausted`, dan
`inconclusive`. Kelelahan anggaran struktural atau proses yang diketahui adalah
`resource_exhausted`; worker yang tidak tersedia, crash, atau respons worker yang tidak
valid adalah `inconclusive`. Kode keluar adalah 0 untuk penerimaan, 1 untuk penolakan, 2
untuk permintaan tidak didukung atau kesalahan penggunaan, 3 untuk kelelahan sumber daya,
dan 4 untuk hasil yang tidak meyakinkan. Baik kelelahan maupun hasil tidak meyakinkan tidak
menetapkan bahwa teorema tersebut salah. Meningkatkan anggaran memberi wewenang lebih banyak
pekerjaan pemeriksaan; hal itu tidak memasok bukti yang hilang.

Sistem Unix yang mendukung batas ruang-alamat menegakkan batas yang dipilih. macOS
menggunakan pemantauan memori residen bersampel: ambang dapat terlampaui di antara sampel
dan bukan jaminan alokasi seketika. Penerapan yang mensyaratkan batas memori agregat keras
harus sebagai tambahan membatasi layanan worker pada tingkat OS atau kontainer.

Pemutaran ulang asli pertama-tama memeriksa penilaian melalui substitusi eksplisit, lalu
melalui normalisasi dengan evaluasi. Setiap algoritme melacak premis pengetikan yang masih
perlu ditetapkannya pada tumpukan kerja eksplisit. Jika derivasi menghabiskan anggaran
premisnya, laporan membawa `resource_exhausted` dengan kode diagnostik `derivation_limit`.
Pemeriksa substitusi secara terpisah melaporkan `normalization_limit` ketika reduksi
weak-head kehabisan langkah. Kedua hasil membiarkan penilaian tetap terbuka.

Pemutaran ulang Lean independen menjalankan aturan pengetikannya sendiri dan melaporkan
batas sumber dayanya sendiri. Anggaran kedalaman rekursinya serta anggaran premis dan
reduksi pemeriksa asli menghitung operasi yang berbeda. Gunakan pemutaran ulang terisolasi
untuk masukan tidak tepercaya guna membatasi waktu CPU dan memori juga.

Kontrol sertifikat portabel mensyaratkan vonis semantik yang selesai dari pemeriksaan asli
dan independen. Rangkaian kosong, hasil tidak didukung, pemeriksaan yang kehabisan sumber
daya, dan laporan tidak konsisten menggagalkan gerbang. Kampanye diferensial juga
mensyaratkan pekerjaan tak kosong dan setidaknya dua pemeriksa terdaftar yang berbeda.
Kesesuaian antar algoritme adalah bukti regresi, bukan bukti keabsahan kernel.

Tanda terima pemutaran ulang portabel mengikat UUID pemanggilan baru ke rangkaian eksak,
hasil yang diharapkan, fondasi, sumber produsen, dan hash eksekutabel pemeriksa. Gunakan
`--run-id` dengan UUID baru buatan pemanggil untuk alur kerja otomatis; jangan pernah
menggunakannya kembali pada percobaan ulang. Publikasi menggunakan penggantian atomik.
Pekerjaan yang terganggu tetap `running` atau `failed`, dan tanda terima per-eksekusi
tinggal di samping laporan dalam direktori `.runs`-nya. Konsumen menggunakan
`certificate_runner.require_replay_report` dengan ID eksekusi yang diharapkan, manifes
permintaan, dan kode keluar proses. Perbandingan permintaan mempertahankan nilai JSON eksak
pada setiap kedalaman: `true`, `1`, dan `1.0` tidak dapat saling menggantikan. Jalur berkas,
tanda terima lama, atau kode keluar saja tidak dapat menetapkan bahwa pemutaran ulang yang
diminta telah selesai.

Artefak audit CLI warisan tidak memiliki pengikatan masukan/eksekusi semacam itu.
`verum audit --bundle` mencatat status eksekusi gerbang saat ini dan identitas eksekutabel,
dan tidak memuat berkas-berkas tersebut sebagai bukti. Bidang `checks_passed`-nya
mendeskripsikan eksekusi gerbang yang dikonfigurasi; `l4_load_bearing` bernilai false.
Penerimaan bukti independen tetap mensyaratkan pernyataan eksak, asumsi, dan sertifikat yang
diperiksa.

Level semesta menggunakan bilangan bulat terbatas untuk serialisasi ringkas dan penerus
terstruktur untuk nilai yang lebih besar. Lebar bilangan bulat tidak membatasi hierarki
semesta. Kedua algoritme asli dan pemutaran ulang Lean independen memeriksa pembentukan
biasa pada level-level ini, termasuk jenis dari tipe yang diklaim, tanpa pengecualian
luapan. Teorema penerus Lean membuktikan kenaikan eksak dan pertumbuhan ketat. Implementasi
offset ringkas aktual bersifat total secara struktural; Lean membuktikan denotasi eksak,
pelestarian literal wire terbatas, dan pembatalan offset bersama di bawah kondisi
domain-wire yang dideklarasikan. Ekstraksi dan penghapusan awalan juga bersifat total secara
struktural. Lean membuktikan bahwa menghapus awalan yang tersedia mengurangi tepat sebesar
jumlah tersebut, mempertahankan literal wire yang valid, dan memulihkan denotasi asli ketika
awalan ditambahkan kembali. Kondisi ketersediaan bersifat esensial: penghapusan berlebih
tidak dijustifikasi oleh pengurangan bilangan-asli terpotong. Perataan maksimum dan
perakitan ulang adalah fungsi total dalam pemeriksa Lean. Buktinya mempertahankan maksimum
berhingga lengkap, termasuk masukan kosong dan penghapusan nol, serta mempertahankan
sintaksis wire yang valid di bawah kondisi masukan-valid. Hukum-hukum ini tidak menetapkan
keabsahan seluruh penormal level atau pemeriksa tipe.

## Ruang lingkup bukti {#scope-of-the-evidence}

Penerimaan menyangkut secara tepat penilaian formal yang dipasok. Penerimaan tidak mensertifikasi bahwa teorema prosa telah diterjemahkan dengan benar, bahwa program runtime mengimplementasikan model matematis, atau bahwa kutipan eksternal dan tepi graf merupakan premis yang valid. Elaborasi sumber dan teori yang diimpor memerlukan kontrak dan bukti terpisah.

Sistem pengetahuan harus mengikat hasil pemutaran ulang ke artefak sumber, revisi, dan
pemeriksa yang tepat. Byte yang berubah memerlukan pemutaran ulang lain. JSON yang diimpor
yang mengklaim verifikasi berhasil tidak pernah boleh dipercaya sebagai pengganti
menjalankan pemeriksa. Kemutakhiran dependensi dan validitas bukti adalah properti terpisah:
bukti satu pernyataan eksak tidak menjustifikasi pernyataan yang telah disunting.
