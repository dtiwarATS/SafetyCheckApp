export function getSettingValueFromUserPermissionData(
  userPermissionData: any,
  settingName: string,
): string | null {
  if (!userPermissionData) return null;

  const candidates: any[] = [];

  // Common shapes: settings array or map
  if (Array.isArray(userPermissionData.settings))
    candidates.push(...userPermissionData.settings);
  if (Array.isArray(userPermissionData.botUserSettings))
    candidates.push(...userPermissionData.botUserSettings);
  if (Array.isArray(userPermissionData.botUserInfoSettings))
    candidates.push(...userPermissionData.botUserInfoSettings);

  // Sometimes nested under botUserInfo
  const b = userPermissionData.botUserInfo;
  if (b) {
    if (typeof b[settingName] === "string") return b[settingName];
    if (
      typeof b?.SETTING_NAME === "string" &&
      typeof b?.SETTING_VALUE === "string"
    ) {
      if (b.SETTING_NAME === settingName) return b.SETTING_VALUE;
    }
    if (Array.isArray(b.settings)) candidates.push(...b.settings);
  }

  for (const it of candidates) {
    const name = it?.SETTING_NAME ?? it?.settingName ?? it?.name;
    const value = it?.SETTING_VALUE ?? it?.settingValue ?? it?.value;
    if (name === settingName && typeof value === "string") {
      return value;
    }
  }

  return null;
}

export function parseCsvSetting(value: string | null): string[] {
  if (!value) return [];
  return String(value)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseDisabledFlagFromCsv(value: string | null): boolean {
  const tokens = parseCsvSetting(value).map((t) => t.toLowerCase());
  if (tokens.length === 0) return false;

  // Explicit falsy tokens
  if (
    tokens.includes("0") ||
    tokens.includes("false") ||
    tokens.includes("no") ||
    tokens.includes("off")
  ) {
    return false;
  }

  // Explicit truthy tokens
  if (
    tokens.includes("1") ||
    tokens.includes("true") ||
    tokens.includes("yes") ||
    tokens.includes("on")
  ) {
    return true;
  }

  // Unknown non-empty value: default to false (safe).
  return false;
}

export const DISABLE_AI_GENERATE_MESSAGE_SETTING_NAME =
  "DisableAIGenerateMessage";

