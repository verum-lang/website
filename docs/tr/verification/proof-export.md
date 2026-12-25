---
sidebar_position: 9
title: "Kanıt Dışa Aktarma"
description: "Verum belgeleri: Kanıt Dışa Aktarma."
locale: "tr"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/tr/docs/verification/proof-export"
---

# Kanıt Dışa Aktarma {#proof-export}

`verum export` şu anda çıktı dosyaları oluşturmadan önce Lean, Coq,
Dedukti, Metamath ve Agda kanıt hedeflerini **reddeder**. Proje dışa
aktarıcısı henüz tam türlenmiş kaynak ifadeyi bu işleyicilere (renderer)
taşımamaktadır. `axiom name : Prop`, `sorry`, `Admitted` veya bilinmeyen
bir kanıt gövdesi yazdırmak o ifadeyi kanıtlamaz. Bir kaynak alıntısı ya
da köken yan dosyası (provenance sidecar) bu eksik çeviriyi onaramaz.

Ret işlemi kullanıcı tarafından seçilmiş mevcut çıktıyı korur ve açık
bir desteklenmeyen tanılama iletisi yayar. Komutun yinelenmesi eski bir
yapıtın üzerine yazmaz veya onu sessizce bir iskele ile değiştirmez.
Tarihsel iskeleler daha önce saklandıkları yerde tamamlanmamış geçiş
girdileri olarak kalır.

## Ayrık yapıtlar {#distinct-artifacts}

| Yapıt | Anlamı |
|---|---|
| `verum-native/1` yargısı | Taşınabilir denetleyici tarafından yeniden oynatılan tam yerel ifade ve sertifika |
| `verum-native-funext/1` yargısı | Açıkça seçilen bağımlı işlev uzamsallığı (extensionality) altında yerel yeniden oynatma |
| `verum-source-pi-id/1` taşıyıcısı | Açık bir mantıksal profil altında ayrıntılandırılmış gerçek kaynak artı seçilen bildirim |
| `verum-source-finite/1` taşıyıcısı | Tüm-girdili yerel bir yargıya ayrıntılandırılmış gerçek sonlu işlev gövdesi ve sözleşmeleri |
| `.vproof` | Kendi girdi sözleşmesi altında `check-proof` tarafından kabul edilen en küçük kapalı sertifika |
| `SmtCertificate` | Ayrı bir yeniden oynatma güven sınırına sahip çözücü zarfı; yapısal yeniden oynatma kanıt otoritesi değildir |
| Türlenmiş IR (Typed IR) | Yabancı bir teorem kanıtı değil, program gösterimi |
| OWL 2 çıktısı | Otomatik olarak kaynak sözleşmelerin kanıtı olmayan ontoloji gösterimi |
| Tarihsel köken yan dosyası | Teorem sertifikası değil, kaynak atfı |

Korunan yabancı işleyiciler etkinleştirilmiş proje kanıt kabul yolları
değil, uygulama bileşenleridir. Desteklenen uygulamalar her açık argümanı
korur. Bir işleyici sadık biçimde çeviremediği ara önermeleri, kapsamlı
bağlamaları veya genel örneklemeleri reddeder; bu adımları düşürüp
yalnızca son sonucu kanıtlayamaz. Biçimlendirme testleri tek başına hedef
denetleyici kabulünü sağlamaz. Hedefli bağımsız bir Lean kontrolü gerçek
bir işlenmiş uygulamayı denetler ve hatalı argümanlı aynı uygulamayı
reddeder. Bu, genel çeviri sağlamlığını kanıtlamaz. Bugün kaynak/yerel
denetim için [bilgi sistemi profilini](./knowledge-systems.md) veya açık
[sonlu kaynak-işlev profilini](../tooling/native-proof-replay.md#finite-source-function-contracts)
kullanın.

## Bir kanıt hedefini etkinleştirme koşulları {#conditions-for-enabling-a-proof-target}

Tamamlanmış bir çeviri kaynak ifadenin tamamını korumalıdır: bağlayıcılar,
evrenler, bağımlı türler, öncüller, tanımlar ve kabul edilmiş aksiyomlar.
Bir kanıt terimi çevrilmiş ifadesinin türünü doldurmalıdır (inhabit);
bir önermenin kendisi onun kanıtı değildir. Hedef denetleyici bu terimi
bildirilmemiş hiçbir varsayım veya kabul edilmiş boşluk olmadan yeniden
oynatmalıdır. Kaynak/hedef kimlikleri ve denetleyici sonuçları
korunmalıdır.

Kanıt korunması; koruyuculuk (conservativity), sadakat (faithfulness)
veya temellerin denkliğinden daha zayıftır. Bu özellikler kendi
kanıtlarını gerektirir. Tek bir çerçeve etiketi bunların hiçbirini
kanıtlayamaz.

Proje kabul kapısı
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
dosyasındadır. Bağımsız kaynak ayrıntılandırıcısı
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
içindedir.
