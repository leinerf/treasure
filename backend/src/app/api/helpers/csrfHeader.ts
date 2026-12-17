import { type Request } from "express";

export const checkCsrfHeader = (req: Request): string | null => {
    if(req.headers && req.headers["x-csrf-token"]) {
        return req.headers["x-csrf-token"] as string;
    }
    return null;
}