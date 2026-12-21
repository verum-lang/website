---
sidebar_position: 9
title: "Пакеты (cog)"
description: "Библиотечные API Verum для разбора манифестов, инспекции скомпилированных архивов, подписей и разрешения зависимостей."
status: regression-only
locale: "ru"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/ru/docs/stdlib/cog"
---

# `core.cog` — подсистема инструментария Cog {#core-cog-cog-tooling-subsystem}

`core.cog` предоставляет библиотечные API Verum для разбора манифестов,
инспекции скомпилированных архивов `.vbca`, подписания байтов манифеста и
исходников, а также разрешения зависимостей.

Пакетный CLI хоста использует реализации на Rust в
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Он публикует тарболы с исходниками через
[рабочий процесс пакетов](/ru/docs/tooling/cog-packages). Эти библиотечные API
имеют отдельные схемы и границы интеграции; их наличие не означает, что их
использует какая-либо команда CLI или сервис реестра.

## Структура {#layout}

| Файл | Содержимое |
|---|---|
| `mod.vr` | реэкспорты |
| `manifest.vr` | парсер и форматтер `CogManifest` |
| `archive.vr` | инспекция заголовка `.vbca`, индекса модулей и полезной нагрузки |
| `sign.vr` | подписи Ed25519 над хэшами манифеста и исходников |
| `resolve.vr` | разрешение зависимостей в стиле Pubgrub |

## Манифест {#manifest}

Таблица идентификации называется `[cog]`, а не `[package]`, и зависимости
представляют собой ОТОБРАЖЕНИЕ (MAP) имени в спецификацию, а не список,
несущий собственное имя. Полей `build`, `publish` и `workspace` нет.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // таблица `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // произвольная таблица `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // выражение SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // напр., "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Имя является КЛЮЧОМ ОТОБРАЖЕНИЯ, поэтому спецификация его не повторяет,
// а ограничение версии необязательно, так как источник path/git/workspace
// несёт свою версию неявно.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` разбирает TOML в `Result<CogManifest, ManifestError>`;
`parse_value(&value)` принимает уже существующий `ConfigValue`.
`format_text(&manifest)` возвращает `Result<Text, ManifestError>`, а
`format_value(&manifest)` формирует `ConfigValue`. Отсутствие обязательных полей
возвращает `ManifestError.MissingField`. Поле `default_features` заполняется из
ключа `"default"` внутри `[features]`, отсутствующие или нераспознанные значения
`[language].profile` по умолчанию переходят к `LanguageProfile.Application`, а
`is_valid_cog_name(&name)` проверяет синтаксис `CogName` явно (`parse_text` не
вызывает эту проверку для разобранных имён).

