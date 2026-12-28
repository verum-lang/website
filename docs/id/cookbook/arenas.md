---
title: Arena untuk pohon pengurai
description: Alokasi massal, pembebasan massal. Lewati CBGR per objek untuk pekerjaan berlingkup permintaan.
locale: "id"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/id/docs/cookbook/arenas"
---

# Arena {#arenas}

Sebuah arena mengalokasikan dalam O(1) melalui pemajuan penunjuk bump (bump-pointer), tidak pernah
membebaskan item satu per satu, dan membatalkan seluruh objek sekaligus dalam satu
panggilan `reset()`.

`GenerationalArena` **tidak** mengimplementasikan `Drop`: memori dilepaskan
melalui `destroy()` secara eksplisit, sementara `reset()` membebaskan setiap potongan pertumbuhan
yang sudah dipensiunkan, mempertahankan penyangga aktif untuk digunakan kembali, dan menaikkan generasi.
Keduanya tidak terjadi secara otomatis saat suatu ikatan keluar dari cakupan.

**Kapan menggunakan arena:**

- Pohon penguraian (parse tree) di dalam satu kali penguraian.
- Objek loop gim di dalam satu frame.
- Alokasi berlingkup permintaan di dalam satu permintaan HTTP.
- Apa pun dengan "masa hidup batch" yang terdefinisi dengan jelas.

---

## Mulai cepat {#quick-start}

Alokasikan byte dari `GenerationalArena` yang dapat tumbuh, pastikan
kepemilikan penunjuk dan jumlah alokasi, batalkan seluruh batch dalam O(1)
melalui `reset()`, dan lepaskan penyangga yang mendasarinya dengan `destroy()`:

```verum
mount core.mem.{ArenaConfig, GenerationalArena};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.custom(4096, 0, 200));
    let addr = arena.alloc(64);
    assert(addr != 0);
    assert(arena.contains_ptr(addr));
    assert_eq(arena.alloc_count(), 1);
    let gen_before = arena.generation();
    arena.reset();
    assert(arena.generation() > gen_before);
    assert_eq(arena.used(), 0);
    arena.destroy();
    print("arenas ok");
}
```

## `GenerationalArena` {#generationalarena}

:::caution{title="Ini adalah arena byte, bukan slotmap"}
`GenerationalArena` **bukan generik**, dan tidak ada `ArenaHandle<T>`,
`insert`, `get`, `get_mut`, atau `remove`. Ini adalah alokator bump di atas potongan
byte: `alloc` mengembalikan **alamat** mentah (`Int`), dan satu penghitung
generasi bersama membatalkan setiap referensi yang masih aktif sekaligus pada
`reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Arena berukuran tetap (tanpa pertumbuhan):
let mut fixed = GenerationalArena.new(4096);       // kapasitas dalam BYTE

// Arena yang dapat tumbuh dengan penyematan potongan tak terbatas (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 jika gagal
let aligned = arena.alloc_aligned(64, 32);         // tidak ada pertumbuhan otomatis pada jalur ini

arena.used()        // byte yang dialokasikan di seluruh potongan aktif
arena.capacity()    // kapasitas byte di seluruh potongan aktif
arena.remaining()   // sisa byte di potongan aktif sebelum tumbuh
arena.alloc_count() // jumlah alokasi individual sejak reset terakhir
arena.generation()  // cap untuk ThinRef ke arena ini
arena.contains_ptr(addr)                           // memeriksa potongan aktif + yang dipensiunkan
```

Ketika potongan aktif dari arena yang dapat tumbuh terisi penuh, `alloc` menggunakan
**pertumbuhan penyematan berpotongan (chunked pinning growth)**: ia mengalokasikan potongan
baru berisi nol dan menyematkan potongan sebelumnya di tempat alih-alih merelokasi atau
membebaskan memori sebelumnya. Oleh karena itu, penunjuk mentah dan handle wilayah internal
yang ada tetap valid pada alamat persisnya melintasi pertumbuhan hingga diputar balik oleh
`restore()`, dibatalkan oleh `reset()`, atau dibebaskan oleh `destroy()`. Menetapkan
`max_capacity = 0` di `ArenaConfig.custom` mengizinkan pertumbuhan tak terbatas; setiap nilai
`max_capacity` positif membatasi total kapasitas gabungan di seluruh potongan yang hidup.

