---
sidebar_position: 30
title: "core.cli — bildirimsel CLI çerçevesi"
description: "Verum tarzında komut satırı araçları oluşturun: tipli argüman protokolleri (FromArg / ValueEnum), akıcı AppBuilder.new oluşturucusu, birleştirici tabanlı ayrıştırıcı, bunu mu demek istediniz tanıları, sysexits uyumlu çıkış kodları ve bildirimsel @command sözdizimi."
status: regression-only
slug: "/tr/docs/stdlib/cli"
locale: "tr"
canonicalId: "stdlib/cli"
canonicalSha256: "73af86bb4a117376"
---

# `core.cli` — bildirimsel CLI çerçevesi {#core-cli-declarative-cli-framework}

`core.cli`, komut satırı araçları oluşturmak için Verum'un birinci sınıf
araç takımıdır. CLI'ı tipli bir yüzey olarak ele alır — her bayrak,
argüman ve alt komut, çalışma zamanının yapılandırılmış tanılarla
ayrıştırılmış bir değere çözümlediği bildirimsel bir belirtimdir — ve
Rust tarzı gelişigüzel `args.next()` ayrıştırmasını ait olduğu derleyici
testi köşesinde bırakır.

> **Tek satırlık giriş noktası.** `mount core.cli.*;` bir betiğin ihtiyaç
> duyduğu her şeyi içe aktarır: türler, oluşturucu, çalışma zamanı, hata
> modeli, yardım oluşturucu. İkinci bir cog yok, yordamsal makro dansı yok.

## 1. Zihinsel model {#1-the-mental-model}

Bir CLI programı bir komut ağacıdır. Her komut şunları taşır:

- **Bayraklar (Flags)** — değer alabilen (`--output FILE`) uzun (`--verbose`)
  ve / veya kısa (`-v`) seçenekler.
- **Konumsal argümanlar** — isteğe bağlı bir **çokluk (arity)** ile
  (tekli, yinelenen, kalanların tümü) zorunlu veya isteğe bağlı argümanlar.
- **Alt komutlar** — ayrıştırıcının özyineli olarak içine girdiği alt komutlar.
- **Bir işleyici (handler)** — ayrıştırılmış argüman kaydını ve bir bağlamı
  alan ve bir `ExitCode` döndüren Verum işlevi.

Diğer her şey (yardım metni, tamamlamalar, kılavuz sayfaları, JSON şeması
açıklaması, kuru çalıştırma kipi) çalışma zamanı tarafından bu belirtimden
türetilir.

### `main` içinde argümanları okuma {#read-arguments-in-main}

Yorumlayıcıda ve yerel macOS yürütülebilir dosyalarında `fn main()`,
`core.base.env.args()` işlevini okuyabilir. İlk öğesi program adıdır.

Her ikisinde de `fn main(args: List<Text>) -> Int`, kullanıcı argümanlarının
sıralı ve sahipli bir listesini alır. İlk kullanıcı argümanı `args[0]`'dır.
Argüman verilmemesi boş bir liste üretir. Boş bir dize yine de bir argüman
olarak sayılır. Döndürülen tamsayı çıkış kodunu belirler.

Yerel bir macOS yürütülebilir dosyası, bu giriş noktasını çağırmadan önce
geçersiz UTF-8'i reddeder. Yerel Windows derlemeleri, başlangıç kodu argüman
listesini sağlayamadığı için bu imzayı reddeder. O hedef için `fn main()`
kullanın.

### Bir komut ağacını doğrulama {#verify-a-command-tree}

`core.cli.verify.verify(&command)`, kökü ve her alt komutu bildirim
sırasıyla denetler. `VerificationReport.is_clean()`, hata bulup bulmadığını
bildirir. `to_text()`, `error [tool > stage]: group 'one' references unknown flag '--missing'`
gibi tam komut yolunu içerir.

`core.cli.smt_verify.verify_smt(&command, &properties)` aynı ağacı ziyaret
eder. `Property.RequiredReachable`, her zorunlu bayrağın geçerli bir
çağrıya katılıp katılamayacağını denetler.

