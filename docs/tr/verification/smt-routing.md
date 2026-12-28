---
sidebar_position: 3
title: "SMT Yönlendirmesi"
description: "Verum dokümantasyonu: SMT Yönlendirmesi."
locale: "tr"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
slug: "/tr/docs/verification/smt-routing"
---

# SMT Yönlendirmesi {#smt-routing}

Verum’un doğrulama katmanı her yükümlülüğü, yükümlülüğü kuramına göre
sınıflandıran ve uygun bir arka uç seçen bir **yetkinlik yönlendiricisi
(capability router)** üzerinden dağıtır. Bu sayfa yönlendirme politikasını
belgeler.

:::note{title="Gerçekleşim ayrıntısı ile dil sözleşmesi farkı"}
Dilin kendisi **belirli bir doğrulama arka ucuna hiçbir taahhütte bulunmaz**.
Mevcut sürüm yönlendiricinin arkasında birden fazla SMT arka ucunu paketler
çünkü bu birleşim Verum’un doğrulama katmanının gereksinim duyduğu kuramları
kapsar. Aşağıda belirli bir arka uç profili adlandırıldığı her yerde, bunu
mevcut gerçekleşime dair bir not olarak ele alın — yük taşıyıcı olan şey
yönlendiricinin sözleşmesidir. Gelecekteki bir sürüm altta yatan çözücüleri
tamamen Verum’a özgü bir doğrulayıcıyla değiştirebilir; bu sayfanın
üzerindeki sözleşme değişmez.
:::

## Hızlı başlangıç {#quick-start}

SMT arka ucuna otomatik olarak yönlendirilen doğrusal tam sayı aritmetiğini
kullanarak `@verify(formal)` altında taşmaya karşı güvenli bir orta nokta
hesaplamasını (`bounded_mid`) kanıtlayın:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## Neden birden fazla arka uç {#why-more-than-one-backend}

Tek bir karar yordamı her kuramda en iyisi değildir.
Deneysel olarak kuramlar yetkinlik profillerinde kümelenir ve yönlendirici
dağıtım yapmadan önce yükümlülükleri bu profillerden birine sınıflandırır:

| Kuram                                     | Yetkinlik profili |
|-------------------------------------------|-------------------|
| Doğrusal tam sayı aritmetiği (LIA)        | `arith-core` |
| Bit vektörleri                            | `bv` |
| Diziler                                   | `array` |
| Niceleyiciler (genel, MBQI tarzı)         | `quantifier-mbqi` |
| Dizgeler                                  | `strings` |
| Doğrusal olmayan gerçel aritmetik         | `nlra` |
| Sonlu model bulma                         | `fmf` |
| Sentez (SyGuS)                            | `synthesis` |
| Abduktif akıl yürütme                     | `abduction` |
| Eniyileme (MaxSMT)                        | `optimisation` |
| İnterpolasyon                             | `interpolation` |

Verum’un **yetkinlik yönlendiricisi** her yükümlülüğü kullandığı kuramlara
göre sınıflandırır ve profili bunları kapsayan bir arka uca dağıtır.

## Yönlendirme nasıl istenir {#how-you-request-routing}

Arka uçları doğrudan siz seçmezsiniz. Yetkinlik yönlendiricisi yükümlülüğün
kuram karışımına göre arka ucu seçer; siz *stratejiyi* (ne kadar çaba
harcanacağını) seçersiniz. SMT katmanına dokunan stratejiler:

### `@verify(formal)` — yönlendirici üzerinden tek arka uç (varsayılan) {#verify-formal-single-backend-via-the-router-default}

Yönlendirici her yükümlülüğü inceler. Klasik kuramları (LIA + bit vektörleri +
diziler) karıştıran yükümlülükler `arith-core` yolunu izler; dizgeler,
doğrusal olmayan aritmetik veya sonlu model bulma içeren yükümlülükler
`strings`/`nlra`/`fmf` yollarını izler. Karma yükümlülükler ilgili tüm
kuramları kapsayan profile gider.

### `@verify(fast)` — tek arka uç, sıkı zaman aşımı {#verify-fast-single-backend-tight-timeout}

