---
sidebar_position: 10
title: Keamanan Memori (CBGR)
description: Membangun senarai berantai ganda dengan tiga cara untuk memahami referensi Tingkat 0, Tingkat 1, dan Tingkat 2.
locale: "id"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/id/docs/tutorials/memory-safety"
---

# Tutorial: Keamanan Memori dengan CBGR {#tutorial-memory-safety-with-cbgr}

CBGR — *Capability-Based Generational References* (referensi generasional
berbasis kapabilitas) — adalah sistem keamanan memori Verum. Alih-alih
menggunakan model kepemilikan tunggal (seperti Rust) atau pengumpul sampah
(*garbage collector*, seperti Go), CBGR menawarkan **tiga tingkat referensi**
dengan kompromi biaya/keamanan yang berbeda.

Tutorial ini membahas sebuah proyek kecil: **senarai berantai ganda (*doubly-linked
list*, DLL)** yang diimplementasikan dengan tiga cara, satu untuk setiap tingkat.
Di akhir tutorial Anda akan melihat kapan setiap tingkat tepat digunakan dan
bagaimana kompilator mempromosikan antar tingkat secara otomatis.

**Waktu: 45 menit.**

**Prasyarat:** [Hello, World](/id/docs/getting-started/hello-world),
pemahaman dasar tentang `&T`.

## Sekilas tentang tingkat referensi {#the-reference-tiers-at-a-glance}

| Tingkat | Sintaks         | Biaya *runtime*                           | Invarian disediakan oleh                |
|---------|-----------------|-------------------------------------------|-----------------------------------------|
| 0       | `&T`            | Target desain < 15 ns                     | Penghitung generasi CBGR                |
| 1       | `&checked T`    | 0 ns                                      | Analisis pelolosan (*escape analysis*) kompilator |
| 2       | `&unsafe T`     | 0 ns                                      | Anda, dengan `// SAFETY: …`             |

Lihat [language/references](/id/docs/language/references) untuk referensi
normatifnya.

## Langkah 1 — Menyiapkan proyek {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Buat `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Tingkat 0 — menggunakan &T biasa di seluruh kode
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Senarai berantai ganda memiliki *dua* tautan per simpul (maju dan mundur) —
contoh klasik di mana graf pointer kepemilikan tunggal menjadi canggung.
Menyimpan simpul di dalam `List<Node<T>>` pendukung dengan tautan indeks
menjaga kepemilikan tetap tunggal dan tidak ambigu sementara setiap penelusuran
menghasilkan referensi `&Node<T>` dan `&T` Tingkat 0 biasa.

## Langkah 2 — Tingkat 0: DLL terkelola {#step-2-tier-0-the-managed-dll}

Implementasikan `DllT0` bawaan di `src/t0.vr`:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Hubungkan modul-modul tersebut di `src/main.vr` agar proyek dapat dibangun
dan dijalankan:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Jalankan:

```bash
$ verum run
len = 3, sum = 60
```

Setiap `&self` dan setiap `&Node<T>` di `node_iter` adalah **referensi
Tingkat 0** — dijaga oleh pemeriksaan generasi dan *epoch* CBGR (dengan target
desain < 15 ns). Untuk penelusuran DLL, hal ini melindungi Anda dari
*use-after-free* dan invalidasi sekaligus menghindari anotasi masa hidup
(*lifetime*) manual.

### Memeriksa kode yang dihasilkan {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Setiap referensi yang dapat dibuktikan bersifat lokal oleh analisis tersebut
**dipromosikan ke Tingkat 1** secara gratis; referensi yang tetap berada di
Tingkat 0 disertai alasan mengapa tidak dapat dipromosikan — di sini, karena
lolos keluar dari cakupan (*escapes scope*). Laporan ini dibuat per fungsi,
dan dijalankan pada keseluruhan proyek, bukan pada satu berkas tunggal.

## Langkah 3 — Tingkat 1: `&checked` eksplisit {#step-3-tier-1-explicit-checked}

Terkadang Anda ingin menegaskan Tingkat 1 secara eksplisit agar analisis
pelolosan (*escape analysis*) terlihat jelas:

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` mengharuskan analisis pelolosan (*escape analysis*)
kompilator membuktikan bahwa referensi tersebut tidak dapat lolos keluar dari
cakupannya. Jika analisis pelolosan tidak dapat membuktikan lokalitasnya,
kompilasi gagal dengan pesan diagnostik; jalankan `verum analyze --escape`
untuk memeriksa mengapa suatu referensi tetap berada di Tingkat 0.

## Langkah 4 — Tingkat 2: `&unsafe` dan pointer mentah untuk jalur C-ABI {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Untuk tata letak DLL yang dikompilasi menjadi struktur yang kompatibel dengan
C-ABI, turun ke pointer mentah (`*mut T`) dan referensi `&unsafe` Tingkat 2:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: dipanggil dengan akses eksklusif ke `self`; tidak ada pointer
    //         eksternal yang meng-alias `self.head`; simpul yang dialokasikan
    //         diklaim ulang di dalam `Drop` melalui `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: setiap simpul di dalam senarai dialokasikan oleh `cbgr_alloc` dan
            //         diinisialisasi dengan `ptr_write`; `RawDll` memiliki setiap simpul
            //         secara eksklusif, sehingga membacanya menjalankan destruktor `T`
            //         sebelum membebaskan blok pendukungnya dengan `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Referensi `&unsafe T` / `&unsafe mut T` Tingkat 2 dan pointer mentah
