---
sidebar_position: 14
title: "capabilities — pembatasan izin dan batasannya"
description: "Pembatasan izin waktu eksekusi melalui core.security.permission, pembatasan kapabilitas tingkat nilai, batas anotasi klasifikasi kompilator, dan pemisahannya dari label waktu eksekusi."
status: partial
status_detail: "Cincin 5 (domain). core-tests/security/permission lulus di bawah interpreter; pembatasan kapabilitas tingkat nilai dan anotasi klasifikasi kompilator beroperasi sebagai mekanisme yang terpisah, dan kesetaraan AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/id/docs/stdlib/security/capabilities"
---

# Kapabilitas, pembatasan izin, dan batas klasifikasi {#capabilities-permission-gating-and-classification-boundaries}

**Cincin 5 (`domain`) — Pembatasan izin waktu eksekusi `core.security.permission` dan batas kapabilitas tingkat bahasa**

Verum memisahkan empat mekanisme yang kerap dicampuradukkan dalam tinjauan
keamanan. Mengetahui mekanisme mana yang menegakkan apa mencegah ketergantungan
yang keliru pada anotasi yang tidak didukung:

| Mekanisme | Modul / Sintaksis | Apa yang sebenarnya dilakukannya |
|---|---|---|
| **Router izin waktu eksekusi** | `core.security.permission` | Merutekan pemeriksaan izin waktu eksekusi eksplisit `(PermissionScope, target_id)` melalui `PermissionRouter` host/interpreter dengan keputusan ter-tembolok dan penghitung telemetri |
| **Pembatasan kapabilitas tingkat nilai** | `T with [Read, Write]` | Mempersempit (attenuate) operasi yang diizinkan pada suatu nilai pada tingkat tipe (tidak pernah memberikan otoritas baru) |
| **Tag klasifikasi waktu eksekusi** | `core.security.labels` | Membawa nilai `Label` waktu eksekusi dan perbandingan eksplisit `flows_to` / `join` |
| **Anotasi klasifikasi kompilator** | `@classification`, `@declassify` | Pemeriksaan deklarasi statis dan batas konteks di bawah `mls_level` yang dinaikkan; terpisah dari label waktu eksekusi |

:::warning{title="Tidak ada modul core.security.capabilities atau kontrak @cap(...)"}
`core.security.capabilities` **bukan** modul pustaka standar, dan
`@cap(...)` **bukan** atribut otorisasi bawaan. Atribut yang tidak dikenali
dapat terkompilasi dengan peringatan tanpa menegakkan kebijakan apa pun.
Periksa [registri atribut](/id/docs/reference/attribute-registry) untuk
atribut yang dikenali, dan gunakan `core.security.permission` untuk pemeriksaan
izin waktu eksekusi.
:::

---

## `core.security.permission` — router izin waktu eksekusi {#core-security-permission-runtime-permission-router}

`core.security.permission` mengekspos jembatan pustaka standar menuju
`PermissionRouter` waktu eksekusi. Operasi sistem yang dibatasi — syscall
mentah, akses sistem berkas, bind/connect jaringan, kendali proses, operasi
memori mentah, pemanggilan host-RNG/HSM kriptografis, serta jam berhak
istimewa — merutekan pasangan `(scope, target_id)` melalui router ini sebelum
dieksekusi. Keputusan `Deny` memutus operasi menjadi galat `PermissionDenied`
yang terstruktur.