Aynı yönlendirici kararı, ancak arka uç temel zaman aşımının %30’unu alır
ve pahalı teknikler (portföy, kanıt çıkarma) atlanır. Hızla çözülmeyen
yükümlülükler `unknown` olarak döner ve bir çalışma zamanı denetimine düşer.

### `@verify(thorough)` / `@verify(reliable)` — portföy {#verify-thorough-verify-reliable-portfolio}

Her yükümlülük paralel olarak **birden fazla arka uca** artı taktik tabanlı
kanıt aramasına dağıtılır. İlk `unsat` kazanır:

- İkisi de `unsat`: kabul edilir.
- İkisi de eşleşen karşı örneklerle `sat`: karşı örnekle reddedilir.
- Birinden `unsat`, diğerinden `sat`: **arka uç uyuşmazlığı** — hedef
  işaretlenir ve el ile inceleme gerektirir (çok nadirdir).
- Zaman aşımları: `[verify]` politikasına göre işlenir.

Zaman aşımı çarpanı: temelin 2 katı. Güvenlik açısından kritik kodlar için
önerilir.

### `@verify(certified)` — portföy artı dikey çapraz doğrulama {#verify-certified-portfolio-plus-orthogonal-cross-validation}

`thorough` çalıştırır ve ek olarak ortaya çıkan yükümlülüğü dikey
(ortogonal) bir teknikle (`solve_cross_validate`) yeniden denetler.
Uyuşmazlık kesin bir derleme hatasıdır. Kapalı yerel kanıt terimleri
`verum check-proof` (`.vproof` / `verum-native/1`) aracılığıyla
denetlenir. `verum export` komutunun `typed-ir` ve `owl2-fs` biçimlerini
desteklediğini ve harici kanıt asistanı biçimlerini (Lean, Coq, Agda,
Dedukti, Metamath) herhangi bir çıktı yazmadan `106` çıkış koduyla
reddettiğini unutmayın — bkz. [Kanıt dışa aktarımı](./proof-export.md).
Zaman aşımı çarpanı: 3×.

### `@verify(synthesize)` — sentez {#verify-synthesize-synthesis}

Yükümlülüğü bir *sentez problemi* olarak ele alır — bir belirtim verildiğinde
doğrulayıcı, sağlanan bir terimi denetlemek yerine onu sağlayan bir terim
üretmelidir. Yönlendirici, profili sentez yüzeyini kapsayan bir arka uca
dağıtır. Yükümlülük açık bir `SyGuSProblem` sentez hedefi belirtimi
taşımalıdır; hedef işlev imzası olmayan sentez istekleri sessizce
sağlanabilirlik üzerinden yönlendirilmek yerine açık bir hatayla
reddedilir. Değişmez üretimi, boşluk doldurma ve taktik araması için
kullanılır.
Zaman aşımı çarpanı: 5×.

## Sınıflandırma {#classification}

Yetkinlik yönlendiricisi her yükümlülüğü AST’sini dolaşarak sınıflandırır:

1. Yükümlülüğün AST’sini dolaş.
2. Her düğümü kuramıyla etiketle:
   - aritmetik (LIA / NIA)
   - bit vektörü
   - dizi
   - dizge
   - sıra (sequence)
   - veri türü
   - niceleyici
3. Kuram birleşimini hesapla.
4. Yetkinlik tablosunda `(kuram-kümesi, tercih) → arka uç profili` eşlemesine
   bak.

Toplu yönlendirme kararlarını ve kuram bazlı istatistikleri
`verum smt-stats` (veya `verum smt-stats --json`) ile inceleyin:

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## Yedekleme (Fallback) {#fallback}

Verum, ikincil arka uçları bir "ikinci seçenek" olarak değil, **tamamlayıcı
bir karar yordamı portföyü** olarak ele alır. Farklı arka uçlar ayrık
güçlere sahiptir: biri bir yükümlülükte `unknown` döndürdüğünde, diğerinin
onu sıklıkla karara bağladığı görülür ve bunun tersi de geçerlidir.
Yedekleme otomatik ve saydamdır — kullanıcılar asla arka uçları elle seçmez.

### İki yönlendirme düzeyi {#two-levels-of-routing}

