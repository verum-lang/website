---
sidebar_position: 10
title: Bellek Modeli
description: "Verum'un bellek modeli — değere göre kopyalama varsayılanları, isteğe bağlı afin ve doğrusal sahiplik, üç katmanlı CBGR referansları, değer-kopyalama anlambilimi ve ayırıcı mimarisi."
locale: "tr"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/tr/docs/language/memory-model"
---

# Bellek Modeli {#memory-model}

Verum'un bellek modeli tek bir soru etrafında tasarlanmıştır: **ilk günden
yaşam süresi jimnastiği yapmadan garantili bellek güvenliğini nasıl elde
edersiniz?**

## İlk gün zihinsel modeli {#the-day-1-mental-model}

Üç kural, yazdığınız neredeyse her Verum programını kapsar:

1. **Sıradan değerler değere göre kopyalanır.** Sayılar, kayıtlar (`Point`),
   `List<T>` ve `Text` kısıtlamasızdır — `let b = a` ataması yapmak veya `a`'yı
   bir fonksiyona geçirmek `a`'yı bağımsız sahipli depolamayla korur. Günlük
   kod yazmak için bir ödünç alma denetleyicisiyle (borrow checker) boğuşmazsınız.
2. **Yığın (heap) ve tek kullanımlık sahiplik açık ve isteğe bağlıdır.**
   Benzersiz yığın ayırması için `Heap<T>`, atomik referans sayımlı paylaşılan
   sahiplik için `Shared<T>` ve bir kaynağın (dosya tanımlayıcısı, soket, işlem)
   çoğaltılmaması ya da sessizce düşürülmemesi gerektiğinde `type affine` /
   `type linear` kullanın.
3. **Referanslar üç katmanda gelir.** Varsayılan olarak `&T` kullanın
   (Katman 0, CBGR — yetki tabanlı nesil referansları — nesil denetimli,
   `< 15 ns` hedef bütçe, yaşam süresi açıklaması gerektirmez). Kaçış analizi
   (escape analysis), kaçmayan referansları otomatik olarak `&checked T`
   (Katman 1, `0 ns`) düzeyine yükseltir. `&unsafe T` (Katman 2, `0 ns`)
   biçimini `unsafe` kodu içindeki el ile güvenlik kanıtlarına saklayın.