`*const T` / `*mut T` memiliki nol pemeriksaan CBGR saat *runtime*. Setiap
dereferensi memerlukan blok `unsafe` atau `unsafe fn`, dan Anda mendokumentasikan
invarian keamanannya dengan komentar `// SAFETY:`.

Gunakan Tingkat 2 ketika:

- Anda membutuhkan tata letak memori tertentu (`@repr(C)`) untuk FFI.
- Anda sedang mengimplementasikan struktur data tingkat rendah (misalnya antrean
  bebas kunci) di mana pemeriksaan CBGR adalah hal yang *ingin Anda gantikan*.
- Anda memegang bukti keamanannya dan dapat mengartikulasikannya.

## Langkah 5 — Kapan kompilator melakukan promosi secara otomatis {#step-5-when-the-compiler-promotes-automatically}

*Pass* CBGR milik Verum menjalankan analisis pelolosan (*escape analysis*)
pada setiap `&T`. Jika referensi tersebut tidak dapat lolos dari cakupan fungsi
yang melingkupinya, referensi itu dipromosikan ke Tingkat 1 secara diam-diam:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // otomatis Tingkat 1
    *r
}                            // r tidak dapat lolos — 0 ns
```

dibandingkan dengan:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // lolos — tetapi melalui pemindahan (move), bukan peminjaman
}
```

atau:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // DITOLAK — &x lolos, x dibuang (drop)
}                            // kompilator menangkap hal ini
```

Kompilator mencetak alasan promosi/penolakan melalui
`verum analyze --escape`.

## Langkah 6 — Membangun dan menguji tolok ukur {#step-6-build-and-benchmark}

Hubungkan ketiga tingkat ke dalam `src/main.vr` bersama satu uji unit dan
satu tolok ukur sehingga `verum run`, `verum test`, dan `verum bench`
menguji Tingkat 0, Tingkat 1 (`sum_t1`), dan Tingkat 2 (`RawDll`):

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` dimiliki secara eksklusif oleh `main`; simpul direklamasi oleh `Drop`.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Konfigurasikan kebijakan CBGR proyek di `verum.toml` di bawah `[runtime]`,
atau timpa melalui CLI dengan `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Bandingkan tiga mode aman dengan `verum build` dan `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` mempertahankan setiap `&T` pada Tingkat 0 dengan validasi CBGR
  saat *runtime* (dirancang untuk batas atas pemeriksaan < 15 ns).
- `mixed` (bawaan) mempromosikan referensi yang terbukti tidak lolos ke
  Tingkat 1 (`0 ns`) secara otomatis sambil mempertahankan referensi yang
  lolos pada Tingkat 0.
- `checked` mewajibkan analisis pelolosan (*escape analysis*) membuktikan
  setiap `&T` aman pada waktu kompilasi dan menolak referensi yang tidak dapat
  dipromosikan.

## Apa yang telah Anda pelajari {#what-you-learned}

- **Tingkat 0** (`&T`) adalah bawaan — validasi generasi/*epoch* CBGR saat
  *runtime* (target desain < 15 ns), cocok untuk kode umum tanpa anotasi
  masa hidup manual.
- **Tingkat 1** (`&checked T`) adalah hasil kompilasi dari Tingkat 0 ketika
  analisis pelolosan (*escape analysis*) berhasil. Gunakan bentuk eksplisitnya
  bila Anda ingin menjamin tanda tangan fungsi bebas biaya.
- **Tingkat 2** (`&unsafe T`) dan pointer mentah (`*const T` / `*mut T`)
  diperuntukkan bagi FFI dan kode tingkat rendah yang memegang bukti
  keamanannya sendiri.
- ***Pass* CBGR** kompilator mempromosikan di bagian yang aman dan melaporkan
  hasilnya melalui `verum analyze --escape`.
- Field manifes `[runtime].cbgr_mode` serta flag CLI `--refs` / `--cbgr`
  memilih kebijakan untuk setiap build atau pengujian tolok ukur.

## Bacaan lebih lanjut {#further-reading}

- **[language/memory-model](/id/docs/language/memory-model)** — penjelasan
  tentang kepemilikan.
- **[language/references](/id/docs/language/references)** — tata bahasa dan
  semantik referensi secara lengkap.
- **[language/cbgr](/id/docs/language/cbgr)** — mekanisme CBGR.
- **[architecture/cbgr-internals](/id/docs/architecture/cbgr-internals)** —
  tata letak `ThinRef` / `FatRef`, semantik penghitung generasi.
- **[cookbook/references](/id/docs/cookbook/references)** — resep referensi
  berorientasi tugas.
- **[cookbook/arenas](/id/docs/cookbook/arenas)** — *byte bump arena* dengan
  pertumbuhan *pinning* berpotongan dan reset generasi O(1), sebagai alternatif
  alokasi *heap* per simpul.
- **[cookbook/shared-ownership](/id/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.
