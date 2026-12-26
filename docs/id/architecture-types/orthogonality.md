---
sidebar_position: 10
title: "Tiga sumbu ortogonal — Kapabilitas, Properti, Konteks"
description: "Mengapa Verum memiliki tiga dimensi pelacakan statis yang independen, apa yang dilacak masing-masing, dan mengapa menggabungkannya adalah kekeliruan kategori."
slug: "/id/docs/architecture-types/orthogonality"
locale: "id"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# Tiga sumbu ortogonal — Kapabilitas, Properti, Konteks {#three-orthogonal-axes-capability-property-context}

Kesalahpahaman umum tentang Verum: *"kapabilitas, properti, dan sistem
konteks semuanya mendeskripsikan apa yang dilakukan sebuah fungsi — bukankah ketiganya
adalah hal yang sama dalam tiga sintaksis?"* Tidak demikian. Ketiganya bersifat
**ortogonal**: masing-masing melacak aspek yang berbeda, berjalan pada fase yang
berbeda, memiliki biaya yang berbeda, dan gagal karena alasan yang berbeda.
Menyamakan ketiganya adalah kekeliruan kategori yang membuat basis kode
kurang terspesifikasi dengan cara yang halus.

Halaman ini menjelaskan, disertai contoh, mengapa Verum memisahkan
ketiganya, bagaimana ketiganya bekerja sama, serta jenis kutu (bug) apa yang ditangkap
oleh masing-masing sumbu yang tidak dapat ditangkap oleh sumbu lainnya.

## 1. Tiga sumbu — sekilas {#1-the-three-axes-at-a-glance}

| Sumbu | Di mana ia berada | Apa yang dilacak | Fase | Biaya | Mode kegagalan |
|-------|-------------------|------------------|------|-------|----------------|
| **Kapabilitas** | `@arch_module(exposes: [...], requires: [...])` | Apa yang *diizinkan* untuk dilakukan oleh cog | arsitektural waktu kompilasi | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — bodi menjalankan kapabilitas di luar batasan `requires` eksplisitnya |
| **Properti** | `PropertySet` yang dibawa pada tipe fungsi (pemeriksaan `pure fn`) | Apa yang *sebenarnya* dilakukan oleh bodi fungsi | tipe-fungsi waktu kompilasi | 0 ns | `E503` — sebuah `pure fn` memanggil operasi `IO`, `Async`, `Mutates`, `FFI`, atau `Spawns` |
| **Konteks** | Klausa `using [Database, Logger]` pada `fn` | Penyedia mana yang harus disuntikkan oleh waktu eksekusi *sekarang* | tanda tangan DI waktu kompilasi; pencarian waktu eksekusi | ~5–30 ns | `E600` / `E613` — `provide` hilang di titik pemanggilan atau konteks tidak dideklarasikan dalam `using [...]` |

Tiga sumbu, tiga fase, tiga permukaan kegagalan — dipilih karena
ketiganya berkorespondensi dengan tiga *pertanyaan rekayasa* berbeda yang
diajukan peninjau terhadap sebuah fungsi:

- *"Apakah ini diizinkan di bagian sistem ini?"* — kapabilitas.
- *"Apa yang sebenarnya dikomputasi oleh fungsi ini?"* — properti.
- *"Apa yang dibutuhkan fungsi ini pada saat pemanggilan?"* —
  konteks.

Satu mekanisme tunggal tidak dapat menjawab ketiganya tanpa kehilangan
presisi pada setidaknya dua di antaranya.

## 2. Ortogonalitas, didemonstrasikan {#2-the-orthogonality-demonstrated}

Perhatikan empat fungsi berikut, masing-masing membawa kombinasi berbeda dari
ketiga sumbu tersebut:

### 2.1 Aritmetika murni — tidak satu pun dari ketiganya {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Kapabilitas:** tidak ada — komputasi murni.
- **Properti:** `{Pure}` — tanpa I/O, asinkron, mutasi, maupun baca/tulis eksternal.
- **Konteks:** tidak ada — tidak ada penyedia yang dibutuhkan.

