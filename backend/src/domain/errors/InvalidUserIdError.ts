import {InvalidEntryError} from './InvalidEntryError.js';

export class InvalidUserIdError extends InvalidEntryError {
    constructor(userId: string) {
        super("Invalid user ID format or missing" + (userId ? ": " + userId : ""));
        this.name = 'InvalidUserIdError';
    }
}