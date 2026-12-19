---
sidebar_position: 1
title: Установлення
description: Установлення Verum — завантажте щоденну попередньо зібрану dev-збірку для Linux, macOS або Windows чи зберіть із вихідного коду.
locale: "uk"
canonicalId: "getting-started/installation"
canonicalSha256: "1058f77556469e78"
slug: "/uk/docs/getting-started/installation"
---

# Установлення {#installation}

Verum постачається як **єдиний бінарний файл** — `verum` — що містить
компілятор, інтерпретатор, LSP-сервер, Studio, форматувальник та запускач
тестів. Архіви випусків пакують цей виконуваний файл. Поточні збірки все
ще можуть потребувати системних або сторонніх спільних бібліотек; див.
[стан залежностей](#what-the-verum-binary-itself-links-against) нижче.

Є два способи отримати його:

- **[Dev-збірки](#dev-builds-rolling-release)** — попередньо зібрані бінарні
  файли для всіх шести підтримуваних платформ, які автоматично перезбираються
  **щодня** та публікуються в ковзний реліз `dev`. Це найшвидший спосіб
  спробувати Verum: без установлення інструментарію, без компіляції.
- **[Збирання з вихідного коду](#build-from-source)** — скомпілюйте
  інструментарій самостійно. Потрібно для платформ поза матрицею попередньо
  зібраних бінарних файлів або коли ви хочете працювати над самим компілятором.

:::info{title="Попередній випуск, але збирається щодня"}

Verum ще не позначав тегом версіонований випуск `0.1.0` — мова досі
перебуває в активній розробці. Натомість задача неперервної інтеграції
публікує **ковзний реліз `dev`**: уся матриця платформ перезбирається за
щоденним розкладом, а єдиний тег
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev) примусово
пересувається на щойно зібраний коміт, тож його артефакти завжди
відображають один зі свіжих комітів гілки `main`. Це найсвіжіші збірки —
очікуйте швидких змін між днями. Див. **[Dev-збірки](#dev-builds-rolling-release)**
нижче.

Версіоновані архіви (`verum-v0.1.0-<triple>.tar.gz`) постачатимуться з
[робочого процесу випуску](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml),
коли з'явиться перший тег `v*`; розділ
[Версіоновані випуски](#versioned-releases-once-tagged) зберігається як
орієнтир на майбутнє для цього сценарію.
:::

## Підтримувані платформи {#supported-platforms}

Ковзний реліз `dev` щодня збирає **шість** цільових трійок (target triples).
П'ять із них не є експериментальними; Windows для ARM збирається за
можливості (best-effort) і в окремі дні може бути відсутньою серед артефактів.

| Платформа | Цільова трійка | Dev-збірка |
|-----------|----------------|------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ щодня |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ щодня |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ щодня |
| macOS Intel | `x86_64-apple-darwin` | ✅ щодня |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ щодня |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ експериментальна |
| Linux musl / інше | — | Збирання з вихідного коду |

Усе, що виходить за межі цієї матриці, потребує [збирання з вихідного коду](#build-from-source).

### Із чим компонується сам бінарний файл `verum` {#what-the-verum-binary-itself-links-against}

**Хостовий CLI `verum` та його інтерпретатор можуть використовувати libc і
базові системні бібліотеки.** Вимога розгортання полягає в тому, щоб
завантажений інструмент працював на чистій інсталяції задокументованої
підтримуваної цільової ОС без окремо встановлених сторонніх бібліотек.
Суворий контракт без libc (no-libc) стосується
[згенерованих AOT-програм](#what-programs-compiled-by-verum-build-link-against).

Багаторазовий [робочий процес збирання бінарних файлів](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
використовує звичайні хостові цілі Rust GNU/Linux та MSVC/Windows. Він не
встановлює універсальної мінімальної версії glibc і не доводить переносимості
на чисту систему. Залежності слід перевіряти безпосередньо на конкретному артефакті:

| Платформа | Перевірка сумісності CLI |
|-----------|--------------------------|
| Linux | Порівняйте ELF-інтерпретатор, бібліотеки `NEEDED` та версії символів (`readelf -l`, `readelf -d`, `readelf --version-info`) із базовим рівнем підтримуваного дистрибутива. |
| macOS | Перевірте імпорти `otool -L` та ціль розгортання (deployment target). Системні бібліотеки можна використовувати; зовнішні шляхи Homebrew не повинні бути потрібними на чистій інсталяції. |
| Windows | Перевірте імпорти PE (`dumpbin /imports`) на відповідність підтримуваному базовому рівню Windows. Використання CRT дозволено для CLI, але наявність кожного імпортованого компонента часу виконання має бути перевірена. |

Висновки щодо залежностей конкретного випуску належать до
[звіту інспектування артефактів](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
який ідентифікує перевірені завантаження. Ковзні артефакти можуть змінюватися;
перевіряйте саме той бінарний файл, який плануєте поширювати. Сам факт
пакування виконуваного файлу не доводить сумісності з чистою ОС.

Абсолютні імпорти Homebrew порушують вимогу чистої macOS. У Linux порівнюйте
потрібні версії символів glibc та інших спільних бібліотек із цільовим
дистрибутивом. У Windows перевіряйте наявність CRT на підтримуваному базовому
рівні; потреба в окремому встановленні пакета розповсюдження (redistributable)
порушує вимогу розгортання.

Збирання з вихідного коду потребує хостових інструментів, перелічених
[нижче](#build-from-source); ці інструменти збирання не є вимогою часу
виконання для кінцевого користувача.
[Сторінка архітектури](/uk/docs/architecture/no-libc-architecture) розмежовує
перевірки сумісності CLI та суворі перевірки згенерованого AOT-коду.

Бекенд SMT вбудовано в бінарний файл і маршрутизується через профілі
можливостей ([Маршрутизація SMT](/uk/docs/verification/smt-routing)); для
типових сценаріїв окреме встановлення розв'язувача не потрібне. Установіть
обрані зовнішні доведчики (provers), якщо запускаєте
`verum audit --external-prover-replay`. Типовим набором є Lean 4,
Coq / Rocq та Isabelle/HOL. [Верифікація зовнішніми доведчиками](/uk/docs/architecture/external-prover-verification)

### Із чим компонуються програми, зібрані через `verum build` {#what-programs-compiled-by-verum-build-link-against}

Згенеровані AOT-програми повинні дотримуватися таких суворих меж середовища виконання:

| Ціль | Необхідна межа середовища виконання | Точка входу |
|------|--------------------------------------|-------------|
| Linux | Прямі системні виклики ядра, без libc | `_start` |
| macOS | `libSystem.B.dylib`; явно використані GPU-фреймворки додають залежності | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, без MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Прямі системні виклики ядра, без libc | `_start` |
| Embedded / bare-metal | Без середовища виконання ОС | `Reset_Handler` |
| WASM-WASI | Імпорти хоста WASI | `_start` |

`NoLibcConfig` описує конфігурацію нативного компонувальника, але окремі
виклики драйвера компілятора все ще можуть використовувати типові бібліотеки,
а в кінцевих шляхах зберігається робота з перенесення для конкретних цілей.
Звичайний числовий вивід тепер використовує власний форматувальник і спільний
записувач, обізнаний із цільовою платформою; точкові перевірки згенерованого
коду не сертифікують кожен шлях виконання або опублікований бінарний файл.
Отже, вибір AOT або `--static-link` не доводить відповідності вимозі без libc
(no-libc). Перевіряйте фактичний результат за допомогою
[процедури верифікації](/uk/docs/architecture/no-libc-architecture#5-verification-procedure).
Твердження про статичний ELF вимагає інспектування отриманого ELF-файлу, а не
екстраполяції з цільової трійки чи успішної компіляції.

## Dev-збірки (ковзний реліз) {#dev-builds-rolling-release}

Найшвидший спосіб запустити Verum сьогодні: завантажити попередньо зібраний
бінарний файл із ковзного релізу
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev). Вам не потрібно
компілювати LLVM або Verum, щоб користуватися завантаженим артефактом, проте
його [вимоги до спільних бібліотек](#what-the-verum-binary-itself-links-against)
усе одно діють.

**Як працює реліз `dev`.** Завдання GitHub Actions перезбирає всю матрицю із
шести цільових трійок **раз на день (06:00 UTC)** — і на вимогу після важливого
виправлення — а потім примусово пересуває єдиний тег `dev` на зібраний коміт
і замінює всі артефакти. Отже, реліз завжди містить бінарні файли рівно одного
свіжого коміту з `main`, що оновлюються щодня. Нові об'єкти релізів не
накопичуються, доки мова перебуває до версії `0.1.0`.

:::caution{title="Це знімки розробки"}
Бінарні файли `dev` відстежують верхівку `main` і можуть змінювати поведінку
день у день. Вони чудово підходять для ознайомлення з мовою та стеження за її
прогресом, але зафіксуйте збірку з вихідного коду, якщо вам потрібна стабільна
точка відліку для проєкту. Гарантій зворотної сумісності між dev-збірками поки
немає.
:::

Кожен запуск публікує для кожної трійки архів `verum-dev-<triple>.tar.gz`
(Linux / macOS) або `verum-dev-<triple>.zip` (Windows), а також відповідний
`.sha256`. Бінарний файл усередині — це інструментарій `verum`,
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
# Gatekeeper поміщає завантажені бінарні файли в карантин; очистьте xattr:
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
# Перевірте (порівняйте два хеші):
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# Додайте $env:USERPROFILE\verum до PATH, а потім:
verum --version
```

Windows для ARM (`aarch64-pc-windows-msvc`) збирається за можливості і в деякі
дні може бути відсутньою — у такому разі скористайтеся збиранням із вихідного
коду (через WSL2).

### Підтримання актуальності {#staying-current}

Команди `verum upgrade` немає. Щоб оновитися до найновішої dev-збірки,
завантажте архів для вашої платформи повторно та замініть бінарний файл на
місці — наведені вище URL `dev` завжди ведуть на найсвіжішу щоденну збірку.
Процеси, що вже виконуються, утримуватимуть старий inode відкритим до перезапуску.

## Збирання з вихідного коду {#build-from-source}

Цей шлях компілює інструментарій самостійно. Використовуйте його для платформ
поза [матрицею попередньо зібраних файлів](#supported-platforms), для стабільної
зафіксованої версії або для розробки самого компілятора. Компілятор Verum
написано мовою хоста з використанням нестабільних можливостей, які потребують
інструментарію **nightly**. Після встановлення передумов хоста, наведених нижче,
`cargo build` керує збиранням компілятора та підготовкою LLVM. Така автоматизація
збирання не означає, що отриманий виконуваний файл не має залежностей від
спільних бібліотек.

### 1. Установлення передумов {#1-install-prerequisites}

Для збирання Verum потрібні лише інструментарій Rust та стандартні засоби
збирання C/C++ — `cargo build` підтягне решту (включно зі збиранням LLVM із
вихідного коду) автоматично під час першого запуску.

| Інструмент | Версія | Примітки |
|------------|--------|----------|
| **Rust nightly** | Точний канал, зафіксований у [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` зчитує файл інструментарію й автоматично завантажує потрібний nightly під час першого збирання. |
| **Компілятор C++** | clang 12+, gcc 9+ або MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | рекомендовано (Make також працює) | Суттєво прискорює збирання. |
| **Git** | 2.30+ | Використовується для отримання підмодулів та автоматичного клонування нативних залежностей. |
| **Диск** | ~50 ГБ вільного місця | Більшість — тимчасовий стан збирання; підсумкове дерево займає близько ~3 ГБ. |
| **ОЗП** | рекомендовано 16 ГБ | На піку етап компонування потребує ~12–14 ГБ. |

#### Установлення за платформами {#per-platform-install}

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

Apple Command Line Tools надають `clang`, `make`, `ar` тощо; Homebrew постачає
решту. `git` і `curl` уже входять до складу macOS.

**Windows:**

Нативні збирання MSVC не підтримуються вбудованими в репозиторій нативними
скриптами збирання. Використовуйте **WSL2** з одним із наведених вище рецептів
для Linux (рекомендовано) або **MSYS2 / Git-Bash** із такими пакунками:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Якщо ви хочете повністю уникнути внутрішнього збирання LLVM у Windows,
спрямуйте збирання на попередньо зібране дерево LLVM через змінну оточення
`VERUM_LLVM_DIR` (див. [усунення несправностей](#troubleshooting)).

#### Установлення rustup + nightly {#install-rustup-nightly}

Якщо у вас ще немає `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Щойно `rustup` установлено, `cargo` зчитує `rust-toolchain.toml` із кореня
репозиторію та автоматично завантажує потрібний канал nightly під час
першого збирання — жодного ручного кроку `rustup default nightly` не
потрібно. Файл інструментарію також фіксує потрібні компоненти (`rustfmt`,
`clippy`, `rust-src`, `rust-analyzer`), тож інтеграція з редактором працює
без додаткового налаштування.

### 2. Клонування з підмодулями {#2-clone-with-submodules}

Репозиторій містить вбудовані вихідні коди SMT-розв'язувачів та кілька інших
нативних залежностей як Git-підмодулі. Клонуйте з `--recursive`, щоб вони
завантажилися одразу:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Якщо ви вже клонували без `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Збирання та встановлення компілятора Verum {#3-build-install-the-verum-compiler}

Оберіть будь-який варіант — обидва дають той самий бінарний файл і
відрізняються лише тим, чи додасть його `cargo` до вашого `$PATH` замість вас.

**Варіант A — `cargo install` (рекомендовано):** поміщає бінарний файл
у `~/.cargo/bin` (який `rustup` уже додає до вашого `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` перезаписує попередню інсталяцію щойно зібраним бінарним файлом;
приберіть прапор, якщо це ваш перший запуск.

**Варіант B — `cargo build` + ручне встановлення:** зберігає бінарний файл
у `target/release/` і дає змогу скопіювати його куди завгодно.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Або варіант без sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # або ~/.zshrc
```

Обидва варіанти виконують ту саму наскрізну роботу під час першого запуску:

- вбудовані SMT-розв'язувачі компілюються й компонуються статично;
- нативна залежність LLVM збирається та встановлюється всередині дерева
  автоматично (~30–60 хв на 4-ядерній машині, повністю тихо, крім
  рядків `warning:` від cargo);
- кожен крейт робочого простору компілюється з повним типовим набором
  можливостей (`verification`, `parallel-compilation`, `incremental`,
  `profiling`, `distributed-cache`, `redis-cache`, `ipfs`).

Усі видимі для користувача можливості УВІМКНЕНО за замовчуванням — не
потрібно пам'ятати про прапор `--features verification`. Вимикайте окремі
можливості лише тоді, коли маєте конкретну причину постачати обмежений
бінарний файл (наприклад, `--no-default-features --features
parallel-compilation` для збирання без верифікації).

Очікуйте **10–25 хвилин** на сам робочий простір Rust поверх одноразового
збирання LLVM. Наступні збирання повторно використовують незмінені
залежності. Зміни в компіляторі чи стандартній бібліотеці можуть
перезбирати вбудований архів стандартної бібліотеки, тож інкрементальне
збирання все одно може тривати суттєвий час.

### 4. Перевірка {#4-verify}

```bash
verum --version
verum info --all
```

У виводі `verum info --all` ви маєте побачити версію `0.1.0` та рядок про
компонування з LLVM 21.x.

### Спрощені збірки (без вибраних можливостей) {#stripped-builds-omit-selected-features}

Типова збірка містить усі видимі користувачеві можливості. Якщо ви маєте
конкретну причину вимкнути одну з них (CI-контейнери без SMT-розв'язувачів,
вбудовані інструментарії тощо), передайте `--no-default-features` і знову
увімкніть лише потрібну підмножину:

```bash
# Збірка без верифікації — вимикає `verum verify` та перевірку
# уточнень. `verum run` / `check` / `test` / REPL усе одно працюють.
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM компонується завжди (бекенд кодогенерації не сховано за прапором
можливості); щоб повністю пропустити збирання LLVM, наразі потрібно вказати
попередньо зібраний LLVM через `VERUM_LLVM_DIR` або дочекатися тегів із
попередньо зібраними бінарними файлами.

## Версіоновані випуски (після створення тегу) {#versioned-releases-once-tagged}

Коли буде надіслано перший тег `v*`,
[робочий процес випуску](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)
опублікує звичайний (не попередній) GitHub-реліз зі згенерованими нотатками
та одним архівом на кожну цільову трійку, використовуючи ту саму матрицю із
шести платформ і те саме пакування, що й для dev-збірок — зміниться лише
рядок версії в назві:

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS, напр. verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

Кожен архів постачається з відповідним `.sha256`, а сам реліз додатково
містить зведений файл `SHA256SUMS`. Установлення ідентичне описаним вище
[крокам для dev-збірки](#dev-builds-rolling-release) — замініть URL `dev`
на версіонований URL (`.../releases/download/<tag>/verum-<tag>-<triple>...`).
Доки перший тег не з'явився, використовуйте dev-збірку або збирання з
вихідного коду; версіоновані URL повертають 404.

## Перевірка встановлення {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

Щоб отримати повні відомості про збирання, бекенд і можливості, виконайте
`verum info --all`:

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

`verum info --features` та `verum info --llvm` звужують вивід до одного
конкретного зрізу, якщо це потрібно.

### Перевірка стану інсталяції {#check-installation-health}

```bash
verum doctor
```

Ця команда перевіряє версію компілятора, каталог користувача, кеші,
сховище вмісту, граматику дозволів та lock-файл проєкту, якщо він присутній.
Використовуйте `verum doctor --json` для машиночитаного звіту. Див.
[Стан CLI та діагностика](/uk/docs/tooling/cli#health-diagnostics-verum-doctor).

### Діагностика стеку верифікації {#diagnose-the-verification-stack}

Використовуйте **`verum smt-info`** для діагностики розв'язувача:

```bash
verum smt-info
```

Команда повідомляє про доступність SMT-розв'язувачів, резервну маршрутизацію
та поточну по-модульну конфігурацію таймаутів. Якщо валідація уточнень або
зобов'язання `@verify(formal)` поводяться некоректно, починайте звідси.

## Автодоповнення оболонки {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — установіть один раз у будь-який каталог зі $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` приймає будь-який із варіантів: `bash`, `zsh`, `fish`,
`powershell` та `elvish`. Запустіть `verum completions --help`, щоб перевірити
варіанти, які підтримує встановлений у вас бінарний файл.

## Крос-компіляція програм Verum {#cross-compiling-verum-programs}

Компілятор приймає прапор `--target <triple>` у `verum build`, який передає
цільову трійку безпосередньо генератору коду LLVM:

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

Сьогодні **немає команд `verum target list`** / **`verum target add`** /
**`verum sdk install`**. На практиці це означає таке:

- Рядок трійки не валідується в CLI — ви отримаєте помилки від LLVM, якщо
  передасте трійку, невідому бекенду.
- Фінальне компонування потребує інструментарію платформи (`ld`, `lld` або
  системного компонувальника платформи) та будь-якого SDK/sysroot, потрібного
  цій цілі. `verum` їх не постачає; установіть їх через системний менеджер
  пакунків або звичайне налаштування для крос-компіляції.
- Для вбудованих систем / WASM задайте `[cross_compile]` і `[llvm]` у вашому
  `verum.toml` (див. нижче), щоб зафіксувати цільовий CPU і можливості.

## Маніфест проєкту (`verum.toml`) {#project-manifest-verum-toml}

Проєкти використовують маніфест `verum.toml` (написання з великої літери
`Verum.toml` також приймається на файлових системах, чутливих до регістру).
Секцією верхнього рівня є `[cog]`, а не `[verum]`:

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
default_strategy = "static"      # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # необов'язково — перевизначає хост
target_cpu     = "native"
target_features = []

[build]
# параметри часу збирання
```

Інші наявні секції: `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, `[debug]`. Достатньо вказати лише ті поля, які ви
перевизначаєте; типові значення вбудовані.

Фіксація конкретної версії `verum` усередині маніфесту ще не
реалізована — натомість фіксуйте бінарний файл на рівні встановлення.

## Інтеграція з IDE {#ide-integration}

### VS Code {#vs-code}

Установіть розширення **Verum Language Support**:

```
ext install verum-lang.verum
```

Розширення автоматично знаходить `verum` у `$PATH` і запускає `verum lsp`
для будь-якого файлу `.vr`. Див. **[Розширення для VS Code](/uk/docs/tooling/vscode-extension)**,
щоб дізнатися повний перелік можливостей, команд, налаштувань та порад з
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

# Скопійовано до /usr/local/bin:
sudo rm /usr/local/bin/verum
```

Після видалення компілятора каталог користувача `~/.verum/` залишається.
Він може містити налаштування, ключі підпису, статистику верифікації,
кеші (зокрема скомпільовані виконувані файли скриптів) та додаткові SDK
вихідного коду стандартної бібліотеки, установлені за допомогою
`verum stdlib install`. Збережіть потрібні налаштування або ключі, перш
ніж видаляти цей каталог. Вихідні файли проєктів зберігаються у власних
каталогах.

## Усунення несправностей {#troubleshooting}

### `404: Not Found` за URL архіву випуску {#404-not-found-on-the-release-archive-url}

Якщо **версіонований** URL (`.../releases/download/v0.1.0/...`) повертає
404, такого тегу ще не існує — жодного випуску `v*` ще не було створено.
Натомість скористайтеся **[dev-збіркою](#dev-builds-rolling-release)** або
**[збиранням із вихідного коду](#build-from-source)**.

Якщо **dev**-URL (`.../releases/download/dev/verum-dev-<triple>...`)
повертає 404, перевірте, чи трійка в назві файлу точно відповідає вашій
платформі (наприклад, `x86_64-unknown-linux-gnu`, а не `linux-x86_64`) —
назви артефактів використовують повні цільові трійки LLVM.
Експериментальний артефакт `aarch64-pc-windows-msvc` також може бути
відсутнім у день, коли його етап збирання зазнав невдачі; у такому разі
перейдіть до збирання з вихідного коду.

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Файл `rust-toolchain.toml` у репозиторії фіксує канал nightly, і `rustup`
спробує завантажити його під час першого збирання. Якщо завантаження не
вдається:

* Переконайтеся, що `rustup` установлено (`rustup --version`).
* Переконайтеся, що `rustup` має доступ до `https://static.rust-lang.org`
  (перешкоди через проксі / корпоративний брандмауер).
* Спробуйте ручне встановлення: `rustup toolchain install nightly`.

### Нативне збирання зазнає невдачі посередині {#native-build-fails-partway-through}

Перший запуск `cargo build` автоматично виконує збирання LLVM усередині
дерева. Якщо воно зазнає невдачі, це зазвичай вказує на відсутню
передумову, а не на ваду Verum. Типові збої та що потрібно встановити:

* `cmake: command not found` — установіть CMake (3.20+) за рецептом
  для вашої платформи з кроку 1.
* `ninja: command not found` — установіть Ninja (або скористайтеся
  `gmake` / `make`; CMake відступить до них автоматично).
* `c++: command not found` / `error: invalid C++ compiler` — установіть
  інструментарій C++ вашої платформи (`build-essential` у похідних від
  Debian, `xcode-select --install` у macOS, `mingw-w64-x86_64-gcc` з
  MSYS2 у Windows).
* `No space left on device` — збирання LLVM потребує ~50 ГБ
  тимчасового місця на диску; очистьте `target/` та `llvm/build/` і
  звільніть простір.
* Збирання аварійно завершується під час компонування через OOM killer —
  установіть `CMAKE_BUILD_PARALLEL_LEVEL=2` (або менше) перед `cargo build`,
  щоб обмежити споживання пам'яті на етапі паралельного компонування.

Якщо LLVM завершив установлення, але збирання все одно видає помилку:

```bash
ls llvm/install/bin/llvm-config   # має існувати
```

Відсутній `llvm-config` після автозбирання означає, що скрипт завершився
передчасно. Перегляньте `llvm/build.log`, щоб з'ясувати причину, і
повторно запустіть `cargo build`, щойно виправите проблему; збирання
продовжиться з місця зупинки.

### Спрямування збирання на попередньо зібраний LLVM {#pointing-the-build-at-a-prebuilt-llvm}

Якщо ви вже маєте сумісне з Verum дерево LLVM 21 (що відповідає
конфігурації проєктів / цілей / `MinSizeRel` у `llvm/llvm.toml`),
пропустіть автозбирання, експортувавши `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Цей каталог має містити `bin/llvm-config`; збирання перевіряє старшу
версію на старті та відхиляє все, що старіше за 21.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Ця помилка вказує на залежність завантаженого хостового виконуваного
файлу. Інспектуйте саме цей артефакт за допомогою `readelf --version-info`
і `readelf -d`; універсальної мінімальної версії glibc для всіх ковзних
збірок не встановлено. Скористайтеся сумісною хостовою збіркою або
[зберіть із вихідного коду](#build-from-source) за допомогою вашого
системного інструментарію. Поточна матриця релізів містить трійки
GNU/Linux, без окремого артефакту musl. Залежність хостового CLI від libc
дозволена; версії його символів мають відповідати заявленому базовому
рівню ОС. Це окрема вимога, не пов'язана з
[суворою вимогою без libc для згенерованих AOT-програм](/uk/docs/architecture/no-libc-architecture).

### macOS: «cannot be opened because the developer cannot be verified» {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

(Коли постачатимуться попередньо зібрані архіви.) Gatekeeper блокує
завантажений бінарний файл. Очистьте атрибут карантину:

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

Бінарного файлу немає у `$PATH`. Або перевстановіть його до `/usr/local/bin`
(який є в типовому `$PATH` і в Linux, і в macOS), або додайте каталог,
який ви використали:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### Верифікація SMT перевищує таймаут {#smt-verification-times-out}

Збільште таймаут на одне зобов'язання у вашому маніфесті:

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

`curl` враховує змінні `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Те саме стосується `cargo` / `rustup` — обидва підтримують стандартну
змінну оточення `HTTPS_PROXY` для завантаження крейтів та інструментаріїв.

## Наступні кроки {#next-steps}

- **[Hello, World](/uk/docs/getting-started/hello-world)** — напишіть і
  запустіть свою першу програму.
- **[Огляд мови](/uk/docs/getting-started/tour)** — основні можливості
  в контексті.
- **[Структура проєкту](/uk/docs/getting-started/project-structure)** —
  `verum.toml`, модулі, пакунки когів (`cog`), компонування робочого простору.
- **[Довідник CLI](/uk/docs/reference/cli-commands)** — кожна реальна
  підкоманда та прапор.
