---
sidebar_position: 3
title: 段階的検証
description: 実行時アサーションから相互検証された証明証明書および一貫性チェックに至る 13 の戦略ラダー。
locale: "ja"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/ja/docs/foundations/gradual-verification"
---

# 段階的検証 {#gradual-verification}

Verum における検証は、単一のモードではなく**スペクトラム**です。1 つのプログラムが 13 の戦略にまたがることは珍しくありません — プロトタイプには `runtime`、ビジネスロジックには `formal`、そして「ここが間違っていればロケットが墜落する」という 1 ページのコードには `certified` を適用するといった具合です。

このページでは、このラダーの構成、その意味論、コスト、そしてどのタイミングで次の段へ登るべきかを説明します。

## クイックスタート {#quick-start}

1 つの実行可能モジュール内で、篩型、チェック付きの関数事後条件、および SMT で解消される定理を組み合わせてみましょう。

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## 原則: バックエンドではなく意図を指定する {#principle-intent-not-backend}

`@verify(...)` が受け取るのはソルバ名ではなく**戦略**です。コンパイラは、ゴールの形状に基づいてケイパビリティルータを介し、単一アダプタ、ポートフォリオ、合成、または純粋なタクティクス探索へとディスパッチします。将来のバージョンでより優れたバックエンドが追加されても、あなたのコード上の注釈を変更する必要はありません。

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

`@verify(formal)` 属性は「機能するものなら何でも使え」という意味を持ちます。ルータは証明義務の理論（線形整数算術、限量子なし配列、ビットベクタなど）を調べ、それに応じてアダプタを選択します。

ディスパッチ規則については [verification/smt-routing](/ja/docs/verification/smt-routing) を参照してください。

## 13 の戦略 {#the-thirteen-strategies}

文法自身の列挙定義（`grammar/verum.ebnf`）は次のとおりです。

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**意図**: 「実行時にチェックする」。

- `assert`、`requires`、`ensures`、および篩述語が**実行時パニック**になります。
- SMT なし。静的証明なし。
- コスト: 呼び出しあたりナノ秒からマイクロ秒単位。`debug_assert` が使われていてリリースビルドの場合はチェックが省略されます。
- 用途: プロトタイプ、探索的コード、不変条件がまだ完全には定まっていないホットコード。

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires と ensures は実行時にチェックされる
}
```

### `static` {#static}

**意図**: 「型システムでチェックできる範囲をチェックする」。

- データフロー: 未使用の可変状態、未初期化読み取り、網羅されていないマッチ。
- CBGR（ケイパビリティ付き世代参照）: 参照ティア（[language/cbgr](/ja/docs/language/cbgr) を参照）。
- 述語が SMT ネイティブかつ決定可能である場合の篩型付け。
- 非自明な証明義務に対してソルバは実行されず、それらは実行時チェックになります。
- コスト: コンパイル時のみ。`@verify(static)`、`[verify].default_strategy = "static"`、またはビルドプロファイルの `verification = "static"` を通じてオプトインします。
- 用途: コンパイラの静的チェックで十分なあらゆる箇所。

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // ゼロ除算チェックは不要
}
```

### `formal` {#formal}

**意図**: 「すべての証明義務を SMT エンジンで証明する」。

- SMT で解消可能なすべてのゴールがソルバへ送られます。
- ソルバは設定されたタイムアウトで実行されます（`verum.toml` の `[verify].solver_timeout_ms` のデフォルトは 10 000 ms、CLI の `verum verify --timeout` のデフォルトは 120 s）。
- 充足不能でない（反証可能な）ゴールは、反例を伴うコンパイルエラーになります。
- コスト: 義務あたり 10 ms 〜 10 s。
- 用途: ビジネスロジック、ドメイン不変条件、通常サービス内の重要な関数。
- これは**推奨される出発点の段**です。コンパイル時間を引き延ばすことなく、検証による恩恵の大半を獲得できます。

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**意図**: 「これが私のタクティクス証明だ — 再チェックしてくれ」。

歴史的には `formal` のエイリアスでしたが、現在は**独立した**戦略です。

- ユーザーが `proof { … }` タクティクスブロックを供給し、信頼カーネルがそれを再チェックします。
- ユーザー側の作成時間に上限はなく、結果は機械的にチェックされます。帰納法をはじめ、SMT 単体では到達できないあらゆる証明を許容します（ν = ω + 1 — 純粋な SMT を上回る最初の段）。
- 用途: （コード契約ではなく）定理全般、帰納法や補題分解を伴うあらゆる証明。