`alloc_aligned` **tidak** memicu pertumbuhan otomatis: ia mengembalikan `0` jika
alokasi tersejajarkan melebihi kapasitas potongan aktif, karena potongan yang baru
dialokasikan hanya menjamin penjajaran dasar `ARENA_ALIGNMENT` (8-byte), bukan
penjajaran pemanggil yang sewenang-wenang. Tentukan ukuran arena yang membutuhkan penjajaran
lebih tinggi sejak awal:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

Generasi adalah hal yang membuat penunjuk basi *dapat dideteksi* alih-alih
menggantung diam-diam. `arena.generation()` adalah nilai untuk dicapkan ke dalam
`ThinRef` yang dibangun di atas memori arena, sehingga setelah `reset()`, pemeriksaan CBGR
(referensi generasional berbasis kapabilitas) pada referensi tersebut gagal dengan
`UseAfterFreeError` alih-alih membaca byte yang telah didaur ulang.

```verum
arena.reset();      // membebaskan potongan yang dipensiunkan, memutar balik `used` potongan aktif ke 0,
                    // mempertahankan penyangga aktif untuk dipakai ulang, dan menaikkan generasi
arena.destroy();    // membebaskan seluruh potongan (yang dipensiunkan + aktif)
```

---

## Alokasi berlingkup konteks {#context-scoped-allocation}

`GenerationalArena` **tidak** mengimplementasikan `Allocator`, sehingga tidak dapat
diikat ke `AllocationContext`. Alokator bump yang mengimplementasikan
`Allocator` adalah `MemStackAllocator` — keempat pengimplementasi `Allocator`
adalah `GlobalAllocator`, `TieredAllocator`, `SimpleAllocator`, dan
`MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` adalah PERNYATAAN, bukan ekspresi: bloknya tidak memiliki nilai,
    // sehingga hasilnya keluar melalui ikatan yang dideklarasikan di luarnya.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // pemutaran balik O(1) untuk penguraian berikutnya
    Result.Ok(ast.unwrap())
}
```

Di dalam blok `provide`, fungsi yang mendeklarasikan `using [AllocationContext]`
mengarahkan alokasinya melalui `bump`. Di luar blok, penyedia yang melingkupinya
kembali berlaku. `bump.bytes_used()` dan `bump.peak()` melaporkan seberapa banyak
reservasi yang benar-benar dikonsumsi oleh batch tersebut.

---

## Cakupan bersarang — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

Pelingkupan arena bersifat eksplisit alih-alih leksikal, dan penyarangan berasal dari
menyimpan serta memulihkan snapshot:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // membebaskan potongan pasca-tanda dan memutar balik penunjuk bump aktif
```

`restore` memutar balik melintasi batas potongan jika arena tumbuh setelah `mark`:
ia membebaskan potongan aktif saat ini dan potongan yang dipensiunkan yang lebih baru,
mengaktifkan kembali potongan milik snapshot, serta mengembalikan penunjuk bump dan
`alloc_count`-nya. `restore` mengembalikan `Bool`, dan mengembalikan **`false`** ketika
snapshot sudah basi (arena berbeda, ada `reset()` atau `destroy()` di antaranya, atau
snapshot berasal dari cabang pemutaran balik yang dibuang). Periksa nilai kembaliannya
alih-alih mengabaikannya: hasil `false` berarti pemutaran balik tidak terjadi.

:::warning{title="restore lebih lemah daripada reset"}
`restore` memutar balik **tanpa** menaikkan generasi. Oleh karena itu, referensi mentah ke
rentang yang diputar balik menjadi tidak valid secara alamat (dan potongan yang dibebaskan
dilepas pemetaannya) sementara tetap **valid** secara generasi bagi pemeriksaan CBGR.
`reset()` adalah operasi yang menaikkan generasi dan membuat referensi basi dapat dideteksi.
Gunakan `restore` hanya apabila tidak ada referensi yang lolos melewati tanda snapshot.
:::

---

## Pola — pengurai dengan arena {#pattern-parser-with-arena}

