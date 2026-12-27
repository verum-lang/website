---
sidebar_position: 9
title: Evrenler ve seviye denetimi
description: "Type(n) hiyerarşisi, önerme evrenleri, seviye kısıtları ve evren çok biçimliliğinin sınırları."
locale: "tr"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/tr/docs/language/universes"
---

# Evrenler {#universes}

Bir evren (universe) türleri sınıflandırır. `Int` ve `Bool` gibi sıradan
değer türleri, kısaca `Type` olarak da yazılan `Type(0)` evrenine aittir.
`Type(0)` evreninin kendisi `Type(1)`'e; `Type(1)` ise `Type(2)`'ye aittir ve
bu böyle devam eder.

Çoğu program hiçbir evren ek açıklamasına ihtiyaç duymaz:

```verum
fn identity<A>(value: A) -> A { value }
```

Evren seviyeleri, bir API türleri kabul ettiğinde veya bir kanıt türler
üzerinden niceleme yaptığında anlam kazanır. Bir türü onu içeren evrenden
ayırt ederler; bir evren kendisinin elemanı değildir.

## Hızlı başlangıç {#quick-start}

Çalıştırılabilir bir programda `Type` düzeyindeki bir kaydı (`Identity<T>`) ve
genel yapıcıyı (`wrap<T>`) sıradan `Type 0` değerleri üzerinden parametreleştirin:

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## Hiyerarşi {#the-hierarchy}

| İfade | Onu içeren evren |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

Matematiksel gösterimde `Type(n) : Type(n + 1)` biçimindedir. Bu bir oluşum
kuralıdır ve **kümülatiflikten (cumulativity)** farklıdır: gereken seviye
eşitsizliği sağlandığında, daha alt bir evrene ait bir tür daha yüksek bir
evrende ele alınabilir. Her iki kural da bir seviyenin kendi ardılıyla
özdeşleştirilmesine izin vermez.

Somut ek açıklamalar negatif olmayan tam sayı seviyeleri kullanır:

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Bu örnek tür düzeyinde bir imzayı denetler. Keyfî türler için bir çalışma
zamanı temsili veya kanıtları incelemeye yönelik bir işlem tanımlamaz.

## Seviye ifadeleri ve kısıtları {#level-expressions-and-constraints}

Dahili seviye temsili sabitler, değişkenler, ardıl (successor) ve maksimum
işlemlerini içerir. Ardıl ve maksimum, iç içe ifadeler dahil tüm işlenenlerini
eksiksiz biçimde korur. Bir değişkenin opak bir kimliği vardır: tanımlayıcısı
hiçbir zaman sayısal seviyesi olarak kullanılmaz.

Aşağıdaki denklemler seviye cebirini tanımlar; bunlar ek kaynak sözdizimi
değil, matematiksel gösterimdir:

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Bir seviye karşılaştırması ile bir kısıt çözümü farklı soruları yanıtlar:

- **Evrensel karşılaştırma:** İlişki her doğal sayı ataması için geçerli
  midir? Örneğin `u ≤ max(u, v)` geçerlidir; buna karşılık `u ≤ v`, bağımsız
  parametreler için doğrulanamaz.
- **Varoluşsal kısıt çözümü:** Toplanan her kısıtı sağlayan bir çıkarım
  meta değişkenleri ataması var mıdır? Atama kabul edilmeden önce özgün
  kısıtlara karşı denetlenmelidir.

Tek bir atama bulmak, bir ilişkinin her somutlaştırma için geçerli
olduğunun kanıtı değildir. Alt tür ve eşitlik denetimleri, çözülmemiş bir
değişkeni bir ilişki için kanıt olarak kabul etmez.

Gerçekleme, ifade boyutunu, arama işini ve temsil edilebilir çözücü
sonuçlarını sınırlar. Kaynak tükenmesi, eksik atamalar, döngüler ve
aritmetik taşma başarılı bir seviye denetimi üretemez. Başarısız olan
sınırlı bir arama, karşılık gelen sınırsız matematiksel problemin çözümü
olmadığı anlamına gelmez.

## Açık evren çok biçimliliği {#explicit-universe-polymorphism}

Somut `Type` ve `Type(n)` ek açıklamaları, evren çok biçimliliği
etkinleştirilmeden de kullanılabilir. `Type(u)` gibi sembolik ek
açıklamalar ise projenin tür sistemi yapılandırmasında
`universe_polymorphism` ayarını gerektirir:

