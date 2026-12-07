import crypto from 'node:crypto';
import { config } from '../../config.js';
export class TokenService {
    public static createHmacToken(message: string): string {
        return crypto.createHmac('sha256', config.verification_code_secret).update(message).digest('hex');
    }

    public static timingSafeEqual(hmac1: string, hmac2: string): boolean {
        const a = Buffer.from(hmac1, 'hex');
        const b = Buffer.from(hmac2, 'hex');
        return crypto.timingSafeEqual(a, b);
    }
}