using System.ComponentModel.DataAnnotations;

namespace VMS.API.Models
{
    public class Admin
    {
        [Key]
        public int Id { get; set; }

        [Required, MaxLength(100)]
        public string Username { get; set; } = string.Empty;

        [Required]
        public string PasswordHash { get; set; } = string.Empty;  // BCrypt hashed

        public int? BranchId { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.Now;
    }
}
