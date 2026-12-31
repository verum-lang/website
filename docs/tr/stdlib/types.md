---
sidebar_position: 46
title: "core.types — gelişmiş tür sistemi temel birimleri"
description: "Polimorfik kind'lar, nicel tür kuramı (QTT) ve iki düzeyli tür kuramı (2LTT) — doğrulama katmanının ve yüksek dereceli kütüphanelerin üzerine kurulduğu araştırma düzeyindeki sözcük dağarcığı."
status: partial
status_detail: "core-tests/types/poly_kinds yorumlayıcı altında tamamlanmıştır; core-tests/types/qtt ve core-tests/types/two_level ise QTT ve 2LTT veri yüzeyleri üzerinde kısmi yorumlayıcı kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/tr/docs/stdlib/types"
---

# `core.types` — gelişmiş tür sistemi temel birimleri {#core-types-advanced-type-system-primitives}

Bu modül, derleyicinin gelişmiş tür sistemi mekanizmasının kullanıcıya
dönük yüzüdür. Üç ortogonal sözcük dağarcığı sunar:

| Alt modül | Kuram | Birincil atıf |
|-----------|-------|---------------|
| `core.types.poly_kinds` | Polimorfik kind'lar + kind birleştirme | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Nicel tür kuramı (kaynak-duyarlı) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | İki düzeyli tür kuramı (aşama ayrımı) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` ayrıca her üç alt modüldeki seçkin ana türleri ve işlevleri
üst düzeyde yeniden dışa aktarır (böylece `mount core.types.{Kind,
Quantity, Layer};` doğrudan çalışır) ve derleyici tarafından enjekte
edilen kısa biçimli ilkel takma adları (`U8`, `I32`, `F64`, …) birlikte
sunar.

Uygulama kodunun çoğu bu modüllere hiç dokunmaz — bunlar biçimsel
doğrulama eklentilerinin, kaynak-duyarlı kütüphanelerin ve aşamalı
değerlendirme makro yazarlarının konuştuğu sözcük dağarcığıdır. Diğer
herkes `Maybe`, `Result`, `List`, `Iterator`, `Heap` ve `Shared`
türlerinin ergonomik yüzeyi zaten sağladığı bir üst katmanda,
`core.base.*` içinde kalır.

## Bir tür kuramı alt modülü seçme {#choosing-a-type-theory-submodule}

