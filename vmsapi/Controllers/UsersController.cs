using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Data;
using VMS.API.Data;
using VMS.API.Models;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class UsersController : ControllerBase
    {
        private readonly DapperContext _dapper;

        public UsersController(DapperContext dapper)
        {
            _dapper = dapper;
        }

        // GET: api/users
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);
            var users = await conn.QueryAsync<Admin>(@"
                SELECT a.Id, a.Username, a.BranchId, b.Name AS BranchName, b.Code AS BranchCode, a.CreatedAt
                FROM Admins a
                LEFT JOIN Branches b ON a.BranchId = b.Id
                ORDER BY a.Id ASC"
            );
            return Ok(users.Select(u => new
            {
                id = u.Id,
                username = u.Username,
                role = u.Username.Equals("admin", StringComparison.OrdinalIgnoreCase) ? "admin" : "reception",
                branchId = u.Username.Equals("admin", StringComparison.OrdinalIgnoreCase) ? null : u.BranchId,
                branchName = u.Username.Equals("admin", StringComparison.OrdinalIgnoreCase) ? null : u.BranchName,
                branchCode = u.Username.Equals("admin", StringComparison.OrdinalIgnoreCase) ? null : u.BranchCode,
                createdAt = u.CreatedAt
            }));
        }

        // GET: api/users/5
        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(int id)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);
            var user = await conn.QueryFirstOrDefaultAsync<Admin>(@"
                SELECT a.Id, a.Username, a.BranchId, b.Name AS BranchName, b.Code AS BranchCode, a.CreatedAt
                FROM Admins a
                LEFT JOIN Branches b ON a.BranchId = b.Id
                WHERE a.Id = @Id",
                new { Id = id }
            );
            if (user == null) return NotFound();
            return Ok(new
            {
                user.Id,
                user.Username,
                role = user.Username.Equals("admin", StringComparison.OrdinalIgnoreCase) ? "admin" : "reception",
                branchId = user.Username.Equals("admin", StringComparison.OrdinalIgnoreCase) ? null : user.BranchId,
                branchName = user.Username.Equals("admin", StringComparison.OrdinalIgnoreCase) ? null : user.BranchName,
                branchCode = user.Username.Equals("admin", StringComparison.OrdinalIgnoreCase) ? null : user.BranchCode,
                user.CreatedAt
            });
        }

        // POST: api/users (All newly created portal users default to Reception Operator role)
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] UserCreateDto req)
        {
            var username = req.Username?.Trim() ?? string.Empty;
            if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(req.Password))
                return BadRequest(new { message = "Username and Password are required" });

            if (username.Equals("admin", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "Reserved 'admin' account cannot be created here. New users are created as Reception Operators by default." });

            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);
            var existing = await conn.QueryFirstOrDefaultAsync<Admin>(
                "sp_Admins_GetByUsername",
                new { Username = username },
                commandType: CommandType.StoredProcedure
            );
            if (existing != null) return BadRequest(new { message = "Username already exists" });

            var passwordHash = BCrypt.Net.BCrypt.HashPassword(req.Password);
            var createdAt = DateTime.UtcNow;

            var id = await conn.ExecuteScalarAsync<int>(
                "sp_Admins_Create",
                new { Username = username, PasswordHash = passwordHash, CreatedAt = createdAt },
                commandType: CommandType.StoredProcedure
            );

            int? branchId = req.BranchId.HasValue && req.BranchId.Value > 0
                ? req.BranchId.Value
                : await BranchSchemaHelper.GetDefaultBranchIdAsync(conn);
            if (branchId.HasValue)
            {
                await conn.ExecuteAsync("UPDATE Admins SET BranchId = @BranchId WHERE Id = @Id", new { BranchId = branchId, Id = id });
            }

            var branch = branchId.HasValue
                ? await conn.QueryFirstOrDefaultAsync<Branch>("SELECT * FROM Branches WHERE Id = @Id", new { Id = branchId })
                : null;

            return CreatedAtAction(nameof(GetById), new { id }, new
            {
                Id = id,
                Username = username,
                Role = "reception",
                BranchId = branchId,
                BranchName = branch?.Name,
                BranchCode = branch?.Code,
                CreatedAt = createdAt
            });
        }

        // PUT: api/users/5 & POST: api/users/5 & POST: api/users/5/update
        [HttpPut("{id}")]
        [HttpPost("{id}")]
        [HttpPost("{id}/update")]
        public async Task<IActionResult> Update(int id, [FromBody] UserUpdateDto req)
        {
            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);
            var user = await conn.QueryFirstOrDefaultAsync<Admin>(
                "sp_Admins_GetById",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );
            if (user == null) return NotFound();

            var newUsername = user.Username;
            if (!string.IsNullOrEmpty(req.Username) && req.Username != user.Username)
            {
                var existing = await conn.QueryFirstOrDefaultAsync<Admin>(
                    "sp_Admins_GetByUsername",
                    new { Username = req.Username },
                    commandType: CommandType.StoredProcedure
                );
                if (existing != null) return BadRequest(new { message = "Username already exists" });
                newUsername = req.Username;
            }

            string? newPasswordHash = null;
            if (!string.IsNullOrEmpty(req.Password))
            {
                newPasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password);
            }

            await conn.ExecuteAsync(
                "sp_Admins_Update",
                new { Id = id, Username = newUsername, PasswordHash = newPasswordHash },
                commandType: CommandType.StoredProcedure
            );

            int? branchId = newUsername.Equals("admin", StringComparison.OrdinalIgnoreCase)
                ? null
                : (req.BranchId.HasValue && req.BranchId.Value > 0 ? req.BranchId.Value : null);
            await conn.ExecuteAsync("UPDATE Admins SET BranchId = @BranchId WHERE Id = @Id", new { BranchId = branchId, Id = id });

            var branch = branchId.HasValue
                ? await conn.QueryFirstOrDefaultAsync<Branch>("SELECT * FROM Branches WHERE Id = @Id", new { Id = branchId })
                : null;

            return Ok(new
            {
                Id = id,
                Username = newUsername,
                BranchId = branchId,
                BranchName = branch?.Name,
                BranchCode = branch?.Code,
                user.CreatedAt
            });
        }

        // DELETE: api/users/5 & POST: api/users/5/delete
        [HttpDelete("{id}")]
        [HttpPost("{id}/delete")]
        public async Task<IActionResult> Delete(int id)
        {
            using var conn = _dapper.CreateConnection();
            var user = await conn.QueryFirstOrDefaultAsync<Admin>(
                "sp_Admins_GetById",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );
            if (user == null) return NotFound();

            if (user.Username.Equals("admin", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Cannot delete primary admin user" });
            }

            await conn.ExecuteAsync(
                "sp_Admins_Delete",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );

            return NoContent();
        }

        // POST: api/users/clean-database (Admin-only)
        // Cleans all Visitor, Appointment, and Invite Link records, keeping Admins, Reception, Employees, Branches, Departments, Settings
        [Authorize]
        [HttpPost("clean-database")]
        public async Task<IActionResult> CleanDatabase()
        {
            var role = User.FindFirst("role")?.Value ?? User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
            var username = User.Identity?.Name;
            if (!string.Equals(role, "admin", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(username, "admin", StringComparison.OrdinalIgnoreCase))
            {
                return StatusCode(403, new { message = "Only Administrator accounts can clean visitor records." });
            }

            using var conn = _dapper.CreateConnection();

            var deletedVisitors = await conn.ExecuteAsync("DELETE FROM Visitors");
            var deletedAppointments = await conn.ExecuteAsync("DELETE FROM Appointments");
            int deletedInvites = 0;
            try
            {
                deletedInvites = await conn.ExecuteAsync("IF EXISTS (SELECT * FROM sys.tables WHERE name = 'VisitorInviteLinks') DELETE FROM VisitorInviteLinks");
            }
            catch { }

            try
            {
                await conn.ExecuteAsync("DBCC CHECKIDENT ('Visitors', RESEED, 0)");
                await conn.ExecuteAsync("DBCC CHECKIDENT ('Appointments', RESEED, 0)");
                await conn.ExecuteAsync("IF EXISTS (SELECT * FROM sys.tables WHERE name = 'VisitorInviteLinks') DBCC CHECKIDENT ('VisitorInviteLinks', RESEED, 0)");
            }
            catch { }

            var adminCount = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM Admins");
            var employeeCount = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM Employees");
            var branchCount = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM Branches");
            var departmentCount = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM Departments");
            var settingsCount = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM Settings");

            return Ok(new
            {
                message = $"Cleaned {deletedVisitors} visitor(s), {deletedAppointments} appointment(s), and {deletedInvites} invite link(s). Admin, Reception, and Employee data preserved.",
                cleaned = new
                {
                    visitorsDeleted = deletedVisitors,
                    appointmentsDeleted = deletedAppointments,
                    invitesDeleted = deletedInvites
                },
                preserved = new
                {
                    admins = adminCount,
                    employees = employeeCount,
                    branches = branchCount,
                    departments = departmentCount,
                    settings = settingsCount
                }
            });
        }
    }

    public class UserCreateDto
    {
        public string Username { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public int? BranchId { get; set; }
    }

    public class UserUpdateDto
    {
        public string? Username { get; set; }
        public string? Password { get; set; }
        public int? BranchId { get; set; }
    }
}
