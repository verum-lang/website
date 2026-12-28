---
sidebar_position: 4
title: "Öznitelik Kayıt Defteri"
description: "Verum bildirim özniteliklerinin, geçerli hedeflerin, argümanların ve doğrulama kurallarının eksiksiz referansı."
locale: "tr"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/tr/docs/reference/attribute-registry"
---

# Öznitelik Kayıt Defteri {#attribute-registry}

Amacına göre düzenlenmiş tüm standart bildirim öznitelikleri. Her tablo
özniteliğin yazılışını, geçerli hedeflerini ve anlambilimini listeler.

Bildirim öznitelikleri ayrıştırıcının öznitelik doğrulayıcısı
(`crates/verum_fast_parser/src/attr_validation.rs`) ve standart öznitelik kayıt
defteri (`crates/verum_types/src/attr/standard.rs`) tarafından doğrulanır.
`standard.rs` içindeki her öznitelik, derleyici tarafından tüketilen belirtim
öznitelikleri ve `@builtin_*` ön eki ile birlikte `attr_validation.rs`
tarafından tanınır.

:::caution{title="Öznitelik doğrulama kodları ve kayıt dışı adlar"}

Ayrıştırıcı doğrulayıcısı bildirim öznitelikleri üzerinde dört tanılama kodu üretir:

