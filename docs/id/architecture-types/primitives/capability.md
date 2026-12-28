---
sidebar_position: 2
title: "Capability — kemungkinan kelas satu"
description: "Primitif Capability: setiap izin arsitektural adalah sebuah nilai, terkonservasi di seluruh komposisi, dan ortogonal terhadap sistem konteks."
slug: "/id/docs/architecture-types/primitives/capability"
locale: "id"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — kemungkinan kelas satu {#capability-first-class-possibility}

Sebuah **capability** adalah izin arsitektural kelas satu: sebuah nilai
bertipe `Capability`, yang dideklarasikan secara eksplisit, terkonservasi
di seluruh komposisi cog, dan diperiksa pada waktu kompilasi. Capability
menjawab pertanyaan *"apa yang boleh dilakukan cog ini?"* — bukan
*"penyedia mana yang harus dihubungkan pada waktu jalan"* (itu adalah
[sistem konteks](../../language/context-system.md)) dan bukan
*"properti komputasional apa yang dibawa oleh badan fungsi"* (itu adalah
[properti komputasional](../../language/functions.md#purity-and-computational-properties)).

Ortogonalitas ketiga sumbu ini didokumentasikan dalam
[Tiga sumbu ortogonal](../orthogonality.md). Halaman ini berfokus pada
primitif Capability itu sendiri.

## 1. Tipe capability {#1-the-capability-type}

```verum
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
```

Sembilan varian mencakup seluruh permukaan izin arsitektural.
Setiap varian membawa muatan yang cukup sehingga auditor dapat membedakan
dua capability dari jenis yang sama — `Read(File("./config"))` berbeda
dari `Read(File("./users"))`.

Tipe varian pendukung mendeskripsikan *target* dari setiap
capability:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (library_name, symbol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // durasi tenggat dalam milidetik

public type ExpirationPolicy is
    | AtUnixTime(Int)        // detik epoch Unix
    | AfterDuration(Int)     // durasi dalam milidetik
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

Ke-12 varian `NetProtocol` mencakup himpunan protokol kabel kanonik yang
dilacak ATS-V pada lapisan arsitektural. Keluarga HTTP membedakan `Http`
(HTTP/1.x) dari `Http2` dan `Http3` karena pemeriksaan audit terhadap
konfigurasi yang diterapkan berbeda — `Http2` membawa permukaan kerentanan
Rapid-Reset CVE-2023-44487, `Http3` memperkenalkan pertimbangan transpor
QUIC, dan `Http` (1.x) memiliki profil operasionalnya sendiri. Varian
`WebSocket`, `Mqtt`, dan `Amqp` mencakup protokol bergaya antrean pesan
dua arah di mana semantik arahnya biasanya `Bidirectional`.

## 2. Dua slot — `exposes` vs `requires` {#2-the-two-slots-exposes-vs-requires}

`Shape` sebuah cog membawa dua batasan yang ditulis secara independen:

- **`requires`** membatasi capability yang dibutuhkan komponen. Kompilator
  membandingkan penggunaan badan yang diinferensikan dengan batasan ini.
  Penggunaan yang dikenali di luar persyaratan eksplisit merupakan
  `AP-001 CapabilityEscalation`.
- **`exposes`** mendeskripsikan capability yang ditawarkan kepada komponen
  lain untuk komposisi. Slot ini tidak memberikan izin tambahan pada badan
  fungsi, dan inferensi penggunaan badan saja tidak memverifikasi
  permukaan yang ditawarkan ini.

Bidang yang dihilangkan tidak memaksakan batasan pada permukaan tersebut.
Daftar kosong yang eksplisit membatasinya menjadi kosong. Metadata seperti
`foundation` atau `lifecycle` tidak menyiratkan `requires: []`. Deklarasi
capability tidak memasang penyedia konteks waktu jalan; itulah peran
`provide` dan `using` dalam
[sistem konteks](../../language/context-system.md).

## 3. Konservasi capability di seluruh komposisi {#3-capability-conservation-across-composition}

Pemeriksaan komposisi struktural membandingkan persyaratan konsumen dengan
capability yang diekspos oleh penyedia. Hal ini memeriksa nilai-nilai
arsitektural yang diberikan; hal ini sendiri tidak membuktikan bahwa
implementasi menghasilkan capability tersebut, bahwa penyedia waktu jalan
telah terpasang, atau bahwa mengganti komponen mempertahankan perilaku
dan kepemilikan sumber daya.

Inferensi capability kompilator secara terpisah mempropagasi fakta melalui
pemanggilan yang terselesaikan. Membuat fungsi pembantu menjadi privat
tidak menghapus capability yang dibutuhkannya. Pemanggilan yang belum
terselesaikan dan baris terbuka tetap terlihat dalam kueri, dan
ketiadaannya tidak dapat disimpulkan dari graf yang tidak lengkap. Klaim
korespondensi implementasi yang sahih juga memerlukan bukti untuk kode,
konfigurasi, dan kontrak batas yang dipilih.

## 4. Konstruktor ergonomis {#4-ergonomic-constructors}

Dalam kode Verum yang menyusun nilai `Capability`, `Boundary`, atau
`ModuleShape` secara terprogram (misalnya pembantu audit sisi Verum,
fiksatur pengujian, atau pembangun shape), menulis
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`
berulang kali terasa bertele-tele. Pustaka standar menyertakan tiga belas
**pembangun capability ergonomis** dan dua **pembangun `ExpirationPolicy`**
di [`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
yang langsung mengembalikan varian `Capability` kanonik.

:::note{title="Sintaks atribut vs pembangun pustaka"}
Dalam atribut `@arch_module(requires: [...], exposes: [...])`,
pengurai kernel (`verum_kernel::arch_parse::parse_capability`)
menguraikan **bentuk konstruktor kanonik `Capability.<Variant>(...)`**
secara langsung dari AST. Gunakan konstruktor kanonik di dalam anotasi
`@arch_module(...)`, dan gunakan fungsi `capability_*` dalam kode Verum
yang menyusun nilai `Capability` pada tingkat pustaka.
:::

### 4.1 Pembangun capability jaringan {#4-1-network-capability-builders}

| Pembangun | Bentuk kanonik yang setara | Kegunaan |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 masuk (klien lawas) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 masuk (peramban + CLI modern) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 masuk (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | HTTP keluar (versi apa pun, abstrak) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | Server gRPC |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | Server WebSocket |

### 4.2 Pembangun capability persistensi {#4-2-persistence-capability-builders}

| Pembangun | Bentuk kanonik yang setara | Kegunaan |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | Koneksi SQL (mis. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | Sistem berkas / URI penyimpanan objek (mis. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Topik Kafka / NATS / Redis-Streams |

### 4.3 Pembangun capability spawn {#4-3-spawn-capability-builders}

| Pembangun | Bentuk kanonik yang setara | Kegunaan |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Spawn konkurensi terstruktur (bawaan kanonik) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Daemon berumur panjang dengan penghentian yang dikendalikan operator |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Pekerja dengan tenggat eksplisit |

### 4.4 Pembangun capability berbatas waktu {#4-4-time-bound-capability-builders}

| Pembangun | Bentuk kanonik yang setara | Kegunaan |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Capability yang kedaluwarsa setelah durasi bertipe (sesi, sewa URL bertanda tangan) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Bentuk dasar `ExpirationPolicy` untuk digunakan langsung dengan `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Bentuk dasar `ExpirationPolicy` untuk tenggat absolut |

### 4.5 Deklarasi atribut vs konstruksi pustaka {#4-5-attribute-declaration-vs-library-construction}

Deklarasi modul yang menggunakan konstruktor varian **kanonik** dalam
`@arch_module(...)` (diuraikan langsung oleh `arch_parse`):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Menyusun daftar capability yang persis sama dalam **kode pustaka Verum**
menggunakan pembangun ergonomis dari `core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Kedua bentuk tersebut menghasilkan nilai varian `Capability` kanonik yang
persis sama. Rangkaian pin lintas-sisi
([cross-side-pin](../cross-side-pin.md), melalui `pin_capability_variants_aligned`)
mengunci sembilan varian `Capability`, `capability_tag`, dan `CapabilitySchema` antara
`core/architecture/types.vr` dan `verum_kernel`; ketiga belas pembangun pembantu
`capability_*` dan dua pembangun pembantu `expiration_*` adalah konstruktor kemudahan
Verum murni yang dibangun langsung di atas varian-varian tersebut.

### 4.6 Kapan menggunakan varian kanonik secara langsung {#4-6-when-to-use-canonical-variants-directly}

Tiga situasi memerlukan atau lebih memilih konstruktor kanonik:

1. **Atribut `@arch_module(...)`**: pengurai atribut kernel mencocokkan
   bentuk konstruktor kanonik `Capability.<Variant>(...)` secara langsung.
2. **Pencocokan pola**: konsumen audit yang menelusuri `exposes` atau
   `requires` mencocokkan terhadap `Capability.Read(...)`,
   `Capability.Network(...)`, dan sebagainya.
3. **Shape yang tidak umum**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` tidak memiliki pembangun — konstruktor
   kanonik mencakup seluruh ruang `NetProtocol × NetDirection`.

## 5. Inferensi capability berbasis baris {#5-row-based-capability-inference}

Kompilator menginferensikan capability yang dibutuhkan dari badan fungsi
melalui analisis transitif berbasis baris
(`verum_kernel::arch_capability_inference` dan `phase_ats_v`):

- Pemanggilan langsung ke jalur yang terdaftar dalam `canonical_ontology()`
  (misalnya `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`)
  menghasilkan atom capability `computed`.
- Sisi pemanggilan mempropagasi ringkasan secara transitif melintasi
  fungsi pembantu lokal (termasuk SCC yang saling rekursif) dan modul
  yang telah dikompilasi sebelumnya dalam sesi.
- Pemanggilan melalui parameter protokol menyumbangkan batas
  `@max_shape(...)` protokol sebagai fakta `cited`; target pemanggilan
  yang belum terselesaikan dan baris callback terbuka dimunculkan secara
  eksplisit alih-alih ditebak.

Ketika sebuah modul menulis `@arch_module(requires: [...])`, setiap
capability yang diinferensikan di luar pin tersebut memicu
`ATS-V-AP-001 CapabilityEscalation`. Periksa permukaan yang diinferensikan,
pin yang ditulis, eskalasi, hak mati, dan pemanggilan yang belum
terselesaikan secara langsung melalui:

```bash
verum arch query --at src/avatar_store.vr --json
```

Lihat [arsitektur berorientasi-inferensi ATS-V-2](../ats-v2-direction.md#what-ships-today)
untuk kontrak kueri selengkapnya.

## 6. Bidang `consumes` {#6-the-consumes-field}

Bersebelahan dengan `exposes` dan `requires` pada `ModuleShape` terdapat
`consumes: List<Text>`, yang mendeklarasikan sumber daya terbatas yang
dihabiskan oleh cog (seperti entropi atau anggaran komputasi):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Jika `requires` mencantumkan capability yang diizinkan untuk badan cog,
`consumes` melacak entri pengeluaran secara eksplisit. Untuk mencegah
injeksi string bentuk bebas ke dalam akuntansi hilir (penutupan `AT-5`
`kernel_arch_consumes_format_check`), setiap entri WAJIB cocok dengan
tata bahasa kanonik:

```text
<resource_kind>/<positive_int> <unit>
```

dengan `<unit>` adalah salah satu dari `{bytes, ops, ms, ns}`. Entri yang
tidak sesuai format memicu
[`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
pada tingkat keparahan `Error`.

| Contoh entri | Arti |
|--------------|------|
| `"randomness/16384 bytes"` | 16 384 byte keacakan kriptografis |
| `"compute/1000000 ops"` | 1 000 000 operasi komputasi terbatas |
| `"deadline/50 ms"` | 50 milidetik anggaran tenggat |
| `"timer/500 ns"` | 500 nanodetik anggaran pewaktu |

## 7. Capability — properti — konteks: ortogonalitas {#7-capability-property-context-the-orthogonality}

Kesalahpahaman umum: "capability sama saja dengan efek samping, hanya
ditulis secara arsitektural". Bukan demikian. Ketiga konsep ini bersifat
*ortogonal* dan memainkan peran yang berbeda.

| Sumbu | Di mana letaknya | Kapan diperiksa | Biaya |
|-------|------------------|-----------------|-------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | waktu kompilasi arsitektural | 0 ns |
| **Properti** | `fn f(...) -> T {...}` membawa `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | waktu kompilasi tipe fungsi | 0 ns |
| **Konteks** | klausa `using [Database, Logger]` pada `fn` | tanda tangan DI waktu kompilasi, pencarian waktu jalan | pencarian ~5–30 ns |

Sebuah fungsi dapat secara bersamaan:

- Tergolong ke dalam cog yang `requires`-nya mengizinkan
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Membawa properti komputasional `{Async, Fallible, IO}` (badannya
  benar-benar melakukan I/O asinkron yang dapat gagal).
- Memerlukan konteks `using [Logger, MetricsSink]` (waktu jalan harus
  menyediakan penyedia-penyedia ini).

Masing-masing dari ketiga sumbu mencakup aspek yang berbeda:

- Fungsi yang badannya menjalankan I/O jaringan di luar pin `requires`
  yang ditulis pada cog-nya adalah `ATS-V-AP-001 CapabilityEscalation`.
- Sebuah `pure fn` yang badannya melakukan I/O adalah galat properti
  komputasional (`E503`, ditangkap oleh pemeriksaan tipe, bukan ATS-V).
- Fungsi `using [Logger]` yang lokasi pemanggilannya tidak melakukan
  `provide` untuk `Logger` adalah galat resolusi konteks (`E600`,
  ditangkap oleh sistem konteks, bukan ATS-V).

Untuk pembahasan selengkapnya lihat [Tiga sumbu ortogonal](../orthogonality.md).

## 8. Kuantitas substruktural {#8-substructural-quantity}

Multiplisitas sebuah capability — apakah sebuah pengikatan dihapus,
digunakan tepat satu kali, atau digunakan secara bebas — *tidak*
dinyatakan di dalam varian `Capability`. Verum membawa disiplin
Quantitative Type Theory (QTT) pada pengikatan melalui
`@quantity(0 | 1 | omega)`:

| Kuantitas | Arti |
|-----------|------|
| `0` | dihapus — pengikatan waktu kompilasi / khusus pembuktian, nol penggunaan waktu jalan |
| `1` | linear — pengikatan harus digunakan tepat satu kali |
| `omega` | tak terbatas — pengikatan dapat digunakan secara bebas (bawaan) |

Sebuah *pengikatan* capability mewarisi disiplin kuantitas dari lokasi
pengikatannya. Sebuah capability linear — yang hanya boleh dijalankan tepat
satu kali — diikat di bawah `@quantity(1)` (pelanggaran bersesuaian dengan
`AP-002 CapabilityLeak` dan `AP-016 CapabilityDuplication` dalam
`verum_kernel::arch_anti_pattern`, yang dijalankan melalui pengujian/probe kernel
dan belum dihubungkan ke `PhaseInputs` atau
`verum audit --arch-corpus`). *Tipe*
`Capability` itu sendiri tetap ringkas (sembilan varian) dan
mendelegasikan multiplisitas ke permukaan substruktural yang sudah ada.

## 9. Capability dan sistem konteks — menjembatani keduanya {#9-capability-and-the-context-system-bridging-the-two}

Sistem konteks (`using [Database, Logger]`) adalah mekanisme DI waktu
jalan Verum; primitif capability adalah mekanisme arsitektural waktu
kompilasi Verum. Keduanya bekerja sama secara asimetris:

```text
context    →  capability  : using [Database, Logger] memotivasi penguncian sumber daya tersebut di requires
capability ↛  context     : mendeklarasikan capability TIDAK memasang atau menyiratkan penyedia waktu jalan
```

Cog yang fungsi-fungsinya bergantung pada `Database` dan `Logger` mencatat
pin arsitektural yang sesuai dalam `@arch_module(requires: [...])` —
seperti `Capability.Read(ResourceTag.Database("main"))` dan
`Capability.Read(ResourceTag.Logger)` — sementara lokasi pemanggilan
memasok implementasi waktu jalan dengan `provide`. Deklarasi capability
tidak pernah mensintesis penyedia waktu jalan, dan blok `provide` waktu
jalan tidak pernah memperlebar pin `@arch_module(requires: [...])` yang
ditulis pada sebuah cog.

## 10. Capability kustom {#10-custom-capabilities}

Basis kode yang memerlukan tag capability di luar delapan varian bawaan
menggunakan `Capability.CustomCapability(Text)` di sisi Verum (dan
`Capability.Custom("tag")` di dalam `@arch_module(...)`).

Untuk menutup vektor serangan `AT-1` (`kernel_arch_capability_ontology_check`
dalam `core.architecture.anti_patterns`), tag capability kustom **bukan**
string sembarangan yang tidak divalidasi: setiap tag kustom yang digunakan
dalam deklarasi `@arch_module(...)` harus terdaftar dalam ontologi
capability kanonik (`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
atau registri yang diperluas korpus. Tujuh tag kustom dasar yang
terdaftar adalah:

- `"logger"`, `"metrics"`, `"tracing"` (observabilitas)
- `"config_read"`, `"config_admin"` (konfigurasi; `config_admin`
  menetapkan `transfers_privilege: true`)
- `"supervisor_spawn"` (supervisi konkurensi terstruktur)
- `"kernel_intrinsic"` (pemanggilan pelepasan kernel;
  `transfers_privilege: true`)

Tag kustom yang tidak terdaftar ditolak pada fase ATS-V alih-alih lolos
secara diam-diam sebagai hak istimewa yang tidak diperiksa.

## 11. Contoh terpandu — aliran capability {#11-worked-example-capability-flow}

Pertimbangkan tumpukan tiga cog:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (HTTP boundary)         (Avatar logic)            (S3 wire calls)
```

Shape arsitekturalnya:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // CATATAN: TIDAK mengekspos Network — mengenkapsulasi s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Hal yang dikonfirmasi oleh pemeriksaan arsitektural:

1. `storage.s3_client` mengunci TCP keluar di `requires` dan
   menawarkannya di `exposes`.
2. `app.avatar_store` berkomposisi dengan `storage.s3_client` (yang
   `exposes`-nya memenuhi persyaratan TCP keluar) dan hanya mengekspos
   baca/tulis basis data ke pemanggil hulu tanpa mengekspos ulang
   `Network`.
3. `app.web_handler` berkomposisi dengan `app.avatar_store` (yang
   `exposes`-nya memenuhi persyaratan basis data `web_handler`) dan
   mengekspos HTTP masuk.

Auditor membaca ketiga Shape tersebut dan melihat enkapsulasi capability
yang dimaksudkan di seluruh tumpukan; `verum arch query` memverifikasi
badan setiap cog terhadap pin `requires` yang ditulisnya.

## 12. Capability dan batas keamanan {#12-capability-and-security-boundaries}

Capability ATS-V adalah disiplin *arsitektural*, bukan kotak pasir
(sandbox). Capability memberi tahu auditor *apa yang boleh dilakukan
program*; dengan sendirinya, capability tidak mencegah cog berbahaya
mencapai lapisan syscall. Untuk pengotakpasiran waktu jalan lihat
[security/regions](../../stdlib/security/regions.md) dan
[security/labels](../../stdlib/security/labels.md), yang
mengimplementasikan kontrol aliran label waktu jalan di bawah kosakata
capability yang sama.

Capability arsitektural dan wilayah waktu jalan bekerja sama: sebuah cog
yang mendeklarasikan `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`
dan berjalan di dalam wilayah yang mencabut akses jaringan pada waktu
jalan bertipe baik secara arsitektural tetapi *akan* memicu pemeriksaan
waktu jalan. Kedua lapisan tersebut merupakan gerbang kualitas yang
independen.

## 13. Referensi silang {#13-cross-references}

- [Tiga sumbu ortogonal](../orthogonality.md) — Capability /
  Property / Context.
- [Boundary](./boundary.md) — apa yang melintasi tepi cog.
- [Shape](./shape.md) — pembawa agregat.
- [Arsitektur berorientasi-inferensi ATS-V-2](../ats-v2-direction.md) —
  inferensi capability berbasis baris dan `verum arch query`.
- [Anti-pola AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Anti-pola AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Sistem konteks](../../language/context-system.md) — mekanisme DI
  waktu jalan yang mengekspos dependensi sebagai penyedia.
- [Fungsi — kemurnian dan properti komputasional](../../language/functions.md#purity-and-computational-properties) —
  sistem properti komputasional tingkat fungsi.
- [Capability keamanan](../../stdlib/security/capabilities.md) —
  penegakan aliran label waktu jalan.
