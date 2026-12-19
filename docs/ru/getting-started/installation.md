---
sidebar_position: 1
title: Установка
description: "Установка Verum — скачайте ежедневную предсобранную dev-сборку для Linux, macOS или Windows или соберите из исходного кода."
locale: "ru"
canonicalId: "getting-started/installation"
canonicalSha256: "25bb3711960fa006"
slug: "/ru/docs/getting-started/installation"
---

# Установка {#installation}

Verum поставляется в виде **единого бинарного файла** — `verum` — который включает в себя
компилятор, интерпретатор байткода, AOT-бэкенд LLVM, сервер LSP, Studio,
средство форматирования и инструмент запуска тестов.

## Быстрая установка (30 секунд) {#quick-install-30-seconds}

Скачайте ежедневный предсобранный бинарный файл из скользящего релиза
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev)
и проверьте работу `verum --version`:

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

Нужны команды для **Windows PowerShell**, **Linux ARM64**, **Intel macOS** или
проверки контрольной суммы SHA-256? Перейдите к разделу
**[Dev-сборки (скользящий релиз)](#dev-builds-rolling-release)**.
Хотите скомпилировать инструментарий самостоятельно? Перейдите к разделу
**[Сборка из исходного кода](#build-from-source)**. Требования к разделяемым библиотекам
при чистой установке ОС описаны в разделе
**[состояние зависимостей](#what-the-verum-binary-itself-links-against)**.

:::info{title="Предрелизный статус, но ежедневные готовые сборки"}

Для Verum ещё не создан версионированный тег `0.1.0` — язык по-прежнему
находится в активной разработке. Вместо этого задача непрерывной интеграции
публикует **скользящий `dev`-релиз**: вся матрица платформ пересобирается по
ежедневному расписанию, и единственный тег
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev)
принудительно переносится на свежесобранный коммит, так что его артефакты
всегда соответствуют недавнему коммиту из `main`. Это самые свежие сборки —
ожидайте быстрых изменений ото дня ко дню. Подробнее см. в разделе
**[Dev-сборки](#dev-builds-rolling-release)** ниже.

Версионированные архивы (`verum-v0.1.0-<triple>.tar.gz`) будут выпускаться через
[рабочий процесс релиза](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml),
когда появится первый тег `v*`; раздел
[Версионированные релизы](#versioned-releases-once-tagged) сохранён
как перспективная справка для этого сценария.
:::

## Поддерживаемые платформы {#supported-platforms}

Скользящий `dev`-релиз ежедневно собирает **шесть** целевых триплетов.
Пять из них не являются экспериментальными; сборка Windows-on-ARM выполняется
по принципу «насколько возможно» (best-effort) и иногда может отсутствовать
среди артефактов конкретного дня.

| Платформа | Целевой триплет | Dev-сборка |
|-----------|-----------------|------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ ежедневно |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ ежедневно |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ ежедневно |
| macOS Intel | `x86_64-apple-darwin` | ✅ ежедневно |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ ежедневно |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ экспериментальная |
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
| Embedded / bare-metal | Без ОС-среды выполнения | `Reset_Handler` |
| WASM-WASI | Импорты хоста WASI | `_start` |

`NoLibcConfig` описывает конфигурацию нативного компоновщика, однако некоторые
вызовы компоновки через драйвер компилятора всё ещё могут использовать библиотеки по
умолчанию, а для отдельных платформенных путей сохраняется работа по миграции.
Обычный вывод чисел теперь использует собственный форматер и общий целеориентированный
модуль записи; сфокусированные проверки сгенерированного кода не сертифицируют
каждый путь времени выполнения или опубликованный бинарник. Поэтому выбор AOT
или флага `--static-link` сам по себе не доказывает соответствие требованиям без libc.
Проверяйте фактический результат с помощью [процедуры верификации](/ru/docs/architecture/no-libc-architecture#5-verification-procedure).
Утверждение о статическом ELF требует инспекции полученного ELF-файла, а не
экстраполяции из целевого триплета или успешной компиляции.

## Dev-сборки (скользящий релиз) {#dev-builds-rolling-release}

Самый быстрый способ запустить Verum сегодня — скачать предсобранный бинарник из
скользящего релиза [`dev`](https://github.com/verum-lang/verum/releases/tag/dev).
Вам не нужно компилировать LLVM или Verum для использования скачанного артефакта,
но его [требования к разделяемым библиотекам](#what-the-verum-binary-itself-links-against)
по-прежнему действуют.

**Как устроен `dev`-релиз.** Задача GitHub Actions пересобирает всю матрицу из
шести целевых платформ **раз в день (в 06:00 UTC)** — и по запросу после важного
исправления — затем принудительно перемещает единственный тег `dev` на собранный
коммит и заменяет все артефакты. Таким образом, в релизе всегда находятся бинарники
ровно одного недавнего коммита из `main`, обновляемые ежедневно. Новые объекты
релизов не накапливаются, пока язык находится на стадии до `0.1.0`.

:::caution{title="Это снимки разработки"}
Бинарники `dev` отслеживают вершину ветки `main` и могут менять поведение день
ото дня. Они отлично подходят для знакомства с языком и отслеживания прогресса,
но зафиксируйте сборку из исходного кода, если проекту нужна стабильная точка опоры.
Гарантий обратной совместимости между dev-сборками пока нет.
:::

Каждый запуск публикует для каждого триплета архив `verum-dev-<triple>.tar.gz`
(Linux / macOS) или `verum-dev-<triple>.zip` (Windows), а также соответствующий
файл `.sha256`. Бинарник внутри — это описанный [выше](#what-the-verum-binary-itself-links-against)
инструментарий `verum`.

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Для Linux ARM64 замените `x86_64-unknown-linux-gnu` →
`aarch64-unknown-linux-gnu` во всех URL.

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper помещает скачанные бинарники в карантин; снимите xattr:
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Для Intel macOS замените `aarch64-apple-darwin` → `x86_64-apple-darwin`.

### Windows (x64) {#windows-x64}

Скачайте `verum-dev-x86_64-pc-windows-msvc.zip` и его файл `.sha256` из
[`dev`-релиза](https://github.com/verum-lang/verum/releases/tag/dev),
проверьте контрольную сумму и добавьте `verum.exe` в `PATH`:

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# Проверка (сравните два хеша):
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# Добавьте $env:USERPROFILE\verum в PATH, затем выполните:
verum --version
```

Сборка Windows-on-ARM (`aarch64-pc-windows-msvc`) выполняется по принципу
best-effort и в некоторые дни может отсутствовать — если артефакта нет,
воспользуйтесь сборкой из исходного кода (через WSL2).

### Поддержание актуальной версии {#staying-current}

Команды `verum upgrade` не существует. Чтобы перейти на последнюю dev-сборку,
повторно скачайте архив для вашей платформы и замените бинарный файл на месте —
приведённые выше URL `dev` всегда указывают на новейшую ежедневную сборку.
Уже запущенные процессы сохраняют открытым старый inode до перезапуска.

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
  по умолчанию (`verification`, `parallel-compilation`, `incremental`,
  `profiling`, `distributed-cache`, `redis-cache`, `ipfs`).

Все видимые пользователю возможности включены по умолчанию — запоминать флаг
включения вроде `--features verification` не требуется. Отключайте отдельные
возможности, только если у вас есть конкретная причина собрать урезанный
бинарник (например, `--no-default-features --features parallel-compilation` для
сборки без верификации).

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

Вы должны увидеть версию `0.1.0` и строку о компоновке с LLVM 21.x в выводе
`verum info --all`.

### Урезанные сборки (исключение выбранных возможностей) {#stripped-builds-omit-selected-features}

Сборка по умолчанию включает все видимые пользователю возможности. Если вам
по конкретной причине нужно исключить часть из них (CI-контейнеры без SMT-решателей,
встраиваемые инструментарии и т. п.), передайте `--no-default-features` и
включите обратно только нужное подмножество:

```bash
# Сборка без верификации — отключает `verum verify` и проверку типов-уточнений.
# `verum run` / `check` / `test` / REPL продолжают работать.
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM компонуется всегда (бэкенд кодогенерации не вынесен за флаг возможностей);
чтобы полностью пропустить сборку LLVM, сейчас необходимо указать предсобранный
LLVM через `VERUM_LLVM_DIR` или использовать теги с предсобранными бинарниками.

## Версионированные релизы (после появления тегов) {#versioned-releases-once-tagged}

Когда будет отправлен первый тег `v*`,
[рабочий процесс релиза](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)
опубликует обычный (не предрелизный) релиз на GitHub со сгенерированными
примечаниями и по одному архиву на каждый триплет, используя ту же матрицу из
шести платформ и ту же упаковку, что и dev-сборки — изменится только строка
версии в имени файла:

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS, например verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

Каждый архив поставляется с соответствующим файлом `.sha256`, а релиз
дополнительно содержит общий файл `SHA256SUMS`. Установка полностью аналогична
[шагам для dev-сборок](#dev-builds-rolling-release) выше — подставьте
версионированный URL (`.../releases/download/<tag>/verum-<tag>-<triple>...`)
вместо URL `dev`. Пока первый тег не создан, используйте dev-сборку или сборку
из исходного кода; версионированные URL возвращают 404.

## Проверка установки {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

Для получения подробной информации о сборке, бэкенде и возможностях используйте `verum info --all`:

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

Команды `verum info --features` и `verum info --llvm` сужают вывод до
одного нужного раздела.

### Проверка состояния установки {#check-installation-health}

```bash
verum doctor
```

Эта команда проверяет версию компилятора, пользовательский каталог, кэши,
контент-хранилище, грамматику разрешений и lock-файл проекта, если он присутствует.
Используйте `verum doctor --json` для получения машиночитаемого отчёта. См.
[Диагностика состояния CLI](/ru/docs/tooling/cli#health-diagnostics-verum-doctor).

### Диагностика стека верификации {#diagnose-the-verification-stack}

Используйте **`verum smt-info`** для диагностики решателя:

```bash
verum smt-info
```

Команда сообщает о доступности SMT-решателей, резервной маршрутизации и
текущих настройках таймаутов по модулям. Если проверка типов-уточнений или
обязательств `@verify(formal)` ведёт себя некорректно, начните отсюда.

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

Компилятор принимает флаг `--target <triple>` в команде `verum build`,
который передаёт триплет напрямую в генератор кода LLVM:

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

На сегодняшний день **нет команд `verum target list`**, **`verum target add`**
и **`verum sdk install`**. На практике это означает:

- Строка триплета не валидируется на уровне CLI — если вы передадите триплет,
  неизвестный бэкенду, ошибку выдаст LLVM.
- Финальная компоновка требует платформенного инструментария (`ld`, `lld` или
  компоновщика целевой платформы) и любого SDK/sysroot, нужного этой платформе.
  Они не поставляются вместе с `verum`; установите их через системный менеджер
  пакетов или стандартную настройку кросс-компиляции.
- Для embedded / WASM задайте `[cross_compile]` и `[llvm]` в `verum.toml`
  (см. ниже), чтобы зафиксировать целевой CPU и его возможности.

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
default_strategy = "static"      # runtime | static | fast | complexity_typed | formal | proof | thorough | reliable | certified | coherent_static | coherent_runtime | coherent | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # необязательно — переопределяет хост
target_cpu     = "native"
target_features = []

[build]
# параметры сборки
```

Другие поддерживаемые секции: `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, `[debug]`. Указывать нужно только те поля, которые вы
переопределяете; значения по умолчанию встроены.

Фиксация конкретной версии `verum` внутри манифеста пока не реализована —
вместо этого фиксируйте версию бинарного файла на этапе установки.

## Интеграция с IDE {#ide-integration}

### VS Code {#vs-code}

Установите расширение **Verum Language Support**:

```
ext install verum-lang.verum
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

Удалите компилятор тем же способом, которым устанавливали его:

```bash
# Если устанавливали через cargo install:
cargo uninstall verum_cli

# Если копировали в /usr/local/bin:
sudo rm /usr/local/bin/verum
```

Пользовательский каталог `~/.verum/` остаётся после удаления компилятора.
Он может содержать настройки, ключи подписи, статистику верификации, кэши
(включая скомпилированные исполняемые файлы скриптов) и опциональные SDK
исходного кода стандартной библиотеки, установленные через `verum stdlib install`.
Сохраните нужные настройки или ключи перед удалением этого каталога. Исходные
файлы проектов хранятся в своих собственных каталогах.

## Устранение неполадок {#troubleshooting}

### `404: Not Found` по URL архива релиза {#404-not-found-on-the-release-archive-url}

Если **версионированный** URL (`.../releases/download/v0.1.0/...`) возвращает 404,
такого тега ещё не существует — ни один релиз `v*` ещё не выпущен. Используйте
**[dev-сборку](#dev-builds-rolling-release)** или
**[сборку из исходного кода](#build-from-source)**.

Если **dev**-URL (`.../releases/download/dev/verum-dev-<triple>...`) возвращает 404,
проверьте, что триплет в имени файла точно соответствует вашей платформе
(например, `x86_64-unknown-linux-gnu`, а не `linux-x86_64`) — имена артефактов
используют полные целевые триплеты LLVM. Экспериментальный артефакт
`aarch64-pc-windows-msvc` также может действительно отсутствовать в тот день,
когда его ветка сборки завершилась неудачей; в этом случае соберите из исходного кода.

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

Если у вас уже есть совместимое с Verum дерево LLVM 21 (соответствующее
конфигурации проектов, целей и `MinSizeRel` из `llvm/llvm.toml`), пропустите
автоматическую сборку, экспортировав `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Каталог должен содержать `bin/llvm-config`; при запуске сборка проверяет
мажорную версию и отклоняет всё старше 21.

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

(Когда начнут поставляться предсобранные архивы.) Gatekeeper блокирует скачанный
бинарный файл. Снимите атрибут карантина:

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

Бинарного файла нет в `$PATH`. Либо переустановите его в `/usr/local/bin`
(который входит в `$PATH` по умолчанию как в Linux, так и в macOS), либо
добавьте использованный каталог в `PATH`:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### Истекает таймаут SMT-верификации {#smt-verification-times-out}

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
