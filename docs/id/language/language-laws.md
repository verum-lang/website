---
sidebar_position: 34
title: Hukum Bahasa
description: "Aturan keapikan bentuk (well-formedness) yang membuat seluruh kelas cacat tidak dapat diekspresikan — cakrawala visibilitas konstruktor dan kejelasan kesetaraan boolean."
locale: "id"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/id/docs/language/language-laws"
---

# Hukum Bahasa {#language-laws}

Filosofi desain Verum adalah bahwa jaminan yang paling berharga adalah jaminan
yang dibuat bahasa **tidak dapat diekspresikan untuk dilanggar** — bukan sekadar ditangkap oleh
linter, bukan diperbaiki oleh kompilator, melainkan memang tidak menjadi bagian dari
bahasa. Halaman ini mendokumentasikan *hukum bahasa* (*language laws*): aturan keapikan bentuk
yang dilapiskan di atas tata bahasa. Preseden operator dan penguraian (*parsing*) tidak pernah
diubah oleh suatu hukum — sebuah hukum hanya menolak program yang maknanya akan
mengejutkan secara diam-diam.

Hukum diterapkan dalam tiga tahap: **warn** (bawaan — pelanggaran tetap
dikompilasi dengan diagnostik), **strict** (`VERUM_LANGUAGE_LAWS=strict` —
pelanggaran menjadi galat), dan pada akhirnya strict secara bawaan dengan jalan keluar
warisan yang terdokumentasi. `VERUM_LANGUAGE_LAWS=legacy` membungkamnya
sepenuhnya.

:::caution{title="Mode ini hanya berupa variabel lingkungan"}
Tidak ada flag `--language-laws`. `verum check --language-laws=strict`
keluar dengan `error: unexpected argument '--language-laws' found`; variabel
ini dibaca sekali per proses, jadi tetapkan pada perintahnya:

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn berarti program tetap dikompilasi, dan resolusi yang meragukan
tetap terjadi.** Itulah tujuan tahap ini, dan hal tersebut layak
dilihat sebelum membaca hukum-hukum di bawah. Berkas ini tidak mendeklarasikan apa pun
dan menyebut sebuah konstruktor yang dimiliki oleh tipe stdlib yang tidak pernah
di-mount-nya:

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Perhatikan apa yang dilakukan dan tidak dilakukan mode strict: mode ini
menarik kembali resolusi di luar cakrawala, sehingga nama tersebut tidak memiliki apa pun lagi
untuk diikat dan penolakan datang sebagai **variabel tak terikat** biasa.
Penolakan itu tidak datang sebagai `E430`, dan tidak membawa bantuan hukum
"kualifikasikan atau mount". Lihat teks peringatan apabila Anda perlu
mengetahui *mengapa* suatu nama menjadi tak terikat di bawah mode strict.

## Hukum 1 — Cakrawala visibilitas konstruktor {#law-1-constructor-visibility-horizon}

Konstruktor varian polos (tanpa kualifikasi) hanya sah apabila tipe jumlah
pemiliknya berada dalam *cakrawala mount* (*mount horizon*) berkas tersebut:

* tipe tersebut **dideklarasikan di berkas yang sama**, atau
* tipe tersebut **disebutkan oleh `mount` eksplisit** pada berkas (secara langsung,
  atau melalui daftar berkurung kurawal — me-mount nama varian membawa tipe
  pemiliknya ke dalam cakrawala), atau
* tipe tersebut adalah salah satu dari tiga **pembawa prelude**: `Maybe`,
  `Result`, `Ordering` — yang konstruktornya (`Some`, `None`, `Ok`,
  `Err`, `Less`, `Equal`, `Greater`) bersifat polos di mana saja.

