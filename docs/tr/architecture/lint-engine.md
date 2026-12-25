---
sidebar_position: 19
title: "Lint motoru"
description: "verum lint aracının ayrıştırmaya dayanıklı metin tarama motorunu ve verum_fast_parser AST geçiş motorunu bildirimsel özel kurallarla ve dosya başına özet önbelleklemeyle nasıl birleştirdiği."
locale: "tr"
canonicalId: "architecture/lint-engine"
canonicalSha256: "a18279a2a3e2b747"
slug: "/tr/docs/architecture/lint-engine"
---

# Lint motoru mimarisi {#lint-engine-architecture}

`verum lint`, aynı ikili dosyada her ikisi de
`commands::lint::lint_file` içinden çağrılan **iş birliği içindeki
iki motor** sunar:

1. **Metin tarama motoru** — hızlı, satır tabanlı, düşük maliyetli.
   "rust-izm" sınıfını (`Box::new`, `Vec`, `String`, …) ve kanıtı
   bir düzenli ifade biçimi olan her kuralı yakalar. `lint` modülünün
   içinde satır içi olarak gerçekleştirilmiştir.
2. **AST motoru** — dosyayı `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`) aracılığıyla doğrudan derleyici
   AST'sine (`verum_ast::Module`) ayrıştırır, ardından elde edilen
   `Module` yapısını üretim `verum_ast::Visitor` özelliğiyle gezer.
   Yapısal bilgi gerektiren her kural tarafından kullanılır: iyileştirme
   yüklemleri, öznitelik listeleri, `using [...]` yan tümceleri,
   `mount` yolları ve tür imzaları. `lint_engine` modülünde
   gerçekleştirilmiştir.

   Kayıpsız kırmızı-yeşil sözdizimi ağaçları (`verum_parser` /
   `verum_syntax`) yalnızca IDE/LSP içindir (`verum_lsp`) ve
   `verum lint` ya da derleyici hattı tarafından kullanılmaz.

Motorlar birbirine diktir — metin tarama kurallarının AST'si yoktur,
AST kurallarının metin görünümü yoktur. Her biri dosya başına bağımsız
çalışır ve tanıları `LintConfig::effective_level` ile süzülmüş tek
bir sorun listesinde birleştirir.

## Neden iki motor {#why-two-engines}

Metin tarama şu konularda iyidir:

- düzenli ifadeye göre örüntü eşleme (`\.unwrap\(\)`),
- hız (ayrıştırma yok — tek geçiş, satır tabanlı),
- henüz ayrıştırılamayan dosyalar üzerinde çalışabilme (düzenleme
  ortasındaki IDE durumu).

AST şu konularda iyidir:

- öznitelik iç gözlemi (`@verify` var mı? `@hot` var mı?),
- tür biçimi incelemesi (`TypeKind::Refined { predicate, .. }`),
- bir adın *bağlama kapsamını* bilme (kullanılan ve kullanılmayan içe
  aktarmalar, gölgeleme saptaması, iyileştirme yüklemlerinde `it`
  çözümlemesi),
- yanlış pozitif bağışıklığı (bir dizge sabitindeki `TODO`, AST'de
  bir TODO yorumu *değildir*).

