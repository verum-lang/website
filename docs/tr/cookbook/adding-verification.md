---
title: "Mevcut bir işleve `@verify(formal)` ekleme"
description: "Düz bir işlevi doğrulama basamaklarında yukarı taşıyın."
locale: "tr"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "642fb694b3cd98a3"
slug: "/tr/docs/cookbook/adding-verification"
---

# `@verify(formal)` ekleme {#adding-verify-formal}

Mevcut kod halihazırda `@verify(static)` alır — veri akışı + CBGR (yetki tabanlı nesil referansları) +
temel iyileştirmeler. Bir işlevi SMT düzeyine nasıl yükselteceğiniz aşağıda açıklanmıştır.

### Başlangıç noktası {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Adım 1 — parametreler arası değişmezi belirtin {#step-1-state-the-cross-parameter-invariant}

`clamp` işlevinin anlamlı olabilmesi için `hi >= lo` gerekir. Bunu kodlayın:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

`hi >= lo` koşulunu kanıtlayamayan çağırıcılar artık bir derleme hatası alır.

### Adım 2 — sonkoşul (postcondition) ekleyin {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Adım 3 — SMT'yi etkinleştirin {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Derleyin:

```
[verify] clamp   ✓ (formal, 6 ms)
```

Tamamlandı — yetenek yönlendiricisi (capability router) SMT katmanına yönlendirdi ve sonkoşul
her dalda kanıtlandı.

### Bir döngüyü yükseltme — değişmezler ekleyin {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Üç bileşen:

- **`invariant`** döngü girişinde ve her yinelemeden sonra sağlanır.
- **`decreases`** her yinelemede kesin olarak azalır — sonlanmayı kanıtlar.
- Değişmez + döngü çıkış koşulu `!(i < n)`, sonkoşulu ima eder.

### Portföy doğrulamasına yükseltme {#graduating-to-portfolio}

Kodunuzun kritik %1'lik kısmı için:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Birden fazla çözücü bağdaştırıcısını paralel olarak çalıştırır ve uyuşup uyuşmadıklarını doğrular. Bu tek işlev için ~2× derleme
maliyeti vardır. Uyuşmazlık → ayrıntılı tanılama çıktısıyla CI hatası.

### SMT başarısız olduğunda {#when-smt-fails}

Yaygın başarısızlık biçimleri ve çözümleri:

**"Timed out after 5000 ms"**: sınırsız niceleyici, yoğun
doğrusalsızlık veya çözücünün ayrıştıramadığı bir yüklem (predicate).

- Bir ara doğrulama ekleyin: `assert(helper_lemma());` — kanıtı
  böler.
- Karmaşık bir yüklemi, çözücünün yeniden kullanabileceği adlandırılmış ve yansıtılmış (reflected) bir işleve
  taşıyın.
- `@verify(thorough)` düzeyine yükseltin — mevcut çözücü bağdaştırıcılarını
  ve taktik tabanlı kanıt aramasını paralel olarak yarıştırır; farklı bağdaştırıcılar
  doğrusal olmayan aritmetiği ve dizeleri farklı güçlü yönlerle ele alır, bu nedenle
  yarış genellikle zor hedeflerin önünü açar.
- Niceleyicileri sınırlayın: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: çözücü sözleşmeyi ihlal eden bir girdi
buldu.

- Karşı örneği dikkatlice okuyun — bazen yanlış olan kod değil,
  sözleşmedir.
- Ya da kod, hesaba katmadığınız bir durum için hatalıdır.

**"Cannot prove termination"**: eksik veya hatalı `decreases`.

- Her iyi-temelli (well-founded) ölçüt çalışır: `n - i`, `xs.len()`, sözlük sırasıyla çift sıralama
  `(xs.len(), ys.len())`.
- Alışılmadık özyinelemeler için bir `decreases measure_fn(&inputs)` sağlayın.

### İş akışı ipucu {#workflow-tip}

Katı başlayın, gerekirse gevşetin:

```
@verify(runtime)      →   prototip; yalnızca assert'ler
@verify(static)       →   varsayılan; ücretsiz
@verify(formal)       →   değişmezleri belirtin; SMT katmanı kanıtlar
@verify(thorough)     →   güvenlik-kritik; birden fazla bağdaştırıcı
@verify(certified)    →   çekirdek sınıfı; kanıt terimi gerekir
```

Ve kod olgunlaştıkça öğeleri listede aşağı doğru taşımaya devam edin.

### Ayrıca bakınız {#see-also}

- **[Kademeli doğrulama](/tr/docs/verification/gradual-verification)**
- **[SMT yönlendirme](/tr/docs/verification/smt-routing)** — çözücü bağdaştırıcılarının nasıl seçildiği.
- **[Doğrulanmış veri yapısı eğitimi](/tr/docs/tutorials/verified-data-structure)**
  — döngü değişmezleriyle eksiksiz anlatım.