Di luar cakrawala, tulis konstruktor secara terkualifikasi: `Type.Variant`.
Mount glob (`mount m.*`) mengimpor tipe dan fungsi tetapi **tidak**
memperluas cakrawala konstruktor polos.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // dalam cakrawala: di-mount secara eksplisit
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // terkualifikasi: selalu sah
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: konstruktor polos di luar cakrawala
                                // mount tipenya — tulis
                                // `SomeOtherEnum.StrayCase` atau mount tipenya.
                                // Suatu PERINGATAN pada tahap bawaan: fungsi
                                // ini tetap dikompilasi, dan `StrayCase`
                                // terikat ke pemilik mana pun yang dipilih
                                // resolusi. Menjadi galat hanya di bawah
                                // `VERUM_LANGUAGE_LAWS=strict`.
}
```

### Mengapa {#why}

Dua modul pustaka yang berbeda dapat secara sah menggunakan kembali ejaan
varian (`UoInsert` sebagai operasi update-hook *dan* sebagai peristiwa audit; belasan
tipe mengeja varian `IoError`). Tanpa aturan cakrawala,
penyelesaian konstruktor polos memerlukan heuristik pemecah seri global —
dan heuristik apa pun terkadang memilih pemilik yang salah *secara diam-diam*,
membangun nilai dengan tipe yang salah atau tag yang salah. Cakrawala
menjadikan pemilik sebagai **fakta lokal yang deterministik dari berkas**:
entah tepat satu tipe yang di-mount mendeklarasikan nama tersebut, atau program
menyatakannya secara eksplisit.

Diagnostik: `E430` (di luar cakrawala, beserta saran *did-you-mean* yang mencantumkan
kandidat pemilik) dan `E431` (dua tipe dalam cakrawala mendeklarasikan konstruktor
yang sama — kualifikasikan untuk menghilangkan ambiguitas).

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: konstruktor polos 'Pending' ambigu di antara pemilik yang terlihat A, B
let y = A.Pending;    // kualifikasi eksplisit: tidak ambigu
```

`E431` dipancarkan terlepas dari urutan deklarasi — menukar `A` dan `B`
menghasilkan diagnostik ambiguitas yang sama alih-alih memilih salah satu pemilik
secara diam-diam. Di bawah tahap **warn** bawaan, pemeriksa tipe melaporkan `E431`
dan penurunan (*lowering*) bytecode tetap menolak konstruktor ambigu yang belum terselesaikan;
di bawah `VERUM_LANGUAGE_LAWS=strict`, `E431` adalah galat keras. Menyediakan
tipe pemilik yang diharapkan (seperti parameter fungsi atau anotasi pengembalian)
atau mengkualifikasikan konstruktor (`A.Pending`) menyelesaikannya dengan bersih.

## Hukum 2 — Kejelasan kesetaraan boolean {#law-2-boolean-equality-clarity}

Di dalam rantai `&&` / `||` polos, `==` atau `!=` yang **kedua operannya
bertipe `Bool`** harus diberi tanda kurung apabila konjung saudaranya juga merupakan
atom boolean:

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // eksplisit: sah
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: diurai sebagai `a && (a == a)`,
                                // yang sama saja dengan `a` — dengan operan
                                // Bool KEDUA pembacaan lolos pemeriksaan tipe,
                                // sehingga salah urai terjadi diam-diam
{
    a
}
```

Perbandingan biasa tidak tersentuh — `x == a || x == b` dan
`n >= 0 && flag == true` tetap persis seperti adanya.

### Mengapa {#why-1}

`==` mengikat lebih kuat daripada `&&` di Verum, sebagaimana di sebagian besar bahasa, dan hal itu
tidak akan berubah — perubahan preseden akan mengurai ulang secara diam-diam
program yang sudah ada, satu bahaya migrasi yang lebih buruk daripada galat apa pun.
Masalahnya lebih sempit: ketika operannya boolean, *kedua*
pembacaan lolos pemeriksaan tipe, sehingga tidak ada yang memberi tahu Anda bahwa program bermakna lain
dari apa yang tertulis. Dalam klausa `requires`/`ensures` ini adalah
mode kegagalan terburuk yang mungkin terjadi — hukum boolean yang salah tulis dapat menjadi
tautologi dan *terbukti secara hampa* (*prove vacuously*). Hukum ini mengubah divergensi
diam-diam tersebut menjadi `E432`, yang mencetak hasil urai sebenarnya di samping kedua
pembacaan yang berkurung.

## Hukum 3 — Pengikatan tak terbantahkan {#law-3-irrefutable-binding}

Tiga posisi mengikat tepat satu kali terhadap tepat satu nilai, sehingga suatu
pola yang digunakan di salah satunya harus cocok setiap saat: **parameter
fungsi** (dicocokkan terhadap apa pun yang dilewatkan pemanggil), **`let`**
biasa, dan **klausa `let` pada komprehensi** (diikat sekali per baris).

```verum
let n = 5;
let 7 = n;                       // E429: literal hanya cocok satu nilai dari banyak nilai
let 1..=9 = n;                   // E429: rentang, keberatan yang sama
let 1 | 2 = n;                   // E429: alternatif dapat gagal

