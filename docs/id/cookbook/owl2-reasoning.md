---
title: "Penalaran OWL 2 — klasifikasi, konsistensi, subsumpsi"
description: "Ontologi kecil bergaya Pizza di Verum. Klasifikasikan hierarki, periksa konsistensi, kueri subsumpsi — semuanya dari sumber yang sama yang diperiksa ulang oleh kernel tepercaya."
locale: "id"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/id/docs/cookbook/owl2-reasoning"
---

# Penalaran OWL 2 — ontologi Pizza secara menyeluruh {#owl-2-reasoning-pizza-ontology-end-to-end}

Resep ini menunjukkan tumpukan OWL 2 lengkap terhadap sebuah ontologi
konkret kecil — padanan Verum dari Manchester Pizza Ontology yang dikenal
pengguna Protégé / Pellet / HermiT dari materi pelatihan. Ontologi ini muat
dalam satu berkas, dijalankan melalui `verum audit --owl2-classify` untuk
menghasilkan hierarki kelas, dan dikonsumsi oleh `@verify(formal)` untuk
penalaran hilir.

Untuk kerangka kerja dasarnya lihat
**[Verifikasi → Integrasi OWL 2](/id/docs/verification/owl2)**;
untuk keluarga atribut lengkapnya lihat
**[stdlib → interoperabilitas teori](/id/docs/stdlib/theory-interop)**.

## Mulai cepat {#quick-start}

Deklarasikan kelas domain beranotasi OWL 2 (`@owl2_class`, `@owl2_subclass_of`)
dan jalankan predikat domain terhadap instans konkret di dalam `fn main()`:

```verum
@owl2_class
type FoodItem is { name: Text };

@owl2_class
@owl2_subclass_of(FoodItem)
type PizzaItem is { base: Text, toppings: List<Text> };

@owl2_class
type ToppingItem is { name: Text };

fn has_topping(p: &PizzaItem, t: &ToppingItem) -> Bool {
    p.toppings.contains(&t.name)
}

fn main() {
    let margherita = PizzaItem {
        base: "thin",
        toppings: List.from(["tomato", "mozzarella", "basil"]),
    };
    let basil = ToppingItem { name: "basil" };
    let anchovy = ToppingItem { name: "anchovy" };
    assert(has_topping(&margherita, &basil));
    assert(!has_topping(&margherita, &anchovy));
    print(f"owl2 ok: base={margherita.base}");
}
```

## Ringkasan atribut OWL 2 {#owl2-attribute-summary}

| Atribut | Target | Arti |
|---|---|---|
| `@owl2_class` | Deklarasi `type` | Mendeklarasikan kelas bernama OWL 2 dalam ontologi |
| `@owl2_subclass_of(Parent)` | Deklarasi `type` | Menegaskan subsumpsi kelas (`SubClassOf(Child, Parent)`) |
| `@owl2_disjoint_with([Other, ...])` | Deklarasi `type` | Menegaskan ketakterhubungan timbal balik (`DisjointClasses`) |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | Deklarasi `fn` | Mendeklarasikan properti objek/data dengan domain, rentang, dan karakteristik aljabar (`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …) |
| `@owl2_has_key([...])` | Deklarasi `type` | Mendeklarasikan aksioma kunci OWL 2 yang mengidentifikasi instans melalui nilai properti |

## 1. Ontologi {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// Hierarki kelas
// =================================================================

@owl2_class
public type Food is { name: Text };

@owl2_class
@owl2_subclass_of(Food)
public type Pizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type VegetarianPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type CheesyPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_subclass_of(CheesyPizza)
public type Margherita is { base: Text, toppings: List<Text> };

// =================================================================
// Ketakterhubungan (Disjointness)
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// Properti
// =================================================================

@owl2_property(domain = Pizza, range = Topping,
               characteristic = [InverseFunctional])
public fn has_topping(p: Pizza, t: Topping) -> Bool {
    p.toppings.contains(&t.name)
}

@owl2_class
public type Topping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
public type VegetarianTopping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
@owl2_disjoint_with([VegetarianTopping])
public type MeatTopping is { name: Text };

// =================================================================
// Kunci identifikasi
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. Jalankan pengklasifikasi {#2-run-the-classifier}

```bash
verum audit --owl2-classify
```

```text
OWL 2 classification hierarchy
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 10 class(es) and 1 property(ies).

  ▸ Classes (with full ancestor closure)
    · CheesyPizza  ⊑ Food, Pizza  — src/pizza.vr
    · Food  — src/pizza.vr
    · Margherita  ⊑ CheesyPizza, Food, Pizza, VegetarianPizza  — src/pizza.vr
    · MeatPizza  ⊑ Food, Pizza  — src/pizza.vr
    · MeatTopping  ⊑ Topping  — src/pizza.vr
    · NamedThing  HasKey=(name)  — src/pizza.vr
    · Pizza  ⊑ Food  — src/pizza.vr
    · Topping  — src/pizza.vr
    · VegetarianPizza  ⊑ Food, Pizza  — src/pizza.vr
    · VegetarianTopping  ⊑ Topping  — src/pizza.vr

  ▸ Properties
    · has_topping: Pizza → Topping  [InverseFunctional]  — src/pizza.vr
```

Penutupan leluhur `Margherita` mencakup `VegetarianPizza` *dan* `CheesyPizza`
karena keduanya dideklarasikan sebagai induk langsung — pengklasifikasi
menelusuri penutupan transitif secara deterministik (pengurutan `BTreeMap` /
`BTreeSet` untuk diff yang ramah CI). Berikan `--format json` untuk keluaran
yang dapat dibaca mesin.

## 3. Pemeriksaan konsistensi {#3-consistency-check}

Pelanggaran disjoint/subclass atau siklus subkelas langsung menggagalkan
`verum audit --owl2-classify`. Sebagai contoh, jika suatu kelas mendeklarasikan
dirinya sebagai subkelas dari `VegetarianPizza` sekaligus disjoint darinya:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…pengklasifikasi menandai ketidakkonsistenan tersebut dan keluar dengan kode
non-nol:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

Pass graf yang sama memeriksa rantai subkelas transitif (misalnya, `A ⊑ B ⊑ C`
di mana `A` disjoint dari `C`) serta siklus subkelas (`A ⊑* A`). Tidak ada
pemeriksaan runtime yang dihasilkan.

## 4. Kueri subsumpsi {#4-subsumption-query}

Karena `x is Ident` dalam Verum adalah pencocokan pola (sehingga pengidentifikasi
yang tidak dikualifikasikan pada tipe rekaman mengikat variabel alih-alih menguji
keanggotaan kelas OWL 2 nominal), nyatakan pemeriksaan kelas OWL 2 melalui predikat
eksplisit atau varian tipe-jumlah (*sum type*):

```verum
pure fn has_only_veg_toppings(p: &Pizza) -> Bool {
    !p.toppings.iter().any(|t| *t == "pepperoni" || *t == "ham")
}

@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == has_only_veg_toppings(&p))
{
    has_only_veg_toppings(&p)
}
```

Pelepasan `@verify(formal)` berkonsultasi dengan aksioma kerangka kerja OWL 2
(pengodean SMT `subClassOf` / `disjointClasses`) ditambah pemeriksa tipe
tingkat-nilai Verum.

## 5. count_o pada domain berhingga {#5-counto-on-a-finite-domain}

Ketika semestanya kecil dan eksplisit, `count_o` berjalan pada waktu
verifikasi:

```verum
mount core.math.frameworks.owl2_fs.count.{count_o};
mount core.math.frameworks.owl2_fs.types.{Individual};

