---
sidebar_position: 33
title: script
description: "Penulisan skrip tertanam — program host Verum mengompilasi dan menjalankan skrip Verum pada waktu jalan, di dalam proses, pada interpreter VBC yang sama, dengan marshaling nilai bertipe, callback host, sesi kompilasi-sekali, dan dunia bersama."
status: partial
status_detail: "Pengujian kesesuaian interpreter di core-tests/script/engine mencakup Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval, dan klasifikasi ErrorKind, di samping pengujian regresi untuk callback host yang ditangkap dan generik, identitas host, serta masa hidup handle Engine; isolasi sandbox penuh dan paritas AOT native tetap dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/id/docs/stdlib/script"
---

# `core.script` — Verum sebagai bahasa skripnya sendiri {#core-script-verum-as-its-own-scripting-language}

**Lapisan:** Cincin 4 (`language-services`) · **Mount:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` memungkinkan program host Verum mengompilasi dan mengeksekusi
skrip Verum secara dinamis pada waktu jalan, di dalam proses, pada interpreter
VBC yang sama tempat host itu berjalan — tanpa runtime VM sekunder. Nilai
skalar (`Nil`, `Bool`, `Int`, `Float`), `Text`, `List`, dan `Map` di-marshal
secara rekursif hingga kedalaman bersarang berapa pun melintasi batas host/skrip.

Pilih `core.script` saat menyematkan plugin yang dipasok pengguna, mesin aturan,
atau skrip gim/alur kerja di dalam proses host Verum. Untuk skrip `.vr` baris
perintah mandiri yang dijalankan langsung dari shell, lihat
[Mode skrip](/id/docs/getting-started/script-mode) dan [`core.shell.script`](/id/docs/stdlib/shell#script).

## Memilih API penulisan skrip {#choosing-a-scripting-api}

| Kebutuhan | Gunakan | Permukaan utama |
| --- | --- | --- |
| Evaluasi dinamis sekali jalan dengan global host dan callback | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Evaluasi terbatas sumber daya dengan batas memori, bahan bakar, dan jam dinding | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Kompilasi sekali (modul tunggal atau multi-modul) dan panggil berulang kali pada satu heap bersama | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| REPL atau buku catatan berstatus yang mempertahankan global bersama dan heap di seluruh eksekusi keseluruhan skrip | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Skrip CLI `.vr` mandiri yang dijalankan langsung dari shell (tanpa penyematan host) | [Mode skrip](/id/docs/getting-started/script-mode), [`core.shell.script`](/id/docs/stdlib/shell#script) | Penjalan shebang/frontmatter, `args`, `arg`, `bootstrap`, `script_main` |

## Mulai cepat {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## Permukaan API publik (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script` mengekspor ulang enam tipe utama dari `core.script.engine`:

| Tipe | Peran |
| --- | --- |
| `Engine` | Permukaan host kompilasi-dan-jalankan `affine` (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; dibebaskan saat `Drop`) |
| `Session` | Handle kompilasi-sekali `affine` atas satu atau beberapa skrip tertaut yang berbagi satu heap (`call(fn_name)`; dibebaskan saat `Drop`) |
| `World` | Lingkungan evaluasi persisten `affine` yang tabel bersama dan heap-nya bertahan melintasi evaluasi keseluruhan skrip (`new`, `eval(source)`; dibebaskan saat `Drop`) |
| `ScriptValue` | Nilai batas termarshal: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Hasil evaluasi: `Ok(ScriptValue)` atau `Err(Text)` |
| `ErrorKind` | Kategori kegagalan yang dikembalikan oleh `Engine.last_error_kind()`: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine` vs `Session` vs `World` {#engine-vs-session-vs-world}

| Handle | Model kompilasi | Masa hidup status & heap | Global / callback host | Paling cocok untuk |
|---|---|---|---|---|
| `Engine` | Mengompilasi pada setiap `eval` / `call` / `call_args` | Heap baru per pemanggilan; batas diatur melalui `Engine.sandboxed(...)` | Mendukung global `set_*` dan callback `register` | Evaluasi aturan sekali jalan, cuplikan tak tepercaya, dan pembuatan handle `Session` |
| `Session` | Kompilasi sekali melalui `Engine.load` / `link` / `link2`, panggil berkali-kali dengan `call(fn_name)` | Heap bersama di seluruh pemanggilan `call` dalam sesi | Mewarisi global & callback mesin sejak waktu pembuatan | Plugin loop panas, skrip multi-modul, dan pemanggilan callback berulang |
| `World` | Mengompilasi setiap `eval(source)` secara dinamis terhadap dunia yang ada | Heap persisten dan tabel bersama yang dipertahankan di seluruh evaluasi keseluruhan skrip | Status evaluasi persisten yang mandiri | REPL interaktif, buku catatan berstatus, dan ruang kerja skrip inkremental |

### Metode `Engine`, `Session`, dan `World` {#engine-session-and-world-methods}

| Penerima | Metode | Tanda tangan | Perilaku |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Membuat mesin dengan batas default (permisif) |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Membuat mesin dengan batas sumber daya (`0` membiarkan batas tersebut tidak dibatasi) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | Menanam global host `Int` yang dapat dibaca melalui `script_global_int` |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | Menanam global host `Text` yang dapat dibaca melalui `script_global_text` |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | Menanam global host `Bool` yang dapat dibaca melalui `script_global_bool` |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | Menanam global host `Float` yang dapat dibaca melalui `script_global_float` |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | Melakukan marshaling global `List` yang dapat dibaca melalui `script_global_list` |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | Melakukan marshaling global `Map` yang dapat dibaca melalui `script_global_map` |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | Mendaftarkan callback host yang dapat dipanggil melalui `script_host_call_int` |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Mengompilasi dan menjalankan `main` di dalam `source` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | Mengompilasi `source` dan memanggil titik masuk bernama `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | Mengompilasi `source` dan memanggil `fn_name` dengan argumen skalar posisional |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Mengompilasi satu skrip sekali menjadi `Session` yang dapat digunakan kembali |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | Menautkan dua skrip menjadi satu `Session` ber-heap bersama |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Menautkan daftar skrip menjadi satu `Session` ber-heap bersama |
| `Engine` | `stdout` | `fn(&self) -> Text` | Stdout yang tertangkap dari `eval` atau `call` terbaru pada mesin |
| `Engine` | `last_error` | `fn(&self) -> Text` | Diagnostik kompilasi/penautan dari kegagalan `link` / `link2` terbaru |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Kategori terstruktur dari kegagalan terbaru mesin |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Memanggil `fn_name` tanpa mengompilasi ulang, berbagi status di seluruh pemanggilan |
| `World` | `new` | `fn() -> World` | Membuat dunia evaluasi persisten yang kosong |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Mengompilasi dan menjalankan `main` terhadap heap persisten dan tabel bersama milik dunia tersebut |

