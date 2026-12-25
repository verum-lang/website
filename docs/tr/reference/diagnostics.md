---
title: "Tanılama Kodları"
description: "Karşılaşmanız en olası tanılama kodları, anlamları ve genellikle neyin bunlara yol açtığı."
locale: "tr"
canonicalId: "reference/diagnostics"
canonicalSha256: "824d8c73cf220b0c"
slug: "/tr/docs/reference/diagnostics"
---

# Tanılama Kodları {#diagnostic-codes}

Her derleyici tanılaması kararlı bir kod taşır:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Bu sayfa tüm kodları değil, karşılaşmanız en olası kodları kapsar —
derleyicinin kendi kayıt defteri bundan çok daha fazlasını içerir ve
`verum explain <code>`, burada listelenmiş olsun ya da olmasın her kod için
açıklamayı yazdırır.

Kodlar kategoriye göre gruplanmıştır ve sayı aralığı programı hangi aşamanın
reddettiğini söyler. Bu genellikle nereye bakacağınızı bilmek için yeterlidir:
bir `E1xx`, derleyicinin bir adı bulamadığı anlamına gelir, yani sorun bir
`mount` veya yazım hatasıdır; bir `E4xx`, her şeyi bulduğu ve türlerin
uyuşmadığı anlamına gelir.

| Aralık | Kategori | Aşama |
|--------|----------|-------|
| `E0xx` | Ayrıştırma | Sözcük çözümleme ve ayrıştırma |
| `E1xx` | Ad çözümleme | Adları bildirimlere bağlama |
| `E2xx` | Modül | `mount` çözümleme ve görünürlük |
| `E3xx` | Bellek | CBGR: taşımalar, ödünç almalar, yaşam süreleri |
| `E4xx` | Tür | Çıkarım, birleştirme, protokoller |
| `E5xx` | Doğrulama | Sözleşmeler, iyileştirmeler, SMT |
| `E6xx` | Bağlam | `using [...]` bağımlılık sistemi |
| `E7xx` | Eşzamansızlık | Gelecekler, görevler, iptal |
| `E8xx` | FFI | Yabancı sınır ve ABI |
| `E9xx` | Dahili | Derleyici hataları — lütfen bildirin |

## Dört basamaklı kodlar farklı bir şemadır {#four-digit-codes-are-a-different-scheme}

`E` harfinden sonra DÖRT basamak içeren bir kod yukarıdaki tabloyu izlemez ve
onu öyleymiş gibi okumak sizi yanlış aşamaya yönlendirir: `E0101` bir ayrıştırma
hatası değil, bir **bellek** hatasıdır.

    error<E0101>: use-after-free detected          ← bellek, E0xx ayrıştırma değil
    error<E0900>: denied lint: unstable intrinsic  ← lint, üç basamaklı tablonun
                                                     hiçbir aralığına girmeyen kategori

| Aralık | Kategori | Kodlar | Örnek |
|--------|----------|--------|-------|
| `E00xx` | Ayrıştırma / Dahili | 11 | `E0001` işlev gövdesi veya noktalı virgül beklendi |
| `E01xx` | Bellek | 3 | `E0101` serbest bırakma sonrası kullanım (use-after-free) algılandı |
| `E02xx` | Tür | 5 | `E0203` `?` işleneni hata türü dönüştürülemiyor |
| `E03xx` | Tür / Bağlam / Doğrulama | 19 | `E0307` gelişmiş protokol kısıtı karşılanmadı |
| `E04xx` | Modül / Ad / Ayrıştırma / Tür | 9 | `E0401` standart kitaplık önyüklemesi bir modül yüzeyini çözümleyemedi |
| `E05xx` | Lint / Doğrulama | 2 | `E0500` reddedilen lint (genel) |
| `E06xx` | Tür | 2 | `E0601` kapsayıcı olmayan örüntüler |
| `E07xx` | Bağlam / Dahili | 3 | `E0700` VBC kod üretimi yanlış girdi biçimi aldı |
| `E08xx` | Bağlam / Dahili | 4 | `E0800` VBC tekbiçimlendirme (monomorphization) yanlış girdi biçimi aldı |
| `E09xx` | Lint | 7 | `E0900` reddedilen lint: kararsız içsel |
| `E10xx` | Lint | 6 | `E1000` reddedilen lint: kullanılmayan aşama |

