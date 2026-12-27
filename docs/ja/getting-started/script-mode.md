---
sidebar_position: 7
title: "スクリプトモード"
description: "ボイラープレート不要の単一ファイル Verum スクリプト。インライン評価、オンデマンド prelude、終了コード伝播、細粒度パーミッション、およびインタプリタ実行またはネイティブ AOT 実行をサポート。"
locale: "ja"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/ja/docs/getting-started/script-mode"
---

# スクリプトモード {#script-mode}

Verum スクリプトは、トップレベル文をそのまま記述できる単一の `.vr` ファイルです。
`verum.toml` や明示的な `fn main()`、定型的な `mount` の羅列なしに、言語の完全な型システム、メモリモデル、標準ライブラリを利用できます。

このページでは、スクリプトモードの機能、Verum スクリプトの書き方と実行方法、そしてパーサ・CLI・ランタイムが保証する契約を解説します。

---

## クイックスタート {#quick-start}

この単体ファイルを `squares.vr` として保存し、`verum run squares.vr` で直接実行してください — `Verum.toml` マニフェストは不要です。

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## ソース形式と実行バックエンド {#two-execution-roles-three-invocation-modes}

Verum は `.vr` ソースが担う 2 つの**役割**を区別します。

- **Verum アプリケーション**は `fn main()` を宣言し、スクリプトヘッダを持ちません。インタプリタ（`verum run file.vr`）で実行するか、ネイティブバイナリへコンパイル（`verum run --aot file.vr` / `verum build file.vr`）します。

- **Verum スクリプト**はバイト 0 の `#!` shebang（UTF-8 BOM 許容）または PEP-723 風のインラインメタデータブロック `// /// script` で始まります。トップレベル文は自動合成されたエントリラッパーを通じてソース順に実行されます。shebang 実行可能ファイルで明示的なエントリ関数を使いたい場合、トップレベル文を置かずに `fn main()` を宣言することもできます。

実行バックエンドは、そのエントリを VBC インタプリタ（Tier 0）で実行するか、コンパイル済みネイティブバイナリ（Tier 1 AOT）で実行するかを選択します。

| バックエンド | ソース形式 | 呼び出し | シグナル |
|---|---|---|---|
| **インタプリタ** | アプリケーション | `verum run file.vr [-- args…]` | `fn main()`（同期または非同期） |
| **AOT** | アプリケーション | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **インタプリタ** | スクリプト | `verum file.vr [args…]` *または* `./file.vr` | バイト 0 の `#!` shebang |
| **インタプリタ** | スクリプト | `verum run [--interp] file.vr [-- args…]` | `#!` または `// /// script` |
| **AOT** | スクリプト | `verum run --aot file.vr [-- args…]` | `#!` または `// /// script` |
| **単体バイナリ** | スクリプト | `verum build file.vr` | `#!` または `// /// script` |
| **インライン / Stdin** | スクリプト | `verum -e '<code_or_expr>'` / `verum -` | 暗黙のスクリプトモード |
| **ウォッチ** | スクリプト | `verum watch file.vr [--aot] [--clear] [-- args…]` | 保存時に自動再実行 |

shebang を持たない `.vr` ファイルでは省略形 `verum file.vr` を使用できません。そのまま呼び出すと、対処方法を示すエラーメッセージが表示されます。

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## 最初のスクリプト {#your-first-script}

