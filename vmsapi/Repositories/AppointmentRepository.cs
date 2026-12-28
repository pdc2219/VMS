using Dapper;
using System.Data;
using VMS.API.Data;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

namespace VMS.API.Repositories
{
    public class AppointmentRepository : IAppointmentRepository
    {
        private readonly DapperContext _dapper;

        public AppointmentRepository(DapperContext dapper)
        {
            _dapper = dapper;
        }

        public async Task<List<Appointment>> GetAllAsync(string? status, string? date, int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            DateTime? parsedDate = null;
            if (!string.IsNullOrWhiteSpace(date) && DateTime.TryParse(date, out var dt))
            {
                parsedDate = dt.Date;
            }

            const string sql = @"
                SELECT a.Id, a.VisitorName, a.VisitorMobile, a.VisitorCompany, a.EmployeeId, a.Purpose,
                       a.ScheduledAt, a.Status, a.Notes, a.PhotoBase64, a.VisitorCategory,
                       COALESCE(a.BranchId, e.BranchId) AS BranchId,
                       b.Name AS BranchName, b.Code AS BranchCode,
                       ISNULL(a.ExpectedDurationMinutes, 60) AS ExpectedDurationMinutes,
                       a.TripFromDate, a.TripToDate, a.TripTiming,
                       a.CreatedAt,
                       e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Appointments a
                LEFT JOIN Employees e ON a.EmployeeId = e.Id
                LEFT JOIN Branches b ON COALESCE(a.BranchId, e.BranchId) = b.Id
                WHERE (@Status IS NULL OR @Status = '' OR LOWER(a.Status) = LOWER(@Status))
                  AND (@ParsedDate IS NULL OR CAST(a.ScheduledAt AS DATE) = @ParsedDate)
                  AND (@BranchId IS NULL OR COALESCE(a.BranchId, e.BranchId) = @BranchId)
                ORDER BY a.ScheduledAt DESC, a.Id DESC";

            var list = await conn.QueryAsync<Appointment, Employee, Appointment>(
                sql,
                (appt, emp) =>
                {
                    appt.Employee = emp;
                    return appt;
                },
                new { Status = status, ParsedDate = parsedDate, BranchId = branchId },
                splitOn: "Id"
            );
            return list.ToList();
        }

        public async Task<List<Appointment>> GetByMobileAsync(string mobile)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            const string sql = @"
                SELECT a.Id, a.VisitorName, a.VisitorMobile, a.VisitorCompany, a.EmployeeId, a.Purpose,
                       a.ScheduledAt, a.Status, a.Notes, a.PhotoBase64, a.VisitorCategory,
                       COALESCE(a.BranchId, e.BranchId) AS BranchId,
                       b.Name AS BranchName, b.Code AS BranchCode,
                       ISNULL(a.ExpectedDurationMinutes, 60) AS ExpectedDurationMinutes,
                       a.TripFromDate, a.TripToDate, a.TripTiming,
                       a.CreatedAt,
                       e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Appointments a
                LEFT JOIN Employees e ON a.EmployeeId = e.Id
                LEFT JOIN Branches b ON COALESCE(a.BranchId, e.BranchId) = b.Id
                WHERE a.VisitorMobile = @Mobile
                ORDER BY a.ScheduledAt DESC";

            var list = await conn.QueryAsync<Appointment, Employee, Appointment>(
                sql,
                (appt, emp) =>
                {
                    appt.Employee = emp;
                    return appt;
                },
                new { Mobile = mobile },
                splitOn: "Id"
            );
            return list.ToList();
        }

        public async Task<Appointment?> GetByIdAsync(int id)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            const string sql = @"
                SELECT a.Id, a.VisitorName, a.VisitorMobile, a.VisitorCompany, a.EmployeeId, a.Purpose,
                       a.ScheduledAt, a.Status, a.Notes, a.PhotoBase64, a.VisitorCategory,
                       COALESCE(a.BranchId, e.BranchId) AS BranchId,
                       b.Name AS BranchName, b.Code AS BranchCode,
                       ISNULL(a.ExpectedDurationMinutes, 60) AS ExpectedDurationMinutes,
                       a.TripFromDate, a.TripToDate, a.TripTiming,
                       a.CreatedAt,
                       e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM Appointments a
                LEFT JOIN Employees e ON a.EmployeeId = e.Id
                LEFT JOIN Branches b ON COALESCE(a.BranchId, e.BranchId) = b.Id
                WHERE a.Id = @Id";

