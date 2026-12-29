---
sidebar_position: 12
title: labels — çalışma zamanı sınıflandırma etiketleri
description: "Etiket değerleri, açık akış karşılaştırmaları ve Labeled sarmalayıcı API'si."
status: partial
status_detail: "Ring 5 (alan). core-tests/security/labels; Label varyantları, Labeled oluşturma, flows_to sıralaması ve join işlemlerini kapsayarak yorumlayıcı altında geçer; yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/tr/docs/stdlib/security/labels"
---

# `core.security.labels` — çalışma zamanı sınıflandırma etiketleri {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — Çalışma zamanı bilgi akışı sınıflandırma etiketleri**

`core.security.labels`, değerleri sınıflandırma etiketleriyle eşleştirir ve bu
etiketleri karşılaştırmak ile birleştirmek için işlevler sunar. Etiket bir
çalışma zamanı değeridir: `Secret` taşıyan `Labeled<Text>` ile `Public` taşıyan
`Labeled<Text>` aynı türe sahiptir. Sarmalayıcı, bilginin bir günlüğe, yanıta
veya başka bir çıktıya ulaşmasını otomatik olarak engellemez.

## Hızlı başlangıç {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### API özeti {#api-summary}

| Sembol | İmza | Rol |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Çalışma zamanı sınıflandırma etiketi ekler (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Kurallı sıralamayı (`Public <= Internal <= Secret <= TopSecret`) veya özdeş `Custom { name }` değerini denetler |
| `join` | `fn(a: Label, b: Label) -> Label` | Kurallı etiketler üzerinde en küçük üst sınır (karşılaştırılamayan özel etiketler `TopSecret` değerine düşer) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Yüklere `op` uygular ve sonucu `join(a.label, b.label)` ile etiketler |

## Etiketler ve sıralama {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label`, `PartialEq`, `Eq`, `Clone`, `Display` ve `Debug` uygular.
`flows_to(lo, hi)`, şu kurallı sıralamaya göre bir `Bool` döndürür:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

İşlev etiketleri karşılaştırır; yanıtın nasıl kullanılacağına çağıran karar
verir. Örneğin, `Secret` etiketinden `Public` etiketine karşılaştırma `false`
döndürürken tersi karşılaştırma `true` döndürür.

Özel (custom) bir etiket yalnızca aynı ada sahip özel bir etikete akabilir.
`Public` ve `TopSecret` dâhil hiçbir kurallı etikete doğru veya onlardan dışarıya
akmaz. Modülde ek sıralama ilişkileri bildirmek için bir API yoktur.
Uygulamanız farklı bir sıralama gerektiriyorsa, bu ilkeyi ayrı olarak
uygulamalı ve yürütmelidir.

## `Labeled<T>` sarmalayıcısı {#the-labeled-wrapper}

`Labeled<T>` iki genel alan sunar: `public label: Label` ve
`public value: T` (ve `Label.Custom` da `public name: Text` alanını sunar).
Etiketli değerler oluşturmak için `labeled` fabrikasını ve etiketleri ikili
işlemler boyunca yaymak için `combine` işlevini kullanın; dış kod uygun
olduğu yerlerde `x.label` ve `x.value` alanlarını doğrudan inceleyebilir:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled`, değerin nasıl elde edildiğini doğrulamadan verilen etiketi ekler.
`combine`, iki ham değerle `op` işlevini çağırır ve ardından sonucunu `join`
ile birleştirilmiş etiketlerle döndürür. Geri çağrı `T` döndürür; dolayısıyla
`combine`, `Labeled<T>` türünden `Labeled<U>` türüne genel bir dönüşüm
değildir.

Geri çağrı sıradan bir işlevdir. Etiket yayılımı, geri çağrının yan etkilerini
kısıtlamaz veya argümanlarını açığa çıkarmasını engellemez. Gizliliğin önemli
olduğu her yerde geri çağrı davranışını ve çıktı işlemlerini gözden geçirin;
çalışma zamanı etiketleri derleme zamanı bilgi akışı kısıtlaması yerine
açık sınıflandırma üstverisi taşır.

## Etiketleri karşılaştırma ve birleştirme {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Girdiler | `join` sonucu |
|---|---|
| İki kurallı etiket | Kurallı sıralamadaki daha yüksek etiket |
| Aynı ada sahip özel etiketler | O özel etiket |
| Farklı özel etiketler veya bir özel ve bir kurallı etiket | `TopSecret` |

Kurallı etiketler için `join` en küçük üst sınırı hesaplar. Karşılaştırılamayan
özel etiketler için `TopSecret` geri dönüşü yalnızca bir dönüş değeridir:
`flows_to`, özel bir etiketten `TopSecret` etiketine akışı yine de reddeder.
Bu geri dönüşü, her iki girdinin de özel bir ilke altında sonuca akabileceğinin
kanıtı olarak değerlendirmeyin.

## Bir uygulamada etiketleri kullanma {#using-labels-in-an-application}

Uygulamanızın ilgili etiketlere sahip olduğu noktalarda açık sınıflandırma
kararları için `Label` ve `flows_to` kullanın. İlkesini zorunlu kılmak
istediğiniz işlemden önce sonucu denetleyin; modül yerleşik denetimli
günlükleme veya serileştirme bağdaştırıcıları sunmadığından, ilke
zorlaması çağrı noktasında açık olarak kalır.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Bu çıktıları üreten uygulama kodu aracılığıyla sırları günlüklerden ve herkese
açık yanıtlardan uzak tutun. Bir `Labeled<T>` oluşturmak günlükleyicinin
etiketini izlemesini sağlamaz ve sıradan bir `Text`, bu sarmalayıcıdan geçtiği
için statik olarak kısıtlanmış bir türe dönüşmez.

Modül herhangi bir `declassify(Labeled<T>)` işlemi, otomatik etiket düşürme
denetimi veya `verum analyze --label-lattice` komutu sağlamaz. Derleyici
sınıflandırma ek açıklamaları ayrı bir mekanizmadır; çalışma zamanı `Label`
alanı bunları yapılandırmaz. Bir işlemi yetkilendirmek için ek açıklamalara
güvenmeden önce [yetki sınırlamaları](/tr/docs/stdlib/security/capabilities)
sayfasına bakın.

## Kaynak ve ilgili kılavuzlar {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — yukarıdaki işlevlerin bildirimleri ve uygulamaları.
- [Güvenlik kılavuzu](/tr/docs/guides/security) — uygulama güvenliği pratikleri.
- [Bölgeler](/tr/docs/stdlib/security/regions) — bellek bölgesi API'leri ve sınırlamaları.