以下を `hello.vr` として保存し、実行権限を付与します。

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # OS の shebang 実行
verum hello.vr              # 直接起動（Tier 0、キャッシュ済み VBC）
verum run --aot hello.vr    # ネイティブバイナリ（Tier 1、execve 対応キャッシュ済み AOT）
verum build hello.vr        # 単体のネイティブ実行可能ファイル
```

（`verum build` の `-o <FILE>` は `--emit-obj` または `--emit-asm` による終端出力専用です。単体のネイティブ実行可能ファイルをビルドする場合は、`verum build` が表示するデフォルトの出力パスに書き込まれます。）

コンパイル済みバイトコードは `~/.verum/script-cache/`（LZ4 圧縮・自動 LRU 退避付き）に、ネイティブバイナリは `~/.verum/script-aot-cache/` にキャッシュされます。両キャッシュとも、エントリソース、コンパイラ識別子、実行フラグ、パーミッションポリシー、言語機能フラグ、組み込み標準ライブラリのダイジェスト、さらに推移的なローカル依存ファイルすべてをハッシュに含めます。

---

## インライン評価と標準入力 {#inline-eval-and-stdin}

ワンライナーやシェルパイプラインでは、`-e` / `--eval` でコードを直接渡すか、`-` で標準入力からスクリプトを読み込めます。

```bash
verum -e '21 * 2'                        # 純粋な式は結果を自動出力: 42
verum -e 'let x = 21; print(x * 2)'      # 複数文のスクリプトはそのまま実行
echo 'print(f"sum={6 * 7}");' | verum -  # 標準入力からスクリプトを読み込み
```

`-e` と `-` の実行は一時ファイルを作成せずディスクキャッシュも汚さない純粋なインメモリ実行であり、カレントディレクトリに `verum.toml` が存在するかどうかに関わらず `<eval>` または `<stdin>` に対する正確な 1 始まりの行番号を報告します。

---

## ボイラープレート不要のオンデマンドスクリプト Prelude {#script-prelude}

日常的なスクリプティングのために定型的な `mount` を書き並べる必要はありません。スクリプトが次の未束縛識別子を参照すると、コンパイラは実際に使用された選択的 `mount` 宣言だけを自動注入します。未使用モジュールのオーバーヘッドはなく、ライブラリ用の `core.prelude` を汚染することもありません。

- **プロセス・環境**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **ファイル・パス**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **データ・テキスト・シェル**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **時刻・HTTP**: `Duration`, `Instant`, `Http1Client`

ユーザー定義の宣言、明示的な `mount` 文、トップレベルの `let` 束縛は常に優先され、prelude の名前をきれいにシャドーイングします。

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## トップレベル文、`?` 伝播、および `sh#` リテラル {#top-level-statements}

スクリプトモードでは、文と宣言をソース順に自由に混在させられます。

```verum
#!/usr/bin/env verum

// 1. let 束縛とトップレベル `?` エラー伝播（Result または Maybe）
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. ${expr} を自動的に POSIX エスケープするシェルコマンドリテラル
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. トップレベルの defer / errdefer および unsafe ブロック
defer print("(cleanup ran)");

// 4. 文と並べて記述できるヘルパー宣言
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **トップレベル `?`**: 戻り値型を宣言せずに、スクリプト内で `Result<T, E>` と `Maybe<T>` の両方に使えます。`Err(e)` または `None` の場合、Tier 0 と Tier 1 AOT のどちらもエラー内容を `stderr` に出力し、0 以外の終了ステータスで終了します。
- **スコープ限定の `await` 検出**: スクリプトが非同期化されるのは、トップレベルに `await` が現れた場合だけです。`async { ... }` ブロック、クロージャ、または `async fn` 宣言の内側にある `await` によってトップレベルスクリプトが非同期になることはありません。
- **シェルリテラル（`sh#"..."`）**: すべての `${expr}` 補間は `ShellCommand` 構築前に `Escaper.posix` で自動的にシェルエスケープされます。信頼済みのシェル構文を意図的にそのまま埋め込む場合にのみ `$unsafe{expr}` を使用してください。

---

## 終了コード {#exit-codes}

スクリプト末尾の評価値は、Tier 0 と Tier 1 AOT の両方で同じ規則に従いプロセスの終了ステータスになります。

### ルール 1 — 末尾の `Int` がそのまま終了コードになる {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### ルール 2 — 末尾の `Bool` は Unix 規約に従う {#rule-2-tail-bool-follows-unix-convention}

`true` は `0`（成功）、`false` は `1`（失敗）で終了します。

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### ルール 3 — その他の型は `0` で終了する {#rule-3-anything-else-exits-0}

`Unit`（`()`）、`Float`、`Text`、および構造化値は、パニック・`?` によるエラー伝播・`exit(code)` 呼び出しがない限り `0` で終了します。

---

