---
sidebar_position: 4
title: "Merhaba, Dünya"
description: "İlk Verum programınız — klasik çıktı yazdırma, bir iyileştirme türü ve iş başında SMT."
locale: "tr"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/tr/docs/getting-started/hello-world"
---

# Merhaba, Dünya {#hello-world}

Bu beş dakikalık bir alıştırmadır. Sonunda şunları yapmış olacaksınız:

- Bir proje oluşturmuş,
- Bir Verum programı çalıştırmış,
- İyileştirme türlerini ve SMT çözücüsünü iş başında görmüş,
- Tipik bir Verum dosyasının yapısını anlamış olacaksınız.

**Ön koşul:** [Kurulum](/tr/docs/getting-started/installation) —
`verum --version` komutunun çalışıyor olması gerekir.

## Bir proje oluşturun {#create-a-project}

`verum new`, hangi dil profilinin kullanılacağını sorar — Verum'da farklı
varsayılan doğrulama ve güvenlik ayarlarını seçen üç profil (`application`,
`systems`, `research`) bulunur. Baştan yanıt vermek için `--profile`
seçeneğini geçirin:

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

Oluşturulan iskelet size şunları verir:

- **`verum.toml`** — paket manifesti (`Verum.toml` olarak da kabul edilir).
  Cog adı, sürümü, bağımlılıkları, doğrulama varsayılanları, derleme
  profilleri ve çalışma zamanı ayarları.
- **`src/main.vr`** — giriş noktası (ikili dosyalar için) veya `src/lib.vr`
  (kütüphaneler için).
- **`tests/`**, **`benches/`**, **`examples/`** — derleme sisteminin
  otomatik olarak algıladığı standart alt dizinler.

Projeye uygun profili seçin:

| Profil         | Varsayılanlar                                         |
|----------------|-------------------------------------------------------|
| `application`  | `unsafe` blokları yok, iyileştirmeler + çalışma zamanı denetimleri, varsayılan olarak güvenli (önerilen) |
| `systems`      | `unsafe` blokları ve `&unsafe T` izinli, el ile bellek yönetimi, FFI etkin |
| `research`     | bağımlı türler + biçimsel kanıtlar + SMT doğrulaması  |

Tam manifest şeması için [Proje Yapısı](/tr/docs/getting-started/project-structure)
sayfasına bakın.

## Varsayılan program {#the-default-program}

`src/main.vr` (`application` profili tarafından oluşturulan biçimiyle):