### Mulai cepat — membatasi operasi sistem berkas dan jaringan {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Membungkus operasi konkret di balik pembantu yang mengembalikan `Result`:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Cakupan (scope) mempartisi ruang nama pengenal target sehingga keputusan pada
satu ruang nama tidak dapat beralias atau meracuni ruang nama lain (misalnya,
`(PermissionScope.Syscall, 99)` dan `(PermissionScope.FileSystem, 99)` menempati
kunci tembolok yang berbeda).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Varian | Tag kawat | Konvensi `target_id` lazim |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Nomor syscall platform |
| `PermissionScope.FileSystem` | `1_u32` | Hash stabil dari jalur terselesaikan (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Hash stabil dari `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Jenis operasi proses / sinyal |
| `PermissionScope.Memory` | `4_u32` | Jenis wilayah memori mentah atau kelas ukuran |
| `PermissionScope.Cryptography` | `5_u32` | Algoritme kriptografis atau tag host-RNG / HSM |
| `PermissionScope.Time` | `6_u32` | Pengenal jam berhak istimewa (mis. `clock_settime`) |

Metode pada `PermissionScope`:

- `name(self) -> Text` — mengembalikan nama varian stabil (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — memetakan cakupan ke tag kawat `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — pemetaan balik; mengembalikan `Maybe.None` untuk tag tak dikenal.

### `PermissionDecision` dan `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` menjaga bidang `scope`, `target_id`, dan `policy`-nya tetap privat; pemanggil memformat penolakan melalui `.message(self) -> Text`.

| Tipe | Metode | Tanda tangan | Perilaku |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` untuk `Allow`, `false` untuk `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` untuk `Deny`, `false` untuk `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Mengonstruksi penolakan dengan `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Mengonstruksi penolakan yang mengatribusikan aturan kebijakan bernama |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Memformat `"permission denied: <Scope>(<target_id>)"` ditambah atribusi aturan bila ada |

### Pemeriksaan perutean dan pembantu ID target {#routing-checks-and-target-id-helpers}

| Fungsi | Tanda tangan | Tujuan |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Gerbang izin kompatibel-`?` yang idiomatis |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Hasil `Allow` / `Deny` bertipe tanpa mengonstruksi `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Pemeriksaan cepat boolean saat konteks galat tidak diperlukan |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | `@intrinsic("permission_check_wire")` tingkat rendah yang mengembalikan `0_u32` (Allow) atau `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Hash FNV-1a 64-bit non-kriptografis deterministik dari string jalur |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Hash FNV-1a 64-bit bebas-alokasi dari `"host:port"` |

### Observabilitas router — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` membaca lima penghitung waktu eksekusi dari router tanpa
melakukan alokasi, memungkinkan pengujian dan audit produksi memverifikasi
perilaku tembolok dan memastikan apakah kebijakan host telah dijalankan.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 basis poin
    stats.observed_active_policy()
}
```

`PermissionStats` menjaga kelima bidang penghitungnya tetap privat; pemanggil eksternal memeriksanya melalui `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()`, atau `permission_stats_read_wire(0..=4)` mentah:

| Item | Tanda tangan | Catatan |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Mengambil cuplikan kelima penghitung router (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) ke dalam `PermissionStats` yang buram (opaque) |
| `permission_clear_stats` | `fn()` | Mereset kelima penghitung menjadi nol sembari mempertahankan tembolok keputusan `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Mengembalikan `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Rasio hit tembolok dalam basis poin (`0..=10000`; mengembalikan `0` saat `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true` ketika `policy_invocations > 0` atau `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Pemilih penghitung `@intrinsic` tingkat rendah (`0..=4`; di luar jangkauan mengembalikan `0`) dan reset |

### Semantik dan jebakan {#semantics-and-pitfalls}

- **Router bawaan mengizinkan semua.** Kecuali penyemat (embedder) atau
  runtime host memasang kebijakan eksplisit, `check_permission` mengembalikan
  `Result.Ok(())`. Jangan berasumsi `check_permission` menolak operasi tanpa
  mengonfigurasi kebijakan host.
- **Penembolokan jalur hangat.** Pemeriksaan berulang untuk `(scope, target_id)`
  yang sama mengenai tembolok cepat satu-entri atau peta pendukung. Memanggil
  `permission_clear_stats()` hanya mereset penghitung; keputusan ter-tembolok
  tetap aktif.
