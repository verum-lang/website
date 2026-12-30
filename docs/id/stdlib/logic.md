---
sidebar_position: 6
title: logic
description: Logika modal (Kripke), logika linear, dan logika pemisahan — metateori di balik tipe sesi, kapabilitas, pengubah afine, dan penalaran bentuk-heap.
status: partial
status_detail: "core-tests/logic/linear berstatus stable di bawah interpreter; core-tests/logic/kripke dan core-tests/logic/separation memiliki cakupan interpreter parsial; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/id/docs/stdlib/logic"
---

# `core.logic` — Logika modal, linear, dan pemisahan {#core-logic-modal-and-linear-logic}

Aljabar term untuk tiga sistem logika yang digunakan sebagai metateori Verum:

- **Logika modal Kripke** (`kripke.vr`) — dunia, ketercapaian,
  modalitas `□ / ◇`. Digunakan untuk menalar tentang properti
  bergantung-keadaan dan oleh pemverifikasi keamanan/kapabilitas.
- **Logika linear** (`linear.vr`) — perangkai multiplikatif / aditif /
  eksponensial. Digunakan untuk analisis linearitas, tipe
  sesi, dan pengubah afine / linear.
- **Logika pemisahan** (`separation.vr`) — proposisi berbentuk-heap,
  konjungsi pemisah, tripel Hoare, dan tingkat kapabilitas heap untuk
  verifikasi berkeadaan.

Sebagian besar kode pengguna tidak pernah mengimpor modul ini secara langsung. Modul-modul ini ada
agar *spesifikasi* yang diandalkan kompiler Verum itu sendiri
diekspresikan dalam Verum, dapat dibuktikan oleh kompiler, dan tersedia bagi
kode pengguna yang sarat pembuktian yang ingin menalar tentang sistem-sistem ini.

| Berkas          | Isinya                                                                                             |
|-----------------|----------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, predikat kerangka, pembantu tampilan-graf |
| `linear.vr`     | `LinForm`, konstruktor cerdas, predikat struktural, penormal NNF, utilitas struktural              |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, konstruktor cerdas, predikat klasifikasi             |

### Memilih submodul logika {#choosing-a-logic}

| Submodul | Perangkai / Objek inti | Kegunaan utama di Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Properti bergantung-keadaan, ketercapaian kapabilitas, aksioma kerangka modal |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, negasi linear) | Konsumsi sumber daya, penalaran `affine`/`linear`, tipe sesi |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Jejak heap terpisah (*disjoint*), kepemilikan pointer, verifikasi berkeadaan |

## Mulai cepat {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Semantik Kripke — `kripke.vr` {#kripke-semantics-kripke-vr}

### Kerangka {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Konstruktor cerdas
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Kerangka Kripke** adalah himpunan dunia beserta relasi ketercapaian
biner. `World`, `KripkeEdge`, dan `KripkeFrame` seluruhnya mengimplementasikan
`Clone`. Rumus modal dievaluasi **pada suatu dunia**. Modul ini juga
menyediakan pembantu konversi tampilan-graf (`kripke_edge_to_graph`,
`kripke_edges_as_graph`, dan `kripke_out_edges`) yang memproyeksikan sisi Kripke
ke `core.collections.graph.Edge<World, ()>`.

### Valuasi {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Gunakan `world_fact` untuk menetapkan nilai kebenaran bagi suatu atom pada dunia tertentu.
Fakta yang tidak ada dievaluasi menjadi `false`.

### Rumus {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // atom proposisional p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — niscaya
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — mungkin

// Konstruktor cerdas — membungkus anak dalam Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Evaluasi {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` bernilai benar di `w` jhj φ bernilai benar di **setiap** dunia yang dapat dicapai dari
  `w`.
- `◇φ` bernilai benar di `w` jhj φ bernilai benar di **suatu** dunia yang dapat dicapai dari
  `w`.

### Kelas kerangka {#frame-classes}

| Kelas | Aksioma        | Kendala ketercapaian                      |
|-------|----------------|-------------------------------------------|
| K     | (tidak ada)    | Tanpa kendala — logika modal dasar.       |
| D     | □p → ◇p        | Serial — setiap dunia melihat setidaknya satu dunia. |
| T     | □p → p         | Refleksif — setiap dunia melihat dirinya sendiri.    |
| B     | p → □◇p        | Simetris.                                 |
| 4     | □p → □□p       | Transitif. S4 = T + 4.                    |
| 5     | ◇p → □◇p       | Euklides.                                 |
| S5    | (T + B + 4)    | Relasi ekuivalensi — universal.           |

Pemverifikasi kapabilitas Verum menggunakan **S4** untuk menalar tentang
bukti yang tumbuh secara monoton.

### Contoh {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Logika linear — `linear.vr` {#linear-logic-linear-vr}

### Perangkai {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // atom proposisional
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — konjungsi multiplikatif ("MTensor" untuk menghindari benturan dengan `math.tensor.Tensor`)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — disjungsi multiplikatif
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — konjungsi aditif ("pilih salah satu")
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — disjungsi aditif ("salah satu dari")
    | OfCourse { inner: Heap<LinForm> }                                // !A      — eksponensial (dapat dipakai ulang)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — dual eksponensial
    | One                                                               // 1       — satuan multiplikatif
    | Bottom                                                            // ⊥       — satuan ⅋
    | Top                                                               // ⊤       — satuan &
    | Zero                                                              // 0       — satuan ⊕
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — negasi involutif
```

---

## Konstruktor cerdas {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Perangkai turunan: A ⊸ B := A^⊥ ⅋ B (implikasi linear)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Predikat {#predicates}

```verum
// Benar jhj f adalah OfCourse (!A), WhyNot (?A), atau Top (⊤) — menerima
// pelemahan (weakening) maupun kontraksi dalam logika linear klasik.
public fn is_unrestricted(f: LinForm) -> Bool;

