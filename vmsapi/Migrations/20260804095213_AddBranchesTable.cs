using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace VMS.API.Migrations
{
    /// <inheritdoc />
    public partial class AddBranchesTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Branches",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Code = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Type = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Address = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    City = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    State = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ContactPerson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ContactMobile = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Branches", x => x.Id);
                });

            migrationBuilder.UpdateData(
                table: "Admins",
                keyColumn: "Id",
                keyValue: 1,
                column: "PasswordHash",
                value: "$2a$11$HZNQeLnn.a2il2bVMwm1o.albTdNS1CLw4gUU2It2TYkMr4uXNOSa");

            migrationBuilder.InsertData(
                table: "Branches",
                columns: new[] { "Id", "Address", "City", "Code", "ContactMobile", "ContactPerson", "CreatedAt", "IsActive", "Name", "State", "Type" },
                values: new object[,]
                {
                    { 1, "Cyber City, Phase 2", "Gurugram", "HO-GUG-01", "9876543210", "Amit Sharma", new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), true, "Corporate Head Office", "Haryana", "Head Office" },
                    { 2, "Transport Nagar, Sector 62", "Noida", "WH-DEL-01", "9811223344", "Rajesh Verma", new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), true, "North Regional Warehouse", "Uttar Pradesh", "Warehouse" },
                    { 3, "Inner Circle, Connaught Place", "New Delhi", "ST-CP-104", "9988776655", "Pooja Singh", new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), true, "Flagship Experience Store #104", "Delhi", "Store" },
                    { 4, "MIDC Industrial Area, Chakan", "Pune", "PL-PN-02", "9765432109", "Sanjay Kulkarni", new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), true, "Chakan Manufacturing Plant", "Maharashtra", "Plant" }
                });

            migrationBuilder.UpdateData(
                table: "Settings",
                keyColumn: "Key",
                keyValue: "company_name",
                column: "Value",
                value: "VMS Enterprise Pvt Ltd");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Branches");

            migrationBuilder.UpdateData(
                table: "Admins",
                keyColumn: "Id",
                keyValue: 1,
                column: "PasswordHash",
                value: "$2a$11$ImUPjGgqRSv/GQ4/xFpyZuRFWXJeHcfT/i3r1uu4iKklt2FjGvaCm");

            migrationBuilder.UpdateData(
                table: "Settings",
                keyColumn: "Key",
                keyValue: "company_name",
                column: "Value",
                value: "VMS - Visitor Management System");
        }
    }
}