Fungsi paling sederhana yang mungkin. Ketiga sumbu berada pada titik nol.
Pemeriksa tipe mengonfirmasi masing-masing secara terpisah; tidak ada satu pun yang tersirat oleh
yang lain.

### 2.2 Pencatatan log — properti + konteks, kapabilitas tingkat cog {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Kapabilitas:** *cog* mendeklarasikan
  `Capability.Read(ResourceTag.Logger)` (atau kapabilitas kustom
  kanonik yang dieja `Capability.Custom("logger")` di dalam
  `@arch_module(...)`, yang berkorespondensi dengan varian Verum
  `Capability.CustomCapability("logger")` di
  `core.architecture.types.Capability`) dalam `requires`-nya saat
  memin permukaan kapabilitas arsitekturalnya. Fungsi itu sendiri
  tidak memperkenalkan deklarasi arsitektural baru.
- **Properti:** `{IO}` — bodi melakukan I/O melalui `Logger`.
- **Konteks:** `using [Logger]` — waktu eksekusi harus menyuntikkan
  penyedia `Logger`.

Fungsi yang *menggunakan* suatu konteks membawa persyaratan DI waktu eksekusi
sementara cog secara terpisah memin kapabilitas arsitektural. Fungsi
yang memiliki properti komputasional tidak selalu
memerlukan konteks (misalnya, `{IO}` yang disebabkan oleh operasi berkas langsung
tanpa penyedia konteks apa pun).

### 2.3 Penulisan berkas langsung — kapabilitas + properti, tanpa konteks {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Kapabilitas:** pin arsitektural cog memperhitungkan
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Properti:** `{IO, Fallible}` — bodi melakukan I/O berkas
  yang dapat gagal.
- **Konteks:** tidak ada — `write_bytes` adalah fungsi bebas di
  `core.io.file`, bukan penyedia yang diambil dari `using [...]`.

Kapabilitas dan properti bergerak bersama di sini, sedangkan konteks
tidak. Fungsi mengakses berkas melalui lapisan pustaka tanpa-keadaan (stateless);
daftar konteks waktu eksekusi kosong.