### `fast` {#fast}

**意図**: 「できる限り素早く証明し、残りは実行時チェックへ降格させる」。

- 短いタイムアウト（基本の `[verify].solver_timeout_ms` の `0.3×`）を伴う SMT。
- タイムアウトした証明義務は静かに実行時チェックへ降格されます。
- コンパイラは検証のタイミングとコスト内訳を記録します（`verum verify --profile --show-cost` を参照）。
- コスト: コンパイルは `formal` より 3 倍高速。証明された義務の追加実行時コストはゼロ、降格したものにはわずかなコストがかかります。
- 用途: 反復的な開発ループ、ブランチ上の CI、ビルド時間の痛みが支配的な低クリティカルコード。

トレードオフ: より厳しい戦略なら拒否されたはずのコードをマージしてしまう可能性があります。リリース前に main ブランチ上で `@verify(formal)` を実行してください。

### `complexity_typed` {#complexitytyped}

**意図**: 「有界算術理論の内部で多項式時間の証明義務を解消する」。

- 有界算術検証: 証明義務は、プラグマレベルで選択された `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` 階層を通じてルーティングされます。
- ラダー上では厳密に `fast` と `formal` の間に位置します（ν = 3）。
- CI 予算は ≤ 30 s であり、UNKNOWN は `fast` と同様に保守的な受理へ降格します。
- 用途: *計算量の上界そのもの*が契約の一部となっている計算量に敏感なコード（多項式時間保証、実行可能性証明）。

### `thorough` {#thorough}

**意図**: 「利用可能なあらゆる手段を並列に投入する」。

- 利用可能なソルバアダプタとタクティクス探索戦略を並列に競走させます。
- 最初に成功して閉じた戦略が勝ちとなります。
- 失敗した戦略は、異なるタクティクス、補題集合、ヒューリスティクスを用いて再試行されます。
- 完全な仕様記述規律を要求します: `decreases`、`invariant`、`frame` 句が必須です（ν = ω · 2）。
- コスト: コンパイル時間は `formal` の 2 倍。追加の実行時コストはゼロ。
- 用途: `formal` では閉じられなかった難しいゴール、検証密度の高いモジュール、リリース前の引き締めパス。

### `reliable` {#reliable}

**意図**: 「独立した 2 つのソルバが一致しなければならない」。

歴史的には `thorough` のエイリアスでしたが、現在は**独立した**戦略です。

- `thorough` を実行した上で、**独立した複数の検証エンジン**が一致して UNSAT を返すことを要求します。不一致が生じた場合は UNKNOWN に降格します（ν = ω · 2 + 1）。
- コスト: ≈ `thorough` の 2 倍。
- 用途: 信頼性が引用される結果 — レビューゲート、ソルバのバグに対する徹底した警戒、`certified` 前のクロスチェック。

### `certified` {#certified}

**意図**: 正確な命題に対して独立して検査可能な証拠を要求する。

戦略名だけではその証拠は提供されません。レポートにおける実際の証拠種別とチェッカーの結果を確認してください。ソルバ間の合意、構造的証明書エンベロープ、あるいはソース来歴レコードはネイティブの証明項ではありません。`verum check --export-proofs` によって汎用的な外部証明書アーカイブが出力されることはありません。

[ネイティブ証明リプレイプロファイル](/ja/docs/tooling/native-proof-replay)は、受け入れられた判断に対する具体的な検査パスを提供します。それらの厳密なソースプロファイルは、依存論理定理と有限な関数本体契約を区別します。リプレイを成功させるには、実際の命題と証明書が、選択された基礎理論および制限のもとで両方のネイティブアルゴリズムを通過する必要があります。未対応の命題やリソース枯渇は明示的な非成功として扱われます。

[外部プロジェクト向け証明エクスポート](/ja/docs/verification/proof-export)は、完全に型付けされたソース命題と証明を変換を通じてそのまま運べるようになるまで利用できません。検証ラベルは、規制上の認証や、証明されたソースと実行可能動作との対応関係を確立するものではありません。

### `coherent_static`、`coherent_runtime`、`coherent` {#coherentstatic-coherentruntime-coherent}

**意図**: 「主張（α）だけでなく、その実行時ストーリー（ε）との一貫性も検証する」。

