#!/bin/bash
# 🐬 Dolphin Hardware — GitHub Push Script
# यो script ले dolphin-hardware project GitHub मा push गर्छ
# Usage: bash push-to-github.sh

set -e

REPO_URL="https://github.com/Phuyalshankar/dolphin-hardware.git"
TOKEN="${GITHUB_PERSONAL_ACCESS_TOKEN}"

if [ -z "$TOKEN" ]; then
    echo "❌ GITHUB_PERSONAL_ACCESS_TOKEN environment variable set छैन।"
    exit 1
fi

echo "🐬 Dolphin Hardware — GitHub Push"
echo "  Repo: $REPO_URL"
echo ""

# Authenticated remote URL
AUTH_URL="https://${TOKEN}@github.com/Phuyalshankar/dolphin-hardware.git"

# Remove push-to-github.sh from the push (no need to commit this helper)
cd "$(dirname "$0")"

git init -b main 2>/dev/null || git checkout -b main 2>/dev/null || true
git config user.email "dolphin@replit.com"
git config user.name "Dolphin Hardware Bot"

git remote remove origin 2>/dev/null || true
git remote add origin "$AUTH_URL"

git add -A
git status

echo ""
echo "📦 Committing..."
git commit -m "feat: production-ready v2.1.0

- Fix ESM/CJS module mismatch (CLI crash)
- Fix DolphinIoT missing hardware() and api() methods
- Fix SmartUploader binary length (1 byte → 2 bytes LE)
- Fix dolp_vm.ino EEPROM wipe on boot (standalone mode broken)
- Add HardwareRuntime.disconnect(), listPorts(), hotpatch()
- Fix BinaryProtocol checksum verification in decode()
- Add FirmwareFlasher: dolphin-hw setup (no Arduino IDE needed)
- Add GitHub Actions: CI tests + auto firmware build/release
- Add @serialport/parser-readline dependency
- Fix RegisterMap missing pin entries
- Update all examples to ESM" 2>/dev/null || echo "(nothing new to commit)"

echo ""
echo "🚀 Pushing to GitHub..."
git push -f origin main

echo ""
echo "✅ Push सफल भयो!"
echo "   https://github.com/Phuyalshankar/dolphin-hardware"
echo ""
echo "अब Release बनाउन:"
echo "  git tag v2.1.0"
echo "  git push origin v2.1.0"
echo "  → GitHub Actions ले firmware automatically build + release गर्नेछ"
