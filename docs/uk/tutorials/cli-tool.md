---
sidebar_position: 2
title: Створіть типізовану утиліту CLI
description: Розбір аргументів, читання конфігураційного файлу, генерація виводу — з тестами.
locale: "uk"
canonicalId: "tutorials/cli-tool"
canonicalSha256: "764f36993d7f1982"
slug: "/uk/docs/tutorials/cli-tool"
---

# Створіть типізовану утиліту CLI {#build-a-typed-cli-tool}

**Час: 30 хвилин. Передумови: [Привіт, світе](/uk/docs/getting-started/hello-world).**

Ми створимо `wordcount` — утиліту, що підраховує рядки, слова й байти у вхідних файлах,
підтримує прапорці, налаштовуваний формат виводу, тести та бенчмарк.

## 1. Каркас проєкту {#1-scaffold}

```bash
$ verum new wordcount
$ cd wordcount
```

`verum.toml`:

```toml
[cog]
name = "wordcount"
version = "0.1.0"
edition = "2026"
profile = "application"
```

## 2. Розбір аргументів {#2-parse-arguments}

Замініть вміст `src/main.vr`:

```verum
type OutputFormat is Text | Json | Csv;

type Args is {
    paths: List<Text>,
    format: OutputFormat,
    show_help: Bool,
};

fn parse_args(argv: &List<Text>) -> Result<Args, Text> {
    let mut paths = [];
    let mut format = OutputFormat.Text;
    let mut show_help = false;

    let mut i = 1;
    while i < argv.len() {
        match argv[i].as_str() {
            "-h" | "--help"   => show_help = true,
            "--json"          => format = OutputFormat.Json,
            "--csv"           => format = OutputFormat.Csv,
            s if s.starts_with("--format=") => {
                match &s[9..] {
                    "text" => format = OutputFormat.Text,
                    "json" => format = OutputFormat.Json,
                    "csv"  => format = OutputFormat.Csv,
                    f      => return Result.Err(f"unknown format: {f}".to_string()),
                }
            }
            s if s.starts_with("-")  => return Result.Err(f"unknown flag: {s}".to_string()),
            s                         => paths.push(s.to_string()),
        }
        i += 1;
    }
    Result.Ok(Args { paths, format, show_help })
}
```

## 3. Підрахунок {#3-count}

```verum
type Counts is { lines: Int, words: Int, bytes: Int, path: Text };

fn count_one(path: &Path) -> IoResult<Counts> {
    let text = fs.read_to_string(path)?;
    let bytes = text.len();
    let lines = text.lines().count();
    let words = text.split_whitespace().count();
    Result.Ok(Counts { lines, words, bytes, path: path.to_text().to_string() })
}

fn count_all(paths: &List<Text>) -> IoResult<List<Counts>> {
    let mut out = [];
    for p in paths {
        let path = Path.from_str(p);
        out.push(count_one(&path)?);
    }
    Result.Ok(out)
}
```

## 4. Форматування виводу {#4-format-output}

```verum
fn format_counts(counts: &List<Counts>, fmt: OutputFormat) -> Text {
    match fmt {
        OutputFormat.Text => {
            let mut s = Text.with_capacity(256);
            for c in counts {
                s.push_str(&f"{c.lines:>6} {c.words:>6} {c.bytes:>8}  {c.path}\n");
            }
            s
        }
        OutputFormat.Csv => {
            let mut s = "path,lines,words,bytes\n".to_string();
            for c in counts {
                s.push_str(&f"{c.path},{c.lines},{c.words},{c.bytes}\n");
            }
            s
        }
        OutputFormat.Json => {
            let mut s = "[\n".to_string();
            for (i, c) in counts.iter().enumerate() {
                let sep = if i + 1 == counts.len() { "" } else { "," };
                s.push_str(&f"  {{\"path\": \"{c.path}\", \"lines\": {c.lines}, \"words\": {c.words}, \"bytes\": {c.bytes}}}{sep}\n");
            }
            s.push_str("]\n");
            s
        }
    }
}
```

## 5. Точка входу Main {#5-main}

