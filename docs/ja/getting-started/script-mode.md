---
sidebar_position: 5
title: "スクリプトモード"
description: "shebang による単一ファイルの Verum スクリプト、トップレベル文、終了コードの伝播、およびインタプリタ実行またはネイティブ実行。"
locale: "ja"
canonicalId: "getting-started/script-mode"
canonicalSha256: "bd7ef26b67c5fdb9"
slug: "/ja/docs/getting-started/script-mode"
---

# スクリプトモード {#script-mode}

Verum スクリプトとは、トップレベル文を含む単一の `.vr` ファイルです。`verum.toml` や明示的な `fn main()` を用意することなく、言語の型システム、メモリモデル、標準ライブラリをそのまま利用できます。

このページは、スクリプトモードの機能、現在の Verum スクリプトの書き方、およびパーサ、CLI、ランタイムが厳格に保証する仕様（契約）の信頼できる情報源です。

---

## ソース形式と実行バックエンド {#two-execution-roles-three-invocation-modes}

Verum は `.vr` ソースファイルが担い得る 2 つの **役割** を厳格に区別しています。どちらの役割になるかはファイルの内容によって決まります。

- **Verum アプリケーション**は `fn main()` を宣言します。インタプリタで実行することも、AOT によってネイティブバイナリへコンパイルすることもでき、どちらのパスでも同じ `main` エントリが使用されます。shebang は記述しません。

- **Verum スクリプト**はバイト位置 0 から `#!` shebang で始まり、**`fn main()` を持ちません** — トップレベル文がそのままプログラムになります。スクリプト内に `fn main` を記述しても、それは通常の関数として扱われ、エントリポイントにはなりません。トップレベル文を包むよう自動合成されたラッパーが常にエントリになります。

ソース形式がエントリポイントを選択し、実行バックエンドがそのエントリをインタプリタで実行するかネイティブバイナリとして実行するかを選択します。

| バックエンド | ソース形式 | 起動コマンド | 必要なソースシグナル |
|---|---|---|---|
| **インタプリタ** | アプリケーション | `verum run file.vr [-- args…]` | `fn main()`（同期または非同期） |
| **AOT** | アプリケーション | `verum run --aot file.vr` | `fn main()` |
| **インタプリタ** | スクリプト | `verum file.vr [args…]` *または* `./file.vr` | バイト位置 0 の `#!` shebang |
| **インタプリタ** | スクリプト | `verum run --interp file.vr [-- args…]` | バイト位置 0 の `#!` shebang |
| **AOT** | スクリプト | `verum run --aot file.vr [-- args…]` | バイト位置 0 の `#!` shebang |

shebang 行は、スクリプトとライブラリ／バイナリ用ソースを区別する **唯一の** シグナルです。shebang のない `.vr` ファイルは `verum run` を通じて起動する必要があり、省略記法でそのまま実行しようとすると正確な案内メッセージが表示されます。

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

この案内はサブコマンドのディスパッチより前に発火するため、指定を誤っても分かりにくい「unknown subcommand」エラーではなく、1 行の修正方法で対処できます。

---

## 最初のスクリプト {#your-first-script}

次の内容を `hello.vr` として保存し、実行権限を付与します。

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # OS の shebang 実行経由
verum hello.vr        # 省略形の直接起動
verum run hello.vr    # 明示的な形式も動作します
```

3 つの形式はすべて同一の出力を生成します。Unix のカーネルレベル shebang 実行と `verum hello.vr` の省略記法は、どちらもコンパイラ内の同一のスクリプトエントリに到達します。

### 内部での動作 {#what-happens-behind-the-scenes}

ソースが `#!` で始まる場合（BOM 許容 — UTF-8 BOM を先頭に付与するエディタも受理されます）、コンパイラは通常の宣言と並べてトップレベル文を受け入れ、暗黙のエントリ関数でそれらを包みます。型検査、篩検証、メモリ解析、コード生成など、後続のすべてのフェーズは、スクリプトを通常の `fn main()` プログラムとまったく同様に扱います。スクリプトモードはファイル先頭の単一のシグナルにすぎず、その下流ではバイナリをビルドするのと同一のコンパイラが動作します。

