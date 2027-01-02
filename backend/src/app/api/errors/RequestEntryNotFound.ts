export class RequestEntryNotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "RequestEntryNotFoundError";
    }
}