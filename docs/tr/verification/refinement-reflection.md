---
sidebar_position: 2
title: "İyileştirme Yansıtması"
description: "Saf işlevler SMT tanımlarına dönüşür; böylece iyileştirmeler ve teoremler programınızın zaten kullandığı söz dağarcığıyla konuşabilir."
locale: "tr"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/tr/docs/verification/refinement-reflection"
---

# İyileştirme Yansıtması {#refinement-reflection}

İyileştirme yüklemleri ve teorem hedefleri kendi işlevlerinizi çağırabilir —
ancak doğrulama motoru bir çağrının ne *anlama geldiğini* yalnızca işlev SMT
mantığına **yansıtılmışsa (reflected)** bilir. Yansıtma, Verum’un iyileştirme
söz dağarcığını bir programın zaten tanımladığı yüklemlerle genişletme yoludur.

Bu sayfa nelerin yansıtıldığını, yansıtılan bir işlevin neye dönüştüğünü
ve yansıtma sınırının nerede durduğunu açıklar.

## Hızlı başlangıç {#quick-start}

Saf, bağlamsız bir yüklem (`is_even`) tanımlayın ve bunu doğrudan bir
`@verify(formal)` son koşulunun (`where ensures is_even(result)`) içinde
kullanın:

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## Sorun {#the-problem}

İyileştirme dili bilerek karar verilebilirdir: aritmetik, boole değerleri,
karşılaştırmalar. `self.len() > 0` ifadesinin fazladan açıklama
gerektirmemesinin nedeni budur.

Gerçekçi değişmezler alan yüklemleri gerektirir. Bir tanık eksiksiz mi? Bir
ağaç dengeli mi? Bir yapılandırma katman koşullarını sağlıyor mu? Bunlar
size aittir; doğrulama motoru söylenmedikçe bunları bilmez.

*Nasıl* söylendiği önemlidir. Yansıtılmamış bir `p(w)`, doğrulama motoruna
tanımlayıcı aksiyomu olmayan opak bir uygulama olarak ulaşır: ondan söz eden
hedefler ne doğru ne de yanlıştır, kısıtsızdır — bu da olgu bir hipotez olarak
kelimesi kelimesine mevcut olduğunda bile kanıtlanamamış bir hedef olarak
ortaya çıkar.

## Neler yansıtılır {#what-gets-reflected}

Yansıtma otomatiktir — yazılacak bir öznitelik yoktur. Modüldeki her işlev
yansıtıcıya sunulur ve şu özelliklere sahip olduğunda bir tanımlayıcı aksiyom
alır:

- **Bağlamsızdır** — hiç bağlam bildirmez (`using [...]` bir işlevi elverişsiz
  kılar; sonucu enjekte edilen duruma bağlı olabilir).
- **Gövdeli ve parametrelidir** — sıfır argümanlı işlevler açılmış tanımlardan
  ziyade sabitlerdir ve gövdesiz bildirimlerin açılacak bir şeyi yoktur.
- **Tek bir ifadeye katlanabilir** — gövde tek bir ifadedir ya da deyimleri
  `let` bağlamaları, yerel olarak tanıtılan değişkenlere yalın `=` yeniden
  atamaları, erken dönüş koruyucuları (`if c { return e; }`) ve sabit
  döngü sayılı `while` döngülerinden (katlamanın 256 deyimlik ve varsayılanı
  200.000 düğüm olan `VERUM_FOLD_TERM_BUDGET` düğüm sayısı bütçeleri içinde
  açılan) oluşan bir kuyruk ifadesiyle biten bir bloktur.
- **İfade edilebilir** — katlanmış gövde aşağıdaki SMT-LIB parçasına çevrilir.

`pure` olarak bildirilen (ve `async`, üreteç, `extern` veya `throws` olmayan)
bir işlev katlanamayan veya çevrilemeyen bir gövdeye sahip olduğunda — örneğin
dinamik sınırlı bir döngü veya desteklenmeyen bir işleç — yansıtma, tanımlayıcı
aksiyomu olmayan bir **opak bildirim** `(declare-fun f (S…) R)` yayar. Bu,
eşleşikliği (`f(x) == f(x)`) korur ve sağlam olmayan bir aksiyom riskine
girmeden `f`’yi adlandıran hedefleri iyi biçimli tutar. `pure` olmayan, sıfır
argümanlı, gövdesiz veya bağlam taşıyan işlevler tamamen reddedilir. Hiçbir
zaman yanlış bir aksiyom yayılmaz — çevirici yaklaşıklama yapmak yerine
reddeder ya da opak kalır.

```verum
// Yansıtılır: saf, tek ifade, parametreli.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Yansıtılır: `let` bağlamaları kuyruğa katlanır.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Yansıtılır: erken dönüş koruyucuları iç içe `if … else` olur;
// sözlüksel bir karşılaştırma da böyle yazılır.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Yansıtılır: bir kayıt tanığı üzerinde alan erişimi.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Yansıtılır: diğer yansıtılan işlevler üzerinde bir birleşim.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## Çeviricinin ifade ettikleri {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` şunları kapsar:

| Verum | SMT-LIB |
|---|---|
| tam sayı / mantıksal / kayan nokta değişmezleri | `42`, `true`, `3.5` |
| parametreler ve değişkenler | yalın semboller |
| `+ - * / %` | `+ - * div mod` |
| tam sayılar üzerinde `& \| ^` | 64 bit işaretli `int2bv` / `bv2nat` gidiş-dönüş |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| sıfır argümanlı varyantlar üzerinde `match k { K.A => …, K.B => … }` | `(= k path_K.A)` ile korunan sağdan sola `ite` zinciri |
| yük bağlayan `match r { K.A(x) => … }` | `x`, `(Verum!payload!K!A!0 r)`’ye bağlı olarak `(Verum!is!K!A r)` ile korunur |
| `let x = e; …` ve yalın yerel yeniden atama `x = e;` | ardından gelenlerin içine yerine konur |
| `if c { return t; } rest` | `(ite c t rest)` |
| sabit döngü sayılı `while` döngüsü | koşul mevcut bağlamalara karşı sabit katlanarak açılır |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (demet veya newtype konumsal erişimi) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (indisleme) | `(Verum!index!<Sort> xs i)` |
| zincirler dahil `p.method(args)` | `(Verum!method!P!method p args…)` |
| `e as T` (genişleten tür dönüşümü) | doğrudan `e`’yi çevirir |

Yük taşıyan bir yapıcı bir sabit değildir, dolayısıyla kolu bir sabitle
eşitlik sınaması yapamaz. İncelenen değer üzerinde bir **ayırt edici
(discriminant)** — bir yüklem — ve her yük konumu için bir **izdüşüm
(projection)** alır; yanında üç olgu bulunur: bir yapıcı geçerlidir, ikisi
birlikte geçerli olmaz ve sıfır argümanlı bir yapıcının ayırt edicisi tam
olarak sabitiyle eşitliktir. Sonuncusu, her iki türden kolu karıştıran bir
`match`’in kendisiyle tutarlı kalmasını sağlar.

Kayıt, konumsal, indis ve yöntem satırları, bir **kayıt tanığı**,
**newtype** veya **protokol alıcısı** üzerindeki bir yüklemin hiç
yansıtılabilmesini sağlayan şeydir. Bunlar alıcının çeşidi (sort) üzerinde
yorumlanmamış izdüşüm sembollerine indirgenir: doğrulama motoru alanın
*değeri* hakkında hiçbir şey öğrenmez, yalnızca bir alıcının her zaman tek
bir değere izdüşümlendiğini öğrenir — bu da bir alan-tümel evetlemesi gövdesi
ile aynı alıcı hakkındaki bir hipotezin buluşabilmesi için tam olarak gereken
şeydir.

Bu parçanın dışında kalan her şey — döngü sayısı sabit olmayan `while`
döngüleri, bileşik atamalar (`+=`), alanlara veya indislere yazmalar,
yapıbozucu `let` örüntüleri, korumalı eşleme kolları, tek bir değer
döndürmekten fazlasını yapan bir `if` bloğu veya katlama bütçelerini aşan
bir gövde — yanlış çevirmek yerine opak bir bildirime geri düşer (`pure`
işlevler için) veya yansıtmayı reddeder. Bir işlevin hangi geçide takıldığını
görmek için `VERUM_LOG=debug` ile çalıştırın:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

`let`, yerel yeniden atama ve koruyucu satırları doğrulama motorunun daha
sonra güvendiği bir gövdeye yapılan yerine koymalardır; bu nedenle SIRALARI
sözleşmenin bir parçasıdır: bir koruyucu kendisinden önce yazılan bağlamalarla
katlanır ve sonrasındakilerin hiçbiriyle katlanmaz, çünkü bir koruyucuyu
izleyen bir bağlamaya yalnızca koruyucu tetiklenmediğinde ulaşılır — ki bu da
tam olarak o koruyucunun dönüştüğü `else` dalıdır.

## Çeşitler (Sorts) {#sorts}

Yansıtılan bir imza, hedef tarafının adlandırdığı aynı çeşitleri
adlandırmalıdır; aksi halde ikisi çelişen semboller yayar ve doğrulama motoru
bunları ilişkisiz sayar. Bu nedenle her iki çevirici de tek bir yetkiden
yanıt verir:

