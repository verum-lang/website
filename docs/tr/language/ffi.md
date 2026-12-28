---
sidebar_position: 19
title: FFI
description: "Verum dokümantasyonu: FFI."
locale: "tr"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/tr/docs/language/ffi"
---

# Yabancı Fonksiyon Arayüzü {#foreign-function-interface}

Verum, C konuşur. Her FFI sınırı C ABI’sini kullanır — C++ değil, Rust’ın
`extern "Rust"`’ı değil, veri hazırlamayı (marshalling) gizleyen daha üst düzey
bir bağlama da değil. Bu, birlikte çalışabilirliğe uygulanan **anlamsal
dürüstlüktür**: sınır sistem düzeyinde bir sözleşmedir ve Verum aksini iddia
etmeyi reddeder.

## Hızlı Başlangıç {#quick-start}

Bir `extern "C"` sınırını geçmeye hazır, sabit genişlikli FFI alanlarına (`Int64`, `Float64`) sahip C-ABI uyumlu bir `@repr(C)` kaydı (`CMetrics`) tanımlayın:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## `extern "C"` Blokları {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Verum’un erişebileceği C fonksiyonlarını bildirir. Bu bildirimler kod
üretmez — yabancı sembolün imzasını tanımlar.

:::caution{title="Bir Text bir C dizgisi değildir"}

Değişken argümanlı (variadic) bir çağrı çalışır — `snprintf(buf, 32, fmt, 42)`
2 döndürür ve her iki katmanda da `42` yazar — ancak yukarıdaki biçim argümanı
bir C `const char *` işaretçisidir ve `Text.as_ptr()` size böyle bir işaretçi
vermez. `Text`, sonlandırıcı olmadan uzunluk önekli (length-prefixed) olarak
saklanır; bu nedenle çağrılan fonksiyon, yığında (heap) bir yerde sıfır baytı
bulana kadar sonun ötesini okumaya devam eder.

Başarısızlık bitişik yığın belleğine bağlıdır, bu da onu gözden kaçırmayı
kolaylaştırır. Aynı uzunluktaki dizgiler, bellekte kendilerini izleyen bayta
bağlı olarak farklı davranabilir:

```
"%ld"      arkasından 0 gelirse başarılı olur      "%d"       arkasından 0 gelirse başarılı olur
"%ld-x"    arkasından 0 gelirse başarılı olur      "abcde"    arkasından 0 gelirse başarılı olur
"%ld-%ld"  sonunu aşarak bitişik baytları okur
```

C dizgisini açık bir `0` baytı ile kendiniz oluşturun ya da çağrılanın kabul
ettiği yerlerde uzunluğuyla birlikte bir bayt dilimi (byte slice) geçirin.

:::

:::note{title="Değişken argümanlı kuyruktaki genişlikler"}

Kuyruktaki argümanların bildirilmiş türleri yoktur, bu yüzden Verum’un kendi
genişlikleriyle taşınırlar: `Int` 64 bit, `Float` 64 bit. Bu, `%ld`, `%lld`,
`%f` ve `%p` belirteçlerinin okuduğuyla eşleşir. 32 bit okuyan `%d` ile
**eşleşmez** — ve kesme (truncation) sessizce gerçekleşir:

```
%d   4294967338 ile   42 yazdırır
%ld  4294967338 ile   4294967338 yazdırır
```

64 bit belirtecini kullanın ya da çağrıdan önce değeri kendiniz daraltın.

:::

## Çağrı Kuralı {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Çağrı kuralları: `C`, `stdcall`, `fastcall`, `sysv64`, `system`, `interrupt`
ve `naked` (assembly birlikte çalışabilirliği için).

## Verum’u C’ye Açma {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Bir `@extern("C") public fn`, C bağlantısı (linkage) ile üretilir. Adı geçerli
bir C tanımlayıcısı olmalıdır.

## Sınır Sözleşmeleri {#boundary-contracts}

Her FFI sınırı yalnızca türleri değil, garantileri de içeren bir sınır
sözleşmesi bildirmelidir:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

Sözleşme bileşenleri:

