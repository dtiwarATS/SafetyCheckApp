import { appConfig } from "../config";
import { apiFetch } from "../shared/http";

export interface OfficerAcceptAcknowledgment {
  title?: string | null;
  detailText?: string | null;
  requesterName?: string | null;
  chatUrl?: string | null;
  callUrl?: string | null;
  chatButtonLabel?: string | null;
  callButtonLabel?: string | null;
}

export interface AcceptSosResult {
  success: boolean;
  alreadyAcceptedBySelf?: boolean;
  alreadyAcceptedByOther?: boolean;
  message?: string;
  acknowledgment?: OfficerAcceptAcknowledgment | null;
}

/**
 * Accept an SOS using the same /acceptSOS flow as SMS/email links.
 */
export async function acceptSosRequest(
  sosRequestId: string | number,
  adminAadObjectId: string,
): Promise<AcceptSosResult> {
  const params = new URLSearchParams({
    id: String(sosRequestId),
    adminId: adminAadObjectId,
    format: "json",
  });

  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/acceptSOS?${params.toString()}`,
    {
      headers: { Accept: "application/json" },
    },
  );

  let data: AcceptSosResult | null = null;
  try {
    data = (await response.json()) as AcceptSosResult;
  } catch {
    data = null;
  }

  if (!response.ok) {
    return {
      success: false,
      message:
        data?.message?.trim() ||
        `Failed to accept SOS (${response.status})`,
    };
  }

  return {
    success: Boolean(data?.success),
    alreadyAcceptedBySelf: data?.alreadyAcceptedBySelf,
    alreadyAcceptedByOther: data?.alreadyAcceptedByOther,
    message: data?.message,
    acknowledgment: data?.acknowledgment ?? null,
  };
}
