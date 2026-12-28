---
sidebar_position: 33
title: Etkin Desenler
description: "F# tarzı kullanıcı tanımlı desenler — tam, kısmi ve parametreli."
locale: "tr"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/tr/docs/language/active-patterns"
---

# Etkin Desenler {#active-patterns}

**Etkin desen** (active pattern), kullanıcı tarafından tanımlanan bir eşleme koludur.
Yapıcı deseni gibi görünür ve hissedilir, ancak eşleme mantığı sıradan bir
işlev gövdesidir — yani eşleyici, eşleşip eşleşmediğine (ve nasıl eşleştiğine)
karar vermeden önce girdiyi hesaplayabilir, ayrıştırabilir veya yoklayabilir.

Bu sayfa şunları belgeler:

- Bir etkin desenin nasıl **bildirileceği** (`pattern …`).
- Bir etkin desenin `match` kollarında nasıl **kullanılacağı**.
- **Tam** (total) ve **kısmi** (partial) desenler arasındaki fark.
- Desen birleştiricileri (`&`, `|`).

## Hızlı başlangıç {#quick-start}

Özel desen görünümlerini çalıştırılabilir Verum içinde temiz bir şekilde modellemek için bugün tam bir toplam tür (sum-type) sınıflandırıcısı çalıştırın:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## İlk örnek {#a-first-example}

İdyomatik F# "çift sayılar" deseni:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

`pattern Even(n: Int) -> Bool = n % 2 == 0;` bildirimi şu anlama gelir:
*"`Even`, bir `Int` alan ve `n % 2 == 0` olduğunda eşleşen bir desendir."*

Eşleme kolunda `Even()` parantez içi argüman taşımaz çünkü `n` eşleme öznesinin
kendisidir. Boş parantezler bunun **tam** bir desen olduğunun işaretidir — her
zaman evet/hayır kararına ulaşır ve alt değerler çıkarmaz.

## Bildirim dilbilgisi {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* desen için parametreler *)
pattern_params      = [ param , { ',' , param } ] ;  (* eşleme öznesi/özneleri *)
```

Desenin **sonuç türü** kategorisini belirler:

| Sonuç türü   | Tür     | Anlamı                                        |
|--------------|---------|-----------------------------------------------|
| `Bool`       | Tam     | Özne eşleşiyor mu? Çıkarma yok.               |
| `Maybe<T>`   | Kısmi   | Özne eşleşirse bir `T` çıkar.                 |

## Tam desenler {#total-patterns}

`Bool` döndürür. Bir koşulu desen olarak test etmek için kullanılırlar:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

`&` desen-VE birleştiricisi ile birleşirler:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&`, **her iki** desen de eşleştiğinde eşleşir. `|` (veya-deseni) aksine,
`&` yeni bir dal oluşturmaz; aynı özneyi iki koşuldan geçirir.

## Parametreli desenler {#parameterised-patterns}

Bir desen, eşleme öznesine ek olarak eşleme noktasında sağlanan **desen
parametreleri** de alabilir. Dilbilgisi iki parantezli grup kullanır:

