---
sidebar_position: 2
title: Створіть типізовану утиліту CLI
description: Розбір аргументів командного рядка, читання файлів, форматування виводу, а також додавання тестів і бенчмарку.
locale: "uk"
canonicalId: "tutorials/cli-tool"
canonicalSha256: "0b59cf932cf518a4"
slug: "/uk/docs/tutorials/cli-tool"
---

# Створіть типізовану утиліту CLI {#build-a-typed-cli-tool}

**Час: 30 хвилин. Передумови: [Привіт, світе](/uk/docs/getting-started/hello-world).**

Ми створимо `wordcount` — утиліту, що підраховує рядки, слова й байти у вхідних файлах,
підтримує прапорці, налаштовуваний формат виводу, модульні тести та бенчмарк.

## 1. Каркас проєкту {#1-scaffold}

```bash
$ verum new wordcount --profile application
$ cd wordcount
```

Ключові розділи згенерованого `verum.toml`:

```toml
[cog]
name = "wordcount"
version = "0.1.0"

[language]
profile = "application"
```

## 2. Розбір аргументів {#2-parse-arguments}

Розмістіть повторно використовувану бібліотечну логіку в `src/lib.vr`, щоб і `src/main.vr`,
і `tests/wordcount_test.vr` могли її монтувати. Позначайте поля записів як `public`,
коли зовнішні модулі читають або створюють їх:

```verum
mount core.io.{fs, Path, IoResult};

public type OutputFormat is Text | Json | Csv;

public type Args is {
    public paths: List<Text>,
    public format: OutputFormat,
    public show_help: Bool,
};

public fn parse_args(argv: &List<Text>) -> Result<Args, Text> {
    let mut paths: List<Text> = [];
    let mut format = OutputFormat.Text;
    let mut show_help = false;

    let mut i = 1;
    while i < argv.len() {
        let arg = argv[i].clone();
        if arg == "-h" || arg == "--help" {
            show_help = true;
        } else if arg == "--json" {
            format = OutputFormat.Json;
        } else if arg == "--csv" {
            format = OutputFormat.Csv;
        } else if arg.starts_with("--format=") {
            let fmt = arg.slice(9, arg.len());
            if fmt == "text" {
                format = OutputFormat.Text;
            } else if fmt == "json" {
                format = OutputFormat.Json;
            } else if fmt == "csv" {
                format = OutputFormat.Csv;
            } else {
                return Result.Err(f"unknown format: {fmt}");
            }
        } else if arg.starts_with("-") {
            return Result.Err(f"unknown flag: {arg}");
        } else {
            paths.push(arg);
        }
        i += 1;
    }
    Result.Ok(Args { paths, format, show_help })
}
```

## 3. Підрахунок {#3-count}

Додайте функції підрахунку для файлів у `src/lib.vr`:

```verum
public type Counts is {
    public lines: Int,
    public words: Int,
    public bytes: Int,
    public path: Text,
};

public fn count_one(path: &Path) -> IoResult<Counts> {
    let text = fs.read_to_string(path)?;
    let bytes = text.len();
    let lines = text.lines().count();
    let words = text.split_whitespace().len();
    Result.Ok(Counts { lines, words, bytes, path: path.to_text() })
}

public fn count_all(paths: &List<Text>) -> IoResult<List<Counts>> {
    let mut out: List<Counts> = [];
    for p in paths {
        let path = Path.from_str(p);
        out.push(count_one(&path)?);
    }
    Result.Ok(out)
}
```

## 4. Форматування виводу {#4-format-output}

Додайте форматувальник виводу в `src/lib.vr`:

```verum
public fn format_counts(counts: &List<Counts>, fmt: OutputFormat) -> Text {
    match fmt {
        OutputFormat.Text => {
            let mut s = Text.with_capacity(256);
            for c in counts {
                s.push_str(&f"{c.lines:>6} {c.words:>6} {c.bytes:>8}  {c.path}\n");
            }
            s
        }
        OutputFormat.Csv => {
            let mut s = Text.from("path,lines,words,bytes\n");
            for c in counts {
                s.push_str(&f"{c.path},{c.lines},{c.words},{c.bytes}\n");
            }
            s
        }
        OutputFormat.Json => {
            let mut s = Text.from("[\n");
            let mut i = 0;
            while i < counts.len() {
                let c = &counts[i];
                let sep = if i + 1 == counts.len() { "" } else { "," };
                s.push_str(&f"  {{\"path\": \"{c.path}\", \"lines\": {c.lines}, \"words\": {c.words}, \"bytes\": {c.bytes}}}{sep}\n");
                i += 1;
            }
            s.push_str("]\n");
            s
        }
    }
}
```

## 5. Точка входу Main {#5-main}

