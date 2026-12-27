---
title: "Predikat ramah refleksi"
description: "Menulis fungsi murni yang dapat diuraikan oleh solver, dan apa yang harus dilakukan ketika suatu predikat berada di luar fragmen."
locale: "id"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/id/docs/cookbook/logic-functions"
---

# Predikat ramah refleksi {#reflection-friendly-predicates}

Tipe penyempurnaan dan tujuan teorema jauh lebih berguna ketika dapat memanggil
predikat yang sudah didefinisikan oleh program Anda. Hal itu bekerja apabila
predikat tersebut **direfleksikan** — diubah menjadi definisi SMT yang
diuraikan oleh solver. Refleksi bersifat otomatis: tidak ada atribut yang
perlu ditulis. Yang Anda kendalikan adalah apakah suatu fungsi *memenuhi syarat*.

Mekanismenya, fragmen terjemahan tepatnya, dan SMT-LIB yang dipancarkan
didokumentasikan di
**[Verifikasi → Refleksi penyempurnaan](/id/docs/verification/refinement-reflection)**.
Halaman ini membahas cara menulis kode yang berada di sisi yang tepat dari
mekanisme tersebut.

## Mulai cepat {#quick-start}

Definisikan predikat murni bebas-konteks yang memenuhi syarat untuk refleksi
penyempurnaan SMT dan evaluasi secara langsung pada waktu jalan:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## Bentuk yang memenuhi syarat {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

Empat persyaratan, semuanya diperiksa secara mekanis:

- **Bebas konteks** — tanpa konteks `using [...]`. Fungsi yang hasilnya dapat
  bergantung pada status yang disuntikkan tidak memiliki makna tetap untuk
  diaksiomakan.
- **Berparameter dan memiliki badan** — fungsi nol-parameter (nullary) adalah
  konstanta alih-alih definisi yang diuraikan, dan deklarasi tanpa badan tidak
  memiliki apa pun untuk diuraikan.
- **Dapat dilipat menjadi satu ekspresi** — badannya berupa satu ekspresi, atau
  sebuah blok yang diakhiri dengan ekspresi ekor yang pernyataannya terdiri atas
  pengikatan `let` garis-lurus, penetapan ulang `=` biasa ke variabel yang
  diperkenalkan secara lokal, penjaga kembali-dini (`if c { return e; }`), dan
  perulangan `while` dengan jumlah iterasi konstan (dibuka dalam batas anggaran
  pernyataan dan simpul pelipatan).
- **Di dalam fragmen** — aritmetika, operasi bitwise bilangan bulat 64-bit
  (`&`, `|`, `^`), perbandingan, perangkai boolean, `if`/`else`, pemanggilan ke
  fungsi terrefleksi lainnya, `match` tanpa penjaga (unguarded) atas varian
  nol-argumen dan varian bermuatan, cast pelebaran, akses bidang rekaman,
  akses posisional tuple/newtype (`a.0`), pengindeksan (`xs[i]`), dan
  pemanggilan metode protokol/impl.

Fungsi yang dideklarasikan `pure` (dan bukan `async`, generator, `extern`, atau
`throws`) yang memiliki parameter dan badan di luar fragmen ini tidak ditolak —
ia menerima **deklarasi buram (opaque)** `(declare-fun f …)` tanpa aksioma
pendefinisi, sehingga kongruensi (`f(x) == f(x)`) tetap berlaku dan tujuan
yang menyebutnya tetap terbentuk dengan baik, meskipun badannya tidak akan
diuraikan. Fungsi non-`pure`, nol-parameter, tanpa badan, atau pembawa konteks
ditolak sepenuhnya. Keheningan itulah yang perlu Anda waspadai.

Pengikatan `let` garis-lurus dan penjaga kembali-dini terlipat ke dalam
ekspresi ekor secara otomatis:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## Predikat atas rekaman {#predicates-over-records}

Akses bidang ikut direfleksikan, sehingga predikat milik rekaman saksi
(witness record) adalah fungsi biasa:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

Keduanya direfleksikan: yang pertama melalui proyeksi bidang, yang kedua
melalui proyeksi tersebut ditambah pemanggilan ke fungsi pertama.

## Predikat atas penerima protokol {#predicates-over-protocol-receivers}