Yinelenen uzun bir bayrak için tanı, komut yolunu ve tekrarlanan bayrak
adını içerir. macOS üzerinde iç içe bir doğrulama istemcisinin yerel
yürütülmesi bir rapor döndürmeden önce durabilir.

### Bir Boole kısıtını sorgulama {#query-a-boolean-constraint}

`BoolFormula` işlenenlerinin sahibidir. Eşdeğerlik için `iff`, gerektirme için
`imply_` kullanın. Değerlendirici bir formülü ödünç alır; böylece aynı ağaç
hakkında birden fazla soru sorabilirsiniz. Kısmi bir atama altında, bir
eşdeğerliğin her iki tarafı da belirsiz kaldığında `evaluate`
`EvalResult.Unknown` döndürür.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)`, varsa tatmin edici bir atama döndürür.
`is_valid(&formula)` bir karşı örnek arar ve her atama kısıtı sağladığında
`true` döndürür.

## 2. Bildirimsel API — `@command` türetmesi {#2-declarative-api-command-derive-phase-1}

:::caution{title="Bildirimsel sözdizimi"}
Derleyici `@command` özniteliğinden bir komut ayrıştırıcısı üretmez.
Aşağıdaki örnek sözdizimini göstermektedir. Özel bir `Args` kaydı alan bir
işleyici program giriş noktası olarak kullanılamaz.

`core/cli/derive_example.vr` içindeki bildirim öznitelik argümanları için
`=` kullanır ve `&HandlerContext` alan adlandırılmış bir işleyiciye sahiptir.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Kimin selamlanacağı.
    @arg(positional, required) name: Text,

    /// Selamlamayı N kez tekrarla.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Sondaki yeni satırı bastır.
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

`@command` özniteliği, `core.cli.runtime` için bir `CommandSpec` ve `App`
üreten `AppBuilder` zincirini yansıtan bildirimsel yüzey tasarımını örnekler.

## 3. Oluşturucu API — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Tam denetime ihtiyaç duyduğunuzda — programatik belirtim üretimi, dinamik
alt komut kaydı, özel tamamlama mantığı — komut ağacını doğrudan
`AppBuilder` ile oluşturun:

Oluşturucu `AppBuilder`'dır ve adı VE tek satırlık açıklamayı birlikte alır
— bir `.about(…)` adımı yoktur. Bir bayrağın değer mi yoksa anahtar (switch)
niteliğinde mi olduğu bir `.takes_value()` oluşturucusuyla değil
KURUCUSUYLA (`FlagSpec.value` vs `FlagSpec.switch`) seçilir ve her belirtim
kurucusu ikinci argümanı olarak yardım metnini alır.

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` bir **`CommandSpec`** — komutun açıklamasını — döndürür
ve `App.from_spec` bunu çalıştırılabilir `App` hâline getirir. `App` genel
(generic) değildir: `{ spec, registry, style }` yapısındadır ve işleyiciler
`.register(name, handler)` ile bağlanır.

Argüman başına oluşturucular `ArgBuilder` ve `FlagBuilder`'dır; her biri
`.build()` ile biter ve karşılık gelen belirtimi üretir. Ek adıma gerek
duymadığınızda doğrudan `ArgSpec` / `FlagSpec` kurucularını kullanın:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

Bir `App` birkaç yolla çağrılabilir:

```verum
// Standart: `env` üzerinden argv'yi ayrıştır, dağıt ve süreçten çık.
// `run_or_exit`, `!` döndürür — geri dönmez. Dahili olarak `env.args()`
// okur, `try_run` çağırır ve `code.code()` değerini `env.exit`'e iletir.
app.run_or_exit();

// Test kipi: üretilmiş bir argv vektörünü ayrıştır ve çıkmak yerine
// çıkış kodunu geri al. `@test` ve altın-test düzeneklerinde kullanılır.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON-şema dışa aktarımı: bir belirtim düzenleyiciler / kabuklar /
// tamamlama motorları için kararlı bir şemaya serileşir. Uygulama
// üzerinde bir yöntem değil, BELİRTİM üzerinde serbest bir işlevdir —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Değer alan uzun bir bayrak hem `--mode value` hem de `--mode=value`
biçimlerini kabul eder. Yalnızca ilk eşittir işareti adı değerden ayırır.
Örneğin, `--mode=λ=x` ifadesi `λ=x` sağlar ve `--mode=` boş bir değer
sağlar. Komut ayrıştırıcısı ve bayrak birleştiricisi aynı kuralı kullanır.

Bir ayrıştırıcı birleştiricisi paylaşılan bir argv belirteçleri dilimini okur.
`main(args: List<Text>)` işlevine geçirilen liste için `0` konumuyla veya
`env.args()` içindeki program adını atlamak için `1` konumuyla
`parser.parse(tokens, at)` çağrısını yapın. Sonuç üç varyantlı bir
`core.cli.parser.ParseStep<A>` değeridir.

| Sonuç | Anlamı |
| --- | --- |
| `Matched { value, next }` | Ayrıştırıcı bir değer üretti. Dilimin uzunluğuna eşit olabilecek `next` konumundan devam edin. Bir değer girdiden ödünç alabilir. |
| `Mismatch(error)` | Ayrıştırıcı başlangıç konumundaki girdiyi reddetti. Başka bir ayrıştırıcı o konumu deneyebilir. |
| `Failed(error)` | Ayrıştırıcı, eşleşen uzun bir bayrağın değerinin eksik olması gibi kesinleşmiş bir hata bildirir. |

Örneğin, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
ardışık `--mode` değerlerini toplar ve ilk farklı belirteçte durur. Her
başarılı yineleme dilim içinde ilerlemelidir. Geçersiz bir konum veya
ilerleme sağlamayan bir eşleşme `Failed` üretir.

En fazla bir kez okumak için
`optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))` kullanın.
Bayrak yoksa sonuç `Maybe.None` ve özgün konumu içerir. Değeri eksik olan
mevcut bir bayrak hatasını her iki birleştirici aracılığıyla da bildirir.

## 4. Hata modeli {#4-the-error-model}

Argüman ayrıştırması başarısız olduğunda `App.try_run` bir `ParseError`
döndürür. Özetini ödünç almak için `message()`, ipuçlarının sıralı dilimini
ödünç almak için `diagnostics()` kullanın. Her ipucu `to_text()` ile kendini
oluşturabilir. Hata türü `exit_code()` üzerinden çıkış durumunu belirler.
Örneğin, bilinmeyen bir bayrak sayısal kodu 2 olan `ExitCode.Usage` ile
eşlenir.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. Katmanlı modüller {#5-layered-modules}

Yalnızca ihtiyacınız olanı içe aktarmak istediğinizde, çerçeve her bileşeni
`core.cli` modülünün bir alt modülü olarak sunar:

| Modül | Amaç |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | `FromArg`, `ValueEnum`, `ArgKind` protokolleri |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | birleştirici tabanlı argv ayrıştırıcısı (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | uyarlanabilir yardım oluşturucu (`core.term.style` kullanır) |
| `core.cli.builder`      | akıcı `AppBuilder.new(…)` zinciri |
| `core.cli.runtime`      | `App` çalışma zamanı + `HandlerContext` dağıtıcısı |
| `core.cli.derive`       | `@command` türetme üst veri desteği |
| `core.cli.completion`   | kabuk tamamlama betiği üretimi (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | `man(1)` biçimi oluşturucusu |
| `core.cli.config`       | XDG tarzı yapılandırma dosyası çözümlemesi |
| `core.cli.frontmatter`  | kütüphane CLI'ları için `//! ---` TOML alt kümesi üst veri bloğu ayrıştırıcısı |
| `core.cli.permissions`  | kaba taneli `Permission` / `PermissionPolicy` komut denetimleri |
| `core.cli.repl`         | etkileşimli REPL konağı |
| `core.cli.plugin`       | açık `PluginManifest` / `PluginRegistry` modeli |
| `core.cli.json_schema`  | herhangi bir `CommandSpec` için JSON şeması dışa aktarımı |
| `core.cli.refinement`   | iyileştirme türleriyle tiplenmiş argüman doğrulayıcıları (`Int { self > 0 }`, vb.) |
| `core.cli.testing`      | `@test` kipi ayrıştırıcı, fuzz ve anlık görüntü (snapshot) yardımcıları |

