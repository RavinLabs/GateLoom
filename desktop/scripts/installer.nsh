; GateLoom Windows NSIS custom installer hooks
; Uses PowerShell [Environment]::GetEnvironmentVariable / SetEnvironmentVariable so
; long Windows PATH values (>1024 chars) are NEVER truncated, duplicates are skipped
; case-insensitively, and WM_SETTINGCHANGE is broadcast automatically.

!macro customInstall
  ${If} $installMode == "all"
    nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$bin = \"$INSTDIR\resources\bin\"; $cur = [Environment]::GetEnvironmentVariable(\"Path\", \"Machine\"); $parts = @(); if ($cur) { $parts = $cur -split \";\" | Where-Object { $_ -ne \"\" } }; if (-not ($parts | Where-Object { $_.TrimEnd(\"\\") -ieq $bin.TrimEnd(\"\\") })) { [Environment]::SetEnvironmentVariable(\"Path\", (($parts + $bin) -join \";\"), \"Machine\") }"'
  ${Else}
    nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$bin = \"$INSTDIR\resources\bin\"; $cur = [Environment]::GetEnvironmentVariable(\"Path\", \"User\"); $parts = @(); if ($cur) { $parts = $cur -split \";\" | Where-Object { $_ -ne \"\" } }; if (-not ($parts | Where-Object { $_.TrimEnd(\"\\") -ieq $bin.TrimEnd(\"\\") })) { [Environment]::SetEnvironmentVariable(\"Path\", (($parts + $bin) -join \";\"), \"User\") }"'
  ${EndIf}
!macroend

!macro customUnInstall
  ${If} $installMode == "all"
    nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$bin = \"$INSTDIR\resources\bin\".TrimEnd(\"\\\"); $cur = [Environment]::GetEnvironmentVariable(\"Path\", \"Machine\"); if ($cur) { $parts = $cur -split \";\" | Where-Object { $_ -ne \"\" -and $_.TrimEnd(\"\\\") -ine $bin }; [Environment]::SetEnvironmentVariable(\"Path\", ($parts -join \";\"), \"Machine\") }"'
  ${Else}
    nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$bin = \"$INSTDIR\resources\bin\".TrimEnd(\"\\\"); $cur = [Environment]::GetEnvironmentVariable(\"Path\", \"User\"); if ($cur) { $parts = $cur -split \";\" | Where-Object { $_ -ne \"\" -and $_.TrimEnd(\"\\\") -ine $bin }; [Environment]::SetEnvironmentVariable(\"Path\", ($parts -join \";\"), \"User\") }"'
  ${EndIf}
!macroend
