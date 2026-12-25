---
sidebar_position: 33
title: script
description: "Gömülü betik çalıştırma — bir konak (host) Verum programı, çalışma zamanında, süreç içinde ve aynı VBC yorumlayıcısı üzerinde Verum betiklerini derler ve çalıştırır."
status: partial
status_detail: "Yorumlayıcı regresyonları yakalanan ve jenerik konak geri çağrılarını (host callbacks), konak kimliğini ve Engine tutamaç ömrünü kapsar. Session, Outcome ve World eski ham tutamaç (raw-handle) yollarını korur; bu durum tam bir korumalı alan (sandboxing) veya yerel (native) eşitlik sağlamaz."
locale: "tr"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/tr/docs/stdlib/script"
---

# `core.script` — Kendi betik dili olarak Verum {#core-script-verum-as-its-own-scripting-language}

Bir konak (host) Verum programı, Verum **betiklerini** çalışma zamanında,
süreç içinde ve konağın kendisinin üzerinde çalıştığı aynı VBC (Verum bayt kodu)
yorumlayıcısında derleyip çalıştırabilir.

`Engine`, kaynağı konağın yüklü derleyici kancası (compiler hook) üzerinden
derler ve bir yorumlayıcıda çalıştırır. Bu kanca olmadan kaynak değerlendirmesi
`CompilerUnavailable` bildirir; önceden derlenmiş bir modülü yürütmek ayrı
bir işlemdir. Yerel (native) gömme, kendi derleyici/çalışma zamanı
entegrasyonunu gerektirir.

Yerel kodda, alt düzey `core.intrinsics.runtime.scripting` motoru bu hatayı
doğrudan bildirir. `script_engine_eval`, `script_outcome_is_ok` değerinin
false olduğu ve motordaki `script_engine_last_error_kind` çağrısının `4`
(`ErrorKind.Unavailable`) döndürdüğü bir sonuç (outcome) üretir. Başarısız
olan her sonuç, motor serbest bırakıldıktan sonra da okunabilir kalır. Her
sonucu `script_outcome_free` ile ve her motoru `script_engine_free` ile
serbest bırakın. Süresi dolmuş bir tutamaç veya yanlış türde bir tutamaç
geçirmek çalışma zamanı hatası tetikler.

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## Genel API yüzeyi {#public-api-surface}

`core.script`, `core.script.engine` modülünden altı birincil türü yeniden dışa aktarır:

| Tür | Rolü |
|---|---|
| `Engine` | Afin (affine) derle-ve-çalıştır konak yüzeyi (`new`, `sandboxed`, `set_*`, `register`, `eval`, `call`, `call_args`, `load`, `link`, `link2`, `stdout`, `last_error`, `last_error_kind`). |
| `Session` | Bir yığını (heap) paylaşan bir veya daha fazla bağlı betik üzerinde afin bir kez-derle tutamacı (`Session.call(fn_name)`). |
| `World` | Paylaşılan tablosu ve yığını `World.eval(source)` çağrıları boyunca taşınan afin kalıcı değerlendirme ortamı (`World.new`, `World.eval`). |
| `ScriptValue` | Düzenlenmiş (marshaled) konak/betik sınır değeri: `Nil`, `Bool(Bool)`, `Int(Int)`, `Float(Float)`, `Text(Text)`, `List(List<ScriptValue>)`, `Map(List<(ScriptValue, ScriptValue)>)`, `Unknown`. |
| `ScriptResult` | Değerlendirme sonucu: `Ok(ScriptValue)` veya `Err(Text)`. |
| `ErrorKind` | `Engine.last_error_kind()` tarafından döndürülen yapılandırılmış hata kategorisi: `NoError`, `Compile`, `Runtime`, `NotFound`, `Unavailable`, `Internal`. |

`Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` ile kaynak
sınırlı bir motor oluşturun (`0` geçirmek ilgili sınırı sınırsız bırakır).
`eval` veya `call` öncesinde `set_int`, `set_text`, `set_bool`, `set_float`,
`set_list` ve `set_map` ile betiğe konak değerleri aktarın ve yakalanan betik
çıktısını `engine.stdout()` aracılığıyla inceleyin.

## Konak geri çağrıları {#host-callbacks}

`Engine.register(name, callback)` işlevi `fn(Int) -> Int` kabul eder. Bir geri
çağrı (callback), yakalanan ortamını ve iç içe kapanışlar (closures) dâhil
olmak üzere gövdesinin gerektirdiği sözcüksel (lexical) jenerik argümanları
korur. Kayıt işlemi çağrılabilir değeri korur; bir kapanışı yalın bir işlev
tanımlayıcısına dönüştürmez.

