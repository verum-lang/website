---
sidebar_position: 13
title: regions — kalkulus wilayah Tofte-Talpin
description: Tipe data aljabar dan fungsi pemeriksaan pelolosan untuk memodelkan wilayah Tofte-Talpin, lingkungan masa hidup, dan himpunan wilayah.
status: unverified
status_detail: "Cincin 5 (domain). core-tests/security/regions masih berstatus unverified dalam inventaris kesesuaian; arena generasional runtime berada di core.mem.arena."
locale: "id"
canonicalId: "stdlib/security/regions"
canonicalSha256: "25e8b737b05c1dbe"
slug: "/id/docs/stdlib/security/regions"
---

# `core.security.regions` — kalkulus wilayah {#core-security-regions-region-calculus}

**Cincin 5 (`domain`) — Model kalkulus wilayah Tofte-Talpin aljabar**

## Apa sebenarnya modul ini? {#what-is-this-module-really}

Modul ini **bukan** pengalokasi wilayah runtime, dan **bukan** pula
lintasan kompilator otomatis. Ini adalah **perangkat aljabar** mandiri berisi
tipe data Verum biasa dan fungsi murni yang memungkinkan Anda *memodelkan*
masa hidup Tofte-Talpin, himpunan wilayah, lingkungan masa hidup, serta
pemeriksaan keabsahan pelolosan (escape-soundness) secara terprogram.

