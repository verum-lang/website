---
sidebar_position: 2
title: proof
description: "Bundel proof-carrying code dan refleksi penyempurnaan — setiap tipe publik."
status: regression-only
locale: "id"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/id/docs/stdlib/proof"
---

# `core.proof` — Infrastruktur pembuktian {#core-proof-proof-infrastructure}

Dukungan runtime untuk penyimpanan bundel bukti, refleksi penyempurnaan,
kombinator taktik, dan penjembatanan kernel pembuktian. Kontainer ini
menyimpan artefak; membangun bundel atau melampirkan `@verify(certified)`
bukanlah penerimaan logis. Pemeriksa portabel dan elaborator sumber
bercakup terpisah dari pembawa runtime ini; lihat
[profil verifikasi](../verification/knowledge-systems.md).

Model pustaka `core.verify.kernel_v0` yang lebih lama juga berbeda dari
pemeriksa asli (native). Rutinitas substitusi/reduksinya yang belum selesai
tidak boleh ditafsirkan sebagai implementasi terverifikasi atau bukti
keabsahan (soundness) kernel produksi.

| Berkas | Isinya |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, operasi bundel |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, validasi dan perenderan SMT-LIB |
| `kernel_bridge.vr` | Primitif translasi AST-ke-kernel-bukti-term |
| `tactics/` | Kombinator taktik, taktik bawaan, dan pendaftaran taktik kustom |
| `contracts_old.vr` | Pembantu kontrak snapshot `old(...)` |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

Bundel bukti bergaya Necula: sebuah modul VBC dapat membawa sertifikat
untuk tujuan SMT yang diselesaikan oleh kompilasinya, sehingga konsumen
hilir dapat memverifikasi ulang bukti tersebut tanpa memanggil keseluruhan
kompilator.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 dari tujuan SMT-LIB

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // tujuan SMT-LIB yang dirender
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // term bukti asli solver (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Statistik berjalan tersedia pada bundel itu sendiri melalui
`b.metadata.certificate_count` dan `b.metadata.total_duration_ms`
— `empty_bundle` menginisialisasinya ke nol, `bundle_add` memperbaruinya
secara idempoten pada tabrakan hash-tujuan (mengganti entri sebelumnya dan
menyesuaikan `total_duration_ms` dengan selisihnya tanpa menghitung ganda
`certificate_count`), `bundle_remove` mengurangi keduanya saat suatu
intisari ada, dan `bundle_clear` mereset semua entri sambil mempertahankan
`compiler_version` dan `source_path`. `GoalHash` dan `ProofCertificate`
mengimplementasikan `PartialEq`, `Eq`, `Display`, dan `Debug` (`GoalHash`
juga mengimplementasikan `Hash` dan `Clone`). Untuk menggabungkan dua bundel,
lipat (fold) `bundle_add` pada entri peta `certificates` milik bundel kedua.

### Contoh {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### Penyematan ke dalam VBC {#embedding-into-vbc}

`verum_vbc` menserialisasikan `ProofBundle` ke dalam bagian
`proof_certificates` pada arsip VBC ketika `@verify(certified)` berlaku.
Konsumen dapat:

- **mempercayai** sertifikat tersebut dan melewati verifikasi;
- **memverifikasi ulang** secara luring dengan memasukkan kembali
  `cert.goal_text` + `cert.proof_object` ke dalam `solver` yang disebutkan;
- **menolak** jika bundel hilang atau tidak valid.

---

## Refleksi penyempurnaan — `reflection.vr` {#refinement-reflection-reflection-vr}

Memungkinkan predikat murni yang didefinisikan pengguna muncul sebagai
definisi di dalam solver SMT. **Gerbang keabsahan (soundness gate)**
menegakkan bahwa hanya fungsi murni, ber-ekspresi tunggal, dan tertutup
yang dapat direfleksikan — sisanya dibiarkan tidak terinterpretasi oleh
kompilator.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` memvalidasi paritas panjang parameter-ke-sort dan
menolak pengenal atau sort SMT-LIB yang tidak aman (mengembalikan
`Maybe.None` alih-alih panik pada masukan yang tidak tepercaya).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Sebuah fungsi dapat direfleksikan jika dan hanya jika ketiga kondisi
terpenuhi. Alasan kegagalan umum: pemanggilan ke IO, rekursi non-struktural
tanpa ukuran penurunan (decreases measure), variabel bebas yang ditangkap
dari lingkungan.

### Perenderan SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` memancarkan `(declare-fun NAME (S₁ … Sₙ) S)` — deklarasi
  fungsi yang tidak terinterpretasi.
- `to_smtlib_axiom` memancarkan `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — atau `(assert (= (NAME) BODY))` untuk
  fungsi nol-aritas (nullary). Persamaan yang dikuantifikasi secara
  universal alih-alih definisi rekursif, sehingga solver tetap berada
  dalam fragmen orde-pertama tanpa memerlukan dukungan `define-fun-rec`.

### Contoh {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Kompilator menghasilkan ReflectedFunction yang setara:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// Bentuk aksioma adalah apa yang dilihat oleh solver:
let ax = to_smtlib_axiom(r);
```

Sekarang `Sorted<Int> is List<Int> { is_sorted(self) }` adalah tipe
penyempurnaan yang dapat digunakan, dengan `is_sorted` sebagai predikat
bernama yang dapat dibentangkan oleh solver SMT sesuai permintaan.

---

## Referensi silang {#cross-references}

- **[Verifikasi → refleksi penyempurnaan](/id/docs/verification/refinement-reflection)** — permukaan pengguna.
- **[Verifikasi → bukti](/id/docs/verification/proofs)** — DSL teorema / lema yang menghasilkan sertifikat ini.
- **[Arsitektur → integrasi SMT](/id/docs/architecture/smt-integration)** — bagaimana solver mengonsumsi tipe-tipe ini.
- **[Arsitektur → bytecode VBC](/id/docs/architecture/vbc-bytecode)** — bagian `proof_certificates` dari arsip VBC.