```toml
[types]
universe_polymorphism = true
```

`universe_polymorphism` seçeneğini etkinleştirmek `[types].dependent = true`
(varsayılan olarak etkindir) ayarını gerektirir. Tür denetleyicisi API'si ve
anlamsal analiz aşaması bu ayara uyar; bağımsız `verum check` ve
`verum build` CLI çağrıları ise `Verum.toml` içinde ayarlanmış veya
`--universe-poly` ile verilmiş olsa bile şu anda `universe_polymorphism`
seçeneğini devre dışı bırakır.

Bir bildirim bir seviye adı tanımlar; ek açıklamalar bu adı sözcüksel
kapsam içinde çözümler:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Alternatif bağlayıcı yazılımı `u: Level` şeklindedir. Bir seviye parametresi
ne bir çalışma zamanı değeridir ne de sıradan bir türdür. Bildirilmemiş bir
seviye hata verir ve `u` adını kullanan iki ilgisiz bildirim ayrı kimliklere
sahip olur. Her çağrı, bildirimin seviye parametreleri için taze çıkarım
değişkenleri alır. Tek bir parametrenin yinelenen kullanımları o çağrının
ikamesini paylaşır; bağımsız çağrılar ise çıkarılan bir seviyeyi paylaşmaz:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

Fonksiyon gövdesi denetlenirken parametre katı (rigid) kalır. Bir gövde,
tek bir çağrı onlara aynı değeri atayabildiği için bağımsız olarak bildirilen
seviyeleri eşitleyemez. Benzer şekilde, `Type(2)`'den bir değeri `retain_at`
üzerinden geçirmek, onu `Type(1)` olarak döndürmeyi haklı çıkarmaz.

Çağrılabilir (callable) bir sınır, kendisini çevreleyen fonksiyonla aynı
seviyeye atıfta bulunabilir:

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Burada `F: fn() -> Type(u)`, çağrılabilir bir öğeyi çağırmanın sonucunu
kısıtlar; bu bir `F: Type(u)` oluşum sınırı değildir. Fonksiyon gövdesi ve
çağrılabilir sınırları her çağrıda tek bir seviye ikamesini paylaşır.
Adlandırılmış fonksiyonlar ve kapanışlar (closures) bu sınırı sağlamalıdır;
açık bir kapanış dönüş ek açıklaması gereken sonucun yerini alamaz. Çok
biçimli bir fonksiyonun değiştirilemez bir takma adı, bildiriminin
niceleyicilerini ve sınırlarını korur. Türlendirilmiş fonksiyon değerleri ve
yüksek mertebeden argümanlar, çevreleyen türleri çıkarılana kadar bekleyen
yükümlülükleri korur.

Serbest fonksiyon içe aktarmaları, seviye niceleyicilerini kaynak modüller ve
türlendirilmiş kütüphane üst verileri boyunca korur. Bir üst veri imzası,
kaynak denetim kuralları kullanılarak kendi sahibi olan modülde
ayrıntılandırılır. Eski arşiv şemaları ve hatalı biçimlendirilmiş seviye
bağlayıcıları kütüphanenin yeniden derlenmesini veya düzeltilmesini gerektirir;
bunlar kısıtlanmamış türler olarak yorumlanmaz. Kütüphane üst verisi
yayımlanırken, taşınan bir serbest fonksiyon imzası seviye ek açıklamaları ve
sözleşmeler dahil olmak üzere kendisini bildiren kaynakla denetlenir. Kısa
bir ad ve onun tam sahip-nitelikli yazılışı aynı bildirimi tanımlar; başka bir
modüldeki eşleşen bir sonek ise tanımlamaz. Yalnızca ad ve parametre sayısını
eşleştirmek yeterli değildir.

Çağrı çıkarımı, denetlenen ikame bileşimi ve döngü algılama ile yapısal
seviye eşitliklerini işler. Maksimum ifadeleri üzerinde daha genel bir arama
gerektiren denklemler reddedilebilir. `A: Type(u)` gibi evren türü (kind)
sınırları, evren taşıyan yüksek dereceli imzalar ve bağımsız evren taşıyan
yöntem üst verileri, oluşum ve bağlayıcı kuralları denetim boyunca tam
olarak taşınana kadar reddedilir. Adlandırılmış bir bildirimdeki yönteme
yerel seviye bağlayıcıları da dahil olmak üzere adlandırılmış evren
parametreleri, kütüphane üst verilerinde hâlâ desteklenmemektedir. Evren ek
açıklamalı sabitler ve statikler de desteklenen bir bildirim taşıyıcısı
gerektirir.

