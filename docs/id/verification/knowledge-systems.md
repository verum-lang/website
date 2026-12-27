---
sidebar_position: 5
title: Profil Verifikasi Sistem Pengetahuan
description: Profil suku pembuktian yang dapat direproduksi serta kontrak integrasi eksplisit bagi Noesis dan sistem lain yang mengelola teori, asumsi, dan bukti verifikasi.
locale: "id"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/id/docs/verification/knowledge-systems"
---

# Profil Verifikasi Sistem Pengetahuan {#knowledge-system-verification-profile}

Sebuah sistem pengetahuan memerlukan lebih dari sekadar bidang Boolean “terverifikasi”. Sistem tersebut harus
menyimpan apa yang telah diperiksa, di bawah asumsi mana, melalui mekanisme apa,
dan apakah pemeriksaan itu selesai. Halaman ini mendefinisikan profil Verum yang sempit dan dapat
direproduksi serta persyaratan antarmuka untuk menggunakannya di Noesis.
Pemeriksa asli yang portabel dan pengelaborasi sumber bercakupan telah tersedia.
Noesis mengintegrasikan keduanya melalui pekerja berbatas; penanda keberhasilan yang tersimpan tidak pernah
menggantikan pemutaran ulang artefak eksak.

## Mulai cepat {#quick-start}

Modelkan laporan terstruktur `Accepted` / `Rejected` yang dikembalikan saat memvalidasi pernyataan suku-pembuktian tertutup:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## Profil suku pembuktian minimal {#the-minimal-proof-term-profile}

Masukannya adalah sertifikat JSON `.vproof` tertutup yang berisi `term` dan
`claimed_type`. Otoritasnya adalah
`verum_proof::proof_checker::Certificate::verify` (diekspor ulang oleh
`verum_kernel`), yang diekspos oleh
`verum check-proof`. Kalkulusnya mencakup fungsi bergantung, pasangan
bergantung, dan tipe identitas dengan induksi identitas berbasis penuh. Kalkulus ini tidak memiliki
aksioma sembarang atau konstruktor saksi-solver.

Pada tingkat suku pembuktian, asumsi yang didukung dapat berupa pengikat Π eksplisit
dalam teorema bersyarat. Fondasi atau konstruksi yang tidak didukung memerlukan
profil pemeriksa lain yang dideklarasikan; tag fondasi tidak dapat memperluas
aturan inferensi dari profil ini.

### Profil sumber Verum eksak {#exact-verum-source-profile}

`verum_source_proof` menggunakan FastParser produksi dan interpretasi logis
eksplisit, `verum-source-pi-id/1`. Modul ini mempertahankan konteks pengikat bertipe yang
terurut dengan identitas stabil sebelum menurunkan ke suku de Bruijn asli.
Tipe, nilai, premis eksplisit, dan nama semesta tetap terpisah. Pernyataan
tertutup mencakup **semua** parameter: menerima `Π(h : P). P`
tidak membuktikan `P` tanpa `h`.

Transpornya adalah amplop JSON ketat yang berisi `profile`, `source` (teks
UTF-8 Verum aktual), dan `declaration` (deklarasi tingkat atas yang dipilih).
Ini adalah pembawa sumber, bukan bahasa teorema kedua. Sebuah contoh kecil:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

Dalam **profil logis** ini, tipe fungsi melambangkan fungsi bergantung total.
Hal ini tidak mensertifikasi terminasi atau kontrak dari fungsi yang dapat dieksekusi secara sembarang.
Fragmen yang didukung mencakup tipe/semesta eksplisit, keluarga fungsi
bergantung, hipotesis hukum bergantung peringkat-2 khusus-meta (`fn<i: meta X>() -> E(...)`,
diinstansiasi langsung melalui penerapan suku eksplisit `law(j)` tanpa argumen
runtime tiruan dan dielaborasi ke produk bergantung yang sama dengan
`forall i: X. ...`), penerapan, tipe kesamaan/identitas, dan konstruktor bukti yang didukung.
Sebagai contoh:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

