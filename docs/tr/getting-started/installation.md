---
sidebar_position: 1
title: Kurulum
description: "Kararlı sürüm durumunu kontrol edin, Linux, macOS veya Windows için bir dev derlemesi kurun ya da Verum'u kaynak koddan derleyin."
locale: "tr"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/tr/docs/getting-started/installation"
---

# Kurulum {#installation}

Verum; derleyiciyi, bayt kodu yorumlayıcısını, LLVM AOT arka ucunu, LSP
sunucusunu, Studio'yu, biçimlendiriciyi ve test çalıştırıcısını içeren
**tek bir ikili dosya** — `verum` — olarak dağıtılır.

## Kararlı sürümler {#stable-downloads}

Bu sayfada henüz doğrulanmış bir kararlı sürüm arşivi listelenmemektedir. Bir [dev derlemesini](#quick-install-30-seconds) deneyebilir veya [kaynak koddan derleyebilirsiniz](#build-from-source).

## Bir geliştirme derlemesi indirin {#quick-install-30-seconds}

[Dev sürümünü](https://github.com/verum-lang/verum/releases/tag/dev) açın. Verum'u çalıştıracak bilgisayarın arşivini bulmak için [platform tablosunu](#supported-platforms) kullanın. Arşivi ve eşleşen `.sha256` dosyasını boş bir klasöre indirin. Her iki dosya adını da değiştirmeden koruyun.

[Linux](#linux-x8664), [macOS](#macos-apple-silicon) veya [Windows](#windows-x64) için doğrulama adımlarına geçin. Aynı adımlar [kararlı sürümler](#stable-downloads) için de geçerlidir.

`dev` derlemesi her gün UTC 06:00'da zamanlanır ve el ile de tetiklenebilir. Derlemesi başarısız olursa bir platform eksik olabilir. Dosyalar aynı etiket altında değişir; bu nedenle kurulumu yeniden üretmeniz gerekiyorsa [sabit bir sürüm](#versioned-releases-once-tagged) kullanın.

:::tip{title="Kurulumunuzu 30 saniyede doğrulayın"}
`verum` çıkarıldıktan veya derlendikten sonra araç zincirinizin, paketli SMT çözücünüzün ve yorumlayıcınızın hazır olduğunu doğrulamak için şu üç komutu çalıştırın:

```bash
verum --version              # confirm the active binary version
verum doctor                 # check toolchain, stdlib archive, and environment health
verum run --interp hello.vr  # execute a minimal script (see Hello World)
```

CI'da uyarılarda başarısız olmak için `verum doctor --strict`, makine tarafından okunabilir çıktı için `verum doctor --json` kullanın.
:::

## Desteklenen platformlar {#supported-platforms}

Linux'ta `uname -m` komutunu çalıştırın. x64 için `x86_64`, ARM64 için `aarch64` seçin. macOS'ta **Bu Mac Hakkında** bölümünden çipi veya işlemciyi kontrol edin. Windows'ta **Ayarlar → Sistem → Hakkında** bölümünden **Sistem türü** bilgisini kontrol edin. Windows ARM64 deneyseldir.

| Platform | Hedef üçlüsü (target triple) | Dev derlemesi |
|----------|------------------------------|---------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Günlük |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Günlük |
| macOS Apple Silicon | `aarch64-apple-darwin` | Günlük |
| macOS Intel | `x86_64-apple-darwin` | Günlük |
| Windows x64 | `x86_64-pc-windows-msvc` | Günlük |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Deneysel |
| Linux musl / diğer | — | Kaynak koddan derleyin |

Bu matrisin dışındaki her şey için [kaynak koddan derleme](#build-from-source) gerekir.

### `verum` ikilisinin kendisinin bağlandığı kütüphaneler {#what-the-verum-binary-itself-links-against}

**Ana makinedeki `verum` CLI'si ve yorumlayıcısı libc ve temel sistem
kütüphanelerini kullanabilir**. Dağıtım gereksinimi, indirilen aracın
belgelenmiş desteklenen hedef işletim sisteminin temiz bir kurulumunda,
ayrıca kurulmuş üçüncü taraf kütüphaneler olmadan çalışmasıdır. Katı
libc'siz (no-libc) sözleşmesi
[`verum build` ile derlenen AOT programlarına](#what-programs-compiled-by-verum-build-link-against)
uygulanır.

Yeniden kullanılabilir [ikili derleme iş akışı](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml),
sıradan Rust GNU/Linux ve MSVC/Windows ana makine hedeflerini kullanır.
Evrensel bir minimum glibc sürümü belirlemez veya temiz sistem
taşınabilirliğini kanıtlamaz. Bağımlılıklar tam olarak ilgili dosya üzerinde
denetlenmelidir:

| Platform | CLI uyumluluk denetimi |
|----------|------------------------|
| Linux | ELF yorumlayıcısını, `NEEDED` kütüphanelerini ve sembol sürümlerini (`readelf -l`, `readelf -d`, `readelf --version-info`) desteklenen dağıtım taban çizgisiyle karşılaştırın. |
| macOS | `otool -L` içe aktarmalarını ve dağıtım hedefini kontrol edin. Sistem kütüphaneleri kullanılabilir; temiz bir kurulumda harici Homebrew yolları gerekmemelidir. |
| Windows | Desteklenen Windows taban çizgisine karşı PE içe aktarmalarını (`dumpbin /imports`) kontrol edin. CLI için CRT kullanımına izin verilir, ancak içe aktarılan her çalışma zamanı bileşeninin kullanılabilirliği doğrulanmalıdır. |

Sürüme özgü bağımlılık bulguları, incelenen indirmeleri tanımlayan
[yapıt inceleme raporunda](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json)
yer alır. Sürekli güncellenen yapıtlar değişebilir; dağıtmayı planladığınız
tam ikili dosyayı kontrol edin. Tek başına paketlenmiş bir yürütülebilir
dosya, temiz bir işletim sistemiyle uyumluluğu kanıtlamaz.

Mutlak Homebrew içe aktarmaları temiz macOS gereksinimini bozar. Linux'ta,
gerekli glibc sembol sürümlerini ve diğer paylaşılan kütüphaneleri hedef
dağıtımla karşılaştırın. Windows'ta, desteklenen taban çizgide CRT
kullanılabilirliğini doğrulayın; ayrı bir yeniden dağıtılabilir paket kurulumu
gerektirmek dağıtım gereksinimini bozar.

Kaynak koddan derlemeler [aşağıda](#build-from-source) listelenen ana makine
araçlarını gerektirir; bu derleme araçları son kullanıcı çalışma zamanı
gereksinimi değildir. [Mimari sayfası](/tr/docs/architecture/no-libc-architecture),
CLI uyumluluk denetimlerini üretilen AOT için katı denetimlerden ayırır.

SMT arka ucu ikili dosya içinde paketlenmiştir ve yetenek profilleri
üzerinden yönlendirilir ([SMT yönlendirmesi](/tr/docs/verification/smt-routing));
varsayılan iş akışları için ayrı bir çözücü kurulumu gerekmez.
`verum audit --external-prover-replay` komutunu çalıştırırken seçilen
harici kanıtlayıcıları kurun. Varsayılan seçimi Lean 4, Coq / Rocq ve
Isabelle/HOL'dur. [Harici kanıtlayıcı doğrulaması](/tr/docs/architecture/external-prover-verification)

### `verum build` ile derlenen programların bağlandığı kütüphaneler {#what-programs-compiled-by-verum-build-link-against}

Üretilen AOT programları şu katı çalışma zamanı sınırlarına uymalıdır:

| Hedef | Gerekli çalışma zamanı sınırı | Giriş noktası |
|-------|-------------------------------|---------------|
| Linux | Doğrudan çekirdek sistem çağrıları, libc yok | `_start` |
| macOS | `libSystem.B.dylib`; açıkça kullanılan GPU çerçeveleri bağımlılık ekler | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, MSVC CRT / UCRT yok | `mainCRTStartup` |
| FreeBSD | Doğrudan çekirdek sistem çağrıları, libc yok | `_start` |
| Gömülü / bare-metal | İşletim sistemi çalışma zamanı yok | Karta göre tanımlı (bağlayıcı betiği `ENTRY` veya `[linker].entry_point`) |
| WASM-WASI | WASI ana makine içe aktarmaları | `_start` |

`NoLibcConfig` yerel bağlayıcı yapılandırmasını tanımlar, ancak bazı
derleyici sürücü bağlantıları hâlâ varsayılan kütüphaneleri kullanabilir ve
uç nokta yollarında hedefe özgü geçiş çalışmaları sürmektedir. Sıradan sayısal
yazdırma, kendine ait bir biçimlendirici ve hedefe duyarlı ortak bir yazıcı
kullanır; odaklanmış üretilen kod denetimleri her çalışma zamanı yolunu
veya yayımlanan her ikili dosyayı sertifikalandırmaz. Bu nedenle AOT veya
`--static-link` seçmek libc’siz (zero-libc) uyumluluğunu kanıtlamaz. Gerçek
çıktıyı [doğrulama prosedürünü](/tr/docs/architecture/no-libc-architecture#5-verification-procedure)
kullanarak denetleyin. Statik ELF iddiası, bir hedef üçlüsünden veya
başarılı bir derlemeden çıkarım yapmayı değil, üretilen ELF dosyasının
incelenmesini gerektirir.

## Arşivi doğrulayın ve çıkarın {#dev-builds-rolling-release}

İki dosyanın bulunduğu klasörde bir terminal açın. Sisteminiz için olan bloğu çalıştırın. Bu komut arşivin SHA-256 değerini ve dosya adını denetler, yeni bir `verum-bin` klasörüne çıkarır ve o kopyayı doğrudan çalıştırır. Bu, `PATH` üzerindeki daha eski bir kopyayı yanlışlıkla test etmeyi önler.

Sağlama toplamı başarısız olursa durun. Her iki dosyayı da aynı sürümden yeniden indirin. Eşleşen bir sağlama toplamı dosya bütünlüğünü denetler; dosyaları kimin yayımladığını belirleyemez.

### Linux (x86-64, ARM64) {#linux-x8664}

```bash
(
  set -e
  set -- verum-*-*-unknown-linux-gnu.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(sha256sum "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### macOS (Apple Silicon, Intel) {#macos-apple-silicon}

```bash
(
  set -e
  set -- verum-*-*-apple-darwin.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(shasum -a 256 "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### Windows (PowerShell, x64, ARM64) {#windows-x64}

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $files = @(Get-ChildItem -File -Filter 'verum-*-*-pc-windows-msvc.zip')
    if ($files.Count -ne 1) { throw 'Expected one archive' }
    $name = $files[0].Name
    $hash = (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash.ToLowerInvariant()
    $entry = (Get-Content -LiteralPath "$name.sha256" -Raw).TrimEnd()
    if ($entry -cnotin @("$hash  $name", "$hash *$name")) {
        throw 'SHA-256 mismatch'
    }
    New-Item -ItemType Directory -Path verum-bin | Out-Null
    Expand-Archive -LiteralPath $name -DestinationPath verum-bin
    & .\verum-bin\verum.exe --version
}
```

### Verum'u etkinleştirin ve güncelleyin {#staying-current}

Kararlı bir arşivde `--version`, baştaki `v` olmadan etiketi yazdırmalıdır; örneğin `verum X.Y.Z`. `verum` komutunu herhangi bir dizinden kullanmak için `verum-bin` klasörünün mutlak yolunu `PATH` değişkenine ekleyin ve yeni bir terminal açın.

Linux veya macOS'ta `command -v verum` komutunu, PowerShell'de ise `Get-Command verum -All` komutunu kontrol edin. Farklı bir kopya önce geliyorsa `PATH` üzerindeki dizin sırasını düzeltin ve `verum --version` komutunu yeniden çalıştırın.

Güncellemek için denetimleri yeni bir klasörde tekrarlayın ve yeni yürütülebilir dosya çalıştıktan sonra `PATH` yolunu değiştirin.

## Kaynak koddan derleyin {#build-from-source}

Bu yol araç zincirini kendiniz derlemenizi sağlar. Bunu [önceden derlenmiş
matris](#supported-platforms) dışındaki platformlar, sabitlenmiş kararlı
bir başvuru veya derleyici üzerinde çalışmak için kullanın. Verum derleyicisi
ana makine dilinde yazılmıştır ve **nightly** araç zincirini gerektiren kararlı
olmayan özellikler kullanır. Aşağıdaki ana makine ön koşullarını kurduktan
sonra `cargo build`, derleyici derlemesini ve LLVM hazırlığını yönetir. Bu
derleme otomasyonu, ortaya çıkan yürütülebilir dosyanın paylaşılan kütüphane
bağımlılığına sahip olmadığı anlamına gelmez.

### 1. Ön koşulları kurun {#1-install-prerequisites}

Verum derlemesi yalnızca bir Rust araç zincirine ve standart C/C++ derleme
temellerine gereksinim duyar — `cargo build`, ilk seferde geri kalan her şeyi
(LLVM kaynak derlemesi dahil) otomatik olarak çeker.

| Araç | Sürüm | Notlar |
|------|-------|--------|
| **Rust nightly** | [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) dosyasında sabitlenen tam kanal | `cargo`, araç zinciri dosyasını okur ve ilk derlemede doğru nightly sürümünü otomatik olarak indirir. |
| **C++ derleyicisi** | clang 12+, gcc 9+ veya MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | önerilir (Make de çalışır) | Belirgin biçimde daha hızlı derlemeler. |
| **Git** | 2.30+ | Alt modül çekme ve otomatik klonlanan yerel bağımlılıklar için kullanılır. |
| **Disk** | ~50 GB boş alan | Bunun çoğu geçici derleme durumudur; son ağaç ~3 GB civarına iner. |
| **RAM** | 16 GB önerilir | En yüksek bağlama adımı ~12–14 GB gerektirir. |

#### Platforma göre kurulum {#per-platform-install}

**Ubuntu / Debian (22.04+):**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+:**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux:**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew):**

```bash
xcode-select --install        # Apple'ın C/C++ araç zinciri
brew install cmake ninja git zstd
```

Apple Command Line Tools `clang`, `make`, `ar` vb. araçları sağlar; Homebrew
geri kalanını temin eder. macOS zaten `git` ve `curl` ile birlikte gelir.

**Windows:**

Yerel MSVC derlemeleri depo içi yerel derleme betikleri tarafından
desteklenmez. Yukarıdaki Linux tariflerinden biriyle **WSL2** (önerilen)
veya şu paketlerle **MSYS2 / Git-Bash** kullanın:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Windows'ta ağaç içi LLVM derlemesinden tamamen kaçınmak istiyorsanız,
`VERUM_LLVM_DIR` ortam değişkeni aracılığıyla derlemeyi önceden derlenmiş
bir LLVM ağacına yönlendirin (bkz. [sorun giderme](#troubleshooting)).

#### rustup + nightly kurulumu {#install-rustup-nightly}

Henüz `rustup` kurulu değilse:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

`rustup` kurulduktan sonra `cargo`, depo kökünden `rust-toolchain.toml`
dosyasını okur ve ilk derlemede doğru nightly kanalını otomatik olarak
indirir — el ile `rustup default nightly` adımına gerek yoktur. Araç zinciri
dosyası ayrıca düzenleyici tümleştirmesinin ek kurulum olmadan çalışması
için doğru bileşenleri (`rustfmt`, `clippy`, `rust-src`, `rust-analyzer`)
sabitler.

### 2. Alt modüllerle klonlayın {#2-clone-with-submodules}

Depo, paketlenmiş SMT çözücü kaynaklarını ve birkaç başka yerel bileşeni
Git alt modülleri olarak taşır. Bunların da gelmesi için `--recursive` ile
klonlayın:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Zaten `--recursive` olmadan klonladıysanız:

```bash
git submodule update --init --recursive
```

### 3. Verum derleyicisini derleyin ve kurun {#3-build-install-the-verum-compiler}

İki yoldan birini seçin — aynı ikili dosyayı üretirler, yalnızca `cargo`nun
dosyayı `$PATH` üzerine sizin için koyup koymadığı konusunda ayrılırlar.

**Seçenek A — `cargo install` (önerilen):** ikili dosyayı `~/.cargo/bin`
dizinine bırakır (`rustup` bu dizini zaten `$PATH` içine ekler).

```bash
cargo install --path crates/verum_cli --force
```

`--force`, önceki kurulumun üzerine taze derlenmiş ikili dosyayı yazar;
bu ilk çalıştırmanızsa bayrağı çıkarın.

**Seçenek B — `cargo build` + el ile kurulum:** ikili dosyayı
`target/release/` altında tutar ve istediğiniz yere kopyalamanızı sağlar.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Veya sudo gerektirmeyen seçenek:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # veya ~/.zshrc
```

Her iki yol da ilk seferde aynı uçtan uca işi yapar:

- paketlenmiş SMT çözücüler derlenir ve durağan olarak bağlanır;
- yerel LLVM bağımlılığı otomatik olarak ağaç içinde derlenir ve kurulur
  (4 çekirdekli bir makinede ~30–60 dk, cargo `warning:` satırları dışında
  tamamen sessizdir);
- her çalışma alanı sandığı tam varsayılan özellik kümesiyle derlenir
  (`default = ["runtime", "embedded-aot", "embedded-studio"]`, burada
  `runtime` şu özellikleri etkinleştirir: `parallel-compilation`,
  `incremental`, `profiling`, `verification`, `distributed-cache`,
  `redis-cache` ve `ipfs`).

Kullanıcıya görünür her yetenek — paketlenmiş SMT motoru (`verum_smt`),
gömülü LLVM AOT kod üretimi (`embedded-aot`) ve gömülü Verum Studio
(`embedded-studio`) dahil — varsayılan olarak AÇIKTIR. `embedded-aot`
veya `embedded-studio` özelliklerini dışarıda bırakmak, yerleşik AOT
derlemesi veya Studio olmadan bir CLI derler ve bu özelliklere hâlâ
gereksinim duyuyorsanız eşlikçi `verum-aot` / `verum-studio` ikili
dosyalarını gerektirir.

Tek seferlik LLVM derlemesine ek olarak Rust çalışma alanının kendisi için
**10–25 dakika** bekleyin. Sonraki derlemeler değişmeyen bağımlılıkları
yeniden kullanır. Derleyicide veya standart kütüphanede yapılan değişiklikler
gömülü standart kütüphane arşivini yeniden derleyebilir; dolayısıyla artımlı
bir derleme yine önemli ölçüde zaman alabilir.

### 4. Doğrulayın {#4-verify}

```bash
verum --version
verum info --all
```

`verum info --all` komutunun bağlı LLVM 23.1.8 sürümünü ve bileşen özetini
yazdırdığını doğrulayın.

### Özel Cargo özellikli derlemeler {#custom-cargo-feature-builds}

`verum_cli`, `default = ["runtime", "embedded-aot", "embedded-studio"]`
tanımlar; burada `runtime` şu özellikleri etkinleştirir:
`parallel-compilation`, `incremental`, `profiling`, `verification`,
`distributed-cache`, `redis-cache` ve `ipfs`. Biçimsel doğrulama motoru
(`verum_smt`), `verum_cli` için koşulsuz bir bağımlılıktır; oysa LLVM
AOT kod üretimi (`verum_codegen`, `verum_llvm`, `verum_llvm_sys`,
`verum_compiler/aot`) `embedded-aot` arkasında isteğe bağlıdır ve Verum
Studio (`verum_workbench`) `embedded-studio` arkasında isteğe bağlıdır.
`embedded-aot` veya `embedded-studio` özelliklerini dışarıda bırakmak,
yerleşik AOT derlemesi veya Studio olmadan bir CLI derler (bu iş
akışlarını kullanıyorsanız kardeş `verum-aot` / `verum-studio` ikili
dosyalarını gerektirir).

Yerleşik AOT kod üretimini ve Studio'yu korurken isteğe bağlı
distributed-cache, Redis ve IPFS özelliklerini dışarıda bırakmak için
`--no-default-features` geçirin ve tam olarak istediğiniz özellikleri
etkinleştirin:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

LLVM olmadan yalnızca yorumlayıcı içeren bir ana makine CLI'si
istiyorsanız `embedded-aot` özelliğini çıkarın veya ağaç içi LLVM
derlemesini atlamak için `embedded-aot` özelliğini tutup `VERUM_LLVM_DIR`
değişkenini önceden derlenmiş bir LLVM 23.1.8 kurulumuna yönlendirin.

## Bir sürüm seçin {#versioned-releases-once-tagged}

[Verum sürümlerini](https://github.com/verum-lang/verum/releases) açın ve `vX.Y.Z` gibi sabit bir sürüm seçin. `-rc.1` gibi bir son ek taşıyan etiketler ön sürümleri belirtir. `dev` derlemesi zamanla değişir. Yeniden üretilebilir bir kurulum için tam etiketi, hedef üçlüsünü ve arşiv sağlama toplamını kaydedin.

Sürüm `downloads.json` içeriyorsa, `channel` alanının `stable` olduğunu ve `tag` alanının seçilen sürümle eşleştiğini doğrulayın. `downloads` içinde işletim sisteminize ve işlemcinize uygun girdiyi seçin. `experimental: true` taşıyan bir girdi, kararlı bir sürümde bile hâlâ deneysel desteğe sahiptir.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

`filename` ile adlandırılan dosyayı indirin. Arşivi çıkarmadan önce SHA-256 değerini `sha256` veya `SHA256SUMS` ile karşılaştırın. `stdlib_sha256`, yürütülebilir dosyanın içine gömülü standart kütüphaneyi tanımlar. `<filename>.stdlib.json` paket raporu arşiv denetimlerini, betik yürütmesini ve geçersiz bir betik için üretilen tanıyı kaydeder.

## Kurulumu doğrulayın {#verify-the-install}

Şimdi `PATH` üzerinde bulunan sürümü, çıkardıktan sonra denetlediğiniz sürümle karşılaştırın. `verum info --all` derleyici bileşenlerini, özellikleri ve bağlı LLVM sürümünü listeler. Daha kısa bir rapor için `verum info` ile `--features` veya `--llvm` kullanın.

```bash
verum --version
verum info --all
```

### Kurulum sağlığını denetleyin {#check-installation-health}

Proje dizininde `verum doctor` komutunu çalıştırın. Kurulumu, önbellekleri, içerik deposunu ve izin sözdizimini denetler. `verum.lock` dosyasını yalnızca geçerli dizinde okur. Bu dosya olmadan `project_lockfile`, denetimin atlandığına dair bir notla geçtiğini bildirir.

```bash
verum doctor
verum doctor --json --strict
```

CI için satır başına bir JSON nesnesi ayrıştırın. Her denetimde `id`, `status` ve `summary` bulunur ve bir `hint` içerebilir. Okunamayan bir kilit dosyası gibi bir uyarı normalde çıkış kodunu `0` olarak bırakır. `--strict` ile `1` olur. Başarısız olan bir denetim her iki kipte de `2` döndürür.

[CLI sağlığı ve tanıları](/tr/docs/tooling/cli#health-diagnostics-verum-doctor)

### Doğrulama yığınını tanılayın {#diagnose-the-verification-stack}

Kullanılabilir motorları, yetenekleri ve stratejileri incelemek için `verum smt-info` komutunu çalıştırın. `verum smt-info --json` tek bir JSON nesnesi döndürür. Eksik bir özelliği araştırmadan önce `engines` ve `capabilities` alanlarını kontrol edin. Bu rapor bir projenin kanıtlarını denetlemez veya zaman aşımı ayarlarını göstermez.

```bash
verum smt-info
verum smt-info --json
```

## Kabuk tamamlamaları {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — $fpath üzerindeki herhangi bir dizine bir kez kurun
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` komutu `bash`, `zsh`, `fish`, `powershell` ve `elvish`
seçeneklerinden herhangi birini kabul eder. Kurulu ikili dosyanızın
desteklediği seçenekleri görmek için `verum completions --help` komutunu
çalıştırın.

## Verum programlarını çapraz derleme {#cross-compiling-verum-programs}

Projelerde `--target`, `--target-cpu` ve `--target-features` seçenekleri `[llvm]` bölümündeki ilgili alanları ayrı ayrı geçersiz kılar. `[cross_compile]` hedef, sysroot veya bağlayıcı seçmez.

Yeniden konumlandırılabilir bir nesneyi bağlama öncesinde incelemek için `--emit-obj` kullanın. WASI örneği nesne üretiminden sonra durur. Yürütülebilir bir modül için uygun başlangıç koduyla ayrı bir bağlama adımı gerekir.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

İşletim sistemi olmadan çalışan statik ELF için karta özgü bir bağlayıcı betiği ve başlangıç nesne dosyası gerekir. Bkz. [Çapraz derleme](/tr/docs/tooling/build-system#cross-compilation).

## Proje manifesti (`verum.toml`) {#project-manifest-verum-toml}

Projeler bir `verum.toml` manifesti kullanır (büyük/küçük harf duyarlı
dosya sistemlerinde büyük harfli `Verum.toml` da kabul edilir). En üst düzey
bölüm `[verum]` değil `[cog]` şeklindedir:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# örnek: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | fast | formal | proof | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
# target_triple = "riscv32-unknown-elf"
# target_cpu = "generic-rv32"
# target_features = "+m,+c"

[profile.release]
# opt_level = 3
# verification = "runtime"
```

Diğer etkin bölümler `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (`[linker].lto = "thin" | "full"` dahil), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` ve `[debug]` bölümlerini içerir. Yalnızca geçersiz
kıldığınız alanların bulunması gerekir; varsayılanlar yerleşiktir.

Manifest ayrıştırıcısı `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]` bölümlerini ve ileriye dönük `[build]` anahtarlarını
(`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`) da
kabul eder; bunlar şu anda kod üretiminde etkisizdir — etkin eniyileme,
hedef ve LTO denetimleri için `[profile.*]`, `[llvm].target_triple` (veya
CLI `--target`) ve `[linker].lto` kullanın. `[build]` içinde `strict_codegen`
ve `windows_subsystem` derleme işlem hattına etkin biçimde bağlıdır.

`verum.toml` içinde belirli bir `verum` araç zinciri sürümünü sabitlemek
desteklenmez — bunun yerine ikili dosyayı kurulum katmanında sabitleyin.

## IDE tümleştirmesi {#ide-integration}

### VS Code {#vs-code}

Marketplace'ten [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) eklentisini kurun veya bir terminalde aşağıdaki komutu çalıştırın. Eklenti VS Code 1.150 veya üstünü gerektirir.

```bash
code --install-extension MaximSereda.verum-vscode
```

Eklenti `$PATH` üzerindeki `verum` komutunu otomatik olarak algılar ve
herhangi bir `.vr` dosyasında `verum lsp` başlatır. Tam özellik listesi,
komutlar, yapılandırma ve sorun giderme için **[VS Code Eklentisi](/tr/docs/tooling/vscode-extension)**
sayfasına bakın.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum = {
  default_config = {
    cmd = { 'verum', 'lsp' },
    filetypes = { 'verum' },
    root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
    settings = {
      verum = {
        verify = { strategy = 'static' },
        inlayHints = { refinements = true, contexts = true },
      },
    },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
(lsp-register-client
 (make-lsp-client :new-connection (lsp-stdio-connection '("verum" "lsp"))
                  :major-modes '(verum-mode)
                  :server-id 'verum))
```

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

## Kaldırma {#uninstall}

Arşiv kurulumunda `verum-bin` yolunu `PATH` içinden kaldırın. Klasörü silmeden önce içinde yalnızca çıkarılan dosyaların bulunduğunu doğrulayın. Cargo kurulumunda `cargo uninstall verum_cli` komutunu kullanın. İkili dosyayı el ile kopyaladıysanız yolunu kontrol edin ve yalnızca o kopyayı silin.

Derleyici kaldırıldıktan sonra `~/.verum/` kullanıcı dizini kalır. Bu dizin
ayarları, imzalama anahtarlarını, doğrulama istatistiklerini, önbellekleri
(derlenmiş betik yürütülebilir dosyaları dahil) ve `verum stdlib install` ile
kurulan isteğe bağlı standart kütüphane kaynak SDK'larını içerebilir. O
dizini silmeden önce gereksinim duyduğunuz ayarları veya anahtarları saklayın.
Proje kaynak dosyaları kendi dizinlerinde yer alır.

## Sorun giderme {#troubleshooting}

### Sürüm arşivi URL'sinde `404: Not Found` {#404-not-found-on-the-release-archive-url}

[Sürüm sayfasında](https://github.com/verum-lang/verum/releases) tam etiketi ve dosya adını kontrol edin. Etiket mevcut olsa bile bir arşiv eksik olabilir. Platformunuz kullanılamıyorsa [kaynak koddan derleme](#build-from-source) yolunu kullanın.

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Deponun `rust-toolchain.toml` dosyası nightly kanalını sabitler ve `rustup`
ilk derlemede bunu indirmeye çalışır. İndirme başarısız olursa:

* `rustup` aracının kurulu olduğunu doğrulayın (`rustup --version`).
* `rustup` aracının `https://static.rust-lang.org` adresine ulaşabildiğini
  doğrulayın (vekil sunucu / kurumsal güvenlik duvarı engeli).
* El ile kurulum deneyin: `rustup toolchain install nightly`.

### Yerel derleme yarıda başarısız oluyor {#native-build-fails-partway-through}

İlk `cargo build`, ağaç içi bir LLVM derlemesini otomatik olarak çalıştırır.
Başarısız olursa genellikle bir Verum hatasına değil, eksik bir ön koşula
işaret eder. Yaygın hatalar ve kurulması gerekenler:

* `cmake: command not found` — 1. adımdaki platforma göre kuruluma uygun
  biçimde CMake (3.20+) kurun.
* `ninja: command not found` — Ninja kurun (veya `gmake` / `make` kullanın;
  CMake geri düşecektir).
* `c++: command not found` / `error: invalid C++ compiler` — platformun C++
  araç zincirini kurun (Debian tabanlılarda `build-essential`, macOS'ta
  `xcode-select --install`, Windows'ta MSYS2'nin `mingw-w64-x86_64-gcc`
  paketi).
* `No space left on device` — LLVM derlemesi ~50 GB geçici disk alanı
  gerektirir; `target/` ve `llvm/build/` dizinlerini temizleyin ve yer açın.
* Derleme bağlama sırasında OOM killer tarafından sonlandırılıyor — paralel
  bağlama adımının bellek kullanımını sınırlamak için `cargo build` öncesinde
  `CMAKE_BUILD_PARALLEL_LEVEL=2` (veya daha düşük) ayarlayın.

LLVM kurulumu tamamlandıysa ancak derleme hâlâ yakınıyorsa:

```bash
ls llvm/install/bin/llvm-config   # mevcut olmalıdır
```

Otomatik derlemeden sonra `llvm-config` dosyasının eksik olması, betiğin
erken çıktığı anlamına gelir. Nedeni için `llvm/build.log` dosyasını inceleyin
ve düzelttikten sonra `cargo build` komutunu yeniden çalıştırın; derleme
durduğu yerden devam eder.

### Derlemeyi önceden derlenmiş bir LLVM'e yönlendirme {#pointing-the-build-at-a-prebuilt-llvm}

Verum uyumlu bir LLVM 23.1.8 ağacınız (`llvm/llvm.toml` dosyasının proje /
hedef / `MinSizeRel` yapılandırmasıyla eşleşen) zaten varsa, `VERUM_LLVM_DIR`
değişkenini dışa aktararak otomatik derlemeyi atlayın:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

`VERUM_LLVM_DIR` değişkenini mutlak kurulum yoluna ayarlayın. O dizindeki `bin/llvm-config --version` çıktısının tam olarak `23.1.8` bildirdiğini kontrol edin. Başlık dosyaları, durağan kütüphaneler ve araçlar aynı sürümden gelmelidir. Harici bir bitcode işlem hattı için `VERUM_LLVM_BIN_DIR`, eşleşen `llvm-link`, `opt` ve `llc` araçlarını içeren ayrı bir dizini seçebilir.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Bu hata indirilen ana makine yürütülebilir dosyasının bir bağımlılığını
tanımlar. Tam olarak ilgili yapıtı `readelf --version-info` ve `readelf -d`
ile inceleyin; tüm sürekli güncellenen derlemeler için belirlenmiş evrensel
bir glibc alt sınırı yoktur. Uyumlu bir ana makine derlemesi kullanın veya
sistem araç zincirinizle [kaynak koddan derleyin](#build-from-source).
Mevcut sürüm matrisinde ayrı bir musl yapıtı değil, GNU/Linux üçlüleri
bulunur. Ana makine CLI libc bağımlılığına izin verilir; sembol sürümleri
duyurulan işletim sistemi taban çizgisiyle eşleşmelidir. Bu durum,
[üretilen AOT programları için katı libc’siz gereksiniminden](/tr/docs/architecture/no-libc-architecture)
ayrıdır.

### macOS: "geliştirici doğrulanamadığı için açılamıyor" {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Gatekeeper'ı etkin bırakın. macOS geliştiriciyi doğrulayamazsa [Apple kılavuzunu](https://support.apple.com/en-us/102445) inceleyin. Kaynağı doğrulayamıyorsanız ikili dosyayı açmadan bırakın ve [kaynak koddan derleyin](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Yerel yürütülebilir dosyayı `./verum-bin/verum --version` ile veya PowerShell'de `.\verum-bin\verum.exe --version` ile test edin. Bu çalışıyorsa [PATH](#staying-current) ayarınızı kontrol edin.

### SMT doğrulaması zaman aşımına uğruyor {#smt-verification-times-out}

Manifestinizde yükümlülük başına zaman aşımını yükseltin:

```toml
[verify]
solver_timeout_ms = 10000
```

saniye cinsinden daha yüksek bir CLI zaman aşımı geçirin (`verum verify --timeout 180`,
varsayılan `120` sn) veya tek bir fonksiyona `timeout` (milisaniye
cinsinden) ek açıklamasını ekleyin:

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Kurumsal vekil sunucu indirmeyi engelliyor {#corporate-proxy-blocks-the-download}

`curl` komutu `https_proxy` / `HTTPS_PROXY` değişkenlerine uyar:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Aynısı `cargo` / `rustup` için de geçerlidir — her ikisi de sandık ve araç
zinciri indirirken standart `HTTPS_PROXY` ortam değişkenine uyar.

## Sonraki adımlar {#next-steps}

- **[Merhaba, Dünya](/tr/docs/getting-started/hello-world)** — ilk
  programınızı yazın ve çalıştırın.
- **[Zihinsel Model ve Rosetta Taşı](/tr/docs/getting-started/mental-model)** —
  Rust, TypeScript, Go ve C++ ile yan yana sözdizimi haritası ve beş temel
  paradigma değişimi.
- **[Dil Turu](/tr/docs/getting-started/tour)** — bağlam içinde temel
  özellikler.
- **[Proje Yapısı](/tr/docs/getting-started/project-structure)** —
  `verum.toml`, modüller, cog paketleri, çalışma alanı düzeni.
- **[CLI Başvurusu](/tr/docs/reference/cli-commands)** — her gerçek alt
  komut ve bayrak.
