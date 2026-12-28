---
sidebar_position: 12
title: Lint kuralları
description: "Verum belgeleri: Lint kuralları."
locale: "tr"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/tr/docs/reference/lint-rules"
---

# Lint kuralları kataloğu {#lint-rules-catalogue}

Burada gruplandırılan lint kuralları dört kategoriye ayrılır — **güvenlik** (`safety`),
**doğrulama** (`verification`), **performans** (`performance`) ve **stil** (`style`) — ve her biri
bir ön ayar (preset) seçtiğinizde belirgin bir anlama sahiptir:

- `strict` ön ayarı, her **güvenlik** ve **doğrulama**
  uyarısını bir *hata* (`error`) seviyesine yükseltir. Hiçbir hatanın gözden kaçmamasını
  isteyen CI kapıları bunu kullanır.
- `relaxed` ön ayarı, uyarıları *bilgi* (`info`) seviyesine, bilgileri ise
  *ipucu* (`hint`) seviyesine indirir. Derlemeyi asla kırmayan, IDE dostu öneri modudur.
- `recommended` ön ayarı (varsayılan), her kuralı yerleşik
  önem derecesinde tutar. Orta yoldur.

Her kuralın kararlı bir kebab-case adı vardır. `[lint.severity]` bölümüne,
`@allow / @deny / @warn` özniteliklerine ve `--severity` filtresine geçirdiğiniz ad
budur — linter sizden aynı şeyi iki farklı şekilde yazmanızı asla istemez.

Terminalden ayrılmadan kuralları doğrudan ikili dosyadan incelemek veya
yazdırmak için:

```bash
verum lint --list-rules                # kategorilerle alfabetik döküm
verum lint --explain unused-import     # bir kuralın tam belgesi + örneği
```

