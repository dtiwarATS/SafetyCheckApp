export interface IncidentType {
  showPopup: boolean;
  teamId: string;
  userId: string;
  finalArray: any[];
  isCopy: boolean;
  isSavedAsDraft: boolean;
  incId: number;
  copyIncTypeId?: number;
  openIncModalCallbackFn: (showModal: boolean, ...args: any[]) => void;
  botUserInfo: {
    user_id: string;
    user_name: string;
    user_aadobject_id: string;
  };
  incMsgType: string;
  onDirtyChange?: (dirty: boolean) => void;
}

// Note: This file is preferred over `type.tsx` by TS resolution for `../type` imports.
// Keep shared types that are referenced across the app here.
export type membersType = {
  value: string;
  title: string;
  userAadObjId?: string;
  email?: string;
  userPrincipalName?: string;
  isSuperUser?: boolean;
  isAdmin?: boolean;
  /** Language display name or locale code stored in DB (e.g. "German" or "de-DE"). */
  Language?: string;
  LANGUAGE_ID?: string | number;
};

export type UserTeamInfoType = {
  teamId: string;
  teamName: string;
};