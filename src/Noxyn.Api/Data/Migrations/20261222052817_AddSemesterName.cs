using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Noxyn.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddSemesterName : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Name",
                table: "Semesters",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Name",
                table: "Semesters");
        }
    }
}
