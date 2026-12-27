---
sidebar_position: 9
title: Semesta dan pemeriksaan level
description: "Hierarki Type(n), semesta proposisi, kendala level, dan batas polimorfisme semesta."
locale: "id"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/id/docs/language/universes"
---

# Semesta {#universes}

Sebuah semesta mengklasifikasikan tipe-tipe. Tipe nilai biasa seperti `Int` dan `Bool`
termasuk ke dalam `Type(0)`, juga ditulis `Type`. Semesta `Type(0)` itu sendiri
termasuk ke dalam `Type(1)`; `Type(1)` termasuk ke dalam `Type(2)`, dan seterusnya.

Sebagian besar program tidak memerlukan anotasi semesta:

```verum
fn identity<A>(value: A) -> A { value }
```

Level semesta menjadi relevan ketika suatu API menerima tipe atau ketika sebuah bukti
mengkuantifikasi atas tipe. Mereka membedakan suatu tipe dari semesta yang
memuatnya; suatu semesta bukanlah penghuni dirinya sendiri.

## Mulai cepat {#quick-start}

Parametrisasikan rekaman tingkat-`Type` (`Identity<T>`) dan konstruktor generik
(`wrap<T>`) atas nilai `Type 0` biasa dalam sebuah program yang dapat dijalankan:

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## Hierarki {#the-hierarchy}

| Ekspresi | Semesta yang memuatnya |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

Dalam notasi matematis, `Type(n) : Type(n + 1)`. Ini adalah aturan
pembentukan, berbeda dari **kumulativitas**: suatu tipe yang termasuk ke dalam semesta yang lebih rendah
dapat dipertimbangkan di semesta yang lebih tinggi ketika pertidaksamaan level yang diperlukan
telah ditetapkan. Tidak satu pun dari kedua aturan ini mengizinkan penyamaan suatu level dengan penerusnya.

Anotasi konkret menggunakan level bilangan bulat tak negatif:

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Contoh ini memeriksa tanda tangan tingkat-tipe. Contoh ini tidak memperkenalkan representasi
waktu jalan untuk tipe sembarang atau operasi untuk memeriksa bukti.

## Ekspresi dan kendala level {#level-expressions-and-constraints}

Representasi level internal memuat konstanta, variabel, penerus (successor),
dan maksimum. Penerus dan maksimum mempertahankan operan lengkapnya,
termasuk ekspresi bersarang. Suatu variabel memiliki identitas buram: pengenalnya
tidak pernah digunakan sebagai level numeriknya.

Persamaan berikut menjelaskan aljabar level; persamaan ini adalah notasi
matematis, bukan sintaks sumber tambahan:

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Perbandingan level dan penyelesaian kendala menjawab pertanyaan yang berbeda:

- **Perbandingan universal:** apakah relasi tersebut berlaku untuk setiap penetapan
  bilangan asli? Misalnya, `u ≤ max(u, v)` adalah valid, sedangkan `u ≤ v` tidak
  dibenarkan untuk parameter yang independen.
- **Penyelesaian kendala eksistensial:** apakah terdapat penetapan bagi metavariabel
  inferensi yang memenuhi setiap kendala yang terkumpul? Penetapan tersebut
  harus diperiksa terhadap kendala asli sebelum dapat diterima.

Menemukan satu penetapan bukanlah bukti bahwa suatu relasi berlaku untuk setiap
instansiasi. Pemeriksaan subtipe dan kesetaraan tidak memperlakukan variabel yang
belum terselesaikan sebagai bukti bagi suatu relasi.

Implementasi membatasi ukuran ekspresi, kerja pencarian, dan hasil pemecah
yang dapat direpresentasikan. Kelelahan (exhaustion), penetapan yang hilang, siklus, dan luapan aritmetika
tidak dapat menghasilkan pemeriksaan level yang berhasil. Pencarian terbatas yang gagal
tidak selalu berarti bahwa masalah matematis tak terbatas yang bersesuaian tidak memiliki
solusi.

## Polimorfisme semesta eksplisit {#explicit-universe-polymorphism}

