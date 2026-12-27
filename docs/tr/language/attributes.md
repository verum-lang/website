---
sidebar_position: 18
title: Öznitelikler
description: "Verum’da derleme zamanı @name açıklamaları: türetmeler, bellek yerleşimi, doğrulama, FFI, optimizasyon, testler ve koşullu derleme."
locale: "tr"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/tr/docs/language/attributes"
---

# Öznitelikler {#attributes}

Öznitelikler (`@name` veya `@name(args)` biçiminde yazılır), hemen ardından
gelen bildirime, bloğa, alana, varyanta, eşleme koluna veya döngüye eklenen
derleme zamanı açıklamalarıdır. Protokol türetmeyi, bellek yerleşimini,
doğrulama stratejisini, FFI bağlantısını, optimizasyon ipuçlarını, testleri ve
koşullu derlemeyi denetlerler.

Bu sayfa kullanım kılavuzudur. Öznitelik başına tam tablo ve doğrulama kodları
için bkz. **[Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry)**.

## Hızlı Başlangıç {#quick-start}

Tek bir çalıştırılabilir dosyada bir tür ve yardımcı işlev üzerinde `@derive(Clone, PartialEq, Eq)`, `@repr(C)` ve `@inline(always)` özniteliklerini birleştirin:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Sözdizimi {#syntax}

```verum
@derive(Clone, PartialEq)                  // bir tür üzerinde
@verify(thorough)                          // bir işlev üzerinde
@cfg(feature = "gpu")                      // herhangi bir öğe veya blok üzerinde
@test                                      // bir birim testi işaretler
public fn api_entry() { ... }
```

Biçimler:

- `@name` — yalın öznitelik.
- `@name(arg1, arg2)` — konumsal argümanlar.
- `@name(key = value)` veya `@name(key: value)` — adlandırılmış argümanlar
  (yeni kodda `=` tercih edilir; dilbilgisi hem `=` hem de `:` kabul eder).

Öznitelikler her zaman **izleyen** öğeye bağlanır. Modül düzeyindeki öznitelikler
(`@profile(systems)`, `@no_implicit_prelude` veya `@cfg(...)` gibi) doğrudan
`module` başlığının üzerine yerleştirilir. Verum `@` önekini tutarlı olarak
kullanır ve köşeli parantezli öznitelik sözdizimine sahip değildir.

## Yaygın öznitelik aileleri {#common-attribute-families}

### Türetmeler — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

Sıradan kaynak derleme yolunda derleyici şunları genişletir:

- Adlandırmalı kayıt türleri ve toplam türleri için `Clone` (`Copy` alanlarda
  isteğe bağlı `@clone(copy)` ile), `PartialEq`, `Eq` ve `Hash`.
- Boş olmayan proje kayıtları için `Ord` ve `Default` (`PartialOrd`, `Ord` için
  standart kütüphane genel uygulaması tarafından otomatik olarak sağlanır).

`@derive(...)` içinde desteklenmeyen bir protokol istemek `W0507` uyarısını
yayınlar; o protokolü `implement Proto for T { ... }` ile açıkça uygulayın.
Bkz. **[Türetilmiş protokol uygulamaları](/tr/docs/language/meta/derives)**.

### Yerleşim — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // C uyumlu yerleşim
@repr(transparent) type Wrapper is (Int);                   // iç türle özdeş yerleşim
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // 16 bayt hizalamayı zorla
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // alanlar arası dolguyu kaldır

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` **yalnızca türler üzerinde** geçerlidir (asla işlevler üzerinde
değil). `@bitfield`, `@repr` veya `@packed` ile birleştirilemez.

### Doğrulama — `@verify` {#verification-verify}

```verum
@verify(runtime)           // yalnızca çalışma zamanı doğrulamaları
@verify(static)            // static tür düzeyi ve CBGR denetimleri
@verify(formal)            // tam SMT doğrulaması (önerilen üretim varsayılanı)
@verify(fast)              // kısa zaman aşımı; zor hedeflerden vazgeçebilir
@verify(proof)             // kullanıcı tarafından sağlanan taktik kanıtı, çekirdekte yeniden denetlenir
@verify(thorough)          // genişletilmiş zaman aşımı + sonlanma denetimleriyle portföy yarışı
@verify(reliable)          // thorough + çift çözücü oybirliği anlaşması
@verify(certified)         // reliable + çekirdekte yeniden denetlenmiş dışa aktarılabilir kanıt sertifikası
@verify(synthesize)        // belirtimden bir terim sentezle
@verify(complexity_typed)  // sınırlı aritmetik polinom zamanlı doğrulama
@verify(coherent_static)   // statik işlemsel-tutarlılık denetimleri
@verify(coherent_runtime)  // coherent_static + çalışma zamanı izleyicisi yayımı
@verify(coherent)          // tam iki yönlü statik + çalışma zamanı tutarlılık doğrulaması
```

Strateji **ne tür bir güvence** istediğinizi denetler; çözücü alt sistemi ise
yetenek yönlendiricisi aracılığıyla yükümlülüğü **hangi arka ucun** yerine
getireceğini seçer.

**Strateji anlambilimi:**

| Strateji | SMT? | Zaman aşımı çarpanı | Çapraz doğrulama | Sert. dışa aktarma | Ne zaman kullanılır |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | uygl. değil | — | — | geliştirme / hata ayıklama, çalışma zamanı maliyetini kabul et |
| `static` | — | uygl. değil | — | — | yalnızca yapısal / CBGR denetimleri |
| `formal` | ✓ | 1× | — | — | iyileştirme yükümlülükleri için varsayılan |
| `proof` | ✓ / taktik | 1× | çekirdek-yeniden-denetim | — | kullanıcı tarafından sağlanan taktik kanıtları |
| `fast` | ✓ | 0.3× | — | — | IDE / yazarken, kısmi kapsamı kabul et |
| `thorough` | ✓ | 2× | portföy | — | sürüm derlemeleri, zorunlu değişmezler ve sonlanma |
| `reliable` | ✓ | 2× | çift çözücü anlaşması | — | çözücü anlaşması gerektiren yüksek güvenceli kod |
| `certified` | ✓ | 3× | portföy + çekirdek-yeniden-oynatma | ✓ | dışa aktarılabilir kanıt sertifikaları dağıtırken |
| `synthesize` | ✓ | 5× | — | — | işlev gövdelerini belirtimlerden türet |
| `complexity_typed` | ✓ | sınırlı | — | — | sınırlı aritmetik polinom zamanlı parçalar |
| `coherent_static` | ✓ | 1× | — | — | derleme zamanı işlemsel-tutarlılık denetimleri |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` artı çalışma zamanı izleyicisi yayımı |
| `coherent` | ✓ | 2× | iki yönlü | — | tam statik + çalışma zamanı tutarlılık doğrulaması |

Çözücü tarafındaki ayarlar (zaman aşımları, bellek sınırları, niceleyici
stratejisi, önbellekleme) `verum.toml` içinde `[verify.solver]` altında yer alır
— bkz. **[doğrulama → çözücü ayarı](/tr/docs/verification/solver-tuning)** ve
**[doğrulama → SMT yönlendirme](/tr/docs/verification/smt-routing)**.

**Öncelik sırası** (en yüksek → en düşük):

1. CLI bayrağı (`verum verify --mode thorough` veya `-m thorough`).
2. `--verify-profile <name>` ayarlanmışsa `[verify.profiles.<name>]`.
3. Öğe üzerindeki `@verify(<strategy>)` özniteliği.
4. Üst düzey `[verify].default_strategy`.
5. Yerleşik varsayılan (`formal`).

:::note{title="Modül başına bildirim geçersiz kılmaları"}
`[verify.modules."<path>"]`, `verum.toml` bildirim ayrıştırıcısı tarafından
ileriye dönük ayrılmış bir bölüm olarak kabul edilir; ancak modül başına
dağıtım henüz doğrulama hattına bağlanmamıştır. Etkin geçersiz kılmalar için
öğe düzeyinde `@verify(...)` özniteliklerini veya `--verify-profile` ile
adlandırılmış `[verify.profiles.<name>]` profillerini kullanın.
:::

`@verify` tekrarlanamaz (bir öğe üzerinde iki kez üst üste konursa `W0403`).
Geri dönüş stratejilerini tek bir öznitelikte zincirleyin
(`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... biçimsel kanıt gövdesi ...
}
```

Proje çapında geri dönüş doğrulaması `verum.toml` içinde
`[verify].default_strategy` (doğrulama hattı için) ve
`[profile.<name>].verification` (derleme profilleri için) aracılığıyla
yapılandırılır:

```toml
[verify]
default_strategy = "formal"       # 13 dilbilgisi stratejisinden herhangi biri

[profile.release]
verification = "certified"        # herhangi bir strateji veya "none" (küçük harf, alt çizgisiz)
```

| Ayar | Varsayılan | Kabul edilen değerler |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | 13 dilbilgisi stratejisinden herhangi biri (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` veya küçük harfle serileştirilmiş herhangi bir doğrulama düzeyi (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Determinizm — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // deterministik olmayan çağrılarda uyar (varsayılan)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // deterministik olmayan çağrılarda hata ver
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp`, işlevi bit düzeyinde yeniden üretilebilir kayan nokta
anlambilimine kilitleyen **taşıyıcı bir FP-determinizm sözleşmesidir**:

1. **Yuvarlama kipi** — en yakın çift sayıya yuvarlama; gövde bir
   `with_rounding(...)` kapsamı açamaz.
2. **FMA birleştirmesi yok** — kod üretimi, yerel FMA'ya sahip donanımlarda
   bile ayrı `mul` + `add` yönergeleri üretir.
3. **Matematik kütüphanesi kısıtlaması** — aşkın çağrılar kurallı
   [`core.math.ieee754_deterministic`](/tr/docs/stdlib/math) alt kümesiyle
   sınırlıdır. Platform `libm` işlevlerine yapılan çağrılar işaretlenir.

Bu özellik yayılır: deterministik-fp olmayan bir çağrılanı çağırmak
`@deterministic_fp` altında uyarı, `@deterministic_fp(strict)` altında ise
kesin hata üretir.

#### Bu neden `pure fn`’den ayrıdır {#why-this-is-separate-from-pure-fn}

`pure fn` (ve `@pure` takma adı) derleme zamanı `Pure` hesaplama özelliğini
bildirir (yan etki yok, sıfır çalışma zamanı maliyeti). FP-determinizmi
bağımsız bir eksendir: bir işlev saf (pure) olup donanıma bağımlı olabilir
(FMA veya platform `libm` kullanarak) ya da saf olmayıp FP-deterministik
olabilir (kayan nokta işlemlerini deterministik alt kümeyle sınırlandırırken
günlük kaydı tutarak).

| Yol | Öneri |
|---|---|
| Uzlaşı blok karması / durum kökü hesaplaması | `@deterministic_fp(strict)` |
| Holon yoğunluk matrislerinde CPTP / Lindblad adımı | `@deterministic_fp(strict)` |
| STARK / Halo2 iz polinomu üretimi | `@deterministic_fp(strict)` |
| Yeniden üretilebilir derlemeli sayısal çekirdek | `@deterministic_fp(strict)` |
| Performans odaklı UI çizimi, benzetim sıcak döngüleri | açıklamasız bırakın (FMA + yerel matematik serbest) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Optimizasyon — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize`, döngüler veya işlevler üzerinde `@vectorize`, `@vectorize(force)`
  veya `@vectorize(width: N)` kabul eder.
- `@unroll(N)` ve `@unroll(full)` **döngülere** uygulanır (`@no_unroll` döngü
  açmayı devre dışı bırakır).
- Çakışan çiftler (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) `W0402`
  yayınlar.

### Test — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Koşullu derleme — `@cfg` {#conditional-compilation-cfg}

Bir bildirim üzerinde üst üste konulan koşulların tümü sağlanmalıdır. Bir toplam
durumu (sum case) üzerindeki koşul o durumun var olup olmadığını denetler.
Adlandırılmış bir yük alanı üzerindeki koşul ise yapıcılar ve desenler için
kullanılabilen alanları denetler.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

macOS üzerinde `Data` tek alana sahiptir ve `Darwin` kullanılabilir. Windows
üzerinde `Data` ayrıca `extra` alanına sahiptir ve AArch64 üzerinde `ArmWindows`
kullanılabilir.

`@cfg` bildirimlerle sınırlı değildir. Aynı zamanda bir **deyimler bloğunu**,
bir **`implement` bloğu içindeki bir yöntemi** geçitler (gate) ve bir **`Bool`
değeri** olarak okunabilir:

```verum
fn tune() {
    // Deyim bloğu: dışlanan bloklar derlenmez VE tür denetiminden
    // geçirilmez; bu nedenle yalnızca o platforma özgü adlara başvurabilirler.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Değer konumu: yüklemin kendi doğruluk değeri.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Geçitlenmiş bir blok bir **deyimdir** ve değer üretmez; bu nedenle `@cfg`
blokları zinciri bir işlevin kuyruk ifadesi (tail expression) olamaz:

```verum
// YANLIŞ — gövde iki deyimden oluşur, bu yüzden `pick` Unit döndürür:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Açık `return` deyimleri kullanın (listelenmeyen platformlar için bir geri dönüş
kuyruk ifadesiyle birlikte) veya kollar değer olduğunda yüklemi bir `if`
ifadesine yükseltin:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

`implement` blokları içinde platform başına yöntem tanımlarını doğrudan
geçitleyin:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Dışlanan bir gövde tür denetiminden önce düşürülür; bu nedenle hedefine özgü
içe aktarmaları ve içsel işlevleri (intrinsics) kullanabilir. Yalnızca
geçitlenmiş bir bloğun gereksinim duyduğu tüm içe aktarmalar eşleşen `@cfg(...)`
özniteliğini taşımalıdır.

### Serileştirme yardımcıları {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Doğrulama {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Belgelendirme {#documentation}

`///` yorumları `@doc("...")` biçimine açılır. Programlı olarak belge üretirken
`@doc("...")` özniteliğini açıkça ekleyin.

### Program çıkarımı {#program-extraction}

```verum
// Yapıcı bir kanıtı çalıştırılabilir kod olarak çıkar (varsayılan Verum hedefi).
@extract
public fn double(n: Int) -> Int { n + n }

// Lean 4'e çıkar.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Kanıt denetimli yüzey imzasını kaybetmeden doğrulanmış bir
// belirtimi çalışma zamanı içsel işlevine bağla.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Bkz. **[Doğrulama → Program çıkarımı](/tr/docs/verification/program-extraction)**
ve **[Başvuru → Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry#program-extraction)**.

## Öznitelik hedefleri {#attribute-targets}

Kayıtlı her öznitelik hangi AST hedeflerini açıklayabileceğini belirtir
(işlevler, türler, alanlar, varyantlar, `implement` blokları, protokoller,
modüller, döngüler, deyimler, ifadeler, parametreler veya statikler).

Derleyici hedef kurallarını doğrudan uygular:

- `@repr(...)` özniteliğini bir işleve uygulamak `verum check`, `verum verify`
  ve `verum run` genelinde **koşulsuz olarak reddedilir**:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Diğer hedef uyuşmazlıkları `W0401` (`@name is not valid on <target>`),
  bilinmeyen öznitelik adları `W0400` (veya katı doğrulama kipinde `W0402`),
  çakışmalar `W0402` ve tekrarlanamayan öznitelik kopyaları `W0403` yayınlar.

Her özniteliğin izin verilen hedefleri için bkz.
**[Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry)**.

## Özel öznitelikler {#custom-attributes}

Derleme zamanı işleyicileri, standart meta bağlamları (`AstAccess`, `TypeInfo`,
`CompileDiag`, `Hygiene`) kullanılarak `meta fn` bildirimleri olarak yazılır
ve `@derive_macro("Name")`, `@tagged_literal("tag")` veya
`@interpolation_handler("name")` ile kaydedilir. Danışma amaçlı öznitelikler
ayrıca doğrudan `core.meta.attribute.Attribute` üzerinden de incelenebilir.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Derleme zamanında `content` değerini doğrula ve `quote { ... }` ile belirteç üret.
    quote { Bytes.from_hex($content) }
}
```

Tam kayıt ve genişletme modeli için bkz.
**[Metaprogramlama](/tr/docs/language/meta/overview)** ve
**[Dört makro türü](/tr/docs/language/meta/macro-kinds)**.

## Üst üste yığma {#stacking}

Birden fazla öznitelik bir bildirim üzerinde yukarıdan aşağıya yığılır:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Derleyici, yığındaki her özniteliği hedef öğeye karşı doğrular ve çakışmalar
ile tekrarlanamayan kopyalar için denetim yapar.
