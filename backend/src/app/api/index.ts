import express from "express";
import bodyParser from "body-parser";
import { config } from "../../config.js";
import cookieParser from "cookie-parser";
import { static as serveStatic } from "express";
import authRoutes from "./resources/auth/resource.js";
import userRoutes from "./resources/user/resource.js";
import path from "path";
import { checkDbConnection } from '../../infra/db/scripts/dbHealthCheck.js';

// TODO: before deploying behind a proxy, set 'trust proxy' to the number of proxies in front of the app.
// Without it, all users share one IP for rate limiting. Don't use `true`: clients could fake their IP.

const app = express();
const __dirname = path.dirname(import.meta.dirname);

app.use(serveStatic(path.join(__dirname, config.api_static_dir)));

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/api/test", async (req, res) => {
    console.log("Test API endpoint hit");
    console.log(req.cookies.refreshToken !== undefined)
    console.log("test db connection")
    const dbConnected = await checkDbConnection();
    if (!dbConnected) {
        console.error("Database connection failed");
        return res.status(500).json({ message: "Database connection failed" });
    }
    res.status(200).json({ message: "API is working", dbConnected });
});

app.use("/api", authRoutes);
app.use("/api", userRoutes);

console.log(path.join(__dirname, config.api_static_dir, "index.html"))
app.get("/*path", (req, res) => {
    res.sendFile(path.join(__dirname, config.api_static_dir, "index.html"));
});

app.listen(config.api_port, () => {
    console.log(`Server is running on port ${config.api_port}`);
});

export default app;