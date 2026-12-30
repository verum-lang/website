---
sidebar_position: 25
title: "core.action — DC tarafı Diakrisis icraları"
description: "AC/OC ikiliğinin Bağımlılık-Merkezli (DC) yarısı: ε-ilkelleri, eklemlemeler, icralar, ayar kanonikleştirmesi, Kleisli monadları, sınırlı ludics ve tutarlılık izleme."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core.action modülünün tüm alt modüllerinde (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy ve monad paketleri: candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer) geçer; gauge ve verify ayrıca yerel LLVM kanıtına sahiptir. İşlev işaretçileri üzerindeki bind birleştiricileri etki sınırı kısıtlamalarına tabi olmayı sürdürmektedir."
slug: "/tr/docs/stdlib/action"
locale: "tr"
canonicalId: "stdlib/action"
canonicalSha256: "0ebb53968438168a"
---

# `core.action` — DC tarafı Diakrisis icraları {#core-action-the-dc-side-diakrisis-enactments}

`core.action`, Verum'un AC/OC ikiliğinin **Bağımlılık-Merkezli (DC)** yarısıdır.
[`core.math`](./math.md) *nesneleri* — eklemlemeleri, teoremleri ve
matematiksel yapıları — tanımladığı yerde `core.action` *eylemleri* tanımlar:
hangi ε-ilkellerinin icra edildiğinin işlemsel kaydı, icraların ayar (gauge)
düzeyinde nasıl birleştiği ve kanonikleştiği, Kleisli monad ailelerinin
eşzamanlı tutarlılığı nasıl sınıflandırdığı ve sınırlı ludics etkileşimlerinin
dikgenliğe (orthogonality) nasıl karar verdiği.

- **Katman düzeyi:** `core/rings.toml` içinde Katman 3 (`runtime`).
- **Bağlama yolu:** `core.action` (`primitives`, `articulation`,
  `enactments`, `gauge`, `verify`, `effects`, `ludics`, `ludics_lazy` ve
  `monads` alt modülleri).
- **`core.action` ne zaman seçilmeli:** işlemsel icra kayıtları, ayar
  denkliği, ε-ilkel denetimleri, Kleisli monad yasası modelleri ve ludics
  kesim-eleme için `core.action` kullanın. Uygulama bağımlılık enjeksiyonu
  için [`core.context`](./context.md); gündelik konteynerler ve hata işleme
  için [`core.base`](./base.md) içindeki `List`, `Maybe` ve `Result` türlerini
  kullanın.

AC/OC ikiliğinin iki yarısı Diakrisis Teoremi 108.T (AC/OC Morita ikiliği)
ile birbirine bağlanır: her `Articulation` α'nın kanonik bir sözdizimsel
öz-icrası `epsilon(α)` vardır ve her `Enactment`, `alpha_of(e)` ile geri
alınan benzersiz bir `Articulation` taşır. `α ⊣ ε` birim özdeşliği doğrudan
sağlanır ve eşbirim özdeşliği `core.action.gauge` aracılığıyla ayar
kanonikleştirmesine kadar tanıklanır.

Kavramsal arka plan için
[Doğrulama → actic-dual](../verification/actic-dual.md) sayfasına bakın.

## Bir `core.action` alt modülü seçme {#choosing-an-action-submodule}

| Amaç | Başlangıç noktası | Temel türler ve giriş noktaları |
|---|---|---|
| ε-ilkellerini kaydetme, icraları bileştirme ve ayar tutarlılığını doğrulama | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Etki değişebilirliğini ve Kleisli monad yasalarını sınıflandırma | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, somut `Pure`/`Reader`/`Writer`/`State`/`Io` modelleri |
| Sınırlı Girard tarzı ludics dikgenliğini ve kesim-elemeyi denetleme | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Gündelik uygulama DI'sı veya hata işleme (Diakrisis kayıtları değil) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Modül özeti {#module-overview}

