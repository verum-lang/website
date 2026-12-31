---
sidebar_position: 9
title: cog
description: "Библиотечные API Verum для манифестов пакетов (verum.toml), инспекции скомпилированных архивов .vbca, конвертов подписей Ed25519 и разрешения зависимостей PubGrub."
status: partial
status_detail: "Тесты соответствия интерпретатора проходят для core.cog.{manifest,sign,resolve} (разбор манифестов и круговое преобразование TOML, подписание/проверка Ed25519 и аксессоры CogSignature, а также алгебра PubGrub VersionRange/Term/PartialSolution с Dependency). Полное декодирование .vbca функцией read_header и асинхронный цикл resolve() в интерпретаторе отслеживаются отдельно, и эти библиотечные API остаются отделёнными от реализаций хостового CLI на Rust."
locale: "ru"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/ru/docs/stdlib/cog"
---

# `core.cog` — подсистема инструментария Cog {#core-cog-cog-tooling-subsystem}

**Уровень:** Ring 4 (`language-services`) · **Монтирование:** `mount core.cog.*;` или по подмодулям `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` предоставляет библиотечные API на чистом Verum для разбора и
форматирования манифестов пакетов, инспекции скомпилированных байткод-архивов
`.vbca`, создания и проверки конвертов подписей Ed25519 над манифестами и
архивами исходного кода, а также запуска решателя зависимостей в стиле PubGrub.

Пакетный CLI хоста использует реализации на Rust в
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)
и публикует тарболы с исходниками через
[рабочий процесс пакетов](../tooling/cog-packages.md). Эти библиотечные API
имеют независимые схемы и границы интеграции; их наличие не означает, что
команда CLI или сервис реестра вызывают их напрямую.

## Выбор API cog {#choosing-a-cog-api}

| Задача | Что использовать | Модуль |
| --- | --- | --- |
| Разбор, валидация и форматирование манифестов `verum.toml` с секцией `[cog]` на чистом Verum | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Инспекция заголовков скомпилированных архивов `.vbca`, таблиц модулей и графов зависимостей | `ArchiveHeader`, `ModuleEntry`, ридеры `.vbca` | `core.cog.archive` |
| Подписание и проверка конвертов Ed25519 поверх дайджестов SHA-256 манифеста и архива исходников | `CogSignature`, вспомогательные функции подписания и проверки | `core.cog.sign` |
| Разрешение ограничений версий с помощью алгебры диапазонов PubGrub и объяснений конфликтов | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Сборка, тестирование и публикация пакетов из командной строки | Хостовый CLI `verum` ([рабочий процесс пакетов](../tooling/cog-packages.md)) | Хостовый инструментарий (`verum_cli`) |

## Быстрый старт {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## Структура модуля {#module-layout}

| Подмодуль | Назначение |
| --- | --- |
| `core.cog` (`mod.vr`) | Плоские реэкспорты `manifest`, `archive`, `sign` и `resolve` |
| `core.cog.manifest` | Парсер, валидатор и форматтер TOML/`ConfigValue` для `CogManifest` |
| `core.cog.archive` | Инспекция заголовка `.vbca`, индекса модулей, полезной нагрузки и графа зависимостей |
| `core.cog.sign` | Конверты подписей Ed25519 поверх дайджестов SHA-256 манифеста и архива исходников |
| `core.cog.resolve` | Решатель зависимостей PubGrub, алгебра множеств диапазонов версий и объяснения конфликтов |

## Манифест {#manifest}

Таблица идентификации называется `[cog]` (а не `[package]`), а зависимости
представляют собой карты от имени пакета к `DependencySpec`. Полей верхнего
уровня `build`, `publish` или `workspace` нет.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### Функции и ошибки манифеста {#manifest-functions-and-errors}

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Разбирает текст TOML через `core.configuration.toml` и делегирует в `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Декодирует существующую таблицу `ConfigValue` в `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Форматирует `CogManifest` в отформатированный TOML (комментарии не сохраняются) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Сериализует `CogManifest` в `ConfigValue` (использует краткую строковую форму для канонических спецификаций реестра) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Явно проверяет `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` (`parse_text` не запускает её автоматически) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Возвращает `"application"`, `"systems"` или `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Разбирает тег профиля (`parse_value` при отсутствии или неизвестном теге выбирает `LanguageProfile.Application`) |

| Вариант `ManifestError` | Причина |
| --- | --- |
| `InvalidToml(Text)` | Синтаксическая ошибка TOML или сбой сериализации |
| `MissingField(Text)` | Отсутствует обязательная таблица или поле (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Значение имеет неверный тип `ConfigValue` (`ManifestError` реализует `Display` и `Debug`) |
| `InvalidName(Text)` | Некорректное имя пакета |
| `InvalidVersion(Text)` | Ошибка `SemVer.parse` в `cog.version` |
| `InvalidConstraint(Text)` | Недопустимое ограничение `SemVerConstraint` у зависимости |
| `InvalidLanguageProfile(Text)` | Недопустимый профиль языка |
| `InvalidDependencySource(Text)` | Некорректный источник зависимости |
| `InvalidLicense(Text)` | Некорректное выражение лицензии SPDX |

Примечания к семантике разбора:

- `default_features` извлекается из ключа `"default"` внутри `[features]`.
- В табличной форме спецификации зависимости приоритет источников: `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- Библиотека читает `[dev-dependencies]` и `[build-dependencies]` (через дефис), тогда как [манифест хостового CLI](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) использует подчёркивания и отклоняет покомпонентные поля `registry`/`workspace`. Рассматривайте их как различные схемы при связывании инструментов.