coherent ファミリは、静的な α 証明書と ε 側（`@enact(epsilon = ...)` に付与された実行時動作の主張）という 2 つの成果物を相互に検査します。

- **`coherent_static`** — α 側は `certified` スタイルで検証され、ε 側は*記号的*な ε 主張を通じて解消されます。実行時モニタはありません。多項式時間、CI 予算 ≤ 60 s（ν = ω·2 + 3）。
- **`coherent_runtime`** — α 側は `certified`、ε 側は実行時 ε-モニタ層を通じて実行時に検査されます（完全な coherent-rule カーネル検証が完了するまでの間、`verum audit --coherent` は現在保留中ステータスを報告することに注意してください）。トレース有界、CI 予算 ≤ 5 min（ν = ω·2 + 4）。
- **`coherent`** — 厳格な形式: α-articulation と ε-coordinate の**両方**がコンパイル時に解消され、カーネルが両方の証明書を再検査します。単一指数時間、CI 予算 ≤ 30 min（ν = ω·2 + 5）。

`verum_kernel::eps_mu` 一貫性機構によって支えられています（[Actic 双対](../verification/actic-dual.md)および[検証セクションの段階的検証](../verification/gradual-verification.md)を参照）。用途: 静的に証明された主張が、単に実行可能意味論と共存するだけでなく、それと一致していることを実証しなければならない証明コーパスやカーネル。

### `synthesize` {#synthesize}

**意図**: 「実装をチェックするのではなく、仕様から実装を生成する」。

- 仕様をプログラム合成問題として扱います。
- 与えられた `requires` / `ensures` / 型シグネチャを証明可能に満たす関数本体を生成します。
- 単純な代数的コード、ルックアップテーブル、手で書くには煩雑な状態機械などに有用です。
- コスト: 探索深さ依存 — 実用的なケースで `formal` の 5 倍。
- 用途: ボイラープレート生成、「何が欲しいかは分かっているが、どう実装すればよいか考えたくない」問題。

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // コンパイラによって合成される本体
}
```

合成エンジンは有界であるため、複雑な合成ゴール（存在限量子や再帰を伴うもの）は現在のところ失敗します。関数が真に機械的である場合を除き、コードを書いて `formal` を使うことを推奨します。

## `@verify` 注釈がない場合のデフォルト {#default-without-a-verify-annotation}

注釈のない関数は、有効なプロジェクトプロファイルとマニフェストのデフォルトに従います。`application` および `systems` プロファイルは `dev` と `release` の双方でデフォルトが **`runtime`** であり、一方で `research` プロファイルは **`formal`**（`dev` / `test`）および **`certified`**（`release`）をデフォルトとします。これとは別に、`verum.toml` 内の `[verify].default_strategy` のデフォルトは **`"formal"`**（`solver_timeout_ms = 10000`）です。

プロジェクト全体の検証デフォルトを明示的に設定するには次のようにします。

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## 現実的な組み合わせ {#a-realistic-mixture}

```verum
// ホットパス、積極的に証明される
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// ドメインロジック; SMT をフルパワーで適用
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// 通常のコード — 有効なプロファイルのデフォルトに従う
public fn format_duration(d: Duration) -> Text { ... }

// プロトタイプコード; 後から精緻化する
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

すべての注釈は明示的です。レビュー時には戦略ラベルを走査して「なぜこれはまだ `runtime` なのか？」あるいは「これは `certified` に値するか？」と問うことができます。

## ラダーを登る {#moving-up-the-ladder}

昇格は**機械的**です。

1. `runtime` から始めます。アサーションを書きます。テストします。
2. `verum verify --profile --show-cost`（または `verum verify --ladder`）を確認します — 関数ごとのタイミング、コスト内訳、および戦略の判定結果が報告されます。
3. ホットな不変条件に篩型または `ensures` 句で注釈を付けます。
4. `@verify(formal)` へアップグレードします。コンパイラが SMT の証明義務を出力します。
5. クリティカルなスライスについては、`@verify(thorough)` または `@verify(certified)` へと引き上げます。

各ステップで**コード自体は変わりません** — 変わるのは保証だけです。

## コストのまとめ {#costs-summary}