## インラインメタデータ（`// /// script`）と `[profile]` {#frontmatter}

スクリプトは任意の shebang の直後（shebang がない場合はファイル先頭）に、`// /// script` … `// ///` 行コメントで TOML メタデータを埋め込めます。

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

認識されるフィールド:

- `verum`: 必要な Verum ツールチェーンの最小バージョン（semver 指定、実行前に検証）。
- `dependencies`: 短縮形式（`"json@1"`）または詳細テーブル形式（`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`）のインライン cog 依存関係。ローカル `path` 依存関係は `verum lsp` にも自動解決され、ホバー・補完・診断・定義ジャンプに反映されます。
- `permissions`: ランタイムが強制する細粒度の権限付与。
- `edition`: 言語エディション文字列（情報提供用）。
- `[profile]`: スクリプトごとの既定実行設定（`tier = 0 | 1`、`opt-level = 0..=3`、`verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`）。`tier = 1` を指定すると、`--aot` を付けなくてもキャッシュ済み Tier 1 AOT 実行が自動選択されます。
- `[run]`: `default-permissions = [...]` を含む実行時既定値。`permissions` および CLI の `--allow` フラグと統合されます。

---

## ウォッチモード {#watch-mode}

`verum watch` を使うと、スクリプト本体や同じディレクトリの `.vr` ファイルが更新されるたびに単体スクリプトを自動再実行できます。

```bash
verum watch deploy.vr --clear               # Tier 0 インタプリタ
verum watch bench.vr --aot -- --iterations 5 # 引数転送付きの Tier 1 AOT
```

---

## 検証付き言語でスクリプトを書く理由 {#why-scripts-in-a-verified-language}

Verum スクリプトはコンパイル済みアプリケーションと同一の保証を引き継ぎます。

- **篩型（Refinement types）**: `let port: Int { self >= 1024 && self <= 65535 } = …` のような制約が I/O 実行前に検証されます。
- **メモリ安全性**: 3 層 CBGR（**Capability-Based Generational References**）が既定の `&T` 参照を `< 15 ns` の検査予算で保護し、`&checked T` は `0 ns` オーバーヘッドで静的に安全性を証明します。
- **計算プロパティと明示的コンテキスト**: コンパイル時プロパティ（`Pure`, `IO`, `Async`, `Fallible`, `Mutates`）と明示的な `using [...]` 依存コンテキストはスクリプトでもバイナリでも同様に機能します。
- **充実した標準ライブラリ**: JSON、TOML、HTTP、SQLite、正規表現、glob、シェル DSL、構造化並行性 nursery を追加設定なしで利用できます。
- **同一の形式検証器**: スクリプト内の関数に `@verify(formal)` を付与すれば、ライブラリを監査するのとまったく同じ検証パイプラインでスクリプトの契約を検証できます。

---

## パーミッションによるスクリプトのサンドボックス化 {#sandboxing-scripts-with-permissions}

CLI はランタイムゲートとネイティブゲートの双方で明示的な権限付与を強制します。
フロントマターの `permissions` も CLI のパーミッションフラグも指定されないソースは無制限実行を維持します。
明示的な `permissions = []`、`default-permissions = []`、または `--deny-all` は権限ゼロの全面拒否ポリシーを適用します。

### 権限の宣言 {#declaring-grants}

各権限は**種別（kind）**と任意のカンマ区切り**ターゲット一覧**で構成されます。

| 種別 | 意味 | ターゲット指定 |
|---|---|---|
| `fs:read` | ファイルとメタデータの読み取り | 可（`fs:read=./data`）— 字句的 `..` 正規化付きパスプレフィックス |
| `fs:write` | ファイルの書き込み・作成・改名・削除 | 可（`fs:write=./out`）— `fs:read` と分離 |
| `net` | TCP/UDP/HTTP の送信および待受 | 可（`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`） |
| `env` | 環境変数の読み取り・列挙（`env.vars()`）・変更 | 可（`env=PATH,APP_MODE`） |
| `run` | サブプロセスとシェルコマンドの起動 | 可（`run=git`, `run=/usr/bin/env`） |
| `ffi` | 生 FFI / システムコール境界 | 可（シンボル名） |
| `time` | 特権クロック変更 | 不可（包括指定のみ） |
| `random` | ホスト CSPRNG シード操作 | 不可（包括指定のみ） |

