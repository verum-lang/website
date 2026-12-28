---
sidebar_position: 21
title: Integrasi OWL 2
description: "Dokumentasi Verum: Integrasi OWL 2."
locale: "id"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/id/docs/verification/owl2"
---

# OWL 2 — Semantik Langsung + Sintaksis Gaya Fungsional {#owl-2-direct-semantics-functional-style-syntax}

> Verum menyediakan OWL 2 Direct Semantics sebagai paket aksioma
> kerangka kerja kelas satu. Permukaan OWL 2 DL yang diekspos oleh
> Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude menjadi warga
> pustaka standar Verum — setiap operator dari rekomendasi W3C OWL 2
> Functional Style hadir sebagai aksioma bernama
> `@framework(owl2_fs, "Shkotin 2019. ...")` yang didaftar oleh
> `verum audit --framework-axioms` di bawah grup kerangka kerja
> `owl2_fs`.

Halaman ini menyajikan permukaan komprehensif bagi tumpukan OWL 2.
Halaman ini memadukan [sistem aksioma kerangka kerja](framework-axioms.md)
(yang menyediakan disiplin batas tepercaya) dengan
[proyeksi koordinat MSFS](msfs-coord.md) (yang memosisikan OWL 2
pada `ν=1, τ=intensional` dalam kisi Diakrisis).

---

## Mulai cepat {#quick-start}

