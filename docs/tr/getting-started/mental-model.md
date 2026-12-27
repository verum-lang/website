---
sidebar_position: 3
title: "Zihinsel Model ve Rosetta Taşı"
description: "Rust, TypeScript, Go veya C++'tan gelenler için — yan yana sözdizimi haritası ve Verum'daki beş temel paradigma değişimi."
locale: "tr"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/tr/docs/getting-started/mental-model"
---

# Zihinsel Model ve Rosetta Taşı {#mental-model-rosetta-stone}

Zaten Rust, TypeScript, Go veya C++ yazıyorsanız, Verum'un akış denetimi ve
veri modellemesinin neredeyse tamamını biliyorsunuz demektir. Üretken olmanın en
hızlı yolu yüzey sözdizimini bir kez eşlemek ve Verum'un kasıtlı olarak farklı
bir tasarım ödünleşimi yaptığı beş noktayı anlamaktır.

## Hızlı başlangıç {#quick-start}

Verum'un birleşik `type ... is` sözdizimini (yeni tür, kayıt, toplam türü),
anlamsal koleksiyonlarını (`List`, `Text`), `is` örüntü testini ve `f"..."`
aradeğerlemesini tek bir çalıştırılabilir programda görün:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Yan yana sözdizimi Rosetta Taşı {#side-by-side-syntax-rosetta-stone}

Verum, kayıtlar, toplam türleri, yeni türler (newtypes), iyileştirmeler ve
protokoller için **tek bir birleşik `type ... is` biçimi**, çekirdek
koleksiyonlar için **anlamsal adlar** (`List`, `Map`, `Text`), **`!` son eki
olmayan makrolar** ve **`@` ön ekli derleme zamanı yapıları** kullanır.

| Kavram | Rust | TypeScript | Go | Verum |
|--------|------|------------|----|-------|
| Kayıt / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Toplam türü / etiketli birleşim | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | etiketli struct / arayüz | `type Opt<T> is None \| Some(T);` |
| Protokol / trait / arayüz | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Uygulama bloğu | `impl Show for Point { ... }` | `class Point implements Show { ... }` | örtük alıcı `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Jenerikler ve sınırlar | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Listeler, haritalar ve metin | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Yığın (heap) ayırma | `Box::new(x)` | otomatik GC | otomatik GC / `&T{}` | `Heap.new(x)` |
| Dizgi aradeğerleme | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| İsteğe bağlı ve hata verebilen değerler | `Option<T>`, `Result<T, E>` | `T \| null`, istisnalar | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| İçe aktarmalar ve paket kökü | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Görünürlük | `pub fn`, `pub(crate)` | `export function` | büyük harfli `Exported` | `public fn`, `public(cog)` |
| Derleme zamanı öznitelikleri | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | dekoratörler / derleme eklentileri | struct etiketleri / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Yazdırma ve doğrulamalar | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="C++'tan gelenler için"}
`struct` ve `std::variant` yapılarını `type ... is` biçimine, `std::vector` / `std::unordered_map` / `std::string` türlerini `List<T>` / `Map<K, V>` / `Text` türlerine, `std::unique_ptr<T>` yapısını `Heap<T>` türüne ve C++20 `concept` kavramlarını `protocol` yapılarına eşleyin. Kapsam çıkışı temizliği için açık `defer` ve `errdefer` deyimleri kullanılır; güvenli referanslar varsayılan olarak nesil denetimli `&T` kullanırken ham işaretçiler (`*const T`, `*mut T`) `systems` profili altında `unsafe` blokları içinde kullanılabilir.
:::

## Beş paradigma değişimi {#the-five-paradigm-shifts}

### 1. Varsayılan olarak kopyalama, isteğe bağlı `affine` ve `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Verum'daki sıradan değerler **kısıtsızdır (unrestricted)** — bir kaydı veya
sayıyı sağa sola geçirmek ilk günden ödünç alma denetleyicisi savaşlarına yol
açmaz. Bir tür dosya tanımlayıcısı, kilit koruyucusu, soket veya veritabanı
işlemi gibi gerçek bir tek kullanımlık kaynağı modellediğinde, alt yapısal
kuralları doğrudan `type` bildirimi üzerinde etkinleştirin:

```verum
type Point is { x: Float, y: Float };          // kısıtsız: serbestçe kopyala/kullan
type affine FileHandle is { fd: Int };         // en fazla bir kez: yalnızca taşınabilir, düşürülebilir
type linear Transaction is { tx_id: Int };     // tam olarak bir kez: tüketilmesi zorunludur
```

- **`affine`**, değerin düşürülmesine hâlâ izin verirken kazara çoğaltılmasını
  önler (Rust'ın yalnızca taşınabilen türleri gibi).
- **`linear`** bir adım daha ileri gider: derleyici, değeri `commit(tx)` veya
  `rollback(tx)` gibi tüketen bir fonksiyona geçirmeden düşüren her denetim
  yolunu reddeder.
- Doğrusallık, kapsayan kayıtlar ve toplam türleri boyunca otomatik olarak
  yayılır ve ödünç alma (`&handle`) hiçbir zaman sahibini tüketmez.

Bkz. [Doğrusal ve Afin türler](/tr/docs/language/linearity) ve
[Bellek modeli](/tr/docs/language/memory-model).

### 2. Üç katmanlı referanslar (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

Verum'da bellek güvenliği, her imzada zorunlu yaşam süresi ek açıklamaları
yerine **CBGR (yetki tabanlı nesil referansları)** üzerine kuruludur. Her
referansın ne kadar denetim taşıyacağını siz seçersiniz:

| Katman | Sözdizimi | Hedef ek yük | Güvenliğin sağlanma biçimi |
|--------|-----------|--------------|----------------------------|
| Katman 0 (varsayılan) | `&T`, `&mut T` | `< 15 ns` | Başvurudan okuma sırasında nesil denetimi; yaşam süresi ek açıklaması gerekmez. |
| Katman 1 | `&checked T` | `0 ns` | Kaçış analizi (escape analysis), gönderge edilen nesnenin referanstan daha uzun yaşadığını durağan olarak kanıtlar. |
| Katman 2 | `&unsafe T` | `0 ns` | `unsafe` kodu içinde el ile güvenlik kanıtı gerektirir (`systems` profili). |

Önce sıradan `&T` yazın. Profil oluşturma sıcak bir iç döngü belirlediğinde,
veri yapılarınızı yaşam süresi parametreleri etrafında yeniden yazmadan
kanıtlanmış referansları `&checked T` düzeyine yükseltin ve `&unsafe T`
referansını düşük düzey FFI veya ayırıcı sınırlarına saklayın.

Bkz. [Referanslar ve CBGR](/tr/docs/language/references) ve
[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals).

### 3. Bağlamlar (`using [...]`) ve hesaplama özellikleri {#3-contexts-using-vs-computational-properties}

Verum, **çalışma zamanı bağımlılık enjeksiyonunu** ve **derleme zamanı yan etki
izlemeyi** iki ayrı mekanizmaya ayırır:

| Mekanizma | Sözdizimi | İzlediği şey | Aşama |
|-----------|-----------|--------------|-------|
| **Bağlam sistemi** | `context`, `provide`, `using [...]` | Değiştirilebilir çalışma zamanı bağımlılıkları (`Database`, `Logger`, `Clock`, `FileSystem`, özel hizmetler) | Çalışma zamanı (açık DI) |
| **Hesaplama özellikleri** | Otomatik çıkarımlanır (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Bir fonksiyon gövdesinde ve çağırdıklarında gözlemlenen yan etkiler | Derleme zamanı (`0 ns` çalışma zamanı maliyeti) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Çağıran, somut uygulamayı `provide` aracılığıyla sağlar (örneğin üretimde
gerçek bir yapılandırılmış günlükleyici veya bir birim testte bellek içi bir
casus). `print`, `assert` ve `panic` gibi derleyici yerleşikleri `using [...]`
tümcesi gerektirmez.

:::info{title="Verum'da neden cebirsel efektler (algebraic effects) yoktur"}
Verum kasıtlı olarak cebirsel efektlere veya sürdürülebilir sınırlı devamlılıklara (resumable delimited continuations) sahip **değildir** ve hesaplama özelliklerini hiçbir zaman "efekt" olarak adlandırmaz. Açık çalışma zamanı DI'sını (`using [...]`) çıkarımlanan hesaplama özelliklerinden ayırmak, yerel AOT kod üretimi için çağrı yığınlarını öngörülebilir tutar, gizli yerel olmayan denetim aktarımlarını ortadan kaldırır ve ekiplere doğrudan bir zihinsel model sunar: `using [...]` *hangi hizmetlerin sağlanması gerektiğini* listelerken, hesaplama özellikleri *fonksiyonun ne yaptığını* açıklar.
:::

Bkz. [Bağlam sistemi](/tr/docs/language/context-system).

### 4. Kademeli doğrulama (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

Verum'da doğrulama, tür başına ve fonksiyon başına isteğe bağlıdır. Kod
göndermeye başlamak için biçimsel kanıtlara gereksiniminiz yoktur:

1. **Hızlı tür denetimi (`verum check`)** — sıradan kayıtlar, toplam türleri
   ve protokollerle yineleyin.
2. **İyileştirmeler ve sözleşmeler ekleyin (`verum verify`)** — `{ self > 0 }`
   iyileştirmeleri veya `requires` / `ensures` tümceleriyle alan değişmezlerini
   kısıtlayın ve doğruluğun önem taşıdığı yerlerde bunları Verum'un SMT işlem
   hattı üzerinden giderin.
3. **Yürütme katmanınızı seçin (`verum run --tier`)** — hemen VBC (Verum bayt
   kodu) yorumlayıcısında (Katman 0) çalıştırın veya LLVM AOT ile yerel makine
   koduna derleyin (Katman 1):

```bash
verum check app.vr                     # hızlı tür denetimi
verum verify app.vr                    # iyileştirmeleri ve sözleşmeleri SMT ile gider
verum run --tier interpret app.vr      # Katman 0: VBC yorumlayıcısı (kısayol: --interp)
verum run --tier aot app.vr            # Katman 1: LLVM yerel ikili dosyası (kısayol: --aot)
```

`application` profilinde çalışma zamanı denetimleriyle başlayın, kritik
modülleri `@verify(static)` veya `@verify(formal)` düzeyine yükseltin ve
yalnızca kanıt sertifikalarını gerektiren sınırlar için `@verify(certified)`
düzeyine çıkın.

Bkz. [Kademeli doğrulama](/tr/docs/verification/gradual-verification) ve
[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers).

### 5. Bağlanamayan 54 anahtar sözcük tuzağı {#5-the-54-unbindable-keywords-gotcha}

Verum'un dil belirtimi yalnızca **3 çekirdek anahtar sözcüğü** (`let`, `fn`,
`is`) ayırır ve dilbilgisi sözcük dağarcığının çoğunu bağlamsal tutar. Ancak
uygulamada ayrıştırıcı şu anda değişken bağlama konumlarında **54** anahtar
sözcük belirtecini reddeder.

`view`, `checked`, `match`, `in`, `as`, `async`, `move`, `with`, `type`, `try`,
`defer`, `static`, `const`, `unsafe`, `public`, `private`, `mount`, `extern`,
`unknown`, `typeof`, `affine`, `linear`, `tensor`, `throws`, `finally` gibi
gündelik İngilizce sözcükleri veya akış denetimi sözcüklerini (`if`, `else`,
`for`, `while`, `loop`, `break`, `continue`, `return`) bağlamak `error<E071>`
hatası üretir:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // TAMAM
let is_checked = validate(x); // TAMAM
```

Ayrıca `mut`, `ref`, `self`, `Self`, `true` ve `false` değişken adları olarak
kullanılamaz. Ne zaman `E071` ile karşılaşırsanız, bağlamayı daha özgül bir adla
değiştirin veya sonuna alt çizgi ekleyin (`view_`).

Tam dilbilgisi sınıflandırması için
[Anahtar sözcükler başvurusu](/tr/docs/reference/keywords) sayfasına ve hata
açıklamaları için [Tanılar](/tr/docs/reference/diagnostics) sayfasına bakın.

## Bundan sonra nereye gitmeli {#where-to-go-next}

- **[Verum ile İlk Saatiniz](/tr/docs/getting-started/first-hour)** — Studio'yu
  açın, bir program ve bir betik çalıştırın ve sınırlı bir sözleşmeyi baştan
  sona doğrulayın.
- **[Merhaba, Dünya](/tr/docs/getting-started/hello-world)** — `verum new` ile
  bir proje iskeleti oluşturun, bir iyileştirme türünü kanıtlayın ve testleri
  çalıştırın.
- **[Dil Turu](/tr/docs/getting-started/tour)** — türleri, protokolleri,
  bağlamları, eşzamanlılığı, doğrulamayı ve metaprogramlamayı inceleyin.
- **Dil geçiş kılavuzları:**
  - [Rust'tan Geçiş](/tr/docs/migrating/from-rust)
  - [TypeScript'ten Geçiş](/tr/docs/migrating/from-typescript)
  - [Go'dan Geçiş](/tr/docs/migrating/from-go)
- **[Standart Kütüphane Genel Bakışı](/tr/docs/stdlib/overview)** —
  koleksiyonları, G/Ç, ağ, eşzamanlılık ve doğrulama modüllerini keşfedin.
