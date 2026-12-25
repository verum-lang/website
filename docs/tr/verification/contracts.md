---
sidebar_position: 4
title: Sözleşmeler
description: "Verum belgeleri: Sözleşmeler."
locale: "tr"
canonicalId: "verification/contracts"
canonicalSha256: "89babe4124cec2d7"
slug: "/tr/docs/verification/contracts"
---

# Sözleşmeler {#contracts}

Sözleşmeler, işlevlere ve döngülere ön koşullar, son koşullar ve değişmezler ekler. "Bunun geçerli olduğunu düşünüyorum" ile "derleyici bunun geçerli olduğunu kanıtladı" arasındaki köprüdür.

:::note{title="`verum check` SMT yükümlülüğü geçişini çalıştırmaz"}
`verum check` tür denetimi yapar ve statik olarak çözemediği her şey için çalışma zamanı iddiasına (runtime assertion) geri döner — çözücüyü çağırmaz, dolayısıyla herhangi bir türden sözleşme hatası bildiremez. `requires`/`ensures`/iyileştirme yükümlülüklerini SMT aracılığıyla çözen ve bunlar üzerinde hata verebilen özel giriş noktası `verum verify` komutudur. Bir sözleşme ihlalini görmeye çalışıyor ve `verum check` hiçbir şey bildirmiyorsa, bu beklenen bir durumdur — `verum verify` komutuna başvurun.
:::

## Bir bakışta tümcecik sözdizimi {#clause-syntax-at-a-glance}

Verum, sözleşme tümceciklerini eşdeğer iki biçimde kabul eder.

**Yalın biçim** — her tümcecik anahtar sözcüğü kendi imza satırında tek başına yer alır. Her ön koşul kendi `requires` anahtar sözcüğünü alır; her son koşul kendi `ensures` anahtar sözcüğünü alır. Standart kitaplık boyunca ve `vcs/specs/L1-core/proof/contracts/` altındaki VCS uyumluluk belirtimlerinde kullanılan biçim budur:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

**`where` biçimi** — tek bir `ensures` içeren tek satırlı imzalar için kabul edilir:

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Derleyicinin bugün zorunlu kıldığı iki dikkat edilmesi gereken nokta:

1. `where requires` ayrıştırılmaz — kendi imza satırında yalın `requires` anahtar sözcüğünü kullanın.
2. Her ön koşul / son koşul kendi anahtar sözcüğünü alır; tek satırda virgülle birleştirme (ör. `requires a, b, c` veya `ensures x, y`) ayrıştırmada başarısız olur. Anahtar sözcüğü her tümcecik için yineleyin.

## `requires` — ön koşullar {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Birden fazla ön koşul: `requires` anahtar sözcüğünü yineleyin (tek satırda virgülle birleştirme yapmayın).

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Her çağıran, tüm `requires` tümceciklerinin mantıksal birleşimini (conjunction) sağlamak zorundadır — bu bölümün ortaya koyduğu iddia budur ve test edildiği biçimiyle şu anda geçerli değildir. Sabit bir `0` argümanıyla çağrılan `fn divide(a: Int, b: Int) -> Int requires b != 0 { a / b }` doğrudan `verum verify` ile denetlenmiştir: hem `divide` hem de çağıranı bir hata yerine `Proved` bildirmiştir. **Burada yer alan çıktı dökümü düzeltilmek yerine kaldırılmıştır** — biçim açısından hiçbir zaman gerçek `verum verify` çıktısıyla (kaynağa sabitlenmiş bir `error[...]` bloğu değil, ham bir karşı örnek içeren işlev başına rapor) eşleşmiyordu ve iddianın kendisi de yeniden üretilemediğinden, "düzeltilmiş" bir döküm göstermek geçen bir denetimi başarısız oluyormuş gibi yanlış tanıtırdı. Çağıran tarafında ön koşul sağlanmasının hiç zorunlu kılınıp kılınmadığı bir belgeleme boşluğu değil, açık bir sorudur.