Anotasi konkret `Type` dan `Type(n)` tersedia tanpa mengaktifkan
polimorfisme semesta. Anotasi simbolis seperti `Type(u)` memerlukan
`universe_polymorphism` dalam konfigurasi sistem-tipe proyek:

```toml
[types]
universe_polymorphism = true
```

Mengaktifkan `universe_polymorphism` memerlukan `[types].dependent = true`
(aktif secara bawaan). API pemeriksa tipe dan fase analisis semantik
mematuhi pengaturan ini; pemanggilan CLI `verum check` dan `verum build` mandiri
saat ini membiarkan `universe_polymorphism` nonaktif bahkan ketika
diatur di `Verum.toml` atau diteruskan melalui `--universe-poly`.

Sebuah deklarasi memperkenalkan nama level; anotasi menyelesaikannya dalam cakupan
leksikal tersebut:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Ejaan pengikat alternatifnya adalah `u: Level`. Parameter level bukanlah
nilai waktu jalan maupun tipe biasa. Level yang tidak dideklarasikan adalah galat, dan
dua deklarasi tidak terkait yang menggunakan nama `u` memiliki identitas yang berbeda.
Setiap pemanggilan menerima variabel inferensi baru untuk parameter level
deklarasi tersebut. Kemunculan berulang dari satu parameter berbagi substitusi pemanggilan
tersebut; pemanggilan yang independen tidak berbagi level yang diinferensikan:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

Parameter tetap kaku saat isi fungsinya diperiksa. Sebuah isi fungsi
tidak dapat menyamakan level-level yang dideklarasikan secara independen semata-mata karena satu pemanggilan dapat
menetapkan nilai yang sama kepadanya. Demikian pula, meneruskan nilai dari `Type(2)`
melalui `retain_at` tidak membenarkan pengembaliannya sebagai `Type(1)`.

Batas callable dapat merujuk ke level yang sama dengan fungsi pembungkusnya:

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Di sini `F: fn() -> Type(u)` membatasi hasil pemanggilan sebuah callable; ini
bukan batas pembentukan `F: Type(u)`. Isi fungsi dan batas callable-nya
berbagi satu substitusi level pada setiap pemanggilan. Fungsi bernama dan
closure harus memenuhi batas tersebut, dan anotasi pengembalian closure eksplisit
tidak dapat menggantikan hasil yang disyaratkan. Alias tak mutabel dari fungsi
polimorfik mempertahankan kuantor dan batas deklarasinya. Nilai fungsi bertipe dan argumen tingkat-lebih-tinggi mempertahankan kewajiban yang tertunda hingga tipe di sekitarnya selesai diinferensikan.

Impor fungsi bebas mempertahankan kuantor level melalui modul sumber
dan metadata pustaka bertipe. Tanda tangan metadata dielaborasi dalam modul
pemiliknya menggunakan aturan pemeriksaan sumber. Skema arsip yang usang dan
pengikat level yang salah bentuk memerlukan pembangunan ulang atau perbaikan pustaka;
keduanya tidak ditafsirkan sebagai tipe tanpa kendala. Menerbitkan metadata pustaka
memeriksa tanda tangan fungsi bebas yang dibawa terhadap sumber deklarasinya, termasuk
anotasi level dan kontrak. Nama pendek dan ejaan tepat yang berkualifikasi pemiliknya
mengidentifikasi deklarasi yang sama; akhiran yang cocok di modul lain
tidaklah sama. Pencocokan nama dan jumlah parameter saja tidak memadai.

Inferensi pemanggilan menangani kesetaraan level struktural, dengan komposisi
substitusi yang diperiksa dan deteksi siklus. Persamaan yang memerlukan
pencarian lebih umum atas ekspresi maksimum dapat ditolak. Batas jenis semesta
seperti `A: Type(u)`, tanda tangan peringkat-lebih-tinggi yang membawa semesta,
dan metadata metode pembawa semesta yang berdiri sendiri ditolak hingga aturan
pembentukan dan pengikatnya sepenuhnya dibawa melalui pemeriksaan. Parameter
semesta nominal, termasuk pengikat level lokal metode dalam deklarasi
nominal, tetap tidak didukung dalam metadata pustaka. Konstanta dan statik
dengan anotasi semesta juga memerlukan pembawa deklarasi yang didukung.

