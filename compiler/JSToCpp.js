'use strict';

/**
 * JSToCpp — Dolphin Hardware JS → C++ Transpiler
 *
 * Translates JS hardware API calls into valid Arduino C++ code.
 * Uses simple regex + token-based approach (no heavy dep needed).
 *
 * Supported JS constructs:
 *   - gpio.mode(pin, 'OUTPUT')      → pinMode(pin, OUTPUT);
 *   - gpio.write(pin, 1)            → digitalWrite(pin, HIGH);
 *   - gpio.read(pin)                → digitalRead(pin)
 *   - adc.read(pin)                 → analogRead(pin)
 *   - pwm.set(pin, freq, duty)      → analogWrite(pin, duty);
 *   - delay(ms)                     → delay(ms);
 *   - serial.print(x)               → Serial.print(x);
 *   - const/let/var                 → typed variables
 *   - if / while / for              → passthrough
 *   - functions                     → C++ functions
 */

class JSToCpp {
    constructor(boardConfig) {
        this.board = boardConfig;
        this._functions = [];
        this._setupLines = [];
        this._loopLines  = [];
        this._globals    = [];
        this._includes   = new Set(['<Arduino.h>']);
    }

    // ─── Main entry ──────────────────────────────────────────────────────────

    /**
     * Transpile a JS source string to a full .ino / .cpp file.
     * @param {string} src  JS source
     * @returns {string}    C++ source
     */
    transpile(src) {
        // Normalize line endings
        const lines = src.replace(/\r\n/g, '\n').split('\n');
        const processed = this._processLines(lines);

        return this._buildOutput(processed);
    }

    // ─── Line processor ──────────────────────────────────────────────────────

    _processLines(lines) {
        const out = [];
        for (let raw of lines) {
            const line = raw.trim();
            if (!line || line.startsWith('//')) {
                out.push(raw); // preserve blank lines & comments
                continue;
            }

            out.push(this._translateLine(raw));
        }
        return out;
    }

    _translateLine(raw) {
        let line = raw.trim();
        const indent = raw.match(/^(\s*)/)[1]; // preserve indentation

        // ── gpio.mode(pin, mode) ─────────────────────────────────────────────
        line = line.replace(
            /(?:await\s+)?board\.gpio\.mode\(([^,]+),\s*['"](\w+)['"]\)/g,
            (_, pin, mode) => `pinMode(${pin.trim()}, ${mode.toUpperCase()})`
        );
        line = line.replace(
            /(?:await\s+)?gpio\.mode\(([^,]+),\s*['"](\w+)['"]\)/g,
            (_, pin, mode) => `pinMode(${pin.trim()}, ${mode.toUpperCase()})`
        );

        // ── gpio.write(pin, val) ─────────────────────────────────────────────
        line = line.replace(
            /(?:await\s+)?(?:board\.)?gpio\.write\(([^,]+),\s*([^)]+)\)/g,
            (_, pin, val) => {
                const v = val.trim();
                const cVal = (v === '1' || v === 'HIGH' || v === 'true') ? 'HIGH'
                           : (v === '0' || v === 'LOW'  || v === 'false') ? 'LOW'
                           : v;
                return `digitalWrite(${pin.trim()}, ${cVal})`;
            }
        );

        // ── gpio.read(pin) ───────────────────────────────────────────────────
        line = line.replace(
            /(?:await\s+)?(?:board\.)?gpio\.read\(([^)]+)\)/g,
            (_, pin) => `digitalRead(${pin.trim()})`
        );

        // ── adc.read(pin) ────────────────────────────────────────────────────
        line = line.replace(
            /(?:await\s+)?(?:board\.)?adc\.read\(([^)]+)\)/g,
            (_, pin) => `analogRead(${pin.trim()})`
        );

        // ── pwm.set(pin, freq, duty) ─────────────────────────────────────────
        line = line.replace(
            /(?:await\s+)?(?:board\.)?pwm\.set\(([^,]+),\s*[^,]+,\s*([^)]+)\)/g,
            (_, pin, duty) => `analogWrite(${pin.trim()}, ${duty.trim()})`
        );
        line = line.replace(
            /(?:await\s+)?(?:board\.)?pwm\.stop\(([^)]+)\)/g,
            (_, pin) => `analogWrite(${pin.trim()}, 0)`
        );

