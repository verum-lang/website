---
sidebar_position: 14
title: Doğrulama Hattı
description: SMT doğrulama alt sistemi — VCGen, yönlendirme, portföy, kanıt çıkarma ve yeniden oynatma sınırı, önbellekleme ve güvenilir çekirdek denetim API'leri.
locale: "tr"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/tr/docs/architecture/verification-pipeline"
---

# Doğrulama Hattı {#verification-pipeline}

Bu sayfa, derleyici geliştiricileri için Verum’un **SMT doğrulama alt
sisteminin** iç mimarisini belgeler. Alt sistemin derleme hattında iki
çağrı noktası vardır:

:::note{title="Çözücü seçimi bir uygulama ayrıntısıdır"}
Dil katmanı, `SmtBackend` bağdaştırıcı özelliği (trait) aracılığıyla
soyut bir SMT arka ucuyla konuşur. Derleyici, yükümlülükleri yetenek
yönlendiricisi üzerinden bir veya daha fazla çözücü bağdaştırıcısına
iletir; belirli bağdaştırıcı seçimleri Verum’un dil sözleşmesinin bir
parçası değil, bir iç uygulama ayrıntısıdır.
:::

- **Aşama 3a — sözleşme doğrulaması** — `contract#"..."` hazır değerlerini,
  tür denetleyicisi açıklamalı fonksiyonu görmeden önce çözer.
- **Aşama 4 — iyileştirme / bağımlı doğrulama** — anlamsal analizin bir
  alt adımı (`DependentVerifier`) olarak çalışır; iyileştirme türü
  yükümlülüklerini, `ensures` / `requires` yan tümcelerini ve döngü
  değişmezlerini toplar.

Her ikisinden elde edilen sonuçlar, katman yükseltme ve sınır eleme
ipuçları olarak Aşama 5 VBC kod üretimine akar. Kullanıcıya dönük model
için **[Kademeli doğrulama](/tr/docs/verification/gradual-verification)**
sayfasına; çözücü seçimi politikası için **[SMT yönlendirmesi](/tr/docs/verification/smt-routing)**
sayfasına bakın.

## Hızlı başlangıç {#quick-start}

