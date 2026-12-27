---
sidebar_position: 8
title: "Cebirsel Veri Türleri"
description: "Verum belgeleri: Cebirsel Veri Türleri."
locale: "tr"
canonicalId: "verification/adt-encoding"
canonicalSha256: "75d218b70e3c9e18"
slug: "/tr/docs/verification/adt-encoding"
---

# Cebirsel Veri Türleri {#algebraic-data-types}

Verum'un doğrulama katmanı, bildirilen varyant türlerini
(`type T is A | B | C;`) birbirini tamamlayan iki SMT aksiyom
ailesiyle kodlar: **ikili ayrıklık** ve **kapsayıcılık**. İkisi
birlikte, çözücü bağlamına adanmış bir ADT veri türü sokmadan SMT
katmanına varyant türünün örnekleri hakkında eksiksiz bilgi sağlar
— kodlama tamamen yorumlanmamış tamsayı sabitleri üzerinde yürür ve
her SMT sorgusunu arka uçların iyi işlediği bir kuram birleşimi
içinde tutar.

Bu sayfa kodlamayı, desteklediği iddiaları ve doğrulayıcının sizin
adınıza ürettiği aksiyomları açıklar.

## Hızlı başlangıç {#quick-start}

Yapıcıları ve izdüşümleri SMT cebirsel veri türlerine temiz bir biçimde çevrilen
bir toplam türü (`Shape`) ve saf bir kapsayıcı eşleyici (`shape_weight`)
tanımlayın:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## Kodlama sözleşmesi {#the-encoding-contract}

Modül kapsamındaki her varyant bildirimi için:

```verum
public type Color is Red | Green | Blue;
```

doğrulayıcı — modüldeki herhangi bir teoremi denetlemeden önce —
iki olgu ailesi üretir:

### 1. İkili ayrıklık {#1-pairwise-disjointness}

Her farklı yapıcı çifti için bir aksiyom:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* yapıcı, *N·(N−1)/2* aksiyom üretir. Bunlar, kullanıcı düzeyindeki
`requires` koşulları ve standart kütüphane değişmezleriyle birlikte
`ProofSearchEngine::try_smt_discharge` içinde çözücüye öne sürülür.

### 2. Kapsayıcılık {#2-exhaustiveness}

Her `p: Color` teorem parametresi için:

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

hipotezi, hedef çözücüye gönderilmeden önce yükümlülüğün hipotez
kümesine eklenir. İkili ayrıklıkla birleştiğinde bu, çözücünün
şunları bildiği anlamına gelir:

* `p`, bildirilen yapıcı değerlerinden tam olarak birini alır ve
* bu değerler karşılıklı olarak birbirinden farklıdır.

Kapsayıcılık parametre bazında üretilir — varyant olmayan türlerle
türlenmiş parametrelere ek bir şey verilmez.

## Neleri kanıtlayabilirsiniz {#what-you-can-prove}

Kodlama, sıfır argümanlı varyantlar (enumlar) üzerinde ifade
edilebilen her iddiayı destekler:

### Yansıma ve özdeşlik {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Ayrıklık {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Bir ayrıklık aksiyomu kullanır.

### Kapsayıcılık {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

`c` için kapsayıcılık hipotezini kullanır.

### Değilleme tabanlı durum eleme {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Kapsayıcılık ile `requires` koşulundan türetilir.

### Varyantlar üzerinde örüntü eşleme {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

Eşleme çeviricisi, yapıcı özdeşliğini her dal boyunca yaymak için
ayrıklık aksiyomlarını kullanarak bir `ite` zincirine indirger.

## Kapsam ve sınırlar {#scope-and-limits}

**Kapsam içi** (tam otomasyon):

* Sıfır argümanlı varyantlar — yükü olmayan `type T is A | B | C;`.
* İkili eşitlik / ayrıklık iddiaları.
* Bildirilen yapıcılar üzerinde kapsayıcılık iddiaları.
* Sabit veya yapıcı başvurusu ayırıcılarına sahip `match` ifadeleri.
* Yukarıdakilerin birleşimleri — `requires`/`ensures` zincirleri,
  tümeller, tikeller, gerektirmeler.

**Mevcut kısıtlamalar** (sıfır argümanlı yapıcı kodlaması tarafından işlenmez):

* Yük argümanlı varyantlar — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  Mevcut kodlama, yapıcı başvuruları farklı SMT sembolleri olduğu
  için `Maybe.None != Maybe.Some` ifadesini belirtebilir; ancak bir
  `Maybe.Some(v)` terimini ayrıştırıp `v` üzerinde akıl yürütemez.
