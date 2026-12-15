export function getIncidentTypeLabel(
  incTypeId: string | number | null | undefined,
  t: (key: string) => string,
): string {
  const id = incTypeId == null || incTypeId === "" ? "1" : String(incTypeId);

  switch (id) {
    case "1":
      return t("safetyCheckLabel");
    case "2":
      return t("safetyAlert");
    case "3":
      return t("importantBulletin");
    case "4":
      return t("travelAdvisory");
    case "5":
      return t("stakeholderNotice");
    default:
      return t("safetyCheckLabel");
  }
}
