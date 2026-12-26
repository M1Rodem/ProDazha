; ── Хуки NSIS-установщика ProDazha ──────────────────────────────────────────
; Страница «Ярлыки и автозапуск» перед финальным экраном:
;   • ярлык на рабочем столе
;   • ярлык в меню «Пуск»
;   • автозапуск при входе в Windows (HKCU\...\Run)
; На тихой установке/обновлении (/S, /P) страница пропускается, существующие
; ярлыки и автозапуск сохраняются как были (обновление поверх ничего не ломает).

!include "nsDialogs.nsh"

Var ShCutDesktop
Var ShCutStart
Var ShCutAutostart
Var hShPage
Var hShDesktop
Var hShStart
Var hShAutostart

!macro NSIS_HOOK_PREFINISHPAGE
  ; стандартный чекбокс «создать ярлык на рабочем столе» на финальном экране
  ; убираем — ярлыки теперь выбираются на отдельной странице
  !undef MUI_FINISHPAGE_SHOWREADME
  !undef MUI_FINISHPAGE_SHOWREADME_TEXT
  !undef MUI_FINISHPAGE_SHOWREADME_FUNCTION

  Page custom ShPageCreate ShPageLeave
!macroend

Function ShPageCreate
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "Ярлыки и автозапуск" "Выберите, что создать для ProDazha"

  nsDialogs::Create 1018
  Pop $hShPage
  ${If} $hShPage == error
    Abort
  ${EndIf}

  ${NSD_CreateCheckbox} 0 0 100% 14u "Ярлык на рабочем столе"
  Pop $hShDesktop
  ${NSD_Check} $hShDesktop

  ${NSD_CreateCheckbox} 0 22u 100% 14u "Ярлык в меню «Пуск»"
  Pop $hShStart
  ${NSD_Check} $hShStart

  ${NSD_CreateCheckbox} 0 44u 100% 14u "Запускать ProDazha при входе в Windows"
  Pop $hShAutostart

  nsDialogs::Show
FunctionEnd

Function ShPageLeave
  ${NSD_GetState} $hShDesktop $ShCutDesktop
  ${NSD_GetState} $hShStart $ShCutStart
  ${NSD_GetState} $hShAutostart $ShCutAutostart

  ; ── рабочий стол ──
  ${If} $ShCutDesktop == 1
    Call CreateOrUpdateDesktopShortcut
    ${IfNot} ${FileExists} "$DESKTOP\${PRODUCTNAME}.lnk"
      CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    ${EndIf}
  ${Else}
    Delete "$DESKTOP\${PRODUCTNAME}.lnk"
  ${EndIf}

  ; ── меню «Пуск» ──
  ${If} $ShCutStart == 1
    Call CreateOrUpdateStartMenuShortcut
    !if "${STARTMENUFOLDER}" != ""
      ${IfNot} ${FileExists} "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
        CreateDirectory "$SMPROGRAMS\$AppStartMenuFolder"
        CreateShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
      ${EndIf}
    !else
      ${IfNot} ${FileExists} "$SMPROGRAMS\${PRODUCTNAME}.lnk"
        CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
      ${EndIf}
    !endif
  ${Else}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}

  ; ── автозапуск ──
  ${If} $ShCutAutostart == 1
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}" '"$INSTDIR\${MAINBINARYNAME}.exe"'
  ${Else}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
  ${EndIf}
FunctionEnd
