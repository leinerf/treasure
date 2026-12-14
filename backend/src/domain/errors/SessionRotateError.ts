export class SessionRotateError extends Error{
    constructor(message: string) {
        super(message);
        this.name = "SessionRotateError";
    }
}