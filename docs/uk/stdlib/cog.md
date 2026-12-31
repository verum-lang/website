---
sidebar_position: 9
title: cog
description: "Бібліотечні API Verum для маніфестів когів (verum.toml), інспектування скомпільованих архівів .vbca, конвертів підписів Ed25519 та розв’язання залежностей за PubGrub."
status: partial
status_detail: "Тести відповідності інтерпретатора проходять для core.cog.{manifest,sign,resolve} (розбір маніфестів і кругові перетворення TOML, підписання/перевірка Ed25519 та аксесори CogSignature, а також алгебра PubGrub VersionRange/Term/PartialSolution із Dependency). Повне декодування .vbca функцією read_header і асинхронний цикл resolve() в інтерпретаторі відстежуються окремо, а ці бібліотечні API залишаються відокремленими від Rust-реалізацій хостового CLI."
locale: "uk"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/uk/docs/stdlib/cog"
---

# `core.cog` — підсистема інструментарію Cog {#core-cog-cog-tooling-subsystem}

**Рівень:** Кільце 4 (`language-services`) · **Підключення:** `mount core.cog.*;` або по підмодулях `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` надає бібліотечні API чистою мовою Verum для розбору й форматування маніфестів когів, інспектування скомпільованих архівів байткоду `.vbca`, створення й перевірки конвертів підписів Ed25519 над маніфестами й архівами вихідного коду та запуску розв’язувача залежностей у стилі PubGrub.

Хостовий пакетний CLI використовує реалізації на Rust у [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) і публікує тарболи вихідного коду через [пакетний робочий процес](/uk/docs/tooling/cog-packages). Ці бібліотечні API мають незалежні схеми та межі інтеграції; їхня наявність не означає, що команда CLI чи сервіс реєстру викликає їх безпосередньо.

## Вибір API cog {#choosing-a-cog-api}

| Потреба | Використовуйте | Модуль |
| --- | --- | --- |
| Розбір, валідація та форматування маніфестів `verum.toml` із секцією `[cog]` чистою мовою Verum | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Інспектування заголовків скомпільованих архівів `.vbca`, таблиць модулів і графів залежностей | `ArchiveHeader`, `ModuleEntry`, засоби читання `.vbca` | `core.cog.archive` |
| Підписання або перевірка конвертів Ed25519 над дайджестами SHA-256 маніфесту й архіву вихідного коду | `CogSignature`, допоміжні функції підписання та перевірки | `core.cog.sign` |
| Розв’язання обмежень версій за допомогою алгебри діапазонів PubGrub і пояснень конфліктів | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Збирання, тестування та публікація пакетів із командного рядка | Хостовий CLI `verum` ([пакетний робочий процес](/uk/docs/tooling/cog-packages)) | Хостовий інструментарій (`verum_cli`) |

## Швидкий старт {#quick-start}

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

## Структура модулів {#module-layout}

| Підмодуль | Призначення |
| --- | --- |
| `core.cog` (`mod.vr`) | Плоский реекспорт `manifest`, `archive`, `sign` і `resolve` |
| `core.cog.manifest` | Парсер, валідатор і форматувальник TOML/`ConfigValue` для `CogManifest` |
| `core.cog.archive` | Інспектування заголовка `.vbca`, індексу модулів, корисного навантаження та графа залежностей |
| `core.cog.sign` | Конверти підписів Ed25519 над дайджестами SHA-256 маніфесту та архіву вихідного коду |
| `core.cog.resolve` | Розв’язувач залежностей PubGrub, алгебра множин діапазонів версій і пояснення конфліктів |

## Маніфест {#manifest}

Таблиця ідентичності називається `[cog]` (а не `[package]`), а залежності — це карти від назви пакета до `DependencySpec`. Полів верхнього рівня `build`, `publish` або `workspace` немає.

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

