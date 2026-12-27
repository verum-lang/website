---
sidebar_position: 9
title: Çekirdek Güven Sınırları
description: "Bağımsız verum_proof ikili denetleyicisi (verum-native/1), verum_source_proof süreç dışı sınırı, daha geniş verum_kernel CoreTerm altyapısı ile sertifika yeniden oynatma, çözücü tasdikleri ve denetim kayıtlarının kesin garantileri."
locale: "tr"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/tr/docs/architecture/trusted-kernel"
---

# Çekirdek Güven Sınırları {#kernel-trust-boundaries}

Verum, kanıt oluşturmayı kanıt denetlemeden ayırır. Sınır, yürütülebilir
bir sözleşmedir: belirli bir denetleyici, belirli bir terimi belirli bir
türde kabul eder. Denetleme yığınını üç ayrı paket oluşturur —
`verum_proof`, `verum_source_proof` ve `verum_kernel` — ve yalnızca bir
paket adını belirtmek hangi güven sözleşmesinin işletildiğini tanımlamaz.

Mimari hedef, kanıtların, yürütülebilir programların ve açık varsayımların
birbirine bağlı kaldığı bir sistem dilidir. Güvenilir bir bağlantı,
aşağıdaki yüzeylerin ayırt edilmesini gerektirir.

| Yüzey | Paket | Girdi ve yetki | Kabulün ortaya koyduğu şey |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | **Hem** `proof_checker` (ikame + WHNF) **hem de** `proof_checker_nbe` (NbE) tarafından denetlenen katı JSON `Judgment` (`profile`, `statement`, `certificate`) | Her iki algoritma da seçilen temel altında (`Intensional` veya isteğe bağlı `FunctionExtensionality`) kapalı `Term`'i `statement == claimed_type` konumunda kabul eder |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | OS `setrlimit` tavanları ve duvar saati gözetimi olan yalıtılmış bir alt süreçte aynı `verum-native/1` yargısı | Aynı ikili denetleyici kararı, artı güvenilmeyen girdileri konak süreçten yalıtan doğrulanmış bir `WorkerReceipt` |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | `verum_fast_parser` üzerinden ayrıştırılan ve yalıtılmış bir çalışanda `verum-native/1` yargısına detaylandırılan katı `SourceRequest` (`verum-source-pi-id/1` veya `verum-source-finite/1`) | Kesin UTF-8 kaynak baytları ve aralıkları SHA-256 bağlamalarıyla eşleşir, sınırlı kod çözme JSON zarfını ve `AdmissionLimits` bütçelerini zorlar ve detaylandırılmış yargı `verum_proof`'tan geçer; derleyici indirmesini veya yerel yürütmeyi **sertifikalandırmaz** |
| `proof_checker::Certificate::verify` ve `proof_checker_nbe::verify_certificate` | `verum_proof` (`verum_kernel` tarafından yeniden dışa aktarılır) | Kapalı `Term` ve `claimed_type` | Bağımlı işlevler, çiftler, özdeşlik türleri, birinci basamak/indeksli veri türleri ve yerel tanımlar üzerinde doğrudan tek algoritmalı denetim |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | Daha geniş adlandırılmış `CoreTerm`, bağlam ve aksiyom/indüktif kayıt defterleri | Söz konusu API'nin kuralları ve kayıtlı varsayımları altında kabul |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | `SmtCertificate` zarfı ve beklenen yükümlülük özeti | Zarf denetimleri ve hedef ilişkilendirmesi; ardından kural kural denetlenen yeniden yapılandırma kullanılabilir olana kadar açık ret (`KernelError::UnsupportedSmtCertificate`) |
| Denetim kayıtları ve `VerificationVerdict::StructuralOnly` | `verum_kernel` | Kural bildirimleri, atıflar ve bildirilen gereksinimler | `Discharged` teorem yeniden oynatmasından ayrı olarak yapısal inceleme ve köken kayıtları (`StructuralOnly`) |