```verum
// hello — Verum uygulaması
// Profil: application (varsayılan olarak güvenli, @unsafe yok)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Anlamsal türler: List (Vec değil), Text (String değil), Maybe (Option değil)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

İki nokta dikkate değerdir:

1. **`print` bir fonksiyondur**, makro değildir. `!` yoktur, `println!` yoktur.
   Standart çıktı, açık bir bağlam gerektirmeyen az sayıdaki yerleşik işlemden
   biridir — tam liste için
   [reference/builtins](/tr/docs/reference/builtins) sayfasına bakın.
2. **Bağlam bağımlılıkları açıktır.** Fonksiyonunuz bir veritabanına, bir
   günlükleyiciye, bir saate veya yerleşikler dışındaki herhangi bir şeye
   gereksinim duyduğunda bunu açıkça bildirirsiniz:
   `fn handle(...) using [Database, Logger, Clock]`.
   Genel değişken yok, `@Autowired` yok.
   [Bağlam sistemi](/tr/docs/language/context-system) bölümü tüm yayılım
   kurallarını kapsar.

## Derleyin ve çalıştırın {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (`--tier interpret` için kısaltma), yerel bir yürütülebilir dosya
bağlamadan VBC (Verum bayt kodu) biçimine derler ve hemen yürütür.
`verum new` sonraki adımlar olarak `verum build` ve `verum run` komutlarını
listelese de, yalnızca hızlı geri bildirim istediğinizde `--interp` ile
başlamak başlangıçtaki LLVM AOT derlemesini atlar. CLI ayrıca makinenize ve
programınıza bağlı olan süre bilgisini de raporlar.

Açık bir kip belirtilmediğinde proje yürütmesi manifestteki `[codegen].tier`
ayarını izler; varsayılanı `"aot"` şeklindedir. Yerel bir ikili dosya derleyip
çalıştırmak için `verum run --aot` kullanın veya daha sonra çalıştırmak üzere
derleyin:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Sürüm (`release`) profili varsayılan olarak eniyilemeyi etkinleştirir ve hata
ayıklama doğrulamalarını devre dışı bırakır. Sembolleri yürütülebilir dosyadan
kaldırmak için soyma işlemini açıkça isteyin:

```bash
verum build --release --strip
```

İkili dosya boyutu ve yürütme süresi programınıza, hedefinize ve derleme
yapılandırmanıza bağlıdır. Dağıtmayı planladığınız iş yüklerini ölçün.

## Biçim dizgisiyle oynayın {#play-with-a-format-string}

Biçim dizgileri `f"..."` kullanır:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Çıktı:

```
Hello, Verum v1!
```

`f"..."` içindeki yerleştirme her ifade üzerinde tür denetimi çalıştırır;
`{name}` ve `{version}` ifadelerinin ikisi de çıkarımlanır ve `Display`
uygulamalarıyla dönüştürülür. `{value:04}` biçimli belirteçler dahil tam
biçim değişmezi dilbilgisi için
[language/tagged-literals](/tr/docs/language/tagged-literals) sayfasına bakın.

## Bir iyileştirme türü ekleyin {#adding-a-refinement-type}

İyileştirme türleri bir türe bir yüklem ekler. Her değerin bunu sağlaması
gerekir — derleme zamanında denetlenir.

`src/main.vr` dosyasını güncelleyin:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting`, bir iyileştirme yüklemiyle kısıtlanmış bir `Text` türüdür ve `name`
girdisi `self.len() <= 50` ile sınırlandırılmıştır. Girdi parametresini
sınırlandırmak, dönüş sözleşmesini kanıtlanabilir kılar: keyfi bir sınırız
`Text` ile `"Hello, " + name + "!"` 100 baytı aşabilir ve hiçbir çözücü
`Greeting` türünü kanıtlayamazdı. `name.len() <= 50` olduğunda her dönüş değeri
8 ile 58 arasında bir uzunluğa sahip olur; dolayısıyla
`!self.is_empty() && self.len() < 100` her zaman sağlanır.

Bir iyileştirmenin çözücünün karar verilebilir parçası içinde kaldığı durumlarda
SMT arka ucu yükümlülüğü durağan olarak yerine getirir ve **hiçbir çalışma
zamanı denetimi üretilmez**. `application` profili altında, çözücünün durağan
olarak gideremediği her denetim çalışma zamanı doğrulamasına düşer.

## Derleyicinin imkansız bir iyileştirmeyi reddetmesini görmek {#seeing-the-compiler-reject-an-impossible-refinement}

İyileştirme yükümlülüklerini SMT arka ucu aracılığıyla gidermek için
`verum verify` kullanın. Derleyicinin açıkça çürütebileceği bir iyileştirme
deneyin:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // DERLEME HATASI: 0 değeri {self > 0} koşulunu sağlamaz
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`application` profilindeki `verum build`, durağan denetimin gidemediği
iyileştirmeler için çalışma zamanı denetimlerine geri döner. Ayrı
`verum verify` giriş noktası ise yüklemin teori karışımına göre bir bağdaştırıcı
veya portföy seçen `verum_smt::SmtBackendSwitcher` üzerinden yönlendirilen özel SMT
işlem hattını çalıştırır. Çözücünün kanıtladığı iyileştirmeler çalışma zamanında
silinir; gideremediği iyileştirmeler `application` altında çalışma zamanı
doğrulamalarına düşer.

Sınırlandırılmamış girdiler üzerindeki iyileştirmeler için (örneğin keyfi bir
`Text` parametresinden oluşturulan bir f-dizgisinin uzunluğunu üstten
sınırlamak), SMT yeteneği yüklemin seçilen çözücünün karar verilebilir
parçasına uyup uymadığına bağlıdır. Tam karar matrisi için
[verification/gradual-verification](/tr/docs/verification/gradual-verification)
sayfasına bakın.

## Bir test ekleyin {#adding-a-test}

