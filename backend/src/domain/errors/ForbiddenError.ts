export class ForbiddenError extends Error {
    constructor() {
        super("User is not authorized to perform this action");
        this.name = "ForbiddenError";
    }
}