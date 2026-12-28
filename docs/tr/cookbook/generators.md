---
title: Üreteçler (senkron ve asenkron)
description: 'fn* ve async fn* — yield ile tembel diziler, birleştiriciler, hata yayılımı, geri basınç (backpressure).'
locale: "tr"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/tr/docs/cookbook/generators"
---

# Üreteçler {#generators}

Bir üreteç, değerlerin tamamını baştan hesaplamak yerine değerler arasında
askıya alarak **tembel (lazy)** biçimde bir dizi üreten işlevdir. Verum iki
çeşit sunar:

- `fn*` — senkron üreteç; bir yineleyici (`Iterator<Item = T>`) üretir.
- `async fn*` — asenkron üreteç; bir asenkron yineleyici (`AsyncIterator<Item = T>`, `for await` ile tüketilir) üretir. Standart kütüphanedeki daha alt düzey yoklama tabanlı karşılığı, `StreamExt` protokolü akış birleştiricileri sağlayan `Stream<Item = T>` (`core.async.stream`) türüdür.

Bayt kodu yorumlayıcısı, değer parametresi olan bir `fn*` üretecinin ilk
`yield` öncesindeki ilk devam ettirmesini (resume) reddedebilir. Standart
kütüphane ayrıca değer üretebilen (yield), bekleyen işi bildirebilen ve
tamamlandığında durumunu serbest bırakabilen geri çağrım tabanlı yineleyiciler ve
akışlar sağlar. [Standart kütüphane üreteç oluşturucuları](/tr/docs/stdlib/async#generators).

Eş-tümevarımlı (coinductive — gözlem odaklı) karşılığı için
[dil/es-kaliplar](/tr/docs/language/copatterns) sayfasına bakın. Üreteçler
buyurgandır — onları `yield` ile sürersiniz; `cofix` işlevleri ise
gözlemseldir — tüketiciler onları `.head` / `.tail` isteyerek sürer.

## Senkron üreteç — `fn*` {#sync-generator-fn}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` bir üreteç bildirir. `yield value` bir sonraki öğeyi
üretir ve askıya alır; yürütme yineleyicinin `.next()` yöntemine yapılan bir
sonraki çağrıda devam eder.

### Durum ile {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Dahili olarak derleyici, üreteci bir **durum makinesine (state machine)**
derler — her `yield` bir askıya alma noktasıdır. Üretecin yerel değişkenleri
durumun alanları haline gelir.

### Parametreli {#parameterised}

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

Üreteçler argüman alabilir ve diğer yineleyicilerle etkileşime girebilir.

## Senkron üreteçleri tüketme {#consuming-sync-generators}

Bir üreteci `for` ile sürün veya tükenene kadar `next()` ile değer çekin:

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

Üreteçler birer yineleyicidir, dolayısıyla bağdaştırıcı (adapter) zinciri
de geçerlidir — burada bir üreteç ifadesi üzerinde `collect` ile
somutlaştırılmıştır:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Sınırsız bir diziyi durdurmak için alt akıştaki bir bağdaştırıcıya güvenmek
yerine, onu kaynağında sınırlandırın — üreteç gövdesinde çıkış koşulu olan
bir `while` ya da `gen{…}` içinde sınırlı bir aralık kullanın.

`Iterator` protokolünün tamamı geçerlidir — `.map`, `.filter`, `.flat_map`,
`.zip`, `.chain`, `.cycle`, `.step_by`, …. Bkz.
[`stdlib/base`](/tr/docs/stdlib/base).

## Asenkron üreteç — `async fn*` {#async-generator-async-fn}

Askıya alma içeren diziler (ağ, dosyalar, akışlar) için:

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` yolu `&Path` olarak değil, `&Text` olarak alır.
    // `BufReader<R: Read>`, alttaki `File` örneğini `into_inner()` ile sarar.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` yanıtı `IoResult<Maybe<Text>>` şeklindedir — EOF,
        // sıfır bayt sayısı değil `Maybe.None`'dır. `read_line_async` yoktur.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### `for await` ile tüketme {#consume-with-for-await}

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await`, `for` döngüsünün asenkron karşılığıdır. Her yineleme bir
sonraki öğeyi bekler (`await`), böylece tüketici ve üretici işbirlikçi
şekilde sırayla çalışır.

### Akışlar birleştirici dostudur {#streams-are-combinator-friendly}

`core.async.stream.StreamExt`, `Stream` türünü birleştiriciler ve
tüketicilerle (sinks) genişletir:

| bağdaştırıcı | bağdaştırıcı | bağdaştırıcı |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Örnek: `Http1Client` ile bir URL listesini `Stream` ardışık düzeni
üzerinden getirme:

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

Sıralı `.then(...)` yerine uçuş halindeki (in-flight) future'lar arasında
sınırlı paralelliğe gereksinim duyduğunuzda `.for_each_concurrent(Maybe.Some(16), |url| ...)`
kullanın.

## Bir üreteci kapatma {#closing-a-generator}

Dil üreteçleri (`fn*`) düşürüldüklerinde (dropped) yakalanan kaynakları
serbest bırakır ve bir `.close()` yöntemi tanımlamaz. `core.async.generator`
içindeki standart kütüphane üreteç türleri (`Generator`, `AsyncGenerator`,
`FnGenerator`, `UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`,
`SuccessorGenerator`), deterministik erken temizlik için açık `close()` ve
`has_next()` yöntemleri sağlar:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // durumu serbest bırak ve tükenmiş olarak işaretle
assert(!g.has_next());
```

`close()` sonrasında `.next()` çağrıları `Maybe.None` döndürür.

## Üreteçlerden hata yayılımı {#error-propagation-from-generators}

`Result<T, E>` üreten bir `async fn*` yaygındır. Bir yardımcı:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

Bir `async fn*` üzerinde `throws(E)` ile üreteç `T` değerleri üretir; hata
durumunda yayılım `for await` döngüsünü kısa devre yapar:

```verum
for await line in try_lines(path) {
    process(line);
}
// Üreteç hata fırlatırsa `for await` hatayı döndürür.
```

`Result<T, E>` üreten bir üretece eşdeğerdir, ancak daha ergonomiktir.

## Geri basınç (Backpressure) {#backpressure}

Asenkron üreteçler `.await` noktalarında askıya alınır. Yavaş çeken bir
tüketici, hızlı üreten bir üreticiyi otomatik olarak yavaşlatır — **yerleşik
geri basınç**. Kanala gerek yoktur.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // kaynak bizi bekler
    }
}
```

## Üreteç ifadesi — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

Tek seferlik tembel diziler için üreteç ifadesi biçimini kullanın — ayrı
bir işlev tanımlamaya gerek yoktur:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Bkz. [dil/kavramalar](/tr/docs/language/comprehensions) — `gen`, beş
kavrama (comprehension) biçiminden biridir.

## Tuzaklar {#gotchas}

### `fn*` gövdesi dışında `yield` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // DERLEME HATASI: yield yalnızca fn* / async fn* içinde geçerlidir
}
```

