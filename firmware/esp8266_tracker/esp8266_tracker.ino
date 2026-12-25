// GeoSense AI - ESP8266 + NEO-6M GPS tracker
// Reads GPS fixes and posts them to the GeoSense API every 10 seconds.
// Libraries (Arduino Library Manager): ESP8266 board package, TinyGPSPlus, ArduinoJson.
// Wiring: GPS TX -> D2 (GPIO4), GPS RX -> D1 (GPIO5), VCC -> 3V3, GND -> GND.

#include <ArduinoJson.h>
#include <ESP8266HTTPClient.h>
#include <ESP8266WiFi.h>
#include <SoftwareSerial.h>
#include <TinyGPSPlus.h>

const char* WIFI_SSID = "your-wifi";
const char* WIFI_PASSWORD = "your-wifi-password";
const char* API_URL = "http://192.168.1.10:4000/api/iot/location";  // your computer's LAN IP
const char* DEVICE_KEY = "gs_paste_the_key_from_the_dashboard";
const unsigned long SEND_INTERVAL_MS = 10000;

SoftwareSerial gpsSerial(4, 5);  // RX, TX
TinyGPSPlus gps;
unsigned long lastSend = 0;

void setup() {
  Serial.begin(115200);
  gpsSerial.begin(9600);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.printf("\nWi-Fi connected, IP %s\n", WiFi.localIP().toString().c_str());
}

void sendLocation(double lat, double lng) {
  WiFiClient client;
  HTTPClient http;
  http.begin(client, API_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);

  JsonDocument body;
  body["lat"] = lat;
  body["lng"] = lng;
  String payload;
  serializeJson(body, payload);

  int status = http.POST(payload);
  Serial.printf("POST %.6f,%.6f -> HTTP %d %s\n", lat, lng, status, http.getString().c_str());
  http.end();
}

void loop() {
  while (gpsSerial.available()) gps.encode(gpsSerial.read());

  if (millis() - lastSend >= SEND_INTERVAL_MS && gps.location.isValid() && gps.location.age() < 5000) {
    lastSend = millis();
    if (WiFi.status() == WL_CONNECTED) sendLocation(gps.location.lat(), gps.location.lng());
  }
}
