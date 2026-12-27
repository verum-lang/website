---
sidebar_position: 20
title: "Kontrak Intrinsik, Penyalinan Nilai & ABI"
description: "Invarian kompilator dan runtime yang mengatur dispatch intrinsik VBC, referensi yang dikembalikan, penyalinan nilai, buffer byte FFI, lowering lintas-target, dan penelusuran tumpukan terbatas."
locale: "id"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/id/docs/architecture/intrinsic-and-abi-contracts"
---

# Kontrak Intrinsik, Penyalinan Nilai & ABI {#intrinsic-value-copy-abi-contracts}

Verum mengeksekusi setiap program melalui satu representasi perantara — [bytecode VBC](/id/docs/architecture/vbc-bytecode) — yang digunakan baik oleh interpreter Tingkat 0 maupun backend AOT LLVM Tingkat 1. Karena kedua tingkat harus mengamati semantik yang identik tanpa shim runtime tersembunyi, batas antara deklarasi bahasa, opcode VBC, tata letak memori, dan ABI asing diatur oleh enam kontrak arsitektural yang ketat:

1. **Dispatch Intrinsik VBC-First** — satu registri memiliki identitas primitif; nol lapisan perantara C/C++ buatan proyek yang ada di tingkat mana pun.
2. **Penelusuran Terbatas & Hukum Tanpa-Pertumbuhan-Tumpukan** — pass kompilator dan runtime menggunakan worklist terbatas eksplisit pada tumpukan thread OS biasa.
3. **Kontrak Referensi yang Dikembalikan (`&T`)** — produsen native aktual yang dipilih dan tanda terima situs panggilan (call-site receipt) menentukan apakah sebuah register membawa alamat atau nilai yang sudah dimuat sebelumnya.
4. **Kontrak Penyalinan Nilai** — `CloneTyped` menyalin penyimpanan yang dimiliki sesuai deklarasi yang terselesaikan di tujuh batas penyalinan sintaksis.
5. **Kontrak Buffer Byte FFI** — buffer `[Byte; N]` yang dipaketkan, slice `FatRef<T>` dengan stride tercadang, dan tata letak `sockaddr` sadar-target melintasi ABI C secara bersih.
6. **Invarian Lowering Lintas-Target** — setiap keputusan codegen per platform membaca target triple modul LLVM, bukan OS atau arsitektur host kompilator.

```mermaid
flowchart LR
    Src["Sumber Verum (.vr)"] --> VBC["Bytecode VBC + TypeRef"]
    Reg["Registri Intrinsik<br/>(verum_vbc::intrinsics)"] -. "identitas & aritas" .-> VBC
    VBC --> T0["Tingkat 0: Interpreter VBC<br/>handler opcode langsung"]
    VBC --> T1["Tingkat 1: Lowering LLVM AOT<br/>target_triple.rs + tanda terima native"]
    T0 --> OS["ABI OS Terdokumentasi<br/>(syscall / libSystem / Win32)"]
    T1 --> OS
```

---

## Mulai cepat {#quick-start}

