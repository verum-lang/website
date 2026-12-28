---
sidebar_position: 3
title: Kademeli Doğrulama
description: Çalışma zamanı savlarından çapraz doğrulanmış kanıt sertifikalarına ve tutarlılık denetimlerine uzanan on üç stratejilik merdiven.
locale: "tr"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/tr/docs/foundations/gradual-verification"
---

# Kademeli Doğrulama {#gradual-verification}

Verum'da doğrulama bir kip değil, bir **spektrumdur**. Tek bir program
genellikle on üç stratejiyi birden kapsar — prototiplerde `runtime`, iş
mantığında `formal`, doğru olması gereken aksi halde roketin gökten
düşeceği o tek sayfa kodda ise `certified`.

Bu sayfa merdiveni, anlambilimini, maliyetlerini ve ne zaman bir
basamak yukarı çıkılacağını açıklar.

## Hızlı başlangıç {#quick-start}

İyileştirilmiş bir türü, denetlenmiş bir işlev son koşulunu ve SMT ile kanıtlanmış bir teoremi tek bir çalıştırılabilir modülde birleştirin:

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## İlke: arka uç değil, niyet {#principle-intent-not-backend}

`@verify(...)` bir çözücü adı değil, bir **strateji** alır. Derleyici,
hedefin biçimine göre yetenek yönlendiricisi üzerinden tek bir
bağdaştırıcıya, portföye, senteze veya salt taktik aramasına dağıtım
yapar. Gelecek bir sürüm daha iyi bir arka uç eklediğinde ek
açıklamalarınız değişmez.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

`@verify(formal)` özniteliği "ne işe yarıyorsa onu kullan" der.
Yönlendirici yükümlülüğün kuramını — doğrusal tam sayı aritmetiği,
niceleyicisiz diziler, bit vektörleri — inceler ve buna göre bir
bağdaştırıcı seçer.

Dağıtım kuralları için
[verification/smt-routing](/tr/docs/verification/smt-routing) sayfasına
bakın.

## On üç strateji {#the-thirteen-strategies}

Dilbilgisinin kendi sıralaması (`grammar/verum.ebnf`):

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Niyet**: "çalışma zamanında denetle".

- `assert`, `requires`, `ensures` ve iyileştirme yüklemleri
  **çalışma zamanı paniklerine** dönüşür.
- SMT yok. Statik kanıt yok.
- Maliyet: çağrı başına nanosaniyeden mikrosaniyeye; `debug_assert`
  kullanıldığında ve derleme sürüm (release) kipi olduğunda denetim
  atılır.
- Kullanım: prototipler, keşif amaçlı kod, değişmezin henüz tam
  bilinmediği sıcak kod.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures çalışma zamanında denetlenir
}
```

### `static` {#static}

**Niyet**: "tür sisteminin denetleyebildiklerini denetle".

- Veri akışı: kullanılmayan değiştirilebilir durum, ilklendirilmemiş
  okumalar, eksik eşleşmeler.
- CBGR (yetki tabanlı nesil referansları): referans katmanları (bkz.
  [language/cbgr](/tr/docs/language/cbgr)).
- Yüklemin SMT-doğal ve karar verilebilir olduğu yerlerde iyileştirme
  türlemesi.
- Önemsiz olmayan yükümlülükler için çözücü çalışmaz — bunlar çalışma
  zamanı denetimlerine dönüşür.
- Maliyet: yalnızca derleme zamanı; `@verify(static)`,
  `[verify].default_strategy = "static"` veya bir derleme profilinde
  `verification = "static"` ile etkinleştirilir.
- Kullanım: derleyicinin statik denetimlerinin yeterli olduğu her yer.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // sıfıra bölme denetimi gerekmez
}
```

### `formal` {#formal}

**Niyet**: "her yükümlülüğü SMT motoruyla kanıtla".