```verum
type Point is { x: Float, y: Float };          // kısıtlamasız: değere göre kopyalama
type affine FileHandle is { fd: Int };         // isteğe bağlı: yalnızca taşınabilir kaynak

fn distance_sq(p: &Point) -> Float {           // Katman 0 ödünç alma (&T) — kaçmadığında yükseltilir
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // değer kopyası: a ve b bağımsızdır
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b etkilenmez

    let d = distance_sq(&b);                   // kopyalamadan ödünç al
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // benzersiz yığın sahibi
    let shared: Shared<Point> = Shared.new(a); // atomik referans sayımlı sahip
    let shared2 = shared.clone();              // aynı ayırmayı paylaşır
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Bu üç temel direğin arkasındaki alt düzey VBC/LLVM kuralları için
**[CBGR İç Yapısı](/tr/docs/architecture/cbgr-internals)** ve
**[Değer-Kopyalama Sözleşmesi](/tr/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
bölümlerine bakın.

## Sahiplik ve değerler {#ownership-and-values}

Bir değeri kopyalamak, ödünç almak ve bir kaynağı aktarmak farklı sözleşmeleri
izler. `Heap<T>` bir ayırmanın benzersiz sahipliğini bildirir; `Shared<T>` aynı
ayırmaya birden çok sahip tutamak (handle) sağlar. Bir referans erişimi ödünç
alır ve kopyalandığında sahip haline gelmez.

### Kopyalama derinliği {#copy-depth}

**[Değer-Kopyalama Sözleşmesi](/tr/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
bildirilen sahipliği izler. Desteklenen bir türlendirilmiş kopya, açık ödünç
almayı ve paylaşımı korurken sahipli bileşenleri çoğaltır:

| Kopyalanan değer | Kopyalama derinliği sözleşmesi |
|------------------|-------------------------------|
| Skaler veya değişmez metin | Değeri koru. |
| Kayıt, varyant veya demet (tuple) | Sahipli alanları bildirimlerine göre kopyalanmış bağımsız depolama. |
| Sabit dizi | Her biri bildirilen türüne göre kopyalanmış bağımsız öğeler. |
| Desteklenen koleksiyon depolaması (`List<T>`, `Map<K, V>`, `Deque<T>`) | Başlatılmış sahipli öğelerin kopyalarını içeren bağımsız destek depolaması. |
| Referans (`&T`, `&mut T`, …) | Aynı gönderilene (referent) işaret eden başka bir referans; kopyalamak gönderilenin yaşam süresini uzatmaz. |
| `Shared<T>` | Güçlü referans sayısı artışıyla birlikte aynı ayırmaya işaret eden başka bir sahip tutamak. |

Örneğin, kopyalanan bir kayıt iç içe kaydına bağımsız olarak sahip olur:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

`P.Output` olarak bildirilen sahipli bir alan, kopyalama ve temizleme
kurallarını `P` için seçilen uygulamadan alır. `Output` bir kayıt ise, çevreleyen
değer kopyalandığında alanları bağımsız depolama alır. `Output` afin (affine) ise,
çevreleyen değer de bir aktarım gerektirir. Eksik veya belirsiz ilişkili tür
bilgisi, çalışma zamanının bir kopyalamayı yetkilendirmesini engeller.

Bir referans alanı veya paylaşılan tutamak açık paylaşım sınırını korur.
Bu nedenle keyfi bir nesne grafını kopyalamak derinlemesine yalıtılmış bir anlık
görüntü (snapshot) değildir. Çalışma zamanı sahipli depolama üzerinden oluşan
döngüleri reddeder ve iş ile ayırma sınırlarını zorunlu kılar. Keyfi ham
işaretçileri dolaşmaz veya eksik sahiplik bildirimlerini sessizce kabul etmez.

Tek kullanımlık kaynaklar, türün
**[afin veya doğrusal disiplinini](/tr/docs/language/linearity)** izler. Bu
kurallar özel bir kaynağın çoğaltılmasına veya ikinci bir yok etme
yükümlülüğünün oluşturulmasına yetki vermez. Desteklenen kaynak sınırları ve
geçerli kısıtlar [aşağıda](#move-vs-copy) açıklanmıştır.

## Referanslar: üç katman {#references-the-three-tiers}

### `&T` — yönetilen (Katman 0, varsayılan) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **Nedir**: CBGR denetimli bir referans.
- **Boyut**: Boyutlu türler için 16 bayt (`ThinRef<T>`); boyutsuz türler
  (dilimler, `dyn`) ve iç ödünç almalar için 32 bayt (`FatRef<T>`).
- **Hedef maliyet**: Başvuru çözümleme (dereference) başına bir nesil/dönem
  (generation/epoch) doğrulaması, `< 15 ns` tasarım bütçesi ile (kaçış analizi
  onu Katman 1'e yükselttiğinde `0 ns` değerine düşer).
- **Güvenlik**: Serbest bırakma sonrası kullanım (use-after-free) ve çift
  serbest bırakma (double-free) çalışma zamanında saptanır.

Varsayılan budur. Önce `&T` kullanın ve derleyicinin kaçmayan referansları
otomatik olarak yükseltmesine izin verin.

### `&checked T` — derleyici tarafından doğrulanan, sıfır maliyetli (Katman 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **Nedir**: Derleyicinin sallantıda kalamayacağını (dangle) statik olarak
  kanıtladığı bir referans.
- **Boyut**: 8 bayt (işaretçi genişliği).
- **Çalışma zamanı maliyeti**: `0 ns`.
- **Nasıl elde edilir**: Kaçış analizi, güvenliği kanıtlayabildiği her yerde
  `&T`'yi otomatik olarak `&checked T`'ye yükseltir. Derleyicinin bu kanıtı
  zorunlu kılmasını veya kodu reddetmesini istediğinizde `&checked T`'yi
  açıkça da yazabilirsiniz.

### `&unsafe T` — denetimsiz, sıfır maliyetli (Katman 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **Nedir**: El ile yazılmış bir güvenlik kanıtıyla desteklenen denetimsiz bir
  referans.
- **Boyut**: 8 bayt.
- **Çalışma zamanı maliyeti**: `0 ns`.
- **Güvenlik**: Programcı garantili — başvuru çözümleme bir `unsafe` bloğu
  gerektirir.

Değişmezin kaçış analizinin kapsamı dışındaki nedenlerle sağlandığı FFI,
ayırıcılar ve iç döngüler için kullanılır.

### Bir katman seçme {#choosing-a-tier}

```text
varsayılan-güvenli:    &T kullanın
hız-kritik:            &T kullanın, kaçış analizinin &checked T'ye yükseltmesine izin verin (veya sabitlemek için &checked T yazın)
FFI / el ile kanıtlar: unsafe içinde, // SAFETY: yorumuyla &unsafe T kullanın
```

Tam katman dönüştürme kuralları, VBC işlem kodları (opcodes) ve kaçış analizi
ayrıntıları için **[Referanslar](/tr/docs/language/references)** ve
**[CBGR İç Yapısı](/tr/docs/architecture/cbgr-internals)** sayfalarına bakın.

## Değiştirilebilirlik {#mutability}

Referanslar varsayılan olarak değişmezdir. Değiştirilebilir varyantlar:

```verum
&mut T            // değiştirilebilir yönetilen referans (Katman 0)
&checked mut T    // değiştirilebilir denetimli referans (Katman 1)
&unsafe mut T     // değiştirilebilir güvensiz referans (Katman 2)
```

**Takma ad (aliasing) kuralları**:

- Birden çok `&T` referansı bir arada bulunabilir — okumalar serbestçe
  paylaşılabilir.
- Bir `&mut T` referansı özeldir (exclusive) — var olduğu sürece aynı değere
  işaret eden başka hiçbir referans bulunamaz.

Bunlar takma ad gereksinimleridir. Bir nesil denetimi, doğruladığı erişim için
canlılığı tesis eder; kendi başına özel erişimi veya doğru kaynak temizliğini
tesis etmez. Geçerli yaşam süresi kısıtlamaları için
**[Referanslar → Kaynak yaşam süresi](/tr/docs/language/references#resource-lifetime)**
bölümüne bakın.

## Ham işaretçiler {#raw-pointers}

```verum
*const T        // değişmez ham işaretçi
*mut T          // değiştirilebilir ham işaretçi
*volatile T     // uçucu okuma (MMIO)
*volatile mut T // uçucu yazma (MMIO)
```

Ham işaretçiler saf adreslerdir — boyut üstverisi yok, yaşam süresi yok, nesil
denetimi yok. `extern "C"` ve `ffi` blokları aracılığıyla C ile birlikte
çalışırlar; başvuru çözümleme `unsafe` gerektirir.

Bir yardımcı tarafından döndürülen öğe işaretçisi, bir kayıt dizisindeki
konumunu korur. Çok alanlı bir `Reading` kaydı için, `*mut Reading` üzerinden
bir alanı okumak veya yazmak seçilen öğenin o alanına ulaşır ve `*const Reading`
alanların okunmasına izin verir.

macOS yerel derlemelerinde, genel `ptr_write` hedefi `base.offset(i)`
ifadesinden geldiğinde çok alanlı bir kaydı kısmen başlatılmış bırakabilir.
Ayrılan öğe üzerindeki tekil alan atamaları, her iki yürütme katmanında da
kaydı güvenilir biçimde başlatır.

## Yığın (heap) ayırma {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // atomik referans sayacını artırır
```