Nama yang tidak dikenal akan ditolak; impor dan aksioma tingkat atas yang tidak terkait tidak
diterima secara diam-diam ke dalam konteks teorema yang dipilih. Impor pustaka, efek,
definisi rekursif, dan sintaks yang tidak didukung memerlukan perluasan terperiksa tersendiri.

### Transpor kesamaan dan taktik bercakupan {#equality-transport-and-scoped-tactics}

Profil ini mendukung `intro`, `rewrite`, `cases` dan `induction` identitas,
`exact`, `assumption`, `reflexivity`, dan komposisi sekuensial dengan `;`. Setiap bukti yang berhasil menghasilkan
sertifikat asli biasa, yang diperiksa oleh substitusi maupun normalisasi dengan evaluasi.
Sebagai contoh, kesamaan dua indeks mentranspor suatu nilai di antara tipe yang bersesuaian
dalam sebuah keluarga bergantung:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` mengganti kemunculan titik ujung kiri dari `h` di dalam tujuan dengan
titik ujung kanannya; `rewrite < h` membalikkan arah ini. Pencocokan menggunakan
struktur suku bercakupan, termasuk identitas pengikat, alih-alih teks pengidentifikasi.
`intro(name)` memperkenalkan satu pengikat fungsi bergantung; `intro(x, y)` memperkenalkan
dua pengikat. `intro` tanpa nama membuat satu pengikat anonim yang dapat digunakan oleh `assumption`.
Urutan bersarang mempertahankan cakupan ini. Sebuah bukti harus menutup tujuan yang tersisa;
urutan yang belum selesai dan taktik setelah bukti yang tuntas akan ditolak.

Anotasi kuantor berbagi pengurai tipe reguler, termasuk keluarga
bergantung dan tipe identitas. Hal ini memungkinkan suatu bukti memperkenalkan hipotesis kesamaan
langsung dari pernyataan berkuantornya:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Beri tanda kurung pada pengikatan ketika tipenya berisi nama berkualifikasi: di luar tanda
kurung tersebut, titik pertama mengakhiri anotasi dan memulai badan berkuantor.
Titik di dalam argumen tipe berbatas tetap menjadi bagian dari nama berkualifikasinya.

Penulisan ulang membangun sebuah keluarga tipe dan mentranspor bukti melalui eliminator
identitas asli. Jalur terbalik diturunkan menggunakan aturan yang sama, tanpa
aksioma simetri. Keluarga yang dibangun itu sendiri harus bertipe baik: mengubah suatu
indeks tidak dapat secara diam-diam mengetik ulang nilai lokal yang bergantung pada indeks aslinya.
Menulis ulang hipotesis dengan `at` dan pencocokan implisit melalui konversi berada di luar
profil ini. Pemeriksaan kernel akhir tetap menggunakan kesamaan definisional.

### Induksi identitas bergantung-bukti {#proof-dependent-identity-induction}

Sebuah bukti kesamaan dapat muncul dalam properti yang sedang dibuktikan. Untuk jalur
`path: Path<a>(x, y)`, induksi identitas berbasis memeriksa keluarga yang bergantung pada
kedua hal: titik ujung `y` dan jalur itu sendiri. Bukti pada titik dasar, dengan
refleksivitas, meluas ke setiap titik ujung dan jalur:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` membangun bukti refleksivitas dari `Path<a>(x, x)` dalam
profil logis ini. Konstruktor ini tidak memperkenalkan asumsi apa pun. `induction path` mengabstraksi
jalur dan titik ujung kanannya dari tujuan lalu mereduksi kewajiban yang tersisa
ke kasus refleksif. Di sini `exact(base)` memasok bukti tersebut. `cases path`
ekuivalen untuk bukti identitas; keduanya dapat dikomposisikan dengan `intro` dan taktik
lain yang didukung. Aturan yang sama mendukung keluarga di semesta eksplisit yang berbeda.