Pengalokasi bump-pointer runtime yang sesungguhnya berada di
**[`core.mem.arena`](/id/docs/stdlib/mem)** (`GenerationalArena`), dan
kumpulan arena per-permintaan milik Weft berada di
[`core.net.weft.arena_pool`](/id/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` adalah model aljabar pendampingnya
— berguna untuk analisis, pengujian, DSL, dan alat verifikasi kustom yang
menalar tentang himpunan wilayah sebagai nilai eksplisit.

### Dua hal yang sama-sama disebut "wilayah" {#two-things-that-both-get-called-regions}

| Konsep | Lokasi | Hakikat |
|---|---|---|
| **Arena generasional runtime** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Pengalokasi bump-pointer aktif dengan pembatalan massal O(1) melalui peningkatan generasi. Digunakan saat runtime. |
| **Model kalkulus wilayah** | `core.security.regions` (modul ini) | Aljabar Tofte-Talpin sebagai tipe data runtime biasa: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, dan `check_no_escape`. |

Jika Anda menulis kode aplikasi biasa dan menginginkan cakupan yang dialokasikan
arena, gunakan pengalokasi runtime di
[`core.mem.arena`](/id/docs/stdlib/mem) atau
[`arena_pool` Weft](/id/docs/stdlib/net/weft/overview).

Jika Anda membangun penganalisis statis, DSL, atau rangkaian pengujian yang memodelkan
nilai bertipe wilayah dan memeriksa kondisi pelolosan secara eksplisit, modul
ini menyediakan struktur data tersebut.

## Kalkulus Tofte-Talpin — penyegaran 30 detik {#tofte-talpin-calculus-30-second-refresher}

Dalam kalkulus wilayah, setiap alokasi ditandai dengan nama *wilayah*
dan referensi tidak boleh hidup lebih lama daripada wilayah yang memiliki targetnya.
Awalnya diperkenalkan oleh Tofte & Talpin (1997) untuk ML, kalkulus klasik
ini berpusat pada tiga konsep:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // wilayah ρ didealokasi di sini
```

1. **Masa hidup (lifetimes)** — nama simbolis untuk wilayah (`ρ`, `σ`, …).
2. **Himpunan wilayah (region sets)** — wilayah-wilayah yang menjadi tumpuan sebuah tipe.
3. **Pemeriksaan pelolosan (escape check)** — nilai yang dikembalikan yang tipenya bergantung pada wilayah `ρ`
   hanya valid apabila lingkungan pemanggil mencakup `ρ`.

`core.security.regions` merepresentasikan setiap konsep tersebut sebagai tipe
Verum biasa. Verum sendiri **tidak** mengekspos sintaks `letregion` atau
lintasan wilayah `@lifetime` yang ditegakkan kompilator; pemanggilan ke `check_no_escape`
merupakan pemanggilan pustaka eksplisit yang dilakukan oleh kode analisis Anda.

---

## API {#api}

Keempat tipe rekaman (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, dan
`LifetimeType`) menjaga agar medan mereka bersifat privat bagi `core.security.regions`.
Kode eksternal membangun dan memanipulasinya secara eksklusif melalui
fungsi yang diekspor di bawah ini, dan memeriksa hasil pelolosan dengan pencocokan
pola pada `EscapeVerdict`.

### Masa hidup dan himpunan wilayah {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Wilayah abstrak — masa hidup bernama (medan `name` bersifat privat).
public type Lifetime is { name: Text };

/// Membangun masa hidup dari namanya.
public fn region(name: Text) -> Lifetime;

/// Himpunan wilayah yang didukung oleh List<Lifetime> (medan `regions` bersifat privat).
/// Union dan env-push menjaga urutan penyisipan dan mendeduplikasi berdasarkan nama.
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Lingkungan masa hidup — "wilayah mana yang sedang berada dalam cakupan" {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Memasukkan wilayah baru ke dalam cakupan — memodelkan masuk ke cakupan wilayah.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Nilai bertipe masa hidup {#lifetime-typed-values}

```verum
/// Tipe yang dipasangkan dengan himpunan wilayah yang menjadi tumpuannya.
/// `payload` adalah representasi yang dapat dicetak ("List<Int>", "Tree"),
/// disimpan sebagai Text agar model tetap agnostik terhadap sistem tipe yang dianalisis.
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Pemeriksaan pelolosan — gerbang keabsahan {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// Mengembalikan Ok jika dan hanya jika setiap wilayah yang menjadi tumpuan tipe berada dalam
/// lingkungan pemanggil. Escape melaporkan wilayah yang melanggar beserta
/// tipe yang akan membawanya keluar dari cakupan.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## Contoh cepat — memodelkan pemeriksaan pelolosan {#quick-example-modelling-an-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

fn main() {
    // Lingkungan pemanggil berisi wilayah ρ dan σ.
    let env = region_env([
        region("ρ"),
        region("σ"),
    ]);

    // Nilai yang dikembalikan bergantung pada wilayah τ — yang TIDAK
    // ada di lingkungan pemanggil.
    let returned = region_type(
        "List<Int>",
        region_set([region("τ")]),
    );

    match check_no_escape(returned, env) {
        EscapeVerdict.Ok =>
            print("safe: no escape"),
        EscapeVerdict.Escape { region: _, returned_type: t } =>
            print(f"ERROR: {t} would carry an out-of-scope region"),
    }
}
// → ERROR: List<Int> would carry an out-of-scope region
```

Gabungkan `region_env_push` dengan `region_set_union` untuk memodelkan masuk
dan keluarnya cakupan bersarang, atau hitung himpunan wilayah dari tipe produk
sebagai gabungan himpunan wilayah komponennya.

---

## Kapan saya menggunakan ini secara langsung? {#when-do-i-use-this-directly}

Kode aplikasi jarang memanggil `core.security.regions` secara langsung.
Penggunaan langsung yang tepat meliputi:

- **Menulis alat analisis atau verifikasi** yang memodelkan pelolosan
  wilayah — hitung nilai `LifetimeType` dan kueri `check_no_escape`.
- **Mengimplementasikan DSL** yang melacak cakupan wilayah abstrak di
  ruang pengguna.
- **Pekerjaan edukasi atau metode formal** — bereksperimen dengan
  predikat pelolosan Tofte-Talpin di Verum.

Untuk alokasi bercakupan berbasis arena sehari-hari, gunakan
[`core.mem.arena`](/id/docs/stdlib/mem) (`GenerationalArena`) atau
[`core.net.weft.arena_pool`](/id/docs/stdlib/net/weft/overview)
(`ArenaPool`).

---

## Hubungan dengan CBGR dan arena memori {#relationship-to-cbgr-and-memory-arenas}

Disiplin keamanan memori aktif milik Verum adalah tiga tingkat referensi CBGR
ditambah arena generasional runtime — terpisah dari modul aljabar ini:

| Mekanisme | Biaya per-deref | Jaminan |
|---|---|---|
| [CBGR](/id/docs/language/cbgr) bawaan (`&T`) | Anggaran desain < 15 ns (biasanya 1–2 ns) | Keamanan generasi+epoch runtime di berbagai masa hidup sembarang |
| `&checked T` yang dipromosikan | 0 ns | Ketidaklolosan waktu-kompilasi dibuktikan oleh analisis pelolosan (escape analysis) |
| `&unsafe T` mentah | 0 ns | Keamanan dijamin pemanggil; pintu keluar darurat eksplisit |
| `core.mem.arena.GenerationalArena` | Reset massal O(1) | Arena bump-pointer terperiksa generasi saat runtime |
| `core.security.regions` (modul ini) | Pemanggilan eksplisit | Model data Tofte-Talpin tingkat pustaka; tidak ditegakkan secara implisit oleh kompilator |

Token masa hidup seperti `'a` diurai dalam tanda tangan fungsi untuk
keterbacaan atau migrasi, tetapi dibuang oleh kompilator dan tidak
memicu pemeriksaan wilayah. Jangan mengandalkan sintaks masa hidup atau
tipe `core.security.regions` untuk mencegah referensi menggantung dengan sendirinya —
andalkan `&T`, `&checked T`, dan arena generasional.

---

## Sudut pandang keamanan — mengapa wilayah berada di `core.security` {#security-angle-why-regions-live-in-core-security}

Arena bercakupan dan penalaran pelolosan mengatasi kelas kebocoran
penggunaan ulang memori yang berulang:

1. **Pembersihan lokal-cakupan.** Mereset `GenerationalArena` per-permintaan
   memajukan generasinya sehingga handle yang usang gagal pada pemeriksaan
   generasi alih-alih membaca memori milik permintaan lain.
2. **Pemodelan pelolosan eksplisit.** Alat yang dibangun di atas `core.security.regions`
   dapat memeriksa apakah nilai yang ditandai dengan wilayah bercakupan permintaan akan
   melintas ke lingkungan yang berumur lebih panjang sebelum mengizinkan alirannya.
3. **Pemisahan urusan yang jelas.** Arena runtime melakukan alokasi
   dan pembatalan; `core.security.regions` menyediakan predikat pelolosan
   abstrak bersama [`core.security.labels`](/id/docs/stdlib/security/labels).

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/regions.vr` | Model aljabar Tofte-Talpin (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Modul terkait {#related-modules}

- [`core.mem.arena`](/id/docs/stdlib/mem) — pengalokasi bump-pointer
  runtime (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/id/docs/stdlib/net/weft/overview) — kumpulan arena
  per-permintaan di atas `GenerationalArena`.
- [`labels`](/id/docs/stdlib/security/labels) — tag klasifikasi runtime
  dan perbandingan aliran eksplisit, terpisah dari wilayah memori.
- [`language/cbgr`](/id/docs/language/cbgr) — model keamanan referensi
  tiga tingkat.

## Referensi {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — makalah
  asli.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based
  memory management in Cyclone" (2002) — sistem wilayah Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on
  region-based memory management" (2004).
