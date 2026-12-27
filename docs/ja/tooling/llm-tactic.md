---
sidebar_position: 17
title: LLM タクティックプロトコル
description: "Verum ドキュメント：LLM タクティックプロトコル。"
locale: "ja"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/ja/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — LCF スタイルのフェイルクローズド LLM 証明提案器 {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum は、LLM による支援が*設計上*健全であることを保証する最初の証明支援系です。LLM は任意のゴールに対してタクティック列を提案できますが、その提案は確定される前に**必ずカーネルによって再チェック**されます。カーネルがいずれかのステップを拒否した場合、提案は破棄され、監査証跡（audit trail）にその拒否が記録されます。

LLM がカーネルをバイパスすることは決してありません。これは LCF 原則を一般化したものです。誰が、あるいは何が提案したかにかかわらず、すべての項はカーネルによってチェックされます。

## クイックスタート {#quick-start}

`verum llm-tactic` を通じて証明トランスクリプトの提案、監査、リプレイが可能な、検証済みの算術ゴールです。

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## メンタルモデル {#mental-model}

このプロトコルは 4 つの要素で構成されます。

1. **ゴールサマリー** — フォーカスされた証明状態の型付き射影（定理名 + 命題 + 仮定 + スコープ内の補題 + 直近のタクティック履歴 + スコープ内のフレームワーク公理）。
2. **LLM アダプタ** — ゴールに対するタクティック列を提案します。モデル ID、プロンプトのハッシュ、補完結果のハッシュ、およびパースされたタクティック列を返します。
3. **カーネルチェッカー** — 提案されたすべてのステップをゴールに対して再チェックします。フェイルクローズドであり、チェッカーが健全であると*証明*できないステップはすべて拒否されます。
4. **監査証跡** — すべての証明をログから再現できるよう、モデル ID + プロンプトハッシュ + 補完ハッシュをキーとする追記専用（append-only）のイベントログです。

`verum llm-tactic propose` は、このプロトコルの 1 ラウンドをエンドツーエンドで統括実行します。

## サブコマンドリファレンス {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

1 ラウンドを実行します。設定されたアダプタにタクティック列を問い合わせ、ゲートを通してすべてのステップを再チェックし、判定結果を出力します。`--hint <TEXT>` を渡すと `echo` アダプタ（`--model` でラベル付けされ、デフォルトは `mock`）が実行されます。`--hint` を省略すると、`mock` アダプタがデフォルトのタクティック列（`intro`、`auto`）で実行されます。

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

不正な提案の例：

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

（カーネルによる拒否は非ゼロの終了コードを生じるため、CI はこれを自動的に検知できます。）

### `audit-trail` {#audit-trail}

ディスクに記録されたすべてのイベントを読み取ります。

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

すべてのイベントは **`model_id` + `prompt_hash` + `completion_hash`** を保持しているため、証明は再現可能です。同じプロンプトでアダプタを再実行すれば同じ補完結果が得られ、カーネルはそれを同一に再チェックします。

### `models` {#models}

利用可能なアダプタを一覧表示します。

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## 4 種類のイベント {#the-four-event-kinds}

プロトコルの各ラウンドは 1〜2 個の監査イベントを生成します。

| イベント | 発生タイミング |
|---|---|
| `LlmInvoked` | アダプタに問い合わせが行われ、提案が返されたとき（カーネルの判定結果にかかわらず記録されます）。 |
| `KernelAccepted` | カーネルがすべてのステップの再チェックに成功したとき。 |
| `KernelRejected` | カーネルが少なくとも 1 つのステップを拒否したとき（`failed_step_index` と `reason` を保持します）。 |
| `ProtocolError` | アダプタ自体がエラーを起こしたとき（通信 / 設定 / 拒否応答）。 |

成功したラウンドでは `LlmInvoked` + `KernelAccepted` が出力されます。拒否されたラウンドでは `LlmInvoked` + `KernelRejected` が出力されます。アダプタの障害では `ProtocolError` のみが出力されます。

## 検証コントラクト — `verum llm-tactic propose` {#validation-contract}

| ルール | エラー |
|---|---|
| `--theorem` が空 | `--theorem must be non-empty` |
| `--goal` が空 | `--goal must be non-empty` |
| `--format` が `plain`/`json` でない | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` の書式不正（`:::` がない） | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` の名前またはシグネチャが空 | `--lemma name + signature must be non-empty` |
| `--hyp` の書式不正（`:` がない） | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` の名前または型が空 | `--hyp name + type must be non-empty` |
| カーネルが提案を拒否した | 非ゼロ終了、`kernel rejected the LLM proposal` |

## 永続化 {#persistence}

デフォルトでは、監査証跡は 1 回の `propose` 呼び出しの間だけメモリ上に保持されます。イベントをディスクにフラッシュするには `--persist` を指定してください。

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

`--audit` を省略した場合のデフォルトパスは `target/.verum_cache/llm-proofs.jsonl`（プロジェクトのマニフェストディレクトリからの相対パス）です。

## フェイルクローズド・コントラクト {#the-fail-closed-contract}

このプロトコルを定義する不変条件は、**カーネルの判定が権威を持つ**ということです。LLM が何を提案しようと、監査証跡に何が書かれていようと、タクティック列を証明本体に確定する唯一の方法は、カーネルがすべてのステップを受理することです。

これは次のことを意味します。

- バグのある LLM（存在しないタクティックを幻覚するケース）は常に `KernelRejected` イベントを生成します。証明本体は変更されません。
- 悪意あるアダプタ（`False` を証明するために `apply axiom_of_choice` を注入しようとするケース）は、`axiom_of_choice` がすでにスコープ内の正当なフレームワーク引用でない限り成功できません（正当な引用である場合は、ユーザーがその信頼について責任を負います）。
- ネットワーク障害（クラウド LLM に到達できないケース）は `ProtocolError` イベントを生成します。証明本体は変更されず、ユーザーはリトライしたりアダプタを切り替えたりできます。

どの障害モードにおいても、**カーネルが信頼できる唯一の情報源（source of truth）**です。

### チェックの境界 {#checking-boundary}

CLI では、`verum llm-tactic propose` は `verum_verification::llm_tactic` の `PatternKernelChecker` を実行します。これは各ステップのタクティック先頭名を標準タクティック一覧と照合し、すべての `apply NAME` の対象が指定された `--lemma` リストに含まれているかを検証します。有効な `verum_kernel::AxiomRegistry` を保持するライブラリおよびコンパイラ利用者は、`KernelInferChecker` を用いて登録済みの公理・定義に対するカーネル保証付きの `apply NAME` 解決を強制できます。完全な意味論的証明の解決（discharge）は `verum verify` および `verum elaborate-proof` を通じて実行されます。

## ローカルとクラウド {#local-vs-cloud}

現在の CLI には 2 つのリファレンスアダプタ（決定論的なテスト実行用の `mock` と、`--hint` で手入力のシーケンスを渡す `echo`）が同梱されています。外部のローカル・オンデバイスアダプタやリモート HTTP アダプタも同じ `verum_verification::llm_tactic::LlmTacticAdapter` Rust インターフェースを通じて統合でき、同じ `KernelGate` による再チェックおよび JSONL の `AuditTrail` 記録（`model_id`、`prompt_hash`、`completion_hash`）を通過します。

## CI での利用 {#ci-usage}

回帰テスト用コーパスの監査証跡イベント数を固定しておけば、将来の提案の品質劣化（リグレッション）を即座に検出できます。

```bash
# `verum llm-tactic propose --persist` で提案を記録した後:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

監査証跡は**証明履歴の監査（proof-history auditing）**のベースラインとしても機能します。査読者は `verum llm-tactic audit-trail` を実行することで、どのステップがどのモデルによって提案されたかを正確に確認でき、コーパス内の LLM 支援証明について情報に基づいた信頼判断を下すことができます。

## 相互参照 {#cross-references}

- **[タクティックカタログ](/ja/docs/tooling/tactic-catalogue)** — 提案されるすべてのタクティックが従うべきコンビネータの仕様です。
- **[証明ドラフティング](/ja/docs/tooling/proof-drafting)** — LLM を使わないランク付き提案パス。ループ内にモデルを入れたくない IDE のホバーパネルに便利です。
- **[証明修復](/ja/docs/tooling/proof-repair)** — カーネルが拒否した際に、修復エンジンにランク付きの構造化修正案を問い合わせます。
- **[検証 → 反例](/ja/docs/verification/counterexamples)** — カーネルに拒否されたステップで SMT が SAT を返した場合、そのモデルが失敗の詳細となります。