Sertifikat asli berisi `IdElim(motive, base, path)`. Motifnya memiliki tipe
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`, dasarnya memiliki tipe
`motive(x, Refl(x))`, dan hasilnya memiliki tipe `motive(y, path)`.
Konstruktor ini menghitung menjadi dasar hanya ketika jalur tereduksi ke refleksivitas. Sekadar memiliki
titik ujung yang sama tidak membuat bukti netral menjadi refleksif, dan aturan ini tidak
menegaskan bahwa semua bukti kesamaan berimpit. Konstruktor sertifikat `J` yang ada
mempertahankan semantik transpor bergantung-titik-ujungnya.

### Hipotesis lokal bergantung {#dependent-local-hypotheses}

Induksi identitas secara otomatis menggeneralisasi hipotesis lokal yang tipenya bergantung
pada titik ujung atau bukti kesamaan, termasuk variabel lokal lanjutan yang bergantung pada hipotesis
tersebut. Hal ini bekerja untuk parameter deklarasi dan variabel lokal yang diperkenalkan oleh `intro`,
bahkan ketika nilai bergantung muncul sebelum jalur dalam daftar parameter:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

Motif induksi mengkuantifikasi `value` pada setiap titik ujung. Di cabang refleksif,
`value` memiliki tipe `p(x)`, sehingga `exact(value)` menuntaskan cabang tersebut. Sertifikat yang
dihasilkan mengabstraksi nilai cabang dengan sebuah lambda, melakukan induksi identitas,
dan menerapkan fungsi yang dihasilkan ke `value: p(y)` asli. Teorema tersebut
mempertahankan semua parameter dan asumsi aslinya; tidak ada nilai yang sudah ada yang di-cast
ke tipe lain.

Generalisasi mempertahankan urutan ketergantungan, penutupan leksikal (lexical shadowing), dan parameter
semesta eksplisit. Ia juga menangani hipotesis yang tipenya menyebut bukti kesamaan
itu sendiri, serta dapat dikomposisikan dengan induksi identitas lanjutan. Nama lokal merujuk pada
nilai cabang yang diperkenalkan kembali. Parameter titik ujung dan jalur itu sendiri tetap
tersedia dengan tipe aslinya; gunakan `x` dan `@builtin_refl(x)` saat menyatakan
titik ujung refleksif dan bukti dalam suatu suku cabang.

Pembawa jalur, titik asal tetap, dan parameter yang diperlukannya tetap tidak berubah.
Abstraksi tujuan menggunakan pencocokan struktural bercakupan dan harus menghasilkan keluarga
bertipe baik untuk titik ujung dan jalur sembarang. Keluarga yang bertipe buruk akan ditolak;
generalisasi tidak membenarkan eliminasi loop-tetap ataupun mengidentifikasi bukti
sembarang. Penulisan ulang hipotesis bernama dengan `rewrite ... at ...` tetap merupakan operasi terpisah
yang tidak didukung dalam profil ini. Baik pemeriksa asli maupun pemutaran ulang sertifikat Lean
independen memvalidasi fungsi bergantung dan eliminator identitas yang dihasilkan
menggunakan aturan mereka yang sudah ada.

Bangun pekerja host mandiri tanpa LLVM:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

Toolchain Rust yang terkonfigurasi dalam repositori diperlukan. Host tepercaya menjalankan
`verum-source-replay --worker` dengan amplop sumber pada stdin, melalui
supervisor `verum_proof::process::run_worker` bersama. Eksekusi pekerja memiliki
batas masukan/keluaran, waktu dinding, CPU, tumpukan, dan memori. Penggunaan langsung pekerja
merupakan antarmuka tingkat rendah; supervisor host memasok batas waktu dinding.

Laporan yang berhasil memuat SHA-256 sumber lengkap, rentang byte deklarasi
serta intisari (digest), identitas pengelaborasi, teleskop terurut, kesimpulan bercakupan,
korespondensi semesta, dan keputusan asli. Identitas pengelaborasi mencakup
implementasi pengurai dan penerjemahan; pemeriksa asli memiliki identitas
terpisah. Baik pemutaran ulang substitusi maupun normalisasi-dengan-evaluasi harus sepakat
(di bawah `verum-native/1` atau `verum-native-funext/1` yang dipilih secara eksplisit).
Konsumen mendekode keluaran pekerja melalui `SourceReport::decode_bounded` atau
`SourceReport::decode_for`, yang menerapkan pemeriksaan amplop kontainer JSON bertumpukan-`O(1)`
iteratif (`REPORT_JSON_NESTING_LIMIT`) bersama batas struktural `AdmissionLimits`
sehingga laporan bukti yang sah yang lebih dalam dari 128 kontainer JSON dapat didekode
dengan bersih pada tumpukan thread biasa.
Hash sumber mengidentifikasi masukan; hal itu tidak membuktikan terjemahannya benar.
Orakel pernyataan/suku independen dan uji cakupan adversarial menguji batas tambahan
tersebut.

Noesis menerima pembawa ini sebagai `application/vnd.verum.source+json`. Hanya konfigurasi
awal mula tepercaya yang memilih `--verum-source-checker /absolute/path`; konten korpus
dan permintaan jarak jauh tidak dapat memilih sebuah program. Mesin memeriksa identitas sumber
dan rentang, merekonstruksi pernyataan lengkap dari teleskop, memeriksa
kesamaannya dengan tipe yang diklaim sertifikat, dan mengulangi pemutaran ulang asli menggunakan
pemeriksanya sendiri yang terpasang. Ketidaksepakatan antara pengelaborasi dan pemeriksa asli bersifat inkonklusif.

Ketergantungan Sumber Eksak mempertahankan kutipan dan revisi makalah. Mereka **tidak**
mensertifikasi ekuivalensi semantik antara prosa dan formalisasi. Pemulihan
arsip mempertahankan byte dan tautan tersebut, lalu verifikasi dijalankan kembali.
Laporan untuk satu revisi tidak dapat mensertifikasi bukti yang diubah atau revisi mendatang
melalui cuplikan historis.

### Menemukan lokasi galat sumber {#locating-source-errors}

Laporan sumber yang gagal dapat menyertakan `diagnostic_span`: rentang byte UTF-8
setengah-terbuka dan SHA-256 dari fragmen eksak tersebut. Hash sumber lengkap dan
deklarasi yang dipilih mengikat konteksnya. Rentang tersebut independen dari rentang deklarasi
yang dipilih; galat penguraian modul dapat terjadi di luar deklarasi tersebut.
Rentang kosong menandai titik penyisipan, termasuk akhir masukan.

Konsumen memeriksa batas, batas UTF-8, dan kedua hash sebelum menyorot.
Textarea menggunakan koordinat UTF-16 dan dapat menormalisasi CRLF ke LF: navigasi harus
memperhitungkan proyeksi tersebut tanpa mengubah sumber yang tersimpan. Jika teks,
deklarasi, atau proyeksi tidak lagi cocok, klien meminta pemeriksaan baru
alih-alih mencari kata serupa di tempat lain. Inspektor graf membaca revisi yang
persis diperiksa, tidak pernah diam-diam menggantinya dengan yang terbaru.

Laporan mempertahankan diagnostik pengurai utama atau rentang elaborasi terdalam yang diketahui.
Laporan ini bukanlah daftar galat yang lengkap. Laporan historis tanpa bidang opsional ini
tetap dapat dibaca; laporan yang berhasil menghilangkannya. Koordinat tidak
memberikan otoritas pembuktian. Tanda kurung mengelompokkan ekspresi tanpa menambahkan aturan
logis: suku yang diapit harus lulus pemeriksaan asli yang sama.

### Batas sumber-ke-tujuan {#source-to-goal-boundary}

Deklarasi sumber dan suku kernel yang bertipe benar merupakan masukan yang berbeda.
Jembatan kompilator/taktik yang lebih lama merupakan API yang berbeda dari profil sumber bercakupan
di atas. Batas penerimaannya tetap berlaku:

| Titik masuk | Masukan yang diterima atau penolakan eksplisit |
|---|---|
| `from_theorem_decl` | Proposisi teorema/lema bebas-parameter dan bebas-premis dalam kosakata proposisi yang didukung; parameter generik, parameter nilai, dan klausa `requires` mengembalikan `UnsupportedExpression` |
| `elaborate_theorem` | Menggunakan konversi tujuan yang sama dan memerlukan badan bukti yang didukung; terjemahan tujuan yang tidak didukung tidak menghasilkan sertifikat |
| `from_fn_decl` | Konversi kontrak-fungsi sumber mengembalikan `UnsupportedExpression`; tanda tangan, hasil, relasi badan, dan semantik perangkai tidak disediakan oleh jembatan ini |
| `from_refined_type` | Konversi penyempurnaan sumber mengembalikan `UnsupportedExpression`; tipe dasar dan pengikat aktualnya tidak digantikan oleh `Universe(0)` |
| `VerificationGoal` / `from_refinement` | Konstruksi tujuan formal eksplisit tetap tersedia; `from_refinement` memerlukan `Term` kernel yang dipasok pemanggil untuk tipe dasar dan predikat/konteks yang didukung |

API tingkat rendah memerlukan masukan formal yang bercakupan benar. Mereka tidak
membuktikan penerjemahan dari deklarasi sumber sembarang, dan membangun
suatu tujuan tidak membuktikannya. Pemeriksaan kontrak runtime yang menghadap kompilator dan SMT
merupakan rute terpisah dengan bukti dan batas kepercayaannya sendiri.

Proposisi literal Boolean berada di luar pengkodean yang didukung penerjemah
sumber. CLI melaporkan elaborasi yang tidak didukung sebagai `Skipped`; eksekusi
di mana setiap teorema dilewati akan gagal kecuali `--allow-empty` diminta.
Profil penerimaan tidak boleh menggunakan penimpaan tersebut untuk mengklaim cakupan bukti.

Atom proposisi bebas dapat digeneralisasi sebagai parameter formal buram (opaque);
hal ini berbeda dari menerjemahkan tipe parameter sumber yang dideklarasikan.
Noesis harus mengikat `claimed_type` formal eksak ke pernyataan yang dimaksudkannya.
Label “terverifikasi” dari produsen tidak membuktikan korespondensi tersebut.
[Pengekspor bukti eksternal](./proof-export.md) menolak target bukti sampai pengekspor tersebut dapat
mempertahankan pernyataan sumber bertipe yang eksak.

Batas sumber diimplementasikan dalam
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
dan [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs).

`Certificate.metadata` tidak diperiksa untuk penerimaan logis. Nama
teorema, jalur sumber, label fondasi, atau jumlah sumber daya yang diklaim yang ditempatkan di sana
tidak boleh memberikan otoritas kepada konsumen.

## Mereproduksi penerimaan dan penolakan {#reproduce-acceptance-and-rejection}

Dari salinan checkout bahasa Verum, pilih biner secara eksplisit:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

Sertifikat identitas harus diterima. Sertifikat variabel bebas harus
ditolak dengan diagnostik variabel tak terikat. Kegagalan instalasi,
penguraian, atau proses bukanlah hasil negatif yang diharapkan. Ketika
pemeriksa yang baru dibangun sedang dievaluasi, atur `VERUM_BIN` ke biner eksak
tersebut; berkas eksekusi yang terpasang secara global belum tentu memuat perubahan sumber.

Untuk koleksi sertifikat yang di-check-in dan mekanisme perbandingannya:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Ini adalah pemeriksaan yang berbeda. Audit pustaka menguji sertifikat-sertifikat
yang disimpan. Perbandingan dalam proses mencakup algoritma langsung dan NbE
serta pembungkus berdukungan-manifes di sekitar algoritma langsung. Perbandingan Lean
mengeksekusi pemeriksa referensi Verum yang ditulis dalam Lean; pemeriksaan tersebut
tidak membuktikan setiap teorema Verum dalam logika objek Lean sendiri.
Alat asing yang hilang, masukan yang dilewati, dan ketidaksepakatan pemeriksa harus tetap
terlihat dalam laporan. Noesis harus mewajibkan pemeriksaan yang dipilihnya selesai
sebelum menerbitkan tanda terima penerimaan.

Untuk kepemilikan sumber dan pengujian, lihat
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
dan [contoh kanonik](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples).

## Batas rekonstruksi dari diagnostik {#limits-of-reconstruction-from-diagnostics}

Jika dua riwayat menghasilkan diagnostik tersimpan yang identik tetapi memerlukan jawaban
yang berbeda atas suatu kueri historis, tidak ada dekoder total dari diagnostik tersebut yang dapat menjawab
dengan benar untuk keduanya. Hal ini menuntut kesamaan dari representasi tersimpan **yang lengkap**;
kesamaan dari himpunan bagian bidang yang dipilih tidaklah memadai.
Hasil umum dibuktikan dalam `VerumExternalReplay.DiagnosticFactorization`
dan diperiksa sebagai sertifikat portabel oleh
`verification/certificates/check_diagnostic_fibres.py`. Menerapkannya pada implementasi penyimpanan
atau penggabungan memerlukan bukti terpisah untuk tumbukan proyeksi
dan jawaban yang berbeda. Hasil ini tidak mensertifikasi implementasi tersebut.

## Bukti yang harus dipertahankan Noesis {#evidence-that-noesis-must-retain}

Berikut adalah kontrak konsumen, terpisah dari format kawat `.vproof`
saat ini. Kontrak ini dapat diimplementasikan tanpa bergantung pada SYNARC.

| Catatan | Makna yang diwajibkan |
|---|---|
| Pernyataan | Pernyataan formal eksak, pengkodeannya, dan tautan stabil ke klaim yang dapat dibaca manusia |
| Lingkungan | Asumsi, definisi, impor, serta identitas kontennya; fondasi logis yang dipilih |
| Artefak | Byte sertifikat eksak dan hash konten; asal-usul produsen |
| Profil pemeriksa | Identitas berkas eksekusi, versi pemeriksa/kalkulus, kebijakan pendekodean, dan pemanggilan |
| Kebijakan sumber daya | Batas yang dideklarasikan, penggunaan teramati jika tersedia, hasil batas waktu atau kehabisan |
| Hasil | Diterima oleh profil ini, sertifikat ditolak, atau pemeriksaan tidak lengkap/tidak tersedia, beserta diagnostik |
| Terjemahan | Pernyataan sumber/target dan bukti bahwa makna yang dimaksudkan berkorespondensi |

Sertifikat yang ditolak tidak membuktikan negasi dari teorema yang diklaimnya.
Pemeriksaan yang tidak lengkap tidak membuktikan teorema maupun negasinya. Pemeriksaan yang berhasil
membuktikan keputusan formal di bawah asumsi profil tersebut; pemeriksaan ini tidak
memverifikasi tafsiran bahasa alami atau klaim empiris tentang dunia.

Setiap perubahan ketergantungan menciptakan konteks verifikasi baru. Hasil dapat
digunakan kembali hanya ketika identitas pernyataan, lingkungan, dan kebijakan lengkap masih
cocok, atau transpor terperiksa membuktikan pelestarian yang diperlukan. Judul teorema
atau string sitasi yang identik tidaklah cukup. Pertahankan tanda terima lama
untuk konteks lamanya alih-alih menulis ulang maknanya secara diam-diam.

## Fondasi dan terjemahan {#foundations-and-translations}

`foundation_profile::FoundationDistribution` mengklasifikasikan sitasi kerangka kerja
yang dideklarasikan, melaporkan nama yang tidak terselesaikan, dan memeriksa koleksi berhingga dari
ketidakcocokan yang diketahui. Secara khusus, konflik UIP/univalensi harus
ditafsirkan pada cakupan tipe/semesta yang sama: UIP untuk keluarga himpunan terbatas
berbeda dari menegaskan UIP untuk semua tipe dalam semesta univalen.
Label kategori saja tidak dapat menyelesaikan pembedaan tersebut.

Noesis harus memisahkan lingkungan teori dan menjadikan interpretasi
eksplisit. Untuk terjemahan `T` dari teori `A` ke teori `B`, pelestarian
bukti memerlukan pemetaan yang terjustifikasi dari setiap derivasi sumber yang diterima
`A ⊢ p : P` ke derivasi target `B ⊢ T(p) : T(P)`, dengan asumsi yang diterjemahkan
tercatat. Kesetiaan (faithfulness), konservativitas, dan ekuivalensi adalah
properti yang lebih kuat dan memerlukan argumen tersendiri. Berkas target yang
memperkenalkan `T(P)` sebagai aksioma telah mencatat sebuah asumsi, bukan mentranspor
bukti sumbernya.

Oleh karena itu [ekspor bukti](./proof-export.md) dan
[pemutaran ulang pembukti eksternal](../architecture/external-prover-verification.md)
harus diklasifikasikan berdasarkan artefak yang sebenarnya mereka periksa:
perancah pernyataan, derivasi formal, dan ekspor metateori bersyarat
memiliki kekuatan pembuktian yang berbeda.

## Disiplin sumber daya {#resource-discipline}

Penerimaan sertifikat asli memeriksa cakupan pengikat selama penjelajahan struktural.
Variabel di luar cakupan menghasilkan `unbound_variable` pada tahap `admission`,
termasuk kemunculan dalam argumen yang dibuang, bidang tipe data, dan cabang induksi.
Validasi cakupan yang berhasil tidak menyiratkan keberhasilan pemeriksaan tipe.

Layanan pembuktian menerima artefak yang tidak dipercaya. Batas harus mencakup pendekodean,
ukuran dan kedalaman suku, konversi, alokasi, dan proses luar. Penghitung bahan bakar (fuel)
pada satu rutin reduksi tidak membatasi keseluruhan transaksi verifikasi
atau puncak RAM-nya. Gunakan isolasi proses dan batas sumber daya eksternal
bila pemeriksa yang dipilih tidak memberikan jaminan tersebut.

Kontrak yang dimaksud bersifat monoton dalam pembuktian: menghabiskan anggaran tidak memberikan
otoritas logis baru. Layanan dapat mencoba lagi dengan anggaran yang lebih besar sembari
mempertahankan pernyataan dan lingkungan. Tanda terimanya harus membedakan
upaya berbatas dari penolakan tuntas dan tidak boleh mengubah bentuk normal
yang terpotong menjadi bentuk normal yang ditegaskan.

## Apa yang dimungkinkan oleh arsitektur ini {#what-this-architecture-makes-possible}

Arah Verum yang berguna adalah antarmuka yang seragam dan dapat diperiksa antara
kode yang dapat dieksekusi, suku pembuktian, dan ketergantungan teori. Bagi Noesis, hal tersebut
mendukung beberapa kapabilitas konkret:

- **Penggunaan ulang pengetahuan sadar-asumsi:** mempertahankan hasil mana yang tetap
  tersedia ketika fondasi, definisi, atau teorema yang diimpor berubah.
- **Pekerjaan lintas-teori terperiksa:** memisahkan terjemahan kosakata dari
  interpretasi pelestari-bukti dan mempertahankan kewajiban setiap jembatan.
- **Banyak produsen bukti:** manusia, taktik, solver, dan agen kognitif
  dapat mengajukan artefak melalui antarmuka penerimaan yang sama. Identitas mereka
  tidak mengubah persyaratan bukti.
- **Verifikasi berbatas yang dapat direvisi:** menjaga pekerjaan yang belum selesai tetap dapat ditindaklanjuti,
  dapat direproduksi, dan terpisah dari klaim yang telah mapan.

Ini adalah persyaratan arsitektural dengan antarmuka yang dapat diuji. Penyelesaian
berarti adaptor aktual mempertahankan pembedaan ini melalui impor, pemeriksaan,
penyimpanan, dan pengambilan. Profil ini tidak mengasumsikan pengambil keputusan konsistensi
umum, fondasi universal, atau penerjemahan bukti otomatis.