            var list = await conn.QueryAsync<Appointment, Employee, Appointment>(
                sql,
                (appt, emp) =>
                {
                    appt.Employee = emp;
                    return appt;
                },
                new { Id = id },
                splitOn: "Id"
            );
            return list.FirstOrDefault();
        }

        public async Task<Appointment> CreateAsync(Appointment appointment)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            var parameters = new
            {
                VisitorName = appointment.VisitorName,
                VisitorMobile = appointment.VisitorMobile,
                VisitorCompany = appointment.VisitorCompany,
                EmployeeId = appointment.EmployeeId,
                Purpose = appointment.Purpose,
                ScheduledAt = appointment.ScheduledAt,
                Status = appointment.Status ?? "pending",
                Notes = appointment.Notes,
                PhotoBase64 = appointment.PhotoBase64,
                VisitorCategory = appointment.VisitorCategory ?? "External",
                CreatedAt = appointment.CreatedAt == default ? IstClock.Now : appointment.CreatedAt
            };

            var list = await conn.QueryAsync<Appointment, Employee, Appointment>(
                "sp_Appointments_Create",
                (appt, emp) =>
                {
                    appt.Employee = emp;
                    return appt;
                },
                parameters,
                splitOn: "Id",
                commandType: CommandType.StoredProcedure
            );

            var created = list.FirstOrDefault();
            if (created != null)
            {
                var expDuration = appointment.ExpectedDurationMinutes > 0 ? appointment.ExpectedDurationMinutes : 60;
                if (appointment.BranchId.HasValue && appointment.BranchId.Value > 0)
                {
                    await conn.ExecuteAsync(
                        "UPDATE Appointments SET BranchId = @BranchId, ExpectedDurationMinutes = @ExpDur, TripFromDate = @TripFromDate, TripToDate = @TripToDate, TripTiming = @TripTiming WHERE Id = @Id",
                        new { appointment.BranchId, ExpDur = expDuration, appointment.TripFromDate, appointment.TripToDate, appointment.TripTiming, created.Id });
                }
                else
                {
                    await conn.ExecuteAsync(
                        "UPDATE Appointments SET ExpectedDurationMinutes = @ExpDur, TripFromDate = @TripFromDate, TripToDate = @TripToDate, TripTiming = @TripTiming WHERE Id = @Id",
                        new { ExpDur = expDuration, appointment.TripFromDate, appointment.TripToDate, appointment.TripTiming, created.Id });
                }
                return await GetByIdAsync(created.Id) ?? created;
            }
            return appointment;
        }

        public async Task<Appointment> UpdateAsync(Appointment appointment)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            var parameters = new
            {
                Id = appointment.Id,
                VisitorName = appointment.VisitorName,
                VisitorMobile = appointment.VisitorMobile,
                VisitorCompany = appointment.VisitorCompany,
                EmployeeId = appointment.EmployeeId,
                Purpose = appointment.Purpose,
                ScheduledAt = appointment.ScheduledAt,
                Status = appointment.Status,
                Notes = appointment.Notes,
                PhotoBase64 = appointment.PhotoBase64,
                VisitorCategory = appointment.VisitorCategory
            };

            var list = await conn.QueryAsync<Appointment, Employee, Appointment>(
                "sp_Appointments_Update",
                (appt, emp) =>
                {
                    appt.Employee = emp;
                    return appt;
                },
                parameters,
                splitOn: "Id",
                commandType: CommandType.StoredProcedure
            );

            var expDurUpd = appointment.ExpectedDurationMinutes > 0 ? appointment.ExpectedDurationMinutes : 60;
            if (appointment.BranchId.HasValue && appointment.BranchId.Value > 0)
            {
                await conn.ExecuteAsync(
                    "UPDATE Appointments SET BranchId = @BranchId, ExpectedDurationMinutes = @ExpDur, TripFromDate = @TripFromDate, TripToDate = @TripToDate, TripTiming = @TripTiming WHERE Id = @Id",
                    new { appointment.BranchId, ExpDur = expDurUpd, appointment.TripFromDate, appointment.TripToDate, appointment.TripTiming, appointment.Id });
            }
            else
            {
                await conn.ExecuteAsync(
                    "UPDATE Appointments SET ExpectedDurationMinutes = @ExpDur, TripFromDate = @TripFromDate, TripToDate = @TripToDate, TripTiming = @TripTiming WHERE Id = @Id",
                    new { ExpDur = expDurUpd, appointment.TripFromDate, appointment.TripToDate, appointment.TripTiming, appointment.Id });
            }

            return await GetByIdAsync(appointment.Id) ?? list.FirstOrDefault() ?? appointment;
        }

        public async Task<bool> DeleteAsync(int id)
        {
            using var conn = _dapper.CreateConnection();
            var rows = await conn.ExecuteAsync(
                "sp_Appointments_Cancel",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );
            return rows > 0;
        }

        public async Task<int> CountPendingAsync(int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            const string sql = @"
                SELECT COUNT(*)
                FROM Appointments a
                LEFT JOIN Employees e ON a.EmployeeId = e.Id
                WHERE a.Status = 'pending'
                  AND (@BranchId IS NULL OR COALESCE(a.BranchId, e.BranchId) = @BranchId)";

            return await conn.ExecuteScalarAsync<int>(sql, new { BranchId = branchId });
        }
    }
}
