---
sidebar_position: 34
title: 言語規則（Language Laws）
description: "欠陥クラス全体を表現不可能にする整形式規則 — コンストラクタ可視性ホライズンと真偽値等価性の明確化。"
locale: "ja"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/ja/docs/language/language-laws"
---

# 言語規則（Language Laws） {#language-laws}

Verum の設計哲学は、最も価値のある保証とは、リンタで検出したりコンパイラで修復したりするものではなく、そもそも**違反すること自体を言語上で表現不可能にする**ものだ、という考えに基づいています。このページでは *言語規則（language laws）* について解説します。これは文法の上に重ねられる整形式（well-formedness）規則です。優先順位や構文解析が規則によって変わることは決してありません — 規則は、意味が暗黙のうちに意外なものになってしまうプログラムのみを拒否します。

規則は次の 3 段階で展開されます。すなわち **warn**（デフォルト — 違反しても診断メッセージを出してコンパイルが通る）、**strict**（`VERUM_LANGUAGE_LAWS=strict` — 違反はエラーになる）、そして最終的には文書化されたレガシー向けエスケープハッチを備えたデフォルト strict モードです。`VERUM_LANGUAGE_LAWS=legacy` を設定すると、これらの診断は完全に無効になります。

:::caution{title="モード指定は環境変数のみです"}
`--language-laws` フラグはありません。`verum check --language-laws=strict` は `error: unexpected argument '--language-laws' found` で終了します。この変数はプロセスごとに 1 回読み取られるため、コマンド実行時に設定してください。

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**warn は、プログラムが引き続きコンパイルされ、問題の解決処理もそのまま行われることを意味します。** それがこの段階の目的であり、以下の規則を読む前に見ておく価値があります。次のファイルは何も宣言しておらず、`mount` もしていない標準ライブラリの型に属するコンストラクタを記述しています。

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

strict モードが何を行い、何を行わないかに注意してください。strict モードはホライズン外解決を取り下げるため、その名前には束縛先がなくなり、拒否は通常の **unbound variable（未束縛変数）** として届きます。`E430` としては報告されず、この規則の「修飾するか mount せよ」というヘルプも付きません。strict モードでなぜ名前が未束縛になったのかを知る必要がある場合は、warn モードの警告文を参照してください。

## 規則 1 — コンストラクタ可視性ホライズン {#law-1-constructor-visibility-horizon}

裸の（非修飾の）バリアントコンストラクタが合法となるのは、その所有側の直和型がファイルの *マウントホライズン（mount horizon）* 内にある場合のみです。

* その型が**同じファイル内で宣言されている**、または
* その型がファイルの**明示的な `mount` によって名前指定されている**（直接指定、または波括弧リスト経由 — バリアント名をマウントすると、その所有側の型もホライズンに入ります）、または
* その型が 3 つの**プレリュードキャリア**のいずれかである場合：`Maybe`、`Result`、`Ordering` — これらのコンストラクタ（`Some`、`None`、`Ok`、`Err`、`Less`、`Equal`、`Greater`）はどこでも裸のまま使用できます。

ホライズンの外では、`Type.Variant` のように修飾してコンストラクタを記述します。グロブマウント（`mount m.*`）は型と関数をインポートしますが、裸コンストラクタのホライズンを拡張**しません**。

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // ホライズン内: 明示的にマウントされている
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // 修飾あり: 常に合法
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: 型のマウントホライズン外にある裸コンストラクタ
                                // — `SomeOtherEnum.StrayCase` と書くかマウントしてください。
                                // デフォルト段階では警告（WARNING）: この関数はコンパイルが通り、
                                // `StrayCase` は所有者解決が選んだものに束縛されます。
                                // `VERUM_LANGUAGE_LAWS=strict` の下でのみエラーになります。
}
```

### 理由 {#why}

2 つの異なるライブラリモジュールが同じバリアント名の綴りを再利用することは正当にあり得ます（たとえば、更新フック操作としての `UoInsert` *と* 監査イベントとしての `UoInsert`、あるいは十数個の型が定義する `IoError` バリアントなど）。ホライズン規則がなければ、裸コンストラクタの解決にはグローバルなタイブレーク・ヒューリスティックが必要になります — そしてどのヒューリスティックも、時には誤った所有者を*暗黙のうちに*選び、誤った型や誤ったタグの値を作ってしまうことがあります。ホライズンは、所有者を**そのファイルの局所的で決定論的な事実**にします。すなわち、マウントされたちょうど 1 つの型がその名前を宣言しているか、あるいはプログラムが明示的にそれを指定するかのどちらかになります。

診断コード：`E430`（ホライズン外。候補の所有者一覧を "did-you-mean" として表示）および `E431`（ホライズン内の 2 つの型が同じコンストラクタを宣言している — 曖昧さを解消するために修飾すること）。

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: bare constructor 'Pending' is ambiguous between visible owners A, B
let y = A.Pending;    // 明示的な修飾：曖昧さなし
```