| Alt modül | Rol |
| --- | --- |
| `core.action.primitives` | Sekiz ε-ilkel (`Primitive`), kanonik metin etiketleri ve altı sınıflandırma yüklemi |
| `core.action.articulation` | `Articulation` kayıtları, ham Actic yapıcıları, yapısal eşitlik ve biçimlendirme |
| `core.action.enactments` | `Enactment` bileşimi (`compose`, `enact_then`, `enact_par`), etkinleştirme kipi, otopoyez ve `α ⊣ ε` eklenik işleçleri |
| `core.action.gauge` | Ayar kanonikleştirmesi (`canonicalise`), denklik sınaması (`gauge_equivalent`) ve eşgüçlülük yüklemleri |
| `core.action.verify` | Denetim kararları (`AuditVerdict`), toplu `gauge_consistency` ve akışlı `CoherenceMonitor` |
| `core.action.effects` | Kleisli monad protokolleri (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` ve değişme özelliği teoremleri |
| `core.action.ludics` | Girard tarzı ludics protokolleri (`Locus`, `Design`, `Dessein`), sınırlı kesim-eleme geçitleri ve dikgenlik teoremleri |
| `core.action.ludics_lazy` | Eş-tümevarımlı `LazyDesign`, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` ve üç değerli `OrthogonalityVerdict` |
| `core.action.monads` | Birinci basamak yasa modelleriyle somut güçlü monadlar (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) |

## Hızlı başlangıç {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. α ⊣ ε eklenik gidiş-dönüşünü tanıkla
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. İlkel icraları birleştir ve ardışık gözlemleri kanonikleştir
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Bir icra akışı boyunca ayar tutarlılığını izle
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. İlkeller ve eklemlemeler {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

DC tarafı sekiz ε-ilkeli tanır — yedi kanonik Diakrisis Actic ilkelinin
yanı sıra ontoloji sınıflandırma görevleri (kapsama, örnek denetimleri ve
taksonomi dolaşımları) için `EpsilonClassify`. Her varyant `Epsilon` ön ekini
taşır ve kapsamlı bir `match` içinde işlenmelidir:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive`; `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(`primitive_as_text`'ten gelen kanonik ε-etiketini işler) ve `Debug`
(varyant adını işler) protokollerini uygular.

| Varyant | `primitive_as_text` | `true` döndüren sınıflandırma yüklemleri | Rol |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Matematiksel bir iddia eklemle |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Bir hesaplama gerçekleştir |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Bir gözlem kaydet |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Bir kanıt inşa et |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Algoritmik bir karar ver |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Sunumlar arasında eşleme yap |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Açık bir tanık oluştur |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Bir ontoloji veya taksonomi içinde sınıflandır |

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Kanonik Unicode ε-etiketi (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | Yalnızca `EpsilonObserve` için `true` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `EpsilonConstruct`, `EpsilonMath` ve `EpsilonCompute` için `true` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | Yalnızca `EpsilonProve` için `true` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | Yalnızca `EpsilonDecide` için `true` |
| `is_translation` | `fn(e: Primitive) -> Bool` | Yalnızca `EpsilonTranslate` için `true` |
| `is_classification` | `fn(e: Primitive) -> Bool` | Yalnızca `EpsilonClassify` için `true` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Kanonik ε-etiketi karşılaştırmasıyla eşitlik |

CLI denetim geçidi `verum audit --epsilon`, her `@enact(epsilon = ...)`
işaretçisini ilkele göre gruplandırılmış olarak listeler — `--framework-axioms`
geçidinin DC tarafındaki karşılığıdır.

### `core.action.articulation` {#core-action-articulation}

`Articulation`, bir çerçeve aksiyomunun veya Actic ilkelinin çalışma zamanı
sözdizimsel izdüşümüdür; çerçeve adını, alıntıyı ve soyu (lineage) eşler.
`Clone`, `PartialEq`, `Eq`, `Hash`, `Display` (`"<framework>:<lineage>"`
biçiminde işler) ve `Debug` uygular.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Doğrudan bir eklemleme oluştur |
| `raw_actic_articulation` | `fn() -> Articulation` | Yalın icralar için kullanılan yüksüz Actic eklemlemesi (`framework: "actic.raw"`, `lineage: "actic.raw"`) |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | `lineage` alanı `primitive_as_text(p)` olan ham Actic eklemlemesi |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | `framework`, `citation` ve `lineage` boyunca alan bazlı yapısal eşitlik |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | `"<framework>:<lineage>"` biçiminde işler |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | Ancak ve ancak `a.framework == "actic.raw"` ise `true` |

## 2. Icralar ve α ⊣ ε eklenikliği {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments`; `Enactment` türünü, bileşim ve etkinleştirme
işleçlerini, otopoyetik kapanışı ve `α ⊣ ε` eklenik tanıklarını tanımlar.
`Enactment`; `Clone`, `PartialEq`, `Eq`, `Display` ve `Debug` uygular.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### `Enactment` üzerindeki yöntemler {#methods-on-enactment}

| Yöntem | İmza | Davranış |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | `steps` içindeki kayıtlı ilkel sayısı |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Sıfır tabanlı ilkel erişicisi; sınır dışında `Maybe.None` döndürür |
| `activation_rank` | `fn(&self) -> Int` | Geçerli etkinleştirme derecesi |

### Yapıcılar, bileşim, etkinleştirme ve ekleniklik {#constructors-composition-activation-and-adjunction}

| Öğe | İmza | Anlambilim |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | `primitive_articulation(e)` taşıyan `0` dereceli tek adımlı icra |
| `identity_enact` | `fn() -> Enactment` | Boş icra (`name: "id_ε"`, derece `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Sıralı bileşim (`"a ∘ b"`): `steps` listelerini birleştirir, `activation_rank` için `max` alır ve `articulation` alanını aşağıdaki soğurma kuralıyla çözümler |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | `compose` için Diakrisis yazımı takma adı |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Paralel bileşim (`"a ∥ b"`): şu anda `name` içinde paralel anlamsal amacı korurken adımları, dereceyi ve eklemlemeyi `compose` işlevine devreder |
| `activation` | `fn(e: Enactment) -> Enactment` | `activation_rank` değerini `1` artırır |
| `activate` | `fn(e: Enactment) -> Enactment` | `activation` için takma ad |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | `activation_rank` değerine `k` ekler; `k <= 0` olduğunda `e.clone()` değerini değiştirmeden döndürür |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | `activation_iterate` için takma ad |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | Otopoyetik kapanış için gereken en küçük `activation_rank` |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | Ancak ve ancak `e.activation_rank >= AUTOPOIETIC_THRESHOLD` ise `true` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | `is_autopoietic(e)` sağlandığında `e`'nin ayar normal biçimini döndürür; aksi hâlde `e`'yi değiştirmeden döndürür |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Boş `steps`, `0` derecesi ve `articulation: alpha` ile sözdizimsel öz-icra `ε(α)` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | `e.articulation` döndüren sol eklenik |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Birim/eşbirim tanığı: ancak ve ancak `articulation_eq(alpha, alpha_of(e))` ise `true` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | `articulation_eq(alpha, alpha_of(epsilon(alpha)))` koşulunu denetler |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | `e` icrasının `activation_rank` ve `articulation` üzerinde `epsilon(alpha_of(e))` ile eşleştiğini denetler |

**`compose` ve `enact_par` içinde eklemleme soğurma:** işlenenlerden biri ham
bir Actic eklemlemesi (`is_raw_actic`) taşıyorsa, eklemlemeli işlenen kazanır.
Her iki işlenen de eşit, ham olmayan eklemlemeler taşıyorsa o eklemleme
korunur. İkisi de farklı, ham olmayan eklemlemeler taşıyorsa, bileşik icra
eklemlemeler arası uyuşmazlığı işaretlemek için `raw_actic_articulation()`
değerine sıfırlanır.

## 3. Kleisli monad kataloğu (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Kleisli monadları ve hesaplama özellikleri"}
Verum cebirsel etkiler (algebraic effects) **içermez**; derleyici derleme
zamanı yan etkilerini **hesaplama özellikleri** (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`) üzerinden izler. `core.action.effects`, `@verify(coherent)`
akıl yürütmesi için monad ailelerini tensör değişme özelliği ve ε-koordinatına
göre sınıflandıran Diakrisis Teoremi 17.T1 ve Sonuç 17.C2'nin kategorik
Kleisli monad kataloğudur.
:::

### Monad protokolleri {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### Çalışma zamanı sınıflandırıcı türleri ve işlevleri {#runtime-classifier-types-and-functions}

`EffectKind` sekiz standart monad ailesini numaralandırır ve `Clone`,
`Copy`, `PartialEq`, `Eq`, `Display` ve `Debug` uygular. `EffectEpsilon` ise
bunların yapısal Diakrisis ε-koordinat kovasını (`EpsZero`, `EpsOmega` veya
`EpsOmegaPlusOne`) sınıflandırır.

| `EffectKind` varyantı | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| İşlev | İmza | Davranış |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | Beş değişmeli aile için `true`; `StateEffect`, `ExceptionEffect` ve `IoEffect` için `false` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Yapısal ε-koordinat kovası |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Unicode dizge gösterimi (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Denetim ve JSON-RPC çıktısı için kanonik başlık harfli ad |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | Ancak ve ancak hem `k1` hem de `k2` değişmeliyse `true` |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | Ancak ve ancak her öğe `is_commutative_effect` koşulunu sağlıyorsa `true` (boş liste `true` döndürür) |

### Kanıtlanmış sınıflandırma teoremleri {#proved-classification-theorems}

Aile başına tüm sınıflandırma iddiaları ve ikili eşzamanlı tutarlılık sonucu,
`@framework(diakrisis, ...)` etiketiyle `is_commutative_effect` ve
`effect_epsilon` karşısında yapısal olarak (`proof by auto`) kanıtlanmıştır:

- `effect_pure_is_commutative` (`PureEffect`: değişmeli, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: değişmeli, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: değişmeli, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: değişmeli, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: değişmeli, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: değişmeli değil, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: değişmeli değil, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: değişmeli değil, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (herhangi bir değişmeli çift için simetrik `parallel_pair_coherent`)

## 4. Somut güçlü monadlar (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads`, katalogdaki her monad ailesi artı `Quantum<A>` için
somut veri türleri, bağımsız Kleisli birleştiricileri ve kanıtlanmış
monad-yasası teoremlerine (`proof by auto`) sahip karar verilebilir birinci
basamak yasa modelleri sunar.

### Somut monad başvurusu {#concrete-monad-reference}

| Alt modül | Tür ve gösterim | Değişmeli / ν | Bağımsız birleştiriciler | Birinci basamak yasa modeli ve kanıtlı teoremler |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Evet / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Evet / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | `W` değişmeliyse / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Hayır / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Evet / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Tam sayı baz puan cebiri (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Yalnızca ölçüm öncesi / `ω` veya `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Hayır / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Evet (çoklu küme) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Kardinalite modeli (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Hayır / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Örnek: `State<S, A>` ile durum geçirme {#example-threading-state-with-state}

`state_run` hesaplanan değeri ve ardından son durumu döndürür. Bu örnekte
`state_modify` girdiyi artırır ve `state_bind` güncellenen durumu `state_get`
işlevine geçirir. `value_and_state(18)` çağrısı `(20, 20)` döndürür.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Ödünç alma, klonlama ve sıralama anlambilimi {#borrowing-cloning-and-ordering-semantics}

- `state_get`, gelen değeri `Clone` uygulaması aracılığıyla çoğaltır. Bir
  klon, o değerde zaten saklanan paylaşılan bir referans taşıyabilir.
  Durumun satır içi bir alanına yönelik bir referans döndürmek çağrıyı
  aşacağı için reddedilir. Aynı yerel hesaplama `state_run`'a iki kez
  geçirilirse, ikinci çağrı olası bir yazma bildirebilir; kopyalanabilir bir
  hesaplama için ikinci kopyasını ilk çağrıdan önce bağlayın.
- `nondeterm_map(m, f)` her aday için `f` işlevini bir kez çağırır ve
  sıralarını korur. `nondeterm_bind(m, f)` her çağrının döndürdüğü
  seçenekleri aynı sırayla birleştirir ve boş seçenekler değer eklemez. Her
  ikisi de çağrılabilir türü adlandırılmış bir işlevden veya kapanımdan
  çıkarır. Bir girdiden veya yakalamadan döndürülen referans, onu saklayan
  sonuçtan daha uzun yaşamalıdır.
- `nondeterm_strength` ve `prob_strength` paylaşılan girdilerini (`&A`) ödünç
  alır ve aday sırasını ve olasılık ağırlıklarını koruyarak her seçenek için
  `Clone` uygulamasını çağırır. Bir klon kaynağından ödünç alıyorsa, sonucu
  kullanırken kaynağı canlı tutun.
- `prob_bind`, yinelenen değerleri birleştirmeden her dış ağırlığı karşılık
  gelen iç sonucun ağırlığıyla çarpar. `prob_bernoulli(p)`, `p` değerini
  `[0.0, 1.0]` aralığına sıkıştırır.
- `writer_bind(m, f, combine)`, önceki çıktıyı `combine` işlevine ilk
  argüman ve geri çağırım çıktısını ikinci argüman olarak geçirir.

## 5. Ludics ve sınırlı tembel kesim-eleme {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action`, `coherent` doğrulama stratejisi
([kademeli doğrulama](../verification/gradual-verification.md)) tarafından
tüketilen iki parçalı bir **ludics** katmanı (Girard'ın etkileşim tabanlı
kanıt anlambilimi) sağlar.

### Protokol yüzeyi (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Öğe | İmza / Tür | Anlambilim |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Bir tasarım üzerinde pozitif bütçeyi ve konum kutupluluğunu denetler |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Her iki tasarımın kesim-eleme geçitlerinin mantıksal birleşimi |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Her iki tasarıma `cut_elim_admits_normal_form_at` uygular |
| `cut_elim_normal_form_exists` | Kanıtlanmış `theorem` | `steps_used <= depth_budget` ile pozitif bütçe indirgemeyi kabul eder |
| `cut_elim_commutes_with_composition` | Kanıtlanmış `theorem` | Pozitif bütçeler kabul edilebilir kalarak toplamsal biçimde birleşir |
| `orthogonal_iff_cut_succeeds` | Kanıtlanmış `theorem` | Pozitif sol ve sağ bütçeler `ludics_pair_orthogonal` gerektirir |
| `ludics_perf_equivalence` | Kanıtlanmış `theorem` | Kutupluluk ikiliği içevriktir (involutive) |
| `ludics_lazy_evaluation_required` | Kanıtlanmış `theorem` | Tembel cofix kipi hevesli değerlendirmeyi dışlar |

### Sınırlı tembel kesim-eleme (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Ludics tasarımları sonsuz dallanabildiğinden `core.action.ludics_lazy`,
stratejileri `core.base.coinductive` içindeki gözlem izleri ve üretkenlik
tanıkları aracılığıyla tembel olarak temsil eder.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict`; `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`) ve
`Debug` uygular. `OrthogonalityVerdict`; `Clone`, `Copy`, `PartialEq`, `Eq`,
`Display` (`"orthogonal"`, `"non-orthogonal"`, `"depth-bound-reached"`) ve
`Debug` uygular.

| Öğe | İmza | Anlambilim |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Tembel bir ludics tasarımı oluştur |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | `core.base.coinductive.check_productivity` aracılığıyla `corec_calls` korumalı olma durumunu denetler |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Varsayılan sınırlı indirgeme derinliği |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Üretkenlik kapılı kesim eleme: tasarımlardan biri üretken değilse hemen `DepthExceeded` döndürür; aksi hâlde `bisimilar_up_to(trace1, trace2, depth_bound)` çalıştırır |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | `Normalised` -> `Orthogonal`, `NotBisimilar` -> `NonOrthogonal` ve `DepthExceeded` -> `DepthBoundReached` eşlemesini yapar |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `Orthogonal` ve `NonOrthogonal` için `true`; `DepthBoundReached` için `false` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | Yalnızca `DepthBoundReached` için `true` |

`core.action.ludics_lazy` içindeki kanıtlanmış teoremler (`proof by auto`):
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`
ve `productivity_gate_necessary`.

## 6. Ayar kanonikleştirmesi (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

Kanonikleştirme, ardışık `EpsilonObserve` adımlarının her bir dizisini tek
bir gözlemle değiştirir ve diğer tüm ilkellerin sırasını korur. Boş bir icra,
özgün eklemlemesi için derece-sıfır birim (`name: "id_ε"`) hâline gelir;
boş olmayan bir icra ise etkinleştirme derecesini ve eklemlemesini
`name: "ε_canonical"` ile korur.

`gauge_equivalent`, iki kanonik biçimin etkinleştirme derecelerini ve sıralı
ilkel dizilerini karşılaştırır. Dereceyi `activation_rank()` ile, uzunluğu
`step_count()` ile ve tekil bir ilkeli `step(index)` ile okuyun (sıfır
tabanlı; aralık dışı `Maybe.None` döndürür).

| İşlev | İmza | Anlambilim |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | `e`'yi ayar normal biçimine indirge |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | Ancak ve ancak `canonicalise(a)` ve `canonicalise(b)` aynı derece ve ilkel dizisini paylaşıyorsa `true` |
| `canonical_size` | `fn(e: Enactment) -> Int` | `canonicalise(e)` adım sayısı |
| `is_canonical` | `fn(e: Enactment) -> Bool` | Ancak ve ancak `e` derece ve adım dizisinde kanonik biçimine zaten eşitse `true` |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | `canonicalise(canonicalise(e))` sonucunun `canonicalise(e)` ile eşleştiğine dair çalışma zamanı denetimi |

`verum audit --round-trip` denetim geçidi, her teoremin `α ⊣ ε`
gidiş-dönüşünü dolaşır ve ayar-kanonik denklik sınıfı üyeliğini raporlar.

## 7. Denetim kararları ve tutarlılık izleme (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify`, tek icralı ε-denetimi, toplu ayar tutarlılığı
raporları ve akışlı bir `CoherenceMonitor` sağlar.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| İşlev | İmza | Anlambilim |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | `"consistent"`, `"too-weak"`, `"too-strong"` veya `"gauge-mismatch"` işler |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | `observed`'u kanonikleştirir ve `declared`'a karşı doğrular (aşağıdaki kurallara bakın) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | `observed` içindeki her girdiyi `gauge_equivalent` aracılığıyla kanonikleştirilmiş ilk girdiyle karşılaştırır |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | `is_autopoietic(e)` işlevine devreder |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | `representative: Maybe.None` ve sıfır sayımlarla boş bir izleyici oluşturur |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | İlk gözlem `representative`'i tohumlar ve `true` döndürür; sonraki gözlemler `consistent` (`true`) veya `divergent` (`false`) sayacını artırır |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | İzleyicinin anlık görüntüsünü bir `ConsistencyReport` içine alır |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | Ancak ve ancak `m.divergent == 0` ise `true` (boşken boşsal olarak `true`) |

**`verify_epsilon` tarafından uygulanan kurallar:**

- `Primitive.EpsilonObserve`: kanonikleştirilmiş icradaki herhangi bir adım
  gözlemsel değilse `AuditVerdict.TooWeak` döndürür; aksi hâlde `Consistent`.
- `Primitive.EpsilonProve`: hiçbir adım `is_proof_producing` koşulunu
  sağlamıyorsa `AuditVerdict.TooStrong` döndürür; aksi hâlde `Consistent`.
- `Primitive.EpsilonConstruct`: kanonikleştirilmiş icra boş değilse ve
  `is_constructive` koşulunu sağlayan hiçbir adım içermiyorsa
  `AuditVerdict.TooStrong` döndürür; aksi hâlde `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` ve
  `EpsilonClassify`: `AuditVerdict.Consistent` döndürür.

Ne `ConsistencyReport` ne de `CoherenceMonitor` birden fazla ilkel arasında
toplama yapar: her biri tek bir `epsilon` kapsamındadır, tutarlı ve sapan
icraları `Int` alanları olarak sayar ve yalnızca ilk kanonikleştirilmiş
icrayı `representative` olarak tutar.

:::tip{title="verdict_as_text adaş çakışmalarından kaçınma"}
`core.theory_interop.coord` da `TranslationVerdict` için `verdict_as_text`
adlı herkese açık bir işlev tanımlar. Her iki modülü aynı dosyada içe
aktarırken çağrıyı niteleyin (`core.action.verify.verdict_as_text`) veya
yalnızca ihtiyacınız olan varyantı içe aktarın.
:::

## Güncel sınırlamalar {#current-limitations}

- **Yapısal paralel bileşim:** `enact_par` şu anda adımları ve etkinleştirme
  derecesini `compose` ile aynı biçimde birleştirir; ayrı bir serpiştirme
  (interleaving) veya süreç-kalkülüsü ayar kanonikleştirmesi henüz
  uygulanmamıştır.
- **Somut monad taşıyıcıları:** `Quantum<A>` şu anda karmaşık Hilbert-uzayı
  genlik vektörleri, kapılar veya fiziksel ölçüm ilkelleri yerine opak bir
  `state_tag: Text` ve değer taşıyıcısı `A` sarar. `Probability<A>` yalnızca
  sonlu ayrık desteği modeller (sürekli dağılımlar yoktur; referans-ölçü
  yoğunlukları için `core.math.giry` bölümüne bakın).
- **Birinci basamak monad-yasası modelleri:** `core.action.monads.*`
  içindeki kanıtlanmış monad-yasası teoremleri, yüksek mertebeli kaplamsal
  işlev eşitliği yerine karar verilebilir birinci basamak taşıyıcı modelleri
  (`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`, baz puan kütleleri,
  `QuantumState`, `ExcModel`, aday sayıları, `IoTraceModel`) üzerinde
  boşaltılır.
- **Sınırlı ludics:** `core.action.ludics_lazy` içindeki kesim-eleme ve
  dikgenlik, `depth_bound` ile sınırlanmış sonlu derinlikli gözlem izleri
  üzerinde çalışır. Tasarımlardan biri üretkenlik geçidini geçemediğinde
  (`!lazy_design_is_productive(...)`) `DepthExceeded` / `DepthBoundReached`
  yüzeye çıkarılır; `depth_bound` boyunca uyuşan üretken izler
  `Normalised { steps_taken: depth_bound }` (`Orthogonal`) döndürür.

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` ve `writer` yorumlayıcı altında geçer; `io` ve `reader_state` doğrulanmamış durumdadır) |

## Ayrıca bakınız {#see-also}

- [Doğrulama → actic-dual](../verification/actic-dual.md) — AC/OC ikilik teoremi.
- [Doğrulama → kademeli doğrulama](../verification/gradual-verification.md) — `coherent_static`, `coherent_runtime` ve `coherent` doğrulama stratejileri.
- [Doğrulama → coherence](../verification/coherence.md) — işlemsel tutarlılık garantileri.
- [Araçlar → CLI](../tooling/cli.md#audit-subcommands) — `--epsilon`, `--round-trip` ve `--coherent` denetim geçitleri.
- [Standart Kütüphane → math](./math.md) — icraların hedeflediği nesnelere sahip OC tarafı eşleniği.
- [Standart Kütüphane → theory interop](./theory-interop.md) — `oc_dc_bridge` gidiş-dönüş köprüsü ve MSFS koordinatları.