:::note{title="`env.args()` потребує монтування `core.base.env`"}
`core.base.env` оголошує `args() -> List<Text>`, що є стандартним
способом читання аргументів командного рядка. Без `mount core.base.env;`
голий ідентифікатор `env` розв'язується у видиму з прелюдії функцію
`fn env(key: Text) -> Maybe<Text>` із `core/meta/contexts.vr`, що
призводить до помилки типів для цієї функції замість діагностики
невідомої назви. Дивіться [сторінку книги рецептів CLI](/uk/docs/cookbook/cli-tool).
:::

Замініть `src/main.vr`:

```verum
mount core.base.env;
mount core.io.stdio.{eprintln};
mount wordcount.lib.{parse_args, count_all, format_counts};

fn print_help() {
    print("usage: wordcount [--format=text|json|csv] [--json] [--csv] FILE...");
}

fn main() {
    let argv = env.args();
    let args = match parse_args(&argv) {
        Result.Ok(a) => a,
        Result.Err(e) => { eprintln(&f"error: {e}"); env.exit(2); }
    };

    if args.show_help { print_help(); return; }
    if args.paths.is_empty() { print_help(); env.exit(2); }

    match count_all(&args.paths) {
        Result.Ok(counts) => print(format_counts(&counts, args.format)),
        Result.Err(e) => { eprintln(&f"error: {e}"); env.exit(1); }
    }
}
```

## 6. Запустіть {#6-run-it}

```bash
$ printf 'hello world\nsecond line\n' > /tmp/a.txt
$ verum run --interp src/main.vr -- /tmp/a.txt
     2      4       24  /tmp/a.txt

$ verum run --interp src/main.vr -- --json /tmp/a.txt
[
  {"path": "/tmp/a.txt", "lines": 2, "words": 4, "bytes": 24}
]
```

## 7. Додайте тести {#7-add-tests}

`verum test` знаходить функції `@test` у каталозі `tests/`. Замініть
`tests/main_test.vr` файлом `tests/wordcount_test.vr`:

```verum
mount core.base.env;
mount core.io.{fs, Path};
mount wordcount.lib.{OutputFormat, Counts, parse_args, count_one, format_counts};

@test
fn parses_format_flag() {
    let argv: List<Text> = [Text.from("prog"), Text.from("--json"), Text.from("a.txt")];
    let args = parse_args(&argv).expect("should parse");
    assert(args.format is OutputFormat.Json);
    assert_eq(args.paths.len(), 1);
}

@test
fn counts_simple_file() {
    let tmp = Path.from_str(&env.temp_dir()).join_str(&"wc_test.txt");
    let path = tmp.as_path();
    fs.write_str(&path, &"hello world\nfoo bar baz").unwrap();
    let c = count_one(&path).unwrap();
    assert_eq(c.lines, 2);
    assert_eq(c.words, 5);
    fs.remove_file(&path).ok();
}

@test
fn formats_csv_header() {
    let counts = [Counts { lines: 1, words: 2, bytes: 10, path: Text.from("x") }];
    let out = format_counts(&counts, OutputFormat.Csv);
    assert(out.starts_with("path,lines,words,bytes\n"));
}
```

```bash
$ verum test --interp
     Testing wordcount v0.1.0 (interpret)

running 3 tests (tier=interpret, threads=16)
test wordcount_test::parses_format_flag ... ok
test wordcount_test::counts_simple_file ... ok
test wordcount_test::formats_csv_header ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

## 8. Бенчмарк {#8-benchmark}

`verum bench` знаходить функції `@bench` без аргументів у `src/`,
`tests/` та `benches/`. Створіть `benches/wordcount_bench.vr`:

```verum
@bench
fn bench_count_1kb() {
    let sample = "lorem ipsum ".repeat(80);
    let _lines = sample.lines().count();
    let _words = sample.split_whitespace().len();
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

## 9. Зберіть реліз {#9-ship-it}

```bash
$ verum build --release
$ cp target/release/wordcount ~/bin/
```

## Чого ви навчилися {#what-you-learned}

- Винесення повторно використовуваної логіки у `src/lib.vr` із `public`-типами й полями
  та підключення точки входу CLI у `src/main.vr`.
- Читання аргументів командного рядка через `mount core.base.env;` і `env.args()`,
  а також повідомлення про помилки за допомогою `eprintln` і `env.exit`.
- Розміщення тестів у `tests/` та бенчмарків як функцій `@bench` без аргументів
  у `benches/`.
- Операції з файлами та текстом: `fs.read_to_string`, `fs.write_str`,
  `text.split_whitespace().len()` і `text.lines().count()`.
- Специфікатори форматування в `f"{c.lines:>6}"` для вирівняного виводу.

## Далі {#next}

- **[Верифікована структура даних](/uk/docs/tutorials/verified-data-structure)** —
  додайте доведення `@verify(formal)` до типу зі станом.
- **[Книга рецептів → утиліта CLI](/uk/docs/cookbook/cli-tool)** — підкоманди,
  кольорові повідомлення про помилки, індикатори виконання.