- SMT ile boşaltılabilen tüm hedefler çözücüye gönderilir.
- Çözücü yapılandırılan zaman aşımıyla çalışır (`verum.toml` içinde
  `[verify].solver_timeout_ms` varsayılan olarak 10 000 ms'dir; CLI'da
  `verum verify --timeout` varsayılan olarak 120 s'dir).
- Sağlanamayan (unsatisfiable) hedefler karşıt örnekle birlikte
  derleme hatasına dönüşür.
- Maliyet: yükümlülük başına 10 ms – 10 s.
- Kullanım: iş mantığı, alan değişmezleri, normal servislerdeki kritik
  fonksiyonlar.
- Bu, **önerilen başlangıç basamağıdır**. Derleme sürelerini
  süründürmeden doğrulama kazanımlarının büyük çoğunluğunu yakalar.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Niyet**: "işte taktik kanıtım — yeniden denetle".

Tarihsel olarak `formal` için bir takma addı; bugün **ayrı** bir
stratejidir:

- Kullanıcı bir `proof { … }` taktik bloğu sağlar; güvenilir çekirdek
  bunu yeniden denetler.
- Sınırsız kullanıcı süresi, mekanik olarak denetlenmiş sonuç;
  tümevarımı ve tek başına SMT'nin erişemediği diğer her şeyi kabul eder
  (ν = ω + 1 — saf SMT'ye üstün gelen ilk basamak).
- Kullanım: teoremler (kod sözleşmelerinin aksine), tümevarım veya
  yardımcı teorem ayrıştırması içeren her şey.

### `fast` {#fast}

**Niyet**: "olabildiğince çoğunu hızlıca kanıtla; geri kalanını çalışma
zamanına indirge".

- Sıkı zaman aşımlı SMT (temel `[verify].solver_timeout_ms` değerinin `0.3×`'i).
- Zaman aşımına uğrayan yükümlülükler sessizce çalışma zamanı
  denetimlerine düşürülür.
- Derleyici doğrulama sürelerini ve maliyet dökümlerini kaydeder (bkz.
  `verum verify --profile --show-cost`).
- Maliyet: derlemede `formal`'dan 3× daha hızlı; kanıtlanan
  yükümlülükler için sıfır ek çalışma zamanı maliyeti, düşürülenler
  için küçük maliyet.
- Kullanım: yinelemeli geliştirme döngüleri, dallar üzerinde CI, derleme
  süresinin acıya baskın geldiği düşük kritiklikteki kod.

Ödünleşim: daha sıkı stratejinin reddedeceği kodu birleştirebilirsiniz.
Yayınlamadan önce ana dalda `@verify(formal)` çalıştırın.

### `complexity_typed` {#complexitytyped}

**Niyet**: "polinom zamanlı yükümlülükleri sınırlı aritmetik bir kuram
içinde boşalt".

- Sınırlı aritmetik doğrulama: yükümlülük pragma düzeyinde seçilen
  `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` katmanı üzerinden
  yönlendirilir.
- Merdivende kesin olarak `fast` ile `formal` arasında yer alır
  (ν = 3).
- CI bütçesi ≤ 30 s; UNKNOWN, `fast` gibi ihtiyatlı bir kabule
  indirgenir.
- Kullanım: *kaynak sınırının kendisinin* sözleşmenin parçası olduğu
  karmaşıklığa duyarlı kod (polinom zamanlı garantiler, yapılabilirlik
  kanıtları).

### `thorough` {#thorough}

**Niyet**: "her şeyi paralel olarak üzerine gönder".

- Kullanılabilir çözücü bağdaştırıcılarını ve bir taktik arama
  stratejisini paralel olarak yarıştırır.
- İlk başarılı kapanış kazanır.
- Başarısız stratejiler farklı taktikler, yardımcı teorem kümeleri ve
  sezgisel yöntemlerle yeniden denenir.
- Tam belirtim disiplinini gerektirir: zorunlu `decreases`,
  `invariant`, `frame` yan tümceleri (ν = ω · 2).
- Maliyet: derleme süresinde `formal`'dan 2× daha yavaş; sıfır ek
  çalışma zamanı maliyeti.
- Kullanım: `formal`'ın kapatamadığı zor hedefler; yoğun doğrulamalı
  modüller; sürüm öncesi sıkılaştırma geçişi.

### `reliable` {#reliable}

**Niyet**: "iki bağımsız çözücü mutabık kalmalı".

Tarihsel olarak `thorough` için bir takma addı; bugün **ayrı** bir
stratejidir:

- `thorough` çalıştırır, ardından **bağımsız doğrulama motorlarının**
  uyum içinde UNSAT döndürmesini şart koşar; herhangi bir uyuşmazlık
  UNKNOWN durumuna indirgenir (ν = ω · 2 + 1).
- Maliyet: ≈ 2× `thorough`.
- Kullanım: güvenilirliğine atıf yapılacak sonuçlar — gözden geçirme
  kapıları, çözücü hatası şüpheciliği, `certified` öncesi çapraz
  denetim.

### `certified` {#certified}

**Niyet**: kesin bir ifade için bağımsız olarak denetlenebilir kanıt
gerektirir.

Tek başına bir strateji adı bu kanıtı sağlamaz. Raporun gerçek kanıt
türünü ve denetleyici sonucunu inceleyin. Çözücüler arasındaki mutabakat,
yapısal bir sertifika zarfı veya bir kaynak köken kaydı yerel bir kanıt
terimi değildir. `verum check --export-proofs` tarafından üretilen genel
bir harici sertifika arşivi yoktur.

[Yerel kanıt yeniden oynatma profilleri](/tr/docs/tooling/native-proof-replay),
kabul edilen yargıları için somut bir denetim yolu sağlar. Kesin kaynak
profilleri, bağımlı mantıksal teoremleri sonlu fonksiyon gövdesi
sözleşmelerinden ayırır. Başarılı bir yeniden oynatma, gerçek ifadenin
ve sertifikanın seçilen temel ve sınırlar altında her iki yerel
algoritmadan da geçmesini gerektirir. Desteklenmeyen ifadeler ve kaynak
tükenmesi açık başarısızlık durumlarıdır.

[Harici proje kanıt dışa aktarımı](/tr/docs/verification/proof-export),
tam türlendirilmiş kaynak ifade ve kanıt çeviri boyunca taşınabilene
kadar kullanılamaz durumdadır. Bir doğrulama etiketi düzenleyici
sertifikasyonu veya kanıtlanmış kaynak ile çalıştırılabilir davranış
arasındaki örtüşmeyi tesis etmez.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Niyet**: "yalnızca iddiayı (α) değil, çalışma zamanı hikâyesiyle (ε)
tutarlılığını da doğrula".

Tutarlılık (coherence) ailesi iki yapıtı birbirine karşı denetler —
statik α-sertifikası ve ε-tarafı (`@enact(epsilon = ...)` konumuna
eklenen çalışma zamanı davranışı iddiası):

- **`coherent_static`** — α-tarafı `certified` tarzında doğrulanır,
  ε-tarafı *sembolik* ε-iddiası aracılığıyla boşaltılır; çalışma zamanı
  izleyicisi yoktur. Polinom zamanlı; CI bütçesi ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — α-tarafı `certified`, ε-tarafı ise çalışma
  zamanında çalışma zamanı ε-izleyici katmanı üzerinden denetlenir (tam
  tutarlı kural çekirdek doğrulaması tamamlanırken `verum audit --coherent`
  komutunun şu anda beklemede durumu bildirdiğini unutmayın). İz sınırlı;
  CI bütçesi ≤ 5 dak (ν = ω·2 + 4).
- **`coherent`** — katı biçim: **hem** α-eklemlemesi hem de
  ε-koordinatı derleme zamanında boşaltılır ve çekirdek her iki
  sertifikayı da yeniden denetler. Tek-üstel; CI bütçesi ≤ 30 dak
  (ν = ω·2 + 5).

`verum_kernel::eps_mu` tutarlılık mekanizması tarafından desteklenir
(bkz. [Edimsel ikil](../verification/actic-dual.md) ve
[doğrulama bölümündeki kademeli doğrulama](../verification/gradual-verification.md)).
Kullanım: statik olarak kanıtlanmış bir iddianın yalnızca çalıştırılabilir
anlambilimle bir arada bulunmasının değil, onunla örtüştüğünün
gösterilebilir olmasının gerektiği kanıt derlemeleri ve çekirdekler.

### `synthesize` {#synthesize}

**Niyet**: "gerçeklememi denetleme; belirtimden bir tane üret".

- Belirtimi bir sentez problemi olarak ele alır.
- Verilen `requires` / `ensures` / tür imzasını kanıtlanabilir biçimde
  sağlayan bir fonksiyon gövdesi üretir.
- Elle yazması aşırı yorucu olan basit cebirsel kodlar, arama
  tabloları, durum makineleri için kullanışlıdır.
- Maliyet: arama derinliği sınırlı — pratik durumlar için 5× `formal`.
- Kullanım: basmakalıp kod üretimi, "ne istediğimi biliyorum ama oraya
  nasıl ulaşacağımı değil" problemleri.

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // gövde derleyici tarafından sentezlenir
}
```

Sentez motoru sınırlıdır; karmaşık sentez hedefleri (varoluşsal
niceleyiciler veya özyineleme içerenler) şu anda başarısız olur.
Fonksiyon gerçekten mekanik olmadıkça kodu yazmayı ve `formal`
kullanmayı tercih edin.

## `@verify` ek açıklaması olmadan varsayılan {#default-without-a-verify-annotation}

Ek açıklamasız fonksiyonlar etkin proje profilini ve manifest
varsayılanlarını izler: `application` ve `systems` profilleri hem `dev`
hem de `release` kiplerinde varsayılan olarak **`runtime`** kullanırken,
`research` profili varsayılan olarak **`formal`** (`dev` / `test`) ve
**`certified`** (`release`) kullanır. Bundan ayrı olarak, `verum.toml`
içindeki `[verify].default_strategy` varsayılanı **`"formal"`** şeklindedir
(`solver_timeout_ms = 10000` ile).

Proje genelindeki doğrulama varsayılanlarını açıkça yapılandırmak için:

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Gerçekçi bir karışım {#a-realistic-mixture}

```verum
// Sıcak yol, agresif biçimde kanıtlanmış
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Alan mantığı; tam güçte SMT
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Sıradan kod — etkin profil varsayılanını izler
public fn format_duration(d: Duration) -> Text { ... }

// Prototip kodu; daha sonra iyileştir
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Her ek açıklama açıktır. Gözden geçirme sırasında strateji etiketlerini
tarayıp "bu neden hâlâ `runtime`?" veya "bu `certified` olmayı hak
ediyor mu?" diye sorabilirsiniz.

## Merdivende yukarı çıkmak {#moving-up-the-ladder}

Yükseltme **mekaniktir**:

1. `runtime` ile başlayın. Savlar yazın. Test edin.
2. `verum verify --profile --show-cost` (veya `verum verify --ladder`)
   çıktısını inceleyin — fonksiyon başına süreleri, maliyet dökümlerini
   ve strateji kararlarını raporlar.
3. Sıcak değişmezleri iyileştirme türleri veya `ensures` yan tümceleriyle
   ek açıklayın.
4. `@verify(formal)` düzeyine yükseltin; derleyici SMT yükümlülükleri
   üretir.
5. Kritik dilim için `@verify(thorough)` veya `@verify(certified)`
   düzeyine çıkın.

Her adımda **kod değişmez** — yalnızca garanti değişir.

## Maliyet özeti {#costs-summary}

| Strateji       | Temel çizgiye göre derleme süresi | Çalışma zamanı maliyeti |
|----------------|-----------------------------------|-------------------------|
| `runtime`      | aynı                              | çağrı başına panik denetimi |
| `static`       | aynı (temel çizgi)                | sıfır                   |
| `fast`         | fonksiyon başına +%5-15           | bazı panik denetimleri  |
| `complexity_typed` | sınırlı (≤ 30 s CI bütçesi)   | sıfır (UNKNOWN `fast` gibi düşürülür) |
| `formal`       | fonksiyon başına +%20-50          | sıfır                   |
| `proof`        | kullanıcı yazımı taktik süresi; çekirdek yeniden denetimi hızlı | sıfır |
| `thorough`     | fonksiyon başına +%50-150         | sıfır                   |
| `reliable`     | ≈2× `thorough` (iki çözücü)       | sıfır                   |
| `certified`    | fonksiyon başına +%200-500        | sıfır                   |
| `coherent_static` | polinom zamanlı (≤ 60 s CI bütçesi) | sıfır              |
| `coherent_runtime` | ≤ 5 dak CI bütçesi            | izlenen yollarda ε-izleyici |
| `coherent`     | en kötü durumda tek-üstel         | sıfır                   |
| `synthesize`   | fonksiyon başına +%500+           | sıfır                   |

Tamamen doğrulanmamış temel çizgiye göredir. Gerçek sayılar hedef
karmaşıklığına bağlıdır; iyi ayarlanmış projeler için 10×'e, nadir
patolojik durumlarda ise 100×'e yakın değerler bekleyin.

## Kademeli olmanın *anlamına gelmediği* şeyler {#what-gradual-does-not-mean}

Kademeli doğrulama "daha fazlasını almak için daha fazla öde" demek
değildir. SMT boşaltması **çalışma zamanında ücretsizdir** — kanıtlanan
yükümlülükler tamamen silinir.

Ödediğiniz şey derleme süresi ve değişmezi yazmanın bilişsel
maliyetidir. *Ürün* — ikili dosya — daha fazlası kanıtlandığında
genellikle **daha küçüktür**, çünkü gereksiz çalışma zamanı denetimleri
düşer.

Kademeli olmak aynı zamanda bir güven **sürekliliği** de değildir: bir
`runtime` fonksiyonu `formal` bir çağıran tarafından kısmen güvenilir
sayılmaz. Çağıranın kendi `formal` ek açıklaması "yükümlülüklerini
kanıtla" anlamına gelir; bazıları bir `runtime` çağrılanından geliyorsa
çözücü bunları aksiyom olarak görür — ki bu durum kanıt çıktısında ve
detaylandırılmış herhangi bir `.vproof` sertifikasında (`verum check-proof`
aracılığıyla yeniden denetlenir) açıkça işaretlenir.

## Çağrı sınırları boyunca `@verify` stratejileriyle etkileşim {#interaction-with-verify-strategies-across-call-boundaries}

`@verify(formal)` bir fonksiyon `@verify(runtime)` bir fonksiyonu
çağırdığında:

- Çağrılanın `ensures` koşulu, çağıranın bağlamında **derleme zamanı
  varsayımı** hâline gelir.
- Çağrılanın `requires` koşulu ise çağrı noktasında (çağıranın
  stratejisi tarafından) hâlâ boşaltılmak zorundadır.

Bu, stratejilerin kesin biçimde toplamsal olmadığı tek yerdir — ancak
doğru varsayılandır. "Biçimsel çekirdek, çalışma zamanı kabuğu"
mimarisinin çalışmasını sağlar: kabuk fonksiyonları `runtime` kullanır,
hiçbir şey kanıtlamaz, ancak imzaları çekirdeğin kanıtlarını besler.

## Araçlar {#tooling}

- **`verum check`** — etkin yapılandırma altında tür denetimi ve statik
  denetimler çalıştırır.
- **`verum check -Z verify.default_strategy=formal`** (veya
  **`verum build --verify formal`**) — CLI üzerinden varsayılan doğrulama
  stratejisini geçici olarak geçersiz kılar.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — fonksiyon
  başına doğrulama sürelerini, maliyet dökümlerini ve 13 stratejilik merdiven
  kararlarını raporlar (JSON kaydetmek için `--export <PATH>` geçirin).
- **[Yerel kanıt yeniden oynatma](/tr/docs/tooling/native-proof-replay)** —
  açık bir profil altında kesin bir yerel yargıyı veya desteklenen bir
  kaynak bildirimi denetler.

Tam komut yüzeyi için [tooling/cli](/tr/docs/tooling/cli) sayfasına
bakın.

## Ayrıca bkz. {#see-also}

- **[Mühendislik İlkeleri](/tr/docs/foundations/principles)** — 4. ilke.
- **[verification/gradual-verification](/tr/docs/verification/gradual-verification)** —
  stratejilerin nasıl birleştiğinin mekaniği.
- **[verification/smt-routing](/tr/docs/verification/smt-routing)** —
  yönlendiricinin arka uçları nasıl seçtiği.
- **[verification/proofs](/tr/docs/verification/proofs)** — bir
  fonksiyonu merdivende yukarı çıkaran uygulamalı örnek.
- **[language/proof-dsl](/tr/docs/language/proof-dsl)** — `formal` /
  `certified` stratejilerini destekleyen teorem düzeyindeki kanıtlar.