## 6. Çıkış kodu disiplini {#6-exit-code-discipline}

Verum CLI'ları BSD `sysexits.h` ailesini izler. `ExitCode` kanonik listeyi
taşır:

| Varyant | Kod | Ne zaman |
|---|---:|---|
| `Ok` | 0 | başarı |
| `GenericError` | 1 | genel hata |
| `Usage` | 2 | hatalı argv / ayrıştırma hatası |
| `DataErr` | 65 | geçersiz girdi verisi |
| `NoInput` | 66 | girdi dosyası okunamıyor |
| `NoUser` | 67 | alıcı bilinmiyor |
| `NoHost` | 68 | konak bilinmiyor |
| `Unavailable` | 69 | hizmet kullanılamıyor |
| `Software` | 70 | dahili yazılım hatası |
| `OsErr` | 71 | işletim sistemi düzeyi hata |
| `CantCreate` | 73 | çıktı oluşturulamıyor |
| `IoErr` | 74 | genel G/Ç hatası |
| `TempFail` | 75 | geçici hata (tekrar deneyin) |
| `NoPerm` | 77 | izin reddedildi |
| `ConfigErr` | 78 | yapılandırma hatası |
| `SigInt` | 130 | kesildi (Ctrl-C) |
| `SigTerm` | 143 | sonlandırıldı |
| `Custom(Int)` | *n* | yukarıdaki listede adlandırılmayan herhangi bir kod |

`ExitCode` yalnızca tek yönde dönüştürür: `code(&self) -> Int` POSIX
sayısını verir (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). `from_raw`
yoktur; enum'un adlandırmadığı bir sayıyla çıkmak için doğrudan
`env.exit(n)` çağırın.

## 7. İzinler entegrasyonu {#7-permissions-integration}

`core.cli.permissions`, kaba taneli `Permission` yetkinliklerini
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), bir
`PermissionPolicy` kapsayıcısını (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`) ve `check_command(&spec, &required, &policy)` işlevini
tanımlar:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command`, ilk eksik izni adlandıran `Result.Err(ParseError)`
döndürür; reddedilmeleri doğrudan bir süreç çıkış koduna eşleyen
uygulamalar `ExitCode.NoPerm` (`77`) kullanır. CLI tarafından zorlanan
`--allow=<scope>[=<targets>]` ve `--deny-all` betik yalıtımı (sandboxing)
için [Betik kipi izinleri](../getting-started/script-mode.md) sayfasına
bakın.

## 8. Test etme {#8-testing}

`core.cli.testing` süreç içi argv ayrıştırma, fuzz ve anlık görüntü
yardımcıları sağlar (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`,
`snapshot_text`, `SimResult`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Oluşturulan yardım, tamamlama veya kılavuz sayfası çıktısını beklenen bir
dizeye karşı karşılaştırmak için `snapshot_help(&spec, &expected)` veya
`snapshot_text(&actual, &expected, &label)` kullanın.

## 9. Eklenti keşfi {#9-plugin-discovery}

Standart kütüphane, kendi komut yüzeyini bir araya getiren uygulamalar için
açık bir eklenti kayıt defteri sağlar.

`core.cli.plugin`, eklentileri bulmak yerine modeller:
`PluginManifest.new(name, version)` ve içine `install` edebileceğiniz,
`count` sorabileceğiniz ve bir `CommandSpec`'e `attach_to` ile
bağlayabileceğiniz bir `PluginRegistry`. `PATH` üzerinde gerçekte neyin
bulunduğunu listelemek bunun parçası değildir — `discover()` yoktur ve
kayıt defteri çağıran tarafından doldurulur.

## 10. Ayrıca bkz. {#10-see-also}

- [Betik kipi](../getting-started/script-mode.md) — Verum'un arka planda
  `core.cli` kullanan shebang dostu tek dosyalı kipi.
- [`core.term`](./term.md) — `core.cli.help` oluşturucusunun temelini
  oluşturan uçbirim biçimlendirmesi.
- [Yemek Kitabı: Bir CLI aracı oluşturma](../cookbook/cli-tool.md) —
  eksiksiz, çalışır bir örnek.