`E431` は宣言順に関係なく発行されます。`A` と `B` を入れ替えても一方の所有者を暗黙に選ぶのではなく、同じ曖昧性診断が出力されます。デフォルトの **warn** 段階では型チェッカーが `E431` を報告し、バイトコードへのローワリングも未解決の曖昧なコンストラクタを拒否します。`VERUM_LANGUAGE_LAWS=strict` では `E431` はハードエラーになります。期待される所有者型（関数パラメータや戻り値型注釈など）を与えるか、`A.Pending` のようにコンストラクタを修飾すると曖昧さなく解決されます。

## 規則 2 — 真偽値等価性の明確化 {#law-2-boolean-equality-clarity}

裸の `&&` / `||` 連鎖の中で、**両方のオペランドが `Bool` である** `==` または `!=` は、隣接する連言項も真偽値アトムである場合に括弧で囲む必要があります。

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // 明示的: 問題なし
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: `a && (a == a)` と構文解析され、
                                // それは単なる `a` になる — Bool オペランドでは
                                // どちらの解釈も型チェックを通るため、
                                // 誤った構文解析が黙って通ってしまう
{
    a
}
```

通常の比較には影響しません — `x == a || x == b` や `n >= 0 && flag == true` はそのまま有効です。

### 理由 {#why-1}

ほとんどの言語と同様に、Verum でも `==` は `&&` より強く結合します。この点は変更されません — 優先順位を変更すると既存プログラムの構文解析結果が暗黙に変わってしまい、どんなエラーよりも厄介な移行リスクになるためです。問題はより限定的です。オペランドが真偽値の場合、*どちらの*解釈も型チェックを通ってしまうため、プログラムが記述者の意図と異なる意味になっていることを知らせるものが何もありません。`requires`/`ensures` 節では、これは最悪の障害モードになります — 誤って記述された真偽値の法則がトートロジーとなり、*空虚に証明（prove vacuously）* されてしまう可能性があるためです。この規則は、その無言の食い違いを `E432` に変換し、実際の構文解析結果を両方の括弧付き解釈と並べて表示します。

## 規則 3 — 反駁不可能な束縛 {#law-3-irrefutable-binding}

3 つの構文位置では、ちょうど 1 つの値に対してちょうど 1 回だけ束縛が行われるため、そこで使われるパターンは毎回必ず一致しなければなりません。すなわち、**関数パラメータ**（呼び出し側が渡す値に対して照合される）、通常の **`let`**、そして**内包表記の `let` 節**（各行につき 1 回束縛される）です。

```verum
let n = 5;
let 7 = n;                       // E429: リテラルは多数の値のうち 1 つにしか一致しない
let 1..=9 = n;                   // E429: 範囲も同じ理由で不可
let 1 | 2 = n;                   // E429: 選択肢パターンも失敗し得る

set{ y for x in xs let 7 = x }   // E429: 節は行ごとに 1 回束縛される
```

反駁可能なケースには専用の構文生成規則 `let … else { … }` があり、内包表記では束縛の*前に* `if` 節でフィルタリングします。

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### 理由 {#why-2}

一致しないパターンは何も束縛せず、しかも何も警告しません。最初に測定されたのはパラメータのケースでした。`fn handle(Event.Keypress(code): Event)` を `Event.Click(999)` で呼び出すと、`Int` を返すと宣言された関数から生のバリアントハンドルが返されました — パニックでもなく、ペイロードでもなく、誤った型の誤った値が返されたのです。内包表記のケースはさらに深刻で、そのローワリングは照合テストを伴わない無条件の束縛になっているため、束縛先は未検査のペイロードスロットを保持し、最初のフィールド読み取りで null を参照外ししてしまいます。

規則 1 や規則 2 とは異なり、この規則は段階的導入ではありません — E429 は 3 つの位置すべてで warn モードなしのエラーになります。なぜなら、そのようなプログラムが意図どおりに動作する解釈が存在しないためです。

:::caution{title="バリアント側の検査はまだ強制されていません"}
`else` なしの `let Maybe.Some(x) = v;` は依然として受け入れられ、未検査のペイロードを束縛したままになります。バリアントの反駁可能性を判定するには解決済みの型が必要です — 単一バリアントのニュータイプに対する `let UserId(n) = id;` は常に一致するため合法のままでなければなりません — 一方、E429 を発生させる検査はパターンの構文だけを読み取っています。コードベースには `else` なしの修飾付き `let Type.Variant(…)` は一切存在せず、それを分解する 5 箇所もすべてすでに `let … else` を使っています。全数調査は 1 行で済み、出力される数こそが重要です。

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

標準エラーに 5 行が出力され、出力は `0` になります — `else` なしのものは 1 つもありません。型が複数のバリアントを持つ場合は常にこの形式で書いてください。
:::

## 検証との相互作用 {#interaction-with-verification}

規則 1 と規則 2 は、まず第一に証明サーフェス（proof surface）のために存在します。空虚な `ensures` は失敗する `ensures` より悪質であり、誤った所有者に束縛されたコンストラクタは誤った型についての証明義務を作ってしまいます。`@verify(thorough)` および決定論的プロファイルの下では、これらの規則の strict モードが暗黙に有効になります。規則 3 に段階的導入は不要です — 成立しなかった束縛が、自身の値に関する証明義務を負うことはできないからです。
