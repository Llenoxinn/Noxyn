using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Noxyn.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddCourseMarkAndColor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Color",
                table: "Courses",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Mark",
                table: "Courses",
                type: "TEXT",
                nullable: true);

            migrationBuilder.UpdateData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "ARTS 1",
                columns: new[] { "Color", "Mark" },
                values: new object[] { null, null });

            migrationBuilder.UpdateData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "CMSC 106",
                columns: new[] { "Color", "Mark" },
                values: new object[] { null, null });

            migrationBuilder.UpdateData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "CMSC 127",
                columns: new[] { "Color", "Mark" },
                values: new object[] { null, null });

            migrationBuilder.UpdateData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "CMSC 133",
                columns: new[] { "Color", "Mark" },
                values: new object[] { null, null });

            migrationBuilder.UpdateData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "CMSC 141",
                columns: new[] { "Color", "Mark" },
                values: new object[] { null, null });

            migrationBuilder.UpdateData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "DOJO",
                columns: new[] { "Color", "Mark" },
                values: new object[] { null, null });

            migrationBuilder.UpdateData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "MATH 10",
                columns: new[] { "Color", "Mark" },
                values: new object[] { null, null });

            migrationBuilder.UpdateData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "PE 2",
                columns: new[] { "Color", "Mark" },
                values: new object[] { null, null });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Color",
                table: "Courses");

            migrationBuilder.DropColumn(
                name: "Mark",
                table: "Courses");
        }
    }
}
