using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Noxyn.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddTaskPlannedBlock : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "EstimateMinutes",
                table: "Tasks",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PlannedStartAt",
                table: "Tasks",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EstimateMinutes",
                table: "Tasks");

            migrationBuilder.DropColumn(
                name: "PlannedStartAt",
                table: "Tasks");
        }
    }
}
