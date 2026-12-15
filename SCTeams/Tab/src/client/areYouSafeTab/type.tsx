export type newIncType = {
  incTitle: string;
  incDesc: string;
  incType: string;
  channelId: string;
  teamId: string;
  guidance: string;
  incCreatedBy: string;
  createdDate: string;
  occursEvery: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  incCreatedByName: string;
  selectedMembers: string[];
};

export type drpItemType = {
  selectedValue: string;
  selectedText: string;
};

export type drpType = {
  data: any;
  dataTextField: string;
  dataValueField: string;
  drpId: string;
  value?: string;
  onChange?: (item: drpItemType) => void;
};

export type membersType = {
  value: string;
  title: string;
  userAadObjId?: string;
  email?: string;
  userPrincipalName?: string;
  isSuperUser?: boolean;
  isAdmin?: boolean;
  Language?: string;
  LANGUAGE_ID?: string | number;
};

export type UserTeamInfoType = {
  teamId: string;
  teamName: string;
};

/** Normalized row for Settings audit trail table (API may use PascalCase or snake_case). */
export type AuditTrailRow = {
  field: string;
  from: string;
  to: string;
  updatedBy: string;
  updatedOn: string;
};

export type tabInfoType = {
  teamsApp: any;
  teamId: string | null;
  userId: string;
  /** True when the tab was opened from the browser `site` link, not from Teams. */
  openedInBrowser?: boolean;
};

export type IncidentType = {
  showPopup: boolean;
  teamId: string;
  userId: string;
  botUserInfo: any;
  isCopy?: boolean;
  incId?: number;
  copyIncTypeId?: number;

  openIncModalCallbackFn?: (showModal: boolean) => void;

  incType?: string;
  incActionBtnOnclick: (any) => void;
  incDataObj: any;
  incMsgType: string;
  prefillFromAlert?: { title?: string; guidance?: string; travelUpdate?: string; contactInfo?: string };
  showGuidance?: boolean;
  showAdditionalInfo?: boolean;
  showTravelUpdate?: boolean;
  showSituation?: boolean;
  isSavedAsDraft?: boolean;
  finalArray?: Array<any>[];
  membercount: (any) => void;
  onDirtyChange?: (dirty: boolean) => void;
};