Ön koşullar, iyileştirme türleri ile doğal biçimde birleşir. Yukarıdaki örnek şununla eşdeğerdir:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Ön koşul tek bir parametreyle ilgili olduğunda iyileştirme biçimini; birden fazla parametreyi kapsadığında veya dış duruma başvurduğunda `requires` tümceciğini yeğleyin:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — son koşullar {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Her `ensures` anahtar sözcüğü tek bir mantıksal (boolean) ifade alır; birden fazla tümcecik, anahtar sözcük yinelenerek birleştirilir. `result`, dönüş değerine başvurur.

## Döngü `invariant` ve `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** girişte ve her yinelemeden sonra geçerlidir.
- **`decreases`** her yinelemede kesin olarak azalan iyi temellendirilmiş (well-founded) bir ölçüdür — sonlanmayı kanıtlar.

Açık bir `decreases` olmadığında, derleyici döngü biçiminden (`i += 1` ile `while i < n`) bir tane çıkarmaya çalışır. Çıkarım başarısız olduğunda onu siz sağlarsınız.

## `throw` ve hata çerçevesi {#throw-and-the-error-frame}

`throws(E)` içeren bir işlev, hata durumları için de bir sözleşme üstlenir:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int64 = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## Sözleşmelerde `forall` / `exists` {#forall-exists-in-contracts}

Sınırlı niceleyiciler birinci sınıf öğelerdir:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Sınırsız niceleyicilere (`forall i: Int. ...`) izin verilir ancak kanıt başarımını düşürebilir; çözücü çoğu zaman tetikleyicilere (trigger) gereksinim duyar.

## `old()` — önceki duruma başvurma {#old-referring-to-prior-state}

Durumu değiştiren yöntemlerin son koşullarında `old(self.field)`, alanın çağrı girişindeki değerine başvurur:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Sözleşme kalıtımı {#contract-inheritance}

Bir protokol sözleşmeler bildirebilir; gerçeklemeler bunları sağlamak zorundadır:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Some(_) => self.len() == old(self.len()) - 1,
            None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Her `implement Stack<T> for X` bildiriminin sözleşmeleri sağlaması zorunludur; derleyici her gerçekleme için yöntem başına bir yükümlülük üretir.

## Belge olarak sözleşmeler {#contracts-as-documentation}

Doğrulamadan geçen sözleşmeler aynı zamanda belge işlevi görür. Belge oluşturma aracı (`verum doc`) bunları üretilen başvuru belgesine çıkarır:

```verum
/// Transfers `amount` from `from` to `to`, assuming both accounts
/// are distinct and `from` has sufficient balance.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Ayırma mantığı (seçili durumlar) {#separation-logic-selected-cases}

Ayırma iddiaları (separation assertions), yığın (heap) hücrelerinin tam sahipliğini ve ayrık birleşimini ifade eder. Açık SMT API'si `verum_smt::separation_logic::SepLogicEncoder`'dır. İddialar arasındaki gerektirmeleri denetler; tek başına bir işlev gövdesinin bellek erişimlerini kanıtlamaz veya yeniden oynatılabilir bir çekirdek sertifikası sağlamaz. Kaynak çağrıları bildirilen anlamlarını korur; bir işlev adı uzamsal (spatial) anlambilimi seçmez.

Desteklenen çekirdek; boş yığınları, tekil sahipliği, ayırıcı birleşimi (separating conjunction) ve kapsamlı skaler mantığı kapsar. Genel dizi bölümleri ve özyinelemeli yerleşimler bu kodlayıcı tarafından kurulmaz. Kesin anlambilim, desteklenmeyen durumlar ve kaynak tümleştirme sınırı için [Ayırma mantığı](./separation-logic.md) sayfasına bakın.

## Ayrıca bkz. {#see-also}

- **[Aşamalı doğrulama](/tr/docs/verification/gradual-verification)** — her sözleşmenin ne zaman denetlendiği.
- **[İyileştirme yansıtması](/tr/docs/verification/refinement-reflection)** — sözleşme sözcük dağarcığını yansıtılmış yüklemlerle genişletme.
- **[Kanıtlar](/tr/docs/verification/proofs)** — sözleşmeler elle çözümleme gerektirdiğinde.