:::note{title="`env.args()` компілюється — за наявності свого `mount`"}
`core.base.env` оголошує `args() -> List<Text>`, і саме це є
призначеним способом читання аргументів командного рядка. Без `mount
core.base.env;` ідентифікатор `env` без модуля розв'язується у видиму з прелюдії
функцію `fn env(key: Text) -> Maybe<Text>` із `core/meta/contexts.vr`, тож
повідомлення про помилку стосується типу цієї функції, а не невідомої назви.
У попередній версії цієї примітки це помилково називали дефектом компілятора; насправді
бракувало інструкції `mount`. Дивіться [сторінку книги рецептів CLI](/uk/docs/cookbook/cli-tool).
:::

```verum
mount core.base.env;

fn print_help() {
    print(&"usage: wordcount [--format=text|json|csv] FILE...\n");
}

fn main() {
    let argv = env.args();
    let args = match parse_args(&argv) {
        Result.Ok(a) => a,
        Result.Err(e) => { eprint(&f"error: {e}"); exit(2); }
    };

    if args.show_help { print_help(); return; }
    if args.paths.is_empty() { print_help(); exit(2); }

    match count_all(&args.paths) {
        Result.Ok(counts) => print(&format_counts(&counts, args.format)),
        Result.Err(e) => { eprint(&f"error: {e}"); exit(1); }
    }
}
```

## 6. Запустіть {#6-run-it}

```bash
$ echo "hello world\nsecond line" > /tmp/a.txt
$ verum run -- /tmp/a.txt
     2      4       22  /tmp/a.txt

$ verum run -- --json /tmp/a.txt
[
  {"path": "/tmp/a.txt", "lines": 2, "words": 4, "bytes": 22}
]
```

## 7. Додайте тести {#7-add-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    fn parses_format_flag() {
        let args = parse_args(&["prog".to_string(), "--json".to_string(), "a.txt".to_string()])
            .expect("should parse");
        assert(args.format is OutputFormat.Json);
        assert_eq(args.paths.len(), 1);
    }

    @test
    fn counts_simple_file() {
        let tmp = Path.from(&env.temp_dir()).join(&Path.from("wc_test.txt"));
        fs.write_text(&tmp, &"hello world\nfoo bar baz").unwrap();
        let c = count_one(&tmp).unwrap();
        assert_eq(c.lines, 2);
        assert_eq(c.words, 5);
        fs.remove_file(&tmp).ok();
    }

    @test
    fn formats_csv_header() {
        let counts = [Counts { lines: 1, words: 2, bytes: 10, path: "x".to_string() }];
        let out = format_counts(&counts, OutputFormat.Csv);
        assert(out.starts_with("path,lines,words,bytes\n"));
    }
}
```

```bash
$ verum test
   running 3 tests
   test tests.parses_format_flag      ... ok
   test tests.counts_simple_file      ... ok
   test tests.formats_csv_header      ... ok
   all 3 tests passed
```

## 8. Бенчмарк {#8-benchmark}

```verum
@cfg(bench)
module benches {
    mount .super.*;
    mount core.runtime.Bencher;

    @bench
    fn bench_count_1kb(b: &mut Bencher) {
        let tmp = Path.from(&env.temp_dir()).join(&Path.from("bench.txt"));
        fs.write_text(&tmp, &"lorem ipsum ".repeat(80)).unwrap();
        b.iter(|| count_one(&tmp).unwrap());
        fs.remove_file(&tmp).ok();
    }
}
```

```bash
$ verum bench
   bench_count_1kb    ... 12,450 ns/iter  (+/- 430)
```

## 9. Зберіть реліз {#9-ship-it}

```bash
$ verum build --release
$ cp target/release/wordcount ~/bin/
```

## Чого ви навчилися {#what-you-learned}

- Розбір прапорців вручну (для невеликих утиліт; для складних CLI використовуйте окремий cog).
- Вбудовані функції на зразок `print`, які використовуються безпосередньо у `count_one` та
  `format_counts` — для стандартного виводу блок `using` не потрібен.
- Модулі `@cfg(test)` та `@cfg(bench)`, розміщені поруч із кодом.
- `fs.read_to_string`, `text.split_whitespace().count()`,
  `text.lines().count()`.
- Специфікатори форматування в `f"{c.lines:>6}"` для вирівняного виводу.

## Далі {#next}

- **[Верифікована структура даних](/uk/docs/tutorials/verified-data-structure)** —
  додайте доведення `@verify(formal)` до типу зі станом.
- **[Книга рецептів → утиліта CLI](/uk/docs/cookbook/cli-tool)** — підкоманди,
  кольорові повідомлення про помилки, індикатори виконання.
