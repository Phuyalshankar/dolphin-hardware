import * as acorn from 'acorn';

export class BytecodeCompiler {
    constructor() {
        this.bytecode = [];
    }

    compile(jsSource) {
        this.bytecode = [];
        const ast = acorn.parse(jsSource, { ecmaVersion: 2020 });
        this.walk(ast);
        return Buffer.from(this.bytecode);
    }

    walk(node) {
        if (node.type === 'Program' || node.type === 'BlockStatement') {
            node.body.forEach(n => this.walk(n));
        } else if (node.type === 'ExpressionStatement') {
            this.handleCall(node.expression);
        }
    }

    handleCall(expr) {
        if (expr.type === 'CallExpression') {
            const name = expr.callee.name || (expr.callee.object.name + '.' + expr.callee.property.name);
            const args = expr.arguments.map(a => a.value);

            if (name === 'digitalWrite' || name === 'gpio.write') {
                this.bytecode.push(0x22); // OP_GPIO_WRITE
                this.bytecode.push(args[0]); // Pin
                this.bytecode.push(args[1]); // Val
            } 
            else if (name === 'writeRegister' || name === 'reg.write') {
                this.bytecode.push(0x11); // OP_REG_WRITE
                const addrBuf = Buffer.alloc(4);
                const valBuf = Buffer.alloc(4);
                addrBuf.writeUInt32LE(args[0]);
                valBuf.writeUInt32LE(args[1]);
                this.bytecode.push(...addrBuf);
                this.bytecode.push(...valBuf);
            }
            else if (name === 'delay') {
                this.bytecode.push(0x61); // OP_DELAY
                this.bytecode.push(args[0] & 0xFF);
                this.bytecode.push((args[0] >> 8) & 0xFF);
            }
        }
    }
}
