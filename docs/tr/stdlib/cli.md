---
sidebar_position: 30
title: "core.cli — bildirimsel CLI çerçevesi"
description: "Verum tarzında komut satırı araçları oluşturun: tipli argüman protokolleri (FromArg / ValueEnum), akıcı AppBuilder, birleştirici ayrıştırıcı, yapılandırılmış tanılar, sysexits uyumlu çıkış kodları, kabuk tamamlamaları, man sayfaları, JSON şeması, yapılandırma çözümleme, leke izleme, REPL sunucusu ve SAT/yapısal dilbilgisi doğrulaması."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/cli içindeki alt modül paketlerinde (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types ve verify) geçer. Kayıt türü @command türetmeleri __cli_spec_for_<TypeName> üretirken toplam tür alt komutları ve ConfigSource.FileSource diskten yükleme henüz uygulanmamıştır; App.register yöntemine kullanıcı tanımlı işlev işaretçileri geçirmek şu anda modüller arası eşzamanlı-çağrılabilir sınır denetimine takılır (core.cli.example.build_demo_app gibi arşivde tanımlı işleyiciler normal biçimde dağıtılır) ve yerel AOT denkliği ayrı olarak izlenir."
slug: "/tr/docs/stdlib/cli"
locale: "tr"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — bildirimsel CLI çerçevesi {#core-cli-declarative-cli-framework}

**Katman:** Halka 5 (`domain`) · **Bağlama:** `mount core.cli.*;` veya `mount core.cli.prelude.*;`

`core.cli`, komut satırı arayüzleri oluşturmak için Verum'un standart kütüphane
araç takımıdır. Bir CLI'ı değer-tipli bir `CommandSpec` ağacı olarak modeller
— argümanlar, bayraklar, alt komutlar, ilişkisel gruplar, iyileştirmeler, ortam
yedekleri ve örnekler — ve ayrıştırma, uyarlanabilir yardım üretimi, kabuk
tamamlamaları, `man(1)` sayfaları, JSON şeması dışa aktarımı, REPL dağıtımı ve
statik dilbilgisi doğrulamasının tümünü tek bir tanımdan türetir.

Tipli belirtimlerden, üretilen yardım/tamamlama/man sayfalarından ve dilbilgisi
doğrulamasından yararlanan çok bayraklı veya alt komut güdümlü araçlar
oluştururken `core.cli` seçin. Yalnızca konumsal `args()` inceleyen veya harici
süreçler çalıştıran hafif tek dosyalı otomasyon betikleri için
[`core.shell.script`](./shell.md#script) tercih edin.

### API stili seçimi {#choosing-an-api-style}

| Yaklaşım | Modül / Özellik | En iyi kullanım alanı |
|---|---|---|
| **Akıcı `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | Tam yardım, tamamlamalar, man sayfaları ve JSON şeması içeren üretim çoklu alt komutlu CLI'lar |
| **Kayıt türlerinde `@command` türetmesi** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Doğrudan tipli bir bayrak/argüman kaydından `CommandSpec` üretmek |
| **Birleştirici ayrıştırıcı** | `core.cli.parser` | Özel argüman dilbilgileri veya `App` dağıtımı olmadan bayrak ayrıştırmayı gömmek |
| **Hafif kabuk betiği** | [`core.shell.script`](./shell.md#script) | `args()` okuyan ve araçları çağıran tek dosyalı DevOps/otomasyon betikleri |

## Hızlı başlangıç {#quick-start}

```verum
mount core.cli.prelude.*;
mount core.cli.parser.parse_argv;
mount core.cli.json_schema;

fn main() {
    let spec: CommandSpec = AppBuilder.new("wave", "Greet a target from the command line.")
        .version("0.1.0")
        .arg(ArgSpec.required("name", "Who to greet."))
        .flag(
            FlagBuilder.value("count", "Repeat the greeting N times.")
                .short('n')
                .default("1")
                .build()
        )
        .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
        .build();

    // İsteğe bağlı: belirtimin makine tarafından okunabilir bir JSON açıklamasını dışa aktarın.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // argv dizisini ayrıştırın ve yakalanan değerleri ParseOutcome erişimcileri aracılığıyla inceleyin.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Veya App üzerinden dağıtın (bağımsız bir ikili dosyada app.run_or_exit() kullanın).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Modül düzeni {#module-layout}

`mount core.cli.*;` temel belirtim, protokol, hata, ayrıştırıcı, yardım,
oluşturucu ve çalışma zamanı sembollerini (`CommandSpec`, `ArgSpec`, `FlagSpec`,
`ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`,
`ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`,
`CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`,
`RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`,
`ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`,
`render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`,
`HandlerContext`, `dispatch`) yeniden dışa aktarır.

`mount core.cli.prelude.*;` aynı günlük alt kümeyi (`DeprecationNote`,
`ParseOutcome` ve `parse_argv` hariç) seçkin bir betik başlangıç yüklemesi
olarak sağlar.

| Alt modül | Birincil yüzey |
| --- | --- |
| `core.cli.prelude` | Belirtim, türler, hata, oluşturucu, çalışma zamanı ve yardımın seçkin yeniden dışa aktarımları |
| `core.cli.spec` | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle` |
| `core.cli.types` | `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error` | `ExitCode`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic` |
| `core.cli.builder` | `AppBuilder`, `ArgBuilder`, `FlagBuilder` |
| `core.cli.parser` | `parse_argv`, `ParseOutcome`, `CapturedArg`, `CapturedFlag`, `Parser<A>`, `ParseStep<A>`, `ParserDescription`, `ArgParser`, `FlagParser`, `OptionalParser`, `ManyParser`, `ParserTransformer`, `arg`, `flag`, `optional`, `many` |
| `core.cli.help` | `HelpStyle`, `render_help`, `render_usage_line` |
| `core.cli.runtime` | `App`, `HandlerContext`, `CliHandler`, `HandlerRegistry`, `dispatch` |
| `core.cli.context` | `CliContext`, `GlobalFlags`, `HookOutcome`, `Hook`, `LifecycleHooks` |
| `core.cli.tainted` | `Tainted<T>`, `sanitize_shell`, `quote_shell`, `sanitize_filename` |
| `core.cli.config` | `ConfigResolver`, `ResolvedConfig`, `ResolvedValue`, `SourceTag`, `ConfigSource`, `FilePathOrPath` |
| `core.cli.completion` | `Shell`, `render` (Bash, Zsh, Fish, PowerShell, Nushell, Elvish) |
| `core.cli.manpage` | `Section`, `render` (groff/troff `man(1)`–`man(8)` yayıcısı) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (`//! ---` ve `// /// script` üst verisi) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, yapıcılar, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Çalıştırılabilir CLI belirtimi ve dağıtım örnekleri |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Zihinsel model ve giriş noktası argümanları {#mental-model-and-entry-point-arguments}

Bir CLI programı bir `CommandSpec` düğümleri ağacıdır. Her komut konumsal
argümanlar (`ArgSpec`), adlandırılmış seçenekler (`FlagSpec`), alt komutlar
(`CommandSpec`), ilişkisel bayrak grupları (`ArgGroup`), kullanım örnekleri
(`Example`), ayarlar (`CommandSettings`) ve bir işleyici başvurusu (`HandlerRef`)
bildirir.

### `main` içinde argümanları okuma {#reading-arguments-in-main}

Yorumlayıcıda ve yerel macOS yürütülebilir dosyalarında `fn main()`, ilk elemanı
(`args[0]`) program adı olan `core.base.env.args()` işlevini okuyabilir.

Her iki hedefte de `fn main(args: List<Text>) -> Int`, ilk kullanıcı
argümanının `args[0]` olduğu sırayla sahiplenilmiş bir kullanıcı argümanları
listesi alır. Hiç argüman geçirmemek boş bir liste üretir; boş bir dizge
yine de bir argüman olarak sayılır; döndürülen `Int` süreç çıkış kodunu
belirler.

Yerel bir macOS yürütülebilir dosyası `main(args)` çağrılmadan önce geçersiz
UTF-8'i reddeder. Yerel Windows derlemeleri, başlangıç kodu listeyi
sağlamadığı için `fn main(args: List<Text>) -> Int` imzasını reddeder —
Windows üzerinde `fn main()` kullanın.

## Belirtim modeli (`core.cli.spec`) {#specification-model-core-cli-spec}

### Temel tanımlayıcılar ve argüman sayısı (arity) {#core-descriptors-and-arity}

| Tür | Yapıcılar / Varyantlar | Amaç |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Değer-tipli kök veya alt komut tanımlayıcısı |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Konumsal argüman belirtimi |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + değiştiriciler `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Adlandırılmış `--long` / `-s` seçenek tanımlayıcısı |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; yardımcılar `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Bir argüman veya bayrağın tükettiği argv belirteci sayısı |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Bir dizi bayrak uzun adı üzerinde adlandırılmış ilişkisel kısıt |
| `GroupKind` | `Exclusive` (en fazla bir), `Required` (tam olarak bir), `RequiredAll` (tümü gerekli), `OptionalAll` (tümü veya hiçbiri) | İlişkisel kısıt semantiği |
| `Example` | `Example.new(command, description)` | Yardım ve man sayfalarında işlenen kullanım örneği |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Komutlar için kullanımdan kaldırma üst verisi |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | `HandlerRegistry` tarafından çözümlenen simgesel işleyici başvurusu |
| `RefinementHandle` | İnsanca okunabilir `expression` yüklemi ile isteğe bağlı `lower` ve `upper` ipuçları taşır | Belirtim alanlarını yardım çıktısına ve `core.cli.refinement` modülüne bağlar |

### Ayarlar ve ilke numaralandırmaları {#settings-and-policy-enums}

| Tür | Varyantlar / Alanlar | Görev |
| --- | --- | --- |
| `CommandSettings` | Özel/dahili ayrıştırıcı ve yardım bayrakları (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style`, vb.; `CommandSettings.default()` ile oluşturulur) | Komut başına ayrıştırıcı ve yardım davranışı (`Default` standart ayarları sağlar; `spec.vr` kayıt/numaralandırma türleri `Clone` türetir) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | ANSI biçimlendirme ilkesi |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Tanı çıktı biçimi |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Alt komut ayırıcı biçimi |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Üst düzey komut ağacı kuralı |
| `InteractivePolicy` | `Never`, `OnTty` (varsayılan), `Always` | Gerekli bir yuva eksik olduğunda etkileşimli geri dönüş ilkesi |
| `CompletionSource` | `NoCompletion` (varsayılan), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Kabuk tamamlama üreteçleri için değer öneri kaynağı |

## Oluşturucu API'si (`core.cli.builder`) ve çalışma zamanı (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` ve `FlagBuilder` sırasıyla `CommandSpec`, `ArgSpec`
ve `FlagSpec` değerlerini akıcı biçimde oluşturur. `AppBuilder.new(name, about)`
hem komut adını hem de tek satırlık açıklamayı birlikte alır; `FlagBuilder.switch`
ile `FlagBuilder.value` ayrımı oluşturma sırasında anahtar (switch) ve değer
taşıyan argüman sayısını belirler.

| Oluşturucu | Zincirlenebilir yöntemler | Sonlandırıcı |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### `App` ve `HandlerContext` ile dağıtım {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)`, boş bir `HandlerRegistry` ve varsayılan `HelpStyle`
ile bir `CommandSpec` sarar:

- `.register(name: Text, h: CliHandler) -> App` bir `CliHandler` (`fn(&HandlerContext) -> ExitCode`) işlevini bir `HandlerRef.NamedHandler(name)` öğesine bağlar.
- `.with_help_style(style: HelpStyle) -> App` yardım işlemeyi geçersiz kılar (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` `argv` dizisini ayrıştırır (`argv[0]` ikili dosyası adıdır), `--help`/`-h` ve `--version`/`-V` seçeneklerini kısa devre yapar, eşleşen komut yolu boyunca sağlanmayan bayraklar için `env_fallback` değerlerini uygular, doğrulamayı çalıştırır ve süreci sonlandırmadan eşleşen işleyiciyi dağıtır.
- `.run_or_exit() -> !` `core.base.env.args()` okur, `try_run` çalıştırır, hataları stderr'e işler ve `core.base.env.exit(...)` çağırır.
- `dispatch(spec, handler) -> !`, kök belirtimi `HandlerRef.NamedHandler("root")` bağlayan tek komutlu betikler için üst düzey bir kolaylık yardımcısıdır.

Bir işleyici içinde `HandlerContext` şunları sağlar:

| Yöntem | İmza | Davranış |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Yakalanan bayrak kaydını ödünç alır (`CapturedFlag`, `values(&self) -> &List<Text>` ve `occurrences(&self) -> Int` sunar; `CapturedArg`, `values(&self) -> &List<Text>` sunar) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `occurrences > 0` olduğunda `true` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | `long` için yakalanan ilk değer |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Konumsal `name` argümanı için yakalanan ilk değer |

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};
mount core.cli.json_schema;

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec.clone());

// Test kipi: çıkmadan üretilmiş bir argv ayrıştır.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Belirtim üzerinde JSON şeması dışa aktarımı (`render` veya `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)`, zorunlu argüman sayısına (`Arity.Exact(1)`) sahip bir bayrak oluşturur. Bir `ArgGroup.exclusive(...)` grubunun isteğe bağlı üyeleri de dahil olmak üzere değer taşıyan bir bayrak `argv` içinde atlanabilecekse `.arity(Arity.optional())` çağırın.

## Bildirimsel API — `@command` türetmesi {#declarative-api-command-derive}

:::caution{title="Bildirimsel öznitelik indirme durumu"}
`@command`, **kayıt türleri** için derleyicinin `DeriveCommand` geçişinde bağlanmıştır ve bir `__cli_spec_for_<TypeName>() -> CommandSpec` fabrikası üretir. Toplam türü alt komut numaralandırmaları ve doğrudan `fn main` üzerindeki özel `Args` parametreleri henüz bağlanmamıştır; tam alt komut ağaçları ve özel dağıtım için belirtimleri `AppBuilder` ile oluşturun ve `&HandlerContext` alan işleyiciler kaydedin.
:::

`core.cli.derive`, `core/cli/derive_example.vr` içinde gösterilen öznitelik
sözdizimini hedefleyen indirme yardımcılarını (`FieldKindHint`, `flag_from_meta`,
`arg_from_meta`, `handler_ref`) tanımlar:

```verum
mount core.cli.runtime.HandlerContext;
mount core.cli.error.ExitCode;

@command(
    name = "demo",
    version = "1.0.0",
    about = "Demo CLI built via the @command derive",
)
public type DemoCli is {
    @flag(short = 'v', long = "verbose", help = "Enable verbose output")
    verbose: Bool,

    @flag(long = "config", env = "DEMO_CONFIG", help = "Config file")
    config: Maybe<Text>,

    @flag(long = "tag", help = "Repeatable tag")
    tags: List<Text>,

    @arg(help = "Build target")
    target: Text,
};

public fn demo_handler(ctx: &HandlerContext) -> ExitCode {
    let target = ctx.arg_value(&"target").unwrap_or("unspecified");
    if ctx.switch_set(&"verbose") {
        let cfg = ctx.flag_value(&"config").unwrap_or("(none)");
        print(f"[demo] target={target} verbose=true config={cfg}\n");
    } else {
        print(f"target={target}\n");
    }
    ExitCode.Ok
}
```

## Ayrıştırma kuralları ve birleştiriciler (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>`,
`argv[0]` öğesini ikili dosya adı olarak tüketir ve GNU-getopt tarzı
seçenekleri ayrıştırır:

- Uzun seçenekler: `--flag value`, `--flag=value` (yalnızca ilk `=` adı ve değeri ayırır; bu yüzden `--mode=λ=x` -> `λ=x` ve `--mode=` -> `""` verir) ve `.negatable()` ile işaretlenmiş bayraklar için `--no-flag`.
- Kısa seçenekler: `-f value`, `-fvalue` (bitişik değer) ve paketlenmiş anahtarlar `-abc` (her biri `Exactly(0)` argüman sayısına sahip).
- Yerleşik kısa devreler: `--help` / `-h` (`disable_help_flag` değilse) ve `--version` / `-V` (`disable_version_flag` değilse).
- Gözcüler (sentinels): `--` seçenek ayrıştırmayı sonlandırır (sonraki belirteçler `ParseOutcome` içinde yakalanır ve `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool` ve `version_requested(&self) -> Bool` ile birlikte `trailing(&self) -> &List<Text>` üzerinden okunabilir), yalın `-` konumsal olarak değerlendirilir ve `allow_negative_numbers` etkinleştirildiğinde `-1` konumsal olarak değerlendirilir.

### Birleştirici yüzeyi {#combinator-surface}

`Parser<A>`, `at` dizininden başlayarak ödünç alınmış `tokens: &[Text]` dilimi
üzerinde çalışır (`main(args)` için `0` veya `env.args()` içinden `argv[0]`
atlamak için `1`):

| `ParseStep<A>` varyantı | Anlam |
| --- | --- |
| `Matched { value, next }` | Başarılı oldu; `next` dizininde ayrıştırmaya devam et (`tokens.len()` değerine eşit olabilir) |
| `Mismatch(error)` | `at` konumundaki girdiyi reddetti; başka bir birleştirici `at` konumunu deneyebilir |
| `Failed(error)` | Kesinleşmiş ayrıştırma hatası (örneğin, değeri eksik eşleşen bir uzun bayrak veya sınır dışı bir dizin) |

Yerleşik birleştiriciler: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`,
`optional<A, P>(inner: P) -> OptionalParser<A, P>` ve `many<A, P>(inner: P) -> ManyParser<A, P>`.
`many` yinelemesinin her adımı `next > cursor` olacak biçimde ilerlemelidir;
sıfır ilerlemeli eşleşmeler `ParseStep.Failed` döndürür. `ParserTransformer`
(`ParserTransformer.new(name)`) dönüştürücü tanımlayıcı biçimini tanımlar.

## Tipli argüman protokolleri (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Protokol / Tür | Sözleşme |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` ve varsayılan `fn arg_kind() -> ArgKind`. Yerleşik uygulamalar: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Sabit dizge alfabesi: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | `placeholder(&self) -> Text` ve `tag(&self) -> Text` yöntemleriyle yer tutucu ve tamamlama ipucu numaralandırması (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`). |

## Hata modeli ve çıkış kodları (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (`Display` ve `Debug` uygular), bir `ParseErrorKind`, isteğe bağlı `field` ve `value`,
`message(&self) -> &Text` aracılığıyla insanca okunabilir bir özet,
`diagnostics(&self) -> &[ParseDiagnostic]` aracılığıyla sıralı ipuçları
(`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, her biri
`to_text()` uygular) ve `exit_code(&self) -> ExitCode` taşır. Bilinmeyen
bayraklar ve bilinmeyen alt komutlar otomatik olarak Levenshtein
"bunu mu demek istediniz" ipuçları ekler.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(f"{error.message()}\n");
    for hint in error.diagnostics() {
        print(f"{hint.to_text()}\n");
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

### `ExitCode` (`sysexits.h` uyumu) {#exitcode-sysexits-h-alignment}

`ExitCode` (`Display` ve `Debug` uygular), `ExitCode.code(&self) -> Int` aracılığıyla her varyantı POSIX çıkış durumuna eşler.
Kolaylık yardımcıları `ExitCode.ok()`, `ExitCode.usage()` ve `ExitCode.fail()`
da sırasıyla `Ok`, `Usage` ve `GenericError` oluşturur; keyfi durumlar için
`ExitCode.Custom(n)` veya `core.base.env.exit(n)` kullanılır.

| Varyant | Kod | Anlam |
| --- | ---: | --- |
| `Ok` | 0 | Başarı |
| `GenericError` | 1 | Genel hata |
| `Usage` | 2 | Hatalı argv veya ayrıştırma hatası |
| `DataErr` | 65 | Geçersiz girdi verisi veya başarısız iyileştirme |
| `NoInput` | 66 | Girdi dosyası okunamıyor |
| `NoUser` | 67 | Alıcı bilinmiyor |
| `NoHost` | 68 | Konak bilinmiyor |
| `Unavailable` | 69 | Servis kullanılamıyor |
| `Software` | 70 | Dahili yazılım hatası |
| `OsErr` | 71 | İşletim sistemi düzeyinde hata |
| `CantCreate` | 73 | Çıktı oluşturulamıyor |
| `IoErr` | 74 | Genel G/Ç hatası |
| `TempFail` | 75 | Geçici hata (yeniden denenebilir) |
| `NoPerm` | 77 | İzin reddedildi |
| `ConfigErr` | 78 | Yapılandırma hatası |
| `SigInt` | 130 | Kesildi (`Ctrl-C`) |
| `SigTerm` | 143 | Sonlandırıldı |
| `Custom(Int)` | *n* | Özel çıkış kodu |

`ParseErrorKind`, `to_exit(&self) -> ExitCode` ve `tag(&self) -> Text` ile 13
varyant (`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`,
`MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`,
`TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`,
`NotATty`, `InternalError`) sağlar.

## Bağlam, kalıcı bayraklar ve yaşam döngüsü kancaları (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Tür | API | Amaç |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Uygulama çapında TTY, renk ve kimlik üst verisi |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Etkin komut yolu boyunca yakalanan tüm `persistent` bayrakların somutlaştırılmış anlık görüntüsü |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Yaşam döngüsü kanca denetim kararı (`HookAbort` çıkış kodunu taşır) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Kanca işlev türü |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Sıralı yaşam döngüsü kanca zincirleri (`HookContinue` olmayan ilk sonuçta durur) |

## Leke izlemeli girdi (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>`, güvenilmeyen CLI girdisini bir `origin: Text` köken etiketiyle
sarar (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`,
`into_unchecked(self) -> T`). `Tainted<Text>`, `core.shell.escape.ShellEscape`
uygulamadığından, temizlenmeden doğrudan `sh#"..."` içine geçirilmesi bir tür
hatası verir:

| `Tainted<Text>` üzerindeki yöntem | Dönüş türü | Davranış |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Yalnızca `[A-Za-z0-9._/:=-]` kümesindeki baytları kabul eder (kabuk meta karakteri veya boşluk yok); aksi halde `origin` adını veren `Result.Err` döndürür |
| `quote_shell(self)` | `Text` | Dizgeyi POSIX tek tırnaklarına sarar, gömülü `'` karakterlerini `'\''` olarak kaçırır |
| `sanitize_filename(self)` | `Result<Text, Text>` | Yalnızca `[A-Za-z0-9._/-]` kümesindeki baytları kabul eder; diğer karakterleri `Result.Err` ile reddeder |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Yapılandırma çözümleme (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config`, anahtar başına köken izlemeyle sıralı öncelik katmanları
boyunca bayrak değerlerini çözümler:

| Tür | API / Varyantlar | Amaç |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Çözümleme katmanı (`EnvSource`, `FlagSpec.env_fallback` kullanır veya `<prefix><UPPER_LONG>` türetir) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Statik veya tembel hesaplanan yapılandırma dosyası yolu |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Çözümlenmiş bir değer için köken etiketi |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Kazanan kaynağıyla eşleştirilmiş değer |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | `config_path` (veya bayrak uzun adı) ile anahtarlanmış çözümlenmiş arama tablosu |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | `outcome.command_path` boyunca kaynakları öncelik sırasıyla gezer |

:::note{title="FileSource durumu"}
`ConfigSource.FileSource` bir `ConfigResolver` zincirinde kabul edilir, ancak
şu anda disk dosyalarını okumadan `Maybe.None` döndürür. `CliSource`, `EnvSource`
ve `DefaultSource` canlı değerleri çözümler.
:::

## Tamamlamalar, man sayfaları ve JSON şeması {#completions-man-pages-and-json-schema}

### Kabuk tamamlamaları (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` altı hedef kabuk için
tamamlama betikleri üretir: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`,
`Shell.PowerShell`, `Shell.Nushell` ve `Shell.Elvish` (her biri
`shell.name() -> Text` destekler).

### Man sayfaları (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text`, `NAME`, `SYNOPSIS`,
`DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS`
ve `AUTHOR` bölümlerini içeren bir groff/troff belgesi üretir. `Section`,
`section.number() -> Int` ile `UserCommands` (1), `SystemCalls` (2),
`LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6),
`Misc` (7) ve `SystemAdmin` (8) bölümlerini kapsar.

### JSON şeması (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text`, `name`, `about`, `version`, `author`, `long_about`,
`aliases`, `args`, `flags` (argüman sayısı, türü, persistent/counter/repeated/negatable
bayrakları, iyileştirmeler ve ortam yedekleri ile), `groups`, `subcommands` ve
`hidden` alanlarını içeren güzel biçimlendirilmiş JSON üretir.
`render_compact(&spec) -> Text` tek satırlık özet nesnesi üretir.

## Satır içi betik ön verisi (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>`
isteğe bağlı bir `#!` satırının ardından hem `//! ---` ... `//! ---` bloklarını
hem de `// /// script` ... `// ///` bloklarını destekleyerek üst veri bloklarını
çıkarır.

| Tür | Alanlar / Varyantlar | Notlar |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` veya `verum`), `requires_cogs: List<Text>` (`requires-cogs` veya `dependencies`), `extras: Map<Text, Text>`; yapıcı `Frontmatter.empty()` | Düz anahtar/değer ve dizge-dizisi alt kümesi (genel bir TOML ayrıştırıcısı değildir) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; yöntem `to_text(&self) -> Text` | `Display`, `Debug`, `PartialEq` ve `Eq` uygular; eksik işaretçilerde, bozuk satırlarda veya yinelenen anahtarlarda döndürülür |

## Etkileşimli REPL sunucusu (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl`, herhangi bir `App` örneğini uygulamanın `CommandSpec` ve
işleyici kayıt defterini yeniden kullanan satır kipli etkileşimli bir kabuğa
dönüştürür:

| Öğe | İmza / Varyantlar | Amaç |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)` ile alıcılar `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Oturum yapılandırması (varsayılanlar: istem `"<app_name>> "`, `1000` sınırıyla geçmiş etkin, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Oturum içi geçmiş arabelleği |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Ham bir girdi satırının sınıflandırılması |
| `classify` | `fn(line: &Text) -> LineAction` | `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h` komutlarını tanır veya belirteçlere ayrılmış argv iletir |
| `tokenise` | `fn(line: &Text) -> List<Text>` | `"..."` çift tırnaklı aralıkları koruyarak boşluk belirteçlerine ayırır |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | stdin satırlarını okur, `app.try_run` üzerinden dağıtır ve son işleyici `ExitCode` değerini döndürür |

## İyileştirme doğrulaması (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement`, `RefinementHandle` üst verisini çalışma zamanı
doğrulayıcılarıyla (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`) eşleştirir:

| Öğe | İmza | Davranış |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Alan/bayrak adlarını çalışma zamanı yüklem işlevlerine eşler |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Bir iyileştirme mevcut olduğunda `field_name` arar ve hataları `ParseError.refinement_failed` olarak eşler (kayıtlı yüklem yoksa geçer) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Tamsayı ayrıştırmayı ve kapalı `[lo, hi]` aralığını denetler |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Kayan nokta ayrıştırmayı ve kapalı `[lo, hi]` aralığını denetler |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | `v.len()` değerini `[min_len, max_len]` içinde denetler |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | `values` içinde tam üyeliği denetler |

## Statik dilbilgisi doğrulaması (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli`, kendi içinde bağımsız bir önermesel DPLL SAT çözücüsüyle
desteklenen iki tamamlayıcı komut ağacı doğrulama katmanı sağlar. Tüm
denetimler, herhangi bir `Severity.Error` bulgusu kaydedilip kaydedilmediğini
`is_clean(&self) -> Bool` ile bildiren ve `error [tool > stage]: group 'one' references unknown flag '--missing'`
gibi yolları `to_text(&self) -> Text` ile işleyen bir `VerificationReport`
döndürür.

### Yapısal doğrulama (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport`, kökü ve
tüm alt komutları bildirim sırasıyla gezerek şunları denetler:

- Bir komut içinde yinelenen uzun bayrak adlarının olmaması.
- Bir komut içinde yinelenen kısa bayrak harflerinin olmaması.
- Her `ArgGroup` üyesinin var olan bir uzun bayrağı adlandırması.
- Hiçbir zorunlu bayrağın başka bir zorunlu bayrakla doğrudan `conflicts_with` ilişkisine girmemesi.

Türler: `Severity` (`Error`, `Warning`, `Info`), `Finding` (alıcılar
`severity(&self) -> &Severity`, `where_(&self) -> &Text`,
`message(&self) -> &Text`), `VerificationReport` (`empty()`,
`findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Önermesel SAT çözücüsü (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

Bir `BoolFormula`, işlenenlerinin sahibidir (`True`, `False`, `Var(Text)`,
`Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`,
`Iff { left, right }`). Değerlendiriciler `&BoolFormula` ödünç alır; böylece
aynı formül ağacı tekrar tekrar sorgulanabilir. Kısmi bir atama altında
`evaluate(&formula, &assignment) -> EvalResult`, sonucu belirlemek için
gereken bir işlenen atanmamışsa `EvalResult.Unknown` döndürür.

| Grup | İşlevler |
| --- | --- |
| Yapıcılar | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Kardinalite yardımcıları | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Çözme ve inceleme | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Kısıt tutarlılığı (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` zorunlu bayrakları, `ArgGroup` kısıtlarını, `requires`
gerektirmelerini ve `conflicts_with` dışlamalarını önermesel bir formüle
kodlar ve komut ağacı boyunca seçilen `Property` varyantlarını denetler:

| Öğe | Anlam |
| --- | --- |
| `Property.CoherentGrammar` | En az bir geçerli çağrı tüm bayrak ve grup kısıtlarını sağlar |
| `Property.MutexCoverage` | Her `GroupKind.Exclusive` grubu üyelerinden herhangi bir çiftin aynı anda etkinleştirilmesini yasaklar |
| `Property.RequiredReachable` | Her zorunlu bayrak en az bir geçerli çağrıda doğru olabilir |
| `Property.RequiredNoConflict` | Hiçbir geçişli `requires` / `conflicts_with` zinciri zorunlu bayrakları birlikte sağlanamaz kılmaz |
| `all_properties()` | Dört özelliğin tümünü içeren bir `List<Property>` döndürür |
| `verify_smt(&cmd, &properties)` | İstenen SAT denetimlerini komut ağacı boyunca çalıştırır |
| `verify_smt_all(&cmd)` | Dört özelliğin tümünü çalıştırır |
| `verify_full(&cmd, &properties)` | Yapısal `verify(&cmd)` ardından `verify_smt(&cmd, &properties)` çalıştırır |

macOS üzerinde derinlemesine iç içe geçmiş doğrulama istemcilerinin yerel
yürütülmesi bir rapor döndürmeden önce sonlanabilir; büyük iç içe ağaçları
doğrularken doğrulama paketlerini yorumlayıcı üzerinde çalıştırın.

## İzinler tümleşimi (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions`, kaba taneli `Permission` yetkilerini (`NoPerm`,
`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, her biri `.name() -> Text`
ile), bir `PermissionPolicy` kapsayıcısını (`unrestricted()`, `empty()`,
`grant(p)`, `allows(&p)`) ve `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`
işlevini tanımlar:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command`, ilk eksik izni adlandıran `Result.Err(ParseError)` döndürür;
reddetmeleri doğrudan bir süreç çıkış koduna eşleyen uygulamalar
`ExitCode.NoPerm` (`77`) kullanır. CLI tarafından zorlanan
`--allow=<scope>[=<targets>]` ve `--deny-all` betik korumalı alanı için
[Betik kipi izinleri](../getting-started/script-mode.md) sayfasına bakın.

## Eklenti kayıt defteri ve harici alt komutlar (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` iki açık mekanizma sağlar:

- **Süreç içi eklenti bildirimleri:** `PluginManifest.new(name, version)` eklenti üst verisini ve katkı sağlanan `CommandSpec` alt komutlarını tutar; `PluginRegistry.new()`, `.install(manifest)`, `.count()` ve `.attach_to(&mut root_spec)` bu alt komutları bir kök belirtimde birleştirir. Otomatik cog veya dosya sistemi `discover()` yoktur.
- **Harici alt komut yolu araması:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>`, `$PATH` değişkenini böler (Unix'te `:`, Windows'ta `;`) ve `<dir>/<app_name>-<subcmd>` biçimlendirir. Şu anda diskte dosya varlığını veya yürütülebilir izinlerini denetlemeden `$PATH` içinden oluşturulan ilk boş olmayan aday yolu döndürür — çağıranlar başlatmadan önce döndürülen yolu `core.io.fs` ile doğrulamalıdır.

## Test yardımcıları (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` süreç içi argv ayrıştırma, bulanıklaştırma (fuzzing) ve
anlık görüntü karşılaştırması (`try_parse`, `argv_of`, `fuzz_one`,
`snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`) sağlar:

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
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

İşlenmiş yardım, tamamlama veya man sayfası çıktısını beklenen bir dizgeyle
karşılaştırmak için `snapshot_help(&spec, &expected)` veya
`snapshot_text(&actual, &expected, &label)` kullanın.

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.cli.error` | **partial** | [core-tests/cli/error](https://github.com/verum-lang/verum/tree/main/core-tests/cli/error) |
| `core.cli.spec` | **partial** | [core-tests/cli/spec](https://github.com/verum-lang/verum/tree/main/core-tests/cli/spec) |
| `core.cli.help` | **partial** | [core-tests/cli/help](https://github.com/verum-lang/verum/tree/main/core-tests/cli/help) |
| `core.cli.context` | **partial** | [core-tests/cli/context](https://github.com/verum-lang/verum/tree/main/core-tests/cli/context) |
| `core.cli.config` | **partial** | [core-tests/cli/config](https://github.com/verum-lang/verum/tree/main/core-tests/cli/config) |
| `core.cli.completion` | **partial** | [core-tests/cli/completion](https://github.com/verum-lang/verum/tree/main/core-tests/cli/completion) |
| `core.cli.manpage` | **partial** | [core-tests/cli/manpage](https://github.com/verum-lang/verum/tree/main/core-tests/cli/manpage) |
| `core.cli.frontmatter` | **partial** | [core-tests/cli/frontmatter](https://github.com/verum-lang/verum/tree/main/core-tests/cli/frontmatter) |
| `core.cli.permissions` | **partial** | [core-tests/cli/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/cli/permissions) |
| `core.cli.plugin` | **partial** | [core-tests/cli/plugin](https://github.com/verum-lang/verum/tree/main/core-tests/cli/plugin) |
| `core.cli.repl` | **partial** | [core-tests/cli/repl](https://github.com/verum-lang/verum/tree/main/core-tests/cli/repl) |
| `core.cli.derive` | **partial** | [core-tests/cli/derive](https://github.com/verum-lang/verum/tree/main/core-tests/cli/derive) |
| `core.cli.sat` | **partial** | [core-tests/cli/sat](https://github.com/verum-lang/verum/tree/main/core-tests/cli/sat) |
| `core.cli.smt_verify` | **partial** | [core-tests/cli/smt_verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/smt_verify) |
| `core.cli.builder` | **partial** | [core-tests/cli/builder](https://github.com/verum-lang/verum/tree/main/core-tests/cli/builder) |
| `core.cli.parser` | **partial** | [core-tests/cli/parser](https://github.com/verum-lang/verum/tree/main/core-tests/cli/parser) |
| `core.cli.runtime` (`prelude`, `example` dahil) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## Ayrıca bkz. {#see-also}

- [Betik kipi](../getting-started/script-mode.md) — ön veri izinlerine sahip shebang dostu tek dosyalı betikler.
- [`core.shell`](./shell.md) — tipli kabuk betikleme, komut boru hatları ve `core.shell.script` yardımcıları.
- [`core.term`](./term.md) — `core.cli.help` uyarlanabilir çıktısının temeli olan terminal biçimlendirme.
- [Tarif kitabı: bir CLI aracı oluşturma](../cookbook/cli-tool.md) — uçtan uca uygulamalı örnek.
