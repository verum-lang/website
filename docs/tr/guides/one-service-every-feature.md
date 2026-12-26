---
sidebar_position: 8
title: "Tek hizmet, her özellik"
description: "Çoğu dilin sahip olmadığı Verum özellikleriyle kurulmuş bir paket kayıt defteri — her biri gerçek bir kuralda yerini hak ediyor."
locale: "tr"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/tr/docs/guides/one-service-every-feature"
---

# Tek hizmet, her özellik {#one-service-every-feature}

Bir paket kayıt defteri, Verum’un ne işe yaradığını görmek için iyi bir
yerdir. Önemli ve ifade edilmesi kolay kuralları vardır: yayımlanan bir
sürüm asla geriye gitmez, bir yükleme belirteci yalnızca bir kez harcanır,
bir imza mutlaka kaydedilmelidir, zaman çevresel bir olgu değil bir
girdidir. Aşağıdaki her kural tür sisteminde ifade edilir veya derleyici
tarafından kanıtlanır ve her bölüm alternatifinin neye mal olacağını
açıklar.

Buradaki hiçbir şey temenni değildir — aşağıdaki parçacıklar, gösterilen
özellikle ilgisi olmayan depolama ve yardımcı şablon kodları hariç tutularak,
derlenmiş ve çalıştırılabilir bir paket kayıt defteri servisinden alınmış
odaklı kesitlerdir.

## Değişmez, türün içinde yaşar {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

Bir *iyileştirme türü* kendi yüklemini taşır. `Component`, "kurucuda
doğruladığımız bir `Int`" değildir — negatif olmayan tam sayılardır ve
derleyici bunu türün göründüğü her yerde bilir.

Alternatifi akıllı bir kurucu artı bir yorumdur; ve tür bu bilgiyi
unuttuğu için değişmezin her kullanım noktasında yeniden tesis edilmesi
gerekir.

## Merkezdeki kural test edilmez, kanıtlanır {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures`, biçimsel doğrulama motoru tarafından **tüm** girdiler için
kapatılır (kanıtlanır). Bir test paketi örneklem alır; bu ise almaz.

Her iki işlev de kanıt sınırı boyunca kayıt düzeyindeki olguları taşır:

- `rank`, *alanları* iyileştirme taşıyan (`v.major >= 0`, `v.minor >= 0`,
  `v.patch >= 0`) bir kayıt alır. Doğrulayıcı, her alan iyileştirmesini
  kanıt bağlamına yayar; böylece doğrusal birleşimin negatif olmadığı,
  kısıtları `requires` içinde tekrarlamadan kanıtlanır.
- `bump_patch`, bir kayıt değişmezi döndürür ve son koşulunu
  `result`’ın bir alanı üzerinde ifade eder. Döndürülen bir kayıt
  değişmezindeki açık `field: value` başlatıcıları `result`’ın her
  alanını doğrudan bağlar; böylece `result.patch > v.patch` koşulu da
  statik olarak kanıtlanır.

Bir son koşul sağlanmadığında derleyici yalnızca reddetmekle kalmaz —
onu bozan değerleri geri verir:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

"Kanıtınız başarısız oldu" ile "işte karşı örneğiniz" arasındaki fark
budur.

## Bir belirteci harcamak derleme zamanı özelliğidir {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Bir yayımlama belirtecini yeniden oynatmak bir tedarik zinciri
saldırısıdır. `affine`, ikinci kullanımı bir **derleme hatası** haline
getirir ve hatayı ikinci istek zaten kabul edildikten sonra bir ağ
çağrısının öteki ucunda keşfedilen bir tekillik kısıtı yerine, hatanın
yazıldığı yerde yakalar.

## Bir denetim kaydını kaybetmek de derleme hatasıdır {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum, çoğu dilin birleştirdiği iki yükümlülüğü ayırır:

| Niteleyici | Yükümlülük | Düşürülmesi |
|---|---|---|
| `affine` | en fazla bir kez | izin verilir — istemci vazgeçti |
| `linear` | tam olarak bir kez | **reddedilir** — kayıt kaybolurdu |

```
error<E303>: linear value `r` must be consumed exactly once
```

Rust’ın taşıma (move) anlambilimi size ilk satırı verir. İkincisi —
sessizce düşürülemeyen bir değer — bir şeffaflık günlüğünün ihtiyaç
duyduğu şeydir ve farklı bir güvencedir.

## Neyin saf olduğuna derleyici karar verir {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Hesaplama özellikleri — `Pure`, `IO`, `Async`, `Fallible`, `Mutates`,
`Spawns`, `Divergent` ve `FFI` dahil — **gövdeden çıkarılır**.
`pure`, derleyicinin sözüne güvenerek kabul ettiği bir vaat değildir;
denetlediği bir iddiadır:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Neyin *reddedilmediğine* dikkat edin: bir `pure fn` kendi yerel
değişkenlerine atama yapabilir. `let mut acc` içine biriktiren bir
döngü, içinden yazıldığı katlama (fold) kadar saftır; çünkü hiçbir
çağıran bunu gözlemleyemez. Hesaplama özellikleri sözdizimsel değişebilirliği
değil, gözlemlenebilir yan etkileri izler.

Haskell’de bu katmanlama monad dönüştürücüleriyle elle yapılır. Burada
çıkarılır ve ek açıklama çıkarıma karşı denetlenir.

## Zaman çevresel bir olgu değil, bir girdidir {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

