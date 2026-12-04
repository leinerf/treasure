import { EntryNotFoundError } from "./EntryNotFound.js";

export class EmailVerificationNotFoundError extends EntryNotFoundError {
    constructor() {
        super(`Email verification not found`);
        this.name = "EmailVerificationNotFoundError";
    }
}