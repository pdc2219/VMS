using Dapper;
using Microsoft.AspNetCore.Mvc;
using System.Data;
using VMS.API.Data;
using VMS.API.Models;

namespace VMS.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class BranchesController : ControllerBase
    {
        private readonly DapperContext _dapper;

        public BranchesController(DapperContext dapper)
        {
            _dapper = dapper;
        }

        // GET: api/branches
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            using var conn = _dapper.CreateConnection();
            var branches = await conn.QueryAsync<Branch>(
                "sp_Branches_GetAll",
                commandType: CommandType.StoredProcedure
            );
            return Ok(branches);
        }

        // GET: api/branches/5
        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(int id)
        {
            using var conn = _dapper.CreateConnection();
            var branch = await conn.QueryFirstOrDefaultAsync<Branch>(
                "sp_Branches_GetById",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );
            if (branch == null) return NotFound();
            return Ok(branch);
        }

        // POST: api/branches
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] Branch branch)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);
            branch.CreatedAt = DateTime.UtcNow;

            using var conn = _dapper.CreateConnection();
            var parameters = new
            {
                Code = branch.Code,
                Name = branch.Name,
                Type = branch.Type,
                Address = branch.Address,
                City = branch.City,
                State = branch.State,
                ContactPerson = branch.ContactPerson,
                ContactMobile = branch.ContactMobile,
                IsActive = branch.IsActive,
                CreatedAt = branch.CreatedAt
            };

            var created = await conn.QuerySingleAsync<Branch>(
                "sp_Branches_Create",
                parameters,
                commandType: CommandType.StoredProcedure
            );

            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }

        // PUT: api/branches/5 & POST: api/branches/5 & POST: api/branches/5/update
        [HttpPut("{id}")]
        [HttpPost("{id}")]
        [HttpPost("{id}/update")]
        public async Task<IActionResult> Update(int id, [FromBody] Branch updated)
        {
            using var conn = _dapper.CreateConnection();
            var parameters = new
            {
                Id = id,
                Code = updated.Code,
                Name = updated.Name,
                Type = updated.Type,
                Address = updated.Address,
                City = updated.City,
                State = updated.State,
                ContactPerson = updated.ContactPerson,
                ContactMobile = updated.ContactMobile,
                IsActive = updated.IsActive
            };

            var branch = await conn.QueryFirstOrDefaultAsync<Branch>(
                "sp_Branches_Update",
                parameters,
                commandType: CommandType.StoredProcedure
            );

            if (branch == null) return NotFound();
            return Ok(branch);
        }

        // DELETE: api/branches/5 & POST: api/branches/5/delete
        [HttpDelete("{id}")]
        [HttpPost("{id}/delete")]
        public async Task<IActionResult> Delete(int id)
        {
            using var conn = _dapper.CreateConnection();
            var rows = await conn.ExecuteScalarAsync<int>(
                "sp_Branches_Delete",
                new { Id = id },
                commandType: CommandType.StoredProcedure
            );

            if (rows == 0) return NotFound();
            return NoContent();
        }
    }
}
