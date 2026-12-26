; ── Хуки NSIS-установщика ProDazha ──────────────────────────────────────────
; Страница «Ярлыки и автозапуск» перед финальным экраном:
;   • ярлык на рабочем столе
;   • ярлык в меню «Пуск»
;   • автозапуск при входе в Windows (HKCU\...\Run)
; На тихой установке/обновлении (/S, /P) страница пропускается, существующие
; ярлыки и автозапуск сохраняются как были (обновление поверх ничего не ломает).
;
; ВАЖНО: хук подключается в начало installer.nsi — до объявления переменных
; Tauri ($PassiveMode и др.) и до !include shortcuts.nsh, поэтому здесь только
; собственные переменные/функции и литералы (ProDazha / prodazha.exe).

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

  Function ShPageCreate
    ${If} ${Silent}
      Abort
    ${EndIf}

    ; тихий/пассивный режим (/P) — страницу пропускаем, ничего не меняем
    ${GetOptions} $CMDLINE "/P" $0
    ${IfNot} ${Errors}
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
      CreateShortcut "$DESKTOP\ProDazha.lnk" "$INSTDIR\prodazha.exe"
    ${Else}
      Delete "$DESKTOP\ProDazha.lnk"
    ${EndIf}

    ; ── меню «Пуск» ──
    ${If} $ShCutStart == 1
      CreateShortcut "$SMPROGRAMS\ProDazha.lnk" "$INSTDIR\prodazha.exe"
    ${Else}
      Delete "$SMPROGRAMS\ProDazha.lnk"
    ${EndIf}

    ; ── автозапуск ──
    ${If} $ShCutAutostart == 1
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "ProDazha" '"$INSTDIR\prodazha.exe"'
    ${Else}
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "ProDazha"
    ${EndIf}
  FunctionEnd
!macroend
