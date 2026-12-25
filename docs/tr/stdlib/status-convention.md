---
sidebar_position: 0
title: "Durum Kuralı"
description: "Uyumluluk etiketleri, API ve arka uç kapsamı ile modül durumunu güncellemek için gereken kanıtlar."
locale: "tr"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/tr/docs/stdlib/status-convention"
---

# Standart Kütüphane Modül Durum Kuralı {#stdlib-module-status-convention}

Modül sayfaları, `core-tests/` altındaki uyumluluk paketleri tarafından
kapsanan API'leri ve yürütme arka uçlarını açıklar. Bir durum yalnızca bu
kapsam ve kalan sınırlamalarla birlikte anlamlıdır.

Modül başına denetim kanıtları kaydeder, `core-tests/INVENTORY.md`
bunu özetler ve web sitesi desteklenen davranışı kullanıcılara sunar.
Tek başına bir belge düzenlemesi yeni bir uyumluluk sonucu oluşturmaz.

## Durum anahtar sözcükleri {#status-keywords}

Envanter satırları ve sayfa ön bilgileri şu etiketleri kullanır:

| Durum | Anlam |
|---|---|
| `complete` | Herkese açık API davranışı, cebirsel yasalar ve modüller arası bütünleştirme kapsanmıştır; denetim bulguları çözülmüş veya açıkça hesaba katılmıştır. Tamamlanma, hem yorumlayıcı hem de yerel AOT yollarında uçtan uca denetimler gerektirir. |
| `stable` | Kapsanan yorumlayıcı paketi geçer. Daha geniş kapsam ve yerel eşdeğerlik ayrı kanıt gerektirir. |
| `partial` | API'nin bir alt kümesi uyumluluk kapsamına sahiptir. Sayfa ve denetim, test edilmemiş veya başarısız olan yolları belirtir. |
| `regression-only` | Yukarı akış kusurları herkese açık API kullanımının çoğunu engeller. Gerileme testleri başarısız olan biçimleri ve varsa çalışan alt kümeyi kaydeder. |
| `undocumented` | Modülün API yüzeyi için uyumluluk kanıtı belgelenmemiştir. Tek başına kaynak başvuru, çalışma zamanı davranışını doğrulamaz. |
| `unverified` | Envanter iddia edilen bir uyumluluk sonucu kaydetmez. Bu, geçen veya başarısız olan bir sonuç değil, kanıt yokluğudur. |

Durum paneli, envanterin `undocumented` etiketini **`unaudited`** olarak
görüntüler: bu yüzey için yayımlanmış bir uyumluluk değerlendirmesi
yoktur; modül belgelerine ve testlerine başvurun. Bu, hiç test
bulunmadığını iddia etmez. Diğer etiketler envanter adlarını ve
anlamlarını korur.

Toplu sayfalar alt modüllerinden daha güçlü bir kapsam iddia edemez.
Bir toplu sayfa değerlendirilirken `unverified` bir satır geçen bir sonuç
gibi ele alınamaz. Sayfa meta verilerini envanterle uzlaştırırken deponun
karşılaştırma kapısına başvurun:

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Durum panelini okuma {#reading-the-status-panel}

Durum, kapsam düzeyini belirtir. Ayrıntısı ise API'leri, yürütme arka
ucunu ve kalan sınırları ifade eder. Panel bilinen sınırlamaları
listelediğinde, her satır etkilenen alanı ve gözlemlenebilir davranışı
tanımlar. Diğer kontroller geçse bile bu satırlar modülün sözleşmesinin
parçası olarak kalır.

Eksik bir panel eksiksiz veya kararlı kapsam anlamına gelmez. Belirli bir
yola güvenmeden önce modülün API notlarına ve uyumluluk denetimine
başvurun.

## Toplu sayfa kuralı {#aggregate-page-convention}

`base`, `collections` ve `async` gibi aile sayfaları, alt modül kapsamını
gösteren bir tablo içerir. Her satır kendi uyumluluk paketine bağlantı
verir ve bu kanıtın kapsadığı arka ucu ve açık yolları belirtir.

Geçen bir oluşturucu yaşam döngüsü doğruluğunu kanıtlamaz. Bir
yorumlayıcı sonucu yerel eşdeğerliği kanıtlamaz. Odaklanmış bir yerel
kontrol bir modüldeki her API'yi kanıtlamaz.

## Güncelleme prosedürü {#update-procedure}

Doğrulanmış kapsam değiştiğinde:

1. Komutu, test edilen yapıt veya kaynak kapsamını, sonuçları ve kalan
   sınırlamaları `core-tests/` altındaki modül başına uyumluluk paketine
   kaydedin.
2. Eşleşen `core-tests/INVENTORY.md` satırını bu kanıtla güncelleyin.
3. Doğrulanmış davranışı yansıtacak şekilde sayfanın kapsam ifadesini ve
   API sınırlamalarını güncelleyin. Kanıtlar kapatmadıkça çözülmemiş
   sınırlamaları koruyun.
4. Durum panelini ve alt modül tablolarını bu kanıtla tutarlı tutun.
5. Tutarlı belge değişikliğini işleyin ve bağlantılarını denetleyin.

Doğrulama kanıtları envanterden ve herkese açık başvurudan önce gelir.
Bir durum anahtar sözcüğünü değiştirmek, tüketicilerini güncellemeyi ve
işlenmiş başvuruyu denetlemeyi gerektirir; bir etiket doğrulamanın yerini
tutmaz.