## Ayrıştırma ailesi onaltılıktır {#the-parse-family-is-hexadecimal}

Kırk sekiz kodda rakam beklediğiniz yerde bir HARF bulunur — `E0A0` ile `E0E2`
arası. Bunlar yazım hatası değildir. Ayrıştırma ailesi başından beri ONALTILIK
(hexadecimal) olarak numaralandırılmıştır: `E010`, 10 değil 16 numaralı
ayrıştırma hatasıdır ve `E0E2`, 226 numaralı ayrıştırma hatasıdır. `E0A0`
altındaki her kod yalnızca rakamlarla yazıldığı için sayfadaki hiçbir şey
tabanı ele vermez — bu yüzden aile, ta ki vermeyene kadar ondalık gibi okunur.

Bu 48 kodun her biri bir ayrıştırma hatasıdır, dolayısıyla ilk tablodaki `E0xx`
satırı hâlâ bakılacak doğru yerdir.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Aralık | Adet | İlk | Son |
|--------|------|-----|-----|
| `E0Axx` | 13 | `E0A0` ifadesiz fırlatma (throw) | `E0AC` geçersiz yield |
| `E0Bxx` | 16 | `E0B0` soysal tür argümanları kapanmamış açı | `E0BF` geçersiz tekli işleç |
| `E0Cxx` | 10 | `E0C0` etiketli değişmezde eksik dizgi | `E0C9` geçersiz let örüntüsü |
| `E0Dxx` | 6 | `E0D0` sonda ayırıcı | `E0D5` boş şekil parametreleri |
| `E0Exx` | 3 | `E0E0` rust anahtar sözcüğü kullanıldı | `E0E2` rust makro sözdizimi |

`E0Exx` aralığı Rust geçiş aralığıdır ve tam olarak üç kod genişliğindedir —
bir Rust anahtar sözcüğü (`E0E0`), bir Rust tür adı (`E0E1`), bir `name!(...)`
makro çağrısı (`E0E2`). Tüm kayıt defterinde açıklamasında Rust'tan söz eden
yalnızca bu üç kod vardır.

Kayıt defteri toplamda 361 kod içerir — 202 üç basamaklı, 111 dört basamaklı,
48 onaltılık. Aşağıdaki bölümler sıradan programların karşılaştığı üç basamaklı
aileleri kapsar; üç şemadan herhangi birindeki herhangi bir kod için
`verum explain <code>` kendi girdisini yazdırır ve `E0E2` için tüm
Rust'tan Verum'a eşleme tablosunu yazdırır.

## Ayrıştırma — `E0xx` {#parse-e0xx}

| Kod | Anlam | Üretilir mi? |
|-----|-------|--------------|
| `E001` | sonlandırılmamış karakter değişmezi | evet |
| `E002` | geçersiz kaçış dizisi | evet |
| `E003` | geçersiz sayı değişmezi | evet |
| `E004` | boş karakter değişmezi | evet |
| `E005` | geçersiz enterpolasyon sözdizimi | evet |
| `E006` | bilinmeyen belirteç/karakter | evet |
| `E007` | geçersiz kayan nokta değişmezi | **hayır** |

`E007`, üretim yeri olmayan bir kayıt defteri girdisidir: hatalı biçimlendirilmiş
bir kayan nokta sayısı, tam sayı değişmezi kodu tarafından veya onu izleyen
belirteçte `E001` tarafından bildirilir. Burada anılmasının nedeni kodun var
olması ve onu arayan bir okuyucunun neden hiç görünmediğini merak etmek yerine
bunu öğrenmesidir.

