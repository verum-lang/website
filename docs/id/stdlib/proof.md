---
sidebar_position: 2
title: proof
description: "Bundel proof-carrying code, refleksi penyempurnaan, cuplikan kontrak pra-keadaan, pustaka taktik standar, dan deklarasi jembatan kernel."
status: partial
status_detail: "core.proof.pcc stabil dan core.proof.{reflection, contracts_old, kernel_bridge} memiliki cakupan interpreter parsial (keterrefleksian penyempurnaan, cuplikan pra-keadaan ContractsSnapshot dan analisis kewajiban bingkai, serta alias pembawa K-Refine); core.proof.tactics tetap belum diaudit. Kontainer bukti runtime menyimpan artefak dan tidak dengan sendirinya menetapkan penerimaan logis."
locale: "id"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/id/docs/stdlib/proof"
---

# `core.proof` — Infrastruktur pembuktian {#core-proof-proof-infrastructure}

`core.proof` berada di **Ring 4 (`language-services` di `core/rings.toml`)**
dan menyediakan infrastruktur pembuktian pustaka standar Verum: bundel
*Proof-Carrying Code*, refleksi penyempurnaan, analisis bingkai kontrak
pra-keadaan, pustaka taktik standar, dan deklarasi jembatan kernel.

`core.proof` mendeklarasikan kelima submodulnya tanpa mengekspornya ulang di
akar, sehingga pengguna hanya me-mount sub-permukaan spesifik yang dibutuhkan
(misalnya, `mount core.proof.pcc.*;` atau `mount core.proof.tactics.*;`).

:::warning{title="Kontainer dan jembatan tidak menetapkan penerimaan logis"}
Kontainer runtime di `core.proof` menyimpan artefak dan metadata bukti;
membangun `ProofBundle`, melampirkan `@verify(certified)`, atau merujuk pada
deklarasi `kernel_bridge` **bukanlah** penerimaan logis. Pemeriksa bukti
portabel dan elaborator sumber bercakup terpisah dari pembawa runtime ini;
lihat [profil verifikasi](../verification/knowledge-systems.md).

Model `core.verify.kernel_v0` pada pustaka juga berbeda dari pemeriksa
native dan tidak boleh ditafsirkan sebagai implementasi terverifikasi atau
bukti keabsahan (*soundness*) dari kernel produksi.
:::

## Memilih submodul pembuktian {#choosing-a-proof-submodule}

| Kebutuhan | Gunakan | Modul |
| --- | --- | --- |
| Mengemas dan mencari sertifikat bukti SMT beralamat-konten di dalam modul VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Merefleksikan fungsi Verum murni ke dalam deklarasi SMT-LIB dan aksioma definisi | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Melacak cuplikan kontrak pra-keadaan `old(...)` dan menghitung kewajiban bingkai | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Menyusun taktik pembuktian standar (aritmetika, logis, struktural, penulisan ulang, meta) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Merujuk alias prakondisi K-Refine dan tipe jembatan kernel `@framework` | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, deklarasi jembatan | `core.proof.kernel_bridge` |
| Mengonfigurasi tingkat/sertifikat verifikasi bertahap atau logika modal/linear/separasi | [`core.verify`](./verify) atau [`core.logic`](./logic) | Modul verifikasi & logika saudara |

## Mulai cepat {#quick-start}