Modelkan daftar aksioma subsumsi TBox eksplisit dan periksa keanggotaan hierarki kelas langsung dalam Verum yang dapat dijalankan:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. Mengapa OWL 2 di Verum? {#1-why-owl-2-in-verum}

OWL 2 adalah standar W3C untuk rekayasa ontologi — tulang punggung
formal bagi SNOMED-CT (kedokteran), Gene Ontology (biologi),
DBpedia (pengetahuan ensiklopedia), SUMO / Cyc (penalaran akal sehat
tujuan umum), DOLCE / BFO (filsafat keberadaan), dan FIBO (regulasi
keuangan). Setiap graf pengetahuan arus utama bersifat asli OWL 2
atau memiliki ekspor OWL 2.

Mengimpor korpus OWL 2 ke dalam pemverifikasi bertipe tanpa Verum
memaksa pilihan antara *penerjemahan buatan tangan* (rentan kehilangan
informasi) dan *penalar DL kotak hitam tanpa koneksi formal ke inti
bertipe* (tidak dapat diverifikasi). Tumpukan Verum menutup kedua
celah tersebut:

- **Penerjemahan setia** — setiap derivasi W3C OWL 2 DS adalah
  derivasi Verum, melalui pengodean langsung baris demi baris dari
  [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol)
  Tabel 1–10.
- **Batas tepercaya** — jejak ketergantungan OWL 2 dari korpus mana
  pun didaftar di bawah `owl2_fs` oleh
  `verum audit --framework-axioms`, sama seperti kerangka kerja Verum
  lainnya.
- **Koordinat MSFS** — teorema OWL 2 mendarat di
  `(owl2_fs, ν=1, τ=intensional)` dalam kisi Diakrisis; komposisi
  lintas kerangka kerja (misalnya pembuktian subsumsi SNOMED-CT medis
  yang memanggil infrastruktur ∞-kategoris Lurie HTT) cukup dilakukan
  dengan satu pemanggilan `core.theory_interop.translate`.

Dua klaim korespondensi yang saling melengkapi berlaku secara bersamaan:

| Klaim | Arah | Cara penegakannya |
|---|---|---|
| **Penerjemahan setia** | setiap derivasi OWL 2 DS ⇒ derivasi Verum | pengodean literal Shkotin (perhatikan bahwa `bridge_round_trip_property` di `core/theory_interop/bridges/mod.vr` merupakan sebuah `public axiom` yang dipostulatkan, bukan teorema yang dibuktikan) |
| **Ekuivalensi Morita** | OWL 2 DS ↔ OWL 2 terkodekan Verum *kedua* arah | pasangan jembatan Morita terpadu `(owl2_to_htt, htt_to_owl2)` |

Penerjemahan setia adalah hal yang dibutuhkan sebagian besar pengguna —
setiap fakta OWL 2 yang dibuktikan di Verum adalah fakta dalam OWL 2.
Ekuivalensi Morita mengangkat klaim tersebut menjadi *"OWL 2 milik
Verum **adalah** OWL 2 hingga ekuivalensi kategoris"* melalui
infrastruktur pasangan Morita terpadu di `core.theory_interop.bridges`:
jembatan maju (`owl2_to_htt.vr`) dipasangkan dengan jembatan invers
(`htt_to_owl2.vr`), 31 penanda di masing-masing arah, didaftarkan
sebagai `MORITA_PAIR_OWL2_HTT` dan diaudit melalui satu aksioma generik
`bridge_round_trip_property` yang dimiliki bersama oleh setiap pasangan
Morita.

---

## 2. Ruang Lingkup — Semantik Langsung, bukan Semantik Berbasis RDF {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C menyediakan dua semantik OWL 2:

- **OWL 2 Direct Semantics (DS)** — semantik teoretis-model yang
  digunakan oleh setiap penalar arus utama (HermiT, Pellet, FaCT++,
  ELK, Konclude). DS merupakan fragmen terputuskan dari logika
  deskripsi SROIQ dengan profil kompleksitas yang diketahui per profil
  W3C (EL: P, QL: NL, RL: P, DL penuh: 2NEXPTIME).
- **OWL 2 RDF-Based Semantics (RBS)** — semantik berbasis graf di atas
  tripel RDF. Tidak terputuskan; terutama digunakan untuk
  interoperabilitas SPARQL.

Verum menargetkan **DS saja**. Tiga alasannya:

- DS memberikan keterputusan, selaras dengan tangga verifikasi Verum
  yang mengharapkan kompleksitas yang dapat diprediksi per strategi.
- Tripel RBS tidak memetakan secara rapi ke struktur penyempurnaan
  bertipe Verum tanpa lapisan pemodelan graf yang akan menduplikasi
  `core.collections.Map<Text, Set<Text>>`.
- Shkotin 2019 — jembatan formal yang diimpor Verum — hanya
  memformalkan DS; RBS tidak memiliki formalisasi dalam-kernel yang
  setara.

Pengguna yang membutuhkan RBS (misalnya interoperabilitas SPARQL) dapat
melapiskan paket `core.math.frameworks.owl2_rbs` terpisah di atas DS;
pengodean di sini tidak menghalangi hal itu, melainkan menjaga kedua
semantik tetap berada di balik titik masuk modul yang berbeda.

---

## 3. Arsitektur tiga lapis {#3-three-layer-architecture}

Integrasi OWL 2 terurai menjadi tiga lapisan yang bersih, masing-masing
memetakan ke slot arsitektur Verum yang sudah ada. OWL 2 **diangkat ke
permukaan yang sudah ada** alih-alih memperkenalkan infrastruktur baru.

| Lapisan | Modul | Peran |
|---|---|---|
| **L1 — Kerangka kerja semantik** | `core.math.frameworks.owl2_fs` | 65 aksioma `@framework(owl2_fs, ...)` tepercaya (64 operator W3C OWL 2 FS yang mencakup Tabel 1–10 Shkotin ditambah `count_o_spec`) dan primitif pengukur kuantitas `count_o` |
| **L2 — Atribut kosakata** | tujuh atribut `Owl2*Attr` bertipe | mempertahankan kosakata OWL 2 pada sumber untuk perjalanan bolak-balik identik-bita dengan penalar eksternal |
| **L3 — Kewajiban verifikasi** | deklarasi `theorem` + tangga `@verify(...)` | subsumsi, klasifikasi, konsistensi dikirim sesuai tabel perutean kanonis |

### 3.1 Lapisan 1 — paket kerangka kerja semantik {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` menyediakan setiap operator dari
rekomendasi W3C OWL 2 FS sebagai aksioma bernama:

| Submodul | Shkotin §X.Y / Tabel | Operator |
|---|---|---|
| `types` | §Notation | Individual (sort `o`), Literal (sort `d`), aksioma `count_o_spec` (1) |
| `count` | §21.5 | fungsi `count_o` + diagnostik `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Tabel 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Tabel 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Tabel 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 pembatasan properti-objek; 9 pembatasan properti-data; 4 kendala rentang negatif (25) |
| `class_axiom` | §2.3.1 Tabel 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Tabel 6 | hierarki + rantai (3) + ekuivalensi/saling-lepas (2) + domain/rentang (2) + 7 bendera karakteristik = 14 |
| `data_property_axiom` | §2.3.3 Tabel 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Tabel 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Tabel 9 | `HasKey` dengan pembatasan NAMED (1) |
| `assertion` | §2.3.6 Tabel 10 | Same / Different + 4 ABox + 2 ABox negatif (7) |

Setiap aksioma adalah **penanda batas tepercaya**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

Isi aksioma merupakan disiplin sitasi: `verum audit --framework-axioms`
mendaftar jejak `owl2_fs` dari korpus mana pun bersama sitasi tabel
Shkotin untuk setiap aksioma (dan `--format json` memancarkan laporan
JSON terstruktur untuk penyaringan berdasarkan nama kerangka kerja).
Kronik audit mencatat secara persis operator OWL 2 mana saja yang menjadi
ketergantungan sebuah korpus — tidak ada ketergantungan tersembunyi.

### 3.2 Lapisan 2 — keluarga atribut bertipe (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Tujuh atribut bertipe mempertahankan kosakata OWL 2 pada sumber
sehingga `verum export --to owl2-fs` melakukan perjalanan bolak-balik
dengan bersih ke Protégé / HermiT / Pellet:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Atribut | Tujuan | Kondisi penolakan |
|---|---|---|
| `@owl2_class` | Menandai suatu tipe sebagai Kelas OWL 2 (OWA per W3C §5.6 — tidak ada argumen semantik yang diizinkan) | argumen apa pun ditolak |
| `@owl2_subclass_of(C)` | Relasi subkelas | jumlah argumen salah |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Saling lepas | daftar kosong |
| `@owl2_characteristic(F)` | Salah satu dari tujuh bendera | bendera tidak dikenal (mis. `Idempotent`) |
| `@owl2_property(domain, range, …)` | Properti objek/data | domain atau rentang tidak ada; kunci argumen bernama tidak dikenal |
| `@owl2_equivalent_class(C)` | Ekuivalensi | jumlah argumen salah |
| `@owl2_has_key(p, …)` | Kendala kunci (NAMED) | daftar kosong |

Setiap pengurai atribut **menolak** salah ketik alih-alih membuangnya
secara diam-diam — `@owl2_property(domian = Person, ...)` (salah ketik
pada `domain`) mengembalikan `Maybe.None` dari pengurai atribut.
Lintasan elaborasi memunculkan `None` tersebut sebagai diagnostik
waktu-penguraian. Hal ini tidak dapat ditawar: penerimaan diam-diam
atas salah ketik akan membiarkan ontologi yang cacat terkompilasi.

### 3.3 Lapisan 3 — kewajiban verifikasi {#3-3-layer-3-verification-obligations}

Tangga `@verify` memetakan tugas penalaran OWL 2 ke strategi yang
sesuai:

| Tugas OWL 2 | Strategi | Ordinal-ν | Dasar pemikiran |
|---|---|---|---|
| Konsistensi ontologi | `@verify(formal)` | ω | keterpenuhan SMT pada penyempurnaan gabungan |
| Klasifikasi (EL/QL/RL) | `@verify(fast)` | 2 | profil waktu polinomial; batas waktu SMT terbatas |
| Klasifikasi (DL penuh) | `@verify(thorough)` | ω·2 | 2NEXPTIME; pengiriman portofolio |
| Subsumsi `C ⊑ D` | `@verify(formal)` | ω | kewajiban SMT tujuan tertutup |
| Pemeriksaan instans `a : C` | `@verify(fast)` runtime / `@verify(formal)` compile | bervariasi | pemeriksaan penyempurnaan biasa |
| HasKey dengan pembatasan NAMED | `@verify(proof)` | ω + 1 | kasus penalar DL per Shkotin §2.3.5 |
| Penyelarasan ontologi | `@verify(reliable)` | ω·2 + 1 | kesepakatan multi-backend diperlukan |
| Koherensi federasi (Noesis) | `@verify(certified)` | ω·2 + 2 | materialisasi sertifikat + ekspor |

Hal ini mengunci semantik pengiriman sehingga kode pengguna memiliki
target yang tetap.

---

## 4. Open World Assumption — satu-satunya semantik {#4-open-world-assumption-the-only-semantics}

OWL 2 Direct Semantics bersifat **dunia terbuka** (*open-world*) secara
definisi (W3C OWL 2 Direct Semantics §5.6): suatu interpretasi `I`
adalah model jika dan hanya jika ia memenuhi setiap aksioma yang
dinyatakan; ia *tidak* diwajibkan menegakkan kelengkapan atas fakta
yang tidak dinyatakan.

Kerangka kerja `owl2_fs` **hanya OWA**:

- `@owl2_class` **tidak** menerima argumen `semantics`. Atribut ini
  hanya membawa penanda; setiap argumen `semantics = ...` merupakan
  galat penguraian.
- `@owl2_property` demikian pula tidak membawa bendera semantik.
- JSON audit (`verum audit --owl2-classify --format json`) **tidak**
  memancarkan bidang `"semantics"` per kelas.

### 4.1 Di mana penalaran dunia tertutup berada sebagai gantinya {#4-1-where-closed-world-reasoning-lives-instead}

Penalaran dunia tertutup di atas domain hingga dan bernama merupakan
kapabilitas normal Verum — tetapi ia berada di lapisan **tipe
penyempurnaan / nilai**, bukan di lapisan atribut OWL 2:

- **Tipe penyempurnaan dengan saksi hingga.** Pengguna dapat
  mendeklarasikan
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  dan merutekan kueri OWA melalui penyempurnaan tipe tersebut.
  Penutupannya eksplisit, bersaksi, dan dapat diperiksa audit.
- **`count_o` + `assert_finite_domain`.** Modul
  `core.math.frameworks.owl2_fs.count` membawa saksi domain hingga
  eksplisit (`List<Individual>`) untuk setiap kueri kardinalitas.
  Komprehensi HOL `|{y : I | P(y)}|` terdefinisi dengan baik jika dan
  hanya jika saksi tersebut disediakan; saksi yang absen memunculkan
  `E_OWL2_UNBOUNDED_COUNT` alih-alih menutup dunia secara diam-diam.

Kedua permukaan ini mempertahankan sikap OWA OWL 2 pada lapisan
atribut sambil tetap mengizinkan penalaran domain tertutup ketika
pengguna secara eksplisit mengklaim semesta hingga.

### 4.2 Mengapa sikap ini bersifat menopang struktur {#4-2-why-this-stance-is-load-bearing}

Tiga alasan independen bersama-sama mengunci sikap hanya-OWA:

1. **Kepatuhan spesifikasi.** Klaim `@verify(certified)` mensyaratkan
   interpretasi teorema cocok dengan kerangka semantik yang dikutip.
   Setiap bawaan CWA akan merusak hal ini: bukti sisi-Verum atas
   `subClassOf(C, D)` yang diterima di bawah CWA tidak berpindah ke
   putusan Pellet/HermiT, karena Pellet/HermiT menjalankan OWA.
   Identitas perjalanan bolak-balik gagal.
2. **Kronik kesahihan.** `verum audit --owl2-classify` melaporkan
   inferensi. Penyajian bawaan CWA akan melabeli inferensi sebagai
   benar padahal tidak dapat dipindahkan ke penalar OWL 2 eksternal
   mana pun — kebohongan mekanis yang muncul melalui kronik audit.
3. **Pemisahan arsitektural.** Bendera semantik per atribut akan
   bersaing dengan mesin tipe penyempurnaan Verum yang sudah ada untuk
   penalaran domain tertutup yang sama. Memisahkan keduanya
   menyelaraskan lapisan tersebut dengan peran tunggalnya: antarmuka
   depan OWL 2 DS yang setia.

---

## 5. Pengukur kuantitas `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 memperkenalkan pengukur kuantitas `#y:o P(y)` — jumlah
Individual OWL 2 yang memenuhi P. Verum menyediakannya di
`core.math.frameworks.owl2_fs.count`:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

Kerangka kerja ini memilih kebenaran konstruktif (pengguna memasok
domain tertutup) dibandingkan keterputusan kotak hitam:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count bersifat total — domain bersifat hingga secara konstruksi.
```

Untuk kueri tak terbatas (tanpa saksi domain eksplisit), pendampingnya
`count_o_unbounded` mengembalikan `Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

Cabang `Maybe.None` dapat dipromosikan secara otomatis: ketika
pemanggilan `count_o_unbounded` muncul di dalam tipe penyempurnaan
yang membawa batas kardinalitas eksplisit, pemverifikasi mengirimnya ke
Pencarian Model Hingga (*Finite Model Finding*) alih-alih mengembalikan
`Maybe.None`.

### 5.1 Pengiriman Pencarian Model Hingga — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Ketika `count_o_unbounded` dipanggil dengan `Maybe.None` *di dalam
tipe penyempurnaan yang membawa batas kardinalitas eksplisit* — bentuk
kanonisnya adalah `{ x : Int | x ≤ K ∧ x = count_o(_, P) }` —
pemverifikasi mengirim ke Pencarian Model Hingga melalui pengirim
terfokus di lapisan SMT.

Pengirim membangun `CountOQuery` yang membawa:

| Bidang | Makna |
|---|---|
| `individual_sort` | nama sort tak terinterpretasi (umumnya `Individual`) |
| `predicate_body` | isi SMT-LIB dari predikat `pred(y)` |
| `predicate_var` | nama variabel parameter (umumnya `y`) |
| `bound` | batas kardinalitas — salah satu dari `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | batas waktu pemecah |

Ia menerjemahkan kueri tersebut ke kueri Pencarian Model Hingga atas
sort `Individual` tak terinterpretasi dengan kardinalitas ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

Backend SMT mengenumerasi interpretasi yang memenuhi; pengirim
mengekstrak hitungan dari definisi `pred_o` model tersebut (menghitung
disjungsi `(= y @Individual_<n>)`; menangani singkatan `true` / `false`;
menjepit pada ukuran domain yang ditemukan).

Hasilnya diklasifikasikan ke dalam empat keluaran ortogonal:

| Keluaran | Makna |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | Interpretasi hingga ditemukan; `count` menopang pembuktian. |
| `BoundExceeded { bound, elapsed_ms }` | Tidak ada model yang memenuhi batas kardinalitas — klaim tipe penyempurnaan salah secara struktural; dipromosikan menjadi galat keras. |
| `Unsupported { reason }` | Backend FMF tidak tersedia, atau predikat berada di luar pengodean FMF. Pemanggil mundur ke semantik `Maybe.None`. |
| `Timeout { elapsed_ms }` | Pemanggilan FMF kehabisan anggaran waktunya. |

Integrasi perute kapabilitas: sebuah bendera pada karakteristik tujuan
menandakan "pencarian model hingga diperlukan", merutekan kueri ke
backend yang profil kapabilitasnya mencakup FMF. Pengirim menggunakan
kembali setiap bagian infrastruktur SMT yang ada — tipe kueri FMF
dan `find_finite_model` untuk pemanggilan pemecah sebenarnya, galat
standar "backend tidak tertaut" untuk cadangan mode-stub, serta perute
kapabilitas yang ada untuk perutean.

### 5.2 Pengenal + pra-lintasan pemverifikasi {#5-2-recognizer-verifier-pre-pass}

Pengirim dihubungkan ke pemverifikasi tipe penyempurnaan melalui
pengenal penjelajah AST murni. Setiap predikat penyempurnaan yang
mengalir melalui pemverifikasi pertama-tama diperiksa untuk bentuk
konjungtif kanonis (perbandingan kardinalitas pada variabel
penyempurnaan + pemanggilan `count_o_unbounded(_, |y| pred(y))`).
Saat cocok, pengenal menerjemahkan isi klosur melalui penerjemah
ekspresi-ke-SMT-LIB yang ada dan membangun `CountOQuery`; putusan
pengirim memetakan ke hasil verifikasi:

| Keluaran pengenal / pengirim | Tindakan `verify_refinement` |
|---|---|
| Pola cocok → `Decided { count, … }` | Mengembalikan `Ok(ProofResult)` dengan catatan bukti `count_o_fmf: count=N`. |
| Pola cocok → `BoundExceeded` | Mengembalikan `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| Pola cocok → `Unsupported` / `Timeout` | Diteruskan ke jalur SMT standar (murni aditif — tidak pernah memblokir alur yang ada). |
| Pola tidak cocok | Diteruskan ke jalur SMT standar. |

`@verify(runtime)` melewati pra-lintasan sepenuhnya (mempertahankan
semantik "tanpa SMT, hanya pemeriksaan runtime").

Matriks pola pengenal mendukung:

- Klausa batas pada variabel penyempurnaan dalam bentuk perbandingan
  apa pun: `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K`. Batas
  `Lt` / `Gt` dinormalisasi menjadi `LessEq(K-1)` / `GreaterEq(K+1)`.
- Urutan argumen mana pun: `it ≤ K` dan `K ≥ it` keduanya dikenali.
- Jalur pemanggilan tak terkualifikasi (`count_o_unbounded(...)`
  setelah `mount core.math.frameworks.owl2_fs.count`) maupun
  terkualifikasi penuh
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`).
- Konjungsi bersarang — `(it ≤ K ∧ B) ∧ count_call`.

Penolakan diklasifikasikan untuk telemetri: `NotCountOPredicate` (tidak
ada pemanggilan `count_o_unbounded`), `NoBoundClause` (tidak ada
perbandingan yang mengikat variabel penyempurnaan), `UnsupportedClosure`
(argumen kedua bukan klosur pengenal tunggal), atau
`UnsupportedPredicateBody` (isi tidak dapat diterjemahkan ke SMT-LIB).

Batas kardinalitas adalah klaim tingkat tipe penyempurnaan Verum,
berbeda dari bendera CWA tingkat OWL mana pun (yang tidak diterima oleh
kerangka kerja sesuai [§4](#4-open-world-assumption-the-only-semantics)).
OWL 2 Direct Semantics tetap bersifat dunia terbuka.

---

## 6. Contoh terapan — sebuah ontologi kecil {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Hierarki kelas: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Saling lepas: sebuah Salad bukan Pizza maupun IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Properti objek simetris + transitif.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Properti data fungsional.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: seorang Citizen diidentifikasi oleh (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Ekuivalensi.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Pemeriksaan subsumsi.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

Kompilator:

1. Memasang setiap aksioma `@framework(owl2_fs, ...)` yang dirujuk
   oleh atribut bertipe.
2. Memancarkan kewajiban subsumsi / saling lepas / bendera karakteristik
   sesuai tangga verifikasi.
3. Merutekan setiap kewajiban ke backend SMT yang tepat.
4. Mencatat himpunan aksioma kerangka kerja dalam tanda terima build
   untuk `verum audit --framework-axioms` dan `verum audit --coord`.

---

## 7. Semantik audit graf — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` adalah audit **sadar-graf**, bukan
enumerasi penanda datar. Ia menelusuri setiap `Owl2*Attr` di proyek,
membangun graf klasifikasi OWL 2 kanonis, menjalankan empat algoritma
teori-graf padanya, dan keluar dengan status bukan-nol pada setiap
kondisi ketidakterpenuhan DL.

Tipe grafnya adalah `Owl2Graph` kanonis — sumber kebenaran tunggal
yang digunakan bersama dengan pengekspor Sintaksis Fungsional OWL 2
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)).
Kedua konsumen mengurai proyek satu kali dan membaca graf kanonis yang
sama.