Исходный код: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Формат архива (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Архив VBCA v1.0 состоит из 32-байтового заголовка в формате little-endian,
сохранённых полезных нагрузок модулей и завершающего индекса модулей. Каждая
запись индекса хранит 32-битную длину имени в UTF-8 и байты имени, три
64-битных беззнаковых поля (смещение полезной нагрузки, сохранённый размер,
хеш содержимого — первые 8 байт дайджеста BLAKE3, интерпретированные как
little-endian `UInt64`) и 32-битное число зависимостей, за которым следуют
32-битные индексы модулей. Старые генераторы v1.0 оставляли `index_size`
равным `0`; в этом случае индекс продолжается до конца файла (EOF).

### Константы и флаги {#constants-and-flags}

| Константа | Значение | Назначение |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Поддерживаемая мажорная версия формата |
| `ARCHIVE_VERSION_MINOR` | `0` | Поддерживаемая минорная версия формата |
| `ARCHIVE_HEADER_SIZE` | `32` | Фиксированный размер заголовка в байтах |
| `FLAG_IS_STDLIB` | `0x01` | Архив стандартной библиотеки |
| `FLAG_COMPRESSED` | `0x02` | Полезные нагрузки имеют сжатие |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Включены отладочные метаданные |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Включена карта исходников |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Удалены имена полей записей |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Удалены имена вариантов сумм |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Удалены ограничения |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Удалены детали протоколов |

### Типы и варианты ошибок {#types-and-error-variants}

| Тип | Поля / методы |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (64-символьный hex в нижнем регистре SHA-256 всего архива) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, метод `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Функции работы с архивом {#archive-functions}

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Дешёвая проверка только заголовка (магическое число, версия, ограничение числа модулей) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Проверяет весь индекс (UTF-8, дубликаты имён, границы зависимостей и нагрузок), копирует полезные нагрузки, вычисляет SHA-256 архива |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Асинхронно читает файл через `core.io.file.read_async` и декодирует; ошибки ввода-вывода возвращаются в `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Линейный поиск по полному квалифицированному имени модуля |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Заимствует сохранённые байты полезной нагрузки (включая префикс сжатия при установленном `FLAG_COMPRESSED`) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Суммирует `data_size` по всем записям модулей |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Преобразует индексные зависимости в имена модулей |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Топологическая сортировка «зависимости первыми»; при цикле возвращает `Result.Err` с указанием цикла |
| Вспомогательные функции флагов | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Проверки битовых масок над `ArchiveHeader.flags` |

Исходный код: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) и [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Подпись Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` связывает манифест и архив исходников единой подписью Ed25519
поверх 64-байтовой конкатенации `SHA-256(manifest_canonical_json) || SHA-256(source_archive)`.
Каноническое JSON-представление передаёт вызывающий код; `sign_cog` не
канонизирует JSON. Временная метка `signed_at` является метаданными конверта
и не входит в подписываемое сообщение.

### Типы {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // приватное; открытый ключ Ed25519 (hex)
    signature:       Text { self.len() == 128 },  // приватное; подпись Ed25519 (hex)
    manifest_sha256: Text { self.len() == 64 },   // приватное; SHA-256 канонического JSON манифеста
    source_sha256:   Text { self.len() == 64 },   // приватное; SHA-256 архива исходников
    signed_at:       Rfc3339Time,                 // приватное
};
```

`CogSignature` также реализует `Clone` и предоставляет доступные только для чтения аксессоры `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` и `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` реализует `Display` и `Debug`.

| Вариант `CogSignatureError` | Значение |
| --- | --- |
| `InvalidPublicKey(Text)` | Неверная длина hex-ключа или некорректный hex |
| `InvalidSignature(Text)` | Неверная длина hex-подписи или некорректный hex |
| `InvalidManifestHash(Text)` | Некорректный дайджест манифеста |
| `InvalidSourceHash(Text)` | Некорректный дайджест исходников |
| `HashMismatch { public expected, public computed }` | Вычисленный или переданный дайджест не совпадает с конвертом |
| `SignatureFailed(Ed25519Error)` | Ошибка базового подписания Ed25519 |
| `VerificationFailed` | Криптографическая проверка подписи Ed25519 не прошла |
| `EncodingError(Text)` | Ошибка кодирования конверта |

### Функции {#functions}

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Вычисляет оба дайджеста SHA-256, подписывает их 64-байтовую конкатенацию и проставляет `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Независимо пересчитывает оба дайджеста, проверяет `HashMismatch`, декодирует hex ключа/подписи и выполняет строгую проверку Ed25519 |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Проверяет конверт по переданным вызывающим 32-байтовым дайджестам без повторного хеширования входных байтов |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Возвращает точную 64-байтовую конкатенацию дайджестов, подписываемую `sign_cog` |

Вызывающий код обязан независимо проверить доверие издателю, сравнив `sig.public_key()` с закреплённым или доверенным ключом издателя наряду с криптографической проверкой. Эти библиотечные конверты отличаются от [протокола публикации исходников](../tooling/cog-packages.md#source-archive).

Исходный код: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Разрешение зависимостей (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` реализует асинхронный решатель ограничений PubGrub:
каноническую алгебру множеств диапазонов версий, положительные и отрицательные
термы, вывод несовместимостей на основе конфликтов с обратными переходами
(backjumping) и структурированные объяснения конфликтов.

### Базовые типы и протокол {#core-types-and-protocol}

| Тип | Форма / варианты | Роль |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Непрозрачный идентификатор пакета (обычный или `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Граница интервала |
| `Interval` | `{ lo: Bound, hi: Bound }` | Одиночный связный интервал версий |
| `VersionRange` | `{ public intervals: List<Interval> }` | Канонический отсортированный список непересекающихся, несмежных интервалов |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(приватные поля)* | Положительное (должно быть в `range`) или отрицательное (должно быть вне `range`) ограничение |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(приватные поля вариантов)* | Узел дерева вывода для человекочитаемых объяснений конфликтов |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(приватные поля)* | Дизъюнкт конфликта (конъюнкция термов, несовместных одновременно) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(приватные поля вариантов)* | Запись в стеке частичного решения |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(приватные поля)* | Текущая запись решений решателя и выводов единичной пропагации |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, конструктор `Dependency.new(package, constraint)`) | Одиночное ребро зависимости, возвращаемое провайдером |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Ответ провайдера для `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Сбой провайдера, пробрасываемый внутри `ResolveError.Provider` |
| `DependencyProvider` | Протокол: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, по умолчанию `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), по умолчанию `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (наибольшая допустимая) | Граница между чистой логикой решателя и индексами/кэшами пакетов |
| `Lockfile` | Аксессоры `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Разрешённая транзитивная карта «пакет → версия» (без корня) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Неразрешимый граф зависимостей или сбой провайдера |

### Алгебра и функции решателя {#algebra-and-solver-functions}

| Группа | Функции |
| --- | --- |
| Конструкторы диапазонов | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Предикаты и операции диапазонов | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Термы | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Несовместимости | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Частичные решения | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Решатель верхнего уровня | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` принимает каталог провайдера
по значению (неотсортированные списки и дубликаты нормализуются) и формирует
по одному одноэлементному интервалу на каждый уникальный приоритет, принятый
`matches_default`, сохраняя правила предрелизов для каждой ветви.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` хранит только имя пакета и `VersionRange`: унификацию фич и
фильтрацию dev-зависимостей вызывающий код должен выполнить до генерации рёбер,
а `Lockfile` не загружает и не проверяет байты архивов.

Исходный код: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Статус {#status}

| Подмодуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (зонтичные реэкспорты проверенных подмодулей) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) и [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — покрыты константы бинарного формата, флаги и `IoFailure`/`io_error_kind`; полное декодирование `.vbca` через `read_header` в интерпретаторе отслеживается отдельно |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — покрыты `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` и `Dependency`; асинхронный цикл `resolve()` в интерпретаторе отслеживается отдельно |

## Границы интеграции {#integration-boundaries}

При работе с CLI `verum` используйте [справочник манифеста хоста](../reference/verum-toml.md)
и [команды пакетов](../tooling/cog-packages.md). Используйте `core.cog` при
создании инструментов, реестров или валидаторов на чистом Verum. Прохождение
модульных проверок на отдельном парсере, читателе архивов, инструменте подписи
или решателе не доказывает сквозного рабочего процесса публикации, установки и
сборки.

## См. также {#see-also}

- [Справочник манифеста Cog (`verum.toml`)](../reference/verum-toml.md) — схема манифеста хостового CLI.
- [Пакеты Cog](../tooling/cog-packages.md) — рабочий процесс публикации и установки в CLI.
- [`core.configuration`](./configuration.md) — `ConfigValue` и адаптер TOML, используемый в `core.cog.manifest`.
- [`core.security`](./security.md) — примитивы Ed25519, используемые в `core.cog.sign`.
- [`core.hash`](./hash.md) — хеширование SHA-256, используемое в `core.cog.archive` и `core.cog.sign`.
