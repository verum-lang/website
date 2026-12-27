---
sidebar_position: 7
title: Glosarium
description: "Dokumentasi Verum: Glosarium."
locale: "id"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/id/docs/reference/glossary"
---

# Glosarium {#glossary}

Istilah-istilah yang muncul di seluruh dokumentasi Verum, beserta makna
tepatnya.

## Mulai cepat {#quick-start}

Lihat empat istilah dasar Verum bersama-sama dalam satu cuplikan yang dapat dijalankan:
tipe penyempurnaan (`Score`), tipe jumlah (`Outcome`), pengujian pola (`is`), dan
evaluator murni:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Affine type (Tipe afinitas)** — Tipe yang nilainya hanya boleh digunakan
paling banyak satu kali; kompilator melarang duplikasi tetapi mengizinkan
pembuangan nilai. Dideklarasikan dengan `type affine T is ...`.

**AOT** — Kompilasi *Ahead-of-Time*. Backend LLVM Verum yang menghasilkan
binari asli. Tingkat 1 dari model eksekusi dua tingkat.

**Aliasing** — Beberapa referensi menuju nilai yang sama. Aturan Verum:
jumlah tak terbatas untuk referensi tak dapat diubah (`&T`), atau tepat
satu untuk referensi dapat diubah (`&mut T`).

**Attribute (Atribut)** — Anotasi waktu kompilasi yang ditulis dengan
awalan `@`, seperti `@derive(Clone)` atau `@verify(formal)`.

## C {#c}

**Capability (Kapabilitas)** — (1) Dalam sistem konteks, dependensi atau izin
runtime terdeklarasi (seperti `Database` atau `Database with [Read]`) yang
disediakan melalui `provide` dan diminta melalui `using [...]`. (2) Dalam CBGR,
salah satu dari delapan bit yang menunjukkan operasi yang diizinkan pada sebuah
referensi (`READ`, `WRITE`, `EXECUTE`, `DELEGATE`, `REVOKE`, `BORROWED`,
`MUTABLE`, `NO_ESCAPE`), yang tunduk pada atenuasi monotonik.

**CBGR** — Referensi generasional berbasis kapabilitas (*Capability-Based
Generational References*). Mekanisme keamanan memori bawaan Verum, yang
menargetkan overhead pemeriksaan runtime `< 15 ns` per dereferensi.

**Cog** — Sebuah paket Verum. Arsip yang dapat didistribusikan yang berisi
VBC, metadata, dan sertifikat bukti opsional.