| Gereksinim | Kullanılacak | Birincil yüzey |
| --- | --- | --- |
| Yüksek mertebeli protokol çıkarımı ve kind birleştirme (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Derleme zamanı kaynak çokluğu, doğrusal sızıntı ve takma ad denetimleri | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Kübik/HoTT fibrant türleri ile katı UIP / `@meta` aşamaları arasında aşama ayrımı | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Günlük uygulama veri yapıları ve sahiplik | [`core.base`](/tr/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Çekirdek tarafından doğrulanmış kanıt sertifikaları ve kübik HoTT yapıları | [`core.proof`](/tr/docs/stdlib/proof), [`core.math`](/tr/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Hızlı başlangıç {#quick-start}

Doğrudan `core.types.qtt` kullanarak kaynak çokluğu kurallarını denetleyin:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Derleyici ile ilişkisi {#relationship-to-the-compiler}

`core.types.*` içindeki her alt modül, `verum_types` içindeki ilgili
derleyici modülünün **kaynak düzeyindeki aynasıdır**; kullanıcı alanı
araçlarının (makro kütüphaneleri, türlenmiş DSL'ler, kanıt iskeleleri)
derleyicinin uyguladığı bire bir aynı cebirlerle akıl yürütebilmesi için
API-paralel tutulur:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (tür denetimi sırasında│
│                          │      │   kind çıkarımı)         │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (aşama ayrımı)          │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — polimorfik kind'lar {#core-types-polykinds-polymorphic-kinds}

Kind düzeyinde Hindley-Milner: kind değişkenleri, üç kind kurucusu
(`Type`, `Constraint`, `→`) ve occurs-check içeren Robinson birinci
dereceden kind birleştirme (unification). Kullanıcı tarafından bildirilen
jenerik türler, protokoller ve yüksek mertebeli parametreler için kind
çıkarımı yapan `verum_types::poly_kinds` modülünü yansıtır.

### Yüzey {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // protokol kısıtı kind'ı
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, niceleyici uygulanabilir

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind`; `Clone`, `PartialEq`, `Eq`, `Display` ve `Debug` gerçekler.
`KindError`; `PartialEq`, `Eq`, `Display` ve `Debug` gerçekler.

### Birleştirme {#unification}

Tam Robinson tarzı birinci dereceden birleştirici bu modülde gelir ve
`Result<KindSubst, KindError>` döndürür — `a ≡ b` eşitliğini sağlayan en
genel ikameyi taşıyan `Result.Ok(subst)` veya yapılandırılmış bir
`KindError` (`Mismatch` ya da `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

Occurs-check, aksi hâlde sonsuz bir kind'a genişleyecek olan `α ~ * → α`
gibi döngüleri eler. `kind_apply` bir kind üzerinde yürüyerek `s` içinde
bulunan her `KVar` düğümünü ikame eder (ikame normal biçimdeyse
eşgüçlüdür / idempotent) ve `kind_compose(s1, s2)` bileşimi `s2 ∘ s1`
hesaplar (önce `s1`, ardından `s2` uygulanır).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Kolaylık yardımcıları {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — her yaprak `KType` / `KConstraint` biçimindedir; hiçbir
  yerde `KVar` yoktur. Çıkarım tamamlandıktan sonraki üretim biçimidir.
- `kind_arity` — sağ omurgadaki `KArrow` düzeylerinin sayısı. `Type`
  0 argümanlılığa (arity); `Type → Type → Type` 2 argümanlılığa sahiptir.
- `apply_args` — ok omurgası boyunca bir argüman kind'ları listesini
  zincirleme birleştirerek `Result.Ok(KindApplication { result, bindings })`
  veya `Result.Err(KindError.OverApplication { .. })` / bir birleştirme
  hatası döndürür.
- `free_vars` — `k` içindeki her serbest `KVar` adının yinelenmeyen
  `Set<Text>` kümesini toplar.

### Tipik tüketiciler {#typical-consumers}

- **Yüksek mertebeli protokoller**: `type Functor is protocol { type F<_>; … };`
  — `F<_>` tür parametresi `* → *` kind'ında çıkarılır.
- Tür kurucuları üzerindeki **protokol hiyerarşileri**: örneğin
  `Applicative<M<_>>` protokolünü genişleten `Monad<M<_>>`, her iki `M`
  parametresinin de `* → *` kind'ında olmasını gerektirir.
- **Heterojen kapsayıcılar**: `HList` / `HMap`, eleman-kind listesini kind
  düzeyinde kodlar ve kapsayıcı elemanları üzerinden eşleme yaptığında
  eleman başına kind'ları `* → *` ile birleştirir.

## `core.types.qtt` — nicel tür kuramı {#core-types-qtt-quantitative-type-theory}

Her bağlama (binding) bir *nicelik (quantity)* taşır — sınırlı afin
sayımlar `AtMost { n }` ile genişletilmiş `{0, 1, ω}` kaynak yarı halkasının
(semiring) bir elemanı (silinmiş / doğrusal / kısıtsız / en fazla `n`).
Tür sistemi bu sayımları derleme zamanında zorunlu kılarak *kaynak
sızıntılarını* (sıfır kez kullanılan doğrusal bağlama) ve *takma ad
ihlallerini* (iki kez kullanılan doğrusal bağlama) önler.

### Yüzey {#surface-1}

```verum
public type Quantity is
    | Zero                            // silinmiş (yalnızca derleme zamanı)
    | One                             // çalışma zamanında tam olarak bir kez
    | Many                            // kısıtsız yeniden kullanım
    | AtMost { public n: Int{>= 0} }; // afin (en fazla n kullanım)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Sıralı bileşim (`let`-sıralaması boyunca kullanımların toplamı).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Çarpımsal bileşim (λ-bağlayıcıları altında ölçekleme).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Alt-nicelik sıralaması: Zero ≤ One ≤ AtMost(n) ≤ Many (n >= 1 için).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

Cebir:

| İşlem | Birim | Yutan | Not |
|-------|-------|-------|-----|
| `add_quantity` | `Zero` | `Many` | sıralı `let`-akışı (`QTT_SATURATION` noktasında doyar) |
| `mul_quantity` | `One` | `Zero` / `Many` | λ altında ölçekleme (`Many × Zero == Zero`) |
| `is_sub` | yansımalı, ters simetrik, geçişli | — | nicelik zorlamasını (coercion) yönlendirir |

`normalize_quantity`, `AtMost { n: 0 }` değerini `Zero`'ya ve
`m > QTT_SATURATION` için `AtMost { n: m }` değerini `Many`'ye indirgerken,
`AtMost { n: 1 }` ile `One` değerini ayrı tutar (çünkü `AtMost { n: 1 }`
sıfır kullanıma izin verirken `One` tam olarak bir kullanım gerektirir).

`add_quantity` sıralı bileşimdir: bir bağlama iki sıralı adımdan
geçtiğinde gözlemlenen kullanım toplanır. `mul_quantity` bir bağlayıcı
altında ölçekler: bir parametre bir gövdede `outer` kez kullanılıyorsa ve
bağlanan değer `inner` niceliğini taşıyorsa, çağrı yeri başına etkin
kullanımı `outer × inner` olur. Her iki işlem de `AtMost.n` üzerindeki
`Int{>= 0}` iyileştirmesinin asla taşmaması için `QTT_SATURATION`
(`1 << 30`) noktasında `Many`'ye doyar.

### Kullanım takibi {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` ve `QttViolation`;
`PartialEq`, `Eq`, `Clone`, `Display` ve `Debug` gerçekler (`UsageCount`
ayrıca `Copy` gerçekler). `UsageMap` bilinçli olarak `Eq` ve `Display`
içermez çünkü harita girdi yinelemesinin kanonik bir sırası yoktur —
sayımları `usage_of` üzerinden inceleyin.

- `merge_sequential`, sıralı deyimler (`stmt1; stmt2`) boyunca kullanım
  sayımlarını noktasal olarak toplar.
- `merge_branches_max`, alternatif denetim akışı dalları (`if`/`else`,
  `match` kolları) boyunca noktasal maksimumu alır.
- `check_binding` tek bir bağlamayı gözlemlenen bir sayımla denetler;
  `check_usage` tüm kapsamın `List<TrackedBinding>` listesini bir
  `UsageMap`'e karşı denetler ve her ihlali bildirim sırasıyla döndürür.

`check_binding` önce bildirilen niceliği normalleştirir, ardından şunu
uygular:

| bildirilen | gözlemlenen | hüküm |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — silinmiş bir bağlama çalışma zamanına ulaştı |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | herhangi | `None` |

`observed != 1` ile `One`, iki ayrı ihlal üretir: sıfır kullanım
`UnderUse` ve iki veya daha fazla kullanım `OverUse` (gözlemlenen
sayımı taşıyarak) döndürür.

### Tipik tüketiciler {#typical-consumers-1}

- **Dosya tutamakları, soketler, kanallar** — doğrusal bağlamalar
  kapatma-sonrası-kullanımı, çift-kapatmayı ve kapatmadan-sızıntıyı
  önler.
- **Tek atımlık kanallar** (`oneshot.Sender`) — `send` işlemi göndericiyi
  `One` niceliğinde tüketir.
- **Yetki belirteçleri (capability tokens)** — sırlar, oturum kapsamlı
  yetkilendirme, kriptografik tek kullanımlık sayılar (nonce); `Zero`
  niceliği yalnızca-kanıt belirteçlerini doğrulamadan sonra silinebilir
  kılar.

QTT üzerine inşa edilen yüzey sözdizimi (`affine` ve `linear` tür
niteleyicileri) için [`language/linearity`](/tr/docs/language/linearity)
sayfasına bakın.

## `core.types.two_level` — 2LTT aşama ayrımı {#core-types-twolevel-2ltt-phase-separation}

Voevodsky ve Annenkov–Capriotti–Kraus–Sattler grubu evrenleri iki
katmana ayırır:

- **Fibrant** — HoTT / kübik tür kuramını destekler; UIP *geçerli değildir*;
  yollar birinci sınıf nesnelerdir.
- **Strict** — özdeşlik kanıtlarının tekliği (uniqueness-of-identity-proofs)
  ilkesini sağlar; eşitlik karar verilebilirdir; yol hesaplaması yoktur.

Standart kütüphane yüzeyi, araçların evren katmanlarını modelleyebilmesi
ve tek yönlü zorlama kuralını uygulayabilmesi için `verum_types::two_level`
modülünü yansıtır.

### Yüzey {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / kübik — UIP geçersiz
    | Strict;                         // UIP geçerli — karar verilebilir eşitlik

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // katılık bulaşması
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // birim Fibrant ile katlama

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` ve `LayerVerdict`; `PartialEq`, `Eq`,
`Clone`, `Display` ve `Debug` gerçekler. `Layer` ayrıca `Copy` ve `Ord`
(`layer_flows_to` ile eşleşecek biçimde `Layer.Fibrant < Layer.Strict`)
gerçekler.

### İki değişmez {#the-two-invariants}

1. **Katman akışı** — `Fibrant ≼ Strict`. Fibrant bir evren aynı düzeydeki
   katı (strict) bir evrene *zorlanabilir*, ancak tersi geçerli değildir.
   `universe_coerces_to` bunu eşit-düzey gereksinimiyle uygular (katman
   sınırı boyunca düzey değişikliği yoktur).
2. **Katılık bulaşması** — bir toplam/çarpım/Σ yapısının herhangi bir
   bileşeni `Strict` katmanını taşıyorsa, bütünü de `Strict` taşır.
   `layer_mix` değişmelidir ve `Strict > Fibrant` kafesindeki birleşimi
   (join) hesaplar; `layer_mix_all` bir katman listesini `Layer.Fibrant`
   birimiyle katlar.

### Sağlamlık geçidi {#soundness-gate}

`check_layer_flow(actual, expected)` yalnızca gerçek evren `expected`
gerektiğinde yasal olarak görünebiliyorsa `LayerVerdict.LayerOk` döndürür.
Tanıların "yanlış evren düzeyi" (`LevelMismatch`) ile "fibrant bir türün
gerektiği yerde katı bir tür kullanılmaya çalışıldı" (`StrictInFibrant`)
durumlarını ayırt edebilmesi için iki başarısızlık kipi ayrı ayrı ortaya
çıkar.

### Tipik tüketiciler {#typical-consumers-2}

- **İyileştirme türleri** — iyileştirme yüklemleri `Strict` katmanında
  değerlendirilir (indis aritmetiği sonlanır ve UIP'ye uyar). Fibrant
  değerler `universe_coerces_to` aracılığıyla aynı düzeydeki `Strict`
  bağlamlara zorlanabilirken, `check_layer_flow` yalnızca katı olan
  eşitliklerin fibrant yol hesaplamalarına sızmasını engeller.
- **Kübik HoTT standart kütüphanesi** (`core.math.hott`, `core.math.cubical`)
  — yol türleri, `transport`, `hcomp` ve `Glue`, `Fibrant` içinde yaşar;
  fibrant bir tanıma `Strict` bir tür karıştırmak `StrictInFibrant`
  olarak yakalanır.
- **Meta-programlama aşamaları** — aşamalı `@meta` indirgemeleri
  `Strict` içinde çalışır (karar verilebilir derleme zamanı eşitliği),
  fibrant çalışma zamanından veya yol-polimorfik koddan temiz bir şekilde
  ayrılır.

## Bu üçü nasıl etkileşir {#how-these-three-interact}

Üç sözcük dağarcığı bilinçli olarak ortogonaldir:

| | Kind | Nicelik | Katman |
|-|------|---------|--------|
| Neyi parametrelendirir | Tür kurucuları | Bağlamalar | Evrenler |
| Örnekler | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Nerede denetlenir | Tür çıkarımı | Kullanım yürüyüşü | Evren-akışı denetimi |

Bir bağlama aynı anda her üç ek açıklamayı da taşıyabilir. Örneğin,
fibrant bir evren içindeki iyileştirme-türlü bir işlevde kullanılan
doğrusal bir dosya tutamağı şunlara sahiptir:

- Kind `*` (tür, sıradan bir değer-düzeyi türüdür).
- Nicelik `One` (tutamak tam olarak bir kez kullanılır — yaz, sonra kapat).
- Katman `Fibrant` (kapsayan işlevin evreni modülün homotopi yapısına
  katılır).

Üç denetim bağımsızdır ve yer değiştirir (commute) — derleyici önce
kind çıkarımını (türlerin iyi biçimlendirilmiş olup olmadığını belirler),
ardından QTT kullanım analizini, sonra katman akışını çalıştırır.
Herhangi bir aşamadaki bir hata ayrı bir tanı olarak bildirilir.

## Buraya ne zaman başvurulmalı {#when-to-reach-here}

Uygulama kodundan neredeyse hiçbir zaman. Şunlara gereksinim duyan
kütüphaneler:

- **`Type` dışındaki kind'lar üzerinde yüksek mertebeli protokol dağıtımı**
  — örn., kapsayıcı kind'ı üzerinde soyutlanmış jenerik bir `Traversable`.
- **`affine` türlerin ötesinde doğrusal-kaynak takibi** — örn., durum
  başına tam olarak bir iletinin gönderilmesi gereken oturum-türlü bir
  protokol.
- **Derleme zamanı değerlerinin fibrant türlerden ayrı evren katmanlarına
  sahip olduğu aşamalı hesaplama** — örn., derleme zamanı temsili `Strict`
  içinde yaşayan ve çalışma zamanı arayüzü katman akışıyla ayrılan
  derlenmiş bir düzenli ifade.

…bu modülleri içeri çeker. Diğer herkes bir üst katmanda,
`core.base.*` içinde kalır.

## Ayrıca bakınız {#see-also}

- [`language/dependent-types`](/tr/docs/language/dependent-types) — Σ, Π
  ve yol türlerinin bu temel birimlerle nasıl bileştiği.
- [`language/linearity`](/tr/docs/language/linearity) — `core.types.qtt`
  modülünü tüketen yüzey sözdizimi.
- [`verification/cubical-hott`](/tr/docs/verification/cubical-hott) —
  fibrant-katman kanıt DSL'i.
- [`language/meta/overview`](/tr/docs/language/meta/overview) — aşamalı /
  iki düzeyli meta-programlama.
