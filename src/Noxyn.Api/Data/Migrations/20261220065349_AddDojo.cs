using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Noxyn.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddDojo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CareerItems",
                columns: table => new
                {
                    Id = table.Column<string>(type: "TEXT", nullable: false),
                    Kind = table.Column<string>(type: "TEXT", nullable: false),
                    Track = table.Column<string>(type: "TEXT", nullable: false),
                    Provider = table.Column<string>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", nullable: false),
                    Url = table.Column<string>(type: "TEXT", nullable: false),
                    Level = table.Column<string>(type: "TEXT", nullable: false),
                    Cost = table.Column<string>(type: "TEXT", nullable: false),
                    CostNote = table.Column<string>(type: "TEXT", nullable: true),
                    Credential = table.Column<string>(type: "TEXT", nullable: false),
                    Why = table.Column<string>(type: "TEXT", nullable: false),
                    Dojo = table.Column<string>(type: "TEXT", nullable: false),
                    Verified = table.Column<string>(type: "TEXT", nullable: false),
                    CheckedAt = table.Column<string>(type: "TEXT", nullable: false),
                    Source = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CareerItems", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DojoDays",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    Date = table.Column<string>(type: "TEXT", nullable: false),
                    Mode = table.Column<string>(type: "TEXT", nullable: false),
                    Category = table.Column<string>(type: "TEXT", nullable: false),
                    RerollUsed = table.Column<bool>(type: "INTEGER", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DojoDays", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DojoItems",
                columns: table => new
                {
                    Id = table.Column<string>(type: "TEXT", nullable: false),
                    Kind = table.Column<string>(type: "TEXT", nullable: false),
                    Category = table.Column<string>(type: "TEXT", nullable: false),
                    Platform = table.Column<string>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", nullable: false),
                    Url = table.Column<string>(type: "TEXT", nullable: false),
                    Rung = table.Column<int>(type: "INTEGER", nullable: false),
                    Difficulty = table.Column<int>(type: "INTEGER", nullable: false),
                    EstMinutes = table.Column<int>(type: "INTEGER", nullable: false),
                    Requires = table.Column<string>(type: "TEXT", nullable: false),
                    Learn = table.Column<string>(type: "TEXT", nullable: false),
                    Warnings = table.Column<string>(type: "TEXT", nullable: false),
                    WriteupUrl = table.Column<string>(type: "TEXT", nullable: true),
                    ForItem = table.Column<string>(type: "TEXT", nullable: true),
                    Pairs = table.Column<string>(type: "TEXT", nullable: false),
                    Verified = table.Column<string>(type: "TEXT", nullable: false),
                    CheckedAt = table.Column<string>(type: "TEXT", nullable: false),
                    Source = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DojoItems", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DojoSettings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false),
                    ChallengeCount = table.Column<int>(type: "INTEGER", nullable: false),
                    WeekdayMap = table.Column<string>(type: "TEXT", nullable: false),
                    Setup = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DojoSettings", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "CareerProgress",
                columns: table => new
                {
                    ItemId = table.Column<string>(type: "TEXT", nullable: false),
                    Status = table.Column<string>(type: "TEXT", nullable: false),
                    StartedOn = table.Column<string>(type: "TEXT", nullable: true),
                    EarnedOn = table.Column<string>(type: "TEXT", nullable: true),
                    CredentialUrl = table.Column<string>(type: "TEXT", nullable: true),
                    UpdatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CareerProgress", x => x.ItemId);
                    table.ForeignKey(
                        name: "FK_CareerProgress_CareerItems_ItemId",
                        column: x => x.ItemId,
                        principalTable: "CareerItems",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DojoCheckIns",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    ItemId = table.Column<string>(type: "TEXT", nullable: false),
                    Date = table.Column<string>(type: "TEXT", nullable: false),
                    Status = table.Column<string>(type: "TEXT", nullable: false),
                    Learned = table.Column<string>(type: "TEXT", nullable: true),
                    Stuck = table.Column<string>(type: "TEXT", nullable: true),
                    Minutes = table.Column<int>(type: "INTEGER", nullable: true),
                    NoteId = table.Column<int>(type: "INTEGER", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DojoCheckIns", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DojoCheckIns_DojoItems_ItemId",
                        column: x => x.ItemId,
                        principalTable: "DojoItems",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DojoCheckIns_Notes_NoteId",
                        column: x => x.NoteId,
                        principalTable: "Notes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "DojoDayItems",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    DayId = table.Column<int>(type: "INTEGER", nullable: false),
                    ItemId = table.Column<string>(type: "TEXT", nullable: false),
                    Slot = table.Column<string>(type: "TEXT", nullable: false),
                    Order = table.Column<int>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DojoDayItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DojoDayItems_DojoDays_DayId",
                        column: x => x.DayId,
                        principalTable: "DojoDays",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_DojoDayItems_DojoItems_ItemId",
                        column: x => x.ItemId,
                        principalTable: "DojoItems",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DojoDeadLinks",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    ItemId = table.Column<string>(type: "TEXT", nullable: false),
                    ReportedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DojoDeadLinks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DojoDeadLinks_DojoItems_ItemId",
                        column: x => x.ItemId,
                        principalTable: "DojoItems",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                table: "Courses",
                columns: new[] { "Code", "Credited", "Title", "Type", "Units" },
                values: new object[] { "DOJO", false, "Dojo", "Practice", 0 });

            migrationBuilder.CreateIndex(
                name: "IX_DojoCheckIns_Date",
                table: "DojoCheckIns",
                column: "Date");

            migrationBuilder.CreateIndex(
                name: "IX_DojoCheckIns_ItemId_CreatedAt",
                table: "DojoCheckIns",
                columns: new[] { "ItemId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_DojoCheckIns_NoteId",
                table: "DojoCheckIns",
                column: "NoteId");

            migrationBuilder.CreateIndex(
                name: "IX_DojoDayItems_DayId",
                table: "DojoDayItems",
                column: "DayId");

            migrationBuilder.CreateIndex(
                name: "IX_DojoDayItems_ItemId",
                table: "DojoDayItems",
                column: "ItemId");

            migrationBuilder.CreateIndex(
                name: "IX_DojoDays_Date",
                table: "DojoDays",
                column: "Date",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DojoDeadLinks_ItemId",
                table: "DojoDeadLinks",
                column: "ItemId");

            migrationBuilder.CreateIndex(
                name: "IX_DojoItems_Category_Kind_Rung",
                table: "DojoItems",
                columns: new[] { "Category", "Kind", "Rung" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CareerProgress");

            migrationBuilder.DropTable(
                name: "DojoCheckIns");

            migrationBuilder.DropTable(
                name: "DojoDayItems");

            migrationBuilder.DropTable(
                name: "DojoDeadLinks");

            migrationBuilder.DropTable(
                name: "DojoSettings");

            migrationBuilder.DropTable(
                name: "CareerItems");

            migrationBuilder.DropTable(
                name: "DojoDays");

            migrationBuilder.DropTable(
                name: "DojoItems");

            migrationBuilder.DeleteData(
                table: "Courses",
                keyColumn: "Code",
                keyValue: "DOJO");
        }
    }
}
