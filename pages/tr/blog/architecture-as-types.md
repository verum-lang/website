---
id: "page:/tr/blog/architecture-as-types"
slug: "/tr/blog/architecture-as-types"
title: "Önbellek 42 diyor. Yeniden başlatmadan ne sağ kalır?"
description: "Bir yazma işlemini çok erken onaylamak için Verum testinde tek bir satırı taşıyın. Ardından yalnızca istek anahtarını kaybedin ve yeniden denemenin neden 43. sürümü oluşturacağını görün."
publishedAt: "2026-04-25"
authors: ["Verum Ekibi"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "tr"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# Önbellek 42 diyor. Yeniden başlatmadan ne sağ kalır? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum Mühendislik Blogu](/tr/blog) · 2 / 3 · *Yayınlanma: 2026-04-25 · Verum Ekibi*

```text
queued cache=42 recovered=41 ack=true
```

Bu satır, başarısız olan bir Verum testinden geliyor. Bir istemci 42. sürüm için onay aldı. Önbellek üzerinden yapılacak bir okuma 42 döndürür. Yalnızca işlenmiş (committed) satıra erişimi olan bir okuyucu ise 41 alır.

Bu tutarsızlığı üretmek tek bir kod satırı alır. Onayı işleme (commit) adımının ötesine taşıyacağız, ardından belgeyi koruyan ancak yeniden denemeyi yönetmek için gereken bilgiyi kaybeden ikinci bir değişiklik deneyeceğiz. Deney tamamen bellekte çalışır. Her kesintiden tam olarak hangi durumun sağ kalacağını biz seçeriz.

## İstemciye ne söz verildi? {#start-with-questions-the-system-must-answer}

Tek bir belge ve tek bir yazıcı ele alalım. 41. sürüm `"red"` içerir. Anahtarı 7 olan bir istek, bunu `"blue"` ile değiştirmeyi ister. Daha sonra yapılan başka bir düzenleme yoktur. Üç şey istiyoruz.

- İstemci başarı yanıtı aldığında, kurtarma işlemi `"blue"` gövdesiyle birlikte 42. sürümü döndürmelidir.
- İstemci yanıtı kaçırırsa, aynı anahtar ve gövdeyle işlenmiş bir isteği yeniden denemek 42. sürümü yeniden kullanmalıdır. Farklı içerikle gelen aynı anahtar ise bir çakışma (conflict) üretmelidir.
- Kesintisiz yolda istemci gerçekten bir yanıt almalıdır. Sessizlik, ilk koşulu sağlamayı fazla kolaylaştırırdı.

Sürümün, anahtarın ve gövdenin tek bir atomik işleme (commit) adımını modelleyeceğiz. Önbellek, önerilen satırı tutar. Simüle edilmiş bir kesintiden yalnızca `saved` sağ kalır. İstemci kendi gözlemi olan `ack` değerini saklar; böylece yazıcıdaki bir arıza, istemcinin halihazırda aldığı bir sözü silemez.

## Yazma işleminde üç noktada durun {#architectural-analysis-has-a-model-boundary}

Boş bir dizinde `tests/recovery.vr` dosyasını oluşturun. `probe` işlevine yapılan her çağrı, yazma işlemi orada dursaydı iki okuyucunun ne göreceğini sorar. Ardından yürütme devam eder; böylece aynı çalıştırma bir sonraki kesinti noktasını da kapsar. Yeniden deneme işlevi yalnızca sağ kalan satırı ve gelen isteği alır. Sonucu, bir sonraki adımda ne yapılacağını açıklar.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

Yorumlayıcı üç satır yazdırır ve başarıyla sonlanır.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

İlk iki satıra bakın. Yanıt bekleyen bir istemci her iki durumda da aynı şeyi görür. Önbelleği kullanan bir okuyucu da öyle. Yine de yeniden deneme farklı bir iş yapmak zorundadır. İşlemeden önce 42. sürümü eklemelidir. İşledikten sonra 42’yi yeniden kullanmalıdır. Yalnızca yeniden denemenin döndürdüğü sayıyı denetleyen bir test bu ayrımı kaçırabilir. Doğrulamaların hem varyantı hem de taşıdığı veriyi, yani `Append(42)` veya `Reuse(42)` değerini denetlemesinin nedeni budur.

## Önbellek okumasının yanlış bir güvence vermesini sağlayın {#three-axes-three-different-obligations}

`ack = true;` satırını `main` işlevinin sonundan hemen `probe("queued", cache, saved, ack);` çağrısının öncesine taşıyın. Onu izleyen her iki yoklamayı da koruyun ve komutları yeniden çalıştırın.

Kaynak kod hâlâ `check` aşamasından geçer. Yorumlayıcı bu yazının en başındaki satırı yazdırır ve 1 çıkış koduyla sonlanır. `warm` üzerindeki doğrulama başarılı olur. `if ack` içindeki ilk doğrulama, `cold` hâlâ 41 olduğu için başarısız olur. Başarılı bir yanıtın tanımladığı veriden daha uzun yaşayabileceği tam aralık burasıdır.

Bunu bir [proje testi](/tr/docs/tooling/testing) olarak tutmak için, `tests` dizininin yanına `Verum.toml` adlı bir dosya ekleyin.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

Test çalıştırıcısı bir adet tam dosya testi bulur. Erken yanıtla birlikte `probe` içinde bir başarısızlık bildirir. Satırı özgün konumuna geri taşıyın ve testi yeniden çalıştırın. Bir başarılı test bildirmelidir. Eksik bir bildirim (manifest) dosyası, program çalışmadan önce keşfi durdurur.

## Yalnızca anahtarı kaybedin {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Başarılı olan sürümden başlayarak `saved = cache;` satırını `saved = Row { version: 42, key: 6, body: "blue" };` ile değiştirin. Yorumlayıcıyı yeniden çalıştırın. Yazdırılan ilk iki satır, başarılı çalıştırmadakilerle birebir aynı görünür. Artık `Reuse(42)` bekleyen doğrulama başarısız olur.

Sağ kalan satır bir önceki isteğin anahtarını taşır. 7 numaralı anahtar tekrar geldiğinde `retry` ilk dalı seçer ve `Append(43)` önerir. Sürümü ve gövdeyi denetleyen yeni bir okuyucu bile kayıp anahtarı gözden kaçırırdı. İsteğin kaydını sonucuyla birlikte işlemenin (commit) bir nedeni de budur.

Atamayı geri yükleyin ve `ack = true;` satırını tamamen kaldırmayı deneyin. `probe` çağrılarının üçü de tamamlanır. Sondaki `assert(ack)` başarısız olur. O son doğrulama, bu programdaki belirli başarılı yolu denetler. Gerçek bir istemcinin beklemesi gereken süreye ilişkin bir sınır ise ayrı bir test gerektirir.

## Mimari bir bildirim neyi güvence altına alır? {#what-the-compiler-actually-checks}

Yukarıdaki iki değişiklik işlemlerin sırasıyla ve bir satırın içeriğiyle ilgilidir. Yazma iznini birebir aynı tutarak her ikisini de yapabilirsiniz. Bir [mimari türün](/tr/docs/architecture-types/primitives) kapsamını görmek için aşağıdaki bildirimi ayrı olarak `publisher.vr` adıyla kaydedin.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

`modules` dizisinde `example.publisher` öğesini bulun. `annotated` bayrağı `true` değerindedir ve `shape.requires`, `versions` adlı veritabanına yazma erişimini kaydeder. Bu dosya, hiçbir yazıcı gerçekleştirimi olmadan dahi geçer.

`Lifecycle.Definition` değerini `Lifecycle.Theorem("1.0")` olarak değiştirin ve komutu yeniden çalıştırın. Denetleyici `CveIncomplete` bildirir. Bu yaşam döngüsü yapıcı bir tanık (constructive witness), bir doğrulama stratejisi ve çalıştırılabilir bir yapıt gerektirir. Yalnızca etiketi değiştirmek bunların hiçbirini sağlamaz. Kanıtın yazıcının hangi özelliğini ortaya koyması gerektiğini yine de belirtmeniz gerekir.

## Gerçek bir yazıcı nerede kesintiye uğratılmalı? {#the-direction-less-annotation-stronger-correspondence}

Modelde tek bir atama tüm satırı kurtarılabilir kılar. Gerçek bir depolama testinde, önemsediğiniz arıza durumu için bu sonucu vaat eden sözleşmeye sahip işlemi belirleyin. Yazıcıyı o işlemin her iki tarafında da duraklatın. Her türlü yanıtı yazıcının dışında kaydedin, yazıcıyı kesintiye uğratın, ardından yeni bir okuyucu açarak sürümü, içeriği ve yeniden deneme kararını denetleyin. İşleme (commit) sonrasında yanıtı kaybeden bir çalıştırmayı da dahil edin.

Örnek hiçbir zaman `fsync` çağırmaz ya da bir dosyaya yazmaz. Bir süreci yeniden başlatmak, işletim sisteminin önbelleğe alınmış yazma işlemlerini bozulmadan bırakabilir. Güç kesintisine dair bir iddia, diske boşaltılmamış yazma işlemlerini atabilen bir test ortamı gerektirir. Ayrıca daha sonraki düzenlemelere izin verildiğinde, yalnızca en son istek anahtarını saklamak artık daha eski yeniden denemeleri tanımak için yeterli olmaz.

[Port örneği](/tr/blog/verum-examined), görünüşte makul bir sözleşmenin işe yaramaz bir işlevi nasıl kabul edebileceğini gösterir. [Bir sonraki yazı](/tr/blog/ai-agents-tests-and-proofs), bir inceleyicinin her dönüş değerini denetledikten sonra bile neleri gözden kaçırabileceğini sorgular.
