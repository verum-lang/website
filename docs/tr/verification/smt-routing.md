---
sidebar_position: 3
title: "SMT Yönlendirmesi"
description: "Verum dokümantasyonu: SMT Yönlendirmesi."
locale: "tr"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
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

`thorough` çalıştırır ve ek olarak ortaya çıkan kanıtı dikey (ortogonal) bir
teknikle yeniden denetler. Uyuşmazlık kesin bir derleme hatasıdır. Ortaya
çıkan kanıt terimi VBC arşivine dışa aktarılabilir bir sertifika (Coq /
Lean / Dedukti / Metamath) olarak gömülür.
Zaman aşımı çarpanı: 3×.

### `@verify(synthesize)` — sentez {#verify-synthesize-synthesis}

Yükümlülüğü bir *sentez problemi* olarak ele alır — bir belirtim verildiğinde
doğrulayıcı, sağlanan bir terimi denetlemek yerine onu sağlayan bir terim
üretmelidir. Yönlendirici, profili sentez yüzeyini kapsayan bir arka uca
dağıtır. Yükümlülük en az bir `synth-fun` bildirimi (`@synth_fun` veya açık
`SyGuSProblem` kurulumu aracılığıyla) taşımalıdır; hedef işlev imzası
olmayan sentez istekleri sessizce sağlanabilirlik üzerinden yönlendirilmek
yerine açık bir hatayla reddedilir. Değişmez üretimi, boşluk doldurma ve
taktik yazımı için kullanılır.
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

Son yönlendirme kararlarına ilişkin istatistikler `--report smt` ile
yayılır:

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## Yedekleme (Fallback) {#fallback}

Verum, ikincil arka uçları bir "ikinci seçenek" olarak değil, **tamamlayıcı
bir karar yordamı portföyü** olarak ele alır. Farklı arka uçlar ayrık
güçlere sahiptir: biri bir yükümlülükte `unknown` döndürdüğünde, diğerinin
onu karara bağlama şansı önemli ölçüde yüksektir (stdlib doğrulama
paketinde ölçülmüştür) ve bunun tersi de geçerlidir. Yedekleme otomatik ve
saydamdır — kullanıcılar asla arka uçları elle seçmez.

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

- Herhangi bir arka uçtan `Unsat` → hedef geçerlidir; kanıt terimi hangi
  arka ucun karar verdiğini kaydeder.
- `Sat` → karşı örnek, reddet.
- Tümü `Unknown` → `SmtTimeout`, sonraki taktiğe düşer veya kanıtlanmamış
  olarak bildirir.

Sertifika tüketicileri (`verum audit --framework-axioms`, LCF yeniden
oynatma, Coq/Lean dışa aktarma) her `SmtProof` terimindeki arka uç etiketini
görür; böylece hangi karar yordamının sağlamlığına güvendiklerini bilirler.

### Yedekleme tetikleyicileri {#fallback-triggers}

```
birincil Unknown     →  tamamlayıcı arka uç (aynı yükümlülük, yeni bağlam)
tamamlayıcı Tmo      →  birincil (simetrik — pratikte daha az yaygın)
```

`verum.toml` üzerinden yapılandırılabilir:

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

- proje başınadır (`target/smt-cache/`);
- yükümlülüğün SMT-LIB’i özdeşse arka uç yükseltmelerinden sağ çıkar;
- arka uç sürümleri anlambilimi değiştirebilecek biçimde (yamalanmış
  kuramlar, yeni karar yordamları) değiştiğinde geçersiz kılınır.

İnceleyin:

```bash
$ verum smt-stats
$ verum smt-stats --reset      # tam yeniden doğrulamayı zorla
```

## Telemetri {#telemetry}

`VERUM_SMT_TELEMETRY=1` ayarlandığında, derleyici her yönlendirme kararını
`.verum/telemetry/routing.jsonl` dosyasına günlüğe kaydeder:

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

Verum ekibi tarafından yönlendiriciyi ayarlamak için kullanılır; geri
bildirim olarak gönderildiğinde anonimleştirilir.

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
sonuca *güvenilip güvenilmeyeceğine* karar vermez. Her SMT başarısı bir
`SmtCertificate` üretir — kanıt çıkarma katmanı tarafından normalleştirilen
arka uçtan bağımsız bir kanıt izi. Çekirdeğin `replay_smt_cert` işlevi
sertifikadan bir `CoreTerm` tanığı yeniden oluşturur ve bu yeniden oluşturma
güvenilir çekirdeğin içinde çalışır.

Yönlendiricinin dağıttığı her arka ucun Verum’un güvenilir hesaplama
tabanının (TCB) **dışında** yaşamasının nedeni budur. Yönlendirilen bir
arka uçta sahte bir `unsat` üreten bir hata, çekirdeğin yeniden
oynatmasında başarısız olur; yanlış bir teoremi kabul edemez. Tam yapısal
garanti için **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
sayfasına bakın.

## `SolverChoice` karar yüzeyi {#the-solverchoice-decision-surface}

Yönlendiricinin hükmü türlenmiş bir `SolverChoice` değeridir. Varyantlar her
dağıtım sonucunu kapsar:

| Varyant | Yönlendiricinin seçtiği durum |
|---------|-------------------------------|
| `Primary { confidence, reason }` | yükümlülük, tek bir birincil arka ucun verimli biçimde işlediği bir profille eşleşir (ör. LIA, bit vektörleri, diziler, MaxSMT, interpolasyon) |
| `Complementary { confidence, reason }` | dizgeler, FMF, sentez, abduktif akıl yürütme, niceleyicili doğrusal olmayan aritmetik — tamamlayıcı bir arka ucun tercih edildiği profiller |
| `Portfolio { timeout_ms, tie_breaker }` | her iki arka uç paralel başlatılır, ilk `unsat` kazanır; `tie_breaker` eşzamanlı dönüşleri sıralar |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` ve `@verify(certified)` — her iki arka uç bağımsız olarak uzlaşmalıdır, `strictness` ne kadar katı olduğunu denetler |

`confidence` alanı `verum smt-stats --explain` içinde gösterilen `[0.0, 1.0]`
aralığında bir skalerdir; böylece kullanıcılar yönlendiricinin kararı neden
verdiğini görebilir. `reason`, denetim günlüğüne gönderilen serbest biçimli,
insan tarafından okunabilir bir açıklamadır.

`TieBreaker` ve `CrossValidationStrictness`, `--explain` çıktısında sıralanır;
`verum smt-stats --routing-protocol` denetim geçidi, `SolverChoice` varyantı
başına dağıtım sayılarını sıralar.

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
  — `SmtCertificate` yeniden oynatmanın her SMT arka ucunu nasıl TCB’nin
  dışında tuttuğu.
