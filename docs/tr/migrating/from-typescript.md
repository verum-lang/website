---
sidebar_position: 2
title: "TypeScript'ten"
description: "Web geliştiricileri için — TS kavramlarının Verum'a üst düzey eşleştirilmesi."
locale: "tr"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/tr/docs/migrating/from-typescript"
---

# TypeScript'ten Geçiş {#migrating-from-typescript}

Verum, TypeScript'in statik türlere yönelme içgüdüsünü paylaşır, ancak daha
ileri gider: türler yalnızca yapısal bir tür sistemi tarafından değil, bir
SMT çözücüsü tarafından denetlenir ve çalışma zamanında hiçbir şey olarak
kalmazlar — doğrulamadan sonra tamamen silinirler.

:::tip{title="TypeScript geliştiricilerinin karşılaştığı ilk 5 derleyici hatası"}
1. **Ödünç alınmış `&Text` parametreleri (`E400`):** `"hello"` sahipli `Text` türündedir; bir işlev imzası `&Text` beklediğinde `&"hello"` geçin.
2. **`null` veya `undefined` yoktur:** isteğe bağlı değerler `Maybe.Some(v)` / `Maybe.None` kullanır ve hata verebilen çağrılar `?` ile `Result.Ok(v)` / `Result.Err(e)` döndürür.
3. **Ayrılmış kısa tanımlayıcılar (`E071`):** `view`, `checked`, `is` ve `match` gibi sözcükler değişken konumunda bağlanamaz.
4. **OS / env yardımcıları için açık içe aktarmalar:** `List`, `Map`, `Set`, `Text`, `Maybe` ve `Result` ön yüklemede (prelude) yer alırken CLI argümanları `mount core.base.env;` içinde bulunur.
5. **SMT doğrulamasını çalıştırma:** `verum check` yalnızca türleri denetler; iyileştirme türlerini ve sözleşmeleri kanıtlamak için `verum verify` çalıştırın.
:::

## Hızlı başlangıç {#quick-start}

Verum'un adlandırılmış toplam türlerinin ve `Maybe<T>` yapısının TypeScript ayırt edilmiş birleşimlerinin ve `T | null | undefined` türlerinin yerini nasıl aldığını görmek için bu örneği çalıştırın:

```verum
/// Nominal discriminated unions (`type ... is A | B`) and `Maybe<T>` replacing `T | null | undefined`.
type AuthState is Anonymous | SignedIn { user: Text, role: Text };

fn describe_session(state: &AuthState) -> Text {
    match state {
        AuthState.Anonymous => "guest",
        AuthState.SignedIn { user, role } => f"{user} ({role})",
    }
}

fn lookup_header(headers: &Map<Text, Text>, key: &Text) -> Maybe<Text> {
    match headers.get(key) {
        Maybe.Some(v) => Maybe.Some(v.clone()),
        Maybe.None => Maybe.None,
    }
}

fn main() {
    let s = AuthState.SignedIn { user: "ada", role: "admin" };
    let mut headers: Map<Text, Text> = Map.new();
    headers.insert("x-env", "prod");
    let key = "x-env";
    assert_eq(describe_session(&s), "ada (admin)");
    assert_eq(lookup_header(&headers, &key), Maybe.Some("prod"));
    print(f"session={describe_session(&s)}");
}
```

