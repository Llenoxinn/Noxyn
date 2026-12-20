module Noxyn.Theory.Tests.GrammarTests

open Xunit
open Noxyn.Theory.Grammar

let private grammar text =
    match parse text with
    | Ok g -> g
    | Error error -> failwith $"{error}"

let private cnf text =
    match toCnf (grammar text) with
    | Ok steps -> (List.last steps).Grammar
    | Error error -> failwith error

let private accepts text input =
    let result = cyk (cnf text) input
    result.Tree.IsSome

let private isCnf (g: Grammar) =
    g.Rules
    |> List.forall (fun (left, right) ->
        match right with
        | [ t ] -> not (isNonterminal g t)
        | [ b; c ] -> isNonterminal g b && isNonterminal g c && b <> g.Start && c <> g.Start
        | [] -> left = g.Start
        | _ -> false)

[<Fact>]
let ``parse reads alternatives, ε and both arrows`` () =
    let g = grammar "S -> aSb | ε\nA → a A | b"
    Assert.Equal("S", g.Start)
    Assert.Equal<(string * string list) list>(
        [ "S", [ "a"; "S"; "b" ]; "S", []; "A", [ "a"; "A" ]; "A", [ "b" ] ],
        g.Rules)

[<Theory>]
[<InlineData("", "Enter at least one rule, like S -> aSb | ε.")>]
[<InlineData("S -> aB", "Line 1: B has no rules.")>]
[<InlineData("s -> a", "Line 1: write it as S -> a | b, with one capital letter on the left.")>]
[<InlineData("S -> a |", "Line 1: write ε for the empty string.")>]
let ``parse rejects bad grammars`` (text: string, message: string) =
    match parse text with
    | Error error -> Assert.Equal(message, error)
    | Ok _ -> failwith "expected an error"

[<Fact>]
let ``parse limits the number of productions`` () =
    let text = "S -> " + String.concat " | " (List.replicate 31 "a")

    match parse text with
    | Error error -> Assert.Equal("Use 30 productions or fewer.", error)
    | Ok _ -> failwith "expected an error"

[<Fact>]
let ``the conversion names each step and ends in Chomsky normal form`` () =
    match toCnf (grammar "S -> aSb | ε") with
    | Ok steps ->
        Assert.Equal<string list>([ "Original"; "START"; "DEL"; "UNIT"; "TERM"; "BIN" ], steps |> List.map _.Name)
        Assert.True(isCnf (List.last steps).Grammar)
    | Error error -> failwith error

[<Fact>]
let ``a grammar already in CNF still passes every step`` () =
    let g = cnf "S -> AB\nA -> a\nB -> b"
    Assert.True(isCnf g)
    Assert.Equal("S", g.Start)

[<Theory>]
[<InlineData("aabb", true)>]
[<InlineData("", true)>]
[<InlineData("ab", true)>]
[<InlineData("aab", false)>]
[<InlineData("ba", false)>]
let ``S -> aSb | ε recognises a^n b^n`` (input: string, expected: bool) =
    Assert.Equal(expected, accepts "S -> aSb | ε" input)

[<Theory>]
[<InlineData("(()())", true)>]
[<InlineData("())", false)>]
let ``balanced parentheses`` (input: string, expected: bool) =
    Assert.Equal(expected, accepts "S -> SS | (S) | ()" input)

[<Fact>]
let ``unit rules are followed`` () =
    Assert.True(accepts "S -> A\nA -> B\nB -> b" "b")

[<Fact>]
let ``the parse tree spells the input`` () =
    let rec leaves tree =
        match tree.Children with
        | [] -> [ tree.Symbol ]
        | children -> children |> List.collect leaves

    let g = cnf "S -> aSb | ε"

    match (cyk g "aabb").Tree with
    | Some tree ->
        Assert.Equal(g.Start, tree.Symbol)
        Assert.Equal("aabb", String.concat "" (leaves tree))
    | None -> failwith "expected a tree"

[<Fact>]
let ``the table holds the nonterminals for every substring`` () =
    let g = cnf "S -> AB\nA -> a\nB -> b"
    let result = cyk g "ab"
    Assert.Equal<string list>([ "A" ], result.Table[0][0])
    Assert.Equal<string list>([ "B" ], result.Table[0][1])
    Assert.Equal<string list>([ "S" ], result.Table[1][0])

[<Fact>]
let ``a grammar that blows up is refused`` () =
    // Ten different nullable symbols give 2^10 - 1 versions of the S rule.
    let text =
        "S -> ABCDEFGHIJ\n"
        + String.concat "\n" [ for c in "ABCDEFGHIJ" -> $"{c} -> {System.Char.ToLower c} | ε" ]

    match toCnf (grammar text) with
    | Error error -> Assert.Equal("The Chomsky normal form would need more than 500 rules.", error)
    | Ok _ -> failwith "expected an error"

[<Fact>]
let ``a grammar that would blow up is refused before it is expanded`` () =
    // 2^25 versions of S: building them would hang, so the count is checked first.
    let text = "S -> " + String.replicate 25 "A" + "\nA -> a | ε"
    let watch = System.Diagnostics.Stopwatch.StartNew()

    match toCnf (grammar text) with
    | Error error -> Assert.Equal("The Chomsky normal form would need more than 500 rules.", error)
    | Ok _ -> failwith "expected an error"

    Assert.True(watch.ElapsedMilliseconds < 2000L, $"took {watch.ElapsedMilliseconds} ms")

[<Fact>]
let ``parse limits the grammar length`` () =
    match parse ("S -> " + String.replicate 2000 "a") with
    | Error error -> Assert.Equal("Use 2000 characters or fewer.", error)
    | Ok _ -> failwith "expected an error"
