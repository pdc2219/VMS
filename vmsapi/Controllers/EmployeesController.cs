using System.Data;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VMS.API.Data;
using VMS.API.DTOs;
using VMS.API.Models;
using VMS.API.Repositories.Interfaces;
using VMS.API.Services;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/employees")]
    public class EmployeesController : ControllerBase
    {
        private readonly IEmployeeRepository _repo;
        private readonly DapperContext _dapper;

        public EmployeesController(IEmployeeRepository repo, DapperContext dapper)
        {
            _repo = repo;
            _dapper = dapper;
        }

        private static EmployeeDto MapToDto(Employee e) => new()
        {
            Id = e.Id,
            Name = e.Name,
            Department = e.Department,
            Email = e.Email,
            Mobile = e.Mobile,
            BranchId = e.BranchId,
            BranchName = e.BranchName,
            BranchCode = e.BranchCode,
            IsActive = e.IsActive,
            CanViewAllReports = e.CanViewAllReports,
            CreatedAt = e.CreatedAt
        };

        // GET /api/employees?search=&branchId=
        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] string? search = null, [FromQuery] int? branchId = null)
        {
            var effectiveBranchId = branchId.HasValue && branchId.Value > 0 ? branchId : null;
            var employees = await _repo.GetAllAsync(search, effectiveBranchId);
            return Ok(employees.Select(MapToDto));
        }

        // GET /api/employees/{id}
        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(int id)
        {
            var employee = await _repo.GetByIdAsync(id);
            if (employee == null) return NotFound();
            return Ok(MapToDto(employee));
        }

        // POST /api/employees
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateEmployeeRequest req)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            var employee = new Employee
            {
                Name = req.Name,
                Department = req.Department,
                Email = req.Email,
                Mobile = req.Mobile,
                BranchId = req.BranchId.HasValue && req.BranchId.Value > 0 ? req.BranchId.Value : null,
                CanViewAllReports = req.CanViewAllReports ?? false
            };

            var created = await _repo.CreateAsync(employee);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, MapToDto(created));
        }

        // PUT /api/employees/{id} & POST /api/employees/{id} & POST /api/employees/{id}/update
        [HttpPut("{id}")]
        [HttpPost("{id}")]
        [HttpPost("{id}/update")]
        public async Task<IActionResult> Update(int id, [FromBody] CreateEmployeeRequest req)
        {
            var employee = await _repo.GetByIdAsync(id);
            if (employee == null) return NotFound();

            employee.Name = req.Name;
            employee.Department = req.Department;
            employee.Email = req.Email;
            employee.Mobile = req.Mobile;
            employee.BranchId = req.BranchId.HasValue && req.BranchId.Value > 0 ? req.BranchId.Value : null;
            if (req.IsActive.HasValue)
            {
                employee.IsActive = req.IsActive.Value;
            }
            if (req.CanViewAllReports.HasValue)
            {
                employee.CanViewAllReports = req.CanViewAllReports.Value;
            }

            var updated = await _repo.UpdateAsync(employee);
            return Ok(MapToDto(updated));
        }

        // POST /api/employees/bulk-import
        [Authorize]
        [HttpPost("bulk-import")]
        public async Task<IActionResult> BulkImport([FromBody] BulkImportEmployeesRequest req)
        {
            if (req?.Rows == null || req.Rows.Count == 0)
                return BadRequest(new { message = "No employee rows provided in import sheet." });

            using var conn = _dapper.CreateConnection();
            await BranchSchemaHelper.EnsureAsync(conn);
            var branches = (await conn.QueryAsync<Branch>("sp_Branches_GetAll", commandType: CommandType.StoredProcedure))
                .Where(b => b.IsActive)
                .ToList();
            var defaultBranchId = await BranchSchemaHelper.GetDefaultBranchIdAsync(conn);

            var existing = await _repo.GetAllAsync(null, null);
            var seenEmails = new HashSet<string>(
                existing.Where(e => !string.IsNullOrWhiteSpace(e.Email)).Select(e => e.Email!.Trim().ToLowerInvariant()),
                StringComparer.OrdinalIgnoreCase);
            var seenMobiles = new HashSet<string>(
                existing.Select(e => NormalizeDigits(e.Mobile)).Where(m => m.Length >= 10),
                StringComparer.OrdinalIgnoreCase);

            var createdCount = 0;
            var skippedCount = 0;
            var notes = new List<string>();

            for (var i = 0; i < req.Rows.Count; i++)
            {
                var row = req.Rows[i];
                var rowNum = i + 2; // 1-indexed + header row
                var name = (row.Name ?? string.Empty).Trim();
                if (string.IsNullOrWhiteSpace(name))
                {
                    skippedCount++;
                    notes.Add($"Row {rowNum}: Missing employee name.");
                    continue;
                }

                var email = (row.Email ?? string.Empty).Trim();
                var mobileRaw = (row.Mobile ?? string.Empty).Trim();
                var mobileDigits = NormalizeDigits(mobileRaw);

                if (!string.IsNullOrWhiteSpace(email) && seenEmails.Contains(email.ToLowerInvariant()))
                {
                    skippedCount++;
                    notes.Add($"Row {rowNum} ({name}): Duplicate email '{email}'.");
                    continue;
                }
                if (mobileDigits.Length >= 10 && seenMobiles.Contains(mobileDigits))
                {
                    skippedCount++;
                    notes.Add($"Row {rowNum} ({name}): Duplicate mobile '{mobileRaw}'.");
                    continue;
                }

                int? branchId = defaultBranchId;
                var branchKey = (row.Branch ?? string.Empty).Trim();
                if (!string.IsNullOrWhiteSpace(branchKey))
                {
                    var matchedBranch = branches.FirstOrDefault(b =>
                        string.Equals(b.Name?.Trim(), branchKey, StringComparison.OrdinalIgnoreCase)
                        || string.Equals(b.Code?.Trim(), branchKey, StringComparison.OrdinalIgnoreCase));
                    if (matchedBranch != null)
                        branchId = matchedBranch.Id;
                }

                var created = await _repo.CreateAsync(new Employee
                {
                    Name = name,
                    Department = string.IsNullOrWhiteSpace(row.Department) ? "General" : row.Department.Trim(),
                    Email = string.IsNullOrWhiteSpace(email) ? null : email,
                    Mobile = string.IsNullOrWhiteSpace(mobileRaw) ? null : (mobileDigits.Length == 10 ? mobileDigits : mobileRaw),
                    BranchId = branchId,
                    CanViewAllReports = row.CanViewAllReports,
                    IsActive = true
                });

                if (!string.IsNullOrWhiteSpace(email)) seenEmails.Add(email.ToLowerInvariant());
                if (mobileDigits.Length >= 10) seenMobiles.Add(mobileDigits);
                createdCount++;
            }

            return Ok(new
            {
                createdCount,
                skippedCount,
                notes = notes.Take(20).ToList(),
                message = $"Imported {createdCount} employee(s)" + (skippedCount > 0 ? $" ({skippedCount} skipped)." : ".")
            });
        }

        private static string NormalizeDigits(string? val)
        {
            var digits = new string((val ?? string.Empty).Where(char.IsDigit).ToArray());
            return digits.Length >= 10 ? digits[^10..] : digits;
        }

        // DELETE /api/employees/{id} & POST /api/employees/{id}/delete & POST /api/employees/{id}/deactivate
        [HttpDelete("{id}")]
        [HttpPost("{id}/delete")]
        [HttpPost("{id}/deactivate")]
        public async Task<IActionResult> Delete(int id)
        {
            var result = await _repo.DeleteAsync(id);
            if (!result) return NotFound();
            return Ok(new { message = "Employee deactivated successfully" });
        }
    }
}
