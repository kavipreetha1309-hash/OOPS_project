@echo off
title MIT Code Quest - Cyber-Academic Web Server
cd /d "%~dp0"

if not exist "backend\codequest_server.exe" (
    echo Compiling C++17 Web Server...
    g++ -std=c++17 -O2 backend\server.cpp -lws2_32 -o backend\codequest_server.exe
    if errorlevel 1 (
        echo Compilation failed! Make sure MSYS2 g++ is in PATH.
        pause
        exit /b 1
    )
)

echo Launching MIT Code Quest at http://localhost:8080 ...
start "" "http://localhost:8080"
backend\codequest_server.exe 8080
pause
