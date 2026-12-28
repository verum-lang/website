---
sidebar_position: 4
title: Kernel Tepercaya
description: "Dokumentasi Verum: Kernel Tepercaya."
locale: "id"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/id/docs/verification/trusted-kernel"
---

# Kernel Tepercaya {#the-trusted-kernel}

Verum memiliki pemeriksa term bukti yang kecil dan infrastruktur verifikasi
yang lebih luas di dalam crate yang sama. Halaman ini menjelaskan kalkulus
sertifikat minimal serta mekanisme audit di sekitarnya. Sertifikat yang
diterima menegakkan putusan formal yang diperiksa oleh titik masuk tersebut,
bergantung pada implementasi dan lingkungan eksekusinya.

| Permukaan | Peran |
|---|---|
| `proof_checker` | Pemeriksaan langsung atas sertifikat tipe dependen tertutup dan induksi biasa |
| `proof_checker_nbe` | Algoritma konversi dan pemeriksaan alternatif untuk fragmen yang sama |
| `kernel_v0` dan `KernelRuleId` | Deskripsi bootstrap, manifes aturan, dan persyaratan metateori yang dideklarasikan |

Dokumen [batas arsitektur](../architecture/trusted-kernel.md) membedakan
semua ini dari kalkulus `CoreTerm` yang lebih luas dan atestasi SMT.
Dokumen [profil sistem pengetahuan](./knowledge-systems.md) menjelaskan
penerimaan yang dapat direproduksi dan penggunaannya di Noesis.

---

## Mulai cepat {#quick-start}

