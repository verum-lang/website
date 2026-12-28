---
sidebar_position: 7
title: "VS Code Eklentisi"
description: "VS Code için Verum — sözdizimi vurgulama, LSP, satır içi ipuçları, hata ayıklayıcı, profil panosu."
locale: "tr"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
slug: "/tr/docs/tooling/vscode-extension"
---

# VS Code Eklentisi {#vs-code-extension}

**Verum for VS Code** eklentisi, Verum için birincil IDE tümleştirmesidir.
`verum lsp` ve `verum dap` etrafında ince bir VS Code sarmalayıcısıdır — ağır
işlerin tamamı (ayrıştırma, tür denetimi, iyileştirme doğrulaması, CBGR
analizi, SMT destekli doğrulama) `verum` ikili dosyası içinde gerçekleşir.
Eklenti ise düzenleyici arayüzünü sağlar: vurgulama, kod parçacıkları,
komutlar, satır içi ipuçları, kod eylemleri, profil panosu ve hata ayıklama
tümleştirmesi.

## Hızlı başlangıç {#quick-start}

Vurgulama, üzerine gelme (hover) türleri, satır içi ipuçları ve `verum run` / `verum dap` hata ayıklamasını uçtan uca doğrulamak için VS Code çalışma alanınızda tek bir `.vr` dosyası oluşturun:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## Kurulum {#install}

### Marketplace'ten {#from-the-marketplace}

[Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)
eklentisini Marketplace'ten yükleyin veya bir terminalde aşağıdaki komutu
çalıştırın. Eklenti VS Code 1.150 veya üzerini gerektirir.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Bir `.vsix` dosyasından {#from-a-vsix-file}

Eklentiler (Extensions) görünümünde **…** menüsünü açın, **Install from VSIX…**
seçeneğini seçin ve indirilen `verum-vscode-<version>.vsix` dosyasını gösterin.

Eklenti, `$PATH` üzerinde `verum` ikili dosyasının bulunmasını (veya
`verum.lsp.serverPath` ayarının mutlak bir yola ayarlanmasını) gerektirir.
Araç zincirini [Kurulum](/tr/docs/getting-started/installation) yönergesine
göre kurun.

## İçindekiler {#what-ships-inside}

| Bileşen | Ne yapar | Güç kaynağı |
|---------|----------|-------------|
| **TextMate dilbilgisi** | [EBNF belirtimine](../reference/grammar-ebnf.md) göre dilbilgisi bakımından eksiksiz çevrimdışı sözdizimi vurgulama — anahtar sözcükler, iyileştirme yüklemleri (refinement predicates), ham çok satırlı dizeler, etiketli değişmezler (tagged literals), `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Anlamsal vurgulama** | TextMate üzerine LSP güdümlü eklemeler: iyileştirme türleri ile olağan türler, CBGR referans katmanları, kanıt tanımlayıcıları, bağlam sağlayıcıları / tüketicileri. | `verum lsp` → `textDocument/semanticTokens` |
| **Kod parçacıkları (Snippets)** | `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, iyileştirme biçimleri, etiketli değişmezler ve kanıt blokları için ön ek odaklı taslaklar. | `snippets/verum.json` |
| **Tanılamalar** | Açık arabellekler için sürümlenmiş derleyici tanılamaları; açık imleç iyileştirme sonuçları ayrı bir kanıt durumuna sahiptir. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Kod eylemleri** | `&T` → `&checked T` yükseltmesi yap, çalışma zamanı denetimi geri dönüşü ekle, iyileştirmeyi zayıflat, sigma türüne dönüştür. | `textDocument/codeAction` |
| **Satır içi ipuçları (Inlay hints)** | Çıkarımlanmış iyileştirme türleri, çıkarımlanmış soysal (generic) parametreler, CBGR katman ipuçları. | `textDocument/inlayHint` |
| **Profil panosu** | Doğrulama / CBGR / derleme metriklerini ve sıcak nokta (hot-spot) gezinmesini gösteren Webview. | `verum/getProfile` özel isteği |
| **Hata ayıklama bağdaştırıcısı** | stdio üzerinden DAP konuşan `verum dap` aracılığıyla başlatma / adımlama / kesme noktaları. | `verum dap --transport stdio` |
| **Görev sağlayıcısı** | `$verum` sorun eşleyicisiyle `verum` aracına bağlı `build` / `run` / `test` / `check`. | VS Code görev API'si |
| **Terminal bağlantıları** | Herhangi bir terminaldeki `file.vr:42:10` ifadeleri tıklanabilir bağlantıya dönüşür. | VS Code terminal bağlantısı API'si |

## Etkinleştirme {#activation}

Eklenti şunlardan herhangi birinde etkinleşir:

- Bir `.vr` dosyasının açılması (`onLanguage:verum`).
- `type: verum` türünde bir hata ayıklama oturumunun başlatılması veya çözümlenmesi (`onDebugResolve:verum`).
- Bir Verum görevinin çalıştırılması veya çözümlenmesi (`onTaskType:verum`).

Etkinleştiğinde eklenti şu süreci başlatır:

```
${verum.lsp.serverPath} lsp --transport stdio
```

ve istemciyi pencere ömrü boyunca canlı tutar. Açtığınız ilk `.vr` dosyası bir
modül olarak çözümlenir. Sonraki düzenlemeler sürümlenmiş çözümleme üretir;
içe aktarılan türler ve proje geneli sözleşmeler bir proje denetimi gerektirir.

## Mimariyi inceleme {#explore-architecture}

Etkin dosyanın bildirimlerini, açık bağlam gereksinimlerini, içe aktarımlarını
ve tanılamalarını incelemek için **Verum: Show Architecture** komutunu açın.
Ağaç görünümü, eklenti içinde ikinci bir ayrıştırıcı olmadan [Studio](./studio.md)
ile aynı `verum/documentSnapshot` yanıtını kullanır. Bir ögeyi seçmek kaynak
aralığına gider.

Bir anlık görüntü (snapshot), açık arabelleğin URI'si, sürümü ve kaynak
özetiyle (hash) eşleşmelidir. Belgeleri düzenlemek, kapatmak veya değiştirmek
eski kayıtları temizler; geç gelen yanıtlar bunları geri yükleyemez. Bu,
çalışma zamanı davranışının bir kanıtı veya eksiksiz modüller arası çözümleme
değil, Tür Olarak Mimari'nin (Architecture as Type) kaynak düzeyinde bir
görünümüdür. Bu protokolü sağlamak için `verum` ikili dosyasını eklentiyle
birlikte güncelleyin.

İmleç iyileştirme eylemleri açıkça tetiklenir ve kaydedilmiş kaynak gerektirir.
Sonuçlar ve önerilen düzenlemeler, görüntülenmeden veya uygulanmadan önce belge
revizyonuna göre denetlenir. Dört doğrulama sonucu **valid** (geçerli),
**invalid** (geçersiz), **unknown** (bilinmiyor) ve **not applicable** (uygulanamaz)
şeklindedir; boş bir tanılama listesi hiçbir zaman doğrulanmış olarak
etiketlenmez. Kesin sınırlar için
[doğrulama sonuçları](./lsp.md#analysis-revisions-and-verification-outcomes)
bölümüne bakın.

## Komutlar {#commands}

Tüm komutlar **`Verum`** kategorisi altında yer alır (Ctrl/Cmd-Shift-P):

| Komut | Varsayılan kısayol | Etki |
|-------|--------------------|------|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | `verum run <file>` komutunu bir VS Code görevi olarak çalıştırır (`verum.run.defaultArgs` boş olmadığında `-- <args>` ekler). |
| `Verum: Run Test` | — | İmleç bir `fn` bildirimi üzerindeyse `verum test --filter <fn>` veya proje genelinde `verum test` çalıştırır (`verum test` proje testlerini keşfeder ve konumsal `<file>` argümanı almaz). |
| `Verum: Show Architecture` | — | `verum/documentSnapshot` tarafından desteklenen `Verum Architecture` gezgin görünümünü odaklar. |
| `Verum: Show Escape Analysis` | — | `editor.action.showHover` komutunu tetikleyerek imleçteki `&` simgesi için CBGR kaçış analizi raporunu gösterir (üzerine gelme baloncuğu katman, değiştirilebilirlik, kaçış kararı ve yükseltme uygunluğunu işler). "View escape analysis details" LSP kod eylemi tarafından yayılır. |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | `&T` → `&checked T` yükseltmesini kanıt yorumuyla yapmak için `verum/promoteToChecked` isteği gönderir. |
| `Verum: Show Quick Fixes` | — | Düzenleyici hızlı düzeltme eylemlerini tetikler (kaçış analizi yükseltmesi kullanılamadığında çalışma zamanı denetimi geri dönüşleri dahil). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | İmleçteki sembol için `verum/inferRefinement` isteği gönderir. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | İmleçteki iyileştirmenin açık tek seferlik doğrulaması için `verum/validateRefinement` isteği gönderir. |
| `Verum: Profile Current File` | — | Etkin dosya için `verum/getProfile` isteği gönderir ve profil panosunu doldurur. |
| `Verum: Open Profile Dashboard` | — | `Verum Profile` gezgin webview'ını odaklar. |
| `Verum: Show CBGR Performance Profile` | — | Etkin dosyanın profilinden CBGR dökümünü görüntüler. |
| `Verum: Show Verification Timing Availability` | — | Etkin dosya için işlev başına doğrulama zamanlama verisinin kullanılabilir olup olmadığını raporlar. |
| `Verum: Show Type Hierarchy` | — | İmleçteki sembol için LSP tür hiyerarşisi görünümünü açar. |
| `Verum: Find All References` | — | İmleçteki sembol için LSP başvurular görünümünü açar. |
| `Verum: Show Implementations` | — | İmleçteki sembol için LSP uygulamalar görünümünü açar. |
| `Verum: Restart Language Server` | — | `verum lsp` sürecini durdurur ve yeniden başlatır. |
| `Verum: Show Language Server Status` | — | Geçerli sunucu durumunu *Verum Language Server* çıktı kanalına günlüğe yazar. |
| `Verum: Format Document` | `Cmd+Shift+F` | LSP biçimlendiricisi aracılığıyla `editor.action.formatDocument` komutuna devreder. |

İşlev genelinde sözleşme doğrulaması (`verum.verifyFunction`) dil sunucusu
tarafından sunulmaz; tüm işlev kanıt yükümlülükleri için CLI üzerinden
`verum verify` kullanın.

Dil incelemesini destekleyen `verum/*` JSON-RPC yöntemleri Studio ile paylaşılır;
sunucu bunları `LspService.build(...).custom_method(...)` üzerinden yönlendirir.
SMT katmanı, işleyici future'larının `Send` olabilmesi için özel bir
`verum-smt-worker` işletim sistemi iş parçacığının arkasına yalıtılmıştır — tam
çağrı yolu için
[LSP → Özel `verum/*` JSON-RPC yöntemleri — mimari](/tr/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
bölümüne bakın.

## Yapılandırma {#configuration}

Eklenti `verum.*` altındaki ayarları okur. Varsayılan değerler
[CLI](/tr/docs/tooling/cli) ve [LSP](/tr/docs/tooling/lsp) sayfalarındaki
önerilerle eşleşir.

### LSP {#lsp}

| Ayar | Varsayılan | Anlam |
|------|------------|-------|
| `verum.lsp.enable` | `true` | Verum dil sunucusu için ana anahtar. |
| `verum.lsp.serverPath` | `"verum"` | `verum` CLI yürütülebilir dosyasının yolu (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (< 100 ms süre sınırı) / `thorough` (< 1 s) / `complete` (yapılandırılmış zaman aşımını kullanır). |
| `verum.lsp.enableRefinementValidation` | `true` | Açık imleç iyileştirme doğrulamasını etkinleştirir; standart derleyici tanılamaları bağımsız kalır. |
| `verum.lsp.showCounterexamples` | `true` | İyileştirme hatalarına somut tanık değerleri ekler. |
| `verum.lsp.showInlayHints` | `true` | Çıkarımlanmış türler ve standart LSP satır içi ipuçları. |
| `verum.lsp.diagnosticDelay` | `200` ms | Bir düzenlemeden sonra Architecture görünümünü yenileme gecikmesi (`0`–`2000` ms). |
| `verum.lsp.smtTimeout` | `50` ms | Canlı imleç doğrulaması için `verum lsp` sürecine iletilen yükümlülük başına doğrulama zaman aşımı (`10`–`1000` ms) (derleme zamanı zaman aşımı ayrıdır; bkz. `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | İmleç sonuçlarını kaynak içeriği, konum, kip ve yapılandırmaya göre önbelleğe alır. |
| `verum.lsp.cacheTtlSeconds` | `300` | Önbellek kaydı TTL süresi (`60`–`3600` s). Sunucu, `workspace/didChangeConfiguration` üzerine kapasite/TTL değerlerini yeniden başlatma olmadan anında değiştirir. |
| `verum.lsp.cacheMaxEntries` | `1000` | Önbellek kapasitesi (`100`–`10000`). Küçültüldüğünde en eski kayıtlar çıkarılır. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Bir karşı örneğe eklenecek en fazla yürütme izi adımı (`1`–`20`). |
| `verum.lsp.showBreakingFixes` | `true` | Mevcut çağıranları bozabilecek hızlı düzeltmeleri dahil eder. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose`, LSP trafiğini çıktı kanalına döker. |

:::note{title="Eklenti ayarları ve LSP sunucusu başlatma seçenekleri"}
`verum lsp`, LSP `initializationOptions` ve
`workspace/didChangeConfiguration` içinde ek sunucu tarafı anahtarları kabul
eder — bunlar arasında `verificationEngine` (`"auto"` / `"fast"` / `"balanced"`
/ `"thorough"` / `"disabled"`), `verificationTimeout` (takma ad olarak
`smtTimeout` kabul eder), `lint.{enabled, profile, binary}` ve
`fmt.{enabled, binary}` yer alır (bkz.
[LSP → Yapılandırma](/tr/docs/tooling/lsp#configuration)). Mevcut VS Code
eklentisi şeması yukarıdaki `verum.lsp.smtTimeout` ayarını bildirir;
`verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*` veya `verum.fmt.*` ayarlarını bildirmez. VS Code içinde bu
sunucu tarafı düğmeler `verum lsp` varsayılanlarında kalır
(`verificationEngine: "auto"`, `lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR {#cbgr}

| Ayar | Varsayılan | Anlam |
|------|------------|-------|
| `verum.cbgr.enableProfiling` | `false` | Dil sunucusundan ayrıntılı CBGR tahminlerini etkinleştirir (hedef: denetim başına `< 15 ns`). |
| `verum.cbgr.showOptimizationHints` | `false` | Her `&` referansı için `&checked T` yükseltmesi öneren isteğe bağlı satır içi ipuçları. Varsayılan olarak kapalıdır; üzerine gelme baloncuğu bu bilgiyi istendiğinde zaten gösterir. |

### Doğrulama {#verification}

| Ayar | Varsayılan | Anlam |
|------|------------|-------|
| `verum.verification.showCostWarnings` | `true` | Tek bir yükümlülük yavaşlık eşiğini aştığında uyarır. |
| `verum.verification.slowThresholdMs` | `5000` | Yavaş doğrulama eşiği (`100`–`60000` ms). |

### Code lens, çalıştırma, biçimlendirme ve hata ayıklama {#code-lens-run-formatting-and-debug}

| Ayar | Varsayılan | Anlam |
|------|------------|-------|
| `verum.codeLens.enable` | `true` | Tüm code lens özelliklerini açar/kapatır. |
| `verum.codeLens.showRunButton` | `true` | `fn main` üzerinde "▶ Run". |
| `verum.codeLens.showTestButton` | `true` | `@test fn` üzerinde "▶ Test". |
| `verum.codeLens.showReferences` | `true` | Üst düzey sembollerin üzerinde referans sayısı. |
| `verum.run.defaultArgs` | `[]` | `Verum: Run Current File` tarafından `--` sonrasında geçirilen varsayılan komut satırı argümanları. |
| `verum.formatting.enable` | `true` | Verum dil sunucusu aracılığıyla biçimlendirmeyi etkinleştirir (kaydederken biçimlendirmek için `editor.formatOnSave` kullanın). |
| `verum.semanticHighlighting.enable` | `true` | TextMate üzerine LSP anlamsal belirteçlerini kullanır. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, tam adımlama/kesme noktası desteği) veya `aot` (LLVM, kısıtlı). |
| `verum.debug.dapServerPath` | `""` | DAP sunucu yolunu geçersiz kılar; boşsa `verum.lsp.serverPath` kullanılır. |

Ayar değişiklikleri `workspace/didChangeConfiguration` aracılığıyla canlı
olarak iletilir — hiçbiri için yeniden başlatma gerekmez.

## Sözdizimi vurgulama modeli {#syntax-highlighting-model}

Dilbilgisi **dilbilgisi güdümlüdür**:
[EBNF belirtimindeki](../reference/grammar-ebnf.md) her anahtar sözcük,
değişmez biçimi ve öznitelik yapısı karşılık gelen bir TextMate desenine
sahiptir. Temel noktalar:

- **Anahtar sözcükler**. Dört katmanın tamamı — ayrılmış (`let` / `fn` / `is`),
  birincil (`type` / `where` / `using`), denetim akışı, eşzamansız (async), kanıt
  ve sahiplik değiştiricileri (`ref` / `move`) — eksiksiz biçimde eşleştirilir.
  Rust tarzı `struct` / `enum` / `trait` bildirimleri ve `!` makroları Verum
  sözdizimi **değildir** ve Verum anahtar sözcükleri olarak vurgulanmaz.
- **Dizeler**. Üç tırnaklı `"""..."""` (her zaman ham, her zaman çok satırlı),
  bayt dizeleri `b"..."`, ara değerlemeli (interpolated) `f"..."` / `f"""..."""`
  (içinde `{expr:format}` biçim belirtimi kapsamıyla), karakter değişmezleri
  `'x'`.
- **Etiketli değişmezler**. `sql#"""..."""` ve ~40 biçim etiketi arkadaşı
  (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`, `rx`, `url`, `d`,
  `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`, `asm`, …), anlamlı olduğu
  yerlerde dile özgü gömülü kapsamlarla ve ek olarak `${expr}` ara değerlemesiyle.
- **İyileştirme yüklemleri**. Bir tür başvurusundan sonraki
  `{ self > 0 && self <= 100 }` biçimi sezgisel olarak algılanır ve
  `meta.refinement.verum` olarak kapsama alınır; `self` bir dil değişkeni
  olarak vurgulanır.
- **Öznitelikler**. `@derive(A, B)` her türetileni vurgular; `@verify(formal)`
  dilbilgisindeki 13 stratejiye göre doğrular; `@name(args)` genel
  parametre/değer kapsamları alır.
- **`#[...]` yoktur**. Verum yalnızca `@` kullanır; Rust tarzı kareli diyez
  öznitelikleri yoktur.
- **`name!` makroları yoktur**. Verum'da ünlemli makro sözdizimi yoktur —
  derleme zamanı yapılarının tümü `@` kullanır (`@derive`, `@const`, `@cfg`,
  `@sql_query`, kullanıcı tanımlı `@my_macro`).

## Kod parçacıkları (snippets) başvuru tablosu {#snippets-cheatsheet}

En yaygın ön ekler:

| Ön ek | Neye açılır |
|-------|-------------|
| `fn` | İşlev tanımı |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Türlendirilmiş hata sınırlı işlev |
| `fn-using` | `using [Context]` yan tümceli işlev |
| `type` | Tür takma adı |
| `type-refined` | İyileştirme türü (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Kayıt / toplam türü |
| `type-newtype` | Opak sarmalayıcı (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | `implement [Proto] for Type` biçimleri |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Modül içe aktarımları |
| `match-maybe` / `match-result` | `Maybe<T>` / `Result<T, E>` üzerinde örüntü eşleme |
| `try` / `try-finally` / `try-full` | Hata işleme blokları |
| `defer` / `errdefer` | Kapsamlı temizlik |
| `async-fn` / `spawn` / `nursery` / `select` | Eşzamansız / yapılandırılmış eşzamanlılık |
| `ref-checked` / `ref-unsafe` | CBGR katman simgeleri |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Kanıt yapıları |
| `sql` / `regex` / `json` / `html` / `url` / `date` | Etiketli değişmez taslakları |
| `fstring` / `fstring-multi` / `raw-string` | Dize değişmezi biçimleri |

## Hata ayıklama {#debugging}

Eklenti, `verum` adlı bir VS Code hata ayıklama yapılandırma türü sunar.
Varsayılan yapılandırmayı başlatmak için herhangi bir `.vr` dosyası içinde
F5 tuşuna basın:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"`, programı tam DAP desteğiyle (adımlayarak içine girme,
üzerinden atlama, kesme noktaları, değişken inceleme) VBC yorumlayıcısı
üzerinden çalıştırır. `tier: "aot"`, yerel olarak bağlar ve daha dar bir kesme
noktası kümesi sunar. Başlangıç yapılandırma paleti üç taslak sağlar: *Debug
Current File*, *Debug with Arguments*, *Debug (Stop on Entry)*.

## Görevler {#tasks}

Eklenti bir `verum` görev türü kaydeder. `.vscode/tasks.json` içinde:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

`$verum` sorun eşleyicisi, `(error|warning|info)[A-Z\d+]: …` biçimindeki
köşeli parantezli tanılama üstbilgilerini ve ardından gelen `--> file.vr:L:C`
satırlarını eşleştirir. Mevcut Verum CLI tanılama kodlarını açılı parantezler
içinde biçimlendirdiğinden (örneğin `error<E400>: …`), görev çıktısı
eşleştirme yalnızca köşeli parantezli satırları yakalar; CLI hatalarına
doğrudan atlamak için Problems panelindeki canlı LSP tanılamalarını veya
eklentinin tıklanabilir terminal bağlantılarını (`file.vr:L:C`) kullanın.

## Sorun giderme {#troubleshooting}

### Durum çubuğunda `Verum: Error` görünüyor {#status-bar-shows-verum-error}

LSP sunucusu başlatılamamıştır. Gerçek stderr çıktısı için *Verum Language
Server* çıktı kanalını denetleyin. En olası nedenler:

- `verum` ikili dosyası `$PATH` üzerinde değildir — `verum.lsp.serverPath`
  ayarını düzeltin.
- `verum` sürümü dosyanızdaki dilbilgisi için fazla eskidir — ikili dosyayı
  [GitHub Releases](https://github.com/verum-lang/verum/releases) üzerinden
  yeniden indirin ve `/usr/local/bin/verum` dosyasını değiştirin.
- Kurumsal VPN sertifikaları yeniden yazıyordur — ilgisizdir; LSP stdio kullanır.

### İmleç iyileştirme doğrulaması `unknown` döndürüyor veya karmaşık iyileştirmeleri atlıyor {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

Canlı imleç doğrulaması karmaşık bir iyileştirme için `unknown`
döndürdüğünde, `verum.lsp.validationMode` ayarını `"quick"` (< 100 ms)
yerine `"thorough"` (< 1 s) veya `"complete"` düzeyine yükseltin ve
`verum.lsp.smtTimeout` değerini artırın (varsayılan `50` ms, en fazla
`1000` ms). `verificationEngine` ayarını doğrudan yapılandıran özel LSP
istemcilerinde `"fast"` kipinin azaltılmış bir bütçe kullandığını ve
`"disabled"` kipinin çalışan sorgularını kapatarak her zaman `unknown`
döndürdüğünü unutmayın. Tam çözücü bütçeleri için CLI üzerinden
`verum verify` çalıştırın. Bkz.
[Doğrulama / SMT yönlendirmesi](/tr/docs/verification/smt-routing).

### `@verify(formal)` yükümlülükleri yazarken zaman aşımına uğruyor {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` varsayılan olarak `quick` (≤ 100 ms bütçe)
değerindedir. Etkin biçimde kanıtladığınız yoğun dosyalar için bunu `thorough`
değerine yükseltin — 1 s tavan süresini kabul eder ve farklı bir taktikle
yeniden dener. Tam çözücü bütçeleri için yazarken değil, derleme zamanında
`verum check` aracılığıyla doğrulama yapın.

### `"Cannot promote: escape analysis could not prove safety"` (Yükseltilemiyor: kaçış analizi güvenliği kanıtlayamadı) {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference`, derleyiciden bir CBGR referansını
sıfır maliyetli katmana yükseltmesini ister. Kaçış analizi (escape analysis)
referansın yığın-yerel (stack-local) olduğunu kanıtlayamazsa yükseltme
reddedilir. Bunun yerine o referans için sunulduğunda bir çalışma zamanı
denetimi geri dönüşü eklemek üzere `Verum: Show Quick Fixes` komutunu
kullanın.

## Ayrıca bkz. {#see-also}

- **[LSP](/tr/docs/tooling/lsp)** — eklentinin sunduğu protokol düzeyindeki
  özellik kümesi.
- **[CLI](/tr/docs/tooling/cli)** — task / run / test / debug eylemleri
  tarafından çağrılan komutlar.
- **[Kurulum](/tr/docs/getting-started/installation)** — eklentinin sürdüğü
  `verum` ikili dosyasını kurun.
- **[Studio](/tr/docs/tooling/studio)** — paylaşılan dil servisini kullanan
  grafik çalışma alanı.
