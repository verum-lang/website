---
sidebar_position: 3
title: "Doğrulanmış bir veri yapısı"
description: "Sıralı bir liste uygulayın — ve sıralama değişmezini SMT ile kanıtlayın."
locale: "tr"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/tr/docs/tutorials/verified-data-structure"
---

# Doğrulanmış bir veri yapısı {#a-verified-data-structure}

**Süre: 60 dakika. Ön koşullar: [İyileştirme türleri](/tr/docs/language/refinement-types),
[Kademeli doğrulama](/tr/docs/verification/gradual-verification).**

`SortedList<T>` oluşturacağız — tür sisteminin sıralı olduğunu garanti
ettiği bir liste. Derleyici her değişikliğin bu değişmezi (invariant)
koruduğunu kanıtlar.

## Hızlı başlangıç {#quick-start}

Biçimsel SMT kanıtlarını eklemeden önce temel sıralı ekleme değişmezini
doğrudan `fn main()` içinde çalıştırın:

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## Proje kurulumu {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Aşağıda gösterildiği gibi `src/sorted_list.vr` dosyasını oluşturun, ardından `@verify(formal)` yükümlülüklerini çözümlemek için `verum verify` komutunu çalıştırın (Not: `List<T>`, çalışma zamanı denetimleri için yerleşik bir `is_sorted(&self)` yöntemi de sunar; burada SMT çözücünün doğrudan yansıtabilmesi için saf bir serbest yüklem tanımlıyoruz).

## 1. Tür {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// İyileştirme türüne sahip sıralı liste: her işlem
/// `xs[i] <= xs[i+1]` koşulunu korur.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Adlandırılmış yüklem — SMT’ye yansıtılabilir.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

Bu noktada `SortedList<T>`, `List<T>` türünün bir iyileştirmesidir —
derleyici bu türdeki her değerin `is_sorted` yüklemini sağlamasını gerektirir.

## 2. Oluşturma {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Boşluktan doğru (vacuously true): boş listenin bitişik çiftleri yoktur.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Derleyici her iki `ensures` cümlesini de denetler. Boşluktan doğru niceleyiciler
hemen çözümlenir.

## 3. Ekleme {#3-insertion}

Zor durum. Doğru konuma ekleme yapmanın sıralılığı koruduğunu
kanıtlamamız gerekiyor.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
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
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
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
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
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
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Asıl işi yapan döngü değişmezleridir (invariant). Her döngü, hem
`is_sorted(&out)` hem de `out.len() == i + j` özelliklerini korumak için
gereken tümevarımsal olguları taşır:
1. Döngü indeksleri sınırlar içinde kalır (`0 <= i <= a.len()`,
   `0 <= j <= b.len()`) ve ana döngü sonlandığında en az bir girdi
   tükenmiş olur (`i == a.len() || j == b.len()`).
2. Çıktının uzunluğu tüketilen indekslerin toplamına eşittir (`out.len() == i + j`).
3. Çıktı şu ana kadar sıralıdır.
4. Çıktıdaki her eleman, `a` içindeki henüz tüketilmemiş her elemandan ≤ değerindedir
   (ve `b`'nin hâlâ kalan elemanları olabileceği sürece `b` için de).

Her iki kuyruk döngüsü de uzunluk ve üst sınır değişmezlerini korumalıdır —
bunlar olmadan çözücü `result.len() == a.len() + b.len()` koşulunu çözümleyemez
veya eklenen her kuyruk elemanının `out` içindeki önceki en büyük elemandan ≥
kaldığını kanıtlayamaz.

## 6. Testler {#6-tests}

`verum test`, `tests/` altındaki `.vr` dosyalarında üst düzey `@test` ve
`@property` işlevlerini keşfeder. `tests/sorted_list_test.vr` dosyasını
oluşturun:

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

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
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

`insert_preserves_sort_forall` işlevinin düz bir `List<Int>` üretip `insert`
çağrısından önce onu sıraladığına dikkat edin. `@property` koşucusu sayısal
`Int` iyileştirmeleri (ör. `Int{ it >= 0 && it <= 100 }`) için sınırlı
üreteçleri otomatik olarak türetir; ancak `is_sorted(self)` gibi yapısal
koleksiyon yüklemleri doğrudan parametre üzerine konduğunda kısıtsız üretime
düşer — üretilen bir `List<Int>` değerinden geçerli bir `SortedList<Int>`
oluşturmak, örneklenen her durumun ön koşulu sağlamasını ve temiz biçimde
küçültülmesini güvence altına alır.

## 7. Çalıştırma {#7-run}

Biçimsel doğrulamayı `verum verify` ile çalıştırın; birim ve özellik
testlerini ise `verum test` ile yürütün:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

Varsayılan olarak `@property` 256 üretilmiş durum çalıştırır (`verum.toml`
içindeki `[test].proptest_cases` veya `@property(runs = ...)` ile
yapılandırılabilir).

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