Karena arena berurusan dengan byte dan alamat, pohon bertipe di atasnya
dibangun dengan cara yang sama seperti pohon berbasis indeks lainnya: simpul berada di dalam
`List`, dan arena menopang masa hidup batch alih-alih simpul individual. Identitas
simpul yang diteruskan oleh pengurai adalah sebuah indeks, bukan handle arena.

```verum
type NodeId is (Int);

type Node is
    | Num(Float)
    | Add { lhs: NodeId, rhs: NodeId }
    | Mul { lhs: NodeId, rhs: NodeId };

type ParseCtx is {
    nodes: List<Node>,
};

implement ParseCtx {
    fn alloc(&mut self, n: Node) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(n);
        id
    }
    fn get(&self, id: NodeId) -> &Node {
        &self.nodes[id.0]
    }
}

fn parse_expr(ctx: &mut ParseCtx, tokens: &mut List<Token>) -> Result<NodeId, ParseError> {
    let lhs = parse_term(ctx, tokens)?;
    if peek(tokens) == Token.Plus {
        consume(tokens);
        let rhs = parse_expr(ctx, tokens)?;
        Result.Ok(ctx.alloc(Node.Add { lhs, rhs }))
    } else {
        Result.Ok(lhs)
    }
}
```

Membungkus penguraian tersebut dalam `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
memberi alokasi yang sadar-konteks profil berbentuk arena: satu reservasi
di awal alih-alih penyiapan CBGR per alokasi, serta pemutaran balik O(1) di
akhir. `NodeId` tetap `Copy`, sehingga pohon tidak membawa anotasi masa hidup.

---

## Performa {#performance}

Sebuah arena mengungguli alokasi heap per objek ketika objek berukuran kecil dan
berbagi masa hidup batch yang terlingkup dengan baik: ia menukar N alokasi individual dan
N header CBGR dengan alokasi penunjuk bump di seluruh potongan bersebelahan yang disematkan
serta satu kenaikan generasi pada `reset()`. Tolok ukur beban kerja Anda pada tingkat
target Anda (`verum bench`) untuk mengukur keunggulannya terhadap penyimpanan `Heap<T>` dan
`List<T>`.

---

## Jebakan {#pitfalls}

- **Jangan menyimpan alamat melewati `reset()` atau `destroy()`.** Referensi yang dicap
  dengan generasi lama akan gagal pada pemeriksaan CBGR pada dereferensi berikutnya —
  itulah cara arena bekerja, bukan bug untuk diakali.
- **`alloc` mengembalikan `0` saat gagal** alih-alih `Result`. Selalu periksa nilai `0`.
  Konfigurasi yang dapat tumbuh bertumbuh melalui penyematan berpotongan tanpa memindahkan
  alokasi sebelumnya; `alloc_aligned` tidak pernah tumbuh dan mengembalikan `0` jika potongan
  aktif tidak dapat menampung permintaan tersejajarkan.
- **`restore` mengembalikan `false`** ketika snapshot sudah basi (misalnya setelah
  `reset()` atau cabang pemutaran balik yang dibuang) dan membebaskan potongan yang dialokasikan
  setelah snapshot tanpa menaikkan generasi. Jangan abaikan nilai `Bool` tersebut.
- **Panggil `destroy()` secara eksplisit.** `GenerationalArena` tidak memiliki
  implementasi `Drop`.
- **Arena tidak aman terhadap thread secara bawaan.** Gunakan satu arena per thread atau
  lindungi akses bersama dengan `Shared<Mutex<GenerationalArena>>`.
- **Jangan gunakan arena untuk data yang hidup lebih lama dari batch.** Hasil yang lolos
  keluar harus disalin ke penyimpanan `Heap`/`Shared` biasa sebelum arena direset atau berakhir.

---

## Lihat juga {#see-also}

- **[mem → arena](/id/docs/stdlib/mem#generationalarena)**
- **[mem → protokol alokator](/id/docs/stdlib/mem#allocator-protocol)** —
  apa yang sebenarnya diperlukan oleh `provide AllocationContext`.
- **[mem → kapabilitas](/id/docs/stdlib/mem#capabilities)** — bit kapabilitas
  yang dicapkan bersama generasi.
- **[Performa](/id/docs/guides/performance)** — kapan menggunakan arena.
