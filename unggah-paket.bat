@echo off
rem Memeriksa paket soal di folder paket\, lalu mengunggahnya ke GitHub.
rem Cloudflare Pages membangun ulang situs otomatis beberapa menit setelahnya.
cd /d "%~dp0"
chcp 65001 >nul
echo Memeriksa paket soal...
echo.
node scripts\cek-paket.mjs
if errorlevel 1 (
  echo.
  echo Perbaiki file yang bertanda SALAH, lalu jalankan lagi. Belum ada yang diunggah.
  pause
  exit /b 1
)
echo.
git add -A paket
git diff --cached --quiet -- paket
if not errorlevel 1 (
  echo Tidak ada perubahan paket soal. Belum ada yang diunggah.
  pause
  exit /b 0
)
git commit -m "paket: perbarui paket soal" -- paket
if errorlevel 1 goto gagal
git push
if errorlevel 1 goto gagal
echo.
echo Selesai. Paket soal muncul di web sekitar 2-5 menit lagi.
pause
exit /b 0
:gagal
echo.
echo Unggah gagal. Periksa koneksi internet atau login GitHub, lalu jalankan lagi.
pause
exit /b 1