## Hızlı başvuru {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (aynı sözdizimsel biçim) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — gerçek toplam türleri |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (aynı) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (aynı) |
| `Set<T>` | `Set<T>` (aynı) |
| `Array<T>`, `T[]` | `List<T>`, sabit diziler için `[T; N]` |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | `null` yoktur; `Maybe<T>` kullanın |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — üst tür, daraltılmalıdır |
| `unknown` | `unknown` (aynı amaç) |
| `never` | `!` — never türü |
| `keyof T`, `T[K]` | bir `meta fn` içinde `core.meta.contexts.TypeInfo` aracılığıyla derleme zamanı yansıması |
| `as const` | bağlama noktasında `const NAME: T = ...;` |
| `readonly` | `&T` — referanslar varsayılan olarak değişmezdir; `&mut T` kullanın |
| `throw new Error("msg")` | `throw Error.new("msg")` (`throws` bildirilmiş bir işlevde) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (veya `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (veya sahipli `Text` ile `parse_json(s) -> Result<Data, DataError>`) |
| `JSON.stringify(v)` | `json.stringify(&v)` (veya `json.stringify_pretty(&v)` / `data.to_json()`) |
| şablon değişmezi `` `hi ${x}` `` | `f"hi {x}"` (biçim değişmezi) |

---

## Türler yalnızca belgeleme değildir {#types-aren-t-just-documentation}

TypeScript'te `x: number`, derleyicinin kullanıma göre denetlediği bir
ipucudur. Verum'da ise `x: Int { self > 0 }`, SMT çözücüsünün her çağrı
noktasında sağlandığını kanıtladığı bir **önermedir**. Çalışma
zamanındaki maliyet aynıdır (sıfır — her şey silinir), ancak güvenceler
çok daha güçlüdür.

Örnek:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // hata: x != 0 kanıtlanamıyor
    if x != 0 {
        divide(10, x);                        // Tamam; akış x'i daraltır
    }
}
```

---

## `null` / `undefined` yok {#no-null-undefined}

`Maybe<T>` kullanın:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

`?.` isteğe bağlı zincirleme aynı şekilde çalışır:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Ayırt edilmiş birleşimler ↔ toplam türleri {#discriminated-unions-sum-types}

TypeScript:

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };
```

Verum:

```verum
type Shape is
    | Circle { radius: Float }
    | Square { side:   Float };

match shape {
    Shape.Circle { radius } => 3.14 * radius * radius,
    Shape.Square { side }   => side * side,
}
```

Verum varyantları her zaman tüketici (exhaustive) örüntü eşlemeye
uygundur (`.kind` dizgesi denetimine gerek yoktur) ve derleyici eksik
durum bırakan eşlemeleri reddeder.

---

## Sınıflar ↔ type + implement {#classes-type-implement}

Sınıf yoktur. Bir kayıt + `implement` bloğu kullanın:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` açıktır (`&self`, `&mut self`, `self`) — gizli `this` yoktur.

---

## Arayüzler ↔ protokoller {#interfaces-protocols}

```verum
type Serializable is protocol {
    fn serialize(&self) -> Text;
};

implement Serializable for User {
    fn serialize(&self) -> Text {
        f"""{{"id": {self.id}, "name": "{self.name}"}}"""
    }
}
```

Arayüzler diğer arayüzleri genişletebilir — `extends Base1 + Base2`.

---

## Jenerikler ve yardımcı türler {#generics-utility-types}

- `<T>` — aynı şekilde çalışır.
- Kısıtlar: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Negatif kısıtlar**: `<T: Send + !Sync>` — TS'de karşılığı yoktur.
- **Yüksek dereceli (higher-kinded)**: `<F<_>: Functor>` — TS bunu
  koşullu türlerle bir nebze yapabilir; Verum doğrudan destekler.
- `keyof`, `typeof`, eşlenmiş türler (mapped types) → bir `meta fn` içinde
  `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()`, vb.) aracılığıyla derleme zamanı yansımasını
  kullanın. (İfade konumundaki `@type_fields` ve `@type_name`
  kısaltmaları şu anda uygulanmamıştır ve derleme zamanında reddedilir.)

---

## Asenkron {#async}

Neredeyse birebir aynı:

- `async function` → `async fn`.
- `await` → `.await` (sonek).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` veya
  `join(p1, p2).await` (demet döndürür).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Yeni**: `nursery { ... }` üzerinden yapılandırılmış eşzamanlılık —
"unhandled rejection" uyarıları yoktur, çünkü `nursery` kapsamı her alt
görevin beklenmesini veya iptal edilmesini garanti eder.

---

## Modüller {#modules}

TypeScript ESM:

```ts example
import { foo, bar } from "./util";
export default class Foo { }
export const bar = 42;
```

Verum:

```verum
mount self.util.{foo, bar};