Verifikasi pembacaan bidang pinjaman dan penyalinan nilai eksplisit melintasi batas rekaman dalam cuplikan yang dapat dijalankan:

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. Kontrak Dispatch Intrinsik VBC-First {#vbc-intrinsic-dispatch}

### Model Mental {#mental-model}

Primitif bahasa dan pustaka standar adalah **intrinsik VBC**. Registri intrinsik (`crates/verum_vbc/src/intrinsics/`) memegang identitas kanonik dan aritas setiap operasi. Interpreter Tingkat 0 mengeksekusi instruksi VBC secara langsung; backend Tingkat 1 melakukan lowering terhadap instruksi VBC yang sama ke instruksi mesin target atau LLVM IR.

:::caution{title="Tanpa Lapisan Perantara C/C++ Buatan Proyek"}
Tidak ada tingkat eksekusi mana pun yang boleh mengimplementasikan primitif Verum dengan memanggil kode C atau C++ buatan proyek, mengompilasi shim C menjadi bitcode atau arsip statis, atau menggantinya dengan pintasan host-Rust yang buram. Binding host-kompilator ke LLVM, LLD, dan TableGen, bersama ABI OS terdokumentasi di batas platform (lihat [Arsitektur Tanpa Libc](/id/docs/architecture/no-libc-architecture)), terpisah dari lowering operasi Verum.
:::

Pustaka standar mendeklarasikan intrinsik dalam dua bentuk yang sah:

```verum
// Bentuk 1: Pembungkus berbadan yang menggunakan bentuk panggilan @intrinsic(...)
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Bentuk 2: Deklarasi tanpa badan yang membawa nama intrinsik kanonik LLVM
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### Badan `@intrinsic` vs. Otoritas Tabel {#body-intrinsic-vs-table-authority}

Setiap fungsi pustaka standar publik yang badannya berupa satu panggilan `@intrinsic("...", args)` **tidak boleh** juga didaftarkan sebelumnya di `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`).

- Panggilan `@intrinsic(...)` pada badan sumber adalah otoritas dispatch tunggal.
- Tabel pra-registrasi dicadangkan secara eksklusif untuk alias metode tanpa badan (seperti metode runtime `Duration`, `Instant`, `Stopwatch`, `PerfCounter`, dan `DeadlineTimer`) yang tidak memiliki badan Verum paralel.
- Identitas yang dapat dipanggil berasal dari `intrinsic_name`, sedangkan kepemilikan sumber yang dapat dieksekusi berasal dari `has_source_body`. Panggilan langsung dan panggilan melalui nilai fungsi kelas satu mempertahankan identitas, aritas, dan pemeriksaan kapabilitas yang identik.
- Implementasi native terikat secara ketat melalui identitas registri kanonik dan ABI yang diperiksa — nama simbol yang cocok saja tidak memberikan binding intrinsik apa pun, dan deklarasi intrinsik yang tidak didukung gagal secara eksplisit alih-alih membuat nilai `Unit` bawaan.

### Persyaratan Alias Kanonik LLVM {#llvm-canonical-alias-requirement}

Setiap deklarasi `@intrinsic("llvm.<name>.<width>")` tanpa badan di `core/` harus memiliki alias yang cocok di `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`. Tanpa pemetaan tersebut, lowering panggilan tidak dapat mencegat deklarasi tersebut dan jatuh ke panggilan tanpa badan yang kosong yang mengembalikan `Unit`.

| Atribut Kanonik LLVM | Entri Registri Kanonik |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Disiplin Aritas Situs Panggilan {#call-site-arity-discipline}

Setiap situs panggilan `@intrinsic("...", args)` harus meneruskan jumlah argumen yang sama dengan `param_count` milik entri registri. Misalnya, rotasi dua-operan (`rotl`, `rotr`) di-dispatch ke `@intrinsic("rotate_left", x, n)` dan `@intrinsic("rotate_right", x, n)`, sementara geseran corong tiga-operan (`fshl`, `fshr`) meneruskan ketiga operan (`@intrinsic("fshl", a, b, c)`). Pengisian register nol secara diam-diam atau pemotongan operan dilarang.

### Arsitektur Sel Pendukung `static mut` {#static-mut-backing-cell-architecture}

Deklarasi `static` biasa memiliki satu sel pendukung yang stabil selama umur program; `@thread_local static` memiliki satu sel pendukung yang stabil per thread OS native. Pengambilan alamat mentah dari static bernama diturunkan langsung ke opcode alamat sel alih-alih membuat pola bit referensi berkode register:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — mengodekan register tujuan dan slot deklarasi terrelokasi 16-bit.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — menambahkan lebar byte inline untuk alokasi datar yang lebih lebar.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Diturunkan ke StaticMutAddr (0x40) yang menunjuk ke sel pendukung yang stabil.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Kedua tingkat eksekusi menegakkan invarian penyimpanan yang sama:

- Pemuatan terkelola, penugasan, referensi pinjaman (`StaticSlotRef`), dan cast pointer mentah mengamati sel pendukung sejajar yang persis sama pada lebar yang dideklarasikan — mempertahankan bilangan bulat bertanda sempit, pengkodean byte `Bool`, dan pola bit IEEE `Float32`/`Float64`.
- Startup program menjalankan konstruktor static sesuai urutan deklarasi setelah inisialisasi runtime; setiap thread native menjalankan penginisialisasi `@thread_local`-nya sendiri secara malas saat masuk pertama kali. Penginisialisasi yang selesai mempertahankan nilainya saat masuk ulang, sedangkan penginisialisasi yang gagal dapat mencoba ulang setelah unwinding.
- Instans interpreter yang terpisah memiliki sel static yang independen.

### Penandaan Referensi CBGR & Dispatch Tiga Tingkat {#cbgr-reference-tagging-three-tier-dispatch}

[Model referensi tiga tingkat](/id/docs/architecture/cbgr-internals) milik Verum melakukan lowering terhadap peminjaman sesuai jaminan analisis pelolosan dan pembuktian keamanan:

| Tingkat | Sintaks | Target Overhead | Penegakan |
|---|---|---|---|
| Tingkat 0 | `&T`, `&mut T` | `< 15 ns` | Pemeriksaan generasi + epoch + kapabilitas saat runtime |
| Tingkat 1 | `&checked T`, `&checked mut T` | `0 ns` | Keamanan pelolosan terbukti oleh kompilator |
| Tingkat 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Kewajiban pembuktian `unsafe` eksplisit |

Pada Tingkat 0, interpreter merepresentasikan referensi dalam tiga bentuk runtime yang berbeda — ditambah proyeksi slot heap yang dapat dicabut (`RefField`, `RefFieldNamed`, `RefListElement`):

1. **Register-ref CBGR terdikriminasi (`Value::cbgr_regref`)** — dipancarkan untuk peminjaman register frame (`&x`). Dipaketkan di dalam `TAG_UNIT` (`0x3`) dengan bit payload 47 sebagai penanda diskriminatornya, bit 46 sebagai mutabilitas, bit 24–45 sebagai pencacah generasi 22-bit, dan bit 0–23 sebagai indeks register absolut 24-bit (`crates/verum_vbc/src/value.rs`). Karena `TAG_UNIT` dengan bit 47 disetel sepenuhnya terpisah dari `TAG_INTEGER` dan `Value::unit()` (payload 0), tidak ada bilangan bulat pengguna — terlepas dari tanda atau besarannya — yang dapat bertabrakan dengan atau memalsukan referensi register. Setiap pencarian memvalidasi baik batas frame register aktif (`registers.is_live_slot`) maupun kesamaan generasi (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Pointer interior heap / proyeksi slot** — dipancarkan saat meminjam field rekaman atau elemen kontainer (`&record.field`, `&xs[i]`). Proyeksi field terkelola menerbitkan tiket heap yang dapat dicabut yang mencatat pemilik persis, jangkauan field, generasi, epoch, dan kapabilitas; membebaskan pemilik langsung mencabut semua tiket yang masih berlaku.
3. **`ThinRef<T>`** — struct heap/CBGR 16-byte (`ptr`, `generation`, `epoch_and_caps`).

Setiap situs unwrap interpreter (`resolve_arg_value`, dispatch metode, pengindeksan) harus menangani semua bentuk referensi secara simetris agar skalar pinjaman, field pinjaman, dan elemen slice pinjaman berperilaku identik.

### Kunci Slice Kanonik & Simetri Representasi {#canonical-slice-keys-representation-symmetry}

Dua invarian dispatch pendamping mencegah divergensi lintas-tingkat:

- **Kunci dispatch slice kanonik (`Slice`)**: `implement<T> [T]` di `core/collections/slice.vr` mendaftarkan setiap metode slice di bawah prefiks `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Setiap lapisan resolusi metode — codegen VBC, dispatch Tingkat 0, dan `lower_call_method` Tingkat 1 — menormalisasi `[T]`, `&[T]`, `&mut [T]`, `&checked [T]`, dan `&unsafe [T]` ke `Slice` sambil menjaga array tetap `[T; N]` tetap terpisah. Analisis jangkauan (reachability analysis) juga mempertahankan metode `Slice.*` meskipun slice dibuat oleh `RefSlice` alih-alih `New`/`NewG`.
- **Kepemilikan tata letak konstruktor–metode**: setiap intersep runtime yang mengganti tata letak heap kustom untuk tipe pustaka standar harus memiliki **baik** konstruksi maupun pembacaan metode di bawah satu predikat (`WellKnownType::has_builtin_constructor_intercept`), atau tidak memiliki keduanya. Tipe seperti `Channel<T>` dan `Once` mengeksekusi badan pustaka standar yang dideklarasikan secara menyeluruh ketika tidak ada intersep tata letak terpadu yang mencakup semua operasi.

---

## 2. Penelusuran Terbatas & Hukum Tanpa-Pertumbuhan-Tumpukan {#bounded-traversal}

AST rekursif, instansiasi generik bersarang, definisi tipe siklik, dan graf nilai yang dalam tidak boleh pernah mengancam luapan tumpukan panggilan (call-stack overflow) host.

:::warning{title="Solusi Sementara Penumbuh Tumpukan Dilarang"}
`stacker`, peralihan tumpukan dinamis, tumpukan bersegmen, dan menaikkan ukuran tumpukan thread OS dilarang di seluruh kompilator, prakompilator, dan runtime. Amplifikasi tumpukan host rekursif harus diganti dengan antrean kerja berbasis heap yang eksplisit dan operasi yang terbatas secara struktural.
:::

Setiap domain rekursif mengikuti tiga aturan:

1. **Worklist iteratif eksplisit**: unifikasi tipe, perencanaan penyalinan nilai (`copy_plan`), analisis aliran data CFG, dan serialisasi menelusuri tumpukan atau antrean terbatas eksplisit alih-alih melakukan rekursi pada tumpukan panggilan native.
2. **Anggaran sumber daya terhingga**: setiap pass terbatas mendefinisikan batas atas eksplisit yang kelelahannya menghasilkan diagnostik bersih atau fallback konservatif — tidak pernah perilaku tak terdefinisi atau kesalahan tumpukan.
3. **Validasi tumpukan biasa**: baik input valid yang bersarang dalam maupun jalur penolakan batas sumber daya diuji pada tumpukan thread OS bawaan (termasuk thread pekerja `verum_stdlib_precompiler` mandiri).

| Subsistem | Struktur Terbatas | Batas Eksplisit | Perilaku Kelelahan |
|---|---|---|---|
| Penyalinan nilai bertipe (`verum_vbc::copy_plan`) | Tumpukan kerja eksplisit + buku besar transaksi | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (payload/pendukung) | `CopyFailure::WorkLimit` atau `AllocationLimit` deterministik + rollback penuh |
| Tanda terima emisi native (`verum_codegen`) | Tabel situs/badan per kompilasi yang ringkas | `131,072` situs, `524,288` kata argumen, `1,024` argumen/situs, `262,144` instruksi/badan | Membuang bukti secara bersih; jatuh kembali secara konservatif |
| Analisis proyeksi native (`verum_codegen`) | Worklist CFG terurut + pohon simbolis pra-alokasi | `512` node simbolis (kedalaman `16`), `4,096` node fakta aktif, `256` register, `64` objek baru, `64` status CFG tertunda, `16,384` instruksi/badan, `32` badan rekursif aktif, `2,000,000` total instruksi | Menghasilkan `Unknown` (tidak ada pemuatan spekulatif yang dipancarkan) |

---

## 3. Kontrak Referensi yang Dikembalikan (`&T`) {#returned-reference-contract}

### Model Mental {#mental-model-1}

Pertimbangkan pengakses standar yang mengembalikan referensi ke penyimpanan yang dimiliki oleh penerimanya:

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

Saat runtime, tipe permukaan `&Text` saja tidak memberi tahu backend native Tingkat 1 kata 64-bit fisik apa yang berada di register tujuan pemanggil:

- **Konvensi ALAMAT Slot**: register menyimpan alamat slot penyimpanan yang berisi handle `Text`; pembaca field atau konsumen metode harus melakukan satu pemuatan sebelum menerapkan tata letak, sedangkan `*r` atau mengembalikan `r` ke depan mengonsumsi alamat tersebut secara langsung.
- **Konvensi NILAI Pra-muat**: register sudah menyimpan nilai elemen yang telah dimuat (ditandai `InteriorReference::LoadedElement`); pembaca field membaca langsung dari nilai tersebut, dan pemuatan tambahan akan mendeferensikan data pengguna sebagai pointer.

### Empat Produsen Native {#the-four-native-producers}

Karena sintaks saja tidak secara unik menentukan opcode VBC yang dipancarkan untuk sebuah peminjaman, kontrak ini mengklasifikasikan produsen referensi berdasarkan instruksi VBC:

| Bentuk Sumber | Instruksi VBC | Representasi Register Tingkat 0 | Representasi Native Tingkat 1 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Tiket slot heap yang dapat dicabut | **ALAMAT** Slot |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | Slot terkelola atau **ALAMAT** byte ABI asing | **ALAMAT** Field |
| `&self.items[i]` (bersama) | `CbgrExtended::RefListElement` (`0x0B`, akses `1`) | Referensi elemen terperiksa yang dapat dicabut | **NILAI** elemen pra-muat (`LoadedElement`) |
| `&mut self.items[i]` (dapat ditulis) | `CbgrExtended::RefListElement` (`0x0B`, akses `2`) | Referensi elemen dapat ditulis yang terperiksa | **ALAMAT** Penyimpanan + lebar elemen fisik |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | **NILAI** elemen pra-muat | **ALAMAT** Penyimpanan |

:::note{title="Mengapa DerefValue Berbeda Antar-Tingkat"}
`DerefValue` (`0x1E`) menyatakan bahwa pointer mentah tak-berubah menunjuk satu slot `Value` Verum (bukan array rekaman ber-tata letak C inline). Pada Tingkat 0, `Deref` generik tidak dapat membedakan alamat bertag bilangan bulat dari nilai bilangan bulat, sehingga `DerefValue` melakukan pemuatan di produsen. Pada Tingkat 1, `Deref` sudah memuat melalui alamat mentah, sehingga `DerefValue` mempertahankan alamat tersebut dan menghindari dereferensi ganda. Peminjaman dapat-diubah (`&mut *p`) selalu mempertahankan alamatnya di kedua tingkat agar penulisan mencapai penyimpanan pendukung.
:::

### Mengapa `&T` yang Dideklarasikan Saja Bukan Otoritas {#why-declared-t-alone-is-not-authority}

Lowering native tidak dapat bergantung pada tanda tangan `&T` yang dideklarasikan — atau bahkan pada pembacaan badan VBC secara terisolasi — untuk memutuskan apakah akan memancarkan pemuatan:

1. **Ejaan sama, pembawa berbeda**: `SliceIter.next` (`RefListElement`) dan iterator pointer mentah (`RefRawAddr` / `0x0D`) keduanya mendeklarasikan `-> Maybe<&T>`, namun dapat membawa kata payload yang berlawanan.
2. **Referensi terbungkus (`Maybe<&T>`)**: ketika referensi melintasi batas pengembalian di dalam payload jumlah (`GetVariantData` / `GetVariantDataRef`), otoritas ekstraksi harus dicakup ke pemilik jumlah, tag varian, dan field yang persis. Pengupasan tanpa syarat pada `Result<&T, E>` akan merusak `Err` (yang juga menempati field 0), dan pengupasan `Maybe<&mut T>` akan menghilangkan penyimpanan write-through.
3. **Penggantian runtime membatalkan asumsi badan-VBC**: jika lowering native mengalihkan panggilan ke intrinsik atau pembantu runtime alih-alih badan VBC sumber, membaca badan VBC yang tidak dieksekusi akan menyimpulkan alamat slot pada hasil skalar.

### Tanda Terima Panggilan Native Bersama (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

Metode yang terselesaikan secara statis diturunkan ke `Call { func_id }`, panggilan generik diturunkan ke `CallG`, dan panggilan metode dinamis/protokol diturunkan ke `CallM`. Ketiga jalur emisi mencatat satu **tanda terima emisi native** bersama yang merepresentasikan panggilan aktual yang dipancarkan:

```mermaid
flowchart TD
    Emit["Emisi Call / CallG / CallM"] --> Receipt["Tanda Terima Emisi Native<br/>• badan callee LLVM tersegel<br/>• posisi argumen pasca-adaptasi<br/>• pembawa hasil ternormalisasi"]
    Receipt --> Check{"Badan tersegel &<br/>produsen terbukti?"}
    Check -- "Tidak (diganti / buram / siklik / batas tercapai)" --> Noop["Unknown → jangan pancarkan pemuatan spekulatif"]
    Check -- "SlotAddress + pemanggil ingin konten" --> Load["Pancarkan satu pemuatan di situs panggilan"]
    Check -- "SlotAddress + pemanggil menderef / menulis / mengembalikan" --> Pass["Pertahankan alamat slot"]
    Check -- "LoadedElement" --> Mark["Catat InteriorReference::LoadedElement"]
```

- **Ketelitian penelusuran asimetris**: penelusuran mundur sisi-callee dari `Ret` harus **sah (sound)** — setiap instruksi yang tidak dapat dibaca, penggantian buram, atau pengembalian campuran bertindak sebagai penghalang yang menghasilkan `Unknown` (positif palsu akan mendereferensikan non-pointer). Penelusuran nasib maju sisi-pemanggil bersifat **non-killing** di seluruh cabang aliran kontrol yang saling eksklusif sehingga peminjaman dapat-diubah yang dikembalikan (seperti `MapEntry.or_insert_with`) tidak pernah salah dianggap sebagai pembacaan konten lokal.
- **Referensi field yang diteruskan sebagai argumen**: lowering `RefField` native dapat mempertahankan nilai field yang dimuat untuk pembaca lokal sambil menjaga sidecar runtime per-alias yang menyimpan alamat field asli (dibersihkan saat penimpaan, disebarkan pada `Mov`). Parameter referensi skalar, referensi unsafe, dan parameter dapat-diubah tulis-saja menerima alamat field asli agar penggantian di tempat (`swap`, `replace`) memperbarui field rekaman pemilik secara langsung.
- **Adaptor generik dan stride sempit**: satu adaptor polimorfik seperti `EnumerateIter.next` atau `SkipIter.next` melakukan dispatch secara dinamis atas iterator dalam yang heterogen (`List<Int>` dengan slot 8-byte vs. `&[Byte]` dengan stride 1-byte). Tidak ada aturan situs panggilan statis yang dapat memulihkan stride sempit yang terhapus melintasi kedalaman adaptor sembarang; pengangkutan referensi elemen-sempit memerlukan metadata lebar tingkat-pembawa alih-alih tebakan situs panggilan.

---

## 4. Kontrak Penyalinan Nilai {#value-copy-contract}

### Model Mental {#mental-model-2}

Di Verum, menyalin sebuah nilai mempertahankan sumber dan memberi tujuan kepemilikan independen atas setiap komponen yang dimiliki. Batas kepemilikan ditentukan secara eksklusif oleh **deklarasi tipe yang terselesaikan** (`TypeRef` yang dibawa oleh `CloneTyped` ke `verum_vbc::copy_plan`), tidak pernah disimpulkan dari nama tipe pendek, header heap, atau bentuk pointer mentah.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Salinan tempat -> CloneTyped:
                                            //   title & tags disalin mendalam;
                                            //   owner mempertahankan alokasi Shared<Text> yang sama.
    let fresh = Document {                  // Temporer baru -> berpindah langsung, tanpa salinan ekstra.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Salinan tempat Shared<Text> -> retain atomik (+1).
    };
    (independent, fresh)
}
```

### Aturan Penyalinan Inti {#core-copy-rules}

1. **Tempat disalin, temporer berpindah**: pengikatan bernama (termasuk `self`) dan dereferensi eksplisit (`*r`) disalin ketika tipenya mengizinkan penyalinan; temporer baru berpindah langsung ke tujuannya. Pemilik affine dan linear memindahkan kewajibannya alih-alih memanggil `CloneTyped`.
2. **Komponen yang dimiliki disalin menurut tipe yang dideklarasikan**: rekaman, tupel, payload jumlah aktif, array tetap, `Text`, `List<T>`, `Deque<T>`, dan `Map<K, V>` mengalokasikan penyimpanan milik independen dan menyalin setiap anak yang dimiliki secara rekursif melalui `copy_plan`.
3. **Kepemilikan bersama tetap bersama**: menyalin `Shared<T>` mempertahankan alokasi yang ada melalui `RetainCopy` (penambahan atomik sebesar 1). Menyalin `Weak<T>` menambahkan satu pengamat (penambahan atomik sebesar 2, mempertahankan bit klaim rendah grup kuat yang digunakan selama penghancuran payload). `Weak<T>` masih dapat disalin setelah handle kuat terakhir dijatuhkan dan selalu di-upgrade ke `Maybe.None`.
4. **Referensi tetap referensi**: menyalin `&T`, `&checked T`, atau `&unsafe T` menyalin deskriptor referensi beserta kualifikasinya tanpa menduplikasi atau memperpanjang masa hidup referennya.
5. **Izin mendahului penyalinan**: sumber daya affine atau linear, referensi dapat-diubah, deklarasi tipe yang belum terselesaikan, atau closure dengan lingkungan tangkapan yang tidak dimiliki tidak pernah mendapatkan izin salin dari representasi runtimenya. Penyalinan nilai biasa tidak pernah memanggil metode `Clone` sembarang yang didefinisikan pengguna.

### Tujuh Posisi Penyalinan Sintaksis {#the-seven-syntactic-copy-positions}

Generasi kode VBC memancarkan `CloneTyped` pembawa-deklarasi pada tujuh batas sintaksis (ditambah panggilan `.clone()` struktural terperiksa ketika tidak ada penggantian metode pengguna yang berlaku):

| # | Posisi Penyalinan | Contoh Verum | Semantik |
|---|---|---|---|
| 1 | Pengikatan lokal | `let b = a;` | Menyalin tempat `a`; memindahkan temporer baru |
| 2 | Penugasan | `b = a;` | Menyalin tempat `a` ke slot target `b` |
| 3 | Field rekaman / singkatan | `Holder { value }` | Menyalin tempat bernama ke penyimpanan field yang dimiliki |
| 4 | Payload jumlah / field varian | `Choice.Value(value)` | Menyalin payload ke penyimpanan varian aktif |
| 5 | Argumen panggilan by-value eager | `fn consume(v: Holder)` / `async fn` / `CallM` | Menyalin tempat yang dapat disalin di batas panggilan; callee menginventarisasi dan membersihkan parameter nilai |
| 6 | Hasil parameter terproyeksi | `fn take_item(h: Holder) -> Item { h.item }` | Menyalin field/elemen terproyeksi sebelum pembersihan parameter melingkupi berjalan |
| 7 | Serah terima milik generik & pengulangan array | `[seed; count]` (`count > 1`) atau tempat `T` generik | Menyalin setiap slot di bawah saksi tipe konkret; pengulangan elemen tunggal berpindah langsung |

Serah terima ekor blok (block-tail handoff) diatur oleh `ResultDemand`: ketika ekspresi yang melingkupi mengonsumsi nilai ekor blok dan ekor tersebut menamai pengikatan lokal, pengikatan tersebut berpindah ke register hasil tanpa memicu `DropRef` leksikal prematur; ketika nilai blok dibuang (seperti pernyataan ekspresi atau badan loop), lokal mempertahankan pembersihan cakupan biasa.

### Operasi Penyimpanan & Jaminan Transaksional {#storage-operations-transactional-guarantees}

| Bentuk yang Dideklarasikan | Operasi Penyimpanan `CloneTyped` |
|---|---|
| Skalar atau codec `Text` langsung | Mempertahankan nilai pembawa tanpa alokasi heap |
| Rekaman `Text` heap | Mengalokasikan rekaman independen dan buffer byte untuk prefiks terinisialisasi (kapasitas cadangan dihilangkan); diverifikasi oleh tanda terima penyimpanan produsen |
| Referensi (`&T`, `&checked T`, `&unsafe T`) | Mempertahankan referensi dan kualifikasi tanpa menelusuri pointee |
| Callable (`fn(...) -> ...`) | Memverifikasi produsen lingkungan-kosong yang persis dan tanda tangan semantik sebelum mempertahankan pembawa; menolak tangkapan yang tidak dimiliki |
| Rekaman atau tupel | Mengalokasikan penyimpanan independen dan menyalin setiap field yang dimiliki |
| Tipe jumlah | Menyalin payload varian aktif yang dideklarasikan ke penyimpanan independen |
| Array tetap `[T; N]` | Menyalin tepat `N` elemen di bawah deklarasi elemen (memeriksa izin baca, jangkauan aktif, format, dan panjang persis) |
| `List<T>` atau `Deque<T>` terdaftar | Mengalokasikan penyimpanan pendukung independen dan menyalin elemen terinisialisasi |
| `Map<K, V>` terdaftar | Mengalokasikan tabel independen dan menyalin kunci serta nilai yang terisi |
| `Shared<T>` / `Weak<T>` terdaftar | Mengalokasikan pembungkus handle dangkal dan mempertahankan pencacah secara atomik melalui `RetainCopy` (mempertahankan izin tulis slot di seluruh lowering native) |

Setiap eksekusi `CloneTyped` bersifat **transaksional**:

- Validasi penyimpanan dan semua alokasi payload baru selesai **sebelum** penambahan retain handle bersama mana pun dijalankan.
- Hasil dipublikasikan hanya setelah setiap retain berhasil; pada kegagalan apa pun, penyimpanan yang baru dialokasikan dilepaskan dan hanya penambahan retain transaksi saat ini yang di-rollback.
- Anak milik yang berulang disalin secara independen; siklus melalui penyimpanan yang dimiliki ditolak (`CopyFailure::OwnedCycle`), sedangkan siklus melalui `Shared<T>` atau referensi tidak ditelusuri.
- Kode kegagalan (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) tidak pernah jatuh kembali ke aliasing dangkal.
- Penyimpanan memori mentah berlebar tetap (`store_byte`, `store_i32`, `store_i64`, dan `*ptr = v` mentah) melacak nasib slot yang dialamatkan dan menegakkan izin peminjaman baca-saja lokal secara native di AOT Tingkat 1 serta Tingkat 0, menolak penulisan melalui pointer yang diturunkan dari peminjaman tak-berubah.

---

## 5. Kontrak Buffer Byte FFI {#ffi-byte-buffer-contract}

### Model Mental {#mental-model-3}

API C dan OS asing mengharapkan byte mentah yang berdampingan (`void*`, `const uint8_t*`), sedangkan kontainer Verum generik menyimpan slot `Value` 8-byte berkotak-NaN (NaN-boxed). Melintasi batas FFI dengan aman memerlukan **array byte terpaket**, **slice ber-stride tercadang**, dan **tanda tangan pembungkus yang menerima slice**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Aturan: Pembungkus FFI menerima &[Byte] / &mut [Byte] dan mengekstrak pointer mentah di dalamnya.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Aturan: Anotasi [Byte; N] secara eksplisit untuk mengalokasikan penyimpanan TypeId::U8 terpaket.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### `[Byte; N]` Terpaket vs. `List<Byte>` Berkotak-NaN {#packed-byte-n-vs-nan-boxed-list}

| Bentuk | Representasi Pendukung | Stride Elemen | Aman untuk `void*` C? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | `NewByteArray` terpaket (`0x30`, `TypeId::U8`) | `1 byte` berdampingan | **Ya** |
| `let mut b = [0_u8; N];` (tanpa anotasi) | `List` generik (`TypeId::LIST`) | `8 byte` (slot `Value` berkotak-NaN) | **Tidak** (merusak AOT; memerlukan marshalling) |

Tingkat 0 dan Tingkat 1 juga menempatkan metadata alokasi secara berbeda di sekitar array terpaket:

- **Interpreter Tingkat 0**: `heap.alloc` menambahkan `ObjectHeader` di depan; referensi objek menunjuk ke basis header, dan payload byte yang berdampingan dimulai pada `base + OBJECT_HEADER_SIZE`.
- **LLVM AOT Tingkat 1**: `verum_cbgr_allocate` menempatkan `AllocationHeader` 32-byte **di belakang** pointer pengguna yang dikembalikan (`user_ptr - 32`). Offset maju dari pointer pengguna membaca byte payload secara langsung, dan panjang waktu-kompilasi `N` dari `[T; N]` dilipat oleh frontend pada `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]`, dan `&a`.

### Tata Letak `FatRef<T>` Ber-Stride Tercadang {#reserved-stride-fatref-layout}

Slice tak-berukuran berjalan melintasi VBC sebagai deskriptor `FatRef<T>` 32-byte (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Offset   Ukuran Field              Arti
------   ------ -----              ----
0x00     8 B    ptr                Pointer data berdampingan (basis + header atau data pendukung)
0x08     4 B    generation         Generasi alokasi CBGR yang diharapkan
0x0C     4 B    epoch_and_caps     Bit 0..15: kapabilitas | Bit 16..31: epoch
0x10     8 B    metadata           Jumlah elemen (slice) atau pointer vtable (dyn)
0x18     4 B    offset_from_base   Offset byte dari basis alokasi (subslice)
0x1C     4 B    reserved           Format penyimpanan: 0 = slot Value, 1/2/4/8 = int terpaket,
                                   0x84/0x88 = Float32/Float64 terpaket
```

