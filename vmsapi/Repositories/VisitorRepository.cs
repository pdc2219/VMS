using Dapper;
using System.Data;
using System.Text;
using VMS.API.Data;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

namespace VMS.API.Repositories
{
    public class VisitorRepository : IVisitorRepository
    {
        private readonly DapperContext _dapper;
        private static volatile bool _categoryColumnEnsured = false;

        public VisitorRepository(DapperContext dapper)
        {
            _dapper = dapper;
        }

        private async Task EnsureSchemaAsync(IDbConnection conn)
        {
            await BranchSchemaHelper.EnsureAsync(conn);
            if (_categoryColumnEnsured) return;
            await conn.ExecuteAsync(@"
                IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Visitors') AND name = 'VisitorCategory')
                BEGIN
                    ALTER TABLE Visitors ADD VisitorCategory NVARCHAR(30) NOT NULL CONSTRAINT DF_Visitors_VisitorCategory DEFAULT 'External';
                END");
            _categoryColumnEnsured = true;
        }

        private sealed class VisitorMetaRow
        {
            public int Id { get; set; }
            public string VisitorCategory { get; set; } = "External";
            public int? BranchId { get; set; }
            public string? BranchName { get; set; }
            public string? BranchCode { get; set; }
            public int ExpectedDurationMinutes { get; set; } = 60;
            public DateTime? ExpectedCheckOut { get; set; }
            public bool ExpiryAlertSent { get; set; }
        }

        private async Task EnrichMetaAsync(IDbConnection conn, List<Visitor> visitors)
        {
            if (visitors.Count == 0) return;
            await EnsureSchemaAsync(conn);
            var ids = visitors.Select(v => v.Id).Distinct().ToList();
            var rows = await conn.QueryAsync<VisitorMetaRow>(@"
                SELECT v.Id,
                       ISNULL(v.VisitorCategory, 'External') AS VisitorCategory,
                       COALESCE(v.BranchId, e.BranchId) AS BranchId,
                       b.Name AS BranchName,
                       b.Code AS BranchCode,
                       ISNULL(v.ExpectedDurationMinutes, 60) AS ExpectedDurationMinutes,
                       v.ExpectedCheckOut,
                       ISNULL(v.ExpiryAlertSent, 0) AS ExpiryAlertSent
                FROM Visitors v
                LEFT JOIN Employees e ON v.EmployeeId = e.Id
                LEFT JOIN Branches b ON COALESCE(v.BranchId, e.BranchId) = b.Id
                WHERE v.Id IN @Ids",
                new { Ids = ids }
            );
            var map = rows.ToDictionary(r => r.Id);
            foreach (var v in visitors)
            {
                if (map.TryGetValue(v.Id, out var meta))
                {
                    v.VisitorCategory = string.IsNullOrWhiteSpace(meta.VisitorCategory) ? "External" : meta.VisitorCategory;
                    v.BranchId = meta.BranchId;
                    v.BranchName = meta.BranchName;
                    v.BranchCode = meta.BranchCode;
                    v.ExpectedDurationMinutes = meta.ExpectedDurationMinutes > 0 ? meta.ExpectedDurationMinutes : 60;
                    v.ExpectedCheckOut = meta.ExpectedCheckOut ?? v.CheckIn.AddMinutes(v.ExpectedDurationMinutes);
                    v.ExpiryAlertSent = meta.ExpiryAlertSent;
                }
            }
        }

        public async Task<Visitor> CreateAsync(Visitor visitor)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);

            var parameters = new
            {
                BadgeId = visitor.BadgeId,
                Name = visitor.Name,
                Mobile = visitor.Mobile,
                Purpose = visitor.Purpose,
                EmployeeId = visitor.EmployeeId,
                Company = visitor.Company,
                TotalCount = visitor.TotalCount,
                PhotoBase64 = visitor.PhotoBase64,
                AdditionalNames = visitor.AdditionalNames,
                IdType = visitor.IdType,
                IdNumber = visitor.IdNumber,
                IdPhotoBase64 = visitor.IdPhotoBase64,
                VehicleNo = visitor.VehicleNo,
                HasLaptop = visitor.HasLaptop,
                HasMobile = visitor.HasMobile,
                HasPackingBox = visitor.HasPackingBox,
                HasBag = visitor.HasBag,
                Status = visitor.Status ?? "in",
                CheckIn = visitor.CheckIn == default ? IstClock.Now : visitor.CheckIn,
                CreatedAt = visitor.CreatedAt == default ? IstClock.Now : visitor.CreatedAt
            };

