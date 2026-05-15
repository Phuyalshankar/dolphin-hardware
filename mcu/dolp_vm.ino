#include <Arduino.h>
#include <EEPROM.h>

#define MAGIC 0xD0

void setup() {
    Serial.begin(115200);
    EEPROM.begin(512);
    pinMode(2, OUTPUT);
    pinMode(16, OUTPUT);

    // १. मेमोरी सफा गर्ने (Wipe)
    for (int i = 0; i < 512; i++) EEPROM.write(i, 0);
    EEPROM.commit();
    Serial.println("\n[SYSTEM] Memory Wiped Clean.");

    // २. हार्डवेयर टेस्ट ब्लिङ्क (५ पटक)
    for(int i=0; i<5; i++) {
        digitalWrite(2, LOW);  digitalWrite(16, LOW);  delay(200);
        digitalWrite(2, HIGH); digitalWrite(16, HIGH); delay(200);
        Serial.print("Blink "); Serial.println(i);
    }
    
    Serial.println("[READY] Send JS now.");
}

void loop() {
    // यहाँ हामी अहिले केही गर्दैनौँ, केवल डाटा सुन्छौँ
    if (Serial.available() > 0 && Serial.read() == 0xCF) {
        while(Serial.available() == 0) yield();
        int codeLen = Serial.read();
        for (int i = 0; i < codeLen; i++) {
            while(!Serial.available()) yield();
            EEPROM.write(i + 2, Serial.read());
        }
        EEPROM.write(0, MAGIC);
        EEPROM.write(1, codeLen);
        EEPROM.commit();
        Serial.println("SYNC_OK");
        ESP.restart(); // रिस्टार्ट भएर नयाँ कोड चलाउने
    }
}
