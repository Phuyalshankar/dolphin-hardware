import * as acorn from 'acorn';

/**
 * BytecodeCompiler — Compile JS source to a compact binary opcode stream.
 *
 * Opcodes:
 *   0x11  OP_REG_WRITE   [addr 4B LE][val 4B LE]
 *   0x22  OP_GPIO_WRITE  [pin 1B][val 1B]
 *   0x61  OP_DELAY       [ms_lo 1B][ms_hi 1B]
 *
 * The output is intended for the dolp_vm.ino firmware, which reads opcodes
 * from EEPROM and executes them.
 */
export class BytecodeCompiler {
    constructor() {
        this._bytes = [];
    }

    /**
     * Compile JS source to a binary Buffer.
     * @param {string} jsSource
     * @returns {Buffer}
     */
    compile(jsSource) {
        this._bytes = [];

        let ast;
        try {
            ast = acorn.parse(jsSource, { ecmaVersion: 2020, sourceType: 'module' });
        } catch (e) {
            throw new Error(`JS parse error: ${e.message}`);
        }

        this._walk(ast);
        return Buffer.from(this._bytes);
    }

    // ── AST walker ────────────────────────────────────────────────────────────

    _walk(node) {
        if (!node) return;

        switch (node.type) {
            case 'Program':
            case 'BlockStatement':
                for (const child of node.body) this._walk(child);
                break;

            case 'ExpressionStatement':
                this._handleExpression(node.expression);
                break;

            // Support for loops and conditionals can be added here in future
            default:
                break;
        }
    }

    _handleExpression(expr) {
        if (expr.type !== 'CallExpression') return;

        const callee = expr.callee;
        let name;

        if (callee.type === 'Identifier') {
            name = callee.name;
        } else if (
            callee.type === 'MemberExpression' &&
            callee.object.type  === 'Identifier' &&
            callee.property.type === 'Identifier'
        ) {
            name = `${callee.object.name}.${callee.property.name}`;
        } else {
            return; // unsupported callee shape
        }

        const rawArgs = expr.arguments;

        switch (name) {
            case 'gpio.write':
            case 'digitalWrite': {
                const pin = this._numArg(rawArgs[0]);
                const val = this._numArg(rawArgs[1]);
                if (pin === null || val === null) break;
                this._bytes.push(0x22);
                this._bytes.push(pin & 0xFF);
                this._bytes.push(val & 0xFF);
                break;
            }

            case 'reg.write':
            case 'writeRegister': {
                const addr = this._numArg(rawArgs[0]);
                const val  = this._numArg(rawArgs[1]);
                if (addr === null || val === null) break;

                this._bytes.push(0x11);
                const addrBuf = Buffer.alloc(4);
                const valBuf  = Buffer.alloc(4);
                addrBuf.writeUInt32LE(addr >>> 0, 0);
                valBuf.writeUInt32LE(val  >>> 0, 0);
                this._bytes.push(...addrBuf);
                this._bytes.push(...valBuf);
                break;
            }

            case 'delay': {
                const ms = this._numArg(rawArgs[0]);
                if (ms === null) break;
                const ms16 = Math.max(0, Math.min(ms, 0xFFFF));
                this._bytes.push(0x61);
                this._bytes.push(ms16 & 0xFF);
                this._bytes.push((ms16 >> 8) & 0xFF);
                break;
            }

            default:
                break; // Unknown function — skip silently
        }
    }

    _numArg(node) {
        if (!node) return null;
        if (node.type === 'Literal' && typeof node.value === 'number') return node.value;
        if (node.type === 'UnaryExpression' && node.operator === '-') {
            const inner = this._numArg(node.argument);
            return inner !== null ? -inner : null;
        }
        return null;
    }
}
