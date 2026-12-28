using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VMS.API.Migrations
{
    /// <inheritdoc />
    public partial class AddAdditionalNamesToVisitor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AdditionalNames",
                table: "Visitors",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.UpdateData(
                table: "Admins",
                keyColumn: "Id",
                keyValue: 1,
                column: "PasswordHash",
                value: "$2a$11$/C53hMuLOnrT2NDj2.Asn.FWk4A3aNpwNadizV1YMk/0qqfMHgbue");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AdditionalNames",
                table: "Visitors");

            migrationBuilder.UpdateData(
                table: "Admins",
                keyColumn: "Id",
                keyValue: 1,
                column: "PasswordHash",
                value: "$2a$11$QpE8wIsMAh4aVhaxsRa2WOsHb6fthUzy6ctUEAllCX1KLa1..3jgW");
        }
    }
}
