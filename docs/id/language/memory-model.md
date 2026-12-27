---
sidebar_position: 10
title: Model Memori
description: "Model memori Verum — penyalinan berdasarkan nilai secara bawaan, kepemilikan afin dan linier secara opt-in, referensi CBGR tiga tingkat, semantik penyalinan nilai, dan arsitektur alokator."
locale: "id"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/id/docs/language/memory-model"
---

# Model Memori {#memory-model}

Model memori Verum dirancang di seputar satu pertanyaan: **bagaimana Anda
mendapatkan jaminan keamanan memori tanpa kerumitan anotasi masa hidup
sejak hari pertama?**

## Model mental hari ke-1 {#the-day-1-mental-model}

Tiga aturan mencakup hampir setiap program Verum yang Anda tulis:

1. **Nilai biasa disalin berdasarkan nilai.** Angka, rekaman (`Point`),
   `List<T>`, dan `Text` bersifat tidak terbatas — menetapkan `let b = a`
   atau meneruskan `a` ke suatu fungsi mempertahankan `a` dengan penyimpanan
   milik sendiri yang independen. Anda tidak perlu bergulat dengan pemeriksa
   peminjaman (borrow checker) untuk menulis kode sehari-hari.
2. **Alokasi heap dan kepemilikan penggunaan tunggal bersifat eksplisit dan
   opt-in.** Gunakan `Heap<T>` untuk alokasi heap unik, `Shared<T>` untuk
   kepemilikan bersama dengan penghitungan referensi atomik, serta
   `type affine` / `type linear` ketika suatu sumber daya (deskriptor berkas,
   soket, transaksi) tidak boleh diduplikasi atau dibuang secara diam-diam.
3. **Referensi tersedia dalam tiga tingkat.** Bawaannya adalah `&T` (Tingkat 0,
   diperiksa generasi oleh CBGR — referensi generasional berbasis kapabilitas,
   anggaran target `< 15 ns`, tanpa memerlukan anotasi masa hidup). Analisis
   pelolosan (escape analysis) secara otomatis mempromosikan referensi yang
   tidak lolos ke `&checked T` (Tingkat 1, `0 ns`). Cadangkan `&unsafe T`
   (Tingkat 2, `0 ns`) untuk pembuktian keamanan manual di dalam kode `unsafe`.

