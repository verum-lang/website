---
sidebar_position: 1
title: Ikhtisar Bahasa
description: "Peta permukaan bahasa Verum — struktur leksikal, tipe, memori, konteks, properti komputasional, metapemrograman, dan pembuktian."
locale: "id"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/id/docs/language/overview"
---

# Referensi Bahasa — Ikhtisar {#language-reference-overview}

Bagian ini adalah **deskripsi normatif** dari permukaan bahasa Verum.
Apabila bagian ini dan [referensi tata bahasa](/id/docs/reference/grammar-ebnf)
berbeda, tata bahasa yang menang — segala sesuatu yang didokumentasikan di sini berkorespondensi dengan sebuah
produksi di dalam tata bahasa.

Jika Anda baru mengenal Verum, bacalah
**[Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model)**
untuk peta berdampingan berdurasi 5 menit mengenai pergeseran paradigma inti, atau ikuti
**[Memulai → Tur](/id/docs/getting-started/tour)** secara langsung. Kembalilah
ke sini kapan pun Anda menginginkan aturan persis di balik suatu fitur.

## Tujuh lapisan konsentris bahasa {#the-seven-concentric-layers-of-the-language}

Sintaks konkret Verum tersusun dalam **tujuh** lapisan konseptual (Lapisan 0
hingga Lapisan 6). Setiap lapisan bersifat ortogonal, dan setiap lapisan menambahkan
jenis makna yang presisi.

| Lapisan | Nama | Bentuk representatif |
|---------|------|----------------------|
| **6** | DSL Pembuktian | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | Meta | `meta fn`, `quote { … }`, makro `@`, `@cfg`, splice |
| **4** | Konteks, Properti & Kapabilitas | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | Memori | bawaan salin-nilai, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2** | Tipe | penyempurnaan, dependen, protokol, HKT, generik |
| **1** | Ekspresi | alur kendali, pencocokan pola, penutup (closure), komprehensi |
| **0** | Leksikal | literal, pengenal, operator, 3 kata kunci cadangan inti |

