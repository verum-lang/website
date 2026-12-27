---
sidebar_position: 6
title: REPL
description: "Tam tür denetleyicisi, standart kütüphane, betik önyüklemesi ve VBC (Verum bayt kodu) yorumlayıcısı ile desteklenen etkileşimli Verum terminal oturumu."
locale: "tr"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/tr/docs/tooling/repl"
---

# REPL {#repl}

`verum repl`, tam Verum derleme ardışık düzeni, gömülü standart
kütüphane, talep odaklı betik önyüklemesi ve VBC (Verum bayt kodu)
yorumlayıcısı tarafından desteklenen etkileşimli bir terminal
oturumu sağlar. Proje gezintisi, düzenleyici tanıları ve kayıtlı
sonuçlar içeren grafiksel bir çalışma alanı istediğinizde
[Studio](/tr/docs/tooling/studio) kullanın.

## Hızlı başlangıç {#quick-start}

Etkileşimli ifadeleri değerlendirmek için bu tek başına işlevi bir dosyada
çalıştırın ya da `fib` işlevini doğrudan `verum repl` içine yapıştırın:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Başlatma {#launching}

```bash
verum repl
```

İfadeleri, bağlamaları veya bildirimleri doğrudan komut istemine
girin:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Saf ifadeler otomatik olarak değerlendirilir ve değerlerini
görüntüler. Açık çıktı çağrıları (`print(...)`, `println(...)`) ve
denetim akışı deyimleri mükerrer yazdırma olmadan yürütülür.

## İfadeler, bağlamalar ve yeniden tanımlama {#expressions-bindings-and-redefinition}

- **Kalıcı çalışma zamanı bağlamaları**: `let` bağlamaları
  (`let x = ...`, `let mut count = 0`), tür ek açıklaması
  gerektirmeden herhangi bir çalışma zamanı değeri (`List`, `Map`,
  `Text`, kayıtlar, kapanışlar ve `?` ile açılmış değerler) için
  komut istemleri boyunca kalıcıdır. `let x = ...` ifadesini
  yeniden girmek önceki bağlamayı temiz bir biçimde gölgeler.
- **Yeniden tanımlanabilir bildirimler**: Üst düzey `fn`, `type`,
  `protocol`, `const`, `static`, `implement`, `context` ve `mount`
  öğeleri komut istemleri boyunca kalıcıdır. Adlandırılmış bir `fn`,
  `type`, `protocol`, `const` veya `static` öğesini yeniden
  tanımlamak, yinelenen sembol hatası üretmek yerine önceki tanımı
  temiz bir biçimde değiştirir.
- **Başarısız girdiler oturumu bozmaz**: Bir sözdizimi, tür veya
  çalışma zamanı hatası, önceki tüm geçerli bağlamaları ve
  bildirimleri koruyarak başarısız hücreyi geri alır.
- **Talep odaklı betik önyüklemesi**: Betik yardımcıları (`args`,
  `env`, `read_file`, `write_file`, `json`, `toml`, `Regex`,
  `sh#"..."`, `glob`, `Duration`, `Instant`, `Http1Client`) elle
  `mount` deyimleri yazmadan otomatik olarak kullanılabilir.

## Etkileşimli düzenleme ve çok satırlı girdi {#interactive-editing-and-multi-line-input}

Etkileşimli Unix terminallerinde `verum repl` yerleşik satır
düzenleme sağlar:

- **İmleç ve satır düzenleme**: Sol/Sağ oklar, Home (`Ctrl-A`),
  End (`Ctrl-E`), Backspace, Delete, sona kadar sil (`Ctrl-K`),
  başa kadar sil (`Ctrl-U`), sözcük sil (`Ctrl-W`), ekranı temizle
  (`Ctrl-L`) ve satırı iptal et (`Ctrl-C`).
- **Kalıcı geçmiş**: Yukarı/Aşağı oklar, oturumlar boyunca
  `~/.verum/repl_history` içinde saklanan komut geçmişine göz atar.
- **Sekme tamamlama**: `:commands` komutlarını, Verum anahtar
  sözcüklerini, betik önyüklemesi adlarını ve etkin oturum
  bağlamalarını veya bildirimlerini tamamlar.
- **TTY dışı geri düşüş**: Standart girdi (stdin) bir dosyadan veya
  kabuk komutundan borulandığında REPL, kaçış dizileri olmadan düz
  satır okumaya otomatik olarak geçer.

Parantezler `()`, köşeli parantezler `[]` veya küme parantezleri
`{}` açık kaldığı sürece (dize sabitleri ve yorumlar içindeki
sınırlayıcılar yok sayılarak) komut istemi `...` biçimine geçer.
Bekleyen bir çok satırlı arabelleği atmak için `:clear` veya
`Ctrl-C` kullanın.

## Komutlar (`:`) {#commands}

| Komut | Eylem |
| --- | --- |
| `:help`, `:h` | Komut yardımını ve örnekleri gösterir. |
| `:quit`, `:q`, `:exit` | REPL oturumundan çıkar ve geçmişi kaydeder. |
| `:type`, `:t <expr>` | Tür denetleyicisini kullanarak `<expr>` ifadesinin Verum türünü çıkarır ve gösterir. |
| `:load`, `:l <file>` | Bir `.vr` dosyasındaki bildirimleri ayrıştırır, doğrular ve oturuma yükler. |
| `:time <expr>` | `<expr>` ifadesini değerlendirir ve derleme ile yürütme sürelerini bildirir. |
| `:bindings`, `:b` | Etkin oturum `mount`larını, bildirimlerini ve `let` bağlamalarını listeler. |
| `:history` | Son oturum komut geçmişini yazdırır. |
| `:source` | Birleştirilmiş oturum kaynağını yazdırır. |
| `:status` | Ardışık düzen ve oturum özetini gösterir. |
| `:clear`, `:c` | Bekleyen çok satırlı arabelleği atar. |
| `:reset`, `:r` | Tüm oturum bağlamalarını, bildirimlerini ve bekleyen girdiyi temizler. |

Başarılı bir REPL değerlendirmesi biçimsel bir kanıt değil, çalışma
zamanı yürütme kanıtıdır. İşlev sözleşmelerini biçimsel olarak
doğrulamak için [CLI doğrulamasını](../verification/gradual-verification.md)
kullanın.

## CLI seçenekleri ve dil özelliği geçersiz kılmaları {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Bayrak | Etki |
| --- | --- |
| `--preload FILE` | İlk komut istemini göstermeden önce `FILE` dosyasındaki bildirimleri ayrıştırır, doğrular ve yükler. |
| `--skip-verify` | Daha hızlı etkileşimli yineleme için statik kanıt düşürmeyi atlayarak oturumu otomatik doğrulama kipi yerine çalışma zamanı doğrulama kipinde başlatır. |
| `--tier interpret\|aot\|check` | `[codegen].tier` ayarını geçersiz kılar. |
| `--cbgr managed\|checked\|mixed\|unsafe` | `[runtime].cbgr_mode` ayarını geçersiz kılar. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | `[runtime].async_scheduler` ayarını geçersiz kılar. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | GPU kod üretimini ve arka uç seçimini değiştirir. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Tür sistemi özellik kapılarını (`[types]`) değiştirir. |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Güvenlik kısıtlarını (`[safety]`) geçersiz kılar. |
| `--no-compile-time`, `--no-derive` | Derleme zamanı değerlendirmesini veya `@derive(...)` açılımını (`[meta]`) devre dışı bırakır. |
| `--dap` / `--no-dap`, `--dap-port PORT` | DAP tümleştirme bayraklarını (`[debug]`) yapılandırır. |
| `-Z KEY=VAL` / `--set KEY=VAL` | Üst düzey bayrakların üzerine uygulanan tekrarlanabilir bildirim tarzı geçersiz kılma (örneğin `-Z types.universe_polymorphism=true` veya `-Z runtime.cbgr_mode=checked`). |

`verum repl`, Application profili temel özellik kümesini sentezler ve tüm
üst düzey bayrakları, ardından `-Z` geçersiz kılmalarını uygular (çakışmada
`-Z` kazanır).

## Dosyaları önceden yükleme {#preloading-files}

İlk komut isteminden önce `--preload` ile veya bir oturumun içinde
dinamik olarak `:load` ile bildirimleri yükleyin:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## REPL dışında betik çalıştırma {#running-scripts-outside-the-repl}

Etkileşimli bir oturuma girmeden tek satırlıklar, stdin boru
hatları veya dosya betikleri için `verum -e '<expr>'`, `verum -`,
`verum script.vr` veya `verum watch script.vr` kullanın. Bkz.
[betik kipi](../getting-started/script-mode.md) ve
[İlk Saatiniz](../getting-started/first-hour.md).

## Ayrıca bkz. {#see-also}

- [Studio](./studio.md)
- [CLI başvurusu](../reference/cli-commands.md)
- [Betik kipi](../getting-started/script-mode.md)
