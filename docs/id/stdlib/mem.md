---
sidebar_position: 4
title: mem
description: Referensi Generasional Berbasis Kapabilitas — Heap, Shared, alokator, operasi mentah.
status: partial
status_detail: "Tata letak ThinRef/FatRef CBGR, masker kapabilitas, arena generasional, pointer bahaya, reklamasi epoch, dan kelas ukuran alokator memiliki cakupan interpreter dan natif berstatus partial di seluruh core-tests/mem/*."
locale: "id"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/id/docs/stdlib/mem"
---

# `core.mem` — Manajemen memori {#core-mem-memory-management}

`core.mem` adalah lapisan manajemen memori **Cincin 1 (`platform`)** yang mengimplementasikan CBGR (Capability-Based Generational References / Referensi Generasional Berbasis Kapabilitas), representasi referensi tiga tingkat (`ThinRef`, `FatRef`), atenuasi kapabilitas, reklamasi epoch dan pointer bahaya (hazard-pointer), arena bump generasional, serta tumpukan alokator bergaya Mimalloc (`Segment`, 73 kelas ukuran, `LocalHeap` lokal-thread).

- **Jalur mount:** `mount core.mem.{...};` (untuk ekspor ulang akar) atau submodul eksplisit seperti `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator`, dan `core.mem.arena`.
- **Kapan menggunakan `core.mem` vs `core.base`:** Kode aplikasi umumnya mengalokasikan melalui `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, dan referensi bertipe dari [`core.base`](/id/docs/stdlib/base) (di dalam `core.prelude`). Gunakan `core.mem` saat menulis alokator kustom, arena bercakupan, pembaca bebas-kunci yang dilindungi pointer bahaya, logika atenuasi kapabilitas, atau diagnostik runtime.

## Memilih strategi alokasi {#choosing-an-allocation-strategy}

| Kebutuhan | Tipe / Modul | Cakupan & beban tambahan |
|---|---|---|
| Nilai tunggal milik heap | `Heap<T>` (`core.base` / prelude) | Pemilik tunggal, drop deterministik, dilacak CBGR |
| Kepemilikan bersama lintas tugas | `Shared<T>` / `Weak<T>` (`core.base` / prelude) | Refcount atomik + referensi lemah pemecah siklus |
| Alokasi massal per permintaan/frame yang dibebaskan bersama | `GenerationalArena` (`core.mem.arena`) | Alokasi bump cepat + `reset()` seluruh arena |
| Pembacaan konkuren bebas-kunci dengan pembebasan tertunda | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Reklamasi bebas-kunci yang aman tanpa kunci global |
| Atenuasi hak baca/tulis/delegasi pointer mentah | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Pemeriksaan bitmask kapabilitas eksplisit |
| Alokasi slab / kelas ukuran kustom | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 kelas ukuran bergaya Mimalloc untuk internal runtime |

## Mulai cepat {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Status modul {#module-status}

Setiap modul sumber `core.mem` membawa deklarasi `@arch_module(..., lifecycle: Lifecycle.Definition)`
di dalam sumbernya bersama cakupan kesesuaiannya di bawah `core-tests/mem/`.
Tabel di bawah mencatat siklus hidup yang dideklarasikan setiap submodul dan cakupan
kesesuaian runtime saat ini di seluruh Tingkat 0 (`--interp`) dan Tingkat 1 (`--aot`).

| Sumbu | Simbol | Arti |
|---|---|---|
| **Tingkat** | `--interp` ✓ / `--aot` ✓ | Kedua tingkat menjalankan permukaan publik modul; `--interp` wajib, `--aot` melacak kesetaraan natif. |
| **Cakupan pengujian** | full / partial / none | "Full" mensyaratkan rangkaian unit, properti, integrasi, dan regresi di bawah `core-tests/<x>/<y>/`. |

### Status per modul `core.mem` {#core-mem-per-module-status}

Tabel ini mencerminkan siklus hidup `@arch_module` yang dideklarasikan di setiap berkas sumber
ditambah status cakupan pengujian di `core-tests/mem/`.

| Berkas | Siklus Hidup | Tingkat | Pengujian | Catatan |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/capability/` — bit kapabilitas, mask, dan hukum atenuasi |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/header/` — tata letak `AllocationHeader` 32-byte dan aksesor generasi/epoch |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/size_class/` — pencarian kelas ukuran, penyelarasan, dan ukuran header halaman |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/thin_ref/` — bolak-balik bidang konstruktor, `.message()`, dan `.eq()` tercakup di bawah interpreter |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/fat_ref/` — tata letak referensi gemuk (fat-reference) 32-byte dan aksesor metadata |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/hazard/` — `hazard_stats()`, `force_reclaim_all()`, dan `cleanup_thread_hazards()` langsung lolos di bawah interpreter |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/epoch/` — permukaan baca dan tulis tercakup; pemajuan epoch berbagi sel skalar dan operasi atomik yang sama dengan `current_epoch` dan pembantu reset |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/allocator/` — bentuk statis dan bolak-balik `cbgr_alloc` langsung melalui `Heap<T>` / `Shared<T>`; `realloc` lintas batas, alokator konteks, dan sapuan penuh AOT masih parsial |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — konstanta, konstruktor `ArenaConfig` (`default`, `fixed`, `custom`), payload varian `ArenaError`, serta pertumbuhan berpotongan langsung, snapshot/restore, dan siklus hidup reset |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/segment/` — potongan 32 MiB bergaya Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/heap/` — jalur cepat lokal thread, `Heap.new` langsung, varian `HeapError`, bidang `HeapStats`, konversi `From<SegmentError>`, dan kunci pengodean pointer entropi OS (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/diagnostics/` — permukaan pengamat baca-saja |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit/` — kejadian transisi kapabilitas |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit_ring/` — ring SPMC bebas kunci |
| `mem_raw.vr` (di `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` dan primitif muat/simpan mentah — lihat `core-tests/intrinsics/` |
| `mod.vr` (akar modul) | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/mod/` — tipe akar modul (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), aksesor tingkat eksekusi, dan ekspor ulang payung (termasuk `init_encoding_keys` dan `encoding_keys_are_seeded`) melalui `mount core.mem.{Name}` |

Modul naik tingkat ke `--interp` ✓ · `--aot` ✓ setelah rangkaian pengujian unit, properti,
integrasi, dan regresi lolos pada kedua tingkat.

### Batas cakupan {#coverage-boundaries}

Kontrol iterator yang terfokus memiliki hasil interpreter dan natif yang cocok:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Hal ini tidak membuktikan setiap jalur adaptor iterator atau konstruktor. Tingkat
referensi, `Heap<T>`, permukaan arena, dan epoch memiliki rangkaian kesesuaian
interpreter; cakupan natif harus dibuktikan untuk API spesifik yang
sedang digunakan. Lihat rangkaian kesesuaian masing-masing modul di bawah `core-tests/mem/`
untuk cakupan pastinya.

## Permukaan API per berkas {#file-by-file-api-surface}

| Berkas | Isinya |
|---|---|
| `allocator.vr` | protokol `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (metadata CBGR 32-byte), alias `MemValidationError` / `ValidationError`, bit `FLAG_*` |
| `thin_ref.vr` | `ThinRef<T>` (16 byte), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 byte) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — pelacakan epoch dan callback invalidasi |
| `capability.vr` | `MemCapability` + bit `CAP_*`, pembantu containment/atenuasi/delegasi/pencabutan/validasi, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — arena bump byte dengan pertumbuhan penyemat berpotongan dan invalidasi generasi O(1) |
| `segment.vr` | `Segment` — wilayah virtual 32 MiB, bergaya mimalloc |
| `size_class.vr` | tabel kelas ukuran 73-bin (bergaya Mimalloc); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — alokasi lokal thread; kunci pengodean pointer freelist `init_encoding_keys` / `encoding_keys_are_seeded` |
| `diagnostics.vr` | permukaan pengamat `MemHeaderView` baca-saja; `live_allocations` |
| `cap_audit.vr` | tipe kejadian transisi kapabilitas `CapEvent` |
| `cap_audit_ring.vr` | buffer ring SPMC bebas kunci untuk `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (di `core.intrinsics.runtime`, bukan `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — semuanya menerima alamat |

