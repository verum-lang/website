---
title: Düzenli ifade eşleştirme
description: "core.text.regex ile düzenli ifadeler — match, find, captures, replace, split ve desteklenen sözdizimi."
locale: "tr"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/tr/docs/cookbook/regex"
---

# Düzenli ifadeler {#regex}

Verum’da düzenli ifadeler `core.text.regex` içinde yer alır. Sözdizimini
doğrulayan ve yeniden kullanılabilir bir `RxProg` eşleştirme programını bir
kez derleyen `Regex.new(pattern)` ile derlenmiş bir örüntü oluşturun; bu
çağrı `Result<Regex, RegexError>` döndürür.

:::caution{title="Çalıştırılabilir kodda rx# değişmezleri yerine Regex.new kullanın"}

`rx#"..."` etiketli değişmezi tür denetiminden `Regex` olarak geçer ancak
çalışma zamanında `Regex.new` çağırmak yerine düz bir `Text` sabitine
indirgenir. Bu nedenle bir `rx#"..."` değişmezi üzerinde `.find` çağırmak
`Text.find` işlevine yönlendirilir (örüntünün içinde hedefi arar) ve
`.is_match` çalışma zamanında başarısız olur.

Çalıştırılabilir kodda örüntüleri her zaman `Regex.new` ile oluşturun:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Etiketli değişmezlerin sözcüksel dilbilgisi için
[language/tagged-literals](/tr/docs/language/tagged-literals#pattern-matching)
sayfasına bakın.
:::

## Hızlı Başlangıç {#quick-start}

`Regex.new` ile düzenli ifadeleri derleyin ve girdi dizgilerine karşı
eşleşmeleri denetleyin:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Temel eşleştirme {#basic-match}

`is_match`, örüntünün girdi `Text` değerinin herhangi bir yerinde eşleşip
eşleşmediğini sınar. Tam dizgi eşleşmesi gerektirmek için `^` ve `$` ile
çapalayın.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // satır "error" içeriyorsa true
    let _b = at_start.is_match(line.clone());  // satır "error" ile başlıyorsa true
    let _c = at_end.is_match(line.clone());    // satır "error" ile bitiyorsa true
    Result.Ok(exact.is_match(line))            // yalnızca satır "error" değerine eşitse true
}
```

## Find — ilk eşleşme {#find-first-match}

`find`, ilk eşleşen alt dizgiyi içeren `Maybe<Text>` veya hiç eşleşme yoksa
`Maybe.None` döndürür:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Yakalamalar {#captures}

`captures`, örüntüyü `text` üzerinde çalıştırır ve ilk eşleşme için
`Maybe<List<Text>>` döndürür:

- `caps[0]` — tüm eşleşme.
- `caps[i]` (`i >= 1` için) — *i*-inci konumsal yakalama grubu (1 tabanlı).
- Katılmayan isteğe bağlı gruplar boş `Text` değerleri (`""`) olarak görünür.

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // örn. "2026"
        let month = caps[2];  // örn. "04"
        let day = caps[3];    // örn. "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Adlandırılmış yakalamalar {#named-captures}

Adlandırılmış yakalama grupları (`(?<name>...)` ve `(?P<name>...)`) örüntü
ayrıştırıcısı tarafından reddedilir. Motor yalnızca konumsal yakalama
gruplarını destekler; grup `0` tüm eşleşme, `1..N` ise `captures` tarafından
döndürülen `List<Text>` içinden indeksle okunan parantezli gruplardır.

## Tüm eşleşmeleri yineleme {#iterate-all-matches}

`find_all`, tüm girdiyi istekli (eager) biçimde tarar ve örtüşmeyen her
eşleşmeyi `List<Text>` olarak döndürür:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` dokuz yöntem sunar: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` ve `as_str`. Hem `find_all`
hem de `split` bir `List<Text>` değerini istekli biçimde ayırır ve
`captures` yalnızca ilk eşleşme için grupları döndürür. Her eşleşme için
yakalama gruplarını çıkarmak amacıyla `find_all` çalıştırın ve eşleşen her
alt dizgi üzerinde `captures` çağırın.

## Değiştirme {#replace}

`replace` ilk eşleşmeyi, `replace_all` ise örtüşmeyen her eşleşmeyi yeniden
yazar. Her ikisi de 1 indeksli konumsal yakalama geri başvurularını (`$1`,
`$2`, ...) destekleyen bir değiştirme `Text` değeri kabul eder:

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Özel değiştirme mantığı {#custom-replacement-logic}

`Regex` yalnızca dizgi tabanlı değiştirme sağlar (`replace` ve
`replace_all`); kapanış (closure) tabanlı bir değiştirme geri çağırımı
yoktur. Eşleşme başına hesaplanan yeniden yazımlar için `find_all` (veya
`captures`) tarafından döndürülen eşleşmeler üzerinde yineleme yapın ve
çıktı dizgisini Verum kodunda birleştirin.

## Bölme {#split}

`split`, girdiyi her eşleşmede böler ve bir `List<Text>` döndürür:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Girdi dizgilerini doğrulama {#validating-input-strings}

`Text.matches`, bir düzenli ifade yüklemini değerlendirmek yerine düz `Text`
geçişlerini yineler ve derleme zamanı iyileştirme denetimi yüklemlerdeki
rastgele çalışma zamanı fonksiyon çağrılarını çözümlemez. Yapılandırılmış
dizgileri program sınırlarında `Regex.new` ile bir `Regex` oluşturup
`is_match` sınayarak doğrulayın:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Desteklenen örüntü sözdizimi ve bayraklar {#supported-pattern-syntax-and-flags}

`core.text.regex_engine` içindeki örüntü ayrıştırıcısı şunları kabul eder:

- Değişmezler ve kaçışlı değişmezler (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Karakter sınıfları `[a-z]` ve aralıklar ile sınıf içi kaçışlar içeren
  tümleyen sınıflar `[^...]`.
- ASCII kısa yol sınıfları `\d`, `\w`, `\s` ve tümleyenleri `\D`, `\W`, `\S`.
- `\n` dışındaki herhangi bir baytla eşleşen `.`.
- Yakalama grupları da dahil olmak üzere herhangi bir atom üzerinde açgözlü
  niceleyiciler `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` (son yineleme
  yakalama semantiği ve sıfır genişlikli yineleme koruması ile).
- En üst düzeyde ve gruplar içinde seçenek `|` (en sol-önce).
- Satır çapaları `^` ve `$`.
- Konumsal yakalama grupları `(...)`.

Hatalı biçimlendirilmiş veya desteklenmeyen yapılar, ayrıştırmanın durduğu
bayt konumunu bildiren `Result.Err(RegexError)` döndürür.

:::caution{title="Satır içi bayraklar desteklenmez"}

Satır içi bayrak yönergeleri (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`)
`Regex.new` tarafından reddedilir:

