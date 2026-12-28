---
sidebar_position: 4
title: Karşılaştırmalar
description: "Verum'un Rust, OCaml, Swift, Idris, Dafny ve F* karşısındaki konumu."
locale: "tr"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/tr/docs/foundations/comparisons"
---

# Verum diğer dillerle nasıl karşılaştırılır {#how-verum-compares}

Verum'un fikirlerini ödünç aldığı ve kullanıcılarını çekme olasılığı
en yüksek olan dillere göre konumlandırılması. Konumlar dürüsttür: bir
görev için rakip bir dil doğru tercih olduğunda, bu sayfa bunu açıkça
söyler.

## Hızlı başlangıç {#quick-start}

Verum'un ayırt edici birleşimini — anlamsal türler, iyileştirme kısıtları ve açık `using [...]` bağımlılık enjeksiyonu — tek bir kısa programda çalışırken görün:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Hızlı seçici: hangi iş yükü için hangi dil {#which-language-for-which-workload}

| İş yükü | En güçlü uyum | Neden |
|---|---|---|
| Yaşam süresi açıklamaları olmadan doğrulanmış sistem servisleri, API'ler, ayrıştırıcılar, DB/kripto motorları | **Verum** | Yerel LLVM AOT + CBGR güvenliği + birinci sınıf iyileştirmeler, bağlamlar ve kademeli SMT doğrulaması |
| Bugün olgun ödünç alma denetleyicisi ekosistemi gerektiren sert gerçek zamanlı / çekirdek kodu | **Rust** | Olgun `crates.io` ekosistemi ve sahada sınanmış borrow-checker araç zinciri |
| Apple platformu uygulamaları ve arayüz çerçeveleri | **Swift** | Yerel Cocoa/SwiftUI tümleşimi ve Apple SDK araçları |
| Öncelikli olarak makine denetimli saf matematik ve etkileşimli teorem kanıtlama | **Lean 4 / Idris 2 / F\*** | Özel kanıt yardımcısı ekosistemleri ve taktik kütüphaneleri |
| Yerel sistem G/Ç'si olmadan öğretim veya tek başına algoritma doğrulama | **Dafny** | Yönetilen çalışma zamanlarını hedefleyen hafif, doğrulama odaklı dil |

## Özet tablosu {#tl-dr-table}

| Özellik / İlgi Alanı                 | Verum              | Rust          | Swift             | OCaml             | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|--------------------|---------------|-------------------|-------------------|--------------|--------------|--------------|-------------|
| İyileştirme türleri                  | birinci sınıf      | hayır         | hayır             | hayır             | TH/LH ile    | hayır        | evet         | evet        |
| Bağımlı türler                       | Σ/Π; yollar†       | const generics| hayır             | GADT'ler          | yükseltilmiş türler / tür aileleri | evet | sınırlı | evet      |
| SMT güdümlü                          | evet (yönlendirmeli)| kani ile     | hayır             | hayır             | LH (harici)  | hayır        | evet         | evet        |
| Sahiplik / ödünç alma                | üç katman + CBGR   | borrow-ck     | ARC               | hayır             | hayır        | doğrusal opt.| GC           | F\*→C       |
| İmzalarda yaşam süreleri             | hayır              | evet          | hayır             | hayır             | hayır        | hayır        | hayır        | hayır       |
| İmzada yan etkiler / bağımlılıklar    | bağlamlar (`using`) + `throws` + çıkarılan hesaplama özellikleri (cebirsel etkiler yok) | hayır\* | throws | etkiler (OCaml 5) | IO / etki türleri | etkiler | belirtimler | etkiler |
| Birinci sınıf async                  | evet               | evet          | evet              | evet (OCaml 5)    | IO           | hayır        | hayır        | hayır       |
| Yapısal eşzamanlılık (nursery)       | yerleşik           | tokio paketi  | task groups       | lwt / eio         | stm          | hayır        | hayır        | hayır       |
| Yetki tabanlı daraltma               | yerleşik           | hayır         | hayır             | hayır             | hayır        | hayır        | hayır        | hayır       |
| Anlamsal dürüst stdlib adları        | evet               | `Vec` vb.     | `Array` vb.       | `list` / `array`  | `[]`         | `List`       | `seq` vb.    | `list`      |
| Ayrılmış anahtar sözcükler           | 3 çekirdek (bağlama konumunda 54 bağlanamaz)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Etiketli sabitler (`sql#`, `rx#`)    | 40+ yerleşik§      | hayır         | hayır             | hayır             | TH           | hayır        | hayır        | hayır       |
| Güvenlik için sıfır maliyet varsayılanı | katman-1 otomatik | debug_assert | ARC elision       | —                 | —            | doğrusal opt.| —            | —           |
| LLVM üzerinden yerel ikili dosya     | evet               | evet          | evet              | evet (flambda)    | GHC→LLVM     | LLVM arka ucu| —            | çıkarım→C   |
| Kanıt sertifikaları                  | evet (cert strat)  | hayır         | hayır             | hayır             | LH (harici)  | evet         | hayır        | evet        |
| Kübik HoTT / yollar                  | CoreTerm parçası†  | hayır         | hayır             | hayır             | hayır        | hayır        | hayır        | hayır       |

