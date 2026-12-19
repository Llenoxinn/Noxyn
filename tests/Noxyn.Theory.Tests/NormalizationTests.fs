module Noxyn.Theory.Tests.NormalizationTests

open Xunit
open Noxyn.Theory.Normalization

let private schema attributes dependencies =
    match parse attributes dependencies with
    | Ok schema -> schema
    | Error error -> failwith $"{error}"

let private fd left right = { Left = set left; Right = set right }

let private abcd = schema "A, B, C, D" "A -> B\nB -> C"
let private address = schema "Street, City, Zip" "Street, City -> Zip\nZip -> City"

[<Fact>]
let ``parse reads names split by commas or spaces and both arrows`` () =
    let expected =
        { Attributes = [ "Street"; "City"; "Zip" ]
          Dependencies = [ fd [ "Street"; "City" ] [ "Zip" ]; fd [ "Zip" ] [ "City" ] ] }

    Assert.Equal(expected, schema " Street City,Zip " "Street, City -> Zip\r\n\r\n Zip → City ")

[<Fact>]
let ``parse accepts no dependencies`` () =
    Assert.Empty((schema "A" "  \n").Dependencies)

[<Theory>]
[<InlineData(" , ", "", "attributes", "Enter at least one attribute.")>]
[<InlineData("A, B, A", "", "attributes", "A is listed twice.")>]
[<InlineData("A, B", "A -> B\nA B", "dependencies", "Line 2: write it as A, B -> C.")>]
[<InlineData("A, B", "A -> B -> A", "dependencies", "Line 1: write it as A, B -> C.")>]
[<InlineData("A, B", "-> B", "dependencies", "Line 1: write it as A, B -> C.")>]
[<InlineData("A, B", "A -> C", "dependencies", "Line 1: C is not in the attribute list.")>]
let ``parse errors name the field and the line`` (attributes: string, dependencies: string, field: string, message: string) =
    Assert.Equal(Error { Field = field; Message = message }, parse attributes dependencies)

[<Theory>]
[<InlineData(10, 20, true)>]
[<InlineData(11, 0, false)>]
[<InlineData(2, 21, false)>]
let ``parse allows 10 attributes and 20 dependencies`` (attributes: int, dependencies: int, fits: bool) =
    let names = [ for i in 1..attributes -> $"A{i}" ] |> String.concat ","
    let lines = List.replicate dependencies "A1 -> A2" |> String.concat "\n"
    Assert.Equal(fits, (parse names lines).IsOk)

[<Fact>]
let ``closure of A follows A to B to C, showing each step`` () =
    Assert.Equal<Set<string>>(set [ "A"; "B"; "C" ], closure abcd.Dependencies (set [ "A" ]))

    Assert.Equal<(Dependency * Set<string>) list>(
        [ fd [ "A" ] [ "B" ], set [ "B" ]; fd [ "B" ] [ "C" ], set [ "C" ] ],
        closureSteps abcd.Dependencies (set [ "A" ])
    )

[<Fact>]
let ``the only candidate key of ABCD is AD`` () =
    Assert.Equal<Set<string> list>([ set [ "A"; "D" ] ], candidateKeys abcd)

[<Fact>]
let ``a schema can have several candidate keys`` () =
    Assert.Equal<Set<Set<string>>>(set [ set [ "Street"; "City" ]; set [ "Street"; "Zip" ] ], set (candidateKeys address))

[<Fact>]
let ``without dependencies the key is every attribute`` () =
    Assert.Equal<Set<string> list>([ set [ "A"; "B" ] ], candidateKeys (schema "A B" ""))

[<Fact>]
let ``normal forms stop at the first rule that is broken`` () =
    let check attributes dependencies expected =
        Assert.Equal(expected, normalForm (schema attributes dependencies))

    check "A B C D" "A -> B\nB -> C" (First, Some(fd [ "A" ] [ "B" ])) // B hangs on part of the key AD
    check "A B C" "A -> B\nB -> C" (Second, Some(fd [ "B" ] [ "C" ])) // C hangs on B, which is no key
    check "Street City Zip" "Street City -> Zip\nZip -> City" (Third, Some(fd [ "Zip" ] [ "City" ]))
    check "A B C" "A -> B C" (BoyceCodd, None)
    check "A B" "A B -> A" (BoyceCodd, None) // trivial dependencies break nothing

