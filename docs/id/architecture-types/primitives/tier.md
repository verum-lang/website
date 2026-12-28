---
sidebar_position: 7
title: "Tier — penempatan eksekusi"
description: "Primitif Tier: di mana kode sebuah cog dijalankan (Interp, Aot, Gpu, Check, MultiTier). Ketidakcocokan tingkat tanpa jembatan eksplisit memicu AP-004."
slug: "/id/docs/architecture-types/primitives/tier"
locale: "id"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — penempatan eksekusi {#tier-execution-placement}

Sebuah **tier** (tingkat) dalam ATS-V adalah penempatan eksekusi kode
suatu cog: di mana runtime benar-benar menjalankan bytecode-nya? Model
eksekusi Verum membawa beberapa tingkat yang berbagi bytecode VBC
sebagai IR kanonik sementara berbeda dalam kompilasi dan pengiriman
(dispatch):

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Lima varian:

- **Interp** — interpreter Tingkat 0. Startup instan, tanpa kompilasi.
- **Aot** — biner native ahead-of-time Tingkat 1 melalui LLVM.
- **Gpu** — kompilasi yang ditargetkan ke GPU melalui backend penurunan GPU.
- **Check** — hanya pemeriksaan tipe dan analisis statis; tidak ada kode
  yang dapat dieksekusi yang dihasilkan.
- **MultiTier(...)** — kode yang menargetkan beberapa tingkat yang
  tercantum secara bersamaan.

Sebuah cog mendeklarasikan tingkatnya melalui `@arch_module(at_tier: Tier.Aot)`.
Komposisi tingkat yang tidak kompatibel dan panggilan lintas-tingkat memicu
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Penyelarasan lintas sisi"}
Varian hanya-pemeriksaan dieja `Tier.Check` baik di
`core.architecture.types.Tier` maupun `verum_kernel::arch::Tier::Check`,
serta diurai oleh `verum_kernel::arch_parse::parse_tier`. Nama varian yang tidak
dikenali gagal saat penguraian dengan `ArchParseError.UnknownVariant`.
Lihat [uji kunci lintas sisi](../cross-side-pin.md) untuk disiplin
penyelarasannya.
:::

## 1. Lanskap tingkat eksekusi {#1-the-execution-tier-landscape}

Jalur runtime Verum berbagi bytecode VBC sebagai representasi antara
(intermediate representation) kanonik:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

Representasi bytecode digunakan bersama sementara pengiriman, latensi
startup, dan karakteristik runtime berbeda menurut backend. Lihat
[Tingkat dan Profil Runtime](../../architecture/runtime-tiers.md) untuk
batas eksekusi backend saat ini dan kesenjangan paritas interpreter/AOT
yang diketahui.

## 2. `Tier.Interp` — interpreter {#2-tier-interp-the-interpreter}

Interpreter Tingkat 0 mengeksekusi bytecode VBC secara langsung:

- **Startup:** seketika, tanpa langkah kompilasi LLVM.
- **Kecepatan kondisi tunak:** throughput interpreter, cocok untuk kerja
  interaktif.
- **Kasus penggunaan:** iterasi pengembangan, REPL, skrip, dan siklus
  umpan balik cepat.

Cog yang dideklarasikan `Tier.Interp` mengomunikasikan eksekusi
interpretatif sebagai penempatan arsitekturalnya.

## 3. `Tier.Aot` — kompilator AOT {#3-tier-aot-the-aot-compiler}

Jalur Tingkat 1 menurunkan bytecode VBC menjadi LLVM IR dan menghasilkan
biner native:

- **Startup:** kompilasi LLVM ahead-of-time, diamortisasi oleh build
  inkremental.
- **Kecepatan kondisi tunak:** target paritas C native (patokan 1×).
- **Kasus penggunaan:** biner produksi, layanan berdurasi panjang, dan
  kode yang sensitif terhadap kinerja.

Cog tanpa anotasi secara bawaan bernilai `Tier.MultiTier([Tier.Interp, Tier.Aot])`
(sesuai dengan `shape_default_for_unannotated()`), sedangkan modul produksi
yang tidak boleh pernah jatuh kembali ke eksekusi interpretatif mengunci
`Tier.Aot` secara eksplisit. Runtime AOT harus mematuhi
[kontrak tanpa libc](/id/docs/architecture/no-libc-architecture):
syscall langsung di Linux/FreeBSD, `libSystem` di macOS, `kernel32`/`ntdll`
di Windows, dan fasilitas bare-metal pada target tertanam (embedded).
Memilih `Tier.Aot` tidak membuktikan kesesuaian dengan sendirinya:
kesenjangan runtime dan linker masih ada, dan artefak yang dihasilkan
tetap perlu diinspeksi.

## 4. `Tier.Gpu` — penurunan (lowering) GPU {#4-tier-gpu-gpu-lowering}

Tingkat GPU menetapkan kompilasi dan eksekusi yang ditargetkan ke GPU:

- **Startup:** waktu kompilasi backend GPU.
- **Kondisi tunak:** eksekusi paralel, tervektorisasi, dan native GPU.
- **Kasus penggunaan:** operasi tensor, simulasi paralel, dan beban
  kerja paralel-data.

Tingkat GPU mendukung sebagian subset operasi VBC. Di interpreter
Tingkat 0, `GpuSubOpcode::Launch` dan `GpuSubOpcode::LaunchCooperative`
berperan sebagai rintisan (stub) fallback CPU yang mengembalikan `0`,
`GpuSubOpcode::LaunchMultiDevice` menjalankan simulator thread CPU, dan
sub-opcode GPU yang tidak dikenal mengembalikan `NotImplemented`; beban
kerja GPU native dikompilasi melalui jalur backend AOT/GPU
(`verum run --aot --gpu` atau `verum build`).

## 5. `Tier.Check` — hanya interpretasi-abstrak {#5-tier-check-abstract-interpretation-only}

Tingkat Check memeriksa cog secara statis tanpa menghasilkan kode yang
dapat dieksekusi. Digunakan untuk:

- Cog spesifikasi yang perannya adalah mendokumentasikan suatu antarmuka
  atau teori.
- Cog rintisan (stub) yang menunggu implementasi runtime.
- Perancah verifikasi statis yang tidak pernah dijalankan saat runtime.

Cog `Tier.Check` dapat diterima pada waktu pemeriksaan dan audit tetapi
tidak menghasilkan artefak runtime. Karena `tier_compatible_with(Tier.Check, other)`
mengembalikan `false` untuk setiap tingkat yang dapat dieksekusi
(`Interp`, `Aot`, `Gpu`), mengomposisikan cog `Tier.Check` dengan cog
yang dapat dieksekusi memicu `AP-004`.

## 6. `Tier.MultiTier([...])` — target multi-tingkat {#6-tier-multitier-multi-tier-targets}

Sebuah cog yang secara sah menargetkan beberapa tingkat — misalnya,
pustaka matematika yang digunakan baik di Tingkat 0 (untuk evaluasi REPL)
maupun Tingkat 1 (untuk produksi) — mendeklarasikan
`Tier.MultiTier([Tier.Interp, Tier.Aot])`.

Di bawah `tier_compatible_with` (dan
`verum_kernel::arch::Tier::compatible_with` pada kernel),
cog `MultiTier` berkomposisi secara langsung dengan cog mana pun yang
tingkatnya muncul dalam daftar yang diizinkan tanpa memicu `AP-004`.
Ketika dua shape `MultiTier` berkomposisi di bawah `A ⊗ B`, daftar tingkat
yang diizinkan keduanya saling beririsan.

## 7. Pemeriksaan pencampuran tingkat {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`) aktif ketika sebuah cog pada
tingkat `T1` bergantung pada atau berkomposisi dengan cog pada tingkat
`T2` yang tidak kompatibel (yaitu `!tier_compatible_with(T1, T2)`):

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // triggers AP-004 when repl_helpers is Tier.Interp
}
```

Ketika `AP-004` aktif, selesaikan ketidakcocokan tersebut dengan:

1. Menghapus dependensi lintas-tingkat (kode produksi seharusnya tidak
   bergantung pada pembantu khusus interpreter).
2. Mempromosikan cog yang dipanggil ke `Tier.MultiTier([Tier.Interp, Tier.Aot])`
   ketika kedua tingkat benar-benar didukung.
3. Mendokumentasikan batas jembatan eksplisit dengan `@bridge_tier(...)`
   (lihat §8 di bawah mengenai keterhubungan kompilator saat ini).

## 8. Atribut `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Ketika batas lintas-tingkat memang disengaja, Verum mengenali atribut
bertipe `@bridge_tier(from: ..., to: ...)`:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

