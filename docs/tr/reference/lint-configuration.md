---
sidebar_position: 11
title: Lint yapılandırması
description: "Verum belgeleri: Lint yapılandırması."
locale: "tr"
canonicalId: "reference/lint-configuration"
canonicalSha256: "a2fb7a680f9c3c5e"
slug: "/tr/docs/reference/lint-configuration"
---

# `[lint]` yapılandırması {#lint-configuration}

`verum lint` ilkesini `verum.toml` içindeki `[lint]` bloğundan veya
bildirimi (manifest) temiz tutmak istediğinizde özel bir `.verum/lint.toml`
dosyasından okur. Şema, bildirimin geri kalanını (`[verify]`, `[linker]`,
`[codegen]`) yansıtır; bu nedenle Verum'da başka bir şeyi yapılandırdığınız
anda tanıdık gelir.

Onu daha önce kullandığınız lint araçlarından ayıran şey, kuralların genel
bir AST ziyaretçisinin (visitor) yapamayacağı biçimlerde **dil farkındalığına**
sahip olmasıdır:

- **İyileştirme farkındalığı (Refinement-aware)** — kurallar yüklem biçimlerini
  (`Int{ x > 0 }`) okuyabilir ve gereksiz ya da eksik kısıtlamalara tepki
  verebilir.
- **Yetki farkındalığı (Capability-aware)** — `[lint.capability_policy]`
  kuralları açık yetki ek açıklamaları için yapılandırılır (not: `@cap(...)`
  şu anda öznitelik doğrulayıcısında kayıtlı değildir ve `W0400` yayar; bkz.
  [öznitelik kayıt defteri](/tr/docs/reference/attribute-registry)).
- **Bağlam farkındalığı (Context-aware)** — `using [Database, Logger]` yan
  tümcesi birinci sınıf bir kural girdisidir.
- **CBGR-katmanı farkındalığı** — yönetilen `&` (~15 ns) ile `&checked` (0 ns)
  ve `&unsafe` arasındaki fark tanılarda görünür; bütçe kuralları modül
  başına maliyet tavanlarını zorunlu kılar.

Aşağıdaki başvuru belgesi eksiksiz `verum lint` yapılandırma şemasını belgeler.

## Hızlı başlangıç {#quick-start}

Varsayılanlar makuldür — `[lint]` bloğu olmayan bir proje `recommended`
önayarını kullanır. Özelleştirmek için:

```toml
# verum.toml
[lint]
extends = "recommended"           # veya "minimal" | "strict" | "relaxed"

# kural başına önem düzeyini ayarlayın
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# kurala özgü ayarlar
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# dosya başına geçersiz kılmalar
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

Hepsi bu kadar. Kalan bölümler kullanılabilir her ayarı göstermektedir.

### Çalıştırılabilir lint-temiz örnek {#runnable-lint-clean-example}

İyileştirilmiş türlerin, ödünç alınan parametrelerin ve açık doğrulamaların `recommended` ve `strict` önayarlarını sorunsuz geçtiğini doğrulamak için aşağıdaki dosyayı kaydedin ve `verum run` ile birlikte `verum lint` komutunu çalıştırın:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## Üst düzey `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # temel önayar (§ Önayarlar)
disabled = []                     # susturulacak kurallar (eşanlamlı: severity = "off")
denied   = ["deprecated-syntax"]  # hata (error) düzeyine zorlanan kurallar
allowed  = []                     # susturulan kurallar ("allow" lint sınıfı eylemleri)
warned   = []                     # uyarı (warn) düzeyine zorlanan kurallar
```

| Anahtar | Tür | Varsayılan | Anlam |
|-----|------|---------|---------|
| `extends` | string | `"recommended"` | Devralınacak yerleşik önayar. Bkz. [§ Önayarlar](#presets). |
| `disabled` | string listesi | `[]` | Tamamen devre dışı bırakılacak kurallar. `severity.<rule> = "off"` ile aynı etkiye sahiptir. |
| `denied` | string listesi | `[]` | Önem düzeyini `error` olarak zorlar. |
| `warned` | string listesi | `[]` | Önem düzeyini `warn` olarak zorlar. |
| `allowed` | string listesi | `[]` | Susturur (`disabled` için eşanlamlı; libtest uzlaşımı). |

## Kural başına önem düzeyi {#per-rule-severity}

Bir kuralın varsayılan düzeyini, onu devre dışı bırakmadan geçersiz kılın:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # disabled = ["todo-in-code"] ile eşdeğer
```