**Düzey 1 — üst düzey yetkinlik yönlendiricisi.** Yükümlülüğün kuram
karışımını inceler ve baştan *tercih edilen* arka uç profilini seçer.
`@verify(formal)` bunu kullanır: yükümlülük başına, kuram sınıflandırmasıyla
kararlaştırılan tek arka uç (yukarıdaki tabloya bakın).

**Düzey 2 — kanıt yolu çözme yedeklemesi.** Teorem kanıtı ardışık düzeni
(`proof by auto`, `proof by smt`, taktik düzeyi SMT dağıtımı) içinde
tetiklenir. Ardışık düzen hedefi önce birincil arka uca gönderir. `Unknown`
durumunda yedekleme, *aynı yükümlülüğü* farklı bir karar yordamına sahip
tamamlayıcı bir arka uca yeniden gönderir. Sonuçlar:

- Herhangi bir arka uçtan `Unsat` → hedef geçerlidir; kanıt kaydı hangi
  arka uç profilinin karar verdiğini not eder.
- `Sat` → karşı örnek, reddet.
- Tümü `Unknown` → `SmtTimeout`, sonraki taktiğe düşer veya kanıtlanmamış
  olarak bildirir.

Telemetri ve zarf üstverisi karar veren arka uç etiketini korur; böylece
denetçiler bir yükümlülüğü hangi karar yordamının düşürdüğünü bilir.

### Yedekleme tetikleyicileri {#fallback-triggers}

```
birincil Unknown     →  tamamlayıcı arka uç (aynı yükümlülük, yeni bağlam)
tamamlayıcı Tmo      →  birincil (simetrik — pratikte daha az yaygın)
```

