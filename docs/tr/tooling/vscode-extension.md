---
sidebar_position: 7
title: "VS Code Eklentisi"
description: "VS Code için Verum — sözdizimi vurgulama, LSP, satır içi ipuçları, hata ayıklayıcı, profil panosu."
locale: "tr"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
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
- `verum.toml` veya herhangi bir `.vr` dosyası içeren bir çalışma alanının açılması.
- `type: verum` türünde bir hata ayıklama oturumunun başlatılması.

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
| `Verum: Run Current File` | `Cmd+Shift+R` | Düzenleyici terminalinde `verum run <file>` çalıştırır. |
| `Verum: Run Test` | — | İmleç konumunda `verum test <file> --filter <fn>` çalıştırır. |
| `Verum: Verify Function Contracts` | — | İşlev genelinde sözleşme doğrulaması dil sunucusu tarafından sunulmaz; derleyici kanıt iş akışını kullanın. |
| `Verum: Show Escape Analysis` | — | İmleçteki `&` simgesi için CBGR kaçış analizi (escape analysis) raporunu gösterir. `editor.action.showHover` komutuna yeniden yönlendirir; üzerine gelme baloncuğu yapılandırılmış markdown bilgisini (katman, değiştirilebilirlik, kaçış kararı, yükseltme uygunluğu) zaten içerir. "View escape analysis details" LSP kod eylemi tarafından tetiklenir. |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Sunucudan `&T` → `&checked T` yükseltmesini kanıt yorumuyla yapmasını ister. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Kaçış analizi başarısız olduğunda çalışma zamanı geri dönüşüyle sarmalar. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Sunucudan imleçteki sembol için bir iyileştirme türü önerisi ister. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | İmleçteki iyileştirmenin tek seferlik SMT doğrulaması. |
| `Verum: Profile Current File` | — | Profillemeyi çalıştırır; sonuçlar panoyu doldurur. |
| `Verum: Open Profile Dashboard` | — | Gezgin bölmesindeki webview'a odaklanır. |
| `Verum: Restart Language Server` | — | `verum lsp` sürecini sonlandırıp yeniden başlatır. |
| `Verum: Show Language Server Status` | — | Geçerli durum + çökme sayısını gösterir. |
| `Verum: Format Document` | `Cmd+Shift+F` | LSP biçimlendiricisine devreder. |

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
| `verum.lsp.enable` | `true` | Ana anahtar. |
| `verum.lsp.serverPath` | `"verum"` | `verum` ikili dosyasının yolu. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (100 ms süre sınırı) / `thorough` (1 s) / `complete` (yapılandırılmış zaman aşımı). |
| `verum.lsp.enableRefinementValidation` | `true` | Açık imleç iyileştirme doğrulamasını etkinleştirir; standart derleyici tanılamaları bağımsız kalır. |
| `verum.lsp.showCounterexamples` | `true` | İyileştirme hatalarına somut tanık değerleri ekler. |
| `verum.lsp.showInlayHints` | `true` | Çıkarımlanmış türler ve CBGR katmanları için satır içi ipuçları. |
| `verum.lsp.diagnosticDelay` | `200` ms | Bir düzenlemeden sonra mimari görünümünü yenileme gecikmesi (debounce). |
| `verum.lsp.verificationEngine` | `"auto"` | Çözücüden bağımsız doğrulama kipi (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Altta yatan doğrulama motorları derleyicinin iç ayrıntılarıdır. |
| `verum.lsp.verificationTimeout` | `50` ms | Canlı imleç doğrulaması için yükümlülük başına doğrulama zaman aşımı (derleme zamanı zaman aşımı ayrıdır; bkz. `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | İmleç sonuçlarını kaynak içeriği, konum, kip ve yapılandırmaya göre önbelleğe alır. |
| `verum.lsp.cacheTtlSeconds` | `300` | Önbellek kaydı TTL süresi. Sunucu, `workspace/didChangeConfiguration` üzerine kapasite/TTL değerlerini yeniden başlatma olmadan anında değiştirir. |
| `verum.lsp.cacheMaxEntries` | `1000` | Önbellek kapasitesi. Küçültüldüğünde en eski kayıtlar çıkarılır. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Bir karşı örneğe eklenecek en fazla yürütme izi adımı. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose`, LSP trafiğini çıktı kanalına döker. |

### CBGR {#cbgr}

| Ayar | Varsayılan | Anlam |
|------|------------|-------|
| `verum.cbgr.enableProfiling` | `false` | Referans çözme başına CBGR profillemeyi etkinleştirir (hedef: denetim başına `< 15 ns`). |
| `verum.cbgr.showOptimizationHints` | `false` | Her `&` referansı için isteğe bağlı satır içi ipuçları — kompakt rozetler (yükseltilebilir için `0ns`, CBGR Katman 0 için `~1.5ns`, `&checked` / `&unsafe` üzerinde hiçbir şey yok). Tür konumlarında (`fn f(p: &T)`) atlanır. Varsayılan olarak kapalıdır; üzerine gelme baloncuğu bu bilgiyi istendiğinde zaten gösterir. |

### Doğrulama {#verification}

| Ayar | Varsayılan | Anlam |
|------|------------|-------|
| `verum.verification.showCostWarnings` | `true` | Tek bir yükümlülük yavaşlık eşiğini aştığında uyarır. |
| `verum.verification.slowThresholdMs` | `5000` | Yavaş doğrulama eşiği. |

### Lint ve biçimlendirme tümleştirmesi {#lint-and-formatting-integration}

| Ayar | Varsayılan | Anlam |
|------|------------|-------|
| `verum.lint.enabled` | `true` | Kaydedilmiş arabellekler için tanılama yayınında `verum lint` çalıştırır. |
| `verum.lint.profile` | `null` | `verum lint` komutuna iletilen isteğe bağlı `--profile NAME`. |
| `verum.lint.binary` | `null` | Lint için kullanılan `verum` ikili dosyasının yolu (`null` durumunda `PATH` üzerinden çözülür). |
| `verum.fmt.enabled` | `true` | `textDocument/formatting` için doğruluk kaynağı olarak `verum fmt` kullanır (`false` olduğunda LSP içi biçimlendiriciye geri döner). |
| `verum.fmt.binary` | `null` | Biçimlendirme için kullanılan `verum` ikili dosyasının yolu (`null` durumunda `PATH` üzerinden çözülür). |

### Code lens / biçimlendirme / hata ayıklama {#code-lens-formatting-debug}

| Ayar | Varsayılan | Anlam |
|------|------------|-------|
| `verum.codeLens.enable` | `true` | Tüm code lens özelliklerini açar/kapatır. |
| `verum.codeLens.showRunButton` | `true` | `fn main` üzerinde "▶ Run". |
| `verum.codeLens.showTestButton` | `true` | `@test fn` üzerinde "▶ Test". |
| `verum.codeLens.showReferences` | `true` | Her üst düzey sembolün üzerinde referans sayısı. |
| `verum.formatting.enable` | `true` | Kaydederken biçimlendir. |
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
  — eksiksiz biçimde eşleştirilir. Rust tarzı `struct` / `enum` / `trait` /
  `impl` / `ref` / `move` / `drop` Verum sözdizimi **değildir** ve vurgulanmaz.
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
| `sql` / `rx` / `json` / `html` / `url` / `date` | Etiketli değişmez taslakları |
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

`$verum` sorun eşleyicisi `error[V####]: …` / `--> file.vr:L:C` çıktılarını
ayrıştırır ve bunları Problems panelinde tanılama olarak gösterir.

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

### `verum.lsp.verificationEngine` ayarının `fast` veya `disabled` olması karmaşık iyileştirmeleri atlıyor {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Beklenen davranıştır — `fast` etkileşimli gecikme için azaltılmış bir
doğrulama bütçesi kullanırken, `disabled` imleç iyileştirme sorgularını
kapatır (`unknown` döndürür). Günlük iyileştirme denetimi için `auto` veya
`balanced`, daha zor yükümlülükleri etkin biçimde kanıtlarken ise `thorough`
kullanın. Bkz. [Doğrulama / SMT yönlendirmesi](/tr/docs/verification/smt-routing).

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
reddedilir. Bunun yerine dereferansı hata verebilen bir sonuca sarmalayan
`Verum: Add Runtime Check (Result<T, E>)` komutunu kullanın.

## Ayrıca bkz. {#see-also}

- **[LSP](/tr/docs/tooling/lsp)** — eklentinin sunduğu protokol düzeyindeki
  özellik kümesi.
- **[CLI](/tr/docs/tooling/cli)** — task / run / test / debug eylemleri
  tarafından çağrılan komutlar.
- **[Kurulum](/tr/docs/getting-started/installation)** — eklentinin sürdüğü
  `verum` ikili dosyasını kurun.
- **[Studio](/tr/docs/tooling/studio)** — paylaşılan dil servisini kullanan
  grafik çalışma alanı.
