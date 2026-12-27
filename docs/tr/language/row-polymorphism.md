---
sidebar_position: 10
title: Satır Polimorfizmi
description: "Açık kayıt türü sözdizimi, işlevsel kayıt güncellemeleri ve mevcut tür denetimi sınırlamaları."
locale: "tr"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/tr/docs/language/row-polymorphism"
---

# Satır polimorfizmi {#row-polymorphism}

> **Özet.** Açık kayıt **türü** `{ x: Int | r }` — "`r` geri kalanını temsil
> etmek üzere en az `x: Int` alanına sahip bir kayıt" — dil bilgisinin bir
> parçasıdır ve tür konumlarında ayrıştırılır. Tür denetleyicisi satır
> kısıtlamalarını **henüz** zorunlu kılmaz: `x` alanı olmayan bir kayıt,
> bunun gerekli olduğu bir yerde kabul edilir. İfade düzeyindeki diğer yarı
> (anonim kayıt değişmezleri, boru-yayma güncellemeleri ve yokluk yüklemleri)
> uygulanmamıştır.

:::warning{title="Mevcut tür denetimi sınırlamaları"}
Aşağıdaki tabloda yer alan her sınırlama, bu sayfadaki ilgili kod parçacığı
üzerinde `verum check` çalıştırılarak doğrudan yeniden üretilebilir. Yapısal
güvenlik için açık kayıt türlerine bel bağlamadan önce durum tablosunu okuyun.
:::

## Hızlı başlangıç {#quick-start}

Satır polimorfik açık kayıtlar olgunlaşırken ortak bir alanı dışa açan herhangi bir kaydı kabul etmek için bugün dar bir protokol izdüşümü kullanın:

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

## Fikir {#the-idea}

Kapalı bir kayıt türü olan `{ x: Int, y: Int }` tam olarak iki alanı
adlandırır. **Açık** olanı, `{ x: Int | r }`, "en az `x: Int`; `r` orada
başka ne varsa onu yakalar" demeyi amaçlar; böylece tek bir işlev,
gerçekte okuduğu alanları taşıyan her kayda hizmet eder:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Tasarım budur. Devamında ise uygulamanın şu anki durumu yer almaktadır.

## Ayrıştırılan ve çalışan özellikler {#what-parses-and-works}

**İmzada açık kayıt türleri.** `grammar/verum.ebnf` (`record_type` üretimi)
şunu verir:

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

dolayısıyla `{ x: Float, y: Float | r }` herhangi bir tür konumunda dil
bilgisine uygundur ve ayrıştırıcı bunu oluşturur (`TypeKind::Record { fields, row_var }`).
Bu şekilde bildirilen bir işlev derlenir ve ona geçirilen bir `Point` kabul edilir.

Dil bilgisinin bir liste değil, **tek** bir satır değişkeni kabul ettiğine
dikkat edin: `{ x: Int | r, s }` dilin bir parçası değildir.

**Virgül yazımıyla kayıt güncellemesi.** İşlevsel bir güncelleme mevcuttur —
`field_inits` isteğe bağlı bir `'..' , expression` ile biter:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // tamam: b, base'den gelir
```

Önünde **adlandırılmış türü** ve `..` öncesinde bir **virgülü** gerektirir.

## Mevcut sınırlamalar {#current-limitations}

**Açık kayıt türü hiçbir şeyi kısıtlamaz.** Aşağıdakilerin her ikisi de
kabul edilir:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // kabul edilir — doğru
dist(Only { z: 1.0 });            // BU DA kabul edilir — henüz reddedilmiyor
```

İkinci çağrı, ne `x` ne de `y` alanına sahip olan bir kayıt geçirir. Satır
türü şu anda bir denetimi olmayan bir sözdizimidir; bu nedenle niyeti
belgeler ancak zorunlu kılmaz.

**Anonim kayıt değişmezleri yoktur.** `record_expr = path , '{' ,
field_inits , '}'` adlandırılmış bir tür gerektirir; bu nedenle

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

küme parantezleri bir **blok**, `a` ise bir ifade olarak ayrıştırılır.

**Boru-yayma sözdizimi bir kayıt güncellemesi değildir.** Önünde
adlandırılmış bir türle `{ a: 5 | ..base }` yazmak, `5` ile `..base`
*aralığının* *bit düzeyinde VEYA* işlemi olarak ayrıştırılır:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Yukarıda gösterilen virgüllü yazımı (`P { a: 5, ..base }`) kullanın.

**Yokluk yüklemleri ayrıştırma hatası verir.** `where r # y` dil bilgisinde
veya ayrıştırıcıda yoktur:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Durum {#status}

| Özellik | Durum | Davranış |
|---|---|---|
| Açık kayıt türü ayrıştırma (`{ x: T \| r }`) | **Çalışıyor** | tür imzalarında kabul edilir |
| Açık kayıt türü *denetimi* | **Uygulanmadı** | adlandırılmış alanları eksik bir kayıt kabul edilir |
| Kayıt güncellemesi `P { a: 5, ..base }` | **Çalışıyor** | 0 hatayla derlenir |
| Anonim kayıt değişmezi `{ a: 1 }` | **Uygulanmadı** | `E100` — blok olarak ayrıştırılır |
| Boru-yayma `{ a: 5 \| ..base }` | **Uygulanmadı** | aralıkla bit düzeyinde VEYA olarak ayrıştırılır |
| Yokluk yüklemi `where r # y` | **Uygulanmadı** | `E032` ayrıştırma hatası |
| İki satır değişkeni `{ x: T \| r, s }` | **Dil bilgisinde yok** | yalnızca tek satır değişkeni |
| Satır tabanlı protokol dağıtımı | **Uygulanmadı** | — |

## Ayrıca bkz. {#see-also}

- [Türler](./types.md) — kayıtlar ve kapalı biçimleri.
- [Jenerikler](./generics.md) — tür parametreleri.
- [Dil bilgisi başvurusu — Türler](../reference/grammar-ebnf.md#2-7-types) —
  buradaki tek yetkili kaynak olan biçimsel `record_type` üretimi.