            var list = await conn.QueryAsync<Visitor, Employee, Visitor>(
                "sp_Visitors_Create",
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                parameters,
                splitOn: "Id",
                commandType: CommandType.StoredProcedure
            );

            var created = list.FirstOrDefault();
            if (created != null)
            {
                visitor.Id = created.Id;
                visitor.Employee = created.Employee;
                var cat = string.Equals(visitor.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase)
                    ? "Internal"
                    : "External";
                visitor.VisitorCategory = cat;
                await conn.ExecuteAsync(
                    @"UPDATE Visitors
                      SET VisitorCategory = @Cat,
                          BranchId = @BranchId,
                          ExpectedDurationMinutes = @ExpDur,
                          ExpectedCheckOut = @ExpOut,
                          ExpiryAlertSent = @AlertSent
                      WHERE Id = @Id",
                    new
                    {
                        Cat = cat,
                        visitor.BranchId,
                        ExpDur = visitor.ExpectedDurationMinutes > 0 ? visitor.ExpectedDurationMinutes : 60,
                        ExpOut = visitor.ExpectedCheckOut ?? visitor.CheckIn.AddMinutes(visitor.ExpectedDurationMinutes > 0 ? visitor.ExpectedDurationMinutes : 60),
                        AlertSent = visitor.ExpiryAlertSent,
                        Id = visitor.Id
                    }
                );
                await EnrichMetaAsync(conn, new List<Visitor> { visitor });
            }
            return visitor;
        }

