/// Database normalization with functional dependencies (FDs). X -> Y means: rows that agree on X agree on Y.
///
/// Almost everything rests on one idea, the closure of X: every attribute that X decides. Start with X and
/// keep adding the right side of any FD whose left side is already inside, until nothing changes.
///   key      a smallest set whose closure is every attribute. A superkey is a key plus anything extra.
///   prime    an attribute that is part of some candidate key.
///   2NF      no non-prime attribute depends on only part of a key.
///   3NF      for every FD X -> A, X is a superkey or A is prime.
///   BCNF     for every FD X -> A, X is a superkey.
/// 3NF synthesis makes one relation per FD of the minimal cover and loses no dependency.
/// BCNF decomposition keeps splitting on a violating FD. It can lose dependencies.
module Noxyn.Theory.Normalization

type Dependency =
    { Left: Set<string>
      Right: Set<string> }

type Schema =
    { Attributes: string list
      Dependencies: Dependency list }

type InputError = { Field: string; Message: string }

type NormalForm =
    | First
    | Second
    | Third
    | BoyceCodd

/// One BCNF step: Relation breaks the rule because of Violation, so it becomes the two Parts.
type Split =
    { Relation: Set<string>
      Violation: Dependency
      Parts: Set<string> * Set<string> }

[<Literal>]
let MaxAttributes = 10

[<Literal>]
let MaxDependencies = 20

let private names (text: string) =
    text.Split([| ','; ' '; '\t'; '\r'; '\n' |], System.StringSplitOptions.RemoveEmptyEntries)
    |> List.ofArray

/// Attributes are split by commas or spaces. Dependencies are one per line, like "A, B -> C".
let parse (attributes: string) (dependencies: string) : Result<Schema, InputError> =
    let all = names attributes
    let repeated = all |> List.countBy id |> List.tryFind (fun (_, count) -> count > 1)

    let lines =
        dependencies.Split '\n'
        |> List.ofArray
        |> List.indexed
        |> List.filter (fun (_, line) -> line.Trim() <> "")

    let readLine (index, line: string) =
        let fail message =
            Error
                { Field = "dependencies"
                  Message = $"Line {index + 1}: {message}" }

        match line.Replace("→", "->").Split "->" |> Array.map names with
        | [| (_ :: _ as left); (_ :: _ as right) |] ->
            match left @ right |> List.tryFind (fun name -> not (List.contains name all)) with
            | Some unknown -> fail $"{unknown} is not in the attribute list."
            | None -> Ok { Left = set left; Right = set right }
        | _ -> fail "write it as A, B -> C."

    let fail field message =
        Error { Field = field; Message = message }

    match repeated with
    | _ when all.IsEmpty -> fail "attributes" "Enter at least one attribute."
    | _ when all.Length > MaxAttributes -> fail "attributes" $"Use {MaxAttributes} attributes or fewer."
    | Some(name, _) -> fail "attributes" $"{name} is listed twice."
    | None when lines.Length > MaxDependencies -> fail "dependencies" $"Use {MaxDependencies} dependencies or fewer."
    | None ->
        let read = lines |> List.map readLine

        match read |> List.tryPick (function Error error -> Some error | Ok _ -> None) with
        | Some error -> Error error
        | None ->
            Ok
                { Attributes = all
                  Dependencies = read |> List.choose Result.toOption }

/// The dependencies that fire when growing `start` to its closure, each with the attributes it adds.
let rec closureSteps (dependencies: Dependency list) (start: Set<string>) : (Dependency * Set<string>) list =
    let adds dependency =
        Set.isSubset dependency.Left start && not (Set.isSubset dependency.Right start)

    match List.tryFind adds dependencies with
    | None -> []
    | Some dependency ->
        (dependency, dependency.Right - start) :: closureSteps dependencies (start + dependency.Right)

let closure (dependencies: Dependency list) (start: Set<string>) : Set<string> =
    closureSteps dependencies start |> List.fold (fun reached (_, added) -> reached + added) start

/// Every non-empty subset, smallest first.
let private subsets (items: Set<string>) =
    Set.fold (fun found item -> found @ List.map (Set.add item) found) [ Set.empty ] items
    |> List.tail
    |> List.sortBy Set.count

let candidateKeys (schema: Schema) : Set<string> list =
    let everything = set schema.Attributes

    // Smallest first, so a set that contains a known key is not minimal and can be skipped.
    (([]: Set<string> list), subsets everything)
    ||> List.fold (fun keys candidate ->
        if keys |> List.exists (fun key -> Set.isSubset key candidate) then keys
        elif closure schema.Dependencies candidate = everything then keys @ [ candidate ]
        else keys)

