using VMS.API.Models;

namespace VMS.API.Repositories.Interfaces
{
    public interface IVisitorInviteRepository
    {
        Task<VisitorInviteLink> CreateAsync(VisitorInviteLink invite);
        Task<VisitorInviteLink?> GetByTokenAsync(string token);
        Task<List<VisitorInviteLink>> GetByEmployeeIdAsync(int employeeId);
        Task<List<VisitorInviteLink>> GetRecentAsync();
        Task MarkUsedAsync(int id, int appointmentId);
    }
}
