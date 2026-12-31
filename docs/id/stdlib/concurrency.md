---
sidebar_position: 5
title: konkurensi
description: Proses kalkulus-π dan tipe sesi — fondasi konkurensi formal.
status: partial
status_detail: "Uji kesesuaian interpreter lulus di seluruh core-tests/concurrency/{process,session}, mencakup suku kalkulus-pi, nama bebas, substitusi penghindar-penangkapan, kesetaraan-alfa, Clone/Eq, dualitas Protocol sesi, kompatibilitas, dan kesamaan struktural. Paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/id/docs/stdlib/concurrency"
---

# `core.concurrency` — Aljabar proses & tipe sesi {#core-concurrency-process-algebra-session-types}

Model formal untuk komputasi konkuren: **kalkulus-π** (untuk semantik
proses) dan **tipe sesi** (untuk deskripsi protokol terstruktur). Kedua
modul merupakan cerminan yang menghadap pengguna dari inti
`verum_types::pi_calculus` dan `verum_types::session_types` milik
kompilator, memberi Anda tipe data aljabar untuk memodelkan dan menalar
tentang protokol konkuren secara langsung di Verum.

| Berkas | Isi di dalamnya |
|---|---|
| `process.vr` | `Process` (kalkulus-π), konstruktor cerdas, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (tipe sesi), konstruktor cerdas, `dual`, `compatible`, `protocols_equal` |

Untuk konkurensi runtime (utas, tugas, saluran), lihat
[`async`](/id/docs/stdlib/async) dan [`sync`](/id/docs/stdlib/sync).

## Memilih modul konkurensi {#choosing-a-concurrency-module}

| Tujuan | Modul | Yang disediakan |
|---|---|---|
| Menjalankan tugas asinkron, pembatalan terstruktur, saluran, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, saluran terbatas/tak terbatas, `select` |
| Kunci utas OS, atomik, penghalang (barrier), primitif bebas-tunggu | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Memodelkan dan membandingkan proses konkuren kalkulus-π | `core.concurrency.process` | AST `Process`, `free_names`, `substitute` yang menghindari penangkapan, `alpha_eq` |
| Menspesifikasikan dan memverifikasi protokol komunikasi dua pihak | `core.concurrency.session` | AST `Protocol` sesi, `dual`, `compatible`, `protocols_equal` struktural |

## Mulai cepat {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. Kesetaraan-α kalkulus-π mengabaikan penamaan saluran terikat
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. Dualitas tipe sesi memverifikasi protokol klien/server yang saling melengkapi
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## Kalkulus-π — `process.vr` {#π-calculus-process-vr}

### Aljabar suku `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — proses lembam
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — paralel
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — pembatasan nama
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — kirim pada x, nilai y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — terima pada x, ikat z
    | Replicate { inner: Heap<Process> };                                // !P      — replikasi tak hingga
```

`Process` mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Display`, dan `Debug`.
Perhatikan bahwa `PartialEq` / `Eq` memeriksa kesamaan **struktural (sintaktis)**:
`(νx) P` dan `(νy) P[x:=y]` dianggap tidak sama di bawah `==`. Gunakan
`alpha_eq` untuk kesetaraan-α.

### Konstruktor cerdas {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Nama bebas, substitusi, dan kesetaraan-α {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // menghindari penangkapan
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // kesetaraan-α tingkat de Bruijn
```

- `free_names` mengumpulkan setiap nama saluran, pesan, atau objek yang
  muncul di luar cakupan pengikat `Restrict` atau `Recv` yang melingkupinya.
- `substitute` mengganti kemunculan bebas dari `from` dengan `to`, sambil
  melakukan penamaan ulang-α pada pengikat (`Restrict` atau `Recv`) mana pun
  yang jika tidak dilakukan akan menangkap `to`.
- `alpha_eq` membandingkan dua proses hingga penamaan ulang yang konsisten
  atas nama terikat dengan menelusuri kedua pohon secara paralel menggunakan
  tingkat de Bruijn.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // Eq struktural membandingkan ejaan pengikat secara harfiah
```

### Aturan COMM {#comm-rule}

Reduksi khas kalkulus-π:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Diterjemahkan secara langsung: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
tereduksi menjadi `proc_par(p, substitute(q, "z", "y"))` untuk nama saluran
yang cocok.

---

## Tipe sesi — `session.vr` {#session-types-session-vr}

Mendeskripsikan protokol komunikasi pada tingkat tipe. Tipe sesi adalah
sebuah kontrak yang dijanjikan akan diikuti oleh suatu titik akhir saluran.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — kirim T, lalu Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — terima T, lalu Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — tawarkan pilihan
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — buat pilihan
    | End;                                                    // akhir protokol
