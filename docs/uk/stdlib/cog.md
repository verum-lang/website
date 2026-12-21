---
sidebar_position: 9
title: cog
description: "Бібліотечні API Verum для маніфестів, інспектування скомпільованих архівів, підписів і розв'язання залежностей."
status: regression-only
locale: "uk"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/uk/docs/stdlib/cog"
---

# `core.cog` — підсистема інструментарію Cog {#core-cog-cog-tooling-subsystem}

`core.cog` надає бібліотечні API Verum для розбору маніфестів, інспектування
скомпільованих архівів `.vbca`, підписування байтів маніфесту й вихідного коду
та розв'язання залежностей.

Хостовий пакетний CLI використовує реалізації на Rust у
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Він публікує тарболи вихідного коду через
[пакетний робочий процес](/uk/docs/tooling/cog-packages). Ці бібліотечні API мають
окремі схеми та межі інтеграції; їхня наявність не встановлює, що команда CLI
або сервіс реєстру їх використовує.

## Структура {#layout}

| Файл | Що в ньому |
|---|---|
| `mod.vr` | реекспорти |
| `manifest.vr` | парсер і форматер `CogManifest` |
| `archive.vr` | інспектування заголовка `.vbca`, індексу модулів і вмісту |
| `sign.vr` | підписи Ed25519 над гешами маніфесту та вихідного коду |
| `resolve.vr` | розв'язання залежностей у стилі Pubgrub |

## Маніфест {#manifest}

Таблиця ідентифікації — це `[cog]`, а не `[package]`, а залежності є
СЛОВНИКОМ (MAP) від імені до специфікації, а не списком, що несе власне ім'я.
Полів `build`, `publish` або `workspace` немає.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // таблиця `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // довільна `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // вираз SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // напр. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Ім'я є КЛЮЧЕМ СЛОВНИКА, тому специфікація його не повторює, а обмеження
// версії є необов'язковим, оскільки джерело path/git/workspace несе свою
// версію неявно.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` розбирає TOML у `Result<CogManifest, ManifestError>`;
`parse_value(&value)` приймає наявне `ConfigValue`. `format_text(&manifest)`
повертає `Result<Text, ManifestError>`, а `format_value(&manifest)` формує
`ConfigValue`. Відсутні обов'язкові поля повертають
`ManifestError.MissingField`. Поле `default_features` заповнюється з ключа
`"default"` всередині `[features]`, пропущені або нерозпізнані значення
`[language].profile` за замовчуванням переходять до
`LanguageProfile.Application`, а `is_valid_cog_name(&name)` перевіряє синтаксис
`CogName` явно (`parse_text` не запускає цю перевірку на розібраних іменах).

