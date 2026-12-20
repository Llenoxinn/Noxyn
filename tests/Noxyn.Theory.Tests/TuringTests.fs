module Noxyn.Theory.Tests.TuringTests

open Xunit
open Noxyn.Theory.Turing

let private anbn =
    "q0, a -> q1, X, R\nq0, Y -> q3, Y, R\nq0, _ -> qa, _, S\nq1, a -> q1, a, R\nq1, Y -> q1, Y, R\nq1, b -> q2, Y, L\n"
    + "q2, a -> q2, a, L\nq2, Y -> q2, Y, L\nq2, X -> q0, X, R\nq3, Y -> q3, Y, R\nq3, _ -> qa, _, S"

let private machine text =
    match parse text "qa" "qr" with
    | Ok m -> m
    | Error e -> failwith e

let private runOn text input =
    match run (machine text) input with
    | Ok r -> r
    | Error e -> failwith e

[<Fact>]
let ``parse reads rules, the blank and a lowercase move`` () =
    let m = machine "q0, a -> q1, _, r\n\nq1, _ -> qa, X, S"
    Assert.Equal("q0", m.Start)
    Assert.Equal<Rule list>(
        [ { State = "q0"; Read = 'a'; Next = "q1"; Write = '_'; Move = Right }
          { State = "q1"; Read = '_'; Next = "qa"; Write = 'X'; Move = Stay } ],
        m.Rules)

[<Theory>]
[<InlineData("", "Enter at least one rule, like q0, a -> q1, X, R.")>]
[<InlineData("q0, a -> q1, X", "Line 1: write it as q0, a -> q1, X, R (state, read -> next state, write, move).")>]
[<InlineData("q0 a q1 X R", "Line 1: write it as q0, a -> q1, X, R (state, read -> next state, write, move).")>]
[<InlineData("q0, a -> q1, X, R\nq0, ab -> q1, X, R", "Line 2: the symbol to read must be one character (use _ for blank).")>]
[<InlineData("q0, a -> q1, , R", "Line 1: the symbol to write must be one character (use _ for blank).")>]
[<InlineData("\nq0, a -> q1, X, Up", "Line 2: the move must be L, R or S.")>]
[<InlineData("q 0, a -> q1, X, R", "Line 1: state names use letters and digits only.")>]
[<InlineData("q0, a -> q1, X, R\nq0, a -> q2, Y, L", "Line 2: q0 already has a rule for a; the machine must be deterministic.")>]
let ``parse reports the line of a mistake`` (text: string, expected: string) =
    Assert.Equal(Error expected, parse text "qa" "qr" |> Result.map ignore)

[<Fact>]
let ``parse checks the accept and reject names`` () =
    Assert.Equal(Error "The accept and reject states must differ.", parse "q0, a -> q0, a, R" "qa" "qa" |> Result.map ignore)
    Assert.Equal(Error "Name the accept state with letters and digits only.", parse "q0, a -> q0, a, R" "" "qr" |> Result.map ignore)

[<Fact>]
let ``parse allows 100 rules and rejects 101`` () =
    let rules n = [ for i in 1..n -> $"q{i}, a -> q{i}, a, R" ] |> String.concat "\n"
    Assert.True((parse (rules MaxRules) "qa" "qr").IsOk)
    Assert.Equal(Error "Use 100 rules or fewer.", parse (rules (MaxRules + 1)) "qa" "qr" |> Result.map ignore)

[<Theory>]
[<InlineData("aabb", true)>]
[<InlineData("", true)>]
[<InlineData("ab", true)>]
[<InlineData("aaabbb", true)>]
[<InlineData("abb", false)>]
[<InlineData("aab", false)>]
[<InlineData("ba", false)>]
let ``the a^n b^n machine decides the language`` (input: string, expected: bool) =
    let result = runOn anbn input
    Assert.Equal((if expected then Accepted else Rejected), result.Status)

[<Fact>]
let ``a run keeps every configuration and counts the steps`` () =
    let result = runOn anbn "ab"
    Assert.Equal(result.Steps + 1, result.Trace.Length)
    Assert.Equal({ State = "q0"; Tape = "ab"; Head = 0 }, result.Trace.Head)
    Assert.Equal({ State = "q1"; Tape = "Xb"; Head = 1 }, result.Trace[1])
    Assert.Equal("qa", result.Final.State)
    Assert.Equal("XY_", result.Final.Tape)

[<Fact>]
let ``a missing rule stops and rejects`` () =
    let result = runOn anbn "abb"
    Assert.Equal(Rejected, result.Status)
    Assert.Equal("no rule for state q3 reading b", result.Reason)

[<Fact>]
let ``reaching the reject state rejects`` () =
    let result = runOn "q0, a -> qr, a, S" "a"
    Assert.Equal(Rejected, result.Status)
    Assert.Equal(1, result.Steps)

[<Fact>]
let ``the tape grows to the left and right`` () =
    let result = runOn "q0, _ -> q1, A, L\nq1, _ -> q2, B, L\nq2, _ -> q3, C, R\nq3, B -> qa, B, R" ""
    Assert.Equal(Accepted, result.Status)
    Assert.Equal("CBA", result.Final.Tape)
    Assert.Equal({ State = "q1"; Tape = "_A"; Head = 0 }, result.Trace[1])

[<Fact>]
let ``a machine that never halts stops at the step limit`` () =
    let result = runOn "q0, _ -> q0, _, R" ""
    Assert.Equal(StepLimit, result.Status)
    Assert.Equal(MaxSteps, result.Steps)
    Assert.Equal(MaxTrace, result.Trace.Length)

[<Fact>]
let ``input is limited to 100 characters`` () =
    let m = machine anbn
    Assert.True((run m (String.replicate 100 "a")).IsOk)
    Assert.Equal(Error "Use 100 characters or fewer.", run m (String.replicate 101 "a") |> Result.map ignore)

[<Fact>]
let ``input cannot hold blanks or spaces`` () =
    let m = machine anbn
    Assert.True((run m "a_b").IsError)
    Assert.True((run m "a b").IsError)

[<Fact>]
let ``input cannot hold a comma because rules split on commas`` () =
    let m = machine anbn
    Assert.Equal(Error "The input cannot contain a comma: rules are split on commas.", run m "a,b" |> Result.map ignore)

[<Fact>]
let ``the rules text is limited to 5000 characters`` () =
    let rule = "q0, a -> q0, a, R"
    let padded n = rule + String.replicate (n - rule.Length) " "
    Assert.True((parse (padded MaxRulesText) "qa" "qr").IsOk)
    Assert.Equal(Error "Use 5000 characters or fewer in the rules.", parse (padded (MaxRulesText + 1)) "qa" "qr" |> Result.map ignore)
