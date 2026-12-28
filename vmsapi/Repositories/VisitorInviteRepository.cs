using Dapper;
using VMS.API.Data;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;

namespace VMS.API.Repositories
{
    public class VisitorInviteRepository : IVisitorInviteRepository
    {
        private readonly DapperContext _dapper;
        private static volatile bool _tableEnsured = false;

        public VisitorInviteRepository(DapperContext dapper)
        {
            _dapper = dapper;
        }

        private async Task EnsureTableAsync(System.Data.IDbConnection conn)
        {
            await BranchSchemaHelper.EnsureAsync(conn);
            if (_tableEnsured) return;
            await conn.ExecuteAsync(@"
                IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'VisitorInviteLinks')
                BEGIN
                    CREATE TABLE [VisitorInviteLinks] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [Token] NVARCHAR(64) NOT NULL UNIQUE,
                        [EmployeeId] INT NULL,
                        [VisitorName] NVARCHAR(150) NOT NULL,
                        [VisitorEmail] NVARCHAR(200) NOT NULL,
                        [VisitorMobile] NVARCHAR(15) NULL,
                        [VisitorCategory] NVARCHAR(30) NOT NULL CONSTRAINT DF_VisitorInviteLinks_VisitorCategory DEFAULT 'External',
                        [BranchId] INT NULL,
                        [IsKioskScan] BIT NOT NULL CONSTRAINT DF_VisitorInviteLinks_IsKioskScan DEFAULT 0,
                        [ExpiresAt] DATETIME2 NOT NULL,
                        [IsUsed] BIT NOT NULL DEFAULT 0,
                        [UsedAt] DATETIME2 NULL,
                        [AppointmentId] INT NULL,
                        [CreatedAt] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
                    );
                END
                ELSE
                BEGIN
                    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('VisitorInviteLinks') AND name = 'VisitorCategory')
                        ALTER TABLE VisitorInviteLinks ADD VisitorCategory NVARCHAR(30) NOT NULL CONSTRAINT DF_VisitorInviteLinks_VisitorCategory DEFAULT 'External';
                    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('VisitorInviteLinks') AND name = 'IsKioskScan')
                        ALTER TABLE VisitorInviteLinks ADD IsKioskScan BIT NOT NULL CONSTRAINT DF_VisitorInviteLinks_IsKioskScan DEFAULT 0;
                    IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('VisitorInviteLinks') AND name = 'BranchId')
                        ALTER TABLE VisitorInviteLinks ADD BranchId INT NULL;
                    IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('VisitorInviteLinks') AND name = 'EmployeeId' AND is_nullable = 0)
                        ALTER TABLE VisitorInviteLinks ALTER COLUMN EmployeeId INT NULL;
                END");
            _tableEnsured = true;
        }

        public async Task<VisitorInviteLink> CreateAsync(VisitorInviteLink invite)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureTableAsync(conn);

            const string sql = @"
                INSERT INTO VisitorInviteLinks (Token, EmployeeId, VisitorName, VisitorEmail, VisitorMobile, VisitorCategory, BranchId, IsKioskScan, ExpiresAt, IsUsed, CreatedAt)
                VALUES (@Token, @EmployeeId, @VisitorName, @VisitorEmail, @VisitorMobile, @VisitorCategory, @BranchId, @IsKioskScan, @ExpiresAt, @IsUsed, @CreatedAt);
                SELECT CAST(SCOPE_IDENTITY() AS INT);";

            var newId = await conn.ExecuteScalarAsync<int>(sql, new
            {
                invite.Token,
                invite.EmployeeId,
                invite.VisitorName,
                invite.VisitorEmail,
                invite.VisitorMobile,
                VisitorCategory = invite.VisitorCategory ?? "External",
                invite.BranchId,
                invite.IsKioskScan,
                invite.ExpiresAt,
                invite.IsUsed,
                invite.CreatedAt
            });

            invite.Id = newId;

            const string fetchSql = @"
                SELECT i.Id, i.Token, i.EmployeeId, i.VisitorName, i.VisitorEmail, i.VisitorMobile,
                       i.VisitorCategory, COALESCE(i.BranchId, e.BranchId) AS BranchId, b.Name AS BranchName,
                       i.IsKioskScan, i.ExpiresAt, i.IsUsed, i.UsedAt, i.AppointmentId, i.CreatedAt,
                       e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM VisitorInviteLinks i
                LEFT JOIN Employees e ON i.EmployeeId = e.Id
                LEFT JOIN Branches b ON COALESCE(i.BranchId, e.BranchId) = b.Id
                WHERE i.Id = @Id";

            var createdList = await conn.QueryAsync<VisitorInviteLink, Employee, VisitorInviteLink>(
                fetchSql,
                (inv, emp) => { inv.Employee = emp; return inv; },
                new { Id = newId },
                splitOn: "Id"
            );
            return createdList.FirstOrDefault() ?? invite;
        }

        public async Task<VisitorInviteLink?> GetByTokenAsync(string token)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureTableAsync(conn);

            const string sql = @"
                SELECT i.Id, i.Token, i.EmployeeId, i.VisitorName, i.VisitorEmail, i.VisitorMobile,
                       i.VisitorCategory, COALESCE(i.BranchId, e.BranchId) AS BranchId, b.Name AS BranchName,
                       i.IsKioskScan, i.ExpiresAt, i.IsUsed, i.UsedAt, i.AppointmentId, i.CreatedAt,
                       e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM VisitorInviteLinks i
                LEFT JOIN Employees e ON i.EmployeeId = e.Id
                LEFT JOIN Branches b ON COALESCE(i.BranchId, e.BranchId) = b.Id
                WHERE i.Token = @Token";

            var list = await conn.QueryAsync<VisitorInviteLink, Employee, VisitorInviteLink>(
                sql,
                (inv, emp) => { inv.Employee = emp; return inv; },
                new { Token = token },
                splitOn: "Id"
            );
            return list.FirstOrDefault();
        }

        public async Task<List<VisitorInviteLink>> GetByEmployeeIdAsync(int employeeId)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureTableAsync(conn);

            const string sql = @"
                SELECT TOP 25 i.Id, i.Token, i.EmployeeId, i.VisitorName, i.VisitorEmail, i.VisitorMobile,
                       i.VisitorCategory, COALESCE(i.BranchId, e.BranchId) AS BranchId, b.Name AS BranchName,
                       i.IsKioskScan, i.ExpiresAt, i.IsUsed, i.UsedAt, i.AppointmentId, i.CreatedAt,
                       e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM VisitorInviteLinks i
                LEFT JOIN Employees e ON i.EmployeeId = e.Id
                LEFT JOIN Branches b ON COALESCE(i.BranchId, e.BranchId) = b.Id
                WHERE i.EmployeeId = @EmployeeId AND i.IsKioskScan = 0
                ORDER BY i.CreatedAt DESC";

            var list = await conn.QueryAsync<VisitorInviteLink, Employee, VisitorInviteLink>(
                sql,
                (inv, emp) => { inv.Employee = emp; return inv; },
                new { EmployeeId = employeeId },
                splitOn: "Id"
            );
            return list.ToList();
        }

        public async Task<List<VisitorInviteLink>> GetRecentAsync()
        {
            using var conn = _dapper.CreateConnection();
            await EnsureTableAsync(conn);

            const string sql = @"
                SELECT TOP 25 i.Id, i.Token, i.EmployeeId, i.VisitorName, i.VisitorEmail, i.VisitorMobile,
                       i.VisitorCategory, COALESCE(i.BranchId, e.BranchId) AS BranchId, b.Name AS BranchName,
                       i.IsKioskScan, i.ExpiresAt, i.IsUsed, i.UsedAt, i.AppointmentId, i.CreatedAt,
                       e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId
                FROM VisitorInviteLinks i
                LEFT JOIN Employees e ON i.EmployeeId = e.Id
                LEFT JOIN Branches b ON COALESCE(i.BranchId, e.BranchId) = b.Id
                WHERE i.IsKioskScan = 0
                ORDER BY i.CreatedAt DESC";

            var list = await conn.QueryAsync<VisitorInviteLink, Employee, VisitorInviteLink>(
                sql,
                (inv, emp) => { inv.Employee = emp; return inv; },
                splitOn: "Id"
            );
            return list.ToList();
        }

        public async Task MarkUsedAsync(int id, int appointmentId)
        {
            using var conn = _dapper.CreateConnection();
            await EnsureTableAsync(conn);

            const string sql = @"
                UPDATE VisitorInviteLinks
                SET IsUsed = 1,
                    UsedAt = @UsedAt,
                    AppointmentId = @AppointmentId
                WHERE Id = @Id";

            await conn.ExecuteAsync(sql, new { Id = id, UsedAt = DateTime.UtcNow, AppointmentId = appointmentId });
        }
    }
}