Jalankan lema titik tengah terbatas dan fungsi yang dapat dieksekusi yang bersesuaian melalui alur kewajiban pembuktian:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Mengapa LCF, dan mengapa sekecil ini {#1-why-lcf-and-why-so-small}

Jalur term bukti mengikuti prinsip pemeriksa-tepercaya-kecil yang juga
menjadi inti sistem bergaya LCF dan asisten pembuktian modern. Konstruksi
bukti bisa saja kompleks; penerimaannya ditentukan oleh aturan pemeriksaan
yang eksplisit.

1. Sebuah kalkulus tetap menentukan term, putusan, dan aturan konversi.
2. Taktik atau penghasil lain mengusulkan term dalam kalkulus tersebut.
3. Pemeriksa memvalidasi setiap term terhadap tipe lengkap yang diklaimnya.

Argumen kondisionalnya bersifat presisi: jika aturan pemeriksaan ini sahih
serta implementasi dan eksekusinya mempertahankannya, maka term yang diterima
menegakkan putusan formalnya di bawah asumsi yang dinyatakan. Argumen ini
tidak mensertifikasi translasi sumber atau menggantikan saksi solver dengan
derivasi asli. Jalur SMT dan registri yang lebih luas memiliki ketergantungan
kepercayaan tambahan, yang dijelaskan dalam
[referensi batas kernel](../architecture/trusted-kernel.md).

Pemeriksa minimal ini secara sengaja mendukung bahasa yang lebih kecil
daripada kompiler secara keseluruhan. Hal ini membuat kontraknya lebih mudah
diinspeksi, tetapi tidak membuktikan keunggulan ukuran atau kesahihan atas
asisten pembuktian lain. Term tipe penyempurnaan, kubikal, modal, dan
aksioma-SMT tidak serta-merta menjadi dapat diterima hanya karena
implementasinya berbagi crate `verum_kernel`.

---

## 2. Lapisan A — `kernel_v0` (bootstrap sisi-Verum, 10 aturan) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` adalah cermin **berbahasa Verum** dari pemeriksa basis-tepercaya.
Komponen ini berada di `core/verify/kernel_v0/` dan menyertakan:

- Manifes 10-aturan kanonik (satu berkas `.vr` per aturan di bawah
  `rules/`).
- Lema kesahihan di bawah `lemmas/` (satu berkas per lema struktural
  turunan: `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- Bentuk putusan per aturan di `judgment.vr` (tingkat atas berdampingan
  dengan `context.vr` dan `core_term.vr`).

Sepuluh aturan tersebut adalah:

| Berkas | Aturan | Fungsi |
|--------|--------|--------|
| `rules/k_var.vr` | `K-Var` | Pencarian variabel `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Pembentukan semesta `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Pembentukan tipe-Π `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | Pengenalan abstraksi-λ |
| `rules/k_app_elim.vr` | `K-App-Elim` | Eliminasi aplikasi |
| `rules/k_sub.vr` | `K-Sub` | Kumulativitas semesta |
| `rules/k_beta.vr` | `K-Beta` | Konversi-β `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | Kesetaraan-η `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Positivitas ketat (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Penerimaan aksioma kerangka kerja |

Model sumber memaparkan term bahasa-objek mentah melalui `core_term`.
Modul `judgment` memiliki muatan privat dari `Derivation`. Fungsi aturan
memeriksa konteks dan tipe premisnya sebelum membangun hasil. Gunakan
`extend_context` dengan derivasi yang term-nya berupa tipe. Pencarian
variabel mengangkat tipe pengikat tersimpan ke dalam konteks saat ini.
Pengenalan semesta mengembalikan `None` apabila tingkat semesta berikutnya
melebihi `Int.MAX`. Aplikasi mensubstitusikan argumen untuk pengikat di
kodomain dan menolak indeks yang tidak dapat direpresentasikan. Konversi
memutar ulang langkah saksi terarah terhadap tipe yang dibawa oleh derivasi
asli.

`term_of` dan `type_of` mengembalikan nilai opsional. Saksi positivitas
mendeskripsikan deklarasi konstruktor dan tidak memiliki term maupun tipe.
Aksioma maju memiliki tipe yang dideklarasikan dan memerlukan otorisasi
tersegel yang terikat konteks. Pustaka sumber tidak memiliki penerbit
publik untuk otorisasi semacam itu. Pemeriksa bukti asli dan audit manifes
memberikan bukti terpisah dari pemeriksaan tipe modul-modul sumber ini.

Gerbang audit `verum audit --kernel-v0-roster` menelusuri manifes dan
memastikan setiap aturan memiliki berkas `.vr` yang sesuai. Penyimpangan
antara manifes dan sistem berkas merupakan kegagalan pembangunan (build).

`kernel_v0` secara sengaja ditulis dalam sumber Verum, bukan dalam bahasa
implementasi host. Manifes yang ditulis di bawah `core/verify/kernel_v0/`
dikonsumsi oleh `KernelV0Kernel` — slot pembungkus berbasis manifes pada
[gerbang kernel-diferensial](./two-kernel-architecture.md). Slot ini
menambatkan pemeriksaan tipe struktural, kebersihan audit manifes, jejak
meta-kesahihan, dan pengiriman intrinsik-ketat per aturan; revisi mendatang
juga dapat mengompilasi manifes Verum itu sendiri menjadi pemeriksa
swa-inang (self-hosted).

---

## 3. Lapisan B — `proof_checker` (basis tepercaya) {#3-layer-b-proofchecker-the-trusted-base}

Basis tepercaya berada di modul `proof_checker` dan mengimplementasikan
Calculus of Constructions yang diperluas: fungsi dependen (Π), pasangan
dependen (Σ), tipe identitas intensional (Id), tipe induktif orde pertama,
serta definisi lokal transparan, dengan ekspresi level yang polimorfik
terhadap semesta.

Aturan pemeriksaannya adalah:

| # | Aturan | Tanda tangan (informal) |
|---|--------|-------------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | Domain indeks dan medan konstruktor terbentuk dengan baik; medan berada di dalam semesta yang dideklarasikan; indeks rekursif dan indeks hasil diperiksa terhadap teleskop indeks |
| 15 | T-Construct | Konstruktor termasuk dalam deklarasi lengkap; argumennya diperiksa terhadap medan dependen dan menentukan indeks hasil |
| 16 | T-Induct | Motif mencakup seluruh indeks dan nilai berindeks; setiap cabang diperiksa terhadap teleskop yang dihasilkannya, termasuk hipotesis yang terindeks secara rekursif |
| 17 | T-Let | Periksa nilai, lalu periksa badan dengan definisi transparan tersebut berada dalam cakupan |

Kesamaan definisional (T-Conv) memeriksa `α + β + η + level-eq + ι`,
dengan `ι` adalah aturan-β induksi lintasan `J(_, h, refl) → h` serta
proyeksi-β `fst(a, _) → a` / `snd(_, b) → b`. Induksi biasa mereduksi pada
konstruktor dengan menyisipkan pemanggilan rekursif hanya pada medan
rekursif yang dideklarasikan. Definisi lokal dibuka melalui substitusi
aman-tangkapan. Aturan η pasangan dependen mengidentifikasi `(fst(p), snd(p))`
dengan `p` pada tipe bersama yang telah diperiksa; aturan ini tidak
mengidentifikasi komponen yang ditukar atau digandakan.

Bahasa `Term` memuat varian berikut:

| Varian | Membawa | Peran |
|---|---|---|
| `Var(i)` | indeks de-Bruijn `i` | pencarian variabel terikat |
| `Universe(l)` | ekspresi level `l` | sebuah semesta; berada di `Universe(succ l)` |
| `Pi(A, B)` | domain + kodomain | tipe fungsi dependen `Π x:A. B` |
| `Lam(A, b)` | badan beranotasi tipe | abstraksi-λ bertipe |
| `App(f, x)` | fungsi + argumen | aplikasi |
| `Sigma(A, B)` | domain + kodomain | tipe pasangan dependen `Σ x:A. B` |
| `Pair(a, b)` | kedua komponen | konstruktor pasangan `(a, b)` |
| `Fst(p)` | pasangan | proyeksi pertama |
| `Snd(p)` | pasangan | proyeksi kedua |
| `Id { ty, lhs, rhs }` | pembawa + titik ujung | tipe identitas `Id(A, a, b)` |
| `Refl(value)` | nilai | bukti refleksivitas `refl a` |
| `J { motive, base, scrutinee }` | predikat + kasus dasar + lintasan | transpor kesamaan yang bergantung pada titik ujung |
| `IdElim { motive, base, scrutinee }` | motif yang bergantung pada lintasan + kasus dasar + lintasan | induksi identitas berbasis (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | deklarasi lengkap dan teleskop indeks | identitas tipe data berindeks |
| `Construct { data, constructor, args }` | deklarasi + indeks konstruktor + medan | aplikasi konstruktor yang dimiliki |
| `Induct { scrutinee, motive, cases }` | nilai + keluarga hasil + cabang | induksi dependen biasa |
| `Let { value, body }` | nilai terperiksa + badan yang mengikat indeks nol | definisi lokal transparan |

Identitas tipe data mencakup deklarasi lengkap, bukan hanya namanya.
Medan konstruktor berupa `Value(type)`, `Dependent(type)`, `Recursive`, atau
`RecursiveAt(indices)`.
Tipe `Value` menggunakan konteks sekitarnya; tipe `Dependent` juga melihat
satu pengikat untuk setiap medan sebelumnya, dengan medan terbaru pada
indeks nol. `Recursive` menandakan deklarasi tak berindeks yang sama;
`RecursiveAt` menerapkan keluarga pelingkup ke indeks dalam konteks
medan-sebelumnya. Setiap konstruktor juga menyediakan indeks hasilnya dalam
konteks seluruh medannya. Domain indeks dapat bergantung pada indeks yang
lebih awal. Konstruksi memeriksa setiap argumen dan menurunkan hasilnya dari
indeks-indeks tersebut; konstruksi tidak mempercayai indeks hasil yang
diklaim begitu saja. Seluruh tipe medan harus terbentuk dengan baik di
dalam semesta deklarasi. Cabang mengikat setiap medan menurut urutan
deklarasi, diikuti langsung oleh hipotesis induksinya apabila medan tersebut
bersifat rekursif. Medan dependen berikutnya merujuk pada nilai medan, bukan
pada hipotesis yang disisipkan. Representasi ini memeriksa positivitas
secara konstruktif dan tidak menerima alias nama maju.

Definisi lokal transparan mempertahankan tipe yang telah diperiksa.
Penggunaan ulang suatu definisi memeriksa konversi terhadap tipe tersebut
sebelum mempertimbangkan badannya; keluarga pasangan dependen yang
diharapkan tetap dapat mengharuskan pemeriksaan pengenalan aslinya.
Pemeriksa substitusi menjaga definisi asiklik dan tipenya tetap dibagikan
dalam kerangka pengikat aslinya. Reduksi kepala-lemah (weak-head reduction)
membuka definisi hanya ketika nilainya diperlukan; konversi melacak setiap
pengikat teleskop tambahan. Hal ini menghindari perluasan seluruh pustaka
bukti ke dalam setiap pemakaian, sekaligus menjaga cakupan leksikal dan
anggaran reduksi yang ada. Pemeriksa normalisasi hanya menangkap slot
lingkungan yang dirujuk, sambil menjaga pengikat teleskop lokal. Inferensi
lambda memeriksa setiap domain secara berurutan dan menormalisasi tanda
tangan dependen akhir sekali saja, sehingga menghindari normalisasi berulang
pada setiap pengikat di sekitarnya.

Penerimaan asli membatasi ukuran masukan, simpul logis, dan kedalaman
pengikat secara terpisah dari penumpukan JSON fisik. Pekerja terisolasi
juga memberlakukan anggaran CPU dan waktu dinding (wall-clock) serta ambang
terminasi memori. Melebihi anggaran sumber daya apa pun merupakan penolakan
inkonklusif, bukan bukti yang diterima maupun contoh penyangkal.

### 3.0 Polimorfisme semesta — Ekspresi level {#3-0-universe-polymorphism-level-expressions}

Semesta bukanlah tangga 32-bit datar; pembawanya adalah ekspresi `Level`
terstruktur yang mendukung skema polimorfik semesta. Sebuah level memiliki
bentuk-bentuk berikut:

- **`Concrete(n)`** — level tertutup `Type@n` untuk suatu bilangan asli `n`.
- **`Var(u)`** — variabel level `Type@u`, digunakan oleh skema polimorfik.
- **`Succ(l)`** — penerus `l + 1`.
- **`Max(a, b)`** — gabungan `max(a, b)` dari dua level.
- **`Offset(l, n)`** — penjumlahan eksak `l + n`, disimpan secara ringkas
  alih-alih mengalokasikan satu simpul penerus per satuan.

Kesamaan pada level menggunakan normalisasi aljabar atas penerus dan
maksimum. Ekspresi tertutup yang nilainya muat dalam pembawa konkret dapat
direduksi ke level `Concrete`. Penerus di luar pembawa tersebut harus
mempertahankan struktur simbolik eksaknya; menjenuhkannya ke level konkret
terbesar akan menyamakan semesta yang berbeda. Pemeriksa langsung dan
pemeriksa NbE berbagi aljabar level ini, sehingga perbandingan di antara
keduanya saja tidak dapat mendeteksi setiap cacat di dalamnya. Pemeriksa
referensi Lean yang independen juga mendekode dan menormalisasi ekspresi
`Offset` yang ringkas. Kontrol pemutaran ulangnya mencakup pergeseran besar
dan bersarang, pemfaktoran prefiks umum, luapan konkret, serta batas level
yang diubah. Kedua dekoder wire menolak medan bilangan bulat di luar rentang
dan objek konstruktor yang ambigu. Representasi ringkas menghindari kerja yang
sebanding dengan pergeseran numerik; kesamaan tetap bersifat konservatif
untuk ekspresi yang berbeda secara simbolik.

Inferensi semesta konkret tetap dapat menolak penerus yang tidak dapat
direpresentasikan oleh API terbatasnya. Normalisasi simbolik eksak tidak
menetapkan kelengkapan untuk level yang besarnya sembarang maupun
menghilangkan batas sumber daya. Dekoder menerima level numerik lawas serta
bentuk terstruktur yang didukung. Konsumen yang tidak mengimplementasikan
`Offset` harus menolak konstruktor tersebut; konsumen tidak boleh
menafsirkannya ulang sebagai level konkret yang jenuh. Identitas pemeriksa
dan format sertifikat berada di dalam profil verifikasi.

Skema polimorfik `λ(A : Type@u). λ(x : A). x` lolos pemeriksaan tipe pada
`Π(A : Type@u). Π(_ : A). A` untuk setiap variabel level `u` — kernel tidak
perlu menginstansiasi `u`.

`Concrete(MAX)` yang jenuh secara maksimal tidak memiliki penerus konkret
yang dapat direpresentasikan, sehingga `Universe(Concrete(MAX))` ditolak
dengan `UniverseOverflow` alih-alih berputar ke `Universe(Concrete(0))`,
mempertahankan stratifikasi semesta yang ketat.

Kernel memaparkan API dua arah: `infer` menyintesis tipe untuk suatu term
dalam sebuah konteks; `check` memverifikasi bahwa suatu term memiliki tipe
tertentu. Bersama-sama keduanya mengimplementasikan disiplin pemeriksaan
tipe penuh dari ketujuh belas aturan tersebut.

### 3.1 Hal yang TIDAK dilakukan lapisan ini {#3-1-what-this-layer-does-not-do}

Pembatasan cakupan yang disengaja. Basis tepercaya TIDAK:

- Memeriksa tipe untuk tipe penyempurnaan (`Int { p }` memerlukan SMT —
  ditangani oleh infrastruktur yang lebih luas, bukan basis tepercaya).
- Memutuskan proposisi atau kesamaan sembarang di luar aturan konversi yang
  diimplementasikan.
- Memeriksa tipe untuk primitif kubikal (HComp / Transp / Glue) — semuanya
  berlapis di atas basis tepercaya melalui kumpulan aturan kernel yang lebih
  luas.
- Menginspeksi aksioma yang disitir `@framework` (aksioma-aksioma ini adalah
  daun yang ditangani oleh audit graf-aplikasi).
- Mendukung tipe data yang saling rekursif (mutually recursive), serta medan
  rekursif bersarang atau bernilai-fungsi. Tipe data orde pertama dan
  keluarga berindeks, termasuk vektor berindeks panjang, didukung secara
  langsung.
  Sebuah aksioma `kernel_v0` tidak memperluas `proof_checker::Term`.

Pertukarannya bersifat disengaja. Kernel yang lebih luas menerima lebih
banyak program secara langsung; kernel yang lebih sempit membuat *permukaan
yang harus diaudit peninjau* lebih kecil. Verum menyeimbangkan pertukaran
tersebut dengan menyertakan Π / Σ / Id dan induksi struktural orde pertama.
Operasi kubikal, tipe penyempurnaan, dan tanda tangan tipe data yang lebih
kaya tetap terpisah dari fragmen sertifikat portabel ini. Baik manifes
aturan maupun label audit tidak menyediakan bukti yang hilang.

### 3.1a Konstruksi turunan di basis tepercaya {#3-1a-derived-constructions-in-the-trusted-base}

Dengan Π / Σ / Id semuanya dapat diperiksa oleh kernel, konstruksi berikut
dapat diturunkan tanpa penambahan aturan apa pun:

- **Konjungsi** sebagai `Σ x:A. B` (Σ non-dependen)
- **Eksistensial** sebagai `Σ x:A. P x` (Σ dependen)
- **Simetri** kesamaan: `J(λx. Id(A, x, a), refl_a, p)` memiliki tipe
  `Id(A, b, a)` apabila diberikan `p : Id(A, a, b)`
- **Transitivitas** sebagai `J` bersarang
- **Transpor** sepanjang suatu lintasan: `J(λx. P x, h, p)` membawa
  `h : P a` ke sebuah nilai bertipe `P b`
- **Kongruensi** dari `f`: motif `λx. Id(B, f(a), f(x))` dilepaskan oleh
  `J` pada `refl_(f(a))`

Derivasi-derivasi ini diperiksa oleh kernel setelah pengguna menamainya;
basis tepercaya tidak perlu mengenalinya secara sintaktis.

Ekstensionalitas fungsi merupakan fondasi terpisah yang dipilih secara
eksplisit. Profil
[`verum-native-funext/1`](/id/docs/tooling/native-proof-replay#function-extensionality)
memeriksa bukti titik-demi-titik universal sebelum membangun kesamaan
fungsi dependen. Profil intensional bawaan dan `Certificate::verify` menolak
aturan tambahan tersebut. Term buktinya tetap buram (opaque); profil ini
tidak memperkenalkan refleksi kesamaan maupun ketakrelevanan bukti (proof
irrelevance).

### 3.2 Siklus hidup `Certificate` pada lapisan ini {#3-2-the-certificate-lifecycle-at-this-layer}

Sebuah `Certificate` adalah saksi terstruktur yang dikonsumsi oleh basis
tepercaya — pasangan `(term, claimed_type)` dengan `term` adalah term bukti
dan `claimed_type` adalah tipe yang diklaim dihuni oleh term tersebut.

`verum check-proof file.vproof` memanggil `Certificate::verify` pada
sertifikat JSON tertutup. Bidang `metadata`-nya bersifat diagnostik, bukan
sumber aksioma tambahan. `verum audit --proof-term-library` melatih koleksi
sertifikat yang tersimpan di repositori, termasuk kontrol penolakan.

Elaborasi sumber adalah antarmuka yang lebih sempit. `from_theorem_decl`
menolak parameter generik/nilai dan klausa `requires`; `from_fn_decl` dan
`from_refined_type` menolak bentuk sumbernya masing-masing. Hal ini membuat
konstruksi tujuan formal eksplisit dan pemeriksaan term bukti tetap tersedia
tanpa mengklaim translasi AST yang sepenuhnya setia. Lihat
[batas sumber-ke-tujuan](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` merupakan jalur yang berbeda: perintah ini
memindai modul proyek dan memanggil fasad `KernelRecheck` yang lebih luas
untuk pemeriksaan tipe penyempurnaan, semesta, dan koherensi terpilih. Ini
bukan pernyataan bahwa setiap teorema dalam modul-modul tersebut
diterjemahkan ke kalkulus minimal ini. Periksa berkas yang dilewati serta
pemeriksa aktual yang disebutkan dalam setiap laporan.

---

## 4. Lapisan C — Registri audit `KernelRuleId` (7 aturan) {#4-layer-c-kernelruleid-audit-registry-7-rules}

Lapisan ketiga *bukanlah* pemeriksa — lapisan ini adalah **registri audit**
untuk enumerasi jejak meta-kesahihan. Lapisan ini berada di modul
`zfc_self_recognition`. Tujuh aturan kanonik membawa dekomposisi eksplisit
ZFC + kardinal tak terjangkau (inaccessible):

| Tag | Tujuan |
|---|---|
| `K-Refine` | komprehensi ketat-kedalaman |
| `K-Univ` | konsistensi semesta |
| `K-Pos` | positivitas ketat (Berardi 1998) |
| `K-Norm` | normalisasi kuat |
| `K-FwAx` | penerimaan aksioma kerangka kerja (khusus Prop) |
| `K-Adj-Unit` | identitas unit α ⊣ ε (Diakrisis 108.T) |
| `K-Adj-Counit` | identitas kounit α ⊣ ε |

Metode `required_meta_theory()` pada setiap aturan mengembalikan aksioma
ZFC yang dideklarasikannya (dari 9 aksioma di `ZfcAxiom::full_list()`)
ditambah kardinal tak terjangkau (dari
`InaccessibleLevel = { Kappa1, Kappa2 }`) yang menjadi landasan aturan
tersebut:

| Aturan | Aksioma ZFC | Tak terjangkau | Sitasi |
|--------|-------------|----------------|--------|
| K-Refine | Separation, Replacement, Foundation | — | Stratifikasi-kedalaman atas komprehensi (Yanofsky 2003) |
| K-Univ | Replacement, Pairing, Union, PowerSet | κ_1 + κ_2 | Model semesta-Grothendieck: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (inang bagi pengklasifikasi ∞-cat) |
| K-Pos | Foundation, Separation | — | Berardi 1998: rekursi non-positif ⇒ ⊥; bukti pemblokiran menggunakan induksi-∈ (Foundation) |
| K-Norm | Foundation, Replacement, Separation | κ_1 | Huber 2019 + syarat-samping K-FwAx; model SN transfinit berada di U_κ_1 |
| K-FwAx | Pairing, Union, Separation | — | Penerimaan khusus-Prop; Pairing+Union membangun himpunan aksioma, Separation menjaga tipe badan |
| K-Adj-Unit | Replacement, Pairing, Union | κ_1 | Unit α ⊣ ε (Diakrisis 108.T); adjungsi (∞,1)-kategorikal dimodelkan di U_κ_1 |
| K-Adj-Counit | Replacement, Pairing, Union | κ_1 | Kounit α ⊣ ε (Diakrisis 108.T); bentuk adjungsi yang sama seperti Unit |

Dengan mengambil gabungan dari ketujuh aturan tersebut, kernel menjangkau
**6 dari 9 aksioma ZFC** — Pairing, Union, Separation, Replacement,
Foundation, PowerSet — ditambah **2 kardinal tak terjangkau secara kuat**
(κ_1 dan κ_2). Extensionality, Infinity, dan Choice tidak digunakan oleh
aturan kernel mana pun saat ini. Gabungan tujuh aturan tersebut dengan
demikian merupakan subhimpunan sejati dari basis kanonik
"ZFC + 2-tak-terjangkau", yang memungkinkan putusan meta-kesahihan
(lihat [§4.1](#4-1-the-kernel-meta-soundness-predicate)) dapat dipertahankan.

### 4.1 Predikat meta-kesahihan kernel {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` memaparkan predikat `kernel_meta_soundness_holds()`
yang menelusuri `required_meta_theory()` milik setiap aturan kernel dan
memastikan setiap persyaratan **dibatasi oleh** ZFC + 2-tak-terjangkau
(inklusi himpunan, bukan kesamaan). Basis penuh sembilan aksioma + dua tak
terjangkau adalah ruang cadangan yang menjadi komitmen kernel; jejak aktual
enam aksioma + dua tak terjangkau adalah apa yang dilaporkan oleh
akumulator audit.

Ini merupakan pemeriksaan kebijakan atas tabel persyaratan yang
dideklarasikan. Pemeriksaan ini tidak menurunkan normalisasi, konsistensi,
atau kesahihan semantik dari tabel tersebut. Implementasi menggunakannya
sebagai kondisi audit dasar untuk tahap `REF^0` pada
[menara refleksi](./reflection-tower.md). Lapisan
[Teorema MSFS 9.6 / 8.2 / 5.1](./reflection-tower.md) memperluasnya ke
tahap-tahap yang lebih tinggi.

---

## 5. Lapisan diferensial multi-kernel {#5-the-multi-kernel-differential-layer}

Lapisan B memiliki algoritma alternatif di `proof_checker_nbe` dan sebuah
pembungkus berbasis manifes di `KernelV0Kernel`. Yang terakhir mula-mula
memanggil `Certificate::verify`, kemudian memeriksa deklarasi bootstrap
dan kebijakan. Oleh karena itu, pembungkus tersebut berbagi putusan term
dari pemeriksa langsung dan bukan merupakan implementasi ketiga yang
independen atas substitusi atau konversi. Implementasi langsung dan NbE
juga berbagi representasi `Term`, `Level`, dan galat; independensinya
bersifat algoritmis dan memiliki cakupan yang dinyatakan.

Lapisan diferensial dijelaskan secara rinci dalam
[Arsitektur tiga-kernel](./two-kernel-architecture.md). Secara ringkas:

- `verum audit --differential-kernel` — menjalankan baterai sertifikat
  kanonik (`verum_kernel::canonical_battery::canonical_battery()`, dibangun
  dari entri `CanonicalCert::accept` / `CanonicalCert::reject`) melalui
  ketiga kernel.
- `verum audit --differential-kernel-fuzz` — merangkai 1–3 mutasi per
  iterasi di atas daftar benih fuzz (sertifikat jalur-terima dari baterai
  kanonik + benih kombinator-K yang lebih dalam; lihat
  `verum_kernel::differential_fuzz::seed_certificates`), menyusutkan secara
  otomatis setiap ketidaksepakatan menjadi kasus gagal minimal melalui
  penghapusan 1-elemen serakah (greedy), serta memaparkan instrumentasi
  cakupan per-mutasi / per-benih / panjang-rantai. Lihat
  [fuzz properti](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — menjalankan baterai kanonik
  yang sama melalui kernel Rust dan berkas eksekusi Lean ReferenceChecker;
  kesesuaian putusan demi putusan ditegakkan.
- Sebuah slot *sintetis selalu-terima* didaftarkan sebagai penanda
  keaktifan (liveness pin): uji diferensial bersifat non-vakuus karena
  slot sintetis tersebut *harus* berselisih dengan kernel nyata pada
  sertifikat yang ditolak.

Kesepakatan merupakan bukti regresi yang berguna pada fragmen yang diuji.
Hal ini tidak menyingkirkan cacat bersama atau membuktikan kelengkapan
atas seluruh masukan.

---

## 6. Pola registri kernel {#6-the-kernel-registry-pattern}

Ketiga lapisan aturan + lapisan diferensial + kernel swa-inang Verum di
masa depan bekerja sama melalui **pola registri kernel** (modul
`kernel_registry`). Registri memaparkan trait `KernelChecker` yang seragam
(`name()` + `description()` + `verify(cert) -> Result<(), CheckError>`)
sehingga pipeline audit dapat menanyai setiap kernel terdaftar tanpa
memedulikan identitas masing-masing.

Putusan per kernel bertipe `Result<(), CheckError>` (terima = `Ok`, tolak =
`Err` dengan `CheckError` bertipe). Gerbang diferensial memanggil
`KernelRegistry::verify_all(cert)`, yang mengembalikan
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`
dengan `AgreementVerdict` memiliki empat varian: `Unanimous` (semua kernel
menerima), `UnanimousReject` (semua kernel menolak),
`Disagreement { accepting, rejecting }` (kernel terpecah), atau
`Incomplete` (tidak ada keputusan bulat yang lengkap).
Ketidaksepakatan adalah sinyal investigasi. Hal ini dapat mengungkap bug
implementasi, ketidakcocokan kebijakan, atau batas penyelesaian yang
berbeda; laporan harus mempertahankan alasannya alih-alih menggabungkan
setiap non-penerimaan menjadi kepalsuan.

Dengan demikian, menambahkan kernel baru bersifat aditif — pipeline audit
tidak perlu berubah ketika (misalnya) kernel swa-inang Verum mulai dapat
dijalankan; hanya pendaftaran registri yang berubah.

---

## 7. Lapisan aksioma kerangka kerja {#7-the-framework-axiom-layer}

Deklarasi aksioma kerangka kerja mengaitkan asumsi dengan sumbernya.
Perintah `verum audit --framework-axioms` memindai deklarasi proyek dan
melaporkan atribusi kerangka kerjanya. Cakupannya terbatas pada masukan
yang dipindai; cakupan dependensi transitif yang lengkap harus diperiksa
secara terpisah.

Sebuah sitasi dapat mengidentifikasi teorema di korpus lain, tetapi tidak
dengan sendirinya menyediakan bukti formal teorema tersebut atau
interpretasinya ke dalam kalkulus Verum. Konsumen harus mempertahankan baik
sitasi maupun jenis buktinya. Bahasa sertifikat minimal tidak memiliki
konstruktor aksioma kerangka kerja; asumsi harus eksplisit dalam pernyataan
formalnya atau menggunakan profil lain.

---

## 8. Lapisan atestasi codegen {#8-the-codegen-attestation-layer}

Bukti mengenai program tingkat-sumber dan bukti bahwa biner hasil
kompilasinya mempertahankan perilaku yang sama merupakan dua kewajiban yang
berbeda. `codegen_attestation` mencatat lintasan kompiler beserta invarian
simulasi yang dideklarasikannya. `DischargeStatus`-nya membedakan bukti
struktural, atribusi kerangka kerja, kewajiban tertunda yang bernama, dan
ketiadaan atestasi.

Rujukan ke CompCert atau Vellvm tidak menginstansiasi hasil keduanya bagi
implementasi Verum. Klaim pelestarian yang tuntas memerlukan semantik
sumber/target aktual, transformasi yang diimplementasikan, serta teorema
simulasi terperiksa yang menghubungkan keduanya. Kebijakan audit dapat
menerima status bersitasi; konsumen sistem pengetahuan harus memisahkannya
dari bukti yang diputar ulang secara lokal.

---

## 9. Ringkasan delegasi kepercayaan {#9-the-trust-delegation-summary}

Sertifikat minimal tertutup diperiksa terhadap kalkulus yang
diimplementasikan, dekodernya, dan lingkungan eksekusinya. Pernyataan
formalnya juga harus cocok dengan klaim yang dimaksudkan. Semua ini adalah
ketergantungan dari jalur tersebut; hasil klasifikasi MSFS dan bibliografi
kerangka kerja tidak menjadi premis bukti tambahan hanya karena muncul di
bagian lain dari crate.

Jalur verifikasi yang lebih luas mempertahankan asumsi terdaftarnya sendiri
serta ketergantungan solver/translasi masing-masing. Persyaratannya adalah
asal-usul (provenance) yang eksplisit, bukan label "terverifikasi" universal
yang dipakai bersama oleh semua jalur. Lihat
[profil integrasi Noesis](./knowledge-systems.md) untuk kontrak tanda
terima yang sesuai.

---

## 10. Referensi silang {#10-cross-references}

- [Arsitektur tiga-kernel](./two-kernel-architecture.md) — lapisan
  diferensial yang menjalankan Lapisan B terhadap `proof_checker_nbe`.
- [Menara refleksi](./reflection-tower.md) — lapisan meta-kesahihan
  berlandaskan MSFS di atas Lapisan C.
- [Aksioma kerangka kerja](./framework-axioms.md) — inventaris sitasi.
- [Gerbang kesahihan](./soundness-gates.md) — formalisasi tingkat-predikat
  untuk setiap gerbang audit.
- [Protokol audit](../architecture-types/audit-protocol.md) — katalog
  lengkap 52-gerbang audit (ditambah pengubah `--no-coord` dan `--docker`;
  28 implementasi trait `AuditGate` bawaan yang terdaftar di
  `AuditGateRegistry::with_builtin_gates`).
- [Arsitektur → kernel tepercaya](../architecture/trusted-kernel.md) —
  batas kalkulus, solver, dan asumsi yang terpisah.
- [Arsitektur → integrasi SMT](../architecture/smt-integration.md) — titik
  integrasi untuk mengganti backend.
