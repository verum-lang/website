---
sidebar_position: 2
title: Refleksi Penyempurnaan
description: "Fungsi murni menjadi definisi SMT, sehingga penyempurnaan dan teorema dapat berbicara dengan kosakata yang sudah digunakan oleh program Anda."
locale: "id"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/id/docs/verification/refinement-reflection"
---

# Refleksi Penyempurnaan {#refinement-reflection}

Predikat penyempurnaan dan sasaran teorema dapat memanggil fungsi Anda sendiri —
tetapi mesin verifikasi hanya mengetahui apa *arti* sebuah pemanggilan jika fungsi tersebut
telah **direfleksikan** ke dalam logika SMT. Refleksi adalah cara Verum memperluas
kosakata penyempurnaan dengan predikat yang sudah didefinisikan oleh program.

Halaman ini menjelaskan apa yang direfleksikan, menjadi apa sebuah fungsi yang
direfleksikan, dan di mana batas refleksi berada.

## Mulai cepat {#quick-start}

Definisikan predikat murni yang bebas konteks (`is_even`) dan gunakan secara langsung di dalam
pascakondisi `@verify(formal)` (`where ensures is_even(result)`):

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## Permasalahan {#the-problem}

Bahasa penyempurnaan sengaja dibuat dapat diputuskan (*decidable*): aritmetika, boolean,
perbandingan. Itulah sebabnya `self.len() > 0` tidak memerlukan anotasi tambahan.

Invarian yang realistis membutuhkan predikat domain. Apakah sebuah saksi lengkap? Apakah
sebuah pohon seimbang? Apakah suatu konfigurasi memenuhi kondisi lapisannya?
Ini milik Anda; mesin verifikasi tidak mengetahuinya kecuali jika diberi tahu.

*Bagaimana* cara memberi tahunya sangat penting. `p(w)` yang tidak direfleksikan mencapai mesin verifikasi
sebagai aplikasi buram (*opaque*) tanpa aksioma pendefinisi: sasaran yang menyebutkannya tidak
benar maupun salah, melainkan tidak terkendala (*unconstrained*) — yang tampak sebagai
sasaran yang tidak terbukti bahkan ketika faktanya tersedia secara harfiah sebagai hipotesis.

## Apa yang direfleksikan {#what-gets-reflected}

Refleksi bersifat otomatis — tidak ada atribut yang perlu ditulis. Setiap
fungsi dalam modul ditawarkan kepada reflektor, dan sebuah fungsi menerima
aksioma pendefinisi apabila memenuhi syarat:

- **Bebas konteks** — tidak mendeklarasikan konteks (`using [...]` membuat sebuah fungsi
  tidak memenuhi syarat; hasilnya dapat bergantung pada status yang disuntikkan).
- **Berparameter dan memiliki badan** — fungsi nol-argumen (*nullary*) adalah konstanta alih-alih
  definisi yang dibuka (*unfolded*), dan deklarasi tanpa badan tidak memiliki apa pun untuk
  dibuka.
- **Dapat dilipat menjadi satu ekspresi** — badannya berupa satu ekspresi, atau sebuah
  blok yang diakhiri dengan ekspresi ekor yang pernyataannya terdiri dari pengikatan `let`,
  penetapan ulang `=` biasa ke variabel yang diperkenalkan secara lokal,
  penjaga pengembalian dini (*early-return guards*) (`if c { return e; }`), dan perulangan `while`
  dengan jumlah iterasi konstan (dibuka dalam batas anggaran 256 pernyataan pelipatan dan
  anggaran jumlah simpul `VERUM_FOLD_TERM_BUDGET`, bawaan 200.000
  simpul).
- **Dapat diekspresikan** — badan yang terlipat diterjemahkan ke dalam fragmen SMT-LIB
  di bawah ini.

Ketika sebuah fungsi yang dideklarasikan `pure` (dan bukan `async`, generator, `extern`, atau
`throws`) memiliki badan yang tidak dapat dilipat atau diterjemahkan — misalnya, sebuah
perulangan dengan batas dinamis atau operator yang tidak didukung — refleksi memancarkan
**deklarasi buram** `(declare-fun f (S…) R)` tanpa aksioma pendefinisi.
Hal tersebut menjaga kongruensi (`f(x) == f(x)`) dan menjaga sasaran yang menyebut `f`
tetap terbentuk dengan baik tanpa mengambil risiko aksioma yang tidak sahih (*unsound*). Fungsi non-`pure`,
nol-argumen, tanpa badan, atau pembawa konteks ditolak sepenuhnya. Tidak ada
aksioma yang salah yang pernah dipancarkan — penerjemah menolak atau membiarkannya tetap buram
daripada melakukan aproksimasi.

```verum
// Direfleksikan: murni, satu ekspresi, berparameter.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Direfleksikan: pengikatan `let` terlipat ke dalam ekor.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Direfleksikan: penjaga pengembalian dini menjadi `if … else` bersarang, yang merupakan
// cara penulisan perbandingan leksikografis.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Direfleksikan: akses bidang pada rekaman saksi.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Direfleksikan: agregat atas fungsi-fungsi terrefleksi lainnya.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## Apa yang diekspresikan oleh penerjemah {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` mencakup:

| Verum | SMT-LIB |
|---|---|
| literal bilangan bulat / boolean / float | `42`, `true`, `3.5` |
| parameter dan variabel | simbol polos |
| `+ - * / %` | `+ - * div mod` |
| `& \| ^` pada bilangan bulat | perjalanan bolak-balik `int2bv` / `bv2nat` bertanda 64-bit |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` atas varian nol-argumen | rantai `ite` kanan-ke-kiri yang dijaga oleh `(= k path_K.A)` |
| `match r { K.A(x) => … }` mengikat muatan (*payload*) | dijaga oleh `(Verum!is!K!A r)`, dengan `x` terikat ke `(Verum!payload!K!A!0 r)` |
| `let x = e; …` dan penetapan ulang lokal biasa `x = e;` | disubstitusikan ke dalam ekspresi berikutnya |
| `if c { return t; } rest` | `(ite c t rest)` |
| perulangan `while` berjumlah iterasi konstan | dibuka dengan pelipatan konstanta kondisi terhadap pengikatan saat ini |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (akses posisional tupel atau newtype) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (pengindeksan) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, termasuk rantai pemanggilan | `(Verum!method!P!method p args…)` |
| `e as T` (konversi pelebaran / *widening cast*) | menerjemahkan `e` secara langsung |

Konstruktor yang membawa muatan bukanlah konstanta, sehingga cabangnya tidak dapat
menguji kesamaan dengan suatu konstanta. Konstruktor tersebut mendapatkan **diskriminan** — predikat pada
*scrutinee* — dan setiap posisi muatan mendapatkan **proyeksi**, beserta
tiga fakta: suatu konstruktor berlaku, tidak ada dua konstruktor yang berlaku bersamaan, dan
diskriminan konstruktor nol-argumen tepat merupakan kesamaan dengan
konstantanya. Fakta terakhir itulah yang memungkinkan `match` yang mencampur kedua jenis cabang
tetap konsisten dengan dirinya sendiri.

Baris rekaman, posisional, indeks, dan metode adalah hal yang memungkinkan predikat
atas **rekaman saksi**, **newtype**, atau **penerima protokol** dapat direfleksikan
sama sekali. Semuanya diturunkan ke simbol proyeksi tak terinterpretasi (*uninterpreted*) atas
sort penerima: mesin verifikasi tidak mempelajari apa pun tentang *nilai* bidang tersebut,
melainkan hanya bahwa satu penerima selalu memproyeksikan ke satu nilai — yang
tepat merupakan apa yang dibutuhkan oleh badan konjungsi bidang dan hipotesis tentang penerima yang sama
agar dapat bertemu.

Apa pun di luar fragmen ini — perulangan `while` yang jumlah iterasinya tidak
konstan, penetapan majemuk (`+=`), penulisan ke bidang atau indeks,
pola `let` destrukturisasi, cabang `match` berpenjaga, `if` yang bloknya
melakukan lebih dari mengembalikan satu nilai, atau badan yang melampaui anggaran pelipatan —
akan beralih ke deklarasi buram (untuk fungsi `pure`) atau menolak
refleksi daripada salah menerjemahkan. Jalankan dengan `VERUM_LOG=debug` untuk
melihat gerbang mana yang terkena oleh sebuah fungsi:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

Baris `let`, penetapan ulang lokal, dan penjaga adalah substitusi ke dalam
badan yang kemudian dipercaya oleh mesin verifikasi, sehingga URUTAN-nya adalah bagian dari
kontrak: sebuah penjaga dilipat dengan pengikatan yang ditulis sebelumnya dan tidak satu pun
yang ditulis setelahnya, karena pengikatan yang mengikuti penjaga hanya tercapai
ketika penjaga tidak terpicu — yang tepat merupakan cabang `else` yang menjadi
wujud penjaga tersebut.

## Sort {#sorts}

Tanda tangan yang direfleksikan harus menamai sort yang sama dengan yang dinamai sisi sasaran, atau
keduanya akan memancarkan simbol yang bertentangan dan mesin verifikasi memperlakukannya
sebagai tidak berhubungan. Oleh karena itu, kedua penerjemah menjawab dari satu otoritas:

| Tipe Verum | Sort |
|---|---|
| `Int` dan keluarga bilangan bulat | `Int` |
| Keluarga `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | sort dari `T` — ketiga tingkat referensi membawa fakta referennya |
| tipe penyempurnaan `T{ ... }` | sort dari `T` |
| rekaman, varian, newtype, atau instansiasi generik (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, tak terinterpretasi |
| konstanta varian `K.A` | `Verum!K` — sort yang sama dengan yang dibawa parameternya |
| parameter tipe telanjang milik fungsi sendiri `T` dalam `fn f<T>(x: T)` | `Int` |
| tipe struktural tak bernama lainnya | `Verum!<Tag>` — tag bentuk bersama dengan penerjemah sasaran |

Tipe yang dideklarasikan oleh program bersifat buram **di bawah namanya sendiri**, bukan pernah menjadi
skalar. Pembedaan ini menopang kebenaran sistem: mengganti `Int` untuk sebuah
rekaman mengubah proyeksi menjadi aritmetika yang tidak berarti apa-apa, dan mesin penyelesai
kemudian dapat "membuktikan" hal-hal yang tidak terkait tentangnya. Instansiasi generik
seperti `Hash<32>` atau `List<Authority>` berbagi sort buram
dari konstruktor dasarnya (`Verum!Hash`, `Verum!List`) sehingga proyeksi bidang dan
metode terselesaikan lintas instansiasi.

Parameter tipe telanjang milik fungsi sendiri (`T` dalam `fn ident<T>(x: T) -> T`)
adalah sisi lainnya: ia mewakili tipe pemanggil alih-alih tipe nominal
yang dideklarasikan dalam modul, sehingga baik tanda tangan yang direfleksikan maupun sisi sasaran
memetakannya ke `Int` agar keduanya sepakat di setiap lokasi pemanggilan.

Tipe yang DI-MOUNT oleh modul terhitung sebagai dideklarasikan: bentuknya berasal dari setiap
modul yang dimuat oleh pemeriksaan, bukan hanya dari berkas yang sedang diverifikasi.

## Hasil konversi fungsi yang direfleksikan {#what-a-reflected-function-becomes}

Dua baris per fungsi, ditambah deklarasi apa pun yang dibutuhkan badannya:

```smt2
; declarations the body depends on
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; the function itself
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Deklarasi sort dipancarkan sebelum fungsi yang menggunakannya, dan
deklarasi identik yang berasal dari beberapa fungsi dipancarkan satu kali.
Fungsi `pure` buram hanya memancarkan baris `(declare-fun …)` dan baris
`(declare-sort …)` yang diperlukan, tanpa aksioma `(assert (forall …))`.

## Gerbang penutupan {#the-closure-gate}

Badan yang menamai simbol yang tidak pernah dideklarasikan oleh blok akan membuat
mesin verifikasi menolak **seluruh** blok — setiap refleksi dalam
modul, bukan hanya yang bermasalah. Oleh karena itu registri menutup dirinya sendiri
di bawah graf pemanggilannya: entri yang badannya merujuk sesuatu yang tidak
dideklarasikan maupun direfleksikan akan dijatuhkan, beriterasi menuju titik tetap karena
menjatuhkan satu entri dapat membuka pemanggilnya.

Setiap penjatuhan dilaporkan, tidak pernah diam-diam:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Membaca peringatan ini sebagai "agregat tidak dapat direfleksikan" adalah kesimpulan
yang keliru — peringatan itu menamai *daun* (*leaf*) yang gagal. Buatlah daun tersebut dapat direfleksikan
(atau tandai sebagai `pure` agar menerima deklarasi buram) dan agregat
akan mengikutinya.

## Melihat apa yang terjadi {#seeing-what-happened}

Ketika sebuah sasaran tidak kunjung tertutup, pembukti menjelaskan dirinya sendiri:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

Jejak tersebut menyebutkan taktik, sasaran yang dihadapinya, cara sebuah lema
diinstansiasi, dan — ketika unifikasi gagal — kedua sisi kegagalan tersebut.
Lihat **[Kejujuran bukti](/id/docs/verification/proof-honesty)** untuk disiplin
yang lebih luas tempat ini berada.

## Batas refleksi {#current-boundary}

Refleksi bersifat **non-rekursif**: fungsi yang badannya memanggil dirinya sendiri
tidak dibuka, dan tidak ada pengodean rekursif yang diperiksa oleh `decreases`.
Oleh karena itu, predikat struktural atas data rekursif (keseimbangan pohon, keterurutan
daftar *cons*) dinyatakan sebagai metode protokol atau bidang rekaman dan
dinalar melalui proyeksinya, bukan dibuka.

Perulangan dengan jumlah iterasi non-konstan, cabang `match` berpenjaga, penetapan
majemuk, penulisan ke bidang atau indeks, dan konversi penyempitan (*narrowing cast*) bilangan bulat
juga berada di luar fragmen yang dibuka. Jika sebuah predikat membutuhkannya,
biarkan fungsi tersebut tidak direfleksikan (atau buram di bawah `pure`) dan nyatakan
fakta yang dijaminnya sebagai kontrak `requires` / `ensures` eksplisit pada
fungsi atau teorema yang menggunakannya.

## Terkait {#related}

- **[Verifikasi bertahap](/id/docs/verification/gradual-verification)** —
  ketiga belas strategi dan letak lapisan SMT dalam tangga verifikasi.
- **[Perutean SMT](/id/docs/verification/smt-routing)** — cara perutean
  verifikasi mengirimkan sebuah kewajiban, dan alasannya.
- **[Kejujuran bukti](/id/docs/verification/proof-honesty)** — apa yang boleh
  diklaim oleh sebuah putusan, dan bagaimana ia harus menyatakan asal-usulnya.