- **Hash target non-kriptografis.** `stable_path_id` dan `stable_address_id`
  menggunakan FNV-1a 64-bit untuk kunci tembolok deterministik yang cepat.
  Normalkan jalur (menyelesaikan `.`, `..`, dan symlink) sebelum melakukan hash
  agar jalur yang setara memetakan ke `target_id` yang sama.

---

## Pembatasan kapabilitas pada nilai {#capability-restrictions-on-values}

Bahasa ini menyediakan bentuk tipe terpisah yang dibatasi kapabilitas,
`T with [Read, Write]`, yang mendeskripsikan pembatasan pada suatu nilai yang
sudah ada alih-alih memberikan otoritas kepada sebuah fungsi. Lihat
[atenuasi kapabilitas](/id/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
dan [tipe yang dibatasi kapabilitas](/id/docs/language/types#capability-restricted-types).

Pembatasan kapabilitas tingkat nilai tidak mengautentikasi pengguna ataupun
menurunkan izin dari label keamanan waktu eksekusi. Kode aplikasi harus
memvalidasi kredensial dan menegakkan kebijakan otorisasi secara eksplisit
sebelum mengeksekusi operasi berhak istimewa.

## Label waktu eksekusi dan deklasifikasi {#runtime-labels-and-declassification}

[`core.security.labels`](/id/docs/stdlib/security/labels) menyediakan tag
klasifikasi waktu eksekusi. Sebuah `Labeled<T>` menyimpan field `Label` waktu
eksekusi alih-alih parameter label tingkat-tipe, dan tidak mengekspor ekstraktor
`declassify` ataupun hook audit otomatis. Callback `combine`-nya menerima nilai
mentah dan tidak dibatasi dari mencatat atau mengekspor nilai tersebut; tinjau
efek samping callback secara langsung.

## Anotasi klasifikasi kompilator {#compiler-classification-annotations}

Penanganan kompilator untuk `@classification` dan `@declassify` terpisah baik
dari `core.security.permission` maupun tag `Labeled<T>` waktu eksekusi. Pada
penelusur aliran-turun klasifikasi, `@declassify` pada sebuah fungsi menyebabkan
badan fungsi tersebut dilewati; hal itu tidak membuka `Labeled<T>`, tidak
mensyaratkan pemeriksaan izin waktu eksekusi, dan tidak membuktikan bahwa
pelepasan data aman.

Alur kompilasi biasa menegakkan pemeriksaan deklarasi dan batas konteks di
bawah `mls_level` yang dinaikkan. Penelusur klasifikasi-panggilan tidak
terintegrasi ke dalam alur tersebut, dan file pendamping (sidecar)
klasifikasinya tidak menyediakan pelacakan leksikal atau tanda-tangan terimpor.
Lolos pemeriksaan deklarasi karenanya tidak membuktikan non-interferensi maupun
mencegah setiap pengungkapan antarprosedur.

Pembaca dan penelusur anotasi berada di
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
dan
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Perlakukan perutean izin waktu eksekusi (`core.security.permission`), tipe
kapabilitas tingkat nilai, perbandingan `Label` waktu eksekusi, dan anotasi
klasifikasi kompilator sebagai mekanisme yang terpisah selama tinjauan keamanan.

## Lihat juga {#see-also}

- [`core.security.labels`](/id/docs/stdlib/security/labels) — tag klasifikasi waktu eksekusi, `flows_to`, dan `join`
- [`core.security.regions`](/id/docs/stdlib/security/regions) — model kalkulus wilayah Tofte-Talpin
- [Panduan keamanan](/id/docs/guides/security) — praktik keamanan aplikasi
- [Tipe yang dibatasi kapabilitas](/id/docs/language/types#capability-restricted-types) — sintaksis tipe tingkat nilai `T with [...]`
- [Registri atribut](/id/docs/reference/attribute-registry) — atribut kompilator yang dikenali