| Kod | Anlam |
|-----|-------|
| `W0400` | Bilinmeyen öznitelik (varsayılan kipte etkisiz bir uyarı olarak kabul edilir). |
| `W0401` | Desteklenmeyen bir hedefe yerleştirilmiş geçerli öznitelik (örneğin bir alan üzerinde `@inline` veya bir işlev üzerinde `@value`). |
| `W0402` | Tek bir öğe üzerinde çakışan öznitelik çifti (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) veya katı kipte (`allow_unknown = false`) reddedilen bilinmeyen öznitelik. |
| `W0403` | Yinelenebilir olmayan özniteliğin tekrarı (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

Buna ek olarak, bir işlev üzerindeki `@repr` özniteliği, ardışık düzen hedef
doğrulaması sırasında
(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
`phase_type_check` içinden çağrılır)
koşulsuz olarak derleme hatası biçiminde reddedilir.

**Şu anda kayıt dışı olan öznitelikler (`W0400` üretir):** aşağıdaki adlar
tasarım düzeyinde veya desteklenmeyen ek açıklamalar olarak belgelenmiştir ve
`attr_validation.rs` içinde **kayıtlı değildir**:

- `@cap` — yerleşik bir yetkilendirme ek açıklaması olarak desteklenmez (bkz.
  [yetkinlikler](/tr/docs/stdlib/security/capabilities)).
- `@fuzz` — VCS fuzz donanımı ek açıklaması (derleyicinin öznitelik tablosunda yoktur).
- `@requires_runtime` — kayıt dışı çalışma zamanı özelliği bağımlılık işaretçisi (uygulanmamıştır; kaynak kodda `W0400` üretir).
- `@tactic` — kanıt taktikleri bir öznitelik yerine taktik sözdizimiyle bildirilir.
- `@vbc_direct_lowering` — dahili indirgeme işaretçisi, kayıtlı bir kaynak özniteliği değildir.

**Verum adlandırma kuralları:** Verum makroları `meta fn`,
`meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")` ve
`@interpolation_handler("name")` ile bildirir — bunların tümü kayıtlıdır. Kurallı
yazılışlar olarak `@noreturn`, `@offset(N)` ve `@ignore` kullanın.

:::

## Hızlı başlangıç {#quick-start}

Öznitelik kayıt defteri tarafından denetlenen bir kayıt ve yardımcı işlev
üzerinde `@derive(Clone, PartialEq, Eq)`, `@repr(C)` ve `@inline(always)`
özniteliklerini birleştirin:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Türetme {#derive}

| Öznitelik | Hedef | Sonuç |
| --- | --- | --- |
| `@derive(Clone)` | Adlandırılmış değer türü | Bileşenlerinin bildirilen işlemlerini kullanarak değeri yeniden oluşturur. |
| `@clone(copy)` | `Clone` türeten bir türün adlandırılmış alanı | Saklanan değeri birebir kopyalar. Taşıyıcısı üzerinde `Copy` gerektirir ve alanın bildirilen iyileştirmesini korur. |
| `@derive(PartialEq)` | Adlandırılmış değer türü | Alan uygulamalarını kullanarak yapısal bir karşılaştırma üretir. |
| `@derive(Eq)` | Adlandırılmış değer türü | Yapısal karşılaştırma üretir ve bileşenleri üzerinde `Eq` gerektirir. |
| `@derive(Hash)` | Adlandırılmış değer türü | Alanları ve toplam türleri için etkin ayrıştırıcıyı özetler (hash). |
| `@derive(Ord)` | Boş olmayan proje kaydı | Sözlüksel (lexicographic) karşılaştırma üretir. Standart kitaplık, `Ord` için kapsayıcı (blanket) uygulaması aracılığıyla `PartialOrd` sağlar. |
| `@derive(Default)` | Boş olmayan proje kaydı | Kaydı, alan türlerinin varsayılan değerlerinden oluşturur. |

Bir projede desteklenmeyen bir türetme `W0507` üretir. `Copy`, serileştirme,
görüntüleme veya oluşturucu (builder) gerektiren bir tür, araç tarafından
kayıtlı bir türetme üreteciyle oluşturulmadığı sürece ilgili sözleşmenin açık
bir uygulamasına ihtiyaç duyar. Bkz.
[türetilmiş protokol uygulamaları](/tr/docs/language/meta/derives).

## Bellek Düzeni {#layout}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@repr(C)` | type | C uyumlu düzen, alan yeniden sıralaması yok |
| `@repr(transparent)` | type (tek alan) | iç alanla birebir aynı düzen |
| `@repr(align(N))` | type | hizalamayı `N` bayta zorlar |
| `@repr(packed)` | type | alanlar arasında dolgu (padding) yok |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | sum type | ayrıştırıcı (discriminant) genişliğini seçer (işaretli `Int8`..`Int64`, `Byte`, `USize`/`ISize` ve `u8`..`u64` gibi küçük harfli takma adlar da kabul edilir) |
| `@align(N)` | type, field | hizalamayı `N` bayta zorlar |
| `@packed` | type | alanlar arasındaki dolguyu kaldırır (`@bitfield` ile çakışır) |
| `@bitfield` | type | sıkıştırılmış bit alanı kapsayıcısı bildirir (`@repr` ve `@packed` ile çakışır) |
| `@bits(N)` | field | bir `@bitfield` türündeki alan için `N` bit genişliğini belirtir |
| `@offset(N)` | field | seyrek bir `@bitfield` düzeninde açık `N` bit konumunu belirtir |
| `@endian(big \| little \| native)` | type, field | çok baytlı bit alanları ve serileştirme için bayt sırasını belirtir |
| `@register_block` | type | bellek eşlemeli donanım yazmaç bloğunu işaretler |
| `@used` | static, const | sembolün ölü kod elemesini önler |

[Tür düzeni sorgusu](/tr/docs/language/type-properties), tek bir işaretsiz
8, 16 veya 32 bit gösterim için her varyantında veri bulunan bir toplam
türünün boyutunu ve hizalamasını türetebilir. İlk alan bir sonraki sekiz baytlık
sınırda başlar.

## Doğrulama {#verification}

`@verify` özniteliği **anlamsal bir strateji** alır — altta yatan çözücü
(tekli bağdaştırıcı, portföy, …) yetkinlik yönlendiricisi (capability router)
tarafından seçilen bir uygulama ayrıntısıdır. Stratejiler kesinlikle monoton bir
ν-ordinal merdiveni üzerinde düzenlenmiştir; tam merdiven ve işlemsel
anlambilimi için bkz.
**[doğrulama → kademeli doğrulama](../verification/gradual-verification.md)**.

Dilbilgisi tarafından kabul edilen tam küme:

| Öznitelik | Hedefler | ν-ordinal | Anlambilim |
|-----------|----------|:---------:|------------|
| `@verify(runtime)` | fn, type | 0 | yalnızca çalışma zamanı doğrulama denetimi; biçimsel kanıt yok |
| `@verify(static)` | fn, type | 1 | yalnızca statik tür düzeyi doğrulama |
| `@verify(fast)` | fn, type | 2 | hızlı doğrulama için eniyile (azaltılmış zaman aşımına sahip yetkinlik yönlendiricisi); zor hedeflerde tamlıktan ödün verebilir |
| `@verify(complexity_typed)` | fn, type | < ω (n) | sınırlı aritmetik doğrulama (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); polinom zamanlı; CI bütçesi ≤ 30 s. Kripto protokolleri, gerçek zamanlı ve gömülü sistemler için kullanın |
| `@verify(formal)` | fn, type | ω | varsayılan stratejiyle tam SMT doğrulaması (önerilen üretim varsayılanı) |
| `@verify(proof)` | fn, type | ω + 1 | kullanıcı tarafından sağlanan taktik bloğu; çekirdek yeniden denetler. SMT'ye baskın gelir ve tümevarımı kabul eder. Teoremler / temel yardımcı teoremler için kullanın |
| `@verify(thorough)` | fn, type | ω · 2 | azami tamlık; uzatılmış zaman aşımıyla portföy yarışı; zorunlu `decreases` / `invariant` / `frame` |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + çapraz çözücü uzlaşması: iki bağımsız çözücü bağdaştırıcısının ikisi de UNSAT döndürmelidir; herhangi bir uyuşmazlık → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + sertifika somutlaştırma, çekirdek yeniden denetimi, çok biçimli dışa aktarım — `.verum-cert` dışa aktarımı için gereklidir (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | zayıf işlemsel tutarlılık — α-sertifikası + sembolik ε-iddiası; `\|P\|·\|φ\|` içinde polinom; CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | hibrit işlemsel tutarlılık — α-sertifikası + çalışma zamanı ε-izleyicisi; iz sınırlı; CI ≤ 5 dk |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | katı işlemsel tutarlılık — α/ε çift yönlü denetim; tekil üstel; CI ≤ 30 dk. Tam işlemsel tutarlılık gerektiren kritik güvenlik kodları için kullanın |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | sentez kipi — belirtimi denetlemek yerine karşılayan bir terim üretir; yetkinlik yönlendiricisi sentez yetenekli bir bağdaştırıcıya (SyGuS tabanlı) yönlendirir |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | bir ifadeyi harici bir çerçeveden ödünç alınmış güvenilir bir aksiyom olarak işaretler. `verum audit --framework-axioms` ile yüzeye çıkarılır. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | çerçeveler arası çeviri köprüsü atfı. |

Bir doğrulama *geri dönüş zinciri* (fallback chain) ifade etmek için birden
fazla strateji zincirlenebilir (`@verify([proof, static, runtime])`) — ilk
başarılı olan strateji kazanır; sonraki stratejiler önceki stratejilerin
gideremediği yükümlülükler için güvenlik ağı görevi görür. Zincirler soldan en
güvenilire doğru yazılır; çekirdek tarafındaki strateji merdiveni kesin
monotonluğu zorunlu kılar, bu nedenle `@verify([runtime, proof])` hatalı
biçimlendirilmiş bir zincir olarak reddedilir.

## Güvenlik {#safety}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@trusted` | fn | güvensiz işlemlere rağmen işlevi doğrulanmış-güvenli olarak işaretler (denetim izi tutulur) |
| `@unsafe_fn` | fn | işlevi güvensiz bir bağlam gerektirir biçiminde işaretler |
| `@must_use` / `@must_use("msg")` | fn, type | dönüş değeri kullanılmazsa uyarı verir |
| `@must_consume` | type | `type linear` için takma ad — değer tam olarak bir kez tüketilmelidir |
| `@must_handle` | type | çağıranların işlemesi gereken hata/sonuç türü |
| `@noescape` | param | yönetilen bir parametre ödünç alımını eşzamanlı çağrıyla sınırlar |
| `@unreachable` | match arm, expr | bu kod yolunun erişilemez olduğunu belgeler |
| `@pure` | fn | yan etki olmadığını ileri süren öznitelik takma adı (`pure fn` niteleyicisini tercih edin) |
| `@deterministic_fp` | fn | bit düzeyinde yeniden üretilebilir kayan nokta anlambilimi. Yuvarlama kipini en yakın çifte yuvarlamaya kilitler; FMA daraltmasını yasaklar; libm çağrılarını `core.math.ieee754_deterministic` ile sınırlar. Varsayılan olarak deterministik olmayan çağrılanlarda uyarı verir. |
| `@deterministic_fp(strict)` | fn | katı kip: deterministik olmayan kayan noktalı bir çağrılana yapılan herhangi bir çağrı uyarı yerine derleme zamanı hatasıdır. |
| `@constant_time` | fn | kriptografik kod yolunu sabit zamanlı olarak işaretler |

Not: saf işlev durumu, `@pure` yerine kurallı olarak işlev imzasındaki
**`pure fn`** anahtar sözcük niteleyicisini kullanır (`verum_types::computational_properties`
tarafından derleme zamanında sıfır çalışma zamanı ek yüküyle izlenir). Bkz.
**[dil → öznitelikler](/tr/docs/language/attributes)**.

## Program çıkarımı {#program-extraction}

`@extract*` öznitelikleri yapılandırmacı kanıtları ve teoremleri `verum extract`
tarafından yapılacak **program çıkarımı** için işaretler: üretilen dosya,
seçilen hedef dilde işlevin *hesaplamalı içeriğini* içerir. Bu, harici bir
kanıtlayıcı tarafından yeniden denetlenmek üzere *kanıt sertifikaları* üreten
`verum export` komutundan farklıdır.

### Argüman dilbilgisi {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

`realize=` anahtar sözcüklü argümanı gövde sentezi yolunu kısa devre yapar —
üretici, adlandırılmış yerel işleve yetki devreden ince bir sarmalayıcı üretir.
Bu, çıkarılan iskeleyi elle yazılmış bir çalışma zamanı ilkeline (kripto
saplaması, içsel sarmalayıcı, yabancı sistem çağrısı) bağlarken doğrulanmış
yüzey imzasını korur.

### Öznitelik tablosu {#attribute-table}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@extract` | fn, theorem, lemma, corollary | varsayılan hedefte (`verum`) çalıştırılabilir bir program olarak çıkarır. |
| `@extract(<target>)` | aynı | `verum` \| `ocaml` \| `lean` \| `coq` hedeflerine çıkarır. |
| `@extract(realize="fn")` | aynı | sentezlemek yerine doğrulanmış yüzeyi yerel `fn` işlevine bağlar. Varsayılan hedef = `verum`. |
| `@extract(<target>, realize="fn")` | aynı | açık hedef + yerel bağlama birleşimi. |
| `@extract_witness` | theorem | yapılandırmacı bir varoluş kanıtından yalnızca varoluşsal tanığı üretir; kanıt yükümlülüğü Verum doğrulama merdiveninde giderilir, yeniden üretilmez. |
| `@extract_witness(<target>)` | theorem | açık hedefle aynı işlem. |
| `@extract_witness(realize="fn")` | theorem | yerel bir işleve tanık bağlama. |
| `@extract_witness(<target>, realize="fn")` | theorem | tam birleşim. |
| `@extract_contract` | iyileştirme türündeki fn | çıkarılan kodda iyileştirmeyi çalışma zamanı sözleşme denetimi olarak korur. |
| `@extract_contract(<target>)` | aynı | açık hedefle. |
| `@extract_contract(realize="fn")` | aynı | yerel bir ilkele bağlı sözleşme sarmalayıcısı. |
| `@extract_contract(<target>, realize="fn")` | aynı | tam birleşim. |

Tek bir bildirim birden fazla `@extract*` özniteliği taşıyabilir — her biri
kendi hedefinin dizininde ayrı bir dosya üretir.

### Çıktı yolları {#output-paths}

`verum extract`, her (bildirim, hedef) çifti için bir dosya yazar:

| Hedef | Yol | Yeniden denetleyen |
|-------|-----|--------------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Üst dizini `verum extract --output <dir>` ile geçersiz kılabilirsiniz.

### Örnekler {#examples}

```verum
// Varsayılan Verum çıkarımı — `verum check` ile yeniden denetlenebilir.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Tam gövdeyle OCaml çıkarımı.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Yalnızca tanık çıkarımı (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// FFI sınırı boyunca sözleşme koruyan çıkarım.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Doğrulanmış bir belirtimi çalışma zamanı içsel sarmalayıcısına bağla.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq hedefi + yerel bağlama birleşimi.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Tek bir doğrulanmış tanımın çok hedefli dağıtımı.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Kapsam matrisi, denetim izi, yaygın tuzaklar ve derleme ardışık düzeni
entegrasyonu için tam kılavuza bakın:
**[Doğrulama → Program çıkarımı](/tr/docs/verification/program-extraction)**.

Proje genelindeki varsayılanlar ve modül başına geçersiz kılmalar `verum.toml`
dosyasının `[verify]` bölümünde yer alır — bkz.
**[referans → verum.toml](/tr/docs/reference/verum-toml#verify-formal-verification)**.

## FFI ve platform {#ffi-and-platform}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@extern("C")` | fn, extern block | C bağlaması (linkage) |
| `@extern("C", calling_convention = "X")` | fn | çağrı kuralını geçersiz kılar |
| `@export` / `@export("C")` | fn | FFI için sembolü dışa aktarır |
| `@import(from = "lib", name = "sym")` | fn | harici sembolü içe aktarır |
| `@link(name = "lib", kind = static \| dylib)` | module | harici bir kitaplığı bağlar |
| `@calling_convention(C \| stdcall \| ...)` | fn | işlev çağrı kuralını belirtir |
| `@no_mangle` | fn, static | bağlama için sembol adını korur |
| `@link_name("name")` | fn | bağlayıcı sembol adını geçersiz kılar |
| `@link_section("name")` | fn | sembolü adlandırılmış bir ELF / Mach-O / PE bölümüne yerleştirir |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | sınırda sahiplik aktarımı |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | sınır boyunca ödünç alınmış veya paylaşılan sahiplik |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (varsayılan; Windows dışı sistemlerde yok sayılır) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (konsol penceresi yok; Windows dışı sistemlerde yok sayılır) |

## Hedef, dağıtım ve eşzamanlılık {#target-dispatch-and-concurrency}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@device(cpu)` | fn | CPU üzerinde çalıştırır (varsayılan) |
| `@device(gpu)` | fn | GPU indirgemesi üzerinden yönlendirir |
| `@kernel` | fn | çekirdek başlatma anlambilimine sahip bir GPU çekirdeği olarak işaretler |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | otomatik türev almayı etkinleştirir (deneysel) |
| `@thread_local` | static, const | iş parçacığı başına depolama |
| `@lock_level(level = N)` | type | kilitlenmeyi (deadlock) önlemek için kilit sıralama düzeyini bildirir |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | çalışma zamanı kilitlenme algılamasını etkinleştirir |
| `@naked` | fn | işlev prolog ve epilogunu atlar (yalnızca assembly trambolinleri) |
| `@interrupt` | fn | bir kesme işleyicisini işaretler |
| `@intrinsic("name")` | fn | bildirimi derleyici tarafından sağlanan bir VBC içseline bağlar |

## Eniyileme {#optimisation}

### Satır içi yerleştirme {#inlining}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@inline` | fn | satır içi yerleştirmeyi önerir (derleyici karar verir — `@inline(suggest)` ile eşdeğerdir) |
| `@inline(always)` | fn | her çağrı noktasında satır içi yerleştirmeyi zorlar |
| `@inline(never)` | fn | satır içi yerleştirmeyi yasaklar (soğuk hata yolları için) |
| `@inline(release)` | fn | yalnızca sürüm derlemelerinde satır içi yerleştirir; hata ayıklama derlemelerinde `suggest` olarak değerlendirilir |
| `@hot` | fn | sıcak yol olarak işaretler; eniyileme / yerleşimi bu yönde eğilimler (`@cold` ile çakışır) |
| `@cold` | fn | soğuk yol olarak işaretler; uzağa eğilimler (`@hot` ve `@inline` ile çakışır) |
| `@likely` | expr, match arm | dal tahmini ipucu — alınması olası (`@unlikely` ile çakışır) |
| `@unlikely` | expr, match arm | dal tahmini ipucu — alınması olası değil (`@likely` ile çakışır) |

### Döngüler ve vektörleştirme {#loops-vectorisation}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@unroll(N)` | loop | döngüyü `N` yineleme açar (`@no_unroll` ile çakışır) |
| `@unroll(full)` | loop | döngüyü tamamen açar |
| `@no_unroll` | loop | döngü açmayı önler (`@unroll` ile çakışır) |
| `@vectorize` | loop, fn | otomatik vektörleştirmeyi etkinleştirir (varsayılan — `@vectorize(auto)` ile eşdeğerdir) |
| `@vectorize(force)` | loop, fn | vektörleştirmeyi zorlar; döngü vektörleştirilemiyorsa tanılama üretir |
| `@vectorize(width: N)` | loop, fn | isteğe bağlı SIMD genişlik ipucu (ör. 4, 8, 16); kipe dikey (ortogonal) |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | `@vectorize` için SIMD vektörleştirme takma adı |
| `@no_vectorize` | loop, fn | vektörleştirmeyi tamamen devre dışı bırakır (`@vectorize` ile çakışır) |
| `@no_alias` | loop, fn, param | işaretçilerin örtüşmediğini (alias) ileri sürer |
| `@ivdep` | loop | yinelemeler arası veri bağımlılığı olmadığını ileri sürer |
| `@parallel` | loop | paralel döngü yürütmesi için işaretler |
| `@reduce(op)` | loop | bir indirgeme işleci bildirir (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or` veya karşılık gelen işleç belirteçleri) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | önbellek ön getirme ipucu; `locality` 0–3 arasındadır (0 = akış; 3 = yüksek zamansal yerellik) |
| `@assume(expr)` | stmt, expr | bir eniyileme varsayımı yüklemi sağlar |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | düzen / ön getirme eniyilemeleri için erişim örüntüsü bildirir |

### Kod üretimi {#code-generation}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | eniyileme düzeyini geçersiz kılar |
| `@multiversion` | fn | CPU özellik dağıtımı için birden fazla sürüm üretir |
| `@cpu_dispatch(features)` | fn | hedef özellik başına dağıtım tablosu |
| `@target_cpu("name")` | fn, module | belirli bir CPU'yu hedefler (ör. `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | belirli CPU özelliklerini etkinleştirir veya devre dışı bırakır |
| `@black_box` | expr | bir kıyaslama değeri üzerinden sabit katlamayı önleyen eniyileme bariyeri |
| `@optimize_barrier` | stmt | bir deyim boyunca derleyici yeniden sıralamasını önler |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | derleme zamanı değerlendirmesini / katlamayı / yaymayı zorlar |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | bit düzeyinde yeniden üretilebilir kayan nokta anlambilimi — bkz. [Güvenlik](#safety) |

### LTO ve bağlama {#lto-linkage}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@no_lto` | fn, module | bağlantı zamanı eniyilemesinden (LTO) hariç tutar |
| `@lto(always)` | fn, module | hata ayıklama derlemelerinde bile LTO'yu zorlar |
| `@lto(thin)` | fn, module | bu birim için Thin LTO kullanır |
| `@visibility(hidden \| default \| protected)` | fn | sembol görünürlüğü |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | ince taneli bağlama (`weak` / `linkonce*` / `common` yinelenenleri birleştirir) |
| `@weak` | fn | `@linkage(weak)` için kısaltma |
| `@noreturn` | fn | işlev asla dönmez (panikler, durdurur veya sonsuz döngüye girer) |
| `@section("name")` | fn | sembolü adlandırılmış bir bağlayıcı bölümüne yerleştirir |

### PGO (profil rehberli eniyileme) ve modül denetimi {#pgo-profile-guided-optimisation-and-module-control}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@profile(application \| systems \| research)` | module | modülün dil profilini bildirir |
| `@feature(enable: ["..."])` | module | modül için isteğe bağlı dil özelliklerini etkinleştirir |
| `@no_implicit_prelude` | module | örtük başlangıç (prelude) içe aktarmalarını devre dışı bırakır |
| `@frequency(N)` | fn | PGO verisi olmadığında elle sağlanan saniyedeki beklenen çağrı sayısı |
| `@branch_probability(P)` | expr, match arm | elle sağlanan dal alınma olasılığı (`0.0`–`1.0`) |

### Katman disiplini {#tier-discipline}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | işlev Katman 0 VBC yorumlayıcısında çalışamaz; `--tier=interpret` ona ulaşan çağrıları reddeder |
| `@vbc_direct_lowering` | fn (intrinsic) | kayıt dışı dahili işaretçi (kullanıcıya dönük bir öznitelik değildir; kaynak kodda `W0400` üretir) |
| `@requires_runtime` | fn | kayıt dışı işaretçi (uygulanmamıştır; kaynak kodda `W0400` üretir) |

## Sınama {#testing}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@test` | fn (argümansız) | birim testi olarak kaydeder; yalnızca ve yalnızca paniklemeden dönerse geçer |
| `@property` | fn (türlü parametreler) | özellik tabanlı test — donanım rastgele girdiler besler (varsayılan 256) ve başarısızlıkta küçültür (shrink). Bkz. **[Araçlar → Özellik tabanlı sınama](/tr/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | özellik başına yineleme sayısını geçersiz kılar (pozitif tam sayı). |
| `@property(seed = 0x…)` | fn | CI veya yeniden üretim için tek bir deterministik tohum (seed) sabitler. |
| `@test_case(args…)` | fn (konumsal parametreler) | bir testi parametrelendirir. Özniteliği yinelemek `Int`, `Bool`, `Text` ve `Float` değişmezlerini kabul eden ayrı test durumlarına genişler. |
| `@ignore` / `@ignore("reason")` | fn | normal çalıştırmalarda atlar; `--include-ignored` veya `--ignored` ile yeniden etkinleştirilir. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | test yalnızca paniklerse geçer (isteğe bağlı olarak ileti alt dizgisiyle eşleşir). |
| `@bench` / `@bench(group)` | fn | kıyaslama olarak kaydeder — bkz. **[Araçlar → Kıyaslama](/tr/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | VCS fuzz donanımı işaretçisi (ayrıştırıcı doğrulayıcısında kayıtlı değildir; `W0400` üretir). |

## Koşullu derleme {#conditional-compilation}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@cfg(feature = "X")` | any | `X` özelliği etkinse dahil eder |
| `@cfg(target_os = "X")` | any | hedef işletim sistemi koruması (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | any | hedef mimari koruması (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | any | hata ayıklama veya test derlemesi koruması |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | any | mantıksal yüklem birleştiricileri |

## Parametreler, serileştirme ve doğrulama {#parameters-serialization-and-validation}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@unused` | param, field, item | kullanılmayan uyarılarını susturur |
| `@must_use` | fn, type | sonuç göz ardı edilirse uyarı verir |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | doğrulama kısıtları |
| `@range(min = X, max = Y)` | field | sayısal aralık kısıtı |
| `@length(min = N, max = N, exact = N)` | field | metin veya koleksiyon uzunluk kısıtı |
| `@pattern("regex")` | field | düzenli ifade kısıtı |
| `@custom(validator_path)` | type, field | özel doğrulayıcı işlevi |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | serileştirmeyi özelleştirir |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | seri çözmeyi özelleştirir |
| `@skip_serialize` | field | alanı serileştirmeden hariç tutar |
| `@skip_deserialize` | field | alanı seri çözmeden hariç tutar |
| `@rename(name = "...")` | field, variant | alternatif serileştirilmiş ad |
| `@flatten` | field | serileştirme sırasında iç içe alanları düzleştirir |
| `@default` / `@default(expr)` | field, variant | seri çözme sırasında eksik olduğunda varsayılan değer |
| `@flag("-x")` / `@positional` | field | `ShellRender` komut satırı argümanı işaretçileri |

## Meta-sistem kaydı {#meta-system-registration}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@derive_macro("Name")` | `meta fn` | özel bir türetme makrosu işleyicisi kaydeder |
| `@tagged_literal("tag")` | `meta fn` | derleme zamanı etiketli değişmez işleyicisi (`tag#"..."`) kaydeder |
| `@interpolation_handler("name")` | `meta fn` | güvenli bir dizgi enterpolasyonu işleyicisi (`name"..."`) kaydeder |
| `@const_eval` | fn | derleme zamanı değerlendirmesini zorlar |
| `@llvm_only` | fn | VBC yorumlayıcısında çalışamaz |

## Belgeleme {#documentation}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@doc("...")` | any (yinelenebilir) | belgeleme yorumu (`///` sözdizimi `@doc`'a indirgenir) |
| `@deprecated(since = "...", use = "...", reason = "...")` | any | öğeyi kullanımdan kaldırılmış olarak işaretler |
| `@experimental` | any | API'yi deneysel / kararsız olarak işaretler |
| `@todo` / `@todo("...")` | any (yinelenebilir) | tamamlanmamış uygulamayı işaretler |

## Protokoller ve çeşitli {#protocols-and-miscellaneous}

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@std` / `@std(Group)` | fn | otomatik standart bağlam sağlama |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | protokol uygulaması özelleştirmesi |
| `@marker` | protocol | protokolü işaretçi protokol (yöntemsiz) olarak işaretler |
| `@auto` | protocol | nitelikli türler için protokolü otomatik uygular |
| `@sealed` | protocol, type | harici uygulamaları veya uzantıları önler |
| `@prototype` | fn, module | hızlı prototipleme için gevşetilmiş tür çıkarımını etkinleştirir |
| `@internal` | any | yalnızca dahili (üretilen belgelerden hariç tutulur) |
| `@universe_poly` | fn, type | bildirimi evren-çokbiçimli (universe-polymorphic) olarak işaretler |
| `@sync_cleanup` | type | eşzamanlı temizleme anlambilimi |
| `@cap(name = "X", domain = "Y")` | fn | yerleşik bir yetkilendirme ek açıklaması olarak kayıt dışı / desteklenmez; bkz. [yetkinlik sınırlamaları](/tr/docs/stdlib/security/capabilities). |

## Lint bastırma / yükseltme {#lint-suppression-promotion}

`verum lint` için kaynak içi önem düzeyi geçersiz kılmaları. İlk argüman
kural adıdır (`[lint.severity]` anahtarlarıyla eşleşir); `reason = "..."`
isteğe bağlıdır ve önerilir.

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@allow("rule", reason = "...")` | any (yinelenebilir) | öğenin kapsamı içinde adlandırılan kuralın tanılamalarını bastırır |
| `@deny("rule")` | any (yinelenebilir) | öğenin kapsamı içinde adlandırılan kuralı **error** düzeyine zorlar |
| `@warn("rule")` | any (yinelenebilir) | adlandırılan kuralı **warning** düzeyine zorlar |

Örnekler:

```verum
@allow("redundant-refinement", reason = "belgeleme için korundu")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

Çakışma durumunda en özgül (en küçük kaynak aralığına sahip) bastırma kazanır;
kaynak içi öznitelikler her zaman `[lint.severity]` ve CLI bayraklarına baskın
gelir. Bkz.
**[Referans → Lint yapılandırması → öncelik yığını](/tr/docs/reference/lint-configuration#precedence-stack)**.

## Diakrisis danışma öznitelikleri {#diakrisis-advisory-attributes}

Bu öznitelikler işlevlere, teoremlere ve türlere Diakrisis temel eksenleri
boyunca ek açıklama ekler. Bunlar *danışma* (advisory) niteliklidir —
derleyici bunları sabit kodlanmış dağıtım olmadan kabul eder ve anlamsal
ayrıştırma `core/meta/diakrisis_attrs.vr` içinde yer alır; böylece alt akış
araçları (denetim, IDE, doğrulama merdivenleri) bunları inceleyebilir.

Buradaki `@effect(<kind>)` özniteliğinin bir Diakrisis danışma sınıflandırıcısı
olduğunu unutmayın — Verum'un çıkarılan **hesaplama özelliklerinden**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) ve çalışma zamanı
**bağlamlarından** (`using [...]`) ayrıdır.

| Öznitelik | Hedefler | Anlambilim |
|-----------|----------|------------|
| `@effect(<kind>)` | fn, theorem | Diakrisis danışma sınıflandırıcısı. Türler: `pure` \| `io` \| `state` \| `async` \| `exception` (takma ad `exn`) \| `nondet` (takma ad `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | (∞,∞)-kategorik düzey: tam sayı \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-sabit nokta koordinatı + sonlu derinlik yaklaşım bütçesi. |
| `@ludic_design` | type, value | bir değeri ludik tasarım (tembel değerlendirilen kanıt ağacı) olarak işaretler. |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | kesme eleme (cut-elimination) adım sınırı (varsayılan 1000). |

Örnekler:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Danışma özniteliklerini okuma {#reading-advisory-attributes}

Adı ve kaynak aralığını `Attribute.name()` ve `Attribute.span()` aracılığıyla
okuyun. `first_arg()` ve `get_arg(index)` argümanları kaynak sırasıyla ödünç
alır. Eksik bir argüman, negatif bir dizin veya sonun ötesindeki bir dizin
`Maybe.None` döndürür. `AttributeArg.is_named()` adlandırılmış argümanları
konumsal olanlardan ayırır. `has_name(name)`, `as_ident()`, `as_string()` ve
`as_int()` argümanın adını ve değer türünü denetler.

`get_named_arg(name)` eşleşen ilk argümanı ödünç alır. `named_args()` ve
`positional_args()` yinelenenler dahil kaynak sırasını korur.
`as_key_values()` sahip olunan adları ve ödünç alınan değerleri döndürür;
`into_key_values()` sahip olunan anahtar-değer çiftleri üretmek için özniteliği
tüketir. Her ikisi de yinelenen adları korur ve konumsal girdileri atlar.

`as_ident_list()`, dizgi değişmezlerini ve sayıları atlayarak konumsal ve
adlandırılmış argümanlardan tanımlayıcı değerlerini kaynak sırasıyla kopyalar.

`core.meta.diakrisis_attrs` içindeki danışma ayrıştırıcıları
(`parse_effect_attr`, `parse_infinity_category`, `parse_autopoietic`,
`parse_ludic_design`, `parse_cut_elimination`) sağlanan kaynak aralığını korur.
Örneğin, `parse_effect_attr` işlevine geçirilen `ExN` tanımlayıcısı
`DiakrisisEffectKind.Exception` üretirken, aynı yazılışa sahip bir dizgi
değişmezi `Maybe.None` üretir. Doğrulanmış değerleri `kind()`, `level()`,
`epsilon()` ve `depth()` veya `bound()` ile okuyun.

## Özel öznitelikler {#custom-attributes}

Kullanıcı tanımlı derleme zamanı işleyicileri `meta fn` ile yazılır ve
`@derive_macro("Name")`, `@tagged_literal("tag")` veya
`@interpolation_handler("name")` ile kaydedilir (bkz.
**[Dil → metaprogramlama](/tr/docs/language/meta/overview)**). Danışma
sınıflandırıcıları da tıpkı `core.meta.diakrisis_attrs` gibi
`core.meta.attribute` kullanılarak doğrudan `Attribute` değerlerinden
ayrıştırılabilir.

## Ayrıca bkz. {#see-also}

- **[Dil → öznitelikler](/tr/docs/language/attributes)** — kullanım düzeyi
  kılavuzu.
- **[Dil → metaprogramlama](/tr/docs/language/meta/overview)** —
  meta işlevler ve işleyiciler yazma.
- **[Referans → meta işlevler](/tr/docs/reference/meta-functions)** —
  ifade konumundaki `@name(...)` işlevleri.
- **[Referans → dilbilgisi](/tr/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  öznitelik dilbilgisi üretimleri.