- **`requires`** — çağıranın garanti etmesi gereken önkoşullar.
- **`ensures`** — kütüphanenin vaat ettiği sonkoşullar.
- **`memory_effects`** — çağrının ne okuduğu, yazdığı, ayırdığı, serbest
  bıraktığı. Seçenekler:
  - `Pure` — bellek yan etkisi yok (okuma, yazma, ayırma veya serbest bırakma içermez).
  - `Reads(path, ...)` — verilen bellek bölgelerinden okur (canlı ayrıştırıcı virgülle ayrılmış yolları kabul eder; `grammar/verum.ebnf` tek yollu temel biçimi listeler).
  - `Writes(path, ...)` — verilen bellek bölgelerine yazar.
  - `Allocates` — yeni yığın belleği ayırır (sahipliği çağıran alır).
  - `Deallocates(path)` — `path` konumundaki belleği serbest bırakır.
  - `+` ile birleştirilir: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — Mantıksal (Boolean). Çağrının harici senkronizasyon
  olmadan eşzamanlı olarak çağrılmasının güvenli olup olmadığı.
- **`errors_via`** — hataların nasıl bildirildiği:
  - `None` — hatasız.
  - `Errno` — iş parçacığı yerel `errno`.
  - `ReturnCode(pattern)` — nöbetçi (sentinel) dönüş değeri. Canlı ayrıştırıcı, `grammar/verum.ebnf` içindeki örüntü biçimlerinin yanında `ReturnCode(result < 0)` ("negatif dönüş değerleri hatadır") gibi karşılaştırma ifadelerini de kabul eder.
  - `ReturnValue(expr)` — çağrı ayırt edici bir değer döndürür; `expr` ile
    eşitse hata işaret edilmiştir. İsteğe bağlı `with Errno` son eki hata
    kodunu errno’nun taşıdığını belirtir: `ReturnValue(0) with Errno` (veya işaretçi dönüşleri için `result.is_null()` denetimi).
  - `Exception` — FFI hata protokolü dilbilgisindeki yabancı geri sarma/istisna
    sınırı (`extern "C++"` desteklenmez; C++ kütüphanelerini bir `extern "C"`
    ara katmanı içinde sarmalayın).
- **`@ownership(...)`** — sınır için tek bir sahiplik kipi bildirir:
  - `transfer_to = "caller"` — çağrı sahipli bir kaynak döndürür; çağıran
    onu serbest bırakmalıdır.
  - `transfer_from = "caller"` — çağrı bir argümanın sahipliğini alır; çağıran
    onu artık kullanmamalıdır.
  - `borrow` — sahiplik değişikliği yok; çağıran sahipliği korur.
  - `shared` — her iki taraf da referans sayımlı bir görünümü korur.

Bu sözleşmeler her çağrı noktasında SMT yükümlülüklerine dönüşür.

## Ham İşaretçiler {#raw-pointers}

```verum
*const T            // değişmez ham işaretçi
*mut T              // değiştirilebilir ham işaretçi
*volatile T         // volatile okuma
*volatile mut T     // volatile yazma
```

- Referansı çözmek (dereferencing) `unsafe`’tir.
- Ham bir işaretçi boş (null) olabilir — `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` ile oluşturun ve `ptr.is_null()` ile denetleyin (Verum’da `null` anahtar sözcüğü yoktur).
- CBGR koruması yoktur — bunlar saf adreslerdir.
- **İşaretçi takma adlarında değiştirilebilir çıkış parametreleri**: türü bir
  ham işaretçi takma adı (`type Handle is *mut Byte;` veya `PthreadT` gibi)
  olan değiştirilebilir bir yerel değişken veya parametre üzerinde
  `&mut handle as *mut Handle` almak, saklanan işaretçi değerini değil
  bağlamanın yığın yuvasını adresler. Bir çıkış parametresini (`*mut Handle`)
  dolduran C fonksiyonları yeni tutamacı hem Katman 0’da hem de Katman 1 AOT’ta
  doğrudan çağıranın bağlamasına geri yazar; değişmez ödünç almalar (`&ptr`)
  ise salt okunur erişimi zorunlu kılmaya devam eder.

## Bellek Yerleşimi {#layout}