```

`Protocol` mengimplementasikan `PartialEq`, `Eq`, `Clone`, `Display`, dan `Debug`.

### Konstruktor cerdas {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Dualitas dan kompatibilitas {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // kompatibel jika dan hanya jika protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Contoh — protokol masuk lalu kueri {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Sudut pandang klien
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // cabang sukses
                 recv("ErrorCode", end())));       // cabang gagal

// Sudut pandang server adalah dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

Modul `verum_types::session_types` milik kompilator menggunakan aljabar
tipe sesi ini untuk menganalisis protokol saluran — menangkap kebuntuan
(*deadlock*), jabat tangan yang terlupakan, dan ketidakcocokan protokol
secara statis.

---

## Mengapa model formal berada di sini {#why-formal-models-live-here}

Kalkulus-π dan tipe sesi adalah **fondasi semantik**, bukan primitif
runtime. Keduanya diekspos sebagai tipe data Verum agar Anda dapat:

- **Memodelkan** sistem konkuren secara simbolis sebelum mengimplementasikannya.
- **Memverifikasi** bahwa suatu implementasi konkret menyempurnakan spesifikasinya.
- **Menerjemahkan** antar sistem yang menggunakan kalkulus konkurensi
  yang berbeda (CSP ↔ kalkulus-π ↔ aktor).
- **Membuktikan properti** (bebas kebuntuan, tidak ada penggunaan saluran
  setelah ditutup, kemajuan/*progress*) menggunakan aljabar suku dan teknik
  bisimulasi standar.

## Pola umum {#common-patterns}

### Protokol klien-server dengan penguraian hingga {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Prefiks hingga terurai dari server gema: terima Int, kirim balik Int, ulangi.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Percabangan: "berhasil atau gagal" {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` vs `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — "tawarkan pilihan kepada pihak lain; saya
  menangani cabang mana pun yang mereka pilih" (pilihan eksternal).
- **`select(a, b)`** (`S₁ & S₂`) — "saya memilih cabangnya; pihak lain
  menangani mana pun yang saya pilih" (pilihan internal).

`dual` menukar `offer` ↔ `select` dan `send` ↔ `recv` agar sesuai dengan
pembalikan arah, dan `dual(dual(p)) == p`.

### Pemeriksaan linearitas {#linearity-checking}

Tipe sesi mengenkode **linearitas** — setiap pegangan saluran digunakan
tepat satu kali per langkah sebelum berlanjut ke protokol kelanjutannya:

- Tidak ada saluran yang digunakan setelah `End`.
- Tidak ada saluran yang dibiarkan tidak terpakai saat langkah masih tersisa.
- Tidak ada pengiriman ganda atau penerimaan ganda pada satu pegangan langkah.

## Interaksi dengan runtime {#interaction-with-the-runtime}

Saat runtime, kode bertipe sesi dikompilasi menjadi operasi saluran biasa —
`send`, `recv`, dan pencocokan pada tag `Select`/`Offer`. Tipe sesi tersebut
**dihapus** (*erased*); yang tersisa hanyalah protokol saluran bertipe tanpa
overhead apa pun di luar pasangan (`Sender<T>`, `Receiver<T>`) biasa.

Lihat [`stdlib/async`](/id/docs/stdlib/async) untuk lapisan runtime, dan
[cookbook/channels](/id/docs/cookbook/channels) untuk penggunaan sehari-hari.

## Bentuk lanjutan {#extended-forms}

### Kongruensi kalkulus-π {#π-calculus-congruences}

Aturan COMM merupakan reduksi struktural inti; kongruensi struktural standar
memperluasnya:

```
P | 0 ≡ P                                (identitas)
P | Q ≡ Q | P                            (komutativitas)
(P | Q) | R ≡ P | (Q | R)                (asosiatif)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (ekstrusi cakupan)
(νx)(νy)P ≡ (νy)(νx)P                    (pembatasan bersifat komutatif)
!P ≡ P | !P                              (replikasi terurai)
```

Kongruensi ini bersifat definisional. `core.concurrency.process` menyediakan
aljabar suku, `free_names`, `substitute` yang menghindari penangkapan, dan
`alpha_eq`; bangun pereduksi atau pemeriksa kongruensi di atas primitif
tersebut dengan pencocokan pola pada `Process`.

### Tipe sesi biner vs. multi-pihak {#binary-vs-multi-party-session-types}

`core.concurrency.session` memodelkan tipe sesi **biner** (dua pihak), di mana
dualitas pihak tunggal (`dual`) menentukan kompatibilitas. Protokol
multi-pihak (N-pihak) ditangani dengan memproyeksikan spesifikasi protokol
global ke dalam tipe sesi lokal per peran.

## Status {#status}

| Berkas | Status | Suite kesesuaian |
|---|---|---|
| `mod.vr` | **partial** | — (ekspor ulang payung) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Referensi silang {#cross-references}

- **[async](/id/docs/stdlib/async)** — implementasi runtime untuk saluran
  (`Sender`/`Receiver`).
- **[sync](/id/docs/stdlib/sync)** — primitif sinkronisasi tingkat lebih
  rendah.
- **[logic](/id/docs/stdlib/logic)** — logika linear, metateori yang
  melandasi tipe sesi (tipe sesi berkorespondensi dengan proposisi logika
  linear di bawah korespondensi Curry–Howard).
- **[control](/id/docs/stdlib/control)** — kontinuasi terbatas; dapat
  digunakan untuk mengenkode protokol sesi.
- **[cookbook/channels](/id/docs/cookbook/channels)** — penggunaan saluran
  sehari-hari.
- **[language/async-concurrency](/id/docs/language/async-concurrency)** —
  antarmuka runtime.