İkisini de tam güçte yapan birleşik bir motor ya ayrıştırıcıya
dayanıklı bir metin tarayıcısı yeniden inşa etmek zorunda kalır
(clippy'nin seçimi — ve clippy `rustc` içinde yaşar) ya da metin
taramanın dayanıklılığını yitirir. Verum'un iki motorlu ayrımı her
birini en iyi olduğu alanda tutar.

## Lint geçiş arayüzü {#the-lint-pass-interface}

Her AST kuralı bir *geçiştir* (pass). Bir geçiş, kendisi hakkında
beş olguyu ve kendisini çalıştıran tek bir giriş noktasını dışa açan
küçük bir birimdir:

| Öğe             | Rol |
|-----------------|-----|
| `name`          | `[lint]` yapılandırması tarafından başvurulan kararlı tanımlayıcı. |
| `description`   | `verum lint --explain` tarafından gösterilen tek satırlık kullanıcıya dönük özet. |
| `default_level` | Kullanıcı geçersiz kılmadığında geçişin yaydığı önem derecesi. |
| `category`      | Ön ayarlar tarafından kullanılan küme (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Geçişi dosya başına bağlama karşı çalıştırır ve ham bulgularını döndürür. |

Geçiş kümesi **statik bir kayıt defteridir**: motor kullanılabilir
her geçişi derleme zamanında içerir ve bir eklenti yükleyicisi yoktur.
Bir kural eklemek, kayıt defterine bir girdi ve kural tablosuna bir
tanımlayıcı eklemek anlamına gelir — derleme betiği ve kayıt makrosu
yoktur.

Geçişler genellikle durumsuzdur — çağrı başına durum, geçişin `check`
içinde oluşturduğu taze bir ziyaretçinin içinde yaşar. Ziyaretçi
`verum_ast` tarafından dışa aktarılan üretim AST ziyaretçisidir; lint
motoru paralel bir gezgin sürdürmez. Yeni geçişler yalnızca kendi
ilgilendikleri ziyaret yöntemlerini geçersiz kılar; diğer her düğüm
varsayılan olarak kendiliğinden gezilir.

## Lint bağlamı {#the-lint-context}

Her geçiş üç alana sahip dosya başına bir bağlam alır:

| Alan     | Rol |
|----------|-----|
| `file`   | Denetlenen yol; tanı konumu için kullanılır. |
| `source` | Özgün kaynak metni; bayt düzeyinde arama gerektiren geçişler tarafından kullanılır. |
| `module` | Önceden ayrıştırılmış AST. |

Geçişler her zaman **önceden ayrıştırılmış** modülü görür — dosya
G/Ç'si ve ayrıştırma geçiş başına değil, dosya başına bir kez
gerçekleşir. Yeni geçiş eklemek neredeyse ücretsizdir.

## Aralık → (satır, sütun) {#span-line-column}

Verum aralıkları (span) bayt aralıklarıdır. Lint tanıları
düzenleyiciler için `(satır, sütun)` bilgisine ihtiyaç duyar; bu
nedenle motor, çağrı başına kaynağı bir kez gezen bir yardımcı içerir
(dosya boyutunda doğrusal). Tipik lint çoklukları — dosya başına
onlarca sorun — için bu maliyet ihmal edilebilir düzeydedir.

## Motor tümleştirmesi {#engine-integration}

`lint_file` iki motoru sırayla çalıştırır:

1. Dosyayı bir kez **okur**.
2. **Metin tarama kuralları**, tek bir kaynak geçişiyle üretilen
   hafif, satır tabanlı bir tanımlayıcı kullanarak ham metin üzerinde
   çalışır. Bu aşama ayrıştırmaya dayanıklıdır ve her zaman tetiklenir.
3. **AST geçişleri** yalnızca dosya temiz bir şekilde ayrıştırılırsa
   çalışır. Ayrıştırılan modül lint bağlamı aracılığıyla her geçişle
   paylaşılır.
4. Ortaya çıkan sorun listesini **birleştirir** ve çağırana döndürür.

Ayrıştırma başarısız olursa AST geçişleri basitçe tetiklenmez — metin
tarama bulguları yine de raporlanır. Bu, linter'a bir IDE'nin yarım
yazılmış bir dosyadan beklediği dayanıklılığın aynısını kazandırır.

## Önem derecesi çözümlemesi {#severity-resolution}

Her iki motor da sorunları her kuralın *varsayılan* düzeyinde yayar.
Süzme işlemi toplamadan **sonra** gerçekleşir: her ham sorun için
öncelik yığını gezilerek etkin düzey hesaplanır ve sorun ya çözümlenen
düzeyde yayılır ya da kural kapalı yapılandırılmışsa düşürülür.

Öncelik yığını
[lint yapılandırması → öncelik yığını](/tr/docs/reference/lint-configuration#precedence-stack)
bölümünde belgelenmiştir: `severity_map` → ön ayar → disabled /
denied / allowed / warned → varsayılan.

## Ödünç alınan dersler {#lessons-borrowed}

| Kaynak | Aldığımız |
|--------|-----------|
| **rustc / clippy** (LateLintPass) | "Geçiş AST'yi gezer" deyimi ve ziyaretçi-varsayılan-gezer örüntüsü. MIR eşdeğerimiz olmamasıyla ayrılıyoruz — her geçiş tek aşamalı AST'dir. |
| **scalafix** (kural keşfi) | Bir eklenti yükleyicisi yerine statik kayıt defteri modeli. Kural ekleme = dilime ekleme; derleme betiği yok, kayıt makrosu yok. |
| **biome / oxc** (JS/TS) | Sonuç birleştirme — geçişler ham yayar, motor aşağı akışta önem derecesine göre süzer. `LintLevel::Off` kısa devremizle tutarlıdır. |
| **golangci-lint** | *Paylaşılan dosya durumuyla birden çok linter çalıştırma* kavramı. İki motorlu ayrımımız bunu yansıtır; her geçiş kural başına yeniden ayrıştırmak yerine ayrıştırılmış `Module` yapısını paylaşır. |

## Yeni bir kural ekleme {#adding-a-new-rule}

1. `lint_engine` modülüne bir `LintPass` gerçekleştirmesiyle bir yapı
   ekleyin.
2. `--list-rules`, `--explain` ve `--validate-config` seçeneklerinin
   görmesi için `lint.rs` içindeki `LINT_RULES` sabitine bir
   `LintRule { name, level, description, category }` girdisi ekleyin.
3. Yapıyı `lint_engine::passes()` içindeki `PASSES` dilimine ekleyin.
4. Bunu [lint kuralları → kategori](/tr/docs/reference/lint-rules)
   altında belgeleyin.

Hepsi bu — başka hiçbir dosyaya dokunulması gerekmez. CLI, JSON /
GitHub Actions biçimlendiricileri, önem haritası / ön ayar /
`--validate-config` bağlantıları otomatik olarak devreye girer.

## Kullanıcı tarafından yazılan AST kuralları {#user-authored-ast-rules}

Yapısal lint eklemenin tek yolu yerleşik geçişler değildir —
`[[lint.custom]]`, bir AST biçimini bildirimsel olarak tanımlayan bir
`[lint.custom.ast_match]` bloğu kabul eder. `CustomAstRulesPass`,
yüklenen `LintConfig` içinden her kullanıcı kuralını okur ve dosya
başına ayrıştırılmış modüle karşı küçük bir `Visitor` çalıştırır.

Neden her kural için bir geçiş yerine *tüm* kullanıcı AST kuralları
için tek bir geçiş:

- Kullanıcı kural adları statik `PASSES` kayıt defterinde değil
  `LintConfig` içinde yaşar — derleme zamanında değil çalışma zamanında
  keşfedilirler.
- Her kullanıcı kuralının eşleyicisi dört sabit biçimden biridir —
  kullanıcı tarafından sağlanan bir mantık yoktur, yalnızca veri vardır.
  Dolayısıyla tek geçiş + `spec.kind` üzerinde tek `match` hepsini
  kapsar.
- Dosya başına tek ziyaretçi, tüm kurallar içine katlanmış hâlde, kaç
  kullanıcı kuralı tanımlanırsa tanımlansın AST'nin tam olarak bir kez
  gezilmesini sağlar.

Kullanıcı AST kuralları, her biri iyi tanımlanmış bir AST biçimiyle
eşleşen tam olarak dört `kind` değerini destekler:

| `kind`         | Eşleştiği yapı |
|----------------|----------------|
| `method_call`  | Yöntem çağrısı ifadeleri (`receiver.name(args)`). |
| `call`         | İşlev çağrısı ifadeleri. |
| `attribute`    | Modül düzeyindeki öğelere eklenen öznitelikler. |
| `unsafe_block` | `unsafe { ... }` ifade blokları. |

Kullanıcı kuralları kod değil veridir: eşleyici yukarıdaki dört
biçimden biridir ve motor yalnızca `kind` alanına göre yönlendirme
yapar. Her kullanıcı kuralının tanısı, kuralın yapılandırılmış `name`
değeriyle etiketlenir ve her aşağı akış biçimlendiricisi tarafından
otomatik olarak alınır.

Kullanıcı kuralları her aşağı akış özelliğine ücretsiz olarak
katılır: `[lint.severity]`, dosya başına geçersiz kılmalar,
`@allow(...)` öznitelikleri, `--severity` süzme,
`--format sarif|tap|json|github-actions`.

## Dosya başına özet önbelleği {#per-file-digest-cache}

Lint tanıları belirli bir `(source, LintConfig, verum_cli version)`
üçlüsü için deterministik olduğundan, linter dosya başına sonuçları
üst düzey bir `index.json` ile birlikte
`target/lint-cache/<config-hash>/<source-hash>.json` konumunda kalıcı
hâle getirir (`commands::lint_cache` içinde gerçekleştirilmiştir).
`[lint]` ayarlarında, ön ayarlarda, özel kurallarda veya `verum_cli`
sürümünde yapılan herhangi bir değişiklik taze bir `<config-hash>`
dizini üretir; dosya başına anahtarlar hem dosya yolunu hem de kaynak
baytlarını katlayarak yola duyarlı kuralların doğru biçimde geçersiz
kılınmasını sağlar.

Ayrı derleme ve doğrulama önbellek dizinleri için
**[artımlı derleme](/tr/docs/architecture/incremental-compilation)**
belgesine bakın.

## Başarım sözleşmesi {#performance-contract}

Linter'ın her biri testlerle sabitlenmiş üç ayrı maliyet modeli
vardır; böylece gelecekteki bir gerileme incelemeden kaçmak yerine
CI'ı kırar:

| Senaryo | Hedef | Doğrulandığı yer |
|---------|-------|------------------|
| Yaklaşık 1 KLOC tek dosya, her kural açık | < 5 ms | criterion karşılaştırması `lint_single_file` |
| 100 dosyalık soğuk tarama, 8 iş parçacığı | < 500 ms | criterion karşılaştırması `lint_repo_parallel` + tümleştirme testi duvar saatini 2 s ile sınırlar |
| 100 dosyalık sıcak önbellek taraması, 8 iş parçacığı | < 50 ms | criterion karşılaştırması `lint_cache_hit` + tümleştirme testi duvar saatini 1 s ile sınırlar |
| 200 dosyada paralel çalıştırıcıya karşı sıralı | ±%50 içinde | `lint_perf_contract::parallel_speedup_is_at_least_1_5x` (yıkıcı gerileme tabanı) |

Karşılaştırmaları şu komutlarla çalıştırın:

```bash
cargo bench -p verum_cli --bench lint_throughput
cargo bench -p verum_cli --bench lint_throughput -- --save-baseline main
cargo bench -p verum_cli --bench lint_throughput -- --baseline main
```

Tümleştirme testleri `cargo test -p verum_cli` kapsamında çalışır ve
yavaş çalıştırıcılarda dalgalanmaması için duvar saati üst sınırları
bilerek criterion hedeflerinin ~3 katı olarak ayarlanmıştır; buna
karşın birinin O(n²) davranışını yeniden sokması durumunu yine de
yakalar.

## Ayrıca bkz. {#see-also}

- **[Başvuru → Lint kuralları](/tr/docs/reference/lint-rules)** — linter'ın şu anda denetlediği her kural.
- **[Başvuru → Lint yapılandırması](/tr/docs/reference/lint-configuration)** — `[lint]` şeması.
- `lint_engine` modülü — AST motoru kaynak kodu.
- `lint` modülü — metin tarama motoru + `LintConfig` + ön ayarlar.