### 2.4 Rangkap tiga penuh — gRPC keluar + DI + properti {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Kapabilitas:** cog memin
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`
  (untuk gRPC keluar), `Capability.Read(ResourceTag.Logger)`, dan
  `Capability.Custom("tracing")` di dalam `@arch_module(...)`
  (direpresentasikan sebagai `Capability.CustomCapability("tracing")` pada
  enum `Capability` Verum dan didaftarkan di
  `core.architecture.capability_ontology`).
- **Properti:** `{Async, Fallible, IO}`.
- **Konteks:** `using [FraudClient, Logger, Tracer]`.

Ketiga sumbu bersifat non-trivial. Masing-masing menangkap kelas
kutu yang berbeda:

- *Kapabilitas* menangkap: cog memin `requires` tanpa mengizinkan
  gRPC keluar, namun bodinya menjalankannya — `ATS-V-AP-001`.
- *Properti* menangkap: `pure fn` memanggil `fetch_score` —
  galat properti komputasional (`E503`).
- *Konteks* menangkap: titik pemanggilan tidak melakukan `provide` terhadap
  `FraudClient` — galat pemeriksaan konteks (`E600`).

Menghapus salah satu sumbu akan diam-diam membiarkan salah satu kelas
kutu tersebut lolos.

## 3. Mengapa tidak menyatukannya? {#3-why-not-unify-them}

Naluri desain yang alami adalah "ini tampak redundan; mari gabungkan
ketiganya menjadi satu mekanisme". Alasan penolakannya:

### 3.1 Tingkat abstraksi yang berbeda {#3-1-different-abstraction-levels}

- **Kapabilitas** hidup pada tingkat *cog* — fakta arsitektural
  statis tentang unit kompilasi.
- **Properti** hidup pada tingkat *fungsi* — fakta statis
  tentang bodi fungsi tertentu dan fungsi yang dipanggilnya.
- **Konteks** hidup pada tingkat *pemanggilan* — dependensi dinamis
  yang diselesaikan per pemanggilan melalui cakupan `provide`.

Masing-masing bermakna pada cakupan yang berbeda. Satu sumbu tunggal pada salah satu
cakupan tersebut akan menghilangkan informasi pada cakupan lainnya.

### 3.2 Audiens yang berbeda {#3-2-different-audiences}

- Kapabilitas berbicara kepada **arsitek/auditor**: "apa yang boleh
  dilakukan cog ini?"
- Properti berbicara kepada **pemanggil**: "apa yang harus saya harapkan ketika saya
  memanggil fungsi ini?"
- Konteks berbicara kepada **waktu eksekusi/operator**: "penyedia apa saja
  yang harus saya hubungkan?"

Mekanisme terpadu akan memaksa setiap audiens menyaring
informasi yang ditujukan bagi audiens lain.

### 3.3 Profil biaya yang berbeda {#3-3-different-cost-profiles}

- Pemeriksaan Kapabilitas dan Properti sepenuhnya berjalan pada waktu kompilasi;
  tanpa biaya (zero-cost).
- Resolusi konteks berjalan pada waktu eksekusi — pencarian penyedia berbiaya ~5–30 ns
  per pemanggilan.

Mempromosikan konteks ke tingkat arsitektural (kapabilitas) menghilangkan
dispat dinamisnya; menurunkan kapabilitas ke waktu eksekusi menghilangkan
penegakan waktu kompilasi. Asimetri biaya memaksa pemisahan ini.

### 3.4 Pemulihan kegagalan yang berbeda {#3-4-different-failure-recoveries}

- Kegagalan kapabilitas adalah cacat *arsitektural* — pemanggilan aktual
  cog melampaui pin `requires` yang dideklarasikan.
- Ketidakcocokan properti adalah galat *kontrak-fungsi* — `pure fn`
  melanggar batas kemurniannya.
- Kegagalan resolusi-konteks adalah galat *pengkabelan (wiring)* — cakupan
  pembungkus tidak melakukan `provide` terhadap dependensi yang diperlukan.

Setiap kategori galat memerlukan disiplin remediasi yang berbeda.

## 4. Bagaimana ketiganya bekerja sama — rantai implikasi {#4-how-they-cooperate-the-implication-chain}

Ketiga sumbu bersifat independen dalam kegagalan namun saling terkait dalam
kecukupan:

```text
konteks     →  kapabilitas  :  using [Database] mendorong peminan Read(Database) dalam requires
properti    →  kapabilitas  :  {IO} / Reads(Network) / Writes(FileSystem) pada bodi mencerminkan I/O cog
kapabilitas ↛  properti     :  mendeklarasikan kapabilitas TIDAK menyiratkan setiap bodi fungsi menggunakannya
properti    ↛  konteks      :  {IO} pada bodi TIDAK menyiratkan DI berbasis konteks
```

Bagaimana kompilator memeriksa batas tersebut saat ini:

- Inferensi kapabilitas berbasis baris (`phase_ats_v` dan
  `verum arch query`) mengekstrak atom kapabilitas dari pemanggilan primitif
  yang dikenali di dalam bodi fungsi, merambatkannya secara transitif
  lintas pemanggilan terselesaikan dan batas `@max_shape` protokol, lalu
  menilainya terhadap pin `@arch_module(requires: [...])` yang ditulis
  secara eksplisit.
- `exposes` secara independen mendeklarasikan permukaan yang ditawarkan ke cog
  sejawat selama komposisi (`B.requires ⊆ A.exposes`); ia tidak
  memperluas apa yang diizinkan untuk dijalankan oleh bodi.
- Deklarasi berlebih dimunculkan secara terpisah sebagai `dead_rights` ketika
  permukaan terinferensi tertutup; deklarasi kurang terhadap pin
  `requires` eksplisit merupakan galat eskalasi `AP-001`.

## 5. Pemisahan waktu kompilasi / waktu eksekusi {#5-the-compile-time-runtime-split}

Pekerjaan waktu kompilasi berlangsung dalam fase-fase berurutan:

```text
   ┌─────────────────────────────────────┐
   │  Fase 1: pemeriksaan-tipe nilai     │
   │  (Hindley-Milner + penyempurnaan)   │
   │                                     │
   │  → memeriksa properti komputasional │
   │  → memeriksa tanda tangan konteks   │
   │    (E6xx)                           │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Fase 2: pemeriksaan arsitektur     │
   │  ATS-V (phase_ats_v: Shape + baris) │
   │                                     │
   │  → memeriksa disiplin kapabilitas   │
   │  → memeriksa pin batas & siklus     │
   │    hidup                            │
   │  → memeriksa masukan kejujuran-bukti│
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Fase 3: katalog anti-pola          │
   │  (46 pemeriksaan berkode RFC)       │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