### Bir üreteç içinde `return value;` {#return-value-in-a-generator}

Üreteçler bir değerle `return` edemez — diziyi sonlandırmak için yalnızca
yalın `return` kullanılabilir. Son bir değere gereksiniminiz varsa önce onu
`yield` edin, sonra `return` edin.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### `.collect()` üzerinde sonsuz üreteçler {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` sonsuza dek çalışır. Sonlu bir önek
istiyorsanız `.collect()` öncesine bir `.take(n)` ekleyin.

### İptal yalnızca `.await` noktalarında {#cancellation-only-at-await-points}

Asenkron üreteçler iptali yalnızca `.await` noktaları arasında dikkate alır.
Bir `async fn*` içindeki uzun bir senkron blok iptali geciktirir. İptal
denetim noktaları eklemek için `yield_now().await` ekleyin.

## Derleme zamanı ve çalışma zamanı — üreteçler VBC'dir {#compile-time-vs-runtime-generators-are-vbc}

Üreteçler VBC'de (Verum bayt kodu) bir durum makinesine derlenir. Üretecin
yakaladığı yerel değişkenler alanlara dönüşür; `yield` ise bir döndürme-artı-devam-etme
(return-plus-resume) işlemine dönüşür. Ortaya çıkan kod hızlıdır — ek yük,
elle yazılmış bir yineleyici kaydıyla yaklaşık olarak aynıdır.

## Ayrıca bakınız {#see-also}

- **[dil/asenkron-eszamanlilik](/tr/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  dilbilgisi.
- **[dil/kavramalar](/tr/docs/language/comprehensions)** —
  `gen{ ... }` ifadeleri.
- **[dil/es-kaliplar](/tr/docs/language/copatterns)** — gözlemsel ikili
  olarak `cofix`.
- **[`stdlib/base`](/tr/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/tr/docs/stdlib/async)** — `Stream`.
