---
sidebar_position: 2
title: Dari TypeScript
description: "Untuk pengembang web — pemetaan tingkat tinggi konsep TS ke Verum."
locale: "id"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/id/docs/migrating/from-typescript"
---

# Bermigrasi dari TypeScript {#migrating-from-typescript}

Verum memiliki naluri yang sama dengan TypeScript dalam mengutamakan tipe statis, tetapi melangkah
lebih jauh: tipe diperiksa oleh pemecah SMT, bukan sekadar sistem tipe
struktural, dan tipe tersebut tidak tersisa sama sekali saat waktu jalan — tipe dihapus
sepenuhnya setelah verifikasi.

:::tip{title="5 galat kompilator pertama yang sering ditemui pengembang TypeScript"}
1. **Parameter `&Text` pinjaman (`E400`):** `"hello"` adalah `Text` yang dimiliki; kirimkan `&"hello"` ketika tanda tangan fungsi mengharapkan `&Text`.
2. **Tidak ada `null` atau `undefined`:** nilai opsional menggunakan `Maybe.Some(v)` / `Maybe.None`, dan pemanggilan yang dapat gagal mengembalikan `Result.Ok(v)` / `Result.Err(e)` dengan `?`.
3. **Pengidentifikasi singkat tercadang (`E071`):** kata-kata seperti `view`, `checked`, `is`, dan `match` tidak dapat diikat di posisi variabel.
4. **Impor eksplisit untuk pembantu OS / env:** `List`, `Map`, `Set`, `Text`, `Maybe`, dan `Result` berada di prelude, sedangkan argumen CLI berada di `mount core.base.env;`.
5. **Menjalankan verifikasi SMT:** `verum check` hanya memeriksa tipe; jalankan `verum verify` untuk membuktikan tipe penyempurnaan dan kontrak.
:::

## Mulai cepat {#quick-start}

Jalankan contoh ini untuk melihat tipe jumlah nominal Verum dan `Maybe<T>` menggantikan union terdiskriminasi dan `T | null | undefined` di TypeScript:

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