### Функції та помилки маніфесту {#manifest-functions-and-errors}

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Розбирає текст TOML через `core.configuration.toml` і делегує у `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Декодує наявну таблицю `ConfigValue` у `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Форматує `CogManifest` у структурований TOML (коментарі не зберігаються) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Серіалізує `CogManifest` у `ConfigValue` (використовує коротку рядкову форму для канонічних специфікацій реєстру) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Явно перевіряє `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` (`parse_text` не запускає її автоматично) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Повертає `"application"`, `"systems"` або `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Розбирає тег профілю (`parse_value` типово підставляє `LanguageProfile.Application` для відсутніх чи невідомих тегів) |

| Варіант `ManifestError` | Причина |
| --- | --- |
| `InvalidToml(Text)` | Помилка синтаксису або серіалізації TOML |
| `MissingField(Text)` | Відсутня обов’язкова таблиця або поле (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Значення має невідповідний тип `ConfigValue` (`ManifestError` реалізує `Display` і `Debug`) |
| `InvalidName(Text)` | Некоректна назва кога |
| `InvalidVersion(Text)` | Невдача `SemVer.parse` для `cog.version` |
| `InvalidConstraint(Text)` | Невалідний `SemVerConstraint` у залежності |
| `InvalidLanguageProfile(Text)` | Невалідний мовний профіль |
| `InvalidDependencySource(Text)` | Некоректне джерело залежності |
| `InvalidLicense(Text)` | Невалідний вираз ліцензії SPDX |

Примітки щодо семантики розбору:

- `default_features` видобувається з ключа `"default"` усередині `[features]`.
- У табличній формі специфікацій залежностей пріоритет джерел такий: `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- Бібліотека читає `[dev-dependencies]` і `[build-dependencies]` (через дефіс), тоді як [маніфест хостового CLI](/uk/docs/reference/verum-toml#dependencies-devdependencies-builddependencies) використовує підкреслення й відхиляє поодинокі поля `registry`/`workspace` залежності. Розглядайте їх як окремі схеми при поєднанні інструментів.

Джерело: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Формат архіву (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Архів VBCA v1.0 складається з 32-байтового заголовка в порядку little-endian, збережених корисних навантажень модулів та завершального індексу модулів. Кожен запис індексу зберігає 32-бітну довжину імені в UTF-8 та байти імені, три 64-бітні беззнакові поля (зсув корисного навантаження, збережений розмір, хеш вмісту — перші 8 байтів дайджесту BLAKE3, інтерпретовані як `UInt64` у little-endian), а також 32-бітну кількість залежностей, за якою йдуть 32-бітні індекси модулів. Старіші записувачі v1.0 залишали `index_size` рівним `0`; у такому разі індекс простягається до EOF.

### Константи та прапорці {#constants-and-flags}

| Константа | Значення | Призначення |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Підтримувана мажорна версія формату |
| `ARCHIVE_VERSION_MINOR` | `0` | Підтримувана мінорна версія формату |
| `ARCHIVE_HEADER_SIZE` | `32` | Фіксований розмір заголовка в байтах |
| `FLAG_IS_STDLIB` | `0x01` | Архів стандартної бібліотеки |
| `FLAG_COMPRESSED` | `0x02` | Корисні навантаження мають стиснене фреймування |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Включено налагоджувальні метадані |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Включено карту вихідного коду |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Імена полів записів вилучено |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Імена варіантів сум вилучено |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Обмеження вилучено |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Деталі протоколів вилучено |

### Типи та варіанти помилок {#types-and-error-variants}

| Тип | Поля / Методи |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (64-символьний шістнадцятковий SHA-256 у нижньому регістрі всього архіву) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, метод `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Функції для роботи з архівами {#archive-functions}

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Дешева валідація лише заголовка (магічні байти, версія, обмеження кількості модулів) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Перевіряє весь індекс (UTF-8, дублікати імен, межі залежностей, межі корисних навантажень), копіює збережені корисні навантаження, обчислює SHA-256 архіву |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Асинхронно читає файл через `core.io.file.read_async` і декодує; помилки вводу-виводу потрапляють у `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Лінійний пошук за повним кваліфікованим ім’ям модуля |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Запозичує збережені байти корисного навантаження (включно з префіксом стиснення, якщо встановлено `FLAG_COMPRESSED`) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Підсумовує `data_size` за всіма записами модулів |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Перетворює індексні залежності на імена модулів |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Топологічне сортування (залежності першими); повертає `Result.Err` із назвою будь-якого циклу |
| Допоміжні прапорців | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Перевірки бітових масок у `ArchiveHeader.flags` |

Джерело: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) та [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Підписання Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` зв’язує маніфест і архів вихідного коду єдиним підписом Ed25519 над 64-байтною конкатенацією `SHA-256(manifest_canonical_json) || SHA-256(source_archive)`. Викликачі передають канонічне представлення JSON; `sign_cog` не виконує канонізації JSON. Мітка часу `signed_at` є метаданими, що зберігаються в конверті, і не входить до підписуваного повідомлення.

### Типи {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // приватне; відкритий ключ Ed25519 (hex)
    signature:       Text { self.len() == 128 },  // приватне; підпис Ed25519 (hex)
    manifest_sha256: Text { self.len() == 64 },   // приватне; SHA-256 канонічного JSON маніфесту
    source_sha256:   Text { self.len() == 64 },   // приватне; SHA-256 архіву вихідного коду
    signed_at:       Rfc3339Time,                 // приватне
};
```

`CogSignature` також реалізує `Clone` і надає аксесори лише для читання `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` і `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` реалізує `Display` і `Debug`.

| Варіант `CogSignatureError` | Значення |
| --- | --- |
| `InvalidPublicKey(Text)` | Неправильна довжина або невалідний hex-рядок ключа |
| `InvalidSignature(Text)` | Неправильна довжина або невалідний hex-рядок підпису |
| `InvalidManifestHash(Text)` | Некоректний дайджест маніфесту |
| `InvalidSourceHash(Text)` | Некоректний дайджест вихідного коду |
| `HashMismatch { public expected, public computed }` | Повторно обчислений або переданий дайджест не збігається з конвертом |
| `SignatureFailed(Ed25519Error)` | Помилка базового підписання Ed25519 |
| `VerificationFailed` | Криптографічна перевірка Ed25519 не пройдена |
| `EncodingError(Text)` | Помилка кодування конверта |

### Функції {#functions}

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Обчислює обидва дайджести SHA-256, підписує їхню 64-байтну конкатенацію та проставляє `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Незалежно переобчислює обидва дайджести, перевіряє `HashMismatch`, декодує hex ключа/підпису й виконує строгу перевірку Ed25519 |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Перевіряє конверт за переданими викликачем 32-байтними дайджестами без повторного хешування вхідних байтів |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Повертає точне 64-байтне конкатеноване корисне навантаження дайджесту, яке підписує `sign_cog` |

Викликачі повинні самостійно перевіряти довіру до видавця, порівнюючи `sig.public_key()` із закріпленим або довіреним ключем видавця поряд із криптографічною перевіркою. Ці бібліотечні конверти відрізняються від [протоколу публікації вихідного коду](/uk/docs/tooling/cog-packages#source-archive).

Джерело: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Розв’язання залежностей (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` реалізує асинхронний розв’язувач обмежень PubGrub: канонічну алгебру множин діапазонів версій, позитивні/негативні терми, виведення несумісностей на основі конфліктів із нехронологічним відкатом (backjumping) та структуровані пояснення конфліктів.

### Основні типи та протокол {#core-types-and-protocol}

| Тип | Форма / Варіанти | Роль |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Непрозорий ідентифікатор пакета (простий або `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Межа інтервалу |
| `Interval` | `{ lo: Bound, hi: Bound }` | Один неперервний інтервал версій |
| `VersionRange` | `{ public intervals: List<Interval> }` | Канонічний відсортований список неперетинних, несуміжних інтервалів |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(приватні поля)* | Позитивне (має бути в `range`) або негативне (має бути поза `range`) обмеження |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(приватні поля варіантів)* | Вузол дерева виведення для людинозрозумілих пояснень конфліктів |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(приватні поля)* | Клауза конфлікту (кон’юнкція термів, які не можуть виконуватися одночасно) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(приватні поля варіантів)* | Запис у стеку часткового розв’язку |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(приватні поля)* | Поточний журнал рішень розв’язувача та виведень одиничного поширення |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, конструктор `Dependency.new(package, constraint)`) | Одне ребро залежності, повернене постачальником |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Відповідь постачальника для `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Помилка постачальника, що спливає всередині `ResolveError.Provider` |
| `DependencyProvider` | Протокол: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, типова `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), типова `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (найбільша дозволена) | Межа між чистою логікою розв’язувача та індексами/кешами пакетів |
| `Lockfile` | Аксесори `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Розв’язана транзитивна карта відповідності пакета до версії (без кореня) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Невиконуваний граф залежностей або помилка постачальника |

### Функції алгебри та розв’язувача {#algebra-and-solver-functions}

| Група | Функції |
| --- | --- |
| Конструктори діапазонів | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Предикати та операції над діапазонами | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Терми | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Несумісності | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Часткові розв’язки | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Розв’язувач верхнього рівня | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` приймає каталог постачальника за значенням (невідсортовані списки та дублікати нормалізуються) і формує по одному синглтон-інтервалу для кожного окремого пріоритету, прийнятого `matches_default`, зберігаючи правила пререлізів для кожної гілки.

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

`Dependency` переносить лише назву пакета та `VersionRange`: уніфікацію можливостей (`features`) і фільтрацію `dev-dependencies` викликач має виконати до генерації ребер, а `Lockfile` не завантажує і не перевіряє байти архівів.

Джерело: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Статус {#status}

| Підмодуль | Статус | Набір тестів відповідності |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (парасолькові реекспорти верифікованих підмодулів) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) і [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — охоплено константи формату, прапорці та `IoFailure`/`io_error_kind`; повне декодування `.vbca` через `read_header` в інтерпретаторі відстежується окремо |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — охоплено `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` і `Dependency`; асинхронний цикл `resolve()` в інтерпретаторі відстежується окремо |

## Межі інтеграції {#integration-boundaries}

Користуйтеся [довідником хостового маніфесту (`verum.toml`)](/uk/docs/reference/verum-toml) та [командами пакетів](/uk/docs/tooling/cog-packages), коли працюєте з CLI `verum`. Використовуйте `core.cog`, коли створюєте нативні для Verum інструменти, реєстри або валідатори. Проходження модульних перевірок для окремого парсера, читача архівів, помічника підписання або розв’язувача не встановлює наскрізного робочого процесу публікації, встановлення та збирання.

## Див. також {#see-also}

- [Довідник маніфесту кога (`verum.toml`)](/uk/docs/reference/verum-toml) — схема маніфесту хостового CLI.
- [Пакети когів](/uk/docs/tooling/cog-packages) — робочий процес публікації та встановлення через CLI.
- [`core.configuration`](/uk/docs/stdlib/configuration) — `ConfigValue` та адаптер TOML, які використовує `core.cog.manifest`.
- [`core.security`](/uk/docs/stdlib/security) — примітиви Ed25519, які використовує `core.cog.sign`.
- [`core.hash`](/uk/docs/stdlib/hash) — хешування SHA-256, яке використовують `core.cog.archive` і `core.cog.sign`.