Pemeriksaan tipe nilai dan pemeriksaan arsitektural ATS-V merupakan
lapisan yang independen; katalog 46-pola mengonsumsi `Shape` yang telah
diuraikan, permukaan kapabilitas terinferensi, registri lintas-cog, serta
masukan kejujuran-bukti.

Pada waktu eksekusi, *hanya* DI sistem konteks yang bertahan. Kapabilitas
dan properti komputasional dihapus; keduanya hanya ada pada waktu kompilasi.

## 6. Permukaan diagnostik konkret {#6-concrete-diagnostic-surfaces}

Setiap sumbu memiliki keluarga diagnostiknya sendiri dengan kode galat yang stabil:

### 6.1 Diagnostik kapabilitas — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Diagnostik properti komputasional — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Diagnostik konteks — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

Lihat [Glosarium](/id/docs/reference/glossary) dan
[Ikhtisar anti-pola](./anti-patterns/overview.md) untuk
terminologi kanonik dan registri `ATS-V-AP-NNN`.

## 7. Contoh terperinci — kode yang sama, tiga sudut pandang {#7-worked-example-the-same-code-three-perspectives}

Satu fungsi tunggal dilihat dari setiap sumbu:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

Fungsi yang sama dari setiap sudut:

| Sudut | Apa yang ditunjukkannya kepada kita |
|-------|-------------------------------------|
| **Arsitek** (sumbu kapabilitas) | Pin `requires` cog ini mengizinkan gRPC keluar, membaca basis data `users`, mencatat log, dan membaca konfigurasi `fraud`; permukaan `exposes`-nya menawarkan pembacaan basis data kepada sejawat. |
| **Pemanggil** (sumbu properti) | Fungsi ini membawa `{Async, Fallible, IO}` — ia menangguhkan eksekusi, dapat mengembalikan `Err`, dan melakukan I/O. |
| **Operator** (sumbu konteks) | Pada waktu eksekusi, titik pemanggilan harus melakukan `provide` terhadap penyedia `FraudClient`, `Logger`, dan `Config`. |

Tiga audiens, tiga spesifikasi independen, semuanya dibawa oleh
kode yang sama. Tidak ada satu pun dari ketiganya yang dapat diturunkan dari yang lain
tanpa kehilangan informasi.

## 8. Penerapan ortogonalitas — memilih sumbu yang tepat {#8-the-orthogonality-applied-choosing-the-right-axis}

Panduan bagi peninjau kode:

- *"Cog ini tidak boleh pernah menulis ke diska."* → Batasan
  **Kapabilitas**. Nyatakan melalui `@arch_module(requires: [...])` dan andalkan
  `AP-001` (serta `verum arch query`) untuk menegakkannya.