Kabul edilen değerler: `error | warn | info | hint | off`.

Başvurulan kural adlarını, `extends` önayarlarını/gruplarını ve belgelendirme
ilkesi mantıksal değerlerini doğrulamak için `verum lint --validate-config`
komutunu çalıştırın.

## Kural başına yapılandırma {#per-rule-configuration}

Kurala özgü tablolar `[lint.rules.<rule_name>]` altında yer alır. Şu anda
motor üç kural başına yapılandırma tablosunu okur:

```toml
[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.rules.documentation-policy]
public_must_have_doc = true
```

`LintConfig::rule_config`, kural başına tabloları `serde::Deserialize`
varsayılanlarını kullanarak esnek biçimde seriden çıkarır; bir kural
tablosu içindeki bilinmeyen anahtarlar reddedilmek yerine yok sayılır.

## Dosya başına geçersiz kılmalar {#per-file-overrides}

Göreli yola göre glob (veya alt dize) eşleşmesi:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Her geçersiz kılma `allow`, `deny`, `warn` ve `disable` anahtarlarını kabul eder.

## Profiller {#profiles}

Adlandırılmış profiller `verum lint --profile <name>` (veya `VERUM_LINT_PROFILE`
ortam değişkeni) ile seçilir. Profiller varsayılan olarak miras alır ve
`extends`, önem düzeyi listeleri ile kural başına önem düzeylerini geçersiz
kılabilir:

```toml
[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]

[lint.profiles.dev]
extends = "recommended"

[lint.profiles.legacy]
extends  = "relaxed"
disabled = ["public-must-have-doc"]
```

Bu yapı `[verify.profiles.<name>]` düzenini yansıtır. CI ortamında
`verum lint` çağırırken `--deny-warnings` veya `--format sarif` gibi CLI
bayrakları geçin.

## Mimari / katmanlama {#architecture-layering}

Katmanlama ve yasak listeleri, modül içe aktarma kısıtlamalarını mekanik
olarak zorunlu kılınan kurallara dönüştürür:

```toml
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# yön duyarlı: "X, Y'den içe aktaramaz"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Çözümleme: her `mount X.Y.Z`, içe aktaran dosyanın katman kuralları ve varsa
açık yasaklarla eşleştirilir. İhlaller `architecture-violation` lint bulguları
olarak raporlanır.

## Adlandırma kuralları {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # FFI türleri yabancı uzlaşıma uyar
```

Tanınan değerler: `snake_case`, `kebab-case`, `PascalCase`, `camelCase`,
`SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`. Tanınmayan değerler
yapılandırma yükleme hatasıdır.

## Verum'a özgü ilke blokları {#verum-unique-policy-blocks}