---

## Referensi — tiga tingkat {#references-three-tiers}

### `ThinRef<T>` — 16 byte {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bit 0-15: flag kapabilitas; bit 16-31: epoch
};
```

Digunakan untuk `&T` ketika `T: Sized`. `generation` dan `epoch_and_caps`
ditetapkan saat pembuatan referensi; pemeriksaan CBGR membandingkannya dengan
`AllocationHeader` alokasi selama validasi. Validasi natif memeriksa
keanggotaan alokasi aktif di bawah kunci bucket registri alokasi
sebelum membaca generasi bukan nol, epoch, dan irisan kapabilitas cuplikan
serta saat ini — mencegah kesalahan bahkan setelah alokator
melepaskan halaman OS. Dereferensi terperiksa melalui
`ThinRef<T>.try_deref(&self)` atau `deref_thin` mengembalikan `ThinRefGuard<T>`
`affine` tercakup yang mempertahankan slot bahaya terpublikasinya di seluruh pembacaan
hingga dilepaskan (drop).

Referensi mengemas **kapabilitas rendah, epoch tinggi**: `pack_epoch_caps`
(`capability.vr`) adalah `((epoch as UInt32) << 16) | (caps as UInt32)`. Baca
keduanya dengan `unpack_epoch` / `unpack_caps`, atau dengan aksesor `.epoch()` /
`.capabilities()` pada referensi, alih-alih menggeser bit secara manual.

### `FatRef<T>` — 32 byte {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // dihapus ke Byte; tipe elemen tetap berada di `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bit 0-15: kapabilitas; bit 16-31: epoch
    metadata: Int,            // panjang irisan, pointer vtable dyn-protocol, dll.
    offset_from_base: UInt32, // bukan nol untuk referensi interior
    reserved: UInt32,         // format penyimpanan irisan
};
```

Cuplikan irisan (slice) menyimpan jumlah elemennya dan offset byte dari alokasi awal. Format penyimpanannya mencatat seberapa jauh jarak antar elemen dalam memori. Nol menandakan slot nilai delapan byte, 1, 2, 4, dan 8 menandakan bilangan bulat terkemas, serta `0x84` dan `0x88` menandakan float terkemas. Metadata objek protokol menyimpan pointer vtable-nya. Operasi irisan menerima `FatRef<[T]>`.

Untuk alokasi CBGR yang masih hidup, konstruktor tidak aman `fat_ref_from_heap` membaca generasi, epoch, dan hak saat ini dari header alokasi. Berikan jumlah elemen yang diinisialisasi, hak yang diminta, dan format penyimpanan yang sebenarnya. `slice_view` dan `split_at` mempertahankan identitas tersebut dan menghitung offset dalam byte, termasuk untuk irisan bersarang.

Teruskan penyangga bertipe asli saat mengakses sebuah elemen. `read_element` menyalin nilai yang tipenya mengimplementasikan `Copy`. Kedua pengunjung (visitor) menerima irisan elemen tunggal, bersama untuk `with_element` dan eksklusif untuk `with_element_mut`. Dalam contoh ini penulisan mencapai indeks 3 dari penyangga asli.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

Pencabutan juga meminjam penyangga asli. Dengan hak pencabutan, `snapshot.revoke(backing)` membatalkan setiap salinan dan sub-irisan dari generasi tersebut. Pencabutan berulang mengembalikan sebuah galat.

Pembawa fisik memiliki tata letak yang ditunjukkan di atas. Kueri bytecode seperti `FatRef<[Int]>.size` memerlukan bukti tata letak target untuk representasi C ini. Citra tanpa bukti tersebut melaporkan `unresolved declared type layout`.

### `AllocationHeader` — 32 byte, selaras cache {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // offset  0 — byte payload, header dikecualikan
    alignment:      UInt16,   // offset  4 — penyelarasan yang diminta (divalidasi <= 4096)
    base_offset:    UInt16,   // offset  6 — alamat header - basis malloc
    generation:     UInt32,   // offset  8 — atomik; dinaikkan saat pembebasan (HOT)
    epoch_and_caps: UInt32,   // offset 12 — atomik; epoch rendah, kapabilitas tinggi
    type_id:        UInt32,   // offset 16
    flags:          UInt32,   // offset 20
    ref_count:      UInt32,   // offset 24 — atomik; sebuah alokasi dimulai dari 1
    total:          UInt32,   // offset 28 — kelonggaran depan + header + payload
};
```

Tepat 32 byte, selaras 32-byte, dan urutan bidangnya ADALAH urutan byte-nya —
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) dan `_CAPABILITIES_OFFSET` (14) mengindeks
langsung ke `epoch_and_caps` header pada target little-endian.
Representasi header alokasi ini berbeda dari cuplikan referensi.
Baca bidang header melalui `load_epoch()` dan `load_capabilities()`; pembantu
kemas/urai referensi hanya berlaku pada cuplikan ThinRef dan FatRef.

Ditempelkan di depan setiap alokasi yang dilacak CBGR. Header berada di
baris cache yang sama dengan (atau berdekatan dengan) objek, sehingga pemeriksaan CBGR
biasanya merupakan hit L1 yang panas.

### Validasi referensi {#reference-validation}

Akses yang aman mengharuskan metadata alokasi tetap hidup sepanjang validasi
dan akses memori berikutnya. Untuk alokasi yang masih hidup, pemeriksaan membandingkan
generasi bukan nol dan epoch referensi dengan header alokasi, lalu
mengiris kapabilitas referensi dengan kapabilitas pemilik saat ini.
Pembacaan memerlukan Read; mutasi juga memerlukan Write. Kapabilitas yang telah dicabut
tidak dapat dipulihkan dengan membuat referensi bidang dari cuplikan yang lebih lama.

