---
title: "&checked T, &T ve &unsafe T ne zaman kullanılır"
description: "Üç referans katmanı, tek karar."
locale: "tr"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/tr/docs/cookbook/references"
---

# Referans katmanları — bir karar akış şeması {#reference-tiers-a-decision-flowchart}

**Sırasıyla kendinize sorun:**

### 1. Dereferans başına 1.2–1.7 ns'yi önemsiyor muyum? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **Hayır** → `&T` kullanın. Kodun %90+'ı için varsayılandır.
- **Evet** → devam edin.

### 2. Derleyici referansın asla hedefinden uzun yaşamayacağını kanıtlayabilir mi? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Evet, otomatik olarak** — kaçış analizi (escape analysis) `&T` referansını
  `&checked T` katmanına yükseltir. Maliyet: 0 ns. Hiçbir şey yapmanız gerekmez.
- **Evet, ama bunu garanti altına almak istiyorum** — açıkça `&checked T`
  isteyin. Kaçış analizi kaçmamayı kanıtlayamazsa derleyici, sessizce çalışma
  zamanı denetimine geri dönmek yerine yükseltmeyi reddeder.
- **Hayır, ve bunu kendim kanıtlamaya hazırım** → `&unsafe T`.

### 3. Aksi halde {#3-otherwise}

`&T`. **1.2–1.7 ns** düzeyinde (15 ns hedefinin oldukça altında) denetim,
neredeyse tüm kodlarda görünmezdir.

## Hızlı Başlangıç {#quick-start}

Sıradan API'ler için varsayılan `&T` referanslarını, sıfır ek yükle derleme
zamanı kaçış doğrulaması istediğiniz yerlerde ise açık `&checked T`
referanslarını kullanın:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Üç katman karşılaştırması {#three-tier-comparison}

| Katman | Sözdizimi | Dereferans başı maliyet | Güvenlik yetkisi | Tipik tetikleyiciler / kullanım alanları |
|---|---|---|---|---|
| **Katman 0** | `&T` / `&mut T` | ~1.2–1.7 ns (hedef &lt; 15 ns) | Çalışma zamanı CBGR nesil + dönem denetimi | Kodun %90+'ı için varsayılan; koleksiyonlarda saklanan, döndürülen veya opak sınırları geçen referanslar |
| **Katman 1** | `&checked T` / `&checked mut T` | 0 ns | Derleme zamanı kaçış analizi | Ödünç alma kazara kaçtığında derleme hatası istediğiniz sıcak iç döngüler ve sayısal çekirdekler |
| **Katman 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Çağıran tarafından belgelenmiş `// SAFETY:` kanıtı | FFI sınırları, `core.mem` içindeki özel ayırıcılar ve doğrulanmış kilitsiz veri yapıları |

---

## Varsayılan durum {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // CBGR denetimli dereferans
}
```

Zamanın %95'inde istediğiniz budur. Kaçış analizi genellikle AOT sırasında
denetimi ortadan kaldırır.

---

## Açık `&checked T` {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

`&checked T` kullanımını şu durumlarda tercih edin:

- İşlev başarım açısından kritik bir yoldaysa (profil doğrulamalıdır).
- Derleyicinin çalışma zamanı denetimi gerektirecek kodu reddetmesini istiyorsanız.
- Çağıran, çağrı süresi boyunca referansı doğal olarak elinde tutuyorsa
  (yığın-yerel, arada depolama yok).

Kaçış analizi bir `&checked T` referansının hedefinin yaşam süresi içinde
kaldığını doğrulayamadığında — örneğin değişebilir bir alana saklandığında,
kapsam dışına kaçtığında veya opak bir sınırı geçtiğinde — derleyici
yükseltmeyi reddeder. Bu noktalar için `&T` tutun, ödünç almanın kaçmasını
önlemek için kodu yeniden yapılandırın ya da açık bir güvenlik gerekçesiyle
`&unsafe T` kullanın. Derleyici tanılamalarının nasıl sunulduğu için bkz.
[araçlar → LSP](/tr/docs/tooling/lsp#diagnostics).

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: callers guarantee dst.len() >= src.len() and the
    // regions do not overlap.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

`&unsafe T` kullanımını şu durumlarda tercih edin:

- FFI sarmalayıcıları yazarken — işaretçiler C kodundan gelir.
- `core.mem` içinde ilkeller uygularken.
- Sıfır maliyete ihtiyacınız varsa VE derleyici güvenliği kanıtlayamıyorsa
  VE neden güvenli olduğunu bir yorumda açıklayabiliyorsanız.

Her `&unsafe T` kullanımı gerekçelendirilmelidir. Kural:

```verum
// SAFETY: <dayandığınız değişmez ve nasıl sağlandığı>.
let out: &unsafe T = ...;
```

---

## Yükseltme incelemesi {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Katman 0** = çalışma zamanı CBGR denetimli `&T`.
- **Katman 1** = `&checked T` (açık veya otomatik olarak yükseltilmiş).
- **Katman 2** = `&unsafe T`.

Sıcak bir işlevde düşük yükseltme oranı, derleyicinin denetimi tutmak
zorunda kaldığı anlamına gelir. İnceleyin — `--escape` tarafından bildirilen
yaygın nedenler şunlardır:

- Referans kapsam dışına kaçar veya değişebilir bir alana saklanır.
- Bir async/await veya istisna işleme sınırını geçer.
- Harici bir işleve veya opak bir sınıra (kapanışlar, protokol nesneleri) geçirilir.
- Bellek ayırma tüm kullanımlara baskın gelmez (dominate etmez) veya güven
  yükseltme eşiğinin altına düşer.

---

## Deyimler {#idioms}

### Döngüde kısa ömürlü ödünç alma {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item türü &Item'dır, yükseltilir
    process(item);
}
```

Neredeyse her zaman sıfır maliyetli bir `&checked` olur.

### Saklanan referans → bunun yerine sahiplenin {#stored-reference-own-it-instead}

```verum
// Ayrıştırılır, ancak `'a` atılır — hiçbir şey vadetmez
type Cache<'a> is { data: &'a Map<Key, Value> };

// Kastettiğinizi söyleyin: kayıt sayımlı bir tutamaca sahiptir
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>`, referans sayımlı bir yığın (heap) tutamacı saklar; `&T` ise
16 baytlık bir `ThinRef` (işaretçi + nesil + dönem/yetkiler) veya 32 baytlık
bir `FatRef` taşır. Uzun ömürlü kayıtlar için bir `Shared<T>` sahiplenmek,
sahiplik sınırını temiz biçimde ifade eder ve referansları Katman 0'da
tutmaktan kaçınır.

### Zincirleme yöntemler {#chained-methods}

```verum
user.address.city.name       // her `.` dereferansı yükseltilmedikçe 1.2–1.7 ns'dir
```

Eniyileyici (optimiser) genellikle bitişik CBGR denetimlerini zincirin başında
tek bir doğrulamada birleştirir.

---

## Ayrıca bakınız {#see-also}

- **[Dil → CBGR](/tr/docs/language/cbgr)** — denetimin nasıl çalıştığı.
- **[Mimari → CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)**
  — veri yapıları, kaçış analizi (escape analysis), yükseltme algoritması.
- **[Başarım](/tr/docs/guides/performance)** — 1.2–1.7 ns'nin bile önemli olduğu durumlar.
