module Noxyn.Theory.Tests.PracticeTests

open Xunit
open Noxyn.Theory
open Noxyn.Theory.Practice

let private ok result =
    match result with
    | Ok value -> value
    | Error error -> failwith $"{error}"

[<Fact>]
let ``the same seed gives the same regex exercise`` () =
    Assert.Equal(regexExercise 42, regexExercise 42)

[<Fact>]
let ``different seeds usually give different exercises`` () =
    let answers = [ 1..20 ] |> List.map (fun seed -> (regexExercise seed).Answer) |> List.distinct
    Assert.True(answers.Length > 10)

[<Fact>]
let ``regex exercises are small but not trivial`` () =
    for seed in 1..50 do
        let exercise = regexExercise seed
        let live = [ 0 .. exercise.Dfa.States.Length - 1 ] |> List.filter (Automata.isDead exercise.Dfa >> not)
        Assert.InRange(live.Length, 2, 5)
        Assert.True(exercise.Dfa.States |> Array.exists _.Accepting)

[<Fact>]
let ``a correct regex written differently passes`` () =
    let exercise = regexExercise 7
    let result = ok (checkRegex 7 $"({exercise.Answer})|∅")
    Assert.True(result.Correct)
    Assert.Equal(None, result.Counterexample)

[<Fact>]
let ``a wrong regex gets a counterexample`` () =
    let exercise = regexExercise 7
    let result = ok (checkRegex 7 "∅")
    Assert.False(result.Correct)
    let word = result.Counterexample.Value
    Assert.False(result.AcceptedByYours)
    Assert.True(Automata.accepts exercise.Dfa word)

[<Fact>]
let ``a regex that does not parse is an error with its position`` () =
    match checkRegex 7 "(a" with
    | Error message -> Assert.StartsWith("Position", message)
    | Ok _ -> failwith "expected an error"

[<Fact>]
let ``the same seed gives the same keys exercise`` () =
    Assert.Equal(keysExercise 42, keysExercise 42)

[<Fact>]
let ``every keys exercise has a key smaller than the whole relation`` () =
    for seed in 1..50 do
        let exercise = keysExercise seed
        let keys = Normalization.candidateKeys exercise.Schema
        Assert.True(keys |> List.exists (fun k -> k.Count < exercise.Schema.Attributes.Length))

[<Fact>]
let ``keys are checked in any order and any spelling`` () =
    let exercise = keysExercise 3
    let keys = Normalization.candidateKeys exercise.Schema
    let answer = keys |> List.rev |> List.map (Set.toList >> List.rev >> String.concat " ") |> String.concat "; "
    let result = ok (checkKeys 3 answer)
    Assert.True(result.Correct)
    Assert.Equal(0, result.Missing)

[<Fact>]
let ``wrong keys say why and missing keys are counted`` () =
    let exercise = keysExercise 3
    let all = exercise.Schema.Attributes |> String.concat ","
    let result = ok (checkKeys 3 $"{all}\n{exercise.Schema.Attributes.Head}")
    Assert.False(result.Correct)
    Assert.Equal(Normalization.candidateKeys(exercise.Schema).Length, result.Missing)
    Assert.Contains((set exercise.Schema.Attributes, "not minimal"), result.Wrong)

[<Theory>]
[<InlineData("", "Enter at least one key.")>]
[<InlineData("Q", "Q is not an attribute.")>]
let ``bad key answers are errors`` (answer: string, message: string) =
    match checkKeys 3 answer with
    | Error error -> Assert.Equal(message, error)
    | Ok _ -> failwith "expected an error"