Pada AOT natif Tingkat 1, validasi CBGR (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) dan
pencabutan (`verum_cbgr_invalidate`) memverifikasi keanggotaan alokasi aktif di bawah
kunci bucket registri alokasi sebelum membaca bidang generasi, epoch, atau
kapabilitas. Memeriksa keanggotaan di bawah kunci mencegah kesalahan pada
alokasi yang tidak dipetakan atau dilepaskan (termasuk halaman besar yang tidak dipetakan OS) dan
menghilangkan kondisi balap TOCTOU pensiun serentak tanpa penyembunyian sinyal atau
pembacaan header pasca-validasi yang tidak diperiksa. Interpreter juga memeriksa
registri alokasinya sebelum membaca header alokasi jembatan.

Desain runtime menargetkan pemeriksaan CBGR di bawah 15 ns. Itu adalah anggaran
kinerja, bukan jaminan untuk setiap backend atau bukti keamanan memori.

---

## `Heap<T>` — alokasi milik tunggal {#heap-unique-owned-allocation}

`Heap<T>` dan `Shared<T>` dideklarasikan di `core.base.memory`, bukan di
`core.mem` — pasang dari `core.base` (`mount core.base.{Heap, Shared};`).
Keduanya didokumentasikan di sini karena tata letaknya adalah tripel CBGR
(`ptr`, `generation`, `epoch`) dan setiap operasi pada keduanya melewati
alokator `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // panik saat OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### Kepemilikan {#ownership}

`Heap<T>` memiliki pemilik afine (affine). Argumen berdasarkan nilai memindahkan pemilik tersebut.
Meminjam dengan `&Heap<T>` atau `&mut Heap<T>` mempertahankan kepemilikan pada pemanggil.
Pengikatan terinferensi seperti `let item = Heap.new(value)` membawa kontrak
kepemilikan yang sama seperti pengikatan bertipe eksplisit.

`into_raw` memindahkan alokasi ke pemanggil. Untuk mengambilnya kembali, teruskan
pointer yang sama persis satu kali ke `Heap.from_raw` dengan tipe elemen aslinya.

Sebuah heap dapat memiliki fungsi atau closure. Tanda tangannya yang tersimpan mencakup
tipe parameter dan tipe kembalian, konteks yang diperlukan, serta apakah fungsi dapat
ditangguhkan (suspend). Operasi yang mengharapkan tanda tangan berbeda gagal sebelum
callback tersimpan dilepaskan. Sebuah closure menjaga nilai tangkapannya tetap hidup hingga
pemilik terakhirnya melepaskannya.

`List<Heap<T>>` memiliki setiap alokasi yang dimasukkan ke dalamnya. Meneruskan nilai
heap bernama ke `push` memindahkan tanggung jawab untuk melepaskan alokasi tersebut,
termasuk ketika fungsi pengirim kembali sebelum daftar dibaca.

### Introspeksi {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // membocorkan; mengembalikan mut ref berumur statis
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // epoch header, bukan epoch referensi
```

### Implementasi {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (jika `T: Clone`),
`Debug`, `Display` (keduanya jika `T` mengimplementasikannya), `Eq`, `Ord`, `Hash`,
`Default` (jika `T: Default`).