Pengurai atribut (`verum_kernel::arch_parse::parse_bridge_tier`)
memvalidasi kedua argumen bernama yang diwajibkan (`from` dan `to`)
terhadap `Tier` dan menghasilkan nilai `verum_kernel::arch::BridgeTier`
(saat ini dijalankan dalam pengujian unit kernel dan belum memiliki
pemanggil di kompilator atau CLI).

:::caution{title="Batasan saat ini"}
`parse_bridge_tier` belum dihubungkan ke kompilator atau penggerak CLI,
kompilator tidak secara otomatis mensintesis thunk transisi runtime
AOT-ke-interpreter di titik pemanggilan, dan `check_tier_mixing` memeriksa
`verum_kernel::arch::Tier::compatible_with` atas shape modul yang
dideklarasikan serta `callee_tiers` rekan yang terselesaikan tanpa
memeriksa `@bridge_tier(...)`. Untuk kode yang dibagi di antara build
interpreter dan native, utamakan
`Tier.MultiTier([Tier.Interp, Tier.Aot])`.
:::

## 9. Interaksi Tier dan Lifecycle CVE {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` tidak menghasilkan kode yang dapat dieksekusi, sedangkan
`Lifecycle.Theorem(...)` berkomitmen pada penutupan CVE+ penuh di ketiga
sumbu — Konstruktif (`C`), Dapat Diverifikasi (`V`), dan Dapat Dieksekusi (`E`).

