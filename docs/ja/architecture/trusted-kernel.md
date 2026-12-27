---
sidebar_position: 9
title: "カーネル信頼境界"
description: "スタンドアロンな verum_proof デュアルチェッカ（verum-native/1）、verum_source_proof アウトオブプロセス境界、より広範な verum_kernel CoreTerm インフラストラクチャ、および証明書リプレイ、ソルバ証明、監査レジストリの厳密な保証。"
locale: "ja"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "80e9415ff37a8e94"
slug: "/ja/docs/architecture/trusted-kernel"
---

# カーネル信頼境界 {#kernel-trust-boundaries}

Verum は証明の構築と証明の検査を分離しています。
その境界は実行可能な契約、すなわち「特定のチェッカが特定の型のもとで特定の項を受理する」という契約です。
検査スタックは 3 つの独立したクレート — `verum_proof`、`verum_source_proof`、および `verum_kernel` — によって構成されており、クレート名を挙げるだけではどの信頼契約が行使されたかを特定することはできません。

アーキテクチャ上の目標は、証明、実行可能プログラム、および明示的な仮定が結びついたまま維持されるシステム言語の実現です。
信頼できる結びつきを保つには、以下のサーフェスを明確に区別する必要があります。

| サーフェス | クレート | 入力と権限 | 受理が確立すること |
|---|---|---|---|
| `admission::replay`（`verum-native/1`） | `verum_proof` | 厳格な JSON `Judgment`（`profile`、`statement`、`certificate`）。`proof_checker`（代入 + WHNF）と `proof_checker_nbe`（NbE）の**両方**によって検査される | 選択された基盤（`Intensional` またはオプトインの `FunctionExtensionality`）のもとで、両方のアルゴリズムが `statement == claimed_type` における閉じた `Term` を受理すること |
| `process::worker_with_limits`（`verum-proof`） | `verum_proof` | OS の `setrlimit` 上限および実時間監視を備えた隔離子プロセス内での同じ `verum-native/1` 判定 | 同じデュアルチェッカ判定に加え、信頼できない入力をホストプロセスから隔離した検証済み `WorkerReceipt` |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | 厳格な `SourceRequest`（`verum-source-pi-id/1` または `verum-source-finite/1`）。隔離ワーカー内で `verum_fast_parser` によりパースされ、`verum-native/1` 判定へエラボレートされる | 正確な UTF-8 ソースバイト列とスパンが SHA-256 バインディングと一致し、有界デコードが JSON エンベロープおよび `AdmissionLimits` バジェットを強制したうえで、エラボレートされた判定が `verum_proof` を通過すること。コンパイラの低下処理やネイティブ実行を保証するものでは**ない** |
| `proof_checker::Certificate::verify` および `proof_checker_nbe::verify_certificate` | `verum_proof`（`verum_kernel` により再エクスポート） | 閉じた `Term` と `claimed_type` | 依存関数、ペア、同一性型、一階／添字付きデータ型、およびローカル定義に対する単一アルゴリズムでの直接検査 |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | より広範な名前付き `CoreTerm`、コンテキスト、および公理／帰納型レジストリ | 当該 API の規則および登録された仮定のもとでの受理 |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | `SmtCertificate` エンベロープと期待される義務ハッシュ | エンベロープ検査とゴール関連付けに続き、規則ごとの検査付き再構成が利用可能になるまでの明示的な拒否（`KernelError::UnsupportedSmtCertificate`） |
| 監査レジストリおよび `VerificationVerdict::StructuralOnly` | `verum_kernel` | 規則マニフェスト、引用文献、および宣言された要件 | `Discharged` 定理リプレイとは明確に区別された、構造的検査および来歴記録（`StructuralOnly`） |

ソース:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## クイックスタート {#quick-start}

外部公理なしで検証される閉じた算術定理と、実行可能な `main` を合わせて実行します。

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## カーネルの位置づけ {#where-the-kernel-sits}

```mermaid
flowchart LR
    SRC["Verum ソース宣言"] --> SP["verum_source_proof<br/>（隔離ワーカー: pi-id/1 または finite/1）"]
    SP --> C["閉じた verum-native/1 Judgment"]
    P["直接証明書プロデューサ"] --> C
    C --> ADM["verum_proof::admission<br/>（厳格デコード + 構造境界）"]
    ADM --> A["proof_checker（代入 + WHNF）"]
    ADM --> B["proof_checker_nbe（NbE）"]
    A --> V["ReplayOutcome::Accepted<br/>（両者の一致が必須）"]
    B --> V
    S["SMT ソルバ結果 + SmtCertificate"] --> R["verum_kernel エンベロープ + ハッシュ検査"]
    R --> W["拒否: UnsupportedSmtCertificate"]
    F["フレームワーク宣言 & マニフェスト"] --> T["VerificationVerdict::StructuralOnly"]
```

