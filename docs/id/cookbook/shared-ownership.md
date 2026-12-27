---
title: "Shared<T> dan pemutusan siklus dengan Weak<T>"
description: "Heap multipemilik, penghitungan referensi, dan pemutusan siklus tanpa kebocoran."
locale: "id"
canonicalId: "cookbook/shared-ownership"
canonicalSha256: "7f4988af211e5d55"
slug: "/id/docs/cookbook/shared-ownership"
---

# `Shared<T>` + `Weak<T>` {#shared-weak}

`Heap<T>` adalah kepemilikan tunggal; `Shared<T>` adalah kepemilikan ganda
melalui penghitungan referensi atomik. `Weak<T>` memutus siklus.

## Mulai cepat {#quick-start}

Mutasikan `Shared<Int>` yang dimiliki secara unik di tempat melalui `get_mut()`,
lalu klon untuk berbagi kepemilikan baca-saja lintas pegangan dan amati
`strong_count()`:

```verum
fn main() {
    let mut s: Shared<Int> = Shared.new(42);
    assert_eq(s.strong_count(), 1);
    *s.get_mut().unwrap() += 1;
    assert_eq(*s, 43);

    let copy1 = s.clone();
    let copy2 = s.clone();
    assert_eq(s.strong_count(), 3);
    assert_eq(*copy1, 43);
    assert_eq(*copy2, 43);
    print(f"shared ok: count={s.strong_count()}, val={*s}");
}
```

### Kapan menggunakan `Shared` {#when-to-reach-for-shared}

- Beberapa tugas membutuhkan data yang sama.
- Anda ingin data dibebaskan secara otomatis saat tidak ada lagi yang mereferensikannya.
- Anda tidak bisa (atau tidak ingin) menetapkan satu pemilik tunggal.

```verum
let config: Shared<Config> = Shared.new(load_config());
let copy1 = config.clone();        // menaikkan hitungan kuat menjadi 2
let copy2 = config.clone();        // 3
config.strong_count();            // -> 3
```

Semua klon menunjuk ke muatan yang sama. Pemilik kuat terakhir men-drop muatan
tersebut. Pegangan lemah (weak handle) dapat hidup lebih lama darinya dan
mempertahankan alokasi yang digunakan untuk hitungan referensi.

### Akses eksklusif dengan `get_mut` {#exclusive-access-with-getmut}

```verum
let mut s: Shared<Int> = Shared.new(42);
*s.get_mut().unwrap() += 1;
```

Gunakan `borrow()` (atau `get()`) untuk pembacaan bersama. Penulisan melalui
`get_mut()` memerlukan pegangan yang dapat dimutasi, satu pemilik kuat, dan
nol pegangan lemah. `is_unique()` hanya memeriksa hitungan kuat.

Secara internal di `core/base/memory.vr`, `get_mut()` memperoleh status kunci
atomik pada kata hitungan-lemah (`WEAK_COUNT_LOCKED`) melalui compare-and-swap
sambil memeriksa `strong_count == 1`, yang mengurutkan terhadap panggilan
`downgrade()` yang konkuren. Untuk mutasi clone-on-write ketika `T: Clone`,
gunakan `make_unique()`; untuk memindahkan `T` keluar saat Anda merupakan
pemilik kuat terakhir, gunakan `try_unwrap()`. Untuk nilai yang diperbarui
secara konkuren oleh beberapa tugas, bagikan penghitung atomik atau wadah yang
tersinkronisasi sebagai gantinya.

### Siklus bocor tanpa `Weak` {#cycles-leak-without-weak}

Anak yang menunjuk ke induk melalui `Shared` menciptakan siklus referensi yang
tidak dapat diputus oleh ARC:

```verum
type Node is {
    value: Int,
    parent: Maybe<Shared<Node>>,
    children: List<Shared<Node>>,
};
// Induk memiliki anak; anak memiliki induk. Tidak ada hitungan referensi yang mencapai 0.
// Memori bocor.
```

### Putus dengan `Weak` {#break-with-weak}

Sketsa deklarasi ini menunjukkan tepi anak yang memiliki dan tautan induk yang
lemah:

```verum
type Node is {
    value: Int,
    parent: Maybe<Weak<Node>>,           // tidak memiliki (non-owning)
    children: List<Shared<Node>>,
};

implement Node {
    fn new(value: Int) -> Shared<Node> {
        Shared.new(Node { value, parent: Maybe.None, children: List.new() })
    }

    fn parent(&self) -> Maybe<Shared<Node>> {
        self.parent.as_ref().and_then(Weak.upgrade)
    }
}
```

Memperbarui simpul bersama memerlukan API mutasi eksplisit. Topologi
kepemilikan di atas tidak membuat mutasi melalui pegangan hasil klon menjadi
sah; `clone().get_mut().unwrap()` tidak dapat membentuk akses unik selama
pegangan kuat aslinya masih hidup.

- `s.downgrade() -> Weak<T>` — membuat pegangan non-pemilik.
- `Weak<T>.upgrade() -> Maybe<Shared<T>>` — mengembalikan `Some` jika target
  masih hidup; `None` jika `Shared` terakhir sudah di-drop.
- `Weak` tidak menjaga alokasi tetap hidup; siklus yang hanya melibatkan
  `Shared` + `Weak` dibebaskan dengan benar.

### Kasus umum {#typical-cases}

| Hubungan | Pola |
|---|---|
| Pohon (induk memiliki anak) | induk `Shared`, anak `Weak` sebagai penunjuk balik |
| Pengamat (observer) | subjek menyimpan `List<Weak<Observer>>`; pengamat memegang `Shared<Subject>` (atau tidak memegang apa pun) |
| Tembolok dengan ref lemah ke nilai termuat | `Map<Key, Weak<Value>>` |
| Graf dengan simpul bersama | `Shared<Mutex<GraphData>>` — data terpusat, hindari siklus sepenuhnya |

### Pemeriksaan hitungan {#count-inspection}

```verum
let strong = s.strong_count();      // jumlah klon Shared saat ini
let weak = s.weak_count();          // jumlah klon Weak saat ini
```

### Keamanan utas {#thread-safety}

- `Shared<T>` bersifat `Send` dan `Sync` ketika `T: Send + Sync`.
- Pengklonan / pengedropan bersifat atomik.
- **Mutasi interior tetap memerlukan sinkronisasi** — bungkus dalam
  `Mutex<T>` / `RwLock<T>` atau gunakan tipe atomik (`AtomicInt`, `AtomicU64`,
  `AtomicBool`, `AtomicPtr<T>`) untuk penulisan multitugas.

### Jebakan — secara tidak sengaja membentuk siklus {#pitfall-accidentally-constructing-a-cycle}

Selalu audit *kedua arah*: jika `Shared<Parent>` memegang
`List<Shared<Child>>` dan `Shared<Child>` memegang `Shared<Parent>`, Anda
memiliki siklus. Salah satu dari kedua panah tersebut **harus** berupa `Weak`.

### Mengapa tidak ada `Rc<T>` utas tunggal yang terpisah? {#why-no-separate-single-threaded-rc}

Verum hanya mengekspos satu pegangan terhitung-referensi, `Shared<T>`, dengan
penghitung atomik. Biayanya adalah satu atomic-fetch-add pada `.clone()` dan
satu atomic-fetch-sub saat drop — biasanya 1–2 ns pada CPU modern, dan atomik
tanpa kontensi pada baris tembolok yang sama hampir gratis dibandingkan lalu
lintas memori di sekitarnya.

Untuk kasus langka ketika biaya atomik benar-benar berpengaruh dalam kalang
utas tunggal yang ketat, utamakan alternatif sebaris — kirim referensi `&T`,
pegang kepemilikan di balik `Heap<T>` induk, atau gunakan `Cow.Borrowed`.
Model biayanya menjadi eksplisit pada batas tipe alih-alih tersembunyi di
balik tipe terhitung-referensi yang paralel.

### Lihat juga {#see-also}

- **[base → memory](/id/docs/stdlib/base#heap-shared-cow-pin)** —
  `Heap`, `Shared`, `Weak`.
- **[mem](/id/docs/stdlib/mem#shared-atomically-ref-counted)** —
  detail implementasi.
- **[Shared state](/id/docs/cookbook/shared-state)** — pola mutasi
  multitugas.