---

## トップレベル文 {#top-level-statements}

スクリプトモード内では、ライブラリのモジュールレベルでは構文エラーになる文も受理されます。使用できる構文の全体は次のとおりです。

```verum
#!/usr/bin/env verum

// 1. let 束縛 — ラッパーにスコープされた Python 風のローカル変数。
let greeting = "hello";
let target = "world";

// 2. 式文 — 任意の関数の呼び出し、print など。
print(f"{greeting}, {target}!");

// 3. defer / errdefer — スクリプト終了時の RAII クリーンアップ。
defer print("(cleanup ran)");

// 4. トップレベル宣言との混在 — ここで宣言し、下で呼び出します。
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

ソース上の記述順序はそのまま保持されます。AST 上では各要素（item）がラッパーの前に配置されますが、ラッパー本体には文が記述されたとおりの順序で保持されるため、余計な記述なしに `let x = …` からその上で宣言した `fn` を参照できます。

スクリプトでない `.vr` ファイル（shebang なし）ではこれらのトップレベル構文は**受理されません**。`let user = "x"` はライブラリモードの定数省略記法としてパースされ、`print(user); defer cleanup()` は宣言ではないため失敗します。厳格な shebang 要件によって 2 つの文法の曖昧さを排除し、同じファイルが暗黙的にモードを切り替えてしまうのを防いでいます。

---

## 終了コード {#exit-codes}

スクリプトモードと Verum の型システムが組み合わさることで得られる大きな利点は、**スクリプトの値がそのまま終了コードになる** ことです。すべてのケースは次の 3 つのルールで決まります。

### ルール 1 — 末尾式が終了コードになる {#rule-1-tail-expression-becomes-the-exit-code}

最後のトップレベル文が末尾セミコロンの*ない*式である場合、パーサはその式をラッパーの末尾位置に引き上げ、その値を返します。`Int` 型の値はそのままプロセスの終了ステータスになります。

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

これは標準的な Verum の「式としてのブロック」のセマンティクス（`fn f() -> Int { print("x"); 7 }` が 7 を返すのと同じルール）を暗黙のスクリプトラッパーに適用したものです。新しい構文も、`return` の小細工も、特別な「最後の値」ヒューリスティックもありません。

### ルール 2 — `Bool` は Unix の慣習に従う {#rule-2-bool-follows-unix-convention}

末尾の値が `Bool` である場合は Unix の終了コード慣習にマッピングされ、`true` → 0（成功）、`false` → 1（失敗）になります。

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // check_thing() が true を返せば終了コード 0、それ以外は 1
```

### ルール 3 — それ以外は成功になる {#rule-3-anything-else-is-success}

`Unit`（`()`）、`Nil`、`Float`、`Text`、オブジェクト、ポインタには終了コードとしての意味はありません。パニックを起こすか 0 以外の `Int`／`false` を返さない限り、スクリプトは 0 で終了します。そのため、単に何かを出力するだけのスクリプトは正常終了します。

```verum
#!/usr/bin/env verum
print("done");        // 終了コード 0
```

### `fn main()` とのティア間パリティ {#tier-parity-with-fn-main}

明示的な `fn main() -> Int` をインタプリタで実行する場合も同じ伝播ルールが働き、その戻り値が終了コードになります。これは AOT コンパイルでの挙動（C ランタイムが `main` の戻り値を `_exit` の引数に渡す）と一致しています。たとえば次のようになります。

```verum
fn main() -> Int {
    print("checking…");
    if check_failed() { return 2; }
    return 0;
}
```

```bash
$ verum run main.vr; echo "exit=$?"
checking…
exit=2
```

インタプリタパスと AOT パスはまったく同じ終了コードを返します — Tier 0 と Tier 1 の不一致は重大な契約違反とみなされます。

---

## 引数 {#arguments}

