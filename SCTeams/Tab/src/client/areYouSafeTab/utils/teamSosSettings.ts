export function isAllowUsersToSendSosRequest(
  team?: Record<string, unknown> | null,
): boolean {
  if (!team) return true;
  const v = team.ALLOW_USERS_TO_SEND_SOS_REQUEST;
  if (v === false || v === 0 || v === "0" || v === "false") return false;
  return true;
}

export function getTeamFromUserTeamData(
  userTeamData: any[] | undefined | null,
  teamId: string,
) {
  return userTeamData?.find((t) => t.teamId === teamId);
}

export function isAllowUsersToSendSosRequestForTeam(
  userTeamData: any[],
  teamId: string,
  stateUserinfo: any=null,
): boolean {
  return userTeamData.length>0 ? isAllowUsersToSendSosRequest(
    userTeamData[0],
  ): stateUserinfo?.userPermissionData?.botUserInfo?.ALLOW_USERS_TO_SEND_SOS_REQUEST??true;
}