| Verum türü | Çeşit (Sort) |
|---|---|
| `Int` ve tam sayı ailesi | `Int` |
| `Float` ailesi | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | `T`’nin çeşidi — her üç referans katmanı da gönderilenin olgularını taşır |
| iyileştirilmiş türler `T{ ... }` | `T`’nin çeşidi |
| bir kayıt, varyant, newtype veya genel örnekleme (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, yorumlanmamış |
| bir varyant sabiti `K.A` | `Verum!K` — parametrelerinin taşıdığı aynı çeşit |
| `fn f<T>(x: T)` içindeki işlevin kendi yalın tür parametresi `T` | `Int` |
| diğer tüm adsız yapısal türler | `Verum!<Tag>` — hedef çeviricisiyle paylaşılan şekil etiketi |

Programın bildirdiği bir tür **kendi adı altında** opaktır, asla skaler
değildir. Bu ayrım yük taşıyıcıdır: bir kayıt yerine `Int` koymak, bir
izdüşümü anlamsız bir aritmetiğe dönüştürür ve bir çözüm motoru bunun
hakkında ilişkisiz şeyleri "kanıtlayabilir". `Hash<32>` veya `List<Authority>`
gibi genel örneklemeler, alan ve yöntem izdüşümlerinin örneklemeler arasında
çözümlenebilmesi için temel yapıcılarının (`Verum!Hash`, `Verum!List`) opak
çeşidini paylaşır.

Bir işlevin kendi yalın tür parametresi (`fn ident<T>(x: T) -> T` içindeki
`T`) öteki yarıdır: modülde bildirilen nominal bir tür yerine çağıranın
türünü temsil eder; dolayısıyla her iki tarafın her çağrı yerinde uzlaşması
için hem yansıtılan imza hem de hedef tarafı onu `Int` ile eşler.

Bir modülün BAĞLADIĞI (MOUNTS) türler bildirilmiş sayılır: şekiller yalnızca
doğrulanan dosyadan değil, denetimin yüklediği her modülden gelir.

## Yansıtılan bir işlev neye dönüşür {#what-a-reflected-function-becomes}

İşlev başına iki satır, artı gövdesinin gereksinim duyduğu bildirimler:

```smt2
; gövdenin bağlı olduğu bildirimler
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; işlevin kendisi
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Çeşit bildirimleri onları kullanan işlevlerden önce yayılır ve birkaç
işlevden gelen özdeş bildirimler bir kez yayılır. Opak bir `pure` işlev,
`(assert (forall …))` aksiyomu olmaksızın yalnızca `(declare-fun …)`
satırını ve gereken `(declare-sort …)` satırlarını yayar.

## Kapanış geçidi {#the-closure-gate}

Bloğun hiç bildirmediği bir sembolü adlandıran bir gövde, doğrulama
motorunun yalnızca kusurlu olanı değil, **tüm** bloğu — modüldeki her
yansıtmayı — reddetmesine neden olur. Bu nedenle kayıt defteri kendini
çağrı grafiği altında kapatır: gövdesi ne bildirilmiş ne de yansıtılmış bir
şeye başvuran bir girdi düşürülür; bir girdiyi düşürmek onu çağıranları
açığa çıkarabileceği için bu işlem sabit noktaya kadar yinelenir.

Her düşürme bildirilir, asla sessiz kalmaz:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Bu uyarıyı "birleşim yansıtılamaz" biçiminde okumak yanlış sonuçtur — uyarı
başarısız olan *yaprağı* adlandırır. Yaprağı yansıtılabilir kılın (veya opak
bir bildirim alması için `pure` olarak işaretleyin); birleşim onu izleyecektir.

## Ne olduğunu görmek {#seeing-what-happened}

Bir hedef kapanmadığında, kanıtlayıcı kendini açıklar:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

İz, taktiği, karşılaştığı hedefi, bir lemmanın nasıl örneklendiğini ve —
birleştirme başarısız olduğunda — başarısızlığın her iki tarafını adlandırır.
Bunun ait olduğu daha geniş disiplin için
**[Kanıt dürüstlüğü](/tr/docs/verification/proof-honesty)** sayfasına bakın.

## Yansıtma sınırı {#current-boundary}

Yansıtma **özyinelemeli değildir**: gövdesi kendini çağıran bir işlev
açılmaz ve `decreases` ile denetlenen bir özyinelemeli kodlama yoktur.
Bu nedenle özyinelemeli veriler üzerindeki yapısal yüklemler (ağaç dengesi,
bir cons-list’in sıralılığı) açılmak yerine protokol yöntemleri veya kayıt
alanları olarak belirtilir ve izdüşümleri üzerinden akıl yürütülür.

Sabit olmayan döngü sayılarına sahip döngüler, korumalı eşleme kolları,
bileşik atamalar, alanlara veya indislere yazmalar ve daraltan tam sayı
dönüşümleri de benzer biçimde açılan parçanın dışındadır. Bir yüklemin
bunlara gereksinim duyduğu yerlerde, işlevi yansıtılmamış (veya `pure`
altında opak) tutun ve güvence altına aldığı olguları onu kullanan işlev
veya teorem üzerinde açık `requires` / `ensures` sözleşmeleri olarak belirtin.

## İlgili konular {#related}

- **[Aşamalı doğrulama](/tr/docs/verification/gradual-verification)** —
  on üç strateji ve SMT katmanının merdivendeki yeri.
- **[SMT yönlendirmesi](/tr/docs/verification/smt-routing)** — doğrulama
  yönlendirmesinin bir yükümlülüğü nasıl ve neden dağıttığı.
- **[Kanıt dürüstlüğü](/tr/docs/verification/proof-honesty)** — bir hükmün
  ne iddia etmesine izin verildiği ve nereden geldiğini nasıl söylemesi
  gerektiği.