```verum
type Point is { x: Float, y: Float };          // tidak terbatas: salin berdasarkan nilai
type affine FileHandle is { fd: Int };         // opt-in: sumber daya hanya-pindah

fn distance_sq(p: &Point) -> Float {           // peminjaman Tingkat 0 (&T) — dipromosikan bila tidak lolos
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // salinan nilai: a dan b independen
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b tidak terpengaruh

    let d = distance_sq(&b);                   // meminjam tanpa menyalin
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // pemilik heap unik
    let shared: Shared<Point> = Shared.new(a); // pemilik dengan penghitungan referensi atomik
    let shared2 = shared.clone();              // berbagi alokasi yang sama
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Untuk aturan VBC/LLVM tingkat rendah di balik ketiga pilar ini, lihat
**[Internal CBGR](/id/docs/architecture/cbgr-internals)** dan
**[Kontrak Penyalinan Nilai](/id/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Kepemilikan dan nilai {#ownership-and-values}

Menyalin nilai, meminjamnya, dan mentransfer sumber daya mengikuti kontrak yang
berbeda. `Heap<T>` mendeklarasikan kepemilikan unik atas suatu alokasi;
`Shared<T>` menyediakan beberapa pegangan pemilik ke alokasi yang sama. Sebuah
referensi meminjam akses dan tidak menjadi pemilik saat disalin.

### Kedalaman penyalinan {#copy-depth}

**[Kontrak Penyalinan Nilai](/id/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
mengikuti kepemilikan yang dideklarasikan. Penyalinan bertipe yang didukung
menduplikasi komponen yang dimiliki sambil mempertahankan peminjaman dan
berbagi secara eksplisit:

| Nilai yang disalin | Kontrak kedalaman penyalinan |
|--------------------|------------------------------|
| Skalar atau teks tak-terubah | Mempertahankan nilai tersebut. |
| Rekaman, varian, atau tupel | Penyimpanan independen, dengan bidang yang dimiliki disalin sesuai deklarasinya. |
| Larik tetap | Elemen independen, masing-masing disalin sesuai tipe yang dideklarasikan. |
| Penyimpanan koleksi yang didukung (`List<T>`, `Map<K, V>`, `Deque<T>`) | Penyimpanan pendukung independen dengan salinan elemen yang dimiliki dan telah diinisialisasi. |
| Referensi (`&T`, `&mut T`, …) | Referensi lain ke referen yang sama; menyalinnya tidak memperpanjang masa hidup referen. |
| `Shared<T>` | Pegangan pemilik lain ke alokasi yang sama, dengan penambahan hitungan referensi kuat. |

Sebagai contoh, rekaman yang disalin memiliki rekaman bersarangnya secara
independen:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

Bidang yang dimiliki dan dideklarasikan sebagai `P.Output` mengambil aturan
penyalinan dan pembersihannya dari implementasi yang dipilih untuk `P`. Jika
`Output` adalah rekaman, bidang-bidangnya mendapatkan penyimpanan independen
saat nilai pembungkusnya disalin. Jika `Output` bersifat afin, nilai
pembungkusnya juga memerlukan transfer. Informasi tipe terkait yang hilang
atau ambigu mencegah runtime mengizinkan penyalinan.

Bidang referensi atau pegangan bersama mempertahankan batas berbaginya yang
eksplisit. Oleh karena itu, menyalin grafik objek sembarang bukanlah potret
(snapshot) yang terisolasi secara mendalam. Runtime menolak siklus melalui
penyimpanan yang dimiliki dan memberlakukan batas kerja serta alokasi. Runtime
tidak menelusuri pointer mentah sembarang atau menerima deklarasi kepemilikan
yang hilang secara diam-diam.

Sumber daya penggunaan tunggal mengikuti
**[disiplin afin atau linier](/id/docs/language/linearity)** dari tipenya.
Aturan ini tidak mengizinkan penduplikasian sumber daya eksklusif atau
pembuatan kewajiban destruksi kedua. Batas sumber yang didukung dan batasannya
saat ini dijelaskan [di bawah](#move-vs-copy).

## Referensi: tiga tingkat {#references-the-three-tiers}

### `&T` — terkelola (Tingkat 0, bawaan) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **Apa itu**: referensi yang diperiksa oleh CBGR.
- **Ukuran**: 16 byte (`ThinRef<T>`) untuk tipe berukuran tetap; 32 byte
  (`FatRef<T>`) untuk tipe tak berukuran tetap (irisan, `dyn`) dan peminjaman
  bagian dalam (interior borrows).
- **Biaya target**: satu validasi generasi/epok per dereferensi, dengan
  anggaran desain `< 15 ns` (dihilangkan menjadi `0 ns` kapan pun analisis
  pelolosan mempromosikannya ke Tingkat 1).
- **Keamanan**: penggunaan setelah dibebaskan (use-after-free) dan pembebasan
  ganda (double-free) terdeteksi pada waktu jalan.

Ini adalah bawaannya. Pilih `&T` terlebih dahulu dan biarkan kompilator
mempromosikan referensi yang tidak lolos secara otomatis.

### `&checked T` — terverifikasi kompilator, tanpa biaya (Tingkat 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **Apa itu**: referensi yang telah dibuktikan secara statis oleh kompilator
  tidak dapat menggantung (dangle).
- **Ukuran**: 8 byte (lebar pointer).
- **Biaya waktu jalan**: `0 ns`.
- **Cara mendapatkannya**: analisis pelolosan mempromosikan `&T` ke
  `&checked T` secara otomatis di mana pun keamanan dapat dibuktikan. Anda
  juga dapat menulis `&checked T` secara eksplisit saat ingin kompilator
  menegakkan bukti tersebut atau menolak kode.

### `&unsafe T` — tidak diperiksa, tanpa biaya (Tingkat 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **Apa itu**: referensi tidak diperiksa yang didukung oleh pembuktian
  keamanan manual.
- **Ukuran**: 8 byte.
- **Biaya waktu jalan**: `0 ns`.
- **Keamanan**: dijamin oleh pemrogram — dereferensi memerlukan blok `unsafe`.

Digunakan untuk FFI, alokator, dan perulangan dalam tempat invarian berlaku
karena alasan di luar jangkauan analisis pelolosan.

### Memilih tingkat {#choosing-a-tier}

```text
aman-bawaan:           gunakan &T
kritis-kecepatan:      gunakan &T, biarkan analisis pelolosan mempromosikan ke &checked T (atau tulis &checked T untuk menguncinya)
FFI / bukti manual:    gunakan &unsafe T di dalam unsafe, disertai komentar // SAFETY:
```

Lihat **[Referensi](/id/docs/language/references)** dan
**[Internal CBGR](/id/docs/architecture/cbgr-internals)** untuk aturan koersi
tingkat lengkap, opkode VBC, dan rincian analisis pelolosan.

## Mutabilitas {#mutability}

Referensi bersifat tak-terubah (immutable) secara bawaan. Varian yang dapat
diubah:

```verum
&mut T            // referensi terkelola yang dapat diubah (Tingkat 0)
&checked mut T    // referensi terperiksa yang dapat diubah (Tingkat 1)
&unsafe mut T     // referensi tidak aman yang dapat diubah (Tingkat 2)
```

**Aturan aliasing**:

- Beberapa referensi `&T` dapat hidup berdampingan — pembacaan bebas dibagikan.
- Referensi `&mut T` bersifat eksklusif — selama ia ada, tidak ada referensi
  lain ke nilai yang sama yang boleh ada.

Ini adalah persyaratan aliasing. Pemeriksaan generasi menetapkan keaktifan
untuk akses yang divalidasinya; pemeriksaan tersebut tidak dengan sendirinya
menetapkan akses eksklusif atau pembersihan sumber daya yang benar. Lihat
**[Referensi → Masa hidup sumber daya](/id/docs/language/references#resource-lifetime)**
untuk batasan masa hidup saat ini.

## Pointer mentah {#raw-pointers}

```verum
*const T        // pointer mentah tak-terubah
*mut T          // pointer mentah dapat diubah
*volatile T     // pembacaan volatil (MMIO)
*volatile mut T // penulisan volatil (MMIO)
```

Pointer mentah adalah alamat murni — tanpa metadata ukuran, tanpa masa hidup,
tanpa pemeriksaan generasi. Pointer ini berinteroperasi dengan C melalui blok
`extern "C"` dan `ffi`; dereferensi memerlukan `unsafe`.

Pointer elemen yang dikembalikan oleh sebuah pembantu mempertahankan posisinya
dalam larik rekaman. Untuk rekaman multi-bidang `Reading`, membaca atau menulis
bidang melalui `*mut Reading` menjangkau bidang elemen yang dipilih tersebut,
dan `*const Reading` mengizinkan pembacaan bidang-bidangnya.

Pada build native macOS, `ptr_write` generik dapat membiarkan rekaman
multi-bidang terinisialisasi sebagian ketika tujuannya berasal dari
`base.offset(i)`. Penetapan bidang secara individual pada elemen yang
dialokasikan menginisialisasi rekaman secara andal di kedua tingkat eksekusi.

## Alokasi heap {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // menaikkan hitungan referensi atomik
```

