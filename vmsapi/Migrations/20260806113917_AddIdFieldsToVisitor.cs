using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VMS.API.Migrations
{
    /// <inheritdoc />
    public partial class AddIdFieldsToVisitor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "IdNumber",
                table: "Visitors",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "IdPhotoBase64",
                table: "Visitors",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.UpdateData(
                table: "Admins",
                keyColumn: "Id",
                keyValue: 1,
                column: "PasswordHash",
                value: "$2a$11$0EeQioy8uPs8u/W6EPcMr.sPPOOpCAHnRS.dZvkM0yyydkYUpB0Ey");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IdNumber",
                table: "Visitors");

            migrationBuilder.DropColumn(
                name: "IdPhotoBase64",
                table: "Visitors");

            migrationBuilder.UpdateData(
                table: "Admins",
                keyColumn: "Id",
                keyValue: 1,
                column: "PasswordHash",
                value: "$2a$11$/C53hMuLOnrT2NDj2.Asn.FWk4A3aNpwNadizV1YMk/0qqfMHgbue");
        }
    }
}
