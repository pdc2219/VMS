using System.Security.Claims;

namespace VMS.API.Services
{
    public static class UserClaimHelper
    {
        public static string? GetCallerRole(this ClaimsPrincipal? user)
        {
            return user?.FindFirst("role")?.Value
                ?? user?.FindFirst(ClaimTypes.Role)?.Value;
        }

        public static int? GetCallerBranchId(this ClaimsPrincipal? user)
        {
            var raw = user?.FindFirst("branchId")?.Value;
            return int.TryParse(raw, out var bid) && bid > 0 ? bid : null;
        }

        /// <summary>
        /// Resolves optional branch filter from query parameters.
        /// Reception can create appointments/check-ins for any host or branch,
        /// so list endpoints return all branches unless an explicit queryBranchId filter is supplied.
        /// </summary>
        public static int? ResolveEffectiveBranchId(this ClaimsPrincipal? user, int? queryBranchId)
        {
            return queryBranchId.HasValue && queryBranchId.Value > 0 ? queryBranchId : null;
        }
    }
}
