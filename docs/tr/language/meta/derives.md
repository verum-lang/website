---
sidebar_position: 7
title: Türetilmiş Protokol Uygulamaları
description: "Bir Verum türünün alanlarından denetimli Clone, eşitlik, özetleme (hashing), sıralama, varsayılan ve türlendirilmiş veritabanı satırı uygulamaları üretin."
locale: "tr"
canonicalId: "language/meta/derives"
canonicalSha256: "cf9dcaa55c052053"
slug: "/tr/docs/language/meta/derives"
---

# Türetilmiş protokol uygulamaları {#derived-protocol-implementations}

Bir türün davranışı doğrudan depolanan alanlarından türetilebildiğinde
`@derive` kullanın. Derleyici, normal tür denetleyicisinden geçen sıradan
`implement` blokları üretir; böylece genel (generic) çağırıcılar imzalarında bu
protokol sınırlarını zorunlu kılabilir.

| Öznitelik | Hedef | Davranış |
| --- | --- | --- |
| `@derive(Clone)` | Adlandırılmış kayıt türü veya toplam türü | Kaydı ya da etkin varyantı alanlarından yeniden oluşturur. |
| `@clone(copy)` | `Clone` türeten bir türün adlandırılmış alanı | Depolanan değeri doğrudan kopyalar. Taşıyıcısı üzerinde `Copy` gerektirir ve alanın bildirilen iyileştirmesini korur. |
| `@derive(PartialEq)` | Adlandırılmış kayıt türü veya toplam türü | Karşılık gelen alanları bildirilen eşitlik işlemleri üzerinden karşılaştırır. Farklı varyantlar eşit değil olarak karşılaştırılır. |
| `@derive(Eq)` | Adlandırılmış kayıt türü veya toplam türü | Yapısal karşılaştırma üretir ve bileşenleri için yansımalı eşitlik (`Eq`) gerektirir. |
| `@derive(Hash)` | Adlandırılmış kayıt türü veya toplam türü | Alanları bildirim sırasıyla özetler. Bir toplam türü ayrıca etkin varyantının ayırt edicisini (discriminator) de özetler. |
| `@derive(Ord)` | Boş olmayan proje kaydı | Bildirim sırasıyla sözlükbilimsel (lexicographic) karşılaştırma üretir. Standart kitaplık, `Ord` için genel (blanket) uygulaması aracılığıyla `PartialOrd` sağlar. |
| `@derive(Default)` | Boş olmayan proje kaydı | Her alan türünün `Default.default()` yöntemini çağırarak kaydı oluşturur. |
| `@derive(TypedRow)` / `@derive(MysqlTypedRow)` | Veritabanı satır kaydı | PostgreSQL/SQLite veya MySQL sonuç satırları için türlendirilmiş SQL satır çözümleme uygulamaları üretir. |

## Hızlı Başlangıç {#quick-start}

Genel bir kayıt üzerinde `Clone`, `PartialEq` ve `Eq` türetin, `@clone(copy)`
özniteliğini iyileştirilmiş bir alanla birleştirin ve kaydı `T: Clone` ile
kısıtlanmış genel bir çağırıcıya geçirin:

```verum
@derive(Clone, PartialEq, Eq)
type Sample<T> is { @clone(copy) sequence: Int { >= 1 }, value: T };

fn copy_sample<T: Clone>(sample: &Sample<T>) -> Sample<T> {
    sample.clone()
}

fn main() {
    let original = Sample { sequence: 1, value: "ready" };
    let copied = copy_sample(&original);
    assert(original == copied);
    assert_eq(copied.sequence, 1);
    print(f"derives ok: seq={copied.sequence}");
}
```

## Clone {#clone}

Üretilen yöntem kaynağı ödünç alır. Her sıradan alan için tam depolanan türün
`Clone` uygulamasını çağırır. Özel bir uygulama bellek ayırabilir, depolamayı
paylaşabilir veya yeni bir değer hesaplayabilir; kapsayıcı bu seçimleri devralır.
Bir toplam türü ayırt edicisini korur ve yalnızca seçilen varyantın yükünü
ziyaret eder.

Adlandırılmış bir alan, `@clone(copy)` ile açıkça tam bir değer kopyası
isteyebilir. Alanın taşıyıcısı `Copy` uygulamalıdır. İyileştirilmiş bir alan için
derleyici özgün değeri tam bildirilen türüyle okur ve yüklemini (predicate) korur.
Keyfi bir taşıyıcının `clone` yöntemini çağırmak böyle bir garanti vermez.

Yukarıdaki `Sample<T>` türünde `sequence` değişmeden kopyalanır ve `value` kendi
`Clone` uygulamasını kullanır. `Sample<T>` kullanan bir çağırıcı `T: Clone`
için kanıt sağlamalıdır. Bir türe `clone` adında içsel (inherent) bir yöntem
vermek yalnızca o yöntemi sağlar; protokol sınırları bir protokol uygulaması
gerektirir.

