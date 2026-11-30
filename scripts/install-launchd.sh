#!/bin/zsh
set -e
mkdir -p "$HOME/Library/LaunchAgents"
cp "/Users/mak/Projects/bali-villa-radar/launchd/com.anton.balivillaradar.hourly.plist" "$HOME/Library/LaunchAgents/com.anton.balivillaradar.hourly.plist"
launchctl unload "$HOME/Library/LaunchAgents/com.anton.balivillaradar.hourly.plist" >/dev/null 2>&1 || true
launchctl load "$HOME/Library/LaunchAgents/com.anton.balivillaradar.hourly.plist"
launchctl kickstart -k "gui/$(id -u)/com.anton.balivillaradar.hourly" >/dev/null 2>&1 || true
echo "installed: com.anton.balivillaradar.hourly (hourly)"
