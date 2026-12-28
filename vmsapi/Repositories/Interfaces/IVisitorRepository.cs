using VMS.API.Models;

namespace VMS.API.Repositories.Interfaces
{
    public interface IVisitorRepository
    {
        Task<Visitor> CreateAsync(Visitor visitor);
        Task<Visitor?> GetByIdAsync(int id);
        Task<Visitor?> GetByBadgeIdAsync(string badgeId);
        Task<List<Visitor>> GetTodayVisitorsAsync(int? branchId = null);
        Task<List<Visitor>> SearchAsync(string query, int? branchId = null);
        Task<List<Visitor>> GetAllAsync(int page, int pageSize, string? date, string? fromDate, string? toDate, string? status, string? category = null, int? branchId = null, int? employeeId = null);
        Task<int> CountTodayAsync(int? branchId = null);
        Task<int> CountCurrentlyInsideAsync(int? branchId = null);
        Task<int> CountCheckedOutTodayAsync(int? branchId = null);
        Task<int> CountThisMonthAsync(int? branchId = null);
        Task<int> CountAllTimeAsync(int? branchId = null);
        Task<double> AvgDurationAsync(int? branchId = null);
        Task<List<(string Date, int Count)>> GetLast7DaysCountAsync(int? branchId = null);
        Task<List<Visitor>> GetRecentAsync(int count, int? branchId = null);
        Task<Visitor> UpdateAsync(Visitor visitor);
        Task<string> GenerateBadgeIdAsync();
        Task<byte[]> ExportToCsvAsync(string? date, string? fromDate, string? toDate, string? status, string? category = null, int? branchId = null, int? employeeId = null);
        Task<List<Visitor>> GetOverdueMeetingsAsync(int? employeeId = null, int? branchId = null);
        Task<List<Visitor>> GetPendingExpiryAlertsAsync();
        Task MarkExpiryAlertSentAsync(int visitorId);
        Task<Visitor?> ExtendMeetingAsync(int visitorId, int extendMinutes);
    }
}