        public async Task<Visitor?> GetByIdAsync(int id)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);
            var list = await conn.QueryAsync<Visitor, Employee, Visitor>(
                "sp_Visitors_GetById",
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                new { Id = id },
                splitOn: "Id",
                commandType: CommandType.StoredProcedure
            );
            var result = list.ToList();
            await EnrichMetaAsync(conn, result);
            return result.FirstOrDefault();
        }

        public async Task<Visitor?> GetByBadgeIdAsync(string badgeId)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);
            var list = await conn.QueryAsync<Visitor, Employee, Visitor>(
                "sp_Visitors_GetByBadgeId",
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                new { BadgeId = badgeId },
                splitOn: "Id",
                commandType: CommandType.StoredProcedure
            );
            var result = list.ToList();
            await EnrichMetaAsync(conn, result);
            return result.FirstOrDefault();
        }

        public async Task<List<Visitor>> GetTodayVisitorsAsync(int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);

            const string sql = @"
                SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Visitors v
                LEFT JOIN Employees e ON v.EmployeeId = e.Id
                WHERE (CAST(v.CheckIn AS DATE) = CAST(DATEADD(MINUTE, 330, SYSUTCDATETIME()) AS DATE) OR v.Status = 'in')
                  AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)
                ORDER BY v.CheckIn DESC";

            var list = await conn.QueryAsync<Visitor, Employee, Visitor>(
                sql,
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                new { BranchId = branchId },
                splitOn: "Id"
            );
            var result = list.ToList();
            await EnrichMetaAsync(conn, result);
            return result;
        }

        public async Task<List<Visitor>> SearchAsync(string query, int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);

            const string sql = @"
                SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Visitors v
                LEFT JOIN Employees e ON v.EmployeeId = e.Id
                WHERE (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)
                  AND (
                      v.Name LIKE '%' + @Query + '%'
                      OR v.Mobile LIKE '%' + @Query + '%'
                      OR v.BadgeId LIKE '%' + @Query + '%'
                      OR (v.Company IS NOT NULL AND v.Company LIKE '%' + @Query + '%')
                      OR (e.Name IS NOT NULL AND e.Name LIKE '%' + @Query + '%')
                  )
                ORDER BY v.CheckIn DESC";

            var list = await conn.QueryAsync<Visitor, Employee, Visitor>(
                sql,
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                new { Query = query, BranchId = branchId },
                splitOn: "Id"
            );
            var result = list.ToList();
            await EnrichMetaAsync(conn, result);
            return result;
        }

        private static (DateTime? From, DateTime? To, string? Status, string? Category) NormalizeFilters(string? date, string? fromDate, string? toDate, string? status, string? category)
        {
            DateTime? parsedFrom = null;
            DateTime? parsedTo = null;

            if (DateTime.TryParse(fromDate, out var f)) parsedFrom = f.Date;
            if (DateTime.TryParse(toDate, out var t)) parsedTo = t.Date;

            if (!parsedFrom.HasValue && !parsedTo.HasValue && DateTime.TryParse(date, out var single))
            {
                parsedFrom = single.Date;
                parsedTo = single.Date;
            }

            string? normalizedStatus = null;
            if (!string.IsNullOrWhiteSpace(status))
            {
                var st = status.Trim().ToLowerInvariant();
                if (st == "inside" || st == "in" || st == "checked-in")
                    normalizedStatus = "in";
                else if (st == "checked-out" || st == "out" || st == "checkedout")
                    normalizedStatus = "out";
                else
                    normalizedStatus = st;
            }

            string? normalizedCategory = null;
            if (!string.IsNullOrWhiteSpace(category) && !string.Equals(category.Trim(), "all", StringComparison.OrdinalIgnoreCase))
            {
                normalizedCategory = string.Equals(category.Trim(), "internal", StringComparison.OrdinalIgnoreCase)
                    ? "Internal"
                    : "External";
            }

            return (parsedFrom, parsedTo, normalizedStatus, normalizedCategory);
        }

        public async Task<List<Visitor>> GetAllAsync(int page, int pageSize, string? date, string? fromDate, string? toDate, string? status, string? category = null, int? branchId = null, int? employeeId = null)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);
            var (fromDt, toDt, normStatus, normCategory) = NormalizeFilters(date, fromDate, toDate, status, category);

            const string sql = @"
                SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Visitors v
                LEFT JOIN Employees e ON v.EmployeeId = e.Id
                WHERE (@FromDate IS NULL OR CAST(v.CheckIn AS DATE) >= @FromDate)
                  AND (@ToDate IS NULL OR CAST(v.CheckIn AS DATE) <= @ToDate)
                  AND (@Status IS NULL OR @Status = '' OR LOWER(v.Status) = @Status)
                  AND (@Category IS NULL OR @Category = '' OR COALESCE(NULLIF(LTRIM(RTRIM(v.VisitorCategory)), ''), 'External') = @Category)
                  AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)
                  AND (@EmployeeId IS NULL OR v.EmployeeId = @EmployeeId)
                ORDER BY v.CheckIn DESC
                OFFSET (@Page - 1) * @PageSize ROWS
                FETCH NEXT @PageSize ROWS ONLY;";

            var list = await conn.QueryAsync<Visitor, Employee, Visitor>(
                sql,
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                new { Page = page, PageSize = pageSize, FromDate = fromDt, ToDate = toDt, Status = normStatus, Category = normCategory, BranchId = branchId, EmployeeId = employeeId },
                splitOn: "Id"
            );
            var result = list.ToList();
            await EnrichMetaAsync(conn, result);
            return result;
        }

        public async Task<Visitor> UpdateAsync(Visitor visitor)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);

            var parameters = new
            {
                Id = visitor.Id,
                Name = visitor.Name,
                Mobile = visitor.Mobile,
                Purpose = visitor.Purpose,
                EmployeeId = visitor.EmployeeId,
                Company = visitor.Company,
                TotalCount = visitor.TotalCount,
                PhotoBase64 = visitor.PhotoBase64,
                AdditionalNames = visitor.AdditionalNames,
                IdType = visitor.IdType,
                IdNumber = visitor.IdNumber,
                IdPhotoBase64 = visitor.IdPhotoBase64,
                VehicleNo = visitor.VehicleNo,
                HasLaptop = visitor.HasLaptop,
                HasMobile = visitor.HasMobile,
                HasPackingBox = visitor.HasPackingBox,
                HasBag = visitor.HasBag,
                Status = visitor.Status,
                CheckOut = visitor.CheckOut,
                DurationMinutes = visitor.DurationMinutes
            };

            var list = await conn.QueryAsync<Visitor, Employee, Visitor>(
                "sp_Visitors_Update",
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                parameters,
                splitOn: "Id",
                commandType: CommandType.StoredProcedure
            );

            var updated = list.FirstOrDefault() ?? visitor;
            await EnrichMetaAsync(conn, new List<Visitor> { updated });
            return updated;
        }

        private class DashboardStatsResult
        {
            public int TodayCount { get; set; }
            public int CurrentlyInside { get; set; }
            public int CheckedOutToday { get; set; }
            public int ThisMonthCount { get; set; }
            public int AllTimeCount { get; set; }
            public double AvgDurationMinutes { get; set; }
        }

        private async Task<DashboardStatsResult> GetStatsAsync(int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);

            const string sql = @"
                DECLARE @Today DATE = CAST(DATEADD(MINUTE, 330, SYSUTCDATETIME()) AS DATE);
                DECLARE @FirstDayOfMonth DATE = DATEFROMPARTS(YEAR(@Today), MONTH(@Today), 1);

                SELECT
                    (SELECT COUNT(*) FROM Visitors v LEFT JOIN Employees e ON v.EmployeeId = e.Id WHERE CAST(v.CheckIn AS DATE) = @Today AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)) AS TodayCount,
                    (SELECT COUNT(*) FROM Visitors v LEFT JOIN Employees e ON v.EmployeeId = e.Id WHERE v.Status = 'in' AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)) AS CurrentlyInside,
                    (SELECT COUNT(*) FROM Visitors v LEFT JOIN Employees e ON v.EmployeeId = e.Id WHERE v.Status = 'out' AND CAST(v.CheckIn AS DATE) = @Today AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)) AS CheckedOutToday,
                    (SELECT COUNT(*) FROM Visitors v LEFT JOIN Employees e ON v.EmployeeId = e.Id WHERE v.CheckIn >= @FirstDayOfMonth AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)) AS ThisMonthCount,
                    (SELECT COUNT(*) FROM Visitors v LEFT JOIN Employees e ON v.EmployeeId = e.Id WHERE (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)) AS AllTimeCount,
                    ISNULL((SELECT AVG(CAST(v.DurationMinutes AS FLOAT)) FROM Visitors v LEFT JOIN Employees e ON v.EmployeeId = e.Id WHERE v.DurationMinutes IS NOT NULL AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)), 0) AS AvgDurationMinutes;";

            return await conn.QueryFirstOrDefaultAsync<DashboardStatsResult>(sql, new { BranchId = branchId }) ?? new DashboardStatsResult();
        }

        public async Task<int> CountTodayAsync(int? branchId = null) => (await GetStatsAsync(branchId)).TodayCount;
        public async Task<int> CountCurrentlyInsideAsync(int? branchId = null) => (await GetStatsAsync(branchId)).CurrentlyInside;
        public async Task<int> CountCheckedOutTodayAsync(int? branchId = null) => (await GetStatsAsync(branchId)).CheckedOutToday;
        public async Task<int> CountThisMonthAsync(int? branchId = null) => (await GetStatsAsync(branchId)).ThisMonthCount;
        public async Task<int> CountAllTimeAsync(int? branchId = null) => (await GetStatsAsync(branchId)).AllTimeCount;
        public async Task<double> AvgDurationAsync(int? branchId = null) => (await GetStatsAsync(branchId)).AvgDurationMinutes;

        private class DayCountRow
        {
            public string DateLabel { get; set; } = string.Empty;
            public int Count { get; set; }
        }

        public async Task<List<(string Date, int Count)>> GetLast7DaysCountAsync(int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);

            const string sql = @"
                WITH Last7Days AS (
                    SELECT 0 AS DayOffset, CAST(DATEADD(MINUTE, 330, SYSUTCDATETIME()) AS DATE) AS DayDate
                    UNION ALL
                    SELECT DayOffset + 1, DATEADD(day, -(DayOffset + 1), CAST(DATEADD(MINUTE, 330, SYSUTCDATETIME()) AS DATE))
                    FROM Last7Days
                    WHERE DayOffset < 6
                )
                SELECT
                    FORMAT(d.DayDate, 'MMM dd') AS DateLabel,
                    COUNT(v.Id) AS [Count]
                FROM Last7Days d
                LEFT JOIN (
                    SELECT v2.Id, v2.CheckIn
                    FROM Visitors v2
                    LEFT JOIN Employees e2 ON v2.EmployeeId = e2.Id
                    WHERE (@BranchId IS NULL OR COALESCE(v2.BranchId, e2.BranchId) = @BranchId)
                ) v ON CAST(v.CheckIn AS DATE) = d.DayDate
                GROUP BY d.DayDate
                ORDER BY d.DayDate ASC;";

            var rows = await conn.QueryAsync<DayCountRow>(sql, new { BranchId = branchId });
            return rows.Select(r => (r.DateLabel, r.Count)).ToList();
        }

        public async Task<List<Visitor>> GetRecentAsync(int count, int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);

            const string sql = @"
                SELECT TOP (@Count) v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Visitors v
                LEFT JOIN Employees e ON v.EmployeeId = e.Id
                WHERE (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)
                ORDER BY v.CheckIn DESC";

            var list = await conn.QueryAsync<Visitor, Employee, Visitor>(
                sql,
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                new { Count = count, BranchId = branchId },
                splitOn: "Id"
            );
            var result = list.ToList();
            await EnrichMetaAsync(conn, result);
            return result;
        }

        public async Task<string> GenerateBadgeIdAsync()
        {
            var dateStr = IstClock.Today.ToString("yyyyMMdd");
            var prefix = $"VMS-{dateStr}-";
            using var conn = _dapper.CreateConnection();
            var todayCount = await conn.ExecuteScalarAsync<int>(
                "sp_Visitors_CountTodayBadge",
                new { Prefix = prefix },
                commandType: CommandType.StoredProcedure
            );
            return $"{prefix}{(todayCount + 1):D3}";
        }

        public async Task<byte[]> ExportToCsvAsync(string? date, string? fromDate, string? toDate, string? status, string? category = null, int? branchId = null, int? employeeId = null)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);
            var (fromDt, toDt, normStatus, normCategory) = NormalizeFilters(date, fromDate, toDate, status, category);

            const string sql = @"
                SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Visitors v
                LEFT JOIN Employees e ON v.EmployeeId = e.Id
                WHERE (@FromDate IS NULL OR CAST(v.CheckIn AS DATE) >= @FromDate)
                  AND (@ToDate IS NULL OR CAST(v.CheckIn AS DATE) <= @ToDate)
                  AND (@Status IS NULL OR @Status = '' OR LOWER(v.Status) = @Status)
                  AND (@Category IS NULL OR @Category = '' OR COALESCE(NULLIF(LTRIM(RTRIM(v.VisitorCategory)), ''), 'External') = @Category)
                  AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)
                  AND (@EmployeeId IS NULL OR v.EmployeeId = @EmployeeId)
                ORDER BY v.CheckIn DESC;";

            var visitors = (await conn.QueryAsync<Visitor, Employee, Visitor>(
                sql,
                (v, emp) =>
                {
                    v.Employee = emp;
                    return v;
                },
                new { FromDate = fromDt, ToDate = toDt, Status = normStatus, Category = normCategory, BranchId = branchId, EmployeeId = employeeId },
                splitOn: "Id"
            )).ToList();
            await EnrichMetaAsync(conn, visitors);

            var sb = new StringBuilder();
            sb.AppendLine("Badge ID,Branch,Category,Name,Mobile,Purpose,Employee,Company,Total Count,Status,Check In,Check Out,Duration (mins)");

            foreach (var v in visitors)
            {
                var catLabel = string.Equals(v.VisitorCategory, "Internal", StringComparison.OrdinalIgnoreCase) ? "Fujifilm Overseas Visitor" : "External Visitor";
                sb.AppendLine(string.Join(",",
                    EscapeCsv(v.BadgeId),
                    EscapeCsv(v.BranchName),
                    EscapeCsv(catLabel),
                    EscapeCsv(v.Name),
                    EscapeCsv(v.Mobile),
                    EscapeCsv(v.Purpose),
                    EscapeCsv(v.Employee?.Name),
                    EscapeCsv(v.Company),
                    v.TotalCount,
                    EscapeCsv(v.Status),
                    EscapeCsv(v.CheckIn.ToString("yyyy-MM-dd HH:mm")),
                    EscapeCsv(v.CheckOut?.ToString("yyyy-MM-dd HH:mm")),
                    v.DurationMinutes?.ToString() ?? ""));
            }

            return Encoding.UTF8.GetBytes(sb.ToString());
        }

        private static string EscapeCsv(string? value)
        {
            if (string.IsNullOrEmpty(value)) return "";
            var cleaned = value.Replace("\r", " ").Replace("\n", " ");
            return cleaned.Contains(',') || cleaned.Contains('"')
                ? $"\"{cleaned.Replace("\"", "\"\"")}\""
                : cleaned;
        }

        public async Task<List<Visitor>> GetOverdueMeetingsAsync(int? employeeId = null, int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);
            var nowIst = IstClock.Now;

            const string sql = @"
                SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Visitors v
                LEFT JOIN Employees e ON v.EmployeeId = e.Id
                WHERE v.Status = 'in'
                  AND COALESCE(v.ExpectedCheckOut, DATEADD(MINUTE, ISNULL(v.ExpectedDurationMinutes, 60), v.CheckIn)) <= @NowIst
                  AND (@EmployeeId IS NULL OR v.EmployeeId = @EmployeeId)
                  AND (@BranchId IS NULL OR COALESCE(v.BranchId, e.BranchId) = @BranchId)
                ORDER BY v.CheckIn ASC;";

            var list = (await conn.QueryAsync<Visitor, Employee, Visitor>(
                sql,
                (v, emp) => { v.Employee = emp; return v; },
                new { NowIst = nowIst, EmployeeId = employeeId, BranchId = branchId },
                splitOn: "Id"
            )).ToList();
            await EnrichMetaAsync(conn, list);
            return list;
        }

        public async Task<List<Visitor>> GetPendingExpiryAlertsAsync()
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);
            var nowIst = IstClock.Now;

            const string sql = @"
                SELECT v.*, e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Visitors v
                LEFT JOIN Employees e ON v.EmployeeId = e.Id
                WHERE LOWER(LTRIM(RTRIM(ISNULL(v.Status, '')))) = 'in'
                  AND ISNULL(v.ExpiryAlertSent, 0) = 0
                  AND COALESCE(v.ExpectedCheckOut, DATEADD(MINUTE, ISNULL(NULLIF(v.ExpectedDurationMinutes, 0), 60), v.CheckIn)) <= @NowIst
                ORDER BY v.CheckIn ASC;";

            var list = (await conn.QueryAsync<Visitor, Employee, Visitor>(
                sql,
                (v, emp) => { v.Employee = emp; return v; },
                new { NowIst = nowIst },
                splitOn: "Id"
            )).ToList();
            await EnrichMetaAsync(conn, list);
            return list;
        }

        public async Task MarkExpiryAlertSentAsync(int visitorId)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);
            await conn.ExecuteAsync("UPDATE Visitors SET ExpiryAlertSent = 1 WHERE Id = @Id", new { Id = visitorId });
        }

        public async Task<Visitor?> ExtendMeetingAsync(int visitorId, int extendMinutes)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureSchemaAsync(conn);
            var existing = await GetByIdAsync(visitorId);
            if (existing == null || !string.Equals(existing.Status, "in", StringComparison.OrdinalIgnoreCase))
                return null;

            var mins = Math.Clamp(extendMinutes, 5, 480);
            var nowIst = IstClock.Now;
            var currentExpected = existing.ExpectedCheckOut ?? existing.CheckIn.AddMinutes(existing.ExpectedDurationMinutes > 0 ? existing.ExpectedDurationMinutes : 60);
            var anchor = currentExpected > nowIst ? currentExpected : nowIst;
            var newExpected = anchor.AddMinutes(mins);
            var newTotalDuration = Math.Max(existing.ExpectedDurationMinutes, 0) + mins;

            await conn.ExecuteAsync(@"
                UPDATE Visitors
                SET ExpectedCheckOut = @NewExpected,
                    ExpectedDurationMinutes = @NewDuration,
                    ExpiryAlertSent = 0
                WHERE Id = @Id",
                new { NewExpected = newExpected, NewDuration = newTotalDuration, Id = visitorId }
            );

            return await GetByIdAsync(visitorId);
        }
    }
}
