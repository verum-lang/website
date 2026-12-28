---
sidebar_position: 1
title: Установка
description: "Как узнать, доступна ли стабильная версия Verum, установить сборку dev для Linux, macOS или Windows и собрать Verum из исходников."
locale: "ru"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/ru/docs/getting-started/installation"
---

# Установка {#installation}

Verum поставляется в виде **единого бинарного файла** — `verum` — который включает в себя
компилятор, интерпретатор байткода, AOT-бэкенд LLVM, сервер LSP, Studio,
средство форматирования и инструмент запуска тестов.

## Стабильная версия {#stable-downloads}

Проверенных архивов стабильной версии на этой странице пока нет. Можно установить [сборку dev](#quick-install-30-seconds) или [собрать Verum из исходников](#build-from-source).

## Как скачать сборку для разработки {#quick-install-30-seconds}

Откройте [выпуск dev](https://github.com/verum-lang/verum/releases/tag/dev). По [таблице платформ](#supported-platforms) выберите архив для компьютера, на котором будете запускать Verum. Скачайте архив и одноимённый файл с суффиксом `.sha256` в пустую папку. Сохраните исходные имена файлов.

Перейдите к проверке для [Linux](#linux-x8664), [macOS](#macos-apple-silicon) или [Windows](#windows-x64). Эти же команды подходят для [стабильных версий](#stable-downloads).

Сборка `dev` запускается по расписанию каждый день в 06:00 UTC, а также вручную. Если сборка для одной из платформ завершилась ошибкой, её архива может не быть. Файлы под этим тегом меняются. Для повторяемой установки выберите [конкретную версию](#versioned-releases-once-tagged).

:::tip{title="Проверьте установку за 30 секунд"}
После распаковки или сборки `verum` выполните эти три команды, чтобы убедиться, что инструментарий, встроенный SMT-решатель и интерпретатор готовы к работе:

```bash
verum --version              # подтвердить активную версию бинарного файла
verum doctor                 # проверить инструментарий, архив stdlib и состояние среды
verum run --interp hello.vr  # выполнить минимальный скрипт (см. Hello World)
```

Используйте `verum doctor --strict` в CI для завершения с ошибкой при предупреждениях или `verum doctor --json` для машиночитаемого вывода.
:::

## Поддерживаемые платформы {#supported-platforms}

В Linux выполните `uname -m`. Для x64 выберите `x86_64`, для ARM64 — `aarch64`. В macOS проверьте модель чипа или процессора в меню **«Об этом Mac»**. В Windows посмотрите «Тип системы» в разделе **Параметры → Система → О системе**. Поддержка Windows ARM64 экспериментальная.

| Платформа | Целевой триплет | Dev-сборка |
|-----------|-----------------|------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Ежедневно |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Ежедневно |
| macOS Apple Silicon | `aarch64-apple-darwin` | Ежедневно |
| macOS Intel | `x86_64-apple-darwin` | Ежедневно |
| Windows x64 | `x86_64-pc-windows-msvc` | Ежедневно |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Экспериментальная |
| Linux musl / прочие | — | Сборка из исходного кода |

Всё, что не входит в эту матрицу, требует [сборки из исходного кода](#build-from-source).

### С чем скомпонован сам бинарный файл `verum` {#what-the-verum-binary-itself-links-against}

**Хостовый CLI `verum` и его интерпретатор могут использовать libc и базовые
системные библиотеки**. Требование к развёртыванию заключается в том, чтобы
скачанный инструмент запускался на чистой установке документированной
поддерживаемой целевой ОС без отдельно установленных сторонних библиотек.
Строгий контракт без libc применяется к
[генерируемым AOT-программам](#what-programs-compiled-by-verum-build-link-against).

Переиспользуемый [рабочий процесс сборки бинарника](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
использует обычные хостовые цели Rust для GNU/Linux и MSVC/Windows. Он не
задаёт универсальную минимальную версию glibc и не доказывает переносимость на
любую чистую систему. Зависимости необходимо проверять на конкретном артефакте:

| Платформа | Проверка совместимости CLI |
|-----------|----------------------------|
| Linux | Сравните ELF-интерпретатор, библиотеки `NEEDED` и версии символов (`readelf -l`, `readelf -d`, `readelf --version-info`) с базовой линией поддерживаемого дистрибутива. |
| macOS | Проверьте импорты `otool -L` и целевую версию развёртывания. Системные библиотеки допускаются; внешние пути Homebrew не должны требоваться на чистой установке. |
| Windows | Проверьте импорты PE (`dumpbin /imports`) относительно поддерживаемой базовой версии Windows. Использование CRT допустимо для CLI, но доступность каждого импортируемого компонента среды выполнения должна быть проверена. |

Сведения о зависимостях конкретных релизов приведены в
[отчёте об инспекции артефактов](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
который идентифицирует проверенные загрузки. Скользящие артефакты могут меняться;
проверяйте именно тот бинарный файл, который вы планируете распространять. Наличие
упакованного исполняемого файла само по себе не доказывает совместимость с чистой ОС.

Абсолютные пути импорта Homebrew нарушают требование чистой macOS. В Linux
сравнивайте требуемые версии символов glibc и другие разделяемые библиотеки с
целевым дистрибутивом. В Windows проверяйте наличие CRT в поддерживаемой базовой
системе; необходимость отдельной установки распространяемого пакета нарушает
требование к развёртыванию.

Сборка из исходного кода требует хостовых инструментов, перечисленных [ниже](#build-from-source);
эти инструменты сборки не являются требованием среды выполнения для конечного пользователя.
[Страница архитектуры](/ru/docs/architecture/no-libc-architecture) отделяет
проверки совместимости CLI от строгих проверок генерируемых AOT-программ.

SMT-бэкенд встроен в бинарный файл и маршрутизируется через профили возможностей
([маршрутизация SMT](/ru/docs/verification/smt-routing)); для рабочих процессов по
умолчанию отдельная установка решателя не требуется. Установите выбранные внешние
пруверы при запуске `verum audit --external-prover-replay`. По умолчанию выбираются
Lean 4, Coq / Rocq и Isabelle/HOL. [Верификация внешними пруверами](/ru/docs/architecture/external-prover-verification)

### С чем компонуются программы, собранные `verum build` {#what-programs-compiled-by-verum-build-link-against}

Генерируемые AOT-программы должны соблюдать следующие строгие границы среды выполнения:

| Целевая платформа | Требуемая граница среды выполнения | Точка входа |
|-------------------|------------------------------------|-------------|
| Linux | Прямые системные вызовы ядра, без libc | `_start` |
| macOS | `libSystem.B.dylib`; явно используемые GPU-фреймворки добавляют зависимости | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, без MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Прямые системные вызовы ядра, без libc | `_start` |
| Embedded / bare-metal | Без ОС-среды выполнения | Задаётся платой (`ENTRY` в скрипте компоновщика или `[linker].entry_point`) |
| WASM-WASI | Импорты хоста WASI | `_start` |

`NoLibcConfig` описывает конфигурацию нативного компоновщика, однако некоторые
вызовы компоновки через драйвер компилятора всё ещё могут использовать библиотеки по
умолчанию, а для отдельных платформенных путей сохраняется работа по миграции.
Обычный вывод чисел использует собственный форматер и общий целеориентированный
модуль записи; сфокусированные проверки сгенерированного кода не сертифицируют
каждый путь времени выполнения или опубликованный бинарник. Поэтому выбор AOT
или флага `--static-link` сам по себе не доказывает соответствие требованиям без libc.
Проверяйте фактический результат с помощью [процедуры верификации](/ru/docs/architecture/no-libc-architecture#5-verification-procedure).
Утверждение о статическом ELF требует инспекции полученного ELF-файла, а не
экстраполяции из целевого триплета или успешной компиляции.

## Проверка и распаковка архива {#dev-builds-rolling-release}

Откройте терминал в папке с обоими файлами. Выполните команды для своей системы. Они проверят SHA-256 и имя архива, распакуют его в новую папку `verum-bin` и запустят файл прямо из неё. Так вы случайно не проверите более старую копию из `PATH`.

Если контрольная сумма не совпала, остановитесь. Заново скачайте оба файла из одного выпуска. Совпадение суммы подтверждает целостность архива. Само по себе оно не позволяет установить личность издателя.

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

### Настройка PATH и обновление {#staying-current}

Для стабильного выпуска `--version` выводит версию без начальной `v` из тега, например `verum X.Y.Z`. Чтобы вызывать `verum` из любой папки, добавьте полный путь к `verum-bin` в `PATH` и откройте новый терминал.

В Linux и macOS выполните `command -v verum`, в PowerShell — `Get-Command verum -All`. Если первой указана другая копия, измените порядок каталогов в `PATH` и снова выполните `verum --version`.

Для обновления повторите проверку в новой папке. Меняйте `PATH` после того, как убедитесь, что новая версия запускается.

## Сборка из исходного кода {#build-from-source}

Этот путь позволяет скомпилировать инструментарий самостоятельно. Используйте его
для платформ вне [матрицы готовых сборок](#supported-platforms), для стабильной
зафиксированной версии или для работы над самим компилятором. Компилятор Verum
написан на хостовом языке и использует нестабильные возможности, требующие
инструментария **nightly**. После установки перечисленных ниже хостовых зависимостей
`cargo build` автоматически управляет сборкой компилятора и подготовкой LLVM. Эта
автоматизация сборки не означает, что у итогового исполняемого файла нет зависимостей
от разделяемых библиотек.

### 1. Установка зависимостей {#1-install-prerequisites}

Для сборки Verum требуются только инструментарий Rust и стандартные средства
сборки C/C++ — при первом запуске `cargo build` автоматически подтянет всё
остальное (включая сборку LLVM из исходного кода).

| Инструмент | Версия | Примечания |
|------------|--------|------------|
| **Rust nightly** | Точный канал, зафиксированный в [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` считывает файл инструментария и автоматически скачивает нужную версию nightly при первой сборке. |
| **Компилятор C++** | clang 12+, gcc 9+ или MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | рекомендуется (Make тоже работает) | Значительно ускоряет сборку. |
| **Git** | 2.30+ | Используется для загрузки подмодулей и автоматически клонируемых нативных зависимостей. |
| **Диск** | ~50 ГБ свободно | Большая часть — временные файлы сборки; итоговое дерево занимает около ~3 ГБ. |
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
xcode-select --install        # Инструментарий C/C++ от Apple
brew install cmake ninja git zstd
```

Apple Command Line Tools предоставляют `clang`, `make`, `ar` и т. д.;
остальное устанавливается через Homebrew. Утилиты `git` и `curl` уже входят в состав macOS.

**Windows:**

Нативная сборка под MSVC не поддерживается встроенными скриптами нативной сборки
в репозитории. Используйте **WSL2** с одним из приведённых выше рецептов для Linux
(рекомендуется) или **MSYS2 / Git-Bash** со следующими пакетами:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Если вы хотите полностью избежать сборки встроенного LLVM в Windows,
укажите путь к предсобранному дереву LLVM через переменную окружения
`VERUM_LLVM_DIR` (см. [устранение неполадок](#troubleshooting)).

#### Установка rustup + nightly {#install-rustup-nightly}

Если `rustup` ещё не установлен:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

После установки `rustup` утилита `cargo` считывает `rust-toolchain.toml` из
корня репозитория и автоматически скачивает нужный канал nightly при первой сборке —
вручную выполнять `rustup default nightly` не нужно. Файл инструментария также
фиксирует нужные компоненты (`rustfmt`, `clippy`, `rust-src`,
`rust-analyzer`), поэтому интеграция с редакторами работает без дополнительной настройки.

### 2. Клонирование с подмодулями {#2-clone-with-submodules}

Репозиторий содержит встроенные исходники SMT-решателя и ряд других нативных
компонентов в виде подмодулей Git. Клонируйте с флагом `--recursive`, чтобы они
подтянулись сразу:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Если вы уже клонировали репозиторий без `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Сборка и установка компилятора Verum {#3-build-install-the-verum-compiler}

Выберите любой вариант — оба дают одинаковый бинарный файл и различаются лишь
тем, помещает ли его `cargo` в ваш `$PATH` автоматически.

**Вариант A — `cargo install` (рекомендуется):** помещает бинарный файл
в `~/.cargo/bin` (который `rustup` уже добавляет в `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

Флаг `--force` перезаписывает предыдущую установку свежесобранным бинарником;
опустите его при первом запуске.

**Вариант B — `cargo build` + ручная установка:** оставляет бинарный файл
в `target/release/` и позволяет скопировать его в нужное место.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Или вариант без sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # или ~/.zshrc
```

В обоих случаях при первом запуске выполняется одна и та же сквозная работа:

- встроенные SMT-решатели компилируются и компонуются статически;
- нативная зависимость LLVM автоматически собирается и устанавливается в дерево
  проекта (~30–60 мин на 4-ядерной машине, полностью тихо, за исключением
  строк `warning:` от cargo);
- каждый крейт рабочего пространства компилируется с полным набором возможностей
  по умолчанию (`default = ["runtime", "embedded-aot", "embedded-studio"]`,
  где `runtime` включает `parallel-compilation`, `incremental`,
  `profiling`, `verification`, `distributed-cache`, `redis-cache` и `ipfs`).

Все видимые пользователю возможности — включая встроенный движок SMT
(`verum_smt`), встроенную AOT-кодогенерацию LLVM (`embedded-aot`) и встроенную
среду Verum Studio (`embedded-studio`) — включены по умолчанию. Исключение
`embedded-aot` или `embedded-studio` собирает CLI без встроенной AOT-компиляции
или Studio, требуя сопутствующих бинарников `verum-aot` / `verum-studio`, если
эти возможности вам по-прежнему нужны.

На сборку самого рабочего пространства Rust потребуется **10–25 минут** сверх
однократной сборки LLVM. Последующие сборки переиспользуют неизменившиеся зависимости.
Изменения в компиляторе или стандартной библиотеке могут пересобирать встроенный
архив стандартной библиотеки, поэтому инкрементальная сборка всё равно может занять
заметное время.

### 4. Проверка {#4-verify}

```bash
verum --version
verum info --all
```

Убедитесь, что `verum info --all` выводит версию скомпонованного LLVM 23.1.8 и
сводку компонентов.

### Настраиваемые сборки с Cargo-фичами {#custom-cargo-feature-builds}

`verum_cli` определяет `default = ["runtime", "embedded-aot", "embedded-studio"]`,
где `runtime` включает `parallel-compilation`, `incremental`, `profiling`,
`verification`, `distributed-cache`, `redis-cache` и `ipfs`. Движок
формальной верификации (`verum_smt`) является безусловной зависимостью
`verum_cli`, тогда как AOT-кодогенерация LLVM (`verum_codegen`, `verum_llvm`,
`verum_llvm_sys`, `verum_compiler/aot`) опциональна за флагом `embedded-aot`,
а Verum Studio (`verum_workbench`) опциональна за флагом `embedded-studio`.
Исключение `embedded-aot` или `embedded-studio` собирает CLI без встроенной
AOT-компиляции или Studio (потребуются сопутствующие бинарники `verum-aot` /
`verum-studio`, если вы используете эти рабочие процессы).

Чтобы исключить опциональные возможности распределённого кэша, Redis и IPFS,
сохранив при этом встроенную AOT-кодогенерацию и Studio, передайте
`--no-default-features` и включите именно нужные фичи:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Уберите `embedded-aot`, если вы намеренно хотите собрать хостовый CLI только с
интерпретатором без LLVM, либо оставьте `embedded-aot` и укажите `VERUM_LLVM_DIR`
на предсобранную установку LLVM 23.1.8, чтобы пропустить сборку встроенного LLVM.

## Как выбрать выпуск {#versioned-releases-once-tagged}

Откройте [выпуски Verum](https://github.com/verum-lang/verum/releases) и выберите фиксированную версию формата `vX.Y.Z`. Суффикс вроде `-rc.1` обозначает предварительный выпуск. Сборка `dev` меняется со временем. Для воспроизводимой установки сохраните точный тег, идентификатор платформы и контрольную сумму архива.

Если в выпуске есть `downloads.json`, убедитесь, что `channel` имеет значение `stable`, а `tag` совпадает с выбранной версией. В списке `downloads` найдите свою ОС и архитектуру процессора. Пометка `experimental: true` означает, что поддержка платформы остаётся экспериментальной и в стабильном выпуске.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Скачайте файл с именем из `filename`. Перед распаковкой сверьте его SHA-256 с полем `sha256` или файлом `SHA256SUMS`. Поле `stdlib_sha256` относится к стандартной библиотеке внутри исполняемого файла. В отчёте `<filename>.stdlib.json` собраны результаты проверки архива, запуска скрипта и диагностики ошибки в изменённом скрипте.

## Проверка установки {#verify-the-install}

Сверьте версию из `PATH` с той, которую проверили после распаковки. Команда `verum info --all` показывает компоненты компилятора, его возможности и версию подключённой LLVM. Для краткого отчёта используйте `verum info --features` или `verum info --llvm`.

```bash
verum --version
verum info --all
```

### Проверка состояния установки {#check-installation-health}

Запустите `verum doctor` из каталога проекта. Команда проверяет установку, кеши, хранилище содержимого и синтаксис разрешений. Она ищет `verum.lock` только в текущем каталоге. Если файла нет, у `project_lockfile` будет статус `pass` с пояснением, что проверка пропущена.

```bash
verum doctor
verum doctor --json --strict
```

В CI разбирайте каждую строку как отдельный объект JSON. Поля `id`, `status` и `summary` есть у каждой проверки, иногда добавляется `hint`. При предупреждении, например о нечитаемом `verum.lock`, код завершения по умолчанию равен `0`, с `--strict` — `1`. При ошибке проверки оба режима возвращают `2`.

[Диагностика состояния CLI](/ru/docs/tooling/cli#health-diagnostics-verum-doctor)

### Диагностика стека верификации {#diagnose-the-verification-stack}

Команда `verum smt-info` показывает доступные движки, их возможности и стратегии. `verum smt-info --json` возвращает один объект JSON. Если нужная функция недоступна, начните с полей `engines` и `capabilities`. Эта команда не проверяет доказательства проекта и не показывает его настройки тайм-аутов.

```bash
verum smt-info
verum smt-info --json
```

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

Команда `verum completions` принимает любое из значений `bash`, `zsh`, `fish`,
`powershell` и `elvish`. Запустите `verum completions --help`, чтобы проверить
варианты, поддерживаемые вашим установленным бинарником.

## Кросс-компиляция программ на Verum {#cross-compiling-verum-programs}

В проекте `--target`, `--target-cpu` и `--target-features` по отдельности переопределяют соответствующие поля `[llvm]`. Секция `[cross_compile]` не задаёт целевую платформу, sysroot или компоновщик.

Флаг `--emit-obj` позволяет изучить перемещаемый объектный файл до компоновки. В примере для WASI сборка завершается созданием объекта. Для запуска модуля нужна отдельная компоновка с подходящим стартовым кодом.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

Для статического ELF без ОС нужны скрипт компоновки и стартовый объектный файл платы. См. раздел [Кросс-компиляция](/ru/docs/tooling/build-system#cross-compilation).

## Манифест проекта (`verum.toml`) {#project-manifest-verum-toml}

Проекты используют манифест `verum.toml` (на чувствительных к регистру
файловых системах также принимается `Verum.toml`). Корневая секция —
`[cog]`, а не `[verum]`:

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

Другие активные секции включают `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (включая `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` и `[debug]`. Указывать нужно только те поля, которые вы
переопределяете; значения по умолчанию встроены.

Парсер манифеста также принимает секции `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]` и перспективные на будущее ключи `[build]` (`target`,
`opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), которые в
кодогенерации сейчас неактивны — используйте `[profile.*]`, `[llvm].target_triple`
(или флаг CLI `--target`) и `[linker].lto` для управления оптимизацией, целевой
платформой и LTO. Внутри `[build]` ключи `strict_codegen` и `windows_subsystem`
активно подключены к конвейеру сборки.

Фиксация конкретной версии инструментария `verum` внутри `verum.toml` не
поддерживается — вместо этого фиксируйте бинарный файл на уровне установки.

## Интеграция с IDE {#ide-integration}

### VS Code {#vs-code}

Установите [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) из Marketplace или выполните команду в терминале. Требуется VS Code 1.150 или новее.

```bash
code --install-extension MaximSereda.verum-vscode
```

Расширение автоматически находит `verum` в `$PATH` и запускает `verum lsp`
для любого файла `.vr`. Полный список возможностей, команд, настроек и
рекомендации по устранению неполадок см. в разделе
**[Расширение VS Code](/ru/docs/tooling/vscode-extension)**.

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

Если вы распаковали архив, уберите путь к `verum-bin` из `PATH`. Прежде чем удалить папку, убедитесь, что в ней остались только файлы из архива. Для установки через Cargo выполните `cargo uninstall verum_cli`. Если вы копировали файл вручную, проверьте его путь и удалите только эту копию.

Пользовательский каталог `~/.verum/` остаётся после удаления компилятора.
Он может содержать настройки, ключи подписи, статистику верификации, кэши
(включая скомпилированные исполняемые файлы скриптов) и опциональные SDK
исходного кода стандартной библиотеки, установленные через `verum stdlib install`.
Сохраните нужные настройки или ключи перед удалением этого каталога. Исходные
файлы проектов хранятся в своих собственных каталогах.

## Устранение неполадок {#troubleshooting}

### `404: Not Found` по URL архива релиза {#404-not-found-on-the-release-archive-url}

Сверьте тег и полное имя файла на [странице выпусков](https://github.com/verum-lang/verum/releases). Даже у существующего тега может не быть нужного архива. Если сборки для вашей платформы нет, [соберите Verum из исходников](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Файл `rust-toolchain.toml` в репозитории фиксирует канал nightly, и `rustup`
попытается скачать его при первой сборке. Если загрузка не удаётся:

* Убедитесь, что `rustup` установлен (`rustup --version`).
* Убедитесь, что `rustup` может обращаться к `https://static.rust-lang.org`
  (проблемы с прокси или корпоративным файрволом).
* Попробуйте ручную установку: `rustup toolchain install nightly`.

### Нативная сборка прерывается на середине {#native-build-fails-partway-through}

Первый запуск `cargo build` автоматически запускает встроенную сборку LLVM.
Если она падает, причина обычно в отсутствующей зависимости, а не в ошибке Verum.
Частые сбои и что нужно установить:

* `cmake: command not found` — установите CMake (3.20+) по инструкции для
  вашей платформы из шага 1.
* `ninja: command not found` — установите Ninja (или используйте `gmake` /
  `make`; CMake переключится на них автоматически).
* `c++: command not found` / `error: invalid C++ compiler` — установите
  платформенный инструментарий C++ (`build-essential` в Debian-подобных системах,
  `xcode-select --install` в macOS, `mingw-w64-x86_64-gcc` из MSYS2 в Windows).
* `No space left on device` — для сборки LLVM требуется ~50 ГБ временного места
  на диске; очистите `target/` и `llvm/build/` и освободите пространство.
* Сборка падает на этапе компоновки с OOM killer — задайте
  `CMAKE_BUILD_PARALLEL_LEVEL=2` (или меньше) перед `cargo build`, чтобы
  ограничить потребление памяти при параллельной компоновке.

Если установка LLVM завершилась, но сборка всё ещё жалуется:

```bash
ls llvm/install/bin/llvm-config   # файл должен существовать
```

Отсутствие `llvm-config` после автоматической сборки означает, что скрипт
завершился раньше времени. Изучите причину в `llvm/build.log` и перезапустите
`cargo build` после исправления; сборка продолжится с места остановки.

### Указание предсобранного LLVM для сборки {#pointing-the-build-at-a-prebuilt-llvm}

Если у вас уже есть совместимое с Verum дерево LLVM 23.1.8 (соответствующее
конфигурации проектов, целей и `MinSizeRel` из `llvm/llvm.toml`), пропустите
автоматическую сборку, экспортировав `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Укажите в `VERUM_LLVM_DIR` абсолютный путь к установленному SDK. Убедитесь, что команда `bin/llvm-config --version` из этого каталога выводит ровно `23.1.8`. Заголовки, статические библиотеки и инструменты должны быть из одного выпуска. Для обработки биткода внешними инструментами можно указать в `VERUM_LLVM_BIN_DIR` отдельный каталог с `llvm-link`, `opt` и `llc` той же версии.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Эта ошибка указывает на зависимость скачанного хостового исполняемого файла.
Проверьте конкретный артефакт с помощью `readelf --version-info` и `readelf -d`;
универсальная минимальная версия glibc для всех скользящих сборок не установлена.
Используйте совместимую хостовую сборку или [соберите из исходного кода](#build-from-source)
с вашим системным инструментарием. Текущая матрица релизов содержит триплеты
GNU/Linux без отдельного артефакта musl. Зависимость хостового CLI от libc допустима;
версии его символов должны соответствовать заявленной базовой версии ОС. Это не
связано со [строгим требованием без libc для генерируемых AOT-программ](/ru/docs/architecture/no-libc-architecture).

### macOS: «не удаётся открыть, так как не удаётся проверить разработчика» {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Оставьте Gatekeeper включённым. Если macOS не удаётся проверить разработчика, ознакомьтесь с [рекомендациями Apple](https://support.apple.com/en-us/102445). При сомнениях в происхождении файла не запускайте его и [соберите Verum из исходников](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Проверьте локальный файл командой `./verum-bin/verum --version` или `.\verum-bin\verum.exe --version` в PowerShell. Если она сработала, проверьте [настройку PATH](#staying-current).

### Истекает таймаут SMT-верификации {#smt-verification-times-out}

Увеличьте таймаут на одно обязательство в манифесте:

```toml
[verify]
solver_timeout_ms = 10000
```

передайте более высокий таймаут через CLI в секундах (`verum verify --timeout 180`,
по умолчанию `120` с) или аннотируйте отдельную функцию параметром `timeout`
(в миллисекундах):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Корпоративный прокси блокирует загрузку {#corporate-proxy-blocks-the-download}

`curl` учитывает переменные `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

То же относится к `cargo` / `rustup` — оба инструмента используют стандартную
переменную окружения `HTTPS_PROXY` для загрузки крейтов и инструментариев.

## Следующие шаги {#next-steps}

- **[Привет, мир](/ru/docs/getting-started/hello-world)** — напишите и
  запустите свою первую программу.
- **[Ментальная модель и Розеттский камень](/ru/docs/getting-started/mental-model)** —
  сопоставительная карта синтаксиса для Rust, TypeScript, Go и C++, а также пять
  ключевых сдвигов парадигмы.
- **[Тур по языку](/ru/docs/getting-started/tour)** — основные возможности в контексте.
- **[Структура проекта](/ru/docs/getting-started/project-structure)** —
  `verum.toml`, модули, пакеты cog, структура рабочего пространства.
- **[Справочник по CLI](/ru/docs/reference/cli-commands)** — все реальные
  подкоманды и флаги.