ファイルシステム権限は読み取りと書き込みを厳密に分離し、字句的パス正規化を行います。`fs:read=./data` を許可すると `./data/file.txt` の読み取りは許可されますが、同ファイルへの書き込みは拒否され、`./data/../secret.txt` のようなトラバーサル脱出も遮断されます。環境変数権限は `env.vars()` の列挙結果をフィルタリングし、読み取り（`var`, `var_opt`）と変更（`set_var`, `remove_var`）の両方を制御します。

### CLI による上書き {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # 読み取り専用プレフィックス権限を追加
verum run --allow=env=APP_MODE script.vr      # 単一の環境変数キーを許可
verum run --deny-all script.vr                # すべての権限を拒否
verum run --allow-all script.vr               # すべてのスコープを許可
verum script.vr                               # フロントマターのポリシーを使用
```

CLI の `--allow` フラグはフロントマターの権限に追加されます。`--deny-all` と `--allow-all` は排他的な上書き指定です。パーミッションモードと付与内容はいずれも VBC と AOT の両キャッシュキーに組み込まれるため、制限付き実行が無制限キャッシュを再利用することはありません。

### 強制機構: ティア間で共通のポリシーモデル {#enforcement-same-policy-model-across-tiers}

* **インタプリタ（Tier 0）**: `PermissionRouter` がハッシュキー方式（`PermissionAssert` / 生システムコール）と構造化文字列ターゲット方式（`check_target`）の両方をウォームパス `(scope, target_id)` キャッシュの背後で検査します。拒否されたファイルシステム・ネットワーク・シェル操作は型付き `PermissionDenied` エラーを返し、拒否された環境変数操作や生システムコール検査はパーミッション拒否パニックを送出します。

* **AOT（Tier 1）**: 解決済みポリシーはコンパイル時にネイティブバイナリへ焼き込まれます。無条件に許可される `PermissionAssert` 箇所は完全に除去され、拒否箇所は無条件エラー中断へローワリングされ、個別ターゲット付与はコンパクトなターゲット ID 検査へ変換されます。

### 強制の限界 {#enforcement-limits}

スクリプトパーミッションは言語ランタイムレベルのケーパビリティ層であり、OS レベルのコンテナやカーネルサンドボックスではありません。ランタイム境界テーブル外の未分類な生 FFI シンボルは FFI ゲートを経由せず、`Memory` および `Cryptography` スコープは既定で開いています。組み込み `Engine`、コンパイル済み `Session`、およびネストされた `World` の各実行パスはケーパビリティ継承を独立して管理します。信頼できないコードを実行する場合は、Verum スクリプトパーミッションを OS レベルの隔離機構（コンテナ、seccomp、macOS サンドボックスプロファイルなど）と組み合わせてください。

### ワイヤフォーマット契約 {#wire-format-contract}

インタプリタとネイティブバックエンドは、`PermissionAssert` に対して安定したバイトタグ対応表を共有します。

| バイト | スコープ |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

未知のバイト値（`>= 11`）は `Syscall` に畳み込まれるため、不正な呼び出し箇所はより厳格なゲートのもとで安全側に失敗します。

---

## 契約 {#the-contract}

1. **明示的なスクリプトシグナル**: バイト 0 の `#!` shebang（BOM 許容）、インライン `// /// script` フロントマターブロック、または明示的なインライン／標準入力モード（`verum -e` / `verum -`）のいずれかがスクリプト構文解析を有効にします。
2. **アプリケーションとの明確な分離**: スクリプトヘッダを持たないライブラリおよびアプリケーションモジュールは影響を受けず、ラッパーのオーバーヘッドは一切発生しません。
3. **ティア間パリティ**: インタプリタ（Tier 0）とネイティブ AOT（Tier 1）は、エントリ解決、終了コード、トップレベル `?` エラー処理、`sh#` エスケープ、およびキャッシュ無効化において一致した挙動を保証します。