Yapılandırma için **[Başvuru → Lint yapılandırması](/tr/docs/reference/lint-configuration)** sayfasına bakın.
CLI kullanımı için **[Başvuru → CLI komutları → `verum lint`](/tr/docs/reference/cli-commands#verum-lint)** bölümüne bakın.

:::tip{title="Kural belgesi şablonu"}
Aşağıdaki her kural girdisi aynı yapıyı izler:

- `` ### `<kural-adı>` — *<seviye>* [— <kategori>] `` başlığı.
- Kuralın yakaladığı hata örüntüsünü açıklayan tek satırlık özet.
- Bir **tetiklenen** (`fires-on`) örnek — kuralı tetikleyen en küçük kod parçası.
- Bir **sessiz** (`silent-on`) örnek — düzeltilmiş biçimi gösterir.
- `[lint.<section>]` altında yapılandırma düğmeleri (kuralda varsa).
- İlgili kurallara çapraz başvurular.

Özel bir kural yazarken de aynı şablonu izleyin — üretilen
belge sayfası kataloğun geri kalanıyla tutarlı görünür.
:::

## Doğrulama {#verification}

Verum'a özgüdür. Bu kurallar, başka hiçbir dilde bu katman bulunmadığı için
başka hiçbir linter'ın ifade edemeyeceği iyileştirme türlerini, biçimsel doğrulamayı
ve kanıt doğruluğu boşluklarını kapsar.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

İyileştirme türüne sahip parametreleri veya dönüş değeri olan ancak `@verify`
özniteliği bulunmayan işlev. İyileştirme türleri bir yükümlülük tanımlar; bunu
hiç kanıtlamayan bir işlev, işi çalışma zamanına bırakıyor demektir.

```verum
// tetikler
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// lint uyarısını susturur — yükümlülük artık biçimsel olarak denetlenir.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — AST tabanlı {#redundant-refinement-hint-ast-driven}

Her zaman `true` olarak değerlendirilen bir iyileştirme yüklemi, iyileştirilmemiş
temel türe kıyasla hiçbir şey eklemez — basitleştirmek için `{ … }` kısmını kaldırın.

```verum
// tetikler (yüklem her zaman true)
type Always is Int{ true };

// susturulur — sınır anlamlıdır
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — AST tabanlı {#empty-refinement-bound-error-ast-driven}

**Hiçbir örneği (inhabitant) olmayan** bir iyileştirme sınırı — tür asla bir değere
sahip olamaz. Neredeyse her zaman kopyala-yapıştır hatasıdır. Tanı iletisi boş
aralığı yazdırır:

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ iyileştirme yükleminin hiçbir örneği yok:
//         `101..=49` sınırı boş
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Genel (`public`) işlev, iyileştirme olmadan ham bir `Int` / `Text` parametresi
alır veya döndürür. Tür sistemi kullanım kısıtlarını ifade edemediğinden her
çağıranın herhangi bir değer geçirmesine izin verilir; hatalar yalnızca çalışma
zamanında yakalanır. Varsayılan olarak kapalıdır; şu şekilde etkinleştirilir:

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// tetikler (ham Int parametreleri)
public fn add(a: Int, b: Int) -> Int { a + b }

// susturulur — kullanım tür düzeyinde açıktır
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Bir işlev herhangi bir imza konumunda iyileştirme türleri kullanır ancak
`@verify(...)` özniteliğine sahip değildir. Bu durumda tür düzeyindeki yükümlülük
yalnızca çalışma zamanında denetlenir ve iyileştirmelerin statik doğrulama değeri
boşa çıkar. Şu şekilde etkinleştirilir:

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// tetikler
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// susturulur — @verify (herhangi bir strateji) mevcuttur
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Her genel (`public`) işlev doğrulama stratejisini bildirmelidir —
`runtime`, `static`, `formal` vb. Varsayılan değer `hint` seviyesindedir çünkü
her proje her genel işlevin biçimsel olarak doğrulanmasını istemez. Şu şekilde etkinleştirilir:

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Güvenlik açısından kritik kod tabanlarında bu ayar, "@verify eklemeyi unuttunuz"
durumunu bir derleme hatasına dönüştürür.

## Güvenlik {#safety}

### `parse-error` — *error* {#parse-error-error}

Üst kural (meta-rule). Ayrıştırıcı hatalarını yapılandırılmış bir tanı iletisi olarak
yüzeye çıkarır; böylece kullanıcı lint ardışık düzeninin AST yarısının o dosya için
atlandığını bilir. Yukarıdaki metin tarama kuralları yine de çalışmıştır; ancak AST
tabanlı geçişler (iyileştirme / yetenek / bağlam / doğrusallık / dosyalar arası)
ÇALIŞMAMIŞTIR, çünkü ayrıştırılmış bir `Module` gerektirirler.

Her ayrıştırıcı hatası için bir sorun üretilir (ayrıştırıcı kurtarma yapabildiğinde
küçük bir liste raporlayabilir). Tanı iletisi ayrıştırıcının kendi konum aralığını
(span) ve mesajını taşır; `suggestion` alanı mevcut olduğunda ayrıştırıcının
kurtarma ipucudur.

```text
// tetikler — dengesiz süslü parantez
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// susturulur — iyi biçimlendirilmiş
fn main() { let x = 1; }
```

Bu kural her zaman açıktır. `[lint.severity]` veya `@allow` üzerinden
bastırılamaz çünkü AST kapsamını kaybetmek asla bir kullanıcı tercihi değildir —
her zaman bozuk bir dosyayı yansıtır. Susturmak için ayrıştırma hatasını düzeltin.

### `missing-context-decl` — *error* {#missing-context-decl-error}

İşlev, kapsam içinde eşleşen bir `using [Logger]` bildirimi olmadan bir bağlam
(ör. `Logger.info(...)`) kullanır. Çalışma zamanı eksik bağlam paniğiyle
başarısız olurdu; bu kural hatayı lint aşamasında yakalar.

```verum
// tetikler — Database bildirilmemiş
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// susturulur
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Bir `mut` değişkeni bir `spawn` kapanışı (closure) tarafından yakalanır. Bu bir
veri yarışı (data-race) riskidir — üst görev ve başlatılan görev aynı belleğe
yazabilir.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // tetikler
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Bağlam olmadan hata yayılımı — `?` operatörü, *neyin denenmekte olduğunu*
söylemeden iç hatayı yeniden fırlatır. Ortaya çıkan mesajın eyleme dönüştürülebilir
olması için `.context("…")` ekleyin.

```verum
let bytes = fs.read("config.json")?;            // tetikler
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

`Result<T, E>` (veya herhangi bir `@must_use` türü) döndüren bir işlevin
sonucu incelenmeden atılır. Hatalar sessizce kaybolur.

```verum
// tetikler — hata göz ardı edilir
write_to_disk(&buf);

// susturulur — açıkça ele alma
let _ = write_to_disk(&buf);          // kasıtlı olarak bırakma
write_to_disk(&buf)?;                 // yayma
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

El ile kaynak serbest bırakma yöntemleri (`close()` veya `free()`)
tanımlayan bir türde otomatik yıkıcı (destructor) gerçeklemesi eksiktir.
Çağıranların açık bir `close()` çağrısını hatırlamasına güvenmek, erken
dönüşlerde veya hata yollarında kaynak sızıntısına yol açar.

Verum'un `core.base.protocols` içindeki standart kütüphane yıkıcı protokolü,
sahiplenilen bir değer kapsam dışına çıktığında çalışma zamanı tarafından
otomatik olarak çağrılan `Drop` (`fn drop(&mut self)`) protokolüdür:

```verum
// tetikler — yıkıcı protokolü olmayan el ile close()
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// core.base.protocols.Drop kullanan idyomatik RAII temizliği
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Geçerli metin tarama denetimi"}
`missing-cleanup` metin tarama geçişi şu anda `implement Drop for <Type>`
yerine bir `implement Cleanup for <Type>` başlığı aramaktadır. Bir kaynak
türü `Drop` gerçekliyor ve hâlâ `missing-cleanup` uyarısını tetikliyorsa,
bildirim üzerinde `@allow("missing-cleanup", reason = "implements Drop")`
ile bastırın.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Zaman aşımı olmayan bir engelleyici çağrı (`recv`, `await`, `join`). Takılı kalmış
bir eş (peer) çağıranı sonsuza kadar bekletebilir; bir son tarih (deadline) belirtin.

```verum
let v = rx.recv();                              // tetikler — sonsuza kadar engeller
let v = timeout(5.secs(), rx.recv_fut()).await; // susturulur
```

`recv_with_timeout` diye bir yöntem yoktur. Bir `Receiver`, eşzamanlı `recv` /
`try_recv` ve beklenebilir `recv_fut()` yöntemlerini sunar; son tarih ise
`core.async.timer` içindeki genel `timeout(duration, future)` birleştiricisinden
gelir. (`send_timeout` gerçekten vardır ve asimetrik yarıdır — kendi belge yorumunda
hiç yazılmamış bir `recv_timeout` adından söz edilir.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Genel (`public`) bir işlev API'sinde `&unsafe T` açığa çıkarır. Güvenli olmayan
(`unsafe`) katman sıfır ek yüke sahiptir ancak her çağrı noktasında manuel güvenlik
kanıtı gerektirir; bunu genel yüzeylerin dışında tutmak, kanıtın her tüketicinin
kodunda değil gerçekleyicinin kodunda yaşamasını zorunlu kılar.

```verum
// tetikler
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// susturulur — güvenli olmayan iç kısmı denetimli bir yüzey arkasına sarın
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Katman, bir dönüştürme yönteminin değil REFERANSIN parçasıdır: `&unsafe x`,
    // asla `x.as_unsafe()` değil — bu hiçbir yerde bildirilmemiştir ve
    // dil bilgisinde de yer almaz.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

İşlev `unsafe { ... }` blokları bildirir ancak `@cap(...)` özniteliği taşımaz.
Verum'un yetenek sistemi her güvenlik gevşetmesini tür düzeyinde açık hale
getirir; bu kural bu uzlaşımı statik bir denetime dönüştürür. (Not: `@cap(...)`
şu anda derleyicinin öznitelik doğrulayıcısında kayıtlı değildir ve `W0400`
yayar; bkz. [öznitelik kayıt defteri](/tr/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // tetikler

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // susturulur
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

FFI bildirimleri için aynı fikir. `@ffi(...)` veya `@extern(...)` ile ek açıklamalı
öğeler de yabancı sınır (foreign-boundary) yeteneğinin izlenebilir kalması için
`@cap(...)` bildirmelidir.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // tetikler

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // susturulur
```

### `forbidden-context` — *error* {#forbidden-context-error}

İşlev, projenin `[lint.context_policy.modules]` ayarının kendi modül yolunda
yasakladığı bir bağlamı (`using [X]`) kullanır. Varsayılan olarak kapalıdır;
kurallar bildirerek etkinleştirin:

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

En özgül eşleşme kazanır (`"core.math.*"`, `"core.*"` desenini geçersiz kılar).
Tanı iletisi modül yolunu, ihlal eden bağlamı, eşleşen glob desenini ve nedeni
belirtir:

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Performans {#performance}

### `large-copy` — *warn* {#large-copy-warn}

≥ 256 bayt (varsayılan) büyüklüğündeki bir kayıt türü referans yerine değer
olarak geçirilir ve her çağrıda çok sayıda bayt kopyalanır.

```verum
fn render(scene: Scene) { … }         // tetikler (Scene büyüktür)
fn render(scene: &Scene) { … }        // susturulur
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Çok sayıda CBGR (yetki tabanlı nesil referansları) ile yönetilen referans
çözümlemesi (dereference) içeren sıkı bir döngü. Her çözümleme `< 15 ns` hedef
ek yükü öder; `&checked` (derleyici tarafından güvenli olduğu kanıtlanmış)
katmanına yükseltmek bu maliyeti 0 ns'ye düşürür.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // tetikler — &data yönetilen referanstır
}
// yükseltmeden sonra:
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

Kapasite sınırı olmayan `unbounded_channel()`, dengesiz üretim altında OOM'ye
(bellek tükenmesi) kadar büyüyebilir. Açıkça bir sınır belirtin.

```verum
let (tx, rx) = unbounded_channel();              // tetikler
let (tx, rx) = bounded(1024);       // susturulur
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

Bu noktadan sonra kullanılmayan bir değer üzerinde `.clone()` çağrısı — taşıma
(move) ücretsiz olurdu. Ödünç almaları (borrow) yeniden düzenlerken sık görülür.

```verum
// tetikler — `name` son kullanımında tüketilir, klonlamaya gerek yoktur
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// susturulur — taşıma sürümü daha kısa ve daha hızlıdır
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` sondaki `.clone()` çağrısını otomatik olarak kaldırır; aracın `fix.edits`
yükü LSP kod eylemleri için kesin bayt aralığını taşır.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

`[lint.cbgr_budgets]` altında bildirilen modül başına CBGR çözümleme maliyeti
bütçelerini zorunlu kılar. `max_check_ns` bütçesi etkin çözümleme başına
maliyetin altında olan bir modül içindeki yönetilen CBGR referansı (`&` / `&mut`)
bu kuralı tetikler; sıcak referansları `&checked` (derleyici kanıtlı, 0 ns) veya
`&unsafe` (manuel güvenlik kanıtı, 0 ns) katmanına yükseltin.

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # isteğe bağlı profil JSON'u

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = yönetilen referanslar yasaktır
```

Çözümleme en özgül modül desenini seçer ve `default_check_ns` değerine geri
döner. `measurements` aşağıdaki şemayla eşleşen okunabilir bir JSON profiline
işaret ettiğinde, modülün kayıtlı `deref_ns_p99` değeri `max_check_ns` ile
karşılaştırılır (`max_check_ns < deref_ns_p99` olduğunda tetiklenir):

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

`measurements` atlandığında, eksik olduğunda veya ayrıştırılamadığında zorlama,
çözümleme başına 15 ns statik tahminini kullanır (yapılandırılan bir dosya
ayrıştırılamazsa stderr üzerinde bir uyarı yayar): bütçesi 15 ns altında olan
herhangi bir modül her yönetilen `&` / `&mut` referansını statik olarak işaretler.

## Stil {#style}

### `unused-import` — *warn* {#unused-import-warn}

İçe aktardıkları dosyada hiç kullanılmayan bir `mount` deyimi. Dosya
ayrıştırıldığında AST tabanlı çalışır; aksi halde metin taramasına geri döner.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Geçerli Verum olarak derlenmeyen veya bir zamanlar geçerli olup kaldırılmış olan
Rust tarzı ifadeler (Rust-ism) ya da diğer kullanımdan kaldırılmış sözdizimi.
Tanı iletisi doğru karşılığı yazdırır:

| Rust tarzı | Verum |
|------------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| `::` yol ayırıcı | `.` |

`Box::new(x)` için önerilen değişikliği elle uygulayın. `Vec<T>` gibi diğer
bulgular, `verum lint --fix` komutunun uygulayabileceği düzenlemelere sahiptir.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Boş gövdeye veya yalnızca `()` gövdesine sahip bir `match` kolu. Ya kolu
kaldırın (`_` yakalayıcısının işlemesine izin verin) ya da bir gövde ekleyin.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Üretim kodunda (yani `tests/` / `benches/` dışında) bir `TODO` / `FIXME` / `HACK`
yorumu. Önem derecesini yapılandırın veya yol bazında `[lint.severity]` ya da
`[lint.per_file_overrides]` aracılığıyla bastırın.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Tek bir `_`-olmayan kola sahip `match`. Bir `if let` daha kısa ve daha nettir.

```verum
// tetikler
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// tercih edilen
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Açık bir tür ek açıklaması olmayan karmaşık bir ifade (zincirleme yöntem
çağrıları, genel çağrı). Ek açıklamalar, çıkarılan türü okuyucular için görünür
kılar.

### `shadow-binding` — *info* {#shadow-binding-info}

Bir `let` bağlaması, dış kapsamdaki bir bağlamayı gölgeler. Yerel olarak
`@allow("shadow-binding")` ile bastırın veya `[lint.severity]` altında
önem derecesini ayarlayın.

```verum
let x = 1;
{
    let x = 2;     // tetikler
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

Tanımlayıcı, projenin `[lint.naming]` uzlaşımıyla eşleşmiyor. Yapı başına:
`fn`, `type`, `const`, `variant`, `field`, `module`, `generic`. Tanınan değerler:

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # FFI / uzlaşım istisnaları
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // tetikler (fn, snake_case olmalıdır)
type bad_type is Int;    // tetikler (type, PascalCase olmalıdır)
```

### `max-line-length` — *hint* {#max-line-length-hint}

Kaynak satırı `[lint.style].max_line_length` karakter sayısını aşıyor.
Baytları değil UTF-8 *karakterlerini* sayar. Varsayılan 100; devre dışı bırakmak
için 0 olarak ayarlayın.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

İşlev gövdesi `[lint.style].max_fn_lines` sınırını aşıyor. Uzunluk, öğenin
kaynak aralığından — `fn` anahtar sözcüğünden kapanış süslü parantezine kadar —
hesaplanır. Varsayılan 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

İşlev `[lint.style].max_fn_params` değerinden daha fazla parametre bildiriyor.
Varsayılan 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Bir `match` ifadesi `[lint.style].max_match_arms` değerinden daha fazla kola
sahip. AST üzerinde gezinir, bu nedenle iç içe geçmiş `match` ifadeleri
bağımsız olarak denetlenir. Varsayılan 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Genel (`public`) işlev veya tür bir `///` belge yorumundan yoksun. Algılama,
öğenin hemen üzerindeki kaynak satırlarını boş satırları ve `@`-özniteliklerini
atlayarak tarar; `///` görürse susturulur, başka bir şey görürse tetiklenir.

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // tetikler

/// Sıfır döndürür.
public fn yes_doc() -> Int { 0 }   // susturulur
```

### `architecture-violation` — *error* {#architecture-violation-error}

Bir `mount` deyimi bir katman sınırını aşar (`allow_imports` içinde değildir)
veya açık bir yasakla eşleşir. Varsayılan olarak kapalıdır; katmanlar ve/veya
yasaklar bildirerek etkinleştirin:

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Katman çözümlemesi: en özgül üst segment öneki eşleşmesi.
Yasak çözümlemesi: `"core.crypto"` gibi bir anahtar `core.crypto` yolunu ve onun
altındaki her iç içe yolu (`core.crypto.sign`, …) kapsar; glob desenleri de
çalışır (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Düzenli ifade `pattern` yerine `[lint.custom.ast_match]` bloğunu kullanan
`[[lint.custom]]` içindeki kullanıcı tarafından yazılmış her girdiyi kapsayan
bir üst kuraldır. Her kullanıcı kuralı kendi `name` adıyla tanı iletisi üretir ve
standart önem derecesi akışına (`[lint.severity]`, dosya bazlı geçersiz kılmalar,
kaynak içi `@allow(...)`, `--severity` filtresi) katılır.

AST eşleştiricisi dört biçim sunar — çoğu ekibin bir Rust geçişi yazmadan
ifade etmek istediği örüntülerin kapsamlı bir karşılığıdır:

| `kind` | Seçiciler | Tetiklendiği durumlar |
|--------|-----------|----------------------|
| `method_call` | `method = "<name>"` | `recv.method(args)` çağrıları |
| `call` | `path = "<a.b.c>"` | noktalı yollu serbest çağrılar (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | `@attr` ile ek açıklamalı öğeler |
| `unsafe_block` | (yok) | her `unsafe { … }` bloğu |

Çalışan örnek:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

AST deseni kuralları düzenli ifade kurallarından kesinlikle daha isabetlidir —
ayrıştırılmış modül üzerinde `verum_ast.Visitor` aracılığıyla gezinirler, bu
nedenle metin sabitleri veya yorumlar içindeki metinlerde tetiklenmezler. Tam
şema
[`[[lint.custom]]` · AST desen kuralları](/tr/docs/reference/lint-configuration#ast-pattern-rules)
bölümünde belgelenmiştir.

## Dosyalar arası kurallar {#cross-file-rules}

Bu kurallar tek bir dosya üzerinde değil, bir araya getirilmiş bütün derlem (corpus)
üzerinde çalışır. Her dosya bazlı geçiş çalıştıktan sonra toplama sonrası
aşamasında devreye girerler; böylece tam `mount` grafını, tam genel sembol
kümesini ve her dosyanın kaynağını görürler. Proje çapında bir görünüm gerektiren
kurallar için kullanışlıdır: döngü algılama, ölü kod arama, genel API tutarlılığı.

### `circular-import` — *error* {#circular-import-error}

`mount` grafı üzerinde DFS; her döngüyü giriş düğümünde bir kez, mesajın içinde
tam zincirle (`a → b → c → a`) birlikte raporlar. Yalnızca bütünüyle derlem
içindeki döngülerde tetiklenir — döngünün standart kütüphane yeniden dışa aktarımı
üzerinden dolandırıldığı daha zor varyantı `mount-cycle-via-stdlib` yakalar.

```verum
// tetikler — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a, b'ye bağımlıdır
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // ve b, a'ya bağımlıdır — döngü
public fn from_b() { a.from_a(); }
```

Standart düzeltme: paylaşılan türleri her ikisinin de bağlayabileceği üçüncü bir
yaprak modüle çıkarın.

### `orphan-module` — *hint* {#orphan-module-hint}

`src/` altında başka hiçbir dosyanın bağlamadığı (`mount`) bir `.vr` dosyası.
Giriş noktası uzlaşımlarını (`main.vr` / `lib.vr` / `mod.vr`) ve noktalı adı
zaten bağlanmış bir öneke sahip herhangi bir dosyayı atlar — `mount foo`
örtük olarak `foo.bar` dosyasını da kapsar.

### `dead-module` — *hint* {#dead-module-hint}

`mount` grafı boyunca hiçbir giriş noktasından ulaşılamayan bir dosya.
`orphan-module` kuralından farkı şudur: `orphan-module` *"kimse bağlamıyor"*
demektir; `dead-module` ise *"bir giriş noktasından hiçbir bağlama zinciri ona
ulaşmıyor"* demektir — zincirin kendisi ölü olduğunda bir dosya bağlanmış ama
ulaşılamaz olabilir.

### `unused-public` — *hint* — isteğe bağlı {#unused-public-hint-opt-in}

Adı başka hiçbir dosyada bağımsız bir tanımlayıcı olarak görünmeyen genel sembol.
Buluşsaldır (heuristic) — nitelikli yeniden adlandırmalar ve yansımalı kullanım
kapsam dışındadır; tüketicileri çalışma alanı dışında yaşayan kütüphane projelerinde
rahatsız edici raporlardan kaçınmak için varsayılan olarak kapalıdır. Etkinleştirmek
için:

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Kendi dosyasında hiç çağıranı olmayan genel-olmayan (`non-public`) sembol.
`unused-public` kuralını tamamlar; birlikte görünürlük sınırının her iki
tarafındaki ölü kodları kapsarlar. `main` / `init` / `_start` adlarını atlar —
çalışma zamanı giriş noktalarına dışarıdan başvurulur.

```verum
// tetikler — helper özeldir ve hiç çağrılmaz
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// susturulur — main, helper'ı çağırır
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Sembol ileride kullanılmak üzere kasıtlı olarak tutuluyorsa bildirim üzerinde
`@allow("unused-private")` kullanın; kural dosya genelinde devre dışı kalmadan
yalnızca o öğe için sessiz kalır.

### `inconsistent-public-doc` — *hint* — isteğe bağlı {#inconsistent-public-doc-hint-opt-in}

Bir modül K adet genel sembol dışa aktarır ve bunların M tanesinde `///` belge
yorumu vardır. 0 < M < K olduğunda tetiklenir — tutarsızlık durumu. Ya hep ya
hiç durumlarına dokunulmaz (bazı modüllerin haklı olarak belgeye ihtiyacı yoktur;
bu kullanıcının kararıdır). Etkinleştirmek için:

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Bir kullanıcı derlemi dosyası, ön ekten sonraki ilk segmenti üst düzey bir
kullanıcı ad alanıyla çakışan bir standart kütüphane yolunu (`core.X`, veya
eski `stdlib.X`) bağlar. Standart kütüphane linter açısından bir kara kutu
olduğu için `circular-import` kuralının kaçırdığı gidiş-dönüş döngüsünü
yakalar. Yanlış pozitifler nadirdir ancak olasıdır — yol farklı bir adın
meşru bir yönlendirmesi olduğunda `@allow("mount-cycle-via-stdlib")` ile
bastırın.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

Genel sembolün imzası `&unsafe` veya `unsafe fn` ifadelerinden söz eder.
Projenin genel API sınırında kasıtsız güvenli olmayan (`unsafe`) yüzey sızıntısını
yakalar. İmza taraması bildirimin kaynağı üzerinde metin düzeyindedir; bu
belirteçler güvenli kodda neredeyse hiç görünmediği için yanlış pozitif oranı
düşüktür.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Doğrudan bir mantıksal yüklemin veya değillemenin daha açık olduğu ve gereksiz
SMT kodlamasını önlediği yerlerde mantıksal bağlaçlar (conjunction) içindeki
boole eşitlik denetimlerini (örneğin `flag == true && ...` veya
`a == false && ...`) işaretleyen AST güdümlü bir doğrulama geçişidir
(`lint_engine.rs` içindeki `BoolEqInConjunctionPass`).

## Önem derecesi / kategori çapraz başvurusu {#severity-category-cross-reference}

| Kural | Kat. | Varsayılan | Gerçekleme |
|-------|------|------------|------------|
| `missing-context-decl` | safety | error | metin tarama |
| `deprecated-syntax` | style | error | metin tarama + otomatik düzeltme |
| `mutable-capture-in-spawn` | safety | error | metin tarama |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | metin tarama |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | metin tarama |
| `missing-error-context` | safety | warn | metin tarama |
| `large-copy` | performance | warn | metin tarama |
| `unused-result` | safety | warn | metin tarama |
| `missing-cleanup` | safety | warn | metin tarama |
| `unbounded-channel` | performance | warn | metin tarama |
| `missing-timeout` | safety | warn | metin tarama |
| `redundant-clone` | performance | warn | metin tarama |
| `empty-match-arm` | style | warn | metin tarama |
| `todo-in-code` | style | warn | metin tarama |
| `unsafe-ref-in-public` | safety | warn | metin tarama |
| `cbgr-hotspot` | performance | info | metin tarama |
| `single-variant-match` | style | hint | metin tarama |
| `missing-type-annotation` | style | hint | metin tarama |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST**  |
| `verify-implied-by-refinement` | verification | warn | **AST**  |
| `public-must-have-verify` | verification | hint | **AST**  |
| `unsafe-without-capability` | safety | warn | **AST**  |
| `ffi-without-capability` | safety | warn | **AST**  |
| `forbidden-context` | safety | error | **AST**  |
| `architecture-violation` | style | error | **AST**  |
| `cbgr-budget-exceeded` | performance | warn | **AST**  |
| `naming-convention` | style | warn | **AST**  |
| `max-line-length` | style | hint | **AST**  |
| `max-fn-lines` | style | hint | **AST**  |
| `max-fn-params` | style | hint | **AST**  |
| `max-match-arms` | style | hint | **AST**  |
| `public-must-have-doc` | style | hint | **AST**  |
| `circular-import` | style | error | **AST** (derlem) |
| `orphan-module` | style | hint | **AST** (derlem) |
| `unused-public` | style | hint | **AST** (derlem, isteğe bağlı) |
| `unused-private` | style | hint | **AST** (derlem) |
| `dead-module` | style | hint | **AST** (derlem) |
| `inconsistent-public-doc` | style | hint | **AST** (derlem, isteğe bağlı) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (derlem) |
| `pub-exports-unsafe` | safety | warn | metin tarama |
| `parse-error` | safety | error | ayrıştırıcı meta-kuralı |
| `custom-ast-rule` | style | warn | **AST** (kullanıcı tanımlı) |
| `shadow-binding` | style | info | metin tarama |

AST tabanlı kurallar (`verum_ast.Visitor` üzerine kuruludur) kendi odak
alanlarında sıfır yanlış pozitife sahiptir — `redundant-refinement`, metin
tarama kurallarının aksine, bir metin sabiti veya yorum içindeki `{ true }`
tarafından yanıltılamaz. İki motor birbirini tamamlar: AST kuralları *yapıyı*
okur, metin tarama kuralları *dizgileri* okur ve her biri bir kanıt biçimi için
doğru araçtır.

## Derleyici içi lint aileleri {#compiler-internal-lint-families}

Yukarıdaki bağımsız `verum lint` kuralları **kebab-case** tanımlayıcılar
kullanır ve `verum lint --list-rules` tarafından listelenir. Ayrı bir
derleyici içi lint kümesi (`verum_compiler::lint` içinde tanımlanmıştır),
yerleşik işlev (`intrinsic`), aşamalı meta (`staged-meta`) ve standart
kütüphane alt sistemlerindeki sapmaları yakalamak için derleme sırasında
(`verum build`) tetiklenir. Bunlar **snake_case** tanımlayıcılar ve üç
aralıktan alınan `Wxxxx` / `Exxxx` kodları kullanır:

* `09xx` — yerleşik işlev (`intrinsic`) çağrısı tanı iletileri (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — aşamalı meta (`staged-meta`) değerlendirme tanı iletileri (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — stdlib API tehlikeleri (`W0505` / `E0500`).

`verum build` üzerinde `-D <name>`, `-W <name>`, `-A <name>` ve `-F <name>`
bayrakları `verum_compiler::lint::LintConfig` tarafından kabul edilen derleme
lintlerini yapılandırır (tüm `intrinsic_*` / `missing_intrinsic` kuralları,
`missing_docs`, `missing_param_docs`, `doc_integrity` ve `warnings`). Bu
derleyici içi aileler `verum lint` kataloğundan ayrıdır ve
`verum lint --list-rules` çıktısında görünmez.

### `intrinsic_*` — yerleşik işlev çağrısı tanı iletileri {#intrinsic-intrinsic-call-diagnostics}

`@intrinsic("name")` ile ek açıklamalı bir işleve kayıt defteri biçimiyle
eşleşmeyen bir şekilde başvurulduğunda tetiklenir.

| Kural                        | Varsayılan | Uyarı / Hata kodu | Tetiklendiği durumlar                                                                  |
|------------------------------|------------|-------------------|----------------------------------------------------------------------------------------|
| `missing_intrinsic`          | warn       | `W0901` / `E0901` | Kayıt defteri girdisi bulunmayan bir `@intrinsic("name")` başvurusunda.                |
| `intrinsic_arg_count`        | error      | `W0900` / `E0902` | Kayıtlı bir yerleşik işlev çağrı noktasında yanlış sayıda argüman verildiğinde.        |
| `intrinsic_arg_type`         | error      | `W0900` / `E0903` | Yanlış argüman türü — yerleşik işlev tür denetimi çağrı biçimini reddettiğinde.        |
| `intrinsic_protocol_bound`   | error      | `W0900` / `E0904` | Argüman türü yerleşik işlevin protokol sınırını geçemediğinde (ör. `+` için `Add`).    |
| `intrinsic_platform`         | error      | `W0900` / `E0905` | Yerleşik işlev geçerli hedef platformda kullanılabilir olmadığında.                     |
| `intrinsic_const_eval`       | error      | `W0900` / `E0906` | `@const` ile değerlendirilen yerleşik işlev çağrısı ıraksadığında veya türlenmiş hata ürettiğinde. |
| `intrinsic_deprecated`       | warn       | `W0902` / `E0900` | Kayıtlı ancak kullanımdan kaldırılmış bir yerleşik işleve başvurulduğunda; yerine geçecek olanı önerir. |
| `intrinsic_unstable`         | warn       | `W0903` / `E0900` | Kararsız bir yerleşik işleve başvurulduğunda; izin vermeye yükseltmek uyarıyı kapatır. |

### Aşamalı meta tanı iletileri {#staged-meta-diagnostics}

Aşama disiplini ihlal edildiğinde aşamalı meta değerlendiricisinden (`meta fn` /
`meta(N)` / `@const` / `@derive` / `@cfg`-zamanlı değerlendirme geçişleri)
tetiklenir.

| Kural                   | Varsayılan | Uyarı / Hata kodu | Tetiklendiği durumlar                                                                                                     |
|-------------------------|------------|-------------------|---------------------------------------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error      | `W1000` / `E1001` | Bir `meta` / `meta(N)` işlevindeki `quote { ... }` yanlış aşama için kod ürettiğinde (Aşama N, Aşama N−1 üretmelidir).    |
| `cross_stage_call`      | error      | `W1000` / `E1002` | Daha yüksek aşamalı `meta` işlevi, daha düşük aşamalı işlevi çağıran kod üretmek yerine onu doğrudan çağırdığında.        |
| `stage_overflow`        | error      | `W1000` / `E1003` | İşlev, `Verum.toml` içinde yapılandırılan `max_stage_level` değerini aşan bir aşama bildirdiğinde.                        |
| `cyclic_stage`          | error      | `W1000` / `E1004` | `meta` işlevleri arasındaki aşama çağrı grafı bir döngü içerdiğinde (derleme zamanında sonlanmazdı).                      |
| `invalid_stage_escape`  | error      | `W1000` / `E1005` | `$(stage N){ expr }` aşama kaçışı (veya `lift(expr)`) geçersiz ya da bağlı olmayan bir aşama belirttiğinde.               |
| `unused_stage`          | warn       | `W1001` / `E1000` | Bir `meta(N)` işlevi tanımlandığında ancak derleme sırasında hiç çağrılmadığında.                                         |
| `stage_downgrade`       | warn       | `W1002` / `E1000` | Bir `meta(N)` işlevi yalnızca Aşama N−2 veya daha düşük aşamalar için kod ürettiğinde ve daha düşük bir aşamaya indirilebildiğinde. |

### Stdlib API tehlikeleri {#stdlib-api-hazards}

| Kural             | Varsayılan | Uyarı / Hata kodu | Tetiklendiği durumlar                                                                                                     |
|-------------------|------------|-------------------|---------------------------------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn       | `W0505` / `E0500` | `Map.get_or(key, default)` veya `Maybe` dönüşü üzerinde örüntü eşleme önerilen deyimken `Map.get(key)` kullanıldığında.   |

## Kural önem derecesi nasıl denetlenir {#how-to-control-rule-severity}

Üç yol vardır, en inceden en kabaya doğru:

```toml
# 1. Kural başına, ada göre (en kesin)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Ön ayara göre
[lint]
extends = "strict"           # güvenlik/doğrulama uyarılarını hatalara yükseltir

# 3. Kategoriye göre — yukarıdaki ön ayar tablosu aracılığıyla örtük olarak.
```

Ayrıca doğrudan kaynak kodun içinde çağrı noktası denetimi — kebab-case kural
adları dize değişmezi olarak tırnak içine alınmalıdır (tırnak olmadan
`unused-import` çıkarma işlemi olarak ayrıştırılır). Çakışma durumunda en
özgül kaynak aralığı kazanır ve `@allow`, yapılandırma önem derecesi araması
çalışmadan önce eşleşen tanı iletilerini bastırır:

```verum
@allow("unused-import", reason = "derive makrosunun görebilmesi için gerekli")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* bu türü daha sıkı denetime geri dahil et */ };
```

`@allow` / `@deny` / `@warn` özniteliklerine geçirilen kural adı,
`verum lint --list-rules` çıktısında gösterilen kebab-case tanımlayıcıyla
aynıdır.

## Ayrıca bkz. {#see-also}

- **[Başvuru → Lint yapılandırması](/tr/docs/reference/lint-configuration)** — tam şema.
- **[Başvuru → CLI komutları → `verum lint`](/tr/docs/reference/cli-commands#verum-lint)** — bayraklar.
- **[Başvuru → Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.