Библиотека читает `[dev-dependencies]` и `[build-dependencies]`, тогда как
[манифест CLI хоста](/ru/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
использует подчёркивания. Библиотека также представляет позависимые источники
реестра и рабочего пространства, которые парсер зависимостей CLI отклоняет. При
создании инструментов рассматривайте их как разные схемы; преобразование между
ними требует явной валидации каждого поля.

Исходный код: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Формат архива (`.vbca`) {#archive-format-vbca}

32-байтовый заголовок в порядке байтов little-endian содержит магическое число
`VBCA`, старшую и младшую версии, флаги, количество модулей, смещение индекса
и размер индекса. Версия 1.0 хранит полезные нагрузки модулей между заголовком
и индексом. Более старые писатели версии 1.0 оставляли размер индекса равным
нулю. Читатели могут определить его протяжённость по длине файла.

Каждая запись индекса содержит имя в UTF-8 с предшествующей 32-битной длиной
в байтах, три беззнаковых 64-битных поля (смещение полезной нагрузки,
сохранённый размер и хэш содержимого), а также 32-битное число зависимостей с
последующими 32-битными индексами модулей. Писатель вычисляет хэш модуля из
первых восьми байтов дайджеста BLAKE3 исходного модуля, интерпретируемых как
little-endian `UInt64`.

| Флаг заголовка | Значение |
| --- | --- |
| Стандартная библиотека | 0x01 |
| Сжатые полезные нагрузки | 0x02 |
| Отладочная информация | 0x04 |
| Карта исходников | 0x08 |
| Имена полей удалены | 0x10 |
| Имена вариантов удалены | 0x20 |
| Ограничения удалены | 0x40 |
| Детали протоколов удалены | 0x80 |

`read_header(&bytes)` возвращает `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` валидирует индекс, включая имена UTF-8,
дублирующиеся имена, индексы зависимостей и границы полезной нагрузки, возвращая
`Result<CogArchive, ArchiveError>`. Полученный `CogArchive` предоставляет
`header()` и `sha256()` — строковый SHA-256 всего входа в нижнем регистре в
шестнадцатеричной записи. `find_module` возвращает `Maybe<&ModuleEntry>`, а
`module_bytes` возвращает `Maybe<&List<Byte>>`, заимствуя сохранённые байты,
включая префикс сжатия в сжатом архиве. `total_payload_size` суммирует
сохранённые размеры. Вспомогательные функции проверки флагов заголовка
`is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map` и `is_stripped`
инспектируют `ArchiveHeader.flags`.

`dependency_graph` отображает имена модулей в имена их зависимостей.
`topological_order` возвращает `Result<List<Text>, Text>` в порядке «сначала
зависимости» и сообщает о циклах. Асинхронная функция `read_archive(&path)`
читает через `core.io.file.read_async`. Файловые ошибки несут исходную
`StreamError` в `ArchiveError.IoFailure`, чтобы вызывающая сторона могла
проверить её `kind()`.

[Читатель на Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
и [писатель архивов](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Подписание Ed25519 {#ed25519-signing}

Модуль подписания принимает канонические байты JSON манифеста и байты
исходного архива по отдельности:

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` содержит `public_key`, `signature`, `manifest_sha256`,
`source_sha256` и `signed_at`. Подписываемое сообщение представляет собой
конкатенацию двух сырых дайджестов SHA-256, где первым идёт дайджест манифеста.
Каноническое представление JSON передаёт вызывающая сторона; функция
подписания не канонизирует JSON. Временная метка записывается в конверт и не
входит в подписываемое сообщение.

`verify_cog` заново вычисляет оба дайджеста, сравнивает их с конвертом и
проверяет подпись по его открытому ключу. Вызывающая сторона обязана отдельно
установить, что этот ключ принадлежит авторизованному издателю.
`verify_cog_precomputed_hashes` принимает два готовых дайджеста `&[Byte; 32]` и
пропускает хэширование входных байтов; ответственность за происхождение этих
дайджестов лежит на вызывающей стороне. `signing_message` вычисляет и возвращает
64-байтовую полезную нагрузку из конкатенации двух дайджестов, подписываемую
функцией `sign_cog`.

Эти библиотечные подписи не принимаются
[протоколом публикации исходников](/ru/docs/tooling/cog-packages#source-archive).

Исходный код: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Разрешение зависимостей {#dependency-resolution}

Разрешение выполняется асинхронно и получает информацию о пакетах от
`DependencyProvider`:

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

Провайдер реализует `list_versions` и `get_dependencies`. Он также может
управлять приоритетом пакетов и выбором версий. Решатель использует диапазоны
версий, распространение ограничений и объяснения конфликтов для выбора
конкретных версий. Он не скачивает и не аутентифицирует байты архивов.

`range_from_constraint(&requirement, available)` принимает каталог провайдера
по значению. Он возвращает по одному одноэлементному интервалу для каждого
различного приоритета версии, принимаемого `matches_default`. Каталог может
быть несортированным и содержать дубликаты. Для требования вроде `1.2.*`
каталог, содержащий только `1.2.1` и `1.2.3`, даёт эти две точки. Более
поздний выпуск `1.2.2` становится доступным для выбора, когда вызывающая
сторона вычисляет требование по обновлённому каталогу. Допуск предрелизов
следует за каждой альтернативой в разобранном требовании.

Его запись `Dependency` содержит только пакет и диапазон версий. Активация
возможностей (features) и политика зависимостей разработки должны быть
обработаны до формирования этих рёбер; в возвращаемом `Lockfile` они не
представлены. Это библиотечное значение также отличается от дисковой схемы
lock-файла CLI хоста.

Исходный код: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Статус {#status}

| Файл | Статус |
|---|---|
| `mod.vr` | **без документации** — реэкспорты — набора тестов соответствия пока нет |
| `manifest.vr` | **только регрессионные тесты** — разбор и форматирование манифестов — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **не верифицировано** — чтение архивов — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **не верифицировано** — подпись + проверка Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **не верифицировано** — разрешение под управлением провайдера; политика возможностей и рёбер разработки остаётся на ответственности вызывающей стороны — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Границы интеграции {#integration-boundaries}

При работе с CLI обращайтесь к
[справочнику манифеста хоста](/ru/docs/reference/verum-toml) и
[командам работы с пакетами](/ru/docs/tooling/cog-packages).
При создании инструментов на Verum используйте типы и объявления исходного
кода этой библиотеки. Тот факт, что парсер, читатель архивов, решатель или
вспомогательная функция подписи проходят собственные проверки, не означает
наличия полного рабочего процесса публикации, установки и сборки.