// Mendelegasikan ke is_unrestricted(f); mengklasifikasikan tiga bentuk yang sama.
public fn is_weakenable(f: LinForm) -> Bool;
```

Secara bawaan suatu proposisi bersifat **linear** (harus digunakan tepat satu kali).
Di `core.logic.linear`, baik `is_unrestricted` maupun `is_weakenable`
mengembalikan `true` untuk tiga bentuk yang sama:
- `!A` (`OfCourse`) — modalitas eksponensial yang menerima pelemahan dan kontraksi.
- `?A` (`WhyNot`) — modalitas eksponensial dual yang menerima pelemahan dan kontraksi.
- `⊤` (`Top`) — kebenaran aditif, yang menyerap konteks sekitarnya.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), atom polos, dan seluruh
perangkai lainnya mengembalikan `false`.

---

## Dualitas De Morgan {#de-morgan-dualities}

Logika linear memiliki dualitas sempurna melalui `(·)^⊥`:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## Penormal NNF + utilitas struktural {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` menulis ulang setiap rumus menjadi **bentuk normal negasi** (*negation-normal form*) —
  setiap konstruktor `Dual` hanya membungkus `Atom`; setiap perangkai
  lain muncul dengan argumen positif (tidak didualisasi). Fungsi ini
  menerapkan penulisan ulang de Morgan / involutivitas di atas.
  Idempoten: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` adalah predikat pascakondisi.
- `lin_eq` adalah kesamaan **struktural** pada pohon konstruktor
  (`LinForm` tidak memiliki pengikat/binder). Untuk kesetaraan semantik, normalkan
  kedua sisi dengan `lin_to_nnf` terlebih dahulu.
- `lin_size` menghitung perangkai non-daun (setiap perangkai biner
  menyumbang 1; setiap modalitas uner menyumbang 1; atom /
  satuan menyumbang 0). Gunakan sebagai metrik terminasi untuk pencarian
  bukti.
- `lin_atom_count` — jumlah daun `Atom`.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g sama dengan lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Validitas kerangka + predikat korespondensi-aksioma (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // aksioma D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // aksioma T
public fn is_transitive(f: KripkeFrame) -> Bool;   // aksioma 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // aksioma B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // aksioma 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame`, dan `semantically_equivalent` meminjam
rumus dan model (`&KripkeFrame`, `&Valuation`, `&ModalForm`), sehingga
rumus yang sama dapat diperiksa di berbagai dunia dan dibandingkan dengan
rumus lain. Kesamaan struktural (`PartialEq` / `Eq` pada `ModalForm`)
membandingkan operator, atom, dan anak-anak terurut. Kesetaraan
semantik memeriksa nilai kebenaran pada setiap dunia dalam model yang diberikan.

`valid_in_frame` mengangkat `evaluate` per-dunia menjadi penilaian tingkat-kerangka
"berlaku di setiap dunia". Predikat properti-kerangka
(`is_serial`, `is_reflexive`, `is_transitive`, `is_symmetric`,
`is_euclidean`, dan `is_s5`) mengambil `KripkeFrame` secara nilai dan
berkorespondensi dengan aksioma modal pada tabel di atas — memeriksa
`is_s5(f)` (refleksif, transitif, dan simetris) mengidentifikasi model S5.

---

## Logika pemisahan — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` mengekspos antarmuka proposisional untuk
penalaran bentuk-heap: heap kosong (`emp`), menunjuk-ke tunggal
(`addr ↦ value`), konjungsi pemisah (`P ∗ Q`), konjungsi stabil-heap
(`P ∧ Q`), proposisi murni, predikat bernama, tripel
Hoare, dan tingkat kapabilitas heap.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` mengembalikan `true` untuk `Read`, `Write`, dan `Own`, serta `false`
  untuk `NoCap`. `can_write` mengembalikan `true` hanya untuk `Write` dan `Own`.
- `is_pure` mengembalikan `true` untuk `HeapPredicate.Pure` dan secara rekursif untuk
  `HeapPredicate.And` ketika kedua konjungtnya murni.
- `linear_to_separation` saat ini berupa stub yang selalu mengembalikan
  `Maybe.None`.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Kaitan dengan sistem tipe Verum {#connection-to-verum-s-type-system}

- **Tipe afine** (`type affine T is …`) berkorespondensi dengan proposisi
  tanpa modalitas `!`/`?` namun dengan pelemahan (dapat dibuang).
- **Tipe linear** (`type linear T is …`) berkorespondensi dengan proposisi
  linear ketat (tepat satu kali).
- **Tipe sesi** dikodekan sebagai proposisi logika-linear — `Send`
  menjadi `!`, `Recv` menjadi `?`, `Offer` menjadi `&`, `Select`
  menjadi `⊕`.
- **Kapabilitas konteks** (`Database with [Read]`) menggunakan pengurutan
  himpunan bagian yang diinduksi oleh `&` pada logika linear.

---

## Contoh {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Sumber daya yang dapat dibaca atau ditulis, tetapi hanya satu kali.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Setara dengan Verum:
    //   Database with [Read] & Database with [Write]

    // Dualnya: ReadDB^⊥ ⊕ WriteDB^⊥
    // ("berjanji memenuhi permintaan baca atau permintaan tulis")
    let _req = lin_dual(read_or_write);
}
```

---

## Lihat juga {#see-also}

- **[konkurensi → tipe sesi](/id/docs/stdlib/concurrency#session-types-session-vr)** — pembacaan logika-linear atas protokol kanal.
- **[Bahasa → tipe → afine](/id/docs/language/types#affine-types)** — pengubah `affine` / `linear` tingkat-pengguna.