Kaynaklar:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Hızlı başlangıç {#quick-start}

Dış aksiyomlar olmadan doğrulanan kapalı bir aritmetik teoremi çalıştırılabilir `main` işleviyle birlikte çalıştırın:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Çekirdeğin konumu {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Verum kaynak bildirimi"] --> SP["verum_source_proof<br/>(yalıtılmış çalışan: pi-id/1 veya finite/1)"]
    SP --> C["Kapalı verum-native/1 Judgment"]
    P["Doğrudan sertifika üreticisi"] --> C
    C --> ADM["verum_proof::admission<br/>(katı kod çözme + yapısal sınırlar)"]
    ADM --> A["proof_checker (ikame + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(ikisi de uzlaşmalı)"]
    B --> V
    S["SMT çözücü sonucu + SmtCertificate"] --> R["verum_kernel zarf + özet denetimleri"]
    R --> W["Reddedildi: UnsupportedSmtCertificate"]
    F["Çerçeve bildirimleri ve kayıtları"] --> T["VerificationVerdict::StructuralOnly"]
```

Asgari sertifika rotası için, taktik araması ve detaylandırmanın iyi
türlendirilmiş terimler ürettiğine güvenilmesi gerekmez: sonuç yeniden
denetlenir. Ancak bir terimi denetlemek, iddia edilen türünün kullanıcının
amaçladığı ifade olduğunu ortaya koymaz. Kaynak ifadelerini, içe
aktarılan tanımları ve sertifikaları bağlamak, üretici ve tüketicinin
ayrı bir yükümlülüğüdür.

AST'den asgari hedefe köprü; teorem parametrelerini ve `requires`
tümcelerini, kaynak işlev sözleşmelerini ve kaynak iyileştirme türlerini
açıkça reddeder. Bu rotalar, bir çekirdek hedefi oluşturmadan önce
`UnsupportedExpression` döndürür. Açık biçimsel `VerificationGoal`
girdileri ayrı bir API olarak kalır. Kabul edilen parça ve ret
sonuçları için [kaynaktan hedefe sınırı](../verification/knowledge-systems.md#source-to-goal-boundary)
bölümüne bakın.

## `verum_proof` ve `verum-native/1` ikili denetleyicisi {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof` (`#![forbid(unsafe_code)]`), bağımsız taşınabilir
kanıt terimi denetleyicisi paketidir; `verum_kernel::proof_checker` ve
`verum_kernel::proof_checker_nbe` bunun modüllerinin ince yeniden dışa
aktarımlarıdır.

Kabul giriş noktası `verum_proof::admission::replay`, **`verum-native/1`**
profili için katı ve çok aşamalı bir hat uygular (içlemseldir / intensional;
doğrulayıcı işlev uzamsallığı için açıkça `verum-native-funext/1`
seçeneğini de etkinleştirebilir ve gönderilen yapıtlar seçilen profili
sessizce güçlendiremez):

1. **Katı kod çözme ve yapısal sınırlar (`AdmissionLimits`)**: özyinelemeli
   seri dışılaştırma taşması olmadan azami girdi baytlarını, yinelemeli
   JSON taşıyıcı iç içe geçme derinliğini, düğüm sayısını ve terim
   derinliğini zorlar; bilinmeyen veya yinelenen JSON alanlarını reddeder.
2. **Kapsam ve ifade bağlama**: tüm de Bruijn değişkenlerinin bağlayıcıları
   içinde kapalı olduğunu ve `judgment.statement == judgment.certificate.claimed_type`
   koşulunun sağlandığını denetler.
3. **İkili bağımsız terim denetimi**: **hem** ikame/WHNF denetleyicisini
   (`Certificate::verify_with_foundation`) **hem de** değerlendirmeyle
   normalleştirme denetleyicisini (`proof_checker_nbe::verify_certificate_with_foundation`)
   çalıştırır. `ReplayOutcome::Accepted` için her ikisi de başarılı
   olmalıdır.
4. **Türlendirilmiş işlemsel sonuçlar ve denetleyici kimliği**: normalleştirme
   yakıtının veya yapısal sınırların hiçbir zaman anlamsal ret gibi
   görünmemesi için her başarısızlık açık bir `ReplayOutcome` (`Accepted`,
   `Rejected`, `Unsupported`, `ResourceExhausted`, `Inconclusive`) değerine
   eşlenir. Her `Report`, kabul ilkesi, profil ve denetleyici kaynakları
   üzerinden hesaplanan bir BLAKE3 `checker_identity()` özeti taşır.

Güvenilmeyen girdiler için `verum_proof::process` (ve `verum-proof`
ikilisi), yeniden oynatmayı OS `setrlimit` tavanları (`RLIMIT_CPU`,
`RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0` ve macOS dışı Unix'te
`RLIMIT_AS`) artı üst süreç duvar saati gözetimi ile yalıtılmış bir alt
süreçte yürütür ve kararı kabul etmeden önce döndürülen `WorkerReceipt`'i
doğrular.

## `verum_source_proof` süreç dışı kaynak sınırı {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof`, üretim ayrıştırıcısı (`verum_fast_parser`) ve
`verum_proof` üzerinde isteğe bağlı, kesin kaynak detaylandırması sağlar:

- **İki açık profil**: `verum-source-pi-id/1`, seçili bir üst düzey
  `theorem`, `lemma` veya `corollary` bildirimini detaylandırır (açık
  terim uygulaması `law(j)` ile somutlanan `forall` veya yalnızca meta
  2. dereceden bağımlı yasa hipotezleri `fn<i: meta X>() -> E(...)` ile
  yazılmış bağımlı çarpımlar dahil; açık anlambilim gerektiren özniteliklere
  sahip bildirimleri ise reddeder); `verum-source-finite/1` ise tam sonlu
  bir kaynak parçasının sözleşmelerini denetler.
- **Kesin kaynak bağlama**: her `SourceReport`, tam kaynak baytlarının
  SHA-256 özetini, kesin UTF-8 bildirim aralığını, detaylandırıcı kimliğini
  ve gömülü `verum-native/1` `Report` ile `Judgment` yapısını bağlar
  (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Süreç dışı yalıtım ve sınırlı rapor kod çözme**: güvenilmeyen kaynak
  istekleri, bir sunucu veya IDE içinde süreç içi olarak değil sınırlı
  bir çalışan süreçte (`WORKER_LIMITS`, `verum-source-replay` ikilisi)
  çalışır. Çağıranlar çalışan çıktısını `SourceReport::decode_for(&bytes, &request)`
  (veya `SourceReport::decode_bounded` + `validate_for`) ile çözer ve
  doğrular; bu işlev profil, bildirim, kaynak/aralık özetleri,
  detaylandırıcı kimliği ve yerel denetleyici tutarlılığını doğrulamadan
  önce yinelemeli `O(1)` yığıtlı bir JSON zarf denetimi
  (`REPORT_JSON_NESTING_LIMIT`) gerçekleştirir ve `AdmissionLimits` yapısal
  sınırlarını zorlayarak sıradan yığıtlarda 128 JSON taşıyıcısından daha
  derin geçerli kanıt raporlarını işler.
- **Kapsam sınırı**: hiçbir kaynak profili derleyici indirmesini, bayt
  kodu yürütmesini veya yerel kod üretimini sertifikalandırmaz.

Pi/Id ispat grafı için `verum-source-replay --modules-review` komutu incelenecek bir hedef önerir. Onaylanan hedefi girdi verilerinden ayrı tutun. `verum-source-replay --modules-replay approved.json` tüm içe aktarma grafını bu hedefle karşılaştırır ve her kapalı yargıyı aynı dizindeki `verum-proof` programına gönderir. Öneri tek başına teoremi doğrulamaz.

## CoreTerm kalkülüsü {#the-coreterm-calculus}

İki terim dilinin ayrı rolleri vardır:

- **`proof_checker::Term`**, de Bruijn indeksleri, evren seviyesi
  ifadeleri, bağımlı işlevler ve çiftler, özdeşlik türleri, yansımalılık
  (reflexivity) ve uç nokta indeksli bir taşıma eleyicisi (transport
  eliminator) kullanır. Ayrıca bağımlı alanlara ve indekslere sahip tam
  birinci basamak veri türü bildirimlerini, sahip olunan oluşturucuları,
  indeksli tümevarımı ve denetlenmiş yerel tanımları taşır. Keyfi
  `Axiom`, SMT, iyileştirme veya kübik oluşturucu içermez.
- **`term::CoreTerm`**, detaylandırma ve doğrulama altyapısı tarafından
  kullanılan daha geniş adlandırılmış bağlayıcı temsilidir. Aynı zamanda
  iyileştirmeleri (refinements), kübik işlemleri, bölümleri (quotients),
  indüktifleri, kiplikleri (modalities) ve kayıtlı aksiyomları temsil
  eder. Bir oluşturucunun varlığı, her yüzey dili kullanımının asgari
  sertifika diline indirgendiğinin bir kanıtı değildir.

Kabul edilen parça için [kanıt terimi kural başvurusuna](../verification/trusted-kernel.md)
bakın. Tüketiciler depolanan bir yapıtın hangi kalkülüsü kullandığını
adlandırmalıdır; ikisi yalnızca bir biçim etiketi değiştirilerek
birbirinin yerine geçirilemez.

## Tür atama kuralları {#typing-rules}

Asgari sertifika denetleyicisi boş bir bağlamdan başlar. İddia edilen
türü doğrular, kanıt teriminin türünü çıkarır, ardından dönüşümü
denetler. Evren seviyeleri ve bağımlı ikameler bu denetimin parçasıdır.
Kabul edilen bir açık bağlam yargısı o bağlama koşulludur; varsayımları
kapatılana veya soyutlanana kadar kapalı bir teorem değildir.

Adlandırılmış `verify_full` bir aksiyom kayıt defteri alır; `verify_with_inductives`
ayrıca bir indüktif kayıt defteri alır. Bunların güven sınırları, söz
konusu rotalar tarafından kullanılan denetlenmiş bildirimleri ve açık
varsayımları içerir. Başarılı bir kayıt defteri denetimi, belirli bir
kanıtı eksiksiz ifadesine karşı denetlemenin yerini tutmaz.

Adlandırılmış `CoreTerm::Refine` için oluşum, bir evrende taban türünü ve
iyileştirme bağlayıcısıyla genişletilmiş bağlamda `Prop` türünde açık bir
yüklemi gerektirir. Denetleyici çıkarılan yüklem türünü normalleştirir ve
derinlik kısıtlamasını bağımsız olarak zorlar. Sıradan bir Boole değeri,
veri değeri, tür veya başka bir önermenin kanıtı önermenin kendisinin
yerini alamaz. Bir Boole kaynak yüklemi bu sınırdan önce bir önermeye
denetlenmiş yansıtma gerektirir. Oluşum, iyileştirmenin bir tür olduğunu
ortaya koyar; bir üye (inhabitant) sağlamaz ve yükleminin hiçbir örneğini
kanıtlamaz. Bu kural ayrı taşınabilir sertifika kalkülüsünü bir
iyileştirme oluşturucusuyla genişletmez.

## `substitute` işlevi {#the-substitute-function}

Asgari denetleyici, yakalamadan kaçınmayı de Bruijn kaydırma ve ikamesi
aracılığıyla uygular. Daha geniş `CoreTerm` uygulaması adlandırılmış
bağlayıcılar ve taze ad üretimi kullanır. Algoritmalar farklı taşıyıcılar
üzerinde çalışır ve ayrı ayrı test edilir.

Bir ikame testi somut bir uygulama kusurunu tespit edebilir. Eksiksiz
bir üst-kuramsal koruma teoremi ise ek olarak tüm kabul edilebilir
girdileri, bağlamları ve indirgemeleri ilişkilendirir. Bunlar farklı
kanıt biçimleridir.

## Tanımsal eşitlik {#definitional-equality}

Dönüşüm, seçilen denetleyiciye ve ona sağlanan ortama bağlıdır. Daha
geniş normalleştirici, kendi kayıt defteri sağlandığında saydam kayıt
defteri tanımlarını açabilir; opak bir aksiyom ise opak kalır. Bu nedenle
bir kayıt defteri eklemek, kayıt deftersiz bir çağrının kuramayacağı
eşitlikleri mümkün kılabilir. Paylaşılan normalleştirme kodu giriş
noktalarını birbirinin yerine geçebilir kılmaz.

Sınırlı bir denetleyici bir dönüşümü tamamlamakta başarısız olabilir.
Tüketiciler önermenin yanlış olduğunu çıkarmak yerine bu kaynak sonucunu
korumalıdır. [Bilgi sistemi profili](../verification/knowledge-systems.md),
bu ayrımın depolanan doğrulama kanıtlarında nasıl tutulacağını belirtir.

## `AxiomRegistry` {#axiomregistry}

Kayıt defteri adlandırılmış bildirimleri, bildirilen türleri ve çerçeve
atıflarını kaydeder. Saydam tanımların ve opak varsayımların farklı
rolleri vardır: bir tanımın denetlenecek bir gövdesi vardır; bir postulat
ise varsayılabilecekleri genişletir. Kaynakça atfı bir varsayımın
kökenini açıklar, o varsayımı kuran bir kanıt terimi değildir.

Temel-profil sınıflandırması bildirilen uyumsuzlukları ve çözülmemiş
atıfları ortaya çıkarabilir. Göreli tutarlılığı kanıtlamaz veya keyfi
temeller arasında sadık bir yorumlama kurmaz.

## SMT sertifikası {#the-smt-certificate}

`SmtCertificate`; bir zarf sürümü, arka uç kimliği, iz baytları,
yükümlülük özeti ve tanılama meta verisi taşır. Yürütülebilir çekirdek,
`UnsupportedSmtCertificate` bildirmeden önce zarfı doğrular: opak çözücü
çıktısının denetlenmiş yeniden yapılandırması yoktur ve bir aksiyom
tanığı ya da kanıt üretemez. Hatalı biçimlendirilmiş zarflar kendi özgül
doğrulama hatalarını korur.

`replay_smt_cert_with_obligation` ek olarak desteklenmeyen kanıtı
reddetmeden önce sağlanan beklenen özeti karşılaştırır. Bu, farklı bir
yükümlülüğe ait zarfı tespit eder; eşleşen bir özet ne bir kanıttır ne
de çözücünün sonucunu kabul etme iznidir. Beklenen özet sertifikanın
kendisinden değil tüketen hedeften gelmelidir.

Kabul, tam yükümlülüğe uygulanan denetlenmiş kural kural yeniden
yapılandırmayı veya doğrulanmış bir karar yordamını gerektirir. Çözücü
tanılamaları ve izleri inceleme için yararlı kanıtlar olarak kalır, ancak
asgari `.vproof` türetmeleri değildir. Soyut kural envanteri `K_Smt`'yi
`Unsupported` olarak kaydeder ve onu dışa aktarılan çıkarım kuralları ile
teorem toplamlarından hariç tutar. `verum_kernel::verdict` içinde yapısal
incelemeler, bildirim denetimleri ve atıf kontrolleri — `VerificationVerdict::Discharged`
değerinden açıkça ayrı olarak — `VerificationVerdict::StructuralOnly`
bildirir; böylece tanılama gözlemleri hiçbir zaman teorem kapatma
yetkisi vermez.

## TCB dökümü {#tcb-enumeration}

Kapalı bir asgari sertifika için yürütme sınırı; seçilen denetleyiciyi,
sertifika çözücüyü, konak araç zincirini/çalışma zamanını ve makineyi
içerir. Anlam sınırı ise ek olarak `claimed_type` ile kullanıcının
amaçladığı ifade arasındaki karşılığı içerir.

Daha geniş rotalar kendi varsayımlarını ekler: kayıt defterleri, çözücü
tasdikleri, yabancı kanıt varsayımları veya derleme anlambilimi. Bu
bağımlılıkları sonuca bağlı tutun. Kendi kendini barındırma (self-hosting)
uygulama dilini değiştirir; tek başına derleyici güvenini ortadan
kaldırmaz veya tutarlılığı kanıtlamaz.

`KernelV0Kernel`, önyükleme bildirimini ve bildirilen üst-kuram
gereksinimlerini incelemeden önce doğrudan sertifika denetleyicisini
çağırır. Bu nedenle bağımsız üçüncü bir terim denetleme algoritmasından
ziyade ilke denetimleri ekler. Bkz. [diferansiyel doğrulama](../verification/two-kernel-architecture.md).

## Test kapsamı {#test-coverage}

Bir Verum dili çalışma kopyasından çalıştırın:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Denetim komutları seçilen yoldaki `verum` ikilisini kullanır. Kimliğini
kaydedin ve olumlu ile reddedici kontrolleri raporla birlikte tutun.
Geçen bir test paketi çalıştırılan vakalar için kanıt sağlar; temiz bir
bildirim veya denetleyiciler arasındaki uzlaşı tüm uygulamanın
sağlamlığının kanıtı değildir.

## Ayrıca bkz. {#see-also}

- [Bilgi sistemi doğrulama profili](../verification/knowledge-systems.md)
  — yeniden üretilebilir denetimler ve bir Noesis entegrasyon sözleşmesi.
- [Güvenilir kanıt terimi denetleyicisi](../verification/trusted-kernel.md)
  — kurallar, sertifika dili ve sınırlar.
- [Dış kanıtlayıcı doğrulaması](./external-prover-verification.md)
  — yabancı araç kabulünün neyi ortaya koyduğu.
- [Doğrulama hattı](./verification-pipeline.md)
  — derleyiciye dönük entegrasyon.