最小証明書ルートでは、タクティク探索やエラボレーションが良型な項を生成することを信頼する必要はありません。その結果は再度検査されるためです。
ただし、項を検査したとしても、その主張型（claimed type）がユーザーの意図した命題であることは確立されません。
ソース命題、インポートされた定義、および証明書を結びつけることは、プロデューサとコンシューマに課される別の責務です。

AST から最小ゴールへのブリッジは、定理パラメータおよび `requires` 句、ソース関数契約、ならびにソース篩型を明示的に拒否します。
これらのルートは、カーネルゴールを構築する前に `UnsupportedExpression` を返します。
明示的な形式的 `VerificationGoal` 入力は依然として別個の API です。
受理されるフラグメントと拒否結果については、[ソースからゴールへの境界](../verification/knowledge-systems.md#source-to-goal-boundary)を参照してください。

## `verum_proof` と `verum-native/1` デュアルチェッカ {#verumproof-and-the-verum-native-1-dual-checker}

`crates/verum_proof`（`#![forbid(unsafe_code)]`）はスタンドアロンで移植可能な証明項チェッカクレートであり、`verum_kernel::proof_checker` および `verum_kernel::proof_checker_nbe` はそのモジュールに対する薄い再エクスポートです。

受け入れエントリポイント `verum_proof::admission::replay` は、プロファイル **`verum-native/1`**（内包的。検証器は関数外延性のために明示的に `verum-native-funext/1` をオプトインすることもでき、提出された成果物が選択されたプロファイルを暗黙的に強化することはできません）に対して厳格な多段階パイプラインを強制します。

1. **厳格なデコードと構造境界（`AdmissionLimits`）**:
   再帰的デシリアライズのオーバーフローを起こすことなく、最大入力バイト数、反復的な JSON コンテナネスト深度、ノード数、および項の深さを強制し、未知の JSON フィールドや重複した JSON フィールドを拒否します。
2. **スコープと命題のバインディング**:
   すべての de Bruijn 変数が自身の束縛子の範囲内で閉じていること、および `judgment.statement == judgment.certificate.claimed_type` であることを検査します。
3. **独立したデュアル項検査**:
   代入／WHNF チェッカ（`Certificate::verify_with_foundation`）と正規化による評価チェッカ（`proof_checker_nbe::verify_certificate_with_foundation`）の**両方**を実行します。`ReplayOutcome::Accepted` となるには両方が成功しなければなりません。
4. **型付けされた運用結果とチェッカ識別子**:
   すべての失敗は明示的な `ReplayOutcome`（`Accepted`、`Rejected`、`Unsupported`、`ResourceExhausted`、`Inconclusive`）にマッピングされるため、正規化の燃料切れや構造上限が意味的な拒否に偽装されることはありません。
   すべての `Report` は、受け入れポリシー、プロファイル、およびチェッカソースに対する BLAKE3 `checker_identity()` ダイジェストを保持します。

信頼できない入力に対しては、`verum_proof::process`（および `verum-proof` バイナリ）が OS の `setrlimit` 上限（`RLIMIT_CPU`、`RLIMIT_STACK`、`RLIMIT_FSIZE`、`RLIMIT_CORE = 0`、および非 macOS Unix における `RLIMIT_AS`）と親プロセスによる実時間監視を備えた隔離子プロセス内でリプレイを実行し、判定を受理する前に返却された `WorkerReceipt` を検証します。

## `verum_source_proof` アウトオブプロセスソース境界 {#verumsourceproof-out-of-process-source-boundary}

`crates/verum_source_proof` は、本番パーサ（`verum_fast_parser`）および `verum_proof` の上に、オプトイン型の厳密ソースエラボレーションを提供します。

- **2 つの明示的プロファイル**: `verum-source-pi-id/1` は選択されたトップレベルの `theorem`、`lemma`、または `corollary` 宣言をエラボレートします（`forall` で記述された依存積や、明示的な項適用 `law(j)` で具体化されるメタ専用ランク 2 依存法則仮定 `fn<i: meta X>() -> E(...)` を含み、明示的な意味論を必要とする属性を持つ宣言は拒否します）。`verum-source-finite/1` は全域的な有限ソースフラグメントの契約を検査します。
- **厳密なソースバインディング**: すべての `SourceReport` は、完全なソースバイト列の SHA-256 ダイジェスト、正確な UTF-8 宣言スパン、エラボレータ識別子、および埋め込まれた `verum-native/1` の `Report` と `Judgment` を結びつけます（`SourceOutcome`: `Verified`、`Rejected`、`Unsupported`、`Inconclusive`、`Unavailable`）。
- **アウトオブプロセス隔離と有界レポートデコード**: 信頼できないソースリクエストは、サーバーや IDE のインプロセスではなく、境界付けられたワーカープロセス（`WORKER_LIMITS`、`verum-source-replay` バイナリ）で実行されます。呼び出し元は `SourceReport::decode_for(&bytes, &request)`（または `SourceReport::decode_bounded` + `validate_for`）を通じてワーカー出力をデコード・検証します。これにより `O(1)` スタックの反復 JSON エンベロープ検査（`REPORT_JSON_NESTING_LIMIT`）と `AdmissionLimits` 構造境界が強制され、128 個を超える JSON コンテナを含む正当な証明レポートも通常のスタック上で処理したうえで、プロファイル、宣言、ソース／スパンハッシュ、エラボレータ識別子、およびネイティブチェッカの一貫性を確認します。
- **スコープの限界**: いずれのソースプロファイルも、コンパイラの低下処理、バイトコード実行、またはネイティブコード生成を認証するものではありません。

Pi/Id の証明グラフに対し、`verum-source-replay --modules-review` はレビュー用のゴールを提案します。承認したゴールは入力とは別に保存してください。`verum-source-replay --modules-replay approved.json` はインポートグラフ全体を承認済みのゴールと照合し、各閉判断を同じディレクトリの `verum-proof` に渡します。ゴールの提案だけでは定理は検証されません。

## CoreTerm 計算体系 {#the-coreterm-calculus}

2 つの項言語にはそれぞれ異なる役割があります。

- **`proof_checker::Term`** は、de Bruijn インデックス、宇宙レベル式、依存関数とペア、同一性型、反射律、および端点添字付き輸送エリミネータを使用します。
  また、依存フィールドと添字を持つ完全な一階データ型宣言、所有コンストラクタ、添字付き帰納法、および検査済みローカル定義も備えています。
  任意の `Axiom`、SMT、篩型、またはキュービカル構成子は持ちません。
- **`term::CoreTerm`** は、エラボレーションおよび検証インフラストラクチャで使用される、より広範な名前付き束縛子表現です。
  また、篩型、キュービカル演算、商型、帰納型、モダリティ、および登録された公理も表現します。
  構成子が存在することは、表層言語のあらゆる使用法が最小証明書言語へ低下できることの証明ではありません。

受理されるフラグメントについては、[証明項規則リファレンス](../verification/trusted-kernel.md)を参照してください。
コンシューマは保存された成果物がどの計算体系を使用しているかを明示しなければならず、フォーマットラベルを書き換えるだけで両者を入れ替えることはできません。

## 型付け規則 {#typing-rules}

最小証明書チェッカは空のコンテキストから開始します。
主張型を妥当性検証し、証明項の型を推論してから、変換（conversion）を検査します。
宇宙レベルおよび依存代入はこの検査の一部です。
受理された開いたコンテキストの判定はそのコンテキストに条件付けられており、その仮定が解消（discharge）または抽象化されるまでは閉じた定理ではありません。

名前付きの `verify_full` は公理レジストリを受け取り、`verify_with_inductives` はさらに帰納型レジストリも受け取ります。
これらの信頼境界には、それらのルートで使用される検査済み宣言と明示的な仮定が含まれます。
レジストリ監査の成功は、特定の証明をその完全な命題に対して検査することの代替にはなりません。

名前付きの `CoreTerm::Refine` の場合、形成規則は宇宙内の基底型と、篩型束縛子によって拡張されたコンテキストにおける `Prop` 型の開いた述語を要求します。
チェッカは推論された述語型を正規化し、独立して深さ制限を強制します。
通常のブール値、データ値、型、または別の命題の証明で命題自体を置き換えることはできません。
ブール値のソース述語には、この境界の前に命題への検査済みリフレクションが必要です。
形成が確立するのはその篩型が型であるということだけであり、その要素（inhabitant）を供給したり述語のインスタンスを証明したりはしません。
この規則は、別個の移植可能な証明書計算体系を篩型コンストラクタで拡張するものではありません。

## `substitute` 関数 {#the-substitute-function}

最小チェッカは de Bruijn シフトおよび代入によって変数捕獲の回避を実装しています。
より広範な `CoreTerm` 実装は、名前付き束縛子とフレッシュ名生成を使用します。
これらのアルゴリズムは異なるキャリア上で動作し、個別にテストされています。

代入テストは具体的な実装上の欠陥を検出できます。
一方、完全なメタ理論的保存定理は、すべての許容可能な入力、コンテキスト、および簡約を追加で関連付けるものです。
これらは異なる形態の証跡です。

## 定義的等値性 {#definitional-equality}

変換は、選択されたチェッカおよびそれが利用可能な環境に依存します。
より広範な正規化器は、レジストリが供給された場合に透過的なレジストリ定義を展開できますが、不透明な公理は不透明なままです。
したがって、レジストリを追加することで、レジストリなしの呼び出しでは確立できない等値性が成立する場合があります。
正規化コードを共有していても、エントリポイント同士が互換になるわけではありません。

境界付けられたチェッカは変換を完了できない場合があります。
コンシューマは、その命題が偽であると推論するのではなく、そのリソース結果を保持しなければなりません。
この区別を保存された検証証跡に保持する方法については、[知識システムプロファイル](../verification/knowledge-systems.md)で規定されています。

## `AxiomRegistry` {#axiomregistry}

レジストリは、名前付き宣言、宣言された型、およびフレームワークの帰属を記録します。
透過的な定義と不透明な仮定は異なる役割を持ちます。定義には検査すべき本体があり、公準（postulate）は仮定し得るものを拡張します。
書誌参照は仮定の来歴を記述するものであり、その仮定を確立する証明項ではありません。

基盤プロファイル分類は、宣言された非互換性および未解決の引用を露呈させることができます。
それは相対的無矛盾性を証明したり、任意の基盤間の忠実な解釈を構築したりするものではありません。

## SMT 証明書 {#the-smt-certificate}

`SmtCertificate` は、エンベロープバージョン、バックエンド識別子、トレースバイト列、義務ハッシュ、および診断メタデータを保持します。
実行可能カーネルは `UnsupportedSmtCertificate` を報告する前にエンベロープを検証します。
不透明なソルバ出力には検査済みの再構成が存在しないため、公理ウィットネスや証明を生成することはできません。
不正なエンベロープはその固有の検証エラーを保持します。

`replay_smt_cert_with_obligation` はさらに、サポート外の証跡を拒否する前に、渡された期待ハッシュを比較します。
これにより異なる義務に対するエンベロープを検出できますが、ハッシュが一致してもそれは証明ではなく、ソルバの結果を認める許可にもなりません。
期待ハッシュは証明書自身からではなく、利用側のゴールから取得されなければなりません。

受け入れには、検査済みの規則ごとの再構成、または正確な義務に適用された検証済み決定手続きが必要です。
ソルバの診断情報とトレースは調査のための有用な証跡であり続けますが、最小の `.vproof` 導出ではありません。
抽象規則インベントリは `K_Smt` を `Unsupported` として記録し、エクスポートされる推論規則および定理集約から除外します。
`verum_kernel::verdict` において、構造検査、マニフェスト監査、および引用チェックは `VerificationVerdict::StructuralOnly` を報告し（`VerificationVerdict::Discharged` とは明示的に分離されており）、診断上の観測結果が定理解消（theorem-discharge）権限を付与することが決してないようにしています。

## TCB の列挙 {#tcb-enumeration}

閉じた最小証明書の場合、実行境界には選択されたチェッカ、証明書デコーダ、ホストツールチェーン／ランタイム、およびマシンが含まれます。
意味境界にはさらに、`claimed_type` とユーザーの意図した命題との間の対応関係が含まれます。

より広範なルートはそれぞれ独自の仮定を追加します。すなわち、レジストリ、ソルバ証明、外部証明の仮定、またはコンパイル意味論です。
これらの依存関係は結果に付随させたまま維持してください。
セルフホスティングは実装言語を変更するものであり、それ自体でコンパイラへの信頼を取り除いたり無矛盾性を確立したりするものではありません。

`KernelV0Kernel` は、ブートストラップマニフェストおよび宣言されたメタ理論要件を検査する前に、直接証明書チェッカを呼び出します。
したがって、これは独立した第 3 の項検査アルゴリズムではなく、ポリシーチェックを追加するものです。
[差分検証](../verification/two-kernel-architecture.md)を参照してください。

## テストカバレッジ {#test-coverage}

Verum 言語チェックアウトから以下を実行してください。

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

監査コマンドは選択されたパス上の `verum` バイナリを使用します。
その識別子を記録し、正例および拒否のコントロールをレポートとともに保持してください。
テストスイートが通過することは実行されたケースに対する証跡を与えますが、クリーンなマニフェストやチェッカ間の一致は、実装全体の健全性の証明ではありません。

## 関連項目 {#see-also}

- [知識システム検証プロファイル](../verification/knowledge-systems.md)
  — 再現可能なチェックと Noesis 統合契約。
- [信頼できる証明項チェッカ](../verification/trusted-kernel.md)
  — 規則、証明書言語、および限界。
- [外部証明器による検証](./external-prover-verification.md)
  — 外部ツールの受理が確立すること。
- [検証パイプライン](./verification-pipeline.md)
  — コンパイラ側の統合。
