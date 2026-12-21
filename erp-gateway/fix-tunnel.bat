@echo off
title Fix Cloudflare Tunnel - ALTAKA-ALWATANIYAH
rem Forces the Cloudflare tunnel service to HTTP2 (TCP 7844). QUIC/UDP to the Cloudflare edge is unstable
rem on some Iraqi networks: the tunnel flaps (Degraded) and the apps show 502/530 "no connection".
net session >nul 2>&1
if errorlevel 1 (echo Please run as administrator: right-click ^> Run as administrator & pause & exit /b 1)
echo Switching the tunnel to HTTP2 ...
powershell -NoProfile -Command "$k='HKLM:\SYSTEM\CurrentControlSet\Services\Cloudflared'; $p=(Get-ItemProperty $k).ImagePath; if($p -notmatch '--protocol'){ $p=$p -replace ' tunnel ',' tunnel --protocol http2 --retries 100000 --grace-period 30s --metrics 127.0.0.1:20241 '; Set-ItemProperty $k ImagePath $p }; if($p -match '--retries \d+' -and $p -notmatch '--retries 100000'){ $p=$p -replace '--retries \d+','--retries 100000'; Set-ItemProperty $k ImagePath $p }; $p"
sc failure Cloudflared reset= 86400 actions= restart/5000/restart/5000/restart/10000 >nul
sc failureflag Cloudflared 1 >nul
sc stop Cloudflared >nul 2>&1
timeout /t 6 /nobreak >nul
sc start Cloudflared >nul 2>&1
timeout /t 20 /nobreak >nul
sc query Cloudflared | find "STATE"
echo.
echo Done. In the Cloudflare dashboard the tunnel should show HEALTHY with 4 connections.
if /i not "%~1"=="nopause" timeout /t 15
exit /b 0
