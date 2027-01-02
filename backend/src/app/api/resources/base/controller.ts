import type { Request } from 'express';
import { RequestEntryNotFoundError } from '../../errors/RequestEntryNotFound.js';

export class Controller {
    protected static checkRequestBodyFields(req: Request, requiredFields: string[]): void {
        if(!req.body || typeof req.body !== 'object') {
            throw new RequestEntryNotFoundError("Request body is required and must be an object");
        }
        for (const field of requiredFields) {
            if (!req.body[field]) {
                throw new RequestEntryNotFoundError(`${field} is required`);
            }
        }
    }
}