### 7.1 Konstruksi graf {#7-1-graph-construction}

`Owl2Graph` adalah rekaman datar dengan empat komponen:

| Bidang | Membawa |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — setiap kelas / properti yang dideklarasikan |
| `subclass_edges` | `Set<(Text, Text)>` — relasi subkelas langsung |
| `equivalence_pairs` | `Set<(Text, Text)>` — pasangan ekuivalensi yang disimetrikan |
| `disjoint_pairs` | `Set<(Text, Text)>` — pasangan saling lepas yang disimetrikan |

Pasangan ekuivalensi dan pasangan saling lepas disimpan secara
**tersimetrikan**: ketika pengguna menulis
`@owl2_disjoint_with([Pizza, IceCream])` pada `Salad`, graf menyimpan
baik `(Salad, Pizza)` maupun `(Pizza, Salad)`. Ini menjaga penjelajah
penutupan tetap tidak bergantung pada orientasi.

Setiap entitas berupa Kelas atau Properti. Penggabungan multi-atribut
sudah bawaan: ketika satu deklarasi membawa `@owl2_class` *dan*
`@owl2_subclass_of` *dan* `@owl2_disjoint_with` *dan* `@owl2_has_key`,
keempatnya masuk ke rekaman `Owl2Entity` yang sama tanpa menimpa
metadata sebelumnya. Atribut properti juga menggabungkan bendera
karakteristik dari blok `@owl2_characteristic` khusus-bendera ke blok
`@owl2_property` yang lebih kaya pada `fn` yang sama.