İlk seferde tuhaf okunduğu için ayrıca belirtmeye değer bir ayrıştırma hatası:
bir kayıt değişmezini doğrudan bir `match` incelenen ifadesine (scrutinee)
koymak, ayrıştırıcının değişmezin `{` karakterini match gövdesi olarak almasına
neden olur.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // önce bağlayın
match s { ... }
```

## Ad çözümleme — `E1xx` {#name-resolution-e1xx}

| Kod | Anlam | Üretilir mi? |
|-----|-------|--------------|
| `E100` | tanımsız değişken | evet |
| `E101` | tür bulunamadı — kapsamda o adda bir bildirim yok | evet |
| `E102` | bir işleve veya yönteme yanlış sayıda argüman | evet |
| `E103` | tür üzerinde alan bulunamadı | evet |
| `E104` | yinelenen tanım | **hayır** |
| `E105` | belirsiz ad — birkaç protokole işaret ediyor veya birden fazla modülden içe aktarılmış olabilir | evet |
| `E106` | çözümlenmemiş tür yer tutucusu | evet |

`E104`'ün üretim yeri yoktur — yeniden bildirim tür kodları tarafından
bildirilir. `E106` bu tabloda eksikti ve gerçekten tetiklenir: `E101`'den
(kullanım noktasında tanımsız tür) farklı olarak, bir türe *başvurulduğunda
ancak hiç tanımlanmadığında* aldığınız koddur.

`E102` ayrıca bir işlevi çok az argümanla çağırmayı da kapsar — ileti argüman
sayısını belirtir:

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103`, bir alan adı doğru *göründüğünde* dikkatlice okunması gereken koddur.
Türün böyle bir alana sahip olmadığı anlamına gelir — genellikle çağrı
noktasının izlemediği bir yeniden adlandırmadır (`pre_release` vs `prerelease`,
`peer_addr` vs `peer`).

## Modül — `E2xx` {#module-e2xx}

| Kod | Anlam | Üretilir mi? |
|-----|-------|--------------|
| `E200` | içe aktarma bulunamadı | **hayır** — aşağıya bakın |
| `E201` | döngüsel içe aktarma | evet |
| `E202` | görünürlük hatası — adlandırılan öğe bu modülden görünür değil | evet |
| `E203` | modül bulunamadı | **hayır** — aşağıya bakın |
| `E204` | döngüsel sabit bağımlılığı | evet |

:::note{title="Eksik içe aktarmalar ve modüller E401 ve E402 altında bildirilir"}
`E201` (döngüsel içe aktarma), `E202` (görünürlük hatası — modül ve alan
gizliliğini zorunlu kılar) ve `E204` (döngüsel sabit bağımlılığı) tür
denetleyicisi tarafından etkin olarak üretilir.

`E200` ve `E203` üretim yeri olmayan kayıt defteri girdileridir. Eksik modüller
ve eksik içe aktarılan semboller bunun yerine `E4xx` tür kodları altında
bildirilir:

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Bir `mount` deyiminde eksik bir modül için `E402` veya eksik bir sembol için
`E401` görürseniz aşağıdaki `E4xx` tablosuna başvurun — bu kodlar modül arama
hatalarına ek olarak birden fazla anlam taşır.
:::