Baik `RefSlice` maupun konsumen slice (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) berkonsultasi dengan satu pengklasifikasi kontainer terpadu (`emit_container_view`) yang mencakup sel slice kanonik 24-byte (`{data@0, len@8, elem@16}`), paket `BYTE_SLICE` bertanda (dihasilkan oleh `Text.as_bytes()`), dan objek `List`, sambil menghormati stride elemen statis yang dipancarkan oleh frontend kapan pun tipe array diketahui secara statis.

### Ekstraksi Pointer, Unsizing, dan Peminjaman Rekaman {#pointer-extraction-unsizing-and-record-borrowing}

- **Koersi subslice**: `&arr` / `&mut arr` polos pada `[T; N]` apa pun melakukan unsizing melalui `RefSlice` ke `FatRef` bertanda-stride yang persis sama dengan `&arr[..]` / `&mut arr[..]`. Menulis `&buf[..]` / `&mut buf[..]` tetap menjadi ejaan paling jelas pada batas FFI.
- **`.as_ptr()` / `.as_mut_ptr()`**: mengembalikan pointer data elemen pertama yang berdampingan baik pada subslice `&[Byte]` / `&mut [Byte]` maupun array `[Byte; N]` terpaket.
- **Jangan pernah melakukan `transmute` pada slice**: `transmute(slice)` menafsirkan ulang bit deskriptor `FatRef` 32-byte alih-alih mengekstrak `slice.ptr`, menyebabkan penulisan C merusak deskriptor alih-alih buffer.
- **Terima slice, jangan pernah pointer mentah, dalam pembungkus aman**: pembungkus FFI yang aman mengambil `&[Byte]` / `&mut [Byte]` dan memanggil `.as_ptr()` / `.as_mut_ptr()` di dalam pembungkus.
- **Skalar dan rekaman bukanlah buffer byte tak-bertipe**: jangan pernah melakukan cast `&scalar as &unsafe Byte` atau `&record as &unsafe Byte` untuk payload `void*` mentah — serialisasikan byte tak-bertipe ke dalam `[Byte; N]` terpaket. Untuk struct C bertipe, deklarasikan `@repr(C)`: akses field pointer `(*p).field` menggunakan offset byte ABI target, dan panggilan asing bertanda-tangan tetap yang meminjam rekaman `@repr(C)` konkret dari field Boolean dan bilangan bulat memaketkan slot kata Verum-nya ke dalam temporer C yang sejajar serta menyalin kembali field yang dapat diubah saat kembali.
- **Parameter keluar dapat-diubah untuk alias pointer-mentah**: mengambil `&mut handle as *mut Handle` pada lokal atau parameter dapat-diubah yang tipenya adalah alias pointer-mentah (seperti `type Handle is *mut Byte;` atau `PthreadT`) mengalamatkan slot tumpukan pengikatan alih-alih nilai pointer yang tersimpan, memungkinkan parameter keluar C (`*mut Handle`) menulis kembali handle secara bersih di kedua tingkat sambil mempertahankan pemeriksaan peminjaman tak-berubah pada `&ptr`.