Kütüphane üst verileri, adlandırılmış kayıt alanlarındaki ve protokol
imzalarındaki somut evren ek açıklamalarını korur. Taşınan alan ve yöntem
ek açıklamaları kendi sahibi olan modülde ayrıntılandırılır; sıradan tür
argümanları evren seviyelerinden ayrı kalır. Derleyici ve dil servisi
tüketicileri aynı bildirim yükleyicisini kullanır. Örneğin:

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Bu bildirimi içe aktarmak hem `value` alanının seviyesini hem de `extra`
alanının argümanını korur. `read` fonksiyonunu `Type(0)` döndürecek şekilde
değiştirmek reddedilir. Protokol sonuç ek açıklamaları, nitelikli protokol
sınırları üzerinden yapılan çağrılar da dahil olmak üzere aynı seviye
denetimlerini alır. Arşiv okuyucusu, taşınan bildirimi tanımlayıcının yapısal
düzenine karşı denetler ve tek bir sahip için çakışan bildirimleri reddeder.
Adlandırılmış içe aktarmalar, joker karakter içe aktarmaları ve yeniden dışa
aktarma zincirleri, kütüphane üst verilerinde kanonik bildiren türü korur.
Özel tür içe aktarmaları ve yeniden adlandırılmış bağlamalar bildirimin
modülüne yerel kalır: aynı ada sahip ilgisiz bir tür, eksik bir içe
aktarmayı sağlayamaz. Çakışan bildirim üst verileri veya değişmiş bir içe
aktarma ortamı, önbelleğe alınmış bir tür yeniden kullanılmadan önce
reddedilmelidir. Başarısız bir bildirim yüklemesi, sonraki bir arama için
geçici türünü veya varyant yapıcılarını onaylayamaz. Bu denetimler, her
arşiv yolunda genel protokol veya ilişkili tür eşitlik sınırlarının eksiksiz
taşınmasını ve zorlanmasını sağlamaz; ayrıca her çalışma zamanı düzenini
veya bütün bir derleyiciyi kanıtlamaz.

### Tür değerli bir alana sahip kayıtlar {#records-with-a-type-valued-field}

`Type` türündeki daha önceki bir alan, sonraki bir alanın türünü
belirleyebilir. Bu örnekte, `carrier` için `Int` seçmek, `witness` için
`Witness<Int>` türünde bir değer gerektirir.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

Bildirim bağımlılığı kurar. Adlandırılmış argümanlar her iki sırada da
görünebilir. `repack` içinde her iki izdüşüm de aynı değiştirilemez
bağlamadan gelir. İkinci bir `y: &Pack` parametresi verildiğinde,
`x.witness` yerine `y.witness` koymak başarısız olur çünkü iki taşıyıcının
kurulmuş bir eşitliği yoktur.

`repack_alias` içinde denetleyici, `forward`'ın gövdesini girdisine geri
izleyebilir. Değiştirilemez bir yerel takma ad bu kimliği korur. Bir yardımcı
fonksiyon iki referans arasında seçim yaparsa, dönüş türü tek başına tanığı
hangi taşıyıcının sağladığını belirleyemez. Denetleyici bu sonuç üzerinden
yapılan bağımlı bir izdüşümü reddeder.

Bir taşıyıcıyı değiştirmek için yeni taşıyıcıya yönelik bir tanıkla birlikte
eksiksiz değişimi yapılandırın. Eski bir tanığı miras alan bir yayma (spread)
ifadesi aynı denetimi sağlamalıdır. Taşıyıcıya doğrudan yazmalar ve o alanın
değiştirilebilir ödünç almaları reddedilir. Bağımlı izdüşümler için
değiştirilemez bir yerel değer veya paylaşılan bir referans kullanın.
Değiştirilebilir bir bağlama eksiksiz bir değişim alabilir. Bir izdüşüm bir
tanığın türünde alıcıyı tanımladığında, o alıcı üzerinde `&mut self` alan bir
yöntemin çağrılması da reddedilir. `&self` ile bildirilen bir yöntem ise onu
inceleyebilir. Aynı kural, alıcı bir alan olduğunda veya yöntem bir protokol
sınırından geldiğinde de geçerlidir.

