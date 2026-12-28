using Dapper;
using System.Data;
using VMS.API.Data;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;

namespace VMS.API.Repositories
{
    public class EmployeeRepository : IEmployeeRepository
    {
        private readonly DapperContext _dapper;

        public EmployeeRepository(DapperContext dapper)
        {
            _dapper = dapper;
        }

        public async Task<List<Employee>> GetAllAsync(string? search, int? branchId = null)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            const string sql = @"
                SELECT e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId,
                       b.Name AS BranchName, b.Code AS BranchCode,
                       e.IsActive, ISNULL(e.CanViewAllReports, 0) AS CanViewAllReports, e.CreatedAt
                FROM Employees e
                LEFT JOIN Branches b ON e.BranchId = b.Id
                WHERE e.IsActive = 1
                  AND (@Search IS NULL OR @Search = ''
                       OR e.Name LIKE '%' + @Search + '%'
                       OR (e.Department IS NOT NULL AND e.Department LIKE '%' + @Search + '%')
                       OR (b.Name IS NOT NULL AND b.Name LIKE '%' + @Search + '%'))
                  AND (@BranchId IS NULL OR e.BranchId = @BranchId)
                ORDER BY ISNULL(b.Name, 'zzz') ASC, e.Name ASC";

            var list = await conn.QueryAsync<Employee>(sql, new { Search = search, BranchId = branchId });
            return list.ToList();
        }

        public async Task<Employee?> GetByIdAsync(int id)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            const string sql = @"
                SELECT e.Id, e.Name, e.Department, e.Email, e.Mobile, e.BranchId,
                       b.Name AS BranchName, b.Code AS BranchCode,
                       e.IsActive, ISNULL(e.CanViewAllReports, 0) AS CanViewAllReports, e.CreatedAt
                FROM Employees e
                LEFT JOIN Branches b ON e.BranchId = b.Id
                WHERE e.Id = @Id";

            return await conn.QueryFirstOrDefaultAsync<Employee>(sql, new { Id = id });
        }

        public async Task<Employee> CreateAsync(Employee employee)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            var parameters = new
            {
                Name = employee.Name,
                Department = employee.Department,
                Email = employee.Email,
                Mobile = employee.Mobile,
                IsActive = employee.IsActive,
                CreatedAt = employee.CreatedAt == default ? DateTime.Now : employee.CreatedAt
            };

            var created = await conn.QuerySingleAsync<Employee>(
                "sp_Employees_Create",
                parameters,
                commandType: CommandType.StoredProcedure
            );

            if (!employee.BranchId.HasValue || employee.BranchId.Value <= 0)
            {
                employee.BranchId = await BranchSchemaHelper.GetDefaultBranchIdAsync(conn);
            }

            if (employee.BranchId.HasValue && employee.BranchId.Value > 0)
            {
                await conn.ExecuteAsync(
                    "UPDATE Employees SET BranchId = @BranchId, CanViewAllReports = @CanViewAllReports WHERE Id = @Id",
                    new { employee.BranchId, employee.CanViewAllReports, created.Id });
            }
            else
            {
                await conn.ExecuteAsync(
                    "UPDATE Employees SET CanViewAllReports = @CanViewAllReports WHERE Id = @Id",
                    new { employee.CanViewAllReports, created.Id });
            }

            return await GetByIdAsync(created.Id) ?? created;
        }

        public async Task<Employee> UpdateAsync(Employee employee)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);

            var parameters = new
            {
                Id = employee.Id,
                Name = employee.Name,
                Department = employee.Department,
                Email = employee.Email,
                Mobile = employee.Mobile,
                IsActive = employee.IsActive
            };

            var updated = await conn.QuerySingleAsync<Employee>(
                "sp_Employees_Update",
                parameters,
                commandType: CommandType.StoredProcedure
            );

            await conn.ExecuteAsync(
                "UPDATE Employees SET BranchId = @BranchId, CanViewAllReports = @CanViewAllReports WHERE Id = @Id",
                new { employee.BranchId, employee.CanViewAllReports, employee.Id });

            return await GetByIdAsync(employee.Id) ?? updated;
        }

        public async Task<bool> DeleteAsync(int id)
        {
            using var conn = _dapper.CreateConnection();
            var rows = await conn.ExecuteScalarAsync<int>(
                "sp_Employees_Delete",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );
            return rows > 0;
        }
    }
}