set{ y for x in xs let 7 = x }   // E429: klausa mengikat sekali per baris
```

Kasus yang dapat dibantah memiliki produksinya sendiri — `let … else { … }` — dan
komprehensi menyaring dengan klausa `if` *sebelum* mengikat:

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Mengapa {#why-2}

Pola yang tidak cocok tidak mengikat apa pun, dan tidak ada yang memberi tahu. Kasus
parameter diukur lebih dahulu: `fn handle(Event.Keypress(code):
Event)` yang dipanggil dengan `Event.Click(999)` mengembalikan pegangan varian mentah
dari fungsi yang dideklarasikan mengembalikan `Int` — bukan panic, bukan muatan (*payload*),
melainkan nilai yang salah dengan tipe yang salah. Kasus komprehensi lebih buruk lagi,
karena penurunannya (*lowering*) adalah pengikatan tanpa syarat tanpa pengujian kecocokan:
pengikatan menyimpan slot muatan yang belum diperiksa dan pembacaan medan pertama padanya
mendereferensikan null.

Tidak seperti Hukum 1 dan 2, hukum ini tidak bertahap — E429 adalah galat di ketiga
posisi tersebut, tanpa mode warn, karena tidak ada pembacaan mana pun
yang membuat program itu dimaksudkan untuk bekerja.

:::caution{title="Setengah varian belum diberlakukan"}
`let Maybe.Some(x) = v;` tanpa `else` masih diterima dan masih
mengikat muatan yang belum diperiksa. Menentukan sifat dapat dibantah untuk suatu varian membutuhkan
tipe yang telah diselesaikan — `let UserId(n) = id;` pada newtype bervarian tunggal
selalu cocok dan harus tetap sah — sedangkan pemeriksaan yang memunculkan E429
membaca sintaksis polanya. Pohon kode tidak memiliki satu pun
`let Type.Variant(…)` terkualifikasi tanpa `else`, dan lima
tempat yang mendestrukturisasikannya sudah menggunakan `let … else`. Sensusnya hanya satu
baris, dan angka yang dicetaknya adalah angka yang penting:

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

Lima baris ke stderr, dan `0` — tidak satu pun tanpa `else`. Tulis dengan
cara itu setiap kali tipenya memiliki lebih dari satu varian.
:::

## Interaksi dengan verifikasi {#interaction-with-verification}

Hukum 1 dan 2 hadir pertama-tama untuk permukaan pembuktian. `ensures` yang hampa lebih
buruk daripada yang gagal; konstruktor yang terikat pada pemilik yang salah
membuat kewajiban pembuktian atas tipe yang salah. Di bawah
`@verify(thorough)` dan profil deterministik, mode strict dari
hukum-hukum ini tersirat. Hukum 3 tidak memerlukan pentahapan — pengikatan yang tidak
terjadi tidak dapat membawa kewajiban pembuktian tentang nilainya sendiri.
