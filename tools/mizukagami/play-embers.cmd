@echo off
setlocal
pushd "%~dp0"
echo Campfire preview. Open http://127.0.0.1:4217/ in a browser.
echo No sign-in or save required. Stops in two hours or with Ctrl+C.
node sound\listen-local.cjs --embers
if errorlevel 1 pause
popd
endlocal