/// The highest normal form, and a dependency that breaks the next one. First normal form is assumed.
let normalForm (schema: Schema) : NormalForm * Dependency option =
    let everything = set schema.Attributes
    let reach = closure schema.Dependencies
    let keys = candidateKeys schema
    let prime = Set.unionMany keys

    // Only the first attribute found is reported, which is enough to show why a rule is broken.
    let firstBroken lefts isBroken =
        lefts
        |> Seq.collect (fun left -> reach left - left |> Seq.map (fun a -> left, a))
        |> Seq.tryFind isBroken
        |> Option.map (fun (left, a) -> { Left = left; Right = set [ a ] })

    let partsOfKeys =
        keys
        |> List.collect (fun key -> subsets key |> List.filter ((<>) key))

    let leftSides = schema.Dependencies |> List.map _.Left
    let isSuperkey left = reach left = everything

    match firstBroken partsOfKeys (fun (_, a) -> not (prime.Contains a)) with
    | Some partial -> First, Some partial
    | None ->
        match firstBroken leftSides (fun (left, a) -> not (isSuperkey left || prime.Contains a)) with
        | Some transitive -> Second, Some transitive
        | None ->
            match firstBroken leftSides (fun (left, _) -> not (isSuperkey left)) with
            | Some violation -> Third, Some violation
            | None -> BoyceCodd, None

/// The same rules with nothing to spare: one attribute on each right side, no extra ones on the left,
/// and no dependency that follows from the others.
let minimalCover (schema: Schema) : Dependency list =
    let single =
        [ for d in schema.Dependencies do
              for a in d.Right do
                  if not (d.Left.Contains a) then
                      { Left = d.Left; Right = set [ a ] } ]

    let trimLeft dependency =
        let drop left a =
            let smaller = Set.remove a left

            if not smaller.IsEmpty && Set.isSubset dependency.Right (closure schema.Dependencies smaller) then
                smaller
            else
                left

        { dependency with Left = Set.fold drop dependency.Left dependency.Left }

    let trimmed = single |> List.map trimLeft |> List.distinct

    (trimmed, trimmed)
    ||> List.fold (fun kept dependency ->
        let others = List.except [ dependency ] kept
        if Set.isSubset dependency.Right (closure others dependency.Left) then others else kept)

/// Drops relations that fit inside another one.
let private withoutContained (relations: Set<string> list) =
    let distinct = List.distinct relations
    distinct |> List.filter (fun r -> not (distinct |> List.exists (Set.isProperSubset r)))

/// 3NF relations, and whether one was added only to hold a key.
let synthesize (schema: Schema) : Set<string> list * bool =
    let relations =
        minimalCover schema
        |> List.groupBy _.Left
        |> List.map (fun (left, group) -> left + Set.unionMany (group |> List.map _.Right))
        |> withoutContained

    let keys = candidateKeys schema

    if keys |> List.exists (fun key -> relations |> List.exists (Set.isSubset key)) then
        relations, false
    else
        relations @ [ keys.Head ], true

let decompose (schema: Schema) : Set<string> list * Split list =
    let rec split relation =
        let reach left =
            Set.intersect (closure schema.Dependencies left) relation

        // Dependencies that hold inside a smaller relation may only be implied, so try every left side.
        let violation =
            subsets relation
            |> List.tryFind (fun left -> reach left <> left && reach left <> relation)

        match violation with
        | None -> [ relation ], []
        | Some left ->
            let first = reach left
            let second = left + (relation - first)
            let firstRelations, firstSteps = split first
            let secondRelations, secondSteps = split second

            let step =
                { Relation = relation
                  Violation = { Left = left; Right = first - left }
                  Parts = first, second }

            firstRelations @ secondRelations, step :: firstSteps @ secondSteps

    let relations, steps = split (set schema.Attributes)
    withoutContained relations, steps

/// The dependencies that can no longer be checked inside the relations, even by combining several.
let lost (relations: Set<string> list) (dependencies: Dependency list) : Dependency list =
    let rec reach known =
        let next =
            (known, relations)
            ||> List.fold (fun known relation ->
                known + Set.intersect relation (closure dependencies (Set.intersect known relation)))

        if next = known then known else reach next

    dependencies |> List.filter (fun d -> not (Set.isSubset d.Right (reach d.Left)))
