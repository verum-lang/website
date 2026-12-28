---
sidebar_position: 0
title: Doğrulama
slug: "/tr/docs/category/verification"
description: "Verum dokümantasyonu: Doğrulama."
locale: "tr"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verum'da Doğrulama {#verification-in-verum}

Verum; yürütülebilir programları, sözleşmeleri ve açık kanıtları birbirine
bağlar. Doğrulama arayüzü her sonucu incelenebilir kılmalıdır: denetlenen
ifade, varsayımları, karar veren mekanizma ve tamamlanmamış tüm işler.
Farklı yollar farklı türde kanıtlar sunar. Bir sonuç başka bir sistemin
kararlarına yetki verecekse [çekirdek sınırları](../architecture/trusted-kernel.md)
sayfasıyla başlayın.

Bu sayfa **derin mimari giriş noktasıdır**. *Verum'da doğrulamanın hangi
problemi çözdüğünü*, *derleyicinin bu problemi nasıl kodladığını* ve
*her özelliğin boru hattında nerede yaşadığını* açıklar. Bunu izleyen
alt bölümlerin her biri tek bir katmanın yakın çekimidir; önce bu
sayfayı okuyun, ardından gereksinim duyduğunuz katmana geçin.

:::note{title="Bu sayfayı kimler okumalı"}
Kanıt tasarlayan, çözücüyü genişleten, bir çerçeve aksiyomu yazan veya
güvenilir hesaplama tabanını denetleyen herkes. Yalnızca bir
`requires`/`ensures` yan tümcesi ekleyip devam etmek istiyorsanız bunun
yerine [Sözleşmeler](./contracts.md) sayfasından başlayın.
:::

---

## Hızlı başlangıç {#quick-start}

