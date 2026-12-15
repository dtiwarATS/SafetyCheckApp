import { appConfig } from "../config";
import { apiFetch, readJsonSafe } from "../shared/http";
import type { DeviceMetadata, PairingRequest, PairingResult } from "../types";

export class PairingApiError extends Error {
  constructor(
    message: string,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = "PairingApiError";
  }
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const payload = await readJsonSafe<T & { message?: string }>(response);
  if (!response.ok || payload == null) {
    throw new PairingApiError(
      payload?.message || `Request failed with status ${response.status}`,
      response.status,
    );
  }
  return payload;
}

export async function verifyPairingCode(
  code: string,
  deviceMetadata: DeviceMetadata,
): Promise<PairingResult> {
  const body: PairingRequest = { code, deviceMetadata };
  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/areyousafetabhandler/verify-desktop-pairing-code`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  return parseJsonResponse<PairingResult>(response);
}

export async function unpairDevice(
  deviceId: string,
  userAadObjectId: string,
): Promise<void> {
  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/areyousafetabhandler/unpair-desktop-device`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId, userAadObjectId }),
    },
  );

  await parseJsonResponse<{ success: boolean }>(response);
}
