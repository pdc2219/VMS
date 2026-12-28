using VMS.API.Models;

namespace VMS.API.Repositories.Interfaces
{
    public interface IAppointmentRepository
    {
        Task<List<Appointment>> GetAllAsync(string? status, string? date, int? branchId = null);
        Task<List<Appointment>> GetByMobileAsync(string mobile);
        Task<Appointment?> GetByIdAsync(int id);
        Task<Appointment> CreateAsync(Appointment appointment);
        Task<Appointment> UpdateAsync(Appointment appointment);
        Task<bool> DeleteAsync(int id);
        Task<int> CountPendingAsync(int? branchId = null);
    }
}