Kopyalama alanlar arası bir değişmeze (invariant) bağlı olduğunda veya bir alan
değişmezini korumak için alana özgü bir işlem gerektirdiğinde el ile
`implement Clone for T` kullanın. Uygulama eksiksiz bir değer oluşturmalıdır.
Atama ve sahipli depolama anlambilimi için
[değer-kopyalama sözleşmesine](/tr/docs/language/memory-model#copy-depth) bakın.

## Eşitlik ve özetleme {#equality-and-hashing}

Yansımalı olmayan değerleri (örneğin kayan noktalı `NaN`) kabul eden bir ilişki
için `PartialEq` kullanın. Yalnızca depolanan her bileşen yansımalı eşitliği
desteklediğinde `Eq` seçin.

```verum
@derive(PartialEq, Eq, Hash)
type EndpointKey is {
    host: Text,
    port: Int,
};
```

Bir anahtar için eşitliği veya özetlemeyi el ile tanımlarken, eşit anahtarların
özetleyiciye (hasher) aynı verileri beslediğinden emin olun (`a == b` koşulu
özdeş özet girdilerini gerektirir). Türetilmiş bir toplam türü için etkin
varyant ayırt edicisi hem eşitliğe hem de özetlemeye katkıda bulunur; böylece
farklı varyantlar yanlışlıkla çakışmaz.

## Sıralama ve varsayılanlar {#ordering-and-defaults}

Proje derlemelerinde derleyici, boş olmayan kayıtlar için `Ord` ve `Default`
üretir:

- Türetilmiş `Ord`, bildirim sırasıyla `Ordering.then` kullanarak
  `self.<field>.cmp(&other.<field>)` çağrılarını zincirler. Alan sırası sıralama
  önceliğini belirlediğinden, en önemli karşılaştırma anahtarını ilk sıraya
  yerleştirin. Standart kitaplık, `implement<T: Ord> PartialOrd for T` genel
  uygulaması aracılığıyla `PartialOrd` sağlar.
- Türetilmiş `Default`, her alan için `<FieldType>.default()` çağrısı yaparak
  kaydı oluşturur.

```verum
@derive(PartialEq, Eq, Ord, Default)
type PriorityItem is {
    rank: Int,
    label: Text,
};
```

## Türetilmiş ve el ile yazılmış uygulamalar arasında seçim yapma {#choosing-derived-vs-manual}

| Durum | Önerilen yaklaşım |
| --- | --- |
| Her alan klonlama, eşitlik, özetleme veya sıralamaya eşit şekilde katılır | Basmakalıp kodu önlemek ve alanlar değiştikçe uyumu korumak için `@derive(...)` kullanın. |
| Bir tür eşitliği etkilememesi gereken türetilmiş üstveriyi (önceden hesaplanmış bir özet veya zaman damgası gibi) önbelleğe alır | Önbelleğe alınmış alanların tutarlı biçimde dışlanması için el ile `implement PartialEq`, `Eq` ve `Hash` yazın. |
| Bir kayıt alanlar arası bir iyileştirmeye veya özel bir kanonik varsayılana (sıfır olmayan bir kapasite veya port gibi) sahiptir | Varsayılan değerin tüm değişmezleri sağlaması için el ile `implement Default` yazın. |
| Bir tür insan tarafından okunabilir veya tanılama biçimlendirmesine (`Display`, `Debug`) ya da tel serileştirmesine gereksinim duyar | `@derive` yerine açık `implement Display` / `implement Debug` blokları yazın. |

## Desteklenmeyen türetmeler {#unsupported-derives}

Proje kaynağında uygulanmamış bir `@derive(...)` isteği `W0507` uyarısı üretir.
Buna kullanıcı tanımlı türetme adları ve sıradan bir kaynak üreteci olmayan
protokoller (`Copy`, `Debug`, `Display`, `Serialize`, `Deserialize` veya
`Builder` gibi) dahildir. Bu protokoller için açık bir `implement Proto for T`
bloğu sağlayın. Tam türetme tablosu için
[öznitelik kayıt defterine](/tr/docs/reference/attribute-registry#derive) bakın.

## Ayrıca bakın {#see-also}

- [Protokoller](/tr/docs/language/protocols) — el ile protokol uygulamaları ve genel (blanket) uygulamalar yazma.
- [Bellek modeli ve kopyalama derinliği](/tr/docs/language/memory-model#copy-depth) — atama ve sahipli depolama değer-kopyalama kuralları.
- [Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry#derive) — `@derive` ve `@clone(copy)` için tam derleyici başvurusu.
