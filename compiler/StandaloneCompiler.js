import * as acorn from 'acorn';
import fs from 'fs';

/**
 * 🐬 Dolphin Standalone Compiler (AST-Based)
 * 
 * यसले JS कोडलाई शुद्ध C++ मा बदल्छ ता कि 
 * बोर्डले USB विना नै आफैं काम गर्न सकोस्।
 */
export class StandaloneCompiler {
    constructor() {
        this.includes = new Set(['#include <Arduino.h>']);
        this.setupCode = [];
        this.loopCode = [];
    }

    compile(jsSource) {
        // १. JS कोडलाई AST (Abstract Syntax Tree) मा बदल्ने
        const ast = acorn.parse(jsSource, { ecmaVersion: 2020, sourceType: 'module' });

        // २. AST ट्राभर्स गर्ने (Walking the tree)
        this.traverse(ast);

        // ३. फाइनल C++ स्ट्रक्चर बनाउने
        return `
${Array.from(this.includes).join('\n')}

void setup() {
    Serial.begin(115200);
    ${this.setupCode.join('\n    ')}
}

void loop() {
    ${this.loopCode.join('\n    ')}
}
        `.trim();
    }

    traverse(node) {
        if (!node) return;

        // हामी यहाँ विभिन्न प्रकारका JS कमाण्डहरूलाई C++ मा म्याप गर्छौँ
        switch (node.type) {
            case 'Program':
                node.body.forEach(child => this.traverse(child));
                break;

            case 'ExpressionStatement':
                this.handleExpression(node.expression);
                break;

            // थप केसहरू (VariableDeclaration, IfStatement, आदि) यहाँ थप्न सकिन्छ
        }
    }

    handleExpression(expr) {
        if (expr.type === 'CallExpression') {
            const name = expr.callee.name || (expr.callee.object && expr.callee.object.name + '.' + expr.callee.property.name);
            const args = expr.arguments.map(a => a.value).join(', ');

            // Hardware API Mapping
            if (name === 'digitalWrite' || name === 'gpio.write') {
                this.loopCode.push(`digitalWrite(${args});`);
            } else if (name === 'delay') {
                this.loopCode.push(`delay(${args});`);
            } else if (name === 'pinMode' || name === 'gpio.mode') {
                // PinMode प्राय: Setup मा जान्छ
                const pin = expr.arguments[0].value;
                const mode = expr.arguments[1].value === 'OUTPUT' ? 'OUTPUT' : 'INPUT';
                this.setupCode.push(`pinMode(${pin}, ${mode});`);
            }
        }
    }
}