```mermaid
flowchart BT
    L0["Lapisan 0 — Leksikal<br/><i>literal · pengenal · 3 kata kunci cadangan inti</i>"]
    L1["Lapisan 1 — Ekspresi<br/><i>alur kendali · pencocokan pola · penutup</i>"]
    L2["Lapisan 2 — Tipe<br/><i>penyempurnaan · dependen · protokol · HKT</i>"]
    L3["Lapisan 3 — Memori<br/><i>salin-berdasarkan-nilai · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Lapisan 4 — Konteks, Properti & Kapabilitas<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Lapisan 5 — Meta<br/><i>meta fn · quote · makro-@ · @cfg</i>"]
    L6["Lapisan 6 — DSL Pembuktian<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Anda dapat menulis Verum secara produktif di lapisan mana pun. Lapisan 0–1 memberi Anda bahasa
sistem berorientasi ekspresi yang bersih dengan bawaan salin-berdasarkan-nilai dan tanpa
bergulat dengan pemeriksa peminjaman di hari pertama. Tambahkan Lapisan 2 untuk invarian yang lebih kuat,
Lapisan 3 untuk kendali referensi tanpa biaya dan sumber daya `affine`/`linear`,
serta Lapisan 4 untuk injeksi dependensi waktu jalan eksplisit (`using [...]`)
dan atenuasi kapabilitas (`with [...]`). Lapisan 5–6 bersifat opsional — Anda
hanya membayar untuk apa yang Anda gunakan.

## Memilih abstraksi yang tepat {#choosing-the-right-abstraction}

| Kebutuhan | Konstruk | Contoh sintaks |
|---|---|---|
| Bidang data bernamai (struct) | Tipe rekaman | `type User is { id: Int, name: Text };` |
| Himpunan tertutup alternatif (enum / ADT) | Tipe jumlah (sum type) | `type State is Idle \| Running(Int);` |
| Pembungkus domain tersendiri tanpa biaya | Newtype | `type UserId is (Int);` |
| Nilai yang dibatasi oleh predikat | Tipe penyempurnaan | `type Port is Int { self >= 1 && self <= 65535 };` |
| Sumber daya yang tidak dapat diduplikasi atau dibuang secara diam-diam | Tipe `affine` / `linear` | `type affine FileHandle is { fd: Int };` |
| Kontrak perilaku polimorfik | Protokol | `type Hash is protocol { fn hash(&self) -> Int; };` |
| Injeksi dependensi waktu jalan (dapat di-mock, bercakupan) | Konteks + `using` / `provide` | `fn load() using [Database, Logger]` |
| Atenuasi metode/otoritas waktu kompilasi | Pembatasan kapabilitas | `conn: Connection with [Read]` |

:::info{title="Konteks vs Properti Komputasional (tanpa efek aljabar)"}
Verum secara sengaja memisahkan **injeksi dependensi waktu jalan** dari
**pelacakan efek samping waktu kompilasi**, dan **tidak** menggunakan efek
aljabar:

| Mekanisme | Sintaks | Apa yang dimodelkan | Fase |
|-----------|---------|---------------------|------|
| **Sistem Konteks** | `context`, `provide`, `using [...]` | Dependensi waktu jalan yang dapat ditukar (`Database`, `Logger`, `FileSystem`, `Clock`) | Waktu jalan (DI eksplisit) |
| **Properti Komputasional** | Disimpulkan secara otomatis (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); diperiksa oleh `pure fn` | Efek samping yang diamati di dalam tubuh fungsi dan fungsi yang dipanggilnya | Waktu kompilasi (`0 ns`) |

Jangan pernah mencampuradukkan keduanya: `using [...]` mencantumkan *layanan apa yang harus
disediakan pada waktu jalan*, sedangkan properti komputasional mendeskripsikan *operasi
apa yang disimpulkan kompilator dilakukan oleh sebuah fungsi*.
:::

## Halaman di bagian ini {#pages-in-this-section}

### Struktur leksikal & sintaktis {#lexical-syntactic-structure}

- **[Sintaks](/id/docs/language/syntax)** — bentuk leksikal dan sintaktis
  sebuah program Verum: kata kunci, literal, operator, jalur, kontrak,
  dan item tingkat atas.
- **[Literal Bertag](/id/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#`, dan tag lainnya dengan validasi tata bahasa waktu kompilasi.

### Sistem tipe {#the-type-system}

- **[Tipe](/id/docs/language/types)** — tata bahasa terpadu `type ... is`:
  primitif, rekaman, varian, tupel, larik, irisan, fungsi,
  generik, dan tipe kapabilitas.
- **[Tipe Penyempurnaan](/id/docs/language/refinement-types)** — subpengetikan
  predikat, diperiksa oleh SMT pada waktu kompilasi.
- **[Tipe Dependen](/id/docs/language/dependent-types)** — tipe-Σ,
  parameter fungsi dependen, tipe jalur kubikal, dan keluarga tipe
  terindeks nilai.
- **[Linearitas](/id/docs/language/linearity)** — tipe `linear` dan `affine`
  untuk sumber daya tepat-sekali dan paling-banyak-sekali, ditegakkan pada
  waktu kompilasi tanpa biaya waktu jalan.
- **[Semesta](/id/docs/language/universes)** — hierarki `Type(n)` / `Prop`,
  ketidakrelevanan bukti, polimorfisme semesta, dan aritmetika tingkat
  (`max`).
- **[Polimorfisme Baris](/id/docs/language/row-polymorphism)** — tipe rekaman
  terbuka `{ x: Int | r }` dan batasan implementasi saat ini.
- **[Tipe Tensor](/id/docs/language/tensor-types)** — tensor CPU bertipe
  bentuk (`tensor<3, 224, 224> Float32`) dengan pemeriksaan bentuk dan siaran
  (broadcast) pada waktu kompilasi, bersama `Tensor<Float32>` berbentuk
  waktu-jalan dinamis di `core.math.tensor`.
- **[Protokol](/id/docs/language/protocols)** — antarmuka Verum:
  metode, tipe terkait, GAT, spesialisasi, dan batas negatif.
- **[Generik](/id/docs/language/generics)** — parameter tipe, batas,
  anotasi kind, fungsi rank-2, HKT, dan polimorfisme semesta.
