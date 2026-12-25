---
id: "page:/tr/blog/ai-agents-tests-and-proofs"
slug: "/tr/blog/ai-agents-tests-and-proofs"
title: "Her girdi durumunu geçen bir yapay zeka yamasını incelemek"
description: "Bir dal düzenlemesinden sonra sekiz doğrulamanın tamamı geçer. Bunun yerine tek bir doğrulamayı bozduğunuzda bile kanıt hâlâ geçer. Her iki sonucu da Verum’da yeniden üretin."
publishedAt: "2026-10-28"
authors: ["Verum Ekibi"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "tr"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Her girdi durumunu geçen bir yapay zeka yamasını incelemek {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum Mühendislik Blogu](/tr/blog) · 3 / 3 · *Yayınlanma: 2026-10-28 · Verum Ekibi*

Bu inceleme alıştırmasını bir kodlama ajanıyla deneyin. `if ready && requested` ifadesini `if requested` olarak sadeleştirmenin güvenli olup olmadığını sorun. Bunun lehine öne sürülecek bariz argüman, bir yardımcı işlevin sonucu hesaplarken zaten `ready` değerini denetlediği ve testlerin üç Boole girdisinin her birleşimini kapsadığıdır.

Aşağıdaki örnekte, düzenlenen program gerçekten de sekiz doğrulamanın tamamını geçer. Doğrulayıcı, bu girdilerden ikisi için yardımcı işlevin sözleşmesini ihlal eden bir çağrı tespit eder. Her iki sonucu da yeniden üretebilir, ardından yalnızca tek bir doğrulamayı bozarak deneyi tersine çevirebiliriz.

## Eksiksiz bir dönüş değerleri tablosu {#the-feedback-loop-can-validate-its-own-misunderstanding}

Bu [Verum örneğini](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) `contracted_transition.vr` olarak kaydedin. Giriş noktası, `publish` işlevine giden her girdiyi bir kez sınar. Buradaki yayımlama yalnızca bir Boole kararıdır. İşlemden dışarı hiçbir mesaj çıkmaz.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Birindeki hatanın bir sonraki sonucu gizlememesi için üç komutu ayrı ayrı çalıştırın.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Program `contracted-transition: all input cases passed` çıktısını verir. [Doğrulama raporu](/tr/docs/architecture/verification-pipeline) üç adet kanıtlanmış işlev ve `main: no obligations` gösterir. Bu son satırı aklınızda tutun.

## Bir korumayı kaldırın {#more-execution-is-not-necessarily-more-discrimination}

`publish` içinde yalnızca şu değişikliği yapın ve üç komutu da tekrarlayın.

```diff
-    if ready && requested {
+    if requested {
```

`check` başarıyla tamamlanır. Yorumlayıcı birebir aynı mesajı yazdırır. Doğrulama raporunda `finish` ve `checked_finish` hâlâ geçer. Hata `publish` içindedir.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Üç argümanlı bir işlev için verilen karşı örnekte `accepted` neden eksiktir? Doğrulayıcının bize verdiği iki değeri yerine koyalım.

| `accepted` | Özgün yol | Düzenlenen yol | İkisinin dönüş değeri |
|---|---|---|---|
| `false` | Çağrıyı atla | `checked_finish(false, false)` | `false` |
| `true` | Çağrıyı atla | `checked_finish(false, true)` | `false` |

Her iki çağrı da daha `accepted` değerinin bir önemi kalmadan `requires ready` koşulunu ihlal eder. Yorumlayıcı çalıştırmasında, `finish` içinde `ready && accepted` ifadesini değerlendirmek yine `false` üretir. Üçüncü ve dördüncü doğrulamaların beklediği de tam olarak budur. Bu tabloya daha fazla satır eklemek yolları birbirinden ayırt edemez.

Peki ajan her iki yardımcı işlevden de `requires ready` koşulunu silerse ne olur? Bu, her çağırıcının neler yapabileceğini değiştirir. Ayrıca yeni bir yükümlülük oluşturur. `finish(false, true)` için gövde `false` üretirken `ensures result == accepted` koşulu `true` gerektirir. Sözleşmedeki bir değişiklik kendi ayrı incelemesini gerektirir.

## Bunun yerine testi bozun {#the-evaluator-itself-can-be-wrong}

Özgün dalı geri yükleyin. `main` içinde yalnızca son doğrulamayı değiştirin.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Bu kez yorumlayıcı doğrulamada durur. Doğrulayıcı yine üç adet kanıtlanmış işlev ve `main: no obligations` bildirir. Doğrulama yanlış yanıtı istemektedir. Üç işlev üzerindeki sözleşmelerin hiçbiri değişmemiştir.

Sonuçlar yan yana şu şekildedir. Her düzenleme özgün dosyadan başlar.

| Kaynak | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Özgün | Geçer | Sekizinin tamamı geçer | Üçü kanıtlandı |
| `ready &&` kaldırıldığında | Geçer | Sekizinin tamamı geçer | `publish` içinde çağrı ön koşulu başarısız |
| Son doğrulama tersine çevrildiğinde | Geçer | `main` içinde doğrulama başarısız | Üçü kanıtlandı |

Bu iki küçük düzenleme, inceleme prosedürünün kendisini test eder. Otomasyonunuz bunlardan herhangi birini kabul ediyorsa, hangi gözlemin eksik kaldığını anlayabilirsiniz.

## Tek bir bildirim için kanıtları inceleyin {#the-verum-workflow-we-want-to-make-ordinary}

Çağrıyı incelemenin ikinci bir yolu daha vardır. Bu yol için `jq` ve ayrı [yerel kaynak kanıt yeniden oynatma çalışanı](/tr/docs/tooling/native-proof-replay) gerekir. Üç raporun tamamını saklamak için aşağıdaki bloğu `contracted_transition.vr` dosyasının her sürümü adına ayrı bir dizinde çalıştırın.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Özgün dosya için sonuç, `accepted` değerinin `true` olduğu `verified` durumudur. Seçilen işlevin sekiz girdi durumu vardır. Rapor beş yükümlülük listeler. Bunların üçü `function_contract` girdisidir. İki `body_call` girdisi ise `publish` içinden `checked_finish` işlevine ve `checked_finish` içinden `finish` işlevine yapılan çağrıları tanımlar. Bunlar kaynaktaki iki çağrı noktasıdır. Tablomuzdaki iki satır ise aynı noktaya ulaşan farklı girdilerdir.

Değiştirilen dal `rejected`, `false` olarak ayarlanmış `accepted` ve `type_mismatch` tanı kodunu üretir. Mesaj, `publish` içindeki `BodyCall` yükümlülüğünün adını verir. Kaynak kod `verum check` aşamasını zaten geçmişti. Buradaki uyuşmazlık, yerel denetleyici bir kanıtı denetlerken ortaya çıktı.

Tersine çevrilmiş doğrulamaya sahip dosya hâlâ `verified` sonucunu verir. Tam raporlardaki `source.sha256` ve `source.span.sha256` alanlarına bakın. Seçilen bildirimin özeti aynı kalırken dosyanın özeti değişmiştir. `main`, `publish` işlevini çağırır. `publish` işlevini ve ulaştığı yardımcı işlevleri denetlemek, onu çağıranın beklentilerini denetlemez.

## Bir ajandan ne istenmelidir {#what-exists-and-what-remains-to-build}

Kanıtı reddeden de dahil olmak üzere üç çalışan işlemin tamamı 0 çıkış koduyla sonlandı. İsteği ve tam yanıtı; birebir kaynak kod, araç kimliği ve çıkış durumu ile birlikte saklayın. Seçilen bildirimi ve kararı denetleyin. Negatif bir testin amacı hatalı bir çağrıyı ortaya çıkarmaksa, o çağrıya ait tanı çıktısını mutlaka isteyin. Desteklenmeyen sözdizimi veya bir kaynak sınırı, deneyi sonuçsuz bırakır.

Bu yama için ajandan, korumanın çağrı noktasında `ready` koşulunu nasıl sağladığını göstermesini isteyin. Özgün koruma bunu sağlar. Önerilen değişiklik bunu sağlayamaz. Yukarıdaki satırlardan herhangi biri, her dönüş değeri eşleşse bile yamanın neden reddedilmesi gerektiğini açıklamak için yeterlidir.

[Bağlantı noktası örneği](/tr/blog/verum-examined), bir sözleşmenin gereksinimin tamamını yakalayıp yakalamadığını sınar. [Kurtarma örneği](/tr/blog/architecture-as-types) ise iki yeniden denemenin farklı işler yaparak nasıl aynı sürüm numarasını üretebileceğini gösterir.