        // ── wifi ────────────────────────────────────────────────────────────
        line = line.replace(
            /(?:await\s+)?wifi\.connect\(([^,]+),\s*([^)]+)\)/g,
            (_, ssid, pass) => {
                this._includes.add('<WiFi.h>');
                return `WiFi.begin(${ssid.trim()}, ${pass.trim()}); while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); } Serial.println("WiFi Connected!")`;
            }
        );
        line = line.replace(/wifi\.status\(\)/g, 'WiFi.status()');
        line = line.replace(/wifi\.localIP\(\)/g, 'WiFi.localIP()');

        // ── delay ────────────────────────────────────────────────────────────
        line = line.replace(/\bdelay\(([^)]+)\)/g, 'delay($1)');

        // ── serial / console ─────────────────────────────────────────────────
        line = line.replace(/console\.log\(([^)]+)\)/g, 'Serial.println($1)');
        line = line.replace(/serial\.print\(([^)]+)\)/g,   'Serial.print($1)');
        line = line.replace(/serial\.println\(([^)]+)\)/g, 'Serial.println($1)');

        // ── i2c ──────────────────────────────────────────────────────────────
        line = line.replace(
            /(?:await\s+)?(?:board\.)?i2c\.write\(([^,]+),\s*([^,]+),\s*([^)]+)\)/g,
            (_, addr, reg, data) => {
                this._includes.add('<Wire.h>');
                return `Wire.beginTransmission(${addr.trim()}); Wire.write(${reg.trim()}); Wire.write(${data.trim()}); Wire.endTransmission()`;
            }
        );

        // ── const / let / var → C++ types ────────────────────────────────────
        line = line.replace(/\b(const|let|var)\s+(\w+)\s*=\s*(-?\d+\.\d+)/g, 'float $2 =');
        line = line.replace(/\b(const|let|var)\s+(\w+)\s*=\s*(-?\d+)/g,      'int $2 =');
        line = line.replace(/\b(const|let|var)\s+(\w+)\s*=\s*['"]([^'"]*)['"]/g, 'String $2 = "$3"');
        line = line.replace(/\b(const|let|var)\s+(\w+)\s*=\s*(true|false)/g, 'bool $2 =');
        line = line.replace(/\b(const|let|var)\s+(\w+)/g, 'auto $2');

        // ── async/await cleanup ───────────────────────────────────────────────
        line = line.replace(/\basync\s+function\s+/g, 'void ');
        line = line.replace(/\bawait\s+/g, '');
        line = line.replace(/\basync\s+/g, '');

        // ── Arrow functions → regular functions ──────────────────────────────
        line = line.replace(/\(\)\s*=>\s*\{/g, '() {');
        line = line.replace(/\(([^)]+)\)\s*=>\s*\{/g, '($1) {');

        // ── JS-only tokens ───────────────────────────────────────────────────
        line = line.replace(/\bconsole\.error\(/g, 'Serial.println(');
        line = line.replace(/\bprocess\.exit\(\d+\)/g, 'while(true){}');
        line = line.replace(/\bmodule\.exports\s*=.*$/g, '');
        line = line.replace(/\brequire\([^)]+\);?/g, '');
        line = line.replace(/\bimport\s+.*?from\s+['"][^'"]+['"];?/g, '');

        // ── true/false → C++ ────────────────────────────────────────────────
        line = line.replace(/\btrue\b/g, 'true');
        line = line.replace(/\bfalse\b/g, 'false');

        // ── Ensure semicolons on simple statements ───────────────────────────
        const needsSemi = line.length > 0
            && !line.endsWith('{')
            && !line.endsWith('}')
            && !line.endsWith(';')
            && !line.startsWith('//')
            && !line.startsWith('#')
            && !line.match(/^\s*$/)
            && !line.match(/^(if|while|for|else)\s*[\({]/);
        if (needsSemi) line += ';';

        return indent + line;
    }

    // ─── Output builder ──────────────────────────────────────────────────────

    _buildOutput(lines) {
        const includeLines = [...this._includes].map(i => `#include ${i}`).join('\n');

        // Split source into setup() / loop() / functions based on markers
        // If no markers found, wrap everything in loop()
        const src = lines.join('\n');

        let setupBlock = '';
        let loopBlock  = src;
        let extraFns   = '';

        // Look for explicit // @setup and // @loop markers
        if (src.includes('// @setup') || src.includes('// @loop')) {
            const setupMatch = src.match(/\/\/ @setup([\s\S]*?)(?=\/\/ @loop|$)/);
            const loopMatch  = src.match(/\/\/ @loop([\s\S]*?)(?=\/\/ @setup|$)/);
            setupBlock = setupMatch ? setupMatch[1].trim() : '';
            loopBlock  = loopMatch  ? loopMatch[1].trim() : '';
        }

        return [
            '// ⚡ Generated by Dolphin Hardware Transpiler',
            '// DO NOT EDIT — edit your .js source file instead',
            '',
            includeLines,
            '',
            extraFns,
            '',
            'void setup() {',
            '    Serial.begin(115200);',
            setupBlock ? this._indent(setupBlock) : '',
            '}',
            '',
            'void loop() {',
            this._indent(loopBlock),
            '}',
        ].filter(l => l !== undefined).join('\n');
    }

    _indent(code, spaces = 4) {
        return code.split('\n').map(l => ' '.repeat(spaces) + l).join('\n');
    }
}

module.exports = { JSToCpp };
