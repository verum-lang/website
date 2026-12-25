---
sidebar_position: 12
title: "Performans Ayarlama"
description: "Verum belgeleri: Performans Ayarlama."
locale: "tr"
canonicalId: "verification/performance"
canonicalSha256: "479b6a15f4c4b8d4"
slug: "/tr/docs/verification/performance"
---

# Doğrulama Performansı {#verification-performance}

> Doğrulama süresi, derleme süresinden veya çalışma zamanından
> temelde farklı bir kaynaktır. Bu sayfa "kanıtım yavaş" sorunu için
> sorun giderme kılavuzudur — teori taksonomisi maliyetlerini,
> yansıma açılım (reflection-unfolding) maliyetlerini, niceleyici
> örnekleme tetikleyicilerini, önbellek politikasını ve somut
> iyileştirme örüntülerini kapsar.

`verum verify` çalıştırmanız saniyeler içinde tamamlanıyorsa bu sayfa
henüz sizin için değildir. Dakikalar, saatler sürüyorsa veya
tamamlanamıyorsa — buradan başlayın.

:::note
Bu sayfada adı geçen her bayrak — `--profile`,
`--profile-obligation`, `--show-costs`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum
smt-stats` — dağıtılan CLI yüzeyinin bir parçasıdır.
:::

---

## 1. Doğrulama süresi nereye gider {#1-where-verification-time-goes}

Her yükümlülük beş aşamadan geçer:

1. **Üretim (Emission)** — `verum_types` içinde IR düzeyinde
   yükümlülük oluşturma. Ucuzdur. O(işlev gövdesi boyutu).
2. **Çeviri (Translation)** — `verum_smt::translate` üzerinden
   IR → SMT-LIB. Önerme boyutunda doğrusaldır; artı önermenin
   eriştiği her yansıtılan işlev için bir tanımlayıcı aksiyom.
3. **Yönlendirme (Routing)** — yetenek sınıflandırması. Ucuzdur,
   çevrilmiş formülün teori karışımı üzerinde O(1).
4. **Çözme (Solving)** — çoğu yükümlülük için baskın maliyet.
   Formül boyutunda doğrusal değildir; en kötü durumda üsteldir.
5. **Çekirdek yeniden oynatma (Kernel replay)** — yalnızca `Certified`
   stratejisi için. Ucuzdur; sertifika seriden çıkarma + güven
   etiketi araması baskındır.

`smt-stats --top 10` komutu çözmenin baskın olduğu yükümlülükleri
yüzeye çıkarır. Oradan başlayın.

```bash
verum smt-stats --json
```

---

## 2. Teori taksonomisi maliyet profili {#2-theory-taxonomy-cost-profile}

`--solver auto` altında yönlendirici her teori sınıfı için en ucuz
arka ucu seçer. Standart çözücü-bağdaştırıcı çiftini çalıştıran
masaüstü sınıfı bir makinede ölçülen tipik maliyetler:

| Teori                      | Yükümlülük başına tipik süre | Arka uç                  | Yükseltme maliyeti                            |
|----------------------------|------------------------------|--------------------------|-----------------------------------------------|
| Bool / LIA                 | 1–10 ms                      | birincil bağdaştırıcı    | Nadir; gerçekleşirse yansıtın.                |
| LRA (doğrusal gerçeller)   | 5–30 ms                      | birincil bağdaştırıcı    | Doğrusal olmayan sıçrama.                     |
| Bit vektörü (< 64 bit)     | 5–20 ms                      | birincil bağdaştırıcı    | 256+ genişlikte patlama.                      |
| Diziler + LIA              | 10–50 ms                     | birincil bağdaştırıcı    | Uzamsallık (extensionality) ~ 200 ms.         |
| Dizgeler (temel)           | 20–200 ms                    | dizge yetenekli bağdaştırıcı | Nicelenmiş dizgeler saniyelere çıkabilir. |
| Doğrusal olmayan aritmetik | 50–5.000 ms                  | NLA yetenekli bağdaştırıcı | Dereceye büyük ölçüde bağlıdır.            |
| FMF niceleyicileri         | 100–10.000 ms                | FMF yetenekli bağdaştırıcı | Tetikleyici ekleyin; genellikle 10× düşürür. |
| Karma + niceleyiciler      | 500+ ms                      | Portföy                  | En büyük kazanımlar yansıma ipuçlarından gelir. |

Yükümlülüğünüz ilk iki satırdaysa zaten hızlıdır. Son iki satırdaysa
§5'teki iyileştirme örüntüleri geçerlidir.

---

## 3. Yansımanın maliyeti nedir {#3-what-reflection-costs}

Yansıma (reflection) otomatiktir: gövdesi çevrilen parçanın içinde
kalan saf, tek ifadeli, parametreli bir işlev tek bir `declare-fun`
artı evrensel olarak nicelenmiş bir tanımlayıcı aksiyoma dönüşür.
Çevrilecek bir açılım düğmesi yoktur; çünkü özyinelemeli kodlama
yoktur — kendini çağıran bir işlev basitçe yansıtılmaz.

Yansıtılan işlev başına maliyet:

- **Tek bir tanım.** Çözücünün gerektiğinde örneklediği nicelenmiş bir
  eşitlik. Tek başına ihmal edilebilir.
- **Bildirimleri.** Opak parametre türleri (sort) ve gövdenin
  kullandığı herhangi bir alan veya yöntem izdüşümü `declare-sort` /
  `declare-fun` satırları ekler ve modül genelinde tekilleştirilir.
- **Çağıranları.** Bileşik bir yüklem bir kopya değil bir çağrıdır:
  `a() && b()` maliyeti satır içi gövdeleri değil, iki tanım artı bir
  tanım daha kadardır.

Asıl pahalılaşan şey hedef tarafıdır — bir yüklem gövdesindeki
niceleyiciler ve bunların altındaki doğrusal olmayan aritmetik.

**Düzeltme örüntüleri**:

1. Yaprakları küçük ve niceleyicisiz tutun. Bir alan izdüşümü veya
   karşılaştırma ücretsizdir; gövdedeki bir `forall` değildir.
2. Bir yüklemin özyinelemeli olması gerektiğinde onu yansıtılmamış
   bırakın ve garanti ettiklerini açık `requires` / `ensures` olarak
   belirtin. Yükümlülük sessizce kısıtlanmamış kalmak yerine görünür
   hale gelir.
3. Bir hedef kapanmıyorsa herhangi bir ayar yapmadan önce
   `VERUM_TRACE_PROOFS=1` ile çalıştırın — hiç yansıtılmamış bir
   yüklemin neden olduğu kanıtlanmamış bir hedef, zor bir
   yükümlülüğün neden olduğuyla birebir aynı görünür ve çözümleri
   tamamen zıttır.

Parça (fragment), türler (sorts) ve üretilen SMT-LIB için
[İyileştirme yansıması](./refinement-reflection.md) sayfasına bakın.

---

## 4. Niceleyici tetikleyici maliyetleri {#4-quantifier-trigger-costs}

Evrensel niceleyiciler (`forall x. P(x)`) çözücünün kontrolden
çıkmasının tek en büyük kaynağıdır. SMT çözücüleri bunları
*örnekleme* (instantiation) yoluyla işler: çözücü tetikleyici
örüntüsüyle eşleşen bir terim bulduğunda niceleyiciyi o terimde
örnekler.

Elle verilen tetikleyiciler olmadan çözücü tetikleyicileri sezgisel
olarak seçer — ve sıklıkla kötü seçimler yaparak aşırı örneklemeyle
kanıt aramasını patlatır.

**Tanılama**: `verum smt-stats --by-theory | grep quantifier`
niceleyici başına süreyi gösterir.

**Düzeltme örüntüleri**:

```verum
// Kötü: tetikleyici ipucu yok; çözücü `f` içeren herhangi bir terimi seçer.
ensures forall x: Int. f(x) >= 0