Bu bloklar lint aracının en ayırt edici özelliğidir — başka hiçbir dilde
yoktur çünkü başka hiçbir dil iyileştirme türlerini, bir bağlam sistemini,
yetkileri ve katmanlı bir bellek modelini tür düzeyinde açığa çıkarmaz.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # genel fn'ler: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # iyileştirilmiş parametreler @verify gerektirir
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="İleriye dönük @cap(...) öznitelik durumu"}
Aşağıdaki `[lint.capability_policy]` şema anahtarları `verum.toml` içinde
ayrıştırılır, ancak `@cap(...)` henüz derleyicinin öznitelik doğrulayıcısında
kayıtlı değildir (`@cap(...)` kullanmak şu anda `W0400` yayar; bkz.
[Başvuru → Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ @cap bildirimi
require_cap_for_ffi      = true
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

`forbid`, `allow`, `forbid_all` anahtarları VPN tarzı açık listeleri yansıtır.
Çözümleme, bildirim bölümü glob önceliğini izler (daha özgül yol kazanır).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe gerekli
```

`cbgr-budget-exceeded` tarafından okunur. `measurements` aracılığıyla
geçerli bir profil dosyası yapılandırıldığında, lint kaydedilen
`deref_ns_p99` değerini bütçeyle karşılaştırır; aksi durumda dereferans
başına statik 15 ns tahminine geri döner.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # genel fn ⇒ @verify(...) gerekli
```

## Belgelendirme ilkesi {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
```

## Adlandırma dışındaki biçem ilkesi {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
```

## Önem düzeyi / çıktı / düzeltme ilkesi {#severity-output-fix-policy}

Çıktı biçimi, otomatik düzeltme uygulaması, önem düzeyi eşikleri ve
uyarıdan hataya yükseltme; ayrı `[lint.policy]` veya `[lint.output]`
manifest tabloları yerine `verum lint` üzerindeki CLI bayrakları
aracılığıyla denetlenir:

- `--fix` — yapılandırılmış düzenlemeler sağlayan kurallar için otomatik düzeltmeleri uygular.
- `--format pretty|human|json|sarif|github-actions|tap` — çıktı biçimini seçer.
- `--severity error|warn|info|hint` — bildirilecek en düşük önem düzeyini belirler.
- `--deny-warnings` / `--max-warnings <N>` — uyarılarda CI çalıştırmasını başarısız kılar.
- `--color auto|always|never` (veya `NO_COLOR=1`) — terminal rengini denetler.

## Çıktı şemaları {#output-schemas}

Her `--format`, kararlı ve belgelenmiş bir akış üretir — CI betikleri ve
panolar biçimin yama sürümleri boyunca aynı kalacağına güvenebilir.

### `--format human` — aralık altı çizili tanılar {#format-human-span-underlined-diagnostics}

Her Rust / Python / JS geliştiricisinin tanıdığı biçim: köşeli parantez
içinde kural kodu, `--> ` ile dosya yolu, sorunlu kaynak satırı, sorunun
işaret ettiği sütunun altında şapka işareti (`^`) alt çizgisi ve kural bir
öneri sağladığında yardım satırı. `Box::new(5)` için ayırma tanısı 13.
sütunda görünür. İkinci bir tanı ise 16. sütundaki `::` ayırıcısına işaret
eder.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

Şapka alt çizgisinin uzunluğu sütundan başlayarak tanımlayıcı benzeri
belirteç boyunca ilerler ve kontrolden çıkmış uzun bir satırın ekranı
doldurmaması için 80 karakterle sınırlandırılır. ANSI rengi mevcut
`--color` duyarlı yol üzerinden eklenir; `NO_COLOR=1` ayarlamak aynı tanıyı
tek renkli (monokrom) üretir — ANSI'yi temizleyen CI günlükleri için
kullanışlıdır.

Bu biçim insan okuyucular için önerilen varsayılandır. Çıktısını ayrıştıran
mevcut betiklerle uyumluluk için `pretty` biçimi kullanılabilir (ve
varsayılan) olmaya devam eder.

### `--format json` — yeni satırla ayrılmış JSON {#format-json-newline-delimited-json}

Satır başına bir sorun. Her satır `schema_version` taşır; böylece bir
tüketici alanları ayrıştırmadan önce biçimi anladığını doğrulayabilir.
Yeni alan eklemek geriye dönük uyumludur; alanları yeniden adlandırmak veya
kaldırmak sürümü artırır. Aşağıdaki ayırma tanısı okunabilirlik için
genişletilmiştir.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Alan | Tür | Notlar |
|-------|------|-------|
| `event` | string | Tanı satırları için her zaman `"lint"` |
| `schema_version` | integer | `1` |
| `rule` | string | Kebab-case kural adı |
| `level` | string | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | string | Çağrı dizinine göreli yol |
| `line` | integer | 1 tabanlı indeksli |
| `column` | integer | 1 tabanlı indeksli |
| `message` | string | İnsan tarafından okunabilir özet |
| `fixable` | boolean | `--fix` bu sorunu nasıl onaracağını bildiğinde `true` |
| `suggestion` | string | Değiştirme / ipucu metni. `fixable` değeri `true` olduğunda bulunur; otomatik düzeltilemeyen sorunlarda da el ile yapılacak işlem ipucu olarak görünebilir |
| `fix.edits` | array | Otomatik düzeltme mevcut olduğunda LSP tarzı yapılandırılmış düzenlemeler. Yalnızca kesin bir değiştirmeye sahip `fixable` sorunlarda bulunur. Her öğe: `{start_line, start_column, end_line, end_column, new_text}`, tümü 1 tabanlı indeksli. Bu alanı eklemek bozucu değildir — `schema_version` 1 olarak kalır; `fix` alanını anlamayan tüketiciler onu yok sayar |

#### Akış + sıralama {#streaming-ordering}

Çalıştırma ne `--baseline` (okuma veya `--write-baseline`) ne de `--fix`
kullandığında `--format json` **akış kipinde** (streaming mode) çalışır.
Tanılar her dosyanın dosya başına aşaması tamamlandıkça stdout'a boşaltılır;
dosyalar arası bulgular ise dosyalar arası aşamanın sonunda yayılır. İlk
bayta kadar geçen süre "tüm derlem gecikmesi"nden "tek dosya gecikmesi"ne
düşer — daha sonraki dosyalar hâlâ çözümlenirken ilk sorunları işlemek
isteyen IDE / CI tüketicileri için kullanışlıdır.

Sonuç: **sıralama dosyaya göre değildir**. Akış sırası işçi iş parçacığı
(worker-thread) tamamlanmasını izler; bu da rayon paralelliği altında
belirlenimsizdir (non-deterministic). Bir tanının şema-kararlı kimliği
`(rule, file, line, column)` dörtlüsüdür — sıralı bir listeye ihtiyaç duyan
tüketiciler sonradan bu anahtarlara göre sıralama yapmalıdır.

`--baseline` / `--write-baseline` / `--fix` seçeneklerinden herhangi biri
etkin olduğunda, çalıştırıcı akışsız yola geri döner: her tanı arabelleğe
alınır, sıralanır, filtrelenir ve tek bir blok olarak yayılır. Şema ve
alan kümesi özdeştir; yalnızca sıra değişir.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Çalıştırma başına OASIS SARIF 2.1.0 şemasına uyumlu tek bir JSON belgesi.
GitHub Code Scanning, Azure DevOps ve çoğu statik analiz toplayıcısı
tarafından kullanılır. Düzey sözvarlığı şu şekilde eşlenir:

| Verum düzeyi | SARIF düzeyi |
|-------------|-------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (atlanır) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` satırının ardından `1..N` planı ve sorun başına bir `ok` /
`not ok` satırı. Hatalar ve uyarılar `not ok` üretir; info ve hint ise katı
TAP tüketicilerinin engelleyici olmayan sorunlarda başarısız olmaması için
`ok ... # SKIP info` üretir. Her `not ok` satırı kural, düzey, dosya, satır
ve sütunu içeren bir YAML tanı bloğu taşır.

### `--format github-actions` {#format-github-actions}

Sorun başına bir iş akışı ek açıklaması satırı:
`::error file=path,line=N,col=M,title=<rule><message>`. Çok satırlı
iletilerin GitHub'ın satır yönelimli ek açıklama ayrıştırıcısından sağ
çıkması için iletideki yeni satırlar `%0A` olarak kodlanır.

## Kaynak içi öznitelikler {#in-source-attributes}

`verum.toml` dosyasına dokunmadan tek bir öğe için geçersiz kılın.
Kebab-case kural adları dize hazır değerleri olarak tırnak içine
alınmalıdır (tırnak olmadan `unused-import`, `unused - import` çıkarma
işlemi olarak ayrıştırılır):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

İsteğe bağlı `reason = "..."` argümanı, kaynağı okuyan gözden geçirenler
için bir lint'in *neden* susturulduğunu belgeler.

Öznitelik kapsamı:

- bir `fn` üzerinde → işlevin kaynak aralığını kapsar
- bir `type` üzerinde → tür bildiriminin kaynak aralığını kapsar
- bir `theorem`, `lemma`, `corollary` veya `axiom` üzerinde → o bildirimin kaynak aralığını kapsar
- modül (dosya) düzeyinde → dosyadaki her satırı kapsar

## Kural kullanımdan kaldırma ve geçiş {#rule-deprecations-migration}

Bir kural yeniden adlandırıldığında (veya kaldırılması planlandığında)
hemen ortadan kalkmaz — bu, ona başvuran her yapılandırmayı bozardı.
Bunun yerine kural *Kullanımdan Kaldırılmış* (Deprecated) durumuna geçer:
artık kendi tanılarını üretmez, ancak ona yapılan başvurular
(`[lint.severity]`, `@allow / @deny / @warn`, CLI bayrakları) bir minor
sürüm boyunca çalışmayı sürdürür ve yerine geçen kurala işaret eden bir
ipucu (hint) yayar.

Kullanımdan kaldırma döngüsü:

1. **Kullanımdan kaldırıldı olarak işaretle.** Kural `since: "<version>"`
   ve `replacement: Some(...)` alanlarıyla `DEPRECATED_RULES` yan eşlemine
   taşınır. `--list-rules` bunu `[DEPRECATED — use new-name]` olarak
   ek açıklamayla gösterir.
2. **Bir sürümlük geçiş süresi.** Bu pencerede her iki ad da çalışır;
   eski adın susturmaları yeni adın tetiklemelerine uygulanmaya devam eder.
3. **Kaldırma.** Bir sonraki minor sürüm girdiyi hem katalogdan hem de
   kullanımdan kaldırılanlar eşleminden düşürür. Hâlâ eski ada başvuran
   yapılandırmalar `--validate-config` adımında başarısız olur.

Kurallar bu kullanımdan kaldırma iş akışı aracılığıyla yeniden
adlandırılıncaya veya emekliye ayrılıncaya kadar kullanımdan kaldırılan
kural listesi boştur.

## Lint grupları {#lint-groups}

`extends`, dört yerleşik önayarı *ve* isteğe bağlı kural aileleri için
`verum::<group>` tanıtıcılarını kabul eder. Her adı `[lint.severity]`
içinde tek tek sıralamadan adlandırılmış bir kural paketini etkinleştirmek
istediğinizde bir grup kullanın.

```toml
[lint]
extends = "verum::strict"
```

Kullanılabilir gruplar:

| Grup | Üyeler |
|-------|---------|
| `verum::correctness` | her `error` düzeyindeki kural. Gerçek hataları yakalayan asgari geçit. |
| `verum::strict` | her güvenlik + doğrulama kuralı artı her `error` düzeyindeki kural. CI düzeyi. |
| `verum::pedantic` | her `hint` düzeyindeki kural. Kod tabanını yeniden düzenleme kipi. |
| `verum::nursery` | deneysel kurallar (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Diğer tüm önayarlarda varsayılan olarak kapalıdır. |
| `verum::deprecated` | kaldırılması planlanan kurallar; kullanımdan kaldırılmış kural yoksa boştur. |

Her grubu geçerli üye kurallarıyla birlikte yazdırmak için
`verum lint --list-groups` komutunu çalıştırın — kayıt defteri tek yetkili
kaynaktır, dolayısıyla bu komut ikili dosyanın fiilen uyguladığı kurallarla
her zaman örtüşür.

## Özel kurallar {#custom-rules}

İki tür vardır: **alt dize deseni** (substring pattern) kuralları
(`line.contains` aracılığıyla değişmez alt dize eşleşmesi kullanan hızlı
satır düzeyinde metin taraması) ve **AST-deseni** kuralları (AST
farkındalığına sahip, kesinlikle daha duyarlı — ayrıştırılmış modülü
gezdikleri için dize hazır değerlerinin veya yorumların içindeki alt
dizelerde tetiklenmezler). Bir kural `pattern` veya
`[lint.custom.ast_match]` alanlarından tam olarak birini sağlar.

### Desen kuralları {#regex-rules}

```toml
[[lint.custom]]
name        = "no-raw-todo"
pattern     = "TODO:"
message     = "TODO must reference an issue: TODO(#XXXX)"
level       = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
suggestion  = "TODO(#XXXX):"   # isteğe bağlı el ile ipucu
```

Hem `pattern` hem de `paths`/`exclude`, PCRE düzenli ifadeleri veya kabuk
glob'ları yerine değişmez alt dize eşleşmesi kullanır
(`line.contains(&rule.pattern)` ve `path.contains(p)`).

### AST-deseni kuralları {#ast-pattern-rules}

```toml
# 1. Metot çağrısı eşleşmesi: herhangi bir `.method(...)` çağrısı.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Serbest çağrı eşleşmesi: noktalı yol çağrılanı.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Öznitelik eşleşmesi: bu @attribute'a sahip herhangi bir öğe.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Unsafe blok eşleşmesi: herhangi bir `unsafe { ... }` bloğu.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Dört `kind` değeri, ekiplerin gereksinim duyduğu AST biçimlerinin
neredeyse tamamını kapsar — metot çağrıları, serbest çağrılar, öznitelik
denetimleri ve `unsafe` bloklar. Her kural ayrıştırılmış modülü
`verum_ast.Visitor` aracılığıyla gezer ve tanıları kendi `name` değeri
altında yayar; bu nedenle yerleşik kuralların kullandığı `[lint.severity]`,
dosya başına geçersiz kılmalar, `@allow(...)` öznitelikleri ve `--severity`
filtresi kullanıcı kurallarına da aynı biçimde uygulanır.

| Alan | Zorunlu | Anlam |
|-------|----------|---------|
| `name` | evet | kural adı (kebab-case, yerleşik adlarla çakışmamalı) |
| `pattern` | pattern / ast_match'ten biri | kaynak satırı başına eşleştirilen değişmez alt dize (`line.contains`) |
| `ast_match.kind` | pattern / ast_match'ten biri | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | `method_call` için | metot adı (ör. `"unwrap"`); boş değer herhangi bir metotla eşleşir |
| `ast_match.path` | `call` için | noktalı çağrılan yolu (ör. `"core.unsafe.from_raw"`); boş değer herhangi bir serbest çağrıyla eşleşir |
| `ast_match.name` | `attribute` için | `@` olmadan öznitelik adı (ör. `"deprecated"`) |
| `message` / `description` | evet | görüntülenecek ileti |
| `level` / `severity` | hayır | `error \| warn \| info \| hint`; varsayılan `warn` |
| `paths` | hayır | yol alt dizesi dahil etmeleri (`path.contains`) |
| `exclude` | hayır | yol alt dizesi hariç tutmaları (`path.contains`) |
| `suggestion` | hayır | tanılamayla birlikte gösterilen isteğe bağlı ipucu metni |

## Önayarlar {#presets}

Yerleşik `extends` değerleri. Her önayar önem düzeyi eşlemini aşağıdaki
tablodan doldurur; açık `[lint.severity]` girdileri önayar seçimlerine
her zaman baskın çıkar; dolayısıyla `extends = "strict"` ve
`severity.deprecated-syntax = "warn"`, o tek kural dışında her yerde
`strict` düzenini korur.

| Önayar | Davranış |
|--------|-----------|
| `minimal` | Yalnızca `Error` düzeyindeki kurallar hata olarak kalır; diğer her şey `Off` olur. Eski kodu Verum'a uyarı seli olmadan taşırken kullanışlıdır. |
| `recommended` *(varsayılan)* | Her kural kendi yerleşik düzeyini korur. Hiçbir önayar ayarlanmadığında varsayılan davranıştır. |
| `strict` | Her hata hata olarak kalır; **Güvenlik** ve **Doğrulama** uyarıları *hataya yükseltilir*; diğer her şey düzeyini korur. CI düzeyindedir. |
| `relaxed` | Hatalar hata olarak kalır; uyarılar → info; info → hint olur. Derlemeyi kırmayan, yalnızca IDE'ye yönelik bir "öneri kipi" olarak kullanışlıdır. |

Aşağıdaki tablo önayarların yaygın kuralları nasıl etkilediğini gösterir.
Tam katalog için `verum lint --list-rules` kullanın.

| Kural | kategori | varsayılan | minimal | recommended | strict | relaxed |
|------|---------|---------|---------|------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Gerçekleme: `lint` modülündeki `LintPreset.level_for` işlevine bakın.

## Öncelik yığını {#precedence-stack}

`verum lint`, `(rule, file, item)` için etkin önem düzeyini çözümlerken
kuralları şu sırayla uygular — en yüksek öncelik ilk gelir:

1. **Kaynak içi öznitelikler** — öğe veya kapsayan dosya üzerindeki
   `@allow("rule")`, `@deny("rule")`, `@warn("rule")` (eşleşen en küçük
   satır aralığı kazanır). `@allow`, yapılandırma önem düzeyi araması
   çalışmadan önce eşleşen tanıları düşürür; `@deny` ve `@warn` ise
   bir dosya veya kural yapılandırma girdisi tarafından geçersiz
   kılınmadığı sürece öğenin tanı düzeyini belirler.
2. **Etkin profil** — `--profile <name>` veya `$VERUM_LINT_PROFILE`
   (` [lint.profiles.<name>] `) ile seçilir, temel yapılandırmanın
   üzerine birleştirilir.
3. **Dosya başına geçersiz kılma** — `[lint.per_file_overrides]`
   (eşleşen en uzun glob örüntüsü kazanır).
4. **Kural başına önem düzeyi** — `[lint.severity]`.
5. **Allow / deny / warn / disable listeleri** — üst düzey `[lint]`
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Extends önayarı veya grubu** — `recommended` / `strict` /
   `minimal` / `relaxed` veya `verum::<group>`.
7. **Yerleşik varsayılan** — kuralın kendi içkin düzeyi.

Boş veya ayarlanmamış girdiler bir alt katmana geçer. Açık `off`
(veya `allow` / `disable`) o katmanda kuralı bastırır. Kural başına
önem düzeyi çözümlendikten sonra CLI çalışma zamanı seçenekleri
uygulanır: `--severity <level>` çıktıyı bu eşikteki veya üzerindeki
tanılarla sınırlar, `--baseline` temel alınan sorunları susturur ve
`--deny-warnings` / `--max-warnings <N>` çıkış durumunu denetler.

## CLI yüzeyi {#cli-surface}

`--fix` ve `--deny-warnings` seçeneklerinin ötesinde:

```bash
verum lint --profile ci                  # etkin profil
verum lint --explain unused-import       # bir kural için belgeler + örnekler
verum lint --list-rules                  # bilinen her kural + kategori
verum lint --list-groups                 # her lint grubu + üye kurallar
verum lint --validate-config             # yalnızca yapılandırma doğrulaması, 0/0-dışı çıkış
verum lint --since origin/main           # yalnızca ref'e göre değişen dosyalar
verum lint --new-only-since origin/main  # yalnızca ref'e göre yeni eklenen sorunlar
verum lint --severity error              # bu düzeyde veya daha yüksek düzeyde raporla
verum lint --format human                # aralık altı çizili insan çıktısı
verum lint --format sarif > x.sarif      # makine tarafından okunabilir
verum lint --format github-actions       # ::warning file=…::msg ek açıklamaları
verum lint --max-warnings 50             # uyarılar bütçeyi aşarsa başarısız ol
verum lint --no-cache                    # dosya başına özet önbelleğini atla
verum lint --clean-cache                 # target/lint-cache/ dizinini sil ve çık
verum lint --watch                       # değişiklikleri izle, kaydetmede yeniden lint çalıştır
verum lint --threads 4                   # işçi sayısı (0 = sıralı)
```

`verum lint`, `-D`, `-W`, `-A` veya `-F` bayraklarını **kabul etmez** —
bu bayraklar derleyici derleme lint'leri (`missing_intrinsic`,
`missing_docs`, `missing_param_docs` ve `doc_integrity` gibi) için
`verum build` komutuna aittir. Tekil `verum lint` kurallarını ayarlamak
için `[lint.severity]`, `[lint.per_file_overrides]`,
`[lint.profiles.*]` veya kaynak içi `@allow` / `@deny` / `@warn`
özniteliklerini kullanın.

### `--max-warnings N` bütçesi — `verum lint` {#--max-warnings-n-budget}

Tüm filtrelerden (`severity_map`, dosya başına geçersiz kılmalar,
`--severity`, `baseline`, `@allow`) sonra N'den fazla uyarı yayıldığında
çalıştırmayı başarısız kılar. Hatalar N'den bağımsız olarak her zaman
başarısız olur — bütçe yalnızca uyarı kovası içindir.

| Çağrı | Etki |
|------------|--------|
| `--max-warnings 0` | Herhangi bir uyarı başarısızlığa yol açar. `--deny-warnings` ile eşdeğerdir. |
| `--max-warnings 50` | Uyarılar ≤ 50 iken geçer, > 50 olduğunda başarısız olur. |
| (atlanmış) | Üst sınır yoktur. Ayarlandığında `--deny-warnings` anlambilimi uygulanır. |

Aşamalı temizlik sırasında tipik bir CI geçidi:

```bash
verum lint --severity warn --max-warnings 50
```

Ekip uyarıları düzelttikçe bütçeyi düşürün. Birisi 51. uyarıyı eklediği
anda derleme başarısız olur; böylece çizgi asla geriye gitmez.

## Doğrulama {#validation}

`verum lint --validate-config` yapılandırma doğrulayıcısını çalıştırır ve
0 / 0-dışı çıkış kodu verir — pre-commit kancalarında ve CI'da
kullanılabilir. Şunları denetler:

1. **Belgelendirme ayarları** — mantıksal değerleri doğrular ve `[lint]`,
   `[lint.documentation]` ile `[lint.rules.documentation-policy]` genelinde
   çakışan `public_must_have_doc` bildirimlerini reddeder.
2. **`extends` önayarı / grubu** — `extends` alanının bilinen bir önayarı
   (`minimal`, `recommended`, `strict`, `relaxed`) veya `verum::<group>`
   grubunu adlandırdığını doğrular.
3. **Kural adları** — `disabled`, `denied`, `allowed`, `warned` ve
   `[lint.severity]` içinde başvurulan her kuralın bilinen bir kural
   (veya geçiş uyarısı yayan kullanımdan kaldırılmış bir takma ad)
   olduğunu denetler.

## Örnek yapılandırmalar {#sample-configs}

### Küçük bir kütüphane — en az tören {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Bir üretim uygulaması — katı {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # sıcak yolların katman yükseltmesi alması gerekir

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc = true

[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]
```

### Bir araştırma kod tabanı — yalnızca IDE önerileri {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Ayrıca bkz. {#see-also}

- **[Başvuru → CLI komutları → verum lint](/tr/docs/reference/cli-commands#verum-lint)** — her bayrak.
- **[Başvuru → verum.toml](/tr/docs/reference/verum-toml)** — tam bildirim şeması.
- **[Başvuru → Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Araçlar → CLI](/tr/docs/tooling/cli)** — hızlı başvuru.
