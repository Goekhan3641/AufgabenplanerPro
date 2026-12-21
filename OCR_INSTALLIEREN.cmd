@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (python OCR_setup.py) else (py -3 OCR_setup.py)
if errorlevel 1 echo Installation fehlgeschlagen. Python 3 und Internetverbindung pruefen.
pause