// İyi: açık tetikleyici çözücüye yalnızca `f(?)` biçiminde bir terim
// gördüğünde örneklemesini söyler.
@trigger(f(x))
ensures forall x: Int. f(x) >= 0

// Ayrıca iyi: çoklu örüntü tetikleyicisi, x'in örneklemeden önce
// HER İKİ konumda da eşleşmesi gerektiği anlamına gelir.
@trigger(f(x), g(x))
ensures forall x: Int. f(x) >= g(x)

// En kötüsü: tetikleyicisiz niceleyici içinde niceleyici.
// Çözücü genellikle `unknown` ile vazgeçer.
ensures forall x: Int. forall y: Int. P(x, y)
```

`@trigger` özniteliği Verum doğrulamasındaki tek en etkili performans
düğmesidir. Onu öğrenin.

### 4.1 Tetikleyici tanılamaları (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum, niceleyici tetikleyicilerine yapısal doğrulama uygular.
Hem otomatik çıkarılan tetikleyiciler hem de kullanıcı tarafından
sağlanan `@trigger(…)` ifadeleri üç biçim düzeyindeki kusura karşı
denetlenir — SMT-LIB / Simplify literatürünün "tetikleyici sessizce
ateşlenmeyecektir" şeklinde işaretlediği katalogla aynıdır:

| Kod   | Kusur                                         | Düzeltme                                                 |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | Bağlı değişken başvurusu yok                  | Tetikleyici hiçbir niceleyici değişkeninden bahsetmiyor — asla ateşlenmez. Genellikle sözdizimi hatalıdır; eşleştirmek istediğiniz dış kapsam terimi tetikleyicinin hedefi değildir. |
| W503  | Eksik bağlı değişkenler                       | Kısmi kapsama — listelenen değişkenlerden bahsedilmiyor. Çözücü bunları yalnızca bu tetikleyici üzerinden örnekleyemez. Bunları örüntüye ekleyin veya ikinci bir tetikleyici sağlayın. |
| W504  | Yorumlanmış baş (Interpreted head)            | Tetikleyicinin en dış başı `+` / `<=` / `=` / Boole birleştiricileridir. SMT çözücüleri asla yorumlanmış başlar üzerinde örnekleme yapmaz — tetikleyici ölü koddur. İşleneni yorumlanmamış bir işleve sarın veya tetikleyiciyi tamamen kaldırın. |

Doğrulama, çıkarılan her tetikleyici üzerinde koşulsuz çalışır —
binlerce tetikleyici üreten bir proje herhangi bir yapısal kusuru
anında görür. W kodlu tanılamalar CLI / LSP işleyicisinin tüketimi
için `tag()` + `summary()` taşır.

W504 karşı-örüntüsü örneği:

```verum
@trigger(x + y)   // YANLIŞ — `+` yorumlanmıştır; tetikleyici
                  // asla ateşlenmez.
