using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Noxyn.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Courses",
                columns: table => new
                {
                    Code = table.Column<string>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", nullable: false),
                    Type = table.Column<string>(type: "TEXT", nullable: false),
                    Units = table.Column<int>(type: "INTEGER", nullable: false),
                    Credited = table.Column<bool>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Courses", x => x.Code);
                });

            migrationBuilder.InsertData(
                table: "Courses",
                columns: new[] { "Code", "Credited", "Title", "Type", "Units" },
                values: new object[,]
                {
                    { "ARTS 1", true, "Critical Perspectives in the Arts", "GE", 3 },
                    { "CMSC 106", true, "Research Methods for Computer Science", "Major", 3 },
                    { "CMSC 127", true, "File Processing and Database Systems", "Major", 3 },
                    { "CMSC 133", true, "Introduction to Computer Organization, Architecture, and Machine-level Programming", "Major", 3 },
                    { "CMSC 141", true, "Introduction to the Theory of Computation", "Major", 3 },
                    { "MATH 10", true, "Mathematics, Culture and Society", "GE", 3 },
                    { "PE 2", false, "Physical Education 2", "PE", 2 }
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Courses");
        }
    }
}
