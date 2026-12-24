@echo off
setlocal
cd /d "%~dp0"
where ffmpeg >nul || goto missing
where ffprobe >nul || goto missing
where npm >nul || goto missing
if not exist .venv\Scripts\python.exe (
  py -3.12 -m venv .venv || goto missing
)
if not exist .venv\Scripts\uvicorn.exe (
  .venv\Scripts\python.exe -m pip install -r requirements.txt || goto failed
)
if not exist dist\sw.js (
  call npm ci || goto failed
  call npm run build || goto failed
)
echo Open http://127.0.0.1:8090 in your browser. Keep this window open.
.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8090
goto :eof
:missing
echo Install Python 3.12 with the py launcher, Node.js 24, and FFmpeg including ffprobe. See README.md.
:failed
pause