| 戦略               | ベースラインに対するコンパイル時間 | 実行時コスト            |
|--------------------|------------------------------------|-------------------------|
| `runtime`          | 同等                               | 呼び出しごとのパニックチェック |
| `static`           | 同等（ベースライン）               | ゼロ                    |
| `fast`             | 関数あたり +5-15%                  | 一部のパニックチェック  |
| `complexity_typed` | 有界（≤ 30 s CI 予算）             | ゼロ（UNKNOWN は `fast` と同様に降格） |
| `formal`           | 関数あたり +20-50%                 | ゼロ                    |
| `proof`            | ユーザー作成タクティクス時間; カーネル再検査は高速 | ゼロ    |
| `thorough`         | 関数あたり +50-150%                | ゼロ                    |
| `reliable`         | ≈ `thorough` の 2 倍（2 ソルバ）   | ゼロ                    |
| `certified`        | 関数あたり +200-500%               | ゼロ                    |
| `coherent_static`  | 多項式時間（≤ 60 s CI 予算）       | ゼロ                    |
| `coherent_runtime` | ≤ 5 min CI 予算                    | トレース済みパス上の ε-モニタ |
| `coherent`         | 最悪ケース単一指数時間             | ゼロ                    |
| `synthesize`       | 関数あたり +500%+                  | ゼロ                    |

完全に未検証のベースラインに対する相対値です。実際の数値はゴールの複雑さに依存します。十分にチューニングされたプロジェクトでは 10 倍程度、まれな病的ケースでは 100 倍程度になることを見込んでください。

## 段階的が意味**しない**こと {#what-gradual-does-not-mean}

段階的検証とは「多く支払えば多く得られる」という意味ではありません。SMT による解消は**実行時には無償**です — 証明された義務は完全に消去されます。

あなたが支払うのはコンパイル時間と不変条件を書くための認知コストです。冗長な実行時チェックが取り除かれるため、*成果物*であるバイナリは、より多くが証明されるほどむしろ**小さく**なることさえあります。

また、段階的であることは信頼の**連続性**を意味するものでもありません。`runtime` 関数が `formal` な呼び出し元から部分的に信頼されるわけではありません。呼び出し元自身の `formal` 注釈は「自らの義務を証明せよ」という意味です。その義務の一部が `runtime` な呼び出し先から来ている場合、ソルバはそれらを公理として扱います — この事実は証明出力およびエラボレートされた `.vproof` 証明書内に明確に記録されます（`verum check-proof` で再検査されます）。

## 呼び出し境界をまたぐ `@verify` 戦略の相互作用 {#interaction-with-verify-strategies-across-call-boundaries}

`@verify(formal)` 関数が `@verify(runtime)` 関数を呼び出す場合:

- 呼び出し先の `ensures` は、呼び出し元のコンテキストにおける**コンパイル時の仮定**になります。
- 呼び出し先の `requires` は、依然として呼び出し箇所で（呼び出し元の戦略によって）解消されなければなりません。

戦略が厳密に加法的でない唯一の箇所がここですが、これは適切なデフォルトです。これにより「形式的なコア、実行時のシェル」というアーキテクチャが機能します。すなわち、シェル関数は `runtime` を使って何も証明しませんが、そのシグネチャがコアの証明へと情報を供給します。

## ツール群 {#tooling}

- **`verum check`** — 有効な設定のもとで型検査と静的検査を実行します。
- **`verum check -Z verify.default_strategy=formal`**（または **`verum build --verify formal`**）— CLI からデフォルトの検証戦略を一時的に上書きします。
- **`verum verify --profile` / `--show-cost` / `--ladder`** — 関数ごとの検証時間、コスト内訳、および 13 戦略ラダーの判定を報告します（JSON を保存するには `--export <PATH>` を渡します）。
- **[ネイティブ証明リプレイ](/ja/docs/tooling/native-proof-replay)** — 明示的なプロファイルのもとで、正確なネイティブ判断またはサポートされたソース宣言を検査します。

コマンドサーフェス全体については [tooling/cli](/ja/docs/tooling/cli) を参照してください。

## 関連項目 {#see-also}

- **[エンジニアリング原則](/ja/docs/foundations/principles)** — 原則 4。
- **[verification/gradual-verification](/ja/docs/verification/gradual-verification)** — 戦略がどのように合成されるかのメカニズム。
- **[verification/smt-routing](/ja/docs/verification/smt-routing)** — ルータがどのようにバックエンドを選択するか。
- **[verification/proofs](/ja/docs/verification/proofs)** — 関数をラダーの上へ昇格させる実例。
- **[language/proof-dsl](/ja/docs/language/proof-dsl)** — `formal` / `certified` 戦略を支える定理レベルの証明。
