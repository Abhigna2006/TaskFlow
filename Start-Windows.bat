@echo off
cd /d "%~dp0"
echo Open http://127.0.0.1:4190 after Spring reports Started TaskFlow.
if exist taskflow.jar (
 java -jar taskflow.jar
) else (
 docker compose up --build
)
pause