Dua pemeriksaan independen menegakkan batas ini:

- **`AP-004 TierMixing`:** `Tier.Check` tidak kompatibel dengan `Tier.Interp`,
  `Tier.Aot`, dan `Tier.Gpu`, mencegah modul spesifikasi hanya-periksa
  memasuki komposisi yang dapat dieksekusi secara diam-diam.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):** setiap cog
  yang mendeklarasikan `Lifecycle.Theorem(...)` harus menyuplai ketiga
  sumbu CVE (`constructive`, `verifiable_strategy`, dan `executable`)
  terlepas dari flag `strict`.

Oleh karena itu, modul spesifikasi hanya-periksa tanpa artefak yang
dapat dieksekusi menggunakan `Lifecycle.Definition` atau
`Lifecycle.Postulate(...)`:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Ortogonalitas Tier dan Foundation {#10-tier-and-foundation-orthogonality}

Tier dan [Foundation](./foundation.md) bersifat ortogonal — setiap
kombinasi dapat diterima:

| Foundation | Tier | Penggunaan umum |
|------------|------|-----------------|
| ZfcTwoInacc | Aot | Kode produksi |
| ZfcTwoInacc | Interp | Skrip pengembangan |
| Hott | Check | Riset khusus teorema |
| Cic | Aot | Kode produksi terverifikasi |
| Cubical | Interp | REPL evaluator kubikal |

Tabel kompatibilitas untuk Foundation dan Tier bersifat independen. Cog
pada `(Foundation.Hott, Tier.Aot)` tunduk pada pembatasan ekstraksi AOT
HoTT (fragmen konstruktif mendukung ekstraksi). Kontrak tanpa-libc
runtime AOT yang dihasilkan merupakan persyaratan implementasi dan
artefak tambahan; pemeriksaan tipe saja tidak membuktikan bahwa keluaran
yang ditautkan memenuhinya.

## 11. Referensi silang {#11-cross-references}

- [Primitif Stratum](./stratum.md) — stratum keterterimaan logis yang
  ditegakkan oleh `AP-011 AbsoluteBoundaryAttempt` (dan
  `CorpusInvariant.NoLAbsClaim`).
- [Primitif Lifecycle](./lifecycle.md) — taksonomi 7 simbol CVE yang
  berinteraksi dengan Tier.
- [Primitif Foundation](./foundation.md) — profil meta-teoretis yang
  ortogonal terhadap Tier.
- [Anti-pola AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Arsitektur → tingkat runtime](../../architecture/runtime-tiers.md)
  — detail tingkat implementasi untuk setiap tingkat.
- [Arsitektur → bytecode VBC](../../architecture/vbc-bytecode.md)
  — IR bersama.
