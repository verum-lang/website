---
sidebar_position: 2
title: "Derleme Sistemi"
description: "Verum dokümantasyonu: Derleme Sistemi."
locale: "tr"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/tr/docs/tooling/build-system"
---

# Derleme Sistemi {#build-system}

`verum build`, tam derleme hattını (bkz.
[mimari](/tr/docs/architecture/compilation-pipeline)) artımlı ve paralel
yürütmeyle çalıştırır.

## Hızlı başlangıç {#quick-start}

`verum run --interp` veya `verum build` altında derleme zamanı sabitleri
(`const`) ve kaynak üstverisi (`@file()`) içeren en küçük bağımsız bir modülü
doğrulayın:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Profiller {#profiles}

Üç yerleşik profil vardır:

- **`dev`** (varsayılan) — hızlı derleme, hata ayıklama bilgisi, CBGR etkin, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (varsayılan), isteğe bağlı LTO (`--lto` / `[linker].lto`), kaçışla yükseltilmiş CBGR (`--cbgr` / `[cbgr]`).
- **`bench`** — profilleme için hata ayıklama sembolleri korunan release eniyilemeleri.

### Profil karşılaştırması {#profile-comparison}

| Profil | Çağrı | Eniyilemeler | Hata ayıklama bilgisi | CBGR ve doğrulama varsayılanı |
|---|---|---|---|---|
| `dev` | `verum build` | Hızlı derleme (`opt_level = 0`) | Etkin | Tam CBGR denetimleri, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (varsayılan) + `--lto` / `[linker].lto` | Devre dışı | Kaçışla yükseltilmiş CBGR |
| `bench` | `verum bench` | `-O3` | Etkin (profilleyiciler için) | Sembol tablolu release eniyilemeleri |

`opt_level = 0` olsa bile `verum build --release`, `[profile.release.linker]` ayarlarını kullanır ve çalıştırılabilir dosyayı `target/release/` dizinine yazar. `dev` profili `[profile.dev.linker]` ayarlarını ve `target/debug/` dizinini kullanır.

Eksiksiz bildirim şeması (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`) için **[`verum.toml` referansı](/tr/docs/reference/verum-toml)** sayfasına bakın.

`verum.toml` içinde özelleştirin (`Profile` içindeki `[profile.<name>]` alanları):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # her değişiklikte temiz derlemeye zorla

[profile.release.linker]
lto           = "thin"         # none | thin | fat (etkin LTO denetimi)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` bildirim uyumluluğu için `lto`, `codegen_units` ve
`cbgr_checks` anahtarlarını da ayrıştırır, ancak bu üç profil düzeyindeki
anahtar henüz `NewCompilerOptions` içine bağlanmamıştır — LTO’yu `--lto` veya
`[linker].lto` / `[profile.release.linker].lto` ile, CBGR kipini ise `--cbgr`
veya `[cbgr]` ile yapılandırın.

## Artımlı derleme {#incremental-compilation}

Derleme önbellekleri `target/` ve `.verum/` altında özel dizinlerde tutulur:

- `target/.verum-cache/core/` — ön derlemeli stdlib core arşiv önbelleği.
- `target/.verum-check-cache/v1.bin` — kaynak ve bağımlılık özetlerine göre
  anahtarlanan artımlı denetim önbelleği.
- `target/aot-object-cache/` — önbelleğe alınmış AOT nesne dosyaları.
- `.verum/verify-cache` — önbelleğe alınmış SMT doğrulama hükümleri.

Kesin geçersiz kılma kuralları için **[Mimari → artımlı derleme](/tr/docs/architecture/incremental-compilation)**
sayfasına bakın.

## Paralellik {#parallelism}

- **Çıkarım**: `rayon` aracılığıyla modül başına paralel.
- **VBC ve LLVM kod üretimi**: modüller/işlevler genelinde paralel indirme
  (lowering) ve LLVM arka uç geçişleri.
- **SMT doğrulaması**: yükümlülük başına paralel, paylaşımlı önbellek.

`verum build -j 16`, paralellik düzeyini açıkça ayarlar.

## Çapraz derleme {#cross-compilation}

`--target <triple>` kod üretim hedefini seçer ve `Verum.toml` içindeki `[llvm].target_triple` ayarından önceliklidir. `[linker].target` tek başına kod üretim hedefini değiştirmez. Varsayılan hedef, derlemenin yapıldığı platformdur. Yürütülebilir dosya oluşturmak için hedefi destekleyen bir bağlayıcı da gerekir. Kodu incelemek veya kart üreticisinin bağlayıcısını kullanmak için derlemeyi bağlamadan önce sonlandırın.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

`verum build --target thumbv7em-none-eabi` ile statik ELF ürün yazılımı imajı oluşturmak için karta ait iki dosyayı da `Verum.toml` içinde belirtin. Göreli yollar bildirim dosyasının dizininden başlar.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` bellek haritasını tanımlar. Yeniden konumlandırılabilir `startup.o` nesnesi hedefe uygun olmalı, sıfırlama işleyicisini dışa aktarmalı ve yürütülebilir bir bölümden `verum_main` simgesine başvurmalıdır. İşleyiciyi `entry_point` ile veya betikte `ENTRY(Reset_Handler)` kullanarak belirtin. Thumb için giriş adresinin 0. biti 1 olmalıdır.

Yerleşik ELF bağlayıcısı LLD’yi kullanın ve `VERUM_USE_SYSTEM_LINKER` ortam değişkenini kaldırın. Kitaplıkları, arama yollarını, dışa aktarılan simgeleri, `extra_flags`, bağlama zamanı optimizasyonunu (LTO) ve `--strip` seçeneğini kullanmayın. Bağlama sırasında ELF yapısı doğrulanır. Başlatmayı ve bellek ilklendirmesini kart üzerinde sınayın.

[Kurulum → Verum programlarını çapraz derleme](/tr/docs/getting-started/installation#cross-compiling-verum-programs)

## Derleme betikleri — bilinçli olarak yoktur {#build-scripts-there-are-none-on-purpose}

Verum’da `build.vr` ve derleme betiği aşaması yoktur. Derleme betiği, tip
denetleyicisinin göremediği ve derlemeyle `stdout` kuralları üzerinden iletişim
kuran ikinci bir programdır; normalde kullanıldığı iki iş burada birinci sınıf
dil yapıları olarak sunulur.

**Yerel kütüphaneler** kullanıldıkları yerde bildirilir ve bağlama satırı
bildirimden türetilir:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Derleme zamanı varlık okuma ve kod üretimi**, derleme sırasında çalışan ve
diğer tüm işlevler gibi tip denetlenen `meta` işlevleridir. `BuildAssets` salt
okunurdur ve proje diziniyle sınırlıdır; `CompileDiag`, başarısız bir süreç
yerine eksik bir girdiyi gerçek bir tanıya dönüştürür:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

Bir `meta` işlevinin ne zaman çalıştığı için [meta/staging](/tr/docs/language/meta/staging)
sayfasına, veri okumak yerine kod üretmek için [meta/token-api](/tr/docs/language/meta/token-api)
sayfasına bakın.

## Özellikler {#features}

Cargo tarzı özellik bayrakları:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Bağlama {#linking}

CLI bayrakları yaygın durumları ele alır; `[linker]` bildirim bölümü ise
platform başına geçersiz kılmaları kapsar.

**Hızlı geçişler** (CLI bayraklarıyla 1’e 1 eşleşir):

```bash
verum build --lto thin            # bağlama zamanı eniyilemesi
verum build --lto full            # azami kazanç, daha uzun bağlama
verum build --static-link         # statik bağlama iste; çıktıyı incele
verum build --strip               # tüm sembolleri sıyır
verum build --strip-debug         # yalnızca hata ayıklama bilgisini sıyır, adları koru
```

**Bildirim bölümü**:

```toml
[linker]
# Genel varsayılanlar
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Platform başına geçersiz kılmalar — eşleşen hedefte genel varsayılanlarla
# birleştirilir.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Açıkça istenen yabancı kütüphaneler programın bağımlılığı olarak kalır. Ne
`--static-link` ne de yabancı bir kütüphanenin statik olarak dahil edilmesi
[libc’siz uyumluluğu](/tr/docs/architecture/no-libc-architecture) kanıtlar.

Profil kapsamlı geçersiz kılmalar (üretim kazanımları yalnızca `release`
içinde geçerli olur):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Belirli bir derleme için öncelik sırası: `CLI flag > [profile.<active>.linker] >
[linker.<os>] > [linker] > default`.

## Ara yapıtların üretilmesi {#emitting-intermediate-artefacts}

Derleyicinin çıktısını adım adım incelemeniz gerektiğinde:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, insan tarafından okunabilir)
verum build --emit-bc       # → *.bc    (LLVM bitcode, harici LTO için)
verum build --emit-types    # → kaynak yanına *.vtyp (kısıtlı tip anlık görüntüsü)
verum build --emit-vbc      # → *.vbc.txt (VBC ters çevrimi)
verum build --keep-temps    # derlemeden sonra geçici dosyaları silme
```

`-o` veya `--output` verilmezse `.o` ya da `.s` dosyası tek kaynak dosyasının yanında oluşturulur. Projelerde `--emit-obj` ile `target/debug/<cog>.o` veya `target/release/<cog>.o`, `--emit-asm` ile `src/` dizininin yanında `src.s` oluşturulur.

`--emit-obj` ve `--emit-asm` derlemeyi bağlama öncesinde sonlandırır. `--emit-obj` seçeneğini `--emit-asm`, `--emit-llvm`, `--emit-bc` ve `--emit-vbc` seçeneklerinden ayrı kullanın. `--emit-llvm` veya `--emit-bc` kullanıldığında derleme bağlama aşamasına geçebilir.

`--emit-types`, girdi kaynağının yanına isteğe bağlı bir `.vtyp` anlık
görüntüsü aktarır. Kaynak çıkarıcısı, kısıtlı bir açık tip ek açıklaması
kümesini destekler. Genel (generic) veya bağlama bağımlı bildirimler, çıkarım
yapılan dönüş tipleri ve içe aktarılmış bildirim kimlikleri dahil olmak üzere
koruyamadığı sözleşmeler için hata raporlar. Örtük prelude de bir içe aktarım
olduğundan, onu kullanan olağan modüller bu dışa aktarıcı tarafından henüz
desteklenmemektedir. Bir dışa aktarım hatası başarılı bir anlık görüntü olarak
değerlendirilmemelidir. Standart kütüphane VBC arşivleri ve bunların tip
denetimi üst verileri ayrı biçimler kullanır.

## Bozulma bir derleme hatasıdır {#degradation-is-a-build-error}

Derleyici bir işi düzgün yapamadığında, bağlanıp ardından garip davranan bir
şey üretmek yerine durur. İki örnek: başarısız olan tektipleştirme
(monomorphisation), genel çağrı noktalarının silinmiş gövdeye çözümlenmesine
yol açar ve bir imza çakışması bir işlevin gövdesi olmadan bildirilmesine neden
olur — ikili bağlanır, çağrı çöp veri bulur. İkisi de derlemeyi başarısız
kılar ve ileti ilgili noktayı adlandırır.

Eski izin verici davranışa ihtiyacınız varsa — bir üst akış değişikliğini ikili
aramayla daraltırken veya bozulmuş bir köşenin anlaşıldığı ve kabul edilebilir
olduğu bir derleme dağıtırken — bunu açıkça isteyin:

```bash
verum build --lenient          # bozulmuş noktalar başarısız olmak yerine uyarır
```

Bu bayrak süreç genelindedir ve bilinçli kullanılmalıdır: bildirilen noktayı
düzeltmeyi tercih edin ve `--lenient` seçeneğini yalnızca bu seferlik
bozulmanın kabul edilebilir olduğuna karar verdiğiniz durumlar için saklayın.

## Çıktı {#output}

```
target/
├── debug/
│   ├── myprog                     # çalıştırılabilir dosya
│   └── deps/                      # bağımlılık yapıtları
├── release/
│   └── myprog                     # eniyilenmiş yerel ikili
├── bench/drivers/                 # `verum bench --aot` sentezlenmiş sürücüler
├── test/
│   └── pbt-regressions.json       # PBT gerileme veritabanı
├── aot-object-cache/              # AOT nesne dosyası önbelleği
├── .verum-cache/core/             # ön derlemeli stdlib core önbelleği
└── .verum-check-cache/v1.bin      # artımlı denetim önbelleği
```

`verum test --coverage`, `target/test/coverage/` altında LLVM `.profraw` /
`.profdata` dosyaları yaymak yerine dal ve satır sayaçlarını bellekte
`__verum_coverage_counters` üzerinden toplar.

## `cargo` benzeri çalışma alanı {#cargo-like-workspace}

```toml
# çalışma alanı kökündeki verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) şu anda `members` ve `exclude`
alanlarını okur. `default-members` ve `[workspace.dependencies]` gibi
anahtarlar henüz `Config::load` içine bağlanmamıştır. Çalışma alanı üyeleri
tek bir kilit dosyasını (`lockfile`) paylaşır.

## Ayrıca bakınız {#see-also}

- **[Cog paketleri](/tr/docs/tooling/cog-packages)** — dağıtım.
- **[verum.toml başvurusu](/tr/docs/reference/verum-toml)** — bildirim şeması.
- **[Mimari → derleme hattı](/tr/docs/architecture/compilation-pipeline)** —
  `verum build` komutunun gerçekte ne yaptığı.
