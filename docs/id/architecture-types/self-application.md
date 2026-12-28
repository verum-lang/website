---
sidebar_position: 15
title: "Aplikasi diri — ATS-V dianotasi oleh ATS-V"
description: "ATS-V memberi tipe pada dirinya sendiri. Setiap primitif sistem tipe arsitektural dideklarasikan dalam cog Verum yang ModuleShape-nya sendiri diperiksa oleh pemeriksa tipe arsitektural yang sama."
slug: "/id/docs/architecture-types/self-application"
locale: "id"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Aplikasi diri — ATS-V dianotasi oleh ATS-V {#self-application-ats-v-annotated-by-ats-v}

Klaim kesahihan pada sistem yang mengklasifikasikan pihak lain menjadi lebih
kuat ketika *sistem tersebut mampu bertahan menghadapi klasifikasinya sendiri*.
Sistem tipe arsitektural yang tidak dapat menganotasi primitifnya sendiri
lebih lemah daripada artefak yang diklaimnya untuk diatur.

ATS-V **dapat diterapkan pada dirinya sendiri**. Setiap primitif dari sistem
tipe arsitektural — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `MsfsStratum`, dan `CveClosure`, yang diagregasikan ke
dalam `ModuleShape` (mencerminkan `verum_kernel::arch::Shape` pada kernel) —
dideklarasikan dalam modul-modul Verum yang bentuk `@arch_module(...)`-nya
sendiri diperiksa oleh pemeriksa tipe arsitektural yang sama.

Halaman ini mendokumentasikan aplikasi diri tersebut: cog mana yang
mendeklarasikan tipe-tipe ATS-V, apa yang diklaim oleh bentuknya, bagaimana
rekursinya ditambatkan tanpa sirkularitas, dan apa yang dicatat oleh
`verum audit --arch-corpus`.

## 1. Cog yang mendeklarasikan ATS-V {#1-the-cog-that-declares-ats-v}

Primitif-primitif ATS-V berada di `core.architecture.types`. Deklarasi
`@arch_module(...)` dan mount aktualnya di `core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` — seperti modul-modul rekan di bawah `core/architecture/`
(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`,
`adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`) —
mendeklarasikan dirinya sebagai `Lifecycle.Definition`, `Foundation.ZfcTwoInacc`, dan
`MsfsStratum.LFnd` (`anti_patterns` menulis `@arch_module(lifecycle = Lifecycle.Definition)`
dan mewarisi bawaan `Foundation.ZfcTwoInacc` serta `MsfsStratum.LFnd`
dari `Shape::default_for_unannotated()`). Disiplin pengesahan diri
tersebut berlaku di seluruh pustaka standar: **100%** berkas `.vr` pembawa
modul di bawah `core/` membawa deklarasi `@arch_module(...)`, yang ditegakkan
secara struktural oleh `pin_universal_arch_module_coverage_in_core` di
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. Kompilator memeriksa
klaim-klaim ini terhadap setiap modul sebagaimana kompilator memeriksa
cog beranotasi lainnya.

## 2. Disiplin — tanpa jalan keluar berhak istimewa {#2-the-discipline-no-privileged-escape}

Tidak ada **jalan keluar berhak istimewa**. Pemeriksa tipe arsitektural
yang memvalidasi kode aplikasi juga memvalidasi `core.architecture.types`
serta modul-modul sebayanya `core.architecture.*`. Setiap pelanggaran bentuk
dalam modul ATS-V pustaka standar muncul melalui jalur diagnostik yang sama
dengan kode pengguna.

Tiga konsekuensi konkret:

1. **Kejujuran siklus hidup tingkat definisi.** Karena
   `core.architecture.types` mendefinisikan tipe dan fungsi pembantu data
   murni alih-alih mengklaim teorema mandiri atas badan bukti eksternal,
   modul ini mendeklarasikan `Lifecycle.Definition` (`[D]`) — sesuai dengan
   taksonomi CVE di mana definisi bersifat konstruktif dan dapat dieksekusi
   dengan verifikasi trivial.
2. **Konsistensi fondasi terhadap mount.** Deklarasi
   `Foundation.ZfcTwoInacc`-nya diperiksa terhadap modul rekan yang di-mount
   (`core.io`), yang juga menempati `ZfcTwoInacc`.
3. **Disiplin graf lintas-cog.** Modul-modul hilir di `core.architecture` —
   termasuk `anti_patterns`, `composition`, `corpus`, `phase`, `mtac`,
   `counterfactual`, `adjunction`, dan `yoneda` — me-mount
   `core.architecture.types` secara bersih tanpa siklus (`AP-003`) atau
   regresi siklus hidup (`AP-009`).

## 3. Mengapa aplikasi diri lebih dari sekadar estetika {#3-why-self-application-is-more-than-aesthetics}

Primitif yang dibutuhkan oleh ATS-V sendiri tetapi tidak dapat diekspresikan
dalam permukaannya sendiri akan menandakan kosakata yang tidak lengkap.
Aplikasi diri menguji bahwa primitif kanonik sudah memadai untuk
mendeskripsikan modul-modul ATS-V itu sendiri.

Tiga pemeriksaan konkret:

### 3.1 Pengujian: dapatkah ATS-V mengekspresikan karakter fondasionalnya sendiri? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` mendeklarasikan `Foundation.ZfcTwoInacc` dan
`MsfsStratum.LFnd`. Tidak diperlukan varian fondasi atau stratum kasus
khusus untuk memberi tipe pada modul-modul ATS-V itu sendiri.

### 3.2 Pengujian: dapatkah ATS-V mengekspresikan disiplin kapabilitasnya sendiri? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` mendefinisikan tipe data murni dan fungsi pembantu
total (`tier_tag`, `tier_compatible_with`, `lifecycle_rank`,
`stratum_is_admissible`, `foundation_directly_subsumed_by`, dan pin
kesahihan) tanpa mengekspos atau mensyaratkan kapabilitas ambien.
Mengabaikan `exposes` dan `requires` (secara baku menjadi daftar kosong
dengan penanda keberadaan yang tidak ditulis di `CapabilityFieldPresence`)
mengekspresikan hal ini secara langsung.

### 3.3 Pengujian: dapatkah ATS-V mengekspresikan aturan komposisinya sendiri? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` me-mount `core.io` dan di-mount oleh submodul
`core.architecture.*` lainnya. Graf komposisi asiklik standar, kompatibilitas
fondasi, dan aturan pengurutan siklus hidup memberi tipe pada relasi-relasi
ini tanpa pengecualian.

## 4. Menambatkan rekursi tanpa sirkularitas {#4-the-recursion-grounded-by-lifecycle-theorem}

Aplikasi diri akan menjadi sirkular jika kesahihan pemeriksa bergantung
pada eksekusi definisi Verum yang sedang diperiksa itu sendiri. Rekursi ini
ditambatkan oleh dua batas struktural:

1. **`Lifecycle.Definition` menghindari klaim bukti sirkular.**
   `core.architecture.types` mendeklarasikan `[D]` Definition alih-alih
   `[T]` Theorem referensial-diri yang tidak tertambat. Pin kesahihan data
   murninya (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`)
   merupakan fungsi total yang dapat diputuskan atas definisi-definisi tersebut.
2. **Basis pemeriksa tepercaya bersifat independen.** Tipe permukaan ATS-V
   berada di Verum (`core/architecture/*.vr`), sedangkan pengurai arsitektural,
   aljabar komposisi, dan pemeriksa anti-pola diimplementasikan dalam Rust di
   `crates/verum_kernel/src/arch*.rs`. Kernel Rust dapat diaudit secara
   independen, dan modul-modul Verum mencerminkan tipe-tipenya.

Oleh karena itu, rekursi ini merupakan *deskripsi diri* (modul permukaan
ATS-V membawa anotasi ATS-V yang valid dan diperiksa oleh kompilator)
alih-alih *bootstrapping* sirkular (kernel tidak bergantung pada cermin
Verum untuk memvalidasi dirinya sendiri).

## 5. Perspektif tujuh lapisan CVE {#5-the-cve-seven-layer-perspective}

Aplikasi diri adalah pertanyaan CVE-L6: *apakah kerangka kerja memenuhi
disiplin C-V-E ketika diterapkan pada dirinya sendiri?* Lihat
[CVE — higienitas artikulasi](./cve/articulation-hygiene.md) untuk aturan
pelarangan register L6.

Untuk `core.architecture.types` pada `[D]` Definition:

- **C (Konstruktif):** primitif dan pembantu data murni direalisasikan
  secara langsung sebagai tipe dan fungsi Verum.
- **V (Terverifikasi):** modul diperiksa oleh ATS-V selama kompilasi dan
  dikunci terhadap kernel Rust oleh pengujian penyelarasan.
- **E (Dapat Dieksekusi):** tipe dan fungsi pembantu data murni dikompilasi
  dan dieksekusi sebagai kode pustaka standar Verum biasa.

## 6. Catatan kronik audit {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` menelusuri setiap berkas `.vr` beranotasi di
seluruh proyek dan `core/`, membangun graf mount lintas-cog global,
menjalankan `check_all_anti_patterns` per cog, dan menulis
`target/audit-reports/arch-corpus.json`. Setiap entri cog di `cogs` membawa
skema yang dikeluarkan oleh `audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Laporan yang melingkupinya mencatat `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` jika dan hanya
jika `total_violation_count == 0`), `annotated_cog_count`,
`total_violation_count`, `violations_by_code`, dan `cogs`. Laporan korpus
memperlakukan `core.architecture.types` dengan skema dan pemeriksaan
pelanggaran yang persis sama seperti setiap cog beranotasi lainnya — tidak
ada penanda pengecualian khusus.

## 7. Cermin sisi kernel {#7-the-kernel-side-mirror}

Modul `core.architecture.*` di sisi Verum mencerminkan modul-modul Rust di
bawah `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`).
Rangkaian penyelarasan lintas-sisi di
`crates/verum_kernel/tests/k_arch_v_alignment.rs` memverifikasi daftar
varian, fungsi pembantu, entri ontologi kapabilitas, dan nama aksioma
pelepasan kernel di kedua sisi.

Sisi kernel adalah *basis tepercaya* yang melakukan pemeriksaan arsitektural;
sisi Verum adalah *permukaan aplikasi diri* yang tersedia bagi pustaka Verum
dan perkakas audit. Setiap penyimpangan antara keduanya akan muncul sebagai
kegagalan di `k_arch_v_alignment`.

## 8. Penutupan akhir {#8-the-final-closure}

Aplikasi diri menutup disiplin kerangka kerja: setiap cog beranotasi
mendeklarasikan `ModuleShape`-nya, kernel memeriksa bentuk tersebut terhadap
katalog anti-pola, dan pelanggaran muncul sebagai diagnostik berkode RFC
(`ATS-V-AP-NNN`). ATS-V menyertakan modul pustaka standarnya sendiri dalam
pemeriksaan tersebut alih-alih mengecualikannya.

## 9. Referensi silang {#9-cross-references}

- [Ikhtisar Architecture-as-Types](./index.md) — kerangka kerja yang
  diterapkan pada kode pengguna.
- [Delapan primitif arsitektural](./primitives/overview.md) — himpunan
  kanonik yang diuji oleh aplikasi diri.
- [CVE — higienitas artikulasi](./cve/articulation-hygiene.md) — disiplin
  pelarangan register L6 yang dipenuhi oleh aplikasi diri.
- [Protokol audit](./audit-protocol.md) — alur kerja audit dan laporan
  korpus.