Bir geri çağrı, kaynak konak yorumlayıcısına ve modülüne bağlıdır. Yabancı bir
konak, süresi dolmuş bir konak veya bir konak sıfırlaması bu yetkiyi geçersiz
kılar. Geri çağrı hataları, betik değerlendirmesi üzerinden geri yayılır. Motor
işlemleri, yorumlayıcıya ait tutamaçları ve münhasır bir yürütme kirasını
(exclusive execution lease) kullanır: bayat tutamaçlar ve etkin bir motora
yeniden girişli (reentrant) erişim reddedilir.

## Üç afin tutamaç {#the-three-affine-handles}

`Engine`, `Session` ve `World`, `affine` olarak bildirilir. `Engine`
derle-ve-çalıştır yüzeyidir. `load`, `link` veya `link2` aracılığıyla elde
edilen `Session`, yeniden derlemeden `Session.call` çağrıları boyunca derlenmiş
betikleri ve paylaşılan durumu korur. `World`, tam betik `World.eval` çağrıları
boyunca kalıcı bir paylaşılan değerlendirme ortamı sağlar.

Bu bildirimler tek başlarına çalışma zamanı tutamaç güvenliğini tesis etmez.
Denetlenen tutamaç kayıt defteri `Engine`'i kapsar; `Session`, `World` ve
sonuç (outcome) arayüzleri ayrı ömür doğrulaması gerektiren ham tutamaç yolları
kullanır.

## Değer sınırları ve doğrulama kapsamı {#value-boundaries-and-validation-scope}

Konak geri çağrıları kendi kaynak konak durumlarına karşı çalışır. Betik
değerlendirmesi kendi yorumlayıcı durumunu kullanır; paylaşılan bir yürütme
modeli, her değerin dönüştürme olmadan yığınlar arasında geçebileceği anlamına
gelmez.

`Engine.call_args` kendi kendine yeten skaler argümanları destekler. `Text`,
`List` ve `Map` argümanları betik tarafında yeniden yapılandırma (veya konak
genel ayarlayıcıları `set_text`, `set_list` ve `set_map` aracılığıyla aktarma)
gerektirir. Paylaşılan bir `World` üzerinden görülebilen değerler ayrı bir
arayüz kullanır ve `call_args` içinde bileşik konumsal argümanlar için destek
oluşturmaz.

Yetki (capability) zorlaması da giriş noktasına bağlıdır. Motorun sonuç
yürütme yolu kendi yetki ilkesini (`ScriptCaps`) yükler; derlenmiş oturumlar
ve iç içe dünyalar bu yetkiyi tekdüze biçimde miras almaz. Yorumlayıcıyı
yeniden kullanmak korumalı alan (sandbox) yalıtımını tesis etmek için yeterli
değildir. Bkz. [betik zorlama sınırları](/tr/docs/getting-started/script-mode#enforcement-limits).

Yorumlayıcı geri çağrı ve tutamaç regresyonları
[`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)
dosyasında yer alır. Bunlar `Engine` sarmalayıcısını, yakalanan ve iç içe
jenerik geri çağrıları, geçersiz konak sahipliğini, geri çağrı hatalarını ve
bayat tutamaçları kapsar. Tam modül uyumluluğunu, güvenilmeyen betiklerin
yalıtımını veya yerel gömme ile eşitliği tesis etmezler.

## Tek başına betikler ve kabuk yardımcıları {#standalone-scripts-and-shell-helpers}

`core.script`, betik yürütmeyi çalışan bir Verum konak programının içine
gömer. `#!/usr/bin/env verum` shebang satırı veya `// /// script` TOML ön
bilgisi (frontmatter) ile başlatılan, içerik adresli `ScriptCache`
önbelleklemesiyle (`~/.verum/script-cache/` ve `~/.verum/script-aot-cache/`)
Katman 0 yorumlayıcısında veya Katman 1 AOT'de yürütülen sıfır basmakalıp
kodlu tek başına komut satırı `.vr` betikleri için — bkz.
[Betik modu](/tr/docs/getting-started/script-mode).

Kabuk betikleri içindeki süreç argümanları, çıkış yardımcıları ve ön bilgi izin
önyüklemesi (`args`, `arg`, `args_count`, `exit`, `exit_success`,
`exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main`) için
`core.shell.script` kullanın — bkz. [core.shell](/tr/docs/stdlib/shell).