- **`Heap<T>`** — benzersiz, sahipli yığın ayırması.
- **`Shared<T>`** — atomik referans sayımlı, CBGR izlemeli paylaşılan ayırma.

Hem `Heap<T>` hem de `Shared<T>`, VBC (Verum bayt kodu) yorumlayıcısı ve yerel
AOT yürütmesi boyunca çalışır.

## Düşürmeler ve yıkıcılar {#drops-and-destructors}

`Drop` protokolü sahipli bir değer için temizliği tanımlar:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Doğru kaynak sahipliği, temizlikten hangi kapsamın veya tüketen çağrının
sorumlu olduğunu belirler. Bir değeri kopyalamak veya bir argümanı değere göre
geçirmek kendi başına bağımsız bir yıkıcıya sahip yeni bir sahip oluşturmaz.
Bayt kodu derleyicisi, kanıtlanmış doğrudan bir yerelden ve desteklenen taze
topluluk (aggregate) kurucularından açık afin dönüşleri destekler. Bir
fonksiyon veya yöntem argümanına yapılan sahiplik aktarımı, sonucunun
sahipliğini kanıtlamaz: kaynak taşıyan sonuç üreticisi tesis edilene kadar,
başka bir kurucu içi dahil olmak üzere o sonucun döndürülmesi reddedilir.
Çağırıcı kalan yerellerini temizlerken kısıtlamasız bir sonuç yine de
döndürülebilir. Ertelenmiş veya kaçan temizlik de bu dönüş yollarını kısıtlar.
Genel yerel sahipli-nesne yıkımı,
**[kaynak yaşam süresi kısıtlamalarına](/tr/docs/language/references#resource-lifetime)**
tabi olmaya devam eder.

## Taşıma vs kopyalama {#move-vs-copy}

Sıradan kopyalanabilir değerler için, adlandırılmış bir konumdan desteklenen
bir kopyalama kaynağı kullanılabilir durumda bırakır: `let b = a`, `b`'ye kendi
dış değerini verir. Taze bir geçici değer ek bir kopya olmadan doğrudan
aktarılır. Bu ayrım `Copy` protokolünden ve `affine` veya `linear` kaynak
aktarımından bağımsızdır; `Copy` yokluğu, her atamanın veya argümanın otomatik
olarak sahipliği taşıdığı anlamına gelmez.

Değiştirilebilir bir referans üzerinden atama yapmak, çağırıcının yuvasındaki
değeri değiştirir. `*slot = next` ifadesinde, eski sahibin yıkıcısı çalışmadan
önce değiştirme görünür hale gelir ve yeni sahip kendi yaşam süresi sona
erdiğinde yok edilir. Bu durum, başka bir fonksiyon referansı ilettiğinde de
geçerlidir. Canlı bir `linear` değerin üzerine yazmak onun yerine getirilmemiş
yükümlülüğünü kaybedeceğinden, denetleyici bir alan üzerinden olanlar da dahil
olmak üzere bu atamayı reddeder.

Açık bir `.clone()`, seçilen türün klonlama sözleşmesini izler. Bildirilmiş bir
`clone` yöntemi olmayan sıradan bir kayıt için denetleyici, sanal makinenin dış
kaydı kopyalamasına izin vermeden önce alan türlerini inceler. Özel bir
referans, afin bir kaynak veya yazılabilir depolamaya sahip iç içe bir kayıt bu
örtük klonlamayı engeller. İç içe bir değere bağımsız bir sahip vermek için,
dış değeri oluşturan ve sahipli alanlarını kopyalayan bir `clone` yöntemi
tanımlayın. Değiştirilebilir alıcıya sahip bildirilen bir yöntem özel erişim
gerektirir. Alan alan klonlama yine de açık paylaşım sınırlarını korur:
`Shared<T>`'yi klonlamak aynı hücreyi tutar ve bir referansı kopyalamak aynı
gönderileni tutar. Ayrı türetme üreteci kuralları için
**[Türetmeler → Clone](/tr/docs/language/meta/derives#clone)** bölümüne bakın.

Eksiksiz parametre bildirimlerine sahip eşzamanlı kaynak çağrıları, argüman
sınırında bir sahip tesis eder. Kopyalanabilir konumlar, bildirilen bir değer
kopyası aracılığıyla çağırıcılarının sahibini korur; afin değerler sahipliği
aktarır ve taze geçici değerler doğrudan geçer. Hem değişmez hem de
değiştirilebilir değer parametreleri dönüşte temizlenir. Döndürülen bir
parametre yükümlülüğünü korurken, döndürülen bir alan veya öğe çevreleyen
parametresi temizlenmeden önce kopyalanır. Referanslar ve ham adresler
gönderilenlerinin sahipliğini aktarmaz.

Yorumlayıcı; kayıtlar ve varyantlar içinde depolananlar da dahil olmak üzere
fonksiyonları ve boş kapanışları (closures), yalnızca gerçek üreticiyi, anlamsal
imzayı ve canlı ortam makbuzunu denetledikten sonra kopyalar; tek başına bir
fonksiyon türü yetersizdir. Yerel (native) yerel kopyalar ve çağrılar da tam
boş-ortam üreticisini gerektirir; yazmaç üzerine yazmalar, denetim akışı
birleşmeleri ve bu bilgiyi geçersiz kılan araya giren işlemler bunu yeniden
kullanamaz. Kapanış gövdeleri, üretilen adlarından bağımsız olarak ortamlarını
ve kullanıcı parametrelerini açıkça bildirir.

**Uygulama sınırları:** çalışma zamanınca yakalanan bazı koleksiyon
argümanları ve yineleme başlatma yolları hala daha eski kopyalama üreticilerini
kullanmaktadır. Yerel bir topluluk (aggregate) içinde çağrılabilir bir öğeyi
kopyalamak, yükü henüz gerekli üretici kanıtını taşımadığı için desteklenmeden
kalır. Kanıtlanmış bir sahiplik yaşam döngüsü olmayan yakalanmış çağrılabilir
ortamlar, kopyalama ve sahipli parametre temizliği sırasında reddedilir. Yerel
çağrılabilir temizliği hala bir ortam sahiplik makbuzu gerektirir. Uyumsuz arşiv
çağrı kuralları, seçilen gövde yürütülmeden önce reddedilir; tek başına bir
bildirim temizliği sertifikalandırmaz. Bu sınırlar tüm koleksiyon API'lerini,
kapanış yaşam döngülerini veya yerel yıkımı nitelemez.

Parametre temizliği ayrıca referans yaşam sürelerini de kanıtlamaz. Denetleyici,
çağırıcı sahipli durumda depolanan değere göre bir parametreye işaret eden bir
referansı kabul edebilir; bu, parametrenin yaşam süresini uzatmaz. Anlık
görüntü yalıtımı vaat eden bir API, referansların, paylaşılan tutamakların ve
değiştirilebilir iç içe bileşenlerin nasıl ele alındığını belirtmelidir; ne
genel bir `.clone()` ne de başarılı bir dış kopyalama bu vaadi tesis eder.

VBC ve LLVM genelindeki tam indirme (lowering) belirtimi için
**[Değer-Kopyalama Sözleşmesi](/tr/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
ve
**[Döndürülen-Referans Sözleşmesi](/tr/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**
bölümlerine bakın.

## Özet {#summary}

| Kavram | Sözdizimi | Sahiplik / çalışma zamanı maliyeti |
|--------|-----------|------------------------------------|
| Sıradan değer | `let b = a;` | Değere göre kopyalama (bağımsız sahipli depolama) |
| Afin / doğrusal tür | `type affine T`, `type linear T` | Derleme zamanı yalnızca-taşı / tüketilmek-zorunda (`0 ns`) |
| Yönetilen referans (Katman 0) | `&T`, `&mut T` | `< 15 ns` CBGR denetim hedefi (yükseltilirse `0 ns`) |
| Denetimli referans (Katman 1) | `&checked T`, `&checked mut T` | `0 ns` (derleyici tarafından güvenli kanıtlandı) |
| Güvensiz referans (Katman 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (`unsafe` içinde el ile kanıt) |
| Ham işaretçi | `*const T`, `*mut T` | `0 ns`, `unsafe` gerektirir |
| Benzersiz yığın ayırması | `Heap<T>` | 1 yığın ayırması + CBGR başlığı |
| Paylaşılan yığın tutamağı | `Shared<T>` | 1 yığın ayırması + atomik referans sayacı |

## Ayırma iç yapısı {#allocation-internals}

Yerel ayırma tasarımı, `Heap<T>`, `Shared<T>` ve koleksiyon destek
depolaması için üç hiyerarşik ölçeğe sahip **mimalloc esinli bir ayırıcı**
kullanır. Üretilen AOT ayırması
**[libc'siz mimariyi](/tr/docs/architecture/no-libc-architecture)** izler
(Linux/FreeBSD'de doğrudan OS sistem çağrıları, macOS'ta `libSystem`,
Windows'ta `kernel32`/`ntdll`). Konak yorumlayıcısı aynı değer ve yaşam süresi
anlambilimini korurken konak kitaplıklarını kullanabilir. Aşağıdaki yapı,
kararlı bir gösterim ABI'sinden ziyade ayırma modelini açıklar.

### Üç katmanlı hiyerarşi {#three-tier-hierarchy}

```text
Heap (iş parçacığı-yerel)  →  Segment (32 MiB)  →  Sayfa (64 KiB / 512 KiB)
```

- **Heap** — iş parçacığı başına, bir TLS bağlam yuvasında depolanır. 73 sayfa
  kuyruğuna ve ≤ 1 KiB ayırmalar için doğrudan erişim dizisine sahiptir. Hızlı
  yolda kilit yoktur.
- **Segment** — tek bir `mmap` (Linux) / `mach_vm_allocate` (macOS) /
  `VirtualAlloc` (Windows) ile desteklenen 32 MiB'lık bir öbek. 512 × 64 KiB
  diliminden hangilerinin tahsis edildiğini (committed) ve hangilerinin
  temizlenmek üzere zamanlandığını izler.
- **Sayfa (Page)** — sayfa başına tek bir boyut sınıfı. Üç serbest liste:
  iş parçacığı-yerel (`free`), ertelenmiş-yerel (`local_free`) ve iş
  parçacıkları arası (`xthread_free`, atomik).

### 73 boyut sınıfı (oktav başına 4 alt kutu) {#73-size-classes-12-5-spacing}

| Aralık           | Sınıflar | Aralıklandırma |
|------------------|----------|----------------|
| 8 – 64 B         | 8        | tam 8 baytlık kutular |
| 80 – 1 024 B     | 16       | logaritmik, oktav başına 4 kutu |
| 1 280 B – 64 KiB | 24       | logaritmik, oktav başına 4 kutu |
| 80 KiB – 4 MiB   | 24       | logaritmik, oktav başına 4 kutu |
| 5 MiB            | 1        | en üst olağan kutu (`5 242 880` B) |
| > 5 MiB          | —        | `huge` kutusu — ayrılmış segment |

Ayırma sınıfları:

| Sınıf  | Boyut    | Sayfa boyutu |
|--------|----------|--------------|
| small  | ≤ 8 KiB  | 64 KiB |
| medium | ≤ 64 KiB | 512 KiB |
| large  | ≤ 5 MiB  | ayrılmış (dedicated) |
| huge   | > 5 MiB  | ayrılmış segment |

### Hızlı yol (~7 yönerge) {#fast-path-7-instructions}

Küçük bir ayırma için dizi şöyledir: TLS'ten `CURRENT_HEAP`'i yükle, doğrudan
erişim dizisini sözcük boyutuna göre dizinle, iş parçacığı-yerel serbest
listenin başını çıkar ve `used` değerini artır. Atomik yok, kilit yok, sistem
çağrısı yok.

### İş parçacıkları arası serbest bırakmalar {#cross-thread-frees}

Sahip iş parçacığı geçerli iş parçacığı olmayan bir bloğu serbest bırakmak,
tek bir CAS ile bloğu `page.xthread_free` üzerine iter. Sahip iş parçacığı, o
sayfadan bir sonraki ayırma yaptığında bu listeyi tembel biçimde boşaltır. Bu,
her serbest bırakmada bir önbellek satırını sıçratmadan serbest bırakma
yollarını simetrik tutar.

### Segment terk etme {#segment-abandonment}

Bir iş parçacığı sonlandığında, segmentleri hemen serbest bırakılmak yerine
**terk edilir** — `thread_id` değerleri 0'a ayarlanır. Terk edilmiş bir
segmentteki bir bloğu serbest bırakan başka bir iş parçacığı, CAS ile sahiplik
talep edebilir ve segmentin canlı sayfalarını kendi yığınına geri kazanabilir.

### Tembel temizleme {#lazy-purging}

Bir sayfa boşaldığında, dilimleri bir zaman damgasıyla `purge_mask` içine
eklenir. Bir temizleme geçişi, 10 ms'lik ek süre penceresi dolduğunda
`madvise(MADV_FREE)` (Linux), `MADV_FREE` (macOS) veya
`VirtualFree(MEM_DECOMMIT)` (Windows) çağrısı yapar; böylece geçici ayırma
artışları boyunca çalışma kümesi belleğini yerleşik tutar.

### CBGR tümleştirmesi {#cbgr-integration}

Ayırma bir `(ptr, generation, epoch)` üçlüsü döndürür:

- **`ptr`** yuvayı tanımlar,
- **`generation`** sayfanın temel nesli artı bloğun nesil sayacıdır,
- **`epoch`** sayfa başlatıldığında depolanan dönemdir (ayrılmış büyük bir
  ayırma, segment başlığındaki nesli ve dönemi kullanır).

Bir `ThinRef<T>`, `(ptr, generation, epoch_caps)` bilgisini 16 baytta depolar
(`FatRef<T>`, boyutsuz ve iç referanslar için 32 bayttır). Başvuru
çözümlemede doğrulama yolu, ayırma başlığının birleşik `generation` ve `epoch`
sözcüğünü atomik olarak yükler ve ikisinden biri ilerlemişse tuzak (trap)
oluşturur. Bir bloğu serbest bırakmak yuva neslini artırır; böylece bekleyen
herhangi bir referans bir sonraki başvuru çözümlemesinde uyumsuzluğu saptar.

### Başarım hedefleri {#performance-targets}

| İşlem                                   | Hedef bütçe |
|-----------------------------------------|-------------|
| Küçük ayırma, sıcak yol                 | `< 20 ns` |
| Küçük ayırma, soğuk (yeni sayfa)        | `< 100 ns` |
| Büyük ayırma                            | `< 5 µs` |
| İş parçacığı-yerel serbest bırakma      | `< 15 ns` |
| İş parçacıkları arası serbest bırakma   | `< 50 ns` |
| CBGR başvuru çözümleme doğrulaması      | `< 15 ns` (`&checked T`'ye yükseltildiğinde `0 ns`) |
| Bellek ek yükü                          | `< %5` |

Ölçeklenebilirlik: iş parçacığı-yerel hızlı yollar ~32 çekirdeğe kadar
çekişmesiz çalışır; bunun ötesinde terk edilmiş segment geri kazanımı baskın
hale gelir.

## Ayrıca bkz. {#see-also}

- **[Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model)** — bir bakışta değere göre kopyalama varsayılanları ve üç katmanlı referanslar.
- **[Referanslar](/tr/docs/language/references)** ve **[CBGR](/tr/docs/language/cbgr)** — kullanıcıya dönük referans ve CBGR kılavuzları.
- **[Doğrusallık](/tr/docs/language/linearity)** — `affine` ve `linear` alt yapısal kaynak türleri.
- **[CBGR İç Yapısı](/tr/docs/architecture/cbgr-internals)** — başlıklar, yetenek bitleri, kaçış analizi geçişleri ve VBC işlem kodları.
- **[İçsel, Değer-Kopyalama ve ABI Sözleşmeleri](/tr/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — VBC/LLVM değer-kopyalama ve döndürülen-referans sözleşmeleri.
- **[Çalışma zamanı katmanları → bellek maliyetleri](/tr/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — çalışma zamanı katmanları genelinde ayırıcı maliyet muhasebesi.
