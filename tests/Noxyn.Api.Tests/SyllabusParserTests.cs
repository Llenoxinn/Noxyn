using Noxyn.Api.Files;

namespace Noxyn.Api.Tests;

public class SyllabusParserTests
{
    private static readonly DateOnly Start = new(2027, 1, 19);
    private static readonly DateOnly End = new(2027, 6, 1);

    private static Syllabus Parse(params string[] lines) => SyllabusParser.Parse(lines, Start, End);

    [Fact]
    public void Reads_a_week_plan_that_counts_up_from_one()
    {
        var s = Parse("Course outline", "Week 1: Alphabets and strings", "Week 2 - Deterministic automata", "Wk3 Regular expressions", "Weeks 4-5: Pumping lemma", "Week 6 (Feb 22) Midterm review");

        Assert.Equal(["Alphabets and strings", "Deterministic automata", "Regular expressions", "Pumping lemma", "Pumping lemma", "Midterm review"], s.Weeks);
    }

    [Fact]
    public void A_week_plan_with_a_gap_stops_at_the_gap_and_a_short_one_is_dropped()
    {
        Assert.Equal(4, Parse("Week 1 a topic", "Week 2 b topic", "Week 3 c topic", "Week 4 d topic", "Week 9 far away").Weeks.Count);
        Assert.Empty(Parse("Week 1 a topic", "Week 2 b topic").Weeks);
        Assert.Empty(Parse("Week 3 a topic", "Week 4 b", "Week 5 c", "Week 6 d").Weeks);
    }

    /// <summary>What Windows' text reader really returned for a plain week list, misread digits and all.</summary>
    [Fact]
    public void A_week_whose_number_was_misread_is_left_blank_and_its_row_shown_as_read()
    {
        var s = Parse(
            "Week I : Alphabets and strings", "Week 2: Deterministic automata", "Week 3: Nondeterministic automata", "Week : Regular expressions", "Week 5: Closure properties",
            "Week 6. • The pumping lemma", "Week 7: Minimization", "Week 8: Review and midterm", "Week 9: Context-free grammars", "Week 10• . Pushdown automata",
            "Week I I: Chomsky normal form", "Week 12 : Turing machines", "Week 1 I: Decidability", "Week 14: Reductions");

        Assert.Equal(
            [null, "Deterministic automata", "Nondeterministic automata", null, "Closure properties", "The pumping lemma", "Minimization", "Review and midterm",
             "Context-free grammars", "Pushdown automata", null, "Turing machines", null, "Reductions"],
            s.Weeks);
        Assert.Equal(["Week I : Alphabets and strings", "Week : Regular expressions", "Week I I: Chomsky normal form", "Week 1 I: Decidability"], s.UnreadWeeks);
    }

    [Fact]
    public void A_topic_that_lost_its_week_cell_is_shown_as_read_not_given_a_week()
    {
        var s = Parse("Week 1: a topic", "Week 2: b topic", "Closure properties", "Week 4: d topic", "Week 5: e topic", "Grading");

        Assert.Equal(["a topic", "b topic", null, "d topic", "e topic"], s.Weeks);
        Assert.Equal(["Closure properties"], s.UnreadWeeks);
    }

    [Fact]
    public void Grading_rows_that_do_not_add_up_are_shown_as_read_and_never_as_the_grading()
    {
        var s = Parse("Grading", "Problem sets 25%", "Quizzes 15%", "Midterm exam", "Final exam");

        Assert.Empty(s.Grade);
        Assert.Equal(["Problem sets 25%", "Quizzes 15%"], s.UnreadGrade);
        Assert.Empty(Parse("Passing grade is 60%").UnreadGrade);
    }

    [Fact]
    public void Grading_is_only_read_when_the_parts_add_up_to_one_hundred()
    {
        var s = Parse("Passing grade is 60%", "Grading", "Problem sets ........ 25%", "Quizzes: 15 %", "Midterm (30%)", "30% Final exam", "Total 100%");

        Assert.Equal([new("Problem sets", 25), new("Quizzes", 15), new("Midterm", 30), new("Final exam", 30)], s.Grade);
        Assert.Empty(Parse("Problem sets 25%", "Quizzes 15%", "Midterm 30%").Grade);
    }

