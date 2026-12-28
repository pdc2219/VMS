using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VMS.API.Migrations
{
    /// <inheritdoc />
    public partial class AddItemChecklistToVisitor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "HasBag",
                table: "Visitors",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "HasMobile",
                table: "Visitors",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "HasPackingBox",
                table: "Visitors",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.UpdateData(
                table: "Admins",
                keyColumn: "Id",
                keyValue: 1,
                column: "PasswordHash",
                value: "$2a$11$o/pEHJjrulm8F7xUYe6QsOZMUVgEn4WCt6HYphsL763yR9Cxo56pW");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "HasBag",
                table: "Visitors");

            migrationBuilder.DropColumn(
                name: "HasMobile",
                table: "Visitors");

            migrationBuilder.DropColumn(
                name: "HasPackingBox",
                table: "Visitors");

            migrationBuilder.UpdateData(
                table: "Admins",
                keyColumn: "Id",
                keyValue: 1,
                column: "PasswordHash",
                value: "$2a$11$0EeQioy8uPs8u/W6EPcMr.sPPOOpCAHnRS.dZvkM0yyydkYUpB0Ey");
        }
    }
}
