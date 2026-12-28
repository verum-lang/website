---
sidebar_position: 6
title: "Kübik ve HoTT"
description: "Verum belgeleri: Kübik ve HoTT."
locale: "tr"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/tr/docs/verification/cubical-hott"
---

# Kübik Tür Kuramı ve HoTT {#cubical-type-theory-and-hott}

Verum'un tür sistemi bir **kübik** (cubical) parça içerir — yol türleri,
yüksek tümevarımlı türler ve işlemsel tekdeğerlilik (computational
univalence). Bu, yalın SMT'nin ifade edemediği eşitliksel akıl yürütmeye
olanak tanır.

:::caution{title="Yol işlemlerini çalıştırma"}

Bayt kodu yorumlayıcısı, dönüşlü (reflexive) bir yolu aralığın her iki uç
noktasında değerlendirir. Bir tam sayı noktası için bu işlev `54` döndürür.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Noktanın kendisi bir işlevse, yol uygulamasının sonucunu yorumlayıcıda
çağırmak `callable ownership requires a declared function carrier` hatasını
yükseltir. Yerel AOT alçaltmasında (`crates/verum_codegen/src/llvm/instruction.rs`),
`CubicalSubOpcode::PathRefl` doğrudan yerel IR'ye (`lower_value_identity`)
alçaltılırken, `CubicalSubOpcode::PathApp` çözülmemiş bağlama sembolleri yaymak
yerine LLVM alçaltması sırasında açıkça `LlvmLoweringError::unsupported` hatasıyla
başarısız olur.

Kaynak denetleyicisi, kapalı işlev (closure) gövdeleri dahil olmak üzere
`@builtin_*` ifadelerinin işlenenlerini inceler. Bir sonucun çağırandan
dışarı taşıyabileceği ödünç almaları izler. Örneğin, `@builtin_refl(&x)`
ifadesini yerel bir `x` değişkenine başvuru olarak döndürmek reddedilir.

Kaynak denetleyicisi yine de `HottPath<Int>(2, 5)` türündeki bir girdiyi
`HottPath<Int>(5, 2)` türündeki bir sonuç olarak kabul edebilir. Simetri
kanıtı, yolun tersine çevrilmesini gerektirir.
:::

`core.math.hott.happly<A: Copy, B>(f, g, p, x)` işlevi, iki işlev arasındaki
bir yolu alır ve `A` türünden bir `x` noktasında uygular. Yolun
değerlendirilmesi o noktayı yinelemeli olarak kullanabilir. `Copy` sınırı,
dışlayıcı (exclusive) bir başvurunun sonuçlar aracılığıyla çoğaltılmasını
önler.

`core.math.cubical.Square<A>` argümanları dört köşeyle başlar:
`a00, a01, a10, a11`. Üst kenar `a00`'dan `a01`'e, alt kenar `a10`'dan
`a11`'e, sol kenar `a00`'dan `a10`'a ve sağ kenar `a01`'den `a11`'e gider.
Kaynak denetleyicisi bu sınırda ters çevrilmiş bir kenarı kabul eder.

## Hızlı başlangıç {#quick-start}