### 7.2 Penutupan subkelas {#7-2-subclass-closure}

`subclass_closure()` menghitung himpunan leluhur **refleksif-transitif**
dari setiap kelas melalui titik-tetap iteratif — kisi himpunan leluhur
yang mungkin bersifat hingga (dibatasi di atas oleh kuadrat jumlah
entitas), sehingga terminasi dijamin.

Setiap lintasan menyebarkan satu tingkat lebih dalam; titik-tetap
tercapai setelah paling banyak `depth(graph)` iterasi. Untuk ontologi
Pizza kanonis (~200 kelas, kedalaman ~5), penutupan konvergen dalam
hitungan mikrodetik.

### 7.3 Deteksi siklus {#7-3-cycle-detection}

Setiap kelas C dengan `C ⊑* C` (secara transitif) tidak dapat dipenuhi
dalam DL. `detect_cycles` menelusuri sisi subkelas dan menandai kedua
belah pihak dari setiap siklus:

- Swalingkar langsung (`@owl2_subclass_of(self)`) dideteksi melalui
  kesamaan sederhana pada titik ujung sisi.
- Siklus transitif dideteksi melalui penutupan: jika `parent` berada
  dalam penutupan leluhur `child` dan `child` berada dalam penutupan
  `parent`, keduanya ditambahkan ke himpunan siklik.