implement Individual for Pizza {
    fn is_named(self) -> Bool { true }
}

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| has_only_veg_toppings(&p));
// → 2 (margherita + four_cheese)
```

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int`
mensyaratkan saksi domain berhingga (`pizzas`) di titik pemanggilan —
OWL 2 Direct Semantics bersifat dunia-terbuka menurut W3C §5.6, sehingga Verum
tidak menutup semesta secara implisit untuk melakukan penalaran kardinalitas.
Gunakan `assert_finite_domain` dari modul yang sama ketika saksi yang hilang
harus gagal dengan lantang disertai `E_OWL2_UNBOUNDED_COUNT`.

Untuk kueri tak terbatas, `count_o_unbounded` mengembalikan `Maybe.None`
dengan `E_OWL2_UNBOUNDED_COUNT` sebagai diagnostik — *kecuali* tipe
penyempurnaan di sekelilingnya membawa batas kardinalitas eksplisit (mis.
`{x : Int | x ≤ K ∧ x = count_o(_, P)}`), yang dalam hal ini pemverifikasi
mengirimkannya ke SMT Finite Model Finding dan memulihkan hitungan dari model
berhingga yang ditemukan. Lihat
[Verifikasi → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)
untuk kontrak pengirim (dispatcher) dan keluaran empat variannya
(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`).

## 6. Perjalanan bolak-balik (round-trip) dengan Protégé / HermiT / Pellet {#6-round-trip-with-protégé-hermit-pellet}

Deklarasi `@owl2_*` proyek diekspor ke OWL 2 Functional-Style Syntax
(jalur keluaran bawaan `certificates/owl2-fs/export.ofn`; berikan `-o` untuk
memilih jalur berkas):

```bash
verum export --to owl2-fs -o pizza.ofn
```

Berkas `pizza.ofn` yang dipancarkan dapat dikonsumsi oleh Protégé, HermiT,
Pellet, ELK, FaCT++, Konclude — setiap penalar (reasoner) yang memahami
OWL 2 FS. Mengimpor balik bersifat simetris (bawaannya `<input>.vr`, atau
berikan `-o`):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

Setelah mengimpor ulang, jalankan `verum audit --owl2-classify` (secara
opsional dengan `--format json`) untuk memverifikasi bahwa hierarki
klasifikasi dan pemeriksaan konsistensi cocok, serta `verum audit
--framework-axioms` untuk mencacah jejak ketergantungan
`@framework(owl2_fs, ...)` proyek.

## 7. Referensi silang {#7-cross-references}

- **[Verifikasi → Integrasi OWL 2](/id/docs/verification/owl2)** — paket
  aksioma kerangka kerja lengkap + terjemahan DS2HOL-1.
- **[Verifikasi → aksioma kerangka kerja](/id/docs/verification/framework-axioms)**
  — inventaris aksioma kerangka kerja pustaka standar di bawah
  `core/math/frameworks/` yang diikuti `owl2_fs`.
- **[stdlib → interoperabilitas teori](/id/docs/stdlib/theory-interop)** —
  terjemahan lintas-kerangka kerja `bridges/owl2_to_htt.vr`.
- **[Buku Resep → Alat CLI](/id/docs/cookbook/cli-tool)** — membungkus
  aplikasi Verum ke dalam biner CLI.
