---
sidebar_position: 20
title: "SMT sertifika incelemesi"
description: "Verum dokümantasyonu: SMT sertifika incelemesi."
locale: "tr"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/tr/docs/tooling/cert-replay"
---

# SMT sertifika incelemesi {#smt-certificate-inspection}

`verum cert-replay`, SMT sertifika biçimlerini inceler ve bağdaştırıcı sonuçlarını toplar. Yalnızca çekirdek (`kernel_only`) bağdaştırıcısı gövde hash’ini, tanınan kuramı, sözdizimini ve kayıtlı kural adlarını denetler. Her çıkarımın öncüllerinden sonucuna mantıksal geçerliliğini **doğrulamaz**. Başarılı sonucu `Accepted` değil, `StructuralOnly` olur.

Bir sertifika yanlış bir sonuç ve yeni hesaplanmış, kusursuz eşleşen bir hash içerebilir. Benzer şekilde, `refl` adını tanımak, sonucundaki iki terimin eşit olduğunu kanıtlamaz. Bütünlük ve kural adı kapsamı yararlı tanılardır, ancak hiçbiri bir SMT çözücüyü güvenilir hesaplama tabanından çıkarmaz.

Yerel kanıt terimleri için, kesin bir ifadeyi her iki Verum yerel denetleyicisiyle kontrol eden [yerel hüküm yeniden oynatma](./native-proof-replay.md) sayfasını kullanın.

## Komutlar {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` ve `cross-check` çekirdek inceleme sonucunu her zaman korur. Yalnızca yapısal kanıt mevcut olduğunda ikisi de sıfır olmayan bir çıkış durumu döndürür; buna `--require-consensus` olmadan çağrılan `cross-check` dahildir. Başarısızlık durumunda raporlar düz metin, JSON ve Markdown biçimlerinde sunulmaya devam eder. İstenen bağdaştırıcıların veya araçların eksik olması da başarıyı engeller; `--require-consensus` bayrağını kaldırmak bu gereksinimleri atlamaz.

Harici çıkarım yeniden oynatma bağdaştırıcıları gerçekleştirilmemiştir. Herhangi bir harici çözücü yeniden oynatma bağdaştırıcısını seçmek, eksik bağdaştırıcıyı adlandıran bir `Error` üretir. Bir çözücü çalıştırılabilir dosyasını kurmak bağdaştırıcıyı gerçekleştirmez. Test dublörleri yalnızca birim testi derlemelerinde bulunur ve CLI tarafından seçilemez. Bir arka ucun veya biçimin listelenmesi anlamsal yeniden oynatma desteğini ima etmez.

## Sonuç yetkisi {#result-authority}

| Sonuç | Anlam |
| --- | --- |
| `StructuralOnly` | Bütünlük ve sözdizimi incelendi; çıkarım geçerliliği kanıtlanmadı. |
| `Accepted` | Seçilen bağdaştırıcı başarılı yeniden oynatma bildirir. Gerçekleştirimi ve güven sınırı tanımlanmalıdır. |
| `Rejected` | İnceleme veya yeniden oynatma yapıtı reddetti; tanı aşamasını inceleyin. |
| `ToolMissing` | İstenen bağdaştırıcı çalıştırılamadı. |
| `Error` | Yeniden oynatma kullanılabilir bir sonuç üretmedi. |

Yerel teorem sertifikasyonu iyi biçimlendirilmiş bir ifade, ona karşı denetlenmiş bir kanıt terimi, açık varsayımlar ve kaynaktan sadık bir detaylandırma gerektirir. Biçimler arası sertifikasyon ek olarak ifadeyi koruyan bir çeviri ve hedef sistem tarafından gerçek bir denetleme gerektirir. Ne bir sertifika dosya adı ne de başarılı bir dışa aktarım komutu bu yükümlülükleri kanıtlar.
