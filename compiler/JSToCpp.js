/**
 * JSToCpp — Dolphin Hardware JS → Arduino C++ Transpiler
 *
 * Translates Dolphin Hardware JS API calls into valid Arduino C++ code.
 *
 * Supported JS constructs:
 *   gpio.mode(pin, 'OUTPUT')       → pinMode(pin, OUTPUT);
 *   gpio.write(pin, 1)             → digitalWrite(pin, HIGH);
 *   gpio.read(pin)                 → digitalRead(pin)
 *   adc.read(pin)                  → analogRead(pin)
 *   pwm.set(pin, freq, duty)       → analogWrite(pin, duty);
 *   pwm.stop(pin)                  → analogWrite(pin, 0);
 *   wifi.connect(ssid, pass)       → WiFi.begin(...) with poll loop
 *   delay(ms)                      → delay(ms);
 *   serial.print(x) / console.log  → Serial.print / Serial.println
 *   i2c.write(addr, reg, data)     → Wire.beginTransmission(...)
 *   const/let/var                  → typed C++ variables
 *   if / while / for / functions   → passed through
 *
 * Source structure markers (optional):
 *   // @setup  — lines below go into setup()
 *   // @loop   — lines below go into loop()
 *   (no markers) — everything goes into loop()
 */

export class JSToCpp {
    constructor(boardConfig) {
        this.board     = boardConfig;
        this._includes = new Set(['<Arduino.h>']);
    }

    // ── Public API ────────────────────────────────────────────────────────────

    /**
     * Transpile a JS source string to a complete .ino / .cpp file.
     * @param {string} src  JS source
     * @returns {string}    C++ source
     */
    transpile(src) {
        const normalised = src.replace(/\r\n/g, '\n');
        const lines      = normalised.split('\n');
        const translated = lines.map((raw) => this._translateLine(raw));
        return this._buildOutput(translated.join('\n'));
    }

    // ── Line translator ───────────────────────────────────────────────────────

    _translateLine(raw) {
        const line   = raw.trim();
        const indent = raw.match(/^(\s*)/)[1];

        if (!line || line.startsWith('//') || line.startsWith('#')) return raw;

        let out = line;

        // ── gpio.mode ─────────────────────────────────────────────────────────
        out = out.replace(
            /(?:await\s+)?(?:board\.)?gpio\.mode\(([^,]+),\s*['"](\w+)['"]\)/g,
            (_, pin, mode) => `pinMode(${pin.trim()}, ${mode.toUpperCase()})`
        );

        // ── gpio.write ────────────────────────────────────────────────────────
        out = out.replace(
            /(?:await\s+)?(?:board\.)?gpio\.write\(([^,]+),\s*([^)]+)\)/g,
            (_, pin, val) => {
                const v = val.trim();
                const cVal =
                    v === '1' || v === 'HIGH' || v === 'true'  ? 'HIGH' :
                    v === '0' || v === 'LOW'  || v === 'false' ? 'LOW'  : v;
                return `digitalWrite(${pin.trim()}, ${cVal})`;
            }
        );

        // ── gpio.read ─────────────────────────────────────────────────────────
        out = out.replace(
            /(?:await\s+)?(?:board\.)?gpio\.read\(([^)]+)\)/g,
            (_, pin) => `digitalRead(${pin.trim()})`
        );

        // ── adc.read ──────────────────────────────────────────────────────────
        out = out.replace(
            /(?:await\s+)?(?:board\.)?adc\.read\(([^)]+)\)/g,
            (_, pin) => `analogRead(${pin.trim()})`
        );