Standart kütüphane bu ilişkiyi `core.math.hott.NType` içinde kullanır.
`truncation` alanı `IsTrunc<carrier, N>` türündedir; dolayısıyla hem
alıcının taşıyıcısı hem de tam sayı kesme (truncation) indeksi önem taşır.
Alanlar modül görünürlüğüne sahiptir.

VBC arşivleri taşıyıcıyı bildiren kaydı ve alan konumunu korur; ayrıca
jenerik parametre sırasındaki `meta` indeksi `N`'i muhafaza eder. Bu,
bildirimi korur; tam bir bağımlı tür yürütmesi sağlamaz. İkame edilmemiş bir
alan-türü izdüşümüne sahip çalıştırılabilir kod, yorumlayıcı ve AOT
tarafından reddedilir. Bir taşıyıcı bağımlılığını gizleyebilecek belirsiz
jenerik argümanlar da, tür veya değer rolleri hedef bildirimden
belirlenene kadar reddedilir.

Denetlenmiş bir imza, keyfî türler için bir çalışma zamanı temsili sağlamaz.
Seviye cebiri de `imax`, sonsuz seviyeler veya `Type(...)` içinde keyfî
aritmetik desteği ima etmez.

## Önermeler ve hesaplama {#propositions-and-computation}

`Prop` önermeleri sınıflandırır; `Bool` ise ayırt edilebilir `true` ve
`false` değerlerine sahip bir veri türüdür. Bir Boole ifadesini denetlemek
ile bir önermenin kanıtını yapılandırmak farklı işlemlerdir.

Evren tabakalandırması (stratification) tek başına ne kanıt ilgisizliğini
(proof irrelevance) ne de güvenli kanıt silmeyi (proof erasure) kurar.
Bunlar kanıt denetleyicisinin eşitlik ve eleme (elimination) kurallarına ve
yürütme arka ucuna bağlıdır. Bu nedenle, başarılı bir evren denetiminden
kanıt terimleri arasında keyfî bir eşitlik veya bir kanıtı çalışma zamanı
verisine indirgeme izni çıkarmak hatalı olur.

Denetlenmiş kanıt yapılandırması için [Kanıt DSL](./proof-dsl.md) sayfasına
ve sıradan değerler üzerindeki yükümlülükler için
[iyileştirme türleri](./refinement-types.md) sayfasına bakın.

## Doğrulama sınırı {#verification-boundary}

Seviye gerçeklemesi, bir sabit ve değişken-artı-ofset terimlerinden oluşan
sonlu bir normal form kullanır. Bağımsız Lean kanıtları, normalleştirme
anlambilimini ve evrensel sıralama kuralının sağlamlığını kurar. Yeniden
oynatma (replay) denetimleri, bir seviye eşitsizliği türetmeden önce
üretilen bir normal formu değişken kimlikleri ve iç içe işlenenler dahil
olmak üzere tam kaynak ifadesine bağlar. İlgisiz bir tanık farklı bir
ifadeyi onaylayamaz.

Bağımsız yeniden oynatma ayrıca tam bildirimden-meta-değişkene eşlemesini
ve yerel somutlaştırmanın ürettiği çözümlenmiş seviye ifadelerini de denetler.
İkame teoremi, açık değerleme uzlaşısı altında gösterimi (denotation)
korur; çözülmemiş meta değişkenler evrensel olarak nicelenmiş kalır.
Çözülen örnekler için, sağlanan atama bir denklem onaylanmadan önce her
bağlamaya karşı denetlenir. Bu, geçerli bir ikameyi bir çözücünün başarı
bayrağından ayırır.

Bu sonuç seviye cebiri ve onun denetlenmiş tanıklarıyla ilgilidir. Tüm
derleyicinin, çalışma zamanının, çok biçimli ayrıntılandırıcının veya dil
tutarlılığının kanıtı değildir. Benzer şekilde, bir SMT çözücüsünün başarı
durumu tek başına bir evren atamasını onaylamaz: gerçekleme özgün kısıtları
ve ortaya çıkan ikameyi yeniden değerlendirir.

## Ayrıca bakınız {#see-also}

- [Bağımlı türler](./dependent-types.md)
- [İyileştirme türleri](./refinement-types.md)
- [Kanıt DSL](./proof-dsl.md)
- [Dilbilgisi başvurusu — Türler](../reference/grammar-ebnf.md#2-7-types)
