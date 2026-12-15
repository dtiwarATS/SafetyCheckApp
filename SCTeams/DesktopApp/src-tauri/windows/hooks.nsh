; Custom NSIS hooks for Safety Check.
;
; Pairing/prefs live under %LOCALAPPDATA%\AIS\SOSDesktopAgent (see config::data_dir),
; NOT under $LOCALAPPDATA\${BUNDLEID}. Tauri's optional "Delete application data"
; checkbox only clears the bundle-id path, so we always wipe our custom folder on
; a real uninstall (not during UpdateMode upgrades).
;
; Also clear the WebView2 / identifier folder so Chat badge localStorage
; (officer SOS unread) cannot survive reinstall.
;
; MSI/WiX builds do not use these hooks; leftover AppData after MSI uninstall is
; handled by frontend restore validation (clear stale pairing if socket fails)
; and by clearing chat badge state on fresh pair / unpair.
;
; Do not add finish-page hooks here — Tauri's default MUI_FINISHPAGE_RUN still
; launches the app after NSIS install. Paired vs unpaired Connect open is handled
; in the app (lib.rs Ready + App.tsx), not the installer.

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    SetShellVarContext current
    DetailPrint "Removing Safety Check agent data ($LOCALAPPDATA\AIS\SOSDesktopAgent)"
    ; Only remove our known agent folder — do not recurse into other AIS products.
    RmDir /r "$LOCALAPPDATA\AIS\SOSDesktopAgent"
    RmDir "$LOCALAPPDATA\AIS"
    DetailPrint "Removing Safety Check WebView data ($LOCALAPPDATA\com.ais.sos-desktop-agent)"
    RmDir /r "$LOCALAPPDATA\com.ais.sos-desktop-agent"
  ${EndIf}
!macroend
