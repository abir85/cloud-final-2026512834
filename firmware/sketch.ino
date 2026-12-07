// SenseCloud S09 - Beehive Monitor
// ESP32-S3 + DHT22 -> Azure IoT Hub over MQTT (TLS)
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <DHT.h>
#include "secrets.h"  // IOTHUB_HOST and SAS_TOKEN (not committed; see secrets.h.example)

const char* DEVICE_ID = "s09-2026512834";
const char* SCENARIO = "S09";
const unsigned long SEND_INTERVAL_MS = 45UL * 1000UL;  // 45 seconds

#define DHT_PIN 15
#define DHT_TYPE DHT22

DHT dht(DHT_PIN, DHT_TYPE);
WiFiClientSecure tlsClient;
PubSubClient mqtt(tlsClient);

String mqttUser;
String topic;
unsigned long lastSend = 0;

void connectWifi() {
  WiFi.begin("Wokwi-GUEST", "", 6);
  while (WiFi.status() != WL_CONNECTED) {
    delay(250);
  }
  Serial.println("WiFi connected");
}

// Called only when the connection is down.
void connectMqtt() {
  while (!mqtt.connected()) {
    Serial.print("Connecting to IoT Hub... ");
    if (mqtt.connect(DEVICE_ID, mqttUser.c_str(), SAS_TOKEN)) {
      Serial.println("connected");
    } else {
      Serial.print("failed rc=");
      Serial.println(mqtt.state());
      delay(3000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  connectWifi();

  tlsClient.setInsecure();  // acceptable for the Wokwi simulation
  mqttUser = String(IOTHUB_HOST) + "/" + DEVICE_ID + "/?api-version=2021-04-12";
  // content type application/json, encoding utf-8 as system properties
  topic = String("devices/") + DEVICE_ID +
          "/messages/events/$.ct=application%2Fjson&$.ce=utf-8";

  mqtt.setServer(IOTHUB_HOST, 8883);
  mqtt.setKeepAlive(60);
  mqtt.setBufferSize(512);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWifi();
  if (!mqtt.connected()) connectMqtt();  // reconnect only on drop
  mqtt.loop();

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

    if (mqtt.publish(topic.c_str(), payload)) {
      Serial.print("Sent: ");
      Serial.println(payload);
    } else {
      Serial.println("Publish failed");
    }
  }
}
