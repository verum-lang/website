---
sidebar_position: 4
title: Kontrak
description: "Dokumentasi Verum: Kontrak."
locale: "id"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/id/docs/verification/contracts"
---

# Kontrak {#contracts}

Kontrak melampirkan prasyarat, pascasyarat, dan invarian pada fungsi
dan perulangan. Kontrak menjadi jembatan antara "menurut saya ini berlaku"
dan "kompilator telah membuktikan ini berlaku."

:::note{title="verum check tidak menjalankan fase kewajiban SMT"}
`verum check` melakukan pemeriksaan tipe dan, untuk hal apa pun yang tidak
dapat diselesaikan secara statis, beralih ke asersi waktu jalan — perintah ini
tidak memanggil solver, sehingga tidak dapat melaporkan kegagalan kontrak
dalam bentuk apa pun. `verum verify` adalah titik masuk khusus yang menuntaskan
kewajiban `requires`/`ensures`/penyempurnaan melalui SMT dan dapat gagal
pada kewajiban tersebut. Jika Anda mencoba melihat pelanggaran kontrak dan
`verum check` tidak melaporkan apa pun, hal itu memang diharapkan — gunakanlah
`verum verify`.
:::

## Memilih bentuk kontrak {#choosing-a-contract-form}

| Bentuk | Dilampirkan pada | Paling cocok untuk |
|---|---|---|
| Tipe penyempurnaan (`Int { self != 0 }`) | Definisi tipe atau parameter | Invarian yang menyertai nilai ke mana pun ia diteruskan atau disimpan |
| `requires` | Tanda tangan fungsi | Prasyarat yang menghubungkan beberapa argumen (misalnya `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Tanda tangan fungsi | Pascasyarat pada `result` dan hubungannya dengan masukan |
| `old(expr)` | Di dalam `ensures` | Menghubungkan keadaan pasca-mutasi dengan keadaan pra-panggilan (misalnya `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | Perulangan `while` / `for` & rekursi | Properti perulangan induktif dan ukuran terminasi berdasar baik (*well-founded*) |

## Mulai cepat — lolos vs contoh penyangkal {#quick-start}

Tulis fungsi dengan prasyarat dan pascasyarat, lalu jalankan
`verum verify` agar solver SMT membuktikan (atau menyangkal) kewajibannya:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

Menjalankan `verum verify` menuntaskan pascasyarat di seluruh masukan yang
memenuhi `hi >= 0`:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Jika Anda merusak cabang `else if` (`if x < 0 { 0 } else { x }`), solver
akan menghasilkan contoh penyangkal konkret alih-alih bug waktu jalan yang
tersembunyi:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Pemeriksaan kontrak yang dapat dijalankan {#runnable-contract-check}

Jalankan fungsi yang dilindungi oleh klausa `requires` dan `ensures` yang diperiksa oleh pemverifikasi sebelum eksekusi:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Sekilas tentang sintaks klausa {#clause-syntax-at-a-glance}

Verum menerima klausa kontrak dalam dua bentuk yang setara.

**Bentuk polos** — setiap kata kunci klausa memperkenalkan satu atau lebih
predikat yang dipisahkan koma (`requires_clause` / `ensures_clause` di
`grammar/verum.ebnf`). Mengulang kata kunci pada barisnya sendiri adalah
konvensi yang digunakan di seluruh stdlib dan spesifikasi kesesuaian VCS di
bawah `vcs/specs/L1-core/proof/contracts/`:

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

Daftar yang dipisahkan koma pada satu klausa `requires` atau `ensures` tunggal
(misalnya `requires pre1, pre2` atau `ensures post1, post2`) diurai oleh aturan
yang sama dan dikonjungsi secara identik.

**Bentuk `where`** — diterima untuk pascasyarat (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Perhatikan bahwa `where requires` tidak dapat diurai — selalu tulis prasyarat
dengan kata kunci `requires` polos pada tanda tangannya.

## `requires` — prasyarat {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Beberapa prasyarat dapat mengulang kata kunci `requires` atau memisahkan
predikat dengan koma pada satu klausa `requires`:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Secara semantik, klausa `requires` diasumsikan sebagai hipotesis saat
memverifikasi badan fungsi yang dipanggil dan menyatakan prasyarat yang
diharapkan dari pemanggil.

:::note{title="Batas penegakan di sisi pemanggil saat ini"}
`verum verify` mengasumsikan klausa `requires` saat memeriksa badan fungsi yang
dipanggil, tetapi penuntasan klausa `requires` di sisi pemanggil di seluruh
titik pemanggilan arbitrer belum diberlakukan secara seragam. Bila penolakan
langsung di titik pemanggilan diperlukan, lampirkan tipe penyempurnaan langsung
pada parameter (seperti `b: Int { self != 0 }`) atau jaga pemanggilan secara
eksplisit.
:::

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

Setiap klausa `ensures` menerima satu atau lebih ekspresi boolean yang dipisahkan
koma; mengulang `ensures` mengonjungsi semua pascasyarat. `result` merujuk pada
nilai kembalian.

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
    let n: Int = s.parse_int()?;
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
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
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
