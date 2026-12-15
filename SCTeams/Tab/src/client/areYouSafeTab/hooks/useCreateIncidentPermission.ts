import { useState, useEffect } from "react";
import { getTeamMembersByTeamId } from "../service/botService";
import { useBotUserInfo } from "../context/AppContext";

/**
 * Hook to check if current user has create incident permission (iscreateIncidentUser)
 * @param teamId - The team ID to check permissions for
 * @returns boolean indicating if user can create incidents
 */
export const useCreateIncidentPermission = (teamId: string | null | undefined): boolean => {
  const [isCreateIncidentUser, setIsCreateIncidentUser] = useState<boolean>(false);
  const botUserInfo = useBotUserInfo();

  useEffect(() => {
    if (!botUserInfo?.user_aadobject_id) {
      setIsCreateIncidentUser(false);
      return;
    }

    const checkCreateIncidentPermission = async () => {
      try {
        const memberData = await getTeamMembersByTeamId(teamId, botUserInfo.user_aadobject_id);
        if (memberData && Array.isArray(memberData)) {
          // Check if current user has iscreateIncidentUser flag set to 1
          const currentUser = memberData.find(
            (member: any) => (member?.userAadObjId||member?.user_aadobject_id) === botUserInfo.user_aadobject_id
          );
          const hasPermission = currentUser?.iscreateIncidentUser == 1 ? true : false;
          setIsCreateIncidentUser(hasPermission);
        } else {
          setIsCreateIncidentUser(false);
        }
      } catch (error) {
        console.error("Error checking create incident permission:", error);
        setIsCreateIncidentUser(false);
      }
    };

    checkCreateIncidentPermission();
  }, [teamId, botUserInfo?.user_aadobject_id]);

  return isCreateIncidentUser;
};