`core.math.hott` modülünden `HottPath<T>(x, x)` türüne tanıklık eden bir
dönüşlülük yolu (`refl(x)`) oluşturun:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Neden kübik {#why-cubical}

Geleneksel eşitlik şunlardan biridir:
- **Önermesel (Propositional)**: `a == b` bir önermedir; kanıtlar ayrı bir
  evrende yaşar.
- **Tanımsal (Definitional)**: aynı normal biçime indirgeniyorlarsa `a ≡ b`;
  fazla kabadır.

**Yol eşitliği** daha iyidir: `HottPath<A>(a, b)`, `A` türünde `a`'dan
`b`'ye giden _sürekli bir yoldur_. Yollar bileşir, tersine çevrilir ve
değerleri taşır (transport) — ayrıca işlemseldirler, yani
`transport refl x` gerçekten `x` değerine indirgenir.

## Yol türleri {#path-types}

Standart kitaplığın `core/math/hott.vr` dosyası bu türü ve giriş / eleme
biçimlerini bildirir. Bunlar kanonik imzalardır — derleyici her
`@builtin_*` öğesini `verum_vbc::codegen::expressions::try_compile_builtin`
içindeki `@builtin_refl` / `@builtin_transport` / `@builtin_sym` /
`@builtin_trans` kolları aracılığıyla bir `CubicalExtended` VBC alt
işlemine bağlar.

```verum
// A türünde a'dan b'ye yol. Kavramsal olarak [0, 1] aralığından
// A'ya, p(i0) = a ve p(i1) = b olacak şekilde bir işlev.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Dönüşlülük (Reflexivity)
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Ters (simetri)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Birleştirme (geçişlilik)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Bir `@builtin_path` bildirimi bir taşıyıcı türü ve iki uç noktayı bağlar.
Her iki uç nokta türünün de bildirim modülünde o taşıyıcıya çözümlenmesi
gerekir. Saydam bir tür takma adı taşıyıcıyı adlandırabilir.

Her iki biçim de kendi kod üretimi kollarına ulaşır ve karşılık gelen
`CubicalExtended` alt işlemini yayar. Tür denetleyicisi `builtin_` ad
alanını kabul eder; alçaltma (lowering) seçilen işlemi korumak zorundadır.

## `I` aralığı {#the-interval-i}

`core.math.hott` iki kapalı uç noktayı sağlar: `i0` ve `i1`. Ters çevirme
(`rev`) bunları yer değiştirir. `meet` alt uç noktayı, `join` üst uç
noktayı seçer. Bu işlemlerin her biri `I` türünden koordinatlar alır.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` iki uç noktayı karşılaştırır ve `Bool` döndürür.

## Taşıma (Transport) {#transport}

Taşıma, bir değeri tür düzeyinde bir yol boyunca taşır:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Temel özellik: `transport(refl(A), x) ≡ x` tanımsal olarak indirgenir.
Dönüşlü olmayan bir yol boyunca taşıma, yolda kodlanan hesaplamayı
gerçekleştirir — tekdeğerlilik yolları için bu, denklik işlevidir.

## Yüksek tümevarımlı türler {#higher-inductive-types}

HIT'ler (yüksek tümevarımlı türler) yol oluşturuculara olanak tanır:

```verum
// Çember: bir nokta ve aşikâr olmayan bir döngü.
type Circle is
    | Base
    | Loop() = Base..Base;

// Aralık: iki uç nokta ve aralarında bir yol.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Önermesel budama: herhangi iki öğe yol-eşittir.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

Bir HIT üzerinde örüntü eşleme hem değer hem de yol oluşturucularını ele
almak zorundadır; derleyici tutarlılığı (coherence) denetler.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## İşlemsel tekdeğerlilik {#computational-univalence}

Tekdeğerlilik aksiyomu şöyle der: _tür denkliği tür eşitliğini gerektirir_.
Verum'un kübik normalleştiricisi bunu işlemsel olarak gerçekler.
`ua`, `core/math/hott.vr` içinde bir Verum aksiyomu olarak bildirilmiştir:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

`ua`, `core/math/hott.vr` içinde bir `@framework(...)` özniteliği olmadan
bildirildiğinden, (`@framework` ek açıklamalı bildirimleri listeleyen)
`verum audit --framework-axioms` tarafından raporlanmaz. Somut bir
denklikle `ua(e)` boyunca taşıma, kübik normalleştiricinin kurallarına
(`verum_smt/src/cubical_tactic.rs` içinde gerçeklenen kurallar) göre
indirgenir:

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

Adlandırılmış çekirdek, `crates/verum_kernel/src/support.rs::normalize_core`
içinde dönüşlülük üzerinde sıradan `Transport` ve dönüşlü `PathOver`
indirgemesini gerçekler. Bu kurallar tam Kan-liflilik (Kan-fibrancy)
yükümlülüklerini kurmaz.

Ham adlandırılmış `CoreTerm::HComp` ve `CoreTerm::Glue`,
`UnsupportedCubical` hatasıyla reddedilir. Sözdizimleri tanılama amacıyla
korunur; ancak ne türleme ne de normalleştirme değişken adlarını yüz
(face) kanıtı olarak yorumlar veya keyfî `CoreTerm::HComp` ya da
`CoreTerm::Glue` terimlerine genel kurallar atar. Dışa aktarılan soyut bir
kural şeması veya bir katalog girdisi, adlandırılmış çekirdek tarafından
kabul edildiğini kurmaz.

`crates/verum_kernel/src/cofibration.rs` içindeki yüz cebiri (face
algebra) kanonik sonlu birleşimler (`join`), kesişimler (`meet`),
gerektirme ve uç nokta kısıtlaması sağlar. Değişmez normal biçimleri
çelişkileri, yinelenen tümcecikleri ve soğurulan tümcecikleri kaldırır.
Doğrulama ayrıştırıcısı bu paylaşılan cebire ancak belirtilen tüm
boyutları — sadeleştirme sırasında görünümleri kaybolan boyutlar da dahil
olmak üzere — açık bir kapsama karşı denetledikten sonra alçaltır. Bu,
yüz formülünü denetler; kübik terimin geri kalan yükümlülüklerini çözmez.
Özellikle, `(i = 0) ∨ (i = 1)` aralığın tamamı değildir.

`crates/verum_kernel/src/interval.rs` ayrı bir De Morgan aralık cebiri
sağlar: uç noktalar, boyutlar, kesişim (`meet`), birleşim (`join`),
evirtim (involution) ve yerine koyma (substitution). Kanonik ifadeleri
`i ∧ ~i ≠ 0` ve `i ∨ ~i ≠ 1` ilişkilerini korur; aralıkları Boolean
değerler gibi ele almak kübik akıl yürütmeyi geçersiz kılar. Uç nokta
izdüşümü, bir aralık ifadesini paylaşılan yüz cebirine eşler.
`crates/verum_kernel/src/ctx.rs` içinde `Context::extend_dimension` ve
`Context::check_interval` ayrı bir boyut ad alanını denetler.
`Context::assume_face` kapsamlı yüz varsayımları ekler; `entails_face`
kapsamı denetler ve `intervals_equal` varsayımın her ayrılımı (disjunct)
altında aralık eşitliğini denetler. Serbest boyutlar tam De Morgan
yapılarını korur: yalnızca uç noktalarındaki uyum yeterli değildir.
Kapsam hataları çelişkili varsayımlar altında bile reddedilir. Yüzler
üzerindeki genel aralık yerine koyması, uç nokta izdüşümü ile yer
değiştirir (commutes).

Ham `CoreTerm::Glue` teriminden ayrı olarak,
`crates/verum_kernel/src/total_glue.rs` sınırlı `Pi`/`Sigma`/`Path`
parçası üzerinde (girdi başına en fazla 256 AST düğümü ve 16 iç içe
geçme derinliği, boş aksiyom kayıt defteri ve eşleşen kapalı evren
düzeyleri) **türetilmiş sıkı-Glue (strict-Glue) kuralları** sağlar:

- **Tam yüz (`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce`,
  çelişkisiz bir `Context` içinde gerektirilmiş bir yüz üzerinde sıkı bir
  izomorfizmi (`f : T → A`, `g : A → T`, tanımsal kesit, geri çekme ve
  üçgen tutarlılığı) denetler; `TotalGlue::unglue` ve
  `GlueIndex::unglue_function` işlemlerinin sıradan `Pi`/`Sigma`/`Path`
  hükümleri aracılığıyla yeniden oynatıldığı denetlenmiş bir `Sigma`-grafı
  tanığı döndürür. `GlueIndex::unglue_from_equivalence`, `T → A` dönüşümünü
  türetmeden önce özelleşmiş bir `GlueEquivalence` yapısının her alanını
  (`forward`, `backward`, `fwd`, `bwd` ve iç içe `GlueHalfAdjoint` `proof`
  alanı) sıkı tanımsal yollara karşı doğrular.
- **Sonlu kısmi örtü (`GlueCover` / `PartialGlue`):** `GlueCover::introduce`,
  kapsamlı bir yüzü örten sonlu bir duvarlar sistemine sahip (toplamda en
  fazla 8 tümcecik ve tümcecik başına 16 sabit) bir genel taşıyıcı ve tabanı
  denetler; boş olmayan her duvar kesişimi boyunca lifler, her iki eşleme
  ve noktalar üzerinde tam duvar kapsamını ve ikili örtüşme uyumunu
  doğrular ve yeniden oynatılabilir `GlueAgreement` yollarıyla genel
  izdüşüm (`project`), tek duvar kısıtlaması (`restrict`), aralık yeniden
  indislemesi (`reindex`), parametre soyutlaması (`unglue_function`) ve
  terim örneklemesini (`instantiate`) destekler.

Aralık ifadeleri, lifli (fibrant) bir evrendeki sıradan terimler değildir.
Bu türetilmiş sıkı-Glue kuralları yalnızca sınırlı `Pi`/`Sigma`/`Path`
parçasındaki sıkı izomorfizmleri kapsar; genel kübik yol bağlayıcıları,
genel `HComp` Kan bileşimi, keyfî bağımlı denklikler veya ham
`CoreTerm::Glue` ve VBC çalışma zamanı değerleri için türleme ve indirgeme
kuralları sağlamaz.

Adlandırılmış `Transport(p, x)` terimi `p : Path(Type(u), A, B)` ve
`x : A` gerektirir ve `B` türünde bir terim döndürür. Yalnızca `p`,
`Refl(A)` biçimine normalleştiğinde `x` değerine indirgenir. Nötr yollar
açık kalır. `i1`, `true` veya `1` gibi yerel adlar hiçbir işlemsel yetki
taşımaz. Serileştirilmiş adlandırılmış terim, `path` ve `value` alanlarıyla
birlikte `Transport` etiketini kullanır; düzenlilik (regularity) argümanı
içeren eski `Transp` yükleri reddedilir.

Bu işlem genelleştirilmiş kübik `transp` işlemini gerçeklemez. Söz konusu
işlem, [Cubical Agda taşıma kurallarında](https://agda.readthedocs.io/en/latest/language/cubical.html#transport)
açıklandığı gibi belirtilen yüz üzerinde türlenmiş bir aralık ve sabitlik
hükmü gerektirir. Adlandırılmış çekirdek bu hükmü sağlamaz. Dönüşlülük
kuralı sıradan özdeşlik elemesine aittir ve Cubical Agda'nın tanımsal
eşitliği olarak sunulmamalıdır.

`PathOver(M, p, x, y)` için adlandırılmış çekirdek `p : Path(B, a, b)`
kanıtını, `M : B → U` ailesini ve `x : M(a)` ile `y : M(b)` uç noktalarını
gerektirir. Bir yol-türü ek açıklaması yol kanıtının yerine geçemez.
`PathOver(M, Refl(a), x, y)` homojen `Path(M(a), x, y)` yoluna indirgenir.
Aksi durumda nötr olan bir döngünün çakışan uç noktaları bu indirgemeye
yetki vermez. Bu, [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf)
çalışmasında açıklanan bağımlı yolların dönüşlü durumudur. Yüksek
tümevarımlı eleme, yol-tutarlılığı kanıtı denetlenene kadar reddedilmeye
devam eder; bkz. [mevcut sınırlamalar](/tr/docs/architecture/verification-pipeline#current-limitations).

## Cubical Agda envanteri {#cubical-agda-inventory}

Dışa aktarılan `verification/external/agda/KernelSoundness.agda` dosyası
sözdizimini açıklar ve desteklenen kural adları ile eksiklikleri listeler.
Agda'nın kübik kipi bu bildirimleri denetleyebilir. Yapıt, Verum'un
denetleyicisi için taşıma, bileşim veya yapıştırma (gluing) türetimi
içermez. Yerel denetleyici, sınır kanıtının gerekli olacağı yerlerde
`HComp` ve `Glue` terimlerini reddeder. CLI yeniden oynatımı Lean, Coq
ve Isabelle çalıştırır. [Dış kanıtlayıcı doğrulaması](/tr/docs/architecture/external-prover-verification)

Uygulama alanları:
- **Bölüm türleri (Quotient types)**: `Q = A / R` yapısını bir HIT olarak
  ifade edin, evrensel özelliği kanıtlayın ve işlemsel olarak kullanın.
- **Etki kodlamaları (Effect encodings)**: program parçaları arasındaki
  denklikler olarak serbest monadlar ve etki işleyicileri.
- **Matematiği biçimselleştirme**: "denk" ile "eşit" kavramlarının
  ayrışmaması gereken gruplar, halkalar, kategoriler.

## Kanıt silme {#proof-erasure}

Kübik mekanizma VBC kod üretimi sırasında (`verum_compiler::phases::proof_erasure`)
**silinir**. Yollar, taşımalar ve HIT yol durumları özdeşlik / doğrudan
geçiş işlemlerine derlenir. Kodunuz tam hızda çalışır; türler derleme
zamanı bir aracıdır.

## `Equiv<A, B>` {#equiv}

Bir denklik, iki yönlü bir ters ve tam HoTT tutarlılık paketiyle
eşleştirilmiş `A → B` işlevidir. Standart kitaplığın `core/math/hott.vr`
dosyası türü şu şekilde bildirir:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

Kayıt dört ayrı saf işlev değeri saklar. `core.math.hott` içinde
`(e.forward)(a)`, `e.forward` alanında saklanan işlevi `a` değerine uygular.
İçe aktaran bir modül bu özel alanları okuyamaz. `proof` alanı yarı-ters
tanığı olan `IsEquiv<A, B>` değerini taşır.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* HoTT coherence — the two ways of showing
                   f(g(f(a))) = f(a) agree */
};
```

`core.math.hott` içindeki oluşturma, dört işlevin tümünü ve kanıt kaydını
sağlar. Alan türleri, dört işlevin bağımsız olarak sağlanmasına izin verir.

## Kübik için taktikler {#tactics-for-cubical}

Dilbilgisi, `tactic_name` üretiminde kübiğe özgü üç taktik sunar:
`cubical`, `category_simp` ve `category_law`; ayrıca iniş doğrulayıcısı
`descent_check` bulunur.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical`, `CubicalNorm` üzerinde `lhs == rhs` eşitliklerini normalleştiren
kübik normalleştiriciye (`verum_smt::cubical_tactic`) dağıtılır — bu da yol
indirgemeyi (yukarıdaki sekiz kural) ve `refl` / `ua(e)` / `sym(ua(e))` boyunca
taşıma normalleştirmesini kapsar. Genel HIT yol-durumu tutarlılık denetimi ve
`Glue` / `Unglue` indirgemeleri `verum_smt::cubical_tactic` içinde
gerçeklenmemiştir (sıkı türetilmiş Glue kuralları ayrı olarak
`verum_kernel::total_glue` içinde yer alır).

Yönlendirme için `verum_smt/src/cubical_tactic.rs` dosyasına bakın.

## Sınırlamalar {#limitations}

- Kübik parçada **karar verilebilir eşitlik** evrensel değildir; bazı yol
  hedefleri `by auto` değil kanıt terimleri gerektirir.
- **HIT örüntü eşleme**, yol oluşturucular üzerindeki dallar için tutarlılık
  kanıtları gerektirir — yükümlülük sözdizimsel olduğunda derleyici bunları
  üretir, aksi durumda kullanıcıdan ister.
- **Başarım**: yoğun biçimde bölüm-türlü kodlarda kübik indirgeme derleme
  zamanında maliyetli olabilir. Önbellekleme bunu hafifletir.
- **Dağıtılan standart kitaplık yüzeyi `Unit` bildirir.** Yukarıdaki
  bildirimleri kendiniz yazdığınızda çalışırlar — `@builtin_refl`
  oluşturucusuyla yerel bir `type MyPath<A>(a, b) is @builtin_path;`
  derlenir ve çalışır. ARŞİVLENMİŞ olanları çağırmak çalışmaz:
  `mount core.math.hott.{refl}; let x: Int = refl(7);` ifadesi
  `expected 'Int', found 'Unit'` yanıtını verir; yani arşiv `refl`'in
  bildirilen dönüş türünü korumamıştır. Bu sayfadaki diğer her şey —
  aksiyom, normalleştirici, alt işlemler — mevcuttur ve denetlenmiştir.

## Ne zaman kullanılır {#when-to-use}

- Cebirsel yapıları (gruplar, monoidler, halkalar) biçimselleştirirken.
- Gerçekten hesaplama yapması gereken bölüm türlerinde.
- Yeniden yazma kuralları olarak kullanmak istediğiniz etki / program
  denkliklerinde.
- Araştırma — alanınızdaki HoTT uygulamaları.

Çoğu Verum kodu için — CRUD, protokoller, sistem mantığı — iyileştirme
ve bağımlı türler yeterlidir. Gereksinim duyduğunuzda kübik oradadır.

## Ayrıca bkz. {#see-also}

- **[Bağımlı türler](/tr/docs/language/dependent-types)** — yüzey düzeyinde
  Σ, Π, yollar; dilin geri kalanıyla nasıl iç içe geçtikleri.
- **[Kanıtlar](/tr/docs/verification/proofs)** — taktik DSL'si ve her
  kübik kanıt terimini yeniden denetlemede çekirdeğin rolü.
- **[Çerçeve aksiyomları](/tr/docs/verification/framework-axioms)** —
  makineleştirilmesi kapsam dışında olan dış HoTT-yakını sonuçları
  (Lurie HTT ∞-toposları, Baez–Dolan tutarlılığı, Schreiber DCCT
  süper-uyumu) aksiyom olarak koyma.
- **[Mimari → SMT tümleştirmesi](/tr/docs/architecture/smt-integration)**
  — kübik taktik dağıtımı.
- **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
  — desteklenen yol kuralları ve yerel kanıt kabulünün sınırları.
