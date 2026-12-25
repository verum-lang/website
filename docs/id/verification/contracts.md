---
sidebar_position: 4
title: Kontrak
description: "Dokumentasi Verum: Kontrak."
locale: "id"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/id/docs/verification/contracts"
---

# Kontrak {#contracts}

Kontrak melampirkan prasyarat, pascasyarat, dan invarian pada fungsi
dan perulangan. Kontrak menjadi jembatan antara "menurut saya ini berlaku"
dan "kompilator telah membuktikan ini berlaku."

:::note{title="`verum check` tidak menjalankan fase kewajiban SMT"}
`verum check` melakukan pemeriksaan tipe dan, untuk hal apa pun yang tidak
dapat diselesaikan secara statis, beralih ke asersi waktu jalan — perintah ini
tidak memanggil solver, sehingga tidak dapat melaporkan kegagalan kontrak
dalam bentuk apa pun. `verum verify` adalah titik masuk khusus yang menuntaskan
kewajiban `requires`/`ensures`/penyempurnaan melalui SMT dan dapat gagal
pada kewajiban tersebut. Jika Anda mencoba melihat pelanggaran kontrak dan
`verum check` tidak melaporkan apa pun, hal itu memang diharapkan — gunakanlah
`verum verify`.
:::

## Sekilas tentang sintaks klausa {#clause-syntax-at-a-glance}

Verum menerima klausa kontrak dalam dua bentuk yang setara.

**Bentuk polos** — setiap kata kunci klausa berdiri sendiri pada baris
tanda tangannya masing-masing. Setiap prasyarat menggunakan `requires`
tersendiri; setiap pascasyarat menggunakan `ensures` tersendiri. Bentuk ini
digunakan di seluruh stdlib dan spesifikasi kesesuaian VCS di bawah
`vcs/specs/L1-core/proof/contracts/`:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**Bentuk `where`** — diterima untuk tanda tangan satu baris dengan satu
`ensures`:

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Dua jebakan yang diberlakukan oleh kompilator saat ini:

1. `where requires` tidak dapat diurai — gunakan kata kunci `requires`
   polos pada baris tanda tangannya sendiri.
2. Setiap prasyarat / pascasyarat memerlukan kata kuncinya masing-masing;
   penggabungan dengan koma pada satu baris (misalnya `requires a, b, c` atau
   `ensures x, y`) gagal diurai. Ulangi kata kunci untuk setiap klausa.

## `requires` — prasyarat {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Beberapa prasyarat: ulangi kata kunci `requires` (tanpa penggabungan
koma pada satu baris).

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Setiap pemanggil harus memenuhi konjungsi semua klausa `requires` — itulah
klaim yang dibuat bagian ini, dan klaim tersebut saat ini tidak berlaku
sebagaimana diuji. `fn divide(a: Int, b: Int) -> Int requires b != 0 { a / b }`
yang dipanggil dengan argumen literal `0` telah diperiksa secara langsung
menggunakan `verum verify`: baik `divide` maupun pemanggilnya melaporkan
`Proved`, bukan kegagalan. **Transkrip yang sebelumnya ada di sini telah
dihapus alih-alih dikoreksi** — transkrip tersebut tidak pernah cocok dengan
bentuk keluaran `verum verify` yang sebenarnya (laporan per fungsi dengan
contoh penyangkal mentah, bukan blok `error[...]` yang tertambat pada sumber),
dan mengingat klaim itu sendiri tidak dapat direproduksi, menampilkan transkrip
yang "dikoreksi" akan menyajikan pemeriksaan yang lolos seolah-olah gagal.
Apakah pemenuhan prasyarat di sisi pemanggil diberlakukan sama sekali masih
menjadi pertanyaan terbuka, bukan sekadar kesenjangan dokumentasi.

Prasyarat berpadu secara alami dengan tipe penyempurnaan. Contoh di atas
setara dengan:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Utamakan bentuk penyempurnaan bila prasyarat menyangkut satu parameter
saja; utamakan klausa `requires` bila prasyarat mencakup beberapa parameter
atau merujuk pada keadaan eksternal:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — pascasyarat {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Setiap kata kunci `ensures` mengambil satu ekspresi boolean; beberapa klausa
dikonjungsi dengan mengulang kata kuncinya. `result` merujuk pada nilai
kembalian.

## `invariant` dan `decreases` pada perulangan {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** berlaku saat masuk ke perulangan dan setelah setiap iterasi.
- **`decreases`** adalah ukuran berdasar baik (well-founded) yang berkurang
  secara ketat di setiap iterasi — membuktikan terminasi.

Tanpa `decreases` eksplisit, kompilator mencoba menyimpulkannya dari
bentuk perulangan (`while i < n` dengan `i += 1`). Jika inferensi gagal,
Anda harus menyediakannya.

## `throw` dan bingkai galat {#throw-and-the-error-frame}

Fungsi dengan `throws(E)` berkomitmen pada kontrak untuk kasus galatnya:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` dalam kontrak {#forall-exists-in-contracts}

Kuantor terbatas merupakan warga kelas satu:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Kuantor tak terbatas (`forall i: Int. ...`) diizinkan tetapi dapat
menurunkan kinerja pembuktian; solver sering kali memerlukan pemicu (trigger).

## `old()` — merujuk pada keadaan sebelumnya {#old-referring-to-prior-state}

Dalam pascasyarat metode yang memutasi keadaan, `old(self.field)` merujuk
pada nilai bidang saat pemanggilan dimulai:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Pewarisan kontrak {#contract-inheritance}

Sebuah protokol dapat mendeklarasikan kontrak; implementasinya harus
memenuhi kontrak tersebut:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Setiap `implement Stack<T> for X` wajib memenuhi kontrak tersebut; kompilator
memancarkan satu kewajiban per metode per implementasi.

## Kontrak sebagai dokumentasi {#contracts-as-documentation}

Kontrak yang lolos verifikasi sekaligus berfungsi sebagai dokumentasi. Alat
docgen (`verum doc`) mengekstraknya ke dalam referensi yang dihasilkan:

```verum
/// Mentransfer `amount` dari `from` ke `to`, dengan asumsi kedua akun
/// berbeda dan `from` memiliki saldo yang cukup.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Logika pemisahan (kasus terpilih) {#separation-logic-selected-cases}

Asersi pemisahan menyatakan kepemilikan tepat atas sel heap dan komposisi
terpisah (disjoint). API SMT eksplisitnya adalah
`verum_smt::separation_logic::SepLogicEncoder`. Encoder ini memeriksa
implikasi antar-asersi; ia tidak dengan sendirinya membuktikan akses memori
dalam badan fungsi maupun menyediakan sertifikat kernel yang dapat diputar
ulang. Pemanggilan sumber mempertahankan makna yang dideklarasikan; nama
fungsi tidak memilih semantik spasial.

Inti yang didukung mencakup heap kosong, kepemilikan tunggal (singleton),
konjungsi pemisah, dan logika skalar bercakupan. Partisi larik umum dan
tata letak rekursif tidak ditetapkan oleh encoder ini. Lihat
[Logika pemisahan](./separation-logic.md) untuk semantik tepatnya, kasus yang
tidak didukung, dan batasan integrasi sumber.

## Lihat juga {#see-also}

- **[Verifikasi bertahap](/id/docs/verification/gradual-verification)** —
  kapan setiap kontrak diperiksa.
- **[Refleksi penyempurnaan](/id/docs/verification/refinement-reflection)**
  — memperluas kosakata kontrak dengan predikat yang direfleksikan.
- **[Pembuktian](/id/docs/verification/proofs)** — ketika kontrak
  memerlukan penuntasan manual.