`verum new`, iki başlangıç testiyle (`test_example`, `test_semantic_types`)
birlikte `tests/main_test.vr` dosyasını zaten oluşturmuştur — bunlar şimdi
ekleyeceklerinizle birlikte çalışır; dolayısıyla iki yerine dört test
gördüğünüzde şaşırmayın. `tests/greet_test.vr` dosyasını oluşturun. Bir test
dosyası ait olduğu cog için `mount` gerektirmez; test aynı cog'un parçası olduğu
için `greet` kapsam içindedir:

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Testleri çalıştırın:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` her testi yerel bir ikili dosya olarak derler ve çalıştırır —
başlıktaki `tier=aot` bunu gösterir — bu nedenle ilk çalıştırma her test için
bir AOT derleme maliyeti öder. Süreler burada o derleme ve makineniz tarafından
belirlendiği için atlanmıştır.

:::note{title="İkinci testte neden `let result: Text` kullanıldı"}

`greet`, `Text` türünün bir iyileştirmesi olan `Greeting` döndürür. Bu değer
üzerinde `.contains` çağırmak AOT yöntem dağıtımından geçer; bu da şu anda
temel türü kaybedip sonlanmaya yol açmaktadır — `verum test` varsayılan olarak
`tier=aot` düzeyinde çalıştığından test yorumlayıcı altında geçerken burada
başarısız olurdu. Temel tür üzerinden bağlamak bunu önler. Aynı değer
üzerindeki `.len()` ve `.is_empty()` çağrıları etkilenmez; ilk testin tür
ek açıklamasına gereksinim duymamasının nedeni budur.

:::

`@test` bir fonksiyonu test olarak işaretler. Testler varsayılan olarak paralel
çalışır; test filtreleme ve seçenekleri için
[tooling/cli](/tr/docs/tooling/cli) sayfasına bakın.

## Az önce neler yaptınız {#what-you-just-did}

Şunları yaptınız:

- `verum new` ile bir proje oluşturdunuz.
- (`using [...]` tümcesi gerektirmeyen) yerleşik `print` derleyici fonksiyonunu
  çağırdınız ve `FileSystem`, `Logger` veya özel bir `IO` bağlamı gibi çalışma
  zamanı bağımlılıklarının bir fonksiyon gerektirdiğinde `using [...]` ile nasıl
  açıkça bildirildiğini gördünüz.
- Dönüş değişmezinin kanıtlanabilmesi için girdisi sınırlandırılmış, iyileştirme
  türüyle denetlenen bir fonksiyon yazdınız.
- `verum verify` komutunun sağlanamayan bir iyileştirmeyi derleme zamanı
  hatasıyla reddettiğini gördünüz.
- Testler yazdınız ve çalıştırdınız.

Gündelik Verum programlamanın bütün biçimi budur. Her program:

1. `print` gibi yerleşikleri kısa ve öz tutarken dış çalışma zamanı
   bağımlılıklarını `using [...]` bağlamlarıyla açıkça bildirir (`IO` veya `Pure`
   gibi derleme zamanında çıkarımlanan hesaplama özelliklerinden ayrı olarak).
2. Değişmezleri türlere (iyileştirmeler) ve fonksiyonlara (`requires` / `ensures`)
   ekler.
3. Durağan denetleyicinin kanıtlayabildiklerini derleyicinin doğrulamasına izin
   verir; geri kalanını SMT giderir.
4. Yalnızca kanıtların henüz yazılmadığı yerlerde çalışma zamanı doğrulamalarına
   düşer.

## Sırada ne var {#next}

- **[Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model)** —
  Rust, TypeScript, Go ve C++ ile yan yana sözdizimi haritası ve beş temel
  paradigma değişimi.
- **[Dil Turu](/tr/docs/getting-started/tour)** — dilin geri kalanı on
  dakikada.
- **[Proje Yapısı](/tr/docs/getting-started/project-structure)** —
  `verum.toml`, modüller, cog paketleri, çalışma alanı düzeni.
- **[Türlü CLI aracı eğitimi](/tr/docs/tutorials/cli-tool)** — sıfırdan küçük,
  gerçek bir program oluşturun (30 dk).
- **[Mühendislik İlkeleri](/tr/docs/foundations/principles)** — her Verum
  kararını şekillendiren on mühendislik ilkesi.