Implementasi `Heap<T>.clone()` yang dideklarasikan mengalokasikan `Heap` baru
yang berisi hasil dari `T.clone()`. Alokasi baru tersebut tidak membuat
hasilnya independen secara rekursif: referensi bersarang dan pegangan `Shared`
tetap mempertahankan pembagian yang ditentukan oleh kontrak kloningnya masing-masing.
Lihat [kedalaman penyalinan](/id/docs/language/memory-model#copy-depth); `T: Clone` saja
tidak menjanjikan cuplikan yang terisolasi secara mendalam atau dukungan di setiap backend.

Interpreter menolak `Heap.clone()` eksplisit pada alokasi CBGR
natifnya dengan diagnostik tata letak pembawa; alokasi CBGR natif
tidak mendukung `Heap.clone()` di dalam interpreter.
[Pemeriksaan pembawa interpreter](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — penghitungan referensi secara atomik {#shared-atomically-ref-counted}

Setiap pemanggilan `Shared.new(value)` yang berhasil membuat alokasi terpisah.
Mengkloning sebuah pegangan (handle) menambahkan pemilik kuat pada alokasi yang sama. Jika `s` dimulai sebagai
pemilik tunggal, `s.ptr_eq(&copy)` mengembalikan `true` untuk `let copy = s.clone();`.
Hitungan kuat naik dari satu menjadi dua dan kembali ke satu ketika `copy` keluar dari cakupan.

Sebuah modul yang mendeklarasikan `Shared<T>` miliknya sendiri dapat mengimpor tipe standar dengan
`mount core.base.memory.Shared as SharedAllocation;`. Di dalam modul tersebut,
`SharedAllocation.new(37)` memanggil konstruktor standar dan `Shared.new(36)`
memanggil konstruktor yang dideklarasikan secara lokal.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // menaikkan hitungan referensi
s.downgrade() -> Weak<T>            // tidak menaikkan hitungan kuat
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; TIDAK mengatakan apa pun tentang weak
s.get_mut() -> Maybe<&mut T>        // Some ketika strong == 1 DAN weak == 0
s.make_unique() -> &mut T           // clone-on-write; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok ketika unik
s.ptr_eq(&other) -> Bool            // alokasi yang sama, bukan nilai yang sama
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Kedua kondisi tersebut berbeda: setelah satu kali `downgrade()`,
`is_unique()` tetap `true` (hitungan kuat masih 1) sementara `get_mut()`
mengembalikan `Maybe.None` karena ada pengamat lemah.

`Weak<T>` membawa tripel yang sama dan tidak menjaga nilainya tetap hidup:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some selama target masih hidup
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Menyalin pegangan lemah menaikkan `weak_count()` sebesar satu. Melepaskan salinan tersebut
melepaskan satu pengamat. Alokasi tetap tersedia bagi pengamat lain
setelah pemilik kuat terakhir dilepaskan, dan `upgrade()` kemudian mengembalikan `Maybe.None`.

---

## Protokol alokator {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Ada dua hal penting mengenai tanda tangan tersebut:

* protokol mengambil **`size` dan `align` secara terpisah**, bukan `Layout` —
  `Layout` adalah tipe pembantu yang digunakan oleh kode kontainer, bukan bagian dari
  protokol ini;
* `alloc` mengembalikan **tripel** `(ptr, generation, epoch)`, bukan
  pointer telanjang. Ketiganya adalah komponen pointer, generation, dan epoch
  yang dibutuhkan untuk membangun `ThinRef` tervalidasi secara langsung dari
  jawaban alokator alih-alih membaca kembali header.

`GlobalAllocator` adalah implementasi bawaannya; ia meneruskan ke
`cbgr_alloc` dan rekan-rekannya di bawah ini.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // byte
    public align_: Int,   // byte (pangkat 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // panik pada input tidak valid
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // dapat gagal
    fn from_size(size: Int) -> Layout                       // penyelarasan alami
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // tata letak [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // tata letak berurutan
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` panik pada penyelarasan yang tidak valid (tidak positif atau
bukan pangkat 2) atau ukuran negatif — gunakan `try_from_size_align` pada batas
kepercayaan mana pun (FFI, input terdeserialisasi).

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // dapat dibaca manusia
```

Mengimplementasikan `Display` (dirutekan melalui `.message()`), `Debug`, dan `Eq`
(per varian; varian yang membawa payload membandingkan payload).

### Alokator bawaan — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Pelepasan dan pengubahan ukuran mentah memerlukan cakupan `unsafe`. Pemanggil secara eksklusif
memiliki blok yang masih hidup, menyediakan ukuran aslinya saat mengubah ukuran, dan mengakhiri semua
penggunaan alamat lama saat berhasil. Pengubahan ukuran yang gagal membiarkan alokasi
asli tetap tersedia. `cbgr_dealloc` membaca ukuran dari header alokasi.

### Alokator tercakup konteks {#context-scoped-allocator}

Sebuah fungsi mendeklarasikan `using [AllocationContext]` untuk menggunakan alokator pemanggil. Ikat instansinya dengan `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. Cakupan bersarang dapat menyediakan instansinya sendiri. Meninggalkan cakupan tersebut memulihkan penyedia yang melingkupinya.

`alloc`, `alloc_zeroed`, dan `realloc` mengembalikan pointer mentah yang dapat ditulis, generasi alokasi, dan epoch. Teruskan kembali pointer tersebut ke alokator yang sama. Untuk `MemStackAllocator`, `reset()` membuat byte yang dicadangkan tersedia untuk digunakan kembali dan `shutdown()` melepaskan blok penyangga. Selesaikan penggunaan pointer yang masih tersisa terlebih dahulu. Arena memiliki satu pemilik. Melepaskannya akan melepaskan blok penyangga.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Penyimpanan mentah lebar tetap (`store_byte`, `store_i32`, `store_i64`, dan `*ptr = value` mentah)
melacak izin tulis slot lokal secara natif di AOT Tingkat 1 maupun
Tingkat 0, menolak penulisan melalui pointer yang diturunkan dari peminjaman baca-saja sambil
mempertahankan izin tulis alokasi yang disimpan di seluruh `retain_copy`.

### Statistik heap slab {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` membuat heap eksplisit (bersama
`TieredAllocator`, `SimpleAllocator`, dan `MemStackAllocator`). Cuplikan
`stats() -> AllocStats`-nya menghitung alokasi yang berhasil, dealokasi,
pemetaan besar langsung, akumulasi byte yang diminta, dan halaman slab yang
saat ini dipetakan. `mapped_slab_pages()` di seluruh proses menghitung pemetaan
slab di seluruh heap ini. Halaman kosong dapat tetap dipetakan untuk digunakan
kembali. Panggil `release_empty_pages()` pada pemilik untuk mengumpulkan slot
yang dikembalikan dan melepas pemetaan halaman kosong. Hasil yang berhasil
memberikan jumlah halaman yang dilepaskan.

Untuk blok hidup yang diperoleh langsung dari `cbgr_alloc` atau `cbgr_realloc`, `get_header_from_ptr` yang tidak aman membaca header CBGR sebarisnya.

---

## Penyelarasan {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Tidak ada `is_aligned(value, align)` — ujilah sebagai
`align_down(value, align) == value`. Predikat tingkat pointer berada di
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Pointer bahaya {#hazard-pointers}

Pembaca memanggil `acquire_hazard(ptr)`, memeriksa ulang sumber bersama yang menyuplai pointer tersebut, dan menjaga `HazardGuard` yang dikembalikan tetap hidup sepanjang akses. Setiap thread dapat memegang delapan pelindung (guard). Melepaskan (drop) pelindung membebaskan slotnya untuk segera digunakan kembali, dalam urutan apa pun. Metode pengonsumsi `guard.release()` mengakhiri perlindungan secara eksplisit, dan `guard.release_in_place()` menghapus publikasi secara idempoten (digunakan oleh drop pembungkus seperti `ThinRefGuard<T>`).

Thread pemilik menghapus alokasi dari publikasi bersama sebelum memanggil `unsafe { retire_hazard(ptr, size); }` tepat satu kali. Teruskan blok yang diperoleh dari `core.mem.allocator.cbgr_alloc` atau intrinsik tingkat rendah `core.intrinsics.runtime.cbgr.cbgr_allocate` beserta ukuran positif aslinya. Pemindaian melepaskan penyimpanan CBGR yang mendasarinya setelah pelindung terakhir yang melindungi alamat tersebut dilepaskan. `force_reclaim_all()` memindai pemensiunan tertunda dari semua thread. `cleanup_thread_hazards()` melepaskan pendaftaran thread pemanggil. Pelindung yang tetap hidup terus melindungi alokasinya.

Dereferensi terperiksa melalui `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` atau `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` mengembalikan `ThinRefGuard<T>` `affine` tercakup (mengimplementasikan `Deref<Target = T>`, `as_ref`, `as_ptr`, `release`, dan `Drop`). Setelah menolak pointer null dan kapabilitas baca yang hilang, `try_deref` mempublikasikan pointer bahaya dengan pengurutan `SeqCst` sebelum menjalankan validasi generasi dan epoch penuh pada setiap tingkat eksekusi termasuk AOT (tanpa pintasan null-saja), dan mempertahankan slot bahaya terpublikasi di dalam `ThinRefGuard<T>` di seluruh pembacaan hingga pelindung dilepaskan. Peminjaman yang diturunkan melalui `*guard` atau `guard.as_ref()` terikat secara statis pada cakupan pelindung (`E312` menolak peminjaman yang lolos). `Heap<T>.drop` dan `cbgr_dealloc` mengoordinasikan pemensiunan melalui `core.mem.hazard`: generasi dicabut segera sementara penghancuran payload dan dealokasi fisik ditangguhkan hingga semua pelindung bahaya aktif dilepaskan, mengambil kembali secara deterministik ketika pelindung pelindung terakhir dilepaskan.

### Domain bahaya, pelindung, dan API pemensiunan CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats`, dan `force_reclaim_all` diekspor ulang di `core.mem`. Pasang `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards`, dan konstanta penyetelan langsung dari `core.mem.hazard`.

```verum
// Handle domain bahaya di seluruh proses (pasang dari core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // fetch-add AcqRel; mengembalikan epoch sebelumnya
    public fn current_epoch(&self) -> Int;   // pemuatan Acquire
}

// Pemeriksaan jalur cepat: true setelah ada thread yang mempublikasikan pointer bahaya
public fn hazard_domain_active() -> Bool;

// Pelindung publikasi slot-tunggal affine
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // idempoten; memicu reklamasi jika ada pemensiunan tertunda
}

// Akuisisi, pemensiunan, reklamasi, dan pembongkaran thread
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Fungsi | Perilaku |
|---|---|
| `retire_hazard(ptr, size)` | Membatalkan validitas generasi CBGR dan mengantrekan `ptr` (dari `cbgr_alloc` atau `core.intrinsics.runtime.cbgr.cbgr_allocate`) untuk `cbgr_deallocate` tertunda; memicu `force_reclaim_all()` setelah `RETIRED_THRESHOLD` tercapai. Panik jika `ptr` null atau `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Digunakan oleh `cbgr_dealloc`. Mengambil jalur cepat langsung ke `cbgr_deallocate` ketika tidak ada domain bahaya yang aktif; jika tidak, mencabut generasi (`SeqCst`) dan membebaskan segera jika tidak terlindungi, atau mengantrekan jika ada `HazardGuard` hidup yang menyematkan `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Digunakan oleh `Heap<T>.drop`. Mencabut generasi (`SeqCst`) terlebih dahulu, lalu menjalankan `drop_fn(ptr)` dan `cbgr_deallocate` segera saat tidak terlindungi, atau menunda penghancuran payload maupun dealokasi hingga pelindung terakhir yang melindungi dilepaskan. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Memajukan atau membaca penghitung epoch domain bahaya secara atomik (`AcqRel` / `Acquire`). |

### Observabilitas — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // alamat terproteksi bukan-null yang berbeda di seluruh thread
    retired_count:   Int,    // pemensiunan tertunda di seluruh thread
    thread_count:    Int,    // thread terdaftar
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Konstanta {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // jumlah slot per-thread
const RETIRED_THRESHOLD:          Int = 64;     // mengamortisasi biaya pemindaian
const MAX_THREADS:                Int = 256;    // batas global
```

---

## Manajer epoch {#epoch-manager}

Satu manajer global, dijangkau melalui statik `GLOBAL_EPOCH` alih-alih
melalui konstruktor `global()`:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Pembungkus tingkat modul atas statik yang sama — utamakan ini.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Penghitung epoch global dan wraparound dibaca dari manajer yang sama yang mencatat perubahan generasi. Pemajuan memperbarui penghitung sebelum memanggil callback yang terdaftar. Manajer mengambil cuplikan daftar callback-nya di bawah kunci dan melepaskan kunci sebelum memanggil callback. Menghapus callback mencegahnya bergabung dengan cuplikan berikutnya.

`MemHeaderView.from_header(&header)` menangkap flag alokasi saat cuplikan dibuat. Memanggil `flags()` pada cuplikan tersebut mengembalikan nilai yang ditangkap setelah perubahan berikutnya pada header.

Pencocokan epoch adalah bagian terpisah dari validasi cuplikan. Alokator
jembatan interpreter dan alokator CBGR natif menggunakan penerbit generasi berbatas:
alokasi menolak kelelahan (exhaustion) alih-alih melingkar (wrap), dan memensiunkan alokasi
menetapkan generasinya ke nol. Permintaan generasi eksplisit menggunakan penerbit
yang sama dan menimbulkan kegagalan runtime ketika habis; hal ini tidak mencabut alokasi
yang ada. Aturan-aturan ini tidak membuat metadata yang dilepaskan aman untuk diakses.

Untuk manajer epoch pustaka standar:

* penghitung bertipe **`UInt64`**, tetapi hanya 16 bit rendahnya yang mencapai
  referensi — itulah paruh `EPOCH_MAX: UInt16 = 0xFFFF` dari
  `epoch_and_caps`;
* ia maju ketika sesuatu memanggil `increment_epoch()`, bukan pada pengatur waktu.
  `DEFAULT_SYNC_INTERVAL = 1000` adalah jumlah **pemeriksaan** antar
  pemuatan ulang di `EpochCache` per-thread, bukan milidetik.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Kontrol epoch deterministik khusus pengujian
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Kapabilitas {#capabilities}

`core.mem.capability` (diekspor ulang sepenuhnya di `core.mem`) mendefinisikan kisi kapabilitas monotonik yang dibawa dalam 16 bit rendah dari setiap `ThinRef` dan `FatRef`. Kapabilitas hanya dapat dipersempit (atenuasi) — setelah dihapus, hak tidak dapat dipulihkan tanpa membuat referensi baru dari pemilik berhak lebih tinggi.

```verum
// Bitflag mentah, satu per kapabilitas.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // bit 8..15 belum ditetapkan

// Kombinasi bernama, didefinisikan berdasarkan bit di atas.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Pembungkus aman-tipe atas delapan bit kapabilitas memori.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Pembantu kapabilitas (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Semua fungsi pembantu di bawah ini diekspor ulang dari `core.mem`:

| Kategori | Fungsi | Semantik |
|---|---|---|
| **Containment** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true` ketika `(flags & cap) != 0`. |
| **Containment** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true` ketika setiap bit di dalam `required` ada pada `flags`. |
| **Atenuasi** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Hanya mempertahankan bit pada `flags & mask` (penyempitan monotonik). |
| **Atenuasi** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Menghapus bit yang ditentukan (`flags & !to_remove`). |
| **Predikat** | `can_delegate(flags: UInt16) -> Bool` | Menguji `CAP_DELEGATE`. |
| **Predikat** | `can_revoke(flags: UInt16) -> Bool` | Menguji `CAP_REVOKE`. |
| **Predikat** | `is_borrowed(flags: UInt16) -> Bool` | Menguji `CAP_BORROWED`. |
| **Predikat** | `can_mutate(flags: UInt16) -> Bool` | Mensyaratkan **baik** `CAP_MUTABLE` maupun `CAP_WRITE`. |
| **Predikat** | `can_execute(flags: UInt16) -> Bool` | Menguji `CAP_EXECUTE`. |
| **Delegasi** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Mengembalikan `Maybe.Some(requested)` jhj `can_delegate(parent_caps)` dan `has_all_capabilities(parent_caps, requested)`; jika tidak `Maybe.None`. |
| **Pencabutan** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Mengembalikan `Maybe.Some(caps & !to_revoke)` jhj `can_revoke(caps)`; jika tidak `Maybe.None`. |
| **Preset** | `owned_capabilities() -> UInt16` | Mengembalikan `CAP_OWNED`. |
| **Preset** | `shared_borrow_capabilities() -> UInt16` | Mengembalikan `CAP_BORROW_SHARED`. |
| **Preset** | `mutable_borrow_capabilities() -> UInt16` | Mengembalikan `CAP_BORROW_MUT`. |
| **Validasi** | `validate_read(flags: UInt16) -> Bool` | Mensyaratkan `CAP_READ`. |
| **Validasi** | `validate_write(flags: UInt16) -> Bool` | Mensyaratkan baik `CAP_WRITE` maupun `CAP_MUTABLE`. |
| **Validasi** | `validate_execute(flags: UInt16) -> Bool` | Mensyaratkan `CAP_EXECUTE`. |
| **Pengemasan** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Mengemas epoch pada bit 16..31 dan kapabilitas pada bit 0..15. |
| **Pengemasan** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Mengekstrak epoch 16-bit atas dari word referensi. |
| **Pengemasan** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Mengekstrak kapabilitas 16-bit bawah dari word referensi. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // tidak ada CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Disematkan pada 16 bit **rendah** dari bidang `epoch_and_caps` pada
referensi — `unpack_caps` adalah `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` dikompilasi menjadi referensi yang hanya mengaktifkan `CAP_READ`;
upaya memanggil metode tulis terkena pemeriksaan waktu kompilasi terhadap
himpunan kapabilitas yang disyaratkan metode tersebut.

---

## `GenerationalArena` {#generationalarena}

Sebuah **arena bump atas byte**, bukan slotmap: arena ini tidak generik, ia mengembalikan
alamat mentah (`Int`) alih-alih pegangan bertipe, dan tidak ada
`ArenaHandle`, `insert`, `get`, atau `remove`. Tidak ada yang dibebaskan secara individual —
`reset()` membebaskan semua potongan yang dipensiunkan, menggunakan kembali penyangga aktif, dan menaikkan
satu penghitung generasi bersama untuk membatalkan setiap referensi yang masih ada
ke dalam arena sekaligus.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // alamat; 0 jika gagal
a.alloc_aligned(size: Int, alignment: Int) -> Int // tidak ada pertumbuhan otomatis di jalur ini
a.reset()                     // membebaskan potongan pensiun, memakai ulang penyangga aktif, menaikkan generasi
a.destroy()                   // membebaskan semua potongan dan menandai arena telah dihancurkan

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Simpan dan kembalikan posisi bump di seluruh potongan dalam satu generasi.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false jika kedaluwarsa atau reset() terjadi di antaranya
```

### Pertumbuhan penyemat berpotongan {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` membuat arena berukuran tetap melalui
`ArenaConfig.fixed(capacity)`. Ketika dikonstruksi dengan `ArenaConfig` yang dapat tumbuh
(seperti `ArenaConfig.default()` atau
`ArenaConfig.custom(initial, max, growth)`), `alloc(size)` menggunakan
**pertumbuhan penyemat berpotongan** (chunked pinning growth): ketika potongan aktif tidak dapat memenuhi
permintaan, arena mengalokasikan potongan baru yang dinolkan dan menyematkan potongan
sebelumnya di tempat alih-alih memindahkan atau membebaskan memori sebelumnya. Oleh karena itu, pointer
mentah yang ada dan pegangan internal `ArenaRegion` tetap valid pada
alamat persisnya hingga diputar balik melalui `restore()`, dibatalkan melalui
`reset()`, atau dibebaskan melalui `destroy()`.

- `alloc(size)` tumbuh hingga `config.max_capacity` di seluruh potongan yang masih hidup;
  menetapkan `max_capacity == 0` di `ArenaConfig.custom` memilih **pertumbuhan
  tak berbatas** (dibatasi hanya oleh alokasi OS dan batas bilangan bulat).
- `alloc_aligned(size, alignment)` **tidak** memicu pertumbuhan otomatis — ia
  mengembalikan `0` ketika alokasi selaras melebihi kapasitas potongan aktif
  (atau ketika `alignment` tidak positif atau bukan pangkat dua).
  Tentukan kapasitas awal terlebih dahulu ketika alokasi membutuhkan penyelarasan di luar
  `ARENA_ALIGNMENT`.
- `used()` dan `capacity()` melaporkan total di **semua potongan yang masih hidup**
  (aktif ditambah potongan pensiun yang disematkan).
- `remaining()` melaporkan sisa byte **potongan aktif** sebelum
  pertumbuhan (`active_capacity - active_used`).
- `contains_ptr(ptr)` memeriksa keberadaan alamat di seluruh potongan
  aktif maupun semua potongan pensiun yang disematkan (hanya pemeriksaan alamat; tidak
  memvalidasi generasi).

### Cuplikan, reset, dan pembongkaran {#snapshots-reset-and-teardown}

`snapshot()` menangkap posisi arena di seluruh potongan (total byte terpakai,
indeks potongan aktif, offset potongan aktif, jumlah alokasi, generasi, dan
revisi putar balik). `restore(snap)` memutar balik melintasi batas potongan ketika
arena tumbuh setelah cuplikan: ia membebaskan potongan aktif dan potongan pensiun yang lebih baru,
memulihkan potongan cuplikan sebagai potongan aktif, dan mengembalikan
pointer bump serta `alloc_count`-nya. `restore` mengembalikan `false` jika
cuplikan kedaluwarsa (arena berbeda, ada `reset()` atau `destroy()` di antaranya,
atau cuplikan berasal dari cabang putar balik yang dibuang).

`restore` memutar balik **tanpa** menaikkan generasi, sehingga referensi mentah
ke rentang yang diputar balik menjadi tidak valid secara alamat (dan potongan yang dibebaskan
dilepas pemetaannya) tanpa gagal pada pemeriksaan generasi CBGR; pegangan internal `ArenaRegion`
juga mencatat revisi putar balik sehingga alokasi yang dibuang tidak pernah
dihidupkan kembali. `reset()` adalah operasi yang memajukan generasi agar CBGR
mendeteksi referensi kedaluwarsa: ia membebaskan semua potongan pensiun, menolkan pencatatan
pensiun, mengatur ulang pointer bump penyangga aktif dan `alloc_count` ke
`0` sambil menjaga penyangga aktif tetap terpetakan untuk digunakan kembali, serta menaikkan
`generation` dan `reset_count`.

`GenerationalArena` tidak memiliki implementasi `Drop`: panggil `destroy()`
secara eksplisit untuk membebaskan potongan pensiun maupun penyangga aktif dan menandai
arena telah dihancurkan (`is_destroyed() == true`).

`GenerationalArena` **tidak** mengimplementasikan `Allocator` — untuk memasang
alokator bump pada suatu cakupan, gunakan `MemStackAllocator` (lihat
[alokator tercakup konteks](#context-scoped-allocator)).

Arena adalah pilihan idiomatis untuk:
- Pohon AST (masa hidup parser)
- Objek mesin gim (tercakup frame)
- Data tercakup permintaan (tugas server web)

### Konfigurasi — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // byte
    max_capacity:     Int,    // byte; 0 = pertumbuhan tak berbatas
    growth_factor:    Int,    // persentase; 200 = berlipat ganda saat tumbuh
};
```

| Konstruktor | Awal / maks / pertumbuhan |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (tanpa pertumbuhan) |
| `ArenaConfig.custom(initial, max, growth)` | byte eksplisit; `max == 0` mengizinkan pertumbuhan tak berbatas |

### Galat — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // pemformat yang dapat dibaca manusia
```

Mengimplementasikan `Display` (dirutekan melalui `.message()`), `Debug` (merender
varian dan kurung kurawal payload), `PartialEq`, dan `Eq`.

### Konstanta {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = berlipat ganda
const ARENA_ALIGNMENT:        Int = 8;            // kata 64-bit
const ARENA_GEN_INITIAL:      Int = 1;            // cocok dengan CBGR GEN_INITIAL
```

---

## Alokator segmen (internal) {#segment-allocator-internal}

```verum
// Konstanta pemartisian
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Byte status irisan
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Jenis segmen
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // alias
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // bersama SliceInfo per-slice
```

Alokasi dikelompokkan ke dalam `BIN_COUNT` (73) kelas ukuran yang berjarak
~12,5% (`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats`, dan pembantu
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent` di `size_class.vr`). Objek kecil berasal dari
segmen lokal thread melalui `segment_alloc`; alokasi sedang / besar
dicatat secara terpisah.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Siklus hidup
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Kunci pengodean pointer freelist (diekspor ulang dari `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Alokasi (Tingkat-0: melalui CBGR `cbgr_alloc` alih-alih secara langsung)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Observabilitas
get_heap_stats() -> HeapStats
```

`heap_alloc` mengembalikan `(ptr, generation, epoch)`. Untuk alokasi slab, generasinya adalah generasi dasar halaman ditambah penghitung slotnya. Alokasi raksasa (huge) khusus mengambil kedua nilai tersebut dari header segmen. Teruskan generasi dan epoch yang tersimpan ke `heap_free_validated`. Setiap operasi heap meminjam heap thread saat ini selama pemanggilan berlangsung. Pemanggil yang mengambil referensi mutabel dengan `get_heap` harus melepaskannya sebelum operasi heap atau penonaktifan berikutnya. Alokasi pertama memperoleh ID thread saat ini dari OS. ID yang tidak tersedia menghasilkan `ThreadIdUnavailable`. Membaca statistik membiarkan heap yang belum diinisialisasi tetap tidak tersentuh.

`init_encoding_keys()` mengisi benih kunci pengodean pointer heap proses (`ENCODE_KEY`) dari sumber entropi OS melalui `core.sys.common.random_bytes`, melakukan percobaan ulang bukan-nol terbatas sebanyak 2 kali dan memasang kunci tersebut dengan compare-and-swap atomik (`AcqRel`/`Acquire`). Pemanggilan ini bersifat idempoten, dan setiap halaman slab yang diinisialisasi memiliki kuncinya sendiri yang dipilih, sehingga mencoba ulang sumber entropi tidak dapat membatalkan tautan freelist yang ada. `encoding_keys_are_seeded() -> Bool` adalah predikat status 1-bit yang melaporkan apakah kunci pengodean pointer heap proses telah diisi benihnya tanpa mengungkapkan bit kunci mana pun. Kedua fungsi diekspor ulang dari `core.mem`.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // setiap bidang nol — penginisialisasi bootstrap
```

### Galat — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | dapat dibaca manusia |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | implementasi `From` |

Mengimplementasikan `Display` (dirutekan melalui `.message()`), `Debug`, dan `Eq`
(per varian; varian yang membawa payload membandingkan payload).

### Konstanta {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (jalur cepat bebas kunci)
const PAGE_HEADER_SIZE:          Int    = 128;   // dideklarasikan di size_class.vr,
                                                 // tempat blocks_per_page menggunakannya

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Setiap thread memiliki heap-nya sendiri. Pembebasan lintas thread menambahkan blok yang dikembalikan ke daftar atomik halaman pemiliknya.

Setiap halaman slab mencadangkan 128 byte (`PAGE_HEADER_SIZE`) untuk
`HeapPageHeader`-nya. Penyimpanan bloknya yang bersebelahan diikuti oleh satu
byte generasi per blok. `blocks_per_page(bin)` memperhitungkan kedua wilayah
tersebut. Sebuah halaman 64 KiB menampung 7.267 blok delapan byte.

`PageQueue.peek()` mengembalikan alamat terpetakan dari halaman depan. Metode tidak aman `push_front`, `push_back`, dan `remove` memerlukan antrean yang dimiliki secara eksklusif. Halaman yang tertaut harus tetap terpetakan pada alamat yang sama hingga penghapusan. Menghapus halaman yang termasuk dalam antrean lain mengembalikan `false` dan mempertahankan kedua antrean.

---

## Tipe galat CBGR {#cbgr-error-types}

Permukaan validasi referensi mengembalikan dua tipe galat: rekaman `UseAfterFreeError` dan tipe jumlah 4-varian `RevocationError`.

### `UseAfterFreeError` — tipe rekaman {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` mengembalikan generasi dan epoch yang tersimpan di dalam referensi.
`actual_snapshot()` mengembalikan `Maybe.Some((generation, epoch))` ketika pemeriksaan
mengamati kedua nilai tersebut. Referensi null, penolakan kapabilitas, ketidakcocokan pemilik,
atau pemeriksaan alokasi yang hanya mengembalikan boolean membawa `Maybe.None`.
`type_name()` mengidentifikasi tipe nilai. `message()` mendeskripsikan penolakan tersebut.
Mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Gunakan `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`
ketika kedua nilai yang diamati tersedia. `null_pointer(type_name)` dan
`capability_violation(capability, type_name)` membangun diagnostik yang sesuai.
`Display` dan `Debug` menyertakan pesan tersebut.

### `RevocationError` — tipe jumlah 4-varian {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`.

---

## Ring audit kapabilitas {#capability-audit-ring}

Sistem CBGR mencatat setiap transisi status kapabilitas sebagai
`CapEvent` dan memasukkannya ke dalam ring produsen-tunggal / multi-konsumen
bebas kunci (`cap_audit_ring.vr`). Pengamat — penangan pasca-kematian panik,
pemantau runtime, dan UI debugger — membaca kejadian terbaru
melalui `recent(n)`.

### `CapEventKind` — tag 6-varian {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // kapabilitas dicabut (mis., write→read)
    | Attenuate      // kapabilitas dipersempit (subset dipertahankan)
    | RefIncr        // penambahan hitungan referensi
    | RefDecr        // pengurangan hitungan referensi
    | GenBump        // bidang generasi dinaikkan (jalur pembebasan)
    | EpochAdvance   // kenaikan epoch keamanan-wraparound
    ;
```

### `CapEvent` — rekaman 8-bidang {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // ditetapkan ring saat commit; 0 = belum di-commit
    ptr_id:              UInt64,    // alamat pointer-pengguna CBGR, sebagai id stabil
    generation_before:   UInt32,
    generation_after:    UInt32,    // sama ketika kejadian tidak menaikkannya
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // sama ketika kejadian tidak menyentuh kapabilitas
    timestamp_ns:        UInt64,    // jam monotonik; 0 jika tidak didukung
};
```

Bidang terakhir adalah **penanda waktu (timestamp)**, bukan epoch — ring mencatat kapan suatu
transisi terjadi, dan epoch bukan merupakan bagian dari kejadian tersebut.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | mengembalikan seq=0 |
| `event.bumped_generation() -> Bool` | true untuk Revoke + GenBump |


`bumped_generation()` bersifat **digerakkan-jenis** (kind-driven), bukan digerakkan-selisih (diff-driven): ia mengembalikan
`true` jika dan hanya jika jenisnya adalah `Revoke` atau `GenBump`, terlepas dari apakah
nilai generasi sebelum/sesudah kebetulan berbeda. Semantik berbasis niat ini
cocok dengan kontrak komentar dokumentasi dan dipatenkan dalam rangkaian
audit.

### API Ring {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // pangkat 2 untuk modulo yang efisien

is_enabled() -> Bool
enable()                                         // idempoten
disable()
count() -> UInt64                                // urutan terakhir yang dicadangkan sejak reset
recent(n: Int) -> List<CapEvent>                 // dibatasi oleh min(n, pengisian ring)

// Setiap penulis hanya mengambil bidang yang dapat diubah oleh jenisnya sendiri, dan masing-masing
// mengembalikan urutan commit (0 ketika ring dinonaktifkan).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // global; ptr_id = 0

commit(event: CapEvent) -> UInt64                // ekor bersama para penulis
```

`count()` mengembalikan urutan cadangan terbaru. Penulis masih dapat menerbitkan kejadian tersebut saat penghitung dibaca. Menonaktifkan perekaman tetap mempertahankan penghitung dan entri yang ada.

`recent(n)` memeriksa paling banyak 256 slot dan mengembalikan kejadian dalam urutan sekuens menaik. Permintaan tidak positif mengembalikan daftar kosong. Pembaca mengambil slot sambil menyalin payload-nya dan melewati slot yang terisi atau tertimpa. Setiap kejadian yang dikembalikan adalah cuplikan independen, sehingga commit berikutnya dan reset pengujian tetap mempertahankan isi yang sudah dikembalikan.

Pada root payung `core.mem`, pembantu ring tanpa prefiks diekspor ulang sebagai
`commit_cap_event`, `recent_cap_events`, `cap_event_count`,
`enable_cap_audit`, `disable_cap_audit`, dan `cap_audit_is_enabled`.

---

## Diagnostik baca-saja {#read-only-diagnostics}

`core.mem.diagnostics` adalah permukaan introspeksi — tanpa operasi
yang memutasi. Digunakan oleh penangan pasca-kematian panik, pemantau runtime,
dan integrasi debugger.

### `MemHeaderView` — cuplikan header alokasi {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 16 bit rendah dari epoch_and_caps header
    capabilities: UInt16,   // 16 bit tinggi dari kata yang sama
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — entri pelacakan tumpukan {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // kosong ketika simbolikasi gagal
    file:                Text,   // kosong ketika peta sumber terlewat
    line:                Int,    // berindeks-1; 0 = tidak diketahui
    column:              Int,    // berindeks-1; 0 = tidak diketahui
    instruction_pointer: UInt64, // 0 adalah sentinel "tanpa frame"
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // frame tanpa simbolikasi
}
```

### Fungsi {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Pengkabelan sisi produsen (menulis cuplikan `MemHeaderView` dari
alokator pada setiap `cbgr_alloc`, mengisi pelacakan tumpukan dari info
debug VBC) dimiliki oleh alokator CBGR dan debugger
interpreter — keduanya diuji secara terpisah.

---

## Operasi memori mentah {#raw-memory-operations}

Ada dua keluarga, dan keduanya tidak dapat dipertukarkan.

`core.intrinsics.memory` — menerima referensi, diturunkan ke intrinsik
LLVM dengan nama yang sama:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // aman tumpang tindih
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — menerima **alamat**, dengan
cadangan interpreter yang ditulis dalam Verum, untuk kode yang memegang alamat
mentah alih-alih referensi:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // aman tumpang tindih
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // berakhiran NUL
fn strcmp(a: Int, b: Int) -> Int
```

Keduanya melewati CBGR. Gunakan hanya dalam implementasi alokator, batas
FFI, atau ketika Anda dapat membuktikan keamanannya dengan cara lain.

Ketika operasi kata mentah 8-byte (`ptr_read`, `ptr_write`) mengakses pointer
yang diekspor dari `List<Int>.as_ptr()` / `as_mut_ptr()` atau penyangga heap
slot nilai `Deque<Int>`, runtime melacak rentang penyangga yang diekspor di seluruh Tingkat 0 dan
Tingkat 1 (mempertahankan pengodean/pendekodean slot Value Verum dan mencabut proyeksi
sebelum penyangga dibebaskan) tanpa mengubah semantik kata mesin biasa untuk
memori `cbgr_alloc` mentah, `List<Byte>` terkemas, atau penyangga asing.

`core.base.memory.zero(&mut first, count)` memerlukan cakupan `unsafe`.
Pemanggil menyediakan alokasi yang dapat ditulis secara eksklusif yang mencakup `count`
nilai berurutan dan menjamin bahwa byte nol membentuk representasi yang valid dari setiap
nilai. Hitungan harus non-negatif dan jumlah byte total harus muat dalam
`Int`. Operasi menimpa nilai sebelumnya tanpa menjalankan
destruktornya.

---

## Konstanta {#constants-3}

```verum
// Tata letak dan bendera AllocationHeader (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Konstanta bit AllocationFlags
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // periode sinkronisasi ulang epoch-cache

const SSO_CAPACITY:    Int = 23;              // core.text — kapasitas sebaris
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // yaitu 16 halaman OS sebesar 4 KiB
```

`PAGE_SIZE` di sini adalah halaman milik **alokator**, bukan halaman OS; yang berukuran
4096 byte adalah `core.sys.common.PAGE_SIZE` (bertipe `USize`).

---

## Galat {#errors}

Ketiga tipe galat masing-masing dideklarasikan satu kali, di atas: `UseAfterFreeError`
dan `RevocationError` di bawah [Tipe galat CBGR](#cbgr-error-types),
`AllocError` di bawah [protokol alokator](#allocerror).

Saat terjadi pelanggaran CBGR, runtime:
1. Membangun `UseAfterFreeError` dengan konteks diagnostik lengkap.
2. Memanggil penangan panik yang terpasang (bawaan: batalkan dengan pelacakan
   tumpukan).

---

## Tingkat eksekusi CBGR {#cbgr-execution-tiers}

Pemilih milik `core.mem` sendiri adalah `CbgrTier` — empat varian, bukan dua, dan
tidak ada `ExecutionMode` atau `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // validasi penuh
    | BaselineJit
    | OptimizingJit
    | Aot            // validasi minimal
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Probe runtime berada di `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // true hanya di bawah interpreter VBC
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT dasar,
                               // 2 = JIT teroptimasi, 3 = AOT
```

Di bawah AOT keduanya merupakan konstanta waktu kompilasi. Tingkat memengaruhi cara pemeriksaan CBGR
diproduksi, bukan apakah pemeriksaan itu berjalan:

- **Interpreter**: pemeriksaan perangkat lunak pada setiap dereferensi, melalui opcode
  `Deref` / `DerefMut` VBC — jalur aman secara bawaan, karena
  interpreter memvalidasi setiap referensi terlepas dari
  tingkat CBGR statis referensi tersebut.
- **AOT**: setiap tingkat CBGR diturunkan ke urutan kode berbeda dalam
  IR LLVM. Referensi Tingkat-0 memancarkan pola muat-bandingkan-cabang;
  referensi Tingkat-1 yang terbukti aman oleh analisis pelolosan (escape analysis) dihilangkan menjadi
  pemuatan langsung (0 ns); referensi Tingkat-2 `&unsafe T` dikompilasi menjadi
  pemuatan langsung tanpa pemeriksaan.

Tidak ada tingkat JIT di antaranya; program Verum berjalan baik di dalam
interpreter maupun sebagai kode natif terkompilasi AOT. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit`, dan nilai `1` / `2` dari `get_tier` adalah nama
cadangan yang tidak dipilih maupun dikembalikan — perlakukan tingkat bukan-nol sebagai
"terkompilasi", bukan sebagai "terkompilasi JIT".

---

## Lihat juga {#cross-references}

- **[Bahasa → model memori](/id/docs/language/memory-model)** — penjelasan tingkat pengguna.
- **[Bahasa → referensi](/id/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Bahasa → CBGR](/id/docs/language/cbgr)** — model konseptual.
- **[Arsitektur → internal CBGR](/id/docs/architecture/cbgr-internals)** — struktur data + algoritme.
- **[intrinsics](/id/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/id/docs/stdlib/sys)** — `os_alloc` / `os_free` tingkat OS di bawah alokator segmen.
