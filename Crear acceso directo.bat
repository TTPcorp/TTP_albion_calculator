@echo off
rem Crea en el escritorio un acceso directo "TTP Albion Tools" con el logo de la web.
rem Abre index.html con el navegador predeterminado.
setlocal
set "DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d=[Environment]::GetFolderPath('Desktop'); $s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $d 'TTP Albion Tools.lnk')); $s.TargetPath='%DIR%index.html'; $s.WorkingDirectory='%DIR%'; $s.IconLocation='%DIR%img\brand\albion-tools.ico,0'; $s.Description='TTP Albion Tools'; $s.Save()"
if errorlevel 1 (echo No se pudo crear el acceso directo.) else (echo Acceso directo "TTP Albion Tools" creado en el escritorio.)
pause
