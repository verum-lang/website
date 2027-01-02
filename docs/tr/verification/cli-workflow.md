---
sidebar_position: 13
title: "CLI İş Akışı"
description: "Verum sözleşmelerini denetleyin, başarısız kanıtları tanılama ile inceleyin ve JSON raporlarını CI ortamında güvenle kullanın."
locale: "tr"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/tr/docs/verification/cli-workflow"
---

# CLI İş Akışı {#cli-workflow}

Sözdizimi ve tür hatalarını yakalamak için `verum check` ile başlayın. Sözleşmenin kendisini sınamak için `verum verify` kullanın. [Çözümlü örnek](#4-typical-invocations), geçerli bir sonkoşulu, bozuk bir sonkoşulu ve sıfıra bölme durumunu aynı CLI üzerinden izler.

## Hızlı başlangıç {#quick-start}

`verum check`, `verum verify` ve `verum run --interp` komutlarını sırayla sınamak için bu bağımsız modülü kaydedin:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Komut genel bakışı {#1-command-overview}

Düzenleme sırasında `check` ve `verify` kullanın. Daha geniş bir inceleme için proje üzerinde `analyze`, güven varsayımları üzerinde ise `audit` çalıştırın. `smt-info` kullanılabilir çözücüleri açıklar, `smt-stats` ise telemetriyi okur. Tam araç seti için [CLI komutları](../tooling/cli.md) sayfasına bakın.

## 2. `verum check` — Dosyalar ve projeler {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Bayraklar {#flags}

Bir dosya için `--parse-only` ayrıştırmadan sonra durur. Betik sözdizimi gerektiren bir dosya için `--script`, çalışma alanı için `--workspace` kullanın. Bu iki bayrak bir arada kullanılamaz.

### Çıkış kodları {#exit-codes}

Başarılı bir denetim `0` döndürür. Bir dosyanın ayrıştırılması veya tür denetimi sırasında oluşan bir derleme hatası `101` döndürür. Diğer tüm sıfır dışı çıkışları ayrı bir hata olarak değerlendirin ve tanılamayı okuyun.

## 3. `verum verify` — Sözleşmeler ve teoremler {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

`FILE` verildiğinde doğrulayıcı tek bir dosyayı çözümler. Bir bildirimi seçmek için `--function NAME` kullanın. Yol belirtmeden komutu proje kökünden çalıştırın. Ayrı raporlar için her dosyaya kendi çağrısını ve çıktı yolunu verin.

### Doğrulama kipleri {#mode-flags-layer-1-verificationlevel}

Varsayılan `--mode proof` kipidir. İlgili stratejiyi seçmek için `thorough` veya `certified` kullanın. Bir dosya için `cubical` ve `dependent` da kanıt yolunu seçer. Projenin `runtime` kipi sözleşmeleri kanıtlamadan bir denetim çalıştırır.

### Strateji seçimi {#strategy-flags-layer-2-verifystrategy}

`verum verify`, `--mode static` seçeneğini reddeder ve `--strategy` seçeneğine sahip değildir. Bildirim başına `@verify(...)` isteklerini incelemek için [merdiven dağıtımı](#ladder-dispatch-ladder) kullanın.

### Çözücü seçimi {#solver-selection}

`--solver auto` varsayılandır. Yetenek tabanlı yönlendirme için `--solver capability` veya çeşitli stratejiler istemek için `--solver portfolio` kullanın. Çalıştırmaları karşılaştırırken seçimi kaydedin.

### Zaman aşımı ve bütçe {#timeout-and-budget}

`--timeout 60` saniye cinsinden bir çözücü zaman aşımı ayarlar. `--budget 5m` bir proje çalıştırmasını sınırlar; hâlihazırda süren bir sorgu daha sonra tamamlanabilir. `FILE` ile birlikte CLI uyarı verir ve `--budget` seçeneğini yoksayar.

### Karşı örnekler {#counterexamples}

`failed` sonucu `counterexample` içinde metinsel bir model içerebilir. Değerleri başarısız olan koşula göre kontrol edin. Eksik bir model veya `timeout`, bir [karşı örnek](./counterexamples.md) oluşturmaz.

### Profilleme {#profiling}

`--profile` çözümleme, kanıt kurulumu ve doğrulama süresini ayırır. `--profile-obligation` ayrıca en yavaş on denetime kadar sıralar. Hem `--profile-obligation` hem de `--export PATH` profillemeyi etkinleştirir. Öneriler için `--show-cost` ekleyin.

### Dışa aktarma {#export}

`verum verify FILE --export report.json` bir doğrulama raporu yazar. Her çalıştırma için kaynak dosyadan ayrı, yeni bir yol kullanın. Erken hatalar önceki bir raporu dokunulmadan bırakabilir.

Proje raporu her dosyanın sonucunu `files[].status` alanında gösterir. İspat stratejisi `mode` alanında yer alır. `mode` değeri `compare` ise strateji `comparison_strategy` alanındadır. Süre sınırı nedeniyle bir dosya veya karşılaştırma adımı (`runtime_check`) atlanırsa ilgili durum `skipped_budget`, `budget_status` değeri ise `exhausted` olur. Tüm işlemler adım atlanmadan süre dolduktan sonra tamamlanırsa bu değer `exceeded` olur. Her iki durumda da çıkış kodu `105` olur.

`verum export` ve takma adı `verum export-proofs`, `typed-ir` ve `owl2-fs` biçimlerini destekler. Lean, Coq, Agda, Dedukti veya Metamath kanıt sertifikaları için istekler çıktı yazmadan önce `106` döndürür. Bkz. [kanıt dışa aktarımı](./proof-export.md).

### Karşılaştırma ve etkileşimli kipler {#comparison-and-interactive-modes}

Bir proje için `--compare-modes`, kanıt doğrulamasını tek başına denetimle karşılaştırır. `--interactive` ve `--interactive-tactic` aynı etkileşimli oturumu açar. Bu seçenekler için `FILE` belirtmeyin.

### Merdiven dağıtımı (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` proje dağıtıcısını ayrı çalıştırır. `theorems[].verdict` alanını okuyun. `open` ve `timeout` çalıştırmayı başarısız kılar. `dispatch_pending`, `thorough` ve `certified` için hata, diğer durumlarda uyarıdır. Yalnızca `closed` dağıtıcının yükümlülüğü kapattığı anlamına gelir.

Bildirilen stratejilerden biri `thorough` veya `certified` ise bekleyen teorem `pending_strict` sayacına yalnızca bir kez eklenir. `totals` içinde `dispatch_pending` sayısı `pending_strict` değerini içerir. `hard_failures` pozitifse çıkış kodu `105` olur. `hard_failures = open + timeout + pending_strict`.

### Kapanış önbelleği artımlı doğrulama (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Proje kipinde `--closure-cache` teorem önbelleklemesini ister. `--closure-cache-root PATH` dizini seçer ve yine önbellekleme ister. Yeniden kullanıma bir hızlanma atfetmeden önce çalıştırmaları aynı [girdiler](../tooling/incremental-cache.md) ile karşılaştırın ve gerçek önbellek isabetlerini kontrol edin.

### Hata ayıklama bayrakları {#debug-flags}

`--dump-smt DIR` ve `--solver-protocol` çözücü sorgularını incelemeye yardımcı olur. `--check-smt-formula FILE` ham bir SMT formülünü ayrı olarak denetler. `--smt-proof-preference` tek başına sertifika üretmez.

`--diff` ile gelen değişen dosya listesi yalnızca o dosyaların doğrulanacağını garanti etmez. İzolasyon önemli olduğunda komuta belirli bir yol verin.

### Çıkış kodları {#exit-codes-1}

Normal bir `verum verify FILE` çalıştırması başarı durumunda `0` döndürür. Başarısız yükümlülükler ve zaman aşımları dahil doğrulama hataları `105` döndürür. CLI, `105` döndürmeden önce JSON yazabilir. Geçersiz argümanlar gibi diğer hataların farklı kodları olabilir.

## 4. Üç doğrulama sonucunu okuma {#4-typical-invocations}

Bunu temiz bir dizinde `sample.vr` olarak kaydedin. Üç işlevin tamamı tür denetiminden geçer. Yalnızca ilki her yükümlülüğü karşılar.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Girdiyi denetleme {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Bu, doğrulayıcıyı çalıştırmadan önce kaynak hatalarını yakalar.

### 4.2 Değişmemiş değeri doğrulama {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

`0` çıkış kodunu ve `function` değeri `unchanged`, `status` değeri `proved` olan tek bir sonucu bekleyin. Gövde tam olarak vaat edilen değeri döndürür.

### 4.3 Sonkoşula meydan okuma {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

`broken` için `105` ve `failed` bekleyin. Gövde hâlâ `x` döndürür. `result = x` olan herhangi bir model katı eşitsizlikle çelişir. Çözücünün seçtiği herhangi bir tamsayı için bu ilişkiyi kontrol edin.

### 4.4 Gövdedeki bir hatayı bulma {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

`quotient` için `105` ve `failed` bekleyin. Açık bir sonkoşul olmasa bile bölme işlemi güvenli olmalıdır. Model `b = 0` değerini verir. Sıfır olmayan bir bölen gerektirip gerektirmeyeceğinize veya gövdede sıfırı işleyip işlemeyeceğinize karar verin.

Aşağıdaki alanlar `quotient.json` içindeki `results[0]` kaydından gelmektedir. Model metindir ve biçimlendirmesi değişebilir.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 CI ortamında bir değişikliği denetleme {#4-5-migration-audit}

Özgün dosyayı ve yalnızca bir koşulu değiştirilmiş bir kopyasını çalıştırın. Başarılı bir temel çizgi, değiştirilen bildirimde beklenen başarısızlık ve diğerleri için değişmeyen sonuçlar şartını arayın. Bir ayrıştırıcı hatası, zaman aşımı veya ilgisiz başarısızlık bu testi geçersiz kılar.

## 5. `verum analyze` — statik çözümleme paketi {#5-verum-analyze-static-analysis-suite}

`--escape`, `--context` veya `--refinement` ile başvuru kaçışını, bağlam kullanımını ve iyileştirme kapsamını inceleyin. Üçünü birden istemek için `--all` kullanın.

## 6. `verum smt-stats` — Çözücü istatistikleri {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` kaydedilmiş çözücü istatistiklerini okur. `--reset` öncesinde bunları kaydedin. Bir oturum özeti incelediğiniz dosyadan daha fazlasını içerebilir.

## 7. `verum smt-info` — arka uç tanılaması {#7-verum-smt-info-backend-diagnostics}

Aynı girdi yerel ortamda ve CI'da farklı sonuçlar verdiğinde `verum smt-info --json` çıktısını karşılaştırın.

## 8. `verum audit` — güvenilir-sınır dökümü {#8-verum-audit-trusted-boundary-enumeration}

Kanıt kalitesini incelemek için `verum audit --proof-honesty` ve varsayımları gözden geçirmek için `--framework-axioms` kullanın. Makine tarafından okunabilir denetim çıktısı için `--format json` seçin.

## 9. Yapılandırma dosyası başvurusu {#9-configuration-file-reference}

Projenin `verum.toml` dosyasında varsayılan bir bütçe belirleyin ve isteğe bağlı olarak adlandırılmış bir profilde bunu geçersiz kılın.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Bu proje profilini `verum verify --verify-profile release` ile seçin. Açıkça verilen bir `--budget` önceliklidir.

## 10. Birlikte çalışabilirlik {#10-interoperability}

### 10.1 Çıkış kodu sözleşmesi {#10-1-exit-code-contract}

CI'da süreç çıkış kodunu kontrol edin, ardından beklenen her bildirimi `results[].function` ile eşleştirin. `status` değerini kontrol edin ve varsa `diagnostic` alanını inceleyin. Eksik veya yinelenen sonuçları reddedin.

`proved` ve `tactic_checked` sonuçlarını ayrı sayın. `no_obligations`, kanıtlanacak bir şey olmadığı anlamına gelir. `assumed`, `admitted`, `skipped` ve `timeout` tamamlanmış bir kanıtı gösteremez.

Bir teorem `function` alanında `theorem workspace_window_fits` olarak görünebilir. Adı eşleştirirken öneki koruyun. Negatif bir test için `counterexample` alanının beklenen tanığı içerdiğini de doğrulayın.

`failed` toplamı üç sonucu içerir. Her bildirim için `results[].status` değerini kontrol edin. Bir `failed` satırı bir karşı örnek içerebilir. `interrupted` bir denetim erken durmuştur; `inconclusive` bir denetim ise iddiaya karar verememiştir. Her ikisi de iddiayı açık bırakır.

### 10.2 Eşleşen JSON biçimini okuma {#10-2-json-schema-stability}

`verify FILE --export PATH`, `results` ve toplu sayıları üretir. `verify --ladder --ladder-format json`, `theorems` ve `totals` üretir. `audit --format json` kendi biçimine sahiptir. `verum verify` genel bir `--json` bayrağına sahip değildir.

### 10.3 LSP ve Studio {#10-3-lsp}

`--lsp-mode` veya `VERUM_LSP_MODE` her satırda bir JSON tanısı üretir. `--export` ve normal çıkış kodları geçerliliğini korur. Karşılaştırma olmadan `--mode runtime` ile proje denetlenirken CLI düz metin üretir ve `--budget` ile `--export` seçeneklerini yok sayar.

[Studio](../tooling/studio.md), tekil kanıt denetimleri için `verum-source-replay` kullanır. Seçili bildirim ve profilini ayrı herhangi bir CLI raporunun yanında kaydedin.

## 11. Hızlı sorun giderme tablosu {#11-troubleshooting-quick-table}

| Belirti | Eylem |
| --- | --- |
| Rapor yok | Hedef dizini, kaynak tanılamalarını ve LSP kipini kontrol edin. |
| Beklenmeyen başarı | Bildirim adını kontrol edin ve `no_obligations` veya boş bir sonuç kümesi arayın. |
| Yavaş doğrulama | Çözücü süresini çözümleme ve kurulumdan ayırmak için `--profile-obligation` kullanın. |
| Eksik sertifika | İstenen biçimi ve `106` için tanılamayı kontrol edin. |

## 12. Ayrıca bkz. {#12-see-also}

- [Kademeli doğrulama](./gradual-verification.md)
- [Güvenilir çekirdek](./trusted-kernel.md)
- [SMT yönlendirme](./smt-routing.md)
- [Karşı örnekler](./counterexamples.md)
- [Araçlar → CLI](../tooling/cli.md)
