import type { Request, Response, NextFunction } from "express";

export type RouteInterface = {
    path: string;
    method: "get" | "post" | "put" | "delete";
    controller: (req: Request, res: Response) => Promise<Response>;
    middlewares: Array<(req: Request, res: Response, next: NextFunction) => void>;
};
