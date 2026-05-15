import { BytecodeCompiler } from './compiler/BytecodeCompiler.js';
import { SmartUploader } from './compiler/SmartUploader.js';

export class DolphinAbsolute {
    constructor(portPath) {
        this.uploader = new SmartUploader(portPath);
        this.compiler = new BytecodeCompiler();
    }

    async deploy(jsSource) {
        const binary = this.compiler.compile(jsSource);
        await this.uploader.deploy(binary);
    }
}