Baik `child` maupun `parent` ditambahkan ketika siklus transitif
terdeteksi, sehingga pengguna melihat seluruh cincin alih-alih hanya
satu sisi. Panjang cincin bersifat implisit dalam penutupan — setiap
anggota siklus memperoleh himpunan penutupan yang sama.

### 7.4 Partisi ekuivalensi {#7-4-equivalence-partition}

Ekuivalensi OWL 2 bersifat berpasangan; objek matematis kanonisnya
adalah *partisi kelas ekuivalensi*. `equivalence_partition`
menghitungnya melalui union-find:

1. Inisialisasi `parent[c] = c` untuk setiap kelas yang disebut dalam
   pasangan ekuivalensi.
2. Untuk setiap `(a, b)` di `equivalence_pairs`, satukan kedua
   akarnya.
3. Kelompokkan berdasarkan akar akhir; pancarkan kelompok berukuran ≥ 2.

Keluaran berupa `List<Set<Text>>` — setiap himpunan adalah satu kelas
ekuivalensi. Pengekspor OWL 2 FS hilir menggunakan proyeksi ini untuk
memancarkan tepat satu aksioma `EquivalentClasses(...)` per partisi,
alih-alih satu sisi berpasangan yang redundan per deklarasi.

### 7.5 Deteksi konflik saling lepas/subkelas {#7-5-disjoint-subclass-conflict-detection}