- **`Heap<T>`** — alokasi heap unik yang dimiliki.
- **`Shared<T>`** — alokasi bersama yang dihitung referensinya secara atomik
  dan dilacak oleh CBGR.

Baik `Heap<T>` maupun `Shared<T>` bekerja di seluruh interpreter VBC dan
eksekusi AOT native.

## Drop dan destruktor {#drops-and-destructors}

Protokol `Drop` mendefinisikan pembersihan untuk nilai yang dimiliki:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Kepemilikan sumber daya yang benar menentukan cakupan atau pemanggilan yang
mengkonsumsi mana yang bertanggung jawab atas pembersihan. Menyalin nilai atau
meneruskan argumen berdasarkan nilai tidak dengan sendirinya membentuk pemilik
baru dengan destruktor independen. Kompilator bytecode mendukung pengembalian
afin eksplisit dari variabel lokal langsung yang terbukti dan dari konstruktor
agregat baru yang didukung. Transfer kepemilikan ke dalam argumen fungsi atau
metode tidak membuktikan kepemilikan hasilnya: mengembalikan hasil tersebut,
termasuk di dalam konstruktor lain, ditolak sampai penghasil hasil pembawa
sumber daya ditetapkan. Hasil yang tidak terbatas tetap dapat dikembalikan
sementara pemanggil membersihkan variabel lokalnya yang tersisa. Pembersihan
yang ditunda atau meloloskan diri juga membatasi jalur pengembalian ini.
Destruksi objek yang dimiliki secara native secara umum tetap tunduk pada
**[batasan masa hidup sumber daya](/id/docs/language/references#resource-lifetime)**.

## Pemindahan vs penyalinan {#move-vs-copy}

Untuk nilai biasa yang dapat disalin, penyalinan yang didukung dari tempat
bernama membiarkan sumbernya tetap tersedia: `let b = a` memberi `b` nilai
luarnya sendiri. Nilai sementara baru ditransfer secara langsung tanpa salinan
tambahan. Perbedaan ini terpisah dari protokol `Copy` dan dari transfer
sumber daya `affine` atau `linear`; ketiadaan `Copy` tidak berarti setiap
penetapan atau argumen secara otomatis memindahkan kepemilikan.

Penetapan melalui referensi yang dapat diubah menggantikan nilai di slot
pemanggil. Pada `*slot = next`, penggantian menjadi terlihat sebelum
destruktor pemilik lama berjalan, dan pemilik baru dihancurkan ketika masa
hidupnya sendiri berakhir. Hal ini juga berlaku ketika fungsi lain meneruskan
referensi tersebut. Menimpa nilai `linear` yang masih aktif akan menghilangkan
kewajiban yang belum diselesaikan, sehingga pemeriksa menolak penetapan
tersebut, termasuk melalui suatu bidang.

Pemanggilan `.clone()` secara eksplisit mengikuti kontrak clone dari tipe yang
dipilih. Untuk rekaman biasa tanpa metode `clone` yang dideklarasikan,
pemeriksa memeriksa tipe bidang-bidangnya sebelum mengizinkan VM menyalin
rekaman luar. Referensi eksklusif, sumber daya afin, atau rekaman bersarang
dengan penyimpanan yang dapat ditulis mencegah clone implisit ini. Untuk
memberi nilai bersarang pemilik yang independen, definisikan metode `clone`
yang membangun nilai luar dan menyalin bidang-bidang yang dimilikinya. Metode
yang dideklarasikan dengan penerima yang dapat diubah memerlukan akses
eksklusif. Pengklonan bidang-demi-bidang tetap mempertahankan batas berbagi
eksplisit: mengklon `Shared<T>` mempertahankan sel yang sama, dan menyalin
referensi mempertahankan referen yang sama. Lihat
**[Turunan → Clone](/id/docs/language/meta/derives#clone)** untuk aturan
generator derive yang terpisah.

Pemanggilan sumber sinkron dengan deklarasi parameter lengkap menetapkan
pemilik pada batas argumen. Tempat yang dapat disalin mempertahankan pemilik
pemanggilnya melalui salinan nilai yang dideklarasikan; nilai afin
mentransfer kepemilikan, dan nilai sementara baru diteruskan secara langsung.
Baik parameter nilai tak-terubah maupun yang dapat diubah dibersihkan saat
kembali. Parameter yang dikembalikan mempertahankan kewajibannya, sedangkan
bidang atau elemen yang dikembalikan disalin sebelum parameter pembungkusnya
dibersihkan. Referensi dan alamat mentah tidak mentransfer kepemilikan
referennya.

Interpreter menyalin fungsi dan closure kosong, termasuk yang disimpan dalam
rekaman dan varian, hanya setelah memeriksa penghasil aktual, tanda tangan
semantik, dan tanda terima lingkungan aktif; tipe fungsi saja tidak
mencukupi. Salinan dan pemanggilan lokal native juga memerlukan penghasil
lingkungan-kosong yang persis; penimpaan register, penggabungan alur kendali,
dan operasi perantara yang membatalkan informasi ini tidak dapat menggunakannya
kembali. Tubuh closure secara eksplisit mendeklarasikan lingkungannya dan
parameter pengguna, terlepas dari nama yang dihasilkannya.

**Batasan implementasi:** beberapa argumen koleksi yang dicegat waktu-jalan
dan jalur inisialisasi berulang masih menggunakan penghasil salinan yang lebih
lama. Menyalin callable di dalam agregat native tetap belum didukung karena
payload-nya belum menyimpan bukti penghasil yang diperlukan. Lingkungan
callable yang ditangkap tanpa siklus hidup kepemilikan yang terbukti ditolak
selama penyalinan dan pembersihan parameter yang dimiliki. Pembersihan
callable native masih memerlukan tanda terima kepemilikan lingkungan. Konvensi
pemanggilan arsip yang tidak kompatibel ditolak sebelum tubuh yang dipilih
dieksekusi; deklarasi saja tidak menjamin pembersihan. Batas-batas ini tidak
mengkualifikasi semua API koleksi, siklus hidup closure, atau destruksi native.

Pembersihan parameter juga tidak membuktikan masa hidup referensi. Pemeriksa
dapat menerima referensi ke parameter berdasarkan-nilai yang disimpan dalam
keadaan milik pemanggil; hal ini tidak memperpanjang masa hidup parameter. API
yang menjanjikan isolasi snapshot harus menyatakan bagaimana referensi, pegangan
bersama, dan komponen bersarang yang dapat diubah diperlakukan; baik `.clone()`
generik maupun salinan luar yang berhasil tidak membentuk janji tersebut.

Untuk spesifikasi penurunan lengkap di seluruh VBC dan LLVM, lihat
**[Kontrak Penyalinan Nilai](/id/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
dan
**[Kontrak Referensi Kembalian](/id/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Ringkasan {#summary}

| Konsep | Sintaks | Kepemilikan / biaya waktu-jalan |
|--------|---------|---------------------------------|
| Nilai biasa | `let b = a;` | Salin-berdasarkan-nilai (penyimpanan dimiliki yang independen) |
| Tipe afin / linier | `type affine T`, `type linear T` | Hanya-pindah / wajib-dikonsumsi pada waktu kompilasi (`0 ns`) |
| Referensi terkelola (Tingkat 0) | `&T`, `&mut T` | Target pemeriksaan CBGR `< 15 ns` (`0 ns` jika dipromosikan) |
| Referensi terperiksa (Tingkat 1) | `&checked T`, `&checked mut T` | `0 ns` (terbukti aman oleh kompilator) |
| Referensi tidak aman (Tingkat 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (pembuktian manual di dalam `unsafe`) |
| Pointer mentah | `*const T`, `*mut T` | `0 ns`, memerlukan `unsafe` |
| Alokasi heap unik | `Heap<T>` | 1 alokasi heap + header CBGR |
| Pegangan heap bersama | `Shared<T>` | 1 alokasi heap + penghitung referensi atomik |

## Internal alokasi {#allocation-internals}

Desain alokasi native menggunakan **alokator yang terinspirasi oleh mimalloc**
dengan tiga skala hierarkis untuk `Heap<T>`, `Shared<T>`, dan penyimpanan
pendukung koleksi. Alokasi AOT yang dihasilkan mengikuti
**[arsitektur tanpa-libc](/id/docs/architecture/no-libc-architecture)**
(syscall OS langsung di Linux/FreeBSD, `libSystem` di macOS,
`kernel32`/`ntdll` di Windows). Interpreter host dapat menggunakan pustaka
host sambil mempertahankan semantik nilai dan masa hidup yang sama. Struktur
di bawah ini menggambarkan model alokasi, bukan ABI representasi yang stabil.

### Hierarki tiga tingkat {#three-tier-hierarchy}

```text
Heap (thread-local)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — per-utas (thread-local), disimpan dalam slot konteks TLS.
  Memiliki 73 antrean halaman ditambah larik akses-langsung untuk alokasi
  ≤ 1 KiB. Tanpa kunci pada jalur cepat.
- **Segment** — potongan 32 MiB yang didukung oleh satu `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Melacak mana dari
  512 × 64 KiB irisannya yang telah di-commit dan mana yang dijadwalkan untuk
  pembersihan.
- **Page** — satu kelas ukuran per halaman. Tiga daftar bebas: lokal-utas
  (`free`), lokal-tertunda (`local_free`), dan lintas-utas (`xthread_free`,
  atomik).

### 73 kelas ukuran (4 sub-bin per oktaf) {#73-size-classes-12-5-spacing}

| Rentang          | Kelas | Jarak |
|------------------|-------|-------|
| 8 – 64 B         | 8     | bin tepat 8-byte |
| 80 – 1 024 B     | 16    | logaritmik, 4 bin per oktaf |
| 1 280 B – 64 KiB | 24    | logaritmik, 4 bin per oktaf |
| 80 KiB – 4 MiB   | 24    | logaritmik, 4 bin per oktaf |
| 5 MiB            | 1     | bin reguler teratas (`5 242 880` B) |
| > 5 MiB          | —     | bin `huge` — segmen khusus |

Kelas alokasi:

| Kelas  | Ukuran   | Ukuran halaman |
|--------|----------|----------------|
| small  | ≤ 8 KiB  | 64 KiB |
| medium | ≤ 64 KiB | 512 KiB |
| large  | ≤ 5 MiB  | khusus |
| huge   | > 5 MiB  | segmen khusus |

### Jalur cepat (~7 instruksi) {#fast-path-7-instructions}

Untuk alokasi kecil, urutannya adalah: muat `CURRENT_HEAP` dari TLS, indeks
larik akses-langsung berdasarkan ukuran kata, ambil kepala daftar bebas
lokal-utas, dan naikkan `used`. Tanpa atomik, tanpa kunci, tanpa syscall.

### Pembebasan lintas-utas {#cross-thread-frees}

Membebaskan blok yang utas pemiliknya bukan utas saat ini mendorong blok
tersebut ke `page.xthread_free` dengan satu CAS. Utas pemilik menguras daftar
tersebut secara malas saat berikutnya ia mengalokasikan dari halaman itu. Ini
menjaga jalur pembebasan tetap simetris tanpa memantulkan jalur cache pada
setiap pembebasan.

### Pelepasan segmen {#segment-abandonment}

Saat sebuah utas keluar, segmen-segmennya **dilepaskan** alih-alih segera
dibebaskan — `thread_id`-nya disetel ke 0. Utas lain yang mendealokasikan blok
ke dalam segmen yang dilepaskan dapat mengklaim kepemilikan dengan CAS dan
mengambil kembali halaman aktif segmen tersebut ke dalam heap-nya sendiri.

### Pembersihan malas {#lazy-purging}

Saat sebuah halaman kosong, irisan-irisannya ditambahkan ke `purge_mask`
dengan stempel waktu. Lintasan pembersihan mengeluarkan `madvise(MADV_FREE)`
(Linux), `MADV_FREE` (macOS), atau `VirtualFree(MEM_DECOMMIT)` (Windows)
setelah jendela tenggang 10 ms berlalu, menjaga memori working-set tetap
residen melewati lonjakan alokasi sementara.

### Integrasi CBGR {#cbgr-integration}

Alokasi mengembalikan rangkap tiga `(ptr, generation, epoch)`:

- **`ptr`** mengidentifikasi slot,
- **`generation`** adalah generasi dasar halaman ditambah penghitung generasi
  blok,
- **`epoch`** adalah epok yang disimpan saat halaman diinisialisasi (alokasi
  `huge` khusus menggunakan generasi dan epok di header segmennya).

`ThinRef<T>` menyimpan `(ptr, generation, epoch_caps)` dalam 16 byte
(`FatRef<T>` berukuran 32 byte untuk referensi tak berukuran tetap dan
referensi bagian dalam). Pada dereferensi, jalur validasi memuat kata
gabungan `generation` dan `epoch` dari header alokasi secara atomik dan
melakukan trap jika salah satunya telah maju. Membebaskan blok menaikkan
generasi slotnya, sehingga setiap referensi yang tersisa mendeteksi
ketidakcocokan pada dereferensi berikutnya.

### Target performa {#performance-targets}

| Operasi                         | Anggaran target |
|---------------------------------|-----------------|
| Alokasi kecil, jalur panas      | `< 20 ns` |
| Alokasi kecil, dingin (halaman baru) | `< 100 ns` |
| Alokasi besar                   | `< 5 µs` |
| Pembebasan lokal-utas           | `< 15 ns` |
| Pembebasan lintas-utas          | `< 50 ns` |
| Validasi deref CBGR             | `< 15 ns` (`0 ns` saat dipromosikan ke `&checked T`) |
| Overhead memori                 | `< 5 %` |

Skalabilitas: jalur cepat lokal-utas berjalan tanpa kontensi hingga ~32 inti;
di atas itu, reklamasi segmen yang dilepaskan mendominasi.

## Lihat juga {#see-also}

- **[Model Mental & Batu Rosetta](/id/docs/getting-started/mental-model)** — sekilas tentang penyalinan berdasarkan nilai bawaan dan referensi tiga tingkat.
- **[Referensi](/id/docs/language/references)** dan **[CBGR](/id/docs/language/cbgr)** — panduan referensi dan CBGR untuk pengguna.
- **[Linearitas](/id/docs/language/linearity)** — tipe sumber daya substruktural `affine` dan `linear`.
- **[Internal CBGR](/id/docs/architecture/cbgr-internals)** — header, bit kapabilitas, lintasan analisis pelolosan, dan opkode VBC.
- **[Kontrak Intrinsik, Penyalinan Nilai & ABI](/id/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — kontrak penyalinan nilai dan referensi kembalian VBC/LLVM.
- **[Tingkat waktu-jalan → biaya memori](/id/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — penghitungan biaya alokator di seluruh tingkat waktu-jalan.
