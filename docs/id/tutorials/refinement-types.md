---
sidebar_position: 8
title: Tipe Penyempurnaan
description: Bangun ring buffer terbatas yang terverifikasi dan lihat pemecah SMT menuntaskan setiap invarian.
locale: "id"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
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

## Penyiapan proyek {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

Tempatkan definisi di bawah ini di `src/main.vr`, lalu jalankan `verum verify` untuk memeriksa kontrak dan `verum run --interp src/main.vr` untuk mengeksekusi driver.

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
            data:     List.from_elem(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

Pemecah SMT harus membuktikan **kelima** invarian untuk nilai yang kita kembalikan:

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` mengalokasikan daftar dengan panjang `capacity`.
2. `0 <= 0 && 0 < self.capacity` → karena `self.capacity > 0`.
3. Sama untuk `tail`.
4. `0 <= 0 && 0 <= self.capacity` → trivial.
5. `(0 + 0) % self.capacity == 0` → trivial.

Kelima tujuan tersebut merupakan aritmetika bilangan bulat linear dan dituntaskan secara otomatis.

## Langkah 5 — `push` dengan `requires` / `ensures` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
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

Atau dengan mengembalikan boolean:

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

## Langkah 7 — `pop` dan pascakondisi bersyarat {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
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

Klausa `ensures` menggunakan operator implikasi spesifikasi `implies`: "jika hasilnya `Some`, maka `len` berkurang 1; jika `None`, `len` tidak berubah." Pemecah SMT memeriksa setiap cabang.

## Langkah 8 — Tambahkan invarian perulangan {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// Jumlah logis dari `count` elemen pertama dalam urutan melingkar.
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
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

Secara bawaan, `verum check` melakukan pemeriksaan tipe dan mundur ke pemeriksaan runtime untuk kewajiban yang tidak dapat dituntaskan secara statis. Untuk memaksa semua kewajiban melewati pemecah SMT, anotasikan setiap metode (atau tipe `RingBuffer` itu sendiri — `@verify(formal)` menempel pada fungsi, metode, dan tipe, bukan blok `implement`) dan jalankan `verum verify`:

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... isi dari Langkah 4
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... isi dari Langkah 5
    }

    // Anotasikan `pop` dan `sum` dengan `@verify(formal)` dengan cara yang sama.
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify` melaporkan setiap item yang terverifikasi dan merangkum hasil eksekusinya.

## Langkah 10 — Lihat penolakan {#step-10-see-a-rejection}

Hapus `requires` dari `push`:

```verum
public fn push(&mut self, value: Int)
    // dihapus: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

Menjalankan `verum verify` mencetak laporan per fungsi dengan contoh penyangkal konkret ketika suatu kewajiban gagal. Untuk fungsi pelanggar minimal seperti `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }`, laporannya berbentuk seperti berikut:

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

Untuk `push` tanpa prakondisinya, laporan tersebut mencetak struktur yang sama dengan ikatan `self.len` dan `self.capacity` yang menunjukkan buffer penuh (`self.len == self.capacity`) sehingga melanggar invarian seluruh rekaman `self.len <= self.capacity` setelah menaikkan `self.len`. Contoh penyangkal mencantumkan penugasan pelanggar terlemah yang ditemukan pemecah agar Anda langsung melihat prakondisi mana yang hilang.

## Langkah 11 — Literal bertag untuk masukan yang disempurnakan {#step-11-tagged-literals-for-refined-input}

Validasikan teks tak tepercaya di batas antarmuka sebelum mengonstruksi nilai yang disempurnakan:

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` mengembalikan `Result<Int, ParseError>`; `.ok()?`
    // mengonversinya menjadi `Maybe<Int>`.
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// Konstanta waktu kompilasi diperiksa langsung terhadap penyempurnaan:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // secara trivial berada dalam rentang
```

## Apa yang telah Anda bangun {#what-you-built}

Ring buffer terbatas yang:

- **Kapasitasnya** bukan nol (tipe penyempurnaan).
- **Indeksnya** tetap berada dalam rentang (penyempurnaan seluruh rekaman).
- **Panjangnya** terbatas (penyempurnaan seluruh rekaman).
- **`push`** memiliki satu prakondisi (`requires`) dan dua pascakondisi.
- **`pop`** memiliki pascakondisi bersyarat menggunakan `implies`.
- **`sum`** memiliki invarian perulangan dan saksi terminasi.
- Setiap kewajiban dituntaskan oleh pemecah SMT melalui `verum verify`.
- Semuanya tanpa biaya saat runtime — predikat dihapus dalam hasil kompilasi.

## Ke mana selanjutnya {#where-to-go-next}

- **[language/refinement-types](/id/docs/language/refinement-types)** — referensi normatif.
- **[language/quantifiers](/id/docs/language/quantifiers)** — `forall` / `exists` dalam tipe penyempurnaan.
- **[language/dependent-types](/id/docs/language/dependent-types)** — ketika Anda memerlukan nilai *di dalam* tipe.
- **[verification/refinement-reflection](/id/docs/verification/refinement-reflection)** — predikat pembantu murni untuk properti yang tidak asli di SMT.
- **[cookbook/refinements](/id/docs/cookbook/refinements)** — katalog tipe penyempurnaan yang berguna.
- **[tutorials/verified-data-structure](/id/docs/tutorials/verified-data-structure)** — struktur data terverifikasi yang lebih besar (daftar terurut).
- **[verification/smt-routing](/id/docs/verification/smt-routing)** — bagaimana kompiler memilih adaptor atau portofolio.