## Referensi cepat {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (bentuk sintaksis yang sama) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — tipe jumlah sejati |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (sama) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (sama) |
| `Set<T>` | `Set<T>` (sama) |
| `Array<T>`, `T[]` | `List<T>`, `[T; N]` untuk larik tetap |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | tidak ada `null`; gunakan `Maybe<T>` |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — tipe puncak, harus dipersempit |
| `unknown` | `unknown` (maksud yang sama) |
| `never` | `!` — tipe never |
| `keyof T`, `T[K]` | refleksi waktu kompilasi melalui `core.meta.contexts.TypeInfo` dalam `meta fn` |
| `as const` | `const NAME: T = ...;` di lokasi pengikatan |
| `readonly` | `&T` — referensi bersifat imutabel secara bawaan; gunakan `&mut T` |
| `throw new Error("msg")` | `throw Error.new("msg")` (di dalam fn yang mendeklarasikan `throws`) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (atau `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (atau `parse_json(s) -> Result<Data, DataError>` dengan `Text` yang dimiliki) |
| `JSON.stringify(v)` | `json.stringify(&v)` (atau `json.stringify_pretty(&v)` / `data.to_json()`) |
| literal templat `` `hi ${x}` `` | `f"hi {x}"` (literal format) |

---

## Tipe bukan sekadar dokumentasi {#types-aren-t-just-documentation}

Di TypeScript, `x: number` adalah petunjuk yang diperiksa kompilator terhadap
penggunaannya. Di Verum, `x: Int { self > 0 }` adalah sebuah **proposisi** yang dibuktikan oleh pemecah SMT
berlaku di setiap titik pemanggilan. Biaya saat waktu jalan tetap
sama (nol — semuanya terhapus), namun jaminannya jauh lebih kuat.

Contoh:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // galat: tidak dapat membuktikan x != 0
    if x != 0 {
        divide(10, x);                        // OK; aliran mempersempit x
    }
}
```

---

## Tanpa `null` / `undefined` {#no-null-undefined}

Gunakan `Maybe<T>`:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

Rantai opsional `?.` bekerja dengan cara yang sama:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## Discriminated union ↔ tipe jumlah {#discriminated-unions-sum-types}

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

Varian Verum selalu dapat dicocokkan polanya secara menyeluruh (tidak perlu
pemeriksaan string `.kind`) dan kompilator menolak
pencocokan yang tidak menyeluruh.

---

## Kelas ↔ type + implement {#classes-type-implement}

Tidak ada kelas. Gunakan rekaman + blok `implement`:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self` bersifat eksplisit (`&self`, `&mut self`, `self`) — tidak ada `this` tersembunyi.

---

## Antarmuka ↔ protokol {#interfaces-protocols}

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

Antarmuka dapat memperluas antarmuka lain — `extends Base1 + Base2`.

---

## Generik & tipe utilitas {#generics-utility-types}

- `<T>` — bekerja dengan cara yang sama.
- Batasan: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **Batasan negatif**: `<T: Send + !Sync>` — tidak ada padanan di TS.
- **Higher-kinded**: `<F<_>: Functor>` — TS agak bisa melakukan ini dengan
  tipe kondisional; Verum mendukungnya secara langsung.
- `keyof`, `typeof`, tipe terpetakan (mapped types) → gunakan refleksi waktu
  kompilasi melalui `core.meta.contexts.TypeInfo` (`TypeInfo.fields_of<T>()`,
  `TypeInfo.name_of<T>()`, dll.) di dalam `meta fn`. (Singkatan posisi
  ekspresi `@type_fields` dan `@type_name` saat ini belum diimplementasikan
  dan ditolak pada waktu kompilasi.)

---

## Asinkron {#async}

Hampir identik:

- `async function` → `async fn`.
- `await` → `.await` (postfix).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` atau
  `join(p1, p2).await` (mengembalikan tuple).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**Baru**: konkurensi terstruktur melalui `nursery { ... }` — tidak ada
peringatan "unhandled rejection" karena lingkup nursery menjamin
setiap tugas anak ditunggu atau dibatalkan.

---

## Modul {#modules}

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

Tidak ada ekspor bawaan (default export) — hanya ekspor bernama. `self` untuk modul saat ini;
`super` untuk modul induk; `cog` untuk akar cog saat ini.

---

## Penanganan galat {#error-handling}

Tidak ada pengecualian sebagai mekanisme galat utama:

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

// Atau dengan try/recover saat mencampur dengan `throws`:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## Perkakas {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (himpunan flag bergaya libtest) |
| `fast-check` | `@property` (bawaan — tipe penyempurnaan memberi makan generator) |
| `jest --coverage` | `verum test --coverage` (menginstrumentasi penghitung fungsi; ekspor ke diska belum diimplementasikan) |
| `jest-junit` | `verum test --format junit` (bawaan) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (juga menerima `verum.toml`) |
| `package.json` | `Verum.toml` (berkas yang sama) |

---

## Pengujian {#testing}

Pengujian berada di bawah `tests/`, tidak pernah di samping kode sumber. Runner menelusuri
direktori, mendispatch berdasarkan atribut (`@test`, `@property`,
`@test_case`), dan melaporkan masing-masing sebagai entri terpisah:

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

Pemetaan penting:

- **Blok `describe`** → pecah menjadi berkas `tests/*.vr` terpisah.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` dan pastikan `Result`-nya adalah `Result.Err`. (`assert_panics` terbaca sebagai padanan yang lebih dekat tetapi saat ini tidak berfungsi — lihat panduan pengujian.)
- **`test.each(...)`** → `@test_case(...)` (satu atribut per baris).
- **`fc.assert(fc.property(...))`** → `@property` pada `fn` bertipe.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

Keluaran CI: `verum test --format junit > results.xml` merupakan pengganti langsung
untuk `jest-junit`. SARIF tersedia secara bawaan untuk GitHub Code Scanning.

Referensi lengkap: **[Perkakas → Pengujian](/id/docs/tooling/testing)**.
Panduan langkah demi langkah: **[Tutorial → Panduan langkah demi langkah pengujian](/id/docs/tutorials/testing-walkthrough)**.

---

## Hambatan awal yang umum {#common-first-pain-points}

1. **"Mengapa harus dikompilasi?"** — Verum dikompilasi menjadi biner asli demi
   performa yang dapat diprediksi dan untuk memungkinkan jaminan statis yang kuat.
2. **"Di mana `any`?"** — `unknown` adalah tipe puncak; nilai harus
   dipersempit melalui `match` atau `is` sebelum digunakan. Memang sengaja tidak ada `any`
   — karena akan merusak sistem tipe.
3. **"Di mana pengetikan struktural?"** — Verum menggunakan pengetikan nominal demi
   keamanan. Dua rekaman yang identik secara struktural merupakan tipe yang berbeda.
   Tulis blok `implement From<A> for B { fn from(value: A) -> B { ... } }`
   eksplisit untuk mengonversi secara eksplisit (yang juga menyediakan `Into<B>`
   melalui implementasi selimut standar).
4. **"Di mana perantaian metode pada string?"** — `s.trim().to_uppercase().replace(&"A", &"B")`.
   Bentuknya sama; sebagian metode menerima `&Text` di mana TS menerima string biasa.
5. **"Mengapa `List<T>` bukan `T[]`?"** — `[T; N]` adalah larik berukuran tetap;
   `List<T>` adalah versi dinamisnya. Pembedaan ganda ("larik vs. tuple")
   lebih tajam dibandingkan di TS.

---

## Lihat juga {#see-also}

- **[Tur bahasa](/id/docs/getting-started/tour)** — 10 menit.
- **[Filosofi → kejujuran semantik](/id/docs/foundations/semantic-honesty)**
  — mengapa `List` dan `Text`, bukan `Vec` dan `String`.
- **[Tipe penyempurnaan](/id/docs/language/refinement-types)** — fitur yang
  diam-diam didambakan oleh TS.
