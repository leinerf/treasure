import { describe, it, expect } from 'vitest';
import { TokenService } from './TokenService.js';
import crypto from 'node:crypto';

describe('TokenService', () => {
    it('should create HMAC token and verify timing safe equal', () => {
        const message = 'message';
        const hmac1 = TokenService.createHmacToken(message);
        const hmac2 = TokenService.createHmacToken(message);
        expect(TokenService.timingSafeEqual(hmac1, hmac2)).toBe(true);
    });
    it('should return false for different HMAC tokens', () => {
        const message = 'message';
        const hmac1 = TokenService.createHmacToken(message);
        const hmac2 = TokenService.createHmacToken('different-message');
        expect(TokenService.timingSafeEqual(hmac1, hmac2)).toBe(false);
    });
    it('should not use empty string as secret', () => {
        const message = 'message';
        const hmac1 = TokenService.createHmacToken(message);
        const hmac2 = crypto.createHmac('sha256', '').update(message).digest('hex');
        expect(TokenService.timingSafeEqual(hmac1, hmac2)).toBe(false);
    });
    it('should generate random 32-byte token of specified length', () => {
        const token = TokenService.generateRandomToken();
        expect(token).toHaveLength(64); // 32 bytes in hex is 64 characters
    });
});