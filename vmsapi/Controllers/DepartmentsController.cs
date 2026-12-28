using Dapper;
using Microsoft.AspNetCore.Mvc;
using System.Data;
using VMS.API.Data;
using VMS.API.Models;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class DepartmentsController : ControllerBase
    {
        private readonly DapperContext _dapper;

        public DepartmentsController(DapperContext dapper)
        {
            _dapper = dapper;
        }

        // GET: api/departments
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            using var conn = _dapper.CreateConnection();
            var departments = await conn.QueryAsync<Department>(
                "sp_Departments_GetAll",
                commandType: CommandType.StoredProcedure
            );
            return Ok(departments);
        }

        // GET: api/departments/5
        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(int id)
        {
            using var conn = _dapper.CreateConnection();
            var dept = await conn.QueryFirstOrDefaultAsync<Department>(
                "sp_Departments_GetById",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );
            if (dept == null) return NotFound();
            return Ok(dept);
        }

        // POST: api/departments
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] Department dept)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);
            dept.CreatedAt = DateTime.UtcNow;

            using var conn = _dapper.CreateConnection();
            var parameters = new
            {
                Name = dept.Name,
                Code = dept.Code,
                Description = dept.Description,
                CreatedAt = dept.CreatedAt
            };

            var created = await conn.QuerySingleAsync<Department>(
                "sp_Departments_Create",
                parameters,
                commandType: CommandType.StoredProcedure
            );

            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }

        // PUT: api/departments/5 & POST: api/departments/5 & POST: api/departments/5/update
        [HttpPut("{id}")]
        [HttpPost("{id}")]
        [HttpPost("{id}/update")]
        public async Task<IActionResult> Update(int id, [FromBody] Department updated)
        {
            using var conn = _dapper.CreateConnection();
            var parameters = new
            {
                Id = id,
                Name = updated.Name,
                Code = updated.Code,
                Description = updated.Description
            };

            var dept = await conn.QueryFirstOrDefaultAsync<Department>(
                "sp_Departments_Update",
                parameters,
                commandType: CommandType.StoredProcedure
            );

            if (dept == null) return NotFound();
            return Ok(dept);
        }

        // DELETE: api/departments/5 & POST: api/departments/5/delete
        [HttpDelete("{id}")]
        [HttpPost("{id}/delete")]
        public async Task<IActionResult> Delete(int id)
        {
            using var conn = _dapper.CreateConnection();
            var rows = await conn.ExecuteScalarAsync<int>(
                "sp_Departments_Delete",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );

            if (rows == 0) return NotFound();
            return NoContent();
        }
    }
}