Metadata pustaka mempertahankan anotasi semesta konkret dalam medan rekaman
nominal dan tanda tangan protokol. Anotasi medan dan metode yang dibawa
dielaborasi dalam modul pemiliknya; argumen tipe biasa tetap berbeda
dari level semesta. Konsumen kompiler dan layanan bahasa menggunakan
pemuat deklarasi yang sama. Sebagai contoh:

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Mengimpor deklarasi ini mempertahankan baik level dari `value` maupun
argumen dari `extra`. Mengubah `read` agar mengembalikan `Type(0)` akan ditolak.
Anotasi hasil protokol menerima pemeriksaan level yang sama, termasuk
pemanggilan melalui batas protokol yang berkualifikasi. Pembaca arsip memeriksa
deklarasi yang dibawa terhadap tata letak struktural deskriptor dan
menolak deklarasi yang berkonflik untuk satu pemilik. Impor bernama, impor
wildcard, dan rantai ekspor ulang mempertahankan tipe deklarasi kanonis dalam metadata
pustaka. Impor tipe privat dan pengikatan yang diganti namanya tetap lokal terhadap
modul deklarasi: tipe tak terkait dengan nama yang sama tidak dapat menyuplai
impor yang hilang. Metadata deklarasi yang berkonflik
atau lingkungan impor yang berubah harus ditolak sebelum tipe yang di-cache
dapat digunakan kembali. Pemuatan deklarasi yang gagal tidak dapat mensertifikasi tipe
sementara atau konstruktor variannya untuk pencarian di kemudian hari. Pemeriksaan ini tidak menetapkan
pengangkutan dan penegakan menyeluruh atas protokol generik atau batas kesetaraan
tipe-terkait melalui setiap jalur arsip, juga tidak membuktikan setiap tata letak waktu jalan
atau keseluruhan kompiler.

### Rekaman dengan medan bernilai tipe {#records-with-a-type-valued-field}

Medan sebelumnya yang bertipe `Type` dapat menentukan tipe medan berikutnya.
Dalam contoh ini, memilih `Int` untuk `carrier` memerlukan nilai bertipe
`Witness<Int>` untuk `witness`.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

Deklarasi menetapkan ketergantungan tersebut. Argumen bernama dapat muncul dalam
urutan mana pun. Dalam `repack`, kedua proyeksi berasal dari pengikatan tak mutabel
yang sama. Diberikan parameter kedua `y: &Pack`, mengganti `x.witness` dengan
`y.witness` gagal karena kedua pembawa (carrier) tersebut tidak memiliki kesetaraan yang ditetapkan.

Dalam `repack_alias`, pemeriksa dapat mengikuti isi `forward` kembali ke masukannya.
Alias lokal yang tak mutabel mempertahankan identitas tersebut. Jika sebuah pembantu memilih di antara
dua referensi, tipe kembaliannya saja tidak dapat mengidentifikasi pembawa mana yang menyuplai
saksi tersebut. Pemeriksa menolak proyeksi dependen melalui hasil tersebut.

Untuk mengubah pembawa, konstruksikan penggantian lengkap bersama dengan
saksi bagi pembawa baru tersebut. Sebuah spread yang mewarisi saksi lama harus
memenuhi pemeriksaan yang sama. Penulisan langsung ke pembawa dan peminjaman mutabel atas
medan tersebut ditolak. Untuk proyeksi dependen, gunakan nilai lokal yang tak mutabel
atau referensi bersama. Pengikatan mutabel dapat menerima penggantian
lengkap. Begitu suatu proyeksi mengidentifikasi penerima dalam tipe sebuah
saksi, pemanggilan metode dengan `&mut self` pada penerima tersebut juga ditolak.
Metode yang dideklarasikan dengan `&self` tetap dapat memeriksanya. Aturan yang sama berlaku
ketika penerimanya adalah sebuah medan atau metodenya berasal dari batas protokol.

