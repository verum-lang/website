---
sidebar_position: 3
title: "Doğrulanmış bir veri yapısı"
description: "Sıralı bir liste uygulayın — ve sıralama değişmezini SMT ile kanıtlayın."
locale: "tr"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "496cb43a04995bb3"
slug: "/tr/docs/tutorials/verified-data-structure"
---

# Doğrulanmış bir veri yapısı {#a-verified-data-structure}

**Süre: 60 dakika. Ön koşullar: [İyileştirme türleri](/tr/docs/language/refinement-types),
[Kademeli doğrulama](/tr/docs/verification/gradual-verification).**

`SortedList<T>` oluşturacağız — tür sisteminin sıralı olduğunu garanti
ettiği bir liste. Derleyici her değişikliğin bu değişmezi (invariant)
koruduğunu kanıtlar.

## 1. Tür {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// İyileştirme türüne sahip sıralı liste: her işlem
/// `xs[i] <= xs[i+1]` koşulunu korur.
public type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// Adlandırılmış yüklem — SMT’ye yansıtılabilir.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

Bu noktada `SortedList<T>`, `List<T>` türünün bir iyileştirmesidir —
derleyici bu türdeki her değerin `is_sorted` yüklemini sağlamasını gerektirir.

## 2. Oluşturma {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Boşluktan doğru (vacuously true): boş listenin bitişik çiftleri yoktur.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

Derleyici her iki `ensures` cümlesini de denetler. Boşluktan doğru niceleyiciler
hemen çözümlenir — ilk kanıt çözücü için ~8 ms sürer.

## 3. Ekleme {#3-insertion}

Zor durum. Doğru konuma ekleme yapmanın sıralılığı koruduğunu
kanıtlamamız gerekiyor.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point, out[i] >= x koşulunu sağlayan ilk i indeksini döndürür.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Çözücünün kanıtlaması gereken şey**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

SMT arka ucu bunu şu kaynaklardan elde eder:

1. `pos` konumu `∀ j < pos. xs[j] < x` ve `∀ j ≥ pos. xs[j] ≥ x` koşullarını
   sağlar (`partition_point` işlevinin yansıtılmış tanımı).
2. Orijinal `xs` sıralıdır (girdi türünden).
3. `i` üzerinde durum ayrımı (case-split): tek ilginç durum, yeni elemanın
   bitişik olduğu `i = pos - 1` veya `i = pos` durumlarıdır.

## 4. Silme {#4-removal}

```verum
@verify(formal)
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

`0 <= index < xs.len()` ön koşulu indekslemeyi güvenli kılar;
çözücü bir elemanı silmenin sıralılığı koruduğunu kanıtlar
(kalan herhangi bir bitişik çift, girdide de zaten bir çiftti).

## 5. Birleştirme {#5-merge}

```verum
@verify(formal)
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Asıl işi yapan döngü değişmezleridir (invariant). Her satır şunları kodlar:
1. Döngü indeksleri sınırlar içindedir.
2. Çıktının uzunluğu tüketilen indekslerin toplamına eşittir.
3. Çıktı şu ana kadar sıralıdır.
4. Çıktıdaki her eleman, `a` içindeki henüz tüketilmemiş her elemandan ≤ değerindedir.
5. `b` için de aynı durum geçerlidir.

Beş değişmezin tamamıyla çözücü son koşulu (postcondition) çözümleyebilir.
(4) ve (5) olmadan bunu yapamaz — son elemanın eklenmesi kanıtlanmamış
bir bitişiklik bırakırdı.

## 6. Testler {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    fn insert_preserves_sort() {
        let xs: SortedList<Int> = empty();
        let xs = insert(xs, 3);
        let xs = insert(xs, 1);
        let xs = insert(xs, 2);
        assert(is_sorted(&xs));
        assert_eq(xs, [1, 2, 3]);
    }

    @test
    fn merge_produces_sorted() {
        let a: SortedList<Int> = [1, 3, 5];
        let b: SortedList<Int> = [2, 4, 6];
        let c = merge(a, b);
        assert_eq(c, [1, 2, 3, 4, 5, 6]);
    }

    @property
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

Özellik testleri özellikle iyileştirme türüne sahip kodlar için değerlidir —
çözücünün kanıtlarını rastgele girdilere karşı doğrularlar.

## 7. Çalıştırma {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal,   9 ms)
   [verify] SortedList.merge       ✓ (formal, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

## Sorun giderme {#troubleshooting}

`merge` işlevinin doğrulanması 5 saniyeden uzun sürerse şunları deneyin:

- Özellikle `merge` üzerinde `@verify(thorough)` düzeyine yükseltin — bu,
  mevcut çözücü bağdaştırıcılarını (adapter) ve taktik tabanlı kanıt aramasını
  yarıştırır; özelleşmiş bağdaştırıcı niceleyici akıl yürütmesi iç içe `forall`
  ifadelerinde genellikle daha hızlıdır.
- 4. ve 5. değişmezleri, bitişiklik özelliğini adlandıran ayrı yardımcı
  yüklemlere bölün.
- Kanıt önbelleğinin çalıştırmalar arasında kalıcı olmasına izin verin
  (varsayılan olarak açıktır); böylece ilk yavaş derleme bir daha tekrarlanmaz.

## Neler öğrendiniz {#what-you-learned}

- `List<T>` türünün bir iyileştirmesi olarak `SortedList<T>`.
- Yansıtılmış yüklemler — SMT tanımlarına dönüşen saf işlevler.
- `where ensures` son koşulları.
- Döngü değişmezleri: **her** tümevarım adımı açıkça yazılmalıdır.
- Sonlanma (termination) için `decreases`.
- Değişmezleri SMT çözücüsü kanıtlar; siz onları yazarsınız.

## Sırada ne var {#next}

- **[Kanıtlar](/tr/docs/verification/proofs)** — SMT yeterli olmadığında bir kanıt terimi yazın.
- **[SMT yönlendirmesi](/tr/docs/verification/smt-routing)** — çözücü bağdaştırıcılarının neyin dağıtılacağına nasıl karar verdiği.
- **[İyileştirme kalıpları](/tr/docs/cookbook/refinements)** — yaygın deyimler.
