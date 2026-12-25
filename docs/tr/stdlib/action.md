---
sidebar_position: 25
title: "core.action — DC tarafı Diakrisis icraları"
description: "AC/OC ikiliğinin Bağımlılık-Merkezli (DC) yarısı. Eklemlemeler, icralar, ε-ilkelleri, monadlar, ludics ve ayar kanonikleştirmesi."
status: regression-only
slug: "/tr/docs/stdlib/action"
locale: "tr"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — DC tarafı Diakrisis icraları {#core-action-the-dc-side-diakrisis-enactments}

`core.action` modülü, Verum'un AC/OC ikiliğinin **Bağımlılık-Merkezli (DC)**
yarısıdır. `core.math` modülünün *nesneleri* — eklemlemeler, teoremler,
matematiksel yapılar — sunduğu yerde `core.action` *eylemleri* sunar: her
eklemleme için *hangi ε-ilkelinin etkinleştirildiğinin* işlemsel kaydı.

İki yarı Diakrisis Teoremi 108.T (AC/OC Morita ikiliği) ile birbirine
bağlanır: her eklemleme `α`'nın kanonik bir icrası `ε(α)` vardır ve her
icra benzersiz bir eklemleme taşır. `α ⊣ ε` eklenikliği (adjunction)
Verum'da `epsilon` / `alpha_of` işleç çifti aracılığıyla gerçekleştirilir;
birim özdeşliği çekirdek tarafından zorunlu kılınır, eşbirim özdeşliği ise
ayar kanonikleştirmesine (gauge canonicalisation) kadar tanıklanır.

Kavramsal arka plan için
[Doğrulama → actic-dual](../verification/actic-dual.md) sayfasına bakın. Bu
sayfa gerçek standart kütüphane yüzeyini belgelendirir.

## 1. Sekiz ε-ilkeli {#1-the-eight-ε-primitives}

DC tarafı sekiz ε-ilkeli tanır — yedi kanonik Diakrisis Actic ilkeli ve
ontoloji sınıflandırması için `EpsilonClassify`:

```verum
public type Primitive is
    EpsilonMath        // matematiksel bir sav eklemle
  | EpsilonCompute     // bir hesaplama gerçekleştir
  | EpsilonObserve     // bir gözlem kaydet
  | EpsilonProve       // bir kanıt oluştur
  | EpsilonDecide      // karar ver (algoritmik)
  | EpsilonTranslate   // sunumlar arasında eşle
  | EpsilonConstruct   // bir tanık inşa et
  | EpsilonClassify;   // bir varlığı taksonomiye yerleştir
```

Her varyant `Epsilon` önekini taşır ve toplamda sekiz tane vardır —
kapsamlı (exhaustive) bir `match` içinde yedi klasik ilkelin yanında
`EpsilonClassify` da ele alınmalıdır.

Sistemdeki her eylem *tam olarak bir* ilkele yükselir.
`verum audit --epsilon` denetim geçidi, her `@enact(epsilon = ...)`
işaretçisini ilkele göre gruplanmış biçimde listeler — `--framework-axioms`
seçeneğinin DC tarafındaki karşılığıdır.

## 2. Dört temel tür {#2-the-four-core-types}

Yukarıdaki `Primitive` türünün yanı sıra `core.action` üç temel veri türü
tanımlar — `Enactment` (`core.action.enactments`), `Articulation`
(`core.action.articulation`) ve `EffectKind` (`core.action.effects`):

```verum
// Bir icra, bir etkinleştirme derecesine ve icra ettiği eklemlemeye
// sahip adlandırılmış bir ilkeller dizisidir.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // ör. "lurie_htt"
    citation:  Text,                // ör. "HTT 6.2.2.7"
    lineage:   Text,
};

// Her biri belirttiği monad ailesine göre adlandırılmış sekiz etki.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment`, bir `Articulation`'ı (neyin öne sürüldüğünü) sıralı
`steps: List<Primitive>` (nasıl icra edildiğini) ve `activation_rank: Int`
ile eşler. Eşbirim özdeşliği için ayar kanonikleştirmesi ayrıca
`core.action.gauge.canonicalise` tarafından sağlanır.

## 3. Monad protokolleri — kategorik altyapı {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects`, Kleisli etki kataloğu tarafından kullanılan üç monad
protokolü sunar:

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

Somut monad veri türleri ve bağımsız işleçler `core/action/monads/` altında
yer alır:

| Dosya | Tür | Ne yapar |
|------|------|--------------|
| `monads/pure.vr` | `Pure<A>` | birim monadı `Identity(A)` (değişmeli) |
| `monads/reader.vr` | `Reader<R, A>` | salt okunur `R` ortamını icralar boyunca iletir (değişmeli) |
| `monads/writer.vr` | `Writer<W, A>` | icra zincirleri boyunca monoidal `W` çıktısı biriktirir (`W` değişmeli olduğunda değişmeli) |
| `monads/state.vr` | `State<S, A>` | `S` türündeki durumu bir hesaplamadan diğerine geçirir ve `A` türünde bir değer üretir (değişmeli değil) |
| `monads/probability.vr` | `Probability<A>` | ağırlıklı sonlu ayrık dağılımlar (bağımsız tensör altında değişmeli) |
| `monads/quantum.vr` | `Quantum<A>` | genlik ağırlıklı kuantum etki monadı |
| `monads/nondeterm.vr` | `Nondeterm<A>` | sonlu alternatifleri sırayla numaralandırır (değişmeli) |
| `monads/exception.vr` | `Exception<E, A>` | kısa devre yapan hata monadı `Throw(E) \| Done(A)` (değişmeli değil) |
| `monads/io.vr` | `Io<A>` | ertelenmiş çalışma zamanı G/Ç etkisi (değişmeli değil) |

`state_run`, hesaplanan değeri ve ardından son durumu döndürür. Bu örnekte
`state_modify` girdiyi artırır ve `state_bind` güncellenmiş durumu
`state_get` işlevine geçirir. `value_and_state(18)` çağrısı `(20, 20)`
döndürür.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get`, gelen değeri `Clone` uygulaması aracılığıyla kopyalar. Bir
klon, o değerin içinde hâlihazırda saklanan paylaşımlı bir referans
taşıyabilir. Durumun satır içi bir alanına referans döndürmek çağrı
ömrünü aşacağı için reddedilir. Aynı yerel hesaplama `state_run` işlevine
iki kez geçirilirse ikinci çağrı olası bir yazma bildirebilir. Kopyalanabilir
bir hesaplama için ikinci kopyasını ilk çağrıdan önce bağlayın.

`nondeterm_map(m, f)`, `f` işlevini aday başına bir kez çağırır ve sırayı
korur. `nondeterm_bind(m, f)` her çağrının döndürdüğü alternatifleri aynı
sırada birleştirir. Boş alternatifler hiç değer eklemez. Her iki işlev de
çağrılabilir türü adlandırılmış bir işlevden veya bir kapanıştan (closure)
çıkarır. Bir girdiden veya yakalamadan döndürülen bir referans, onu
saklayan sonuçtan daha uzun ömürlü olmalıdır.

`nondeterm_strength` ve `prob_strength` paylaşılan girdilerini ödünç alır ve
her alternatif için onun `Clone` uygulamasını çağırır. Alternatifler
sıralarını, her olasılık da ağırlığını korur. Bir klon kaynağına yönelik bir
referans içeriyorsa sonucu kullanırken kaynağı canlı tutun. `prob_bind` her
dış ağırlığı karşılık gelen iç sonucun ağırlığıyla çarpar. `writer_bind`
önceki çıktıyı geri çağırım çıktısıyla bu sırada birleştirir.

## 4. Ludics — etkileşimli kanıt yapısı {#4-ludics-interactive-proof-structure}

`core.action`, *oyunları* birinci sınıf nesneler olarak sunan bir **ludics**
katmanı (Girard'ın etkileşim tabanlı kanıt kuramı) sağlar:

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// İki konum (locus) ve bir üretkenlik denetiminin dolaştığı eş-özyineleme konumları.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

`core.action.ludics_lazy` içindeki iki sınırlı derinlikli karar türü:

| Karar | Varyantlar ve anlamı |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — `bounded_cut_elim` sonucu (varsayılan derinlik `CUT_ELIM_DEFAULT_DEPTH = 1000`). |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — `orthogonal` sonucu. |

Ludics katmanı, α/ε çift yönlü oyunlarını tanımak amacıyla `coherent`
doğrulama stratejisi ([kademeli doğrulama](../verification/gradual-verification.md))
tarafından kullanılır.

## 5. Ayar kanonikleştirmesi — eşbirim tanığı {#5-gauge-canonicalisation-the-counit-witness}

Kanonikleştirme, ardışık `EpsilonObserve` adımlarının her bir dizisini tek
bir gözlemle değiştirir ve diğer ilkellerin sırasını korur. Boş bir icra,
özgün eklemlemesi için derece-sıfır birim hâline gelir. Boş olmayan bir icra
derecesini ve eklemlemesini korur.

`gauge_equivalent`, iki kanonik biçimin etkinleştirme derecelerini ve sıralı
ilkel dizilerini karşılaştırır. Dereceyi `activation_rank()` ile, uzunluğu
`step_count()` ile ve tekil bir ilkeli `step(index)` ile okuyun. Dizinler
sıfırdan başlar. Dizi dışındaki bir dizin `Maybe.None` döndürür.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

`verum audit --round-trip` denetim geçidi, her teoremin α ⊣ ε gidiş-dönüşünü
dolaşır ve ayar-kanonik denklik sınıfı üyeliğini raporlar.

## 6. AuditVerdict, ConsistencyReport ve CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify`, DC tarafı *denetim* katmanını sunar:

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// Her ikisi de tek bir epsilon kapsamındadır ve toplamak yerine sayar.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // ilk tutarlı icra
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

Hiçbir tür ilkeller arasında toplama yapmaz: bir rapor kendi `epsilon`
alanında adlandırılan tek bir ε ile ilgilidir ve sayımlar ilkel veya
çerçeve başına çetele listeleri değil `Int` değerleridir. Bir
`gauge_violations` listesi yoktur — bir sapma `divergent_count` değerini
artırır ve tutulan icra, geri kalanların kendisine göre yargılandığı ilk
tutarlı icra olan `representative` olur.

## 7. Çapraz başvurular {#7-cross-references}

- [Doğrulama → actic-dual](../verification/actic-dual.md) — ikilik teoremi.
- [Doğrulama → kademeli doğrulama](../verification/gradual-verification.md)
  — `core.action` modülünü tüketen `coherent_static` / `coherent_runtime` /
  `coherent` stratejileri.
- [Araçlar → CLI](../tooling/cli.md#audit-subcommands) — `--epsilon` ve
  `--coherent` denetim geçitleri.
- [Doğrulama → coherence](../verification/coherence.md) — işlemsel
  tutarlılık katmanı.
- [Standart Kütüphane → math](./math.md) — AC tarafındaki eşleniği
  (icraların hedeflediği *nesneler*).
