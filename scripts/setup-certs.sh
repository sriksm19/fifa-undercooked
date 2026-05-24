#!/bin/bash
set -e

if ! command -v mkcert &> /dev/null; then
  echo "mkcert not found. Install with: brew install mkcert"
  exit 1
fi

mkdir -p certs

# Install local CA into system trust store (only needed once)
mkcert -install

# Detect local IP
LOCAL_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "")

if [ -n "$LOCAL_IP" ]; then
  mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1 "$LOCAL_IP"
  echo ""
  echo "Cert generated for: localhost, 127.0.0.1, $LOCAL_IP"
else
  mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1
  echo ""
  echo "Cert generated for: localhost, 127.0.0.1"
  echo "WARNING: local IP not detected — iOS won't trust the LAN address"
fi

echo ""
echo "To trust on iOS:"
echo "  1. Run: open \$(mkcert -CAROOT)"
echo "  2. AirDrop rootCA.pem to your iPhone"
echo "  3. Settings → General → VPN & Device Management → install the profile"
echo "  4. Settings → General → About → Certificate Trust Settings → enable full trust for mkcert"
echo ""
echo "Then restart the dev server: npm run dev"