Susun `ProofBundle` beralamat-konten menggunakan `core.proof.pcc` (terverifikasi **stable** di bawah interpreter):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Peta modul {#module-map}

| Submodul | Peran | Item kunci |
|---|---|---|
| `core.proof.pcc` | Bundel bukti bergaya Necula beralamat-konten | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Refleksi fungsi murni ke deklarasi dan aksioma SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Cuplikan kontrak `old(...)` pra-keadaan dan analisis bingkai | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Pustaka taktik standar (8 submodul diekspor ulang via `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Alias prakondisi K-Refine dan jembatan `@framework` ke intrinsik kernel | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 jembatan berparameter ketat, 20 jembatan tanpa argumen |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` merepresentasikan bundel bukti bergaya Necula: sebuah modul
VBC dapat membawa sertifikat bagi sasaran SMT yang dipenuhi saat
kompilasinya sehingga pengguna di hilir dapat memverifikasi ulang bukti secara
luring tanpa memanggil kompilator penuh.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // hash deterministik dari sasaran SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // sasaran SMT-LIB yang dirender
    public solver: Text,                 // mis. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // suku bukti native solver (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` dan `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Sertifikat disimpan dalam `Map<Text, ProofCertificate>` yang dikunci oleh
digest hash-sasaran, memberikan pencarian **O(1) teramortisasi**
(`bundle_lookup`) dan kueri ukuran **O(1)** (`bundle_size`). Statistik berjalan
tersimpan pada `b.metadata`:

- `empty_bundle` menginisialisasi `certificate_count` dan `total_duration_ms` ke `0`.
- `bundle_add` bersifat idempoten pada tabrakan hash-sasaran: mengganti
  digest yang ada memperbarui `total_duration_ms` sebesar selisih durasi
  tanpa menghitung ganda `certificate_count`.
- `bundle_remove` menghapus entri lama dan mengurangi kedua pencacah bila
  digest ada (mengembalikan bundel tanpa perubahan jika sebaliknya).
- `bundle_clear` membuang semua sertifikat dan mengatur ulang kedua pencacah
  sambil mempertahankan `compiler_version` dan `source_path`.

`GoalHash` dan `ProofCertificate` mengimplementasikan `PartialEq`, `Eq`,
`Display`, dan `Debug`; `GoalHash` juga mengimplementasikan `Hash` dan
`Clone`. Untuk menggabungkan dua bundel, lipat `bundle_add` di atas
entri-entri peta `certificates` bundel kedua.

### Contoh {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Penyematan ke dalam VBC {#embedding-into-vbc}

`verum_vbc` menserialisasikan `ProofBundle` ke bagian `proof_certificates`
arsip VBC ketika `@verify(certified)` aktif. Pengguna dapat memercayai
sertifikat di bawah kebijakan penerapannya, memverifikasi ulang secara luring
dengan memasukkan `cert.goal_text` dan `cert.proof_object` ke pemeriksa,
atau menolak arsip dengan bundel yang hilang atau tidak valid.

---

## Refleksi penyempurnaan — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` mengekspos model data dan perender SMT-LIB yang
memungkinkan predikat pengguna yang murni, total, dan tertutup muncul sebagai
aksioma pendefinisi di dalam solver SMT alih-alih tetap menjadi simbol yang
tidak ditafsirkan.

### `ReflectedFunction` dan penjaga injeksi SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Karena aksioma yang direfleksikan masuk ke setiap kueri solver di hilir,
konstruksi menegakkan validasi SMT-LIB v2.6 yang ketat untuk mencegah
injeksi klausa:

- `parameters.len()` harus sama dengan `parameter_sorts.len()`.
- `name` dan setiap nama parameter harus memenuhi `is_smtlib_simple_symbol`
  (huruf ASCII tak kosong atau tanda baca simple-symbol SMT-LIB v2.6 diikuti
  oleh karakter yang sama ditambah digit; simbol berkutip `|...|` sengaja
  ditolak).
- `return_sort` dan setiap sort parameter harus memenuhi `is_smtlib_sort_safe`
  (tak kosong, paling banyak 256 byte, tanda kurung seimbang, serta bebas dari
  `;`, `|`, `"`, `\`, DEL, atau byte kontrol C0 selain spasi dan tab).
- `reflected_fn` mengalami panik saat pelanggaran; `try_reflected_fn`
  mengembalikan `Maybe.None` untuk masukan tak terpercaya atau hasil
  deserialisasi.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Sebuah fungsi lolos gerbang keabsahan jika dan hanya jika ketiga syarat
terpenuhi: murni (tanpa properti komputasional `Mutates` / `IO` / `Async` /
`Fallible`), total secara dapat dibuktikan, dan tertutup (hanya merujuk pada
parameternya dan simbol yang sudah direfleksikan). `ReflectabilityVerdict`
mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug`.

### Perenderan SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` memancarkan `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` memancarkan
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, atau
  `(assert (= (NAME) BODY))` untuk fungsi nular — tetap berada di dalam
  fragmen orde-pertama tanpa memerlukan `define-fun-rec`.

### Contoh {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Cuplikan kontrak pra-keadaan — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` menyediakan struktur data pustaka standar dan
pemeriksa analisis bingkai untuk pascakondisi yang membandingkan keadaan
pasca-eksekusi terhadap keadaan pra-eksekusi melalui `old(expr)` (seperti
di Eiffel, JML, Dafny, dan SPARK).

:::note{title="Mengapa modul ini dinamai contracts_old"}
Akhiran `_old` merujuk pada **operator cuplikan pra-keadaan `old(expr)`** di
dalam pascakondisi fungsi — ini **bukan** penanda usang (*deprecation*). Modul
ini aktif dan menopang fungsi yang bermutasi yang klausa `ensures`-nya
merujuk pada nilai pra-pemanggilan.
:::

### Tipe dan operasi {#types-and-operations}

Cuplikan didukung oleh `Map<Text, Text>` dan pascakondisi/bingkai oleh
`Set<Text>`, sehingga pencarian dan pemeriksaan keanggotaan berjalan dalam
waktu **O(1) teramortisasi** dan analisis bingkai berjalan dalam waktu
**O(|old_refs| + |modifies|)**.

| Tipe | Konstruktor & fungsi | Semantik |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Peta pra-keadaan yang dikunci oleh nama lokasi; penulisan terakhir menang; `Maybe.None` (tidak terlacak) berbeda dari `Maybe.Some("")` (string kosong terlacak) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Referensi abstrak ke lokasi yang ditangkap oleh `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Melacak lokasi yang dibaca melalui `old(...)` dan lokasi yang dibatasi pada pasca-keadaan |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Mendeklarasikan himpunan lokasi yang diizinkan diubah oleh suatu fungsi |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Melaporkan `locations_to_snapshot`, `unconstrained_modifications` (diubah dalam bingkai tetapi tidak pernah dirujuk melalui `old(...)`), dan `redundant_old_refs` (dirujuk melalui `old(...)` di luar bingkai, sehingga secara tautologis sama dengan pasca-keadaan) |

### Contoh: memeriksa kewajiban bingkai untuk kontrak bermutasi {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Memodelkan: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Menambahkan lokasi termodifikasi tak terkekang memunculkan peringatan
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Pustaka taktik standar — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` mengorganisasi taktik pembuktian bawaan Verum ke dalam
delapan submodul bertopik spesifik dan mengekspor ulang semuanya secara publik
sehingga satu `mount core.proof.tactics.*;` membawa seluruh pustaka ke dalam
cakupan. Definisi taktik lokal proyek membayangi cog yang diimpor, yang pada
gilirannya membayangi pustaka standar.

### 1. Dasar (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Penutup struktural nol-SMT yang dicoba pertama kali dalam tangga pemenuhan:

| Taktik | Perilaku |
|---|---|
| `refl()` | Menutup refleksivitas sintaktik (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); tidak menyederhanakan |
| `assumption()` | Menutup sasaran menggunakan hipotesis lokal yang cocok dan paling baru dideklarasikan |
| `trivial()` | Menjalankan `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Menutup sasaran dengan suku bukti yang disediakan secara eksplisit dan diperiksa secara struktural oleh kernel |
| `by_axiom(name: Text)` | Mencari dan menerapkan aksioma terdaftar menurut nama, mempertahankan atribusi kerangkanya untuk audit |

### 2. Aritmetika (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Urutkan percobaan aritmetika dalam blok `first { ... }` dari yang termurah
(`norm_num` / `omega`) hingga yang termahal (`nlinarith`):

| Taktik | Fragmen |
|---|---|
| `norm_num()` | Normalisasi literal konstan (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Aritmetika bilangan bulat linear bebas-kuantor (LIA) atas `Int` dengan penskalaan konstan |
| `linarith()` | Aritmetika riil/rasional linear (LRA) atas `Float` / `Real` |
| `nlinarith()` | Aritmetika polinomial nonlinear atas bilangan bulat dan riil |
| `ring()` | Normalisasi polinomial gelanggang komutatif (lebih cepat daripada SMT nonlinear untuk identitas gelanggang murni) |
| `field()` | Normalisasi medan yang menerima pembagian; memancarkan kondisi samping `denominator != 0` |

### 3. Logika (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Taktik | Perilaku |
|---|---|
| `intro()` / `intro_as(name: Text)` | Memperkenalkan anteseden implikasi (`P -> Q`) atau pengikat universal (`forall x: T. P(x)`) |
| `split()` | Memecah sasaran konjungsi `P && Q` menjadi subsasaran `P` dan `Q` |
| `left()` / `right()` | Memilih cabang kiri atau kanan dari sasaran disjungsi `P \|\| Q` |
| `witness(term: Expr)` | Menyediakan saksi `t` untuk sasaran eksistensial `exists x: T. P(x)` |
| `auto()` | Pekerja bawaan: `trivial` → `simp` → `intro` → perangkai struktural → fallback `smt` |
| `smt()` | Pengiriman solver SMT terarah-kapabilitas |
| `blast()` | Pencarian portofolio paralel di banyak taktik (keberhasilan pertama menang) |
| `by_contradiction()` | Pembuktian klasik dengan kontradiksi (menegasikan sasaran dan menurunkan `False`) |

### 4. Struktural (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Mengkonsumsi prinsip induksi dan analisis-kasus yang diturunkan untuk tipe
jumlah induktif Verum (`type T is A | B(...)`):

| Taktik | Perilaku |
|---|---|
| `induction(var: Hypothesis)` | Induksi struktural pada `var`, membuka satu subsasaran per konstruktor dengan hipotesis induksi untuk posisi rekursif |
| `induction_on(measure: Expr)` | Induksi berdasar-baik (*well-founded*) pada ukuran menurun `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Pemecahan kasus non-induktif atas varian `var` dengan nama payload segar |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Pemecahan kasus yang menamai setiap payload konstruktor secara eksplisit |
| `case(prop: Expr)` | Pemecahan kasus klasik pada sebuah proposisi (`P` dan `¬P`) |
| `cases(var: Hypothesis)` | Singkatan untuk `destruct` diikuti penutupan setiap cabang dengan `trivial` / `auto` |

### 5. Penulisan ulang (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Taktik | Perilaku |
|---|---|
| `simp()` | Menormalisasi dengan himpunan penyederhanaan aktif hingga titik tetap |
| `simp_with(lemmas: List<Expr>)` | Menjalankan penyederhana terbatas pada daftar lema eksplisit |
| `rewrite(eq: Expr)` | Menulis ulang kemunculan `a` menjadi `b` diberikan `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Menulis ulang kemunculan `b` menjadi `a` diberikan `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Memperluas atau melipat ulang definisi beranotasi `@logic` |
| `change(new_goal: Expr)` | Mengganti sasaran dengan ekspresi yang setara secara definisional |
| `symm()` | Membalik `a == b` menjadi `b == a` |
| `trans(mid: Expr)` | Memecah `a == c` menjadi `a == mid` dan `mid == c` |
| `congr()` | Kongruensi pada simbol kepala yang cocok (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Kombinator (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Taktik | Semantik permukaan / terprogram |
|---|---|
| `skip()` / `fail()` | Identitas monoid: `skip` berhasil tanpa mengubah keadaan; `fail` selalu gagal |
| `seq(first: Tactic, then: Tactic)` | Komposisi berurutan (`first; then`) yang menjalankan `then` pada setiap subsasaran hasil `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Coba `primary`; jika gagal jalankan `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Upaya terbaik `try { body }` (setara dengan `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Pengulangan terbatas hingga `count` langkah (berhenti saat gagal atau sasaran tak berubah) |
| `repeat_until_done(body: Tactic)` | Pengulangan tak terbatas yang berhenti otomatis saat sasaran berhenti berubah |
| `first_of(alternatives: List<Tactic>)` | Mencoba alternatif secara berurutan dan mempertahankan keberhasilan pertama |
| `all_goals(body: Tactic)` | Menerapkan `body` secara independen ke setiap subsasaran terbuka; gagal jika ada yang gagal |
| `focus(index: Int, body: Tactic)` | Membatasi eksekusi ke subsasaran ke-`index` |
| `case_focus(label: Text, body: Tactic)` | Memfokuskan pada subsasaran bernama yang diperkenalkan oleh `intro_as` atau `case` |
| `per_goal_split(branches: List<Tactic>)` | Mendistribusikan `branches` satu-ke-satu ke subsasaran terbuka (gagal pada ketidakcocokan jumlah) |
| `solve(body: Tactic)` | Penjaga pemenuhan total: menjalankan `body` dan gagal jika masih ada sasaran terbuka |

Hukum aljabar kombinator yang ditegakkan oleh penyederhana taktik:

- `skip ; t ≡ t` dan `t ; skip ≡ t` (identitas kiri/kanan untuk pengurutan)
- `(t ; u) ; v ≡ t ; (u ; v)` (asosiatifitas)
- `fail | t ≡ t` dan `t | fail ≡ t` (identitas kiri/kanan untuk alternasi)
- `repeat_n(0, t) ≡ skip` dan `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail` kapan pun masih ada sasaran terbuka

### 7. Penalaran maju (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Taktik | Perilaku |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Membuktikan fakta perantara `ty` melalui `proof` dan mengikatnya sebagai `name` dalam konteks hipotesis lokal |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Menerapkan lema dengan argumen instansiasi tipe/suku eksplisit sesuai urutan deklarasi |

### 8. Primitif meta taktik (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Taktik | Perilaku |
|---|---|
| `quote(body: Tactic)` | Menunda ekspresi taktik sebagai pegangan yang dapat dimanipulasi |
| `unquote(handle: Tactic)` | Mengeksekusi pegangan taktik yang dikutip (memenuhi hukum bolak-balik struktural `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Menangkap cuplikan nilai tak-berubah dari ekspresi sasaran saat ini untuk pengiriman berbasis bentuk |
| `hypotheses_intro()` | Menangkap cuplikan nilai dari daftar hipotesis lokal saat ini |

### Contoh: menggabungkan perantaian maju dan penjaga pemenuhan {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Jembatan kernel — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` mengekspos deklarasi aksioma `@framework` yang
dipasangkan dengan pengirim kernel algoritmik di `crates/verum_kernel/`
(diperiksa melalui `verum audit --kernel-intrinsics` dan
`verum audit --kernel-discharged-axioms`).

:::warning{title="Batas kepercayaan"}
Setiap deklarasi di `core.proof.kernel_bridge` adalah aksioma `@framework`,
bukan tubuh bukti Verum mandiri. Mengutip aksioma jembatan mencatat
ketergantungan pada modul kernel Rust yang bersangkutan di graf audit; hal
ini tidak membangun model semantik konkret ataupun memenuhi premis teorema
independen.
:::

### Alias prakondisi K-Refine {#k-refine-precondition-aliases}

Empat alias tipe penyempurnaan mengangkat prakondisi pengirim kernel secara
langsung ke tipe argumen sehingga pemanggilan tidak sah gagal pada waktu
konstruksi tipe di bawah aturan `K-Refine` kernel sebelum mencapai pengirim:

| Alias | Definisi | Peran |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Ukuran diagram tak kosong, jumlah serat (*fibre*), dan jumlah tingkat saksi |
| `NonNegInt` | `Int{>= 0}` | Tingkat ordinal, indeks pemotongan (*truncation*), dan indeks semesta tak negatif |
| `CatLevelGte1` | `Int{>= 1}` | Tingkat kategori-$(\infty, 1)$ atau lebih tinggi (mis. *straightening*, faktorisasi epi-mono) |
| `True` | `Bool{== true}` | Saksi prakondisi boolean wajib (aksioma Giraud, Pronk BF1–BF5, syarat SAFT) |

### Jembatan berparameter ketat {#strict-parameterised-bridges}

| Aksioma | Parameter | Rutin kernel yang mendasari |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | aturan kernel `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Jembatan kernel tanpa argumen {#zero-argument-kernel-bridges}

| Keluarga | Aksioma |
|---|---|
| Yoneda & perluasan Kan | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Fibrasi & *straightening* | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Adjungsi & subkategori reflektif | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Ekuivalensi, limit & pemotongan | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Faktorisasi, pecahan & topos | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Fondasi, taktik & gerbang audit | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Status kesesuaian {#conformance-status}

| Submodul | Status | Suite kesesuaian & catatan |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — penambahan/pencarian/penghapusan/pembersihan/idempotensi `GoalHash`, `ProofCertificate`, `ProofBundle` |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` dan `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — pra-keadaan `ContractsSnapshot` (`None` vs `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame`, dan `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Delapan submodul taktik standar |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — alias pembawa K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); aksioma jembatan kernel `@framework` terpisah |

## Lihat juga {#see-also}

- **[Verifikasi → refleksi penyempurnaan](/id/docs/verification/refinement-reflection)** — panduan pengguna refleksi `@logic`.
- **[Verifikasi → bukti](/id/docs/verification/proofs)** — sintaksis teorema dan lema yang menghasilkan sertifikat bukti.
- **[Verifikasi → DSL taktik](/id/docs/verification/tactic-dsl)** — menulis taktik dan kombinator kustom.
- **[Verifikasi → kontrak](/id/docs/verification/contracts)** — pascakondisi `requires`, `ensures`, dan `old(...)`.
- **[Verifikasi → kernel terpercaya](/id/docs/verification/trusted-kernel)** — arsitektur pemeriksa bukti native.
- **[Arsitektur → integrasi SMT](/id/docs/architecture/smt-integration)** — bagaimana solver mengonsumsi aksioma terrefleksi dan sertifikat.
- **[Arsitektur → bytecode VBC](/id/docs/architecture/vbc-bytecode)** — bagian `proof_certificates` dari arsip VBC.
- **[Stdlib → verify](/id/docs/stdlib/verify)** — tingkat verifikasi, kebijakan percobaan, sertifikat, dan inventaris keabsahan.
- **[Stdlib → meta](/id/docs/stdlib/meta)** — `core.meta.tactic` dan metapemrograman waktu-kompilasi.