Yükümlülük toplama, SMT kodlaması ve teorem kapatma adımlarını uçtan uca çalıştıran tek bir modülü çalıştırın:

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Alt aşamalara genel bakış {#sub-phase-overview}

Aşağıdaki iç numaralandırma (5.1–5.7), alt sistemin kendi iç aşamalarıdır —
genel derleme hattı aşamaları değil, çözücü çalışmasıdır.

| Alt aşama | Aşama                         | Özet                                                                                |
|-----------|-------------------------------|-------------------------------------------------------------------------------------|
| **5.1**   | Yükümlülük toplama            | iyileştirme türleri, `requires` / `ensures`, döngü değişmezleri, CBGR ipuçları      |
| **5.2**   | SMT kodlaması                 | `verum_smt::expr_to_smtlib` + yansıtılmış tanım enjeksiyonu                         |
| **5.3**   | Yetenek yönlendiricisi        | kuram sınıflandırması → bağdaştırıcı / portföy                                      |
| **5.4**   | Yürütücü                      | eşzamanlı / portföy / çapraz doğrulama, yükümlülük başına zaman aşımı               |
| **5.5**   | Kanıt çıkarma ve yeniden oynatma sınırı | tanılama amaçlı çözücü günlük çıkarımı; çekirdek opak SMT izlerini reddeder (`UnsupportedSmtCertificate`) |
| **5.6**   | Önbellekleme                  | SMT-LIB parmak izi → sonuç, `target/smt-cache/`                                    |
| **5.7**   | Sınır eleme ve CBGR ipuçları  | Aşama 5 VBC kod üretimini ve Aşama 6 tekbiçimlendirmeyi kanıtlanabilir biçimde güvenli dizi erişimleri ve referans katmanları hakkında bilgilendirme |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(Aşama 4'ten)"]]
    S1["5.1 · Yükümlülük toplama<br/><i>iyileştirmeler, ensures/requires,<br/>döngü değişmezleri, CBGR ipuçları</i>"]
    S2["5.2 · SMT kodlaması<br/><i>expr_to_smtlib + yansıtılmış tanımlar</i>"]
    S3["5.3 · Yetenek yönlendiricisi<br/><i>kuram sınıflandırması →<br/>bağdaştırıcı / portföy</i>"]
    S4["5.4 · Yürütücü<br/><i>eşzamanlı · portföy ·<br/>çapraz doğrulama · zaman aşımı</i>"]
    S5["5.5 · Kanıt çıkarma ve yeniden oynatma sınırı<br/><i>çözücü günlüğü çıkarımı · açık çekirdek sınırı</i>"]
    S6["5.6 · Önbellekleme<br/><i>SMT-LIB parmak izi → sonuç</i>"]
    S7["5.7 · Sınır eleme ve CBGR ipuçları<br/><i>güvenli dizi erişimleri · katmanlar</i>"]
    OUT[["Açıklamalı TypedAST + doğrulama kanıtları"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Yükümlülük toplama {#5-1-obligation-collection}

`TypedAST` yapısını (ve alçaltıldığı yerlerde doğrulama yolu MIR'ini)
dolaşır ve sağlanması gereken her mantıksal iddia başına bir
`VerificationObligation` üretir:

Her `VerificationObligation` bir tanımlayıcı, bir tür (`kind`), bağlamını
oluşturan kapsam içi bağlamalar, bir hedef yüklem (`goal predicate`),
üretildiği kaynak aralığı ve bir doğrulama kipi (`runtime` / `static` /
`smt` / `portfolio` / `certified`) taşır.

`verum_verification` boyunca taşınan yükümlülükleri iki `ObligationKind`
numaralandırması modeller:

- **`verum_verification::context::ObligationKind`**: `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination` ve `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (kurallı
  telemetri/tanılama aktarım biçimleri): `Precondition`, `Postcondition`,
  `InvariantEstablishment`, `InvariantPreservation`, `Termination`,
  `Assertion`, `Refinement`, `MemorySafety` ve `UserGoal`.

| Tür | Kaynak |
|---|---|
| `RefinementConstraint` / `Refinement` | `Int { self > 0 }` gibi bir iyileştirme türü veya daraltma sınırı. |
| `Precondition` | Bir `where requires` yan tümcesi. |
| `Postcondition` | Bir `where ensures` yan tümcesi. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Bir döngü üzerindeki `invariant` yan tümcesi. |
| `Termination` | Bir `decreases` sonlandırma ölçütü. |
| `MemorySafety` | Bir CBGR / referans güvenliği denetimi. |
| `DataRaceFreedom` | Bir eşzamanlılık güvenliği denetimi. |
| `Assertion` / `UserGoal` / `Custom` | Açık doğrulamalar ve kullanıcı tarafından sağlanan kanıt hedefleri. |

Kaynaklar: `verum_verification::context`, `verum_verification::proof_validator`
ile akış analizi sırasında yükümlülük üreten
`verum_compiler::phases::verification_phase` ve `verum_types::infer`
içindeki kancalar.

## 5.2 — SMT kodlaması {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib`, Verum ifadelerini SMT-LIB 2.6’ya çevirir.
Çevirici şunları işler:

- İlkel türler → SMT çeşitleri (`Int`, `Real`, `Bool`, `Bitvector N`).
- Cebirsel veri türleri → SMT `declare-datatypes`.
- Yansıtılmış yüklemler → `declare-fun` ve evrensel olarak nicelenmiş bir
  tanımlayıcı aksiyom (özyinelemeli kodlama yok).
- Genel somutlaştırmalar → tek biçimlileştirilmiş (monomorphised) SMT çeşitleri.
- Kübik / yol türleri → hesaplama içeriklerine izdüşürülür.

Yansıtılmış tanım enjeksiyonu: geçerli yükümlülükten erişilebilen
yansıtılmış fonksiyonların alt kümesi (geçişli kapanış yoluyla) toplanır ve
gövdeleri, yükümlülüğün `(assert (not goal))` ifadesinden önce
`(define-fun-rec …)` olarak yayınlanır.

## 5.3 — Yetenek yönlendiricisi {#5-3-capability-router}

`verum_smt::capability_router`, her yükümlülüğü kuram kullanımına göre
sınıflandırır. Sınıflandırıcı hedef AST’yi dolaşır ve dokunduğu kuramlarla
etiketler; yönlendirici daha sonra kuram kümesini bir bağdaştırıcı seçimine
eşler.

| Karşılaşılan AST biçimi          | Eklenen kuram etiketi |
|----------------------------------|-----------------------|
| Add / Sub / Mul                  | LIA                   |
| Sabit olmayan iki terimin Mul’u  | NIA (doğrusal olmayan)|
| Bit-and / Bit-or / Shift         | BV                    |
| Index / Length                   | Array                 |
| Concat / Matches                 | String                |
| Forall / Exists                  | Quantifier            |

Ortaya çıkan etiket kümesinden bir bağdaştırıcı seçimine eşleme aşağıdaki
kuralları izler. Yönlendirici belirli bir çözücüyü adlandırmaz — bildirilen
yetenekleri etiket kümesini kapsayan en yüksek sıralı bağdaştırıcıyı seçer.
Portföy kipi etkin olduğunda, birden fazla bağdaştırıcı birbirine karşı
yarışır.

| Etiket kümesi                                    | Bağdaştırıcı seçimi |
|--------------------------------------------------|---------------------|
| `LIA ∪ BV ∪ Array ∪ Quantifier` alt kümesi       | Doğrusal aritmetikte en güçlü bağdaştırıcı. |
| `String` veya `NIA` içerir                       | Bu kuramlarda en güçlü bağdaştırıcı. |
| `FiniteModelFinding` içerir                      | Sonlu model bulmayı bildiren bağdaştırıcı. |
| Aksi halde (ve portföy kipi açıksa)              | Kullanılabilir bağdaştırıcıları paralel yarıştır. |
| Aksi halde                                       | Varsayılan sıralı bağdaştırıcı. |

## 5.4 — Yürütücü {#5-4-executor}

Üç yürütme stratejisi:

| Kip | Davranış | Tetikleyici |
|---|---|---|
| **Single** | Yönlendiricinin seçtiği çözücüye ilet; sonucu bekle | `@verify(formal)` |
| **Portfolio** | Her iki çözücü artı kanıt aramasını paralel çalıştır; ilk yanıt kazanır | `@verify(thorough)` / `@verify(reliable)` |
| **Cross-validate** | Portföy artı dikey bir teknik; mutabakat gerektir; uyuşmazlıkta hata ver | `@verify(certified)` |

Zaman aşımı: yükümlülük başına varsayılan 10 sn (`10_000` ms), `verum.toml [verify] solver_timeout_ms`
üzerinden yapılandırılabilir. Zaman aşımında yedek strateji (varsayılan
olarak `other-solver`), tercih edilmeyen çözücüyle yeniden dener.

## 5.5 — Kanıt çıkarma ve sertifikalandırma {#5-5-proof-extraction-certification}

Kanıt çıkarma etkinleştirildiğinde `verum_smt::proof_extraction`, bir
`unsat` çözücü yanıtından kanıt nesneleri ve minimal `unsat` çekirdekleri
isteyebilir ve bunları inceleme, önbellekleme ve dışa aktarım için
yapılandırılmış tanılama kanıt ağaçlarına normalleştirebilir.

:::caution{title="SMT sertifikası yeniden oynatma sınırı"}
Çözücü kanıt günlükleri **tanılama kanıtıdır**, çekirdek tarafından yeniden
oynatılmış kanıt sertifikaları değildir. `verum_kernel` içinde `replay_smt_cert`
ve `replay_smt_cert_with_obligation`, `SmtCertificate` zarfını (şema
sürümü, tanınan arka uç etiketi, boş olmayan iz, kural etiketi ve çağrı
tarafından sağlanan yükümlülük karma değeri) doğrular ve ardından **opak
çözücü izlerini `KernelError::UnsupportedSmtCertificate` ile açıkça reddeder**.

Belirtilen önermenin bağımsız olarak yeniden oynatılmış bir kanıtı olmadan
çözücü meta verilerinin veya denetim alıntılarının yapısal olarak
incelenmesi, teorem çözümlemesi değil `VerificationVerdict::StructuralOnly`
üretir. Çözücü güven sınırının dışındaki makine denetimli kabul,
`verum_proof` (`verum-native/1` ikili yerine koyma ve değerlendirme yoluyla
normalleştirme denetleyicileri) tarafından denetlenen kapalı yerel kanıt
terimlerini kullanır; bkz.
**[Çekirdek Güven Sınırları](/tr/docs/architecture/trusted-kernel)**.
:::

**Kanıt silme** (varsayılan, `[codegen] proof_erasure = true` ile denetlenir):
derlenen yürütülebilir dosyanın çalışma zamanı kanıt denetleme maliyeti
taşımaması için kanıt bildirimleri ve hayalet (ghost) kanıt içeriği Aşama 5
VBC kod üretiminden önce silinir.

## 5.6 — Önbellekleme {#5-6-caching}

**Anahtar**: Kurallaştırılmış SMT-LIB sorgu metni ile çözücü sürüm demeti ve
yapılandırma karma değerinin SHA-256 özeti.

**Depolama**: `.verum/verify-cache`, her yükümlülük parmak izine göre
anahtarlanır; doğrulama sonucunu (`sat` / `unsat` / `unknown` / `timeout`)
ve ilişkili meta verileri saklar.

**Geçersiz kılma**:
- Yükümlülük metni değişikliği → yeni karma değer, önbellek ıskalaması.
- Çözücü yükseltmesi veya yapılandırma değişikliği → sürüm demeti /
  yapılandırma karma uyumsuzluğu, geçersiz kılma.
- Elle: `.verum/verify-cache` dizinini silin veya `verum clean --all` çalıştırın.

Önbellek kabulü, değişmemiş yükümlülükler için saklanan doğrulama
hükümlerini yeniden kullanır; bir SMT çözücü hükmünü çekirdek tarafından
denetlenmiş bir yerel kanıta yükseltmez.

## 5.7 — Sınır eleme ve CBGR ipuçları {#5-7-bounds-elimination-cbgr-hints}

Doğrulayıcı sonuçları Aşama 5 VBC kod üretimine ve Aşama 6
tek biçimlileştirmeye (monomorphization) ileri doğru beslenir:

- **Dizi sınırı eleme**: çözücü her çağrı noktası için `i < xs.len()`
  koşulunu kanıtlarsa, sınır denetimi kod üretiminden önce kaldırılır.
- **Referans katmanı yükseltme**: kaçış analizi (escape analysis) +
  iyileştirme sonuçları bir `&T` referansının asla kapsamı dışında
  saklanmadığını kanıtlarsa, `&checked T` katmanına yükseltilir — kod
  üretimi `Ref` yerine `RefChecked` yayar, sıfır maliyetlidir.
- **Yetenek çıkarma (elision)**: `Write` gerektiren bir yönteme asla
  ulaşmayan bir `Database with [Read]`, yetenek denetimini atlar.

Alt sistemin çıktısı, VBC kod üretimi ve sonraki iyileştirme farkındalıklı
geçişler (`passes/cbgr_integration.rs`) tarafından tüketilen
`VerificationPhaseResults` (`BoundsEliminationResults`,
`CBGROptimizationResults` ve `SmtVerificationResults`) yapısını taşır.

## Performans {#performance}

Doğrulama gecikmesi, kuram parçasına ve yükümlülük boyutuna göre keskin
biçimde değişir:

| Kuram parçası | Yönlendirme ve maliyet profili |
|---|---|
| Yalnızca `LIA` / `LIA + BV` | Karar verilebilir doğrusal ve bit vektörü parçaları birincil doğrusal aritmetik bağdaştırıcısına iletilir; varsayılan sorgu başına zaman aşımları altında tipik olarak hızlıdır. |
| `LIA + String` | Dizge yetenekli bağdaştırıcılara yönlendirilir; arama maliyeti dizge kısıtları ve uzunluk etkileşimleriyle artar. |
| Doğrusal olmayan (`NIA`) | Doğrusal olmayan kuram yetenekli bağdaştırıcılara veya portföy yarışlarına yönlendirilir; önemli ölçüde daha maliyetlidir ve zaman aşımı bütçelerine duyarlıdır. |
| Kübik / yol | Karar verilebilir alt yükümlülükleri SMT katmanına teslim etmeden önce kübik taktik tarafından ayrıştırılır. |

Belirli bir kod tabanı için gerçek dağılımı ve zamanlamaları
`verum build --smt-stats`, `verum smt-stats` ya da
`[verify].enable_telemetry` / `[verify].persist_stats` ile ölçün.

## Telemetri {#telemetry}

`verum build --smt-stats` çalıştırmak (veya `verum.toml` içinde
`[verify].persist_stats = true` ayarını etkinleştirmek) toplulaştırılmış
yönlendirme istatistiklerini ve çözücü zamanlamalarını
`.verum/state/smt-stats.json` dosyasına kalıcı olarak yazar; bu dosya
`verum smt-stats [--json] [--reset]` ile incelenebilir veya
sıfırlanabilir.

Yetenek yönlendiricisini ayarlamak ve çözücü yükseltmeleri arasında
gerilemeleri tespit etmek için kullanılır.

## Güvenilir çekirdek {#trusted-kernel}

Doğrulamanın ayrı denetim yolları vardır. Adlandırılmış `CoreTerm` hesabı
`verum_kernel` tarafından denetlenir; taşınabilir kapalı sertifikalar daha
küçük olan `verum_proof` sandığını (`verum-native/1` ikili yerine koyma ve
değerlendirme yoluyla normalleştirme denetleyicileri, süreç dışı bir işçi
sınırı ile) kullanır ve tam kaynaklı isteğe bağlı ayrıntılandırma (elaboration)
`verum_source_proof` kullanır. Bağımsız Lean yeniden oynatma, seçili
taşınabilir sertifika biçimlerini kapsar. Bir gösterimdeki başarılı bir
denetim, diğerlerinin kapsandığını tesis etmez.

### Denetim API'leri {#checking-apis}

| Giriş noktası | Rol |
|---|---|
| `verum_proof::admission::replay` | Bir `verum-native/1` `Judgment` yapısını sıkı biçimde çöz, yapısal sınırları zorunlu kıl ve hem yerine koyma hem de NbE denetleyicilerinin kabul etmesini gerektir. |
| `verum_source_proof::replay` | Seçili bir kaynak bildirimini (`verum-source-pi-id/1` veya `verum-source-finite/1`) ayrıntılandır, `verum_proof` sandığına devret ve SHA-256 kaynak karma değerleri ile aralıkları bağla. |
| `infer` | `verum_kernel` içinde bağlamından ve aksiyom kayıt defterinden adlandırılmış bir `CoreTerm` türünü çıkar. |
| `verify_full` | Tümevarımsız `CoreTerm` parçasında hedef oluşumunu denetle ve kanıt türünü hedefle karşılaştır. |
| `infer_with_inductives` | Açık bir tümevarımlı bildirimler kayıt defteri ile çıkarım yap. |
| `verify_with_inductives` | Hedef oluşumunu ve bir kanıtı söz konusu kayıt defterine karşı denetle. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Bir `SmtCertificate` zarfını ve çağrı tarafından sağlanan yükümlülük karma değerini doğrula, ardından opak çözücü izlerini `KernelError::UnsupportedSmtCertificate` ile reddet. |

Sıradan tümevarımlı eleme, tam dal ailesini, kurucu sahipliğini, parametre
somutlaştırmasını ve özyinelemeli hipotezleri denetler. Kurucular sahip
oldukları bildirimi taşır; aynı yazıma sahip bir yerel değişken kurucu
değildir. Özyinelemeli alanlar, parametre yerine koymasından önceki
bildirimden gelir. İç içe özyineleme, adından varsayılmak yerine
kapsayıcının tanımından denetlenen sıkı pozitiflik gerektirir.

Tür dönüşümü sözcüksel bağlamayı korur ve serbest değişkenleri bağlı
olanlardan ayırır. Tür parametreleri ve kurucu alanları bildirimin
evrenine uymalıdır. Bildirim şeması, her veri türü parametresi için ayrı
bir evren parametresi teleskopu sağlamaz.

Bildirimler kabul edilmeden önce denetlenir. Saydam tanımların, bildirilen
türlerinde kapalı ve iyi türlenmiş gövdeleri olmalıdır. Karşılıklı bağımlı
tümevarımlılar, alan türleri, evren sınırları, parametre kapsamı ve sıkı
pozitiflik grubun her üyesine karşı denetlendikten sonra atomik olarak
kabul edilir. Bilinmeyen tür adları hatadır. Kayıt defterleri bağımlılık
kimliklerini korur ve bir bağımlılığı aynı adlı başka bir bildirimle
değiştiren sonraki bir ortamı reddeder.

Bölüm (quotient) eleme, sabit bir sonuç türüne giden ilişki koruyucu
eşlemeleri destekler. `QuotElim` açık bir `respect` kanıtı taşır: ilişkili
girdiler eşit çıktılar üretmelidir. Oluşum, giriş (introduction), durum
fonksiyonu ve bu kanıt çekirdekte denetlenir. Gerçekten bağımlı bir bölüm
güdüsü (motive), bağımlı taşıma tutarlılığı desteklenen çekirdek
kurallarının dışında olduğu için reddedilir. Sıradan taşıma, yolun
türleri ilişkilendirdiğini ve değerin kaynak türünde yaşadığını denetler.

### Güvenilir hesaplama tabanı {#trusted-computing-base}

Bir kanıt iddiası, gerçekte çağrılan denetleyiciye, onun uygulamasına ve
çalışma zamanına ve bağlamı ya da aksiyom kayıt defteri aracılığıyla
sağlanan varsayımlara bağlıdır. Bağımsız yeniden oynatma, yalnızca kabul
ettiği tam ifade ve sertifika gösterimi için ayrı bir denetim ekler. Rust
derleyicisi, bağlı bağımlılıklar ve yürütme ortamı yerel denetim sınırının
parçası olarak kalır.

Taktikler, ayrıntılandırma ve çözücü araması denetim için kanıt üretmeye
yöneliktir. Bunların çıktısı, bir denetim kaydı, bir
`VerificationVerdict::StructuralOnly` tanılaması veya yeniden yapılandırılmış
bir tanılama kanıt ağacı tek başına kanıt kabulü değildir. Kanıt ile denetim
meta verileri arasındaki ayrım için [kanıt dürüstlüğü](/tr/docs/verification/proof-honesty)
sayfasına bakın.

### Güncel sınırlamalar {#current-limitations}

Adlandırılmış terim API’si gerekli yol tutarlılığı kanıtlarını
denetlemediği için yüksek mertebeden tümevarımlı eleme reddedilir. Bunun
bildirim ve imza verileri kabul edilmiş bir yüksek mertebeden tümevarımlı
kanıt olarak yorumlanmamalıdır.

Taşınabilir sertifika hesabı birinci mertebeden tümevarımlı bildirimleri,
sahipli kurucuları, bağımlı tümevarımı ve saydam yerel tanımları destekler.
Yerine koyma ve değerlendirme yoluyla normalleştirme denetleyicileri ile
bağımsız Lean referans denetleyicisi bu parçayı yeniden oynatır. Doğrudan
özyinelemeli alanlar açık tümevarım hipotezleri alır. Kurucu alan türleri
önceki alanlara bağlı olabilir; inşa etme onların gerçek değerlerini
yerine koyar ve tümevarım özyinelemeli hipotezleri eklerken bu
bağımlılıkları korur. Alan türlerindeki öz referanslar ve ileri referanslar
reddedilir. İndisli aileler, denetlenmiş bir indis teleskopu, kurucu
sonuç indisleri ve açık indislerde doğrudan özyinelemeli alanlar taşır.
Tümevarım güdüleri hem indisler hem değerler üzerinde niceler. Karşılıklı
özyinelemeli gruplar ile iç içe veya fonksiyon değerli özyineleme bu
taşınabilir parçanın dışında kalır. Adlandırılmış bildirimler çevrilmeli
ve denetlenmelidir; otomatik olarak taşınabilir sertifikalara dönüşmezler.
Genel bağımlı-kayıt eleme ve değiştirilmiş-kanıt kontrolleri
`verification/certificates/check_dependent_constructors.py` tarafından
yeniden oynatılır. Genel indisli vektör uzunluğu koruma ve bozuk-indis
kontrolleri `verification/certificates/check_indexed_induction.py`
tarafından yeniden oynatılır.

Bağımlı çift girişi beklenen aileyi kullanır: `Σ(y : A). B(y)` hedefi için
denetleyici birinci değeri `A` türünde ve ikinci değeri `B(first)` türünde
doğrular. Bu beklenen tür fonksiyonlar, argümanlar, kurucu alanları,
tümevarım dalları ve özdeşlik eleme boyunca yayılır. Farklı bir değer
hakkında kanıtla eşleştirilmiş bir tanık reddedilir. Taşınabilir yerine
koyma ve değerlendirme yoluyla normalleştirme algoritmaları ile bağımsız
Lean yeniden oynatma bu kuralları denetler. Bu, tam denetleyici
sağlamlığını tesis etmez veya desteklenen tümevarımlı bildirim gramerini
genişletmez.

Beklenen aileler, takma ad zincirleri ve sonraki bağlayıcılar altındaki
kullanımlar dahil olmak üzere saydam yerel tanımlar aracılığıyla da
girişlere ulaşır. Her tanım, kullanılmadığında bile kullanımdan önce
denetlenir. Bu, keyfi bir fonksiyon sonucunun veya bir bağlam
varsayımının bildirilen türünü iyileştirmez: bunlar belirtilen türlerini
korur. Denetlenmemiş bir ifadeyi normalleştirmek ilgili yükümlülükleri
silerdi.

Lean referans denetleyicisi bağlayıcı dolaşımı, yerine koyma ve yakıt
sınırlı zayıf-baş indirgeme için toplam işlemler kullanır. Genel kanıtlar,
iç içe veri türü alanları dahil olmak üzere dolaşım bileşimini,
yükseltme/alçaltma iptalini ve yeni bir bağlayıcı ekledikten sonra yerine
koymayı tesis eder. Bu kanıtlar yürütülebilir terim işlemleriyle ilgilidir;
türleme koruması, tam denetim algoritması ve Rust uygulamasına karşılık
gelme ayrı yükümlülükler olarak kalır. Kanıt modülü
`VerumExternalReplay.TermOperations`’tır.

`VerumExternalReplay.TermScope`, bağlam genişletme, yükseltme ve yerine
koyma altında kapsam korumasını ve referans doğrulayıcı tarafından kabul
edilen her sertifikanın kapalı bir kanıta ve hedefe sahip olduğunu kanıtlar.
Yerel kabul ve bağımsız yeniden oynatma normalleştirmeden önce kapsamı
denetler. Kapsam değişkenlerin bağlı olduğunu tesis eder; türlemeyi veya
mantıksal sağlamlığı tesis etmez.

`VerumExternalReplay.ReductionScope`, kurucu tümevarımı ve kesilmiş
çalıştırmalar dahil her yakıt sınırlı zayıf-baş indirgemenin kapsamı
koruduğunu kanıtlar. `VerumExternalReplay.ReductionSemantics`, her
değerlendirici sonucunu açık beta, let, izdüşüm, özdeşlik-taşıma ve
tümevarım adımlarından oluşan sonlu bir diziye bağlar. Kurallar
değerlendirici doğruluğunu varsaymaz. Yakıt tükenmesi indirgenebilir bir
terimi geride bırakabilir, dolayısıyla erişilebilirlik normallik anlamına
gelmez. Bu sonuçlar türleme korumasını veya Rust denetleyicisiyle
karşılıklılığı tesis etmez.

Yürütme-politikası sertifikaları ayrıca koşullu eylem ve devamlılık
kimliğini, yabancı-kuyruk korumasını, hata veya geri sarmadan sonra
kredinin reddedilmesini ve yorumlama boyunca makbuz korumasını denetler.
Başarısız yorumlama, sonraki dönüşümlerden sonra da kabul edilemez
kalır. Taşıma onayı ve sonuç kredisine uygunluk ayrı olgulardır. Bunlar,
değiştirilmiş-politika reddetme kontrolleriyle birlikte denetlenen açık
politika modelinin genel yasalarıdır; uygulama koduna karşılık gelme,
afin tüketim, bağdaştırıcı sadakati ve kalıcı teslimat ayrı
yükümlülükler olarak kalır. Yeniden üretilebilir giriş noktası
`verification/certificates/check_dispatch_contract.py`’dir.

Aday-desteği yerelliği ayrı bir koşullu sözleşme olarak denetlenir.
Sabit ve geçerli bir adayda, boş olmayan kabul edilmiş bir tanım kümesi
üzerinde üyeliği ve destek tanıklarını korumak, aynı tanım kümesinin
kabulünü korur. Zaman ve olay desteği farklı tanıklara sahip olabilir.
Uygun kümeden seçim yapmak, tam durum evrenindeki üyeliği korur; kimlik
karşılaştırması aynı tanım kümesini ve puanlama bağlamını gerektirir. Bu
yüklem düzeyindeki yasalar aritmetik eşikleri, istatistiksel güveni,
eniyileyici bütünlüğünü veya uygulama karşılıklılığını kanıtlamaz. Tam
evreni genişletmek seçim maliyetini değiştirebilir. Yeniden üretilebilir
denetleyici giriş noktası `verification/certificates/check_candidate_locality.py`’dir.

Genel sonlu yürütme ve gözlem koruması bu parça kullanılarak denetlenir.
İfade, yürütülen her kabul edilebilir eylemde adım değişebilirliğini
gerektirir ve ziyaret edilen durumları, sonlandırmayı ve ret yüklerini
korur. Program seçimini, öğrenmeyi, gerçek dış etkileri veya keyfi bir
uygulamanın bu öncüllere karşılık gelmesini tesis etmez. Bkz.
[genel iz sertifikaları](/tr/docs/architecture/differential-lean-checker#general-trace-certificates).

Geriye dönük ilklendirme yapıcı bir ölçüte sahiptir: dolu olan her
erişilebilir-geçmiş lifi (fibre) üzerinde, sorgulanan durumun yalnızca
sorgu o lif üzerinde sabit olduğunda benzersiz bir uyumlu değeri vardır.
Erişilemeyen bir tanılama için hiçbir değer gerekmez. İyileştirme, her
geçmiş tanığını koruyarak tüm uyumlu-durum ailesini taşır; keyfi bir
temsilci seçmez veya durumu bir varsayılana sıfırlamaz. Bu ifadeler
`VerumExternalReplay.DiagnosticFactorization` içinde kanıtlanmıştır ve
`verification/certificates/check_diagnostic_fibres.py` aracılığıyla yerel
olarak yeniden oynatılır. Benzersizlik ölçütü tek başına yürütülebilir bir
yeniden yapılandırma algoritması sağlamaz.

Tam tek adımlı taşımalar da bileşir: her gömme `Option.map` aracılığıyla
kısmi yürütmesiyle yer değiştirebiliyorsa, bileşkeleri de yer değiştirir.
Tanımlılık korunur ve yansıtılır; bileşkenin birebirliği ek olarak her
iki gömmenin de birebirliğini gerektirir. Bu koşullu yasaların
`VerumExternalReplay.ExactTransports` içinde doğrudan Lean kanıtları ve
`verification/certificates/check_exact_transports.py` aracılığıyla
taşınabilir yeniden oynatması vardır. Bunlar bir edinim gramerini,
öğreniciyi, uygulamayı veya deneysel genellemeyi doğrulamaz.

Türlenmiş sonlu yazmaç programlarının `VerumExternalReplay.TypedPrograms`
içinde ayrı bir yapısal koruma teoremi vardır. Bağlam indisli referanslar,
paylaşılan ara sonuçlar dahil girdilere ve önceki yazmaçlara izin verir;
heterojen argüman listeleri her ilkelin imzasını zorunlu kılar. Çeviri,
yakalama-önleyen yerine koyma ve devamlılık ekleme ile her kaynak ilkelini
sonlu bir hedef programa genişletir. Tam ilkel ve hazır değer
karşılıklılığı verildiğinde teorem, sonucu kullanılmayan bir yönergedeki
başarısızlık dahil çevrilmiş her girdide tüm `Option` yürütme sonucunu
korur.

Kaynak ve hedef çeşitleri farklı olabilir ve birden çok kaynak çeşidi
aynı hedef çeşidine eşlenebilir. Yazmaç yeniden etiketleme konumları korur
ve genişletilmiş programlar o eşlemenin görüntüsü dışındaki ara çeşitleri
kullanabilir. Tanımlılık korunur ve yansıtılır; belirli bir sonucun
yansıtılması ek olarak o sonuç çeşidi için birebir bir değer çevirisi
gerektirir. Bu ifadeler saf belirlenimci kısmi işlemleri ve sonlu hevesli
(eager) programları kapsar. Etkileri, özyinelemeli yürütmeyi, kaynak
maliyetlerini veya derleyici/çalışma zamanı karşılıklılığını tesis
etmezler. Yeniden oynatma ve değiştirilmiş-kanıt kontrolleri
`verification/external/lean/check_typed_programs.py` aracılığıyla
kullanılabilir.

`ProgramTotality`, bu türlenmiş ara temsilden tam başarı koşullarını
türetir. Bir sertifika bir girdi ön koşulu ve bir çıktı ilişkisi sağlar;
en zayıf ön koşulu, yalnızca mevcut değerlendirici o ilişkiyi sağlayan
bir değer döndürdüğünde geçerlidir. İlkel-tanım kümesi kanıtları,
devamlılık sözleşmeleri ve kanıtlanmış program eklemeleriyle bileşir.
Aynı koşul sonlu-kod alçaltma boyunca geçerlidir, dolayısıyla kullanılmayan
başarısız çağrılar, çözümlenmemiş işlenenler ve eksik çağrılanlar bir
bütünlük (totality) argümanından kaybolamaz. Çıktı yüklemi karar
verilebilir olduğunda kapalı koşullar karar verilebilirdir. Bu yasalar
sonlu hevesli kodu kapsar; yerel kaynak tamamlanması, özyinelemeli
yürütme ve Branch/Fold karşılıklılığı ayrı kanıtlar gerektirir.

Yerel taşınabilir hesap da aynı genel makro-koruma yasasını denetler;
buna tanımlılık ve birebir-sonuç-yansıtma sonuçları da dahildir.
Bağlam indisli referanslar, heterojen ortamlar, yerine koyma ve
devamlılık ekleme olağan denetlenmiş tanımlardır. Ortamlar türetilmiş
bağımlı çarpımlardır; kanıtlar fonksiyon dışsallığını (extensionality)
varsaymadan yapısal tümevarım ve özdeşlik taşıma kullanır. Hem yerel
algoritmalar hem de bağımsız Lean yeniden oynatma denetleyicisi,
üretilen sertifikaları `verification/certificates/check_typed_programs.py`
aracılığıyla doğrular. Değiştirilmiş-kanıt kontrolleri çıkarılmış
karşılıklılık ve birebirlik öncüllerini reddeder. Yürütme kontrolleri
birleştirilmiş kaynak çeşitlerini, yalnızca hedefe özgü ara çeşitleri,
kullanılmayan başarısız yönergeleri ve yazmaç yakalamayı kapsar.

Yerel sertifika temel evren çeşidi ve değer taşıyıcıları üzerinde
niceler; doğrudan Lean teoremi bağımsız evren düzeylerine izin verir.
Bunlar model koruma sonuçlarıdır. Kaynak dil ayrıntılandırması ve gerçek
derleyici/çalışma zamanıyla karşılıklılık ayrı bir yükümlülük olarak
kalır. Adlandırılmış bir sertifika üreticisi, Verum kaynak dili
ayrıntılandırıcısı değildir.

Saf kısmi gözlemciler bir başlangıç durumu, bir güncelleme işlemi ve
ayrı bir okuma işlemi kullanır. Yeniden oynatma, sonlu sıralı her olay
geçmişinde çevrimiçi katlama (fold) ile uyuşur. Başlangıç durumu,
güncelleme ve okuma yer değiştirebilirliği, tam gözlem korumasını ve
tanımlılık yansıtmasını ima eder; bu taşımalar bileşir. Çarpımlar her
iki bileşeni de gerektirir: güncelleme ve okuma tanım kümeleri, ilgili
bileşen tanım kümelerinin kesişimleridir. Tanımsız bir okuma durum
güncellemelerini sessizce engellemez ve bekleyen bir çarpım yalnızca
bir bileşenin çıktısını döndüremez.

Gözlemciler aynı sıralı geçmişte eşit başlangıç durumlarına ve
dışsal olarak eşit saf belirlenimci kısmi güncellemelere sahip
olduklarında güncelleme yürütmesini paylaşabilirler.
`VerumExternalReplay/SharedUpdates.lean`, her ayrı okumanın aynı sonuç
durumunu aldığını kanıtlar. Başarısız bir güncelleme ilk başarısızlık
konumunu, önceki durumunu, girdi olayını ve hatasını korur; olay
eklemek bu reddi silemez veya değiştiremez. Eşit adlar, karma
değerleri veya örneklenmiş çıktılar bu öncülü tesis etmez ve gizli
değiştirilebilir konak durumu onu geçersiz kılar. Bu yasalar modelin
hesaplamasını çarpanlara ayırmayı haklı çıkarır; yerel sahiplik,
zamanlama ve kaynak maliyetleri yine de bağımsız karşılıklılık
kanıtı gerektirir.

`VerumExternalReplay/SealedAppend.lean`, denetlenmiş ekleme kanıtını
kaynağa, tam öncül ve ardıl geçmiş kimliklerine ve tam ön ek
uzunluğuna bağlar. Farklı kimlikler altındaki eşit içerikler yeniden
kullanıma izin vermez. Eksik kanıt mevcut taramayı seçer; uyumsuz kanıt
sınırı reddeder. Bitişik kabul edilmiş sınırlar üzerindeki tümevarım
özgün kaynağı ve olayları korur. Mevcut güncelleme değerlendiricisini
tam son ek üzerinde sürdürmek, ilk ret dahil sonucunu korur. Bu yasalar
değişmez geçmişler ve yasal, kararlı olay eşitliği gerektirir; bir
`Arc` tek başına her iki öncülü de kanıtlamaz. Yerel iş muhasebesi ve
elde tutulan sahiplik ayrı denetimler olarak kalır.

`VerumExternalReplay/PersistentEvents.lean`, değişmez yığın ormanlarını
sıralı olay listelerine bağlar. Her dal kendi tam olay sayısını
önbelleğe almalıdır ve bir anlık görüntünün dış uzunluğu kökleri
boyunca toplamına eşit olmalıdır. Bu değişmezler altında ağaç ve anlık
görüntü araması, bitiş sınırı dahil liste dizinlemesiyle uyuşur. Sıralı
taşıma birleştirmeleri öncülü ve ardından gelen yeni son eki korur;
tamamlanan eklemeler eski dizinleri korur ve son ek dizinlerini doğru
ofsette açığa çıkarır. Bu nedenle paylaşılan güncelleme
değerlendiricisini sürdürmek sonucunu ve ilk reddini korur. Farklı
yığın boyutları ve elde tutulan çatallar olay dizisini değiştirmez.
Olay kimliklerini gerçek çalışma zamanı sahiplerine bağlamak, yerel
geçişleri denetlemek ve denge veya kaynak sınırlarını gerekçelendirmek
ayrı yükümlülüklerdir. Bu gösterim yasaları ücretli ön-ek eşitliği
denetiminin yerini almaz.

`check_persistent_history_export.py`, dondurulmuş yerel ekleme
işlemlerini bu gösterime karşı denetler; tam anlık görüntü, düğüm ve
girdi-sahibi kimliklerini korur. İş retlerini, yayınlama sırasını,
dizinlemeyi ve elde tutulan sahip sayılarını denetler; bildirilen
depolama kapasiteleri yalnızca alt sınırlar olarak denetlenir. Eksik
yaşam döngüsü alanları veya bilinmeyen şemalar yeniden oynatmayı
reddeder. Daha zengin kenar şeması ayrıca döndürülen ekleme
sahiplerini, iş-sayacı geri sarmasından sonraki zehirlenmeyi, yeniden
deneme davranışını ve karma ileri/geri yineleyici sınırlarını denetler.
Etiketler sahip kimliğinin yerini tutmaz; imleç ömrü kaydedilen
işlemleri izler. Bu sonlu dışa aktarımlar soyut kökenler kullanır ve
fiziksel çalışma zamanı sahipliğini, keyfi panik davranışını veya tüm
motor doğruluğunu tesis etmez.

`check_periodic_routing_export.py`, ayrı bir yerel Otomatik yönlendirme
izdüşümünü denetler: her fiziksel eylem en fazla kendi tekil edinim
kiralamasını alır, periyodik sınırlar bekleyen sahibi korur ve ilk
tutma reddi kalıcı (sticky) kalır. Kapatılmış makbuzlar gerçek
hibelerini korumalı ve defter toplamlarıyla uyuşmalıdır. Bağımsız yerel
çalıştırmalar sıfır hak edişi, duraklatılmış bir somutlaştırıcıyı
(materializer) ve birden çok tutma penceresi boyunca kapasite reddini
kapsar. Bu çalıştırmalarda kurulu yerleşik (incumbent) yoktur; yerleşik
tutmayı veya zarar kararlarını, gizli VM sahipliğini ya da evrensel bir
iyileştirme teoremini tesis etmezler.

`VerumExternalReplay/ObservableLasso.lean`, daha önceki bir duruma
dönerek kapanan özerk bir sonlu durum yörüngesini kapsar. `r` konumunda
kapanan `0..n-1` durumları için `i mod p` kronolojik izdüşümü, yalnızca
pozitif `p` periyodu `n-r` değerini böldüğünde her geçişi tam olarak
korur. Her durumun tam etiketini `i mod p` konumundaki etiketle
eşleştirmek, paylaşılan yürütme modeli aracılığıyla tüm sonlu gözlemleri
korur. Görünmez bir iç geçici duruma izin verilir: `0,1,0` etiketleriyle
`0,1,2,1,2,…` durumları saf gözlemlenebilir `0,1,0,1,…` döngüsünü üretir.

En küçük geçerli aday, tüm sonsuz gözlemlenebilir sözcüğün en küçük
pozitif periyodudur. Tersine, herhangi bir pozitif saf gözlemlenebilir
periyot ham döngü uzunluğunun geçerli bir aday olduğunu ima eder; bu
nedenle sınırlı aday ailesinin kapsamlı biçimde reddedilmesi saf
periyodikliğin yokluğunu kanıtlar. Kanıt kalanlar ve en büyük ortak
bölenler altındaki periyodikliği kullanır; tek başına sonlu bir
örneklemden periyot çıkarmaz. Keyfi ve minimal olmayan bir gözlemlenebilir
periyodun somut döngü uzunluğunu bölmesi gerekmez. Yerel kullanım
tam ve kapalı bir taşıyıcı, tam değişmez etiketler ve gerçek güncelleme
ile okuma yürütmesiyle karşılıklılık gerektirir. Sürüm bağlama ve
güncel yayın sahipliği ek yükümlülüklerdir; bu sonuçlar fiziksel bir
ortamın periyodunu veya edinim verimliliğini tesis etmez.

Gözlemci inşası, türlenmiş-program teoremini keyfi heterojen olay ve
okuma-sorgusu girdi satırlarına özelleştirir. Yazmaç yerine koyma,
tekrarlanan veya yeniden sıralanan referanslar dahil açık girdi
bağlamasını temsil eder. Hem yerel denetleyiciler hem de bağımsız Lean
yeniden oynatma, tam türlenmiş-program gözlemci koruma ve tanımlılık
sertifikalarını `verification/certificates/check_partial_observers.py`
aracılığıyla doğrular. Doğrudan Lean teoremleri ve nedensel kanıt
kontrolleri `verification/external/lean/check_partial_observers.py`
aracılığıyla denetlenir. Ziyaret edilen durum koruması da tutucu
iyileştirme yürütme modelini yeniden kullanır.

Her teorem, bildirilen kökeninden itibaren tek bir sıralı geçmişle
ilgilidir. Bağımsız geçmişler son durumları toplanarak birleştirilemez
ve bir gözlemci için yeterli durum başka bir gözlemciyi desteklemek
zorunda değildir. Bu sonuçlar belirtilen saf ilkel ve girdi
karşılıklılığını varsayar. Bir öğreniciyi, somut bir çalışma zamanı
bağdaştırıcısını, fiziksel olay kökenini veya kaynak maliyetlerini tesis
etmezler. Anlamsal tanımsızlık ile tükenmiş denetim veya yürütme
bütçeleri birbirinden ayrıdır.

Desteklenen gözlemci dışa aktarım biçimi bu modele karşı
`verification/external/lean/check_observer_export.py` ile denetlenebilir.
Çıkarım, sonlu sahipli kod ağaçlarını, sözcüksel çağrıları, bildirilen
işlenen aritesini, her hevesli yönergeyi, açık veya son-yazmaç
çıktısını ve sıralı girdi bağlamalarını korur. Alçaltma, denetlenmiş
yazmaç yerine koyma ve ekleme kullanır. Somut anlamsal model denetlenmiş
64 bit aritmetiği, kesen bayt paketlemeyi ve tam ilkel retlerini temsil
eder. Sağlanan ilkel-ret sınıflandırmaları açıkça denetlenir; anlamsal
tanımsızlığın yerine bir kaynak reddi konulamaz.

İşlevsel model durma konumlarını, ön ek yazmaçlarını, dağıtım (dispatch)
sayılarını ve yapısal iş muhasebesini korur. Gözlemci kabulü arayüz ve
girdi genişliğini denetler, dağıtım ödeneğini okumalar ve güncellemeler
arasında paylaşır ve kök seçimini gövde yürütmesinden ayrı ücretlendirir.
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
içindeki `execute_projection` teoremi, tamamlanan veya anlamsal olarak
reddedilen her sonlu yürütmenin türlenmiş alçaltmayla aynı kısmi sonuca
sahip olduğunu kanıtlar. Bir bütçe durması, saf hesaplamanın tanımlılığı
hakkında hiçbir sonuç vermez.

Dışa aktarılan her eşitlik Lean çekirdeği tarafından özel bir model anlık
görüntüsüne karşı denetlenir. Raporlar kanıt kaynaklarını korur, model,
dışa aktarım ve denetleyici baytlarını tanımlar ve teorem aksiyomlarını
denetler. Başarısız bir yeniden çalıştırma önceki hükmün yerini alır;
yalnızca `status: verified` içeren tam bir rapor kabulü tesis eder.
Dolayısıyla gerçek gözlemler, bir gövde tamamlandıktan sonraki
başarısızlıklar dahil tam retler ve birikimli iş açısından denetlenebilir.
Bu muhasebe, geçerli bağlamalar ve erişilebilir bütçe durumlarıyla dışa
aktarılan sınırlı sayacı ve 64 bit sayaçları modeller. Keyfi sayaç
davranışını, fiziksel zaman veya bellek sınırlarını, yabancı sahipliği,
panik davranışını veya olay kökenini tesis etmez. Sonlu uyumluluk,
yabancı çalışma zamanının evrensel bir kanıtından ve yerel Verum
sertifika yeniden oynatmasından ayrıdır.

`VerumExternalReplay/ObserverOwnership.lean` içindeki yaşam döngüsü
modeli, durum kimliğinden önce örnek kimliğini denetler. Reddedilen bir
işleme (commit) özgün hazırlığını korur ve hedefi değiştirmeden bırakır.
Yeni bir durum tahsisi, değeri değişmediğinde bile önceki hazırlıkları
geçersiz kılar. Okumalar değişmez kesitlerini korur; bir çatal (fork)
bağımsız bir örnek sahibine sahiptir. Bu kimlikleri canlı tahsislerle ve
özel kurucularla ilişkilendirmek açık bir yabancı uygulama
yükümlülüğüdür; model afin bellek güvenliğini veya panik davranışını
tesis etmez.

`VerumExternalReplay/ObserverInstallation.lean` anlamsal kurulum yolunu
denetler: uyumlu bir alıcı ön eki boşluk içermez ve tanımın başlangıç
durumundan yeniden oynatılır. Aynı köken altında çelişen elde tutulan
geçmiş reddedilir. Yapısal ret denetimleri yerel sıralamayı korur:
geçersiz bir kesit geçmiş karşılaştırmalarından önce gelir, eğitim
karşılaştırmaları yeni karşılaştırmalardan önce gelir ve ilk çelişki
ilk boşluktan önce gelir. Kesitler girdi dilinin günlükteki doğuşuna
göredir; genel bir olay konumu bu göreli uzunluğun yerini alamaz. Kabul,
köken sadakati ve çalışma zamanı kaynak retleri ayrı yükümlülükler olarak
kalır.

`VerumExternalReplay/ExactNames.lean`, yalnızca eklemeli bir tam
anahtarlar tablosunun paylaşılan bir ad alanı içinde kararlı, birebir
adlar atadığını kanıtlar. Bir anahtar hem tam girdiyi hem de keyfi bir
yapılandırılmış çıktıyı içerebilir. Mevcut adlar kapasite sınırında
kullanılabilir kalır; yeni bir anahtarı reddetmek tabloyu korur. Bu
güvencelerin dallar arasında geçerli olması için çatalların ad alanını
paylaşması gerekir. Bağımsız tablolar farklı anahtarlara aynı sayıyı
atayabilir, bu nedenle yalnızca eşit sayısal dönem (epoch) etiketleri
ortak sahipliği tesis etmez. Bunlar genel model yasalarıdır; dondurulmuş
uygulama gözlemleri ayrı olarak denetlenir.

`verification/external/lean/check_lifecycle_export.py` ayrı yaşam
döngüsü dışa aktarımını denetler. Tam yapılandırılmış değerleri,
türlenmiş kaynak kimliklerini, sıralı geçmişleri ve elde tutulan tahsis
kimlik sınıflarını korur. Yinelenen sahipler tanımlarını ve değişmez
yüklerini korumalıdır; yeni çatallar ve hazırlıklar taze kimliklere
sahip olmalıdır. Kurulum alıcı ön ekinden bağımsız olarak yeniden
oynatılır. Adlandırma denetimleri gözlemler boyunca paylaşılan tabloyu
korur ve karşılaştırma ücretleri ile ret davranışını denetler.

Sürdürülebilir bir çağrı gözlemci aşamasını, iş veya dağıtım ret
nedenini, birikimli dağıtım sayısını ve açık sayaç-hatası varlığını
içeren `Suspended` durumunu bildirebilir. Yaşam döngüsü denetleyicisi
bunu bir yürütme raporu oluşturmadan kaynak reddi olarak korur.
Gözlemlenebilir bütçe tekdüzeliğini denetler ve geçerli hibenin dağıtım
deltasını birikimli çağrı sayısıyla sınırlar. Bu meta veriler, sürdürmek
için gereken elde tutulan çerçeveleri, işlenenleri veya sahipliği
taşımaz. Devamlılık doğruluğu ayrı durum-geçişi kanıtı gerektirir; eski
tamamlanmış-yürütme yeniden oynatması bunu tesis etmez.

`verification/external/lean/check_transfer_export.py`, aktarılan kodu
özgün taşınabilir kartla ve bildirilen ilintili
ilklendirici/güncelleme/okuma üçlüsüyle karşılaştırarak denetler. Tam
puanlayıcı, gözlemlenmemiş sonuçlar dahil her bağlam için tam dondurulmuş
alfabeyi korur ve çocukları her bağlam içinde tam okuma değerlerine göre
gruplar. Tam aritmetik ile sıkı seçim ve risk eşikleri kullanarak çocuk
KT’sini hem ebeveyn KT’si hem de deneysel ebeveyn maksimum olabilirliği
ile karşılaştırır. Onay, birleşik puanı eğitimle karşılaştırır ve özgün
ailenin eşiklerini uygular; yalnızca yeni puanın bağımsız olarak geçmesini
gerektirmez. Kurulu bir alıcının eğitim satın almış ve birleşik
doğrulamayı onaylamış olması gerekir; olumsuz bir kararı doğru biçimde
yeniden hesaplamak kabulü tesis etmez.

Kurulum ve geçerli durum ayrı yeniden oynatma sınırlarıdır. Denetleyici
özgün kurulum ön ekini ve tam geçerli geçmişi ilgili elde tutulmuş
kesitlerine karşı katlar, değişmez ön ekleri ve sonraki kanıtları
denetler ve yanlış geçmişle eşleştirilmiş anlık görüntüyü reddeder.
Yayınlama kurulu gözlemciyi çatallar, dolayısıyla yayınlanan sahip elde
tutulan kurulum sahibinden farklıdır. Geçiş gözlemleri olmadan bu
denetimler yalnızca uç nokta değerlerini ve kimlik ayrımını tesis eder.
Özgün yerel iz sağlandığında denetleyici yakalama işlemelerini (catch-up
commits), yayınlama çatalını ve okumaları gerçek sıralarıyla izler. Her
başarılı işleme bir sonraki elde tutulan geçmiş olayını tüketmelidir.
Önce/sonra kesitleri, tam değerleri ve açığa çıkarılan gövde yürütme
raporu bağımsız modelle uyuşmalıdır; eksik geçişler, yeniden kullanılan
kimlikler ve değiştirilen raporlar reddedilir.

Gövde raporları yeterli model işiyle yeniden oynatılır. Yerel iş
bütçesini yeniden yapılandırmaz veya tahsis maliyetlerini
sertifikalandırmazlar. Bağdaştırıcı ayrıca fiziksel olay kökenini,
reddedilen veya gözlemlenmeyen geçişleri, keyfi durma-zamanı
geçerliliğini veya tam-harf giriş sınırlarını tesis etmez.

`VerumExternalReplay/RetainedExecution.lean`, elde tutulan VM’ye açık
çerçeveler, sözcüksel kapsamlar, yazmaçlar, çözümlenmiş argüman ön
ekleri ve yönerge aşamaları verir. Tek bir değişmez kaynak görünümü her
kapsamın dağıtımını, işlenenlerini ve seçilen çıktısını sağlar. Sahipli
sonlu-kod bağdaştırıcısı bu gözlemleri korur; bir yönergeyi çözümlemek
çevreleyen yönerge listesini kopyalamaz. Atomik, aşamalı ve sayaçsız
yürütme aynı geçişleri ve kaynak arayüzünü paylaşır.
`RetainedExecutionTrace.lean`, aynı durumdan ve sabit anlambilimden
tamamlanan hizmetlerin, dilimlemeden bağımsız olarak özdeş son durumlara
ve sıralı geri çağırım sonuçlarına sahip olduğunu kanıtlar. Ayrıca
değişmez özgün ödenekleri, tekdüze kullanımı ve hibeler arası tam
muhasebeyi kanıtlar. Reddedilen girişimler hizmet geçmişinde kalır; atılan
yetersiz boyutlu atomik hibeler kabul edilmiş bir yönergeyi oluşturacak
şekilde toplanmaz. Bunlar model yasalarıdır; bir uygulamaya uygulanmaları
özgün geçiş gözlemleri ve açık bir anlamsal bağdaştırıcı gerektirir.

`VerumExternalReplay/WorkDrain.lean`, mevcut bir iş hibesini tüketen
bir hizmet için sonlandırma ve bileşim sözleşmesi sağlar. Süren her geri
çağırım ya kalan işi azaltmalı ya da değişmeyen işte elde tutulan bir
aşama derecesini (rank) düşürmelidir. Ücretli adımlar dereceyi
sıfırlayabilir; ücretsiz devirler bir döngü oluşturamaz. Bir geri çağırım
bunun yerine açıkça teslim olabilir (yield); durumunu korur ve
tamamlanma iddia etmeden denetimi geri verir. Sıfır hibeler asla geri
çağırımı çağırmaz ve teslimler, tamamlanan sonuçlar ile retler tam
durumlarını, kalan işlerini ve sıralı etkilerini korur.

`GuardedDrain.lean`, bu ilerleme sözleşmesini bir çalışma zamanı
korumasından inşa eder. İşi artıran bekleyen bir geri çağırım reddedilir;
hiç iş harcamayan ve derecesini düşürmeyen biri teslim olur. Koruma tüm
geri çağırım durumunu, işi ve etkileri tutar ve zaten döndürülmüş
hazır/reddedilmiş sonuçları korur. Değerini kırparak geçersiz bir sayacı
gizlemez. Bu nedenle sınırlı-iş muhasebesi yine de tekdüze bir sayaç
gerektirir. Kanıtlanmış bir sonlu derece kodlaması, yerel uygulamaya
aritmetik eklemeden ters çevrilmiş sınırlı bir sıra sayısı (ordinal),
yaşam döngüsü düzeyi ve yerel aşamanın sözcüksel karşılaştırmasını
korur. Sınırsız bir sıra sayısını tersine çevirmek aynı sonlandırma
argümanını sağlamaz.

Sürücü, keyfi bir yineleme sınırı veya dış döngü için ek bir ücret
olmadan sağlanan geri çağırımı doğrudan kullanır. Kanıtlar geri çağırım
değişmezlerini, muhasebeyi ve geçiş karşılıklılığını bileştirir ve hâlâ
işi ve bekleyen ilerlemesi olan kesilmiş bir yürütmeyi reddeder. Bu
sözleşmeyi yerel bir hizmete uygulamak, ilerleme derecesi ve kaynak
retleri dahil her gerçek geri çağırım için kanıt gerektirir. Yalnızca
eşit son sayaçlar veya bir iç puanlama döngüsünün yeniden oynatılması bu
karşılıklılığı tesis etmez. Sözleşme ayrıca duvar saati sınırını veya
yabancı geri çağırımların içinde sonlanmayı kanıtlamaz.

`check_guarded_driver_export.py`, dondurulmuş yerel sürücü gözlemlerini
`GuardedDrainTrace.lean` karşısında denetler: her iş hibesi, geri çağırım
iş/derece çifti ve açık teslim veya tükenme, korumayı izlemeli ve
hibesi içinde sürekliliği korumalıdır. Sıfır hibe bir geri çağırım
içeremez. Bu denetimler dışa aktarılan yerel gösterimin sonlu sıra
sayısı, düzey ve aşama aralıklarını kullanır. Kaynak ve ikili dosya
kökeni ayrı olarak tesis edilmelidir. Hazır ve reddedilmiş dış dönüşler
incelenen kaynak dalını izler; paket bu dış dönüş değerlerini ayrı
olarak gözlemlemez. Derece izdüşümleri ayrıca elde tutulan işlem
yüklerini dışarıda bırakır, dolayısıyla bu yeniden oynatma tam alıcı
veya VM sahipliğini tesis etmez.

`check_service_export.py`, elde tutulan bir hizmet içindeki gerçek
işlemleri denetler: doğrulama tamamlanması, ücretli yayınlama kapısı,
alıcı hazırlığı ve kurulum. Dışa aktarılan her işlem, öncülünün tam
anlık görüntü izdüşümüne bağlanmalıdır. Mevcut sürücü denetleyicisi iş
tüketimini, aşama ilerlemesini ve durdurmayı doğrular; ayrı olarak
gözlemlenen dış sonuçlar son işlemle uyuşmalıdır. Sıfır hibeler hiçbir
işlem içermez ve hem yayınlama hataları hem de engellenen alıcılar gerçek
iş ve sahiplik olgularını korur.

Bağdaştırıcı her iz içinde girişim, tanım, yayınlama, imza-kabulü ve
kurulu-kat kimliklerini denetler. Fiziksel soy ve sıra numarası hizmet
sırasında sabit kalır; kurulum özgün kaynak bağlamasını korurken çıktı
dönemini ilerletir. Arc kimlikleri opak süreç-yerel etiketlerdir, bu
nedenle bağımsız yürütmeler her iz içinde birebir yeniden adlandırma ile
karşılaştırılır. Desteklenen yayınlama sonucu kaynağını bekleyen bir
imzayı korur. Anlık görüntüler VM yüklerini, tahsis durumunu ve diğer
kuyruk girişlerini dışarıda bırakır; bu denetimler tam VM iyileştirmesini,
FIFO doğruluğunu veya bir geri çağırım içinde sonlanmayı değil, dışa
aktarılan denetim ve sahiplik karşılıklılığını tesis eder.

`check_preaction_export.py`, açığa çıkarılan kayıt sınırını denetler.
Elde tutulan bir öngörücü sorgu/olay tahsisleriyle uyuşmalıdır ve yerel
geçerli anlık görüntü koruması öngörücünün sürüm ve öğrenilmiş-puan
kimlikleriyle uyuşmalıdır. Çatallanmış sahipler değerleri eşleşse bile
ayrı kalır. `RetainedOwnership.lean` her kaydı önceki bağlamasına karşı
denetler: elde tutulan örnek, sorgu, olay ve öngörücü tahsisleri aynı
sahip/çağrı anahtarı altında değişemez. Gözlemlenen bir kaldırma veya
değiştirme o bağlamayı emekliye ayırır; daha sonra yeniden görünemez. Bu
özellikler, ilişkisiz sahiplerin gözlemleri dahil kabul edilen tüm
denetim noktası dizisi boyunca bileşir. Kayıtlı ve geç değerlendirmeler
daha önce gözlemlenen kayıtlar ve tamamlanmış çağrı kimlikleriyle
karşılaştırılır. Sağlanan çağrı denetim noktaları aşama modelini
izlemelidir: iptal ve bilinmeyen teslimat tamamlanmaya dönüşemez. Model,
denetim noktaları arasında olası bir geçiş yolu sağlar; atlanan ara
aşamalar gözlem olarak değerlendirilmez.

Bağdaştırıcı ayrıca açığa çıkarılan çağrı ve hedef retlerinin çalışma
zamanı, kayıt ve alıcı sınırını koruduğunu denetler. Yerel
yakalama-eşleşmesi yüklemi bir gözlem olarak kalır: bu paket onun yuva
eşitliğini ve varlık girdilerini ayrı olarak açığa çıkarmaz. Kaydın
özel kurucusu öngörücüyü anlık görüntüsüne bağlar; açığa çıkarılan
alanları denetlemek o kurucuyu veya tahsis ediciyi kanıtlamaz. Bekleyen
işlem yükleri, kadro zamanlaması, VM yürütmesi ve puan aritmetiği kendi
kanıtlarını gerektirir. Tek başına bir aşama etiketi öngörü, gözlem ve
öğrenme boyunca sahipliği tesis edemez.

`verification/external/lean/check_retained_execution_export.py`,
dondurulmuş yerel makine gözlemlerini `RetainedNative.lean` karşısında
yeniden oynatır. Kaynak-bağlı çerçeveleri, çözümlenmiş işlenenleri, geri
çağırım sırasını, etkin korumaları, kabul sırasını, kısmi iş ücretlerini
ve tüketen raporları denetler. Kesintiye uğrayan ilkel çağrılar
zehirlenmelerini ve ücretlendirilen işlerini korur; bir geri sarma için
hiçbir dönüş değeri uydurulmaz. Bütün ve dilimlenmiş yürütmelerin son
durumları ve geri çağırım akışları karşılaştırılmadan önce gerçek
kaynaklarını, anlambilimlerini ve girdi yetkilerini paylaşmaları gerekir.

`verification/external/lean/check_retained_invocation_export.py`, bu
sınırı çevreleyen çağrıya genişletir. Elde tutulan kesit ve girdi
sahipliğini, ücretli bağlama ön eklerini, değişmez özgün ödeneği,
hizmet başına dağıtım ücretlerini, reddedilen çıktı işi boyunca
tamamlanmış bir gövdenin korunmasını ve seçilen okumayı veya hazırlanmış
güncellemeyi denetler. Bağlama ve çıktı değerleri Lean’de bağımsız
olarak yeniden oynatılır; tahsis kimlik sınıfları ve ara sarmalayıcı
anlık görüntüleri çıkarım protokolü tarafından denetlenir. Hiçbir
denetleyici dışa aktarıcıyı doğrulamaz veya keyfi geri çağırım saflığını,
tahsis başarısını, gözlemlenmeyen kurulum ve işleme davranışını ya da
evrensel yerel doğruluğu kanıtlamaz.

`VerumExternalReplay/AffineService.lean` elde tutulan sahipliği,
tüketilmiş bir sonucu ve zehirlenmeyi ayırır. Genel yasaları, tüketilmiş
yeniden denemelerin önceki sonucu koruduğunu ve yükü değiştiremeyeceğini
veya etkiler yayamayacağını kanıtlar; zehirlenme tüketime göre öncelik
alır. Hata sınıflandırması sahiplikten bağımsızdır: ölümcül bir kaynak
hatası çağrıyı tüketirken, değişmez bir özgün sınırdaki askıya alma
daha fazla ilerleme vaat etmeden durumu korur.

Çağrı bağdaştırıcısı özgün şemanın bitiş-durumu kusurunu korur ve
düzeltilmiş şemayı açıkça destekler. Düzeltilmiş bitiş yeniden denemeleri,
yinelenen iş, geri çağırım veya yayınlama olmadan uygun biçimde
`AlreadyReturned`, `Undefined` veya `Resource` sonucunu korur. Yeniden
oynatma normal dönüşleri ve giriş korumalarını afin yaşam döngüsü
modeline bağlar. Korunan gözlemler çevreleyen çağrı üzerinden yeniden
denemeleri çalıştırır; doğrudan çağrının tüketilmiş korumasını veya her
sınıflandırma ve sürdürülebilirlik izdüşümünü çalıştırmaz. Bu dalların
kendi yerel gözlemlerine ihtiyacı vardır. Bu sonlu yeniden oynatmaları
geçmek, üreticinin daha geniş tümleştirme çalıştırmasındaki
başarısızlıkları da geçersiz kılmaz.

`VerumExternalReplay/RetainedNames.lean`, sürdürülebilir bir tam-ad
taramasında kabul edilen bir karşılaştırmayı veya eklemeyi modeller.
Denetlenmiş-ön-ek değişmezi paylaşılan-tablo eklemelerinde sağ kalır.
Reddedilen iş imleci korur; başarılı adlandırma tam içselleştiriciye
(interner) izdüşürülür ve dallar arasında birebirliği korur. Bu, aynı
tam anahtarı ve ad alanı sahibini, serileştirilmiş yalnızca-eklemeli
güncellemeleri, tam karşılaştırmayı ve başarılı tahsisi gerektirir.
Durum gözlemleri olmadan yerel devamlılıklarla karşılıklılığı tesis etmez.

`verification/external/lean/check_retained_names_export.py`, gövde
değerlendirmesinden sonra yerel adlandırma imleçlerinin ayrı bir dışa
aktarımını denetler. Sıfır ve bir birimlik hibeler elde-tutulan-tarama
geçişine karşı denetlenir. Dışa aktarım gerçek imleç ve girdi-sahibi
kimliklerini, tam sorguyu ve seçilen değeri, yerel kesiti ve
imleç-sahipli ad alanını taşır. Kronolojik kardeş eklemeleri ve
kapasite hibeleri aynı tabloya karşı denetlenir. Eksik anlık görüntüler,
ikame edilmiş anahtarlar ve gözlemlenmeyen ilerleme reddedilir. Bu
sınır adlandırmayı kapsar; önceki VM değerlendirmesini doğrulamaz veya
dışa aktarılan işaretçi kimliklerini kimlik doğrulamasına tabi tutmaz.
CI özgün dondurulmuş yerel imleç gözlemlerini yeniden oynatır ve
değiştirilmiş girdi sahipliğini, tarama konumlarını, kardeş sonuçları,
paylaşılan tabloları ve kapasite sınırlarını reddeder. Elde tutulan
sorgu ayrıca gerçek yerel girdi sahibini ve tam içeriğini seçilen
değeri üreten çağrıyla paylaşmalıdır.

Edinilmiş-gözlemci anlamsal bağdaştırıcısı denetlenmiş 64 bit işlemleri,
en-eskiden-yeniye olay izlerini, sorguları ve yapılandırılmış sonuçları
modeller. İlkel iz kapasitesi bir kaynak reddidir; eksik veri anlamsal
tanımsızlıktır. Yapay olumlu ve bozulmuş-dışa-aktarım kontrolleri
denetleyicinin kendisini doğrular. Bir uygulamanın kabulü, gerçek
dondurulmuş dışa aktarımının ve kaydedilen üretici kimliklerinin yeniden
oynatmadan geçmesini gerektirir; bu kontroller tek başına çalışma zamanı
kanıtı değildir. Sınır tahsis edici hatasını, keyfi sayaçları, 32 bit
hedefleri, öğrenme doğruluğunu ve varsayılan kaydı dışarıda bırakır.

Bağdaştırıcı sürümleri açıktır. `AcquiredV1` eski olay biçimini korur;
`AcquiredV2` her olayda isteğe bağlı bir `pose` alanı gerektirir ve
`Unit`, `Zero`, `EmptyTrace`, `Identity`, `EventPose` ile `QueryPose`
öğelerini destekler. Eksik bir tarihsel poz eksik-veri reddi üretirken,
mevcut bir sıfır bir değerdir. Bilinmeyen sürümler, ilkeller, alanlar ve
desteklenmeyen sürüm birleşimleri reddedilir; yeni alanlar asla geçerli
canlı durumdan çıkarsanmaz.

`VerumExternalReplay/SensoryPort.lean`, değişmez duyusal anlık
görüntüleri gözlemle birlikte yakalanan tam şema ve gövde baytları olarak
belirtir. Bağlantı noktası (port) varlığı arayüz kimliğinin bir
parçasıdır; yük içerikleri sıradan veri olarak kalır. Mevcut boş bir
yük, eksik bir bağlantı noktasından farklıdır. Olay ve sorgu okumaları
aynı yakalanan baytları açığa çıkarır ve sahte bir arayüz bayrağı eksik
veriyi üretemez. Model, şemayı yorumlamadan veya kompakt bir anahtardan
içerik kurtarmadan bayt uzunluğunu ve dizinli erişimi destekler.

Kanıtlar gelecekteki geçmiş eklemeleri altında yakalanan değerleri korur
ve tam olaylar üzerinde çevrimiçi güncellemelerle yeniden oynatma
arasındaki uyumu tesis eder. Kurulum, eski skaler alanlar eşleşse bile
değiştirilmiş bir yükü veya varlığı reddeder.
`verification/external/lean/check_sensory_export.py`, dondurulmuş yerel
duyusal yaşam döngüsü dışa aktarımlarını açık bir `AcquiredV3` tanımıyla
yeniden oynatır. Biçim, mevcut bir kaynak bağlantı noktası için
`sensory: true` ve yakalanan bir yük için bir şema/gövde nesnesi
kullanır; eksik bağlantı noktaları ve yükler alanı atlar. Açık false,
null, bayt dışı değerler ve bilinmeyen alanlar reddedilir. Bağdaştırıcı,
modelin bildirilen eksik-veri reddini yeniden üretmesi için sahte arayüz
meta verilerini korur. Eski bağdaştırıcılar kapalı sözlüklerini korur.

Birleşik dışa aktarımlar ilklendirme, yapısal gramerler, somutlaştırılmış
programlar, elde tutulan durumlar ve geçmiş yeniden oynatması için aynı
açık bağdaştırıcıyı seçer. `AcquiredV3` ayrıca duyusal verisi olmayan
sıradan bağlantı noktalarını ve denetlenmiş `Succ` ilkelini destekler;
`AcquiredV2` bildirmek bu ilkele yetki vermez. Yapısal ve indisli
adlandırma `declared_triples: null` taşıyabilir, ancak null olmayan bir
ilintili aile bildirimi kendi bağdaştırıcısını gerektirir. Bilinmeyen
alanlar hata olarak kalır.

Fiziksel yeniden oynatma bölümü bir tanım taşır ve ilk başarılı kuruluma
bağlanır. Doğrulama tam kurulu geçmiş ön ekini, kurulu durumdan son ek
katlamasını, ilklendiriciden tam katlamayı ve bildirilen canlı ile
yeniden oynatılmış anlamsal durumların eşitliğini denetler.
Değiştirilmiş-geçmiş retleri tam kurulum isteğini korur. Dışa aktarımın
önce/sonra örnek kesitlerini atladığı yerlerde, canlı-çerçeve koruma
kanıtı sağlamaz. Fiziksel yeniden oynatma değerlerinin ayrı sahip
tanımlayıcıları yoktur; eşit yükler nominal kimliği tesis etmez. Sahiplik,
bu tanımlayıcıları gerçekten sağlayan yaşam döngüsü işlemleri üzerinden
denetlenir. Bu sonlu denetimler ve evrensel model yasaları, keyfi yerel
yürütmeler için yerel aygıt yakalama zamanlamasını, tahsis edici
sahipliğini veya karşılıklılığı tesis etmez.

`VerumExternalReplay/SignatureCatalogues.lean`, değişmez imza
yayınlamasını başlangıç, güncelleme ve okuma çağrılarının tüketiciye
özgü seçiminden ayırır. Herhangi bir aşamanın dahil edilmesinden önce
kaynak kimliği ve yürütme anlambilimi uyuşmalıdır. Bir bağlantı noktası
uyumsuzluğu, ilklendiriciyi korurken güncellemeyi veya okumayı dışarıda
bırakabilir. Evrensel izdüşüm yasaları sırayı ve tam imza ile gövde
kimliklerini korur; eşit sürüm numaraları veya eşit basılı programlar
nominal sahiplerin yerini alamaz.

`verification/external/lean/check_signature_catalogue_export.py`, dışa
aktarılan katalog geçişlerini bağımsız olarak yeniden oynatır. Ebeveyn
dolaşımını, aşama dizinlerini, gövde kimliğini, ariteyi, ücretli işi,
kapasite reddini ve kurucu devrini denetler. Bir devamlılık aynı
kaynak, anlambilim ve bağlantı noktaları altında gözlemlenmiş elde
tutulan bir durumda başlamalıdır; kapasite yeniden denemede artabilir.
Başarılı devir tam, alınmamış bir katalog gerektirir ve yalnızca alınma
durumunu değiştirir. Tahsis hataları kapasite retleri olarak modellenmez.

Yeniden oynatma raporu, denetlenmiş katalog olaylarını denetlenmemiş
yayınlama, bağlama, kuyruklama, dondurma ve yürütme olaylarından ayırır.
Sonlu kanıtı keyfi VM yürütmesini veya deneysel kabulü tesis etmez. Dışa
aktarım imza ve gövde sahiplerini korur ancak dolaşım
tamamlandıktan sonra her değiştirilebilir kütüphane örneğini tanımlamaz.
Sonuç olarak, eşleşen elde tutulan durum değerleri özdeş içeriklere
sahip farklı örnekler arasında sahipliği doğrulayamaz.

`VerumExternalReplay/SourceCalibration.lean`, kaynak-sahipli
kalibrasyonu, sınırlı ön-denetim kontrollerini ve hazırlanmış-belirteç
(prepared-token) sahipliğini modeller. Gösterim ilişkisi, tam kaynak,
sürüm ve sahip meta verilerini korurken destek üyeliğini karşılaştırır;
sıralı yerel haritaların ekleme-sıralı listelere eşit olması gerekmez.

`verification/external/lean/check_source_calibration_export.py`,
dondurulmuş profil geçişlerini, türlenmiş ön-denetim retlerini, değişmez
bildirim anlık görüntülerini ve hizmet teklemelerini (stuttering)
denetler. Sürümlenmiş kalibrasyon dışa aktarımı ileriye dönük ayırma
sıra numaraları ve açılış-satırı kimlikleri ekler. Mevcut ayırma modeli,
bildirimin alımdan önce bir sonraki sıra numarasını harcadığını, elde
tutulan girişimlerin bunu koruduğunu ve fiziksel gözlemlerin bir bakış
tahsis etmediğini veya iade etmediğini denetler. Açılış satırları kaynak
sırasında dondurulmuş kalibrasyon sınırını izlemelidir. Eski şema sıkı
kalır ve böyle bir kanıt sağlamaz. Bunlar keşfin görünür sahiplerinin
izdüşümleridir; küresel bir risk envanterini, gerçek tahsis kimliğini
veya satır yükü sadakatini tesis etmezler. Başlangıç durumları sağlanan
sınırlardır. Rapor eksik kesit-katmanı izdüşümlerini, hazırlanmış
belirteçleri ve somutlaştırıcı omurgalarını ayrı olarak tanımlar: tek
başına profil uyumu bu işlemlerin sahipliğini veya nedenselliğini tesis
edemez. Mantıksal iş muhasebesi tam anlık görüntü dolaşımını kanıtlamaz.
Bu denetimler, tam gözlemci gündemini veya istatistiksel geçerliliği
kanıtlamadan belirtilen izdüşüm için sonlu karşılıklılığı tesis eder.

`VerumExternalReplay/ActionCapture.lean`, bir eylemin sonuç gözlemini
daha sonraki yeniden başlatılmış bir doğuş gözleminden ayırır. Her
birinin bağımsız isteğe bağlı varlığı vardır; eksik bitiş verisi geçerli
veya yeniden başlatılmış durumdan yeniden yapılandırılamaz. Başarısız bir
eylem, yalnızca bitişi aynı eylem işlemine ait olduğunda ve eylem
kapsamına sahip olduğunda bir sonuç sağlayabilir. Tanılama ayrıntısı
dahil özgün başarısızlık, başarısızlık olarak kalır. Yeniden başlatılmış
veri, yeniden başlatmalı başarılı bir bitiş sonucu gerektirir; başarısız
bir yeniden başlatmayı başarıya dönüştürmez.

Tam anlamsal hedef, gözlemlenen sonuç türünü ve tam şema/gövde baytlarını
korur. Yeniden başlatma durumu ayrıdır. Süren ardıl, sıradan bir adım
veya ret için sonuç, başarılı bir yeniden başlatma için ayrı doğuş ve
başarısızlıktan veya durdurulmuş bir bitişten sonra eksiktir. Bir ardıl
koruması mevcut iki gözlemi tam olarak karşılaştırır. Eksik veriyle
geçmek eşitlik tesis etmez ve eksik baytları sağlamaz.

Model, dağıtım kesitini ve eylem-öncesi gözlemi tamamlanmadan ayrı olarak
korur. Farklı bir eylem için eklemeyi reddeder ve sorguyu yalnızca elde
tutulan istekten türetir. Bir çağrı başlatmak, eylem değeri tekrarlandığında
bile önceki yakalama yuvasını temizler. İstek tam eylem değerini korur;
duyusal bir sorgu açıkça sağlanan bir bayt kodlayıcı kullanır. Bu, keyfi
eylem türlerinin birebir serileştirilmesini tesis etmez.

`VerumExternalReplay/ActionTargetWire.lean`, sonuç türünü ve her iki
uzunluk-sınırlı duyusal alanı kodlar. Çözücüsü, uzunlukları işaretsiz
64 bit tam sayılara sığan alanlar için bir sol terstir; eşit kodlamaların
eşit anlamsal hedefleri ima ettiğini kanıtlar. Başarılı her
somutlaştırma özgün hedefe çözülür ve açık toplam-bayt kapasitesine
sığar. Tam bayt alfabesi desteklenir; boş alanlar eksik gözlemlerden
ayrı kalır. Yerel tahsis başarısı ayrı bir yükümlülüktür.

`verification/external/lean/check_action_capture_export.py`, dondurulmuş,
yapılandırılmış kurucu ve yürütme gözlemlerini yeniden oynatır. Kurucu
kabulünü veya tam reddini, döndürülen her yakalama alanını, hedef
baytlarını veya eksik-veri reddini, dağıtılan bayt-değerli eylemi, elde
tutulan eylem-öncesi duyusal sorguyu ve gerçek alım baytlarını denetler.
Başarısızlık aşaması, bağlamı ve nedeni veri olarak korunur. Paylaşılan
JSON yükleyici, bir model izdüşümünün dışındaki meta veriler dahil
olmak üzere yinelenen anahtarları ve `NaN` ile `Infinity` gibi JSON dışı
sayısal sabitleri reddeder. Çözücü bilinmeyen alanları, belirsiz
sonuçları ve bu dışa aktarımın hiçbir kanıt sağlamadığı tahsis-edici
kapasitesi gözlemlerini reddeder.

Bu sonlu gözlemler yerel yakalama zamanlamasını, keyfi eylem türleri
için yasal eşitliği, gerçek yuva temizlemeyi, ardıl-koruması çağrılarını
veya fiziksel bağdaştırıcı sadakatini tesis etmez. Karşılık gelen genel
model yasaları bu uygulama yükümlülüklerine koşullu kalır. Ne tel (wire)
biçimi ne de yeniden oynatma, öngörüler üzerinde bir karar kuralını veya
olası sonuçların hatırlanan bir alt kümesi üzerinde normalleştirmeyi
tesis eder.

`verification/external/lean/check_joint_export.py`, ayrı bir birleşik
üretici dışa aktarımını kabul eder. Özgün ilklendiriciyi ve yürütme
raporunu, alıcı-ön-eki durumunu, çatal geçişini ve tam yeniden
oynatmayı yeniden hesaplar. Elde tutulan nominal tanım makbuzunu, özgün
aile/dizin/bakış tutarlılığını ve adayın bildirilen yetkisini koruyarak
tam Uniform veya Kraft ücret aritmetiğini denetler. Büyük yerel tam
sayılar kanonik ondalık gösterimlerini korur; asla kayan nokta veya
makine boyutlu bir dereceye yuvarlanmazlar. Yapısal kod sözcükleri ve
kabul-profili meta verileri açıkça korunur. Özgün birleşik şema, bir
program karşılıklılığı ileri sürmeden bu sözcükleri korur. Yapısal-tanık
şeması gerçek değişmez katalogları, sahipli adresleri, yerel olarak
çözülmüş adresleri ve her iki somutlaştırılmış programı içerir.
`VerumExternalReplay/StructuralNames.lean`, gama-uzunluğunu ve sabit
genişlikli çözme, kodlama ve somutlaştırmayı bağımsız olarak yeniden
hesaplar. Yeniden oynatma tam katalogları, işlenen kapsamlarını, seçilen
kökleri ve yakalanan kütüphaneleri denetler, ardından sonuçları edinilmiş
ilklendirici, güncelleme ve okuma programlarına bağlar. Aynı değişmez
katalogda çözmeden geçen adlar benzersiz yapısal adreslere sahiptir.
Bu denetimler numaralandırma-dizini karşılıklılığını, gramer
kardinalitesini, Kraft toplanabilirliğini, tam denetim-sayacı
maliyetlerini, istatistiksel kabulü veya kayan nokta ücret
değerlendirmesini kanıtlamaz. Taze bir güvenilir bildirim, önceki
kanıtlardan bağımsızlığın kanıtı değil yeni bir üretici öncülüdür.
CI ayrıca sıradan otomatik edinimden dondurulmuş bir yerel dışa
aktarımı yeniden oynatarak özgün ilklendiricisini, elde tutulan yetki
makbuzunu, alıcı geçmişini ve çatal/canlı/tam-yeniden-oynatma uyumunu
denetler. Uzun geçmişler, kanıt sınırlarını büyütmeden çekirdek
denetimli geçiş eşitliklerini bileştirir. Bu kanıt tanımlanan üreticiyi
ve dışa aktarılan gözlemleri kapsar; yapay kontroller tek başına yerel
karşılıklılığı tesis etmez ve birleşik okuma davranışı burada dışa
aktarılmaz.

`CompositionalFamily`, yönerge seçenekleri, işlenen seçimleri,
alt-program adları ve çıktı yazmaçlarından oluşan yinelemesiz sonlu bir
uzay için tam bir sayım kanıtlar. Bir dal her iki alt aileyi de içerir;
bir katlama (fold) tam gövde ailesini içerir. Sayımlar her adı tek tek
numaralandırmadan çarpımlar ve toplamlar kullanır. Bağımlılıklar üst
bildirimlerinden önce gelmelidir; yinelenen sahipler, eksik çocuklar ve
uyumsuz gövde genişlikleri reddedilir. Eklenen dal koşulu, bir alt aile
boş olduğunda bile yerel girdi-dizini genişliğine sığmalıdır. Ariteleri
izdüşürmeden önce genel bir denetlenmiş kurucu, benzersiz ilkel
kimliklerini, benzersiz hazır değerleri ve boş olmayan bir yönerge
seçenekleri kümesini doğrular. Belirtimi hem kabul hem de ret
koşullarını kanıtlar. Farklı ilkeller aynı ariteyi paylaşabilir;
yakalanan çağrılar gövdeleri eşit olduğunda bile yerel bildirim
sözleşmesiyle eşleşecek biçimde ayrı seçenekler olarak kalır.
`check_compositional_census.py`, bu bildirim sayımını ve Uniform
ücretli-bakış paydasını dondurulmuş bir yerel edinim dışa aktarımına
karşı denetler. Kaynak kodeği üreticinin ilkel kimliklerini ve tam
Bit/Sequence değerlerini korur ve yakalanan programların yapısını
doğrular. Diğer ilkel ve değer sözlükleri kendi kaynak-bağlı kodeklerini
gerektirir. Bu denetimler yakalanan programların başarıyla yürütüldüğünü
veya yerel numaralandırma dizinlerinden kod sözcüklerine eşlemeyi,
sözcük-kodek doğruluğunu, Branch/Fold VM yürütmesini, kaynak sınırlarını
ya da edinim kalitesini tesis etmez. Bunlar ayrı karşılıklılık kanıtları
gerektirir.

`DeclarationCoverage`, sabit ve doğrulanmış bir ilkel ve hazır değer
alfabesi üzerinde sonlu sözcüksel program ağaçlarının kapsandığını
kanıtlar. Gövde başına yönerge sayısı, iç içe geçme derinliği ve alt
girdi genişliği için ayrı sınırlar hesaplar. İyi biçimlendirilmiş her
ağaç, bu gereksinimleri karşılayan herhangi bir sınır altında katmanlı
bildirim ailesine aittir. Her iki dal gövdesi de paylaşılan alt
kataloglarından bağımsız olarak seçilir; katlamalar biriktirici
(accumulator) ve eleman bağlantı noktaları gerektirir. Üyelik denetimi
işlenen kapsamlarını, boş olmayan gövdeleri, seçilen çıktıları ve tam
alt genişlikleri korur ve sağlamlık teoremi bozuk ağaçları dışlar. Bu
teorem matematiksel bildirim şemasıyla ilgilidir. Yerel kurucu taşma
denetimleri, tutma ve tahsis sınırları, kütüphane-dizini yeniden
adlandırması ve somutlaştırması, imleç geçişleri ve zamanlayıcı
ilerlemesi ayrı karşılıklılık kanıtları gerektirir. Matematiksel
sınırları artırmak, sonlu bir makinenin ortaya çıkan bildirimi inşa
edebileceğini veya arayabileceğini kanıtlamaz.

Elde tutulan yerel yaşam döngüsü fikstürleri yabancı ve bayat işleme
retlerini, başarılı işlemeyi, elde tutulan ve geçerli okumaları, alıcı
kurulumunu ve yeniden oynatmasını, yapısal kurulum hatalarını ve
çatallar arasında tam adlandırmayı çalıştırır. Ayrıca gerçek çalışma
zamanı ret sınırı üzerinden kanonik bütçe tükenmesini ve edinilmiş iz
kapasitesini denetler. CI bu gözlemleri modele karşı yeniden oynatır
ve hatalı ret sınıflandırmalarını geri getiren mutasyonları reddeder.
Bu kabul tanımlanan dondurulmuş üreticiye aittir; sonraki kaynak
değişiklikleri yeni kanıt gerektirir ve ilişkisiz yerel gerileme
hataları ayrı kalır.

`verification/external/lean/check_physical_read_export.py`, ölçülen
fiziksel sınırlarda elde tutulan yerel okumaları ve işlemeleri yeniden
oynatır. Kronolojik sahibi ve kesiti, tam sorgu/güncelleme sonuçlarını ve
yürütme raporlarını, önceki olay bağlantı noktalarını, ad alanı
geçişlerini ve bitiş tablosu davranışını denetler. Varsayımsal sorgular
sorgu olarak denetlenir; fiziksel karşılıklılık ek olarak tam bağlantı
noktaları ve adı ölçülen önceki veya ardıl durumla eşleşen bir okuma
gerektirir. Külliyatın ham `Next` anahtarı ve edinilen geçiş-tablosu adı
ayrı olarak denetlenir. Çalışma zamanı zaten başka bir bölümü yeniden
başlatmış olsa bile bir `End` sonucunun tablo ardılı olmamalıdır.

CI, tam dondurulmuş ardıl ve bitiş gözlemlerini kayıpsız sıkıştırılmış
fikstürlerde saklar. Köken kayıtları özgün dışa aktarımı, kompakt JSON’ı,
üretici ikili dosyasını ve kaynak karma değerlerini tutar. Uzun iz
olguları tam olay listelerinden kanıtlanır, özel bir model anlık
görüntüsünde bir kez derlenir ve sınırlı iddia yığınları tarafından içe
aktarılır; üretilen her teorem aynı aksiyom denetimini alır.

`synarc-physical-observer-read-v2` şeması açık alt-ön-ek meta verileri
gerektirir. Geçerli denetleyici alt katları veya katman sözlüğü olmayan
gözlemlenmiş bir ilk katı kabul eder, katın var olduğunu ve temel girdi
dönemini kullandığını denetler ve her sorgu ile güncelleme girdisinin
ham gözlemine eşit olduğunu kanıtlar. Boş olmayan ön ekler ek izdüşüm
kanıtı gerektirir ve reddedilir. Eski şema bu yeni alanları kabul etmez
veya değerlerini çıkarsamaz. Dondurulmuş bir dışa aktarıma uygulanan her
şema düzeltmesi hem özgün hem de türetilmiş karma değerlerini kaydeder ve
her gözlemi korur.

Tanımlanan dondurulmuş üreticinin sonuç araması tam örnek kimliği,
dönem, zaman ve olay ile eşleşir ve birden çok eşleşen kaydı reddeder.
Bu, dışa aktarılan gözlemlerinin çekirdek yeniden oynatmasından ayrı
olarak sabitlenmiş üretici kaynağının bir denetimidir. Sonlu yeniden
oynatma özgün iş-bütçesi kabulünü, genel alt-ön-ek izdüşüm sadakatini,
keyfi dünya sadakatini veya emekli etmeyi tesis etmez. Sonraki üretici
değişiklikleri yeni bir dondurulmuş yeniden oynatma gerektirir; bu
gözlemleri geçmek ilişkisiz yerel gerileme testlerinin geçtiği anlamına
gelmez.

`VerumExternalReplay/ObserverRetirement.lean`, kısmi bir edinilmiş
gözlemcinin koşullu emekli edilmesini belirtir. Yalnızca geçerli örneğe
ve kesite sahip bir anlamsal tanımsızlık makbuzu başarısız gözlemciyi ve
ona bağımlı son ekini kaldırabilir. Hayatta kalan ön ek geçerli gözlemci
durumlarını korurken önceki sözlük ve dönem geri yüklenir. Makbuz
depolaması sınırlıdır ve yeniden denemeler paylaşılan, kesinlikle azalan
bir iş ödeneğini tüketir.

Emekli etme, kendisine sağlanan tam fiziksel kaydı korur. Bir eylemden
önce, önceki dil kalan bütçe içinde bunları hâlâ kabul ettiğinde seçimi
ve hazırlığı yeniden denemeyi destekler. Bir eylemden sonra, sağlanan
kayıt işlenmiş eylemi ve sonucu zaten içermelidir. Devamlılık yalnızca
özgün kesit geri yüklenen dönemde tam olarak izdüşürüldüğünde ve bir
sonraki değer hayatta kalan işlenmiş gözlemciler tarafından
tanımlandığında bir kenar oluşturur. Kaynak tükenmesi ve yabancı-kaynak
reddi anlamsal karşı örnek oluşturmaz. Bunlar koşullu model yasalarıdır:
sadık makbuzlar, atomik yerel geçişler, fiziksel kayıtlar ve gerçek iş
muhasebesi dondurulmuş uygulama kanıtı gerektirir. Tek başına model
kontrolleri bu karşılıklılığı tesis etmez.

`check_retirement_export.py`, `synarc-observer-retirement-v1` sınır
sözleşmesini denetler. Üreticisi canlı girişim girişini, ilk gösterim
değişiminden hemen önceki noktayı ve çıkışı bağımsız olarak anlık
görüntülemelidir. Bu nedenle işleme-öncesi anlık görüntüsü, hayatta kalan
alt gözlemcilere yapılan önceki tüm güncellemeleri içerir. Hem başarılı
makbuzlar hem de kaynak retleri bu gözlemlerle karşılaştırılır; bir
makbuz kendi önce/sonra kanıtını sağlayamaz. Denetleyici türlenmiş
`Undefined` sonucunu yeniden oynatır, gerçek örnek/durum kimlikleri ile
fiziksel bağlantı noktalarını karşılaştırır, geçerli ön eki ve işlenmiş
sonucu korur ve ağırlıklı yuva ücretleriyle tam yalnızca-eklemeli
günlüğü denetler. Daha sonraki bir ret öncesinde tüketilen iş tüketilmiş
kalır. Model mantıksal sürüm olarak günlük uzunluğunu kullanır; ayrı
karşılaştırmalar yerel kesit kimliğini denetler. Yerel kapsam BeforeAct,
AfterAct ve boş olmayan hayatta kalan ön ekler için ayrı olarak
bildirilir. CI, her iki eylem sınırını, kaynak retlerini ve ilerlemiş
bir hayatta kalan alt gözlemciyi kapsayan dondurulmuş bir yerel dışa
aktarım saklar. Özgün baytları, bağımsız işleme-öncesi kesitleri dahil
olmak üzere modele karşı yeniden oynatılır. Yapay mutasyonlar ret
davranışını denetler. Bu sonlu kanıt keyfi yürütmeler için doğruluğu
tesis etmez veya üreticinin anlık görüntü kancalarının incelenmesinin
yerini almaz.

`VerumExternalReplay/CommonDescriptionCost.lean`, sabit bir külliyat ve
kodlama yorumlaması için tam sıralama yasasını kanıtlar: tam açıklama
maliyetini en aza indirmek, ortak kodlama kazancından adayın kendi ad
ücretini çıkararak en büyütmeye eşdeğerdir. Seçilmeyen bağlam
maliyetleri yalnızca değişmediklerinde birbirini götürür; tanım kümesi
ve ad ücretleri ödenebilir kalır. Kanıt kayan nokta yeniden
ilişkilendirmesi değil, tam sıralı bir toplamsal grup kullanır. Doğru
logaritma değerlendirmesi, paylaşılan külliyat ve alfabe kimlikleri,
kabul kanıtı ve yerel puanlama karşılıklılığı ayrı yükümlülükler olarak
kalır.

`VerumExternalReplay/EnumerableMass.lean`, toplam kardinalitesini
gerektirmeden sayılabilir bir aile için tam tahsisi belirtir. Kalan-kütle
defteri her sonlu kısmi toplamı sınırlar; bağımsız olarak ödenen bakış
ağırlıkları `1 / ((j + 1) * (j + 2))`’dir. Program ve bakış kütlesini
birleştirmek bu sınırı korur. `L` uzunluğundaki bir ön ek adı için
tahsis edilen kütle tam olarak `1 / (2^L * (j + 1) * (j + 2))`’dir.
Geçersiz veya kullanılmayan sözcükler kütlelerini yeniden dağıtmaz ve
yinelenen ölçümler ayrı ücretli bakış adları gerektirir.

`VerumExternalReplay/ExactMass.lean` içindeki aritmetik model pozitif
tam sayı paydaları ve tam çapraz çarpım kullanır. Kodek bileşimi hem
çözülen değerleri hem de okunmamış son ekleri korur. Ayrı bir
numaralandırma tanığı her kod için kararlı bir dizin, tam çözme ve bütçe
büyüdükçe ona ulaşmak için sonlu birikimli iş sağlar. Tek başına pozitif
kütle adil zamanlamayı kanıtlamaz. Arayüz düzeyindeki çözücü yasası bir
öncüldür. [`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
içindeki somut yerel kanıt sertifikaları; sabit genişlikli alanlar,
reddedilen sıra sayısı delikleri, gama kesmeleri ve değere bağlı
devamlılık ağaçları dahil olmak üzere açık retli ikili ayrıştırma
ağaçları için son-ek koruyucu çözme ve ön-ek serbestliği türetir. Kraft
alt-olasılığını, harcanmamış tam gama kütlesini, birleştirilmiş sözcük
fiyatlarını ve ücretli-bakış sonlu toplamı ile kuyruğunu türetirler. Aynı
kanıt terimleri boş aksiyom listeleriyle Lean’de bağımsız olarak
denetlenir. Bunlar ek Verum kaynak-kanıtı taktikleri veya genel bir
Rust çevirisi değil, taşınabilir sertifikalardır.

Yayılan bir gama/işlem kodu (opcode) başlığı ve keyfi kalan kısım için
sertifikalar tam uzunluğun `1 + opcodeWidth + 2*high + restLength`
olduğunu kanıtlar. Zorunlu minimumu iyimser bir ikili (dyadic) fiyat
sınırı verir. Yayılan tam sözcük yine de adayın ücretini belirler; başlık
sınırı bu ücretin yerini alamaz.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py),
eksiksiz dondurulmuş yerel katalogları, kod sözcüklerini ve
somutlaştırılmış gövdeleri bağımsız bir yapısal ayrıştırıcıya karşı
yeniden oynatır. Sözcüksel Branch/Fold alt sırasını, özyinelemeli
ata/üye/arite alanlarını, keyfi okunmamış son ekleri ve tam fiyatları
denetler. Raporlar gerçek seçilen kontrolleri kullanılmayan katalog
girdilerinden ve birleşik aday makbuzlarını tek başına numaralandırılmış
bileşenlerden ayırır. Bir sahibi, alt sırayı, gövdeyi, sözcüğü,
özyinelemeli kenarı veya fiyatı değiştirmek reddedilir. Yerel iş
gözlemleri aritmetik ve ödenek tutarlılığı açısından denetlenir; bu genel
bir maliyet teoremi veya fiziksel işaretçi sahipliğinin kanıtı değildir.

Evrensel kod yasaları ile sonlu yerel gözlemler farklı kapsamlara
sahiptir. Rust kodeği ile modeli arasındaki genel karşılıklılık,
kapsamlı dolaşım, özyinelemeli VM yürütmesi, yerel açılış-sınırı
tümleştirmesi ve istatistiksel kalibrasyon ayrı yükümlülükler olarak
kalır. Ön ek protokolü elde tutulan sonlu-uniform adları yeniden
yorumlamaz.

[Sınıflandırılmış olay kütlesi](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean),
doğru sınıflandırılmış tamamlanmış sonuçların ayrık kümelerinden bir
hedef olasılığını sınırlar: alt uç nokta hedefi karşıladığı bilinen
kütledir; üst uç nokta ise hedefi karşılamadığı bilinen kütlenin
birden çıkarılmış halidir. Bilinmeyen, bozuk, ziyaret edilmemiş veya
sonlanmayan iş bu kütleleri yeniden normalleştirmeyi haklı çıkarmaz. Tam
rasyonel model, kalan kütle bütçesine sığan herhangi bir taşıyıcı-dışı
hedef tamamlanmasını kabul eder. Sınıflandırma kanıtı veya değişmemiş
eski ağırlıklarla taze benzersiz adlar eklemek aralığı daraltır. Başka
bir eylemin üst uç noktasının kesinlikle üzerinde olan bir alt uç nokta,
kesin bir tek-adımlı sıralama tesis eder.

[Kısmi STOP/BIT süreçleri](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean),
giden kütlesi en fazla bir olan nedensel ikili çekirdekler için
tamamlanmış-olay ağırlıkları sağlar. Kısmi bir seçiciye sahip dondurulmuş
bir KT bankası böyle bir çekirdektir: tanımsız seçimler kalan yolları
koşullandırmadan sıfır katkıda bulunur. Her sonlu kesit, ardından bir
son STOP gelen tam blokları numaralandırır, benzersiz adlara ve en fazla
bir toplam kütleye sahiptir ve kesit büyüdükçe tekdüze biçimde kütle
kazanır. Sabit pozitif blok genişliği düzleştirilmiş tel adlarını
birebir yapar. Bu ağırlıklar doğrudan sınıflandırılmış-olay yasalarını
besleyebilir. Yerel reddi veya sonlanmamayı tanımsız bir seçime
eşlemek, sadık ayrıştırma ve seçici saflığı hâlâ uygulama karşılıklılığı
gerektirir; teorem hemen hemen kesin sonlanmayı veya ıraksama için
yürütülebilir bir karar yordamını tesis etmez.

Bunlar yeniden kullanılabilir Lean model yasalarıdır. Tamamlanmış-olay
ağırlıkları, sadık ve saf sınıflandırma geri çağırımları ve öğrenilmiş
bir öngörü ile fiziksel dinamikler arasındaki karşılıklılık öncüller
olarak kalır. Ön ek arama sınırları tamamlanmış olay kütlesini
sağlayamaz. Sonsuz-ölçü anlambilimi ve yerel uygulama karşılıklılığı
ayrı kanıtlar gerektirir.

`VerumExternalReplay/CanonicalProduct.lean`, tam rasyonel bir çarpımın
çapraz sadeleştirmeden sonra ikinci bir normalleştirme geçişini ne zaman
atlayabileceğini kanıtlar. Her iki girdi de zaten aralarında asal pay ve
paydaya sahip olmalıdır; ortaya çıkan çift bu durumda tam olarak
normalleştirilmiş sıradan çarpıma eşit olur. Sıfır paylar desteklenir;
bölme ise pozitif bir bölen gerektirir. Bir biriktirici tarafından
taşınan kanonik bir tanık bu değişmezi çarpımlar boyunca korur. Ham
kesirler normalleştirme veya bir kanıt olmadan bu tanığı edinemez. Kesin
karşılaştırmalar tam sonuçlarını korur. Model ayrıca başlangıç işlenen
sıralaması ve birim hızlı yolu dahil tam Öklid kalan indirgemesinin
sonlanmasını ve doğruluğunu kanıtlar. Bu yasaları yerel bir aritmetik
yardımcısına uygulamak yine de kurucularını, değişim sınırlarını ve
başarısızlık davranışını denetlemeyi gerektirir; aritmetik teoremi tek
başına yürütme-süresi sınırı sağlamaz.

`VerumExternalReplay/AdditiveTraversal.lean`, bileşen maliyetlerinin
toplamına göre kapsamlı çarpım aramasını kanıtlar. Her maliyet katmanı
sonlu olmalı, yineleme içermemeli ve üyeliğini tam olarak
tanımlamalıdır. Kabul edilen her demet bu durumda tek bir kovaya ait
olur ve sonsuz destekler için bile sonlu bir ön ekte ulaşılır. Sonlu
destekler farklı boyutlara sahip olabilir veya boş olabilir. İkili
(dyadic) bir örnek sıra sayısı sıfırı tek başına tutar ve pozitif sıra
sayılarını `[2^(e-1), 2^e)` içinde gruplar; kırpma özgün bileşen
değerlerini korur. Dolaşım konumu mevcut bir adın veya olasılık
tahsisinin yerini tutmaz. Bunlar yerel yürütme süresi veya iş üzerindeki
sınırlar değil, numaralandırma güvenceleridir; sürdürülebilir bir uygulama
imlecini ve kökenini ayrı olarak korumalıdır.

`VerumExternalReplay/RectangularNames.lean`, sonlu dikdörtgen bir
çarpım hizmet sırasını değiştirdiğinde özgün adları korur. En büyük
bileşen koordinatı bir kabuk seçer; kırpılmış kutu boyutları ve açık bir
eşitlik bozma (tie) sırası özgün dereceyi tanımlar. İkili-arama çözme
ve sıralama geçerli tanım kümelerinde birbirinin tersidir ve farklı
geçerli demetler farklı adlara sahiptir. Aralık dışı adlar ve boş
çarpımlar reddedilir. Kanıtlar sınırsız doğal sayılar kullanır;
makine-sözcüğü uygulamaları ek olarak temsil edilebilir ara aritmetik
gerektirir. Bir hizmet sayacı özgün bir adın yerini alamaz ve bir
imlecin sonraki adı zaten elde tutulan bir somutlaştırıcıyı tanımlamaz.
Çalışma zamanı sahipliği ve duraklatma karşılıklılığı ayrı kanıt
gerektirir.

`VerumExternalReplay/ExactCardinality.lean`, tamamlanmış sonuçlar
değişmez sahip kimliğine göre belleğe (memoize) alındığında sonlu
yapısal sayımların korunduğunu kanıtlar. Azalan bir bağımlılık derecesi
döngüsüz bir bildirim çizgesi için benzersiz sayımı inşa eder. Yinelenen
referanslar yine de bağımsız seçim çarpanlarına katkıda bulunur: aynı
çocuğu iki kez kullanan bir dal, sayımının karesine katkıda bulunur. Eşit
sayımlar farklı sahipleri birbirinin yerine geçebilir yapmaz.

İşlenen havuzları girdileri, hazır değerleri ve önceki yazmaçları içerir.
Pozitif-ariteli bir seçeneği budamak, temsil edilen her konumda sıfır
işlenen havuzu gerektirir; sıfır-ariteli seçenekler tek boş işlenen
demetlerini korur. Boş alt diller bellek girişi olmadan sıfır döndürür.
Yayınlama yalnızca tamamlanmış bir sayımı açığa çıkarır ve yayınlamalar
üzerindeki tümevarım tamlığı korur. Özyineleme bağıntısı boş olmayan
her gövde için çıktı yazmacı seçimini içerir. Bunlar aritmetik ve
tamamlanma-düzeyi model yasalarıdır. Dondurulmuş yerel testler somut
sayım, yeniden kullanım ve ret davranışını denetler; evrensel bir yerel
numaralandırma birebir eşlemesini, sınırlı bigint gecikmesini veya tahsis
ilerlemesini tesis etmezler.

`check_dyadic_ownership_export.py`, dışa aktarılan sonlu ikili sahiplik
izdüşümünü özgün-ad ve toplamsal-dolaşım modellerine karşı denetler.
Verilen her seçimin elde tutulan bir sahibi vardır; bekleyen bir
numaralandırma adı verilen işten ayrıdır. Denetimler somutlaştırma
duraklatılmışken ilklendirici kimliğini korur, yükseltmeden önce
değerlendirilmiş iş gerektirir ve işi bilinmeyen kümeye aktarırken
bildirilen reddi korur. Sıfır-iş adımları ve kapasite genişletme dışa
aktarılan durumu korur. Biçim açıkça sürümlendirilmiştir ve ilintili-aile
yorumlamasına geri düşmez.

Daha zengin sahiplik biçimi ek olarak yükseltme boyunca ilklendirici
kimliğini, somutlaştırma sırasında tam arama ve kaynak kimliklerini ve
birlikte ücretli-bakış yetkisini, dizinini ve paydasını denetler.
Türlenmiş durma nedenleri iş kıtlığını değişmez bir dağıtım sınırından
ayırır; sürdürülebilirlik ayrıca elde tutulan yürütme durumuna da
bağlıdır. Açıkça reddedilen yeniden deneme işlemleri elde tutulan durumu
korur. Kapasite genişletmeleri mevcut sınır ile istenen hibenin
maksimumunu alır, dolayısıyla daha küçük bir hibe etkisiz işlemdir
(no-op). Park edilmiş bir sahip ve ret bozulmadan kalmalı veya birlikte
bilinmeyen kümeye aktarılmalıdır; tamamlanmış bir aday daha önceki bir
somutlaştırıcıya geri dönemez. Eksik zorunlu alanlar daha eski bir
yorumlamayı seçmek yerine denetimi reddeder. Opak tanılama metni VM
anlambilimi olarak kullanılmaz.

Köken yetkili biçim ayrıca somutlaştırma, aday yükseltme ve üye kaydı
boyunca tam gramer sahibini ve kaynak yetkisini korur. Elde tutulan bir
gramer tek bir değişmez yetkiye eşlenir; farklı gramerler bir yetkiyi
paylaşabilir. Kaynak ve köken yetkileri tek bir kimlik ad alanı
kullanırken gramer, arama, ilklendirici ve ücretli-bakış kimlikleri
ayrı kalır. Köken ilklendirmeden önce var olmalıdır ve bir kez elde
tutulduktan sonra kaybolamaz. Eksik alanlar daha eski bir biçimi seçmez.

Bu bağlamalar yetki kimlikleriyle ilgilidir. Tam köken-nesnesi kimliği
ve bunun yürütülebilir tanımla bağlantısı, bakış tahsis/ödeme olayları
ve özel çağrı makbuzları ayrı yükümlülükler olarak kalır. Dondurulmuş
bir yerel testi yürütmek ve dışa aktarılan izdüşümünü denetlemek, her
çalışma zamanı yürütmesi için doğruluğu tesis etmez.

`VerumExternalReplay/AcquisitionScheduling.lean`, bildirim adreslerini,
ücretli açılışları ve hizmet sıralarını ayırır. Köşegen numaralandırması
her sonlu pozitif derinliğe ve kanıt turuna ulaşır. Kuyruğun kararlı
sahipli girişim kimliklerine izdüşümünde, yeni gelenler ve bitmemiş
girişimler kuyruğa girdiğinde `k` öncülü olan bir girdi `k + 1` hizmet
sırası içinde seçilir. Yalnızca açma işlemi ücretli bir bakış tüketir;
kaynak nedeniyle ertelenmiş açılmamış bir kaynak sonunda açıldığında
geçerli bakışı alır. Kaynak reddi olumsuz bir anlamsal değerlendirme
sağlamaz.

Sabit bir kaynak turu, depolama konumları değişse bile nominal sahip
kimliklerini korur. Zamanlanmış her sahip hâlâ kullanılabilir
durumdayken seçim tam olarak dondurulmuş kadro ön ekini döndürür; yeni
gelenler bir sonraki turu bekler. Bir sahibi kaybetmek, onu ikame etmek
veya atlamak yerine seçimi reddeder.

Kalıcı arama, kesintisiz bir sınırı (frontier) bir yeniden ziyaret
imleciyle dönüşümlü olarak çalıştırır. Profil sürümleri o sırayı veya
sınırı sıfırlamadan yeniden ziyaret imlecini değiştirir. Başarılı
ardılı derecesini bir artıran bir imleç için, sürümler ve askıya almalar
araya serpiştirilmiş olsa bile `n` tamamlanmış bildirim sınır derecesini
en az `floor(n / 2)` kadar ilerletir. Bir bildirim adresi ve ardılı elde
tutulduğunda sayılır: açma işlemi sonrasında işi tükenebilir. Mevcut bir
adresi yeniden denemek, reddedilen bir ardıl ve sıradan bir hizmet
yoklaması yeni bildirim olarak sayılmaz.

Bir yeniden ziyaret imleci kullanılabilir olduğunda sayım tamdır: bir
sınır sırasıyla başlamak `ceil(n / 2)` sınır ilerlemesi verirken, bir
yeniden ziyaret sırasıyla başlamak `floor(n / 2)` verir. Sürümler
aşamayı korur; askıya almalar tüm durumu korur. Kullanılabilirlik öncülü
önemlidir: yeniden ziyaret imleci olmadan yedek davranış her iki sırada
da sınırı ilerletebilir. Bunlar çağrılar veya yürütme süresi üzerindeki
sınırlar değil, tamamlanmış bildirim sayımlarıdır.

Bu sınırları uygulamak elde tutulan sahipliği, uyumlu alım profillerini,
dönen geri çağırımları, yakalama ve yönlendirmeden sonra kullanılabilir
işi ve yeterli atomik işi veya gerçek VM devamlılıklarını gerektirir.
Zamanlama izdüşümü bu kaynakların kullanılabilir olacağını veya
arşivlenen devamlılık yüklerinin bozulmadan kalacağını kanıtlamaz. Bir
bildirimin alımını bitirmek ayrıca gerçek gelen gözlemleri gerektirir;
tek başına CPU adaleti toplamayı tamamlayamaz. Sınır ne edinim hızını,
ne sabit bellekte sonsuz tutmayı ne de yerel zamanlayıcı uyumluluğunu
tesis eder. `check_acquisition_scheduling.py`, kanıtları denetler ve
sahip ikamesi, sınır sıfırlamaları, kaynak retleri, fiyatlar ve depolama
hakkındaki değiştirilmiş iddiaları reddeder.

`VerumExternalReplay/FiniteDecoder.lean`, sonlu etiketli bir kohort
üzerindeki sabit bir gösterim için deneysel bir sınır kanıtlar.
`n[z,y]`, `z` gösterim değerine ve `y` etiketine sahip gözlemleri
sayıyorsa, bu gösterimin hiçbir belirlenimci çözücüsü `sum_z max_y n[z,y]`
sayısından fazla gözlemi doğru etiketleyemez. Her lifte yapıcı olarak
seçilen bir çoğunluk etiketi bu sınıra ulaşır. Gözlemleri ayırt etmek
için kullanılan herhangi bir çözücü durumu veya geçmişi gösterime dahil
edilmelidir. Yinelenen gözlemler çokluklarını korur; tek bir lifteki
çelişen etiketler, ham girdinin kendisi elde tutulmuş olsa bile kusursuz
çözmeyi engeller.

Kaba gösterim daha ince bir gösterim üzerinden çarpanlarına ayrılıyorsa,
her kaba çözücü daha ince gösterime yükseltilebilir, dolayısıyla elde
edilebilir en iyi sayımı azalamaz. Bu, bir öğrenicinin bunları edinip
edinmeyeceğini veya kullanıp kullanmayacağını değil, mevcut ayrımları
tanımlar. Kanıt, kohortun gerçek eşitlik sınıflarının ve sonlu etiket
tanım kümesinin sadık bir kodlamasını gerektirir. Ne yerel bir
çıkarıcıyı sertifikalandırır ne de eğitim doğruluğunu yeni gözlemlere
geneller. `test_finite_decoder.py` yapıcı kanıt çizgesini denetler ve
yinelemeleri atan, iyileştirmeyi tersine çeviren veya kohorta özgü bir
sonucu görülmemiş verilere aktaran sınırları reddeder.

`VerumExternalReplay/CategoricalPrediction.lean`, tam sonlu alfabeli
Dirichlet yarım-sayım öngörüsünü kanıtlar: `c` sayımına sahip bir
etiketin olasılığı `(2*c + 1) / (2*total + K)`’dır; burada `K` sabit
alfabe boyutudur. Her gözlem sayımı artırılmadan önce puanlanır.
Bilinmeyen etiketler reddedilir. Kanıtlar pozitif yol olasılıklarını,
her sonlu gelecek ağacı üzerinde normalleştirmeyi, her bağlam için
bağımsız sayımları ve bir sonraki bağlam önceki gözlemlerden
seçildiğinde normalleştirmeyi tesis eder. Dışarıda tutulan (held-out) bir
son ek sağlanan eğitim sayımlarından başlar; örnekleri bileştirmek
öngörücüyü sıfırlamadan her çarpanı ve sayımı korur.

`VerumExternalReplay/CommonWindow.lean`, betimleyici yeniden
değerlendirmeyi kabulden ayırır. Her ortak bağlam içinde her iki
bölümleme de gözlemlenen pencerede bulunmayan sonuçlar dahil aynı
bildirilen alfabeyi kullanır. Hücre kümeleri, elde tutulan sayımları ve
seçicileri farklılık gösterebilir. Bağlam seçimi bir sonraki sonuçtan
önceki ön eki kullanır. Model, her iki bölümlemenin de tam olarak aynı
sonlu sözcükleri kabul ettiğini ve her dağılımın bu tam sözcük uzayı
üzerinde bire toplandığını kanıtlar. Bilinmeyen etiketler reddedilir;
destek puanlanan sonuçlardan büyütülmez. Bildirimi alımdan önce
sabitlemek bir kaynak yükümlülüğü olarak kalır.

`q_old`, `q_new` alt olasılıkları ve paylaşılan bir pozitif `p`
referansı için `(q_new / p) / (q_old / p)` oranı `q_new / q_old`’a
eşittir. Eski çocuk da pozitif olasılığa sahip olmalıdır. Karşılaştırma
özgün ad ve ücretli-bakış kütlelerini korur: ağırlıklı oranı
`(q_new * mass_new) / (q_old * mass_old)`’dur. Eşdeğer sadeleştirilmemiş
kesirler kabul edilir. Modelin yükümlülük denetleyicisi aynı elde tutulan
pencere kimliğini, sıralı desteği ve referans değerini gerektirir; ayrı
sahipli pencerelerdeki eşit satırlar bu kimlik gereksinimini karşılamaz.
Yerel işaretçi eşitliği, diğer özellikleri tesis etmek için değişmez
inşaya dayanır. Bu yasalar ne yabancı bir uygulamayı yeniden oynatır ne
de istatistiksel bir kabul güvencesi tesis eder. Betimleyici bir
değiştirme puanı taze kanıt veya kurulum yetkisi yaratamaz.

`check_common_window_export.py`, dışa aktarılan yerel okumalardan ve
ortak bildirilen destekten ebeveyn ve her iki çocuk KT olasılıklarını
yeniden oynatır. Dışa aktarılan sıkıştırma oranlarını ve paylaşılan
referansın sadeleşmesini denetler. Her bağlam, gözlemlenmemiş etiketler
dahil kendi alfabesini korur. Özgün fiyat alanları bildirilen ad ve
bakış çarpanlarıyla uyuşmalıdır; tek kullanımlık bir tahsis ücretli bir
bakış icat etmez.

Bu yeniden oynatma, okumaları ve paylaşılan-sahip gözlemini girdi olarak
alır. Program hata ayıklama açıklamaları ve sorgu meta verileri VM
yürütmesini veya nedensel erişimi kanıtlamaz. Dışa aktarım yerel
fiyat-ağırlıklı karşılaştırma aşamasını açığa çıkarmaz, dolayısıyla
bunun karşılıklılığı ayrı bir yükümlülük olarak kalır. Eşleşen puanlar
ne desteğin sonuçlardan önce bildirildiğini tesis eder ne de
istatistiksel kabule yetki verir.

`VerumExternalReplay/CausalCoding.lean`, olasılıkları her bit
gözlemlenmeden önce elde tutulan duruma bağlı olan bir ikili öngörü
çekirdeği sağlar. Tam sonlu sözcük uzayı her başlangıç durumundan
normalleştirilir. Devamlılık puanlaması eğitilmiş durumu ve her
olasılık çarpanını korur. Gövdeden önce sabitlenen bir artık (residual)
XOR maskesi uzunluğunu korur ve maske gövdeden kısa veya uzun olduğunda
dahil bu uzayı permüte eder. Maskeyi veya başlangıç durumunu puanlanan
gövdeden seçmek bu sözleşmeyi sağlamaz.

`VerumExternalReplay/BinaryPrediction.lean`, mevcut kategorik
yarım-sayım öngörücüsünü kullanarak bu çekirdeği somutlaştırır.
Karşılıklılık teoremi hem tam yol olabilirliğini hem de son elde tutulan
sayımları kategorik puanlama ile özdeşleştirir. Her sonlu bit gövdesi
pozitif kütleye sahiptir. Tam kesir kütüphanesi ayrıca bir olabilirlik
oranında ortak bir pozitif çarpanın sadeleşmesini kanıtlar, böylece
özdeş uzunluk çarpanları oranı değiştirmeden her iki puandan da
sadeleştirilebilir.

`VerumExternalReplay/KTMerge.lean`, ayrı ayrı ilklendirilmiş iki ikili
sözcüğü aynı tam KT öngörücüsü altında birleştirmeleriyle karşılaştırır.
On altı sıfırdan oluşan iki sözcük için birleştirme oranı
`315208830571481 / 62142696120150 > 3`’tür; on altı sıfır ve ardından
on altı bir için `1 / 601080390 < 1`’dir. Sabit bir `1/3` adlandırma
ağırlığı bu nedenle ilk satın almaya izin verir ve ikincisini reddeder.
Fiyatta eşitlik hiçbir kazanç vermez. Her iki sözcük çifti de aynı adil
IID kaynağı altında pozitif olasılığa sahiptir, dolayısıyla paylaşılan
bir kaynak yasası eşleşen örnek sayılarını veya kârlı bir birleşmeyi
zorunlu kılmaz.

Bunlar çok terimli çarpanlara sahip sayım-olayı olasılıkları değil,
sıralı-sözcük olasılıklarıdır. Kanıtlar kesirleri ardışık puanlamayla
özdeşleştirir; asimptotik bir yaklaşımdan evrensel bir satın alma
zamanı, ikili öğrenme imkansızlığı, uyarlanabilir seçim güvencesi veya
kaynak-bağımsız sonlu pişmanlık çıkarmazlar. Lean aksiyom denetimi
yalnızca miras alınan önermesel dışsallık ve bölüm sağlamlığı
bağımlılıklarına izin verir. İlgili tam sayı eşitsizliklerini Verum’un
teorem taktikleriyle denetlemek ayrı bir denetimdir: taktik çözümleme
meta verisi yerel olarak yeniden oynatılabilir bir çekirdek sertifikası
değildir.

`VerumExternalReplay/PositionPrediction.lean`, tam anahtarlarla seçilen
bağımsız sayaç hücrelerini modeller. Konum çizelgesi birebir olduğunda,
bir gövdeyi dondurulmuş sayaçlara karşı puanlamanın artımlı puanlamayla
uyuştuğunu kanıtlar. Bu koşul önemlidir: gövde içinde bir hücreyi
yeniden kullanmak sonraki olasılıkları değiştirir. Artık öngörücü
anahtarı olarak tam bağlam baytlarını ve bit konumunu kullanır; ham
referans yalnızca bit konumunu kullanır.

`VerumExternalReplay/ResidualPrediction.lean`, tamamlanmış bayt
satırlarını en az anlamlı bit sırasıyla yeniden oynatarak hem sayaç
bankalarını hem de tam oranı eğitim, yeni değerlendirme ve canlı
devamlılık boyunca korur. Sıkı yerel dışa aktarım bağdaştırıcısı, tahsis
edilen tüm anahtarlar ve sayımlar dahil sağlanan her sınırı denetler ve
tüm akışı tüketir. Ara geçiş tanıkları güvenilmeyen hesaplama
ipuçlarıdır: Lean, tam-akış teoreminde yeniden kullanmadan önce her
geçişi kanıtlar. Denetleyici teorem aksiyomlarını denetler ve dışa
aktarım, model ve üretici kimliklerini değişmez bir yeniden oynatma
anlık görüntüsüne bağlar.

Bu, sağlanan tamamlanmış-satır kanıtı için karşılıklılığı tesis eder.
Yerel VM yürütmesini, gözlem-öncesi fiziksel nedenselliği, kısmi işlem
davranışını, taşma retlerini veya istatistiksel durdurma güvencelerini
kanıtlamaz. Bunlar kendi uygulama kanıtlarını ve açık varsayımlarını
gerektirir.

`VerumExternalReplay/FiniteWire.lean`, bu çekirdeği uygun bir uzunluk
yasasıyla birleştirir. Yasa her sonlu kesitte kütleyi korur ve kalan
kütlenin her pozitif rasyonel toleranstan daha küçük hale geldiğini
kanıtlar. Tek başına koruma yetersizdir: bir dağılım sonsuz gövdeler
üzerinde pozitif kütle bırakabilir. Somut geometrik yasa `n` uzunluğuna
`2^-(n+1)` kütlesini atar ve kuyruğunun yok olduğunu kanıtlar. Sabit bir
birim genişliği bit veya bayt uzunluklarını destekler; puanlama uzunluğu
tam gövdeden türetir ve eksik birimleri reddeder.

`VerumExternalReplay/AdaptiveLength.lean`, bu uygun yasayı tamamlanmış
bayt uzunluklarının paylaşılan bir histogramıyla genişletir. `C(n)`
sayımı ve `N = sum C(n)` toplamıyla bir sonraki uzunluk
`(C(n) + 2^-(n+1)) / (N+1)` olasılığına sahiptir. `m` baytlık bir ön ek
kapsayıcı kuyruğu `(sum(n >= m) C(n) + 2^-m) / (N+1)` kullanır. Kanıtlar
tam korumayı, yok olan bir kuyruğu, görülmemiş uzunluklar için pozitif
desteği ve boş satırlar dahil tamamlanmış satır başına bir sayım
artışını tesis eder. Bu pozitif çarpanı aday ve referans arasında
paylaşmak olabilirlik oranlarını tam olarak korur; yine de mutlak
olasılıklarını değiştirir.

`VerumExternalReplay/AdaptiveResidual.lean`, öğrenilmiş uzunluk bankasını
elde tutulan konumsal öngörücülerle bileştirir. Ön ek bölümlemesi geçerli
bayt uzunluğunda durmayı ve tüm 256 olası sonraki baytı içerir. Bu, son
uzunluklar boyunca ortak bir nedensel çekirdek, elde tutulan durum ve
sabit maske gerektirir; her uzunlukta ayrı ayrı normalleştirme yapmak
bu tutarlılığı ima etmez. Tamamlanmış-satır bağdaştırıcısı öğrenilmiş
histogramı sağlanan her sınıra karşı denetler. Ayrı yerel sorgu ve sınır
bağdaştırıcıları tam aday ve referans olasılıklarını, elde tutulan
öngörüleri, özel kısmi-satır bankalarını ve gözlemlenen ret ile yayınlama
sonuçlarını dondurulmuş kayıtlara karşı denetler. Yinelenen geçmişler
çekirdek-denetimli geçiş kanıtlarını yeniden kullanır; sağlanan her
öngörü ve sorgu yine de kendi denetlenmiş iddiasına sahiptir. Bu sonlu
yeniden oynatmalar her yerel yürütmeyi, tahsis edici hatasını, taşma
yolunu veya fiziksel örnekleme olayını kanıtlamaz.

`VerumExternalReplay/AtomicPublication.lean`, hem bir gözlemci sürümüne
hem de değişmez bir öğrenilmiş bankaya sahip bir yayınlamayı modeller.
Kabul, tam okuma kesitini ve önceki banka kimliklerini gerektirir.
Denetlenmiş bir güncelleme ayrıca hazırlanmış geçişinin o okumaya ait
olduğunu da kanıtlar; bu özel-kurucu değişmezi alttaki gözlemci
işlemesini haklı çıkarır. Yabancı ve bayat retler her iki yayınlanan
bileşeni de korur ve aynı güncellemeyi döndürür. Bu nedenle bir kardeşe
reddedilen aktarım, güncellemenin yetkisini özgün sahibinde korur.

`VerumExternalReplay/PredictiveReplay.lean`, olay-öncesi okumaları, VM
güncellemelerini ve tam-hedef öğrenmesini bileştirir. Elde tutulan bir
kuyruğu parçalar halinde yeniden oynatmak, onu bir bütün olarak yeniden
oynatmakla aynı sonucu verir. Tamamlanan her satır, boş bir hedef dahil
olmak üzere bir örnek ve bir uzunluk gözlemi ekler. Bu nedenle yalnızca
VM’yi ilerletmek boş olmayan bir kuyruk için tutarlı öğrenilmiş sınırı
üretemez. `VerumExternalReplay/ResidualContinuation.lean`, artımlı bit
puanlamasını bu tam-satır işlemine bağlar. Ayrı bir satır-sonu adımı
örneği, bit toplamını ve uzunluk gözlemini yayınlar; son biti işlemek
yeterli değildir. Reddedilen atomik puanlama adımları tüm özel imleci
korur ve keyfi duraklatmalar satırı iki kez saymadan tamamlanmış sonucu
korur.

`verification/external/lean/check_predictive_transactions.py`, bu
yasaları eksiksiz bir dondurulmuş yerel olay akışına bağlar. Elde
tutulan kesit, girdi, puan ve model kimliklerini denetler; dışa aktarılan
okuma ve güncelleme programlarını değerlendirir; ve gözlemlenen her
kısmi puanlayıcı durumunu artımlı modelin denetlenmiş bir ön ekiyle
karşılaştırır. İşleme kabulü gerçek kesit ve puan kimliklerinden
türetilir. Retler her iki yayınlanan bileşeni de korumalı ve aynı
güncellemeyi döndürmelidir. Taze sürüm, puan ve model kimlikleri,
yükleri uyuştuğunda bile daha önce elde tutulan tahsisleri yeniden
kullanamaz. Dondurulmuş öngörüler sonraki işlemeler boyunca özgün model
sayımlarını korur. Paylaşılan ön ek kanıtları yeniden kullanımdan önce
denetlenir ve sağlanan her gözlem kendi yükümlülüğünü korur.

Başlangıç puan sınırları ve açıkça bildirilen geri çağırım kodlamaları bu
işlem yeniden oynatması için girdi öncülleridir. Bir VM hazırlık çağrısı
daha sonraki bir kaynak reddinden önce ilerleme kazanabilir; değişmemiş-imleç
yasası reddedilen bir atomik puanlama adımına uygulanır. İç VM
çerçeveleri ve yerel hata sınıflandırmaları ayrı devamlılık kanıtı
gerektirir. Bu sonlu gözlemler evrensel yerel taşma, tahsis edici,
zehirlenme veya fiziksel-nedensellik davranışını tesis etmez.

İfade gücü sahiplik, normalleştirme ve başarılı yeniden oynatmadan ayrı
bir yükümlülüktür. `AcquiredBytes`, işlemleri mevcut bayt-dizgesi
yapraklarını koruyan bir edinilmiş-gözlemci ilkel dilini modeller.
Başarılı bir çıktı yalnızca girdilerinden, elde tutulan geçmişinden
veya sonlu program hazır değerlerinden gelen bayt dizgelerini
içerebilir. Baytları dizinlemek bir sayı üretir; eşleme, seçme ve
duyusal çıkarım yeni bir bayt dizgesi inşa etmez. Kanıt bu değişmezi
mevcut türlenmiş-program anlambilimi ve iç içe çağrılı sonlu kod
üzerinden yükseltir. Tam bir `(Bytes context, Bytes mask)` çözücüsü
aynı kısıtı korur.

Model ayırt edici bir girdiye-bağlı dönüşüm kanıtlar: bir girdiye bir
bayt eklemek, herhangi bir sabit eski program tarafından her sonlu girdi
için uygulanamaz. Genel argüman sonlu hazır değerlerini hesaba katar;
hazır-değersiz durumun zaten bir baytlık bir karşı örneği vardır.
Sınırsız-girdi sonucu yerel bir makinenin sınırsız kaynaklara sahip
olduğunu varsaymaz. Sabitlenmiş Rust kaynağının ilkel modelle gözden
geçirilmiş bir karşılıklılığı vardır; bu gözden geçirme Rust
anlambiliminin makine denetimli bir çevirisi değildir.

`ProgramProperties` genel bir genişletme sözleşmesi sağlar: gömülü eski
programlar tam kısmi anlambilimlerini korumalıdır; kesin ek ifade gücü
ise hiçbir eski programın gerçekleştiremeyeceği bir davranış gerektirir.
Genel dizi kurucuları bu sözleşmeyi bir model örneği olarak somutlaştırır.
Bu, söz konusu kurucuların tek başına evrensellik sağladığı iddiası
değildir. Yapısal yineleme, elde tutulan devamlılıklar, diğer
mimarilerin anlamsal benzetimi, edinim ve hesaplama maliyeti daha ileri
kanıtlar gerektirir. Keyfi dış çözücü geri çağırımları ve tam VM,
bayt-koruyucu ilkel modelin dışındadır.

`ConditionalExpressiveness`, normalleştirilmiş bir olasılık modelini
ifade edebildiği bağımlılık sınıfından ayırır. Model, bağlam, maske ve
uzunluk sabitken bağımsız konumsal çarpanlar
`P(00) × P(11) = P(01) × P(10)` özdeşliğine uyar. Ortak uzunluk ve
kalan-bit çarpanları bu özdeşliği korur. Köşegen olasılıkları `3/8` ve
köşegen-dışı olasılıkları `1/8` olan kesinlikle pozitif yasa,
normalleştirilmiş olmasına rağmen bunu ihlal eder. Bu, sıfır-kütle
düzeltme sorunundan ziyade bir bağımsızlık sınırını yalıtır.

Mevcut nedensel-çekirdek modeli hedef ön ekini koruyabilir ve bu ilintili
yasayı gerçekleştirir. Konumsal modeller tam olarak gömülür ve genel bir
taşıma teoremi hem olasılık uyumunu hem de gelecekteki durum geçişlerinin
korunmasını gerektirir. Bunlar anlamsal ifade gücü sonuçlarıdır. Edinim,
hesaplama verimliliği veya yerel uygulama karşılıklılığı kanıtlamazlar
ve karışımlar veya diğer model aileleri üzerine böyle bir sınırlama
getirmezler. Yerel konumsal modelin normalleştirme ve sahiplik kanıtları
geçerliliğini korur.

`check_expressiveness_export.py`, dondurulmuş yerel ayırt edici
tanıkları denetler. Tam eğitim satırlarını, öngörüleri, tam nokta
kütlelerini ve bildirilen koşullandırma olayını yeniden oynatır. Ayrıca
eski bir olay-öncesi güncelleme programını karşıt sonuç sıraları
üzerinde değerlendirir; ortaya çıkan VM değerlerini, tam öğrenilmiş
bankaları, döndürülen hedef baytlarını ve gözlemlenen nominal kimlikleri
karşılaştırır. Yeniden oynatma sonuca-bağlı sözleşmeye tam gömmeyi
kullanır. Kaydedilen kaynak, ikili dosya ve günlük kimlikleri sağlanan
verileri bağlar; sıkı kontroller değiştirilmiş programları, sahipliği ve
olasılıkları reddeder. Bunlar daha yeni nedensel yaşam döngüsünün bir
yeniden oynatması veya keyfi yerel yürütmenin bir kanıtı değil, açık bir
tohum-banka ve geri çağırım öncülüne sahip sonlu gözlemlerdir.

`FrozenTraining`, bir öngörü tarafından elde tutulan parametreleri
evrilen nedensel yolundan ve bekleyen eğitim deltasından ayırır. Yol
önceki hedef bitlerine bağlı olabilir; puanlama her zaman özgün
parametre bankasını okur. Aynı istatistiksel hücreye yapılan yinelenen
ziyaretler tam çokluklarını biriktirir. Tam satır bu deltayı bir kez
yayınlar. Parçalama ve reddedilen puanlama adımları nihai sonucu korur
ve kısmi bir satır tamamlanmış bir banka döndüremez.

Bu ayrım anahtarlar takma ad (alias) oluşturduğunda önemlidir. Boş bir
ikili KT hücresiyle başlandığında, iki sıfır bitin dondurulmuş
olabilirliği `1/4`’tür. Bunun yerine bitler arasında o hücreyi
güncellemek `3/8` üretir: farklı bir öngörü sözleşmesi. Genel model
farklı anahtarlar gerektirmeden bildirilen dondurulmuş öngörüyle
eşitliği kanıtlar ve sonlu-gövde normalleştirme teoremini korur.

`StoppedProcess`, nedensel öngörüyü her sınırda bir STOP seçimiyle tam
bloklara genişletir. Bir nokta olasılığı son STOP’unu içerir; bir ön ek
silindiri bunu atlar. Olası devamlılıkların her sonlu kesiti, kalan
kuyruğuyla birlikte o aynı silindire eşittir. Puanlama arayüzü kısmi
veya aşırı boyutlu blokları reddeder. Düzgün (uniform) bir devamlılık
sınırı, sonsuz çıktılar üzerinde hiçbir kütlenin kalmadığını kanıtlayarak
her pozitif hata toleransı için geometrik bir kuyruk ve açık bir sonlu
kesim noktası sağlar. Tek tek ön eklerdeki pozitif durma olasılıkları
tek başına bu güvenceyi sağlamaz.

`ContextualStop`, bu modeli ayrı STOP ve BIT KT hücreleriyle
somutlaştırır. Toplam bir seçici, karar türünü ve en yeniden en eskiye
doğru zaten açığa çıkmış ham bitleri alır. Bir bağlam ve isteğe bağlı
sonuç ters çevirme seçer; puanlama satır boyunca dondurulmuş bir
bankayı okur. Kanonik eğitim sonuçları ters çevirmeyi ve son STOP dahil
yinelenen her hücre ziyaretini korur. Her dondurulmuş STOP sayımı en
fazla `C` ise, her iki sonucun da ön ekler boyunca düzgün biçimde en az
`1 / (4*C + 2)` olasılığı vardır. Bu, farklı bağlam anahtarları
gerektirmeden uygun sonlanmayı tesis eder. Yerel sabit genişlikli
sayımlar toplamları iki katına çıkarılmadan önce daha geniş aritmetik
gerektirir.

Bunlar tam model yasalarıdır. Karşılıklılık yine de gerçek seçicinin,
tel bit sırasının, sayaç aritmetiğinin, elde tutulan duraklatmaların
ve tam-satır yayınlamasının bunlarla eşleşmesini gerektirir. Tanımsız
bir seçici bir rettir ve kaynak tükenmesi bekleyen işi korur; hiçbiri
sıfır olasılıklı bir sonuç olarak yeniden yorumlanamaz. Yerel konumsal
model ayrı ve desteklenen bir sözleşme olarak kalır.

Dondurulmuş bağlamsal dışa aktarım bağdaştırıcısı, bildirilen seçici
fikstürü için sağlanan her yerel girişimi denetler: ham ön ek sırası,
seçilen bağlam ve ters çevirme, iş retleri, dondurulmuş ve hazırlanmış
bankalar, tam nokta ve referans olasılıkları ve ayrı tamamlanmış-satır
yayınlama adımı. Seyrek-banka karşılaştırması hem sağlanan hem de
beklenen anahtarları kapsar; denetlenmiş bir destek karşılaştırması her
anahtarda sayım uyumunu kanıtlar. Yinelenen ziyaretler tam çokluklarını
korur. `verification/external/lean/check_contextual_rows_export.py`,
yeniden oynatmayı dondurulmuş kaynak ve yapıt kimliklerine bağlar. Bu
sonlu izdüşüm denetimi keyfi edinilmiş-seçici bütünlüğünü, yerel
Branch/Fold iyileştirmesini, tahsis edici davranışını veya işaretçi
sahipliğini tesis etmez.

`PartialPrediction`, kısmi seçiciler için ayrı bir sözleşme sağlar.
Çözümlenen her karar normalleştirilmiş bir ağırlık çiftine sahiptir;
reddedilen ve bekleyen seçimler açık sonuçları ve gelen kütlelerini
korur. Başarılı tam bir iz, tam olarak çözümlenen çarpanlarının
çarpımına sahiptir. Her sonlu kesit toplam kütleyi tamamlanmış,
reddedilmiş ve bekleyen yapraklar arasında korurken, tamamlanan kısım en
fazla birdir. Her başarılı sonlu iz yeterince derin tüm kesitlerde
görünür, dolayısıyla sınır zor başarıları dışarıda bırakmaz.

Bu nedenle tanımlı bir ön ek çarpımı, başarılı sonlu devamlılıkların
kütlesini sınırlar. Eşitlik ek bütünlük ve yok-olan-kuyruk kanıtları
gerektirir. Tanımsız seçim türlenmiş bir ret olarak kalır, kaynak
duraklatmaları beklemede kalır ve kanıt ufkunu tüketmek çözümlenmemiş
kütleyi korur. Kısmi STOP/BIT arayüzü aynı blok protokolünü kullanır ve
özel bir durum olarak toplam durdurulmuş modeli kabul eder. Yerel
karşılıklılık ve seçici bütünlüğü yine de kendi kanıtlarını gerektirir.

`OutcomeTransitions`, canlı yürütmeye ve geçmiş yeniden oynatmasına tek
bir tamamlanmış-satır sözleşmesi verir. Öngörü sonuçtan önce gelir; aynı
yakalanan sonuç hem durum geçişini hem de öğrenmeyi sürer. Farklı bir
elde tutulan dağıtımdan gelen bir yakalama reddedilir. Eski güncellemeler
sonucu yok sayarak gömülür ve bu da sınırlamalarını kanıtlar: eşit
olay-öncesi geçmişler, sonuç sırasından bağımsız olarak eşit VM
sonuçları verir. Model dondurulmuş-satır eğitimi ve mevcut nominal
yayınlama korumasıyla bileşir. Durum ve banka çözme açık öncüller
olarak kalır.

Bir uygulama gerçek tamamlanmış sonuçları eğitim-örneği seçiminden
bağımsız olarak korumalı, sıralarını ve dağıtım sahipliğini korumalı ve
edinim, kurulum ve canlı yürütme sırasında aynı güncelleme anlambilimini
kullanmalıdır. Yalnızca çapa (anchor) karşılaştırması fiziksel bir
yakalamanın nereden geldiğini tesis etmez. Bu modeller karşılıklılık
yükümlülüklerini belirtir; her yerel yolu sertifikalandırmaz veya
kaynak-bağlı yeniden oynatmanın yerini almaz.

`CausalJournal`, tamamlanmış bir fiziksel olayı hedef baytlarının
kullanılabilirliğinden ayırır. Bağlama, tam bir günlüğü ve tam elde
tutulan sürüm çapasını denetler. Dağıtım tamamlanana kadar o günlüğü
kapatır; yabancı bir eylem veya gözlemlenmeyen teslimat elde tutulan
çağrıyı döndürür. Başarılı yayınlama önceki geçmişi korur, ayrılmış
yuvayı doldurur ve gerçek sonucu korur. Sensör baytları olmadan bilinen
bir eylem kaydedilebilirken, hedefi kullanılamaz kalır. Eski onay hiçbir
sonuç taşımaz ve tam nedensel yeniden oynatma olarak değerlendirilemez.
Yakalama izdüşümü mevcut hedef anlambilimiyle uyuşur ve yeniden başlatma
baytlarını yok sayar. Yerel çapa ve yuva kimliği, geri çağırım sadakati
ve iç imleç davranışı ayrı karşılıklılık kanıtı gerektirir.

`check_physical_causal_export.py`, dondurulmuş fiziksel ayırmaları,
yapılandırılmış eylem hatalarını, tam hedef baytlarını ve tam günlük
yayınlama gözlemlerini denetler. Yeniden oynatma dışa aktarılan her
sahiplik-koruması birleşenini, ayrılmış-yuva tazeliğini, elde tutulan
retleri, bağımsız tamamlanma sırasını ve eski girdi korumasını denetler.
Raporlar tamamlanmış sonuçları koruyan `captured_publications` ile
sonuçları olmadan olayları kaydeden `legacy_publications`’ı ayırır.
Hazırlık, dış-aşama sürekliliği, değişmemiş yayınlanan sahiplik ve
iş-bütçesi sınırları açısından denetlenir. İşaretçi ve yerel-kök
karşılaştırmaları sağlanan yürütme gözlemleri olarak kalır; iç ağaç
imleçleri, tahsis edici davranışı ve fiziksel bağdaştırıcı doğruluğu bu
kanıtın dışındadır.

`CausalObservation`, tamamlanmış-satır sözleşmesini bildirilen bir yerel
skaler geri çağırıma bağlar: tam sekiz baytlık little-endian sonucu çöz,
onu elde tutulan olay-öncesi girdilere ekle ve arayüz tanımlayıcılarını
koru. Yanlış genişlikler ve aralık dışı baytlar reddedilir. Okuma hâlâ
sonuç-öncesi sorguyu kullanır; güncelleme dışa aktarılan edinilmiş
programı tamamlanmış girdiler üzerinde çalıştırır.

`AcquiredCausalObservation`, bu sözleşmeyi yapılandırılmış olaylara,
sorgulara, izlere ve tam sonuç baytlarına genişletir. Her iki
bağdaştırıcı da aynı girdi-tamamlama yasasını kullanır: arayüzü ve tüm
girdi ön ekini korurken çözülmüş bir değer ekle. Bayt çözücünün
kanıtlanmış bir gidiş-dönüşü vardır ve farklı kabul edilmiş telleri
takma adla birleştiremez. Alıcı satır kabulü duyusal veri, poz ve eylem
dahil tam olay-öncesi kaynağı, sorguyu ve bağlamı karşılaştırır. Ayrı bir
günlük denetimi aynı olay-öncesi girdiyi ve tam sonuç telini gerektirir.
Bunlar model yasalarıdır; yerel bağdaştırıcı uygulama karşılıklılığını
tesis etmek için yine de karşılaştırılan satırları ve yayınlama
gözlemlerini sağlamalıdır.

`check_causal_snapshot.py`, değerlendirilen her okumadan önceki gözlemler
dahil tam dışa aktarılan geçmişleri yeniden oynatır ve kurulumu elde
tutulan geçmişe karşı denetler. Eğitim ve yeni-değerlendirme bankaları,
sonuç-sırası dalları, tamamlanmış güncelleme girdileri, son okumalar,
öngörüler ve nominal yayınlama birlikte denetlenir. Sıkı kontroller
sahte geçmişi, durumu, sonuç girdisini, banka değerlerini ve yeniden
kullanılan sürümleri reddeder. Kaynak ve yerel makbuz kimlikleri
dondurulmuş dışa aktarımla birlikte korunur. Bu, dışa aktarılan anlık
görüntüler için karşılıklılığı tesis eder. Yerel yakalama sadakati,
fiziksel günlük yetkisi, arayüz işaretçi kimliği, edinim kabulü ve iç VM
devamlılıkları bu kanıtın dışında kalır; skaler geri çağırım
anlambilimi ve dışa-aktarımdan-programa ilişkilendirme açık öncüllerdir.

Kayıpsız türlenmiş serileştirme ayrı bir yükümlülüktür. Çözücüsünün
gidiş-dönüşü birebirliği kanıtlar ve yeniden kodlama kabul edilen takma
adları dışlayarak kanonik görüntüyü tanımlar. Tel olasılıklarını o
görüntüyle kısıtlamak toplam kütleyi en fazla bir yapar. Seçilen bir
uzunlukta tam olarak çıkarılan kütle sıfır olduğunda normalleştirilir;
XOR bu koşulu kaldırmaz. Bu yürütülebilir modeller öğrenilmiş bir
gösterimi, yerel puanlayıcı karşılıklılığını, boş-model baskınlığını
veya sonsuz-ufuklu istatistiksel bir sınırı tesis etmeden kütle
muhasebesini tesis eder.

### Sabit sayılı KT maksimumu {#fixed-count-kt-maximum}

Yerel kanıt sertifikaları, tam sonuç-başına histogram sabit olduğunda
tam KT maksimumunu tesis eder. Bildirilen `K > 0` alfabe boyutu için
`R(a,n) = product(i < n, a + 2*i)` tanımlayın. `n_y` sayımlarına sahip
bir hücrenin olabilirliği `product_y R(1,n_y) / R(K,sum_y n_y)`’dir. Her
sonuç sayımını koruyan tüm sonlu bölümlemeler arasında maksimum
`product_y (R(1,n_y) / R(K,n_y))`’dir.

Kanıt bu değere ulaşan bir bölümleme inşa eder: sıfır-sayımlı
koordinatlar dahil sonuç başına bir saf hücre. Pozitifliği, bölmeyi,
birleştirmeyi, tam histogramın korunmasını, sıfır-hücre silmeyi ve
sabit deneysel ebeveyn olabilirliğine bölmeyi türetir. Ayrı bir
çarpan-aralığı yasası sıfırdan başlayan gruplanmış sayaç dolaşımını aynı
yükselen çarpıma bağlar. Eşit toplam sayımlar veya gözlemlenen
sonuçların sayısı tam histogramın veya bildirilen alfabenin yerini
alamaz.

[Yapıcı aritmetik sertifikalar](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
tümevarım ve özdeşlik eleme kullanır. Her iki yerel denetim algoritması da
kanıt terimlerini doğrular; bağımsız Lean yeniden oynatma boş aksiyom
listeleriyle tam terimleri denetler. Üretici güvenilir çekirdeği
büyütmeden yinelenen genişletmeden kaçınarak denetlenmiş önsavları
olağan uygulamalar ve dengeli çarpımlar aracılığıyla paylaşır. Bunlar
ek kaynak-dili taktikleri değil, taşınabilir sertifikalardır.

[Dondurulmuş puanlayıcı yeniden oynatması](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py),
sayımları sıralı bağlam, hücre ve sonuç koordinatlarından yeniden
yapılandırır, ardından tam KT ve ebeveyn-olabilirlik kesirlerini ve
zarfını Lean’de denetler. Kesir karşılaştırmaları pozitif pay ve payda
gerektirir. Yeniden oynatma dışa aktarımı, yakalanan modeli, üretici ve
denetleyici kimliklerini bağlar ve bağımsız olarak sabitlenmiş bir aday
kadrosu gerektirir. Bu sonlu dışa aktarım karşılıklılığıdır; Rust
çevirisi, genel `Clone`/`Ord` yasaları, BigUint uygulama doğruluğu ve
fiziksel sahiplik ayrı yükümlülükler olarak kalır. Sınır tanılama
amaçlıdır: bir öngörücüye, kabule, budamaya veya yeniden fiyatlandırmaya
yetki vermez.

### Sonuç-kör kapasite {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean`, çocuk KT olabilirliği
bölü deneysel ebeveyn maksimum olabilirliği üzerinde keskin bir sonlu
üst sınır kanıtlar. Sabit pozitif bir `K` alfabe boyutu ve `n` gözlem
için tam sayı bölmesi kullanarak `q = n / K` ve `r = n % K` olsun.
Yükselen faktöriyel `(a)_m` ve `w(K,m) = (1/2)_m / ((K/2)_m * m^m)` ile
sınır `0^0 = 1` olmak üzere
`G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`’dir. Kanıt `K` genişliğindeki
her sonlu iyileştirme bölümlemesini kapsar ve eşitliğe ulaşan bir
bölümleme inşa eder: saf-etiketli çocuklara bölünmüş dengeli etiket
toplamları. Boş bağlamlar bir katkıda bulunur; sınırlar bağlamlar
boyunca çarpılır.

`VerumExternalReplay/CapacityRecurrence.lean`, bölüm taşması dahil tam
tek-gözlemli güncellemeyi kanıtlar. Sınır örnek sayımında tekdüze
değildir: örneğin `G(8,1) = 1/8` iken `G(8,2) = 1/16`’dır. Belirli bir
ön ekte bir eşiği dışlayabilir; bir adayı kalıcı olarak atmayı veya
tam puanı olmadan bir adayı kabul etmeyi haklı çıkaramaz. Tekil bir
bağlam `1/K` kapasitesine sahiptir, bu nedenle benzersiz tam-durum
bağlamlarını iyileştirmek tek başına görülmemiş durumlar arasında
paylaşılan öngörüsel genelleme sağlayamaz.

Bu rasyonel-aritmetik kanıtlar Lean’in standart `propext`,
`Classical.choice` ve `Quot.sound` aksiyomlarını kullanır. İstatistiksel
bir hata sınırını, yerel yürütmeyi veya kaynak-muhasebesi doğruluğunu
değil, sonlu cebirsel bir maksimumu tesis ederler. Sonlu yerel yeniden
oynatma denetleyicisi ayrı, daha dar aksiyom politikasını korur.

Pozitif ebeveyn olabilirliği ve pozitif `alpha*q` için,
`Q / Pmax > 1 / (alpha*q)` tam karşılaştırması `alpha*q*Q > Pmax` ile
eşdeğerdir. Burada `q` tahsis edilen program-ve-bakış kütlesidir. Ayrı
kod-tercihi karşılaştırması `q*Qchild > QparentPredictive`, tüm-boş
(all-null) bir yanlış-pozitif sınırı tesis etmez.

`VerumExternalReplay/FiniteAdmission.lean`, atomları tam deney yolları
olan ortak bir sonuç uzayı üzerinde koşullu sonlu bir hata sınırı
kanıtlar. Öngörüsel kütle en fazla bire toplanıyorsa ve ebeveyn maksimum
olabilirliği gerçek boş olasılığa noktasal olarak baskınsa, tek bir
testin ret olasılığı en fazla `alpha*q`’dur. Sonlu bir ücretli aile
üzerindeki birleşim en fazla `alpha*sum(q)`’dur; dolayısıyla tahsisler
en fazla bire toplandığında en fazla `alpha`’dır. Örtüşen ret olayları
bağımsızlık varsayımı gerektirmez. Veriye-bağlı bir seçim yalnızca
reddedilmesi aynı ücretli testlerden birinin reddetmesini ima ettiğinde
kapsanır. Yinelenen her giriş ücretlendirilir; yeni bir ad veya bakış
ücretsiz değildir. Sıradan olmayan bir hata düzeyi için `0 < alpha < 1`
kullanın.

`VerumExternalReplay/FiniteRisk.lean`, bu temeli keyfi sonlu ufuklarda
ilk geçişlere genişletir. Negatif olmayan bir öngörüsel kütle artmadan
her geçmişten olası sonraki sonuçlarının tam kümesine akar. İlk-geçiş
geçmişleri bir kesit oluşturur: daha önceki bir geçişin torunları tekrar
sayılmaz. Model, koruyan bir boş akış altında kütlelerinin tam yol
olayına eşit olduğunu kanıtlar. Boş kütle bir `D` zarfı tarafından
sınırlanmışsa, `D <= alpha*q*Q` geçişi en fazla `alpha*q` olay kütlesine
sahiptir. Bu karşılaştırma bölme kullanmaz ve sıfır-kütleli geçmişlerde
tanımlı kalır; oranın kendisinin bir süper-martingal olması gerekmez.
Toplam tahsisi en fazla bir olan sonlu, önceden bildirilmiş bir aile,
örtüşen olaylar dahil en fazla `alpha` birleşim riskine sahiptir.

Yayınlanan her yol aynı deneyden gerçek bir önceki eşik geçişini
koruduğunda gecikmeli yayınlama kapsanır. Seçilen yol olayı bu durumda
geçiş olayının bir alt kümesidir, dolayısıyla olasılığı aynı sınıra
uyar. Seçim tam sonlu geçmişe bağlı olabilir; en erken geçişi
yayınlaması gerekmez. Bu yeni bir öngörücüye, geriye dönük deney
sınırına, değiştirilmiş tahsise veya uydurulmuş bir geçiş makbuzuna
yetki vermez. Bir uygulama yayınlamayı özgün geçişine bağlayan
sahipliği ve nedensel ön eki korumalıdır.

Teorem tam sonuç dallarını, nedensel öngörüsel kütleyi ve noktasal boş
baskınlığını gerektirir. Bu özellikleri başarılı bir yerel izden
çıkarmaz. Sonsuz-ufuklu olasılık anlambilimi, uyarlanabilir bildirimler,
elde tutulan satır sahipliği ve uygulamanın tam olabilirlik hesaplaması
kendi karşılıklılık kanıtlarını gerektirir.

Bunlar açık koşullu güvencelerdir. Kanıt sayımlardan boş olabilirlik
baskınlığını, nedensel bağlam seçimini veya geçerli bir dondurulmuş
eğitim ve değerlendirme protokolünü türetmez. Her testin öngörücüsü
aynı tam örneklem uzayında en fazla bir toplam kütleye sahip olmalıdır;
tek başına marjinal veya ön ek puanı bu öncülü sağlamaz. Sonsuz-ufuklu
durdurma, yerel sayım güncellemeleri, alfabe kimlikleri, olabilirlik
hesaplaması ve gerçek kabul kararları yine de ayrı kanıt gerektirir.

Adlandırılmış bağımlı-yol oluşumu temel yol kanıtını, aile taşıyıcısını
ve her iki uç nokta lifini denetler. Homojen indirgeme gerçek yansıma
(reflexivity) kanıtı gerektirir; eşit döngü uç noktaları tek başına
yetersizdir. Çevreleyen denetleyici ve dış-kanıtlayıcı sınırları için
[kübik indirgemeler](/tr/docs/verification/cubical-hott#computational-univalence)
sayfasına bakın.

Sıradan yol taşıması kaynak değeri yolun sol türüne karşı denetler ve
sağ türünü döndürür. Yalnızca yansımalı kanıt kaynak değerine hesaplanır.
Düzenlilik (regularity) yüzüne sahip genelleştirilmiş kübik taşıma bu
adlandırılmış terim tarafından desteklenmez.

Genel boyut bağlama, keyfi kısmi öğeler ve keyfi bağımlı yapıştırma
denklikleri adlandırılmış çekirdek denetleyicisinin dışında kaldığı için
ham adlandırılmış `CoreTerm::HComp` ve `CoreTerm::Glue` reddedilir
(`UnsupportedCubical`). Bunların ham sözdizimi yüz indirgemelerine yetki
veremez. Ayrı olarak `crates/verum_kernel/src/total_glue.rs`,
gerektirilen bir yüz veya sonlu kısmi örtü üzerindeki sınırlı
`Pi`/`Sigma`/`Path` parçasında katı eşyapı dönüşümleri
(isomorphisms) için türetilmiş katı-Glue kuralları (`GlueIndex`,
`TotalGlue`, `GlueEquivalence`, `GlueCover`, `PartialGlue`) sağlar ve
izdüşümleri ile aralık veya terim yerine koymalarını olağan çekirdek
yargıları üzerinden yeniden oynatır; bu türetilmiş kurallar keyfi
`CoreTerm::Glue` veya genel bağımlı denkliklere türleme veya indirgeme
kuralları atamaz. Paylaşılan kanonik yüz cebiri (`cofibration.rs`) ve
kapsamlı ayrıştırıcı alçaltması, De Morgan aralık cebiri
(`interval.rs`) ve `Context` içindeki açık boyut kapsamıyla birlikte
genel Kan bileşiminin yerini almaz. Yol-tutarlılığı kanıtı
denetlenmediği için yüksek mertebeden tümevarımlı eleme reddedilir.

Adlandırılmış hesabın tam sağlamlığı ve yüzey kanıtlarının tam uçtan uca
kapsamı tesis edilmemiştir. Dış kanıt dışa aktarımı
[kanıt dışa aktarımı](/tr/docs/verification/proof-export) sayfasında
açıklanan kısıtlamalara tabi olmaya devam eder.

## Ayrıca bakınız {#see-also}

- **[SMT tümleştirmesi](/tr/docs/architecture/smt-integration)** —
  çevreleyen SMT alt sistemi (çözücü bağdaştırıcıları, kanıt arama taktikleri).
- **[Doğrulama → kademeli doğrulama](/tr/docs/verification/gradual-verification)** —
  kullanıcıya dönük model, `@framework(...)` özniteliği, güvenilir-sınır denetimi.
- **[Doğrulama → SMT yönlendirmesi](/tr/docs/verification/smt-routing)** —
  çözücü seçimi politikası.
- **[kanıt standart kütüphanesi → PCC](/tr/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  sertifika biçimi.
