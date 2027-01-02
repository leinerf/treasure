import type { Request, Response, NextFunction } from "express";
import { Router } from "express";
import { InvalidEntryError } from "../../../../domain/errors/InvalidEntryError.js";
import { EntryExistsError } from "../../../../domain/errors/EntryExistsError.js";
import { EntryNotFoundError } from "../../../../domain/errors/EntryNotFound.js";
import LoggingService from "../../../../domain/services/loggingService.js";
import { ForbiddenError } from "../../../../domain/errors/ForbiddenError.js";
import { SessionRotateError } from "../../../../domain/errors/SessionRotateError.js";
import { RequestEntryNotFoundError } from "../../errors/RequestEntryNotFound.js";
import { type RouteInterface } from "../interface/RouteInterface.js";
const errorWrapper =  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) => {
    return async function(req: Request, res: Response, next: NextFunction): Promise<any> {
        try {
            return await fn(req, res, next);
        } catch (err) {
            if (
                err instanceof InvalidEntryError || 
                err instanceof EntryExistsError || 
                err instanceof EntryNotFoundError ||
                err instanceof RequestEntryNotFoundError
            ) {                    
                return res.status(400).json({ error: err.message });
            } else if (err instanceof SessionRotateError) {
                return res.status(401).json({ error: err.message });
            } else if (err instanceof ForbiddenError) {
                return res.status(403).json({ error: err.message });
            } else {
                //log error for debugging unexpected issues
                LoggingService.error(err);
                return res.status(500).json({ error: "Internal Server Error" });
            }
        }
    };
};

const createRoutes = (router: Router, resource: { resourcePath: string; routes: RouteInterface[] }) => {
    console.log(`Creating routes for resource: ${resource.resourcePath}`);
    const routes: RouteInterface[] = resource.routes
    routes.forEach(route => {
        const fullPath = `${resource.resourcePath}${route.path}`;
        const handler = errorWrapper(route.controller);
        const middlewares: Array<(req: Request, res: Response, next: NextFunction) => void> = route.middlewares;
        if (route.method === "get") {
            router.get(fullPath, ...middlewares, handler);
        } else if (route.method === "post") {
            router.post(fullPath, ...middlewares, handler);
        } else if (route.method === "put") {
            router.put(fullPath, ...middlewares, handler);
        } else if (route.method === "delete") {
            router.delete(fullPath, ...middlewares, handler);
        }
    });
};

export { createRoutes };