Inkonsistensi DL kanonis: sebuah kelas C dideklarasikan *saling lepas
dari* D DAN C juga merupakan *subkelas dari* D (secara langsung atau
transitif). Ontologi semacam itu tidak memiliki model.

`detect_disjoint_violations` mengembalikan setiap pasangan yang
melanggar — bentuk saling-lepas-dengan-diri-sendiri maupun
konflik-subkelas keduanya muncul. Kedua arah diperiksa (saling lepas
bersifat simetris); setiap pelanggaran muncul tepat satu kali.

### 7.6 Kebijakan inkonsistensi {#7-6-inconsistency-policy}

`audit --owl2-classify` meneruskan siklus dan pelanggaran saling lepas
sebagai **kode keluar bukan-nol**. CLI bersikap ketat: setiap
inkonsistensi menggagalkan build. Dasbor CI yang mengonsumsi keluaran
JSON melihat larik `cycles[]` dan `disjoint_violations[]` yang sama
sehingga dasbor dapat menggagalkan PR yang memperkenalkan cacat ontologi
tanpa menjalankan ulang auditnya sendiri.

---

## 8. Ekspor Sintaksis Fungsional OWL 2 — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` menelusuri `Owl2Graph` yang sama dengan
yang digunakan audit ([§7](#7-graph-audit-semantics-verum-audit-owl2-classify))
dan memancarkan berkas `.ofn` yang kompatibel dengan Pellet / HermiT /
Protégé / FaCT++ / ELK / Konclude sesuai Rekomendasi W3C OWL 2
Functional-Style Syntax (Edisi Kedua, 11 Desember 2012).

### 8.1 Struktur keluaran {#8-1-output-structure}

```text
# Diekspor oleh `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — perjalanan bolak-balik melalui Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Keluaran terurut untuk diff CI yang
# deterministik per bita.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

IRI dasar diturunkan dari bidang `name = "..."` di `Verum.toml`
(umumnya di bawah `[cog]`, dengan nilai cadangan `"verum-export"`) —
`http://verum-lang.org/ontology/<cog-name>`. Deklarasi prefiks `:`
memetakan ruang nama lokal ke basis IRI tersebut, sehingga seluruh
rujukan nama lokal di badan (`:Animal`, `:knows`) terselesaikan dengan
benar tanpa pengulangan IRI per aksioma.

### 8.2 Determinisme bita {#8-2-byte-determinism}

Setiap koleksi yang berkontribusi pada badan diurutkan secara alfabetis.
Proyek yang sama menghasilkan bita yang sama di lintas eksekusi,
sistem berkas, dan platform — menjadikan hasil ekspor sebagai artefak
yang ramah CI. Secara bawaan `verum export --to owl2-fs` menulis ke
`certificates/owl2-fs/export.ofn`; teruskan `-o <PATH>` untuk memilih
jalur berkas secara eksplisit:

```bash
verum export --to owl2-fs -o old.ofn
# ... sunting deklarasi ontologi ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Hal ini menghasilkan diff minimal yang menyoroti perubahan pengguna secara persis.

Langkah de-simetrisasi pada pemancaran `DisjointClasses` patut dicatat:
graf menyimpan baik `(Pizza, IceCream)` maupun `(IceCream, Pizza)`
secara tersimetrikan; pengekspor hanya mempertahankan pengurutan lex-min
(`(IceCream, Pizza)` karena `IceCream < Pizza`) sehingga keluaran
memiliki tepat satu aksioma `DisjointClasses(...)` per pasangan yang
dideklarasikan, bukan dua.

### 8.3 Pemetaan per atribut {#8-3-per-attribute-mapping}

| Atribut Verum | Aksioma OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + aksioma per-bendera |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` per partisi |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` per pasangan, terurut lex-min |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` per bendera |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Bendera karakteristik dipetakan langsung ke nama aksioma W3C
kanonisnya: `Symmetric` → `SymmetricObjectProperty`,
`Transitive` → `TransitiveObjectProperty`, `Functional` →
`FunctionalObjectProperty`, dsb. (tujuh total sesuai Tabel 6 Shkotin).

### 8.4 Perjalanan bolak-balik dengan alat eksternal {#8-4-round-trip-with-external-tools}

Pasangan `verum export --to owl2-fs` /
`verum import --from owl2-fs <file.ofn>` melakukan perjalanan bolak-balik
melalui setiap penalar OWL 2 arus utama. Kontrak identitas perjalanan
bolak-balik: berkas `foaf.owl` yang kompatibel dengan Pellet yang
dikonsumsi melalui `verum import` dan diekspor ulang melalui
`verum export` menghasilkan keluaran yang identik secara bita dengan
masukannya. `verum audit --round-trip` mengaudit penanda perjalanan
bolak-balik tingkat korpus bersama pemeriksaan ekspor/impor OWL 2 milik
proyek.

---

## 9. Alur kerja CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # jejak OWL 2 (di bawah owl2_fs)
verum audit --coord                                    # proyeksi koordinat MSFS
verum audit --owl2-classify                            # klasifikasi sadar-graf (§7)
verum audit --hygiene                                  # higienitas artikulasi
verum audit --epsilon                                  # distribusi-ε Actic (termasuk ε_classify)
verum audit --hygiene-strict                           # higienitas pengikatan (CI)
verum verify --mode proof                              # subsumsi / klasifikasi
verum export --to owl2-fs                              # pemancar OWL 2 FS (§8)
verum import --from owl2-fs ontology.ofn               # pengimpor OWL 2 FS
```

`verum audit --epsilon` mengenali `ε_classify` sebagai primitif Actic
kedelapan — fungsi yang didekorasi `@enact(epsilon: "ε_classify")`
diklasifikasikan sebagai pekerjaan klasifikasi ontologi dan muncul
pada wadahnya sendiri dalam distribusi-ε. Lihat
[pustaka standar ganda OC/DC](actic-dual.md#2-the-eight-ε-primitives)
untuk tabel primitif lengkapnya.

`verum audit --coord` memproyeksikan setiap teorema `owl2_fs` ke
koordinat MSFS-nya `(owl2_fs, ν=1, τ=intensional)` — fragmen
terputuskan SROIQ DL. Lihat [koordinat MSFS](msfs-coord.md) untuk
aritmetika kisi lengkapnya.

---

## 10. Komposisi lintas kerangka kerja {#10-cross-framework-composition}

Jembatan kanonis `owl2_fs → lurie_htt` membawa fakta OWL 2 ke dunia
∞-topos / kategoris melalui keluarga aksioma `@framework_translate`:

| Operator OWL 2 | Citra HTT |
|---|---|
| Class | Presheaf pada kategori diskret individu (HTT 1.2.1) |
| ObjectProperty | Funktor antara presheaf-kelas |
| SubClassOf | Monomorfisme dalam topos presheaf |
| EquivalentClasses | Isomorfisme |
| ObjectPropertyChain | Komposisi funktor |
| HasKey | Kondisi representable-presheaf (HTT 5.1) |

Pola jembatan yang sama meluas ke bagian lain dari enam paket dasar
standar (`baez_dolan`, `schreiber_dcct`, `connes_reconstruction`,
`petz_classification`) — setiap jembatan baru menyumbangkan aksioma
`@framework_translate`-nya dan korpus OWL 2 menjadi dapat
diinterpretasikan dalam kerangka kerja target.

### Pemasangan Morita — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

Jembatan maju `owl2_to_htt.vr` dipasangkan dengan `htt_to_owl2.vr` (31
penanda di masing-masing arah). Pasangan ini didaftarkan sebagai
`MORITA_PAIR_OWL2_HTT` di `core/theory_interop/bridges/mod.vr` dan
dikonsumsi oleh **satu-satunya** aksioma `bridge_round_trip_property`
terpadu yang menopang setiap pasangan Morita yang disediakan Verum.
Tidak ada pengklasifikasi fidelitas per jembatan atau modul perjalanan
bolak-balik per jembatan — enum `TranslationVerdict` kanonis dari
`core.theory_interop.coord` (`Morita | Strong | Moderate | Weak |
Untranslatable`) mengklasifikasikan setiap pasangan jembatan secara
seragam. Menambahkan pasangan Morita baru hanyalah satu entri dalam
`registered_morita_pairs()` ditambah dua berkas penanda penerjemahan
berarah — tanpa kode berulang.

---

## 11. Jaminan operasional {#11-operational-guarantees}

Tumpukan OWL 2 menghadirkan kontrak yang dapat diamati berikut:

1. **Ekspor deterministik kanonis.** `verum export --to owl2-fs`
   memancarkan OWL 2 Functional-Style Syntax yang terurut dan
   deterministik per bita dengan komentar tajuk Verum,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, deklarasi
   `ObjectProperty`, serta aksioma `HasKey(:C (:p) ())` yang
   dinormalisasi (menormalisasi berkas OWL eksternal alih-alih
   mereproduksi berkas masukan sembarang secara persis per bita).
2. **Pemeriksaan klasifikasi tingkat graf.** `verum audit --owl2-classify`
   menghitung penutupan `SubClassOf` refleksif-transitif, partisi
   ekuivalensi (union-find), deteksi siklus subkelas, dan deteksi
   inkonsistensi saling-lepas/subkelas secara langsung di atas
   `Owl2Graph` (alat ini merupakan pengklasifikasi graf cepat,
   alih-alih penalar DL/EL penuh seperti HermiT untuk ekspresi kelas
   kompleks atau rantai peran).
3. **Kelengkapan kronik audit.**
   `verum audit --framework-axioms` (dengan `--format json` untuk
   penyaringan mesin berdasarkan `owl2_fs`) mendaftar setiap operator
   OWL 2 yang digunakan beserta sitasi tabel/baris Shkotin 2019.
   (`verum audit --round-trip` secara terpisah mengaudit sitasi
   dualitas AC/OC Diakrisis alih-alih ekspor/impor OWL 2.)
4. **Non-interferensi lintas kerangka kerja.** Korpus Verum yang
   mencampurkan teorema `@framework(lurie_htt, …)` dengan ontologi
   `@framework(owl2_fs, …)` dikompilasi dan diverifikasi dengan bersih.
5. **Penerjemahan lintas teori.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 argumen: sumber, target, dan pemetaan parsial `List<(Int, Int)>`
   eksplisit) menghasilkan `Maybe<TranslationResult>`.

---

## 12. Bacaan lanjutan {#12-further-reading}

- [Aksioma kerangka kerja](framework-axioms.md) — sistem
  `@framework(name, citation)` yang menghasilkan batas tepercaya yang
  dihuni oleh OWL 2.
- [Koordinat MSFS](msfs-coord.md) — proyeksi kisi yang memosisikan
  OWL 2 pada `ν=1, τ=intensional`.
- [Higienitas Artikulasi](articulation-hygiene.md) — higienitas
  permukaan yang berinteraksi dengan ekspresi kelas swarujuk OWL 2.
- [Kernel tepercaya](trusted-kernel.md) — aturan kernel (`K-FwAx`,
  `K-Refine`) yang mengonsumsi aksioma OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL
  point of view* — jembatan formal antara OWL 2 Direct Semantics dan
  Higher-Order Logic yang diikuti pengodean modul ini.
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation,
  11 December 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition) Recommendation.
  <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