FFI sınırını geçen türler kararlı bir bellek yerleşimine sahip olmalıdır.
`@repr(C)` kullanın:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // null ile sonlandırılmış UTF-8
    padding: [UInt8; 4],
};
```

`@repr(C)` kayıtları ve dışarıdan referans verilen kayıtlar içindeki satır içi
sabit boyutlu dizi alanları `[T; N]`, kayıt dizileri ve iç içe diziler dahil
olmak üzere hem kaynak derlemesi hem de serileştirilmiş VBC (Verum bayt kodu)
kablo biçimi boyunca kesin C ABI uzunluğunu, hizalamasını ve öğe depolamasını
taşır. Yerleşim çözümlemesi; bildirilen tür takma adları
(`type CcBytes is [Byte; 20];` gibi), saydam tek alanlı yeni türler (newtypes,
`type Handle is (*mut Byte);`), açık bir tamsayı temsili taşıyan birim
numaralandırmaları (`@repr(UInt8)`, `@repr(Int32)` ve diğer sabit genişlikli
tamsayı temsilleri), iç içe satır içi modüller ile `extern "C"` ve `ffi`
bloklarına ek olarak tek fonksiyonlu `@ffi("...") extern fn` bildirimleri
üzerinden genişletilir.

Yorumlayıcı, bildirilen C yerleşimi ile canlı Verum öğe depolaması arasında
her iki yönde de veri dönüştürme (marshalling) yapar; satır içi sabit bir dizi,
bir işaretçi ile değiştirilmek yerine doğrudan kayıt içinde yerleştirilir.

Yerleşim doğrulaması, sessizce işaretçi boyutunda alanlar uydurmak yerine
derleme zamanında kapalı biçimde hata verir (fails closed):

- Dizi uzunlukları yerleşim boyutu sınırı içindeki pozitif sabitlere
  çözümlenmelidir; bileşik (aggregate) iç içe geçme ve takma ad açılımı
  derinlik sınırlıdır (en fazla 8 düzey).
- Desteklenmeyen C dışı alan türleri — `Tuple`, boyutsuz `Slice`, `Text`,
  jenerik türler, çözümlenemeyen tür yolları, açık tamsayı `@repr(...)`
  taşımayan toplam türleri, döngüsel veya aşırı derin tür takma adları ve
  değer olarak özyinelemeli kayıtlar — derleme zamanı hatasıdır.
- Sabit diziler `[T; N]` (doğrudan veya bir tür takma adı üzerinden) yabancı
  fonksiyon imzalarında değer olarak geçirilemez veya döndürülemez. Bunun
  yerine bir işaretçi veya referans geçirin: `&[T; N]`, `&mut [T; N]`,
  `&unsafe [T; N]`, `*const [T; N]` ve `*mut [T; N]` geçerli işaretçi
  parametreleri olarak kalır.

64 bit ARM ve x86 hedeflerinde bir AOT çağıranı, Mantıksal (Boolean) ve tamsayı
alanlarından oluşan yerel olarak oluşturulmuş düz bir `@repr(C)` kaydını sabit
imzalı yabancı bir fonksiyona ödünç verebilir. Derleyici her alanı bildirilen
C ofsetine yerleştirir. Değiştirilebilir bir parametre için çağrıdan sonra
alanları geri kopyalar. Örneğin Darwin `kevent`, dört bayt içeren bir boru
(pipe) için kullanılabilir dört bayt bildirir. İşaretli filtresi ve tam
işaretçi boyutundaki kullanıcı değeri çağırana ulaşır.

Yerel AOT arka ucu kaydın ayırmasını tanımlayabilmeli ve bildirilen alan
adları ile türlerini eşleştirebilmelidir. Yerel alçaltma (lowering) — ham Verum
nesne başlıklarını geçirmek yerine — değer olarak bileşik dönüşlerde, alan
uyarlaması gerektiren değer olarak bileşik parametrelerde, uyarlanmamış
değişken argümanlı veya dolaylı bileşik çağrılarda, depolaması bilinmeyen
kayıtlarda ve dönüştürme gerektiren satır içi dizilere ya da iç içe kayıtlara
sahip yerleşimlerde kapalı biçimde başarısız olur.

Yeni tür sarmalayıcıları (newtype wrappers) için `@repr(transparent)`:

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## Dizgi Birlikte Çalışabilirliği {#string-interop}

C dizgileri `*const Byte` (null ile sonlandırılmış) türündedir. Verum’da
`from_c_str` yoktur: bir işaretçi bir dilim değildir; dolayısıyla uzunluğu siz
sağlar ve kod çözmeyi açıkça yaparsınız.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8`, `Result<Text, Utf8Error>` döndürür — doğrulama, bir dönüşüm
sırasında görünmez biçimde gerçekleşen bir şey değil, ele aldığınız bir değerdir.
`Text.from_utf8_lossy` bunun yerine değiştirme karakterleri koyar. Null ile
sonlandırılmamış ham bayt dizileri `&unsafe [Byte]` kullanır.