Bir [kayıt alanı](/tr/docs/language/types#field-visibility) üzerinde `E202`
için türün herkese açık fabrikasını veya erişimcilerini kullanın. Derleyici
eksik [görünürlük üst verisi](/tr/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility)
bildirirse, bildiren cog'u kaynaktan yeniden derleyin.

## Bellek — `E3xx` {#memory-e3xx}

| Kod | Anlam |
|-----|-------|
| `E310` | ödünç alma çakışması; ayrıca taşıma sonrası kullanım, geçersiz dizin ve kaçabilecek bir `&checked` referansı |
| `E311` | alan zaten ödünç alınmış — bir alanı ödünç alınmışken kendisi ödünç alınamaz |
| `E312` | yaşam süresi hatası |
| `E313` | bir değer ödünç alınmışken taşınamaz |
| `E314` | ödünç alma çakışması |
| `E302` | döngüde kullanılan afin (affine) değer |
| `E303` | doğrusal (linear) değer tam olarak bir kez tüketilmedi |
| `E304` | birden fazla kez kullanılan afin (affine) değer |
| `E305` | başlatılmamış veya kısmen başlatılmış değer kullanımı |
| `E306` | yetkinlik ihlali |
| `E320` | yığın ayırma güvenli sınırı aşıyor |
| `E321` | sınırsız özyineleme algılandı |
| `E370` | özyinelemeli bir türde pozitiflik ihlali |

Bu tanılamaların zorunlu kıldığı üç katmanlı referans modeli için bkz.
[CBGR](../language/cbgr.md).

## Tür — `E4xx` {#type-e4xx}

Bunlardan dördü birden fazla anlam taşır. Tablo kayıt defterinin kendi
ifadesini verir, çünkü karşılaşacağınız genellikle ikinci anlamdır:

| Kod | Anlam |
|-----|-------|
| `E400` | tür uyuşmazlığı |
| `E401` | adlandırılan modülde bir ad bulunamadı; ayrıca geçersiz atama veya dönüştürme |
| `E402` | **modül bulunamadı**; ayrıca `Send` uygulanmamış ve karışık `Int`/`Float` aritmetiği |
| `E403` | sonsuz (kendi kendine başvuran) tür; ayrıca `Sync` uygulanmamış ve tanımsız işlev |
| `E404` | çıkarılan tür tam olarak belirlenemiyor — ek açıklama ekleyin; ayrıca eksik protokol uygulaması ve bilinmeyen alan veya yöntem |
| `E405` | protokol yöntemi uygulanmamış |
| `E406` | tür çıkarımı başarısızlığı |
| `E407` | dolaylılık (indirection) olmayan özyinelemeli tür |
| `E408` | bağımlı değer-argüman sayısı uyuşmazlığı |
| `E412` | değer bir işlev değil |
| `E413` | const soysal parametre uyuşmazlığı |
| `E414` | belirsiz tür: daha fazla bağlam olmadan çıkarılamaz |
| `E415` | ad bir tür değil |
| `E416` | `?` işlev dışında kullanıldı |
| `E417` | tür tanımları arasında döngü |
| `E418` | varoluşsal tür kapsamından kaçıyor |
| `E419` | varoluşsal sınır karşılanmadı |
| `E420` | çeşit (kind) uyuşmazlığı |
| `E421` | tür yapıcısı argüman sayısı uyuşmazlığı |
| `E422` | ilişkili tür çözümlenemiyor |
| `E423` | belirsiz ilişkili tür |
| `E424` | negatif sınır ihlal edildi |
| `E425` | özelleştirme (specialization) örtüşmesi |
| `E426` | yüksek dereceli (higher-kinded) sınır karşılanmadı |
| `E429` | her zaman eşleşmesi gereken bir konumda çürütülebilir (refutable) örüntü |

`E400`; değer, referans izni ve çağrılabilir özellik tür uyuşmazlıklarının yanı
sıra yöntem tür denetimi sırasında eksik yöntem ve çözümlenmemiş alıcı
hatalarını da kapsar.

### `E429` — örüntü eşleşmek zorundadır {#e429-the-pattern-has-to-match}

Üç konum tam olarak bir değere karşı tam olarak bir kez bağlanır; bu nedenle
orada kullanılan bir örüntü her seferinde eşleşmelidir: bir işlev parametresi
(çağıranın geçirdiği her şeyle eşleştirilir), düz bir `let` ve bir kavrama
(comprehension) ifadesinin `let` tümcesi (satır başına bir kez bağlanır).

```verum
let n = 5;
let 7 = n;                       // E429: bir değişmez birçok değerden yalnızca biriyle eşleşir
let 1..=9 = n;                   // E429: bir aralık, aynı itiraz
let 1 | 2 = n;                   // E429: bir veya-örüntüsü, bir seçenek başarısız olabilir

set{ y for x in xs let 7 = x }   // E429: tümce satır başına bir kez bağlanır
```

Çürütülebilir durumun kendi biçimi vardır — `let … else { … }` — ve bir
kavrama bağlamadan ÖNCE bir `if` tümcesiyle filtreler:

```verum
let Maybe.Some(x) = v else { return; };            // sorunsuz

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // önce filtrele
     let pair = email.split_once(&"@").unwrap() }  // sonra bağla
```

:::caution{title="Bir varyant örüntüsü henüz yakalanmaz"}
`else` olmadan `let Maybe.Some(x) = v;` hâlâ kabul edilir ve denetlenmemiş
bir yük bağlar — ardından `x` öğesinin bir alanını okumak null başvurusu
yapar. Bir varyant için çürütülebilirliğe karar vermek çözümlenmiş türü
gerektirir ve E429'u yükselten denetim örüntünün sözdizimi üzerinde çalışır:
adıyla yıkılan (destructure) tek varyantlı bir yeni tür (`let UserId(n) = id;`)
her zaman eşleşir ve yasal kalmalıdır. Bu diğer yarı tamamlanana kadar, türün
birden fazla varyantı olduğunda her zaman `let … else` yazın.
:::

Üç anlama sahip bir kod, bu sayfanın kullanılması amaçlandığı biçimde
aranamaz — numarayı değil iletiyi okursunuz. Bu aşırı yükleme, yukarıdaki
`E200`/`E203` kodlarının neden ölü olduğunun sebebidir: koşulları `E401`/`E402`
içine katlandı ve modül ad alanı öylece bırakıldı.

`E400` için hangi tür bilgisinin mevcut olduğunu belirlemek üzere iletiyi
okuyun.

**Derleyici alıcı türünü çıkaramıyor.** `item.consume()` ifadesinde alıcı
`item` değeridir. Daha önceki bir hata için tanımını denetleyin. Başlatıcıdaki
bir çağrı başarısız olduysa önce o çağrıyı düzeltip yeniden deneyin. Alıcı
kısıtlanmamış bir kapanış (closure) parametresiyse türünü sağlayın. İleti
somut bir türü ve eksik bir yöntemi adlandırdığında yöntem yazımını ve
kapsamdaki protokolleri denetleyin.

**Bir tür uyuşmazlığı**, beklenen türü ve ifadenin ürettiği türü adlandırır.
Yaygın durumlar şunları içerir.

**Bir kapsayıcı, öğesi değildir.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

Dizinleme öğeyi verir — `let y: Int = xs[0];` — ve `xs.len()` bir sayı
verir. Bir koleksiyon asla bir tam sayının yerine geçmez. Hangi türlerin
hangilerinin yerine geçebileceği ve kapsayıcıların neden hariç tutulduğu için
bkz. [Zorlama İşaretçileri](../language/coercion-markers.md).

**Bir toplam türü, yükü değildir.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Yok olma durumunun bir yanıtı olması için onu bilinçli olarak açın — `match`,
`unwrap_or`, `?`.

**İki kez sarılmış bir `Maybe`.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() ZATEN Maybe<Int> türündedir
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

Düzeltme, doğrudan `xs.first()` döndürmektir.

**Dolaylı bir çağrı çözümlenmiş bir imzaya ihtiyaç duyar.**

Derleyici saklanan bir işlevin türünü belirleyemediğinde, tanılama bir
parametreyi bire dayalı (one-based) konumuna göre tanımlar veya dönüş türünü
işaret eder. İşlevi oluştururken veya çağırırken sağlanan tür argümanlarını
denetleyin. Çözümlenmemiş bir ilişkili tür için bunu hangi protokol
uygulamasının sağladığını denetleyin. Bir tür iç içe geçme veya boyut sınırı,
derleyicinin imzayı denetlemeyi bitiremediği anlamına gelir.

**Yerel dizi erişimi bilinen bir depolama düzeni gerektirir.**

Sabit bir dizi sıkıştırılmış (packed) depolama veya liste gösterimi
kullanabilir. Uzunluğunu okumak veya bir öğeye erişmek için yerel derleyici
o işleme hangi düzenin ulaştığını bilmelidir. Her daldaki dönüş değerlerini ve
tanılamada adlandırılan işleve geçirilen argümanları denetleyin.

Bir işlev içindeki bir hata için VBC yönerge numarası, işlevin bayt kodundaki
sıfıra dayalı bir konumdur. Bunun yerine parametre denetiminden söz eden bir
ileti, gelen argüman düzenini işaret eder. Bir hatayı bildirirken işlev adını
ve tam tanılamayı ekleyin.

**Çağrılabilir bir sınır, gözlemlenen özelliklerinden ayrıdır.**

Çağrılabilir özellik sınırları uyuşmadığında tanılama hem gerekli sınırı hem de
mevcut gövde bilgisini gösterir. Örneğin, `bound: excludes {Async}` eşzamanlı
yürütme vaat ederken `bound: unrestricted` böyle bir vaat vermez.
`observed: unknown`, sonlu bir gövde-özellik kümesinin belirlenmediği anlamına
gelir; işlevin eşzamansız veya eşzamanlı olduğunun bilindiği anlamına gelmez.
`bound: at most {Async}` gibi bir üst sınır, gözlemlendiğini iddia etmeden o
özelliğe izin verir. Bilinen bir `observed: {Async}`, `async fn` ön ekiyle
görüntülenir ve bilinen bir `observed: Pure`, eşzamansız özellik içermez.

Bu köşeli ayraçlı ek açıklamalar kaynak sözdizimi değil, tanılama kanıtıdır.
Bilinmeyen özelliklere sahip bir geri çağrı (callback), `Async` özelliğini
dışlayan bir sınırı hâlâ karşılayamaz. Çağrılabilir ek açıklamalar için bkz.
[İşlevler](../language/functions.md).

`E407`, bir türün dolaylılık olmadan kendisini içerdiği anlamına gelir — onun
bir değeri sonsuz boyut gerektirirdi. Özyinelemeli oluşumu bir ayırmanın arkasına
koyan `Heap<T>` ekleyin:

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Böyle bir ağaç üzerinde özyinelemeli bir *dolaşmanın*, alt öğe iletilmeden
önce `Heap`'in açılmasını gerektirdiğini unutmayın — `&Tree` beklenen yere
`left` geçirmek bir `E407` değil, bir `E400` hatasıdır.

## Doğrulama — `E5xx` {#verification-e5xx}

| Kod | Anlam |
|-----|-------|
| `E500` | sözleşme ihlal edildi |
| `E501` | geçersiz iyileştirme yüklemi; ayrıca: saf olarak bildirilen bir meta işlevin yan etkileri var |
| `E502` | bir meta işlev derleme zamanında kullanılamayan çalışma zamanı bağlamları kullanıyor |
| `E503` | saf bir işlevin yan etkileri var |
| `E504` | `.await` eşzamansız bir bağlam dışında kullanıldı |
| `E505` | eşözyinelemeli (corecursive) işlev üretken değil |
| `E506` | meta argümanı iyileştirmesini ihlal ediyor |

`E501` programınızın bir reddi**dir** ve bu paragraf eskiden tam tersini
— çözücünün bütçesinin tükendiğini — söylüyordu. Bu derleyicinin değil, kayıt
defterinin ifadesiydi. Kodun tam olarak iki üretim yeri vardır ve hiçbiri bir
zaman aşımından söz etmez:

```
grep -rn 'invalid refinement predicate' crates/verum_types/src/lib.rs
grep -rn 'must be pure but has side effects' crates/verum_types/src/lib.rs
```

Doğrudan kodu grep ile aramak bariz ama yanlış komuttur: `.code("E501")` ve
taşıdığı ileti farklı satırlarda durur; bu yüzden satır odaklı bir arama size
metin olmadan kodu veya kod olmadan metni gösterir. Yukarıdaki iki ileti
üretim yerlerinin oluşturduğu iletilerdir.

Dolayısıyla bunu "yüklemin kendisi geçerli bir iyileştirme değildir" veya bir
meta işlevde saflık ihlali olarak okuyun. Bkz.
[İyileştirme türleri](../language/refinement-types.md).

`E504` aynı geçişte ve aynı nedenle düzeltildi. Kayıt defteri buna
"sonkoşul sağlanmadı" adını verir; tür denetleyicisindeki tek üreticisi ise

> `` `.await` can only be used inside an async context (async fn, async
> block, or async closure) ``

iletisini bildirir ve bir okuyucunun gerçekten göreceği şey budur. Bu ileti
sitenin hata kodu kapısına görünmezdir, çünkü ileti metni başka bir yerden
sağlanarak `format!("E504: {}", message)` biçiminde birleştirilir — bu sınıfı
yakalamak için o kapıya güveniyorsanız bilmeye değer.

## Bağlam — `E6xx` {#context-e6xx}

| Kod | Anlam | Üretilir mi? |
|-----|-------|--------------|
| `E600` | bağlam sağlanmadı | evet |
| `E601` | bağlam çakışması | **hayır** |
| `E602` | bağlam döngüsü | **hayır** |
| `E603` | bağlam uyuşmazlığı | evet |
| `E604` | bağlama burada izin verilmiyor | evet |
| `E605` | tanımsız bağlam | evet |
| `E606` | bağlamın böyle bir yöntemi yok | evet |
| `E607` | geçersiz alt bağlam | evet |
| `E608` | hariç tutulan bağlam kullanıldı | evet |
| `E609` | geçişli negatif bağlam ihlali | evet |
| `E610` | `using` tümcesinde bağlam olmayan protokol | evet |
| `E611` | doğrudan negatif bağlam ihlali | evet |
| `E612` | bağlam takma adı çakışması | evet |
| `E613` | bağlam kullanıldı ancak işlev imzasında bildirilmedi | evet |

`E600`, `using [Database]` olarak bildirilen bir işlevin, kendisi için
`provide` bulunmayan bir kapsamdan çağrıldığı anlamına gelir. Bkz.
[Bağlam sistemi](../language/context-system.md).

`E601` ve `E602` canlı olmaktan ziyade ayrılmıştır. İkisi de eskiden
üretiliyordu — ancak başka kategorilere ait koşullar için: `E601` bir
görünürlük ihlalini, `E602` ise belirsiz bir adı bildiriyordu; bunların
hiçbiri bağlam hatası değildir. Artık zaten kendilerini ifade eden
[`E202`](#module-e2xx) ve [`E105`](#name-resolution-e1xx) kodları altında
bildiriliyorlar; böylece bu sayfanın açılışında belirtilen aralık sözleşmesi
— `E1xx` bir ad, `E6xx` bağlam sistemi — onlar için de geçerlidir. Bugün
hiçbir şey `E601` veya `E602` üretmez.

## Eşzamansızlık — `E7xx`, FFI — `E8xx`, Dahili — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Bu dokuzunun hiçbirinin üretim yeri yoktur"}
aşağıdaki her kod, derleyicinin hiçbir parçasının üretmediği bir kayıt
defteri girdisidir. Üç bütün kategori canlı olmaktan ziyade ayrılmıştır.

| Kod | Anlam | Üretilir mi? |
|-----|-------|--------------|
| `E700` | gelecek beklenmedik biçimde iptal edildi | hayır |
| `E701` | eşzamansızlık sınırı ihlali | hayır |
| `E702` | görev birleştirme hatası | hayır |
| `E800` | güvensiz FFI ihlali | hayır |
| `E801` | ABI uyuşmazlığı | hayır |
| `E802` | FFI içinde null işaretçi başvurusu | hayır |
| `E803` | satır içi assembly const işleneni için geçersiz tür | evet |
| `E804` | satır içi assembly çıktı işleneni bir sol değer (lvalue) değil | evet |
| `E808` | tek bir bağlam için yinelenen `provide` | evet |
| `E900` | dahili derleyici hatası | hayır |
| `E901` | derleyici doğrulaması başarısız oldu | hayır |
| `E902` | beklenmeyen derleyici durumu | hayır |

Bunlar bir programın tetikleyebileceği kodlar oldukları için değil — kayıt
defterinde yer aldıkları ve `verum --explain` komutu bunlar için yanıt
vereceği için listelenmiştir. Eşzamansız bir yanlış kullanım veya FFI hatası
bugün sıradan bir `E4xx` tür hatası olarak, dahili bir başarısızlık ise kodlu
bir tanılama yerine geri izlemeli (backtrace) bir panik olarak yüzeye çıkar.

`make check-doc-error-codes` bu sayıyı anılan-ancak-üretilmeyen on dört kodda
tutar; böylece liste sessizce büyüyemez.
:::

Bir `E9xx` hatası, eğer bir gün görünürse, bir derleyici hatasıdır ve asla
programınızla ilgili bir sorun değildir. Onu yeniden üreten en küçük girdiyle
bildirin.

## Bir tanılamayı okuma {#reading-a-diagnostic}

Üç alışkanlık karşılığını verir:

1. **En erken başarısız olan ifadeyle başlayın.** Bir tür uyuşmazlığı için
   `expected` ile `found` değerlerini karşılaştırın. Ya ek açıklamanın ya da
   ifadenin değişmesi gerekebilir. Daha sonraki bir yöntem çağrısının
   çıkarılmış bir alıcı türü yoksa, önceki ifadeyi düzelttikten sonra yeniden
   denetleyin.
2. **Satıra değil şapkaya (`^`) güvenin.** Bağlam satırları yönlendirme için
   gösterilir; `^^^^` başarısız olan alt ifadeyi işaretler.
3. **Bir `E4xx` öncesindeki `E1xx` genellikle onu açıklar.** Derleyicinin
   çözümleyemediği bir ad, kendisinden sonra gelen her şeyi bozar. Kalanları
   okumadan önce ilk tanılamayı düzeltin ve yeniden çalıştırın.
