/**
 * 🌡️ Smart Sensor Logic
 * 
 * यो प्रोग्रामले:
 * 1. WiFi कनेक्ट गर्छ
 * 2. Analog Pin A0 बाट डाटा पढ्छ
 * 3. यदि भ्यालु ५०० भन्दा माथि गयो भने LED (Pin 13) बाल्छ
 * 4. सिरियल मनिटरमा स्टाटस पठाउँछ
 */

// @setup
const ssid = "Your_WiFi_Name";
const pass = "Your_Password";

serial.println("Starting Smart Sensor...");
wifi.connect(ssid, pass);

gpio.mode(13, 'OUTPUT');
const threshold = 500;

// @loop
let sensorValue = adc.read(0); // A0 pin

serial.print("Sensor Value: ");
serial.println(sensorValue);

if (sensorValue > threshold) {
    serial.println("⚠️ Warning: High Value Detected!");
    gpio.write(13, 1); // LED ON
} else {
    gpio.write(13, 0); // LED OFF
}

delay(1000); // १ सेकेन्डको पज
