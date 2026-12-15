Folder ini di-serve apa adanya oleh Vercel di https://<app>.vercel.app/firmware/

Cloud OTA:
1. Naikkan FW_VERSION di firmware/SolarTracker/SolarTracker.ino
2. Arduino IDE > Sketch > Export Compiled Binary
3. Salin build/esp32.esp32.esp32/SolarTracker.ino.bin ke folder ini dengan nama firmware.bin
4. Ubah "version" di manifest.json agar sama dengan FW_VERSION
5. Commit & push -> Vercel deploy -> dashboard menu Firmware / OTA -> Install