Бібліотека читає `[dev-dependencies]` і `[build-dependencies]`, тоді як
[маніфест хостового CLI](/uk/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
використовує підкреслення. Бібліотека також представляє по-залежнісні джерела
реєстру й робочого простору, які парсер залежностей CLI відхиляє. Розглядайте
їх як окремі схеми під час створення інструментів; перетворення між ними потребує
явної валідації кожного поля.

Джерело: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Формат архіву (`.vbca`) {#archive-format-vbca}

32-байтний заголовок у порядку little-endian містить магічне число `VBCA`,
основну й мінорну версії, прапорці, кількість модулів, зміщення індексу та
розмір індексу. Версія 1.0 зберігає вміст модулів між заголовком та індексом.
Старіші записувачі 1.0 залишали розмір індексу нульовим. Читачі можуть визначити
його розмір із довжини файлу.

Кожен запис індексу містить ім'я в UTF-8 із префіксом його 32-бітної байтової
довжини, три беззнакові 64-бітні поля (зміщення вмісту, збережений розмір і геш
вмісту) та 32-бітну кількість залежностей, за якою йдуть 32-бітні індекси модулів.
Записувач обчислює геш модуля з перших восьми байтів дайджесту BLAKE3 вихідного
модуля, інтерпретованих як `UInt64` у порядку little-endian.

| Прапорець заголовка | Значення |
| --- | --- |
| Стандартна бібліотека | 0x01 |
| Стиснений вміст | 0x02 |
| Налагоджувальна інформація | 0x04 |
| Карта вихідного коду | 0x08 |
| Імена полів видалено | 0x10 |
| Імена варіантів видалено | 0x20 |
| Обмеження видалено | 0x40 |
| Деталі протоколів видалено | 0x80 |

`read_header(&bytes)` повертає `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` валідує індекс, зокрема імена UTF-8, дубльовані
імена, індекси залежностей і межі вмісту, повертаючи
`Result<CogArchive, ArchiveError>`. Отриманий `CogArchive` надає `header()` і
`sha256()` — SHA-256 у нижньому регістрі в шістнадцятковому записі для всього
входу. `find_module` повертає `Maybe<&ModuleEntry>`, а `module_bytes` повертає
`Maybe<&List<Byte>>`, запозичуючи збережені байти, включно з префіксом стиснення
у стисненому архіві. `total_payload_size` підсумовує збережені розміри.
Допоміжні функції перевірки прапорців заголовка `is_stdlib`, `is_compressed`,
`has_debug_info`, `has_source_map` та `is_stripped` інспектують
`ArchiveHeader.flags`.

`dependency_graph` відображає імена модулів на імена їхніх залежностей.
`topological_order` повертає `Result<List<Text>, Text>` у порядку
«залежності-першими» й повідомляє про цикли. Асинхронна функція
`read_archive(&path)` читає через `core.io.file.read_async`. Файлові помилки
несуть вихідну `StreamError` у `ArchiveError.IoFailure`, тож сторона виклику
може перевірити її `kind()`.

[Читач Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
і [записувач архівів](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Підписування Ed25519 {#ed25519-signing}

Модуль підписування приймає канонічні байти JSON маніфесту та байти архіву
вихідного коду окремо:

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

`CogSignature` містить `public_key`, `signature`, `manifest_sha256`,
`source_sha256` і `signed_at`. Підписаним повідомленням є конкатенація
двох сирих дайджестів SHA-256, із дайджестом маніфесту першим. Сторона виклику
надає канонічне представлення JSON; функція підписування не канонізує JSON.
Часова мітка записується в конверт і не є частиною підписаного повідомлення.

`verify_cog` повторно обчислює обидва дайджести, порівнює їх із конвертом і
перевіряє підпис за його відкритим ключем. Сторона виклику повинна окремо
встановити, що цей ключ належить уповноваженому видавцю.
`verify_cog_precomputed_hashes` приймає два наявні дайджести `&[Byte; 32]` та
пропускає гешування вхідних байтів; сторона виклику відповідає за походження цих
дайджестів. `signing_message` обчислює й повертає 64-байтове корисне
навантаження з конкатенації двох дайджестів, яке підписує `sign_cog`.

Ці бібліотечні підписи не приймаються
[протоколом публікації вихідного коду](/uk/docs/tooling/cog-packages#source-archive).

Джерело: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Розв'язання залежностей {#dependency-resolution}

Розв'язання є асинхронним і отримує інформацію про пакети від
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

Постачальник реалізує `list_versions` і `get_dependencies`. Він також може
керувати пріоритетом пакетів і вибором версій. Розв'язувач використовує
діапазони версій, поширення обмежень і пояснення конфліктів для вибору
конкретних версій. Він не завантажує й не автентифікує байти архіву.

`range_from_constraint(&requirement, available)` приймає каталог постачальника
за значенням. Вона повертає по одному одноелементному інтервалу для кожного
окремого пріоритету версії, прийнятого `matches_default`. Каталог може бути
невідсортованим і містити дублікати. Для вимоги на кшталт `1.2.*` каталог, що
містить лише `1.2.1` і `1.2.3`, дає ці дві точки. Пізніший реліз `1.2.2` стає
доступним для вибору, коли сторона виклику обчислює вимогу щодо оновленого
каталогу. Допуск передрелізних версій слідує за кожною альтернативою в
розібраній вимозі.

Його запис `Dependency` містить лише пакет і діапазон версій. Активація
можливостей (features) та політика dev-залежностей мають бути опрацьовані до
породження цих ребер; вони не представлені в повернутому `Lockfile`. Це
бібліотечне значення також відрізняється від дискової схеми lockfile хостового CLI.

Джерело: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Стан {#status}

| Файл | Стан |
|---|---|
| `mod.vr` | **undocumented** — реекспорти — набору тестів відповідності ще немає |
| `manifest.vr` | **regression-only** — розбір і форматування маніфесту — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **unverified** — читання архіву — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **unverified** — підпис + перевірка Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **unverified** — розв'язання під керуванням постачальника; політика можливостей і dev-ребер є відповідальністю сторони виклику — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Межі інтеграції {#integration-boundaries}

Використовуйте [довідник хостового маніфесту](/uk/docs/reference/verum-toml) та
[пакетні команди](/uk/docs/tooling/cog-packages), коли працюєте з CLI.
Використовуйте типи та оголошення вихідного коду цієї бібліотеки під час
реалізації інструментів Verum. Те, що парсер, читач архівів, розв'язувач або
помічник підписування проходить власні перевірки, не встановлює повний робочий
процес публікації, встановлення та збирання.
