import { invoke } from "@tauri-apps/api/core";

export async function syncTrayStatus(label: string): Promise<void> {
  await invoke("set_tray_status", { status: label });
}