* Yapıcı argümanlarına göre yapısal eşitlik — iki `Cons(1, [2,3])`
  teriminin bileşenleri eşit olduğu için eşit olması.
* Tümevarımsal özyineleme ilkeleri — durum bazlı akıl yürütmeye
  indirgenen `∀c: T. P(c)`.

Bu tür iddialar için `@verify(certified)` stratejisini veya açık durum
gövdelerine sahip bir `proof by induction` gövdesini kullanın; alttaki
çözücü katmanı yerel ADT veri türü desteğine sahiptir
(`@verify(synthesize)` düzeyinde SyGuS yolu üzerinden etkinleştirilir).
Verum ayrıca tür çeviricisi aracılığıyla `Type::Variant` için gerçek
SMT veri türleri üretir — her varyant yük-türlü alanlara sahip bir
yapıcıya dönüşür ve yapısal olarak özdeş varyant türleri aynı tür
(sort) altında önbelleklenir.

## Kayıt defteri nasıl doldurulur {#how-the-registry-is-populated}

Her doğrulama geçişinin başında `verify_cmd::verify_module`, gövdesi
`TypeDeclBody::Variant` olan her `ItemKind::Type` bildirimini dolaşır
ve iki şey toplar:

1. Bir **ayrıklık aksiyomları** listesi (varyant türü başına N·(N−1)/2).
   `register_axiom` aracılığıyla kanıt motoruna aktarılır; her
   `try_smt_discharge` çözücü bağlamında öne sürülür.
2. Bir **(tür-adı, yapıcı-adları)** kayıt defteri. `register_variant_type`
   aracılığıyla motora kaydedilir; bir teorem parametresi varyant olarak
   türlendiğinde hipotez detaylandırma geçişi
   (`variant_exhaustiveness_hypotheses`) tarafından başvurulur.

Standart kütüphaneye özel sabit kodlama yoktur — aynı mekanizma
kullanıcı tanımlı türlere, standart kütüphane türlerine (`Maybe`,
`Result`) ve dış derlem türlerine farksız biçimde uygulanır.

## Sağlamlık {#soundness}

Kodlama tasarım gereği tutucudur:

* Ayrıklık aksiyomları `T.A != T.B` bildirir — bu, farklı sözdizimsel
  yapıcılar için farklı değerler kullanan herhangi bir yorumlama için
  sağlamdır; bu da dilin bildirilen anlambilimidir.
* Kapsayıcılık aksiyomları bildirilen yapıcılar üzerinde bir tikel
  bildirir — herhangi bir kapalı varyant türü için sağlamdır. Verum'un
  bu katmanda açık/genişletilebilir varyantları yoktur.
* Yanlış iddialar başarısız olur:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (`Color.Blue` atlandığında) doğru biçimde `c = Color.Blue` karşı örneğini
  raporlar.

Yanlış-teorem sağlamlık gerileme testleri, bildirilen herhangi bir yapıcının
atlanmasının yükümlülüğün eksik varyantı karşı örnek olarak vererek
reddedilmesine yol açtığını doğrular.

## Uygulama işaretçileri {#implementation-pointers}

* `proof_verification` modülü:
  * `variant_disjointness_axioms(module)` — aksiyom üretimi.
  * `variant_exhaustiveness_hypotheses(theorem, map)` — teorem başına
    hipotez detaylandırma.
* `proof_search` modülü:
  * `ProofSearchEngine::register_axiom` — modül düzeyinde aksiyom kanalı.
  * `ProofSearchEngine::register_variant_type` — varyant kayıt defteri.
  * `try_smt_discharge` — öne sürme noktası.
* `translate` modülü:
  * Alan erişim kolu, `c == Color.Red` ifadesinin her iki tarafının da
    aynı SMT sembolünü göstermesi için `Type.Variant` (büyük harfli
    alıcı) ile kayıt alanı erişimini ayırt eder.

## İleri okuma {#further-reading}

* [SMT yönlendirme](smt-routing.md) — çözücü bağdaştırıcılarının nasıl
  dağıtıldığı.
* [İyileştirme yansıması](refinement-reflection.md) — çözücü düzeyinde
  kullanıcı işlevi açılımı.
* [Kanıtlar](proofs.md) — taktik yüzeyi ve kanıt gövdesi biçimleri.
