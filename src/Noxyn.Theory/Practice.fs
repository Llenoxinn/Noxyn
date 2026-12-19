/// Practice exercises with checked answers. A seed drives a small random number generator (xorshift),
/// so the same seed always rebuilds the same exercise and the answer never has to be stored.
///   regex  a random regex over {a, b} is compiled to its minimal DFA. The student writes any regex for
///          that DFA; the equivalence check accepts every correct one and otherwise gives a counterexample.
///   keys   a random relation with functional dependencies. The student lists every candidate key.
module Noxyn.Theory.Practice

open Noxyn.Theory.Normalization

[<Literal>]
let MaxStates = 512

/// xorshift32: three shifts mix the bits. Returns a function giving numbers in 0 .. bound - 1.
/// Small seeds like 1, 2, 3 start out similar, so the seed is scrambled and the first numbers skipped.
let private random (seed: int) =
    let mutable state = (uint32 seed * 0x9E3779B9u) ||| 1u

    let step () =
        state <- state ^^^ (state <<< 13)
        state <- state ^^^ (state >>> 17)
        state <- state ^^^ (state <<< 5)

    for _ in 1..8 do
        step ()

    fun (bound: int) ->
        step ()
        int (state % uint32 bound)

type RegexExercise =
    { Seed: int
      /// One correct answer. Any equivalent regex also passes.
      Answer: string
      Dfa: Automata.Dfa }

type RegexCheck =
    { Correct: bool
      Counterexample: string option
      /// True when only the student's regex accepts the counterexample.
      AcceptedByYours: bool }

let private minimalDfa (alphabet: char list) (text: string) =
    match Regex.parse text with
    | Error e -> Error $"Position {e.Position}: {e.Message}"
    | Ok regex ->
        match Automata.toDfa MaxStates alphabet (Automata.toNfa regex) with
        | None -> Error $"This regex needs more than {MaxStates} DFA states."
        | Some dfa -> Ok(fst (Automata.minimize dfa))

let private liveStates (dfa: Automata.Dfa) =
    [ 0 .. dfa.States.Length - 1 ] |> List.filter (Automata.isDead dfa >> not) |> List.length

let regexExercise (seed: int) : RegexExercise =
    let next = random seed

    let rec make depth =
        match (if depth = 0 then 0 else next 5) with
        | 0 -> (if next 2 = 0 then "a" else "b")
        | 1 -> $"({make (depth - 1)}|{make (depth - 1)})"
        | 2 -> $"({make (depth - 1)})*"
        | _ -> make (depth - 1) + make (depth - 1)

    // Try until the DFA is small enough to read but has something to describe.
    let fits (text: string) =
        match minimalDfa [ 'a'; 'b' ] text with
        | Ok dfa when (let live = liveStates dfa in live >= 2 && live <= 5) && dfa.States |> Array.exists _.Accepting ->
            Some dfa
        | _ -> None

    let answer, dfa =
        Seq.init 200 (fun _ -> make 3)
        |> Seq.tryPick (fun text -> fits text |> Option.map (fun dfa -> text, dfa))
        |> Option.defaultWith (fun () -> "(a|b)*ab", (fits "(a|b)*ab").Value)

    { Seed = seed; Answer = answer; Dfa = dfa }

let checkRegex (seed: int) (answer: string) : Result<RegexCheck, string> =
    let exercise = regexExercise seed
    let alphabet = Regex.alphabet (exercise.Answer + answer + "ab")

    match minimalDfa alphabet answer, minimalDfa alphabet exercise.Answer with
    | Error e, _
    | _, Error e -> Error e
    | Ok yours, Ok expected ->
        let word = (Equivalence.compare 0 yours expected).Counterexample

        Ok
            { Correct = word.IsNone
              Counterexample = word
              AcceptedByYours = word |> Option.exists (Automata.accepts yours) }

type KeysExercise = { Seed: int; Schema: Schema }

type KeysCheck =
    { Correct: bool
      /// Sets that are not candidate keys, each with "not a superkey" or "not minimal".
      Wrong: (Set<string> * string) list
      /// How many candidate keys the answer did not list.
      Missing: int }

let keysExercise (seed: int) : KeysExercise =
    let next = random seed

    let make () =
        let attributes = [ "A"; "B"; "C"; "D"; "E" ] |> List.take (4 + next 2)
        let pick () = attributes[next attributes.Length]

        let dependencies =
            [ for _ in 1 .. 2 + next 3 do
                  let left = set [ for _ in 0 .. next 2 -> pick () ]
                  let right = pick ()

                  if not (left.Contains right) then
                      { Left = left; Right = set [ right ] } ]
            |> List.distinct

        { Attributes = attributes; Dependencies = dependencies }

    // A useful exercise has a key smaller than the whole relation.
    let schema =
        Seq.init 200 (fun _ -> make ())
        |> Seq.tryFind (fun s -> candidateKeys s |> List.exists (fun k -> k.Count < s.Attributes.Length))
        |> Option.defaultValue
            { Attributes = [ "A"; "B"; "C"; "D" ]
              Dependencies = [ { Left = set [ "A" ]; Right = set [ "B" ] }; { Left = set [ "B" ]; Right = set [ "C" ] } ] }

    { Seed = seed; Schema = schema }

/// Keys are separated by new lines or semicolons; attributes by commas or spaces.
let checkKeys (seed: int) (answer: string) : Result<KeysCheck, string> =
    let schema = (keysExercise seed).Schema

    let given =
        answer.Split([| '\n'; ';' |])
        |> Array.toList
        |> List.map (fun part -> part.Split([| ','; ' '; '\t'; '\r' |], System.StringSplitOptions.RemoveEmptyEntries) |> set)
        |> List.filter (Set.isEmpty >> not)
        |> List.distinct

    let unknown =
        given |> Set.unionMany |> Seq.tryFind (fun a -> not (List.contains a schema.Attributes))

    match unknown with
    | _ when given.IsEmpty -> Error "Enter at least one key."
    | Some name -> Error $"{name} is not an attribute."
    | None ->
        let keys = candidateKeys schema
        let everything = set schema.Attributes

        let wrong =
            given
            |> List.filter (fun g -> not (List.contains g keys))
            |> List.map (fun g ->
                g, (if closure schema.Dependencies g = everything then "not minimal" else "not a superkey"))

        let missing = keys |> List.filter (fun k -> not (List.contains k given)) |> List.length

        Ok
            { Correct = wrong.IsEmpty && missing = 0
              Wrong = wrong
              Missing = missing }