    [Fact]
    public void A_grading_scale_is_not_a_grading_table()
    {
        Assert.Empty(Parse("92-100% 1.0", "88-91% 1.25", "50%", "50%").Grade);
    }

    [Fact]
    public void Dates_need_a_label_and_take_their_year_from_the_semester()
    {
        var s = Parse("Midterm exam: Wednesday, March 10", "Problem set 5 due 15 Mar", "Final exam - May 25, 2027", "Classes start January 19", "Quiz 1 on 3/10", "Final exams: May 24-29");

        Assert.Equal(
            [new("Midterm exam", new DateOnly(2027, 3, 10), "exam"), new("Problem set 5", new DateOnly(2027, 3, 15), "assignment"), new("Final exam", new DateOnly(2027, 5, 25), "exam")],
            s.Dates);
    }

    [Theory]
    [InlineData("Quiz 1 Feb 22", "Quiz 1", 2, 22)]
    [InlineData("Midterm 1 Feb 22", "Midterm 1", 2, 22)]
    [InlineData("Lab 3 Mar 5, 2027", "Lab 3", 3, 5)]
    [InlineData("Problem set 2 February 22nd", "Problem set 2", 2, 22)]
    [InlineData("Quiz 1: 22 Feb", "Quiz 1", 2, 22)]
    [InlineData("Quiz 22 Feb", "Quiz", 2, 22)]
    [InlineData("Quiz 1 22 Feb 2027", "Quiz 1", 2, 22)]
    [InlineData("Final exam 25 May 8:00", "Final exam", 5, 25)]
    public void A_number_before_the_month_belongs_to_the_label_when_a_day_follows_it(string line, string title, int month, int day)
    {
        var date = Assert.Single(Parse(line).Dates);

        Assert.Equal((title, new DateOnly(2027, month, day)), (date.Title, date.Date));
    }

    [Theory]
    [InlineData("Project due 1 Feb 22")]
    [InlineData("Quiz: 1 Feb 22")]
    [InlineData("1 Feb 22 quiz")]
    public void A_date_that_can_be_read_two_ways_is_left_out(string line) => Assert.Empty(Parse(line).Dates);

    [Fact]
    public void A_row_joined_from_table_cells_is_read_month_first_too()
    {
        var page = new PageText(1, 1000, 1400, [new("Quiz 1", 0.1, 0.1, 0.1, 0.02), new("Feb 22", 0.5, 0.101, 0.1, 0.02)]);

        Assert.Equal(new DateOnly(2027, 2, 22), Assert.Single(SyllabusParser.Parse(SyllabusParser.MergeRows(page), Start, End).Dates).Date);
    }

    [Fact]
    public void A_plan_with_too_few_readable_weeks_shows_its_rows_as_read()
    {
        var s = Parse("Course outline", "Week 1: a topic", "Week 2: b topic", "Week I : c topic", "Grading");

        Assert.Empty(s.Weeks);
        Assert.Equal(["Week 1: a topic", "Week 2: b topic", "Week I : c topic"], s.UnreadWeeks);
    }

    [Fact]
    public void A_date_without_a_year_is_left_out_when_the_semester_cannot_place_it()
    {
        Assert.Empty(SyllabusParser.Parse(["Midterm March 10"], null, null).Dates);
        Assert.Empty(Parse("Midterm August 10").Dates);
        Assert.Empty(Parse("Midterm February 30").Dates);
        Assert.Equal(new DateOnly(2027, 3, 10), Assert.Single(SyllabusParser.Parse(["Midterm March 10, 2027"], null, null).Dates).Date);
    }

    [Fact]
    public void Pieces_of_one_table_row_are_read_as_one_line_left_to_right()
    {
        var page = new PageText(1, 1000, 1400,
        [
            new("Deterministic automata", 0.30, 0.201, 0.3, 0.02),
            new("Week 1", 0.10, 0.100, 0.1, 0.02),
            new("Week 2", 0.10, 0.200, 0.1, 0.02),
            new("Alphabets", 0.30, 0.102, 0.2, 0.02),
        ]);

        Assert.Equal(["Week 1 Alphabets", "Week 2 Deterministic automata"], SyllabusParser.MergeRows(page));
    }
}