スクリプトは標準ライブラリを通じてコマンドライン引数を読み取ります。`core.base.env.args()` は、インデックス 0 にプログラム名が入った `List<Text>` として引数を返します。

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print(f"hello, {args[1]}!");
    0
}
```

```bash
$ ./greet.vr Alice
hello, Alice!
$ ./greet.vr; echo "exit=$?"
usage: greet.vr <name>
exit=2
```

スクリプトは `fn main` を宣言してはなりません。`fn main` を書きたくなったら、そのファイルはスクリプトではなくアプリケーションです。shebang を削除し、`verum run file.vr` で実行してください。

---

## 検証付き言語におけるスクリプトの利点 {#why-scripts-in-a-verified-language}

多くの「スクリプト」言語が動的型付けを採用しているのには理由があります。正しさよりも反復速度を優先するためです。Verum の前提は、型推論が十分に効き、コールドスタートの遅延が十分に小さく、コンパイラが十分にインクリメンタルであれば、その 2 つは実際にはトレードオフにならない、というものです。

具体的には、Verum スクリプトでは次のものが得られます。

- **篩型。** `let port: Int { self >= 1024 && self <= 65535 } = …` はスクリプトの読み込み時に検証されます。不正なリテラルは、プロセスが I/O を一切行う前に失敗します。
- **メモリ安全性。** 3 段階の CBGR（ケイパビリティ付き世代参照）。デフォルトの `&T` は参照外し 1 回あたり `< 15 ns` の目標チェック予算で動作し、`&checked T` はコンパイル時に安全性が証明されて `0 ns` オーバーヘッドになります。シェルスクリプトを置き換える小さなスクリプトでも、長期稼働サービスと同じ `O(1)` メモリ安全モデルを利用できます。
- **計算特性と明示的コンテキスト。** コンパイラがコンパイル時に計算特性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）を推論する一方、実行時の依存関係は明示的な `using [...]` コンテキスト境界を通過します。純粋性制約に違反したり未宣言のコンテキスト境界を越えたりするスクリプトは、デプロイの 3 分後ではなくコンパイル時に失敗します。
- **完全な標準ライブラリ。** HTTP クライアント、SQLite、JSON、並行処理用の nursery など、本番バイナリを支えるプリミティブは、30 行のスクリプトを保守する価値あるものにする要素でもあります。
- **同一の SMT ソルバー。** スクリプト内の関数に `@verify(formal)` を追加すれば、プロトコルライブラリを監査するのと同じ SMT ルーティングがスクリプトの契約も検証します。

スクリプトモードを使わないユーザーにとってのコストは **ゼロ** です。shebang のない `.vr` ファイルはスクリプトモードが存在しなかった頃とまったく同じようにコンパイルされ、宣言のみを含むスクリプトモードのソースではラッパーは生成されません。

---

## パーミッションによるスクリプトのサンドボックス化 {#sandboxing-scripts-with-permissions}

CLI は明示的なパーミッション付与（grant）を受け付け、対応するランタイムおよびネイティブのパーミッションゲートでそれを適用します。これは部分的な強制機構であり、信頼できないコードに対する完全な隔離ではありません。パーミッション宣言もランナーフラグも持たないソースは、従来の無制限モードのまま動作します。明示的に `permissions = []`、`default-permissions = []`、または `--deny-all` を指定すると、付与のないポリシーが設定されます。空のポリシーが無制限実行を選択することは決してありません。

### 付与（grant）の宣言 {#declaring-grants}

パーミッションはスクリプトのフロントマター（`// /// script` 行で区切られたインラインのメタデータブロック）に記述します。フロントマターは shebang の直後に配置します。

```verum
#!/usr/bin/env verum
// /// script
// permissions = []
// ///
print("sandboxed script");
0
```

各付与には **種類（kind）** と省略可能な **ターゲット（target）** があります。

| 種類 | 意味 | ターゲット指定の可否 |
|------|------|----------------------|
| `fs:read` | ファイルの読み取り | 可（`fs:read=./data`） |
| `fs:write` | ファイルの書き込み・作成・リンク解除 | 可 |
| `net` | TCP/UDP/HTTP のアウトバウンド通信および待受 | 可（`net=host:port`） |
| `run` | サブプロセスの起動、シグナル送信、非ゼロ終了 | 可（プログラムパス） |
| `ffi` | 生の FFI / インラインアセンブリ | 可（シンボル名） |
| `time` | 実時間・モノトニッククロックの読み取り | 不可 |
| `random` | ホスト CSPRNG のシード取得 | 不可 |
| `env` | プロセス環境変数の読み書き | 不可 |