### Tata Letak `sockaddr` Per-Platform {#per-platform-sockaddr-layout}

Serialisasi alamat soket (`serialize_socket_addr` dan `deserialize_socket_addr` di `core/net/udp.vr` dan `core/net/tcp.vr`) harus cocok dengan tata letak byte kernel target:

| Offset | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` untuk IPv4, `28` untuk IPv6) | `sin_family` byte rendah (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | `sin_family` byte tinggi (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 oktet IPv4) | `sin_addr` (4 oktet IPv4) |
| `8..15` | `sin_zero` (8 byte nol) | `sin_zero` (8 byte nol) |

Membaca byte `0` di macOS mengembalikan `sin_len` (`16`), bukan `AF_INET`; cabang `@cfg(target_os = ...)` berpagar-platform memastikan baik serialisasi maupun deserialisasi sepakat dengan kernel.

---

## 6. Invarian Lowering Lintas-Target (`target_triple.rs`) {#cross-target-lowering}

Setiap keputusan per-platform dalam emisi IR LLVM — nomor syscall, tata letak `sockaddr`, konstanta opsi soket, pengakses `errno`, primitif futex, dan batas bawah heap kelayakan-pointer — **harus memeriksa target triple modul LLVM**, tidak pernah gerbang Rust host `#[cfg(target_os = "...")]` atau `#[cfg(target_arch = "...")]`.

