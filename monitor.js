import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

const port = new SerialPort({ path: 'COM5', baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }));

console.log("🔍 Monitoring Dolphin Board (COM5)... Reset your board now!");

parser.on('data', (data) => {
    console.log(`[BOARD]: ${data}`);
});