ensures forall x, y: Int. x + y == y + x
```

Yeniden yazım:

```verum
// Çözücünün üzerinde örnekleme yapabileceği bir şey olması için
// yardımcı bir yansıtılmış işlev kullanın.
public pure fn sum(x: Int, y: Int) -> Int { x + y }

@trigger(sum(x, y))
ensures forall x, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Somut iyileştirme reçeteleri {#5-concrete-remediation-recipes}

### 5.1 "Çözücü `unknown` döndürdü" {#5-1-solver-returned-unknown}

Buradan başlayın:

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Hâlâ `unknown` ise şunlardan biri:

1. Niceleyicilere `@trigger` öznitelikleri ekleyin.
2. Özyinelemeli bir yükleme özyinelemeli olmayan bir formülasyon verin
   ya da onu yansıtılmamış bırakıp garantisini açık bir `requires` /
   `ensures` olarak belirtin.
3. Yapılandırılmış bir kanıt bloğundaki `have` adımlarıyla
   yükümlülüğü alt hedeflere bölün.
4. Kanıt gerçekse ancak tek çözücü sezgisel olarak başarısız oluyorsa
   `--strategy thorough` düzeyine yükseltin (portföy yarışı + daha
   uzun zaman aşımı).

### 5.2 "Kanıtım CI'da yavaş" {#5-2-my-proof-is-slow-in-ci}

Her iki tarafta da `verum version --verbose` ve `verum smt-info`
çıktılarını denetleyin. Araç zinciri sapması veya farklı doğrulama
bütçeleri "yerelde hızlı, CI'da yavaş" durumunun en yaygın
nedenleridir. CI'da kesin `verum` araç zinciri sürümünü sabitleyin ve
`Verum.toml` içinde açık `[verify.profiles.ci]` bütçeleri bildirin:

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 "Yüklem hiçbir anlam ifade etmiyor gibi görünüyor" {#5-3-the-predicate-seems-to-mean-nothing}

Hiç yansıtılmamış bir yüklem üzerindeki bir hedef zor değildir —
kısıtlanmamıştır ve gerçekte açık olan bir yükümlülükle aynı şekilde
başarısız olur. Önce `VERUM_TRACE_PROOFS=1` çalıştırın ve yansıma
uyarılarını kontrol edin: atlanan bir girdi onu düşüren yaprağın
adını verir. Kısıtlanmamış bir hedef için çözücüyü ayarlamak yanlış
katmanda harcanan zamandır.

### 5.4 "Portföy uyuşmazlığı" {#5-4-portfolio-disagreement}

`Certified` stratejisi her iki arka ucun da uzlaşmasını gerektirir.
Uyuşmazlık varsa:

```bash
verum verify --mode proof <target> --compare-modes
```

Bu, derlemeyi başarısız kılmadan uyuşmazlığı günlüğe kaydeder;
böylece bir çözücünün hatalı mı olduğunu yoksa kodlamanın belirsiz mi
olduğunu inceleyebilirsiniz. Yaygın nedenler: her bağdaştırıcı
tarafından farklı işlenen doğrusal olmayan aritmetik ya da her
çözücünün sembolünü kendi tarzında yorumlanmamış bıraktığı
yansıtılmamış kullanıcı tanımlı işlev.

### 5.5 "Yükümlülük başına zaman aşımı" {#5-5-timeout-per-obligation}

`--timeout` ile artırın. Ancak önce yükümlülüğün gerçekten
kanıtlanabilir olduğunu doğrulayın:

```bash
verum verify --solver portfolio --timeout 600
```

Her iki arka uç genelinde 600 saniye içinde kapanamıyorsa yükümlülük
muhtemelen karar verilebilir SMT'nin ötesindedir — yapıya (bir
`proof by induction(…)` bloğu) veya bir çerçeve aksiyomuna
ihtiyacınız vardır.

### 5.6 "Bir satır değiştirdim ve şimdi 100 yükümlülük başarısız oluyor" {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Değişikliğinizle ilgili bir şey ortak bir lemmayı veya değişmezi
geçersiz kıldı. Önceki commit'e kıyasla hangi yükümlülüklerin gerilediğini
görmek için şunu kullanın:

```bash
verum verify --diff HEAD~1
```

Tek sorumluluk kuralı tam olarak bir değişmez değişikliği eklediğinizi
söyler; çıktı ise değiştirdiğiniz o bir şeye hangi 99 yükümlülüğün
bağlı olduğunu gösterir.

### 5.7 "Kanıt yerelde çalışıyor ancak stdlib yükseltmesinden sonra başarısız oluyor" {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

stdlib tarafından otomatik kaydedilen iyileştirme aksiyomları
sürümler arasında değişir. stdlib sürümünü sabitleyin ve her sürüm için
geçiş kılavuzunu kullanın.

---

## 6. Önbellekleme {#6-caching}

Verum, SMT sonuçlarını iki düzeyde önbelleğe alır:

1. **Oturum içi**: Her `verum verify` çalıştırması, SMT-LIB karma
   değeri önceki bir sorguyla eşleşen yükümlülüklerin çözümlerini
   hatırlar. Varsayılan olarak etkindir.
2. **Oturumlar arası**: `target/smt_cache/` aynı eşlemeleri
   çağrılar arasında saklar. Varsayılan olarak etkindir;
   `[verify] cache = false` ile devre dışı bırakabilirsiniz.

Önbellek isabet oranı `smt-stats` tarafından raporlanır. Sağlıklı bir
proje ısınma sonrasında >%40 isabet oranına sahip olur. Önbellek
isabet oranınız düşükse:

- `obligation_hash` değerlerinin kararlı olduğunu kontrol edin —
  bunlar SMT-LIB kanonikleştirmesine bağlıdır. Kararsız tanımlayıcılar
  (örneğin kullanıcı kodundaki taze `Skolem_<n>` sabitleri)
  önbelleklemeyi bozar.
- `--no-cache` geçirmediğinizden emin olun.

### 6.1 Önbellek geçersiz kılma {#6-1-cache-invalidation}

Önbellek girdileri şu durumlarda geçersiz kılınır:

- SMT arka ucu sürümü değiştiğinde.
- Formülün yükümlülük karma değeri eşleşmediğinde.
- Çekirdek sürümü yükseldiğinde (şema değişikliği).
- `verum smt-stats --reset` ile elle sıfırlandığında.

---

## 7. Tek bir yükümlülüğün profilini çıkarma {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Tekil denetimler hızlı ancak komut yavaşsa `timings.analysis_secs`
(yükleme ve tür denetimi), `timings.preparation_secs` (kanıt
kurulumu) ve `timings.verification_secs` (denetim) değerlerini
karşılaştırın. Bunlar birlikte `total_time_secs` değerini oluşturur.

Doğrulama aşaması, sözleşmeler (`contract_solver_secs`) ve işlev
gövdeleri (`body_solver_secs`) için doğrudan çözücü çağrılarını
içerir. Her iki alan da `timings` altındadır. Bunları toplama
eklemek o süreyi iki kez saymak olur.

Uçbirim en fazla on satır gösterir. `timings.obligations`, başarısızlıklar
dahil kaydedilen tüm denemeleri içerir. Her `name`, `sort.ensures[0]`
veya `sort.body obligations` gibi bir denetimi tanımlar ve `secs`
süresini verir. Hiç tekil denetim kaydedilmemişse uçbirim işlev
toplamlarına geri döner.

### 7.2 SMT hata ayıklama yan kanalları {#7-2-smt-debugging-side-channels}

Üç ortam değişkeni anahtarı tanılama çıktısını kontrol eder (CLI
bayrakları veya kullanıcı tarafından dışa aktarılır):

| Ortam değişkeni         | CLI bayrağı             | Etki                                                      |
|-------------------------|-------------------------|-----------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`    | `--dump-smt DIR`        | Her çözücü sorgusu `DIR/<prefix>-<NNNNN>.smt2` olarak yazılır. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`     | `[→]` gönder + `[←]` al satırları stderr'e aktarılır.    |
| `VERUM_LSP_MODE`        | `--lsp-mode`            | Doğrulama tanılamaları stdout üzerinde satır sonuyla ayrılmış JSON olarak yayılır. |

Her üçü de **yalnızca kullandığın kadar öde** ilkesiyle çalışır:
doğrulama motorları ortam değişkeni denetiminde tanılama çağrılarını
kısa devre yapar; böylece CI varsayılanı (hiçbir ortam değişkeni
ayarlı değilken) gözlemlenebilir hiçbir ek yük ödemez. Tüm iç
motorlar aynı `solver_diagnostics` yardımcılarından geçer — tek bir
IDE bağdaştırıcısı özel durum yazmadan tanılama çıktısını tekdüze
biçimde tüketebilir.

### 7.3 Gidiş-dönüş uyumlu dökümler {#7-3-round-trippable-dumps}

`--dump-smt` çıktısı doğrudan yeniden oynatılabilir:

```bash
verum verify --dump-smt /tmp/queries src/
# … sorgular /tmp/queries/query-*.smt2 konumuna döküldü …

verum verify --check-smt-formula /tmp/queries/query-00042.smt2
# sat
```

Belirli bir yükümlülük yavaş olduğunda ve her seferinde tam Verum
ardışık düzenini çalıştırmadan çözücü bayrakları üzerinde yineleme
yapmak istediğinizde bu döngüyü kullanın.

---

## 8. Yavaşlığın doğru yanıt olduğu durumlar {#8-when-slow-is-the-right-answer}

Bazı yükümlülükler gerçekten pahalıdır. Örnekler:

- **Katmanlar arası kanıtlar** (farklı bir katmandan kategori teorisi
  aksiyomu çağıran fizik düzeyinde bir teorem) `Certified` stratejisinde
  10s–60s sürebilir. Bu, çapraz doğrulamanın maliyetidir.
- Eşzamanlı veri yapılarındaki **büyük durum değişmezleri** —
  teori birleşimi önemsiz değildir.
- 5+ derinlikteki **iyileştirme zincirleri** — geçişli olarak açılan
  yüklem büyür.

Kaçış vanası **strateji düşürmedir** (strategy demotion): bu
yükümlülüğü CI'da `Formal` stratejisinde (hızlı derleme), yalnızca
sürüm dallarında `Certified` stratejisinde çalıştırın. `verum.toml`
içinde dosya bazında yapılandırın:

```toml
[[verify.override]]
path = "src/foundations/*"
strategy = "certified"
timeout = 600
```

---

## 9. Uygulamalı örnek: yavaş bir kanıtı optimize etme {#9-worked-example-optimising-a-slow-proof}

`verum verify` şunu raporladı diyelim:

```
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Adım 1** — yükümlülüğü dökün:

```bash
verum verify --dump-smt target/dump --function sort_preserves_length
```

**Adım 2** — `target/dump/sort_preserves_length.smt2` dosyasını
inceleyin. Şunları arayın:

- Sınırsız niceleyici derinliği.
- Yansıtılmış tanımlar — hedefin ulaştığı her yüklem için bir
  `(declare-fun …)` artı onun `(assert (forall …))` ifadesi.
- `forall` yan tümcelerinde eksik tetikleyici ipuçları.

**Adım 3** — tetikleyicileri ekleyin:

```verum
@trigger(length(sort(xs)), length(xs))
theorem sort_preserves_length():
    forall xs: List<Int>. length(sort(xs)) == length(xs)
{
    proof by induction
}
```

**Adım 4** — yeniden doğrulayın:

```bash
verum verify sort_preserves_length
```

Süre 142 ms'ye düşer. Gelecekteki okuyucuların neden orada olduklarını
bilmesi için tetikleyicileri bir yorumla belgeleyin.

---

## 10. Ayrıca bkz. {#10-see-also}

- [SMT yönlendirme](./smt-routing.md) — hangi arka ucun neden
  seçildiği.
- [İyileştirme yansıması](./refinement-reflection.md) — hangi
  işlevlerin neye yansıdığı ve parçanın nerede bittiği.
- [CLI iş akışı](./cli-workflow.md) §6–7 — `smt-stats` /
  `smt-info` komutları.
- [Karşı örnekler](./counterexamples.md) — bir kanıt yavaşlamak yerine
  *başarısız olduğunda*.
