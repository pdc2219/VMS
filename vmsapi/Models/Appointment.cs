using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace VMS.API.Models
{
    public class Appointment
    {
        [Key]
        public int Id { get; set; }

        [Required, MaxLength(150)]
        public string VisitorName { get; set; } = string.Empty;

        [MaxLength(15)]
        public string? VisitorMobile { get; set; }

        [MaxLength(200)]
        public string? VisitorCompany { get; set; }

        public int? EmployeeId { get; set; }

        [ForeignKey("EmployeeId")]
        public Employee? Employee { get; set; }

        [MaxLength(100)]
        public string? Purpose { get; set; }

        public DateTime ScheduledAt { get; set; }

        [MaxLength(20)]
        public string Status { get; set; } = "pending";  // pending/arrived/done/cancelled

        [MaxLength(500)]
        public string? Notes { get; set; }

        public string? PhotoBase64 { get; set; }

        [MaxLength(30)]
        public string VisitorCategory { get; set; } = "External"; // "Internal" | "External"

        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }

        public int ExpectedDurationMinutes { get; set; } = 60;

        public DateTime? TripFromDate { get; set; }
        public DateTime? TripToDate { get; set; }
        [MaxLength(100)]
        public string? TripTiming { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.Now;
    }
}