ターゲットなしの指定は、そのスコープに対する **ワイルドカード** を許可します。`permissions = ["net"]` はすべての host:port の組み合わせを許可し、`permissions = ["net=internal.svc:5432"]` は記載されたターゲットを宣言します。実際にターゲット単位の強制が機能するかどうかは、該当するゲートがそのターゲット識別情報を渡しているかに依存します（下記の制限事項を参照）。1 つの宣言に複数のターゲットを指定すると加算的に組み合わされます（`["net=a:80", "net=b:80"]` は両方を許可）。

### CLI での上書き {#cli-overrides}

コマンドラインからパーミッションを選択することもできます。

```bash
$ verum run --allow=fs:read=./logs script.vr  # ファイルシステム付与を追加
$ verum run --deny-all script.vr            # すべての付与を拒否
$ verum run --allow-all script.vr           # すべてのスコープを許可
$ verum script.vr                          # フロントマターのポリシーを使用
```

CLI フラグはフロントマターの付与を **拡張（augment）** します。フロントマターで `["net"]` を宣言し、`--allow=fs:read=./tmp` を指定すると、その両方が有効になります。`--deny-all` は空集合、`--allow-all` は全体集合です。これら 2 つのフラグは排他的であり、個別の `--allow` 指定を上書きします。どちらのフラグも、通常の `.vr` ファイルを含め、ソースにフロントマターがない場合でもパーミッションポリシーを設定します。

ランナーオプションを使う場合は `verum run` を使用してください。直接実行 `verum script.vr ...` では、ファイル名以降の引数はパーミッションフラグのように見えるものも含めてそのままスクリプトに転送されます。

パーミッションモードとランナーの付与設定は、ソースやコンパイラ、その他の実行フラグとともに、VBC（Verum バイトコード）と AOT の両方のキャッシュ識別子に含まれます。制限付きのリクエストが無制限実行でキャッシュされたバイナリを再利用することはありません。

### 適用: 両ティアで同一のゲートを使用 {#enforcement-same-gate-both-tiers}

どちらのポリシービルダーも、解決済みの同じ CLI 付与とスコープマッピングを使用します。これにより一致するゲートでの判定は揃いますが、両実行ティアのすべての操作が必ずゲートに到達することを保証するものではありません。仕組みは次のとおりです。

* **インタプリタ（Tier 0）。** ディスパッチループ内にランタイムの `PermissionRouter` が組み込まれています。ゲート対象のすべての FFI 呼び出し（`open`、`connect`、`socket`、`_exit`、`mmap` など）およびすべての生システムコールゲートがこのルーターをチェックします。拒否された呼び出しは `permission denied: <scope>(<target>)` でパニックし、終了コード 143（ロジックパニックの終了コード 1 とは区別される SIGTERM 風のコード）で終了します。

* **AOT（Tier 1）。** CLI は解決済みポリシーを LLVM ローワー（lowerer）に渡し、LLVM ローワーは **コンパイル時に付与をバイナリへ焼き込みます**。バイトコード内の各 `PermissionAssert` オペコードは、実行時ではなくコンパイル時に呼び出し箇所ごとに次の 4 種類のいずれかの形式へローワーされます。

  | このスコープに対するポリシー状態 | 生成される IR |
  |----------------------------------|---------------|
  | 無条件で許可（ワイルドカード / always-allow） | **コードなし**（アサートは完全に除去され、LLVM にとってオーバーヘッドゼロ） |
  | 完全に拒否（いかなる形の付与もなし） | 無条件の `puts("permission denied …") + _exit(143) + unreachable`（LLVM が DCE によりゲートされた組み込み本体を除去） |
  | 特定のターゲットを列挙 | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }`（LLVM がこの switch をコンパクトな等値分岐列にコンパイル） |
  | スクリプトモードのポリシー未設定（信頼されたアプリケーションパス） | **コードなし**（すべてのゲートが除去され、インタプリタの全許可デフォルトと一致） |

  拒否ブランチは各パーミッションアサーション箇所で出力されるため、LLVM は同等のブランチを統合できます。これは OS レベルの隔離を提供するものではなく、パーミッションアサーションを持たない操作を保護するものでもありません。

* **ビルド時に確定。** AOT キャッシュキーにはパーミッションモードと付与内容が含まれるため、あるポリシー用にキャッシュされたバイナリが別のポリシーで再利用されることは決してありません。スクリプトのコンパイル済み `.bin` は、常にビルド時に有効だったポリシーを反映します。

### 適用の限界 {#enforcement-limits}

現在の CLI は、ファイルシステムの読み取り付与と書き込み付与を 1 つのランタイムスコープにマッピングしています。一部の FFI 境界ではパスやホストではなくプレースホルダとなるターゲットが渡されるため、きめ細かなターゲット指定の付与が一様に強制されるわけではありません。未分類の FFI シンボルは現在の境界テーブルをバイパスします。メモリ操作と暗号処理は、宣言された付与とは無関係に引き続き許可されます。

組み込みの `Engine`、コンパイル済みの `Session`、およびネストされた `World` の実行でも、ケイパビリティの継承パスが異なります。CLI ポリシーや `Engine.sandboxed()` を、サードパーティコードの完全な閉じ込め手段として扱わないでください。関連する実装境界は、[`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs)、[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)、および [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs) です。

