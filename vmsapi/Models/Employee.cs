using System.ComponentModel.DataAnnotations;

namespace VMS.API.Models
{
    public class Employee
    {
        [Key]
        public int Id { get; set; }

        [Required, MaxLength(150)]
        public string Name { get; set; } = string.Empty;

        [MaxLength(100)]
        public string? Department { get; set; }

        [MaxLength(200)]
        public string? Email { get; set; }

        [MaxLength(15)]
        public string? Mobile { get; set; }

        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }

        public bool IsActive { get; set; } = true;
        public bool CanViewAllReports { get; set; } = false;

        public DateTime CreatedAt { get; set; } = DateTime.Now;

        public ICollection<Visitor> Visitors { get; set; } = new List<Visitor>();
        public ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();
    }
}
