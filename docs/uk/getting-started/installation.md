---
sidebar_position: 1
title: Установлення
description: "Установлення Verum — завантажте щоденну попередньо зібрану dev-збірку для Linux, macOS чи Windows або зберіть із вихідного коду."
locale: "uk"
canonicalId: "getting-started/installation"
canonicalSha256: "25bb3711960fa006"
slug: "/uk/docs/getting-started/installation"
---

# Установлення {#installation}

Verum постачається як **єдиний бінарний файл** — `verum` — що містить
компілятор, інтерпретатор байткоду, AOT-бекенд LLVM, сервер LSP, Studio,
форматувальник і систему запуску тестів.

## Швидке встановлення (30 секунд) {#quick-install-30-seconds}

Завантажте щоденну попередньо зібрану бінарну збірку з ковзного релізу
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev)
і перевірте `verum --version`:

**macOS (Apple Silicon):**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

**Linux (x86_64):**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Потрібні команди для **Windows PowerShell**, **Linux ARM64**, **Intel macOS**
або перевірки SHA-256? Перейдіть до розділу
**[Dev-збірки (ковзний реліз)](#dev-builds-rolling-release)**.
Хочете скомпілювати інструментарій самостійно? Перейдіть до розділу
**[Збирання з вихідного коду](#build-from-source)**. Щоб дізнатися про вимоги
до спільних бібліотек на чистих установленнях ОС, див.
**[статус залежностей](#what-the-verum-binary-itself-links-against)**.

:::info{title="Попередній реліз, але зі щоденними збірками"}

Verum іще не має тегованого версіонованого релізу `0.1.0` — мова досі
перебуває в активній розробці. Натомість завдання безперервної інтеграції
публікує **ковзний реліз `dev`**: уся матриця платформ перезбирається за
щоденним розкладом, а єдиний тег
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev) примусово
переноситься на щойно зібраний коміт, тож його артефакти завжди відображають
один із недавніх комітів гілки `main`. Це найсвіжіші збірки — очікуйте
швидких змін день у день. Див. **[Dev-збірки](#dev-builds-rolling-release)**
нижче.

Версіоновані архіви (`verum-v0.1.0-<triple>.tar.gz`) постачатимуться з
[робочого процесу релізу](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml),
коли з’явиться перший тег `v*`; розділ
[Версіоновані релізи](#versioned-releases-once-tagged) збережено як
орієнтовану на майбутнє довідку для цього процесу.
:::

## Підтримувані платформи {#supported-platforms}

Ковзний реліз `dev` щодня збирає **шість** цільових трійок (target triples).
П’ять із них не є експериментальними; Windows на ARM збирається за принципом
найкращих зусиль (best-effort) і інколи може бути відсутньою серед артефактів
певного дня.

| Платформа | Цільова трійка | Dev-збірка |
|-----------|----------------|------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ щоденно |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ щоденно |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ щоденно |
| macOS Intel | `x86_64-apple-darwin` | ✅ щоденно |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ щоденно |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ експериментально |
| Linux musl / інше | — | Збирання з вихідного коду |

Усе поза цією матрицею потребує [збирання з вихідного коду](#build-from-source).

### Із чим компонується сам бінарний файл `verum` {#what-the-verum-binary-itself-links-against}

**Хостовий CLI `verum` та його інтерпретатор можуть використовувати libc і
базові системні бібліотеки**. Вимога до розгортання полягає в тому, щоб
завантажений інструмент запускався на чистому встановленні задокументованої
підтримуваної цільової ОС без окремо встановлених сторонніх бібліотек.
Суворий контракт без libc стосується лише
[згенерованих AOT-програм](#what-programs-compiled-by-verum-build-link-against).

Багаторазовий [робочий процес збирання бінарного файлу](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
використовує звичайні хостові цілі Rust для GNU/Linux та MSVC/Windows. Він
не встановлює універсальної мінімальної версії glibc і не доводить
переносимості на чисті системи. Залежності потрібно перевіряти на
конкретному артефакті:

| Платформа | Перевірка сумісності CLI |
|-----------|--------------------------|
| Linux | Порівняйте інтерпретатор ELF, бібліотеки `NEEDED` і версії символів (`readelf -l`, `readelf -d`, `readelf --version-info`) із базовим рівнем підтримуваного дистрибутиву. |
| macOS | Перевірте імпорти `otool -L` і цільову версію розгортання (deployment target). Системні бібліотеки дозволені; зовнішні шляхи Homebrew не повинні бути потрібні на чистому встановленні. |
| Windows | Перевірте PE-імпорти (`dumpbin /imports`) відносно підтримуваного базового рівня Windows. Використання CRT дозволено для CLI, але доступність кожного імпортованого компонента часу виконання має бути підтверджена. |

Висновки щодо залежностей конкретних релізів наведено у
[звіті про перевірку артефактів](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
який визначає перевірені завантаження. Ковзні артефакти можуть змінюватися;
перевіряйте саме той бінарний файл, який плануєте поширювати. Сама наявність
запакованого виконуваного файлу не доводить сумісності з чистою ОС.

Абсолютні імпорти Homebrew порушують вимогу чистої macOS. У Linux
порівнюйте потрібні версії символів glibc та інші спільні бібліотеки з
цільовим дистрибутивом. У Windows перевіряйте наявність CRT на підтримуваному
базовому рівні; потреба в окремому встановленні redistributable-пакета
порушує вимогу розгортання.

Збирання з вихідного коду потребує хостових інструментів, перелічених
[нижче](#build-from-source); ці інструменти збирання не є вимогою часу
виконання для кінцевого користувача.
[Сторінка архітектури](/uk/docs/architecture/no-libc-architecture) відокремлює
перевірки сумісності CLI від суворих перевірок згенерованих AOT-програм.

Бекенд SMT вбудовано в бінарний файл і маршрутизовано через профілі
можливостей ([маршрутизація SMT](/uk/docs/verification/smt-routing)); для
типових робочих процесів окреме встановлення розв’язувача не потрібне.
Установіть вибрані зовнішні довідники, коли запускаєте
`verum audit --external-prover-replay`. Типовий набір — Lean 4,
Coq / Rocq та Isabelle/HOL. [Верифікація зовнішніми довідниками](/uk/docs/architecture/external-prover-verification)

### Із чим компонуються програми, скомпільовані через `verum build` {#what-programs-compiled-by-verum-build-link-against}

Згенеровані AOT-програми мусять дотримуватися таких суворих меж середовища виконання:

| Цільова платформа | Обов’язкова межа середовища виконання | Точка входу |
|-------------------|---------------------------------------|-------------|
| Linux | Прямі системні виклики ядра, без libc | `_start` |
| macOS | `libSystem.B.dylib`; явно використані GPU-фреймворки додають залежності | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, без MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Прямі системні виклики ядра, без libc | `_start` |
| Embedded / bare-metal | Без середовища виконання ОС | `Reset_Handler` |
| WASM-WASI | Імпорти хоста WASI | `_start` |

`NoLibcConfig` описує нативну конфігурацію компонувальника, але деякі
виклики компонування через драйвер компілятора досі можуть використовувати
типові бібліотеки, а термінальні шляхи зберігають платформозалежну роботу з
міграції. Звичайне форматування чисел тепер використовує власний
форматувальник і спільний засіб запису з урахуванням цільової платформи;
точкові перевірки згенерованого коду не сертифікують кожен шлях виконання
чи кожен опублікований бінарний файл. Отже, вибір AOT або `--static-link`
не доводить відповідності вимогам без libc. Перевіряйте фактичний результат
за допомогою [процедури верифікації](/uk/docs/architecture/no-libc-architecture#5-verification-procedure).
Твердження про статичний ELF вимагає перевірки отриманого ELF, а не
екстраполяції з цільової трійки чи успішної компіляції.

## Dev-збірки (ковзний реліз) {#dev-builds-rolling-release}

Найшвидший спосіб запустити Verum сьогодні: завантажити попередньо зібраний
бінарний файл із ковзного релізу
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev).
Вам не потрібно компілювати LLVM чи Verum, щоб скористатися завантаженим
артефактом, проте його [вимоги до спільних бібліотек](#what-the-verum-binary-itself-links-against)
усе одно діють.

**Як працює реліз `dev`.** Завдання GitHub Actions перезбирає всю матрицю із
шести цільових платформ **раз на день (06:00 UTC)** — і на вимогу після
важливого виправлення — а потім примусово переміщує єдиний тег `dev` на
зібраний коміт і замінює всі артефакти. Отже, реліз завжди містить бінарні
файли рівно одного свіжого коміту `main`, що оновлюються щодня. Поки мова
перебуває до версії `0.1.0`, нові об’єкти релізів не накопичуються.

:::caution{title="Це знімки стану розробки"}
Бінарні файли `dev` відстежують верхівку `main`, і їхня поведінка може
змінюватися день у день. Вони чудово підходять для знайомства з мовою та
стеження за її розвитком, але зафіксуйте збірку з вихідного коду, якщо
проєкту потрібна стабільна опорна точка. Між dev-збірками поки немає
гарантії зворотної сумісності.
:::

Кожен запуск публікує для кожної трійки архів `verum-dev-<triple>.tar.gz`
(Linux / macOS) або `verum-dev-<triple>.zip` (Windows), а також відповідний
файл `.sha256`. Бінарний файл усередині — це інструментарій `verum`,
описаний [вище](#what-the-verum-binary-itself-links-against).

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Для Linux ARM64 замініть `x86_64-unknown-linux-gnu` →
`aarch64-unknown-linux-gnu` у кожному URL.

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper поміщає завантажені бінарні файли в карантин; зніміть xattr:
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Для Intel macOS замініть `aarch64-apple-darwin` → `x86_64-apple-darwin`.

### Windows (x64) {#windows-x64}

Завантажте `verum-dev-x86_64-pc-windows-msvc.zip` і його `.sha256` із
[релізу `dev`](https://github.com/verum-lang/verum/releases/tag/dev),
перевірте хеш і додайте `verum.exe` до вашого `PATH`:

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# Перевірка (порівняйте два хеші):
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# Додайте $env:USERPROFILE\verum до вашого PATH, потім:
verum --version
```

Windows на ARM (`aarch64-pc-windows-msvc`) збирається за принципом найкращих
зусиль і в деякі дні може бути відсутньою — у разі відсутності артефакту
скористайтеся збиранням із вихідного коду (через WSL2).

### Оновлення до актуальної версії {#staying-current}

Команди `verum upgrade` немає. Щоб оновитися до останньої dev-збірки,
повторно завантажте архів для вашої платформи та замініть бінарний файл на
місці — наведені вище URL `dev` завжди ведуть до найновішої щоденної збірки.
Уже запущені процеси тримають відкритим свій старий inode до перезапуску.

## Збирання з вихідного коду {#build-from-source}

Цей шлях компілює інструментарій самостійно. Використовуйте його для платформ
поза [матрицею готових збірок](#supported-platforms), для стабільної
зафіксованої версії або для розробки компілятора. Компілятор Verum
написаний мовою хоста та використовує нестабільні можливості, що вимагають
каналу **nightly**. Після встановлення наведених нижче передумов хоста
`cargo build` керує збиранням компілятора та підготовкою LLVM. Ця
автоматизація збирання не означає, що отриманий виконуваний файл не має
залежностей від спільних бібліотек.

### 1. Установіть передумови {#1-install-prerequisites}

Для збирання Verum потрібні лише інструментарій Rust і стандартні базові
засоби збирання C/C++ — під час першого запуску `cargo build` автоматично
підтягне все інше (включно зі збиранням LLVM із вихідного коду).

| Інструмент | Версія | Примітки |
|------------|--------|----------|
| **Rust nightly** | Точний канал, зафіксований у [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` зчитує файл інструментарію й автоматично завантажує потрібний nightly під час першого збирання. |
| **Компілятор C++** | clang 12+, gcc 9+ або MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | рекомендовано (Make також працює) | Суттєво прискорює збирання. |
| **Git** | 2.30+ | Використовується для отримання субмодулів та автоклонованих нативних залежностей. |
| **Диск** | ~50 ГБ вільного місця | Більша частина — тимчасовий стан збирання; підсумкове дерево займає близько ~3 ГБ. |
| **ОЗП** | рекомендовано 16 ГБ | На піковому етапі компонування потрібно ~12–14 ГБ. |

#### Установлення для кожної платформи {#per-platform-install}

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
xcode-select --install        # Інструментарій C/C++ від Apple
brew install cmake ninja git zstd
```

Apple Command Line Tools надають `clang`, `make`, `ar` тощо; Homebrew
доставляє решту. macOS уже містить `git` і `curl`.

**Windows:**

Нативні збірки MSVC не підтримуються внутрішніми скриптами нативного збирання
в репозиторії. Використовуйте **WSL2** з одним із наведених вище рецептів для
Linux (рекомендовано) або **MSYS2 / Git-Bash** із такими пакетами:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Якщо ви хочете повністю уникнути внутрішнього збирання LLVM на Windows,
вкажіть збиранню на попередньо зібране дерево LLVM через змінну середовища
`VERUM_LLVM_DIR` (див. [усунення несправностей](#troubleshooting)).

#### Установлення rustup + nightly {#install-rustup-nightly}

Якщо у вас іще не встановлено `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Щойно `rustup` установлено, `cargo` зчитує `rust-toolchain.toml` із кореня
репозиторію та автоматично завантажує потрібний канал nightly під час
першого збирання — ручний крок `rustup default nightly` не потрібен. Файл
інструментарію також фіксує потрібні компоненти (`rustfmt`, `clippy`,
`rust-src`, `rust-analyzer`), тож інтеграція з редактором працює без
додаткового налаштування.

### 2. Клонування із субмодулями {#2-clone-with-submodules}

Репозиторій містить вбудовані вихідні коди SMT-розв’язувачів та ще кілька
нативних компонентів як субмодулі Git. Клонуйте з `--recursive`, щоб вони
підтягнулися одразу:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Якщо ви вже клонували без `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Збирання та встановлення компілятора Verum {#3-build-install-the-verum-compiler}

Оберіть будь-який варіант — вони створюють той самий бінарний файл і
відрізняються лише тим, чи помістить `cargo` його у ваш `$PATH` автоматично.

**Варіант A — `cargo install` (рекомендовано):** поміщає бінарний файл у
`~/.cargo/bin` (який `rustup` уже додає до вашого `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` перезаписує попереднє встановлення щойно зібраним бінарним
файлом; опустіть прапор, якщо це ваш перший запуск.

**Варіант B — `cargo build` + ручне встановлення:** зберігає бінарний файл у
`target/release/` і дозволяє скопіювати його куди завгодно.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Або варіант без sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # або ~/.zshrc
```

Обидва шляхи виконують однакову наскрізну роботу під час першого запуску:

- вбудовані SMT-розв’язувачі компілюються та компонуються статично;
- нативна залежність LLVM автоматично збирається та встановлюється всередині
  дерева проєкту (~30–60 хв на 4-ядерній машині, цілком тихо, окрім рядків
  `warning:` від cargo);
- кожен крейт робочого простору компілюється з повним типовим набором
  можливостей (`verification`, `parallel-compilation`, `incremental`,
  `profiling`, `distributed-cache`, `redis-cache`, `ipfs`).

Кожна видима користувачеві можливість УВІМКНЕНА за замовчуванням — не
потрібно пам’ятати про `--features verification`. Вимикайте окремі
можливості лише тоді, коли маєте конкретну причину постачати обмежений
бінарний файл (наприклад, `--no-default-features --features
parallel-compilation` для збирання без верифікації).

Очікуйте **10–25 хвилин** на сам робочий простір Rust поверх одноразового
збирання LLVM. Наступні збирання повторно використовують незмінені залежності.
Зміни в компіляторі чи стандартній бібліотеці можуть перезбирати вбудований
архів стандартної бібліотеки, тож інкрементальне збирання все одно може
займати значний час.

### 4. Перевірка {#4-verify}

```bash
verum --version
verum info --all
```

У виводі `verum info --all` ви маєте побачити версію `0.1.0` та рядок про
компонування з LLVM 21.x.

### Полегшені збірки (без вибраних можливостей) {#stripped-builds-omit-selected-features}

Типова збірка містить усі видимі користувачеві можливості. Якщо ви маєте
конкретну причину виключити якусь із них (CI-контейнери без
SMT-розв’язувачів, вбудовані інструментарії тощо), передайте
`--no-default-features` і знову увімкніть лише потрібну підмножину:

```bash
# Збірка без верифікації — прибирає `verum verify` та перевірку уточнень.
# `verum run` / `check` / `test` / REPL усе одно працюють.
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM компонується завжди (бекенд кодогенерації не захований за прапором
можливості); щоб повністю пропустити збирання LLVM, наразі потрібно вказати
на попередньо зібраний LLVM через `VERUM_LLVM_DIR` або дочекатися тегів із
готовими бінарними файлами.

## Версіоновані релізи (після додавання тегу) {#versioned-releases-once-tagged}

Щойно буде відправлено перший тег `v*`,
[робочий процес релізу](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)
опублікує звичайний (не попередній) реліз GitHub зі згенерованими
примітками та одним архівом на кожну цільову трійку, використовуючи ту саму
матрицю з шести платформ і пакування, що й dev-збірки — змінюється лише
рядок версії в назві:

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS, наприклад verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

Кожен архів постачається з відповідним `.sha256`, а реліз додатково
містить об’єднаний файл `SHA256SUMS`. Установлення ідентичне до
[кроків для dev-збірки](#dev-builds-rolling-release) вище — замініть
URL `dev` на версіонований URL (`.../releases/download/<tag>/verum-<tag>-<triple>...`).
Поки перший тег не з’явився, використовуйте dev-збірку або збирання з
вихідного коду; версіоновані URL повертають 404.

## Перевірка встановлення {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

Щоб отримати повні відомості про збірку, бекенд і можливості, виконайте `verum info --all`:

```bash
$ verum info --all
Verum Compiler Information
==================================================
Version: 0.1.0
Repository: https://github.com/verum-lang/verum

Features:
  ✓ Refinement types with SMT verification
  ✓ CBGR memory management (<15ns overhead)
  ✓ Bidirectional type checking
  ✓ Stream comprehensions
  ✓ Context system (DI)

LLVM Backend:
  Status: linked against LLVM 21.x

Components:
  Lexer:        verum_lexer v0.1.0
  Parser:       verum_parser + verum_fast_parser v0.1.0
  Type Checker: verum_types v0.1.0
  Kernel:       verum_kernel v0.1.0   (LCF-style trusted checker)
  SMT Solver:   solver-adapter pool (via verum_smt capability router)
  CBGR Runtime: verum_cbgr v0.1.0

Usage:
  Project commands: verum build, verum run, verum test
  Single file commands: verum run <file.vr>, verum check <file.vr>
  Verification: verum verify, verum audit --framework-axioms
  For help: verum --help
```

Команди `verum info --features` і `verum info --llvm` звужують вивід лише
до одного зрізу, якщо це потрібно.

### Перевірка стану встановлення {#check-installation-health}

```bash
verum doctor
```

Ця команда перевіряє версію компілятора, каталог користувача, кеші,
сховище вмісту, граматику дозволів і файл блокування проєкту (lockfile),
якщо він наявний. Використовуйте `verum doctor --json` для
машинозчитуваного звіту. Див.
[Діагностика стану CLI](/uk/docs/tooling/cli#health-diagnostics-verum-doctor).

### Діагностика стеку верифікації {#diagnose-the-verification-stack}

Використовуйте **`verum smt-info`** для діагностики розв’язувача:

```bash
verum smt-info
```

Команда повідомляє про доступність SMT-розв’язувача, резервну
маршрутизацію та поточну по-модульну конфігурацію тайм-аутів. Якщо
валідація уточнень або зобов’язання `@verify(formal)` поводяться
неправильно, починайте звідси.

## Автодоповнення оболонки {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — установіть один раз у будь-який каталог зі змінної $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` приймає будь-яку з оболонок: `bash`, `zsh`, `fish`,
`powershell` та `elvish`. Запустіть `verum completions --help`, щоб
перевірити варіанти, які підтримує ваш установлений бінарний файл.

## Крос-компіляція програм на Verum {#cross-compiling-verum-programs}

Компілятор приймає прапор `--target <triple>` у команді `verum build`,
який передає трійку безпосередньо до генератора коду LLVM:

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

Сьогодні **немає команд `verum target list`** / **`verum target add`** /
**`verum sdk install`**. На практиці це означає таке:

- Рядок трійки не перевіряється CLI — ви отримаєте помилки від LLVM, якщо
  передасте трійку, невідому бекенду.
- Фінальне компонування вимагає платформних інструментів (`ld`, `lld` або
  компонувальника платформи) і будь-яких SDK/sysroot, потрібних цій цілі.
  `verum` їх не постачає; установіть їх через системний менеджер пакетів
  або стандартне налаштування крос-компіляції.
- Для embedded / WASM задайте `[cross_compile]` та `[llvm]` у вашому
  `verum.toml` (див. нижче), щоб зафіксувати цільовий CPU та його можливості.

## Маніфест проєкту (`verum.toml`) {#project-manifest-verum-toml}

Проєкти використовують маніфест `verum.toml` (також приймається варіант із
великої літери `Verum.toml` на чутливих до регістру файлових системах).
Секція верхнього рівня — `[cog]`, а не `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# приклад: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | fast | complexity_typed | formal | proof | thorough | reliable | certified | coherent_static | coherent_runtime | coherent | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # опційно — перевизначає хост
target_cpu     = "native"
target_features = []

[build]
# параметри часу збирання
```

Інші наявні секції: `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, `[debug]`. Обов’язково вказувати лише ті поля, які ви
перевизначаєте; типові значення вбудовані.

Фіксація конкретної версії `verum` усередині маніфесту поки не реалізована —
фіксуйте бінарний файл на рівні встановлення.

## Інтеграція з IDE {#ide-integration}

### VS Code {#vs-code}

Установіть розширення **Verum Language Support**:

```
ext install verum-lang.verum
```

Розширення автоматично знаходить `verum` у `$PATH` і запускає `verum lsp`
для будь-якого файлу `.vr`. Див. **[Розширення для VS Code](/uk/docs/tooling/vscode-extension)**,
щоб переглянути повний список можливостей, команд, налаштувань і порад з
усунення несправностей.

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

## Видалення {#uninstall}

Видаліть компілятор тим самим способом, яким ви його встановлювали:

```bash
# Установлено через cargo install:
cargo uninstall verum_cli

# Скопійовано в /usr/local/bin:
sudo rm /usr/local/bin/verum
```

Каталог користувача `~/.verum/` залишається після видалення компілятора.
Він може містити налаштування, ключі підпису, статистику верифікації, кеші
(зокрема скомпільовані виконувані файли скриптів) та опційні SDK вихідних
кодів стандартної бібліотеки, установлені за допомогою `verum stdlib install`.
Збережіть потрібні налаштування чи ключі перед видаленням цього каталогу.
Вихідні файли проєктів зберігаються у власних каталогах.

## Усунення несправностей {#troubleshooting}

### `404: Not Found` за URL релізного архіву {#404-not-found-on-the-release-archive-url}

Якщо **версіонований** URL (`.../releases/download/v0.1.0/...`) повертає 404,
такого тегу ще не існує — жодного релізу `v*` іще не випущено. Натомість
скористайтеся **[dev-збіркою](#dev-builds-rolling-release)** або
**[збиранням із вихідного коду](#build-from-source)**.

Якщо **dev** URL (`.../releases/download/dev/verum-dev-<triple>...`) повертає
404, перевірте, чи трійка в назві файлу точно відповідає вашій платформі
(наприклад, `x86_64-unknown-linux-gnu`, а не `linux-x86_64`) — назви
артефактів використовують повні цільові трійки LLVM. Експериментальний
артефакт `aarch64-pc-windows-msvc` також може бути відсутній у день, коли
відповідна гілка збирання зазнала невдачі; у такому разі зберіть із
вихідного коду.

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Файл `rust-toolchain.toml` у репозиторії фіксує канал nightly, і `rustup`
спробує завантажити його під час першого збирання. Якщо завантаження
зазнає невдачі:

* Переконайтеся, що `rustup` установлено (`rustup --version`).
* Переконайтеся, що `rustup` має доступ до `https://static.rust-lang.org`
  (перешкоди проксі / корпоративного брандмауера).
* Спробуйте ручне встановлення: `rustup toolchain install nightly`.

### Нативне збирання переривається посередині {#native-build-fails-partway-through}

Перший запуск `cargo build` автоматично виконує вбудоване збирання LLVM.
Якщо воно зазнає невдачі, це зазвичай свідчить про відсутню передумову, а
не про помилку у Verum. Поширені збої та що слід установити:

* `cmake: command not found` — установіть CMake (3.20+) за рецептом для
  вашої платформи з кроку 1.
* `ninja: command not found` — установіть Ninja (або використовуйте
  `gmake` / `make`; CMake відкотиться на них).
* `c++: command not found` / `error: invalid C++ compiler` — установіть
  платформний інструментарій C++ (`build-essential` у Debian-подібних
  системах, `xcode-select --install` у macOS, `mingw-w64-x86_64-gcc` з
  MSYS2 у Windows).
* `No space left on device` — збиранню LLVM потрібно ~50 ГБ тимчасового
  місця на диску; очистьте `target/` та `llvm/build/` і звільніть простір.
* Збирання гине під час компонування через OOM killer — задайте
  `CMAKE_BUILD_PARALLEL_LEVEL=2` (або менше) перед `cargo build`, щоб
  обмежити споживання пам’яті на паралельному етапі компонування.

Якщо LLVM завершив установлення, але збирання досі скаржиться:

```bash
ls llvm/install/bin/llvm-config   # має існувати
```

Відсутність `llvm-config` після автозбирання означає, що скрипт завершився
достроково. Перегляньте `llvm/build.log`, щоб з’ясувати причину, і
перезапустіть `cargo build`, щойно виправите її; збирання продовжиться з
місця зупинки.

### Направлення збирання на попередньо зібраний LLVM {#pointing-the-build-at-a-prebuilt-llvm}

Якщо ви вже маєте сумісне з Verum дерево LLVM 21 (що відповідає
конфігурації проєкту / цілей / `MinSizeRel` у `llvm/llvm.toml`), пропустіть
автозбирання, експортувавши `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Каталог повинен містити `bin/llvm-config`; збирання перевіряє мажорну
версію на старті та відхиляє все, що старіше за 21.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Ця помилка вказує на залежність завантаженого хостового виконуваного файлу.
Перевірте цей конкретний артефакт командами `readelf --version-info` та
`readelf -d`; єдиної універсальної мінімальної версії glibc для всіх
ковзних збірок не встановлено. Використайте сумісну хостову збірку або
[зберіть із вихідного коду](#build-from-source) вашим системним
інструментарієм. Поточна матриця релізів містить трійки GNU/Linux без
окремого артефакту musl. Залежність хостового CLI від libc дозволена;
версії її символів мають відповідати заявленому базовому рівню ОС. Це
відокремлено від [суворої вимоги без libc для згенерованих AOT-програм](/uk/docs/architecture/no-libc-architecture).

### macOS: "cannot be opened because the developer cannot be verified" {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

(Коли постачатимуться готові архіви.) Gatekeeper блокує завантажений
бінарний файл. Зніміть атрибут карантину:

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

Бінарного файлу немає в `$PATH`. Або перевстановіть його в `/usr/local/bin`
(який є в типовому `$PATH` і в Linux, і в macOS), або додайте використаний
вами каталог:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### Вичерпання часу очікування SMT-верифікації {#smt-verification-times-out}

Збільште тайм-аут на одне зобов’язання у вашому маніфесті:

```toml
[verify]
solver_timeout_ms = 10000
```

або для окремої функції:

```verum
@verify(formal, timeout_ms = 10000)
fn hard_to_prove() { ... }
```

### Корпоративний проксі блокує завантаження {#corporate-proxy-blocks-the-download}

`curl` поважає змінні `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Те саме стосується `cargo` / `rustup` — обидва враховують стандартну
змінну середовища `HTTPS_PROXY` під час завантаження крейтів та
інструментаріїв.

## Наступні кроки {#next-steps}

- **[Привіт, світе](/uk/docs/getting-started/hello-world)** — напишіть та
  запустіть свою першу програму.
- **[Ментальна модель і Розеттський камінь](/uk/docs/getting-started/mental-model)** —
  порівняльна таблиця синтаксису з Rust, TypeScript, Go та C++ і
  п’ять ключових парадигмальних зсувів.
- **[Огляд мови](/uk/docs/getting-started/tour)** — основні можливості в
  контексті.
- **[Структура проєкту](/uk/docs/getting-started/project-structure)** —
  `verum.toml`, модулі, пакети cog, компонування робочого простору.
- **[Довідник CLI](/uk/docs/reference/cli-commands)** — кожна реальна
  підкоманда та прапор.
