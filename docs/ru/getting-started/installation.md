---
sidebar_position: 1
title: Установка
description: "Установите Verum — скачайте ежедневную предсобранную dev-сборку для Linux, macOS или Windows или соберите из исходного кода."
locale: "ru"
canonicalId: "getting-started/installation"
canonicalSha256: "1058f77556469e78"
slug: "/ru/docs/getting-started/installation"
---

# Установка {#installation}

Verum поставляется в виде **единого бинарного файла** — `verum`, который включает компилятор, интерпретатор, сервер LSP, Studio, форматтер и средство запуска тестов. Архивы релизов содержат именно этот исполняемый файл. Текущие сборки всё ещё могут требовать системных или сторонних разделяемых библиотек; подробнее смотрите в разделе
[«С чем скомпонован сам бинарный файл `verum`»](#what-the-verum-binary-itself-links-against) ниже.

Есть два способа получить его:

- **[Dev-сборки](#dev-builds-rolling-release)** — предсобранные бинарные файлы для всех шести поддерживаемых платформ, которые автоматически пересобираются **каждый день** и публикуются в скользящий релиз `dev`. Это самый быстрый способ попробовать Verum: без установки инструментария, без компиляции.
- **[Сборка из исходного кода](#build-from-source)** — самостоятельная компиляция цепочки инструментов. Нужна для платформ вне матрицы готовых сборок или если вы хотите работать над самим компилятором.

:::info{title="Предрелизная версия, но ежедневные готовые сборки"}

Для Verum ещё не создан версионированный тег `0.1.0` — язык всё ещё находится в активной разработке. Вместо этого задача непрерывной интеграции публикует **скользящий релиз `dev`**: вся матрица платформ пересобирается по ежедневному расписанию, а единственный тег
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev) принудительно перемещается на свежесобранный коммит, так что его файлы всегда соответствуют недавнему коммиту из `main`. Это самые свежие сборки — от них стоит ожидать быстрых изменений изо дня в день. Смотрите раздел **[Dev-сборки](#dev-builds-rolling-release)** ниже.

Версионированные архивы (`verum-v0.1.0-<triple>.tar.gz`) будут выпускаться через
[рабочий процесс релиза](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml), когда появится первый тег `v*`; раздел
[«Версионированные релизы»](#versioned-releases-once-tagged) сохранён как перспективный ориентир для этого процесса.
:::

## Поддерживаемые платформы {#supported-platforms}

В скользящем релизе `dev` каждый день собираются **шесть** целевых троек (target triples). Пять из них не являются экспериментальными; сборка Windows на ARM выполняется по принципу best-effort и в отдельные дни может отсутствовать в списке файлов.

| Платформа | Целевая тройка | Dev-сборка |
|-----------|----------------|------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ ежедневно |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ ежедневно |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ ежедневно |
| macOS Intel | `x86_64-apple-darwin` | ✅ ежедневно |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ ежедневно |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ экспериментальная |
| Linux musl / прочие | — | Сборка из исходного кода |

Любая платформа вне этой матрицы требует [сборки из исходного кода](#build-from-source).

### С чем скомпонован сам бинарный файл `verum` {#what-the-verum-binary-itself-links-against}

**Хостовый CLI `verum` и его интерпретатор могут использовать libc и базовые системные библиотеки**. Требование к развёртыванию заключается в том, чтобы скачанный инструмент запускался на чистой установке поддерживаемой целевой ОС без отдельно устанавливаемых сторонних библиотек. Строгий контракт без libc (no-libc) относится к
[генерируемым AOT-программам](#what-programs-compiled-by-verum-build-link-against).

Переиспользуемый [рабочий процесс сборки бинарных файлов](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml) использует обычные хостовые цели Rust GNU/Linux и MSVC/Windows. Он не задаёт универсальную минимальную версию glibc и не доказывает переносимость на чистых системах. Зависимости необходимо проверять на конкретном артефакте:

| Платформа | Проверка совместимости CLI |
|-----------|----------------------------|
| Linux | Сравните интерпретатор ELF, библиотеки `NEEDED` и версии символов (`readelf -l`, `readelf -d`, `readelf --version-info`) с базовой версией поддерживаемого дистрибутива. |
| macOS | Проверьте импорты `otool -L` и целевую версию развёртывания (deployment target). Системные библиотеки использовать можно; абсолютные пути Homebrew не должны требоваться на чистой установке. |
| Windows | Проверьте импорты PE (`dumpbin /imports`) на соответствие поддерживаемой базовой версии Windows. Использование CRT допустимо для CLI, однако доступность каждого импортируемого компонента среды выполнения должна быть проверена. |

Конкретные результаты проверки зависимостей для релиза находятся в
[отчёте проверки артефактов](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json), который указывает проверенные загрузки. Скользящие артефакты могут меняться; проверяйте именно тот бинарный файл, который собираетесь распространять. Самого факта упаковки исполняемого файла недостаточно для подтверждения совместимости с чистой ОС.

Абсолютные импорты Homebrew нарушают требование работы на чистой macOS. В Linux сравнивайте требуемые версии символов glibc и другие разделяемые библиотеки с целевым дистрибутивом. В Windows проверяйте наличие CRT в поддерживаемой базовой конфигурации; необходимость отдельной установки распространяемого пакета нарушает требование к развёртыванию.

Сборка из исходного кода требует хостовых инструментов, перечисленных [ниже](#build-from-source); эти инструменты сборки не являются требованием среды выполнения для конечного пользователя. Страница
[архитектуры](/ru/docs/architecture/no-libc-architecture) разделяет проверки совместимости CLI и строгие проверки генерируемых AOT-программ.

Бэкенд SMT встроен в бинарный файл и маршрутизируется через профили возможностей
([маршрутизация SMT](/ru/docs/verification/smt-routing)); для рабочих процессов по умолчанию отдельная установка солвера не требуется. При запуске `verum audit --external-prover-replay` установите выбранные внешние пруверы. По умолчанию выбираются Lean 4, Coq / Rocq и Isabelle/HOL. [Верификация внешними пруверами](/ru/docs/architecture/external-prover-verification)

### С чем компонуются программы, собранные `verum build` {#what-programs-compiled-by-verum-build-link-against}

Генерируемые AOT-программы обязаны соблюдать следующие строгие границы среды выполнения:

| Цель | Требуемая граница среды выполнения | Точка входа |
|------|--------------------------------------|-------------|
| Linux | Прямые системные вызовы ядра, без libc | `_start` |
| macOS | `libSystem.B.dylib`; явно используемые GPU-фреймворки добавляют зависимости | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, без MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Прямые системные вызовы ядра, без libc | `_start` |
| Embedded / bare-metal | Без среды выполнения ОС | `Reset_Handler` |
| WASM-WASI | Хостовые импорты WASI | `_start` |

`NoLibcConfig` описывает конфигурацию нативного компоновщика, но некоторые вызовы компоновки через драйвер компилятора всё ещё могут использовать библиотеки по умолчанию, а для конечных путей сохраняется работа по переносу с учётом особенностей целевых платформ. Обычный числовой вывод теперь использует собственный форматтер и общий целеориентированный модуль записи; точечные проверки сгенерированного кода не сертифицируют каждый путь выполнения или каждый опубликованный бинарный файл. Следовательно, выбор AOT или `--static-link` сам по себе не доказывает соответствие режиму без libc (zero-libc). Проверяйте реальный результат с помощью
[процедуры верификации](/ru/docs/architecture/no-libc-architecture#5-verification-procedure). Заявление о статическом ELF-файле требует инспекции полученного ELF, а не экстраполяции по целевой тройке или успешной компиляции.

## Dev-сборки (скользящий релиз) {#dev-builds-rolling-release}

Самый быстрый способ запустить Verum сегодня: скачать готовый бинарный файл из скользящего релиза
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev). Для использования скачанного артефакта не нужно компилировать LLVM или Verum, однако его
[требования к разделяемым библиотекам](#what-the-verum-binary-itself-links-against) по-прежнему действуют.

**Как работает релиз `dev`.** Задача GitHub Actions пересобирает всю матрицу из шести платформ **один раз в день (в 06:00 UTC)** — и по запросу после важного исправления, — затем принудительно перемещает единственный тег `dev` на собранный коммит и заменяет все файлы. Таким образом, релиз всегда содержит бинарные файлы ровно одного недавнего коммита из `main` и обновляется ежедневно. Пока язык находится до версии `0.1.0`, новые объекты релизов не накапливаются.

:::caution{title="Это снимки разработки (snapshots)"}
Бинарные файлы `dev` отслеживают верхушку ветки `main` и могут менять поведение изо дня в день. Они отлично подходят для знакомства с языком и отслеживания его развития, но если вам нужна стабильная точка отсчёта для проекта, зафиксируйте сборку из исходного кода. Между dev-сборками пока нет гарантий обратной совместимости.
:::

Каждый запуск публикует для каждой тройки архив `verum-dev-<triple>.tar.gz` (Linux / macOS) или `verum-dev-<triple>.zip` (Windows), а также соответствующий файл `.sha256`. Бинарный файл внутри представляет собой цепочку инструментов `verum`, описанную
[выше](#what-the-verum-binary-itself-links-against).

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Для Linux ARM64 замените в каждом URL `x86_64-unknown-linux-gnu` → `aarch64-unknown-linux-gnu`.

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper помещает скачанные бинарные файлы в карантин; снимите xattr:
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Для macOS на базе Intel замените `aarch64-apple-darwin` → `x86_64-apple-darwin`.

### Windows (x64) {#windows-x64}

Скачайте `verum-dev-x86_64-pc-windows-msvc.zip` и соответствующий ему `.sha256` из
[релиза `dev`](https://github.com/verum-lang/verum/releases/tag/dev), проверьте контрольную сумму и добавьте `verum.exe` в `PATH`:

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# Проверка (сравните два хэша):
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# Добавьте $env:USERPROFILE\verum в PATH, затем выполните:
verum --version
```

Сборка Windows на ARM (`aarch64-pc-windows-msvc`) выполняется по принципу best-effort и в некоторые дни может отсутствовать — если файла нет, переходите к сборке из исходного кода (через WSL2).

### Поддержание актуальности {#staying-current}

Команды `verum upgrade` не существует. Чтобы обновиться до последней dev-сборки, заново скачайте архив для вашей платформы и замените бинарный файл на месте — приведённые выше URL с `dev` всегда указывают на новейшую ежедневную сборку. Уже запущенные процессы сохраняют открытым старый inode до перезапуска.

## Сборка из исходного кода {#build-from-source}

Этот способ компилирует цепочку инструментов самостоятельно. Используйте его для платформ вне
[матрицы готовых сборок](#supported-platforms), для получения стабильной зафиксированной версии или для работы над компилятором. Компилятор Verum написан на языке хоста и использует нестабильные возможности, требующие инструментария **nightly**. После установки перечисленных ниже предварительных требований хоста `cargo build` автоматически управляет сборкой компилятора и подготовкой LLVM. Эта автоматизация сборки не означает, что итоговый исполняемый файл не имеет зависимостей от разделяемых библиотек.

### 1. Установка предварительных требований {#1-install-prerequisites}

Для сборки Verum требуются только инструментарий Rust и стандартные средства сборки C/C++ — при первом запуске `cargo build` автоматически подтянет всё остальное (включая сборку LLVM из исходников).

| Инструмент | Версия | Примечания |
|------------|--------|------------|
| **Rust nightly** | Точный канал, зафиксированный в [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` считывает файл toolchain и автоматически скачивает нужный nightly при первой сборке. |
| **Компилятор C++** | clang 12+, gcc 9+ или MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | рекомендуется (Make тоже работает) | Существенно ускоряет сборку. |
| **Git** | 2.30+ | Используется для загрузки подмодулей и автоматически клонируемых нативных зависимостей. |
| **Диск** | ~50 ГБ свободно | Большая часть приходится на временные файлы сборки; итоговое дерево занимает около ~3 ГБ. |
| **ОЗУ** | рекомендуется 16 ГБ | На пике этапа компоновки требуется ~12–14 ГБ. |

#### Установка по платформам {#per-platform-install}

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
xcode-select --install        # инструментарий C/C++ от Apple
brew install cmake ninja git zstd
```

Apple Command Line Tools предоставляют `clang`, `make`, `ar` и т.д.; остальное поставляет Homebrew. `git` и `curl` уже предустановлены в macOS.

**Windows:**

Нативная сборка с MSVC не поддерживается внутрирепозиторными скриптами нативной сборки. Используйте **WSL2** с одним из приведённых выше рецептов для Linux (рекомендуется) или **MSYS2 / Git-Bash** со следующими пакетами:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Если вы хотите полностью избежать сборки LLVM внутри дерева в Windows, укажите предсобранное дерево LLVM через переменную окружения `VERUM_LLVM_DIR` (смотрите [устранение неполадок](#troubleshooting)).

#### Установка rustup + nightly {#install-rustup-nightly}

Если `rustup` у вас ещё не установлен:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

После установки `rustup` инструмент `cargo` считывает `rust-toolchain.toml` из корня репозитория и автоматически скачивает нужный канал nightly при первой сборке — вручную выполнять `rustup default nightly` не требуется. Файл toolchain также фиксирует нужные компоненты (`rustfmt`, `clippy`, `rust-src`, `rust-analyzer`), поэтому интеграция с редактором работает без дополнительной настройки.

### 2. Клонирование с подмодулями {#2-clone-with-submodules}

Репозиторий содержит исходные коды встроенных SMT-солверов и несколько других нативных компонентов в виде подмодулей Git. Клонируйте с флагом `--recursive`, чтобы они также загрузились:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Если вы уже клонировали без `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Сборка и установка компилятора Verum {#3-build-install-the-verum-compiler}

Выберите любой из двух способов — они собирают один и тот же бинарный файл и различаются лишь тем, поместит ли его `cargo` в ваш `$PATH` автоматически.

**Вариант A — `cargo install` (рекомендуется):** устанавливает бинарный файл в `~/.cargo/bin` (который `rustup` уже добавляет в `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` перезаписывает предыдущую установку свежесобранным бинарным файлом; опустите этот флаг, если запускаете установку впервые.

**Вариант B — `cargo build` + ручная установка:** сохраняет бинарный файл в `target/release/` и позволяет скопировать его туда, куда нужно.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Или вариант без sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # или ~/.zshrc
```

Оба пути в первый раз выполняют одну и ту же сквозную работу:

- встроенные SMT-солверы компилируются и компонуются статически;
- нативная зависимость LLVM автоматически собирается и устанавливается внутри дерева (~30–60 мин на 4-ядерной машине, полностью тихо, если не считать строк `warning:` от cargo);
- каждый крейт рабочей области компилируется с полным набором возможностей по умолчанию (`verification`, `parallel-compilation`, `incremental`, `profiling`, `distributed-cache`, `redis-cache`, `ipfs`).

Все видимые пользователю возможности ВКЛЮЧЕНЫ по умолчанию — не нужно запоминать флаг `--features verification`. Отключайте отдельные возможности только при наличии конкретной причины поставлять ограниченный бинарный файл (например, `--no-default-features --features parallel-compilation` для сборки без верификации).

На само рабочее пространство Rust заложите **10–25 минут** поверх однократной сборки LLVM. Последующие сборки переиспользуют неизменившиеся зависимости. Изменения в компиляторе или стандартной библиотеке могут пересобирать встроенный архив стандартной библиотеки, поэтому инкрементальная сборка всё равно может занимать значительное время.

### 4. Проверка {#4-verify}

```bash
verum --version
verum info --all
```

Вы должны увидеть версию `0.1.0` и строку `linked against LLVM 21.x` в выводе `verum info --all`.

### Облегчённые сборки (исключение выбранных возможностей) {#stripped-builds-omit-selected-features}

Сборка по умолчанию включает все видимые пользователю возможности. Если у вас есть конкретная причина отказаться от одной из них (контейнеры CI без SMT-солверов, встраиваемые цепочки инструментов и т.п.), передайте `--no-default-features` и включите заново только действительно нужное подмножество:

```bash
# Сборка без верификации — отключает `verum verify` и проверку уточнений.
# `verum run` / `check` / `test` / REPL продолжают работать.
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM компонуется всегда (бэкенд кодогенерации не скрыт за флагом возможностей); чтобы полностью пропустить сборку LLVM, сейчас необходимо указать предсобранный LLVM через `VERUM_LLVM_DIR` или дождаться тегов с готовыми бинарными файлами.

## Версионированные релизы (после создания тегов) {#versioned-releases-once-tagged}

Когда будет отправлен первый тег `v*`,
[рабочий процесс релиза](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml) опубликует обычный (не предрелизный) релиз GitHub со сгенерированными примечаниями и одним архивом на каждую тройку, используя ту же матрицу из шести платформ и ту же упаковку, что и dev-сборки — изменится только строка версии в имени:

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS, например verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

Каждый архив поставляется с соответствующим `.sha256`, а релиз дополнительно содержит объединённый файл `SHA256SUMS`. Установка идентична описанным выше
[шагам для dev-сборки](#dev-builds-rolling-release) — подставьте версионированный URL (`.../releases/download/<tag>/verum-<tag>-<triple>...`) вместо URL `dev`. Пока этот первый тег не появился, используйте dev-сборку или сборку из исходного кода; версионированные URL возвращают 404.

## Проверка установки {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

Чтобы увидеть полные сведения о сборке, бэкенде и возможностях, используйте `verum info --all`:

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

Команды `verum info --features` и `verum info --llvm` сужают вывод до нужного среза, если это необходимо.

### Проверка состояния установки {#check-installation-health}

```bash
verum doctor
```

Эта команда проверяет версию компилятора, пользовательский каталог, кэши, хранилище содержимого, грамматику прав доступа и файл блокировки проекта, если он присутствует. Используйте `verum doctor --json` для получения отчёта в машиночитаемом формате. Смотрите
[«Диагностика и проверка состояния CLI»](/ru/docs/tooling/cli#health-diagnostics-verum-doctor).

### Диагностика стека верификации {#diagnose-the-verification-stack}

Для диагностики солвера используйте **`verum smt-info`**:

```bash
verum smt-info
```

Команда сообщает о доступности SMT-солвера, маршрутизации запасных вариантов (fallback routing) и текущей конфигурации таймаута на модуль. Если валидация уточнений или обязательства `@verify(formal)` ведут себя некорректно, начните с неё.

## Автодополнение в оболочке {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — установите один раз в любой каталог из $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` принимает любой из вариантов: `bash`, `zsh`, `fish`, `powershell` и `elvish`. Выполните `verum completions --help`, чтобы проверить варианты, поддерживаемые установленным бинарным файлом.

## Кросс-компиляция программ на Verum {#cross-compiling-verum-programs}

Компилятор принимает флаг `--target <triple>` в команде `verum build`, передавая целевую тройку напрямую в генератор кода LLVM:

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

На сегодняшний день **нет команд `verum target list`**, **`verum target add`** и **`verum sdk install`**. На практике это означает следующее:

- Строка тройки не валидируется самим CLI — вы получите ошибки от LLVM, если передадите тройку, неизвестную бэкенду.
- Финальная компоновка требует платформенных инструментов (`ld`, `lld` или системного компоновщика целевой платформы), а также любых SDK/sysroot, необходимых этой цели. Они не поставляются вместе с `verum`; установите их через системный менеджер пакетов или обычную настройку кросс-компиляции.
- Для встраиваемых систем / WASM задайте `[cross_compile]` и `[llvm]` в вашем `verum.toml` (смотрите ниже), чтобы зафиксировать целевой CPU и его возможности.

## Манифест проекта (`verum.toml`) {#project-manifest-verum-toml}

Проекты используют манифест `verum.toml` (вариант с заглавной буквы `Verum.toml` также принимается на регистрочувствительных файловых системах). Секция верхнего уровня называется `[cog]`, а не `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# пример: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # опционально — переопределяет хост
target_cpu     = "native"
target_features = []

[build]
# параметры этапа сборки
```

Другие поддерживаемые секции: `[dev_dependencies]`, `[build_dependencies]`, `[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, `[types]`, `[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, `[debug]`. Нужно указывать только те поля, которые вы переопределяете; значения по умолчанию встроены.

Фиксация конкретной версии `verum` внутри манифеста пока не реализована — фиксируйте версию бинарного файла на уровне установки.

## Интеграция с IDE {#ide-integration}

### VS Code {#vs-code}

Установите расширение **Verum Language Support**:

```
ext install verum-lang.verum
```

Расширение автоматически обнаруживает `verum` в `$PATH` и запускает `verum lsp` для любого файла `.vr`. Полный список возможностей, команд, настроек и устранения неполадок смотрите в разделе **[Расширение для VS Code](/ru/docs/tooling/vscode-extension)**.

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

## Удаление {#uninstall}

Удалите компилятор тем же способом, которым устанавливали его:

```bash
# Установлено через cargo install:
cargo uninstall verum_cli

# Скопировано в /usr/local/bin:
sudo rm /usr/local/bin/verum
```

Пользовательский каталог `~/.verum/` сохраняется после удаления компилятора. Он может содержать настройки, ключи подписи, статистику верификации, кэши (включая скомпилированные исполняемые файлы скриптов) и дополнительные SDK исходников стандартной библиотеки, установленные командой `verum stdlib install`. Перед удалением этого каталога сохраните все нужные настройки и ключи. Исходные файлы проектов находятся в собственных каталогах.

## Устранение неполадок {#troubleshooting}

### `404: Not Found` по URL архива релиза {#404-not-found-on-the-release-archive-url}

Если ошибку 404 возвращает **версионированный** URL (`.../releases/download/v0.1.0/...`), такого тега ещё не существует — ни один релиз `v*` пока не был выпущен. Используйте вместо него **[dev-сборку](#dev-builds-rolling-release)** или **[сборку из исходного кода](#build-from-source)**.

Если 404 возвращает URL **dev-сборки** (`.../releases/download/dev/verum-dev-<triple>...`), проверьте, что тройка в имени файла в точности соответствует вашей платформе (например, `x86_64-unknown-linux-gnu`, а не `linux-x86_64`) — имена файлов используют полные целевые тройки LLVM. Экспериментальный файл `aarch64-pc-windows-msvc` также может действительно отсутствовать в тот день, когда его этап сборки завершился неудачей; в таком случае перейдите к сборке из исходного кода.

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Файл `rust-toolchain.toml` в репозитории фиксирует канал nightly, и при первой сборке `rustup` попытается его скачать. Если загрузка не удаётся:

* Убедитесь, что `rustup` установлен (`rustup --version`).
* Убедитесь, что `rustup` имеет доступ к `https://static.rust-lang.org` (проблемы с прокси или корпоративным межсетевым экраном).
* Попробуйте ручную установку: `rustup toolchain install nightly`.

### Нативная сборка обрывается на середине {#native-build-fails-partway-through}

Первый запуск `cargo build` автоматически запускает сборку LLVM внутри дерева. Если она падает, причина обычно в отсутствующем предварительном требовании, а не в ошибке Verum. Частые сбои и что нужно установить:

* `cmake: command not found` — установите CMake (3.20+) согласно инструкции для вашей платформы на шаге 1.
* `ninja: command not found` — установите Ninja (или используйте `gmake` / `make`; CMake переключится на них автоматически).
* `c++: command not found` / `error: invalid C++ compiler` — установите платформенный инструментарий C++ (`build-essential` в Debian-подобных системах, `xcode-select --install` в macOS, `mingw-w64-x86_64-gcc` из MSYS2 в Windows).
* `No space left on device` — для сборки LLVM требуется ~50 ГБ временного пространства на диске; очистите `target/` и `llvm/build/` и освободите место.
* Сборка падает на этапе компоновки из-за OOM killer — задайте `CMAKE_BUILD_PARALLEL_LEVEL=2` (или меньше) перед `cargo build`, чтобы ограничить потребление памяти при параллельной компоновке.

Если LLVM завершил установку, но сборка всё ещё жалуется:

```bash
ls llvm/install/bin/llvm-config   # файл должен существовать
```

Отсутствие `llvm-config` после автоматической сборки означает, что скрипт завершился досрочно. Проверьте `llvm/build.log`, чтобы выяснить причину, и перезапустите `cargo build` после исправления; сборка продолжится с места остановки.

### Использование предсобранного LLVM {#pointing-the-build-at-a-prebuilt-llvm}

Если у вас уже есть совместимое с Verum дерево LLVM 21 (соответствующее конфигурации проекта / целей / `MinSizeRel` из `llvm/llvm.toml`), пропустите автоматическую сборку, экспортировав `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Каталог должен содержать `bin/llvm-config`; при запуске сборка проверяет мажорную версию и отклоняет всё, что старше 21.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Эта ошибка указывает на зависимость скачанного хостового исполняемого файла. Исследуйте именно этот артефакт с помощью `readelf --version-info` и `readelf -d`; единая минимальная версия glibc для всех скользящих сборок не установлена. Используйте совместимую сборку для вашего хоста или [соберите из исходного кода](#build-from-source) с системным инструментарием. Текущая матрица релизов содержит тройки GNU/Linux, без отдельного файла для musl. Зависимость хостового CLI от libc допустима; версии его символов должны соответствовать заявленной базовой версии ОС. Это не связано со
[строгим требованием отсутствия libc для генерируемых AOT-программ](/ru/docs/architecture/no-libc-architecture).

### macOS: «cannot be opened because the developer cannot be verified» {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

(Когда начнут поставляться готовые архивы.) Gatekeeper блокирует скачанный бинарный файл. Снимите атрибут карантина:

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

Бинарный файл отсутствует в `$PATH`. Либо переустановите его в `/usr/local/bin` (который по умолчанию входит в `$PATH` в Linux и macOS), либо добавьте использованный вами каталог:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### Верификация SMT превышает таймаут {#smt-verification-times-out}

Увеличьте таймаут на одно обязательство в манифесте:

```toml
[verify]
solver_timeout_ms = 10000
```

или для отдельной функции:

```verum
@verify(formal, timeout_ms = 10000)
fn hard_to_prove() { ... }
```

### Корпоративный прокси блокирует загрузку {#corporate-proxy-blocks-the-download}

`curl` учитывает переменные `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

То же относится к `cargo` / `rustup` — оба поддерживают стандартную переменную окружения `HTTPS_PROXY` для загрузки крейтов и инструментариев.

## Следующие шаги {#next-steps}

- **[Hello, World](/ru/docs/getting-started/hello-world)** — напишите и запустите свою первую программу.
- **[Обзор языка](/ru/docs/getting-started/tour)** — основные возможности языка в контексте.
- **[Структура проекта](/ru/docs/getting-started/project-structure)** — `verum.toml`, модули, пакеты cog, структура рабочей области.
- **[Справочник CLI](/ru/docs/reference/cli-commands)** — все подкоманды и флаги.
