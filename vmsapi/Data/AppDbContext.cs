using Microsoft.EntityFrameworkCore;
using System;
using VMS.API.Models;

namespace VMS.API.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public DbSet<Visitor> Visitors { get; set; }
        public DbSet<Employee> Employees { get; set; }
        public DbSet<Appointment> Appointments { get; set; }
        public DbSet<Admin> Admins { get; set; }
        public DbSet<Setting> Settings { get; set; }
        public DbSet<Branch> Branches { get; set; }
        public DbSet<Department> Departments { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Visitor → Employee (optional FK, no cascade delete)
            modelBuilder.Entity<Visitor>()
                .HasOne(v => v.Employee)
                .WithMany(e => e.Visitors)
                .HasForeignKey(v => v.EmployeeId)
                .OnDelete(DeleteBehavior.SetNull);

            // Appointment → Employee (optional FK, no cascade delete)
            modelBuilder.Entity<Appointment>()
                .HasOne(a => a.Employee)
                .WithMany(e => e.Appointments)
                .HasForeignKey(a => a.EmployeeId)
                .OnDelete(DeleteBehavior.SetNull);

            // Seed default Admin: username=admin, password=Admin@123
            modelBuilder.Entity<Admin>().HasData(new Admin
            {
                Id = 1,
                Username = "admin",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin@123"),
                CreatedAt = new DateTime(2026, 1, 1)
            });

            // Seed default settings
            modelBuilder.Entity<Setting>().HasData(
                new Setting { Key = "company_name", Value = "Fujifilm India Pvt. Ltd", UpdatedAt = new DateTime(2026, 1, 1) },
                new Setting { Key = "company_logo", Value = "", UpdatedAt = new DateTime(2026, 1, 1) },
                new Setting { Key = "otp_enabled", Value = "true", UpdatedAt = new DateTime(2026, 1, 1) }
            );

            // Seed multi-type branches
            modelBuilder.Entity<Branch>().HasData(
                new Branch
                {
                    Id = 1,
                    Code = "HO-GUG-01",
                    Name = "Corporate Head Office",
                    Type = "Head Office",
                    Address = "Cyber City, Phase 2",
                    City = "Gurugram",
                    State = "Haryana",
                    ContactPerson = "Amit Sharma",
                    ContactMobile = "9876543210",
                    IsActive = true,
                    CreatedAt = new DateTime(2026, 1, 1)
                },
                new Branch
                {
                    Id = 2,
                    Code = "WH-DEL-01",
                    Name = "North Regional Warehouse",
                    Type = "Warehouse",
                    Address = "Transport Nagar, Sector 62",
                    City = "Noida",
                    State = "Uttar Pradesh",
                    ContactPerson = "Rajesh Verma",
                    ContactMobile = "9811223344",
                    IsActive = true,
                    CreatedAt = new DateTime(2026, 1, 1)
                },
                new Branch
                {
                    Id = 3,
                    Code = "ST-CP-104",
                    Name = "Flagship Experience Store #104",
                    Type = "Store",
                    Address = "Inner Circle, Connaught Place",
                    City = "New Delhi",
                    State = "Delhi",
                    ContactPerson = "Pooja Singh",
                    ContactMobile = "9988776655",
                    IsActive = true,
                    CreatedAt = new DateTime(2026, 1, 1)
                },
                new Branch
                {
                    Id = 4,
                    Code = "PL-PN-02",
                    Name = "Chakan Manufacturing Plant",
                    Type = "Plant",
                    Address = "MIDC Industrial Area, Chakan",
                    City = "Pune",
                    State = "Maharashtra",
                    ContactPerson = "Sanjay Kulkarni",
                    ContactMobile = "9765432109",
                    IsActive = true,
                    CreatedAt = new DateTime(2026, 1, 1)
                }
            );
        }
    }
}
