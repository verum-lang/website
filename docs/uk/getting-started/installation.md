---
sidebar_position: 1
title: Установлення
description: "Як дізнатися, чи доступна стабільна версія Verum, встановити збірку dev для Linux, macOS або Windows і зібрати Verum із вихідного коду."
locale: "uk"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/uk/docs/getting-started/installation"
---

# Установлення {#installation}

Verum постачається як **єдиний бінарний файл** — `verum` — що містить
компілятор, інтерпретатор байткоду, AOT-бекенд LLVM, сервер LSP, Studio,
форматувальник і систему запуску тестів.

## Стабільна версія {#stable-downloads}

Перевірених архівів стабільної версії на цій сторінці поки немає. Можна встановити [збірку dev](#quick-install-30-seconds) або [зібрати Verum із вихідного коду](#build-from-source).

## Завантаження збірки для розробки {#quick-install-30-seconds}

Відкрийте [випуск dev](https://github.com/verum-lang/verum/releases/tag/dev). За [таблицею платформ](#supported-platforms) виберіть архів для комп’ютера, на якому запускатимете Verum. Завантажте архів і однойменний файл із суфіксом `.sha256` до порожньої папки. Збережіть початкові імена файлів.

Перейдіть до перевірки для [Linux](#linux-x8664), [macOS](#macos-apple-silicon) або [Windows](#windows-x64). Ті самі команди підходять для [стабільних версій](#stable-downloads).

Збірка `dev` запускається щодня о 06:00 UTC за розкладом або вручну. Якщо збірка для певної платформи завершилася помилкою, її архіву може не бути. Файли під цим тегом змінюються. Для відтворюваного встановлення виберіть [конкретну версію](#versioned-releases-once-tagged).

:::tip{title="Перевірте встановлення за 30 секунд"}
Щойно `verum` розпаковано або зібрано, виконайте ці три команди, щоб переконатися, що інструментарій, вбудований SMT-розв'язувач та інтерпретатор готові до роботи:

```bash
verum --version              # confirm the active binary version
verum doctor                 # check toolchain, stdlib archive, and environment health
verum run --interp hello.vr  # execute a minimal script (see Hello World)
```

Використовуйте `verum doctor --strict` у CI, щоб завершуватися з помилкою на попередженнях, або `verum doctor --json` для машиночитного виводу.
:::

## Підтримувані платформи {#supported-platforms}

У Linux виконайте `uname -m`. Для x64 виберіть `x86_64`, для ARM64 — `aarch64`. У macOS перегляньте модель чипа чи процесора в меню **«Про цей Mac»**. У Windows перегляньте «Тип системи» у розділі **Параметри → Система → Про систему**. Підтримка Windows ARM64 експериментальна.

| Платформа | Цільова трійка | Dev-збірка |
|-----------|----------------|------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Щоденно |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Щоденно |
| macOS Apple Silicon | `aarch64-apple-darwin` | Щоденно |
| macOS Intel | `x86_64-apple-darwin` | Щоденно |
| Windows x64 | `x86_64-pc-windows-msvc` | Щоденно |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Експериментально |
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
| Embedded / bare-metal | Без середовища виконання ОС | Визначається платою (директива `ENTRY` у скрипті компонувальника або `[linker].entry_point`) |
| WASM-WASI | Імпорти хоста WASI | `_start` |

`NoLibcConfig` описує нативну конфігурацію компонувальника, але деякі
виклики компонування через драйвер компілятора досі можуть використовувати
типові бібліотеки, а термінальні шляхи зберігають платформозалежну роботу з
міграції. Звичайне форматування чисел використовує власний
форматувальник і спільний засіб запису з урахуванням цільової платформи;
точкові перевірки згенерованого коду не сертифікують кожен шлях виконання
чи кожен опублікований бінарний файл. Отже, вибір AOT або `--static-link`
не доводить відповідності вимогам без libc. Перевіряйте фактичний результат
за допомогою [процедури верифікації](/uk/docs/architecture/no-libc-architecture#5-verification-procedure).
Твердження про статичний ELF вимагає перевірки отриманого ELF, а не
екстраполяції з цільової трійки чи успішної компіляції.

## Перевірка й розпакування архіву {#dev-builds-rolling-release}

Відкрийте термінал у папці з обома файлами. Виконайте команди для своєї системи. Вони перевірять SHA-256 та ім’я архіву, розпакують його в нову папку `verum-bin` і запустять файл безпосередньо з неї. Так ви випадково не перевірите старішу копію з `PATH`.

Якщо контрольна сума не збігається, зупиніться. Знову завантажте обидва файли з одного випуску. Збіг суми підтверджує цілісність архіву. Сам по собі він не дає змоги встановити особу видавця.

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

### Налаштування PATH та оновлення {#staying-current}

Для стабільного випуску `--version` виводить версію без початкової `v` із тега, наприклад `verum X.Y.Z`. Щоб викликати `verum` з будь-якої папки, додайте повний шлях до `verum-bin` у `PATH` і відкрийте новий термінал.

У Linux і macOS виконайте `command -v verum`, у PowerShell — `Get-Command verum -All`. Якщо першою вказано іншу копію, змініть порядок каталогів у `PATH` і знову виконайте `verum --version`.

Для оновлення повторіть перевірку в новій папці. Змініть `PATH`, коли переконаєтеся, що нова версія запускається.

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
  можливостей (`default = ["runtime", "embedded-aot", "embedded-studio"]`, де
  `runtime` вмикає `parallel-compilation`, `incremental`, `profiling`,
  `verification`, `distributed-cache`, `redis-cache` та `ipfs`).

Кожна видима користувачеві можливість — включно зі вбудованим рушієм SMT
(`verum_smt`), вбудованою AOT-кодогенерацією LLVM (`embedded-aot`) та вбудованою
Verum Studio (`embedded-studio`) — УВІМКНЕНА за замовчуванням. Пропуск
`embedded-aot` або `embedded-studio` збирає CLI без вбудованої AOT-компіляції
чи Studio, що вимагатиме супутніх бінарних файлів `verum-aot` / `verum-studio`,
якщо ці можливості вам досі потрібні.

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

Перевірте, що `verum info --all` виводить версію скомпонованого LLVM 23.1.8 та
зведення компонентів.

### Користувацькі збірки з функціями Cargo {#custom-cargo-feature-builds}

`verum_cli` визначає `default = ["runtime", "embedded-aot", "embedded-studio"]`,
де `runtime` вмикає `parallel-compilation`, `incremental`, `profiling`,
`verification`, `distributed-cache`, `redis-cache` та `ipfs`. Рушій формальної
верифікації (`verum_smt`) є безумовною залежністю `verum_cli`, тоді як
AOT-кодогенерація LLVM (`verum_codegen`, `verum_llvm`, `verum_llvm_sys`,
`verum_compiler/aot`) є опційною за прапорцем `embedded-aot`, а Verum Studio
(`verum_workbench`) — за прапорцем `embedded-studio`. Пропуск `embedded-aot`
або `embedded-studio` збирає CLI без вбудованої AOT-компіляції чи Studio
(що вимагатиме супутніх бінарних файлів `verum-aot` / `verum-studio`, якщо ви
користуєтеся цими робочими процесами).

Щоб виключити опційні функції розподіленого кешу, Redis та IPFS, зберігши
вбудовану AOT-кодогенерацію та Studio, передайте `--no-default-features` і
увімкніть саме потрібні можливості:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Приберіть `embedded-aot`, якщо вам навмисно потрібен хостовий CLI лише з
інтерпретатором без LLVM, або залиште `embedded-aot` і вкажіть `VERUM_LLVM_DIR`
на попередньо зібрану інсталяцію LLVM 23.1.8, щоб пропустити внутрішнє збирання LLVM.

## Як вибрати випуск {#versioned-releases-once-tagged}

Відкрийте [випуски Verum](https://github.com/verum-lang/verum/releases) і виберіть фіксовану версію формату `vX.Y.Z`. Суфікс на зразок `-rc.1` позначає попередній випуск. Збірка `dev` змінюється з часом. Щоб відтворити встановлення, збережіть точний тег, ідентифікатор платформи й контрольну суму архіву.

Якщо у випуску є `downloads.json`, перевірте, що `channel` має значення `stable`, а `tag` збігається з вибраною версією. У списку `downloads` знайдіть свою ОС та архітектуру процесора. Позначка `experimental: true` означає, що підтримка платформи залишається експериментальною і в стабільному випуску.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Завантажте файл з іменем із `filename`. Перед розпакуванням звірте його SHA-256 з полем `sha256` або файлом `SHA256SUMS`. Поле `stdlib_sha256` стосується стандартної бібліотеки у виконуваному файлі. Звіт `<filename>.stdlib.json` містить результати перевірки архіву, запуску скрипту й діагностики помилки у зміненому скрипті.

## Перевірка встановлення {#verify-the-install}

Звірте версію з `PATH` із тією, яку перевірили після розпакування. Команда `verum info --all` показує компоненти компілятора, його можливості й версію підключеної LLVM. Для короткого звіту використовуйте `verum info --features` або `verum info --llvm`.

```bash
verum --version
verum info --all
```

### Перевірка стану встановлення {#check-installation-health}

Запустіть `verum doctor` із каталогу проєкту. Команда перевіряє встановлення, кеші, сховище вмісту й синтаксис дозволів. Вона шукає `verum.lock` лише в поточному каталозі. Якщо файлу немає, для `project_lockfile` буде статус `pass` із поясненням, що перевірку пропущено.

```bash
verum doctor
verum doctor --json --strict
```

У CI розбирайте кожен рядок як окремий об’єкт JSON. Кожна перевірка має поля `id`, `status` і `summary`, іноді додається `hint`. За наявності попередження, наприклад про неможливість прочитати `verum.lock`, код завершення за замовчуванням дорівнює `0`, а з `--strict` — `1`. Помилка перевірки в обох режимах повертає `2`.

[Діагностика стану CLI](/uk/docs/tooling/cli#health-diagnostics-verum-doctor)

### Діагностика стеку верифікації {#diagnose-the-verification-stack}

Команда `verum smt-info` показує доступні рушії, їхні можливості та стратегії. `verum smt-info --json` повертає один об’єкт JSON. Якщо потрібна функція недоступна, почніть із полів `engines` і `capabilities`. Команда не перевіряє доведення проєкту й не показує його налаштувань тайм-аутів.

```bash
verum smt-info
verum smt-info --json
```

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

У проєкті `--target`, `--target-cpu` і `--target-features` окремо перевизначають відповідні поля `[llvm]`. Секція `[cross_compile]` не задає цільову платформу, sysroot або компонувальник.

Прапорець `--emit-obj` дає змогу дослідити переміщуваний об’єктний файл до компонування. У прикладі для WASI збирання завершується створенням об’єкта. Для запуску модуля потрібне окреме компонування з відповідним стартовим кодом.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

Для статичного ELF без ОС потрібні скрипт компонування й стартовий об’єктний файл плати. Див. розділ [Крос-компіляція](/uk/docs/tooling/build-system#cross-compilation).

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

Інші активні секції: `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (зокрема `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` та `[debug]`. Обов’язково вказувати лише ті поля, які ви
перевизначаєте; типові значення вбудовані.

Парсер маніфесту також приймає `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]` та перспективні ключі в `[build]` (`target`,
`opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), які наразі
інертні в кодогенерації — для активного керування оптимізацією, ціллю та LTO
використовуйте `[profile.*]`, `[llvm].target_triple` (або прапорець CLI
`--target`) і `[linker].lto`. У межах `[build]` параметри `strict_codegen`
та `windows_subsystem` активно підключені до конвеєра збирання.

Фіксація конкретної версії інструментарію `verum` усередині `verum.toml`
не підтримується — фіксуйте бінарний файл на рівні встановлення.

## Інтеграція з IDE {#ide-integration}

### VS Code {#vs-code}

Установіть [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) з Marketplace або виконайте команду в терміналі. Потрібна версія VS Code 1.150 або новіша.

```bash
code --install-extension MaximSereda.verum-vscode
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

Якщо ви розпакували архів, вилучіть шлях до `verum-bin` із `PATH`. Перш ніж видалити папку, переконайтеся, що в ній залишились лише файли з архіву. Для встановлення через Cargo виконайте `cargo uninstall verum_cli`. Якщо скопіювали файл вручну, перевірте його шлях і видаліть лише цю копію.

Каталог користувача `~/.verum/` залишається після видалення компілятора.
Він може містити налаштування, ключі підпису, статистику верифікації, кеші
(зокрема скомпільовані виконувані файли скриптів) та опційні SDK вихідних
кодів стандартної бібліотеки, установлені за допомогою `verum stdlib install`.
Збережіть потрібні налаштування чи ключі перед видаленням цього каталогу.
Вихідні файли проєктів зберігаються у власних каталогах.

## Усунення несправностей {#troubleshooting}

### `404: Not Found` за URL релізного архіву {#404-not-found-on-the-release-archive-url}

Звірте тег та повне ім’я файлу на [сторінці випусків](https://github.com/verum-lang/verum/releases). Навіть для наявного тега потрібного архіву може не бути. Якщо немає збірки для вашої платформи, [зіберіть Verum з вихідного коду](#build-from-source).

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

Якщо ви вже маєте сумісне з Verum дерево LLVM 23.1.8 (що відповідає
конфігурації проєкту / цілей / `MinSizeRel` у `llvm/llvm.toml`), пропустіть
автозбирання, експортувавши `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Укажіть у `VERUM_LLVM_DIR` абсолютний шлях до встановленого SDK. Переконайтеся, що команда `bin/llvm-config --version` із цього каталогу виводить саме `23.1.8`. Заголовки, статичні бібліотеки й інструменти мають бути з одного випуску. Для обробки біт-коду зовнішніми інструментами можна вказати у `VERUM_LLVM_BIN_DIR` окремий каталог із `llvm-link`, `opt` і `llc` тієї самої версії.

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

Залиште Gatekeeper увімкненим. Якщо macOS не може перевірити розробника, ознайомтеся з [рекомендаціями Apple](https://support.apple.com/en-us/102445). Якщо ви не впевнені у походженні файлу, не запускайте його й [зіберіть Verum із вихідного коду](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Перевірте локальний файл командою `./verum-bin/verum --version` або `.\verum-bin\verum.exe --version` у PowerShell. Якщо вона спрацювала, перевірте [налаштування PATH](#staying-current).

### Вичерпання часу очікування SMT-верифікації {#smt-verification-times-out}

Збільште тайм-аут на одне зобов’язання у вашому маніфесті:

```toml
[verify]
solver_timeout_ms = 10000
```

передайте більший таймаут CLI у секундах (`verum verify --timeout 180`,
за замовчуванням `120` с) або анотуйте окрему функцію параметром `timeout`
(у мілісекундах):

```verum
@verify(formal, timeout = 10000)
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