`verum.toml` üzerinden yapılandırılabilir (`[verify.modules."..."]`, manifest şemasında ileriye dönük modül bazlı geçersiz kılma anahtarı olarak ayrıştırılır):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Önbellekleme {#caching}

Her yükümlülüğün bir SMT-LIB parmak izi vardır. Kanıt sonuçları (köken
göz ardı edilerek) derlemeler arasında önbelleğe alınır. Önbellek:

- proje başınadır (`.verum/verify-cache`, `[verify].cache_dir` üzerinden yapılandırılabilir);
- yükümlülüğün SMT-LIB’i özdeşse arka uç yükseltmelerinden sağ çıkar;
- arka uç sürümleri anlambilimi değiştirebilecek biçimde (yamalanmış
  kuramlar, yeni karar yordamları) değiştiğinde geçersiz kılınır.

Yönlendirme istatistiklerini inceleyin veya önbelleğe alınmış kararları temizleyin:

```bash
$ verum smt-stats              # toplu yönlendirme istatistiklerini yazdır
$ verum smt-stats --reset      # .verum/state/smt-stats.json telemetrisini temizle
$ rm -rf .verum/verify-cache   # yeniden doğrulamayı zorlamak için önbelleğe alınmış SMT kararlarını temizle
```

## Telemetri {#telemetry}

Kalıcı yönlendirme istatistiklerini `verum build --smt-stats` ile veya
`verum.toml` içinde `[verify].enable_telemetry = true` /
`[verify].persist_stats = true` ayarlarıyla etkinleştirin. Toplu sayılar
ve süreler `.verum/state/smt-stats.json` (veya
`$VERUM_STATE_DIR/smt-stats.json`) dosyasına yazılır ve
`verum smt-stats [--json] [--reset]` üzerinden incelenir.

## Çözücü dostu yükümlülükler yazma {#writing-solver-friendly-obligations}

- Mümkün olduğunca **sınırsız niceleyicilerden kaçının**.
  `forall i: Int. P(i)` son çaredir;
  `forall i in 0..n. P(i)` genellikle yeterlidir.
- **Doğrusal olmayışı yerel tutun**. `a * b * c` iyidir;
  `(a * b * c) / (d * e * f)` yavaşlığa davetiye çıkarır.
- Satır içi formüller yerine **adlandırılmış yüklemleri yeğleyin**
  (yansıtma yoluyla) — doğrulayıcı kanıt parçalarını yeniden kullanabilir.

## Sınırlamalar {#limitations}

- Arka uç yükseltmeleri tam VCS uyumluluk paketine karşı test edilir, ancak
  arka uç davranışı sürümler arasında bit düzeyinde yeniden üretilebilir
  değildir.
- Yönlendirici bir kıyaslama kümesine göre ayarlanmıştır; olağandışı iş
  yükleri ideal olmayan yönlendirme görebilir. Bir arka ucu zorlamak yerine
  stratejiyi yükseltin (`@verify(thorough)`) — yeterli zaman verildiğinde
  yönlendirici her zaman doğru seçimi yapar.

## Yönlendirici, çekirdek ve TCB {#the-router-the-kernel-and-the-tcb}

Yetkinlik yönlendiricisi *hangi* arka uca dağıtım yapılacağını seçer;
bir çözücü sonucunu en küçük kanıt çekirdeğine kabul etmez. Bir
`SmtCertificate` zarfı opak çözücü iz baytlarını, bir arka uç etiketini,
bir kural etiketini ve bir yükümlülük özetini taşır. `verum_kernel` içinde
`replay_smt_cert` bu zarf alanlarını (şema sürümü, bilinen arka uç, boş
olmayan iz, kural etiketi ve yükümlülük özeti) doğrular ve ardından
koşulsuz olarak `Err(KernelError.UnsupportedSmtCertificate)` döndürür —
SMT çözücü izleri kanıt çekirdeği tarafından bağımsız olarak yeniden
oluşturulmaz **veya** güvenilir sayılmaz.

Sonuç olarak, SMT tarafından düşürülen yükümlülükler yönlendirilen çözücü
arka ucuna ve `verum_smt::translate` çeviri katmanına duyulan güveni korur
(`@verify(reliable)` / `@verify(certified)` altındaki çapraz doğrulama,
çekirdekte çözücü adımlarını yeniden oynatmak yerine bağımsız uzlaşma
gerektirerek tekil çözücü hatalarının etkisini azaltır). Bağımsız çekirdek
kabulü, `verum check-proof` ve `verum_proof` tarafından denetlenen kapalı
yerel kanıt terimlerine (`.vproof` / `verum-native/1`) uygulanır. Tam
güven sınırı muhasebesi için **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
sayfasına bakın.

## `SolverChoice` karar yüzeyi {#the-solverchoice-decision-surface}

Dahili olarak `verum_smt::capability_router::SolverChoice`, her dağıtım
sonucunu dört yönlendirme kategorisine sınıflandırır:

| Kategori | Yönlendiricinin seçtiği durum |
|---|---|
| Tek birincil arka uç (`confidence`, `reason`) | Yükümlülük, birincil arka ucun verimli biçimde işlediği bir profille eşleşir (LIA, bit vektörleri, diziler, MaxSMT, interpolasyon). |
| Tek tamamlayıcı arka uç (`confidence`, `reason`) | Tamamlayıcı arka ucun tercih edildiği dizgeler, sıralar (sequences), sonlu model bulma, sentez, abduktif akıl yürütme veya niceleyicili doğrusal olmayan aritmetik. |
| `Portfolio { timeout_ms, tie_breaker }` | Her iki arka uç paralel çalışır ve ilk kesin yanıt kazanır; `tie_breaker` (`TieBreaker`) eşzamanlı dönüşleri sıralar. |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` ve `@verify(certified)` — her iki arka uç `CrossValidationStrictness` (`ResultOnly`, `WithModel` veya `WithProof`) uyarınca bağımsız olarak uzlaşmalıdır. |

`confidence` (`[0.0, 1.0]`) ve `reason` alanları yönlendirme tanılamaları
ve günlükleme için dahili `SolverChoice` yapısına kaydedilir. CLI üzerinde
toplu yönlendirme sayıları (tek motor, paralel portföy, çapraz doğrulanmış)
ve kuram bazlı istatistikler `verum smt-stats` ve `verum smt-stats --json`
ile incelenir (ve `verum smt-stats --reset` ile temizlenir).

## Genel amaçlı havuzun ötesindeki özelleşmiş arka uçlar {#specialised-backends-beyond-the-general-purpose-pool}

Üç ek arka uç kayıtlıdır:

| Arka uç | Amaç |
|---------|------|
| `dependent_backend` | Genel SMT katmanının doğrudan çözemediği Π/Σ yükümlülükleri |
| `exhaustiveness_backend` | örüntü eşleme kapsayıcılık kanıtları |
| `refinement_backend` | iyileştirme türü kapsama (subsumption) denetimleri |

Yönlendirici her yükümlülüğü onu karara bağlayabilecek *en dar* arka uca
sınıflandırır; daha geniş genel amaçlı arka uçlar, özelleşmiş olanlar
reddettiğinde yedek olarak devreye girer. Bu, hızlı özelleşmiş yolları hızlı
ve yavaş genel yolu yalnızca gerektiğinde yavaş tutar.

## Alana özgü dağıtıcılar {#domain-specific-dispatchers}

Genel amaçlı arka uçların ötesinde Verum, doğrulama düzeyinde bir karar
yordamına sahip her Verum dili kavramı için bir tane olmak üzere odaklanmış
*dağıtıcılar (dispatchers)* sunar. Her dağıtıcı mevcut yetkinlik
yönlendiricisi altyapısını yeniden kullanır (yeni FFI yüzeyi yok) ve
doğrulayıcının bir tanılama düzeyine eşlediği yapılandırılmış bir sonuç
üretir.

| Dağıtıcı | Amaç |
|---|---|
| `count_o_dispatch` | Çevreleyen iyileştirme türü bir kardinalite sınırı taşıdığında OWL 2 `count_o_unbounded` → Sonlu Model Bulma. Bkz. [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | `RefinementVerifier::verify_refinement` içinden çağrılan AST dolaşan ön geçiş. Kanonik tümel evetlemeli `count_o_unbounded` şeklini algılar, bir `CountOQuery` oluşturur ve yukarıdaki dağıtıcı üzerinden yönlendirir — genişletilmiş çerçeveyi tek başına olmaktan çıkarıp yük taşıyıcı yapar. |

`count_o_dispatch` örneği bu kalıbı açıklar:

1. Verum tarafı iyileştirme denetimi, `{x : Int | x ≤ K ∧ x = count_o(_, P)}`
   gibi bir bağlamda `count_o_unbounded(None, P)` ile karşılaşır.
2. Dağıtıcı bir `CountOQuery` oluşturur (SMT-LIB’de yüklem gövdesi, birey
   çeşidi adı, kardinalite sınırı).
3. Bir yetkinlik yönlendiricisi bayrağı "sonlu model bulma gerekli"yi
   göstererek sorguyu profili FMF’yi kapsayan bir arka uca yönlendirir.
4. Dağıtıcı kardinalitesi ≤ K olan yorumlanmamış bir çeşit üzerinde bir
   `FmfQuery` yayar, FMF arka ucunu çağırır ve keşfedilen modelden sayımı
   çıkarır.
5. 4 varyantlı `CountOResult` (`Decided` / `BoundExceeded` / `Unsupported` /
   `Timeout`), tanılama düzeyine göre hataya yükseltme / sessiz yedekleme /
   yumuşak başarısızlık ile eşlenir.

Saplama kipinde (FMF arka ucu bağlanmadığında) dağıtıcı `Unsupported`
döndürür ve çağıranın V1 `Maybe.None` yedeklemesi çalışır — belirli bir dış
çözücüye sıkı bağımlılık olmadan derleme yolunu açık tutar.

## Ayrıca bakınız {#see-also}

- **[Aşamalı doğrulama](/tr/docs/verification/gradual-verification)**
  — 13 strateji yüzeyi ve iki katmanlı dağıtım mimarisi.
- **[İyileştirme yansıtması](/tr/docs/verification/refinement-reflection)**
  — yansıtılan yüklemlerin TCB’yi genişletmeden doğrulayıcının söz
  dağarcığını nasıl genişlettiği.
- **[Çerçeve aksiyomları](/tr/docs/verification/framework-axioms)** —
  hiçbir SMT arka ucunun çözemeyeceği sonuçlar için açık koyutlar (Lurie
  HTT, Connes, Petz, ...).
- **[Mimari → SMT tümleşimi](/tr/docs/architecture/smt-integration)**
  — derleyicinin yükümlülükleri dahili olarak nasıl ele aldığı.
- **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
  — yerel kanıt terimi denetimini SMT zarf doğrulamasından
  (`Err(KernelError.UnsupportedSmtCertificate)`) ayıran güven sınırları.