## Contoh terapan {#worked-examples}

### Eksekusi ter-sandbox dan inspeksi galat terstruktur {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Batasi memori pada 4 MiB, bahan bakar pada 50_000 instruksi, jam dinding pada 250 ms.
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### Meneruskan global host bertipe dan menangkap `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### Mendaftarkan callback host (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)` menerima `fn(Int) -> Int`. Closure yang
didaftarkan mempertahankan lingkungan yang ditangkapnya dan argumen generik
leksikalnya (termasuk closure bersarang); pendaftaran mempertahankan nilai
yang dapat dipanggil alih-alih meratakannya menjadi pengenal fungsi polos.

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

Sebuah callback terikat pada interpreter host dan modul asalnya. Host asing,
host yang kedaluwarsa, atau penyetelan ulang host membatalkan otoritas tersebut,
dan kegagalan callback merambat kembali melalui evaluasi skrip. Operasi mesin
menggunakan handle milik interpreter yang terperiksa dengan sewa eksekusi
eksklusif: handle usang dan akses masuk ulang (reentrant) ke mesin yang aktif
akan ditolak.

### Memanggil fungsi bernama (`call` dan `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Teruskan data melalui global host + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Teruskan argumen skalar posisional melalui call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Sesi kompilasi-sekali dan multi-skrip (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call`, dan `call_args` mengompilasi sumber pada setiap pemanggilan.
Gunakan `load`, `link2`, atau `link` untuk mengompilasi sekali menjadi `Session`
yang fungsi-fungsinya berbagi satu heap di seluruh pemanggilan `Session.call`.
Jika penautan gagal, periksa `engine.last_error()` dan `engine.last_error_kind()`
untuk melihat diagnostik kompilasi/penautan.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Satu skrip dikompilasi sekali:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Dua skrip ditautkan menjadi satu sesi bersama:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Daftar skrip plugin sembarang:
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### Lingkungan multi-evaluasi persisten (`World.new` dan `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` mempertahankan tabel kunci/nilai bersama dan heap di seluruh pemanggilan
`World.eval` yang terpisah. Satu skrip menulis nilai melalui `script_set_int` /
`script_set_text` (atau `script_set_bool`, `script_set_float`, `script_set_list`,
`script_set_map`), dan skrip berikutnya membacanya kembali melalui `script_global_*`:

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## Intrinsik host sisi skrip (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Skrip yang berjalan di dalam `Engine` atau `World` berkomunikasi dengan host
atau dunia bersama melalui intrinsik sisi skrip yang dideklarasikan di
`core.intrinsics.runtime.scripting`:

| Intrinsik | Tanda tangan | Perilaku |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Tag jenis dinamis dari global host/bersama (`0` Nil/absen, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` lainnya) |
| `script_global_int` | `fn(name: Text) -> Int` | Membaca global `Int` (`0` jika tidak ada atau salah jenis) |
| `script_global_text` | `fn(name: Text) -> Text` | Membaca global `Text` (`""` jika tidak ada) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Membaca global `Bool` (`false` jika tidak ada atau salah jenis) |
| `script_global_float` | `fn(name: Text) -> Float` | Membaca global `Float` (`0.0` jika tidak ada atau salah jenis) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Merekonstruksi `List<T>` host/dunia di heap skrip |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Merekonstruksi `Map<K, V>` host/dunia di heap skrip |
| `script_set_int` | `fn(name: Text, value: Int)` | Menulis `Int` ke tabel global bersama |
| `script_set_text` | `fn(name: Text, value: Text)` | Menulis `Text` ke tabel global bersama |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Menulis `Bool` ke tabel global bersama |
| `script_set_float` | `fn(name: Text, value: Float)` | Menulis `Float` ke tabel global bersama |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Membagikan `List<T>` ke tabel global bersama |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Membagikan `Map<K, V>` ke tabel global bersama |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Memanggil callback `fn(Int) -> Int` yang terdaftar di host (`0` jika tidak terdaftar) |

## Hook kompilator, perilaku native, dan batas nilai {#compiler-hook-native-behavior-and-value-boundaries}

### Persyaratan hook kompilator {#compiler-hook-requirement}

`Engine` mengompilasi string sumber melalui hook kompilator yang terpasang di
host (tersedia di Verum CLI, REPL, dan host mana pun yang menautkan
`verum_compiler`) lalu mengeksekusinya di interpreter VBC. Tanpa hook tersebut,
evaluasi sumber gagal dengan `ErrorKind.Unavailable`.

Dalam eksekutabel native yang dipangkas (stripped) yang menggunakan permukaan
`core.intrinsics.runtime.scripting` tingkat rendah secara langsung,
`script_engine_eval` mengembalikan keluaran di mana `script_outcome_is_ok`
bernilai `false` dan `script_engine_last_error_kind` mengembalikan `4`
(`ErrorKind.Unavailable`). Keluaran yang gagal tetap dapat dibaca setelah mesin
dibebaskan; bebaskan setiap keluaran dengan `script_outcome_free` dan setiap
mesin dengan `script_engine_free`. Meneruskan handle yang sudah kedaluwarsa atau
jenis handle yang salah akan memicu galat waktu jalan.

### Handle afin dan cakupan validasi {#affine-handles-and-validation-scope}

`Engine`, `Session`, dan `World` dideklarasikan `affine` sehingga masing-masing
memiliki handle native-nya secara unik dan membebaskannya secara deterministik
saat `Drop`. Registri handle terperiksa saat ini mencakup `Engine`; `Session`,
`World`, dan handle keluaran mentah masih mempertahankan jalur pointer mentah
yang memerlukan penanganan masa hidup yang disiplin.

### Marshaling nilai dan batas kapabilitas {#value-marshaling-and-capability-limits}

- Callback host berjalan terhadap status interpreter host asalnya, sementara
  evaluasi skrip berjalan di status interpreter-nya sendiri; nilai yang melintasi
  batas di-marshal alih-alih berbagi pointer mentah antar-interpreter yang tidak terkait.
- `Engine.call_args` mendukung argumen skalar mandiri. Teruskan nilai `Text`,
  `List`, dan `Map` melalui `set_text`, `set_list`, dan `set_map` (lalu baca di
  sisi skrip dengan `script_global_*`).
- Penegakan kapabilitas bergantung pada titik masuk: jalur eksekusi keluaran
  milik mesin memasang kebijakan kapabilitasnya (`ScriptCaps`), sedangkan sesi
  terkompilasi dan dunia bersarang tidak mewarisi otoritas tersebut secara seragam.
  Penggunaan kembali interpreter tidak dengan sendirinya membuktikan isolasi
  sandbox bagi kode tak tepercaya — lihat [batas penegakan skrip](/id/docs/getting-started/script-mode#enforcement-limits).
- Regresi interpreter di [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)
  mencakup pembungkus `Engine`, callback generik yang ditangkap dan bersarang,
  pemeriksaan identitas host, kegagalan callback, dan handle usang. Pengujian tersebut
  tidak membuktikan kesesuaian modul penuh, isolasi skrip tak tepercaya, atau paritas native.

## Lihat juga {#see-also}

- [Mode skrip](/id/docs/getting-started/script-mode) — skrip `.vr` mandiri dengan shebang, frontmatter `// /// script`, dan singgahan beralamat-isi.
- [`core.shell.script`](/id/docs/stdlib/shell#script) — `args`, `arg`, `exit`, `die`, `bootstrap`, dan `script_main` untuk skrip shell baris perintah.
- [`core.cog`](/id/docs/stdlib/cog) — inspeksi arsip `.vbca` dan manifes cog.
