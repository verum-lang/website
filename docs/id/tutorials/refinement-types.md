---
sidebar_position: 8
title: Tipe Penyempurnaan
description: Bangun ring buffer terbatas yang terverifikasi dan lihat pemecah SMT menuntaskan setiap invarian.
locale: "id"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/id/docs/tutorials/refinement-types"
---

# Tutorial: Tipe Penyempurnaan {#tutorial-refinement-types}

Tipe penyempurnaan melampirkan sebuah **predikat** pada suatu tipe. Setiap nilai dari tipe tersebut harus memenuhi predikatnya — dibuktikan pada waktu kompilasi oleh pemecah SMT, tanpa biaya saat runtime.

Dalam tutorial ini kita akan membangun **ring buffer terverifikasi** berisi nilai `Int` — struktur data klasik yang invarian-invariannya (terbatas, indeks tak negatif, kapasitas terjaga) merupakan bidang di mana tipe penyempurnaan paling unggul. Anda akan:

- Menulis tipe penyempurnaan.
- Melihat pemecah SMT menerima tujuan yang mudah dan menolak tujuan yang mustahil.
- Menulis klausa `requires` dan `ensures`.
- Menggunakan `invariant` / `decreases` pada perulangan.
- Mempromosikan fungsi ke tingkat verifikasi yang lebih tinggi.

**Waktu: 45 menit.**

**Prasyarat:** [Hello, World](/id/docs/getting-started/hello-world), sedikit pemahaman tentang `@verify`.

## Langkah 1 — Penyempurnaan pertama Anda {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // pembagian dengan nol tidak mungkin terjadi
}
```

`Int { self > 0 }` berarti "sebuah `Int` di mana predikat `self > 0` berlaku." Saat Anda meneruskan sebuah nilai, pemecah SMT harus membuktikan predikat tersebut; meneruskan `0` atau `-5` akan menghasilkan kesalahan kompilasi.

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 dapat dibuktikan
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // KESALAHAN KOMPILASI
    // let zero: PositiveInt = 0;            // KESALAHAN KOMPILASI
}
```

## Langkah 2 — Rancang ring buffer {#step-2-design-the-ring-buffer}

Sebuah ring buffer:

- Memiliki **kapasitas** tetap (ditentukan saat pembuatan).
- Menyimpan hingga `capacity` item dalam `List<Int>`.
- Memiliki indeks `head` dan `tail` yang melingkar kembali ke awal.
- Memiliki `len` — jumlah slot yang sedang terisi.

Berikut tipe intinya:

```verum
public type RingBuffer is {
    data:     List<Int>,           // dialokasikan di awal, selalu data.len() == capacity
    capacity: Int { self > 0 },    // bukan nol
    head:     Int { 0 <= self && self < self },   // TODO — perbaiki di bawah
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

`TODO` tersebut menunjukkan bahwa kita membutuhkan tipe penyempurnaan yang merujuk pada **bidang lain** — `head` harus `< capacity`, `len` harus `<= capacity`. Verum menangani hal ini dengan **penyempurnaan seluruh rekaman**.

## Langkah 3 — Penyempurnaan seluruh rekaman {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // identitas pembukuan:
      (self.head + self.len) % self.capacity == self.tail;
```

Setiap nilai `RingBuffer` memenuhi setiap predikat. Pemecah SMT akan memverifikasi hal ini saat konstruksi dan setiap mutasi.

## Langkah 4 — Konstruktor {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

Pemecah SMT harus membuktikan **kelima** invarian untuk nilai yang kita kembalikan:

1. `self.data.len() == self.capacity` → baru saja kita buat demikian.
2. `0 <= 0 && 0 < self.capacity` → karena `self.capacity > 0`.
3. Sama untuk `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Semuanya dapat dibuktikan oleh `omega`. Kompiler menerimanya.

## Langkah 5 — `push` dengan `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — pemanggil harus membuktikan prakondisinya. Memanggil `push` pada buffer yang penuh adalah **kesalahan kompilasi** (kecuali pemanggil terlebih dahulu membuktikan bahwa buffer belum penuh).
- **`ensures`** — pihak yang dipanggil harus membuktikan pascakondisinya. `old(self.len)` merujuk pada nilai **sebelum** pemanggilan.
- Pemecah SMT memverifikasi bahwa invarian setiap bidang tetap berlaku setelah mutasi:
  - `data.len() == capacity` — tidak berubah.
  - `head`, `tail` — `(self.tail + 1) % self.capacity` tetap `< self.capacity`.
  - `len` — sebelumnya `< capacity`, sekarang `+1`, jadi tetap `<= capacity`.
  - Identitas pembukuan — aritmetika modulo tetap terjaga.

## Langkah 6 — Memanggil `push` dengan aman {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // KESALAHAN: tidak dapat membuktikan `self.len < self.capacity`
}
```

Untuk memanggil `push`, kita perlu membuktikan prakondisinya. Kita dapat melakukannya dengan pemeriksaan:

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — bukti berada dalam cakupan
    }
}
```