## Geri Çağırmalar {#callbacks}

Bir `extern "C"` bildiriminin fonksiyon türündeki parametresine adlandırılmış
bir Verum fonksiyonu geçirin. Yerel derleyici C giriş noktasını üretmek için
parametre ve sonuç türlerini kullanır. Aşağıdaki karşılaştırıcı canlı baytlara
iki işaretçi alır ve negatif, sıfır veya pozitif bir `Int32` döndürür.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

Bir geri çağırma, ham işaretçiler ve desteklenen skaler değerler alabilir.
Argümanları ve dönüş değeri bildirilen C imzasıyla eşleşmelidir. Yerel girişin
program ömrü vardır. Çağıran, bir işaretçi üzerinden erişilen her veriyi her
çağrı boyunca canlı tutmalıdır. Yakalanan durum, çalışma zamanı bağlamları,
eşzamansız fonksiyonlar, hata fırlatan imzalar ve değer olarak geçirilen
bileşikler (aggregates) farklı bir arayüz gerektirir.

## Derleme Sistemi Entegrasyonu {#build-system-integration}

`Verum.toml` (küçük harfli `verum.toml` eski bir yedek biçim olarak kabul edilir):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

Veya karmaşık kurulumlar için bir derleme betiği kullanın. Bkz.
**[Derleme sistemi](/tr/docs/tooling/build-system)**.

## Verum’un Yapmadıkları {#what-verum-does-not-do}

- **Bindgen yoktur**: Verum, C başlık dosyalarından FFI bağlamalarını otomatik
  olarak üretmez. Bir C kütüphanesini bağlamak kasıtlı bir sözleşme yazma
  eylemidir.
- **`extern "C++"` yoktur**: ABI çeşitliliğiyle C++ kapsam dışındadır. C++’ı
  bir C ara katmanıyla (shim) sarmalayın.
- **Otomatik veri hazırlama (auto-marshalling) yoktur**: `Text` sessizce
  `char*`’a dönüşmez. Dönüşümü siz yazarsınız.

## Çözümlü Örnek — Minimal Bir `libsodium` Bağlaması {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// FFI bayt arabellekleri C sınırlarını sıkıştırılmış `[Byte; N]` dizileri
// (veya sıkıştırılmış bayt depolamasıyla desteklenen `&[Byte]` / `&mut [Byte]` alt dilimleri)
// olarak geçmelidir; asla `List<Byte>.as_mut_ptr()` kullanılmamalıdır, çünkü `List<Byte>`
// bitişik `uint8_t` baytları yerine 8 baytlık NaN-boxed yuvalar depolar.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

Her `unsafe` bloğu dar bir kapsama sahiptir, sınır sözleşmesi kütüphanenin ne
okuyup yazdığını kesinleştirir ve SMT her çağrı noktasında `requires`
koşulunu çözer. Sınır boyunca hata çevirisini de içeren tam bir adım adım
anlatım için **[Yemek Kitabı → FFI](/tr/docs/cookbook/ffi)** sayfasına bakın.

## Ayrıca Bakınız {#see-also}

- **[Yemek Kitabı → FFI](/tr/docs/cookbook/ffi)** — sınır boyunca hata
  çevirisiyle uçtan uca adım adım anlatım.
- **[Dil → öznitelikler](/tr/docs/language/attributes)** — `@extern`, `@repr`.
- **[Stdlib → sys](/tr/docs/stdlib/sys)** — aynı FFI mekanizmasını kullanan
  V-LLSI çekirdek önyükleme katmanı.
- **[Mimari → kod üretimi](/tr/docs/architecture/codegen)** — LLVM arka
  ucunun FFI trambolinlerini nasıl ürettiği.