Pemanggilan metode juga direfleksikan, termasuk perangkaian — tipe penerima
dari pemanggilan luar adalah tipe kembalian dari pemanggilan dalam:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## Mengomposisikan {#composing}

Komposisikan secara bebas; setiap fungsi yang direfleksikan adalah definisi
independen dan suatu komposit hanyalah sebuah pemanggilan dari sudut pandang
solver.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

Jaga daun tetap kecil. Daun yang jatuh di luar fragmen akan menyeret seluruh
pemanggilnya ikut jatuh — lihat di bawah.

## Ketika daun gagal, agregatnya dilaporkan {#when-a-leaf-fails-the-aggregate-is-reported}

Registri refleksi ditutup terhadap graf pemanggilannya: jika suatu daun tidak
dapat direfleksikan, setiap fungsi yang memanggilnya juga ikut digugurkan,
karena blok yang menyebut simbol tak terdeklarasi membuat solver menolak
keseluruhan blok tersebut. Peringatan akan menyebut **daunnya**:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Bacalah pesan itu sebagai penunjuk ke `helper`, bukan sebagai vonis terhadap
`chain_predicate`. Buat daun tersebut memenuhi syarat maka agregatnya akan
mengikuti.

## Rekursi {#recursion}

Predikat rekursif saat ini **tidak** direfleksikan: belum ada pengodean
rekursif yang diperiksa oleh `decreases`, sehingga fungsi yang memanggil
dirinya sendiri tetap tidak terinterpretasi. Properti struktural atas data
rekursif (keterurutan cons-list, keseimbangan pohon) oleh karena itu
dinyatakan sebagai metode protokol atau bidang rekaman dan dinalar melalui
proyeksinya.

Ketika formulasi rekursif memang yang Anda butuhkan, biarkan fungsi tersebut
tidak direfleksikan dan nyatakan apa yang dijaminnya sebagai `requires` /
`ensures` eksplisit pada teorema yang mengonsumsinya. Itu lebih jujur:
kewajiban berpindah ke tempat yang dapat dilihat pembaca, alih-alih bergantung
pada penguraian yang tidak pernah terjadi.

## Ketika suatu tujuan tidak mau tertutup {#when-a-goal-will-not-close}

Tanyakan kepada pembukti apa yang dilakukannya:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

Jejak tersebut menamai setiap taktik, tujuan yang dihadapinya, bagaimana suatu
lema diinstansiasi, dan kedua sisi dari unifikasi yang gagal. Dua kegagalan
tampak serupa dari luar namun berlawanan di dalam: predikat yang tidak pernah
direfleksikan (tujuan tidak terkendala) dan premis yang memang tidak ada di
antara hipotesis. Jalankan dengan `VERUM_LOG=debug` untuk melihat gerbang
refleksi mana yang menolak suatu fungsi atau mendeklarasikannya buram.

## Jebakan umum {#pitfalls}

- **Fungsi runtime dan definisinya adalah hal yang sama.**
  Karena refleksi bersifat otomatis dan membaca badan yang Anda tulis,
  keduanya tidak dapat menyimpang — tetapi ini juga berarti menyunting `pure fn`
  berarti menyunting aksioma. Perlakukan suntingan semacam itu sebagai
  perubahan yang memengaruhi bukti.
- **Predikat berorde tinggi.** Fungsi yang direfleksikan tidak boleh menerima
  argumen fungsi; spesialisasikan fungsi tersebut.
- **Eksistensial tak terbatas pada posisi negatif.** `!exists x: Int. P(x)`
  meminta solver membuktikan ketiadaan di seluruh bilangan bulat; batasi
  pencariannya atau sediakan bukti.
- **Aritmetika non-linear di bawah kuantor.** Eskalasi strateginya — lihat
  **[verifikasi bertahap](/id/docs/verification/gradual-verification)** untuk
  tangga strategi dan biaya masing-masing anak tangga.

## Lihat juga {#see-also}

- **[Verifikasi → refleksi penyempurnaan](/id/docs/verification/refinement-reflection)**
  — fragmen, sort, SMT-LIB yang dipancarkan, dan gerbang penutupan.
- **[Kejujuran bukti](/id/docs/verification/proof-honesty)** — apa yang boleh
  diklaim suatu putusan dan bagaimana ia harus menyatakan asal-usulnya.
- **[proof](/id/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  tipe data internalnya.
