---
sidebar_position: 31
title: Yapı Bozma
description: "let, atama ve parametrelerde demet, dizi, kayıt ve iç içe yapı bozma."
locale: "tr"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/tr/docs/language/destructuring"
---

# Yapı Bozma {#destructuring}

Verum; `let` bağlamalarının, atamaların, bileşik atamaların ve işlev
parametrelerinin sol tarafında örüntülere izin verir. Bu sayfa tam dil
bilgisi ve anlamsal başvuru kaynağıdır; örüntü biçimlerinin kendileri
için [Örüntüler](/tr/docs/language/patterns) sayfasına bakın.

Ortak özellik: Bir bağlama adının geçerli olduğu her yerde yapısal bir
örüntü geçerlidir.

## Hızlı Başlangıç {#quick-start}

Tek bir bağımsız programda demetleri, `..` ile sabit boyutlu dizileri, `let ... else` varyantlarını ve adlandırılmış kayıtları yapı bozuma uğratın:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## `let` ile yapı bozma {#destructuring-let}

### Demetler {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Bileşenleri yok say:
let (first, _, _, fourth) = four_tuple();

// Tek elemanlı demet sonda virgül gerektirir:
let (a,) = (5,);
```

Adlandırılmış sahip olunan bir afin veya doğrusal demetin yapı bozulması
(işlev parametreleri, `let (key, _) = entry;` gibi kısmi örüntüler ve
şeffaf tür takma adları dahil), her iki Katman 0 ve Katman 1 AOT genelinde
kapsam çıkışında atlanan bileşenleri kullanımdan kaldırırken bağlanan her
bileşenin sahipliğini kopyalamadan doğrudan aktarır:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // `first` taşınır; atlanan ikinci eleman kullanımdan kaldırılır
    first
}
```

Kısıtlanmamış demetler normal şekilde kopyalanmaya devam eder; dereferans
edilmiş bir ödünç alma üzerinden afin veya doğrusal bir elemanı dışarı
taşımaya çalışmak reddedilir.

### Diziler ve dilimler {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // geri kalanını bırak
let [.., last] = list;                      // yalnızca sonuncuyu al
let [a, b, .., y, z] = list;                // ön ek ve son ek

// Kesin boyut — açıklama uzunluğu belirtir:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Uzunluk denetimi ve ilk değer atama"}
**Uzunluk denetlenir.** Uzunluğu `[T; N]` ile uyuşmayan bir örüntü
`error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`
hatasını üretir.

Sabit boyutlu bir dizi açıklaması, işlev çağrıları tarafından döndürülen
değerler dahil olmak üzere ilk değer atayıcıyı (initializer) korur.

Bir dilim örüntüsü **alt** sınırdır, bu nedenle yalnızca aşırı uzunluk
hatadır: `[Int; 3]` karşısında `[first, ..]`, `[.., last]` ve
`[a, .., z]` tümüyle geçerliyken `[a, b, c, d, ..]`,
`error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`
hatasını verir.
:::

`..` her örüntüde **bir kez** görünebilir. `..tail` kalan dilimi bağlar;
yalın `..` ise atar.

### Kayıtlar {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // aynı adlı alanları bağla
let Point { x, y, .. } = origin();           // ikisini al, z'yi bırak
let Point { x: px, y: py, .. } = origin();   // bağlarken yeniden adlandır
```

Kayıt yapı bozması türe giden yolu gerektirir:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Varyantlar {#variants}

Varyant yapı bozması kayıt ve demet biçimlerini birleştirir. Çok varyantlı
bir toplam türü **çürütülebilir** olduğundan, yalın `let` reddedilir —
`let ... else`, `if let` veya `match` kullanın:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // çürütülebilir demet varyantı

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

Yalın bir `let` yalnızca çürütülemez tek varyantlı bir tür için geçerlidir.

## Yapı bozmalı atama {#destructuring-assignment}

Soldaki mevcut bağlamalar aynı örüntülerle **yeniden atanabilir**:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // paralel takas

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // dizi konumu ataması
```

Kayıt yapı bozmalı atama, örüntü tarafından adlandırılan mevcut değiştirilebilir
değişkenleri yeniden atar:

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // yerel `timeout` değişkenini yeniden atar
cfg.timeout = timeout;
```

### Yapı bozma ile bileşik atama {#compound-assignment-with-destructuring}

Bileşik işleçler bileşen bazında uygulanır:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Bir yapı bozma başarısız olabileceğinde — çürütülebilir bir örüntü —
ıraksayan (diverging) bir yedek yol zorunlu kılmak için `let else`
kullanın:

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// `else` bloğu ıraksamalıdır (return, continue, break, panic, vb.)
```