[<Fact>]
let ``a partial dependency counts when the key is wider than any left side`` () =
    // The key is AB. B alone already gives C.
    Assert.Equal(First, fst (normalForm (schema "A B C D" "B -> C\nC -> D")))

[<Fact>]
let ``minimal cover drops extra attributes and repeated dependencies`` () =
    let cover = minimalCover (schema "A B C" "A -> B C\nB -> C\nA -> B\nA B -> C")
    Assert.Equal<Set<Dependency>>(set [ fd [ "A" ] [ "B" ]; fd [ "B" ] [ "C" ] ], set cover)

[<Fact>]
let ``3NF synthesis adds a key relation only when none holds a key`` () =
    let relations, added = synthesize abcd
    Assert.Equal<Set<Set<string>>>(set [ set [ "A"; "B" ]; set [ "B"; "C" ]; set [ "A"; "D" ] ], set relations)
    Assert.True added

    let relations, added = synthesize address
    Assert.Equal<Set<string> list>([ set [ "Street"; "City"; "Zip" ] ], relations)
    Assert.False added

[<Fact>]
let ``BCNF decomposition of the address schema loses Street, City -> Zip`` () =
    let relations, steps = decompose address
    Assert.Equal<Set<Set<string>>>(set [ set [ "Zip"; "City" ]; set [ "Zip"; "Street" ] ], set relations)
    Assert.Equal(fd [ "Zip" ] [ "City" ], (List.exactlyOne steps).Violation)
    Assert.Equal<Dependency list>([ fd [ "Street"; "City" ] [ "Zip" ] ], lost relations address.Dependencies)

/// The chase: start with one row per relation and equate values until some row is all "known".
let private isLossless (schema: Schema) (relations: Set<string> list) =
    let mutable rows =
        [ for i, relation in List.indexed relations ->
              Map.ofList [ for a in schema.Attributes -> a, (if relation.Contains a then 0 else i + 1) ] ]

    let mutable changed = true

    while changed do
        changed <- false

        for dependency in schema.Dependencies do
            for x in rows do
                for y in rows do
                    if dependency.Left |> Set.forall (fun a -> x[a] = y[a]) then
                        for a in dependency.Right do
                            if not changed && x[a] <> y[a] then
                                let low, high = min x[a] y[a], max x[a] y[a]
                                rows <- rows |> List.map (fun r -> if r[a] = high then r.Add(a, low) else r)
                                changed <- true

    rows |> List.exists (fun row -> row |> Map.forall (fun _ value -> value = 0))

[<Fact>]
let ``on 150 random schemas both methods keep what the theory promises`` () =
    let random = System.Random 141
    let names = [ "A"; "B"; "C"; "D"; "E" ]
    let pick most = set [ for _ in 1 .. random.Next(1, most + 1) -> names[random.Next names.Length] ]

    for _ in 1..150 do
        let schema =
            { Attributes = names
              Dependencies = [ for _ in 1 .. random.Next 6 -> { Left = pick 2; Right = pick 2 } ] }

        let everything = set names
        let fds = schema.Dependencies

        for key in candidateKeys schema do
            Assert.Equal<Set<string>>(everything, closure fds key)
            Assert.All(key, fun a -> Assert.NotEqual<Set<string>>(everything, closure fds (key.Remove a)))

        let synthesis, _ = synthesize schema
        Assert.Empty(lost synthesis fds)
        Assert.True(isLossless schema synthesis, $"3NF: {schema}")
        Assert.Equal<Set<string>>(everything, Set.unionMany synthesis)

        let relations, _ = decompose schema
        Assert.True(isLossless schema relations, $"BCNF: {schema}")

        for relation in relations do
            for a in relation do
                for b in relation do
                    // Every determinant of one or two attributes inside a BCNF relation must be a key of it.
                    let left = set [ a; b ]
                    let reached = Set.intersect (closure fds left) relation
                    Assert.True((reached = left || reached = relation), $"{relation} is not BCNF in {schema}")