```verum
//                       desen parametreleri    eşleme öznesi
//                            ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

**İlk** parantezli grup desen parametreleridir; **ikinci** grup ise eşleme
öznesidir. Tam parametreli desenler eşleme kollarında her zaman çift parantez
kullanır: `InRange(0, 100)()`.

:::caution{title="Desen parametreleri ayrıştırılır ancak henüz tür denetimine bağlanmamıştır"}

Ayrıştırıcı iki gruplu parametreli sözdizimini (`pattern Name(p: T)(subject: U)`)
kabul eder, ancak `PatternDecl` oluştururken şu anda ilk parametre grubunu
düşürür ve `verum_types` yalnızca eşleme öznesi parametrelerini kaydeder.
Parametre bağlama denetim ve alçaltma (lowering) aşamalarına bağlanana kadar,
değer parametreli yüklemler için parametresiz tam/kısmi etkin desenler veya
`match` `if` muhafızları kullanın.

:::

## Kısmi desenler {#partial-patterns}

`Maybe<T>` döndüren bir desen **kısmidir**: eşleşme durumunda eşleme kolunun
bağlayabileceği bir `T` üretir:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

İkinci parantez `(n)` bir **bağlama deseni** içerir — kısmi desenin
çıkardığı değeri bağlayan sıradan bir desen.

Parametreli kısmi desenler de aynı şekilde çalışır:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Veya parametresiz yalın biçim:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## İç içe konumlarda desen kullanımı {#using-patterns-in-nested-positions}

Etkin desenler yalnızca `match` üst düzeyinde değil, **bir desenin görünebildiği
her yerde** görünebilir:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Yapı bozma (destructuring), `let else`, `if let` zincirleri ve akış
desenleriyle bileşirler.

## Muhafızlarla (guards) etkileşim {#interaction-with-guards}

Etkin desenler, eşleme kollarındaki `if` muhafızlarının çoğu kullanımının
yerini alır. İki biçim birbirinin yerine kullanılabilir ancak farklı niyet
taşır:

```verum
// Muhafız biçimi: koşul geçicidir, bu kola özeldir.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Etkin desen biçimi: koşul adlandırılmıştır, yeniden kullanılabilir ve bileşimlidir.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Koşul yeniden kullanılabilir olduğunda veya birden fazla yerde geçtiğinde etkin
desenleri; tek seferlik denetimler içinse muhafızları tercih edin.

## Görünürlük {#visibility}

`public pattern`, diğer herhangi bir üst düzey öğe gibi dışa aktarılır. Özel
desenler modül yerelidir. Etkin desenler her zaman üst düzey bildirimlerdir
— `implement` blokları `pattern` öğelerini değil; işlevleri, ilişkili türleri,
sabitleri ve kanıt tümcelerini kabul eder — bu nedenle genel (generic) bir türe
kapsamlı bir desen kendi tür parametrelerini bildirir:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Genel desenler {#generic-patterns}

Desenler, öznelerinin türü üzerinde genel (generic) olabilir:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Tür parametreleri sıradan genel sözdizimi (açılı parantezler) ile bildirilir.

## Kapsamlılık {#exhaustiveness}

Etkin desenler kapsamlılık denetleyicisine karşı **opaktır** — derleyici,
genel olarak bir etkin desen kümesinin tüm durumları kapsadığını kanıtlayamaz.
Tek alternatifler etkin desenler olduğunda her şeyi yakalayan bir `_ =>` kolu
eklemeniz **gerekir**:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // Even & Odd mantıksal olarak Int'i kapsasa bile zorunludur
}
```

Çözücü `@verify(formal)` bir işlev altında kolların tam olduğunu kanıtlayabilirse
`unreachable()` gövdesi optimize edilerek kaldırılır — bkz.
[Kanıt DSL'i](/tr/docs/language/proof-dsl).

## Bildirim hızlı başvuru tablosu {#declaration-cheatsheet}

| Biçim                                | Bildirim                                                                  | Eşleme noktası kullanımı |
|--------------------------------------|---------------------------------------------------------------------------|--------------------------|
| Tam, parametresiz                    | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                 |
| Tam, parametreli                     | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`      |
| Kısmi, parametresiz                  | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`             |
| Kısmi, parametreli                   | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`     |
| Genel kısmi                          | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`             |

## Dilbilgisi {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* tam, parametresiz *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* kısmi, parametresiz *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* parametreli *)
```

## Ayrıca bkz. {#see-also}

- **[Desenler](/tr/docs/language/patterns)** — tam desen dilbilgisi.
- **[Yapı Bozma](/tr/docs/language/destructuring)** — bağlamalardaki desen biçimleri.
- **[Etiketli Sabitler](/tr/docs/language/tagged-literals)** — `RegexMatch` için
  doğal girdi olan `rx#"..."`.
