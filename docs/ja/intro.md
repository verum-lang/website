---
sidebar_position: 1
title: はじめに
description: Verum 言語プラットフォーム（言語、実行、ライブラリ、ツール、検証）の全体像を把握し、目的に合った出発点を選びます。
slug: "/ja/docs/intro"
locale: "ja"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Verum 言語プラットフォーム {#the-verum-language-platform}

**Verum は、システムプログラミング言語、実行エンジン、標準ライブラリ、開発者ツール、そして検証基盤を 1 つのプラットフォームに統合します。**その中心的な設計課題は、プログラムのライフサイクル全体を通じて、型・メモリ・依存関係・契約・アーキテクチャをいかに協調させるかという点にあります。

まずは通常の関数、レコード、パターンマッチングから始めることができます。篩（ふるい）によって値に対する制約を表現し、コンテキストによって依存関係に名前を与え、契約と証明によってより強い性質を記述・検証できます。本プラットフォームが目指すのは、これらのレイヤーを密接に結び付け、システムに関する主張を実装と検証の両面へ遡って追跡できるようにすることです。

## 30 秒でわかる Verum {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

これを `order.vr` として保存し、`verum run --interp order.vr`（`--interp` は `--tier interpret` の短縮形です）を実行すると `Order 1 paid: 42` が出力されます。また、`verum verify order.vr` を実行すると `Positive` の篩型を静的に解消できます。統一された `type ... is` 構文ひとつで篩型・レコード・直和型を定義でき、`implement` でメソッドを関連付け、`match` で網羅性を検査し、`print(f"...")` でマクロ構文を使わずに整形出力を行えます。

## 出発点を選ぶ {#choose-a-starting-point}

| 目的 | 最初に読むページ | 次に進むページ |
|------|------------------|----------------|
| Rust、TypeScript、Go、または C++ からの移行 | [メンタルモデルとロゼッタストーン](/ja/docs/getting-started/mental-model) | [移行ガイド](/ja/docs/migrating/from-rust) |
| プログラムを実行する | [インストール](/ja/docs/getting-started/installation) | [最初の 1 時間](/ja/docs/getting-started/first-hour) |
| 構文を学ぶ | [言語ツアー](/ja/docs/getting-started/tour) | [言語リファレンス](/ja/docs/language/overview) |
| アプリケーションを構築する | [プロジェクト構造](/ja/docs/getting-started/project-structure) | [標準ライブラリ](/ja/docs/stdlib/overview) |
| 正当性チェックを追加する | [篩型](/ja/docs/language/refinement-types) | [契約](/ja/docs/verification/contracts) |
| 実行の仕組みを理解する | [ランタイムティア](/ja/docs/architecture/runtime-tiers) | [コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline) |
| 診断メッセージを調べる | [診断メッセージ](/ja/docs/reference/diagnostics) | [CLI リファレンス](/ja/docs/reference/cli-commands) |

## 各レイヤーの連携 {#how-the-layers-fit-together}

### 言語とデータ {#language-and-data}

レコード、直和型、網羅的なパターンマッチングによってドメインをモデル化します。プロトコルとジェネリクスにより再利用可能な振る舞いを表現できます。`List`、`Map`、`Set`、`Text` が共通のコレクション語彙を提供し、`Result` と `Maybe` が失敗しうる処理と任意の値を表します。

まずは[型](/ja/docs/language/types)から始め、続けて[プロトコル](/ja/docs/language/protocols)と[ジェネリクス](/ja/docs/language/generics)を確認してください。修飾付き型名によって宣言を所有するモジュールが識別されるため、同一のフィールドを持つ 2 つのレコードであっても互いに異なる型となりえます。

### 実行とメモリ {#execution-and-memory}

コンパイラはソースコードを Verum バイトコード（VBC）へ降下させます。インタープリタはそのバイトコードを直接実行し、LLVM AOT はネイティブプログラムへとコンパイルします。振る舞いを比較する際は、実行モードを明示的に指定してください。

```bash
verum run --tier interpret events.vr   # 短縮形: verum run --interp events.vr
verum run --tier aot events.vr         # 短縮形: verum run --aot events.vr
```

`--interp` と `--aot` は `--tier interpret` と `--tier aot` の短縮形です。各モードは同じ言語仕様と中間表現を共有していますが、実装のカバレッジは使用するワークロードに応じて評価する必要があります。モードの選択基準と制限事項については、[ランタイムガイド](/ja/docs/architecture/runtime-tiers)で説明しています。

参照修飾子はアクセスおよび検査ポリシーを記述するものであり、実行モードや所有権・リソース解放とは独立しています。ライフタイム保証を表現するために参照修飾子に依存する前に、[参照ガイド](/ja/docs/language/references)をお読みください。

### 依存関係・並行処理・ライブラリ {#dependencies-concurrency-and-libraries}

関数の `using [...]` 句には、その関数が必要とするコンテキストを指定します。これにより、ロギングやクロックなどの依存関係がインターフェースの一部として明示されます。詳細は[コンテキストシステム](/ja/docs/language/context-system)を参照してください。

非同期 API にも実行契約があります。現在の実装では、非同期関数を呼び出すとその本体が即座に（eagerly）開始されます。すでに計算された結果をタイムアウトやキャンセル用のラッパーに渡すだけで、元の処理が中断可能になると想定しないでください。操作境界の詳細は[非同期ガイド](/ja/docs/language/async-concurrency)で説明しています。

[標準ライブラリ](/ja/docs/stdlib/overview)は、基本コレクション、I/O、並行処理、およびアプリケーション向けモジュールを網羅しています。各モジュールの API やサポート状況については、それぞれのリファレンスと記載されているステータスを参照してください。

### 契約・証明・アーキテクチャ {#contracts-proofs-and-architecture}

篩は型に述語を付与します。契約は事前条件と事後条件を表現します。検証設定に応じて、義務が実行時に検査されるか、静的に解消されるか、あるいは証明書が付与されるかが決まります。実行時チェックには実行コストが伴い、証明による保証は対象となる性質、サポートされる構文要素、および明示された仮定に依存します。

アプリケーションレベルの性質については[契約](/ja/docs/verification/contracts)、明示的な証明作業については[証明](/ja/docs/verification/proofs)、検査境界については[信頼カーネル](/ja/docs/architecture/trusted-kernel)をお読みください。ある性質が検証されたとしても、それ自体がコンパイラ、ライブラリ、またはデプロイ環境の安全性を保証するものではありません。

[型としてのアーキテクチャ](/ja/docs/architecture-types)は、同じ考え方をケイパビリティ、依存関係、境界不変条件へと拡張します。アーキテクチャ上の主張とそのライフサイクルステータスにより、意図した構造を検査可能にします。

### ツールと開発ループ {#tools-and-the-development-loop}

CLI はコンパイルと実行に加え、フォーマット、テスト、解析のためのコマンドを統合して提供します。エディタ、ソースアーキテクチャビュー、およびソースに紐づいた実行結果を統合したローカルワークスペースを利用するには、`verum studio .` で **Verum Studio** を起動してください（[Studio 概要](/ja/studio)および [Studio マニュアル](/ja/docs/tooling/studio)を参照）。エディタ連携には Language Server を使用します。まずは [CLI ツール](/ja/docs/tooling/cli)、[エディタサポート](/ja/docs/tooling/lsp)、または[コマンドリファレンス](/ja/docs/reference/cli-commands)をご覧ください。

## 現在の実装状況 {#current-implementation}

**既知の制限事項:** インタープリタとネイティブ AOT のカバレッジは互換ではありません。ネイティブにおけるリソース破棄や、インポートされたジェネリック型と呼び出し可能型の特定の組み合わせには、依然として未解決の正当性ギャップが残っています。API の存在、型検査の通過、またはインタープリタでの実行成功は、同じプログラムがネイティブデプロイに対応していることを保証するものではありません。該当する契約については、[実行ガイド](/ja/docs/architecture/runtime-tiers)および[参照](/ja/docs/language/references)を参照してください。

具体的な評価を行う際は、ツールチェーンのバージョン、ターゲット、実行モード、および設定を記録し、その構成下でプログラムの正常系と異常系の双方を実行してください。プロセスの終了ステータスだけでなく、観測可能な出力やリソースの振る舞いも確認します。これらのチェックをアプリケーションと共に管理することで、ツールチェーンの変更に対しても同じ要件で評価を継続できます。

産業レベルの信頼性こそが本プラットフォームのエンジニアリング目標です。実戦投入への準備状況（レディネス）は、サポートされた構成と検証済みワークロードによって決まるものであり、依存する保証の背後には明確な限界と根拠が存在します。