### ワイヤフォーマット規約 {#wire-format-contract}

インタプリタと AOT ローワーは、ワイヤエンコードされた `PermissionAssert` オペコード（オペコード直後の 1 バイト即値）に対して安定した **スコープタグ** マッピングを共有します。

| バイト値 | スコープ |
|----------|----------|
| 0 | Syscall |
| 1 | FileSystem |
| 2 | Network |
| 3 | Process |
| 4 | Memory |
| 5 | Cryptography |
| 6 | Time |

未知のバイト値は最も制限の厳しいスコープである **Syscall** にフォールバックするため、不正な形式や将来のタグが付いた呼び出し箇所があっても、ゲートが弱まるのではなくより強い制限側に倒れます。

### 診断メッセージ {#diagnostics}

拒否された呼び出しは型付きのエラーを返します。インタプリタは次のように出力します。

```text
permission denied: Network(0xDEADBEEF)
```

AOT バイナリは、標準のパニックプロローグ付きでコンパイルされている場合、次のように出力して

```text
permission denied: script lacks `network` grant for this operation
```

終了コード 143 で終了します。ツール（テストランナー、オンコールダッシュボードなど）は終了コードによってケイパビリティ違反とロジックパニックを区別できます（143 = ケイパビリティ、1 = ロジック）。

---

## 仕様上の契約 {#the-contract}

信頼できる不変条件は次のとおりです。

1. **バイト位置 0 の `#!` shebang が唯一のスクリプトシグナルです。**
   `.vr` 拡張子でも、ディレクトリ配置規約でもありません。先頭 2 バイトが `#!`（または `EF BB BF` の BOM に続く `#!`）であるか、さもなければ通常のライブラリ／バイナリ用ソースとして扱われます。

2. **役割は重複しません。** アプリケーションは `fn main()` を持ち shebang を持たず、スクリプトは shebang を持ち `fn main()` を持ちません。スクリプトとしてタグ付けされたソース内で宣言された `fn main` は通常の関数であり、プログラムのエントリにはなりません。スクリプトをアプリケーションへ昇格させるには shebang を削除して `fn main()` を追加し、アプリケーションをスクリプトへ降格させるにはその逆を行います。

3. **純粋なライブラリソースは影響を受けません。** shebang もトップレベル文も持たない `.vr` ファイルは従来どおりにコンパイルされ、余分なラッパーも実行時コストも発生しません。

4. **エントリがない場合はエラーになります。** shebang も `fn main()` も持たない `.vr` ファイルは、両方の回復手順（shebang を追加するか `fn main()` を定義する）を案内する明確な「No entry point found」診断を出力します。

5. **インタプリタと AOT の終了コードは一致します。** スクリプトをインタプリタで実行しても、事前コンパイル（`verum run --aot script.vr`）しても、プロセスの終了コードは同じです。末尾の整数／`fn main` の戻り値は、両ティアを通じてまったく同じように OS に渡されます。