- **[Properti Tipe](/id/docs/language/type-properties)** — metadata tipe
  waktu kompilasi: `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[Tipe Kapabilitas](/id/docs/language/capability-types)** —
  `Database with [Read]`, atenuasi kendali akses tingkat tipe.

### Organisasi kode {#code-organisation}

- **[Fungsi](/id/docs/language/functions)** — definisi, pengubah
  (`pure`, `meta`, `async`, `cofix`, `unsafe`), properti
  komputasional, generator (`fn*`), `throws(...)`, `using [...]`, dan
  klausa kontrak (`requires`, `ensures`, `where ensures`).
- **[Pola](/id/docs/language/patterns)** — tata bahasa pola lengkap:
  literal, wildcard, varian, rekaman, irisan, rentang, uji tipe `is`,
  pola atau/dan, serta pola berpenjaga.
- **[Pola Aktif](/id/docs/language/active-patterns)** — pencocok pola
  buatan pengguna: total `Even()`, terparameterisasi `InRange(0, 100)()`,
  parsial `ParseInt()(n)`.
- **[Destrukturisasi](/id/docs/language/destructuring)** — pola di sebelah
  kiri `let`, penugasan, dan parameter; rantai `let else` dan `if let`.
- **[Komprehensi](/id/docs/language/comprehensions)** — komprehensi daftar, aliran,
  peta, himpunan, dan generator dengan sintaks klausa terpadu.
- **[Kuantor](/id/docs/language/quantifiers)** — ekspresi `forall` dan `exists`
  untuk spesifikasi dan pembuktian.
- **[Kopola & Koinduksi](/id/docs/language/copatterns)** — fungsi `cofix`,
  data tak terhingga melalui observasi, dan produktivitas.

### Memori {#memory}

- **[Model Memori](/id/docs/language/memory-model)** — bawaan salin-berdasarkan-nilai,
  `Heap<T>` / `Shared<T>`, kepemilikan `affine` / `linear`,
  kedalaman salin-nilai, dan arsitektur alokator.
- **[Referensi](/id/docs/language/references)** — sistem referensi tiga tingkat
  `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/id/docs/language/cbgr)** — Referensi Generasional Berbasis Kapabilitas:
  mesin waktu jalan di balik Tingkat 0.

### Modul & konteks {#modules-contexts}

- **[Modul](/id/docs/language/modules)** — `mount`, tingkat visibilitas,
  koherensi, dan cog.
- **[Sistem Konteks](/id/docs/language/context-system)** — injeksi dependensi
  `context`, `provide`, `layer`, dan `using [...]`: konteks negatif,
  kondisional, tertransformasi, dan beralias; grup konteks.

### Komputasi {#computation}

