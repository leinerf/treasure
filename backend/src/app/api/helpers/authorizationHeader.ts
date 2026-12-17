import { type Request } from "express";

export const checkAuthorizationHeader = (req: Request): string | null => {
    if (!req.headers.authorization) {
        return null;
    }
    const authHeader = req.headers.authorization;
    if(!/^Bearer\s+(\S+)$/.test(authHeader)) {
        return null;
    }
    const token = authHeader.split(" ")[1];
    return token || null;
}