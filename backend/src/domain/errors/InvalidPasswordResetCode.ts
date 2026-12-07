import { InvalidEntryError } from "./InvalidEntryError.js";

export class InvalidPasswordResetCodeError extends InvalidEntryError {
    constructor() {
        super("Password reset code is either invalid, expired, or does not exist. Request a new password reset code.");
        this.name = "InvalidPasswordResetCodeError";
    }
}