Pustaka standar menggunakan hubungan ini di `core.math.hott.NType`.
Medannya `truncation` bertipe `IsTrunc<carrier, N>`, sehingga baik pembawa
dari penerima maupun indeks pemotongannya yang berupa bilangan bulat sama-sama penting. Medan-medan tersebut memiliki
visibilitas modul.

Arsip VBC mempertahankan rekaman deklarasi pembawa dan posisi medannya, serta
mempertahankan indeks `meta` `N` dalam urutan parameter generik. Ini mempertahankan
deklarasi tersebut; ini tidak menyediakan eksekusi tipe dependen secara penuh.
Kode yang dapat dieksekusi dengan proyeksi medan-tipe yang tidak disubstitusikan ditolak oleh
juru bahasa dan AOT. Argumen generik ambigu yang dapat menyembunyikan ketergantungan
pembawa juga ditolak hingga peran tipe atau nilainya ditetapkan
dari deklarasi target.

Tanda tangan yang diperiksa tidak menyediakan representasi waktu jalan untuk tipe
sembarang. Aljabar level juga tidak menyiratkan dukungan untuk `imax`, level tak terbatas,
atau aritmetika sembarang di dalam `Type(...)`.

## Proposisi dan komputasi {#propositions-and-computation}

`Prop` mengklasifikasikan proposisi; `Bool` adalah tipe data dengan nilai yang
dapat dibedakan `true` dan `false`. Memeriksa ekspresi Boolean dan mengonstruksi
bukti atas suatu proposisi adalah operasi yang berbeda.

Stratifikasi semesta saja tidak menetapkan ketakrelevanan bukti (proof irrelevance) maupun
penghapusan bukti yang aman (safe proof erasure). Hal tersebut bergantung pada aturan kesetaraan dan
eliminasi milik pemeriksa bukti serta pada backend eksekusi. Oleh karena itu akan keliru
untuk menurunkan kesetaraan sembarang di antara suku-suku bukti, atau izin
untuk mengeliminasi bukti menjadi data waktu jalan, semata-mata dari pemeriksaan semesta yang berhasil.

Lihat [DSL Pembuktian](./proof-dsl.md) untuk konstruksi bukti yang diperiksa dan
[tipe penyempurnaan](./refinement-types.md) untuk kewajiban pada nilai biasa.

## Batas verifikasi {#verification-boundary}

Implementasi level menggunakan bentuk normal hingga yang terdiri dari konstanta
dan suku-suku variabel-ditambah-offset. Pembuktian Lean independen menetapkan
semantik normalisasi dan keabsahan aturan pengurutan universalnya.
Pemeriksaan pemutaran ulang (replay) mengikat bentuk normal yang dihasilkan ke ekspresi sumber tepatnya,
termasuk identitas variabel dan operan bersarang, sebelum menurunkan pertidaksamaan
level. Saksi yang tidak terkait tidak dapat mensertifikasi ekspresi yang berbeda.

Pemutaran ulang independen juga memeriksa peta deklarasi-ke-metavariabel yang persis
serta ekspresi level terselesaikan yang dihasilkan oleh instansiasi asli. Teorema
substitusi mempertahankan denotasi di bawah kesepakatan valuasi
eksplisit; metavariabel yang belum terselesaikan tetap terkuantifikasi secara universal. Untuk
contoh yang terselesaikan, penetapan yang disuplai diperiksa terhadap setiap
pengikatan sebelum suatu persamaan disertifikasi. Ini membedakan substitusi
yang valid dari penanda keberhasilan pemecah.

Hasil ini menyangkut aljabar level dan saksi-saksinya yang diperiksa. Ini bukanlah
bukti atas keseluruhan kompiler, waktu jalan, elaborator polimorfik, atau konsistensi
bahasa. Demikian pula, status keberhasilan pemecah SMT saja tidak mensertifikasi
penetapan semesta: implementasi mengevaluasi ulang kendala
asli dan substitusi yang dihasilkan.

## Lihat juga {#see-also}

- [Tipe dependen](./dependent-types.md)
- [Tipe penyempurnaan](./refinement-types.md)
- [DSL Pembuktian](./proof-dsl.md)
- [Referensi tata bahasa — Tipe](../reference/grammar-ebnf.md#2-7-types)
