// S09 Beehive Monitor, Railway version: ESP32-S3 + DHT22 -> HTTPS POST to the Railway server.
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <DHT.h>
#include "secrets.h"  // SERVER_URL and INGEST_KEY (not committed)

const char* DEVICE_ID = "s09-2026512834";
const char* SCENARIO = "S09";
const unsigned long SEND_INTERVAL_MS = 45UL * 1000UL;  // 45 seconds

#define DHT_PIN 15
DHT dht(DHT_PIN, DHT22);
unsigned long lastSend = 0;

void connectWifi() {
  WiFi.begin("Wokwi-GUEST", "", 6);
  while (WiFi.status() != WL_CONNECTED) delay(250);
  Serial.println("WiFi connected");
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  connectWifi();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWifi();

  unsigned long now = millis();
  if (lastSend == 0 || now - lastSend >= SEND_INTERVAL_MS) {
    lastSend = now;
    float t = dht.readTemperature();
    float h = dht.readHumidity();
    if (isnan(t) || isnan(h)) {
      Serial.println("DHT22 read failed");
      return;
    }

    char payload[200];
    snprintf(payload, sizeof(payload),
             "{\"deviceId\":\"%s\",\"scenario\":\"%s\",\"temperature\":%.1f,\"humidity\":%.1f}",
             DEVICE_ID, SCENARIO, t, h);

    WiFiClientSecure client;
    client.setInsecure();  // acceptable for the Wokwi simulation
    HTTPClient http;
    http.begin(client, SERVER_URL);  // e.g. https://your-app.up.railway.app/telemetry
    http.addHeader("Content-Type", "application/json; charset=utf-8");
    http.addHeader("X-Api-Key", INGEST_KEY);
    int code = http.POST(payload);
    Serial.print("Sent: ");
    Serial.print(payload);
    Serial.print(" -> HTTP ");
    Serial.println(code);
    http.end();
  }
}