**Computational property (Properti komputasional)** — Klasifikasi efek samping
waktu kompilasi yang disimpulkan oleh pemeriksa tipe (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`, `Divergent`) dengan nol overhead runtime. Berbeda dari
konteks runtime (`using [...]`); Verum tidak memiliki efek aljabar (*algebraic
effects*).

**Context (Konteks)** — Antarmuka dependensi runtime terdeklarasi yang diminta
melalui `using [...]` dan disediakan melalui `provide`. Menggantikan variabel
global dan thread-local.

**Contract (Kontrak)** — Spesifikasi fungsi atau perulangan: `requires`,
`ensures` (atau `where ensures`), `invariant` perulangan, dan `decreases`.

**Cubical (Kubikal)** — Teori tipe kubikal. Fondasi Verum untuk tipe jalur
dan tipe induktif tingkat tinggi dengan univalensi komputasional.

## D {#d}

**Dependent type (Tipe dependen)** — Tipe yang bergantung pada sebuah
nilai. Tipe-Π (tipe fungsi yang nilai kembaliannya bergantung pada
argumen), tipe-Σ (pasangan yang elemen keduanya bergantung pada elemen
pertama), dan tipe jalur.

**Derive (Derivasi)** — Pembuatan implementasi protokol secara otomatis
melalui `@derive(P)`.

## E {#e}

**Epoch (Epok)** — Versi tambahan yang diperiksa terhadap metadata
alokasi dalam cuplikan referensi CBGR. Epok bertambah melalui operasi
eksplisit, bukan jam berkala. Habisnya generasi alokasi ditangani secara
terpisah. Lihat [Manajemen memori](/id/docs/stdlib/mem).

**Escape analysis (Analisis pelolosan)** — Inferensi waktu kompilasi
mengenai apakah suatu referensi dapat melampaui cakupan yang
menghasilkannya. Digunakan untuk mempromosikan `&T` menjadi `&checked T`.

**Execution mode (Mode eksekusi)** — Interpreter (interpretasi VBC
langsung, startup instan) atau AOT (VBC diturunkan melalui LLVM untuk CPU,
atau MLIR untuk kode `@device(gpu)`). Verum tidak memiliki tingkat JIT.
Lihat **[Tingkat runtime](/id/docs/architecture/runtime-tiers)**.

**Execution tier (Tingkat eksekusi)** — Salah satu dari dua tingkat kompilasi
dan eksekusi Verum: **Tingkat 0** (interpreter bytecode VBC langsung) dan
**Tingkat 1** (kompilasi biner asli AOT LLVM). Independen dari tingkat
referensi. Lihat **[Tingkat runtime](/id/docs/architecture/runtime-tiers)**.

## F {#f}

**FatRef** — Referensi 32-byte untuk tipe tanpa ukuran tetap (irisan,
`dyn`).

**FFI** — *Foreign Function Interface*. Blok `ffi Name { ... }` yang membawa
kontrak dan deklarasi `@extern(...)` yang mendukung konvensi pemanggilan
`"C"`, `"stdcall"`, `"fastcall"`, `"sysv64"`, `"system"`, `"interrupt"`, dan
`"naked"`. Lihat **[Bahasa → FFI](/id/docs/language/ffi)**.

## G {#g}

**Generation (Generasi)** — Penghitung 32-bit pada header CBGR suatu
alokasi, yang dinaikkan saat pembebasan memori. Referensi dengan generasi
usang akan ditolak.

**Generic (Generik)** — Tipe atau fungsi yang diparameterisasi oleh tipe,
nilai konstan, masa hidup (*lifetime*), *kind*, atau konteks.

## H {#h}

**HIT** — *Higher-Inductive Type* (Tipe Induktif Tingkat Tinggi). Tipe
jumlah dengan konstruktor jalur — yaitu konstruktor yang menghasilkan
kesamaan, bukan hanya nilai.

**HoTT** — *Homotopy Type Theory* (Teori Tipe Homotopi). Keluarga teori
tipe di mana tipe jalur dan univalensi merupakan warga kelas satu. Verum
mengimplementasikan fragmen kubikal.

## I {#i}

**Incremental compilation (Kompilasi inkremental)** — Mengompilasi ulang
hanya fungsi yang kode sumber atau dependensinya berubah. Mode bawaan
Verum.

**Invariant (Invarian)** — Properti yang berlaku pada setiap iterasi
perulangan, dinyatakan dengan klausa `invariant`.

**`is`** — Kata kunci tercadang. Digunakan dalam `type T is ...` dan
sebagai operator pengujian pola / tipe.

## L {#l}

**Linear type (Tipe linear)** — Tipe yang nilainya harus digunakan tepat
satu kali. Lebih ketat daripada tipe afinitas.

**LSP** — *Language Server Protocol*. `verum lsp` mengimplementasikan
LSP 3.17.

## M {#m}

**Meta function (Fungsi meta)** — `meta fn` — fungsi yang berjalan pada
waktu kompilasi.

**Module (Modul)** — Berkas `.vr` atau direktori dengan `mod.vr`.
Diimpor dengan `mount`.

## N {#n}

**Nursery** — Cakupan konkurensi terstruktur. Memiliki sekumpulan tugas;
tidak kembali sampai semuanya digabungkan (*joined*) atau dibatalkan
(*cancelled*).

## O {#o}

**Obligation (Kewajiban pembuktian)** — Persyaratan pembuktian yang
dihasilkan oleh pemverifikasi, seperti "buktikan `xs[i]` berada dalam
batas" atau "buktikan pascakondisi berlaku."

**Orphan rule (Aturan yatim)** — Koherensi implementasi protokol lintas
cog: `implement P for T` hanya valid jika `P` atau `T` berasal dari cog
pendefinisi.

## P {#p}

**Path type (Tipe jalur)** — `Path<A>(a, b)` — bukti bahwa `a` dan `b`
sama dalam tipe `A`, diperlakukan sebagai data yang dapat ditransportasikan.

**Portfolio (verification) (Portofolio verifikasi)** — Menjalankan beberapa
adaptor pemecah masalah (*solver*) secara paralel pada kewajiban yang sama
dan melakukan validasi silang.

**Protocol (Protokol)** — Nama Verum untuk konsep yang oleh bahasa lain
disebut *trait* atau *interface*. Dideklarasikan sebagai
`type P is protocol { ... };`.

## R {#r}

**Reference tier (Tingkat referensi)** — Salah satu dari tiga tingkat keamanan
referensi CBGR Verum: **Tingkat 0** (`&T` / `&mut T`, referensi CBGR terkelola
bawaan dengan target validasi `< 15 ns`), **Tingkat 1** (`&checked T` /
`&checked mut T`, referensi aman-pelolosan yang terbukti oleh kompiler dengan
pemeriksaan runtime `0 ns`), dan **Tingkat 2** (`&unsafe T` / `&unsafe mut T`,
referensi tak terperiksa dengan overhead `0 ns` yang mensyaratkan bukti
keamanan manual). Independen dari tingkat eksekusi.

**Refinement type (Tipe penyempurnaan)** — Tipe beserta predikat yang
harus dipenuhi oleh setiap nilai: `Int { self > 0 }`.

**Refinement reflection (Refleksi penyempurnaan)** — Memperluas kosakata
penyempurnaan dengan membuat predikat pengguna murni tersedia sebagai
definisi SMT.

## S {#s}

**Semantic honesty (Kejujuran semantik)** — Aturan Verum bahwa nama tipe
menggambarkan makna, bukan implementasi: `List` (bukan `Vec`), `Text`
(bukan `String`).

**SMT** — *Satisfiability Modulo Theories*. Kelas pemecah masalah (*solver*)
tempat backend verifikasi Verum mengirimkan tugas. Verum tingkat bahasa
tidak terikat pada pemecah SMT tertentu; implementasinya mengirimkan
kewajiban ke adaptor pemecah di balik perute kapabilitas.

**SSA** — *Static Single Assignment*. Digunakan oleh analisis CBGR.

**Structured concurrency (Konkurensi terstruktur)** — Konkurensi yang
diorganisasi ke dalam cakupan leksikal (*nursery*) yang memiliki masa
hidup tugas-tugasnya.

## T {#t}

**Task (Tugas)** — Unit eksekusi asinkron. Diluncurkan dengan `spawn`;
digabungkan melalui `JoinHandle`.

**Theorem (Teorema)** — Pernyataan terbukti yang dideklarasikan dengan
kata kunci `theorem`.

**Theory interop (Interop teori)** — `core.theory_interop`, modul pustaka
standar berorientasi riset yang mengorganisasi teori yang direpresentasikan
secara formal sebagai objek dalam suatu ∞-topos, menerjemahkan di antara
teori-teori tersebut melalui ekstensi Kan, dan mengaudit koherensi melalui
kondisi penurunan (*descent conditions*).

**ThinRef** — Referensi 16-byte untuk tipe berukuran tetap.

**Tier (Tingkat)** — Lihat "Execution tier" dan "Reference tier."

**Transport (Transpor)** — Memindahkan nilai sepanjang jalur tingkat tipe.
Operasi utama dalam teori tipe kubikal.

## U {#u}

**Univalence (Univalensi)** — Aksioma "ekuivalensi tipe adalah kesamaan
tipe." Verum mengimplementasikannya secara komputasional dalam fragmen
kubikalnya.

## V {#v}

**V-LLSI** — *Verum Low-Level System Interface*. Lapisan kernel tanpa FFI.

**VBC** — *Verum ByteCode* (bytecode Verum). Representasi perantara terpadu
milik kompilator. Setiap tingkat berjalan di atas VBC.

**VCS** — *Verum Conformance Suite*. Rangkaian pengujian kesesuaian bahasa
yang komprehensif di `vcs/`.
