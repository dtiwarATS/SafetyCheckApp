using System.Collections.Generic;

namespace TeamMember.Data.Model
{
    public class UpdateTeamMembersResult
    {
        public bool success { get; set; }
        public int addedCount { get; set; }
        public int updatedCount { get; set; }
        public List<FailedMemberOperation> failures { get; set; } = new();
    }

    public class FailedMemberOperation
    {
        public string userId { get; set; }
        public string operation { get; set; }
        public string errorMessage { get; set; }
    }
}
