---
sidebar_position: 33
title: script
description: "Gömülü betik çalıştırma — bir konak (host) Verum programı, çalışma zamanında, süreç içinde, aynı VBC yorumlayıcısı üzerinde türlü değer serileştirme, konak geri çağrıları, tek seferlik derleme oturumları ve paylaşılan dünyalar ile Verum betiklerini derler ve çalıştırır."
status: partial
status_detail: "core-tests/script/engine içindeki yorumlayıcı uyumluluk testleri Engine.{eval, call, load, stdout, last_error_kind}, Session.call, World.eval ve ErrorKind sınıflandırmasını kapsarken, yakalanan ve jenerik konak geri çağrıları, konak kimliği ve Engine tutamaç ömrüne yönelik regresyonlar da buna eşlik eder; tam korumalı alan (sandboxing) ve yerel AOT denkliği ayrı olarak izlenmeye devam etmektedir."
locale: "tr"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/tr/docs/stdlib/script"
---

# `core.script` — Kendi betik dili olarak Verum {#core-script-verum-as-its-own-scripting-language}

**Katman:** Halka 4 (`language-services`) · **Bağlama:** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script`, bir konak (host) Verum programının Verum betiklerini çalışma
zamanında, süreç içinde ve konağın üzerinde çalıştığı aynı VBC (Verum bayt
kodu) yorumlayıcısı üzerinde dinamik olarak derleyip çalıştırmasını sağlar —
ikincil bir VM çalışma zamanı olmadan. Skalerler (`Nil`, `Bool`, `Int`,
`Float`), `Text`, `List` ve `Map` değerleri konak/betik sınırı boyunca
isteğe bağlı iç içe geçme derinliğine kadar özyinelemeli olarak aktarılır.

Bir Verum konak sürecinin içine kullanıcı tarafından sağlanan eklentiler,
kural motorları veya oyun/iş akışı betikleri gömerken `core.script` seçin.
Kabuktan doğrudan çalıştırılan tek başına komut satırı `.vr` betikleri için
[Betik kipi](/tr/docs/getting-started/script-mode) ve
[`core.shell.script`](/tr/docs/stdlib/shell#script) belgelerine bakın.

## Bir betik API'si seçme {#choosing-a-scripting-api}

| Gereksinim | Kullanılacak | Birincil yüzey |
| --- | --- | --- |
| Konak küreselleri ve geri çağrılarıyla tek seferlik dinamik değerlendirme | `Engine.new()` | `eval`, `call`, `call_args`, `set_*`, `register`, `stdout` |
| Bellek, yakıt ve duvar saati sınırlarıyla kaynak sınırlı değerlendirme | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`, `last_error_kind`, `ErrorKind` |
| Tek seferde derleyip (tek veya çok modüllü) tek bir paylaşılan yığın üzerinde yinelemeli olarak çağırmak | `Session` | `Engine.load`, `Engine.link`, `Engine.link2`, `Session.call` |
| Tüm betik çalıştırmaları boyunca paylaşılan küreselleri ve yığını koruyan durumlu REPL veya not defteri | `World` | `World.new`, `World.eval`, `script_set_*`, `script_global_*` |
| Doğrudan kabuktan çalıştırılan tek başına CLI `.vr` betikleri (konak gömme olmadan) | [Betik kipi](/tr/docs/getting-started/script-mode), [`core.shell.script`](/tr/docs/stdlib/shell#script) | Shebang/ön metin çalıştırıcısı, `args`, `arg`, `bootstrap`, `script_main` |

## Hızlı başlangıç {#quick-start}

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

## Genel API yüzeyi (`core.script.engine`) {#public-api-surface-core-script-engine}

`core.script`, `core.script.engine` içinden altı birincil türü yeniden dışa
aktarır:

| Tür | Rol |
| --- | --- |
| `Engine` | `affine` derle-ve-çalıştır konak yüzeyi (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`; `Drop` üzerinde serbest bırakılır) |
| `Session` | Tek bir yığını paylaşan bir veya daha fazla bağlantılı betik üzerinde `affine` tek seferlik derleme tutamacı (`call(fn_name)`; `Drop` üzerinde serbest bırakılır) |
| `World` | Paylaşılan tablosu ve yığını tüm betik değerlendirmeleri boyunca taşınan `affine` kalıcı değerlendirme ortamı (`new`, `eval(source)`; `Drop` üzerinde serbest bırakılır) |
| `ScriptValue` | Sınır boyunca aktarılan değer: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown` |
| `ScriptResult` | Değerlendirme sonucu: `Ok(ScriptValue)` veya `Err(Text)` |
| `ErrorKind` | `Engine.last_error_kind()` tarafından döndürülen hata kategorisi: `NoError` (0), `Compile` (1), `Runtime` (2), `NotFound` (3), `Unavailable` (4), `Internal` (5) |

### `Engine`, `Session` ve `World` karşılaştırması {#engine-vs-session-vs-world}

| Tutamaç | Derleme modeli | Durum ve yığın ömrü | Konak küreselleri / geri çağrıları | En uygun kullanım |
|---|---|---|---|---|
| `Engine` | Her `eval` / `call` / `call_args` çağrısında derler | Çağrı başına yeni yığın; sınırlar `Engine.sandboxed(...)` ile belirlenir | `set_*` küresellerini ve `register` geri çağrılarını destekler | Tek seferlik kural değerlendirmesi, güvenilmeyen parçacıklar ve `Session` tutamaçları oluşturma |
| `Session` | `Engine.load` / `link` / `link2` ile bir kez derler, `call(fn_name)` ile birçok kez çağırır | Oturumdaki tüm `call` çağrıları arasında paylaşılan yığın | Oluşturulma anındaki motor küresellerini ve geri çağrılarını devralır | Sıcak döngü eklentileri, çok modüllü betikler ve tekrarlı geri çağrı çağrımları |
| `World` | Her `eval(source)` çağrısını mevcut bir dünyaya karşı dinamik olarak derler | Tüm betik değerlendirmeleri boyunca taşınan kalıcı yığın ve paylaşılan tablo | Kendi kendine yeten kalıcı değerlendirme durumu | Etkileşimli REPL'ler, durumlu not defterleri ve artımlı betik çalışma alanları |

### `Engine`, `Session` ve `World` yöntemleri {#engine-session-and-world-methods}

| Alıcı | Yöntem | İmza | Davranış |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | Varsayılan (izin verici) sınırlarla bir motor oluşturur |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | Kaynak sınırlı bir motor oluşturur (`0`, ilgili sınırı sınırsız bırakır) |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | `script_global_int` ile okunabilen bir `Int` konak küreseli tanımlar |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | `script_global_text` ile okunabilen bir `Text` konak küreseli tanımlar |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | `script_global_bool` ile okunabilen bir `Bool` konak küreseli tanımlar |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | `script_global_float` ile okunabilen bir `Float` konak küreseli tanımlar |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | `script_global_list` ile okunabilen bir `List` küreselini aktarır |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | `script_global_map` ile okunabilen bir `Map` küreselini aktarır |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | `script_host_call_int` ile çağrılabilen bir konak geri çağrısı kaydeder |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | `source` içindeki `main` işlevini derler ve çalıştırır |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | `source` kaynağını derler ve adlandırılmış `fn_name` girişini çağırır |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | `source` kaynağını derler ve konumsal skaler argümanlarla `fn_name` işlevini çağırır |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | Tek bir betiği yeniden kullanılabilir bir `Session` içine bir kez derler |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | İki betiği paylaşılan yığınlı tek bir `Session` içine bağlar |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | Bir betik listesini paylaşılan yığınlı tek bir `Session` içine bağlar |
| `Engine` | `stdout` | `fn(&self) -> Text` | Motorun en son `eval` veya `call` çağrısından yakalanan `stdout` çıktısı |
| `Engine` | `last_error` | `fn(&self) -> Text` | En son başarısız `link` / `link2` çağrısından gelen derleme/bağlama tanısı |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | Motorun en son hatasının yapılandırılmış kategorisi |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | Yeniden derlemeden, çağrılar arasında durumu paylaşarak `fn_name` işlevini çağırır |
| `World` | `new` | `fn() -> World` | Boş, kalıcı bir değerlendirme dünyası oluşturur |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | Dünyanın kalıcı yığınına ve paylaşılan tablosuna karşı `main` işlevini derler ve çalıştırır |

## Çalışılmış örnekler {#worked-examples}

### Korumalı alan yürütümü ve yapılandırılmış hata incelemesi {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // Cap memory at 4 MiB, fuel at 50_000 instructions, wall-clock at 250 ms.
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

### Türlü konak küreselleri geçirme ve `stdout()` yakalama {#passing-typed-host-globals-and-capturing-stdout}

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

### Konak geri çağrıları kaydetme (`register`) {#registering-host-callbacks-register}

`Engine.register(name, callback)`, `fn(Int) -> Int` kabul eder. Kaydedilen
kapanışlar (closures) yakalanan ortamlarını ve sözlüksel jenerik
argümanlarını (iç içe kapanışlar dahil) korur; kayıt işlemi çağrılabilir
değeri yalın bir işlev tanımlayıcısına düzleştirmek yerine değerin kendisini
saklar.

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

Bir geri çağrı kaynak konak yorumlayıcısına ve modülüne bağlıdır. Yabancı bir
konak, süresi dolmuş bir konak veya konak sıfırlaması bu yetkiyi geçersiz
kılar ve geri çağrı hataları betik değerlendirmesi üzerinden geriye yayılır.
Motor işlemleri, münhasır bir yürütme kiralamasıyla denetlenen yorumlayıcı
sahipli tutamaçları kullanır: bayat tutamaçlar ve etkin bir motora yeniden
girişli (reentrant) erişim reddedilir.

### Adlandırılmış işlevleri çağırma (`call` ve `call_args`) {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // Pass data via host globals + call().
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // Pass positional scalar arguments via call_args().
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### Tek seferlik derleme ve çoklu betik oturumları (`load`, `link`, `link2`) {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`, `call` ve `call_args` kaynağı her çağrıda derler. İşlevleri
`Session.call` çağrıları arasında tek bir yığını paylaşan bir `Session`
içine bir kez derlemek için `load`, `link2` veya `link` kullanın. Bağlama
başarısız olursa derleme/bağlama tanısı için `engine.last_error()` ve
`engine.last_error_kind()` yöntemlerini inceleyin.

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // Single script compiled once:
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // Two scripts linked into one shared session:
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // Arbitrary list of plugin scripts:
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

### Kalıcı çoklu değerlendirme ortamları (`World.new` ve `World.eval`) {#persistent-multi-eval-environments-world-new-and-world-eval}

`World`, ayrı `World.eval` çağrıları arasında paylaşılan bir anahtar/değer
tablosunu ve yığını korur. Bir betik değerleri `script_set_int` /
`script_set_text` (veya `script_set_bool`, `script_set_float`,
`script_set_list`, `script_set_map`) ile yazar ve sonraki betikler bunları
`script_global_*` ile geri okur:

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

## Betik tarafı konak içsel işlevleri (`core.intrinsics.runtime.scripting`) {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

Bir `Engine` veya `World` içinde çalışan betikler,
`core.intrinsics.runtime.scripting` içinde bildirilen betik tarafı içsel
işlevleri aracılığıyla konak veya paylaşılan dünya ile iletişim kurar:

| İçsel işlev | İmza | Davranış |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | Bir konak/paylaşılan küreselin dinamik tür etiketi (`0` Nil/yok, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` diğer) |
| `script_global_int` | `fn(name: Text) -> Int` | Bir `Int` küreseli okur (yoksa veya yanlış türdeyse `0`) |
| `script_global_text` | `fn(name: Text) -> Text` | Bir `Text` küreseli okur (yoksa `""`) |
| `script_global_bool` | `fn(name: Text) -> Bool` | Bir `Bool` küreseli okur (yoksa veya yanlış türdeyse `false`) |
| `script_global_float` | `fn(name: Text) -> Float` | Bir `Float` küreseli okur (yoksa veya yanlış türdeyse `0.0`) |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | Betik yığınında bir konak/dünya `List<T>` listesini yeniden kurar |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | Betik yığınında bir konak/dünya `Map<K, V>` eşlemini yeniden kurar |
| `script_set_int` | `fn(name: Text, value: Int)` | Paylaşılan küresel tablosuna bir `Int` yazar |
| `script_set_text` | `fn(name: Text, value: Text)` | Paylaşılan küresel tablosuna bir `Text` yazar |
| `script_set_bool` | `fn(name: Text, value: Bool)` | Paylaşılan küresel tablosuna bir `Bool` yazar |
| `script_set_float` | `fn(name: Text, value: Float)` | Paylaşılan küresel tablosuna bir `Float` yazar |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | Paylaşılan küresel tablosunda bir `List<T>` paylaşır |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | Paylaşılan küresel tablosunda bir `Map<K, V>` paylaşır |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | Konak tarafından kaydedilmiş bir `fn(Int) -> Int` geri çağrısını çağırır (kayıtlı değilse `0`) |

## Derleyici kancası, yerel davranış ve değer sınırları {#compiler-hook-native-behavior-and-value-boundaries}

### Derleyici kancası gereksinimi {#compiler-hook-requirement}

`Engine`, kaynak dizgelerini konağın yüklü derleyici kancası (Verum CLI,
REPL ve `verum_compiler` bağlayan herhangi bir konakta bulunur) aracılığıyla
derler ve VBC yorumlayıcısında yürütür. Bu kanca olmadan kaynak
değerlendirmesi `ErrorKind.Unavailable` ile başarısız olur.

Doğrudan alt düzey `core.intrinsics.runtime.scripting` yüzeyini kullanan
soyulmuş (stripped) yerel çalıştırılabilir dosyalarda `script_engine_eval`,
`script_outcome_is_ok` değerinin `false` olduğu ve `script_engine_last_error_kind`
çağrısının `4` (`ErrorKind.Unavailable`) döndürdüğü bir sonuç döndürür.
Başarısız sonuçlar motor serbest bırakıldıktan sonra da okunabilir kalır;
her sonucu `script_outcome_free` ile ve her motoru `script_engine_free`
ile serbest bırakın. Süresi dolmuş bir tutamaç veya yanlış tutamaç türü
geçirmek bir çalışma zamanı hatası tetikler.

### Afin tutamaçlar ve doğrulama kapsamı {#affine-handles-and-validation-scope}

`Engine`, `Session` ve `World` türleri her birinin kendi yerel tutamacına
benzersiz biçimde sahip olması ve `Drop` üzerinde onu belirlenimci olarak
serbest bırakması için `affine` olarak bildirilmiştir. Denetlenen tutamaç
kayıt defteri şu anda `Engine` türünü kapsar; `Session`, `World` ve ham
sonuç tutamaçları disiplinli yaşam süresi yönetimi gerektiren ham işaretçi
yollarını korur.

### Değer serileştirme (marshaling) ve yetenek sınırları {#value-marshaling-and-capability-limits}

- Konak geri çağrıları kendi kaynak konak yorumlayıcı durumlarına karşı
  çalışırken, betik değerlendirmesi kendi yorumlayıcı durumunda çalışır;
  sınırı geçen değerler ilgisiz yorumlayıcılar arasında ham işaretçiler
  paylaşmak yerine serileştirilerek aktarılır.
- `Engine.call_args` kendi kendine yeten skaler argümanları destekler.
  `Text`, `List` ve `Map` değerlerini `set_text`, `set_list` ve `set_map`
  aracılığıyla aktarın (ve betik tarafında `script_global_*` ile okuyun).
- Yetenek zorlaması giriş noktasına bağlıdır: motorun sonuç yürütme yolu
  yetenek ilkesini (`ScriptCaps`) yüklerken, derlenmiş oturumlar ve iç içe
  dünyalar bu yetkiyi tekdüze olarak miras almaz. Yorumlayıcıyı yeniden
  kullanmak tek başına güvenilmeyen kod için korumalı alan (sandbox) yalıtımı
  sağlamaz — bkz. [betik zorlama sınırları](/tr/docs/getting-started/script-mode#enforcement-limits).
- [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)
  içindeki yorumlayıcı regresyonları `Engine` sarmalayıcısını, yakalanan ve
  iç içe jenerik geri çağrıları, konak kimliği denetimlerini, geri çağrı
  hatalarını ve bayat tutamaçları kapsar. Tam modül uyumluluğu,
  güvenilmeyen betik yalıtımı veya yerel eşitlik tesis etmezler.

## Ayrıca bkz. {#see-also}

- [Betik kipi](/tr/docs/getting-started/script-mode) — shebang'ler, `// /// script` ön metni ve içerik adresli önbellekleme ile tek başına `.vr` betikleri.
- [`core.shell.script`](/tr/docs/stdlib/shell#script) — komut satırı kabuk betikleri için `args`, `arg`, `exit`, `die`, `bootstrap` ve `script_main`.
- [`core.cog`](/tr/docs/stdlib/cog) — `.vbca` arşiv incelemesi ve cog bildirimleri.