`using [Clock]` yan tümcesi imzanın bir parçasıdır: okuyan kişi bir
işlevin hangi çevresel yeteneklere ihtiyaç duyduğunu görür ve bir test,
test edilen koda dokunmadan sabit bir saat sağlar.

Bu, bir çatı yerine bir dil yapısı olarak bağımlılık enjeksiyonudur.
Konteyner yok, genel değişken yok, yansıma yok — ve gereksinim türün
içinde görünürdür.

## Bir boyut, türün parçasıdır {#a-size-is-part-of-the-type}

Bir kayıt defteri özetler (digests) saklar. Tam bir özet 32 bayttır,
görüntüleme önizlemesi ise 8 bayttır; bunları karıştırmak, iki paketin
aynı adresi paylaşmasıyla sonuçlanan türden bir hatadır.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Uzun olanın istendiği yere kısa olanı geçirmek bir derleme hatasıdır ve
derleyici hangi genişliklerin söz konusu olduğunu söyler:

```
error<E400>: Type mismatch: expected '32', found '8'
```

Çalışma zamanı doğrulaması değil, sabitin üzerindeki bir yorum değil,
bir kod inceleme kuralı değil. C++ buna şablonlarla ulaşır ve bedelini
tanılamalarda öder; çoğu dil ise hiç ulaşamaz.

## Tasarım hakkındaki bir iddia bir bildirimdir {#a-claim-about-the-design-is-a-declaration}

`requires` ve `ensures` tek bir işlevin ne vaat ettiğini tanımlar.
Tasarımın bir bütün olarak neyi garanti ettiğini tanımlayamazlar — "yeniden
yayımlama bir paketi asla geriye taşıyamaz" iki işlem arasındaki *ilişki*
hakkında bir iddiadır ve bunu asacak tek bir işlev yoktur.

Çoğu dilde böyle bir iddia bir tasarım belgesinde yaşar ve zamanla
sapar. Burada ise derleyicinin kanıtladığı bir bildirimdir:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

İkinci bildirim, bir kayıt defterinin bir sürümü çok dar bir alana sahip
bir tam sayıya sıkıştırdığında yanlış yaptığı kuraldır: `1.2.1000`,
`1.3.0`’ın önüne geçmemelidir. Bir teorem olarak alan genişliği, bir
sabitin yanındaki bir yorum yerine kodlamanın *kanıtlanmış* bir özelliği
haline gelir — `rank` içindeki `1000`’i değiştirin, derleme durur.

Başarısız olamayan bir kanıt hiçbir şey kanıtlamaz; dolayısıyla kontrol
budur. Sınırı `patch < 2000` olarak genişletmek `patch = 1500` değerini
kabul eder, iddia artık tutmaz ve teorem reddedilir:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

Teoremler derleme zamanında kanıtlanır. Hiçbir şey onları çalışma
zamanında çalıştırmaz; çalışan şey, onların kurduğu temele dayanan
olağan koddur.

## Kullanım başına seçilen üç referans katmanı {#three-tiers-of-reference-chosen-per-use}

Bir kayıt defteri yansısı paket baytlarını dağıtır. Bunları her istekte
kopyalamak israftır; ham işaretçi vermek ise yansıların CVE almasına
yol açan şeydir. Çoğu dil bunu tüm program için tek seferde yanıtlar:

- bir çöp toplayıcı — güvenli, ve her ayırmada sonsuza dek bedel ödersiniz;
- C — ücretsiz, ve güvenlik gerekçesi bir kod inceleme kuralında yaşar;
- Rust — ücretsiz ve güvenli, ancak yaşam süresi her adımda kanıtlanabilir
  olmalıdır; bu yüzden kanıtlayamadığı biçimler ifade edilemez.

Verum bunu güvenli bir varsayılanla birlikte referans başına bir karar
haline getirir:

```verum
type Blob is { name: Text, size: Int };

// katman 0 — hiçbir şey yazılmaz ve referans nesil denetimlidir
pure fn describe(b: &Blob) -> Text { b.name }

// katman 1 — aynı erişim, denetim KANITLA kaldırılmış olarak
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Katman | Sözdizimi | Maliyet | Gerekçeyi kim taşır |
|---|---|---|---|
| 0 | `&T` | `< 15 ns` bütçe | çalışma zamanı — referans çözmede nesil karşılaştırması |
| 1 | `&checked T` | 0 | derleyici — kaçış analizi bunu kanıtladı |
| 2 | `&unsafe T` | 0 | siz, ve yazılı olarak belirtilir |

`&checked`, `&T`’den daha zayıf değil, daha güçlü bir iddiadır:
derleyicinin kanıtlayamadığı bir referans **bu şekilde yazılamaz**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

Katman kümesi de kapalıdır — `&totallyfake T`, sessizce yok sayılan
bilinmeyen bir niteleyici değil, bir ayrıştırma hatasıdır.

Önemli olan yükün yönüdür. Katman 0 hiçbir şey yazmadığınızda elde
ettiğiniz şeydir; böylece üzerinde düşünülmemiş durum güvenli olandır ve
daha ucuz bir katmana inmek bilinçli, yerel ve okuyan kişi için
görünürdür.

## Bunların toplamı ne anlama geliyor {#what-this-adds-up-to}

Yukarıdaki her özellik bir şeyin yerini aldı: bir doğrulama yorumunun,
örneklem alan bir testin, bir veritabanı kısıtının, bir kod inceleme
kuralının, bir taklit (mocking) çatısının, bir genel değişkenin. Mesele
budur — dilin çok fazla özelliğe sahip olması değil, her birinin
alternatifin kötü yaptığı bir işi devralmasıdır.