`let else` sonrasında bağlama kapsam içindedir ve **daraltılmış** türdedir:
`user: User` (`Maybe<User>` değil).

`let ... else` içindeki geçici inceleme değerlerinin (scrutinees)
sahipliği eşleşme boyunca korunur ve yürütme ıraksayan `else` bloğuna
girerse (yığın çözülmesi dahil) temiz bir şekilde düşürülür (drop). Bir
`let ... else` örüntüsü kullanımdan kalkan bir geçici değerden veya
afin/doğrusal bir inceleme değerinden (afin bir kayıt içinde saklanan bir
varyant yükü gibi) iç içe sahip olunan, afin, düşürme taşıyan (drop-bearing)
veya genel alanları çıkardığında, sahiplik çıkarılan alanları iki kez
düşürmeden veya yasa dışı bir kopyalama tetiklemeden bağlı yerellere bir
kez aktarılır; eşleşmeyen veya atlanan kardeş alanlar ise her iki Katman 0
ve Katman 1 AOT genelinde kapsam çıkışında bir kez düşürülür.

## If-let zincirleri {#if-let-chains}

Birden fazla çürütülebilir örüntü `if`/`while` içinde `&&` ile
zincirlenebilir:

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Bağlamalar birikir: `b`'nin örüntüsü değerlendirilirken `a` kapsam
içindedir ve gövdede her ikisi de kapsam içindedir. Bir `else` dalı
bunların **hiçbirini** görmez.

`while let` aynı şekilde çalışır:

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## `for` içinde yapı bozma {#destructuring-in-for}

Döngü değişkenleri tam örüntü dil bilgisini kullanır:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## İşlev parametrelerinde yapı bozma {#destructuring-in-function-parameters}

Bir parametrenin örüntüsü herhangi bir **çürütülemez** örüntü olabilir
(demetler, kayıtlar, sabit uzunluklu diziler):

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Reddedilir — çok varyantlı bir toplam türünün varyantı çürütülebilirdir:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Parametrelerdeki örüntüler **çürütülemez** olmalıdır — her zaman
eşleşmelidir. Parametre konumunda çürütülebilir bir örüntü (örneğin
çok varyantlı bir toplam türünün varyantı) bir derleme hatasıdır.
Çürütülebilir bir biçime gereksinim duyduğunuzda bunun yerine gövde
içinde `match` kullanın.

## Kalan ve yok sayma {#rest-and-ignore}

| Yapı       | Demetler/dizilerde | Kayıtlarda         |
|------------|--------------------|--------------------|
| `_`        | bir yuvayı yok say | bir alanı yok say  |
| `..`       | ortayı yok say     | kalanları yok say  |
| `..name`   | kalanı dilim olarak bağla | — (kayıtlarda geçerli değil) |

```verum
let [_, _, x, ..] = items;             // ilk ikisini yok say, üçüncüyü bağla
let [a, _, b, _, c] = five_slot();     // çift sıralı yuvaları atla
let Point { x, .. } = pt;              // kayıtlar atlamak için .. kullanır
```

## İç içe örüntüler {#nested-patterns}

Örüntüler isteğe bağlı derinlikte iç içe geçer:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Yapı bozma, atama ve `let else` tümüyle iç içe biçimleri destekler.

## Örüntüler üzerinde öznitelikler {#attributes-on-patterns}

İşlev parametresi örüntüleri `@unused`, `@noescape` veya `@no_alias` gibi
parametreye geçerli öznitelikler taşıyabilir:

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

`@must_use` ve `@cold` gibi işlev veya tür hedefli öznitelikler, tekil
parametrelere (`W0401`) veya `let` bağlamalarına (`let` deyimleri `let` ile
örüntü arasında öznitelik kabul etmez) değil, işlev veya tür bildirimine
bağlanır.

## Dil bilgisi {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Ayrıca bakınız {#see-also}

- **[Örüntüler](/tr/docs/language/patterns)** — örüntü dil bilgisi ve `match` kolları.
- **[Etkin Örüntüler](/tr/docs/language/active-patterns)** — kullanıcı tanımlı örüntü eşleyiciler.
- **[Söz Dizimi](/tr/docs/language/syntax)** — ifadeler ve deyimler.
