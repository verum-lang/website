---
sidebar_position: 11
title: Tensör türleri
description: CPU tensör değişmezleri, şekil çıkarımı ve eleman bazlı aritmetik için erken tanılamalar.
locale: "tr"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/tr/docs/language/tensor-types"
---

# Tensör türleri {#tensor-types}

Bir tensör değerleri bir veya daha fazla eksen boyunca depolar. CPU üzerinde, iki satır ve üç sütun belirtmek için değerlerden önce `tensor<2,3> Float32` yazın.

## Neden şekil tipli tensörler? {#why-shape-typed-tensors}

Derleyici `let` bağlamaları boyunca şekli izler. Değerleri birleştiren ifadede uyuşmayan bir eksen çiftini işaretleyebilir.

## Tür {#the-type}

`[2,3]` şekli 2. derecedendir (rank 2). Değişmezler en fazla 8 eksene izin verir. `Float32`, `Float64` veya `Float` seçin ve her iki işlenen için de aynı eleman türünü kullanın.

## İlk örnek: şekli denetlenen nokta çarpımı {#first-example-shape-checked-dot-product}

Her satırı ağırlıklarla çarpın. İkinci satır düz dizin 3'te başlar. Çarpımları toplanınca `4 + 10 + 18 = 32` olur. Toplam eşleşirse program 0 döndürür.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Tensör işlemleri hızlı başvurusu {#tensor-ops-reference}

| İşlem | Şekil kuralı | Örnek | Uyuşmazlıkta tanılama |
|---|---|---|---|
| Eleman bazlı `+`, `-`, `*`, `/` | Sağdan hizalı yayınlama; boyut `1` genişler | `[2,3] * [3] → [2,3]` | 1'den büyük uyumsuz boyutlarda `E405` |
| Matris çarpımı | İç boyutu daraltır | `[2,3] × [3,4] → [2,4]` | Yürütmeden önce şekil uyuşmazlığı |
| Eksen indirgemesi | İndirgenen ekseni düşürür | `[2,3] → [2]` | Eksen derece sınırları dışında |
| Yeniden şekillendirme | Toplam eleman sayısını korur | `[2,3] → [6]` | Eleman sayısı uyuşmazlığı |
| Sıfır dolgulu değişmez | Boş `{}` tüm elemanları `0.0` ile başlatır | `tensor<2,3> Float32 {}` | Derece &gt; 8 reddedilir |

## Şekil aritmetiği {#shape-arithmetic}

Elemanları saymak için boyut uzunluklarını çarpın. Hem `[2,3]` hem de `[3,2]` altı değer tutar, ancak eksenleri farklıdır.

## Yayınlama {#broadcasting}

`+`, `-`, `*` ve `/` için eksenleri sağdan hizalayın. Eksik baştaki eksenler boyut 1 sayılır. Eşit boyutlar eşleşir ve boyut 1 diğer boyuta genişler. 1'den büyük iki farklı boyut yürütmeden önce `E405` hatasını tetikler.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Matris çarpımı {#matrix-multiplication}

Matris çarpımı bir ekseni daraltır. Yukarıdaki `*` işleci karşılık gelen elemanları çarpar ve her iki ekseni de korur.

```text
[2,3] × [3,4] → [2,4]
```

## İndirgemeler {#reductions}

Her satırı toplamak iki değer verir. Örnek, yalnızca ikinci toplam için gereken üç çarpımı okur.

```text
[2,3] → [2]
```

## Yeniden şekillendirme {#reshape}

Yeniden şekillendirme eleman sayısını korur. Şekli değiştirmek satırların ve sütunların transpozunu almaz.

```text
[2,3] → [6]
```

## Tensör değişmezleri {#tensor-literals}

`1.0` gibi kayan noktalı değerleri açıkça yazın. Boş bir başlatıcı tensörü sıfırlarla doldurur.

```text
tensor<2,3> Float32 {}
```

## Bağımlı türlerle etkileşim {#interaction-with-dependent-types}

Buradaki şekil çıkarımı somut boyut uzunluklarından başlar. Sembolik boyutları içeren özdeşlikleri kanıtlamaz.

## Otomatik türev ile etkileşim {#interaction-with-autodiff}

Gradyan şeklini ayrıca kontrol edin. İleri yönlü bir toplam yanlış bir eksen seçimini gizleyebilir.

## Tarif kitabı {#cookbook}

Aşağıdaki şekiller bir sapmanın (bias) veya maskenin nereye uygulandığını gösterir.

### Tam bağlantılı bir katman {#a-fully-connected-layer}

Dört örnek boyunca çıktı sütunu başına bir sapma (bias) ekleyin.

```text
[4,3] + [3] → [4,3]
```

### Çok başlı bir dikkat başlığı {#a-multi-head-attention-head}

Yığınlar (batches) ve başlıklar (heads) boyunca tek bir kare maskeyi yeniden kullanın.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Evrişim (basitleştirilmiş) {#convolution-simplified}

Önce kanallar (channels first) için, kanal başına bir sapma ve tekil uzamsal eksenler kullanın.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Diğer özelliklerle etkileşim {#interaction-with-other-features}

Uyuşmazlığı başlatan işlemi izole etmek için ara değerleri `let` ile adlandırın.

## Yaygın tuzaklar {#common-pitfalls}

### "Derleyici `[3, 4]` ile `[A, B]`'nin birleşmediğini söylüyor" {#the-compiler-says-3-4-and-a-b-don-t-unify}

Değişmezde somut boyutlar kullanın ve her işleneni ayrı ayrı inceleyin.

### "Çarpımlar eşleştiği halde `reshape` işlemim başarısız oluyor" {#my-reshape-fails-even-though-the-products-match}

Eleman sayısının yanı sıra istenen yerleşimi ve eksen sırasını da kontrol edin.

### "Yayınlama 'dimension 2: 7 vs 7' diyor ve hâlâ başarısız oluyor" {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Her ekseni karşılaştırın. Burada sondaki boyutlar uyuşur, ancak baştaki boyutlar çakışır.

```text
[2,7] + [3,7] → E405
```

### "`shape[0]` derlendi, ancak `shape[i]` şikayet ediyor" {#shape-0-compiled-but-shape-i-complains}

Bir ekseni okumadan önce dinamik dizinleri dereceye (rank) göre kontrol edin.

## Şekil doğrulayıcı yapılandırması {#shape-verifier-configuration}

Örneği `tensor_example.vr` olarak kaydedin ve `verum check tensor_example.vr` komutunu çalıştırın. `E405` hatasını görmek için ağırlıkları `tensor<2> Float32 { 1.0, 2.0 }` ile değiştirin.

## Uygulama durumu {#implementation-status}

Bu denetim CPU değişmezlerini ve bunların eleman bazlı ifadelerini kapsar. Tür açıklamaları ve dinamik tensör API'leri ayrı kurallara sahiptir.

## SSS {#faq}

**Sütunlar yerine satırları nasıl ölçeklerim?** Satır başına bir ağırlık için `[2,1]` kullanın. `[2]` şeklindeki bir vektör üç sütunla hizalanır.

## Ayrıca bkz. {#see-also}

- [Türler](./types.md)
- [İyileştirme türleri](./refinement-types.md)
- [Bağımlı türler](./dependent-types.md)
- [Küçük sinir ağı öğreticisi](../tutorials/small-nn.md)
- [Dilbilgisi referansı — Türler](../reference/grammar-ebnf.md#2-7-types)