- *"Fungsi ini tidak boleh melakukan I/O atau memutasi keadaan pemanggil."* →
  Batasan **Properti**. Tandai fungsi sebagai `pure fn` agar
  kompilator menolak `IO`, `Async`, `Mutates`, `ReadsExternal`,
  `WritesExternal`, `FFI`, dan `Spawns`.
- *"Pemanggilan ini membutuhkan logger sekarang juga."* → Batasan
  **Konteks**. Nyatakan melalui `using [Logger]` pada fungsi.

Pilih sumbu yang sesuai dengan tingkat granularitasnya. Batasan
kapabilitas berlaku untuk *seluruh* kode dalam cog; batasan properti
berlaku untuk *satu* fungsi; batasan konteks berlaku
untuk *satu* pemanggilan.

## 9. Kesalahpahaman umum yang diluruskan {#9-common-confusions-resolved}

### "Bukankah `using [Logger]` sudah merupakan kapabilitas?" {#isn-t-using-logger-already-a-capability}

Bukan. `using [Logger]` adalah *ikatan DI waktu eksekusi* — penyedia `Logger`
harus dipasok melalui `provide` di titik pemanggilan.
Kapabilitas arsitektural yang berkorespondensi dengannya adalah
`Capability.Read(ResourceTag.Logger)` (atau ejaan `@arch_module(...)`
`Capability.Custom("logger")`, yang direpresentasikan sebagai
`Capability.CustomCapability("logger")` di
`core.architecture.types.Capability`), yang merupakan izin arsitektural
waktu kompilasi di dalam `@arch_module(...)`. Keduanya berada pada
lapisan yang berbeda dan menjawab pertanyaan yang berbeda.

### "Bukankah efek aljabar persis seperti ini?" {#aren-t-algebraic-effects-exactly-this}

Verum *tidak* memiliki efek aljabar. Sistem properti
komputasional melacak `PropertySet` (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Divergent`, `Allocates`, `Deallocates`, `ReadsExternal`,
`WritesExternal`, `FFI`, `Spawns`, plus `Reads` / `Writes` /
`SpawnsKind` bertag-sumber-daya) pada waktu kompilasi tanpa mekanisme
penangan (handler) apa pun. Sistem konteks adalah injeksi dependensi dengan pemeriksaan
persyaratan statis, bukan penangan efek aljabar. Menyebut
properti komputasional sebagai "efek aljabar" keliru menggambarkan kedua
mekanisme tersebut.

### "Mengapa tidak menempatkan kapabilitas pada fungsi alih-alih pada cog?" {#why-not-put-capabilities-on-functions-instead-of-cogs}

Baris kapabilitas per-fungsi ada sebagai tampilan *terinferensi*
(`verum arch query` memancarkan `functions[].atoms` per-fungsi dan
variabel baris `open_over`, dan sambungan protokol membatasi implementasi
melalui `@max_shape(...)`). Pin kapabilitas utama yang *dideklarasikan* tinggal
di tingkat cog karena peninjauan arsitektural berbutiran-cog —
auditor memeriksa modul dan sambungan komposisi alih-alih
memelihara anotasi duplikat pada setiap pembantu privat.

## 10. Referensi silang {#10-cross-references}

- [Primitif Capability](./primitives/capability.md) — tipe
  izin arsitektural.
- [Fungsi — kemurnian dan properti komputasional](../language/functions.md#purity-and-computational-properties) —
  `pure fn` tingkat-fungsi dan pemeriksaan `PropertySet`.
- [Sistem konteks](../language/context-system.md) — mekanisme DI
  waktu eksekusi (`context`, `provide`, `using`).
- [Arsitektur mengutamakan-inferensi ATS-V-2](./ats-v2-direction.md) —
  inferensi kapabilitas berbasis baris dan `verum arch query`.
- [Anti-pola AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Anti-pola AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — eskalasi kapabilitas multi-lompatan lintas rantai komposisi.
- [Verifikasi → gerbang keabsahan](../verification/soundness-gates.md)
  — gerbang verifikasi tingkat-audit lintas rilis.