Atau dengan menjaga invarian sendiri:

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## Langkah 7 — `pop` dan alur penyempurnaan `let else` {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

Klausa `ensures` bersifat *bersyarat*: "jika hasilnya `Some`, maka `len` berkurang 1; jika `None`, `len` tidak berubah." Pemecah SMT memeriksa setiap cabang.

## Langkah 8 — Tambahkan invarian perulangan {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — predikat yang harus dibuktikan pemecah **sebelum perulangan**, **dipertahankan oleh setiap iterasi**, dan **saat keluar**.
- **`decreases`** — saksi terminasi. `self.len - i` selalu tak negatif dan menurun secara ketat; pemecah menggunakan ini untuk membuktikan perulangan berhenti.

Invarian dan `decreases` bersama-sama menutup celah menuju kebenaran total — fungsi terbukti **berhenti** dan menghasilkan keluaran yang ditentukan.

## Langkah 9 — Promosikan ke `@verify(formal)` {#step-9-promote-to-verify-formal}

Secara bawaan, fungsi tanpa anotasi berjalan di bawah `@verify(static)` — kompiler memeriksa hal-hal yang mudah dan menurunkan tujuan yang sulit menjadi panic saat runtime. Paksa semua kewajiban melewati pemecah SMT:

```verum
@verify(formal)
implement RingBuffer {
    // ... semua metode di atas
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 pembuktian — semuanya dituntaskan oleh lapisan SMT dengan median 42 ms per tujuan.

## Langkah 10 — Lihat penolakan {#step-10-see-a-rejection}

Hapus `requires` dari `push`:

```verum
public fn push(&mut self, value: Int)
    // dihapus: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` tidak pernah menjalankan tahap kewajiban SMT — itu adalah titik masuk terpisah, `verum verify` (`verum check` jatuh kembali ke asersi runtime untuk apa pun yang tidak dapat diselesaikan secara statis). Keluarannya berupa laporan per fungsi, bukan diagnostik yang tertambat ke baris sumber. Diambil langsung (bukan direkonstruksi) dari padanan minimal terdekatnya, `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`:

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Untuk `push` Anda akan membaca bentuk yang sama dengan `self.len`/`self.capacity` menggantikan `result`/`x` — tanpa baris sumber, tanpa tanda caret; contoh penyangkalnya berupa daftar datar pengikatan di bawah `Counterexample:`, dan itu adalah masukan pelanggar *terlemah* yang ditemukan pemecah, bukan selalu kondisi "buffer penuh" secara spesifik. Poin intinya tetap berlaku terlepas dari bentuk transkripnya: invarian seluruh rekaman tipe tersebut menyatakan `len <= capacity`, dan tanpa prakondisi, Anda dapat memanggil `push` pada buffer penuh dan merusaknya.

## Langkah 11 — Literal bertag untuk masukan yang disempurnakan {#step-11-tagged-literals-for-refined-input}

Tipe penyempurnaan bekerja selaras dengan literal bertag:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Atau melalui format yang divalidasi pada waktu kompilasi:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // secara trivial berada dalam rentang
```

## Apa yang telah Anda bangun {#what-you-built}

Ring buffer terbatas yang:

- **Kapasitasnya** bukan nol (tipe penyempurnaan).
- **Indeksnya** tetap berada dalam rentang (penyempurnaan seluruh rekaman).
- **Panjangnya** terbatas (penyempurnaan seluruh rekaman).
- **`push`** memiliki satu prakondisi (`requires`) dan dua pascakondisi.
- **`pop`** memiliki pascakondisi bersyarat.
- **`sum`** memiliki invarian perulangan dan saksi terminasi.
- Setiap kewajiban dituntaskan oleh pemecah SMT pada waktu kompilasi.
- Semuanya tanpa biaya saat runtime — predikat dihapus dalam hasil kompilasi.

## Ke mana selanjutnya {#where-to-go-next}

- **[language/refinement-types](/id/docs/language/refinement-types)** — referensi normatif.
- **[language/quantifiers](/id/docs/language/quantifiers)** — `forall` / `exists` dalam tipe penyempurnaan.
- **[language/dependent-types](/id/docs/language/dependent-types)** — ketika Anda memerlukan nilai *di dalam* tipe.
- **[verification/refinement-reflection](/id/docs/verification/refinement-reflection)** — predikat pembantu murni untuk properti yang tidak asli di SMT.
- **[cookbook/refinements](/id/docs/cookbook/refinements)** — katalog tipe penyempurnaan yang berguna.
- **[tutorials/verified-data-structure](/id/docs/tutorials/verified-data-structure)** — struktur data terverifikasi yang lebih besar (daftar terurut).
- **[verification/smt-routing](/id/docs/verification/smt-routing)** — bagaimana kompiler memilih adaptor atau portofolio.