public type Foo is { ... };
public const BAR: Int = 42;
```

Varsayılan dışa aktarma (default export) yoktur — yalnızca adlandırılmış
dışa aktarmalar vardır. Geçerli modül için `self`; üst modül için
`super`; geçerli cog kökü için `cog`.

---

## Hata yönetimi {#error-handling}

Birincil hata mekanizması olarak istisnalar (exceptions) yoktur:

```ts
// TypeScript
try {
    const x = JSON.parse(input);
    return process(x);
} catch (e) {
    return handleError(e);
}
```

```verum
// Verum: Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// Veya `throws` ile karıştırırken try/recover ile:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Araçlar {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (libtest tarzı bayrak kümesi) |
| `fast-check` | `@property` (yerleşik — iyileştirme türleri üreteci besler) |
| `jest --coverage` | `verum test --coverage` (işlev sayaçlarını enstrümante eder; diske dışa aktarma henüz uygulanmamıştır) |
| `jest-junit` | `verum test --format junit` (yerleşik) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (`verum.toml` da kabul edilir) |
| `package.json` | `Verum.toml` (aynı dosya) |

---

## Test {#testing}

Testler hiçbir zaman kaynak kodun yanında değil, `tests/` altında bulunur.
Çalıştırıcı dizini tarar, özniteliğe (`@test`, `@property`,
`@test_case`) göre yönlendirir ve her birini ayrı bir girdi olarak
raporlar:

```typescript
// jest
import { add } from './math';
import fc from 'fast-check';

test('add is commutative', () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) =>
        add(a, b) === add(b, a)
    ));
});

test.each([
    [0, 0, 0],
    [1, 2, 3],
])('%i + %i = %i', (a, b, expected) => {
    expect(add(a, b)).toBe(expected);
});
```

```verum
// Verum
@property
fn add_is_commutative(a: Int, b: Int) {
    assert_eq(add(a, b), add(b, a));
}

@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(add(a, b), expected);
}
```

Öne çıkan eşleştirmeler:

- **`describe` blokları** → ayrı `tests/*.vr` dosyalarına bölün.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` ve `Result` değerinin `Result.Err` olduğunu doğrulayın. (`assert_panics` daha yakın bir eşleşme gibi görünür ancak şu anda çalışmaz — test rehberine bakın.)
- **`test.each(...)`** → `@test_case(...)` (satır başına bir öznitelik).
- **`fc.assert(fc.property(...))`** → tipli bir fn üzerinde `@property`.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

CI çıktısı: `verum test --format junit > results.xml`, `jest-junit`
için birebir yerini alabilecek çözümdür. GitHub Code Scanning için SARIF
yerleşiktir.

Tam başvuru: **[Araçlar → Test](/tr/docs/tooling/testing)**.
Rehber: **[Eğitimler → Test rehberi](/tr/docs/tutorials/testing-walkthrough)**.

---

## İlk karşılaşılan yaygın zorluklar {#common-first-pain-points}

1. **"Neden derleme yapılıyor ki?"** — Verum, öngörülebilir performans
   için ve güçlü statik güvenceleri mümkün kılmak adına yerel ikililere
   derlenir.
2. **"`any` nerede?"** — `unknown` üst türdür; değerler kullanılmadan
   önce `match` veya `is` ile daraltılmalıdır. Kasıtlı olarak `any`
   yoktur — tür sistemini geçersiz kılardı.
3. **"Yapısal tipleme nerede?"** — Verum güvenlik için nominal tipleme
   kullanır. Yapısal olarak özdeş iki kayıt farklı türlerdir. Açıkça
   dönüştürmek için açık bir
   `implement From<A> for B { fn from(value: A) -> B { ... } }` bloğu
   yazın (bu ayrıca standart kapsamlı uygulama aracılığıyla `Into<B>`
   sağlar).
4. **"Dizgeler üzerinde metot zincirleme nerede?"** —
   `s.trim().to_uppercase().replace(&"A", &"B")`. Biçim aynıdır; TS'nin
   düz string aldığı bazı yerlerde metotlar `&Text` alır.
5. **"Neden `T[]` yerine `List<T>`?"** — `[T; N]` sabit boyutlu bir
   dizidir; `List<T>` ise dinamik olanıdır. İkili ayrım ("diziler ve
   demetler") TS'dekinden daha keskindir.

---

## Ayrıca bkz. {#see-also}

- **[Dil turu](/tr/docs/getting-started/tour)** — 10 dakika.
- **[Felsefe → anlamsal dürüstlük](/tr/docs/foundations/semantic-honesty)**
  — neden `Vec` ve `String` değil de `List` ve `Text`.
- **[İyileştirme türleri](/tr/docs/language/refinement-types)** — TS'nin
  sessizce dileyip durduğu özellik.
