import { InvalidEntryError } from "./InvalidEntryError.js";

export class InvalidCredentialsError extends InvalidEntryError {
    constructor(message: string = "Invalid username or password") {
        super(message);
    }
}