- **[Asinkron & Konkurensi](/id/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, kombinator aliran, dan konkurensi terstruktur.
- **[Penanganan Galat](/id/docs/language/error-handling)** — `Result<T, E>`,
  `throws(...)` bertipe, `try` / `recover` / `finally`, `defer` /
  `errdefer`, dan `let else`.
- **[Metapemrograman](/id/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, penyambungan tahap-N (N-stage splicing), pohon token, dan makro buatan pengguna
  melalui awalan `@`.
- **[DSL Pembuktian](/id/docs/language/proof-dsl)** — teorema, lema,
  taktik, pembuktian kalkulasional, dan `by auto` / `by smt`.

### Batasan {#boundaries}

- **[Atribut](/id/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize`, dan seluruh kosakata atribut.
- **[FFI](/id/docs/language/ffi)** — blok `extern "C"` dan batasan `ffi { ... }`
  dengan kontrak akses memori (`memory_effects`), keamanan utas,
  protokol galat, dan kepemilikan.

## Menghubungkan halaman dengan tata bahasa {#relating-pages-to-grammar}

Setiap halaman di bagian ini berkorespondensi dengan produksi di dalam
[referensi tata bahasa](/id/docs/reference/grammar-ebnf):

| Fitur | Halaman | Bagian tata bahasa dan produksi |
|-------|---------|---------------------------------|
| Lapisan leksikal | Sintaks, Literal Bertag | §1 (tata bahasa leksikal) |
| Tipe inti | Tipe | §2.3 (`type_def`), §2.8 (`type_expr`) |
| Predikat penyempurnaan | Tipe Penyempurnaan | §2.3 (`type_refinement`) |
| Tipe-Σ, parameter dependen, jalur | Tipe Dependen | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| Linearitas (`linear`, `affine`) | Linearitas | §2.3 (`linearity_qualifier`) |
| Hierarki semesta | Semesta | §2.4.1 (`universe_type`, `universe_level_expr`) |
| Polimorfisme baris | Polimorfisme Baris | §2.8 (`record_type`) |
| Tipe & literal tensor | Tipe Tensor | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| Protokol | Protokol | §2.3 (`protocol_def`), §2.5, §2.18 |
| Generik, batas | Generik | §2.4, §2.4.1–2.4.8 |
| `T with [Read]` | Tipe Kapabilitas | §2.8 (`capability_type`) |
| Fungsi | Fungsi | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| Tata bahasa pola | Pola | §2.14 |
| Pola aktif | Pola Aktif | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists` | Kuantor | §2.19.9 |
| Komprehensi & aliran | Komprehensi | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| Kopola | Kopola | §2.4 (`copattern_body`) |
| Referensi tiga tingkat | Referensi, CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| Modul dan visibilitas | Modul | §2.1, §2.2 |
| Sistem konteks | Sistem Konteks | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| Async, nursery, select | Asinkron & Konkurensi | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally` | Penanganan Galat | §2.12.1, §2.13 |
| `meta fn`, `quote`, splice | Metapemrograman | §2.4, §2.12.0.1, §2.16 |
| Teorema, taktik, calc | DSL Pembuktian | §2.19 |
| `@derive`, `@verify`, dll. | Atribut | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## Kosakata inti {#core-vocabulary}

| Istilah | Makna |
|---------|-------|
| **Item** | Deklarasi tingkat atas: fungsi, tipe, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom`, atau item beratribut. |
| **Penyempurnaan (Refinement)** | Predikat yang ditempelkan pada suatu tipe (`Int { self >= 0 }`). Setiap nilai dari tipe tersebut harus memenuhinya; diverifikasi secara statis oleh SMT saat diverifikasi. |
| **Protokol** | Sebuah antarmuka: himpunan tanda tangan metode, tipe terkait, konstanta, dan aksioma. Diimplementasikan dengan `implement ... for ...`. |
| **Konteks** | Dependensi waktu jalan bertipe yang dideklarasikan melalui `context` dan diinjeksikan melalui `provide` / `using [...]`. Eksplisit; tanpa variabel global tersembunyi. |
| **Properti komputasional** | Klasifikasi efek samping yang disimpulkan pada waktu kompilasi (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …) dan dilacak dengan biaya waktu jalan `0 ns`. Berbeda dari Sistem Konteks. |
| **Kapabilitas** | Izin tingkat tipe (`Database with [Read, Write]`) yang mempersempit metode apa yang dapat dipanggil pada suatu nilai melalui atenuasi monotonik. |
| **Cog** | Sebuah paket — unit kode Verum yang dapat didistribusikan dengan manifes `verum.toml`. |
| **Tingkat (Tier)** | Tingkatan dalam model referensi tiga tingkat: `&T` (Tingkat 0), `&checked T` (Tingkat 1), `&unsafe T` (Tingkat 2). |
| **CBGR** | Referensi Generasional Berbasis Kapabilitas (Capability-Based Generational References) — mekanisme keamanan memori bawaan Verum (anggaran pemeriksaan target `< 15 ns`; dihilangkan menjadi `0 ns` saat analisis pelolosan mempromosikannya ke `&checked T`). |
| **VBC** | VBC (bytecode Verum / Verum ByteCode) — IR terpadu bahasa ini, diinterpretasikan secara langsung atau diturunkan menjadi kode mesin asli melalui LLVM. |
| **Tahap (Stage)** | Tingkatan metapemrograman: `0` = waktu jalan, `1` = `meta fn`, `N` = `meta(N) fn`. Setiap `quote` menargetkan tahap `N − 1`. |
| **Aksioma kerangka (Framework axiom)** | Hasil eksternal yang dipostulatkan melalui `@framework(identifier, "citation")`. Setiap penggunaannya muncul di `verum audit --framework-axioms` — tanpa aksioma tersembunyi. |
| **Kernel** | `verum_kernel` — pemeriksa pembuktian tepercaya bergaya LCF. Setiap taktik, backend SMT, dan langkah elaborasi menghasilkan suku pembuktian yang diperiksa ulang oleh kernel. **Satu-satunya verifikator dalam basis komputasi tepercaya Verum** selain toolchain host dan aksioma kerangka yang terdaftar. |
| **TCB** | Basis Komputasi Tepercaya (Trusted Computing Base) — himpunan komponen yang bug-nya dapat meloloskan teorema palsu: toolchain host + `verum_kernel` + aksioma kerangka terdaftar (dapat dihitung melalui `verum audit --framework-axioms`). |

## Konvensi pembacaan {#reading-conventions}

- Blok bertanda `verum` bersifat ilustratif — sebagian menyingkat deklarasi
  sekitar atau klausa konteks demi keringkasan. Contoh lengkap
  ditandai `// lengkap`.
- Cuplikan tata bahasa (dalam EBNF) merupakan fragmen dari
  [referensi tata bahasa](/id/docs/reference/grammar-ebnf).
- `→` menunjukkan arah kompilasi atau evaluasi.
- `⊢` menunjukkan penilaian pemeriksaan tipe (type-checking judgement).
- Anotasi lapisan `(lapisan 2)` menunjukkan di mana suatu fitur berada
  dalam tumpukan tujuh lapisan.

## Tiga cara memasuki bagian ini {#three-ways-to-enter-the-section}

- **Pembaca berorientasi sistem**: mulai dengan
  **[Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model)**
  → **[Sintaks](/id/docs/language/syntax)** → **[Tipe](/id/docs/language/types)**
  → **[Model Memori](/id/docs/language/memory-model)** → **[Referensi](/id/docs/language/references)**.
- **Pembaca berorientasi teori tipe**: mulai dengan
  **[Tipe](/id/docs/language/types)** → **[Tipe Penyempurnaan](/id/docs/language/refinement-types)**
  → **[Tipe Dependen](/id/docs/language/dependent-types)** → **[DSL Pembuktian](/id/docs/language/proof-dsl)**.
- **Pembaca berorientasi konkurensi**: mulai dengan
  **[Asinkron & Konkurensi](/id/docs/language/async-concurrency)** →
  **[Sistem Konteks](/id/docs/language/context-system)** →
  **[Kopola & Koinduksi](/id/docs/language/copatterns)**.

Halaman-halaman ini saling merujuk silang; tidak ada urutan linear yang kaku.

## Program terkecil yang terbentuk dengan baik per lapisan {#a-smallest-well-formed-program-per-layer}

### Lapisan 0–1 — ekspresi dan bawaan {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` adalah fungsi bawaan yang tidak memerlukan konteks; dependensi waktu
jalan (`Database`, `Logger`, `Clock`, …) dideklarasikan secara eksplisit
dalam klausa `using [...]` — lihat Lapisan 4 di bawah.

### Tambahkan Lapisan 2 — tipe penyempurnaan {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### Tambahkan Lapisan 3 — referensi {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### Tambahkan Lapisan 4 — konteks dan kapabilitas {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

Di sini `using [FileSystem]` mendeklarasikan dependensi waktu jalan (Sistem
Konteks), `throws(IoError)` mendeklarasikan batas galat bertipe, dan
kompilator secara terpisah menyimpulkan properti komputasional waktu kompilasi (`IO`,
`Fallible`) tanpa beban waktu jalan.

### Tambahkan Lapisan 5 — meta {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### Tambahkan Lapisan 6 — pembuktian {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

Setiap program — dari `print("hi")` hingga sistem terverifikasi formal — adalah
komposisi dari subhimpunan ketujuh lapisan ini. Pelajari lapisan-lapisan tersebut sesuai
urutan yang dibutuhkan proyek Anda.

## Siap? {#ready}

Tinjau peta sintaks cepat di
**[Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model)**,
atau langsung masuk ke **[Sintaks](/id/docs/language/syntax)**.