\* Rust, `async fn` ile eşzamansızlığı ve `const fn` ile saflığı
işaretler, ancak IO, durum vb. konuları kapsayan birinci sınıf bir
*etki* ek açıklamasına sahip değildir.

† Verum'un daha geniş `CoreTerm` yapısı kübik/yol işlemlerini temsil
eder. Asgari `.vproof` kalkülüsü Π/Σ ve bunun özdeşlik türü parçasını
destekler; keyfî kübik türetmeleri denetlemez. Kaynak ayrıntılandırma,
kanıt dışa aktarımı ve yürütme kapsamı ayrı ayrı değerlendirilmelidir.
Bkz. [çekirdek sınırı başvurusu](../architecture/trusted-kernel.md).

‡ Yalnızca 3 anahtar sözcük (`let`, `fn`, `is`) her yerde çekirdek olarak
ayrılmıştır, ancak ayrıştırıcı değişken bağlama konumlarında 54 anahtar
sözcük belirtecini reddeder. Bkz.
[Anahtar sözcükler başvurusu](/tr/docs/reference/keywords).

§ Canlı bileşik sabit değer tablosu (`LiteralKind::Composite`), 70
etiket yazımını 43 farklı hedef türe eşler ve bunların 16'sının şu
anda `core/` içinde bildirimi vardır; bkz.
[Verum vs Rust](#verum-vs-rust) altındaki uyarı.

---

## Verum vs Rust {#verum-vs-rust}

**Ortak DNA**: sistem odağı, güçlü türler, GC duraklaması yok, sahiplik,
sıfır maliyetli soyutlamalar, LLVM kod üretimi.

### Verum'un farklılaştığı noktalar {#where-verum-differs}

**İyileştirme türleri birinci sınıftır.** `Int { self > 0 }`, çalışma
zamanında denetlenen bir newtype değil, bir türdür. Rust'taki en yakın
eşdeğerler `typed-builder`, çalışma zamanı `assert!` makroları veya
[`kani`](https://model-checking.github.io/kani/) ve
[`creusot`](https://github.com/creusot-rs/creusot) gibi harici araçlardır.

**Bağımlı türler.** `type SizedVec is n: Int, data: [Int; n];`, "`n`
uzunluğu, tam olarak `n` adet `Int` içeren yük" anlamına gelir —
derleyici indeks erişimlerinin güvenli olduğunu kanıtlayabilir. Rust,
önemli kısıtlamalara sahip `const generics` sunar (bağımlı dönüş
türleri yoktur, iyileştirme etkileşimi yoktur).

**Derleyici aşaması olarak SMT destekli doğrulama.** Verum, bir SMT
arka ucunu birinci sınıf bir derleme aşaması olarak bütünleştirir;
`@verify(formal)` harici bir araç kancası değil, dilbilgisinin bir
parçasıdır. (Gerçekleme, yükümlülükleri bir yetenek yönlendiricisinin
arkasındaki çözücü bağdaştırıcılarına dağıtır.) Rust'ta SMT tabanlı
doğrulama, kaynak kodu yeniden ayrıştıran harici araçlarda yaşar.

**Üç katmanlı referanslar.** Verum'da `&T` (yönetilen, CBGR denetimli,
`< 15 ns` tasarım bütçesi), `&checked T` (derleyici tarafından kanıtlanmış,
0 ns), `&unsafe T` (programcı tarafından kanıtlanmış, 0 ns) bulunur.
Rust'ta `&T` (ödünç alma denetimli, 0 ns) ve `unsafe` (programcı
tarafından kanıtlanmış) vardır. Rust'ın tek katmanı kaynak düzeyinde
daha kısıtlayıcıdır — CBGR, Rust'ın ödünç alma denetleyicisinin
reddettiği kalıplara izin verir. Rust'ın tek katmanı aynı zamanda daha
basittir.

**İmzalarda yaşam süreleri yoktur.** CBGR'nin nesil sayacı, yaşam
sürelerinin kodladığı çoğu şeyi soğurur. `fn head<T>(xs: &List<T>) ->
&T` — `'a` yoktur. Bu durum imzaları sadeleştirir ve yüksek dereceli
genel (generic) kodu yazmayı önemli ölçüde kolaylaştırır. Bedeli:
CBGR çalışma zamanı denetimi (katman 0).

**Anlamsal dürüst standart kütüphane adları.** `Vec`, `String`,
`HashMap` değil — `List`, `Text`, `Map`. Bkz.
[Anlamsal Dürüstlük](/tr/docs/foundations/semantic-honesty).

**`@` ön ekli makrolar, `!` son eki yok.** `@derive(Clone)`,
`#[derive(Clone)]` yerine geçer. `print("x")` sıradan bir fonksiyondur.
`f"{x}"` bir makro değil, bir sabit değerdir. Bkz.
[Metaprogramlama](/tr/docs/language/meta/overview).

**Açık bağlamlar.** `using [Database, Logger]`, ortamsal durumun, iş
parçacığı yerel (thread-local) değişkenlerin ve `once_cell` küresel
değişkenlerinin yerini alır. Bkz.
[Bağlam Sistemi](/tr/docs/language/context-system).

**Yetki türleri.** `Database with [Read]`, `Database` türünün bir alt
türüdür — yalnızca okuma erişimine ihtiyaç duyan bir fonksiyon yazma
yapamaz ve bu tür düzeyinde kanıtlanır. Rust eşdeğeri yoktur.

**Dile sonradan eklenmemiş, yerleşik etiketli sabitler.** `sql#"..."`,
`json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"` derleyicinin
kendisi tarafından sözcüklenir ve türlendirilir; Rust'taki en yakın
eşdeğerler harici makrolar ve her paket için ayrı `proc-macro` tabanlı
doğrulamadır.

:::warning{title="Çoğu henüz kullanılabilir bir değer üretmemektedir"}

Canlı `LiteralKind::Composite` yolunda derleyici 43 farklı türe eşlenen
70 etiket yazımını tanır ve **bu türlerden 16'sı `core/` içinde
mevcuttur — 27'si mevcut değildir**. `d#"2026-04-17"` ifadesi
`DateTime` ve `url#"..."` ifadesi `Uri` olarak türlendirilir; `core/`
bunların ikisini de bildirmez, dolayısıyla üzerlerinde hiçbir şey
çağrılamaz; `sql#"..."` ifadesi de aynı şekilde eksik olan `SqlQuery`
olarak türlendirilir. Destekleyici türe sahip etiketler arasında
`sh#"..."` (`sh`/`shell`/`bash`), argüman kaçışı ile doğrudan
`ShellCommand.new(...)` çağrısına indirgenirken diğer etiketlerin çoğu
hâlâ çalışma zamanında düz metin saklar — bunun belgelenen sonuçları
[cookbook/regex](/tr/docs/cookbook/regex) sayfasında görülebilir.

Bu paragrafta adlandırılan beş biçimden üçü bu eksik tür grubundadır.
Bunlardan herhangi birini aynı şekilde kontrol edebilirsiniz — yanıt
testin tamamıdır:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

İlki hiçbir şey yazdırmazken ikincisi bir bildirim yazdırır. Yukarıdaki
sayı gerçektir ve sözcükleme gerçektir; bunun sonundaki türlendirilmiş
değer ise çoğunlukla değildir.
:::

### Rust ne zaman doğru tercihtir {#when-rust-is-the-right-call}

- Bugün crates.io ekosistemine ihtiyacınız varsa.
- Rust'ın olgun bir geçmişe sahip olduğu `no_std` gömülü sistemler
  üzerinde çalışıyorsanız.
- Ekibiniz zaten Rust'ta derinden uzmanlaşmışsa ve proje iyileştirme
  türlerinden kayda değer bir fayda sağlamayacaksa.
- Sahiplik hatalarını hâlâ yakalayan daha basit bir tür sistemi
  istiyorsanız.

---

## Verum vs Swift {#verum-vs-swift}

**Ortak DNA**: ARC tarzı referans sayımı mevcuttur (`Shared<T>`),
fonksiyonlarda `throws` yan tümceleri, örüntü eşleme (pattern matching),
protokoller.

### Verum'un farklılaştığı noktalar {#where-verum-differs-1}

- **Üç katmanlı referanslara karşı tekdüze ARC.** Verum'un katman 0'ı
  (ARC değil) CBGR'dir; `Shared<T>` vardır ancak isteğe bağlıdır.
- **İyileştirme türleri.** Swift'te yoktur.
- **Tür soyutlaması ve bağımlılık.** Swift'in `some P` yapısı kimliğini
  korurken somut bir türü gizler; `any P` ise altta yatan türü
  değişebilen varoluşsal bir kapsayıcıdır. Bunların hiçbiri Verum'un
  değer indeksli Π/Σ yapılarıyla özdeşleştirilmemelidir. Bunlar bir güç
  hiyerarşisi değil, farklı mekanizmalardır. Bkz.
  [Swift'in opak ve kutulanmış protokol türleri](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **SMT doğrulaması.** Swift'te yoktur.
- **Anlamsal dürüst stdlib.** Swift'in `Array`, `String`, `Dictionary`
  adları işlemsel dürüstlüğe daha yakındır.
- **3 çekirdek ayrılmış anahtar sözcük.** Swift'te 70+; Verum 3 çekirdek
  anahtar sözcük (`let`, `fn`, `is`) ayırırken, değişken bağlama
  konumunda 54 anahtar sözcük belirteci bağlanamaz (bkz.
  [Anahtar sözcükler başvurusu](/tr/docs/reference/keywords)).

### Swift ne zaman doğru tercihtir {#when-swift-is-the-right-call}

- iOS / macOS geliştirme.
- ARC'nin öngörülebilirliğini ve Apple ekosistemini istiyorsanız.

---

## Verum vs OCaml {#verum-vs-ocaml}

**Ortak DNA**: ML ailesi sözdizimi omurgası, örüntü eşlemeli
varyantlar, tür çıkarımı, hızlı derleme, işlevsel-öncelikli ifade gücü.

### Verum'un farklılaştığı noktalar {#where-verum-differs-2}

- **Sahiplik ve referanslar.** OCaml tekdüze bir GC'ye sahiptir;
  Verum'da GC olmadan üç referans katmanı vardır.
- **İyileştirme türleri.** OCaml'da yoktur.
- **Bağımlı türler.** OCaml'da GADT'ler vardır ancak Σ/Π/yol türleri
  yoktur.
- **Cebirsel etkilere karşı bağlamlar.** OCaml 5, sürdürülebilir işleyicilere (resumable
  handlers) ve lif tabanlı yığın değiştirmeye sahip cebirsel etkilere
  sahiptir. Verum ise **yetki tabanlı bağlamlara** (`using [...]`) ve
  açık `throws` bildirimlerine sahiptir — bilinçli olarak daha hafif
  bir alternatif. Bağlamlar, görev-yerel depolama (task-local storage)
  üzerinde sanal tablo (vtable) dağıtımıdır (~5–30 ns); `resume`
  desteklemezler ancak her çağrıda etki işlemi maliyetini de
  ödemezler. Bu ödünleşim
  [Dil → Bağlam sistemi → Bağlamlar ne *değildir*](/tr/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects)
  bölümünde ayrıntılı olarak açıklanmaktadır.
- **Eşzamanlılık.** Verum yapısal eşzamanlılığı (`nursery`) ve
  `select` yapısını yerleşik olarak sunar; OCaml `eio` / `lwt`
  kütüphanelerine dayanır.
- **Kanıt DSL'si.** OCaml'da yoktur; Verum teoremleri ve taktikleri
  bütünleştirir.

### OCaml ne zaman doğru tercihtir {#when-ocaml-is-the-right-call}

- OCaml'ın ünlü olduğu sıkı yerel kod derleme döngüsüne ihtiyacınız
  varsa.
- Cebirsel etkileri kütüphane ilkelleri olarak istiyorsanız.
- Probleminiz bir GC üzerinde temiz biçimde ayrışıyorsa; ince taneli
  bellek denetimine ihtiyacınız yoksa.

---

## Verum vs Haskell {#verum-vs-haskell}

**Ortak DNA**: güçlü, ifade gücü yüksek tür sistemi; varsayılan olarak
saf olma eğilimleri; tür sınıfları (Verum'da *protokoller*).

### Verum'un farklılaştığı noktalar {#where-verum-differs-3}

- **Etkiler ve bağımlılıklar.** Haskell'in `IO` türü açık sıralamaya
  sahip eylemleri temsil eder; Verum'un `using [...]` yapısı ise
  gereken bağlam yetkilerini açığa çıkarır. Bağımlılık erişimi ve
  etki bileşimi farklı sözleşmelerdir. Eşit ifade gücü iddiası,
  davranışı, etkileri ve işleyicileri koruyan tanımlı bir çeviri
  gerektirirdi; burada böyle bir çeviri kurulmamıştır. Bkz.
  [Haskell I/O anlambilimi](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  ve [Verum bağlam sistemi](/tr/docs/language/context-system).
- **Tembellik (Laziness).** Haskell varsayılan olarak tembeldir. Verum
  katıdır (strict); tembel veri yapıları isteğe bağlıdır.
- **Bellek modeli.** Haskell'de GC vardır. Verum'da üç referans
  katmanı bulunur.
- **SMT / doğrulama.** Haskell LiquidHaskell'e (bir eklentiye)
  dayanır; Verum SMT'yi birinci sınıf bir aşama olarak bütünleştirir.
- **Kanıt DSL'si.** Haskell'de bütünleşik bir kanıt dili yoktur; Verum'da
  teoremler ve taktikler vardır.
- **Tür düzeyi programlama.** GHC'nin `DataKinds` uzantısı uygun veri
  türlerini cinslere (kinds) yükseltir ve tür aileleri tür düzeyi
  fonksiyonları destekler. Verum bağımlı-fonksiyon ve bağımlı-çift
  yapılarını sunar; daha geniş kübik gösteriminin yukarıda açıklanan
  parça sınırları vardır. Bu olgular tek başına tam diller arasında
  bir kapsama ilişkisi kurmaz. Bkz.
  [GHC veri türü yükseltimi](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Haskell ne zaman doğru tercihtir {#when-haskell-is-the-right-call}

- Ekibiniz tembel-işlevsel bir dünyada verimli çalışıyorsa.
- Mevcut Hackage ekosistemini istiyorsanız.

---

## Verum vs Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Bu sistemler bağımlı türleri ve kanıt inşasının kanıt denetiminden
ayrılmasını paylaşır. Kalkülüsleri, çalışma zamanı modelleri ve
destekledikleri kütüphaneler farklılık gösterir; bir özellik kontrol
listesi matematiksel gücün bir sıralaması değildir.

### Lean'in gerçek temel çizgisi {#lean-s-actual-baseline}

Lean bir programlama dilini biçimsel akıl yürütmeyle birleştirir.
Çekirdeği açık terimleri denetler ve Rust ile Lean'de bağımsız
denetleyici gerçeklemeleri mevcuttur. Dolayısıyla çoklu denetleyiciler
Verum'a özgü bir avantaj değil, paylaşılan bir mühendislik tekniğidir.
[Lean'in çekirdek başvurusu](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

Lean ayrıca kanıtlarda kullanımlarına ilişkin açık kısıtlamalarla
birlikte çalıştırılabilir `partial` ve `unsafe` tanımlamalarını da
destekler. Uygulama kodundaki genel özyineleme, her programın tam
(total) olduğunun kanıtlanmasını gerektirmez.
[Lean'in özyineleme başvurusu](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

Her iki sistem için de bir kanıtı kabul etmek ile ifadesinin yazarın
kastettiği anlama geldiğini saptamak ayrı denetimlerdir. İçe aktarılan
aksiyomlar ve yerel değerlendirme güveni de seçilen profile aittir.
[Bir Lean kanıtını doğrulama](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### Verum'un somut yönelimi {#verum-s-concrete-direction}

Verum, sistem programlamayı, bellek/referans disiplinini, sözleşmeleri
ve kanıt yapıtlarını tek bir dil platformunda birleştirmeyi amaçlar.
Faydalı genişletme noktaları belirlidir:

| Mekanizma | Mevcut yüzey | Gerekli sınır |
|---|---|---|
| Kanıt terimi yeniden oynatma | Kapalı Π/Σ/özdeşlik türü sertifikaları | Kesin kalkülüsü, denetlenen ifadeyi ve desteklenen kaynak köprüsünü belirtin |
| Çoklu denetim stratejileri | Doğrudan ve NbE denetimi, artı bildirim (manifest) politikası | Paylaşılan bağımlılıkları ve eksik sonuçları koruyun |
| Temel envanterleri | Atıf sınıflandırması ve bilinen çakışma denetimleri | Sınıflandırma bir yorumlama kurmaz veya tutarlılığı kanıtlamaz |
| Kuram birlikte çalışabilirliği | Dışa aktarım ve çerçeve atfı | İfade iskelelerini çevrilmiş türetmelerden ayırın |
| Uygulama doğrulaması | Sözleşmeler, çözücü yönlendirmesi ve yürütme araçları | Çözücü güvenini ve çalışma zamanı koruma yükümlülüklerini belirleyin |

[Çekirdek sınırı başvurusu](../architecture/trusted-kernel.md) bu
arayüzlerin neleri tesis ettiğini belirtir. [Kaynak köprüsü](../verification/knowledge-systems.md#source-to-goal-boundary)
türlerini ve kapsamlarını sadık biçimde çeviremediği AST biçimlerini
açıkça reddeder; bu, elle sağlanan biçimsel terimleri kabul etmekten
ayrıdır. Bunların birleşimi
[bilgi sistemi bütünleştirmesi](../verification/knowledge-systems.md)
için değerlidir: varsayımlar, kanıtlar ve çalıştırılabilir davranış bir
arada görünür tutulabilir. Bu durum başka bir kanıtlayıcıya kıyasla
daha yüksek sağlamlık, daha güçlü temeller, üstün performans veya tam
özellik eşitliği tesis etmez.

### Araç seçimi {#choosing-a-tool}

Projenizin dayandığı matematiği halihazırda biçimselleştirmiş olan
kanıtlayıcıyı ve kütüphaneleri kullanın. Verum'u uygulama dili
bütünleştirmesi ve açık doğrulama arayüzleri somut bir mühendislik
sorununu çözdüğünde değerlendirin; ilgili arka ucu ve kanıt parçasını
kendi iş yükünüz üzerinde sınayın. İki seçenekten hiçbiri diğer sistemi
kuramsal bir sınır olarak görmeyi gerektirmez.

---

## Verum vs F\* {#verum-vs-f}

**Ortak DNA**: iyileştirme türleri, SMT güdümlü doğrulama, pratik
doğrulama odağı.

### Verum'un farklılaştığı noktalar {#where-verum-differs-4}

- **Otomasyon arayüzleri.** Verum çözücü yönlendirmesini ve doğrulama
  kiplerini açığa çıkarır. F\* ise SMT otomasyonunu programlanabilir
  Meta-F\* taktikleriyle birleştirir; tek başına çözücü seçimi kanıt
  güçlerini sıralamaz. Desteklenen hedefleri, saklanan kanıtları ve
  güven sınırlarını karşılaştırın. Bkz.
  [F\* taktikleri](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Sistem bütünleştirmesi.** Verum kendi üç katmanlı referans modelini
  dil platformunun içinde geliştirir. F\*, eşzamanlı kod için Pulse
  dahil olmak üzere çeşitli çıkarım (extraction) yollarına ve
  doğrulanmış buyruksal programlama olanaklarına sahiptir. Bellek ve
  eşzamanlılık garantileri yalnızca çıktı diline değil, seçilen kaynak
  parçasına ve çıkarım yoluna bağlıdır.
- **Kübik gösterim.** Verum'un daha geniş `CoreTerm` yapısı kübik
  işlemler içerir. Bu somut bir genişletme yüzeyidir; keyfî kübik HoTT
  kanıtlarının asgari denetleyicisi tarafından kabul edildiği veya her
  arka uç üzerinden çevrildiği iddiası değildir.
- **Araçlar.** Verum bir LSP ve etkileşimli araçlar sunar. F\*,
  artımlı etkileşimli geliştirme dahil hem Emacs'i hem de VS Code'u
  destekler. İlgili düzenleyiciyi ve iş akışını doğrudan değerlendirin.
  [Resmi F\* genel bakışı](https://github.com/FStarLang/FStar/blob/master/README.md)
  düzenleyici desteğini, çıkarımı ve Pulse'u açıklar.

### F\* ne zaman doğru tercihtir {#when-f-is-the-right-call}

- Low\*-hedefli sistem kodu (kriptografi, ağ yığınları) yazıyorsanız ve
  mevcut F\* standart kütüphanesi ile kanıtları yük taşıyıcıysa.
- Halihazırda F\* ekosisteminin derinliklerindeyseniz.

---

## Verum vs Dafny {#verum-vs-dafny}

**Ortak DNA**: iyileştirme türleri, SMT güdümlü doğrulama,
geliştirici odaklı doğrulama.

### Verum'un farklılaştığı noktalar {#where-verum-differs-5}

- **Çalışma zamanı bütünleştirmesi.** Dafny kendi seçili derleme arka
  ucunu kullanır; Verum üç katmanlı referanslara sahip bir çalışma
  zamanı geliştirir. Hedef iş yükü için somut tahsis ve doğrulama
  sözleşmelerini karşılaştırın.
- **Koleksiyonlar.** Dafny'nin dizileri (sequences), kümeleri ve
  eşlemeleri dil tarafından tanımlanan anlambilime sahip matematiksel
  değer türleridir. Derlenmiş gösterimleri onları konak koleksiyonlar
  etrafındaki ince sarmalayıcılara indirgemez. Verum'un adlandırma
  tercihleri daha güçlü bir matematiksel garanti değil, bir API
  tercihidir.
- **Eş-tümevarım (Coinduction).** Dafny eş-tümevarımlı veri türlerini
  ve en büyük yardımcı teoremleri (greatest lemmas) destekler. Bu
  mekanizmalar Verum'un daha geniş gösterimindeki kübik/yol
  yapıcılarından ayrıdır; hiçbiri diğerinin yerini tutmaz.
- **Kanıt geliştirme.** Dafny, SMT boşaltmasını açık yardımcı
  teoremler, tümevarım, savlar (assertions), `assert ... by` blokları
  ve `calc` kanıtlarıyla birleştirir. Verum'un doğrulama kipleri
  denetim politikasını ve otomasyonu yapılandırır; kip adlarını saymak
  kanıt ifade gücünü ölçmez. Faydalı bir karşılaştırma, aynı
  yükümlülükler için kanıt yapısını, varsayımları ve yeniden
  üretilebilir kanıtları izler.

Bu Dafny mekanizmaları kendi
[başvuru kılavuzunda](https://dafny.org/dafny/DafnyRef/DafnyRef) belirtilmiştir.

### Dafny ne zaman doğru tercihtir {#when-dafny-is-the-right-call}

- .NET veya JVM ile sıkı bütünleştirmeye ihtiyacınız varsa.
- Dilin kendini kanıtlamış öğretim araç takımını istiyorsanız —
  çevrimiçi oyun alanı doğrulamaya başlangıç için mükemmeldir.

---

## Verum vs Zig {#verum-vs-zig}

**Ortak DNA**: sistem odağı, açık denetim, comptime (Verum'un
`meta` yapısı), gizli tahsis yok.

### Verum'un farklılaştığı noktalar {#where-verum-differs-6}

- **Türler.** Verum'da iyileştirme ve bağımlı türler vardır; Zig'de
  yoktur.
- **Doğrulama.** Verum'da bir derleyici aşaması olarak SMT doğrulaması
  vardır; Zig çalışma zamanı testlerine ve `unreachable` yapısına
  dayanır.
- **Sahiplik.** Zig'de yoktur; programcı ayırıcıları açıkça yönetir.
  Verum'da CBGR + üç katman vardır.
- **Async.** Zig 0.11 sürümünde async özelliğini kaldırdı; Verum'un
  async modeli yapısal eşzamanlılık önceliklidir.
- **Ayrılmış anahtar sözcükler.** Verum 3 çekirdek anahtar sözcük ayırır
  (bağlama konumunda 54 bağlanamaz; bkz.
  [Anahtar sözcükler başvurusu](/tr/docs/reference/keywords)); Zig ~40.

### Zig ne zaman doğru tercihtir {#when-zig-is-the-right-call}

- Her sınırda elle ayırıcı denetimi istiyorsanız.
- Verum'dan daha küçük bir dil istiyorsanız.
- Zig'in C uyumluluğu yaklaşımına ihtiyacınız varsa.

---

## Verum vs Go / Java / Kotlin / sunucu için Swift / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum doğrudan rekabet etmemektedir. Bu diller farklı öncelikleri
hedefler — hızlı yineleme, yönetilen çalışma zamanları, geniş
ekosistemler, endüstriyel araçlar. Verum'u öğrenmek daha zordur ve
başlangıçta yazması daha yavaştır.

Soru, birlikte gönderdiğiniz değişmezlerin öğrenme maliyetine değip
değmediğidir. Doğrulanmamış bir CRUD servisi, doğrulanmış bir CRUD
servisinden felaket derecede kötü değildir. Doğrulanmamış bir
mutabakat (consensus) algoritması ise bazen *öyledir*. Seçiminizi
buna göre yapın.

---

## Verum ne zaman doğru tercihtir {#when-verum-is-the-right-call}

- **Güvenlik kritik sistemler**: çekirdekler, hipervizörler,
  kriptografi, mutabakat, işlem (transaction) işleyicileri.
- Bir-eksik/bir-fazla (off-by-one) hatasının bir CVE anlamına geldiği
  **protokol gerçeklemeleri**.
- Doğruluğun pazara çıkış süresinden daha önemli olduğu **finansal
  sistemler**.
- Gerçek derleme performansı *ve* gerçek kanıtlara ihtiyaç duyan
  **araştırma projeleri**.
- Biçim (shape) değişmezlerinin yük taşıyıcı olduğu **veri hatları ve
  ETL'ler** (bkz. [cookbook/shape-safe](/tr/docs/cookbook/shape-safe)).
- **Şu anda** `// SAFETY: ...` **yazdığınız ve keşke bir çözücü
  denetlese dediğiniz her yer.**

## Verum ne zaman yanlış tercihtir {#when-verum-is-the-wrong-call}

- Verum ekosisteminde henüz bulunmayan bir pakete ihtiyacınız varsa ve
  taşıma maliyeti caydırıcıysa.
- Ekip iyileştirme türleri hakkında akıl yürütmeye hazır değilse
  (atlanabilirler, ancak bu değerin yarısını ortadan kaldırır).
- Alanın doğruluk bütçesi öğrenme yatırımını haklı çıkarmıyorsa (hızlı
  prototipler, betikler, tek seferlik araçlar).
- .NET / JVM / JS platformlarına özgü yönetilen çalışma zamanı
  özelliklerine ihtiyacınız varsa.

---

## Ayrıca bkz. {#see-also}

- **[Mühendislik İlkeleri](/tr/docs/foundations/principles)** — Verum'un
  zorunlu kıldığı on mühendislik ilkesi.
- **[Anlamsal Dürüstlük](/tr/docs/foundations/semantic-honesty)** —
  standart kütüphaneyi şekillendiren adlandırma felsefesi.
- **[Kademeli Doğrulama](/tr/docs/foundations/gradual-verification)** —
  Verum'u hem Rust'tan hem Coq'tan ayıran on üç stratejilik merdiven.
- **[Rust / TypeScript / Go'dan Geçiş](/tr/docs/migrating/from-rust)**
  — somut çeviri kılavuzları.