| Örüntü | Sonuç |
|---|---|
| `(?i)hello` | `Result.Err` (reddedildi) |
| `(?m)^start` | `Result.Err` (reddedildi) |
| `(?s).` | `Result.Err` (reddedildi) |
| `(?x)a b` | `Result.Err` (reddedildi) |
| `(?-u)\d+` | `Result.Err` (reddedildi) |
| `hello` | `Result.Ok` (eşleşir) |

Büyük/küçük harfe duyarsız eşleştirme için eşleştirmeden önce girdi
harf boyutunu normalleştirin veya `[Hh]ello` gibi bir karakter sınıfında
seçenekleri sıralayın.
:::

## Unicode desteği {#unicode-support}

Saf-Verum regex motoru **bayt yönelimlidir** ve kısa yol sınıfları (`\d`,
`\w`, `\s`, `\D`, `\W`, `\S`) **yalnızca ASCII** içindir. Unicode özellik
sınıfları (`\p{...}`, `\P{...}`) `Regex.new` tarafından reddedilir ve `.`,
`\n` dışındaki herhangi bir tek baytla eşleşir.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

ASCII dışı eşleştirme için açık değişmezleri eşleştirin veya regex
motorunu çağırmadan önce karakterleri normalleştirin/sınıflandırın.

## Yakalamasız gruplar {#non-capturing-groups}