Bir iyileştirme türünü, bir işlev sözleşmesini, SMT ile çözümlenmiş bir teoremi ve yürütülebilir bir `main` işlevini tek bir modülde birleştiren Verum modülünü çalıştırın:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. Temel tez {#1-the-core-thesis}

Tasarım hedefi, bir programın sözleşmelerinin, uygulamasının ve kanıt
yükümlülüklerinin derleme boyunca birbirine bağlı kaldığı bir dildir.
İyileştirmeler kabul edilebilir değerleri ifade eder, teorem bildirimleri
biçimsel savları ifade eder ve doğrulama stratejileri bu savların nasıl
inceleneceğini seçer.

Bu bağlantının birkaç bağımsız yükümlülüğü vardır: kaynak ifadeyi
aslına sadık biçimde çevirmek, geçerli bir türetim elde etmek,
varsayımlarını denetlemek ve derleme sırasında çalışma zamanı
davranışını korumak. Bir AST veya bir yükümlülük özetini paylaşmak bu
yükümlülüklerin izlenmesine yardımcı olur; hepsini kanıtlamaz.

Verum bu çalışma için somut mekanizmalar sunar: en küçük bir kanıt-terimi
denetleyicisi, çözücü tümleştirmesi, çerçeve-atıf envanterleri,
karşılaştırma denetleyicileri ve derleyici-tasdik kayıtları. Bunların
kanıtları birbirine karıştırılmadan bileşebilmelidir.
[Bilgi-sistemi profili](./knowledge-systems.md), Noesis ve diğer kuram
yönetimi sistemleri için bu disiplini açık hale getirir.

---

## 2. İki katmanlı dağıtım modeli {#2-the-two-layer-dispatch-model}

Her kanıt yükümlülüğü **iki bağımsız katmandan** geçer. İlki *ne tür
bir güvence istediğinizi* seçer; ikincisi *bunu hangi motorun
sağlayacağını* seçer. Bu katmanları karıştırmak yanlış yönlendirilmiş
hata raporlarının en yaygın tek kaynağıdır — "kanıtım yavaş" veya
"kanıtım çalışmıyor" sorunlarının çoğu amaç ile motor arasındaki
uyumsuzluklardır.

### Katman 1 — `VerificationLevel` {#layer-1-verificationlevel}

`verum_verification::level` içinde tanımlanan üç değerli numaralandırma:

| Düzey      | Amaç                                                     | Boru hattı etkisi                                                                    |
|------------|----------------------------------------------------------|--------------------------------------------------------------------------------------|
| `Runtime`  | Yürütmede denetle; kanıt gerekmez.                       | İyileştirme denetimlerini bayt kodu korumalarına derle. SMT çağrısı yok.             |
| `Static`   | Derleme zamanında kanıtla; kanıt başarısız olursa derlemeyi durdur. | SMT'yi çağır; başarısızlıkları tanı boru hattı üzerinden raporla.         |
| `Proof`    | Derleme zamanında kanıtla VE bir sertifika üret.         | SMT'yi veya taktik kanıtlarını çağır; kapalı yerel kanıt terimleri (`.vproof` / `verum-native/1`) çekirdek tarafından denetlenirken, opak SMT çözücü izleri `replay_smt_cert` tarafından `KernelError::UnsupportedSmtCertificate` hatasıyla reddedilir. |

Düzey seçimi bildirim başına, dosya başına veya proje başınadır.
Derleyici, iyileştirmeler içeren kodlar için varsayılan olarak `Static`,
diğer durumlarda `Runtime` seçer; geçersiz kılmalar `verum.toml`
(proje), `@verify(<strategy>)` (bildirim) veya `--mode` (CLI) içinde
yer alır.

### Katman 2 — `VerifyStrategy` {#layer-2-verifystrategy}

`verum_smt::verify_strategy` içinde tanımlanan, monoton bir merdiven
boyunca sıralanmış (`Synthesize` dik olmak üzere) on üç stratejili
numaralandırma:

| Strateji          | İşlemsel anlam                                                                                   |
|-------------------|--------------------------------------------------------------------------------------------------|
| `Runtime`         | Çalışma zamanı doğrulamaları üret; derleme zamanı çözücü kapatması yok.                          |
| `Static`          | Tutucu statik çözümleme (CBGR, veri akışı, sabit katlama, sınır basitleştirme); SMT yok.        |
| `Fast`            | Kısa sınırlı zaman aşımıyla tek-çözücülü SMT (varsayılan 100 ms).                                |
| `ComplexityTyped` | Polinom zamanlı katmanlar üzerinde sınırlı aritmetik doğrulaması.                                |
| `Formal`          | Dengeli varsayılan zaman aşımıyla portföy SMT (varsayılan 5 sn).                                 |
| `Proof`           | Çekirdek tarafından yeniden denetlenen açık `proof { … }` taktik bloğu (tümevarımı destekler).   |
| `Thorough`        | `Formal` artı zorunlu `decreases`, `invariant` ve `frame` yan tümceleri.                         |
| `Reliable`        | `Thorough` artı `unsat` üzerinde uzlaşma gerektiren çift-çözücülü çapraz doğrulama.              |
| `Certified`       | `Reliable` artı çapraz doğrulama ve çekirdek denetimleri (yerel kanıt terimleri `.vproof` / `verum-native/1` kullanır; `verum export` `typed-ir` ve `owl2-fs` biçimlerini destekler ve dış kanıt yardımcısı biçimlerini `106` çıkış koduyla reddeder). |
| `CoherentStatic`  | Sembolik eylem-tutarlılığı savıyla eşleştirilmiş sertifikalı eklemleme denetimi.                 |
| `CoherentRuntime` | Çalışma zamanı tutarlılık izleyicisiyle eşleştirilmiş sertifikalı eklemleme denetimi.            |
| `Coherent`        | Derleme zamanında çift yönlü eklemleme ve eylem-tutarlılığı doğrulaması.                         |
| `Synthesize`      | `ensures` belirtiminden ters arama / SyGuS sentezi (merdivene diktir).                           |

### `VerificationLevel`'a Yansıtma {#projection-to-verificationlevel}

Kaba boru hattı katmanında (`VerificationLevel::from_annotation`),
`runtime` -> `Runtime` düzeyine, `static` -> `Static` düzeyine ve tüm
kanıt ve SMT stratejileri (`fast`, `complexity_typed`, `formal`, `proof`,
`thorough`, `reliable`, `certified`, `coherent_static`,
`coherent_runtime`, `coherent`, `synthesize`) `Proof` düzeyine
yansıtılırken; ince taneli yönlendirme ile zaman aşımı/çapraz doğrulama
politikaları `VerifyStrategy` tarafından dağıtılır. Aşağı akış türlendirilmiş dönüştürücüler (`VerifyStrategy::from_attribute_value`,
`VerificationLevel::from_annotation`, `VerifyAttr::from_attribute`) ve
CLI `--mode` / `--ladder` / `--coord` bayrakları bilinmeyen strateji
adlarını sessizce yok saymak yerine reddeder (yüzey ayrıştırıcısı ve ham
`Manifest::validate()` ise keyfi öznitelik/dize biçimlerini kabul eder).

---

## 3. Uçtan uca doğrulama boru hattı {#3-the-verification-pipeline-end-to-end}

Derleyiciye bakan SMT yolu, IR yükümlülüklerini aşağıdaki aşamalarda
düzenler. Bu yol en küçük `.vproof` kaynak köprüsünden ayrıdır. Ortak bir
hedef veri türü, her kaynak biçiminin aslına sadık bir çevirisi olduğunu
kanıtlamaz; bkz. [kaynaktan-hedefe sınırı](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A["Türlendirilmiş AST"] --> B["Yükümlülük üretimi"]
    B --> C["Çeviri"]
    C --> D["Strateji dağıtımı"]
    D --> E["Çözme / kanıtlama"]
    E --> F["Kanıt denetimleri<br/>seçili yol"]
    F --> G["Sertifika"]
    B -.-> H["Varsayımlar<br/>aksiyomlar<br/>lemmalar"]
    H -.-> C
    D -.-> I["Önbellek"]
    I -.-> D
```

### 3.1 Yükümlülük üretimi {#3-1-obligation-generation}

`verum_types` içindeki türlendirilmiş AST geçişi, her bildirimi
denetlerken **IR düzeyinde kanıt yükümlülükleri** üretir. Kaynaklar:

- **İyileştirme türleri.** Her `Int { p }`, `List<T> { p }` veya
  adlandırılmış iyileştirme takma adı her bağlama noktasında bir
  yükümlülüğe indirgenir: `p` her girdi, her atama ve her dönüş
  noktasında sağlanmalıdır.
- **İşlev sözleşmeleri.** `requires p` gövde girişinde bir varsayıma
  dönüşür; `ensures q` gövde çıkışında hedefe dönüşür. Nicelenmiş yan
  tümceler (`forall i in 0..len(xs)`) evrensel olarak nicelenmiş bir
  formüle açılır.
- **Döngü belirtimleri.** `invariant p` döngü gövdesinin her giriş ve
  çıkışında sağlanmalıdır; `decreases m` her yinelemede küçülmelidir
  (iyi-kurululuk denetimi).
- **Teorem bildirimleri.** IR yolu belirtilen önermeyi ve öncüllerini
  yükümlülükler olarak temsil eder. Bu durum en küçük kaynak köprüsünde
  destek anlamına gelmez: `from_theorem_decl`, biçimsel hedefi
  değiştirmek yerine jenerik/değer parametrelerini ve `requires` yan
  tümcelerini reddeder.
- **Cebirsel veri türü kodlaması.** Sıfır-argümanlı ve varyant türleri
  yapısal aksiyomlar (ayrıklık, kapsayıcılık) üretir — bkz.
  [ADT kodlaması](./adt-encoding.md).

Her yükümlülük bir sonraki aşamaya kendi **kaynak aralığını**,
**kökenini** (`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`)
ve **varsayım bağlamını** taşır. Hiçbir yükümlülük gerçek bir kaynak
aralığı olmadan üretilmez — tanılar her zaman kullanıcının yazdığı bir
yere işaret eder.

### 3.2 Çeviri {#3-2-translation}

`verum_smt::translate` modülü bir IR yükümlülüğünü bir SMT-LIB
formülüne dönüştürür. Temel sorumluluklar:

- **Kuram seçimi.** Int / Real / Bool / Bitvector / Array / String /
  Sequence — her terim kendi yerel SMT türünü seçer.
- **Yorumlanmamış semboller.** Yansıtma için uygun olmayan kullanıcı
  tanımlı bir işlev, yorumlanmamış bir işlev sembolüne dönüşür;
  argümanlarının biçimleri korunur ancak gövdesi çözücüden gizlenir.
- **İyileştirme yansıtması.** Gövdesi çevrilen parça içinde kalan saf,
  tek ifadeli, parametreli bir işlev, çözücülerin davranışını akıl
  yürütebilmesi için sembolünü kısıtlayan tanımlayıcı bir aksiyom alır.
  Bkz. [İyileştirme yansıtması](./refinement-reflection.md).
- **Varyant kodlaması.** ADT'ler [ADT kodlaması](./adt-encoding.md)
  bölümünde açıklanan ayrıklık/kapsayıcılık şemasını kullanır. Çevirici,
  `x is Cons(_, _)` gibi örüntülerin sağlam aksiyomlara dönüşmesi için
  tür başına bir varyant etiketi kayıt defteri tutar.
- **Niceleyici tetikleyici seçimi.** `forall` / `exists` yan tümceleri,
  `verum_smt::translate::PatternExtractor` tarafından terim biçimlerinden
  otomatik olarak çıkarılan ve `W502` / `W503` / `W504` tanılarına göre
  yapısal olarak doğrulanan tetikleyiciler alır (tetikleyiciler otomatik
  olarak çıkarılır; elle tetikleyici özniteliği yoktur).
- **Bekleyen-aksiyom kanalı.** Birleştirme (concat) için uzunluk
  toplanabilirliği, boş koleksiyonlar için birim eleman, dizi üzerinden
  okuma (`arr.update(i, v).at(i) == v`) ve benzeri genel cebirsel
  yasalar yalnızca yükümlülük bunlara atıfta bulunduğunda tembel olarak
  üretilir.

### 3.3 Strateji dağıtımı {#3-3-strategy-dispatch}

`verum_smt::capability_router` içindeki yetenek yönlendiricisi SMT
formülünü **hangi kuramlara ve niceleyici örüntülerine dokunduğuna** göre
sınıflandırır, ardından bir arka uç seçmek için `VerifyStrategy`'ye
danışır:

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

Tam tablo için bkz. [SMT yönlendirmesi](./smt-routing.md). Yönlendirici
**kullanıcı için saydamdır** — bir çözücü değil, bir strateji talep
edersiniz. Çözücü arka uçlarını değiştirmek veya genişletmek kullanıcı
kodunda hiçbir değişiklik gerektirmez.

### 3.4 Çözme / kanıtlama {#3-4-solve-prove}

Her strateji somut bir çözücü çağrısına dönüşür:

- `Static` / `Formal`: zaman aşımlı tek `(check-sat)` çağrısı.
- `Thorough`: bir **portföy yarışı** — birden fazla çözücü işçisi
  paralel olarak başlatılır, `unsat` döndüren ilk işçi kazanır;
  uyuşmazlık durumunda sonuç `Split` olarak günlüğe kaydedilir ve üst
  kademeye yükseltilir.
- `Certified`: çapraz doğrulanmış portföy doğrulaması artı desteklenen
  kanıt yükümlülükleri üzerinde çekirdek oluşum denetimleri.
- `Synthesize`: `ensures` yan tümcesinden SyGuS tarzı işlev sentezi;
  aday bir gövde + doğruluğuna dair bir sertifika döndürür.

Her çağrı oturum istatistikleri önbelleğine telemetri (kuram
taksonomisi, arka uç, sonuç, süre) yazar; bkz. `verum smt-stats`.

### 3.5 Çekirdek denetimi ve SMT sertifikaları {#3-5-kernel-checking-and-smt-certificates}

İki ayrı doğrulama-yapıtı yolu vardır:

- Kapalı bir `.vproof` sertifikası (veya taşınabilir `verum-native/1`
  yargısı), en küçük Π/Σ/özdeşlik-türü denetleyicisi için açık bir
  kanıt terimi ve iddia edilen tür taşır. `verum check-proof` bu
  yargıyı doğrudan `verum_kernel` içinde yeniden denetler.
- `SmtCertificate` opak bir çözücü izi, arka uç adı, kural etiketi ve
  yükümlülük özeti taşır. `replay_smt_cert` şema sürümünü, bilinen arka
  ucu, boş olmayan izi, kural etiketini ve yükümlülük özetini doğrular
  ve ardından `Err(KernelError.UnsupportedSmtCertificate)` döndürür —
  SMT sertifikalarına çekirdek türetimleri olarak **güvenilmez** ve
  bunlar yeniden oynatılmaz. `replay_smt_cert_with_obligation` sarmalayıcısı,
  `replay_smt_cert` işlevine devretmeden önce sertifikanın yükümlülük
  özetinin çağıranın beklenen özetiyle eşleştiğini ek olarak doğrular.

Özet ilişkilendirmesi, yapıtların adlandırılmış yükümlülükler arasında
değiştirilmesini önler, ancak bir çözücü izinin sağlam olduğunu
kanıtlamaz. Çözücü çıkarım adımları `verum_kernel` içinde bağımsız
olarak yeniden oluşturulup denetlenmediği için SMT ile kapatılan
yükümlülükler çözücüye ve çeviri katmanına olan güveni korur. Ne
`Certified` adlı bir strateji ne de başarılı bir denetim opak bir SMT
sonucunu en küçük kanıt-terimi türetimine dönüştürür.

Uygulanan denetimler için [çekirdek güven sınırları](../architecture/trusted-kernel.md)
ve ayrı en küçük hesap için [kanıt-terimi kuralları](./trusted-kernel.md)
sayfalarına bakın.

---

## 4. Her özelliğin yığındaki yeri {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User["Kullanıcı kodu<br/>sözleşmeler + kanıtlar"] --> Types["verum_types<br/>yükümlülük üretimi"]
    Types --> Translate["verum_smt::translate<br/>IR → SMT-LIB"]
    Translate --> Router["capability_router<br/>kuram taksonomisi"]
    Router --> Adapter1["birincil bağdaştırıcı"]
    Router --> Adapter2["geri dönüş bağdaştırıcısı"]
    Router --> Portfolio["portföy yarışı"]
    Adapter1 --> Certificate["SmtCertificate"]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>zarfı doğrular, Err(UnsupportedSmtCertificate) döndürür"]

    TacticDSL["taktik DSL'si<br/>verum_smt::proof_search"] --> NativeProof["Yerel kanıt terimi<br/>verum_kernel::verify_full"]
    NativeProof --> Module["denetlenmiş yargı"]
    Logic["saf yüklemler<br/>iyileştirme yansıtması"] --> Translate
    Framework["çerçeve aksiyomları"] --> Registry["Daha geniş CoreTerm kayıt defteri"]
    Cubical["kübik/HoTT terimleri"] --> Registry
```

- **İyileştirme türleri ve yansıtılmış yüklemler** → çeviricide aksiyom
  olarak kodlanır; çekirdeğe görünmez (çekirdek terimlerini değil,
  yorumlanmamış sembolleri kısıtlarlar).
- **`theorem`/`lemma` bildirimleri** → ayrıntılandırma ve yükümlülük
  üretimi. Desteklenen yerel kanıt terimleri iddia edilen biçimsel
  türlerine göre denetlenir; desteklenmeyen dışa aktarımlar ve
  kaynaktan-hedefe karşılık gelme durumu açık kalır. En küçük AST
  dönüştürücüleri parametreli veya öncül taşıyan teoremleri, işlev
  sözleşmelerini ve iyileştirme türlerini reddeder; açık biçimsel
  hedefler ile derleyicinin SMT yükümlülükleri ayrı arayüzler olarak kalır.
- **`@framework(id, "citation")`** → daha geniş kayıt defterinde çerçeve
  atfı. Çerçeve denetimi bu bildirimlerin envanterini çıkarır; yürütme
  veya çeviri güven sınırının her bileşenini değil.
- **Kübik / HoTT** → daha geniş `CoreTerm` altyapısındaki kurucular ve
  denetim kuralları. En küçük `.vproof` hesabının dışındadırlar; kod
  üretimi koruma yükümlülüğü ayrı bir yükümlülüktür.
- **SMT sertifikaları** → `SmtCertificate` zarfları şema, arka uç, kural
  etiketi ve yükümlülük özeti bütünlüğü açısından `replay_smt_cert`
  tarafından doğrulanır ve ardından denetlenmemiş bir çözücü izini
  çekirdeğe kabul etmek yerine `Err(KernelError.UnsupportedSmtCertificate)`
  döndürülür.

---

## 5. Yükümlülük türleri, kanıt türleri {#5-kinds-of-obligation-kinds-of-proof}

Her güvence aynı görünmez. Verum, her biri kendi doğal kanıt tekniğine
sahip **dört ayrı yükümlülük ailesini** destekler:

### 5.1 Birinci dereceden önermesel {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Saf Boole / LIA /
aritmetik. Her çözücü bunu işler; genellikle milisaniyenin altındadır.

### 5.2 İyileştirme + yansıtma {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. Yüklem kullanıcı işlevlerine
(ör. `len`) atıfta bulunur. İşlev yansıtılırsa çözücü sembolik olarak
akıl yürütür; aksi halde opak bir UF'ye dönüşür.

### 5.3 Tümevarımsal / yapısal {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. `xs` üzerinde
tümevarım gerektirir. Verum üç mekanizma sunar:
- `proof by induction(xs)` — taktik durumları ve temeli üretir.
- Yansıtılmış yüklemlerden elde edilen niceleyici aksiyomları —
  çözücünün niceleyici işlemesi işbirliği yaptığında basit yasalar için
  çalışır. İyileştirme yansıtması özyinelemeli değildir; bu nedenle
  kendini çağıran bir yüklem aksiyoma dönüşmez.
- Çözücünün doğrudan kapatamadığı durumlar için elle yapılandırılmış
  kanıt (`have` zinciri + `ind` taktiği).

### 5.4 Eşitsel / kübik {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. HoTT
yolları, teklik değerlik (univalence), Glue türleri. SMT tarafından
kapatılmaz; çekirdeğin yerel kuralları (`Refl`, `HComp`, `Transp`,
`Glue`) vardır. Bkz. [Kübik ve HoTT](./cubical-hott.md).

### 5.5 Çerçeve-aksiyomu koşullu {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`.
Aksiyom denetlenmez — bir atıfla **açıkça güvenilir kabul edilir**.
`verum audit`, bağımlılık konisindeki her çerçeve aksiyomunu listeler;
böylece güven sınırı sayılabilir ve denetlenebilir olur.

---

## 6. Taktik DSL'si {#6-the-tactic-dsl}

Bir `proof { … }` bloğu, artımlı olarak bir çekirdek terimi üreten
küçük bir programdır. `grammar/verum.ebnf` ve `verum_fast_parser`
tarafından tanınan yerleşik taktik biçimleri
(tam başvuru için [Kanıtlar](./proofs.md)):

**Karar yordamları**: `auto`, `smt`, `omega`, `ring`, `field`, `simp`,
`blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Yapısal**: `assumption`, `intro` / `intros`, `split`, `left`, `right`,
`exists`, `witness`, `cases`, `induction`.

**Kübik / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (artı dönüşlülük için `refl`).

**Birleştiriciler (combinators)**: `try` / `try ... else`, `first`,
`repeat`, `all_goals`, `focus`, `fail`, `;`, `|`.

**İskele kurma**: `have`, `show`, `suffices`, `let`, `obtain`, `calc`,
`apply`, `rewrite` (`using` niteleyicileri kanıt taktiklerinde reddedilir).

**Kaçış kapıları**: `admit` (hedefi varsay, sertifikada işaretlenir),
`sorry` (hedefi varsay). Kabul edilen yükümlülükleri ve güvenilir çerçeve
bağımlılıklarını listelemek için `verum audit --proof-honesty` ve
`verum audit --framework-axioms` komutlarını kullanın.

Taktik DSL'si genişletilebilir — özel taktikler `tactic` anahtar
sözcüğüyle (`tactic name(...) { ... }`) bildirilir, yerleşik ve
kütüphane taktiklerini cebirsel birleştiriciler üzerinden bileştirir ve
üretilen kanıt terimleri yeniden denetlendiği için güvenilir çekirdeğin
dışında kalır. Özel taktikler yazmak için bkz. [Taktik DSL'si](./tactic-dsl.md).

---

## 7. Çerçeve-aksiyomu katmanlaması {#7-framework-axiom-stratification}

Gerçek dünyadaki teoremler dış matematiksel çerçevelere dayanır: bir
kuantum alan kuramı kanıtı ölçü kuramına dayanır; istatistiksel bir
kanıt Kolmogorov'un aksiyomlarına dayanır; bir kategori kuramı sonucu
Lurie'nin HTT eserine atıfta bulunabilir. Verum bu bağımlılığı **açık ve
sayılabilir** kılar:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

`verum audit --framework-axioms` komutunu çalıştırmak, bir modülün genel
API'sinden erişilebilen her çerçeve aksiyomunu atıflarıyla birlikte
listeler. `--format json` çıktısı CI denetimi için makine tarafından
ayrıştırılabilir (ör. "yeni bir çerçeve bağımlılığı ekliyorsa PR
yasaktır").

Standart kütüphane `core/math/frameworks/` altında `lurie_htt`,
`schreiber_dcct`, `connes_reconstruction`, `petz_classification`,
`arnold_catastrophe`, `baez_dolan`, `owl2_fs`, `diakrisis`,
`diakrisis_acts`, `diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic` ve `msfs` dahil olmak
üzere çerçeve aksiyomu modülleri sunar. Tam envanter ve yenilerini
yazmak için bkz. [Çerçeve aksiyomları](./framework-axioms.md).

---

## 8. Kademeli geçiş stratejisi {#8-gradual-migration-strategy}

Gerçekçi bir proje tam doğrulanmış olarak başlamaz. Verum'un gradyanı
adım adım tırmanmanıza olanak tanır:

1. **Prototip** — ek açıklama yok. Her şey `Runtime` düzeyindedir;
   `check` ve `run` sıfır SMT çağrısıyla çalışır.
2. **İyileştirmeler ekleyin** — önemli bir parametreye `Int { > 0 }`
   ekleyin. Varsayılan, `Formal` stratejisiyle `Static` düzeyine
   yükselir; başarısız kanıtlar derleme hatası olarak yüzeye çıkar.
   Tekil bildirimleri `@verify(runtime)` ile işaretlemek, yineleme
   yaparken hataları ertelemenize olanak tanır.
3. **Sözleşmeler ekleyin** — işlev imzalarına `requires` / `ensures`
   ekleyin. Kanıt yükümlülükleri genişler; bir yardımcı yüklem saf ve
   tek ifadeli ise otomatik olarak yansıtılır. Yansıtma ucuzdur.
4. **Teoremler yazın** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Artık yalnızca ek açıklamalar değil, kanıtlar yazıyorsunuz.
5. **Sertifikalandırın** — çapraz doğrulanmış denetim ve çekirdek
   oluşum doğrulaması gerektiren teoremlere ve işlevlere `@verify(certified)`
   ekleyin.
6. **Yeniden oynatın ve denetleyin** — yerel sertifikaları güvenilir
   çekirdek üzerinden yeniden doğrulamak için `verum check-proof
   <file.vproof>`, dış kanıtlayıcılarda desteklenen şema denetimleri
   için `verum audit --external-prover-replay` komutlarını kullanın.
   `verum export` komutunun `typed-ir` ve `owl2-fs` hedeflerini
   desteklediğini ve herhangi bir dosya yazmadan önce dış kanıt
   yardımcısı biçimlerini (`lean`, `coq`, `agda`, `dedukti`, `metamath`)
   `106` çıkış koduyla reddettiğini unutmayın.

Tam komut kümesi için bkz. [CLI iş akışı](./cli-workflow.md); büyük
ölçekli derlemlerin Verum üzerinde nasıl yapılandırıldığını görmek için
bkz. [Kanıt derlemleri](./proof-corpora.md).

---

## 9. Doğrulamanın YAPMADIĞI şeyler {#9-what-verification-does-not-do}

Dürüstlük tasarımın bir parçasıdır. Derleyici şunları **yapmaz**:

- **Her hatayı ortadan kaldırmaz.** Doğrulama, *yazdığınız özellikleri*
  kanıtlar. Belirtimin kendi doğruluğu sistemin dışındadır.
- **SMT yükümlülükleri için çözücüyü TCB'den çıkarmaz.** `Fast`, `Formal`,
  `Thorough`, `Reliable` ve `Certified`, SMT ile kapatılan yükümlülükler
  için SMT çözücüsüne ve çeviri katmanına dayanır; çünkü `replay_smt_cert`
  opak çözücü izlerini çekirdek türetimleri olarak kabul etmek yerine
  `Err(KernelError.UnsupportedSmtCertificate)` döndürür. Bağımsız çekirdek
  denetimi kapalı yerel kanıt terimleri (`.vproof` / `verum-native/1`)
  için geçerlidir.
- **Sınırsız eşzamanlı belirsizliği ele almaz.** Eşzamansız akıl
  yürütme ardışıktır (öncelik ilişkisi + iyi-kurulu çizelgeleme);
  keyfi kesintiye uğratma birinci sınıf bir doğrulama hedefi değildir.
  Kilitlenmesizlik adına kilit edinme sıralamasını denetlemek için
  `@lock_level(level: N)` ve `@lock_order` kullanın.
- **Test etmenin yerini almaz.** Kanıtlar soyut makineyi kapsar; testler
  somut makineyi (kayan nokta duyarlılığı, işletim sistemi tuhaflıkları,
  ABI uçları) kapsar. İkisini de çalıştırın.
- **Gözden geçirmenin yerini almaz.** Bir `@framework` aksiyomu ancak
  atfı kadar güvenilirdir. Atıf yanlışsa kanıt anlamsızdır. Çerçeve
  aksiyomları bakımcı tarafından gözden geçirilmelidir.

---

## 10. Okuma sırası {#10-reading-sequence}

Verum doğrulamasında yeniyseniz ve büyük resmi görmek istiyorsanız alt
bölümleri şu sırayla okuyun:

1. [Sözleşmeler](./contracts.md) — ek açıklama dili.
2. [İyileştirme yansıtması](./refinement-reflection.md) — iyileştirme
   türlerinin kullanıcı tanımlı mantıkla nasıl genişletildiği.
3. [ADT kodlaması](./adt-encoding.md) — toplam türlerinin nasıl
   aksiyomlaştırıldığı.
4. [SMT yönlendirmesi](./smt-routing.md) — yükümlülüklerin bir çözücüye
   nasıl ulaştığı.
5. [Çözücü ayarı](./solver-tuning.md) — çözücü alt sisteminin sunduğu
   her yapılandırma düğmesi; yaygın iş akışları (gecikmeye duyarlı, CI,
   hata ayıklama, araştırma) için kopyala-yapıştır reçeteleriyle birlikte.
6. [Kanıtlar](./proofs.md) — taktik DSL'si.
7. [Taktik DSL'si](./tactic-dsl.md) — özel taktikler yazma.
8. [Güvenilir çekirdek](./trusted-kernel.md) — LCF çekirdeği.
9. [Karşı örnekler](./counterexamples.md) — kanıt başarısız olduğunda
   çözücünün ne döndürdüğü.
10. [Kanıt dışa aktarımı](./proof-export.md) — zarf biçimi, araçlar arası
    içe aktarım.
11. [Kübik ve HoTT](./cubical-hott.md) — SMT ötesinde eşitsel akıl
    yürütme.
12. [Çerçeve aksiyomları](./framework-axioms.md) — katmanlı güven.
13. [Kademeli doğrulama](./gradual-verification.md) — strateji yelpazesi
    (tam başvuru).
14. [CLI iş akışı](./cli-workflow.md) — uçtan uca komut kullanımı.
15. [Kanıt derlemleri](./proof-corpora.md) — büyük ölçekli kanıt
    derlemlerinin Verum üzerinde nasıl yapılandırıldığı.
16. [Kanıt-dürüstlüğü denetimi](./proof-honesty.md) — kanıt-gövdesi
    sınıflandırması, kaynak tanıları ve `verum audit --proof-honesty`
    JSON çıktısı.
17. [Koordinat-tutarlılığı + çerçeve-sağlamlığı denetimleri](./coord-consistency-audit.md)
    — çekirdek-zamanı ve denetim-zamanı sağlamlık denetimlerini
    birleştiren `verum audit --coord-consistency` (atıf yapılan
    koordinatların üst sınırı kapısı) ve `verum audit
    --framework-soundness` (derlem-tarafı K-FwAx sınıflandırıcısı).
18. [İşlemsel tutarlılık](./coherence.md) — `core/verify/coherence.vr`:
    `CoherenceCert` taşıyıcı protokolü, 3 yönlü `CoherenceVerdict` toplamı,
    somut `IdentityCoherenceCert` örneği ve `coherent_static` /
    `coherent_runtime` / `coherent` `VerifyStrategy` basamakları
    (ν = ω·2+3 / ω·2+4 / ω·2+5).

Yalnızca on dakikanız varsa [Kademeli doğrulama](./gradual-verification.md)
ve [Güvenilir çekirdek](./trusted-kernel.md) sayfalarını okuyun. İkisi
birlikte tasarımın %80'ini kapsar.

---

## 11. Çoklu çekirdek disiplini {#11-the-multi-kernel-discipline}

Verum, doğrudan kanıt-terimi denetimini Değerlendirme Yoluyla
Normalleştirme (NbE) uygulamasıyla karşılaştırır. Her ikisi de aynı
sertifika dilini tüketir ve sözdizimi ile evren-düzeyi temsillerini
paylaşır. Üçüncü bir kayıt defteri yuvası olan `KernelV0Kernel`,
önyükleme bildirim politikasını denetlemeden önce doğrudan denetleyiciyi
çağırır; bağımsız bir üçüncü terim-denetleme algoritması değildir.

Süreç-içi diferansiyel denetim, mutasyon denetimi ve Lean
referans-denetleyici denetimi birbirini tamamlayan başarısızlık kiplerini
sınar. Olumlu kontroller desteklenen durumları ortaya koyar; reddeden
kontroller ve her zaman kabul eden bir test sınamacı başarısızlıkların
gözlemlenebilir olduğunu denetler. Bu girdiler üzerindeki uzlaşma bir
genel sağlamlık kanıtı veya özgün teknoloji iddiası değil, gerileme
kanıtıdır.

Mekanizmalar için [diferansiyel doğrulama](./two-kernel-architecture.md)
ve bunların ayrı sonuçlarının nasıl kaydedileceği için [Noesis profili](./knowledge-systems.md)
sayfalarına bakın.

---

## 12. Çekirdeğin ötesinde — meta-sağlamlık katmanları {#12-beyond-the-kernel-meta-soundness-layers}

Ek modüller yansıtma, kuram bağımlılıkları, ayrım mantığı ve derleyici
koruma yükümlülüklerini tanımlar. Katkıları, uyguladıkları düzeyde
okunmalıdır:

- **Yansıtma ve temel envanterleri** bildirilen metakuram
  gereksinimlerini kaydeder. Bir evren yükseltmesi veya gereksinim
  etiketleri üzerindeki bir küme-kapsama denetimi, bir kuramın kendi
  tutarlılığının kanıtı değildir.
- **Ayrım akıl yürütmesi** açık yığın (heap) doğrulamalarına ve
  köprü-sadakati sınıflandırmalarına sahiptir. Seçili köprü üzerinden
  koruma, adının bir sonucu değil, savın bir parçasıdır.
- **Kod üretimi tasdiki** önerilen benzetim değişmezlerini ve bunların
  kanıt durumlarını kaydeder. Atıf yapılan bir derleyici teoremi
  Verum'un indirgeme geçişlerini kendiliğinden doğrulamaz.
- **`kernel_v0` derlemi** önyükleme yargılarını ve bildirimlerini
  tanımlar. Kayıt defterinin Rust sarmalayıcısı bu bildirimleri
  denetler; kendi kendini barındıran bir Verum denetleyicisi çalıştırmaz.

Bu yüzeyler iddialı bir hedefi destekler: temellerden programlara ve
işlemsel davranışa kadar incelenebilir bağımlılıklar. Eklenen her
mekanizma, aşağı akış sonuçlarının ona dayanabilmesinden önce kendi
yürütülebilir sözleşmesine ve kanıtına gereksinim duyar.

---

## 13. Tam denetim kapısı kataloğu {#13-the-full-audit-gate-catalog}

Her doğrulama savı mekanik olarak incelenebilir. `verum audit`, sekiz
inceleme bandına dağılmış **51 tekil denetim kapısı** artı `--bundle`
toplayıcısını (toplamda 52 kapı bayrağı) ve yedi komuta özgü çıktı ve
seçim değiştiricisini sunar: `--backend`, `--details`, `--direct-only`,
`--docker` (`--cross-format-roundtrip` için kapsayıcı arka ucu
değiştiricisi), `--format`, `--no-coord` (yalın `verum audit` sırasında
varsayılan olarak açık olan teorem başına koordinat denetimini atlar)
ve `--strict`.

**Çekirdek-sağlamlığı bandı** (12 kapı): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**ATS-V bandı** (6 kapı): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` · `--yoneda`.

**Çerçeve + atıf bandı** (10 kapı): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Hijyen + tutarlılık bandı** (7 kapı): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Çapraz-biçim + dışa aktarım bandı** (3 kapı): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Mekanizasyon + kapsama bandı** (6 kapı): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Araçlar bandı** (2 kapı): `--proof-term-library` · `--signatures`.

**Önceden derlenmiş-stdlib + kayıt defteri bandı** (5 kapı):
`--stdlib-layers` (gömülü arşiv üzerinde katman sınıflandırması) ·
`--proof-archive` (arşivin `theorems` tablosunun kodunu çözer ve her
birini yeniden çözümler) · `--cross-format-roundtrip` (her `theorem` /
`lemma` / `corollary` üzerinde teorem başına gidiş-dönüş) ·
`--trust-extension-report` (kural başına kanıtlanmış/kabul edilmiş anlık
görüntü) · `--attribute-registry` (derleyicinin bildiği her özniteliği
hedefleri ve arity'siyle birlikte dışa aktarır).

**Toplayıcı**: `--bundle`, yapılandırılmış denetim kapılarını çalıştırır
ve geçerli yürütme makbuzlarını yeni bir çalıştırma kimliği ve
yürütülebilir dosya özetiyle `target/audit-reports/bundle.json` dosyasında
yayımlar. `checks_passed` yürütme durumunu kaydeder; `l4_load_bearing`
yanlıştır. Paket eski kapı-başına raporları kanıt olarak yüklemez ve her
teoremi ya da doğrulama katmanını sertifikalandırmaz. Tam-çalıştırma
sertifika kabulü için [yerel kanıt yeniden oynatma](../tooling/native-proof-replay.md)
sayfasını kullanın.

Yüklem düzeyinde biçimselleştirme için [Sağlamlık kapıları](./soundness-gates.md)
ve bant-bant ayrıntılar ile JSON şemaları için
[ATS-V → denetim protokolü](../architecture-types/audit-protocol.md)
sayfalarına bakın.

---

## Özellik envanteri {#feature-inventory}

Bu bölümdeki doğrulama bileşenlerinin özeti:

**Doğrulama çekirdeği**

- **İki katmanlı dağıtım** — makine tarafından denetlenmiş politika
  tablosuyla (`evaluate_attempt`) `VerificationLevel` × `VerifyStrategy`.
  Kademeli merdivende on üç strateji.
- **İyileştirme türleri + yansıtma** — kayıt alanları ve protokol
  yöntemleri üzerindeki izdüşümler dahil olmak üzere çözücü
  aksiyomlarına yükseltilen saf kullanıcı yüklemleri.
- **ADT kodlaması** — önbelleğe alınmış tür yeniden kullanımıyla varyant
  başına yerel SMT veri türleri.
- **Kübik / HoTT ilkelleri** — alt-terim doğrulamalı birinci sınıf
  çekirdek kuralları olarak `PathTy`, `HComp`, `Transp`, `Glue`.
- **Taktik DSL'si** — blok biçimli birleştiriciler,
  Quote/Unquote/GoalIntro meta programlaması, cog düzeyinde taktik
  paketi kayıt defteri (Project &gt; ImportedCog &gt; Stdlib gölgelemesi)
  ve standart kütüphane taktik modülleri.
- **Karşı örnek yaşam döngüsü** — çıkarım → sözdizimsel en küçükleme
  (saf, her zaman açık) → anlamsal en küçükleme (delta hata ayıklama,
  Thorough/Certified) → düzeltme önerileri.
- **Tetikleyici tanıları** — her niceleyici tetikleyicisinin W502 / W503 /
  W504 yapısal doğrulaması.

**Güven sınırı**

- **En küçük sertifika denetleyicisi** — kapalı Π/Σ/özdeşlik-türü
  terimleri; yetkisi daha geniş `CoreTerm` mekanizmalarından ayrıdır.
- **NbE karşılaştırması** — paylaşılan sözdizimi ve evren-düzeyi
  yardımcılarıyla alternatif bir algoritma.
- **SMT sertifika zarfları** — `replay_smt_cert`, `Err(KernelError.UnsupportedSmtCertificate)`
  döndürmeden önce zarf şemasını, arka ucu, kural etiketini ve yükümlülük
  özetini doğrular; çözücü izleri çekirdek kanıt türetimleri olarak
  yeniden oynatılmaz veya bunlara güvenilmez.
- **Temel ve yansıtma envanterleri** — tutarlılık kanıtlarından ayrı
  olan bildirilen gereksinimler ve politika denetimleri.
- **Ayrım mantığı ve derleyici tasdiki** — bireysel kanıt durumlarıyla
  birlikte açık köprü ve koruma yükümlülükleri.
- **`kernel_v0` önyükleme derlemi** — Verum tarafı kural açıklamaları
  ve doğrudan denetleyici etrafında bildirim destekli bir sarmalayıcı.

**Çıktılar**

- **Dışa aktarma (`verum export`)** — `typed-ir` (tek dosyalı
  sürümlendirilmiş türlenmiş AST) ve `owl2-fs` (OWL 2 ontolojisi)
  hedeflerini destekler; herhangi bir çıktı yazmadan önce dış kanıt
  yardımcısı biçimlerini (`lean`, `coq`, `agda`, `dedukti`, `metamath`)
  `106` çıkış koduyla reddeder; bkz. [Kanıt dışa aktarımı](./proof-export.md).
- **Program çıkarımı** — `@extract` / `@extract_witness` /
  `@extract_contract` ve yerel-bağlama sarmalayıcıları için
  `realize="<fn>"` yönergesi aracılığıyla kurucu kanıtların
  çalıştırılabilir koda (Verum / OCaml / Lean / Coq) Curry-Howard
  yükseltmesi.

**Gözlemlenebilirlik**

- **Yükümlülük düzeyinde profilleme** — yükümlülük başına sürelerle
  `--profile-obligation` dökümü.
- **Çözücü tanı yan kanalları** — her çözücü bağdaştırıcısı üzerinden
  geçirilen `--dump-smt` / `--solver-protocol` / `--lsp-mode`.
- **`core.verify` stdlib** — derleyicinin `VerificationLevel` /
  `ProofAttempt` / `VerificationOutcome` / `CoherenceCert` /
  sertifika-zarfı türlerini yansıtan kullanıcıya dönük yüzey.
- **SmtCertificate zarfı (şema v1)** — `schema_version` kapısı,
  `verum_version` + `created_at` + serbest biçimli `metadata`, yeniden
  oynatmada `UnsupportedSmtCertificate` reddinden önce makine
  tarafından denetlenmiş şema doğrulaması.
- **Denetim kapısı kataloğu** — sekiz bantta 51 tekil inceleme kapısı
  artı çalıştırma başına yürütme makbuzlarını (`l4_load_bearing: false`)
  kaydeden `--bundle` toplayıcısı ve yedi komuta özgü değiştirici.

## Ayrıca bkz. {#see-also}

- [Mimari → güvenilir çekirdek](../architecture/trusted-kernel.md)
  (aynı çekirdeğe donanım/ABI perspektifinden bakış)
- [Mimari → SMT tümleştirmesi](../architecture/smt-integration.md)
  (arka uçları değiştirmek için tümleştirme noktaları)
- [Dil → iyileştirme türleri](../language/refinement-types.md)
  (yüzey sözdizimi)
- [Araçlar → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