:::warning{title="Gerbang #[cfg] Host Merusak Kompilasi Silang"}
`#[cfg(target_os = "...")]` host terikat saat `verum_codegen` itu sendiri dikompilasi, bukan saat program pengguna diturunkan. Kompilator macOS yang menargetkan Linux aarch64 akan memancarkan panggilan `libSystem` Darwin dan konstanta `CLOCK_MONOTONIC` Darwin alih-alih syscall `svc #0` Linux (`SYS_clock_gettime = 113` di aarch64 vs. `228` di x86_64); kompilator Linux yang menargetkan Darwin akan memancarkan trap kernel Linux mentah ke dalam biner Mach-O.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` adalah satu-satunya API inspeksi kanonik:

| API Pembantu | Cakupan | Apa yang Dipilihnya |
|---|---|---|
| `target_is_linux(module)` | `Module` LLVM | Lowering tanpa-libc `syscall` / `svc #0` langsung |
| `target_is_darwin(module)` | `Module` LLVM | ABI `libSystem.B.dylib` Apple (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | `Module` LLVM | ABI `kernel32.dll` + `ntdll.dll` |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | `Module` LLVM | Keluarga ABI BSD (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | `Module` LLVM | Tabel syscall spesifik-arsitektur dan lowering instruksi |
| `target_supports_native_futex(module)` | `Module` LLVM | `__ulock_wait`/`__ulock_wake` Darwin atau `SYS_futex` Linux x86_64/aarch64 |
| `heap_floor(module)` | `Module` LLVM | Batas bawah kelayakan-pointer (`0x1_0000_0000` di Darwin; `0x1_0000` di tempat lain) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | String triple mentah | Seleksi flag linker dan runtime pra-modul |

---

## Lihat Juga {#see-also}

- [Bytecode VBC](/id/docs/architecture/vbc-bytecode) — pengkodean instruksi, tabel opcode yang diperluas, dan format wire bytecode.
- [Internal CBGR](/id/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>`, dan mekanika pemeriksaan generasi.
- [Codegen](/id/docs/architecture/codegen) — pipeline lowering VBC-ke-LLVM Tingkat 1.
- [Arsitektur Tanpa Libc](/id/docs/architecture/no-libc-architecture) — batas OS program terkompilasi yang ketat dan alur kerja verifikasi.
- [Arsitektur Cincin Pustaka Standar](/id/docs/architecture/stdlib-ring-architecture) — pelapisan sembilan cincin `core/` dan prakompilasi `.vbca`.