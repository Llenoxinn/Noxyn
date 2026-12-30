using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Noxyn.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddReviewCardKind : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Kind",
                table: "ReviewCards",
                type: "TEXT",
                nullable: false,
                defaultValue: "card");

            migrationBuilder.AddColumn<string>(
                name: "Payload",
                table: "ReviewCards",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Kind",
                table: "ReviewCards");

            migrationBuilder.DropColumn(
                name: "Payload",
                table: "ReviewCards");
        }
    }
}
