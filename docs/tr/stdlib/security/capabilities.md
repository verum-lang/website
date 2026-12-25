---
sidebar_position: 14
title: capabilities — desteklenen sınırlar
description: Değer düzeyinde yetki kısıtlamaları, çalışma zamanı izin denetimi, desteklenmeyen yetkilendirme ek açıklamaları ve çalışma zamanı sınıflandırma etiketlerinden farkı.
locale: "tr"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/tr/docs/stdlib/security/capabilities"
---

# Yetkiler ve sınıflandırma sınırları {#capabilities-and-classification-boundaries}

`core.security.capabilities` kullanılabilir bir standart kütüphane modülü
değildir ve `@cap(...)` yerleşik bir yetkilendirme sözleşmesi değildir.
Bir işlevi kimlerin çağırabileceğini veya hassas verileri kimlerin
dışarıya açabileceğini belirlemek için bunları kullanmayın. Tanınmayan
bir öznitelik bir uyarı ile kabul edilebilir; başarılı derleme, bu ek
açıklamanın bir ilkeyi zorunlu kıldığını kanıtlamaz.
Bkz. [öznitelik kayıt defteri](/tr/docs/reference/attribute-registry).

Sistem çağrısı ve kaynak kapsamları üzerindeki açık çalışma zamanı izin
denetimleri için standart kütüphane, değer düzeyindeki yetki türlerinden
ve derleyici sınıflandırma ek açıklamalarından bağımsız olarak çalışan
ayrı bir `core.security.permission` modülü (`check_permission`,
`PermissionScope`, `PermissionDenied`) sunar.

## Değerler üzerindeki yetki kısıtlamaları {#capability-restrictions-on-values}

Dil, `T with [Read, Write]` biçiminde ayrı bir yetki kısıtlı tür formuna
sahiptir. Bu form, bir işleve yetki vermekten ziyade bir değer üzerindeki
kısıtlamaları tanımlar. Desteklenen tür ilişkisi ve sınırları için
[yetki daraltma (capability attenuation)](/tr/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
bölümüne bakın.

Bu kısıtlamalar kullanıcı kimlik doğrulaması uygulamaz veya çalışma zamanı
güvenlik etiketinden izin türetmez. Uygulama kodu, korunan işlemden önce
kimlik bilgilerini doğrulamalı ve kendi yetkilendirme ilkesini
uygulamalıdır.

## Çalışma zamanı etiketleri ve gizlilik kaldırma {#runtime-labels-and-declassification}

[`core.security.labels`](/tr/docs/stdlib/security/labels) çalışma zamanı
sınıflandırma etiketleri sağlar. Bir `Labeled<T>`, etiket tür
parametresine değil, çalışma zamanı `Label` alanına sahiptir. API'sinde
`declassify(Labeled<T>)` işlevi, yetki kapılı bir çıkarıcı veya etiket
değişikliklerinin otomatik denetimi bulunmaz.

Modülün `combine` geri çağrısı ham değerleri alır. Çıktı etiketi, geri
çağrının günlüklere veya diğer çıktılara neler gönderebileceğini
kısıtlamaz. Bir `@cap` ek açıklamasına veya çıkarımlı bir gizlilik
kaldırma raporuna güvenmek yerine bu işlemleri doğrudan inceleyin.

## Derleyici sınıflandırma ek açıklamaları {#compiler-classification-annotations}

`@classification` ve `@declassify` için derleyici işlemesi, çalışma
zamanı `Labeled<T>` etiketlerinden ayrıdır. Sınıflandırma aşağı akış
tarayıcısında (down-flow walker), bir işlev üzerindeki `@declassify` o
işlev gövdesinin atlanmasına neden olur. Bu, bir `Labeled<T>` çıkarmaz,
bir `@cap` izni gerektirmez veya veri paylaşımının güvenli olduğunu
kanıtlamaz.

Olağan derleme hattı, yükseltilmiş bir `mls_level` altında bildirim ve
bağlam sınırı denetimlerini uygular. Çağrı sınıflandırma tarayıcısı bu
hatta entegre değildir ve sınıflandırma yan dosyası (sidecar) sözcüksel
veya içe aktarılan imza izleme sağlamaz. Dolayısıyla bildirim
denetimlerinden geçmek, müdahalesizliği (noninterference) kanıtlamaz
veya prosedürler arası her bilgi sızıntısını engellemez.

Ek açıklama okuyucu ve tarayıcı
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
ve
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs)
içinde tanımlanmıştır. Çalışma zamanı etiketleri bu analizi otomatik
olarak yapılandırmaz. Bir veri akışını incelerken ek açıklama
işlemesini, uygulama yetkilendirmesini ve çalışma zamanı etiket
karşılaştırmalarını ayrı konular olarak ele alın.

## İlgili kılavuzlar {#related-guidance}

- [Etiketler](/tr/docs/stdlib/security/labels) — dışa aktarılan API,
  etiket sıralaması ve geri çağrı sınırlamaları.
- [Güvenlik kılavuzu](/tr/docs/guides/security) — uygulama güvenliği
  pratikleri.
- [Yetki kısıtlı türler](/tr/docs/language/types#capability-restricted-types)
  — değer düzeyinde tür sözdizimi.
