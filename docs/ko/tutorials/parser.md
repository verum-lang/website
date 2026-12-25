---
sidebar_position: 5
title: "처음부터 파서 작성하기"
description: "`&Text` 슬라이스와 정제 타입 결과를 활용한 콤비네이터 스타일 파싱입니다."
locale: "ko"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/ko/docs/tutorials/parser"
---

# 처음부터 파서 작성하기 {#write-a-parser-from-scratch}

**소요 시간: 45분. 선수 지식: [언어 둘러보기](/ko/docs/getting-started/tour),
[패턴](/ko/docs/language/patterns).**

작은 표현식 언어를 위한 파서를 직접 만들어 보겠습니다:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

구현하면서 다음 내용을 다룹니다:

- 파서를 함수 타입 `fn(&Text, Int) -> Maybe<(T, Int)>`로 표현하기.
- 콤비네이터(`map`, `alt`, `seq`, `many`, `opt`) 구현하기.
- 커서에 정제 타입을 적용해 "입력 내부 위치"가 항상 건전(sound)함을 보장하기.
- 포괄적인 테스트와 작은 REPL 추가하기.

## 1. 타입 정의 {#1-the-types}

`src/parser/types.vr`:

```verum
/// 파서는 `pos`에서 시작하는 슬라이스를 소비하고,
/// `Some((value, new_pos))` 또는 `None`(현재 위치에서 매치 없음)을 반환합니다.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST 정의.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// 파스 오류는 위치와 기대한 내용을 함께 담습니다.
public type ParseError is { pos: Int, expected: Text };
```

