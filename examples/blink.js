// @setup
gpio.mode(13, 'OUTPUT');
serial.println("Dolphin Hardware booting...");

// @loop
gpio.write(13, 1);
delay(500);
gpio.write(13, 0);
delay(500);
