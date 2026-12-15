export { PairingApiError, unpairDevice, verifyPairingCode } from "./api";
export {
  hydratePairingFromDisk,
  pairWithCode,
  restorePairingFromDisk,
  syncTrayStatus,
  unpairCurrentDevice,
} from "./pairingService";
export { bootstrapSosAvailability, getCachedSosContacts, getCachedSosInitiator, invalidateSosContactsCache, stopSosContactsRefreshSchedule, ensureSosContactsRefreshSchedule } from "./sosAvailability";
export {
  resolveSosRecipients,
  SOS_ALL_TEAMS_TEAM_ID,
  type SosAdminContact,
  type SosInitiatorUser,
  type SosRecipientsResult,
} from "./sosApi";