Yakalamasız gruplar `(?:...)` örüntü ayrıştırıcısı tarafından reddedilir.
Yakalanan değere gereksinim duymadığınızda seçenekleri veya niceleyicileri
gruplamak için sıradan parantezli grupları `(...)` kullanın:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## İleri ve geri bakış {#lookaround}

İleri bakış ve geri bakış savları (`(?=...)`, `(?!...)`, `(?<=...)`,
`(?<!...)`) `Regex.new` tarafından reddedilir. Çevreleyen bağlamı
eşleşmenin bir parçası olarak ifade edip iç yakalama grubunu çıkarın ya
da denetimi iki eşleşmeye bölün.

## Performans notları {#performance-notes}

- **`Regex.new` içinde bir kez derlenir.** `Regex.new` örüntüyü bir kez
  dahili bir `RxProg` programına ayrıştırır; her yöntem yeniden ayrıştırma
  yapmadan `&self.program` ödünç alır. `Regex` değerlerini bir kez
  oluşturun ve yinelenen aramalar boyunca yeniden kullanın.
- **Geri izleme karmaşıklığı.** Motor, iç içe geçmiş veya belirsiz
  niceleyicilere sahip örüntülerde en kötü durumda üstel zamana sahip bir
  geri izlemeli (backtracking) eşleştiricidir. Güvenilmeyen girdiler
  üzerinde güvenilmeyen örüntüler veya iç içe niceleyiciler çalıştırmaktan
  kaçının.
- **Bayt yönelimli ASCII eşleştirme.** Kısa yol sınıfları ASCII bayt
  aralıklarını eşleştirir.
- **Düz `Text` işlemlerini tercih edin.** Sabit bir alt dizgi veya ön ek
  denetlerken, düzenli ifade oluşturmak yerine `Text.contains`,
  `Text.starts_with` veya `Text.ends_with` kullanmayı tercih edin.

## Tuzaklar {#pitfalls}

### Meta karakter kaçışı {#metacharacter-escaping}

Sıradan dizgi değişmezleri (`"..."`) içinde ters eğik çizgiler dizgi
kaçış kurallarına uyar; bu nedenle regex kaçışları çift ters eğik çizgi
gerektirir (`"\\d+"`, `"\\s+"`, `"\\."`).

### Çapalama {#anchoring}

- `Regex.new("\\d+")` dizginin **herhangi bir yerindeki** rakamlarla eşleşir.
- `Regex.new("^\\d+$")` **yalnızca** tüm dizgi rakamlardan oluştuğunda eşleşir.
- `Regex.new("^\\d+")` yalnızca rakamlar başta göründüğünde eşleşir.

### Yapılandırılmış biçimler {#structured-formats}

İç içe HTML, JSON veya SQL’i düzenli ifadelerle ayrıştırmayın. Özyinelemeli
dilbilgileri için özel ayrıştırıcılar veya standart kütüphanenin
yapılandırılmış çözücülerini kullanın.

### Açgözlü niceleyiciler {#greedy-quantifiers}

Niceleyiciler (`*`, `+`, `?`, `{m,n}`) açgözlüdür — `"<.+>"`, `"<a><b>"`
üzerinde ilk `<` karakterinden son `>` karakterine kadar eşleşir. Bunun
yerine `"<[^>]+>"` gibi karakter sınıfını kısıtlayın.

## Ayrıca bakınız {#see-also}

- **[language/tagged-literals](/tr/docs/language/tagged-literals)** — `rx#`
  dahil etiketli değişmezlerin sözcüksel sözdizimi.
- **[`stdlib/text`](/tr/docs/stdlib/text)** — `Text` işlemleri ve `Regex`.
- **[Doğrulama](/tr/docs/cookbook/validation)** — sınır doğrulama örüntüleri.
- **[İyileştirme örüntüleri](/tr/docs/cookbook/refinements)** — doğrulanan
  alan değerleri için iyileştirme türleri.