        // ── pwm.set(pin, freq, duty) ──────────────────────────────────────────
        out = out.replace(
            /(?:await\s+)?(?:board\.)?pwm\.set\(([^,]+),\s*[^,]+,\s*([^)]+)\)/g,
            (_, pin, duty) => `analogWrite(${pin.trim()}, ${duty.trim()})`
        );
        out = out.replace(
            /(?:await\s+)?(?:board\.)?pwm\.stop\(([^)]+)\)/g,
            (_, pin) => `analogWrite(${pin.trim()}, 0)`
        );

        // ── WiFi ──────────────────────────────────────────────────────────────
        out = out.replace(
            /(?:await\s+)?wifi\.connect\(([^,]+),\s*([^)]+)\)/g,
            (_, ssid, pass) => {
                this._includes.add('<WiFi.h>');
                return [
                    `WiFi.begin(${ssid.trim()}, ${pass.trim()})`,
                    ' while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }',
                    ' Serial.println("\\nWiFi connected")',
                ].join(';');
            }
        );
        out = out.replace(/wifi\.status\(\)/g,  'WiFi.status()');
        out = out.replace(/wifi\.localIP\(\)/g, 'WiFi.localIP()');

        // ── delay ─────────────────────────────────────────────────────────────
        out = out.replace(/\bdelay\(([^)]+)\)/g, 'delay($1)');

        // ── serial / console ──────────────────────────────────────────────────
        out = out.replace(/console\.log\(([^)]+)\)/g,     'Serial.println($1)');
        out = out.replace(/console\.error\(([^)]+)\)/g,   'Serial.println($1)');
        out = out.replace(/serial\.println\(([^)]+)\)/g,  'Serial.println($1)');
        out = out.replace(/serial\.print\(([^)]+)\)/g,    'Serial.print($1)');

        // ── I2C ───────────────────────────────────────────────────────────────
        out = out.replace(
            /(?:await\s+)?(?:board\.)?i2c\.write\(([^,]+),\s*([^,]+),\s*([^)]+)\)/g,
            (_, addr, reg, data) => {
                this._includes.add('<Wire.h>');
                return `Wire.beginTransmission(${addr.trim()}); Wire.write(${reg.trim()}); Wire.write(${data.trim()}); Wire.endTransmission()`;
            }
        );

        // ── const / let / var → C++ types ─────────────────────────────────────
        out = out.replace(/\b(const|let|var)\s+(\w+)\s*=\s*(-?\d+\.\d+)/g, 'float $2 =');
        out = out.replace(/\b(const|let|var)\s+(\w+)\s*=\s*(-?\d+)/g,      'int $2 =');
        out = out.replace(/\b(const|let|var)\s+(\w+)\s*=\s*['"]([^'"]*)['"]/g, 'String $2 = "$3"');
        out = out.replace(/\b(const|let|var)\s+(\w+)\s*=\s*(true|false)/g, 'bool $2 =');
        out = out.replace(/\b(const|let|var)\s+(\w+)/g,                     'auto $2');

        // ── async / await cleanup ─────────────────────────────────────────────
        out = out.replace(/\basync\s+function\s+/g, 'void ');
        out = out.replace(/\bawait\s+/g,             '');
        out = out.replace(/\basync\s+/g,             '');

        // ── Arrow functions ────────────────────────────────────────────────────
        out = out.replace(/\(\)\s*=>\s*\{/g,       '() {');
        out = out.replace(/\(([^)]+)\)\s*=>\s*\{/g, '($1) {');

        // ── JS-only tokens ────────────────────────────────────────────────────
        out = out.replace(/\bprocess\.exit\(\d+\)/g,          'while(true){}');
        out = out.replace(/\bmodule\.exports\s*=.*$/g,         '');
        out = out.replace(/\brequire\([^)]+\);?/g,             '');
        out = out.replace(/\bimport\s+.*?from\s+['"][^'"]+['"];?/g, '');
        out = out.replace(/\bexport\s+(default\s+)?/g,         '');

        // ── Ensure semicolons on simple statements ────────────────────────────
        const needsSemi =
            out.length > 0
            && !out.endsWith('{')
            && !out.endsWith('}')
            && !out.endsWith(';')
            && !out.startsWith('//')
            && !out.startsWith('#')
            && !out.match(/^\s*$/)
            && !out.match(/^(if|while|for|else|switch)\s*[\({]/);

        if (needsSemi) out += ';';

        return indent + out;
    }

    // ── Output builder ────────────────────────────────────────────────────────

    _buildOutput(src) {
        const includeLines = [...this._includes].map((i) => `#include ${i}`).join('\n');

        let setupBlock = '';
        let loopBlock  = src;

        // Split on // @setup and // @loop markers if present
        if (src.includes('// @setup') || src.includes('// @loop')) {
            const setupMatch = src.match(/\/\/ @setup([\s\S]*?)(?=\/\/ @loop|$)/);
            const loopMatch  = src.match(/\/\/ @loop([\s\S]*?)(?=\/\/ @setup|$)/);
            setupBlock = setupMatch ? setupMatch[1].trim() : '';
            loopBlock  = loopMatch  ? loopMatch[1].trim()  : '';
        }

        return [
            '// ⚡ Generated by Dolphin Hardware Transpiler',
            '// DO NOT EDIT — edit your .js source file and re-run dolphin-hw build',
            '',
            includeLines,
            '',
            'void setup() {',
            '    Serial.begin(115200);',
            setupBlock ? this._indent(setupBlock) : '',
            '}',
            '',
            'void loop() {',
            this._indent(loopBlock),
            '}',
        ].join('\n');
    }

    _indent(code, spaces = 4) {
        return code
            .split('\n')
            .map((l) => ' '.repeat(spaces) + l)
            .join('\n');
    }
}
