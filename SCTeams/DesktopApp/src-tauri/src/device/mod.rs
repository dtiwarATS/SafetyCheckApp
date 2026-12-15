use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceMetadata {
    pub machine_name: String,
    pub os_version: String,
    pub agent_version: String,
    pub current_user: String,
    pub device_fingerprint: String,
}

fn read_machine_guid() -> Option<String> {
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;

        let hkml = RegKey::predef(HKEY_LOCAL_MACHINE);
        let crypto = hkml.open_subkey("SOFTWARE\\Microsoft\\Cryptography").ok()?;
        let guid: String = crypto.get_value("MachineGuid").ok()?;
        if guid.is_empty() {
            None
        } else {
            Some(guid)
        }
    }

    #[cfg(not(windows))]
    {
        None
    }
}

fn build_device_fingerprint(machine_name: &str) -> String {
    let machine_guid = read_machine_guid().unwrap_or_else(|| "unknown-machine-guid".to_string());
    let seed = format!("{machine_guid}:{machine_name}");
    let digest = Sha256::digest(seed.as_bytes());
    hex::encode(digest)
}

fn read_os_version() -> String {
    let info = os_info::get();
    format!("{} {}", info.os_type(), info.version())
}

#[tauri::command]
pub fn get_device_metadata(agent_version: String) -> Result<DeviceMetadata, String> {
    let machine_name = hostname::get()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|_| "unknown-host".to_string());

    let current_user = std::env::var("USERNAME")
        .or_else(|_| std::env::var("USER"))
        .unwrap_or_else(|_| "unknown-user".to_string());

    let os_version = read_os_version();
    let device_fingerprint = build_device_fingerprint(&machine_name);

    Ok(DeviceMetadata {
        machine_name,
        os_version,
        agent_version,
        current_user,
        device_fingerprint,
    })
}