## 2. 원자적 콤비네이터 {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// 단일 문자를 정확히 매치합니다.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// 술어(predicate)를 만족하는 모든 문자를 매치합니다.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// 공백 연속열을 매치합니다(빈 문자열 포함).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// 특정 키워드(비어 있지 않은 정확한 문자열)를 매치합니다.
fn keyword(k: &Text) -> Parser<Text> {
    let k = k.to_string();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && &input[pos..end] == &k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### 숫자 파서 {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // 선택적 부호
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // 소수점 앞의 숫자들
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // 선택적 소수점 + 추가 숫자들
        if p < input.len() && input.chars().nth(p).unwrap() == '.' {
            p += 1;
            while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
                p += 1;
            }
        }

        let text = &input[start..p];
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. 콤비네이터 조합기 {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// 파싱된 값을 변환합니다.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// `a`를 시도하고, 실패하면 같은 위치에서 `b`를 시도합니다.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// 순차 실행: `a`를 실행한 뒤 그 끝 위치에서 `b`를 실행합니다.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// 순차 실행 후 왼쪽 값만 유지합니다.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// 순차 실행 후 오른쪽 값만 유지합니다.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// 0회 이상 반복합니다.
fn many<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, mut pos| {
        let mut out = [];
        loop {
            match p(input, pos) {
                Maybe.Some((v, new_pos)) => {
                    out.push(v);
                    pos = new_pos;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((out, pos))
    }
}

/// 1회 이상 반복합니다.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// 선택적(optional) 매치입니다.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// 앞뒤 토큰으로 감싸고, 앞뒤 토큰은 버립니다.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// `sep`으로 구분된 `p`를 최소 1회 이상 파싱합니다.
fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}
```

## 4. 문법 {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Expression: term ((+|-) term)*
fn expr() -> Parser<Expr> {
    let add_op = map(right(whitespace(), char('+')), |_| "add");
    let sub_op = map(right(whitespace(), char('-')), |_| "sub");
    let op     = alt(add_op, sub_op);

    move |input, pos| {
        let (first, mut p) = term()(input, pos)?;
        let mut acc = first;
        loop {
            let ws = whitespace()(input, p).unwrap();
            p = ws.1;
            match op(input, p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = term()(input, np)?;
                    acc = match which.as_str() {
                        "add" => Expr.Add { left: Heap.new(acc), right: Heap.new(rhs) },
                        "sub" => Expr.Sub { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// Term: factor ((*|/) factor)*
fn term() -> Parser<Expr> {
    move |input, pos| {
        let (first, mut p) = factor()(input, pos)?;
        let mut acc = first;
        loop {
            let (_, ws_p) = whitespace()(input, p).unwrap();
            let mul_op = char('*');
            let div_op = char('/');
            match alt(map(mul_op, |_| "mul"), map(div_op, |_| "div"))(input, ws_p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = factor()(input, np)?;
                    acc = match which.as_str() {
                        "mul" => Expr.Mul { left: Heap.new(acc), right: Heap.new(rhs) },
                        "div" => Expr.Div { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// Factor: number | '(' expr ')'
fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if p1 < input.len() && input.chars().nth(p1).unwrap() == '(' {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// 최상위 진입점: 전체 입력을 파싱하고 실패 시 위치와 함께 오류를 반환합니다.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // 뒤따르는 공백 소비
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input".to_string() })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression".to_string() }),
    }
}
```

## 5. AST 평가기 {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`:

```verum
mount .super.types.Expr;

fn eval(e: &Expr) -> Float {
    match e {
        Expr.Num(n) => *n,
        Expr.Add { left, right } => eval(left) + eval(right),
        Expr.Sub { left, right } => eval(left) - eval(right),
        Expr.Mul { left, right } => eval(left) * eval(right),
        Expr.Div { left, right } => eval(left) / eval(right),
    }
}
```

## 6. `src/main.vr`의 REPL {#6-repl-in-src-main-vr}

```verum
mount .self.parser.*;

fn main() {
    let stdin = stdin();
    loop {
        print(&"> ");
        let line = stdin.read_line().unwrap_or("".to_string());
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed.to_string()) {
            Result.Ok(e)  => print(&f"{eval(&e)}"),
            Result.Err(err) => eprint(&f"error at pos {err.pos}: expected {err.expected}"),
        }
    }
}
```

## 7. 테스트 {#7-tests}

```verum
@cfg(test)
module tests {
    mount .super.parser.*;

    fn p(s: &'static str) -> Float { eval(&parse(&s.to_string()).unwrap()) }

    @test fn numbers() {
        assert_eq(p("42"), 42.0);
        assert_eq(p("3.14"), 3.14);
        assert_eq(p("-7"), -7.0);
    }

    @test fn precedence() {
        assert_eq(p("2 + 3 * 4"), 14.0);
        assert_eq(p("(2 + 3) * 4"), 20.0);
        assert_eq(p("10 - 2 - 3"), 5.0);       // 좌결합
    }

    @test fn whitespace_tolerance() {
        assert_eq(p("  1  +  2  *  3  "), 7.0);
    }

    @test fn parens() {
        assert_eq(p("(((42)))"), 42.0);
    }

    @test fn rejects_unbalanced() {
        assert(parse(&"(1 + 2".to_string()).is_err());
        assert(parse(&"1 + 2)".to_string()).is_err());
    }

    @property
    fn round_trip(n: Float) {
        // 문자열로 렌더링한 부동소수점 수를 파싱해 원래 값이 나오는지 확인합니다.
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // 부동소수점 반올림 오차 범위 내에서 일치합니다.
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. 실행하기 {#8-run-it}

```bash
$ verum test
   test tests.numbers                 ... ok
   test tests.precedence               ... ok
   test tests.whitespace_tolerance     ... ok
   test tests.parens                   ... ok
   test tests.rejects_unbalanced       ... ok
   test tests.round_trip               ... ok (100 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## 설계 노트 {#design-notes}

### 왜 트레이트가 아니라 클로저인가요? {#why-closures-not-a-trait}

`Parser<T>`를 함수 타입(`fn(&Text, Int) -> Maybe<(T, Int)>`)으로
정의했습니다. 이를 통해 다음과 같은 이점을 얻습니다:
- 오버헤드 없음 — 각 콤비네이터가 단순한 클로저입니다.
- 합성 가능성 — 반환 타입이 일반 함수이므로 `Heap<dyn Parser>`로 감쌀 필요가 없습니다.
- 타입 수준 기교 불필요 — 콤비네이터들이 일반 제네릭 함수로 자연스럽게 합성됩니다.

### 왜 `pos`를 정제 타입으로 추적하지 않았나요? {#why-not-track-pos-with-refinements}

`pos: Int { self <= input.len() }`처럼 정제 타입을 붙일 수도 있습니다.
그러면 솔버가 인덱스가 항상 범위 안에 있음을 증명하고, `input[pos]`가
런타임 검사 없이도 안전해집니다. 교육 목적상 여기서는 생략했지만,
프로덕션 파서에서는 적용할 가치가 충분합니다.

### 재귀 배리언트에 왜 `Heap<Expr>`을 사용하나요? {#why-heap-in-recursive-variants}

합 타입은 태그가 붙은 공용체(tagged union)이므로, 배리언트가 또 다른
`Expr`을 직접 포함하면 크기가 무한대가 됩니다. `Heap<Expr>`은 재귀를
끊어 주는 간접 참조로, AST 노드당 정확히 한 번의 힙 할당만 발생시킵니다.

### 오류 메시지 {#error-messages}

실제 파서는 오류 문맥(기대한 토큰 집합, 가장 멀리 진행된 오류 위치,
캐럿(`^`)이 포함된 소스 출력)을 누적합니다. 이 입문용 버전은 REPL에는
충분하며, `combine` 스타일의 오류 추적 모나드가 다음 단계가 됩니다.

## 배운 내용 {#what-you-learned}

- **파서 콤비네이터**: 일급 함수 + 제네릭 + 클로저.
- **재귀 AST 형태**: 합 타입 + `Heap<T>` 간접 참조.
- **패턴 기반 인터프리터**: `Expr` 배리언트에 대한 `match`.
- **속성 기반 테스트**: 왕복(round-trip) 불변식.

## 다음 단계 {#next}

- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)** —
  이 파서에 불변식(예: `AST size ≤ input length`)을 주석으로 달아 보십시오.
- 변수, `let`, 함수로 문법을 확장해 보십시오. 상태를 전달하기 위한
  `ParserCtx`가 필요해지며, 이것이 곧 실제 컴파일러로 가는 관문입니다.

## 함께 보기 {#see-also}

- **[패턴](/ko/docs/language/patterns)** — `eval`과 오류 처리에 사용된 매칭입니다.
- **[base → Maybe](/ko/docs/stdlib/base#maybe-optional-value)** —
  `?` 연산자는 콤비네이터 파싱에서 진가를 발휘합니다.
